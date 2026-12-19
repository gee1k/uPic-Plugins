# Plugin registry maintenance

- Follow the [release runbook](https://github.com/gee1k/uPic/blob/main/docs/release/app-and-plugins.md). Official packages and both copies of `registry.json` are published together by **Publish Plugins** on `gee1k/uPic` main. Never edit official entries by hand or point them at unverified archives. Preserve all community entries.
- New releases declare `version` and `minHostVersion` using strict major.minor.patch. Copy the minimum from the manifest exactly. List the actual native dependencies in `capabilities`. Official archives published before this field existed may omit it. Keep historical bytes and SHA-256 values intact.
- `scripts/sync-official.mjs` runs without publication credentials. Preserve the timestamp on an unchanged directory. The release job commits just `registry.json` with a normal push after verifying all packages and indexes. Concurrent edits must cause a retry.
- `validate.yml` checks main pushes, PRs and manual runs. Run `npm run validate` and `node --test scripts/registry.test.mjs` locally. Use a temporary `--registry` path when testing directory generation. Check both READMEs and the community template when changing the schema.
- Obtain authorization before merging or publishing. Publish the matching SDK to npm before rolling out a template that depends on it.
