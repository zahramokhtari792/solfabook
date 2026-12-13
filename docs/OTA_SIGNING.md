# SolfaBook OTA signing certificate

Generate the signing material once, after installing the SDK-compatible `expo-updates` package:

```bash
npm run ota:keys
```

The command writes:

- `certs/certificate.pem` — public code-signing certificate embedded in the native app and committed to Git.
- `../solfabook-ota-keys/private-key.pem` — private signing key used to sign releases; it must remain outside the repository and public hosting.
- `../solfabook-ota-keys/public-key.pem` — public key reference.

Both output directories must be empty before generation. Do not put README files, placeholders, or previously generated material inside `certs/` or `../solfabook-ota-keys/` when running the generator.

Back up the private key securely. Never regenerate it after distributing an OTA-enabled native binary: that binary trusts the certificate embedded at build time. Losing the private key requires a new native build with a replacement certificate.

The public certificate is safe to commit. The private key and cPanel API token must never be committed, sent in chat, or uploaded to the website.
