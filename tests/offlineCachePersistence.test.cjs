const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const axios = require('axios');
const { QueryClient, hydrate, defaultShouldDehydrateQuery } = require('@tanstack/react-query');
const { persistQueryClientSave } = require('@tanstack/query-persist-client-core');

const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const keysSource = read('services/offlineSubscription.js').match(/export const OFFLINE_QUERY_KEYS = [\s\S]*?;/)[0];
const keys = new Function(keysSource.replace('export ', '') + '\nreturn OFFLINE_QUERY_KEYS;')();
const policySource = read('lib/persister.js').match(/export const shouldPersistQuery = [\s\S]*?;/)[0];
const shouldPersistQuery = new Function('OFFLINE_QUERY_KEYS', 'defaultShouldDehydrateQuery',
  policySource.replace('export ', '') + '\nreturn shouldPersistQuery;')(keys, defaultShouldDehydrateQuery);
const makeClient = () => new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
const networkError = () => new axios.AxiosError('Network Error', 'ERR_NETWORK');

async function save(client, policy = shouldPersistQuery) {
  let saved;
  await persistQueryClientSave({ queryClient: client, buster: 'v1_cache',
    dehydrateOptions: { shouldDehydrateQuery: policy },
    persister: { persistClient: async value => { saved = JSON.parse(JSON.stringify(value)); } },
  });
  return saved;
}

test('file metadata survives network errors and three app restarts', async () => {
  const key = ['pdf-reader-files', 10, 'A'];
  const data = { file_pdf: [{ id: 11, file_path: 'files/book.pdf' }], file_audio: [] };
  let client = makeClient();
  client.setQueryData(key, data);
  try {
    for (let restart = 0; restart < 3; restart++) {
      await assert.rejects(client.fetchQuery({ queryKey: key, staleTime: 0,
        queryFn: async () => { throw networkError(); } }), /Network Error/);
      assert.equal((await save(client, defaultShouldDehydrateQuery)).clientState.queries.length, 0);
      const saved = await save(client);
      assert.equal(saved.clientState.queries.length, 1);
      client.clear();
      client = makeClient();
      hydrate(client, saved.clientState);
      assert.deepEqual(client.getQueryData(key), data);
    }
  } finally { client.clear(); }
});

test('HTTP errors, unrelated queries, and requests without data keep the default policy', async () => {
  const client = makeClient();
  const cases = [
    { key: ['video-player', 10, 'A'], cached: false, error: networkError() },
    { key: ['profile', 'A'], cached: true, error: networkError() },
    ...[401, 403, 404, 500].map(status => ({ key: ['pdf-reader-files', status, 'A'],
      cached: true, error: new axios.AxiosError('HTTP error', 'ERR_BAD_RESPONSE', {}, null, { status }) })),
    { key: ['music-player-files', 10, 'A'], cached: true, error: new Error('Invalid content') },
  ];
  try {
    for (const { key, cached, error } of cases) {
      if (cached) client.setQueryData(key, { id: 1 });
      await assert.rejects(client.fetchQuery({ queryKey: key, staleTime: 0,
        queryFn: async () => { throw error; } }));
    }
    const successKey = ['my-files', 'A'];
    client.setQueryData(successKey, [{ id: 10 }]);
    const saved = await save(client);
    assert.deepEqual(saved.clientState.queries.map(q => q.queryKey), [successKey]);
  } finally { client.clear(); }
});
