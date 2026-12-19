#!/usr/bin/env node
/**
 * Deterministically synchronize the official plugin entries in registry.json
 * from gee1k/uPic's OfficialPlugins/ manifests, locales, and packaged .upicplugin archives.
 *
 * Preserves all existing tier="community" entries in registry.json.
 */
import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { existsSync } from 'node:fs';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { STRICT_SEMVER_RE, validateAll, validateHTTPSURL } from './validate-registry.mjs';

const scriptDir = dirname(fileURLToPath(import.meta.url));
const defaultRepoRoot = resolve(scriptDir, '..');

const DEFAULT_UPDATE_BASE_URL = 'https://plugins.upic.svend.cc/updates';

const CANONICAL_OFFICIAL_ORDER = [
  'app.upic.s3',
  'app.upic.oss',
  'app.upic.cos',
  'app.upic.qiniu',
  'app.upic.github',
  'app.upic.imgur',
  'app.upic.lsky',
  'app.upic.see',
  'app.upic.webdav',
  'app.upic.custom-http',
];

function canonicalRank(id) {
  const index = CANONICAL_OFFICIAL_ORDER.indexOf(id);
  return index === -1 ? Number.MAX_SAFE_INTEGER : index;
}

function normalizeBaseURL(url) {
  return url.replace(/\/+$/, '');
}

function compareVersion(a, b) {
  const left = a.split('.').map(Number), right = b.split('.').map(Number);
  return left[0] - right[0] || left[1] - right[1] || left[2] - right[2];
}

async function readJSON(filePath) {
  return JSON.parse(await readFile(filePath, 'utf8'));
}

function locatePackageFile(packagesDir, filename) {
  const direct = join(packagesDir, filename);
  if (existsSync(direct)) return direct;
  const nested = join(packagesDir, 'packages', filename);
  if (existsSync(nested)) return nested;
  return null;
}

function verifyUpdateMetadata(metadata, expected) {
  if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) {
    throw new Error(`Invalid update metadata JSON for ${expected.id}: expected a JSON object`);
  }
  const { releases = [], ...legacy } = metadata;
  if (!Array.isArray(releases) || ('releases' in metadata && releases.length === 0)) {
    throw new Error(`Invalid releases for ${expected.id}`);
  }
  const versions = new Set();
  const offers = [...releases];
  if (Object.keys(legacy).length) offers.push(legacy);
  const fields = ['id', 'version', 'packageURL', 'sha256', 'minHostVersion'];
  for (const offer of offers) {
    if (!offer || offer.id !== expected.id || Object.keys(offer).some(key => !fields.includes(key))
        || typeof offer.version !== 'string' || !STRICT_SEMVER_RE.test(offer.version) || versions.has(offer.version)
        || typeof offer.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(offer.sha256) || validateHTTPSURL(offer.packageURL).error
        || (offer === legacy ? 'minHostVersion' in offer
          : typeof offer.minHostVersion !== 'string' || !STRICT_SEMVER_RE.test(offer.minHostVersion))) {
      throw new Error(`Invalid release for ${expected.id}`);
    }
    versions.add(offer.version);
  }
  offers.sort((a, b) => compareVersion(b.version, a.version));
  if (!offers.length || fields.some(key => offers[0][key] !== expected[key])) {
    throw new Error(
      `Update metadata mismatch for ${expected.id}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(metadata)}`,
    );
  }
}

async function main(argv) {
  const { values } = parseArgs({
    args: argv,
    allowPositionals: false,
    options: {
      'official-dir': { type: 'string' },
      'packages-dir': { type: 'string' },
      'updates-dir': { type: 'string' },
      registry: { type: 'string' },
      'update-base-url': { type: 'string' },
      'generated-at': { type: 'string' },
      check: { type: 'boolean', default: false },
      help: { type: 'boolean', short: 'h', default: false },
    },
  });

  if (values.help || !values['official-dir'] || !values['packages-dir']) {
    console.log(
      [
        'Usage: node scripts/sync-official.mjs --official-dir <OfficialPlugins> --packages-dir <dist-or-packages> [options]',
        '',
        'Required:',
        '  --official-dir <dir>         Path to gee1k/uPic OfficialPlugins directory',
        '  --packages-dir <dir>         Directory containing <id>-<version>.upicplugin archives',
        '',
        'Optional:',
        '  --updates-dir <dir>          Directory containing plain <id>.json update metadata files to verify',
        '  --registry <path>            Target registry.json path (default: ./registry.json)',
        `  --update-base-url <url>      Official update base URL (default: ${DEFAULT_UPDATE_BASE_URL})`,
        '  --generated-at <iso>         Explicit UTC ISO-8601 timestamp (default: now)',
        '  --check                      Verify registry.json is up to date without modifying it',
        '  -h, --help                   Show this help message',
      ].join('\n'),
    );
    if (!values.help) process.exitCode = 1;
    return;
  }

  const officialDir = resolve(values['official-dir']);
  const packagesDir = resolve(values['packages-dir']);
  const updatesDir = values['updates-dir'] ? resolve(values['updates-dir']) : null;
  const registryPath = resolve(values.registry ?? join(defaultRepoRoot, 'registry.json'));

  const existingRegistry = existsSync(registryPath) ? await readJSON(registryPath) : null;
  const updateBaseURL = normalizeBaseURL(
    values['update-base-url'] ?? existingRegistry?.updateBaseURL ?? DEFAULT_UPDATE_BASE_URL,
  );

  const baseURLCheck = validateHTTPSURL(updateBaseURL, {
    requirePublicHost: true,
    disallowShorteners: true,
    disallowTrailingSlash: true,
    disallowQuery: true,
  });
  if (baseURLCheck.error) {
    throw new Error(`Invalid --update-base-url: ${baseURLCheck.error}`);
  }

  const dirEntries = await readdir(officialDir, { withFileTypes: true });
  const officialEntries = [];

  for (const dirEntry of dirEntries) {
    if (!dirEntry.isDirectory() || dirEntry.name.startsWith('.') || ['dist', 'releases'].includes(dirEntry.name)) {
      continue;
    }
    const slug = dirEntry.name;
    const pluginDir = join(officialDir, slug);
    const manifestPath = join(pluginDir, 'manifest.json');
    if (!existsSync(manifestPath)) continue;

    const manifest = await readJSON(manifestPath);
    if (manifest.id !== `app.upic.${slug}`) throw new Error(`Unexpected plugin ID for ${slug}`);
    if (typeof manifest.version !== 'string' || !STRICT_SEMVER_RE.test(manifest.version)) {
      throw new Error(`Invalid version for ${manifest.id}`);
    }
    if (typeof manifest.minHostVersion !== 'string' || !STRICT_SEMVER_RE.test(manifest.minHostVersion)) {
      throw new Error(`Invalid minHostVersion for ${manifest.id}`);
    }
    const enPath = join(pluginDir, 'locales', 'en.json');
    const zhPath = join(pluginDir, 'locales', 'zh-Hans.json');
    const en = existsSync(enPath) ? await readJSON(enPath) : {};
    const zh = existsSync(zhPath) ? await readJSON(zhPath) : {};

    const filename = `${manifest.id}-${manifest.version}.upicplugin`;
    const packagePath = locatePackageFile(packagesDir, filename);
    if (!packagePath) {
      throw new Error(`Missing packaged archive "${filename}" in ${packagesDir}`);
    }

    const archiveBytes = await readFile(packagePath);
    const sha256 = createHash('sha256').update(archiveBytes).digest('hex');

    const prior = existingRegistry?.plugins?.find(p => p.id === manifest.id);
    if (prior && (typeof prior.version !== 'string' || !STRICT_SEMVER_RE.test(prior.version))) {
      throw new Error(`Invalid registry version for ${manifest.id}`);
    }
    if (prior && (compareVersion(prior.version, manifest.version) > 0 ||
        (prior.version === manifest.version && (prior.sha256 !== sha256 || prior.minHostVersion !== manifest.minHostVersion)))) {
      throw new Error(`Refusing a downgrade or same-version replacement for ${manifest.id}`);
    }

    const expectedUpdateURL = `${updateBaseURL}/${manifest.id}.json`;
    const expectedPackageURL = `${updateBaseURL}/packages/${filename}`;

    if (manifest.updateURL && manifest.updateURL !== expectedUpdateURL) {
      throw new Error(
        `Manifest updateURL mismatch for ${manifest.id}: manifest has "${manifest.updateURL}", expected "${expectedUpdateURL}"`,
      );
    }
    if ('updatePublicKey' in manifest) {
      throw new Error(
        `Manifest for ${manifest.id} still contains legacy updatePublicKey; remove it before syncing`,
      );
    }

    if (updatesDir) {
      const metadataPath = join(updatesDir, `${manifest.id}.json`);
      if (!existsSync(metadataPath)) {
        throw new Error(`Missing update metadata "${manifest.id}.json" in ${updatesDir}`);
      }
      const metadata = await readJSON(metadataPath);
      verifyUpdateMetadata(metadata, {
        id: manifest.id,
        version: manifest.version,
        minHostVersion: manifest.minHostVersion,
        packageURL: expectedPackageURL,
        sha256,
      });
    }

    const enName = en['plugin.name'] || manifest.name;
    const zhName = zh['plugin.name'] || manifest.name;
    const enDescription = en['plugin.description'] || manifest.description;
    const zhDescription = zh['plugin.description'] || manifest.description;
    const repoURL = `https://github.com/gee1k/uPic/tree/main/OfficialPlugins/${slug}`;

    officialEntries.push({
      id: manifest.id,
      name: enName,
      localizedNames: {
        en: enName,
        'zh-Hans': zhName,
      },
      description: enDescription,
      localizedDescriptions: {
        en: enDescription,
        'zh-Hans': zhDescription,
      },
      version: manifest.version,
      minHostVersion: manifest.minHostVersion,
      tier: 'official',
      builtIn: true,
      author: manifest.publisher || 'uPic',
      license: 'Apache-2.0',
      homepage: manifest.homepage || repoURL,
      repository: repoURL,
      capabilities: Array.isArray(manifest.requiredCapabilities) ? [...manifest.requiredCapabilities] : [],
      allowedHosts: Array.isArray(manifest.allowedHosts) ? [...manifest.allowedHosts] : [],
      packageURL: expectedPackageURL,
      updateURL: expectedUpdateURL,
      sha256,
    });
  }

  if (officialEntries.length === 0) {
    throw new Error(`No official plugins found under ${officialDir}`);
  }

  if (!CANONICAL_OFFICIAL_ORDER.every(id => officialEntries.some(entry => entry.id === id))) {
    throw new Error('Incomplete official plugin set');
  }

  officialEntries.sort((a, b) => {
    const rankDiff = canonicalRank(a.id) - canonicalRank(b.id);
    return rankDiff !== 0 ? rankDiff : a.id.localeCompare(b.id);
  });

  const preservedCommunity = Array.isArray(existingRegistry?.plugins)
    ? existingRegistry.plugins
        .filter(entry => entry && entry.tier === 'community')
    : [];

  const plugins = [...officialEntries, ...preservedCommunity];
  const unchanged = existingRegistry?.updateBaseURL === updateBaseURL && isDeepStrictEqual(existingRegistry.plugins, plugins);
  const nextRegistry = {
    schemaVersion: 1,
    generatedAt:
      values['generated-at'] ??
      ((values.check || unchanged) && existingRegistry?.generatedAt ? existingRegistry.generatedAt : new Date().toISOString()),
    updateBaseURL,
    plugins,
  };

  const formatted = JSON.stringify(nextRegistry, null, 2) + '\n';

  const validation = await validateAll({
    registry: nextRegistry,
    schemaPath: join(defaultRepoRoot, 'schema/registry.schema.json'),
    pluginsDir: join(defaultRepoRoot, 'plugins'),
    templateDir: join(defaultRepoRoot, 'template'),
    allowPendingSha: false,
  });
  if (!validation.ok) {
    throw new Error(`Generated registry.json failed validation:\n  - ${validation.errors.join('\n  - ')}`);
  }

  if (values.check) {
    const current = existsSync(registryPath) ? await readFile(registryPath, 'utf8') : '';
    const currentParsed = current ? JSON.parse(current) : null;
    const normalizedCurrent = currentParsed
      ? JSON.stringify({ ...currentParsed, generatedAt: nextRegistry.generatedAt }, null, 2) + '\n'
      : '';
    if (normalizedCurrent !== formatted) {
      throw new Error('registry.json is out of sync with OfficialPlugins and packaged archives');
    }
    console.log(`OK: ${officialEntries.length} official plugin(s) in registry.json match packaged SHA-256 digests.`);
    return;
  }

  await writeFile(registryPath, formatted, 'utf8');

  console.log(
    `Synced ${officialEntries.length} official plugin(s) (preserved ${preservedCommunity.length} community plugin(s)) -> ${registryPath}`,
  );
  for (const plugin of officialEntries) {
    console.log(`  ${plugin.id.padEnd(22)} ${plugin.version.padEnd(8)} ${plugin.sha256}`);
  }
}

const isEntry =
  process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url;
if (isEntry) {
  main(process.argv.slice(2)).catch(error => {
    console.error(`sync-official: ${error.message}`);
    process.exitCode = 1;
  });
}
