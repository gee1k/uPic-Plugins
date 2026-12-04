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

| Plugin | ID | Version | Remote Delete | Update JSON |
| --- | --- | --- | :---: | --- |
| **S3-Compatible Storage** | `app.upic.s3` | `1.0.1` | Yes | [`app.upic.s3.json`](https://plugins.upic.svend.cc/updates/app.upic.s3.json) |
| **Alibaba Cloud OSS** | `app.upic.oss` | `1.0.1` | Yes | [`app.upic.oss.json`](https://plugins.upic.svend.cc/updates/app.upic.oss.json) |
| **Tencent Cloud COS** | `app.upic.cos` | `1.0.1` | Yes | [`app.upic.cos.json`](https://plugins.upic.svend.cc/updates/app.upic.cos.json) |
| **Qiniu Kodo** | `app.upic.qiniu` | `1.0.1` | Yes | [`app.upic.qiniu.json`](https://plugins.upic.svend.cc/updates/app.upic.qiniu.json) |
| **GitHub** | `app.upic.github` | `1.0.1` | Yes | [`app.upic.github.json`](https://plugins.upic.svend.cc/updates/app.upic.github.json) |
| **Imgur** | `app.upic.imgur` | `1.0.0` | No | [`app.upic.imgur.json`](https://plugins.upic.svend.cc/updates/app.upic.imgur.json) |
| **Lsky Pro** | `app.upic.lsky` | `1.0.1` | Yes | [`app.upic.lsky.json`](https://plugins.upic.svend.cc/updates/app.upic.lsky.json) |
| **S.EE** | `app.upic.see` | `1.0.0` | No | [`app.upic.see.json`](https://plugins.upic.svend.cc/updates/app.upic.see.json) |
| **WebDAV** | `app.upic.webdav` | `1.0.1` | Yes | [`app.upic.webdav.json`](https://plugins.upic.svend.cc/updates/app.upic.webdav.json) |
| **Custom HTTP API** | `app.upic.custom-http` | `1.0.1` | No | [`app.upic.custom-http.json`](https://plugins.upic.svend.cc/updates/app.upic.custom-http.json) |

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
```

Sync official plugin metadata from `gee1k/uPic` (maintainers):

```sh
node scripts/sync-official.mjs \
  --official-dir /path/to/uPic/OfficialPlugins \
  --packages-dir /path/to/packages
```

## Contributing & License

- See [CONTRIBUTING.md](CONTRIBUTING.md) for manifest rules, hosting requirements, and the PR checklist.
- Third-party plugins require explicit user authorization in uPic before running.
- Licensed under the [Apache License 2.0](LICENSE).
