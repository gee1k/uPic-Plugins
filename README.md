# uPic Plugins

<p align="center">
  <strong>English</strong> · <a href="README-cn.md">简体中文</a>
</p>

<p align="center">
  <a href="https://upic.svend.cc/en/plugins/">Plugin Directory</a> ·
  <a href="https://github.com/gee1k/uPic">uPic</a> ·
  <a href="https://github.com/gee1k/uPic-Integrations">Integrations</a> ·
  <a href="registry.json">Registry JSON</a> ·
  <a href="CONTRIBUTING.md">Contributing</a>
</p>

Official plugin registry, starter template, and community extensions for **uPic** (macOS, iOS, and iPadOS).

- **[`registry.json`](registry.json)** ([schema](schema/registry.schema.json)) — Index of official and community plugins with bilingual metadata, SHA-256 checksums, and HTTPS download URLs.
- **[`template/`](template/)** — Starter template built on [`@upic/plugin-sdk`](https://www.npmjs.com/package/@upic/plugin-sdk).
- **[`plugins/`](plugins/README.md)** — Community plugins hosted in this repository.

## Official Built-in Plugins

Maintained in [`gee1k/uPic`](https://github.com/gee1k/uPic/tree/main/OfficialPlugins) and bundled with uPic. Updates are served from `https://plugins.upic.svend.cc/updates/` (index: `https://plugins.upic.svend.cc/registry.json`).

| Plugin | ID | Remote Delete | Update JSON |
| --- | --- | :---: | --- |
| **S3-Compatible Storage** | `app.upic.s3` | Yes | [`app.upic.s3.json`](https://plugins.upic.svend.cc/updates/app.upic.s3.json) |
| **Alibaba Cloud OSS** | `app.upic.oss` | Yes | [`app.upic.oss.json`](https://plugins.upic.svend.cc/updates/app.upic.oss.json) |
| **Tencent Cloud COS** | `app.upic.cos` | Yes | [`app.upic.cos.json`](https://plugins.upic.svend.cc/updates/app.upic.cos.json) |
| **Qiniu Kodo** | `app.upic.qiniu` | Yes | [`app.upic.qiniu.json`](https://plugins.upic.svend.cc/updates/app.upic.qiniu.json) |
| **GitHub** | `app.upic.github` | Yes | [`app.upic.github.json`](https://plugins.upic.svend.cc/updates/app.upic.github.json) |
| **Imgur** | `app.upic.imgur` | No | [`app.upic.imgur.json`](https://plugins.upic.svend.cc/updates/app.upic.imgur.json) |
| **Lsky Pro** | `app.upic.lsky` | Yes | [`app.upic.lsky.json`](https://plugins.upic.svend.cc/updates/app.upic.lsky.json) |
| **S.EE** | `app.upic.see` | No | [`app.upic.see.json`](https://plugins.upic.svend.cc/updates/app.upic.see.json) |
| **WebDAV** | `app.upic.webdav` | Yes | [`app.upic.webdav.json`](https://plugins.upic.svend.cc/updates/app.upic.webdav.json) |
| **Custom HTTP API** | `app.upic.custom-http` | No | [`app.upic.custom-http.json`](https://plugins.upic.svend.cc/updates/app.upic.custom-http.json) |

## Quick Start

Requires **Node.js 22.13+ or 24+**.

```sh
# 1. Copy the starter template and install @upic/plugin-sdk
cp -R template plugins/my-provider
cd plugins/my-provider
npm install

# 2. Build plugin.js and package a .upicplugin archive
npx --no-install upic-plugin-build --plugin .
npx --no-install upic-plugin-package --plugin . --out ./dist

# 3. Upload ./dist/<id>-<version>.upicplugin to GitHub Releases or any HTTPS host
#    Optional: generate update metadata JSON for in-app updates
npx --no-install upic-plugin-update generate \
  --package ./dist/<id>-<version>.upicplugin \
  --package-url https://github.com/<owner>/<repo>/releases/download/v<version>/<id>-<version>.upicplugin \
  --out ./dist/<id>.json
```

Users install community plugins by double-clicking the `.upicplugin` file or pasting its HTTPS URL in uPic.

## Validation

```sh
node scripts/validate-registry.mjs
node --test scripts/registry.test.mjs
```

## Official releases

Run [Publish Plugins](https://github.com/gee1k/uPic/actions/workflows/plugin-artifacts.yml) once on the app repository’s main branch to publish changed packages, update indexes and both copies of the directory. See [registry.json](registry.json) for versions, minimum uPic versions and download links. Synchronization regenerates official entries and preserves community entries. This repository’s `validate.yml` checks main pushes, PRs and manual runs.

Each new plugin release declares the same `minHostVersion` in its manifest and in the registry. uPic reads each plugin’s `updateURL` and selects the highest compatible release. See the [release runbook](https://github.com/gee1k/uPic/blob/main/docs/release/app-and-plugins.md).

## Contributing & License

- See [CONTRIBUTING.md](CONTRIBUTING.md) for manifest rules, hosting requirements, and the PR checklist.
- Third-party plugins require explicit user authorization in uPic before running.
- Licensed under the [Apache License 2.0](LICENSE).
