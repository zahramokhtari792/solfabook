import { useSyncExternalStore } from 'react';
import { subscribeNetworkStatus, getNetworkStatus } from '../services/networkStatus';

export function useInternetStatus() {
  return useSyncExternalStore(subscribeNetworkStatus, getNetworkStatus, getNetworkStatus);
}
