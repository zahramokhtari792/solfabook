const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { QueryClient, QueryObserver, onlineManager, dehydrate, hydrate, defaultShouldDehydrateQuery } = require('@tanstack/react-query');

const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const keysSource = read('services/offlineSubscription.js').match(/export const OFFLINE_QUERY_KEYS = [\s\S]*?;/)[0];
const keys = new Function(keysSource.replace('export ', '') + '\nreturn OFFLINE_QUERY_KEYS;')();
const persistSource = read('lib/persister.js').match(/export const shouldPersistQuery = [\s\S]*?;/)[0];
const shouldPersistQuery = new Function('OFFLINE_QUERY_KEYS', 'defaultShouldDehydrateQuery',
    persistSource.replace('export ', '') + '\nreturn shouldPersistQuery;')(keys, defaultShouldDehydrateQuery);

test('download metadata survives a failed refresh and repeated offline restarts', async () => {
    const key = ['pdf-reader-files', 10, 'account-A'];
    const data = { file_pdf: [{ id: 11, file_path: 'files/book.pdf' }], file_audio: [] };
    let client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
    client.setQueryData(key, data);
    await assert.rejects(client.fetchQuery({ queryKey: key, queryFn: async () => { throw new Error('Network Error'); } }));
    assert.equal(client.getQueryState(key).status, 'error');
    assert.deepEqual(client.getQueryData(key), data);
    // Regression: the default dehydration policy would erase this entry on disk.
    assert.equal(dehydrate(client).queries.length, 0);
    for (let reopen = 0; reopen < 3; reopen++) {
        const saved = JSON.parse(JSON.stringify(dehydrate(client, { shouldDehydrateQuery: shouldPersistQuery })));
        client.clear();
        client = new QueryClient();
        hydrate(client, saved);
        assert.deepEqual(client.getQueryData(key), data);
    }
    client.clear();
});

test('failed requests with no data and unrelated failed queries are not persisted', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    client.setQueryData(['account-profile', 'A'], { id: 1 });
    for (const key of [['video-player', 10, 'A'], ['account-profile', 'A']]) {
        await assert.rejects(client.fetchQuery({ queryKey: key, queryFn: async () => { throw new Error('Network Error'); } }));
    }
    assert.equal(dehydrate(client, { shouldDehydrateQuery: shouldPersistQuery }).queries.length, 0);
    client.clear();
});

test('new screens share offline state and library queries pause until reconnection', async () => {
    let report;
    let subscriptions = 0;
    const NetInfo = { addEventListener(callback) { subscriptions++; report = callback; return () => {}; } };
    const source = read('services/networkStatus.js').replace(/^import .*;\r?\n/gm, '').replace(/^export /gm, '');
    const network = new Function('NetInfo', 'onlineManager', source + '\nreturn {getNetworkStatus,subscribeNetworkStatus};')(NetInfo, onlineManager);
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    client.mount();
    let calls = 0;
    let unsubscribe = () => {};
    try {
        assert.equal(network.getNetworkStatus(), false);
        report({ isConnected: false, isInternetReachable: false });
        const firstScreen = network.subscribeNetworkStatus(() => {});
        firstScreen();
        const nextScreen = network.subscribeNetworkStatus(() => {});
        assert.equal(network.getNetworkStatus(), false);
        assert.equal(subscriptions, 1);
        nextScreen();
        const observer = new QueryObserver(client, {
            queryKey: ['pdf-reader-files', 10, 'A'], networkMode: 'online',
            queryFn: async () => { calls++; return { file_pdf: [] }; },
        });
        unsubscribe = observer.subscribe(() => {});
        assert.equal(calls, 0);
        assert.equal(observer.getCurrentResult().fetchStatus, 'paused');
        report({ isConnected: true, isInternetReachable: false });
        assert.equal(network.getNetworkStatus(), false);
        report({ isConnected: true, isInternetReachable: true });
        await new Promise(resolve => setTimeout(resolve, 20));
        assert.equal(network.getNetworkStatus(), true);
        assert.equal(calls, 1);
        assert.equal(observer.getCurrentResult().status, 'success');
    } finally {
        unsubscribe();
        client.unmount();
        client.clear();
        onlineManager.setEventListener(() => () => {});
        onlineManager.setOnline(true);
    }
});
