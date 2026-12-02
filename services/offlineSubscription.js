import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system/legacy';

const STORAGE_KEY = 'offline-subscription-v1';
const PODCAST_DOWNLOADS_KEY = 'offline-podcast-downloads-v1';
const listeners = new Set();
const purgeListeners = new Set();
let writes = Promise.resolve();

export const OFFLINE_QUERY_KEYS = new Set([
  'my-files', 'my-albums', 'pdf-reader-files', 'music-player-files',
  'picture-audio', 'video-player',
]);

export function isOfflineSubscriptionValid(license, token, now = Date.now()) {
  return !!token && license?.token === token &&
    Number.isFinite(license.expiresAt) && license.expiresAt > now;
}

export async function readOfflineSubscription() {
  await writes;
  try {
    return JSON.parse(await AsyncStorage.getItem(STORAGE_KEY));
  } catch {
    return null;
  }
}

export function subscribeOfflineSubscription(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function subscribeOfflineMediaPurge(listener) {
  purgeListeners.add(listener);
  return () => purgeListeners.delete(listener);
}

// Persist the server's absolute purchase expiry, never "days since download".
export function saveOfflineSubscription(user, token) {
  const license = {
    token,
    expiresAt: Number(user?.is_offline_mode) === 1 && user?.offline_access_expires_at
      ? Date.parse(user.offline_access_expires_at) : null,
  };
  if (!Number.isFinite(license.expiresAt)) license.expiresAt = null;
  const operation = writes.catch(() => {}).then(async () => {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(license));
    listeners.forEach(listener => listener(license));
    return license;
  });
  writes = operation.catch(() => {});
  return operation;
}

// All offline media downloads use the same account-bound subscription check.
export async function assertOfflineSubscriptionValid(expectedToken = null) {
  const token = await AsyncStorage.getItem('userToken');
  const license = await readOfflineSubscription();
  if (
    !isOfflineSubscriptionValid(license, token) ||
    (expectedToken && token !== expectedToken)
  ) {
    throw new Error('اعتبار دانلود آفلاین به پایان رسیده است.');
  }
  return token;
}

export async function purgeOfflineMedia() {
  const operations = [AsyncStorage.removeItem(PODCAST_DOWNLOADS_KEY)];
  if (FileSystem.documentDirectory) {
    operations.push(
      ...['audio-cache/', 'video-cache/', 'pdf-cache/', 'image-cache/']
        .map(dir => FileSystem.deleteAsync(
          `${FileSystem.documentDirectory}${dir}`,
          { idempotent: true },
        )),
    );
  }
  await Promise.all(operations);
  purgeListeners.forEach(listener => {
    try { listener(); } catch {}
  });
}

// Check both ends: a download started before expiry must not survive it.
export async function downloadOfflineFile(remote, local, options = {}) {
  const token = await assertOfflineSubscriptionValid();
  const result = await FileSystem.downloadAsync(remote, local, options);
  try {
    await assertOfflineSubscriptionValid(token);
  } catch (error) {
    await FileSystem.deleteAsync(local, { idempotent: true }).catch(() => {});
    throw error;
  }
  return result;
}

// Progress-aware variant used by podcast downloads; it shares the exact same
// subscription validation and post-download expiry protection.
export async function createOfflineDownloadResumable(remote, local, options = {}, onProgress) {
  const token = await assertOfflineSubscriptionValid();
  if (typeof FileSystem.createDownloadResumable !== 'function') {
    throw new Error('دانلود مرحله‌ای در این نسخه پشتیبانی نمی‌شود.');
  }
  const task = FileSystem.createDownloadResumable(remote, local, options, onProgress);
  return {
    cancelAsync: () => task.cancelAsync(),
    downloadAsync: async () => {
      try {
        const result = await task.downloadAsync();
        await assertOfflineSubscriptionValid(token);
        return result;
      } catch (error) {
        await FileSystem.deleteAsync(local, { idempotent: true }).catch(() => {});
        throw error;
      }
    },
  };
}
