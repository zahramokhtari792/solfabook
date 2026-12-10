import * as FileSystem from 'expo-file-system/legacy';
import { assertLibraryDownloadAccess, isPaidCachePath, createOfflineDownloadResumable, subscribeOfflineMediaPurge } from './offlineSubscription';

// One job per destination, independent across screens and file types.
// The registry lives outside React so unmounting a player cannot reset a job.
const jobs = new Map();
const states = new Map();
const listeners = new Set();
const IDLE = Object.freeze({ status: 'idle', percent: 0 });
let revision = 0;

export const subscribeOfflineDownloads = listener => {
    listeners.add(listener);
    return () => listeners.delete(listener);
};
export const getOfflineDownloadState = key => states.get(key) || IDLE;
export const getOfflineDownloadRevision = () => revision;
export function resetOfflineDownloadState(key) {
    states.delete(key);
    revision++;
    listeners.forEach(listener => { try { listener(); } catch {} });
}

function publish(key, state) {
    states.set(key, state);
    if (state.status === 'complete') revision++;
    listeners.forEach(listener => { try { listener(); } catch {} });
}

export function runOfflineDownload(key, work) {
    const existing = jobs.get(key);
    if (existing) return existing.promise;
    const job = { canceled: false, cancel: null, promise: null, paid: isPaidCachePath(key) };
    // Reserve synchronously before any await, including directory creation.
    const progress = fraction => {
        if (job.canceled || jobs.get(key) !== job) return;
        const percent = Math.max(0, Math.min(99, Math.floor((Number(fraction) || 0) * 100)));
        if (getOfflineDownloadState(key).percent !== percent) publish(key, { status: 'downloading', percent });
    };
    job.promise = Promise.resolve().then(async () => {
        if (job.canceled) throw new Error('Download canceled');
        const result = await work(progress, job);
        if (job.canceled) throw new Error('Download canceled');
        if (jobs.get(key) === job) publish(key, { status: 'complete', percent: 100 });
        return result;
    }).catch(error => {
        if (jobs.get(key) === job) publish(key, { status: job.canceled || /cancel/i.test(String(error?.message)) ? 'idle' : 'error', percent: 0 });
        throw error;
    }).finally(() => {
        if (jobs.get(key) === job) jobs.delete(key);
    });
    jobs.set(key, job);
    publish(key, { status: 'downloading', percent: 0 });
    return job.promise;
}

export async function cancelAllOfflineDownloadJobs(subscriptionOnly = false) {
    const active = [...jobs.values()].filter(job => !subscriptionOnly || !job.paid);
    active.forEach(job => { job.canceled = true; });
    await Promise.all(active.map(job => Promise.resolve().then(() => job.cancel?.()).catch(() => {})));
    await Promise.allSettled(active.map(job => job.promise));
}

subscribeOfflineMediaPurge(() => {
    for (const key of states.keys()) if (!isPaidCachePath(key)) states.delete(key);
    revision++;
    listeners.forEach(listener => { try { listener(); } catch {} });
});

export function downloadLibraryFile(remote, localPath, { markerPath, options = {} } = {}) {
    return runOfflineDownload(localPath, async (progress, job) => {
        const token = await assertLibraryDownloadAccess(null, localPath);
        const check = async () => {
            if (job.canceled) throw new Error('Download canceled');
            await assertLibraryDownloadAccess(token, localPath);
            if (job.canceled) throw new Error('Download canceled');
        };
        const temp = localPath + '.part';
        let moved = false;
        try {
            await FileSystem.makeDirectoryAsync(localPath.slice(0, localPath.lastIndexOf('/') + 1), { intermediates: true });
            await check();
            const cached = await FileSystem.getInfoAsync(localPath);
            const marker = markerPath ? await FileSystem.getInfoAsync(markerPath) : null;
            if (cached.exists && cached.size > 0 && (!markerPath || marker?.exists)) {
                await check();
                return { uri: localPath, status: 200 };
            }
            await FileSystem.deleteAsync(temp, { idempotent: true });
            const task = await createOfflineDownloadResumable(remote, temp, options, event => {
                const expected = Number(event?.totalBytesExpectedToWrite);
                if (expected > 0) progress(Number(event?.totalBytesWritten) / expected);
            }, localPath);
            job.cancel = () => task.cancelAsync();
            await check();
            const result = await task.downloadAsync();
            if (!result || !Number.isFinite(result.status) || result.status < 200 || result.status >= 300) throw new Error('Download failed');
            const info = await FileSystem.getInfoAsync(temp);
            if (!info.exists || !(info.size > 0)) throw new Error('Empty download');
            await check();
            if (markerPath) await FileSystem.deleteAsync(markerPath, { idempotent: true });
            await FileSystem.deleteAsync(localPath, { idempotent: true });
            await FileSystem.moveAsync({ from: temp, to: localPath });
            moved = true;
            await check();
            if (markerPath) await FileSystem.writeAsStringAsync(markerPath, 'ok');
            await check();
            return { ...result, uri: localPath };
        } catch (error) {
            await FileSystem.deleteAsync(temp, { idempotent: true }).catch(() => {});
            if (moved) {
                if (markerPath) await FileSystem.deleteAsync(markerPath, { idempotent: true }).catch(() => {});
                await FileSystem.deleteAsync(localPath, { idempotent: true }).catch(() => {});
            }
            throw error;
        }
    });
}
