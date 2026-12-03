# uPic 插件生态与注册表

<p align="center">
  <a href="README.md">English</a> · <strong>简体中文</strong>
</p>

<p align="center">
  <a href="https://upic.svend.cc/plugins/">插件目录</a> ·
  <a href="https://github.com/gee1k/uPic">uPic 主仓库</a> ·
  <a href="registry.json">注册表索引</a> ·
  <a href="CONTRIBUTING.md">贡献指南</a>
</p>

**uPic**（macOS / iOS / iPadOS）的官方插件注册表、社区插件开发模板与扩展插件仓库。

本仓库为纯 Node.js 工程（无 Swift / Xcode 依赖，CI 约 20–30 秒完成）：
- **[`registry.json`](registry.json)**（[JSON Schema](schema/registry.schema.json)）：机器可读的插件索引，收录 10 个官方内置插件与社区扩展插件的中英文元数据、运行时能力、SHA-256 校验值与签名更新地址。
- **[`template/`](template/)**：基于 [`@upic/plugin-sdk`](https://www.npmjs.com/package/@upic/plugin-sdk) 的最小化社区插件起步模板，开箱即用。
- **[`plugins/`](plugins/README.md)**：托管在本仓库中的社区插件目录。

## 官方内置插件

10 个官方核心插件源码维护于 [`gee1k/uPic`](https://github.com/gee1k/uPic/tree/main/OfficialPlugins)，随 macOS / iOS 客户端内置分发，同时在 `https://upic.svend.cc/plugins/updates/` 提供 Ed25519 签名的独立热更新。

| 插件 | ID | 版本 | 运行时能力 | 远端删除 | 更新元数据 |
| --- | --- | --- | --- | --- | --- |
| **S3 兼容存储** | `app.upic.s3` | `0.1.10` | `upload.naming`, `metadata.localization`, `object.delete` | 支持 | [`app.upic.s3.json`](https://upic.svend.cc/plugins/updates/app.upic.s3.json) |
| **阿里云 OSS** | `app.upic.oss` | `0.1.9` | `upload.naming`, `metadata.localization`, `object.delete` | 支持 | [`app.upic.oss.json`](https://upic.svend.cc/plugins/updates/app.upic.oss.json) |
| **腾讯云 COS** | `app.upic.cos` | `0.1.9` | `upload.naming`, `metadata.localization`, `object.delete` | 支持 | [`app.upic.cos.json`](https://upic.svend.cc/plugins/updates/app.upic.cos.json) |
| **七牛云 Kodo** | `app.upic.qiniu` | `0.1.9` | `upload.naming`, `metadata.localization`, `object.delete` | 支持 | [`app.upic.qiniu.json`](https://upic.svend.cc/plugins/updates/app.upic.qiniu.json) |
| **S.EE** | `app.upic.see` | `0.1.7` | `metadata.localization` | 不支持 | [`app.upic.see.json`](https://upic.svend.cc/plugins/updates/app.upic.see.json) |
| **Imgur** | `app.upic.imgur` | `0.1.7` | `metadata.localization` | 不支持 | [`app.upic.imgur.json`](https://upic.svend.cc/plugins/updates/app.upic.imgur.json) |
| **GitHub** | `app.upic.github` | `0.1.1` | `upload.naming`, `metadata.localization`, `object.delete` | 支持 | [`app.upic.github.json`](https://upic.svend.cc/plugins/updates/app.upic.github.json) |
| **兰空图床 (Lsky Pro)** | `app.upic.lsky` | `0.1.1` | `metadata.localization`, `object.delete` | 支持 | [`app.upic.lsky.json`](https://upic.svend.cc/plugins/updates/app.upic.lsky.json) |
| **WebDAV** | `app.upic.webdav` | `0.1.1` | `upload.naming`, `metadata.localization`, `object.delete` | 支持 | [`app.upic.webdav.json`](https://upic.svend.cc/plugins/updates/app.upic.webdav.json) |
| **自定义 HTTP 接口** | `app.upic.custom-http` | `0.1.1` | `config.multiline`, `metadata.localization` | 不支持 | [`app.upic.custom-http.json`](https://upic.svend.cc/plugins/updates/app.upic.custom-http.json) |

**官方 Ed25519 公钥**（原始 32 字节标准 Base64）：

```text
l9IMzf9dc2yGEBlmqrBJMaFC0YEqltAVWfHkTcRlWp4=
```

## 开发社区插件

uPic 插件运行在 macOS / iOS / iPadOS 原生沙箱化的 QuickJS 引擎中，终端用户无需安装 Node.js 或 npm。插件开发与打包需要 **Node.js 22.13+ 或 24+**。

```sh
# 1. 复制模板创建新插件（也可维护在独立仓库中）
cp -R template plugins/my-provider
cd plugins/my-provider

# 2. 安装官方插件 SDK
npm i -D @upic/plugin-sdk

# 3. 构建 plugin.js 并打包确定性的 .upicplugin 安装包
npx --no-install upic-plugin-build --plugin .
npx --no-install upic-plugin-package --plugin . --out ./dist

# 4. 使用独立保管的 Ed25519 私钥签名更新元数据（私钥严禁提交到 Git）
npx --no-install upic-plugin-sign sign \
  --private-key /path/to/ed25519-private.pem \
  --package ./dist/<id>-<version>.upicplugin \
  --package-url https://your-cdn.example/plugins/<id>-<version>.upicplugin \
  --out ./dist/<id>.json
```

> **直连 HTTPS 要求（拒绝重定向）**：uPic 原生更新下载器严格拒绝 HTTP 重定向。请勿将 GitHub Releases 下载链接（`https://github.com/.../releases/download/...`）填入 `updateURL` 或 `packageURL`；请使用 Cloudflare R2/Pages、GitHub Pages、`raw.githubusercontent.com` 或自有直连 HTTPS CDN 托管更新 JSON 与 `.upicplugin` 安装包。

## 本地校验

```sh
# 零外部依赖，Node 22/24 秒级完成校验
node scripts/validate-registry.mjs
```

维护者从 `gee1k/uPic` 同步官方插件发布元数据：

```sh
node scripts/sync-official.mjs \
  --official-dir /path/to/uPic/OfficialPlugins \
  --packages-dir /path/to/packaged-zips
```

## 贡献与安全

- 提交社区插件前请完整阅读 [CONTRIBUTING.md](CONTRIBUTING.md) 检查清单（`manifest.json`、最小权限 `allowedHosts`、中英双语资源、Ed25519 签名与 `registry.json` 登记）。
- 第三方插件在安装后默认处于未信任状态，需由用户在 uPic 插件管理页审查其域名白名单与字段后手动授权启用。
- 本仓库遵循 [Apache License 2.0](LICENSE) 开源协议。
