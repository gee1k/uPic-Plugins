# uPic Plugins

<p align="center">
  <strong>English</strong> · <a href="README-cn.md">简体中文</a>
</p>

<p align="center">
  <a href="https://upic.svend.cc/plugins/">Plugin Directory</a> ·
  <a href="https://github.com/gee1k/uPic">uPic Main Repo</a> ·
  <a href="registry.json">Registry Index</a> ·
  <a href="CONTRIBUTING.md">Contributing</a>
</p>

Official plugin registry, developer starter template, and community extensions repository for **uPic** (macOS, iOS, and iPadOS).

This repository is pure Node.js (zero Swift/Xcode dependencies):
- **[`registry.json`](registry.json)** ([JSON Schema](schema/registry.schema.json)): Machine-readable catalog indexing the 10 built-in official plugins and verified community extension plugins, complete with bilingual metadata, capabilities, SHA-256 checksums, and HTTPS update endpoints.
- **[`template/`](template/)**: Minimal starter template powered by [`@upic/plugin-sdk`](https://www.npmjs.com/package/@upic/plugin-sdk) for creating a new community uploader plugin in minutes.
- **[`plugins/`](plugins/README.md)**: Home for community-contributed plugins hosted directly in this repository.

## Official Built-in Plugins

The 10 official core plugins are maintained in [`gee1k/uPic`](https://github.com/gee1k/uPic/tree/main/OfficialPlugins), bundled inside the uPic macOS and iOS apps, and publish independent HTTPS + SHA-256 updates on Cloudflare R2 at `https://plugins.upic.svend.cc/updates/` (machine-readable index: `https://plugins.upic.svend.cc/registry.json`).

| Plugin | ID | Version | Capabilities | Remote Delete | Update Metadata |
| --- | --- | --- | --- | --- | --- |
| **S3-Compatible Storage** | `app.upic.s3` | `1.0.0` | `upload.naming`, `metadata.localization`, `object.delete` | Yes | [`app.upic.s3.json`](https://plugins.upic.svend.cc/updates/app.upic.s3.json) |
| **Alibaba Cloud OSS** | `app.upic.oss` | `1.0.0` | `upload.naming`, `metadata.localization`, `object.delete` | Yes | [`app.upic.oss.json`](https://plugins.upic.svend.cc/updates/app.upic.oss.json) |
| **Tencent Cloud COS** | `app.upic.cos` | `1.0.0` | `upload.naming`, `metadata.localization`, `object.delete` | Yes | [`app.upic.cos.json`](https://plugins.upic.svend.cc/updates/app.upic.cos.json) |
| **Qiniu Kodo** | `app.upic.qiniu` | `1.0.0` | `upload.naming`, `metadata.localization`, `object.delete` | Yes | [`app.upic.qiniu.json`](https://plugins.upic.svend.cc/updates/app.upic.qiniu.json) |
| **GitHub** | `app.upic.github` | `1.0.0` | `upload.naming`, `metadata.localization`, `object.delete` | Yes | [`app.upic.github.json`](https://plugins.upic.svend.cc/updates/app.upic.github.json) |
| **Imgur** | `app.upic.imgur` | `1.0.0` | `metadata.localization` | No | [`app.upic.imgur.json`](https://plugins.upic.svend.cc/updates/app.upic.imgur.json) |
| **Lsky Pro** | `app.upic.lsky` | `1.0.0` | `metadata.localization`, `object.delete` | Yes | [`app.upic.lsky.json`](https://plugins.upic.svend.cc/updates/app.upic.lsky.json) |
| **S.EE** | `app.upic.see` | `1.0.0` | `metadata.localization` | No | [`app.upic.see.json`](https://plugins.upic.svend.cc/updates/app.upic.see.json) |
| **WebDAV** | `app.upic.webdav` | `1.0.0` | `upload.naming`, `metadata.localization`, `object.delete` | Yes | [`app.upic.webdav.json`](https://plugins.upic.svend.cc/updates/app.upic.webdav.json) |
| **Custom HTTP API** | `app.upic.custom-http` | `1.0.0` | `config.multiline`, `metadata.localization` | No | [`app.upic.custom-http.json`](https://plugins.upic.svend.cc/updates/app.upic.custom-http.json) |

## Build a Community Plugin

uPic plugins run inside a zero-dependency QuickJS sandbox on macOS, iOS, and iPadOS — end users never install Node.js or npm. Authoring and packaging require **Node.js 22.13+ or 24+** and **zero signing keys**.

```sh
# 1. Start from the template (or create a standalone plugin repo) and install the SDK
cp -R template plugins/my-provider
cd plugins/my-provider
npm i -D @upic/plugin-sdk

# 2. Build plugin.js and package a deterministic .upicplugin archive
npx --no-install upic-plugin-build --plugin .
npx --no-install upic-plugin-package --plugin . --out ./dist

# 3. Upload ./dist/<id>-<version>.upicplugin to GitHub Releases (or Cloudflare R2 / CDN)
#    Optional: generate plain { id, version, packageURL, sha256 } update JSON for in-app updates
npx --no-install upic-plugin-update generate \
  --package ./dist/<id>-<version>.upicplugin \
  --package-url https://github.com/<owner>/<repo>/releases/download/v<version>/<id>-<version>.upicplugin \
  --out ./dist/<id>.json
```

> **Simple HTTPS + SHA-256 Distribution (GitHub Releases Ready)**: No signing keys to manage! Publish `.upicplugin` archives directly on **GitHub Releases** (`https://github.com/<owner>/<repo>/releases/download/...`), Cloudflare R2, or any public HTTPS CDN — with an optional plain `{ id, version, packageURL, sha256 }` update JSON (`raw.githubusercontent.com` or Releases). Users can double-click `.upicplugin` to install or paste the HTTPS `.upicplugin` URL directly in uPic.

## Validate Locally

```sh
# Zero external dependencies — runs in <1 second on Node 22/24
node scripts/validate-registry.mjs
```

Maintainers syncing official release metadata from `gee1k/uPic`:

```sh
node scripts/sync-official.mjs \
  --official-dir /path/to/uPic/OfficialPlugins \
  --packages-dir /path/to/packaged-zips
```

## Contributing & Security

- Read [CONTRIBUTING.md](CONTRIBUTING.md) for the complete pull request checklist (`manifest.json`, least-privilege `allowedHosts`, bilingual locales, GitHub Releases / HTTPS hosting, and `registry.json` submission).
- Third-party plugins are untrusted by default until explicitly reviewed and authorized by the user inside uPic's Plugins view.
- Licensed under the [Apache License 2.0](LICENSE).
