import { useCallback, useSyncExternalStore } from 'react';
import { getOfflineDownloadState, getOfflineDownloadRevision, subscribeOfflineDownloads } from '../services/offlineDownloadJobs';

export function useOfflineDownloadState(key) {
    const getSnapshot = useCallback(() => getOfflineDownloadState(key), [key]);
    return useSyncExternalStore(subscribeOfflineDownloads, getSnapshot, getSnapshot);
}
export function useOfflineDownloadRevision() {
    return useSyncExternalStore(subscribeOfflineDownloads, getOfflineDownloadRevision, getOfflineDownloadRevision);
}
