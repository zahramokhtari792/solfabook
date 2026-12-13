# SolfaBook self-hosted Expo OTA (solfa-book.com)

This implementation targets only the SolfaBook mobile repository and the Iran shared-hosting domain `https://solfa-book.com`. It uses Expo Updates Protocol v1, a PHP manifest endpoint, immutable static release files and cPanel UAPI over HTTPS port 2083. It does not use EAS Update, FTP, SSH or a Node server on the shared host.

## Current project baseline

- Expo SDK: 58 (`expo` `~58.0.21` in the repository at implementation time)
- React Native: `0.88.1`
- App version: `1.0.8`
- Existing Android versionCode: `25`
- OTA URL: `https://solfa-book.com/ota/manifest.php`
- Channel: `production`
- Initial OTA runtime: `1.0.8-native-ota1`

The app has no committed `android/` or `ios/` native project directories. EAS Build/CNG remains the existing native build route. The first OTA-enabled binary must be built and distributed before any user can receive a remote update.

## 1. Install the SDK 58-compatible native package

From the project root, on the feature branch:

```bash
npm run ota:install
```

This runs `npx expo install expo-updates`, which selects the version compatible with SDK 58 and updates both `package.json` and `package-lock.json`. Commit the generated lockfile after verifying it. The expected SDK 58 package line is `~58.0.23`.

Then install dependencies if needed:

```bash
npm install
```

## 2. Generate signing keys once

```bash
npm run ota:keys
```

The private key is written outside the repository to `../solfabook-ota-keys/private-key.pem`; the public certificate is written to `certs/certificate.pem`. Commit only the public certificate. Never send the private key or cPanel token in chat, email, GitHub or the hosting document root.

The Expo key generator requires **both** the key output directory and certificate output directory to be empty. Do not add a README or other file under `certs/` before running the command.

Back up the private key in a secure password manager or encrypted secret store. Do not run key generation again once the OTA-enabled binary is distributed.

## 3. Configure local cPanel credentials

Copy `.env.example` to `.env` and set:

- `CPANEL_API_HOST`: cPanel server hostname (hostname only; no scheme, port or path).
- `CPANEL_USERNAME`: cPanel account username.
- `CPANEL_API_TOKEN`: API token created in cPanel → Security → Manage API Tokens.
- `OTA_PRIVATE_KEY_PATH`: path to the private key outside the repository.

Do not change `OTA_BASE_URL`, `OTA_CHANNEL` or `OTA_RUNTIME_VERSION` without updating the matching native app configuration. `.env` is ignored by Git.

The token must be allowed to use `Fileman::upload_files` and the read-only `Fileman::get_file_information` and `Fileman::get_file_content` operations. The uploader resolves the home-relative upload directory to its absolute path before reading `current.json`, because `get_file_content` expects an absolute directory path. The uploader validates HTTP status, UAPI status and every per-file upload result. TLS certificate verification remains enabled; the implementation never uses `curl -k`.

## 4. Deploy the PHP endpoint once

The publisher uploads `ota-hosting/manifest.php` and `ota-hosting/.htaccess` automatically. The cPanel UAPI uploader creates the target directory when required. The expected remote directory is `public_html/ota`.

The endpoint:

- accepts GET requests only;
- validates protocol version, platform, runtime, channel and signature expectation;
- reads the server-side `current.json` pointer;
- returns the original signed manifest bytes without re-serializing them;
- returns the `expo-signature` header for `keyid=main` and `rsa-v1_5-sha256`;
- denies direct HTTP access to `current.json`, manifest JSON and signature files;
- leaves launch bundles and assets publicly downloadable with immutable cache headers.

Use PHP 8.3 or newer on the shared host where available (PHP 8.2 is the minimum code target). Apache/LiteSpeed `.htaccess` support and the cPanel File Storage role must be enabled.

Run the local PHP manifest endpoint test (requires PHP CLI) with `npm run ota:test:manifest` before the first build.

## 5. Build and distribute the first OTA-enabled native binary

Before building, confirm `certs/certificate.pem` exists and the `.env` runtime matches `app.json`.

Build the native binaries using the existing EAS profiles (or the team's established native build process). The first Android binary must use a versionCode higher than the already distributed `25` before submitting it to Google Play. Set the iOS buildNumber according to the current App Store/TestFlight sequence; it was not present in the repository config at the time this branch was created, so do not guess it.

The new native binary embeds:

- the custom OTA URL;
- channel `production`;
- runtime `1.0.8-native-ota1`;
- the public code-signing certificate.

Install and test the new release binary on real Android and iOS devices. Expo Go and a Metro development session do not validate production OTA behavior.

## 6. Prepare and publish JavaScript and asset updates

The preparation command creates both local output folders without uploading anything:

```bash
npm run ota:prepare
```

It creates:

- `dist/ota-export/`: raw Expo export for Android and iOS, including `metadata.json`.
- `dist/ota-upload/`: immutable release bundles/assets, signed Android/iOS manifests, `manifest.php`, `.htaccess` and `current.json`.

Preparation requires the four OTA values in `.env` (`OTA_BASE_URL`, `OTA_CHANNEL`, `OTA_RUNTIME_VERSION`, `OTA_PRIVATE_KEY_PATH`) and the existing matching public certificate. cPanel credentials are not used by this preparation-only command. After checking the generated package and configuring cPanel credentials in `.env`, publish the prepared release through the full workflow:

```bash
npm run ota:publish
```

The publishing command repeats the preparation from a clean output directory and then uploads and verifies the release.

The full publishing command:

1. validates the app config, runtime, certificate and private key;
2. runs `npx expo export --platform all`;
3. reads Expo SDK 58 `dist/metadata.json` for Android and iOS;
4. copies bundles and assets into a unique immutable release directory;
5. calculates SHA-256 Base64URL integrity hashes and MD5 asset keys from the exact bytes uploaded (matching the Expo custom-server reference implementation);
6. creates and signs separate Android/iOS manifests;
7. uploads release files with cPanel UAPI;
8. uploads `manifest.php` and `.htaccess`;
9. uploads `current.json` last with overwrite enabled;
10. fetches both public manifests, verifies their signatures, downloads every referenced asset and checks its SHA-256 and MD5 key.

The private key and cPanel token are never printed by the scripts.

## 7. Rollback

After a successful publication, the previous valid `current.json` is saved locally at `.ota-state/previous-current.json` when the cPanel account allows the uploader to read it. If post-publication verification fails, the publisher attempts to restore that pointer automatically.

For a deliberate rollback after a successful publication:

```bash
npm run ota:rollback
```

The command restores the saved pointer, verifies the restored release and swaps the local saved pointer so the former active release remains available for forward recovery. Rollback only changes the pointer; it does not delete release files.

## 8. Runtime and native-change policy

Keep `OTA_RUNTIME_VERSION` and `expo.runtimeVersion` identical. Do not change the runtime for JavaScript-only updates. Increment the runtime and build/distribute a new native binary for native module/dependency changes, permissions, entitlements, native configuration, Expo SDK/React Native compatibility changes or changes to the embedded updates configuration/trusted certificate.

When the runtime changes, update both `app.json` and `.env` before publishing. Old binaries must never receive a release built for an incompatible native runtime.

## 9. Important operational notes

- This branch targets only `solfa-book.com`; the European `solfabook.com` host is intentionally out of scope.
- Release files are immutable and are not deleted by publishing or rollback.
- The shared host must have enough storage and upload quota for current and retained releases.
- UAPI's `Fileman::upload_files` creates a target directory if it does not exist. Large file groups are batched to reduce timeout and request-size problems.
- The first OTA-enabled native binary is a mandatory one-time step. Previously installed binaries that do not embed `expo-updates`, the URL, runtime and certificate cannot receive these OTA updates.
- The app currently has Android versionCode 25 and no explicit iOS buildNumber in `app.json`; update those store build numbers according to the release history before distributing the first OTA-enabled native build.
