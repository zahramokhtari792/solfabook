import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { uploadAndVerifyRelease } from './cpanel-upload.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

async function loadEnv() {
  const text = await fs.readFile(path.join(ROOT, '.env'), 'utf8').catch((error) => {
    if (error.code === 'ENOENT') throw new Error('Copy .env.example to .env and configure cPanel credentials first.');
    throw error;
  });
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const i = line.indexOf('=');
    if (i < 1) continue;
    const key = line.slice(0, i).trim();
    let value = line.slice(i + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
    if (process.env[key] === undefined) process.env[key] = value;
  }
}

function required(name) {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} is missing in .env.`);
  return value;
}

function runNpx(args) {
  const command = process.platform === 'win32' ? 'npx.cmd' : 'npx';
  const result = spawnSync(command, args, { cwd: ROOT, stdio: 'inherit', shell: process.platform === 'win32', windowsHide: true });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`Expo export failed with exit code ${result.status}.`);
}

function safeFile(root, relative) {
  const full = path.resolve(root, relative);
  if (full !== root && !full.startsWith(`${root}${path.sep}`)) throw new Error(`Unsafe Expo metadata path: ${relative}`);
  return full;
}

function mime(ext) {
  return ({ png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', svg: 'image/svg+xml', ttf: 'font/ttf', otf: 'font/otf', woff: 'font/woff', woff2: 'font/woff2', mp4: 'video/mp4', mp3: 'audio/mpeg', m4a: 'audio/mp4', json: 'application/json' })[ext] || 'application/octet-stream';
}

function assetInfo(bytes, url, ext, launch = false) {
  const item = {
    hash: crypto.createHash('sha256').update(bytes).digest('base64url'),
    key: crypto.createHash('md5').update(bytes).digest('hex'),
    contentType: launch ? 'application/javascript' : mime(ext),
    url,
  };
  if (!launch) item.fileExtension = `.${ext}`;
  return item;
}

async function main() {
  await loadEnv();
  const base = new URL(required('OTA_BASE_URL'));
  if (base.protocol !== 'https:' || base.hostname !== 'solfa-book.com' || base.pathname.replace(/\/+$/, '') !== '/ota' || base.search || base.hash) {
    throw new Error('OTA_BASE_URL must be https://solfa-book.com/ota.');
  }
  const baseUrl = base.toString().replace(/\/+$/, '');
  const channel = required('OTA_CHANNEL');
  if (!/^[a-z0-9][a-z0-9._-]{0,63}$/i.test(channel)) throw new Error('Invalid OTA_CHANNEL.');
  const runtime = required('OTA_RUNTIME_VERSION');
  const app = JSON.parse(await fs.readFile(path.join(ROOT, 'app.json'), 'utf8')).expo;
  if (app.runtimeVersion !== runtime || app.updates?.url !== `${baseUrl}/manifest.php` || app.updates?.requestHeaders?.['expo-channel-name'] !== channel) {
    throw new Error('app.json URL, channel and runtimeVersion must match .env exactly.');
  }
  if (app.updates?.codeSigningMetadata?.keyid !== 'main' || app.updates?.codeSigningMetadata?.alg !== 'rsa-v1_5-sha256') throw new Error('Invalid codeSigningMetadata in app.json.');

  const keyPath = path.resolve(ROOT, required('OTA_PRIVATE_KEY_PATH'));
  const certPath = path.resolve(ROOT, app.updates.codeSigningCertificate);
  const [keyPem, certPem] = await Promise.all([
    fs.readFile(keyPath, 'utf8').catch(() => { throw new Error('Private key missing. Run npm run ota:keys and set OTA_PRIVATE_KEY_PATH.'); }),
    fs.readFile(certPath, 'utf8').catch(() => { throw new Error('Public certificate missing. Run npm run ota:keys and commit certs/certificate.pem.'); }),
  ]);
  const privateKey = crypto.createPrivateKey(keyPem);
  const certificate = new crypto.X509Certificate(certPem);
  const challenge = crypto.randomBytes(32);
  if (privateKey.asymmetricKeyType !== 'rsa' || !crypto.verify('RSA-SHA256', challenge, certificate.publicKey, crypto.sign('RSA-SHA256', challenge, privateKey))) {
    throw new Error('OTA private key does not match certs/certificate.pem.');
  }

  const exportDir = path.join(ROOT, 'dist', 'ota-export');
  const stage = path.join(ROOT, 'dist', 'ota-upload');
  await fs.rm(exportDir, { recursive: true, force: true });
  await fs.rm(stage, { recursive: true, force: true });
  await fs.mkdir(exportDir, { recursive: true });
  await fs.mkdir(stage, { recursive: true });
  runNpx(['expo', 'export', '--platform', 'all', '--output-dir', exportDir, '--clear']);

  const metadata = JSON.parse(await fs.readFile(path.join(exportDir, 'metadata.json'), 'utf8'));
  if (metadata.version !== 0 || metadata.bundler !== 'metro') throw new Error('Unsupported Expo SDK 58 metadata.json format.');
  const releaseId = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  const releaseRoot = path.join(stage, 'releases', releaseId);
  await fs.mkdir(releaseRoot, { recursive: true });
  const expoClient = structuredClone(app);
  delete expoClient.updates.codeSigningCertificate;
  delete expoClient.updates.codeSigningMetadata;

  for (const platform of ['android', 'ios']) {
    const info = metadata.fileMetadata?.[platform];
    if (!info?.bundle || !Array.isArray(info.assets)) throw new Error(`Missing ${platform} bundle/assets in Expo metadata.`);
    const dir = path.join(releaseRoot, platform);
    const assetsDir = path.join(dir, 'assets');
    await fs.mkdir(assetsDir, { recursive: true });
    const bundle = await fs.readFile(safeFile(exportDir, info.bundle));
    await fs.writeFile(path.join(dir, 'launch.bundle'), bundle);
    const launchAsset = assetInfo(bundle, `${baseUrl}/releases/${releaseId}/${platform}/launch.bundle`, 'bundle', true);
    const assets = [];
    const seen = new Set();
    for (const asset of info.assets) {
      if (typeof asset?.path !== 'string' || typeof asset?.ext !== 'string') throw new Error(`Invalid ${platform} asset metadata.`);
      const ext = asset.ext.replace(/^\./, '').toLowerCase();
      if (!/^[a-z0-9]{1,12}$/.test(ext)) throw new Error(`Invalid asset extension: ${asset.ext}`);
      const bytes = await fs.readFile(safeFile(exportDir, asset.path));
      const key = crypto.createHash('md5').update(bytes).digest('hex');
      const name = `${key}.${ext}`;
      if (seen.has(name)) continue;
      seen.add(name);
      await fs.writeFile(path.join(assetsDir, name), bytes);
      assets.push(assetInfo(bytes, `${baseUrl}/releases/${releaseId}/${platform}/assets/${name}`, ext));
    }
    const manifest = { id: releaseId, createdAt, runtimeVersion: runtime, launchAsset, assets, metadata: { channel, platform }, extra: { expoClient } };
    const bytes = Buffer.from(JSON.stringify(manifest), 'utf8');
    const signature = crypto.sign('RSA-SHA256', bytes, privateKey).toString('base64');
    await fs.writeFile(path.join(dir, 'manifest.json'), bytes);
    await fs.writeFile(path.join(dir, 'manifest.sig'), signature, 'utf8');
    console.log(`${platform}: ${assets.length} assets, ${bundle.length} bundle bytes`);
  }

  const pointer = { schemaVersion: 1, releaseId, runtimeVersion: runtime, channel, createdAt, platforms: ['android', 'ios'] };
  await fs.writeFile(path.join(stage, 'current.json'), `${JSON.stringify(pointer, null, 2)}\n`, 'utf8');
  await fs.copyFile(path.join(ROOT, 'ota-hosting', 'manifest.php'), path.join(stage, 'manifest.php'));
  await fs.copyFile(path.join(ROOT, 'ota-hosting', '.htaccess'), path.join(stage, '.htaccess'));
  if (process.argv.includes('--prepare-only')) {
    console.log('OTA export and upload package prepared successfully.');
    console.log(`Expo export: ${path.relative(ROOT, exportDir)}`);
    console.log(`Upload package: ${path.relative(ROOT, stage)}`);
    console.log('No files were uploaded to cPanel.');
    return;
  }

  const result = await uploadAndVerifyRelease({ env: process.env, projectRoot: ROOT, stagingDir: stage, baseUrl, pointer, certificatePem: certPem });
  console.log(`OTA release ${releaseId} published and verified for ${result.summaries.map((x) => x.platform).join(', ')}.`);
}

main().catch((error) => {
  console.error(`OTA publish failed: ${error.message}`);
  process.exitCode = 1;
});
