import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateAll } from './validate-registry.mjs';

async function fixture() {
  const registry = JSON.parse(await readFile(new URL('../registry.json', import.meta.url)));
  const plugin = registry.plugins.find(entry => entry.id === 'app.upic.s3');
  plugin.minHostVersion = '2.1.3';
  return { registry, plugin };
}

test('minimum host is independent of native capabilities and legacy entries remain readable', async () => {
  const { registry, plugin } = await fixture();
  assert.deepEqual((await validateAll({ registry })).errors, []);
  for (const invalid of [null, '2.1', '02.1.3', '2.1.3-beta', 213]) {
    plugin.minHostVersion = invalid;
    assert.equal((await validateAll({ registry })).ok, false);
  }
  delete plugin.minHostVersion;
  assert.equal((await validateAll({ registry })).ok, true);
  plugin.minHostVersion = '2.10.0';
  plugin.capabilities.push('config.unknown');
  assert.equal((await validateAll({ registry })).ok, false);
  plugin.capabilities.pop();
  plugin.minSDKVersion = 2;
  assert.equal((await validateAll({ registry })).ok, false);
});

test('only the official Qiniu regional management rule is accepted', async () => {
  const { registry, plugin } = await fixture();
  const qiniu = registry.plugins.find(entry => entry.id === 'app.upic.qiniu');
  qiniu.allowedHosts = ['rs.qiniuapi.com', '*.qiniuapi.com'];
  assert.deepEqual((await validateAll({ registry })).errors, []);
  plugin.allowedHosts = ['*.qiniuapi.com'];
  assert.equal((await validateAll({ registry })).ok, false);
  plugin.allowedHosts = [];
  qiniu.allowedHosts = ['*.example.com'];
  assert.equal((await validateAll({ registry })).ok, false);
});

test('full sync preserves community entries and does not republish identical content', async t => {
  const work = await mkdtemp(join(tmpdir(), 'upic-registry-'));
  t.after(() => rm(work, { recursive: true, force: true }));
  const path = join(work, 'registry.json');
  const { registry, plugin } = await fixture();
  const community = { ...plugin, id: 'org.example.demo', tier: 'community', builtIn: false,
    packageURL: 'https://github.com/example/demo/releases/download/v1/demo.upicplugin',
    updateURL: 'https://raw.githubusercontent.com/example/demo/main/update.json' };
  registry.plugins.push(community);
  await writeFile(path, JSON.stringify(registry));
  for (const entry of registry.plugins.filter(item => item.tier === 'official')) {
    const directory = join(work, entry.id.slice('app.upic.'.length));
    await mkdir(directory);
    const version = (Number(entry.version.split('.')[0]) + 1) + '.0.10';
    const manifest = { ...entry, version, minHostVersion: '2.2.0', requiredCapabilities: entry.capabilities };
    await writeFile(join(directory, 'manifest.json'), JSON.stringify(manifest));
    await writeFile(join(work, `${entry.id}-${version}.upicplugin`), 'test archive ' + entry.id);
  }
  function sync(...args) {
    return execFileSync(process.execPath, [fileURLToPath(new URL('./sync-official.mjs', import.meta.url)),
      '--official-dir', work, '--packages-dir', work, '--registry', path, ...args], { stdio: 'pipe' });
  }
  sync();
  const first = await readFile(path);
  const generated = JSON.parse(first);
  assert.deepEqual(generated.plugins.at(-1), community);
  assert.ok(generated.plugins.filter(p => p.tier === 'official').every(p => p.minHostVersion === '2.2.0'));
  sync();
  sync('--check');
  assert.deepEqual(await readFile(path), first);

  for (const { id, version, packageURL, sha256, minHostVersion } of generated.plugins.filter(p => p.tier === 'official')) {
    const current = { id, version, packageURL, sha256, minHostVersion };
    const previous = { ...current, version: version.replace(/\.10$/, '.9'), minHostVersion: '2.1.3' };
    await writeFile(join(work, id + '.json'), JSON.stringify({ releases: [previous, current] }));
  }
  sync('--check', '--updates-dir', work);
  const s3 = generated.plugins.find(p => p.id === plugin.id);
  const feed = join(work, s3.id + '.json');
  const { releases } = JSON.parse(await readFile(feed));
  await writeFile(feed, JSON.stringify({ releases: [] }));
  assert.throws(() => sync('--updates-dir', work), /Invalid releases/);
  await writeFile(feed, JSON.stringify({ version: s3.version, releases }));
  assert.throws(() => sync('--updates-dir', work), /Invalid release/);

  await writeFile(join(work, `${s3.id}-${s3.version}.upicplugin`), 'different bytes');
  assert.throws(() => sync(), /same-version replacement/);
  assert.deepEqual(await readFile(path), first);
});
