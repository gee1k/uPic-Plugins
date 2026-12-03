# Contributing to uPic Plugins

Thank you for contributing a community plugin to **uPic**! This guide covers authoring, packaging, hosting, and submitting your plugin to `gee1k/uPic-Plugins`.

## Two Ways to Submit a Community Plugin

1. **In-repo community plugin** (recommended for small, open-source plugins):
   - Copy [`template/`](template/) into `plugins/<slug>/` (lowercase kebab-case slug, e.g. `plugins/backblaze-b2/`).
   - Commit both your source (`plugin.mjs`) and built bundle (`plugin.js`), plus bilingual locales (`locales/en.json` and `locales/zh-Hans.json`).
   - Publish the `.upicplugin` release asset (e.g. on GitHub Releases) and add your plugin entry to [`registry.json`](registry.json).
2. **Externally hosted plugin** (if you maintain your plugin in your own GitHub repository):
   - Build and package your plugin using `@upic/plugin-sdk`, and upload the `.upicplugin` archive to **GitHub Releases** (or Cloudflare R2 / any public HTTPS CDN).
   - Open a PR adding your entry to [`registry.json`](registry.json) with your public repository URL, HTTPS `packageURL`, `sha256`, and optional `updateURL`.

## 1. Install `@upic/plugin-sdk` and Build

Requires **Node.js 22.13+ or 24+**.

```sh
npm i -D @upic/plugin-sdk
npx --no-install upic-plugin-build --plugin .
npx --no-install upic-plugin-build --plugin . --check
npx --no-install upic-plugin-package --plugin . --out ./dist
```

- `package.json` must set `"type": "module"` and reference `@upic/plugin-sdk` via a published npm semver range (e.g. `"^0.15.0"`). Never commit `file:`, `link:`, or relative local paths.
- Plugins run inside QuickJS with zero runtime Node/npm dependencies. Only static imports from `@upic/plugin-sdk` and relative `.mjs` files inside the same plugin directory are allowed.

## 2. Manifest & Versioning Rules

- **`id`**: Reverse-DNS identifier matching `^[a-z0-9][a-z0-9.-]{1,79}$` (no `..`, no trailing `.`). **Do not** use the reserved `app.upic.*` namespace.
- **`version`**: Strict immutable `major.minor.patch` semver (e.g. `0.1.0`, `1.2.3`; no leading zeros, prerelease tags, or build suffixes). Every change to published package contents requires a version bump.
- **`sdkVersion`**: Integer host protocol version (`1` or `2`, **not** the npm SDK version `0.15.0`). Community plugins with bilingual localization must use `sdkVersion: 2`.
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

## 5. HTTPS Hosting & GitHub Releases (`packageURL` & Optional `updateURL`)

Community plugins use a lightweight **HTTPS + SHA-256** release flow — **no signing keys to manage**:

- **GitHub Releases (recommended)**: Upload `<id>-<version>.upicplugin` directly as a GitHub Release asset (`https://github.com/<owner>/<repo>/releases/download/v<version>/<id>-<version>.upicplugin`). uPic safely follows HTTPS→HTTPS redirects and strictly verifies the archive's SHA-256 digest before installing.
- **Other HTTPS hosts**: Cloudflare R2 / Cloudflare Pages, GitHub Pages (`https://<user>.github.io/...`), `https://raw.githubusercontent.com/...`, or any public HTTPS CDN also work seamlessly.
- **Easy user installation**: End users can double-click a downloaded `.upicplugin` file to install it, or paste the HTTPS `.upicplugin` URL directly inside uPic's Plugins view.
- **Strict URL safety rules**:
  - `packageURL` (and optional `updateURL`) must use `https://` (`http://` is always rejected).
  - No URL credentials (`user@host`), fragments (`#`), URL shorteners, localhost, or private/reserved IP hosts.
  - `packageURL` must end with `.upicplugin`.

## 6. Optional In-App Updates (`upic-plugin-update`)

`updateURL` is **optional** for community plugins (you may omit `"updateURL"` or set `"updateURL": null` in `registry.json` if you only distribute via `packageURL`).

If you want uPic to check for and install new versions automatically, set `"updateURL"` in `manifest.json` (for example on `raw.githubusercontent.com` or GitHub Releases) and generate a plain `{ id, version, packageURL, sha256 }` update JSON:

```sh
# 1. Re-package after adding "updateURL" to manifest.json
npx --no-install upic-plugin-package --plugin . --out ./dist

# 2. Generate plain HTTPS + SHA-256 update metadata JSON (no signing keys needed!)
npx --no-install upic-plugin-update generate \
  --package ./dist/<id>-<version>.upicplugin \
  --package-url https://github.com/<owner>/<repo>/releases/download/v<version>/<id>-<version>.upicplugin \
  --out ./dist/<id>.json

# 3. Verify the update JSON against the packaged archive
npx --no-install upic-plugin-update verify \
  --metadata ./dist/<id>.json \
  --package ./dist/<id>-<version>.upicplugin
```

The generated JSON looks like:

```json
{
  "id": "com.example.my-plugin",
  "version": "1.0.0",
  "packageURL": "https://github.com/alice/my-plugin/releases/download/v1.0.0/com.example.my-plugin-1.0.0.upicplugin",
  "sha256": "<64-character-lowercase-hex-sha256>"
}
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
- [ ] HTTPS `packageURL` ending in `.upicplugin` (GitHub Releases, Cloudflare R2, or any public HTTPS CDN)
- [ ] Optional HTTPS `updateURL` serving plain `{ id, version, packageURL, sha256 }` JSON verified via `upic-plugin-update verify`
- [ ] Matching `registry.json` entry with verified 64-char lowercase hex `sha256`
- [ ] `node scripts/validate-registry.mjs` passes with 0 errors
- [ ] Tested real file upload (and remote delete, if supported) in uPic
