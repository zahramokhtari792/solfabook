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

export async function resolveDownloadAccess(license, token, path, refresh) {
  const allowed = value => isPaidCachePath(path)
    ? paidCachePathAllowed(value, token, path)
    : isOfflineSubscriptionValid(value, token);
  if (!token) return 'subscribe';
  if (allowed(license)) return 'allowed';
  try {
    const user = await refresh();
    if (!user || await AsyncStorage.getItem('userToken') !== token) return 'unverified';
    if (allowed(await readOfflineSubscription())) return 'allowed';
    if ([0, '0', false].includes(user.active_subscription)) return 'subscribe';
    if (Number(user.active_subscription) === 1) return 'missingLicense';
  } catch {
    // Network and storage errors do not establish that a subscription expired.
  }
  return 'unverified';
}

// Paid access is a server-confirmed snapshot scoped to the signed-in account.
export function ownsPaidFile(license, token, fileId) {
  if (!token || license?.token !== token || !license.accountId || fileId == null) return false;
  const grant = license.paidFiles?.[String(fileId)];
  return grant === true || (Array.isArray(grant) && grant.length > 0);
}

export function ownsPaidMedia(license, token, fileId, mediaId) {
  if (!ownsPaidFile(license, token, fileId)) return false;
  const grant = license.paidFiles[String(fileId)];
  return grant === true || (mediaId != null && grant.some(id => String(id) === String(mediaId)));
}

export function isPaidCachePath(path) {
  return !!FileSystem.documentDirectory && typeof path === 'string'
    && path.startsWith(FileSystem.documentDirectory + 'paid-media/');
}

export function libraryCacheDirectory(license, token, fileId, mediaId, type) {
  if (ownsPaidMedia(license, token, fileId, mediaId)
      && /^\d+$/.test(String(license.accountId)) && /^\d+$/.test(String(fileId))
      && /^\d+$/.test(String(mediaId))) {
    return FileSystem.documentDirectory + 'paid-media/' + license.accountId + '/' + fileId + '/' + mediaId + '/' + type + '/';
  }
  return FileSystem.documentDirectory + type + '-cache/';
}

export function paidCachePathAllowed(license, token, path) {
  if (!isPaidCachePath(path)) return false;
  const parts = path.slice((FileSystem.documentDirectory + 'paid-media/').length).split('/');
  return parts.length === 5 && parts[0] === String(license?.accountId)
    && ['audio', 'video', 'pdf', 'image'].includes(parts[3])
    && !!parts[4] && !['.', '..'].includes(parts[4])
    && /^\d+$/.test(parts[1]) && /^\d+$/.test(parts[2])
    && ownsPaidMedia(license, token, parts[1], parts[2]);
}

// Retain only authorized purchases and individually purchased tracks after expiry.
// Query keys are already account-bound; never retain another account's metadata.
export function filterOfflineQueryData(key, data, license, token, valid) {
  if (!OFFLINE_QUERY_KEYS.has(key[0])) return data;
  if (!token || key[key.length - 1] !== token || license?.token !== token) return undefined;
  if (valid) return data;
  if (key[0] === 'my-files' || key[0] === 'my-albums') {
    return Array.isArray(data) ? data.filter(item => ownsPaidFile(license, token, item?.id)) : undefined;
  }
  if (!ownsPaidFile(license, token, key[1])) return undefined;
  const allowed = item => ownsPaidMedia(license, token, key[1], item?.id ?? item?.file_gallery_id);
  if (Array.isArray(data)) return data.filter(allowed);
  if (!data || typeof data !== 'object') return undefined;
  const filtered = { ...data };
  for (const field of ['file_pdf', 'file_audio', 'file_video', 'file_image', 'audio', 'image', 'album_tracks']) {
    if (Array.isArray(filtered[field])) filtered[field] = filtered[field].filter(allowed);
  }
  return filtered;
}

export async function assertLibraryDownloadAccess(expectedToken, destination) {
  if (!isPaidCachePath(destination)) return assertOfflineSubscriptionValid(expectedToken);
  const token = await AsyncStorage.getItem('userToken');
  const license = await readOfflineSubscription();
  if (!token || (expectedToken && token !== expectedToken) || !paidCachePathAllowed(license, token, destination)) {
    throw new Error('You do not have offline access to this purchase.');
  }
  return token;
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

// Move only completed, server-confirmed paid files from the original cache.
// Never copy a different account's downloads, partial files, or PDF annotations.
async function migrateLegacyPaidMedia(license, previous, media) {
  if (!FileSystem.documentDirectory || previous?.token !== license.token
      || previous.paidFiles !== undefined || !Array.isArray(media)) return;
  for (const item of media) {
    if (!ownsPaidMedia(license, license.token, item.file_id, item.id)) continue;
    const type = ['pdf', 'video', 'image'].includes(item.type) ? item.type : 'audio';
    const name = String(item.file_path ?? '').split('/').pop();
    if (!name || name === '.' || name === '..') continue;
    const prefix = type === 'pdf' ? item.file_id : item.id;
    const fileName = prefix + '_' + name;
    const old = FileSystem.documentDirectory + type + '-cache/' + fileName;
    const directory = libraryCacheDirectory(license, license.token, item.file_id, item.id, type);
    const dest = directory + fileName;
    if (dest === old) continue;
    try {
      const info = await FileSystem.getInfoAsync(old);
      if (!info.exists || !(info.size > 0)) continue;
      const needsMarker = type !== 'video';
      if (needsMarker && !(await FileSystem.getInfoAsync(old + '.complete')).exists) continue;
      await FileSystem.makeDirectoryAsync(directory, { intermediates: true });
      const existing = await FileSystem.getInfoAsync(dest);
      if (!existing.exists || existing.size !== info.size) {
        await FileSystem.deleteAsync(dest, { idempotent: true });
        if (needsMarker) await FileSystem.writeAsStringAsync(dest + '.complete', 'ok');
        // Same-volume rename avoids doubling the storage of a large PDF/video.
        await FileSystem.moveAsync({ from: old, to: dest });
      } else if (needsMarker) {
        await FileSystem.writeAsStringAsync(dest + '.complete', 'ok');
      }
      if (needsMarker) await FileSystem.deleteAsync(old + '.complete', { idempotent: true });
    } catch (error) {
      // A missing/unreadable old file can be downloaded again under paid access.
      console.warn('Paid media cache migration failed', item.id, error?.message);
    }
  }
}

// Persist the server's absolute purchase expiry, never "days since download".
export function saveOfflineSubscription(user, token) {
  const license = {
    token,
    accountId: user?.id ?? null,
    paidFiles: user?.paid_offline_files && typeof user.paid_offline_files === 'object' ? user.paid_offline_files : undefined,
    expiresAt: Number(user?.is_offline_mode) === 1 && user?.offline_access_expires_at
      ? Date.parse(user.offline_access_expires_at) : null,
  };
  if (!Number.isFinite(license.expiresAt)) license.expiresAt = null;
  const operation = writes.catch(() => {}).then(async () => {
    let previous = null;
    try { previous = JSON.parse(await AsyncStorage.getItem(STORAGE_KEY) || 'null'); } catch {}
    // Ignore stale responses after a logout/account switch.
    if (await AsyncStorage.getItem('userToken') !== token) return previous;
    await migrateLegacyPaidMedia(license, previous, user?.paid_offline_media);
    if (await AsyncStorage.getItem('userToken') !== token) return previous;
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(license));
    listeners.forEach(listener => listener(license));
    return license;
  });
  writes = operation.catch(() => {});
  return operation;
}

export function forgetPaidFile(token, fileId) {
  const operation = writes.catch(() => {}).then(async () => {
    const license = JSON.parse(await AsyncStorage.getItem(STORAGE_KEY) || 'null');
    if (!token || license?.token !== token || !ownsPaidFile(license, token, fileId)) return;
    const paidFiles = { ...license.paidFiles };
    delete paidFiles[String(fileId)];
    const next = { ...license, paidFiles };
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    listeners.forEach(listener => listener(next));
    if (FileSystem.documentDirectory && /^\d+$/.test(String(license.accountId)) && /^\d+$/.test(String(fileId))) {
      await FileSystem.deleteAsync(FileSystem.documentDirectory + 'paid-media/' + license.accountId + '/' + fileId + '/', { idempotent: true });
    }
  });
  writes = operation.catch(() => {});
  return operation;
}

// All subscription-only downloads use the account-bound subscription check.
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
export async function createOfflineDownloadResumable(remote, local, options = {}, onProgress, libraryDestination = null) {
  const check = expected => libraryDestination ? assertLibraryDownloadAccess(expected, libraryDestination) : assertOfflineSubscriptionValid(expected);
  const token = await check(null);
  if (typeof FileSystem.createDownloadResumable !== 'function') {
    throw new Error('دانلود مرحله‌ای در این نسخه پشتیبانی نمی‌شود.');
  }
  const task = FileSystem.createDownloadResumable(remote, local, options, onProgress);
  return {
    cancelAsync: () => task.cancelAsync(),
    downloadAsync: async () => {
      try {
        const result = await task.downloadAsync();
        await check(token);
        return result;
      } catch (error) {
        await FileSystem.deleteAsync(local, { idempotent: true }).catch(() => {});
        throw error;
      }
    },
  };
}
