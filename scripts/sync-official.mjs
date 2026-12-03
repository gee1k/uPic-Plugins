#!/usr/bin/env node
/**
 * Deterministically synchronize the official plugin entries in registry.json
 * from gee1k/uPic's OfficialPlugins/ manifests, locales, and packaged .upicplugin archives.
 *
 * Preserves all existing tier="community" entries in registry.json.
 */
import { createHash, createPublicKey, verify } from 'node:crypto';
import { existsSync } from 'node:fs';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { validateAll, validateEd25519PublicKey, validateHTTPSURL } from './validate-registry.mjs';

const scriptDir = dirname(fileURLToPath(import.meta.url));
const defaultRepoRoot = resolve(scriptDir, '..');

const DEFAULT_UPDATE_BASE_URL = 'https://plugins.upic.svend.cc/updates';
const DEFAULT_OFFICIAL_PUBLIC_KEY = 'l9IMzf9dc2yGEBlmqrBJMaFC0YEqltAVWfHkTcRlWp4=';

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

function verifyUpdateEnvelope(envelope, publicKeyBase64, expected) {
  if (typeof envelope?.payload !== 'string' || typeof envelope?.signature !== 'string') {
    throw new Error(`Invalid signed update envelope for ${expected.id}`);
  }
  const payloadBytes = Buffer.from(envelope.payload, 'base64');
  const signatureBytes = Buffer.from(envelope.signature, 'base64');
  if (
    payloadBytes.toString('base64') !== envelope.payload ||
    signatureBytes.length !== 64 ||
    signatureBytes.toString('base64') !== envelope.signature
  ) {
    throw new Error(`Malformed Base64 payload/signature in update envelope for ${expected.id}`);
  }
  const keyBytes = Buffer.from(publicKeyBase64, 'base64');
  const publicKey = createPublicKey({
    key: { kty: 'OKP', crv: 'Ed25519', x: keyBytes.toString('base64url') },
    format: 'jwk',
  });
  if (!verify(null, payloadBytes, publicKey, signatureBytes)) {
    throw new Error(`Ed25519 signature verification failed for ${expected.id}`);
  }
  const offer = JSON.parse(payloadBytes.toString('utf8'));
  if (
    offer.id !== expected.id ||
    offer.version !== expected.version ||
    offer.packageURL !== expected.packageURL ||
    offer.sha256 !== expected.sha256
  ) {
    throw new Error(
      `Signed update envelope mismatch for ${expected.id}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(offer)}`,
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
      'official-public-key': { type: 'string' },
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
        '  --updates-dir <dir>          Directory containing signed <id>.json envelopes to verify',
        '  --registry <path>            Target registry.json path (default: ./registry.json)',
        `  --update-base-url <url>      Official update base URL (default: ${DEFAULT_UPDATE_BASE_URL})`,
        `  --official-public-key <b64>  Official 32-byte Ed25519 public key (default: ${DEFAULT_OFFICIAL_PUBLIC_KEY})`,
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
  const officialPublicKey =
    values['official-public-key'] ?? existingRegistry?.officialPublicKey ?? DEFAULT_OFFICIAL_PUBLIC_KEY;

  const baseURLCheck = validateHTTPSURL(updateBaseURL, {
    directNoRedirect: true,
    requirePublicHost: true,
    disallowTrailingSlash: true,
    disallowQuery: true,
  });
  if (baseURLCheck.error) {
    throw new Error(`Invalid --update-base-url: ${baseURLCheck.error}`);
  }
  const keyErr = validateEd25519PublicKey(officialPublicKey);
  if (keyErr) {
    throw new Error(`Invalid --official-public-key: ${keyErr}`);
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

    const expectedUpdateURL = `${updateBaseURL}/${manifest.id}.json`;
    const expectedPackageURL = `${updateBaseURL}/packages/${filename}`;

    if (manifest.updateURL && manifest.updateURL !== expectedUpdateURL) {
      throw new Error(
        `Manifest updateURL mismatch for ${manifest.id}: manifest has "${manifest.updateURL}", expected "${expectedUpdateURL}"`,
      );
    }
    if (manifest.updatePublicKey && manifest.updatePublicKey !== officialPublicKey) {
      throw new Error(
        `Manifest updatePublicKey mismatch for ${manifest.id}: manifest has "${manifest.updatePublicKey}", expected "${officialPublicKey}"`,
      );
    }

    if (updatesDir) {
      const envelopePath = join(updatesDir, `${manifest.id}.json`);
      if (!existsSync(envelopePath)) {
        throw new Error(`Missing signed update envelope "${manifest.id}.json" in ${updatesDir}`);
      }
      const envelope = await readJSON(envelopePath);
      verifyUpdateEnvelope(envelope, officialPublicKey, {
        id: manifest.id,
        version: manifest.version,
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
      updatePublicKey: officialPublicKey,
      sha256,
      minSDKVersion: manifest.sdkVersion,
    });
  }

  if (officialEntries.length === 0) {
    throw new Error(`No official plugins found under ${officialDir}`);
  }

  officialEntries.sort((a, b) => {
    const rankDiff = canonicalRank(a.id) - canonicalRank(b.id);
    return rankDiff !== 0 ? rankDiff : a.id.localeCompare(b.id);
  });

  const preservedCommunity = Array.isArray(existingRegistry?.plugins)
    ? existingRegistry.plugins
        .filter(entry => entry && entry.tier === 'community')
        .sort((a, b) => String(a.id).localeCompare(String(b.id)))
    : [];

  const nextRegistry = {
    schemaVersion: 1,
    generatedAt:
      values['generated-at'] ??
      (values.check && existingRegistry?.generatedAt ? existingRegistry.generatedAt : new Date().toISOString()),
    updateBaseURL,
    officialPublicKey,
    plugins: [...officialEntries, ...preservedCommunity],
  };

  const formatted = JSON.stringify(nextRegistry, null, 2) + '\n';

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

  const validation = await validateAll({
    registryPath,
    schemaPath: join(defaultRepoRoot, 'schema/registry.schema.json'),
    pluginsDir: join(defaultRepoRoot, 'plugins'),
    templateDir: join(defaultRepoRoot, 'template'),
    allowPendingSha: false,
  });
  if (!validation.ok) {
    throw new Error(`Generated registry.json failed validation:\n  - ${validation.errors.join('\n  - ')}`);
  }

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
