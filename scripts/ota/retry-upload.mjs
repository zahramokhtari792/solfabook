import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { uploadAndVerifyRelease } from './cpanel-upload.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

async function loadEnv() {
  const text = await fs.readFile(path.join(ROOT, '.env'), 'utf8');
  for (const raw of text.split(/\\r?\\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const i = line.indexOf('=');
    if (i < 1) continue;
    const key = line.slice(0, i).trim();
    let value = line.slice(i + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = value;
  }
}

function required(name) {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} is missing in .env.`);
  return value;
}

async function main() {
  await loadEnv();

  const base = new URL(required('OTA_BASE_URL'));
  if (
    base.protocol !== 'https:' ||
    base.hostname !== 'solfa-book.com' ||
    base.pathname.replace(/\\/+$/, '') !== '/ota' ||
    base.search ||
    base.hash
  ) {
    throw new Error('OTA_BASE_URL must be https://solfa-book.com/ota.');
  }

  const app = JSON.parse(await fs.readFile(path.join(ROOT, 'app.json'), 'utf8')).expo;
  const pointerPath = path.join(ROOT, 'dist', 'ota-upload', 'current.json');
  const stagingDir = path.dirname(pointerPath);
  const pointer = JSON.parse(await fs.readFile(pointerPath, 'utf8'));
  const runtime = required('OTA_RUNTIME_VERSION');
  const channel = required('OTA_CHANNEL');

  if (pointer.runtimeVersion !== runtime || pointer.channel !== channel) {
    throw new Error('Existing dist/ota-upload release does not match OTA_RUNTIME_VERSION and OTA_CHANNEL in .env.');
  }
  if (app.runtimeVersion !== runtime || app.updates?.requestHeaders?.['expo-channel-name'] !== channel) {
    throw new Error('app.json runtime/channel does not match .env.');
  }

  const certificatePath = path.resolve(ROOT, app.updates.codeSigningCertificate);
  const certificatePem = await fs.readFile(certificatePath, 'utf8');

  console.log(`Retrying upload of existing OTA release ${pointer.releaseId}; Expo export will NOT run again.`);
  const result = await uploadAndVerifyRelease({
    env: process.env,
    projectRoot: ROOT,
    stagingDir,
    baseUrl: base.toString().replace(/\\/+$/, ''),
    pointer,
    certificatePem,
  });

  console.log(`OTA release ${pointer.releaseId} published and verified for ${result.summaries.map((item) => item.platform).join(', ')}.`);
}

main().catch((error) => {
  console.error(`OTA upload retry failed: ${error.message}`);
  process.exitCode = 1;
});
