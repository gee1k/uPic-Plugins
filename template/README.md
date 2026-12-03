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

## Release & Optional In-App Updates (Zero Signing Keys)

Publish your plugin in 3 simple steps — no signing keys to manage:

1. **Build & package**:
   ```sh
   npm i -D @upic/plugin-sdk
   npx --no-install upic-plugin-build --plugin .
   npx --no-install upic-plugin-package --plugin . --out ./dist
   ```
2. **Upload `./dist/<id>-<version>.upicplugin` to GitHub Releases** (or Cloudflare R2 / any public HTTPS host).
   - Users can double-click the `.upicplugin` file to install it in uPic, or paste its HTTPS `.upicplugin` URL directly in uPic's Plugins view.
3. **Optional — enable in-app updates**:
   - Add `"updateURL"` in `manifest.json` (for example `https://raw.githubusercontent.com/<owner>/<repo>/main/update.json` or a GitHub Releases asset URL) and re-run `upic-plugin-package`.
   - Generate a plain `{ id, version, packageURL, sha256 }` update JSON:
     ```sh
     npx --no-install upic-plugin-update generate \
       --package ./dist/<id>-<version>.upicplugin \
       --package-url https://github.com/<owner>/<repo>/releases/download/v<version>/<id>-<version>.upicplugin \
       --out ./dist/<id>.json

     # Verify the update JSON against the packaged archive
     npx --no-install upic-plugin-update verify \
       --metadata ./dist/<id>.json \
       --package ./dist/<id>-<version>.upicplugin
     ```

> **GitHub Releases Supported**: uPic safely follows HTTPS→HTTPS redirects (such as GitHub Releases `/releases/download/...`) and strictly verifies the archive's SHA-256 digest before installing. Non-HTTPS (`http://`) and localhost/private hosts are always rejected.

## Checklist Before Submitting to `gee1k/uPic-Plugins`

- Replace `example.custom-upload` with your own reverse-DNS plugin ID (do not use `app.upic.*`).
- Keep `allowedHosts` least-privilege (explicit hostnames only — no wildcards `*`, no `http://`; use `endpointFields` for user-supplied endpoints).
- Keep both `locales/en.json` and `locales/zh-Hans.json` in sync with `manifest.json`.
- Commit the generated `plugin.js`, add your plugin entry to the root `registry.json`, and run `node scripts/validate-registry.mjs`.

See [CONTRIBUTING.md](../CONTRIBUTING.md) for the full submission guide.
