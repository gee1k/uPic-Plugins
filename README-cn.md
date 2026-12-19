# uPic 插件仓库

<p align="center">
  <a href="README.md">English</a> · <strong>简体中文</strong>
</p>

<p align="center">
  <a href="https://upic.svend.cc/plugins/">插件目录</a> ·
  <a href="https://github.com/gee1k/uPic">uPic</a> ·
  <a href="https://github.com/gee1k/uPic-Integrations">生态集成</a> ·
  <a href="registry.json">注册表 JSON</a> ·
  <a href="CONTRIBUTING.md">贡献指南</a>
</p>

**uPic**（macOS / iOS / iPadOS）的官方插件注册表、开发模板与社区插件仓库。

- **[`registry.json`](registry.json)**（[Schema](schema/registry.schema.json)）— 官方与社区插件索引，包含中英文元数据、SHA-256 校验值与 HTTPS 下载地址。
- **[`template/`](template/)** — 基于 [`@upic/plugin-sdk`](https://www.npmjs.com/package/@upic/plugin-sdk) 的社区插件开发模板。
- **[`plugins/`](plugins/README.md)** — 托管在本仓库中的社区插件目录。

## 官方内置插件

维护于 [`gee1k/uPic`](https://github.com/gee1k/uPic/tree/main/OfficialPlugins) 并随 uPic 内置分发。在线更新托管于 `https://plugins.upic.svend.cc/updates/`（索引：`https://plugins.upic.svend.cc/registry.json`）。

| 插件 | ID | 远端删除 | 更新 JSON |
| --- | --- | :---: | --- |
| **S3 兼容存储** | `app.upic.s3` | 支持 | [`app.upic.s3.json`](https://plugins.upic.svend.cc/updates/app.upic.s3.json) |
| **阿里云 OSS** | `app.upic.oss` | 支持 | [`app.upic.oss.json`](https://plugins.upic.svend.cc/updates/app.upic.oss.json) |
| **腾讯云 COS** | `app.upic.cos` | 支持 | [`app.upic.cos.json`](https://plugins.upic.svend.cc/updates/app.upic.cos.json) |
| **七牛云 Kodo** | `app.upic.qiniu` | 支持 | [`app.upic.qiniu.json`](https://plugins.upic.svend.cc/updates/app.upic.qiniu.json) |
| **GitHub** | `app.upic.github` | 支持 | [`app.upic.github.json`](https://plugins.upic.svend.cc/updates/app.upic.github.json) |
| **Imgur** | `app.upic.imgur` | 不支持 | [`app.upic.imgur.json`](https://plugins.upic.svend.cc/updates/app.upic.imgur.json) |
| **兰空图床 (Lsky Pro)** | `app.upic.lsky` | 支持 | [`app.upic.lsky.json`](https://plugins.upic.svend.cc/updates/app.upic.lsky.json) |
| **S.EE** | `app.upic.see` | 不支持 | [`app.upic.see.json`](https://plugins.upic.svend.cc/updates/app.upic.see.json) |
| **WebDAV** | `app.upic.webdav` | 支持 | [`app.upic.webdav.json`](https://plugins.upic.svend.cc/updates/app.upic.webdav.json) |
| **自定义 HTTP 接口** | `app.upic.custom-http` | 不支持 | [`app.upic.custom-http.json`](https://plugins.upic.svend.cc/updates/app.upic.custom-http.json) |

## 快速开始

需要 **Node.js 22.13+ 或 24+**。

```sh
# 1. 复制模板并安装 @upic/plugin-sdk
cp -R template plugins/my-provider
cd plugins/my-provider
npm install

# 2. 构建 plugin.js 并打包 .upicplugin 安装包
npx --no-install upic-plugin-build --plugin .
npx --no-install upic-plugin-package --plugin . --out ./dist

# 3. 将 ./dist/<id>-<version>.upicplugin 上传到 GitHub Releases 或任意 HTTPS 地址
#    可选：生成更新元数据 JSON 以支持应用内检查更新
npx --no-install upic-plugin-update generate \
  --package ./dist/<id>-<version>.upicplugin \
  --package-url https://github.com/<owner>/<repo>/releases/download/v<version>/<id>-<version>.upicplugin \
  --out ./dist/<id>.json
```

用户可双击 `.upicplugin` 文件，或在 uPic 中粘贴 HTTPS 链接安装社区插件。

## 本地校验

```sh
node scripts/validate-registry.mjs
node --test scripts/registry.test.mjs
```

## 官方插件同步

[主仓库的 Publish Plugins](https://github.com/gee1k/uPic/actions/workflows/plugin-artifacts.yml) 在 main 手动运行一次，自动发布有变化的安装包、更新索引和两份目录。版本、最低 uPic 版本及下载地址见 [registry.json](registry.json)。同步只重新生成官方条目，保留社区条目。这里的 `validate.yml` 在 main 推送、PR 和手动运行时执行校验。

每个新插件版本都在清单与目录中填写相同的 `minHostVersion`。uPic 读取对应的 `updateURL`，选择当前应用可用的最高插件版本。详情见[发布手册](https://github.com/gee1k/uPic/blob/main/docs/release/app-and-plugins.md)。

## 贡献与许可

- 提交插件前请阅读 [CONTRIBUTING.md](CONTRIBUTING.md)（包含 Manifest 规范、托管要求与 PR 检查清单）。
- 第三方插件需经用户在 uPic 中审查并手动授权后才会运行。
- 本仓库采用 [Apache License 2.0](LICENSE) 开源许可。
