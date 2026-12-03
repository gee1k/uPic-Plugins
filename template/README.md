# uPic Community Plugin Starter Template

A minimal, ready-to-copy starter for authoring a third-party **uPic** upload plugin using `@upic/plugin-sdk`.

## Quick Start

Requires **Node.js 22.13+ or 24+**.

```sh
# 1. Copy this template into a new directory (or plugins/<slug>/ in gee1k/uPic-Plugins)
cp -R template my-plugin
cd my-plugin

# 2. Install @upic/plugin-sdk
npm install

# 3. Edit manifest.json, locales/{en,zh-Hans}.json, and plugin.mjs for your storage provider

# 4. Build plugin.js and package a deterministic .upicplugin archive
npx --no-install upic-plugin-build --plugin .
npx --no-install upic-plugin-package --plugin . --out ./dist
```

To verify that committed `plugin.js` matches `plugin.mjs` (the same check CI runs):

```sh
npx --no-install upic-plugin-build --plugin . --check
```

For optional strict JSDoc type checking:

```sh
npm install --save-dev typescript
npx --no-install tsc --project tsconfig.json
```

## Signing Independent Updates

Keep your Ed25519 PKCS#8 private key **outside Git** (for example in a password manager or GitHub Actions secret).

```sh
# 1. Extract the raw 32-byte canonical Base64 public key and put it in manifest.json ("updatePublicKey")
npx --no-install upic-plugin-sign public-key --private-key /path/to/ed25519-private.pem

# 2. Set "updateURL" in manifest.json to your direct, no-redirect HTTPS endpoint, then rebuild & package
npx --no-install upic-plugin-package --plugin . --out ./dist

# 3. Sign the packaged archive to produce your update envelope JSON
npx --no-install upic-plugin-sign sign \
  --private-key /path/to/ed25519-private.pem \
  --package ./dist/<id>-<version>.upicplugin \
  --package-url https://your-direct-cdn.example/plugins/<id>-<version>.upicplugin \
  --out ./dist/<id>.json

# 4. Verify the signed envelope before deploying
npx --no-install upic-plugin-sign verify \
  --metadata ./dist/<id>.json \
  --public-key "<BASE64_PUBLIC_KEY>" \
  --package ./dist/<id>-<version>.upicplugin
```

> **Important**: uPic's update downloader strictly **refuses HTTP redirects**. Never use GitHub Releases download links (`https://github.com/.../releases/download/...`) for `updateURL` or `packageURL`. Host both on a direct HTTPS host such as Cloudflare R2/Pages, GitHub Pages, `raw.githubusercontent.com`, or your own CDN.

## Checklist Before Submitting to `gee1k/uPic-Plugins`

- Replace `example.custom-upload` with your own reverse-DNS plugin ID (do not use `app.upic.*`).
- Keep `allowedHosts` least-privilege (explicit hostnames only — no wildcards `*`, no `http://`; use `endpointFields` for user-supplied endpoints).
- Keep both `locales/en.json` and `locales/zh-Hans.json` in sync with `manifest.json`.
- Commit the generated `plugin.js`, add your plugin entry to the root `registry.json`, and run `node scripts/validate-registry.mjs`.

See [CONTRIBUTING.md](../CONTRIBUTING.md) for the full submission guide.
