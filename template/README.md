# uPic Plugin Starter Template

Starter template for building a community **uPic** upload plugin with `@upic/plugin-sdk`.

## Quick Start

Requires **Node.js 22.13+ or 24+**.

```sh
# 1. From the uPic-Plugins repository root, copy the template and install dependencies
cp -R template plugins/my-plugin
cd plugins/my-plugin
npm install

# 2. Edit manifest.json, locales/{en,zh-Hans}.json, and plugin.mjs
# Set minHostVersion to the oldest uPic version supported by this release.

# 3. Build plugin.js and package the .upicplugin archive
npx --no-install upic-plugin-build --plugin .
npx --no-install upic-plugin-package --plugin . --out ./dist
```

Verify that `plugin.js` matches `plugin.mjs`:

```sh
npx --no-install upic-plugin-build --plugin . --check
```

Optional JSDoc type checking:

```sh
npm install --save-dev typescript
npx --no-install tsc --project tsconfig.json
```

## Release & In-App Updates

Set `updateURL` before packaging if you offer in-app updates. Bump the plugin version for every content or minimum host change. For existing feeds, add `--previous ./previous.json` to the generate command to preserve compatible releases.

1. Upload `./dist/<id>-<version>.upicplugin` to **GitHub Releases** (or any public HTTPS host). Users can double-click the file or paste its HTTPS URL in uPic.
2. If you offer updates, generate and verify the update JSON.

```sh
npx --no-install upic-plugin-update generate \
  --package ./dist/<id>-<version>.upicplugin \
  --package-url https://github.com/<owner>/<repo>/releases/download/v<version>/<id>-<version>.upicplugin \
  --out ./dist/<id>.json

npx --no-install upic-plugin-update verify \
  --metadata ./dist/<id>.json \
  --package ./dist/<id>-<version>.upicplugin
```

## Before Opening a PR

- Replace `example.custom-upload` with your own reverse-DNS ID (not `app.upic.*`).
- Restrict `allowedHosts` to exact HTTPS hostnames (or use `endpointFields` for user-configured endpoints).
- Keep `locales/en.json` and `locales/zh-Hans.json` in sync with `manifest.json`.
- Commit `plugin.js`, add your entry to `registry.json`, and run `node scripts/validate-registry.mjs` from the repository root.

See [CONTRIBUTING.md](../CONTRIBUTING.md) for the full guide.
