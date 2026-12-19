# Contributing to uPic Plugins

Submit a community plugin to `gee1k/uPic-Plugins` in one of two ways:

1. **In-repo (`plugins/<slug>/`)** — Copy [`template/`](template/) into `plugins/<slug>/` (lowercase kebab-case), commit `plugin.mjs`, built `plugin.js`, and bilingual `locales/`, publish the `.upicplugin` asset, and add an entry to [`registry.json`](registry.json).
2. **External repository** — Host the source and `.upicplugin` release asset in your own repository (e.g. GitHub Releases), then open a PR adding an entry to [`registry.json`](registry.json).

## 1. Build & Package

Requires **Node.js 22.13+ or 24+**.

```sh
npm install
npx --no-install upic-plugin-build --plugin .
npx --no-install upic-plugin-build --plugin . --check
npx --no-install upic-plugin-package --plugin . --out ./dist
```

- `package.json` must set `"type": "module"` and depend on `@upic/plugin-sdk` via a published npm range (e.g. `"^0.17.0"` — no `file:` or local paths).
- Only static imports from `@upic/plugin-sdk` and local `.mjs` files inside the plugin directory are allowed.

## 2. Manifest & Localization

Community plugins must provide both English (`en`) and Simplified Chinese (`zh-Hans`) locale catalogs:

```json
{
  "id": "com.example.my-plugin",
  "version": "1.0.0",
  "minHostVersion": "2.1.3",
  "entry": "plugin.js",
  "allowedHosts": ["api.example.com"],
  "endpointFields": [],
  "requiredCapabilities": ["metadata.localization"],
  "defaultLocale": "en",
  "localizations": {
    "en": "locales/en.json",
    "zh-Hans": "locales/zh-Hans.json"
  }
}
```

- **`id`**: Reverse-DNS (`^[a-z0-9][a-z0-9.-]{1,79}$`). Do not use the reserved `app.upic.*` namespace.
- **`version`**: `major.minor.patch` (e.g. `1.0.0`, no leading zeros or prerelease tags). Bump on every release.
- **`minHostVersion`** specifies the lowest uPic app version supported by this release. Use strict `major.minor.patch` and copy the same value into the registry. Bump the plugin version whenever the minimum changes.
- **`requiredCapabilities`**: Declare every capability used (`metadata.localization`, `upload.naming`, `object.delete`, `config.multiline`, `crypto.*`). Plugins declaring `object.delete` must also export `prepareDelete` and `finishDelete`.
- **`allowedHosts`**: Exact HTTPS hostnames only (no wildcards `*`, schemes, paths, or ports). For user-configured endpoints, leave `allowedHosts: []` and list the text field ID in `endpointFields`.
- **`locales/*.json`**: Keys must match defined display slots (`plugin.name`, `plugin.description`, `fields.<id>.label`, `fields.<id>.placeholder`, `fields.<id>.help`, `fields.<id>.options.<value>.label`).

## 3. Hosting & Optional In-App Updates

Upload `./dist/<id>-<version>.upicplugin` to **GitHub Releases**, Cloudflare R2, or any public HTTPS host:

- `packageURL` (and optional `updateURL`) must use `https://` with a public hostname (no credentials, `#` fragments, URL shorteners, localhost, or private IPs).
- `packageURL` must end with `.upicplugin`.

To enable in-app updates (optional), set `"updateURL"` in `manifest.json`, re-run `upic-plugin-package`, and generate the update index. For existing feeds pass `--previous ./previous.json` to keep the old root offer and compatible fallback releases. Place gated offers only in `releases`.

```sh
npx --no-install upic-plugin-update generate \
  --package ./dist/<id>-<version>.upicplugin \
  --package-url https://github.com/<owner>/<repo>/releases/download/v<version>/<id>-<version>.upicplugin \
  --out ./dist/<id>.json

npx --no-install upic-plugin-update verify \
  --metadata ./dist/<id>.json \
  --package ./dist/<id>-<version>.upicplugin
```

## 4. Register & Validate

Add your entry to [`registry.json`](registry.json) (`"tier": "community"`, `"builtIn": false`, matching [`schema/registry.schema.json`](schema/registry.schema.json)) with the archive's SHA-256 digest (`shasum -a 256 ./dist/<id>-<version>.upicplugin`), then run:

```sh
node scripts/validate-registry.mjs
```

## PR Checklist

- [ ] `upic-plugin-build --check` and `upic-plugin-package` pass
- [ ] Unique reverse-DNS `id` (not `app.upic.*`) and strict `version` and `minHostVersion` values
- [ ] Least-privilege `allowedHosts` (or `endpointFields` for custom endpoints)
- [ ] Complete `en` and `zh-Hans` metadata and locale catalogs
- [ ] Public HTTPS `packageURL` ending in `.upicplugin` (and optional `updateURL` verified with `upic-plugin-update verify`)
- [ ] `registry.json` entry with matching lowercase 64-char `sha256`
- [ ] `node scripts/validate-registry.mjs` passes with 0 errors
- [ ] Tested real upload (and delete, if supported) in uPic
