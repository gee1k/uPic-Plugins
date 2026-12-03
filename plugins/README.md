# Community Plugins

Community-contributed uPic plugins hosted in this repository live in subdirectories under `plugins/<slug>/`:

```text
plugins/
└── <slug>/
    ├── README.md
    ├── package.json         # depends on "@upic/plugin-sdk": "^0.14.0"
    ├── manifest.json        # protocol v2 manifest (no app.upic.* IDs)
    ├── plugin.mjs           # ESM source (prepareUpload, finishUpload[, prepareDelete, finishDelete])
    ├── plugin.js            # built via `npx --no-install upic-plugin-build --plugin .`
    └── locales/
        ├── en.json
        └── zh-Hans.json
```

Start from [`../template/`](../template/) and read [`../CONTRIBUTING.md`](../CONTRIBUTING.md) before opening a pull request.

Every directory under `plugins/*` is automatically validated in GitHub Actions with `node scripts/validate-registry.mjs`, `upic-plugin-build --check`, `upic-plugin-package`, and SHA-256 verification against the root [`registry.json`](../registry.json).
