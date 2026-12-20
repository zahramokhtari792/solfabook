import AsyncStorage from '@react-native-async-storage/async-storage';
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import { defaultShouldDehydrateQuery } from '@tanstack/react-query';
import {
  OFFLINE_QUERY_KEYS, isOfflineSubscriptionValid, readOfflineSubscription, filterOfflineQueryData,
} from '../services/offlineSubscription';

const storagePersister = createAsyncStoragePersister({ storage: AsyncStorage });

// A failed refresh retains usable data in memory. Persist it as well, so opening
// the app offline again does not lose the downloaded file's metadata.
export const shouldPersistQuery = query => defaultShouldDehydrateQuery(query)
  || (OFFLINE_QUERY_KEYS.has(query.queryKey[0]) && query.state.data !== undefined);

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
