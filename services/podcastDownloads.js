import AsyncStorage from '@react-native-async-storage/async-storage';
import { runOfflineDownload, resetOfflineDownloadState } from './offlineDownloadJobs';
import * as FileSystem from 'expo-file-system/legacy';
import { resolveDlUrl } from './URL';
import {
    assertOfflineSubscriptionValid,
    createOfflineDownloadResumable,
    downloadOfflineFile,
} from './offlineSubscription';

const STORAGE_KEY = 'offline-podcast-downloads-v1';
const listeners = new Set();
const activeTasks = new Map();
const pendingDownloads = new Set();
const cancelRequests = new Set();
let writes = Promise.resolve();

const getDirectory = () => `${FileSystem.documentDirectory}audio-cache/podcasts/`;

function safeId(value) {
    return String(value ?? '').replace(/[^a-zA-Z0-9_-]/g, '_');
}

function getExtension(url, fallback = '.mp3') {
    const clean = String(url ?? '').split('?')[0].split('#')[0];
    const match = clean.match(/\.(mp3|m4a|aac|wav|ogg|opus|flac|webm)$/i);
    return match ? match[0].toLowerCase() : fallback;
}

function getImageExtension(url) {
    const clean = String(url ?? '').split('?')[0].split('#')[0];
    const match = clean.match(/\.(webp|png|jpe?g|gif)$/i);
    return match ? match[0].toLowerCase() : '.jpg';
}

function fingerprint(value) {
    const input = String(value ?? '');
    let hash = 2166136261;
    for (let index = 0; index < input.length; index += 1) {
        hash ^= input.charCodeAt(index);
        hash = Math.imul(hash, 16777619);
    }
    return (hash >>> 0).toString(16);
}

function recordKey(record) {
    return [
        record?.owner_key,
        record?.id,
        record?.local_audio_uri,
        record?.downloaded_at,
    ].map(value => String(value ?? '')).join('|');
}

async function readRecords() {
    await writes;
    try {
        const parsed = JSON.parse(await AsyncStorage.getItem(STORAGE_KEY));
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
}

// Read-modify-write is serialized so parallel downloads cannot overwrite each
// other's metadata when they finish at nearly the same time.
async function updateRecords(updater) {
    const operation = writes.catch(() => {}).then(async () => {
        let current = [];
        try {
            const parsed = JSON.parse(await AsyncStorage.getItem(STORAGE_KEY));
            current = Array.isArray(parsed) ? parsed : [];
        } catch {}

        const next = updater(current);
        await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        return next;
    });
    writes = operation.catch(() => {});
    const result = await operation;
    listeners.forEach(listener => {
        try { listener(); } catch {}
    });
    return result;
}

export function subscribePodcastDownloads(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
}

export async function getDownloadedPodcasts() {
    const token = await assertOfflineSubscriptionValid();
    const ownerKey = fingerprint(token);
    const stored = await readRecords();
    const valid = [];
    const stale = [];
    const staleFiles = [];

    for (const record of stored) {
        if (record?.owner_key !== ownerKey) {
            stale.push(record);
            staleFiles.push(record);
            continue;
        }
        try {
            const info = await FileSystem.getInfoAsync(
                record.local_audio_uri,
                { md5: !!record.file_md5 },
            );
            const hashMatches = !record.file_md5
                || String(info.md5 || '').toLowerCase() === String(record.file_md5).toLowerCase();
            if (info.exists && Number(info.size) > 0 && hashMatches) valid.push(record);
            else {
                stale.push(record);
                staleFiles.push(record);
            }
        } catch {
            stale.push(record);
            staleFiles.push(record);
        }
    }

    if (stale.length) {
        // Delete invalid files only when no replacement download for that id is active.
        const filesToDelete = staleFiles.filter(record => !pendingDownloads.has(String(record?.id)));
        await Promise.all(filesToDelete.flatMap(record => [
            record?.local_audio_uri,
            record?.local_image_uri,
        ].filter(Boolean).map(uri => FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => {}))));
        const staleKeys = new Set(stale.map(recordKey));
        await updateRecords(records => records.filter(record => !staleKeys.has(recordKey(record))));
    }

    return valid.sort((a, b) => (
        String(b.downloaded_at || '').localeCompare(String(a.downloaded_at || ''))
    ));
}

export async function getDownloadedPodcast(podcastId) {
    if (podcastId == null) return null;
    const records = await getDownloadedPodcasts();
    return records.find(record => String(record.id) === String(podcastId)) || null;
}

export function downloadPodcast(podcast, { onProgress } = {}) {
    return runOfflineDownload(`podcast:${podcast?.id}`, (progress, job) => {
        job.cancel = () => cancelPodcastDownload(podcast?.id);
        return downloadPodcastFile(podcast, { onProgress: value => {
            progress(value?.progress);
            onProgress?.(value);
        } });
    });
}

async function downloadPodcastFile(podcast, { onProgress } = {}) {
    const id = String(podcast?.id ?? '');
    if (!id) throw new Error('شناسه پادکست معتبر نیست.');
    if (pendingDownloads.has(id)) throw new Error('دانلود این پادکست در حال انجام است.');

    pendingDownloads.add(id);
    let task = null;
    let audioReplaced = false;
    let localAudioUri = null;
    let temporaryAudioUri = null;
    let localImageUri = null;
    let expectedAudioBytes = 0;

    try {
        const token = await assertOfflineSubscriptionValid();
        if (!FileSystem.documentDirectory) {
            throw new Error('ذخیره‌سازی فایل در این دستگاه در دسترس نیست.');
        }

        const remoteAudio = resolveDlUrl(podcast?.audio_url);
        if (!remoteAudio) throw new Error('آدرس فایل صوتی پادکست معتبر نیست.');

        const directory = getDirectory();
        await FileSystem.makeDirectoryAsync(directory, { intermediates: true });

        const ownerKey = fingerprint(token);
        const baseName = `${ownerKey}-${safeId(id)}-${Date.now()}`;
        localAudioUri = `${directory}${baseName}${getExtension(remoteAudio)}`;
        temporaryAudioUri = `${localAudioUri}.part`;

        await FileSystem.deleteAsync(temporaryAudioUri, { idempotent: true });
        task = await createOfflineDownloadResumable(
            remoteAudio,
            temporaryAudioUri,
            {},
            progress => {
                const expected = Number(progress?.totalBytesExpectedToWrite) || 0;
                const written = Number(progress?.totalBytesWritten) || 0;
                if (expected > 0) expectedAudioBytes = expected;
                onProgress?.({
                    downloadedBytes: written,
                    totalBytes: expected,
                    progress: expected > 0 ? Math.min(written / expected, 1) : 0,
                });
            },
        );
        activeTasks.set(id, task);

        const downloadPromise = task.downloadAsync();
        if (cancelRequests.has(id)) {
            cancelRequests.delete(id);
            await task.cancelAsync().catch(() => {});
        }
        const result = await downloadPromise;
        if (!result || (result.status != null && (result.status < 200 || result.status >= 300))) {
            throw new Error('دریافت فایل صوتی با خطا مواجه شد.');
        }

        await assertOfflineSubscriptionValid(token);
        const audioInfo = await FileSystem.getInfoAsync(temporaryAudioUri, { md5: true });
        if (
            !audioInfo.exists
            || Number(audioInfo.size) <= 0
            || (expectedAudioBytes > 0 && Number(audioInfo.size) < expectedAudioBytes)
        ) {
            throw new Error('فایل صوتی دانلودشده معتبر نیست.');
        }

        await FileSystem.deleteAsync(localAudioUri, { idempotent: true });
        await FileSystem.moveAsync({ from: temporaryAudioUri, to: localAudioUri });
        audioReplaced = true;

        const remoteImage = resolveDlUrl(podcast?.image_url);
        if (remoteImage) {
            const imageUri = `${directory}${baseName}-cover${getImageExtension(remoteImage)}`;
            const temporaryImageUri = `${imageUri}.part`;
            try {
                await FileSystem.deleteAsync(temporaryImageUri, { idempotent: true });
                const imageResult = await downloadOfflineFile(remoteImage, temporaryImageUri);
                if (imageResult?.status == null || (imageResult.status >= 200 && imageResult.status < 300)) {
                    const imageInfo = await FileSystem.getInfoAsync(temporaryImageUri);
                    if (imageInfo.exists && Number(imageInfo.size) > 0) {
                        await assertOfflineSubscriptionValid(token);
                        await FileSystem.deleteAsync(imageUri, { idempotent: true });
                        await FileSystem.moveAsync({ from: temporaryImageUri, to: imageUri });
                        localImageUri = imageUri;
                    } else {
                        await FileSystem.deleteAsync(temporaryImageUri, { idempotent: true });
                    }
                } else {
                    await FileSystem.deleteAsync(temporaryImageUri, { idempotent: true });
                }
            } catch {
                await FileSystem.deleteAsync(temporaryImageUri, { idempotent: true }).catch(() => {});
            }
        }

        if (cancelRequests.has(id)) throw new Error('Podcast download canceled.');
        await assertOfflineSubscriptionValid(token);
        const record = {
            ...podcast,
            local_audio_uri: localAudioUri,
            local_image_uri: localImageUri,
            downloaded_at: new Date().toISOString(),
            file_size: Number(audioInfo.size) || 0,
            file_md5: audioInfo.md5 || null,
            owner_key: ownerKey,
        };
        let replacedRecords = [];
        await updateRecords(records => {
            replacedRecords = records.filter(item => String(item.id) === id);
            return [
                ...records.filter(item => String(item.id) !== id),
                record,
            ];
        });
        await Promise.all(replacedRecords.flatMap(item => [
            item?.local_audio_uri,
            item?.local_image_uri,
        ].filter(uri => uri && uri !== localAudioUri && uri !== localImageUri)
            .map(uri => FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => {}))));
        await assertOfflineSubscriptionValid(token);

        onProgress?.({
            downloadedBytes: Number(audioInfo.size) || 0,
            totalBytes: Number(audioInfo.size) || 0,
            progress: 1,
        });
        return record;
    } catch (error) {
        if (temporaryAudioUri) {
            await FileSystem.deleteAsync(temporaryAudioUri, { idempotent: true }).catch(() => {});
        }
        if (audioReplaced && localAudioUri) {
            await FileSystem.deleteAsync(localAudioUri, { idempotent: true }).catch(() => {});
            if (localImageUri) await FileSystem.deleteAsync(localImageUri, { idempotent: true }).catch(() => {});
            await updateRecords(records => records.filter(item => (
                String(item.id) !== id || item.local_audio_uri !== localAudioUri
            ))).catch(() => {});
        }
        throw error;
    } finally {
        if (activeTasks.get(id) === task) activeTasks.delete(id);
        pendingDownloads.delete(id);
        cancelRequests.delete(id);
    }
}

export async function cancelPodcastDownload(podcastId) {
    const id = String(podcastId);
    if (!pendingDownloads.has(id)) return false;
    cancelRequests.add(id);
    const task = activeTasks.get(id);
    if (!task) return true;
    try {
        await task.cancelAsync();
    } catch {}
    return true;
}

export async function cancelAllPodcastDownloads() {
    pendingDownloads.forEach(id => cancelRequests.add(id));
    const tasks = Array.from(activeTasks.values());
    await Promise.all(tasks.map(task => Promise.resolve(task.cancelAsync()).catch(() => {})));
}

export async function deleteDownloadedPodcast(podcastId) {
    const id = String(podcastId);
    await cancelPodcastDownload(id);
    const records = await readRecords();
    const removed = records.filter(record => String(record.id) === id);
    await Promise.all(removed.flatMap(record => [
        record?.local_audio_uri,
        record?.local_image_uri,
    ].filter(Boolean).map(uri => FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => {}))));
    await updateRecords(current => current.filter(record => String(record.id) !== id));
    resetOfflineDownloadState(`podcast:${id}`);
}
