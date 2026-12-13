import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { rollbackToPrevious } from './cpanel-upload.mjs';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(SCRIPT_DIR, '../..');

async function loadDotEnv() {
  const content = await fs.readFile(path.join(PROJECT_ROOT, '.env'), 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const separator = line.indexOf('=');
    if (separator <= 0) continue;
    const key = line.slice(0, separator).trim();
    let value = line.slice(separator + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
    if (process.env[key] === undefined) process.env[key] = value;
  }
}

async function main() {
  await loadDotEnv();
  const appConfig = JSON.parse(await fs.readFile(path.join(PROJECT_ROOT, 'app.json'), 'utf8'));
  const certificatePath = path.resolve(PROJECT_ROOT, appConfig.expo.updates.codeSigningCertificate);
  const certificatePem = await fs.readFile(certificatePath, 'utf8');
  const parsedBaseUrl = new URL(process.env.OTA_BASE_URL || '');
  if (parsedBaseUrl.protocol !== 'https:' || parsedBaseUrl.hostname !== 'solfa-book.com' || parsedBaseUrl.pathname.replace(/\/+$/, '') !== '/ota' || parsedBaseUrl.search || parsedBaseUrl.hash) {
    throw new Error('OTA_BASE_URL must be https://solfa-book.com/ota.');
  }
  const baseUrl = parsedBaseUrl.toString().replace(/\/+$/, '');

  const result = await rollbackToPrevious({
    env: process.env,
    projectRoot: PROJECT_ROOT,
    baseUrl,
    certificatePem,
  });
  console.log('OTA rollback completed and verified.');
  console.log(`Restored release: ${result.restoredReleaseId}`);
  console.log(`Saved former active release for forward recovery: ${result.savedForwardReleaseId}`);
}

main().catch((error) => {
  console.error(`OTA rollback failed: ${error.message}`);
  process.exitCode = 1;
});
