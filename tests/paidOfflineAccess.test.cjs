const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

// Load the actual service with in-memory AsyncStorage and Expo FS substitutes.
function fixture() {
    const strip = source => source.replace(/^import .*?;\r?\n/gm, '').replace(/^export /gm, '');
    const serviceSource = strip(fs.readFileSync(path.join(__dirname, '../services/offlineSubscription.js'), 'utf8'));
    const jobsSource = strip(fs.readFileSync(path.join(__dirname, '../services/offlineDownloadJobs.js'), 'utf8'));
    const storage = new Map([['userToken', 'A']]);
    const disk = new Map();
    const AsyncStorage = {
        getItem: async key => storage.get(key) ?? null,
        setItem: async (key, value) => { storage.set(key, value); },
        removeItem: async key => storage.delete(key),
    };
    const FileSystem = {
        documentDirectory: 'file:///docs/',
        getInfoAsync: async key => ({ exists: disk.has(key), size: disk.get(key) || 0, uri: key }),
        makeDirectoryAsync: async () => {},
        writeAsStringAsync: async (key, value) => disk.set(key, value.length),
        deleteAsync: async key => {
            for (const entry of [...disk.keys()]) {
                if (entry === key || entry.startsWith(key.endsWith('/') ? key : key + '/')) disk.delete(entry);
            }
        },
        moveAsync: async ({ from, to }) => {
            if (!disk.has(from)) throw new Error('missing source');
            disk.set(to, disk.get(from));
            disk.delete(from);
        },
        createDownloadResumable: (_remote, key, _options, progress) => ({
            cancelAsync: async () => {},
            downloadAsync: async () => {
                disk.set(key, 30);
                progress?.({ totalBytesExpectedToWrite: 30, totalBytesWritten: 30 });
                return { status: 200, uri: key };
            },
        }),
    };
    const names = ['resolveDownloadAccess', 'OFFLINE_QUERY_KEYS', 'isOfflineSubscriptionValid', 'ownsPaidFile', 'ownsPaidMedia',
        'isPaidCachePath', 'libraryCacheDirectory', 'paidCachePathAllowed', 'filterOfflineQueryData',
        'assertLibraryDownloadAccess', 'readOfflineSubscription', 'saveOfflineSubscription',
        'forgetPaidFile', 'purgeOfflineMedia', 'createOfflineDownloadResumable',
        'subscribeOfflineMediaPurge', 'assertOfflineSubscriptionValid'];
    const service = new Function('AsyncStorage', 'FileSystem', serviceSource + '\nreturn {' + names.join(',') + '};')(AsyncStorage, FileSystem);
    const jobs = new Function('FileSystem', ...names, jobsSource + '\nreturn {downloadLibraryFile,cancelAllOfflineDownloadJobs,runOfflineDownload,getOfflineDownloadState};')(FileSystem, ...names.map(name => service[name]));
    return { storage, disk, service, jobs };
}

test('download refreshes expired access before directing users to checkout', async () => {
    const { service: s } = fixture();
    const expired = { token: 'A', expiresAt: Date.now() - 1000 };
    const check = refresh => s.resolveDownloadAccess(expired, 'A', 'file:///docs/audio-cache/test.mp3', refresh);
    assert.equal(await check(async () => { throw Error('offline'); }), 'unverified');
    assert.equal(await check(async () => ({ active_subscription: 0 })), 'subscribe');
    assert.equal(await check(async () => ({ active_subscription: 1, is_offline_mode: 0 })), 'missingLicense');
    assert.equal(await check(async () => ({ active_subscription: 1, is_offline_mode: 1 })), 'missingLicense');
    assert.equal(await check(async () => {
        const user = { id: 1, active_subscription: 1, is_offline_mode: 1,
            offline_access_expires_at: new Date(Date.now() + 60000).toISOString() };
        await s.saveOfflineSubscription(user, 'A');
        return user;
    }), 'allowed');
    assert.equal(await s.assertOfflineSubscriptionValid(), 'A');
});

test('paid purchase without subscription: migrate, download, filter, revoke and isolate accounts', async () => {
    const { storage, disk, service: s, jobs } = fixture();
    storage.set('offline-subscription-v1', JSON.stringify({ token: 'A', expiresAt: Date.now() - 1 }));
    disk.set('file:///docs/pdf-cache/10_book.pdf', 100);
    disk.set('file:///docs/pdf-cache/10_book.pdf.complete', 2);
    disk.set('file:///docs/audio-cache/21_track.mp3', 60);
    disk.set('file:///docs/audio-cache/21_track.mp3.complete', 2);
    disk.set('file:///docs/audio-cache/22_free.mp3', 70);
    disk.set('file:///docs/audio-cache/22_free.mp3.complete', 2);
    const license = await s.saveOfflineSubscription({
        id: 1, is_offline_mode: 0, paid_offline_files: { 10: true, 20: [21] },
        paid_offline_media: [
            { file_id: 10, id: 11, type: 'pdf', file_path: 'files/book.pdf' },
            { file_id: 20, id: 21, type: 'audio', file_path: 'files/track.mp3' },
            { file_id: 20, id: 22, type: 'audio', file_path: 'files/free.mp3' },
        ],
    }, 'A');
    const pdf = s.libraryCacheDirectory(license, 'A', 10, 11, 'pdf') + '10_book.pdf';
    const audio = s.libraryCacheDirectory(license, 'A', 20, 21, 'audio') + '21_track.mp3';
    const free = s.libraryCacheDirectory(license, 'A', 20, 22, 'audio') + '22_free.mp3';
    assert.equal(s.isOfflineSubscriptionValid(license, 'A'), false);
    assert.equal(s.ownsPaidFile(license, 'A', 10), true);
    assert.equal(s.ownsPaidMedia(license, 'A', 20, 21), true);
    assert.equal(s.ownsPaidMedia(license, 'A', 20, 22), false);
    assert.ok(disk.has(pdf) && disk.has(pdf + '.complete') && disk.has(audio));
    assert.ok(disk.has(free));
    assert.equal(s.paidCachePathAllowed(license, 'B', pdf), false);
    assert.equal(s.paidCachePathAllowed(license, 'A', 'file:///docs/paid-media/1/20/22/audio/free.mp3'), false);
    await s.assertLibraryDownloadAccess(null, pdf);
    await assert.rejects(() => s.assertLibraryDownloadAccess(null, free));
    const filtered = s.filterOfflineQueryData(['music-player-files', 20, 'album-tracks-v2', 'A'], { audio: [{ id: 21 }, { id: 22 }] }, license, 'A', false);
    assert.deepEqual(filtered.audio, [{ id: 21 }]);
    assert.deepEqual(s.filterOfflineQueryData(['my-files', 'A'], [{ id: 10 }, { id: 30 }], license, 'A', false), [{ id: 10 }]);
    assert.equal(s.filterOfflineQueryData(['my-files', 'B'], [{ id: 10 }], license, 'A', false), undefined);
    await s.purgeOfflineMedia();
    assert.ok(disk.has(pdf) && disk.has(audio) && !disk.has(free));
    const video = s.libraryCacheDirectory(license, 'A', 10, 12, 'video') + '12_video.mp4';
    await jobs.downloadLibraryFile('https://example.test/video', video);
    assert.ok(disk.has(video));
    assert.equal(jobs.getOfflineDownloadState(video).status, 'complete');
    await s.forgetPaidFile('A', 10);
    assert.ok(!disk.has(pdf) && !disk.has(video));
    await assert.rejects(() => s.assertLibraryDownloadAccess(null, pdf));
    storage.set('userToken', 'B');
    await assert.rejects(() => s.assertLibraryDownloadAccess(null, audio));
});

test('ordinary subscription access remains available until expiry', async () => {
    const { service: s, jobs, disk } = fixture();
    const expiration = new Date(Date.now() + 60000).toISOString();
    await s.saveOfflineSubscription({ id: 1, is_offline_mode: 1, offline_access_expires_at: expiration, paid_offline_files: {} }, 'A');
    const temporary = 'file:///docs/audio-cache/1_track.mp3';
    await jobs.downloadLibraryFile('https://example.test/audio', temporary);
    assert.ok(disk.has(temporary));
    await s.saveOfflineSubscription({ id: 1, is_offline_mode: 0, paid_offline_files: {} }, 'A');
    await assert.rejects(() => s.assertLibraryDownloadAccess(null, temporary));
    await s.purgeOfflineMedia();
    assert.equal(disk.has(temporary), false);
});
