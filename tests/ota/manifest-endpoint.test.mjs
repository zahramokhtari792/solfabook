import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const PROJECT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

async function getFreePort() {
  const server = net.createServer();
  server.listen(0, '127.0.0.1');
  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  const port = server.address().port;
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  return port;
}

async function waitForHttp(url, processHandle, getLogs) {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    if (processHandle.exitCode !== null) {
      throw new Error('PHP server exited before becoming ready: ' + getLogs());
    }
    try {
      await fetch(url, { signal: AbortSignal.timeout(500) });
      return;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }
  throw new Error('PHP server did not become ready: ' + getLogs());
}

test('self-hosted OTA PHP endpoint serves the exact signed Expo manifest and validates requests', async (t) => {
  const phpPath = path.join(PROJECT_ROOT, 'ota-hosting', 'manifest.php');
  const fixtureRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'solfabook-ota-manifest-'));
  const releaseId = crypto.randomUUID();
  const runtimeVersion = '1.0.8-native-ota1';
  const channel = 'production';
  const platform = 'android';
  const keyPair = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const bundle = Buffer.from('console.log("SolfaBook OTA manifest test");');
  const manifest = {
    id: releaseId,
    createdAt: new Date().toISOString(),
    runtimeVersion,
    launchAsset: {
      hash: crypto.createHash('sha256').update(bundle).digest('base64url'),
      key: crypto.createHash('md5').update(bundle).digest('hex'),
      contentType: 'application/javascript',
      url: 'https://solfa-book.com/ota/releases/' + releaseId + '/' + platform + '/launch.bundle',
    },
    assets: [],
    metadata: { channel, platform },
    extra: { expoClient: {} },
  };
  const manifestBytes = Buffer.from(JSON.stringify(manifest), 'utf8');
  const signature = crypto.sign('RSA-SHA256', manifestBytes, keyPair.privateKey).toString('base64');
  const releaseDirectory = path.join(fixtureRoot, 'releases', releaseId, platform);

  await fs.mkdir(releaseDirectory, { recursive: true });
  await fs.copyFile(phpPath, path.join(fixtureRoot, 'manifest.php'));
  await fs.writeFile(path.join(fixtureRoot, 'current.json'), JSON.stringify({
    schemaVersion: 1,
    releaseId,
    runtimeVersion,
    channel,
    platforms: ['android', 'ios'],
  }));
  await fs.writeFile(path.join(releaseDirectory, 'manifest.json'), manifestBytes);
  await fs.writeFile(path.join(releaseDirectory, 'manifest.sig'), signature, 'utf8');

  const port = await getFreePort();
  const server = spawn('php', ['-S', '127.0.0.1:' + port, '-t', fixtureRoot], { stdio: ['ignore', 'pipe', 'pipe'] });
  let logs = '';
  server.stdout.on('data', (chunk) => { logs += chunk.toString(); });
  server.stderr.on('data', (chunk) => { logs += chunk.toString(); });
  const endpoint = 'http://127.0.0.1:' + port + '/manifest.php';

  t.after(async () => {
    if (server.exitCode === null) server.kill('SIGTERM');
    await fs.rm(fixtureRoot, { recursive: true, force: true });
  });

  await waitForHttp(endpoint, server, () => logs);

  const requestHeaders = {
    Accept: 'application/expo+json, application/json, multipart/mixed',
    'expo-protocol-version': '1',
    'expo-platform': platform,
    'expo-runtime-version': runtimeVersion,
    'expo-channel-name': channel,
    'expo-expect-signature': 'sig, keyid="main", alg="rsa-v1_5-sha256"',
  };

  const response = await fetch(endpoint, { headers: requestHeaders });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('expo-protocol-version'), '1');
  assert.equal(response.headers.get('expo-sfv-version'), '0');
  assert.equal(response.headers.get('expo-manifest-filters'), 'channel="production"');
  assert.equal(response.headers.get('content-type').split(';', 1)[0], 'application/expo+json');

  const returnedBytes = Buffer.from(await response.arrayBuffer());
  assert.deepEqual(returnedBytes, manifestBytes, 'PHP must return the original signed bytes without re-serialization');
  const signatureHeader = response.headers.get('expo-signature') || '';
  const signatureMatch = /(?:^|,)\s*sig="([A-Za-z0-9+/=]+)"/.exec(signatureHeader);
  assert.ok(signatureMatch, 'Expo signature response header must contain a string signature');
  assert.equal(signatureHeader.includes('keyid="main"'), true);
  assert.equal(signatureHeader.includes('alg="rsa-v1_5-sha256"'), true);
  assert.equal(crypto.verify('RSA-SHA256', returnedBytes, keyPair.publicKey, Buffer.from(signatureMatch[1], 'base64')), true);

  const weightedAccept = await fetch(endpoint, {
    headers: { ...requestHeaders, Accept: 'application/json;q=0.4, application/expo+json;q=0.9' },
  });
  assert.equal(weightedAccept.status, 200);
  assert.equal(weightedAccept.headers.get('content-type').split(';', 1)[0], 'application/expo+json');

  const zeroQuality = await fetch(endpoint, {
    headers: { ...requestHeaders, Accept: 'application/expo+json;q=0, application/json;q=0' },
  });
  assert.equal(zeroQuality.status, 406);

  const wrongRuntime = await fetch(endpoint, {
    headers: { ...requestHeaders, 'expo-runtime-version': 'incompatible-runtime' },
  });
  assert.equal(wrongRuntime.status, 404);

  const wrongSignatureExpectation = await fetch(endpoint, {
    headers: { ...requestHeaders, 'expo-expect-signature': 'sig, keyid="other", alg="rsa-v1_5-sha256"' },
  });
  assert.equal(wrongSignatureExpectation.status, 400);

  const post = await fetch(endpoint, { method: 'POST', headers: requestHeaders });
  assert.equal(post.status, 405);
});
