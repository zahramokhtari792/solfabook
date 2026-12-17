import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { X509Certificate } from 'node:crypto';

const STATUS_MARKER = '__SOLFABOOK_OTA_HTTP_STATUS__:';
const MAX_FILES_PER_REQUEST = 8;
const MAX_BATCH_BYTES = 24 * 1024 * 1024;

function curlConfigQuote(value) {
  return `"${String(value).replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/[\r\n]/g, '')}"`;
}

function curlExecutable() {
  return process.platform === 'win32' ? 'curl.exe' : 'curl';
}

function splitCurlResponse(stdout) {
  const markerIndex = stdout.lastIndexOf(STATUS_MARKER);
  if (markerIndex < 0) {
    throw new Error('cURL did not return an HTTP status marker.');
  }
  const body = stdout.slice(0, markerIndex);
  const statusText = stdout.slice(markerIndex + STATUS_MARKER.length).trim();
  const status = Number(statusText);
  if (!Number.isInteger(status)) {
    throw new Error(`Invalid HTTP status returned by cURL: ${statusText}`);
  }
  return { body, status };
}

function runCurlConfig(config, label) {
  const result = spawnSync(curlExecutable(), ['--config', '-'], {
    input: config,
    encoding: 'utf8',
    maxBuffer: 16 * 1024 * 1024,
    windowsHide: true,
  });

  if (result.error) {
    throw new Error(`Unable to run cURL for ${label}: ${result.error.message}`);
  }
  if (result.status !== 0) {
    const detail = (result.stderr || '').trim();
    throw new Error(`cURL failed for ${label}${detail ? `: ${detail}` : ''}`);
  }

  const response = splitCurlResponse(result.stdout || '');
  if (response.status < 200 || response.status >= 300) {
    throw new Error(`${label} returned HTTP ${response.status}: ${response.body.slice(0, 1200)}`);
  }
  return response.body;
}

function assertUapiSuccess(body, label, expectedFiles = null) {
  let payload;
  try {
    payload = JSON.parse(body);
  } catch {
    throw new Error(`${label} returned invalid JSON: ${body.slice(0, 800)}`);
  }

  // cPanel UAPI normally wraps the operation result in payload.result.
  // Some hosting layers return the same UAPI result fields at the top level.
  const result = payload?.result ?? payload;
  const status = result?.status ?? payload?.status;

  if (Number(status) !== 1) {
    const details = {
      topLevelKeys: Object.keys(payload || {}),
      topLevelStatus: payload?.status ?? null,
      topLevelErrors: payload?.errors ?? null,
      resultStatus: result?.status ?? null,
      resultErrors: result?.errors ?? null,
      resultMessages: result?.messages ?? null,
      resultWarnings: result?.warnings ?? null,
      data: result?.data ?? payload?.data ?? null,
      rawResponse: body.slice(0, 1800),
    };
    throw new Error(`${label} failed at UAPI level: ${JSON.stringify(details)}`);
  }

  if (expectedFiles !== null) {
    const data = result?.data ?? payload?.data;
    const uploads = data?.uploads;
    if (!Array.isArray(uploads) || uploads.length !== expectedFiles) {
      throw new Error(`${label} succeeded at UAPI level but did not return per-file upload results. Response: ${JSON.stringify({
        topLevelKeys: Object.keys(payload || {}),
        data: data ?? null,
        rawResponse: body.slice(0, 1800),
      })}`);
    }
    const failed = uploads.filter((item) => Number(item?.status) !== 1);
    if (failed.length > 0 || Number(data?.failed || 0) > 0 || Number(data?.succeeded || 0) !== expectedFiles) {
      const reasons = failed.map((item) => `${item?.file || 'unknown'}: ${item?.reason || 'upload failed'}`);
      throw new Error(`${label} had ${failed.length || data?.failed || 0} failed file(s): ${reasons.join('; ')}`);
    }
  }
  return result;
}

function cpanelConfig(env, url, method = 'GET') {
  const auth = `Authorization: cpanel ${env.CPANEL_USERNAME}:${env.CPANEL_API_TOKEN}`;
  return [
    `url = ${curlConfigQuote(url)}`,
    `request = ${curlConfigQuote(method)}`,
    `header = ${curlConfigQuote(auth)}`,
    'silent',
    'show-error',
    'connect-timeout = 20',
    'max-time = 180',
    `write-out = ${curlConfigQuote(`${STATUS_MARKER}%{http_code}`)}`,
  ].join('\n') + '\n';
}

function getApiBase(env) {
  const host = String(env.CPANEL_API_HOST || '').trim();
  const port = String(env.CPANEL_API_PORT || '2083').trim();
  if (!host || /[\s/:@?#]/.test(host)) throw new Error('CPANEL_API_HOST must be a hostname only (without scheme, port or path).');
  if (!/^\d{2,5}$/.test(port) || Number(port) !== 2083) throw new Error('CPANEL_API_PORT must be 2083 for secure cPanel UAPI.');
  if (!env.CPANEL_USERNAME || !env.CPANEL_API_TOKEN) throw new Error('CPANEL_USERNAME and CPANEL_API_TOKEN are required in .env.');
  return `https://${host}:${port}/execute`;
}

function validateRemoteDir(value) {
  const normalized = String(value || '').replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
  if (!normalized || normalized.split('/').some((part) => !part || part === '.' || part === '..')) {
    throw new Error('CPANEL_OTA_REMOTE_DIR must be a safe relative path such as public_html/ota.');
  }
  return normalized;
}

async function callUapiGet(env, endpoint, params) {
  const base = getApiBase(env);
  const url = new URL(`${base}/${endpoint}`);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, String(value));
  const body = runCurlConfig(cpanelConfig(env, url.toString()), `UAPI ${endpoint}`);
  let payload;
  try { payload = JSON.parse(body); } catch { throw new Error(`UAPI ${endpoint} returned invalid JSON: ${body.slice(0, 1000)}`); }

  // Standard cPanel UAPI wraps the function response in "result".
  // Some shared-hosting gateways expose the same result at the top level.
  return payload?.result ?? payload;
}

export async function readRemotePointer(env, remoteDir) {
  const directoryInfo = await callUapiGet(env, 'Fileman/get_file_information', { path: remoteDir });
  const absoluteDirectory = directoryInfo?.data?.fullpath;
  if (Number(directoryInfo?.status) !== 1 || typeof absoluteDirectory !== 'string' || !absoluteDirectory.startsWith('/')) {
    const errors = Array.isArray(directoryInfo?.errors) ? directoryInfo.errors.join('; ') : '';
    const details = {
      status: directoryInfo?.status ?? null,
      errors: directoryInfo?.errors ?? null,
      data: directoryInfo?.data ?? null,
      keys: directoryInfo && typeof directoryInfo === 'object' ? Object.keys(directoryInfo) : [],
    };
    throw new Error(`Unable to resolve the absolute OTA directory through cPanel UAPI${errors ? `: ${errors}` : ''}. Response: ${JSON.stringify(details)}. Check Fileman::get_file_information permissions and ensure CPANEL_OTA_REMOTE_DIR exists.`);
  }

  const result = await callUapiGet(env, 'Fileman/get_file_content', {
    dir: absoluteDirectory,
    file: 'current.json',
    to_charset: 'utf-8',
  });
  if (!result) throw new Error('UAPI Fileman/get_file_content returned no result.');
  if (Number(result.status) !== 1) {
    const errors = Array.isArray(result.errors) ? result.errors.join('; ') : '';
    if (/not found|does not exist|no such file|cannot find.*file|could not find.*file/i.test(errors)) return null;
    throw new Error(`Unable to read the current OTA pointer through cPanel UAPI${errors ? `: ${errors}` : ''}. Check Fileman::get_file_content permissions.`);
  }
  const content = result?.data?.content;
  if (typeof content !== 'string' || !content.trim()) {
    throw new Error('The remote current.json exists but is empty or unreadable. Refusing to overwrite it.');
  }
  try {
    const pointer = JSON.parse(content);
    if (!pointer?.releaseId || !pointer?.runtimeVersion || !pointer?.channel || !Array.isArray(pointer?.platforms)) {
      throw new Error('The remote current.json does not contain a valid OTA pointer.');
    }
    return { pointer, raw: content };
  } catch (error) {
    throw new Error(`The existing remote current.json is invalid. Refusing to overwrite an unreadable release pointer: ${error.message}`);
  }
}

async function uploadFilesToDirectory(env, remoteDirectory, files, overwrite = 0) {
  if (files.length === 0) return;
  const base = getApiBase(env);
  const url = new URL(`${base}/Fileman/upload_files`);
  url.searchParams.set('overwrite', String(overwrite));
  url.searchParams.set('permissions', '0644');

  const config = [
    ...cpanelConfig(env, url.toString(), 'POST').trimEnd().split('\n'),
    `form = ${curlConfigQuote(`dir=${remoteDirectory}`)}`,
  ];

  files.forEach((file, index) => {
    const absolutePath = path.resolve(file.localPath);
    const filename = file.remoteName || path.basename(file.localPath);
    if (!/^[A-Za-z0-9._-]+$/.test(filename) || filename === '.' || filename === '..') {
      throw new Error(`Unsafe remote filename: ${filename}`);
    }
    config.push(`form = ${curlConfigQuote(`file-${index + 1}=@${absolutePath};filename=${filename}`)}`);
  });

  const body = runCurlConfig(config.join('\n') + '\n', `UAPI upload to ${remoteDirectory}`);
  assertUapiSuccess(body, `Upload to ${remoteDirectory}`, files.length);
}

async function listFilesRecursively(root, current = root) {
  const entries = await fs.readdir(current, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const absolute = path.join(current, entry.name);
    if (entry.isDirectory()) {
      files.push(...await listFilesRecursively(root, absolute));
    } else if (entry.isFile()) {
      const relative = path.relative(root, absolute).split(path.sep).join('/');
      files.push({ localPath: absolute, relative, directory: path.posix.dirname(relative) === '.' ? '' : path.posix.dirname(relative), remoteName: path.posix.basename(relative) });
    }
  }
  return files;
}

async function uploadReleaseTree(env, stagingDir, remoteDir) {
  const allFiles = await listFilesRecursively(stagingDir);
  const releaseFiles = allFiles.filter((file) => file.relative !== 'current.json' && file.relative !== 'manifest.php' && file.relative !== '.htaccess');
  const groups = new Map();
  for (const file of releaseFiles) {
    const key = file.directory;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(file);
  }

  const directories = [...groups.keys()].sort((a, b) => {
    const depth = (value) => value ? value.split('/').length : 0;
    return depth(a) - depth(b) || a.localeCompare(b);
  });

  for (const directory of directories) {
    const files = groups.get(directory);
    let batch = [];
    let batchBytes = 0;
    for (const file of files) {
      const size = (await fs.stat(file.localPath)).size;
      if (batch.length > 0 && (batch.length >= MAX_FILES_PER_REQUEST || batchBytes + size > MAX_BATCH_BYTES)) {
        await uploadFilesToDirectory(env, directory ? `${remoteDir}/${directory}` : remoteDir, batch, 1);
        batch = [];
        batchBytes = 0;
      }
      batch.push(file);
      batchBytes += size;
    }
    if (batch.length > 0) {
      await uploadFilesToDirectory(env, directory ? `${remoteDir}/${directory}` : remoteDir, batch, 1);
    }
  }
}

async function uploadHostingFiles(env, stagingDir, remoteDir) {
  await uploadFilesToDirectory(env, remoteDir, [
    { localPath: path.join(stagingDir, 'manifest.php'), remoteName: 'manifest.php' },
    { localPath: path.join(stagingDir, '.htaccess'), remoteName: '.htaccess' },
  ], 1);
}

async function uploadPointer(env, remoteDir, localPath) {
  await uploadFilesToDirectory(env, remoteDir, [{ localPath, remoteName: 'current.json' }], 1);
}

async function mapWithConcurrency(items, concurrency, callback) {
  let next = 0;
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (true) {
      const index = next++;
      if (index >= items.length) return;
      await callback(items[index], index);
    }
  });
  await Promise.all(workers);
}

function extractSignature(headerValue) {
  if (!headerValue) throw new Error('Public manifest response is missing expo-signature.');
  const signature = /(?:^|,)\s*sig="([A-Za-z0-9+/=]+)"/.exec(headerValue)?.[1];
  const keyId = /(?:^|,)\s*keyid="([^"]+)"/.exec(headerValue)?.[1];
  const algorithm = /(?:^|,)\s*alg="([^"]+)"/.exec(headerValue)?.[1];
  if (!signature || keyId !== 'main' || algorithm !== 'rsa-v1_5-sha256') {
    throw new Error('Public manifest response has an unsupported expo-signature header.');
  }
  return Buffer.from(signature, 'base64');
}

async function verifyPublicPlatform({ baseUrl, platform, runtimeVersion, channel, releaseId, certificatePem, expectedManifestBytes }) {
  const url = `${baseUrl}/manifest.php`;
  const response = await fetch(url, {
    method: 'GET',
    headers: {
      Accept: 'application/json, application/expo+json',
      'expo-protocol-version': '1',
      'expo-platform': platform,
      'expo-runtime-version': runtimeVersion,
      'expo-channel-name': channel,
      'expo-expect-signature': 'sig, keyid="main", alg="rsa-v1_5-sha256"',
    },
    cache: 'no-store',
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`${platform} public manifest returned HTTP ${response.status}: ${body.slice(0, 500)}`);
  }

  const manifestText = await response.text();
  if (expectedManifestBytes && manifestText !== expectedManifestBytes.toString('utf8')) {
    throw new Error(`${platform} public manifest bytes differ from the locally signed manifest.`);
  }

  if (response.headers.get('expo-protocol-version') !== '1') throw new Error(`${platform} manifest has an invalid Expo protocol response header.`);
  if (!['application/json', 'application/expo+json'].includes((response.headers.get('content-type') || '').split(';', 1)[0].trim().toLowerCase())) {
    throw new Error(`${platform} manifest has an unsupported response Content-Type.`);
  }
  const signature = extractSignature(response.headers.get('expo-signature'));
  const certificate = new X509Certificate(certificatePem);
  const validSignature = crypto.verify('RSA-SHA256', Buffer.from(manifestText, 'utf8'), certificate.publicKey, signature);
  if (!validSignature) throw new Error(`${platform} manifest signature verification failed.`);

  const manifest = JSON.parse(manifestText);
  if (manifest.id !== releaseId || manifest.runtimeVersion !== runtimeVersion || manifest.metadata?.channel !== channel || manifest.metadata?.platform !== platform) {
    throw new Error(`${platform} manifest release/runtime/channel does not match the published pointer.`);
  }

  const assets = [manifest.launchAsset, ...(Array.isArray(manifest.assets) ? manifest.assets : [])];
  if (!manifest.launchAsset?.url || assets.length < 1) throw new Error(`${platform} manifest has no launch asset.`);
  const allowedPrefix = `${baseUrl}/releases/${releaseId}/${platform}/`;

  await mapWithConcurrency(assets, 6, async (asset) => {
    if (typeof asset.url !== 'string' || !asset.url.startsWith(allowedPrefix)) {
      throw new Error(`${platform} manifest contains an asset URL outside its immutable release directory.`);
    }
    const assetResponse = await fetch(asset.url, { cache: 'no-store' });
    if (!assetResponse.ok) throw new Error(`${platform} asset failed to download (${assetResponse.status}): ${asset.url}`);
    const bytes = Buffer.from(await assetResponse.arrayBuffer());
    const sha256 = crypto.createHash('sha256').update(bytes).digest('base64url');
    const md5 = crypto.createHash('md5').update(bytes).digest('hex');
    if (asset.hash !== sha256) throw new Error(`${platform} asset SHA-256 mismatch: ${asset.url}`);
    if (asset.key !== md5) throw new Error(`${platform} asset key mismatch: ${asset.url}`);
  });

  return { platform, assetCount: assets.length, manifestId: manifest.id };
}

async function verifyPointer({ baseUrl, pointer, certificatePem, stagingDir = null }) {
  const summaries = [];
  for (const platform of pointer.platforms) {
    const expectedPath = stagingDir ? path.join(stagingDir, 'releases', pointer.releaseId, platform, 'manifest.json') : null;
    const expectedBytes = expectedPath ? await fs.readFile(expectedPath) : null;
    summaries.push(await verifyPublicPlatform({
      baseUrl,
      platform,
      runtimeVersion: pointer.runtimeVersion,
      channel: pointer.channel,
      releaseId: pointer.releaseId,
      certificatePem,
      expectedManifestBytes: expectedBytes,
    }));
  }
  return summaries;
}

async function saveLocalPointer(pointerText, projectRoot) {
  const stateDir = path.join(projectRoot, '.ota-state');
  await fs.mkdir(stateDir, { recursive: true });
  const target = path.join(stateDir, 'previous-current.json');
  await fs.writeFile(target, pointerText, 'utf8');
  return target;
}

export async function uploadAndVerifyRelease({ env, projectRoot, stagingDir, baseUrl, pointer, certificatePem }) {
  const remoteDir = validateRemoteDir(env.CPANEL_OTA_REMOTE_DIR || 'public_html/ota');

  console.log('Uploading immutable release files to cPanel UAPI...');
  await uploadReleaseTree(env, stagingDir, remoteDir);

  // Resolve the cPanel home-relative upload directory to its absolute path,
  // then read the current pointer before replacing it.
  const previous = await readRemotePointer(env, remoteDir);
  if (previous?.raw) await saveLocalPointer(previous.raw, projectRoot);

  console.log('Uploading PHP manifest endpoint and .htaccess...');
  await uploadHostingFiles(env, stagingDir, remoteDir);

  const pointerPath = path.join(stagingDir, 'current.json');
  console.log('Publishing current.json last...');
  await uploadPointer(env, remoteDir, pointerPath);

  try {
    console.log('Verifying public manifests, signatures, bundles and assets...');
    const summaries = await verifyPointer({ baseUrl, pointer, certificatePem, stagingDir });
    return { summaries, rolledBack: false, previousPointerSaved: Boolean(previous?.raw) };
  } catch (verificationError) {
    if (previous?.raw) {
      console.error(`Post-publication verification failed: ${verificationError.message}`);
      console.error('Restoring the previous current.json pointer...');
      const rollbackFile = path.join(os.tmpdir(), `solfabook-ota-rollback-${Date.now()}.json`);
      await fs.writeFile(rollbackFile, previous.raw, 'utf8');
      try {
        await uploadPointer(env, remoteDir, rollbackFile);
        await verifyPointer({ baseUrl, pointer: previous.pointer, certificatePem });
        throw new Error(`New release verification failed and the previous release was restored successfully. Cause: ${verificationError.message}`);
      } finally {
        await fs.rm(rollbackFile, { force: true });
      }
    }
    throw new Error(`New release verification failed and no previous pointer was available for rollback. Cause: ${verificationError.message}`);
  }
}

export async function rollbackToPrevious({ env, projectRoot, baseUrl, certificatePem }) {
  const remoteDir = validateRemoteDir(env.CPANEL_OTA_REMOTE_DIR || 'public_html/ota');
  const previousPath = path.join(projectRoot, '.ota-state', 'previous-current.json');
  const previousRaw = await fs.readFile(previousPath, 'utf8').catch(() => null);
  if (!previousRaw) throw new Error('No saved previous pointer found at .ota-state/previous-current.json.');
  const previousPointer = JSON.parse(previousRaw);
  const current = await readRemotePointer(env, remoteDir);
  if (!current?.raw) throw new Error('Could not read the currently active pointer; refusing rollback without a recovery copy.');

  const tempCurrent = path.join(os.tmpdir(), `solfabook-ota-current-${Date.now()}.json`);
  await fs.writeFile(tempCurrent, current.raw, 'utf8');
  try {
    await uploadPointer(env, remoteDir, previousPath);
    await verifyPointer({ baseUrl, pointer: previousPointer, certificatePem });
    await fs.writeFile(previousPath, current.raw, 'utf8');
    return { restoredReleaseId: previousPointer.releaseId, savedForwardReleaseId: current.pointer.releaseId };
  } catch (error) {
    await uploadPointer(env, remoteDir, tempCurrent).catch(() => {});
    throw error;
  } finally {
    await fs.rm(tempCurrent, { force: true });
  }
}
