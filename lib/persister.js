import AsyncStorage from '@react-native-async-storage/async-storage';
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import { defaultShouldDehydrateQuery } from '@tanstack/react-query';
import {
  OFFLINE_QUERY_KEYS, isOfflineSubscriptionValid, readOfflineSubscription, filterOfflineQueryData,
} from '../services/offlineSubscription';

const storagePersister = createAsyncStoragePersister({ storage: AsyncStorage });

// Keep previously fetched file metadata when a refresh fails without a response.
// HTTP access errors and queries without cached data retain the default policy.
export const shouldPersistQuery = query => defaultShouldDehydrateQuery(query)
  || (OFFLINE_QUERY_KEYS.has(query.queryKey[0])
    && query.state.data !== undefined
    && query.state.status === 'error'
    && !query.state.error?.response
    && query.state.error?.code === 'ERR_NETWORK');

export const persister = {
  ...storagePersister,
  async restoreClient() {
    const [client, license, token] = await Promise.all([
      storagePersister.restoreClient(),
      readOfflineSubscription(),
      AsyncStorage.getItem('userToken'),
    ]);
    if (!client?.clientState?.queries) return client;
    const valid = isOfflineSubscriptionValid(license, token);
    return {
      ...client,
      clientState: {
        ...client.clientState,
        queries: client.clientState.queries.flatMap(query => {
          if (!OFFLINE_QUERY_KEYS.has(query.queryKey[0])) return [query];
          const data = filterOfflineQueryData(query.queryKey, query.state.data, license, token, valid);
          return data === undefined ? [] : [{ ...query, state: { ...query.state, data } }];
        }),
      },
    };
  },
};
