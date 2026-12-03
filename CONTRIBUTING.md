# Contributing to uPic Plugins

Thank you for contributing a community plugin to **uPic**! This guide covers authoring, signing, hosting, and submitting your plugin to `gee1k/uPic-Plugins`.

## Two Ways to Submit a Community Plugin

1. **In-repo community plugin** (recommended for small, open-source plugins):
   - Copy [`template/`](template/) into `plugins/<slug>/` (lowercase kebab-case slug, e.g. `plugins/backblaze-b2/`).
   - Commit both your source (`plugin.mjs`) and built bundle (`plugin.js`), plus bilingual locales (`locales/en.json` and `locales/zh-Hans.json`).
   - Add your plugin entry to [`registry.json`](registry.json).
2. **Externally hosted plugin** (if you maintain your plugin in your own GitHub repository):
   - Build, package, and sign your plugin using `@upic/plugin-sdk`.
   - Open a PR adding your entry to [`registry.json`](registry.json) with your public repository URL, direct HTTPS `updateURL` and `packageURL`, `updatePublicKey`, and `sha256`.

## 1. Install `@upic/plugin-sdk` and Build

Requires **Node.js 22.13+ or 24+**.

```sh
npm i -D @upic/plugin-sdk
npx --no-install upic-plugin-build --plugin .
npx --no-install upic-plugin-build --plugin . --check
npx --no-install upic-plugin-package --plugin . --out ./dist
```

- `package.json` must set `"type": "module"` and reference `@upic/plugin-sdk` via a published npm semver range (e.g. `"^0.14.0"`). Never commit `file:`, `link:`, or relative local paths.
- Plugins run inside QuickJS with zero runtime Node/npm dependencies. Only static imports from `@upic/plugin-sdk` and relative `.mjs` files inside the same plugin directory are allowed.

## 2. Manifest & Versioning Rules

- **`id`**: Reverse-DNS identifier matching `^[a-z0-9][a-z0-9.-]{1,79}$` (no `..`, no trailing `.`). **Do not** use the reserved `app.upic.*` namespace.
- **`version`**: Strict immutable `major.minor.patch` semver (e.g. `0.1.0`, `1.2.3`; no leading zeros, prerelease tags, or build suffixes). Every change to published package contents requires a version bump.
- **`sdkVersion`**: Integer host protocol version (`1` or `2`, **not** the npm SDK version `0.14.0`). Community plugins with bilingual localization must use `sdkVersion: 2`.
- **`requiredCapabilities`**: Explicitly declare every protocol-2 capability used (`metadata.localization`, `upload.naming`, `object.delete`, `config.multiline`, `crypto.*`). If `object.delete` is declared, export `prepareDelete` and `finishDelete` alongside `prepareUpload` and `finishUpload`.
- **`entry`**: Must be `"plugin.js"`.

## 3. Least-Privilege `allowedHosts`

- Declare **only** the exact HTTPS hostnames your plugin must contact (for example `["api.example.com"]`).
- **No wildcards** (`*` or `*.example.com`) and **no schemes/paths/ports** (`http://`, `https://`, `/upload`, `:443`).
- For self-hosted or user-configured storage endpoints, leave `allowedHosts: []` and list the corresponding text field ID in `endpointFields` (e.g. `"endpointFields": ["endpoint"]`).
- Never send user secrets to undocumented third-party relay servers.

## 4. Bilingual Localization (`en` and `zh-Hans`)

Every community plugin registered in `gee1k/uPic-Plugins` must include both English and Simplified Chinese display catalogs:

- `locales/en.json`
- `locales/zh-Hans.json`

Declare both in `manifest.json`:

```json
{
  "sdkVersion": 2,
  "requiredCapabilities": ["metadata.localization"],
  "defaultLocale": "en",
  "localizations": {
    "en": "locales/en.json",
    "zh-Hans": "locales/zh-Hans.json"
  }
}
```

Ensure every key in `locales/*.json` matches an existing display slot (`plugin.name`, `plugin.description`, `fields.<id>.label`, `fields.<id>.placeholder`, `fields.<id>.help`, `fields.<id>.options.<value>.label`).

## 5. Direct No-Redirect HTTPS Hosting (`updateURL` & `packageURL`)

uPic's native update downloader **strictly refuses HTTP redirects** (`301`, `302`, `307`, `308`) and non-HTTPS schemes.

- **Rejected**: GitHub Releases download links (`https://github.com/<owner>/<repo>/releases/download/...` or `/releases/latest/download/...`) always return a 302 redirect and are rejected by both CI and the uPic app.
- **Recommended**: Host both `<id>.json` (`updateURL`) and `<id>-<version>.upicplugin` (`packageURL`) on a direct HTTPS host such as:
  - Cloudflare R2 / Cloudflare Pages
  - GitHub Pages (`https://<user>.github.io/...`)
  - `https://raw.githubusercontent.com/...`
  - Your own direct HTTPS CDN / static server (returning HTTP `200` with no redirect)

## 6. Ed25519 Signing with `upic-plugin-sign`

Generate an unencrypted Ed25519 PKCS#8 PEM private key **outside Git** (never commit private keys or secrets to any repository):

```sh
# Generate a new Ed25519 signing key outside your repo
openssl genpkey -algorithm ED25519 -out ~/secure/upic-plugin-signing.pem
chmod 600 ~/secure/upic-plugin-signing.pem

# Print the raw 32-byte canonical Base64 public key for manifest.json ("updatePublicKey")
npx --no-install upic-plugin-sign public-key --private-key ~/secure/upic-plugin-signing.pem

# Package your plugin after adding updateURL and updatePublicKey to manifest.json
npx --no-install upic-plugin-package --plugin . --out ./dist

# Sign the .upicplugin archive to generate the update envelope JSON
npx --no-install upic-plugin-sign sign \
  --private-key ~/secure/upic-plugin-signing.pem \
  --package ./dist/<id>-<version>.upicplugin \
  --package-url https://your-cdn.example/plugins/<id>-<version>.upicplugin \
  --out ./dist/<id>.json

# Verify the signed envelope independently
npx --no-install upic-plugin-sign verify \
  --metadata ./dist/<id>.json \
  --public-key "<BASE64_PUBLIC_KEY>" \
  --package ./dist/<id>-<version>.upicplugin
```

## 7. Add Your Entry to `registry.json` & Validate

Add your plugin object to `registry.json` (with `"tier": "community"` and `"builtIn": false`, conforming to [`schema/registry.schema.json`](schema/registry.schema.json)), then run:

```sh
node scripts/validate-registry.mjs
```

If your plugin lives in `plugins/<slug>/`, also run:

```sh
cd plugins/<slug>
npx --no-install upic-plugin-build --plugin . --check
npx --no-install upic-plugin-package --plugin . --out ./dist
shasum -a 256 ./dist/<id>-<version>.upicplugin
```

Confirm the printed SHA-256 matches the `sha256` field in `registry.json`.

## Pull Request Checklist

- [ ] Built and packaged cleanly with `@upic/plugin-sdk` (`upic-plugin-build --check` & `upic-plugin-package`)
- [ ] Unique reverse-DNS `id` (not `app.upic.*`) and strict `major.minor.patch` `version`
- [ ] Least-privilege `allowedHosts` (no wildcards `*`, no `http://`, uses `endpointFields` for custom endpoints)
- [ ] Complete bilingual `en` and `zh-Hans` names, descriptions, and locale catalogs
- [ ] Direct no-redirect HTTPS `updateURL` and `packageURL` (not GitHub Releases `/releases/download/`)
- [ ] Signed with Ed25519 via `upic-plugin-sign` and verified (`updatePublicKey` is canonical 32-byte Base64; no private keys committed)
- [ ] Matching `registry.json` entry with verified 64-char hex `sha256`
- [ ] `node scripts/validate-registry.mjs` passes with 0 errors
- [ ] Tested real file upload (and remote delete, if supported) in uPic
