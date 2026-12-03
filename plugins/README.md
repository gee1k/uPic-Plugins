# Community Plugins

Community plugins hosted in this repository live under `plugins/<slug>/`:

```text
plugins/
└── <slug>/
    ├── README.md
    ├── package.json         # depends on "@upic/plugin-sdk": "^0.15.1"
    ├── manifest.json        # plugin metadata, fields, and hosts (no app.upic.* IDs)
    ├── plugin.mjs           # ESM source (prepareUpload, finishUpload[, prepareDelete, finishDelete])
    ├── plugin.js            # built via `npx --no-install upic-plugin-build --plugin .`
    └── locales/
        ├── en.json
        └── zh-Hans.json
```

Start from [`../template/`](../template/) and see [`../CONTRIBUTING.md`](../CONTRIBUTING.md) for submission rules.

Every directory under `plugins/*` is validated in CI with `node scripts/validate-registry.mjs`, `upic-plugin-build --check`, `upic-plugin-package`, and SHA-256 verification against [`registry.json`](../registry.json).
