# SolfaBook OTA signing certificate

Run `npm run ota:keys` once after installing `expo-updates`.

The command writes:

- `certs/certificate.pem` — public certificate; this file is committed with the OTA-enabled native app configuration.
- `../solfabook-ota-keys/private-key.pem` — private signing key; keep it outside this repository and never upload it to cPanel.
- `../solfabook-ota-keys/public-key.pem` — public key reference; it can also remain outside the repository.

Back up the private key securely. Do not regenerate it after an OTA-enabled binary has been distributed. Losing or replacing it requires a new native build with a new trusted certificate.
