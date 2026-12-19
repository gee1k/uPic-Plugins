#!/usr/bin/env node
/**
 * Zero-dependency validator for gee1k/uPic-Plugins.
 * Validates schema/registry.schema.json, registry.json, template/, and any community plugins under plugins/*.
 */
import { existsSync } from 'node:fs';
import { lstat, readdir, readFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

const scriptDir = dirname(fileURLToPath(import.meta.url));
const defaultRepoRoot = resolve(scriptDir, '..');

export const SUPPORTED_CAPABILITIES = Object.freeze([
  'crypto.sha384',
  'crypto.sha512',
  'crypto.randombytes',
  'crypto.hkdf.sha256',
  'crypto.rsa.pkcs1v15.sha256',
  'crypto.aes.gcm',
  'crypto.chacha20poly1305',
  'crypto.bytes',
  'config.multiline',
  'config.presets',
  'crypto.ecdsa.p256.sha256',
  'crypto.pbkdf2.sha256',
  'upload.naming',
  'upload.steps',
  'metadata.localization',
  'object.delete',
]);

const SUPPORTED_CAPABILITY_SET = new Set(SUPPORTED_CAPABILITIES);
export const STRICT_SEMVER_RE = /^(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})$/;
const PLUGIN_ID_RE = /^[a-z0-9][a-z0-9.-]{1,79}$/;
const LOCALE_CODE_RE = /^[A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/;
const SHA256_RE = /^[a-f0-9]{64}$/;
const ISO_UTC_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/;
const SPDX_RE = /^[A-Za-z0-9.+-]+(?:\s+(?:OR|AND|WITH)\s+[A-Za-z0-9.+-]+)*$/;
const STRICT_HOST_RE = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/;
const FIELD_ID_RE = /^[A-Za-z][A-Za-z0-9_]{0,63}$/;
const SLUG_RE = /^[a-z0-9][a-z0-9-]{1,62}$/;
const LOCALIZATION_LIMIT = 256 * 1024;
const UTF8 = new TextDecoder('utf-8', { fatal: true });

const URL_SHORTENERS = new Set([
  'bit.ly',
  'tinyurl.com',
  't.co',
  'goo.gl',
  'ow.ly',
  'is.gd',
  'buff.ly',
  'rebrand.ly',
  'shorturl.at',
]);

const DISALLOWED_PUBLIC_HOSTS = new Set([
  'localhost',
  '127.0.0.1',
  '::1',
  '[::1]',
  '0.0.0.0',
  'example.com',
  'example.org',
  'example.net',
  'example.invalid',
]);

const TOP_LEVEL_KEYS = new Set([
  'schemaVersion',
  'generatedAt',
  'updateBaseURL',
  'plugins',
]);

const REQUIRED_PLUGIN_ENTRY_KEYS = new Set([
  'id',
  'name',
  'localizedNames',
  'description',
  'localizedDescriptions',
  'version',
  'tier',
  'builtIn',
  'author',
  'license',
  'homepage',
  'repository',
  'capabilities',
  'allowedHosts',
  'packageURL',
  'sha256',
]);

const OPTIONAL_PLUGIN_ENTRY_KEYS = new Set([
  'updateURL',
  'minHostVersion',
]);

const PLUGIN_ENTRY_KEYS = new Set([
  ...REQUIRED_PLUGIN_ENTRY_KEYS,
  ...OPTIONAL_PLUGIN_ENTRY_KEYS,
]);

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function scalarLength(text) {
  return Array.from(text).length;
}

/**
 * Strip JS line and block comments (preserving string literals) so JSDoc
 * `import('@upic/plugin-sdk')` annotations do not trip static code checks.
 * @param {string} source
 * @returns {string}
 */
function stripJSComments(source) {
  let out = '';
  let i = 0;
  const n = source.length;
  while (i < n) {
    const ch = source[i];
    const next = source[i + 1];
    if (ch === "'" || ch === '"' || ch === '`') {
      const quote = ch;
      out += ch;
      i += 1;
      while (i < n) {
        const c = source[i];
        out += c;
        i += 1;
        if (c === '\\' && i < n) {
          out += source[i];
          i += 1;
        } else if (c === quote) {
          break;
        }
      }
      continue;
    }
    if (ch === '/' && next === '/') {
      i += 2;
      while (i < n && source[i] !== '\n') i += 1;
      continue;
    }
    if (ch === '/' && next === '*') {
      i += 2;
      while (i < n && !(source[i] === '*' && source[i + 1] === '/')) {
        if (source[i] === '\n') out += '\n';
        i += 1;
      }
      i += 2;
      continue;
    }
    out += ch;
    i += 1;
  }
  return out;
}

function isPrivateOrReservedIP(hostname) {
  const bare = hostname.startsWith('[') && hostname.endsWith(']')
    ? hostname.slice(1, -1).toLowerCase()
    : hostname.toLowerCase();

  const ipv4Match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(bare);
  if (ipv4Match) {
    const octets = ipv4Match.slice(1).map(Number);
    if (octets.some(n => n > 255)) return true;
    const [a, b] = octets;
    if (a === 0 || a === 10 || a === 127 || a >= 224) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    return false;
  }

  if (bare.includes(':')) {
    if (
      bare === '::' ||
      bare === '::1' ||
      bare.startsWith('::ffff:') ||
      /^fe[89ab][0-9a-f]:/.test(bare) ||
      /^f[cd][0-9a-f]{2}:/.test(bare)
    ) {
      return true;
    }
  }
  return false;
}

function isDisallowedPublicHost(hostname) {
  const lower = hostname.toLowerCase();
  if (DISALLOWED_PUBLIC_HOSTS.has(lower)) return true;
  if (isPrivateOrReservedIP(lower)) return true;
  if (
    lower.endsWith('.localhost') ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal') ||
    lower.endsWith('.invalid') ||
    lower.endsWith('.example')
  ) {
    return true;
  }
  return false;
}

/**
 * Validate a bounded HTTPS URL following uPic host & SDK update-format rules.
 * GitHub Releases download URLs and raw.githubusercontent.com are explicitly permitted.
 * @param {unknown} value
 * @param {{ requirePublicHost?: boolean, disallowShorteners?: boolean, requirePackageSuffix?: boolean, disallowTrailingSlash?: boolean, disallowQuery?: boolean }} [opts]
 * @returns {{ url?: URL, error?: string }}
 */
export function validateHTTPSURL(value, opts = {}) {
  if (
    typeof value !== 'string' ||
    !value.isWellFormed() ||
    Buffer.byteLength(value, 'utf8') > 8192 ||
    /[\x00-\x20\x7f\\]/.test(value)
  ) {
    return { error: 'must be a bounded HTTPS URL without whitespace, control characters, or backslashes' };
  }
  let url;
  try {
    url = new URL(value);
  } catch {
    return { error: 'must be a valid absolute HTTPS URL' };
  }
  const authority = value.match(/^https:\/\/([^/?#]*)/i)?.[1] ?? '';
  if (url.protocol !== 'https:') {
    return { error: `must use https:// (got ${url.protocol})` };
  }
  if (!url.hostname || authority.includes('@') || value.includes('#') || url.username || url.password) {
    return { error: 'must not contain credentials or a URL fragment' };
  }
  if (url.port && (Number(url.port) < 1 || Number(url.port) > 65535)) {
    return { error: 'explicit port must be between 1 and 65535' };
  }
  if (opts.disallowTrailingSlash && value.endsWith('/')) {
    return { error: 'must not end with a trailing slash' };
  }
  if (opts.disallowQuery && url.search) {
    return { error: 'must not contain query parameters' };
  }

  const host = url.hostname.toLowerCase();
  if (opts.requirePublicHost && isDisallowedPublicHost(host)) {
    return { error: `host "${url.hostname}" is not a public routable hostname` };
  }

  if (opts.disallowShorteners && URL_SHORTENERS.has(host)) {
    return { error: `URL shortener "${url.hostname}" is not allowed` };
  }

  if (opts.requirePackageSuffix && !url.pathname.endsWith('.upicplugin')) {
    return { error: 'pathname must end with .upicplugin' };
  }

  return { url };
}

/**
 * Only the official Qiniu entry may list its regional management API wildcard.
 * @param {unknown} hosts
 * @param {string} context
 * @param {string[]} errors
 * @param {{ requirePublicHost?: boolean, qiniuRegions?: boolean }} [opts]
 */
function validateAllowedHosts(hosts, context, errors, { requirePublicHost = true, qiniuRegions = false } = {}) {
  if (!Array.isArray(hosts)) {
    errors.push(`${context}.allowedHosts must be an array`);
    return;
  }
  if (hosts.length > 64) {
    errors.push(`${context}.allowedHosts exceeds maximum length of 64`);
  }
  const seen = new Set();
  for (const [index, host] of hosts.entries()) {
    const loc = `${context}.allowedHosts[${index}]`;
    if (typeof host !== 'string' || !host) {
      errors.push(`${loc} must be a non-empty string`);
      continue;
    }
    if (qiniuRegions && host === '*.qiniuapi.com') {
      if (seen.has(host)) errors.push(`${loc} ("${host}") is duplicated`);
      seen.add(host);
      continue;
    }
    if (host.includes('*')) {
      errors.push(`${loc} ("${host}") must not use wildcards; declare explicit hostnames or use endpointFields`);
      continue;
    }
    if (/^[a-z]+:\/\//i.test(host) || /^https?:/i.test(host)) {
      errors.push(`${loc} ("${host}") must be a bare hostname without http:// or https:// scheme`);
      continue;
    }
    if (/[/?#:\s]/.test(host)) {
      errors.push(`${loc} ("${host}") must be a bare hostname without paths, ports, or whitespace`);
      continue;
    }
    if (host !== host.toLowerCase()) {
      errors.push(`${loc} ("${host}") must be lowercase`);
      continue;
    }
    if (host.includes('..') || !STRICT_HOST_RE.test(host)) {
      errors.push(`${loc} ("${host}") is not a valid hostname`);
      continue;
    }
    if (requirePublicHost && isDisallowedPublicHost(host)) {
      errors.push(`${loc} ("${host}") must not reference a local or placeholder host`);
      continue;
    }
    if (seen.has(host)) {
      errors.push(`${loc} ("${host}") is duplicated`);
    }
    seen.add(host);
  }
}

function validateLocaleMap(value, context, maxLength, errors) {
  if (!isPlainObject(value)) {
    errors.push(`${context} must be an object with "en" and "zh-Hans" keys`);
    return;
  }
  for (const requiredLocale of ['en', 'zh-Hans']) {
    if (typeof value[requiredLocale] !== 'string' || !value[requiredLocale].trim()) {
      errors.push(`${context}["${requiredLocale}"] is required and must be a non-empty string`);
    }
  }
  for (const [locale, text] of Object.entries(value)) {
    if (!LOCALE_CODE_RE.test(locale)) {
      errors.push(`${context} has invalid locale key "${locale}"`);
    }
    if (typeof text !== 'string' || !text.isWellFormed() || !text.trim() || scalarLength(text) > maxLength) {
      errors.push(`${context}["${locale}"] must be a non-empty string of at most ${maxLength} characters`);
    }
  }
}

function validatePluginID(id, context, errors) {
  if (typeof id !== 'string' || !PLUGIN_ID_RE.test(id) || id.includes('..') || id.endsWith('.')) {
    errors.push(`${context}.id ("${String(id)}") must match reverse-DNS format ^[a-z0-9][a-z0-9.-]{1,79}$ without ".." or trailing "."`);
    return false;
  }
  return true;
}

function validateSemver(version, context, errors) {
  if (typeof version !== 'string' || !STRICT_SEMVER_RE.test(version)) {
    errors.push(`${context}.version ("${String(version)}") must be strict major.minor.patch without leading zeros or suffixes`);
    return false;
  }
  return true;
}

function validateHostVersion(value, context, errors) {
  if (typeof value !== 'string' || !STRICT_SEMVER_RE.test(value)) {
    errors.push(`${context}.minHostVersion must be strict major.minor.patch`);
  }
}

function validateCapabilities(capabilities, context, errors) {
  if (!Array.isArray(capabilities)) {
    errors.push(`${context} must be an array`);
    return;
  }
  if (capabilities.length > 32) {
    errors.push(`${context} exceeds maximum length of 32`);
  }
  const seen = new Set();
  for (const [index, cap] of capabilities.entries()) {
    if (typeof cap !== 'string' || !SUPPORTED_CAPABILITY_SET.has(cap)) {
      errors.push(`${context}[${index}] ("${String(cap)}") is not a supported uPic runtime capability`);
    } else if (seen.has(cap)) {
      errors.push(`${context}[${index}] ("${cap}") is duplicated`);
    }
    seen.add(cap);
  }
}

function localizationSlots(manifest) {
  const label = { limit: 100, nonempty: true };
  const longText = { limit: 4000, nonempty: false };
  const placeholder = { limit: 1000, nonempty: false };
  const slots = new Map([
    ['plugin.name', label],
    ['plugin.description', longText],
  ]);
  const addComposer = (composer, prefix) => {
    for (const part of composer?.parts ?? []) {
      if (!part || typeof part.id !== 'string') continue;
      const p = `${prefix}.parts.${part.id}`;
      slots.set(`${p}.label`, label);
      slots.set(`${p}.help`, longText);
      slots.set(`${p}.placeholder`, placeholder);
      for (const option of part.options ?? []) {
        if (option && typeof option.value === 'string') {
          slots.set(`${p}.options.${option.value}.label`, label);
        }
      }
    }
  };
  for (const field of manifest.fields ?? []) {
    if (!field || typeof field.id !== 'string') continue;
    slots.set(`fields.${field.id}.label`, label);
    slots.set(`fields.${field.id}.help`, longText);
    slots.set(`fields.${field.id}.placeholder`, placeholder);
    for (const option of field.options ?? []) {
      if (option && typeof option.value === 'string') {
        slots.set(`fields.${field.id}.options.${option.value}.label`, label);
      }
    }
  }
  if (manifest.endpointComposer) addComposer(manifest.endpointComposer, 'endpointComposer');
  for (const preset of manifest.presets ?? []) {
    if (!preset || typeof preset.id !== 'string') continue;
    const pp = `presets.${preset.id}`;
    slots.set(`${pp}.name`, label);
    slots.set(`${pp}.subtitle`, { limit: 400, nonempty: false });
    for (const [fieldID, override] of Object.entries(preset.fieldOverrides ?? {})) {
      const fp = `${pp}.fields.${fieldID}`;
      slots.set(`${fp}.label`, label);
      slots.set(`${fp}.help`, longText);
      slots.set(`${fp}.placeholder`, placeholder);
      for (const option of override?.options ?? []) {
        if (option && typeof option.value === 'string') {
          slots.set(`${fp}.options.${option.value}.label`, label);
        }
      }
    }
    if (preset.endpointComposer) addComposer(preset.endpointComposer, `${pp}.endpointComposer`);
  }
  return slots;
}

/**
 * Validate a plugin directory's manifest.json, locales/*.json, package.json, and source files.
 * @param {string} pluginDir
 * @param {{ label: string, isTemplate: boolean }} opts
 * @param {string[]} errors
 * @returns {Promise<{ manifest?: Record<string, any> }>}
 */
async function validatePluginDirectory(pluginDir, { label, isTemplate }, errors) {
  const requiredFiles = isTemplate
    ? ['package.json', 'manifest.json', 'plugin.mjs', 'locales/en.json', 'locales/zh-Hans.json', 'README.md']
    : ['package.json', 'manifest.json', 'plugin.mjs', 'plugin.js', 'locales/en.json', 'locales/zh-Hans.json', 'README.md'];

  for (const rel of requiredFiles) {
    const full = join(pluginDir, rel);
    if (!existsSync(full)) {
      errors.push(`${label}: missing required file ${rel}`);
    }
  }

  // 1. Validate package.json
  const pkgPath = join(pluginDir, 'package.json');
  if (existsSync(pkgPath)) {
    try {
      const pkg = JSON.parse(await readFile(pkgPath, 'utf8'));
      if (!isPlainObject(pkg)) {
        errors.push(`${label}/package.json must be a JSON object`);
      } else {
        if (pkg.type !== 'module') {
          errors.push(`${label}/package.json must set "type": "module"`);
        }
        const sdkDep = pkg.devDependencies?.['@upic/plugin-sdk'] ?? pkg.dependencies?.['@upic/plugin-sdk'];
        if (typeof sdkDep !== 'string' || !sdkDep.trim()) {
          errors.push(`${label}/package.json must depend on "@upic/plugin-sdk" (recommended in devDependencies)`);
        } else if (
          /^(?:file:|link:|workspace:|git\+|https?:|\.{0,2}\/|~\/)/i.test(sdkDep.trim())
        ) {
          errors.push(`${label}/package.json "@upic/plugin-sdk" ("${sdkDep}") must use a published npm semver range, not a local path or URL`);
        }
      }
    } catch (error) {
      errors.push(`${label}/package.json is not valid JSON: ${error.message}`);
    }
  }

  // 2. Validate manifest.json
  const manifestPath = join(pluginDir, 'manifest.json');
  if (!existsSync(manifestPath)) return {};

  let manifest;
  try {
    manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
  } catch (error) {
    errors.push(`${label}/manifest.json is not valid JSON: ${error.message}`);
    return {};
  }

  if (!isPlainObject(manifest)) {
    errors.push(`${label}/manifest.json must be a JSON object`);
    return {};
  }

  const mCtx = `${label}/manifest.json`;
  validatePluginID(manifest.id, mCtx, errors);
  if (!isTemplate && typeof manifest.id === 'string' && manifest.id.startsWith('app.upic.')) {
    errors.push(`${mCtx}.id ("${manifest.id}") uses reserved official namespace "app.upic.*"`);
  }
  validateSemver(manifest.version, mCtx, errors);

  if ('sdkVersion' in manifest) errors.push(`${mCtx}: remove obsolete sdkVersion`);
  if (typeof manifest.name !== 'string' || !manifest.name.trim() || scalarLength(manifest.name) > 100) {
    errors.push(`${mCtx}.name must be a non-empty string of at most 100 characters`);
  }
  if (typeof manifest.publisher !== 'string' || !manifest.publisher.trim() || scalarLength(manifest.publisher) > 100) {
    errors.push(`${mCtx}.publisher must be a non-empty string of at most 100 characters`);
  }
  if (typeof manifest.description !== 'string' || scalarLength(manifest.description) > 4000) {
    errors.push(`${mCtx}.description must be a string of at most 4000 characters`);
  }
  if (manifest.entry !== 'plugin.js') {
    errors.push(`${mCtx}.entry must be "plugin.js"`);
  }
  if (manifest.homepage != null) {
    const hp = validateHTTPSURL(manifest.homepage);
    if (hp.error) errors.push(`${mCtx}.homepage ${hp.error}`);
  }

  const requiredCaps = manifest.requiredCapabilities ?? [];
  validateHostVersion(manifest.minHostVersion, mCtx, errors);
  validateCapabilities(requiredCaps, `${mCtx}.requiredCapabilities`, errors);

  if (manifest.fileSaveCapability != null) {
    if (!['serverAssigned', 'filename', 'objectKey'].includes(manifest.fileSaveCapability)) {
      errors.push(`${mCtx}.fileSaveCapability must be "serverAssigned", "filename", or "objectKey"`);
    } else if (
      manifest.fileSaveCapability !== 'serverAssigned' &&
      (!Array.isArray(requiredCaps) || !requiredCaps.includes('upload.naming'))
    ) {
      errors.push(`${mCtx}.fileSaveCapability="${manifest.fileSaveCapability}" requires "upload.naming" in requiredCapabilities`);
    }
  }

  // Validate fields
  const fieldIds = new Set();
  const textFieldIds = new Set();
  if (!Array.isArray(manifest.fields) || manifest.fields.length > 64) {
    errors.push(`${mCtx}.fields must be an array of at most 64 items`);
  } else {
    for (const [index, field] of manifest.fields.entries()) {
      const fCtx = `${mCtx}.fields[${index}]`;
      if (!isPlainObject(field)) {
        errors.push(`${fCtx} must be an object`);
        continue;
      }
      if (typeof field.id !== 'string' || !FIELD_ID_RE.test(field.id)) {
        errors.push(`${fCtx}.id must match ^[A-Za-z][A-Za-z0-9_]{0,63}$`);
      } else if (fieldIds.has(field.id)) {
        errors.push(`${fCtx}.id ("${field.id}") is duplicated`);
      } else {
        fieldIds.add(field.id);
        if (field.type === 'text') textFieldIds.add(field.id);
      }
      if (typeof field.label !== 'string' || !field.label.trim() || scalarLength(field.label) > 100) {
        errors.push(`${fCtx}.label must be a non-empty string of at most 100 characters`);
      }
      if (!['text', 'secret', 'choice', 'toggle'].includes(field.type)) {
        errors.push(`${fCtx}.type must be one of text, secret, choice, toggle`);
      }
      if (typeof field.required !== 'boolean') {
        errors.push(`${fCtx}.required must be a boolean`);
      }
      if (field.credentialRole != null) {
        if (field.type !== 'secret' || !['identifier', 'secret'].includes(field.credentialRole)) {
          errors.push(`${fCtx}.credentialRole requires type="secret" and value "identifier" or "secret"`);
        }
      }
      if (field.multiline != null) {
        if (typeof field.multiline !== 'boolean' || !['text', 'secret'].includes(field.type)) {
          errors.push(`${fCtx}.multiline must be a boolean on a text or secret field`);
        } else if (
          field.multiline === true &&
          (!Array.isArray(requiredCaps) || !requiredCaps.includes('config.multiline'))
        ) {
          errors.push(`${fCtx}.multiline=true requires "config.multiline" in requiredCapabilities`);
        }
      }
      for (const optKey of ['placeholder', 'defaultValue', 'help']) {
        if (field[optKey] != null && typeof field[optKey] !== 'string') {
          errors.push(`${fCtx}.${optKey} must be a string`);
        }
      }
      if (field.options != null) {
        if (!Array.isArray(field.options) || field.options.length > 100) {
          errors.push(`${fCtx}.options must be an array of at most 100 choices`);
        } else {
          for (const [oIndex, option] of field.options.entries()) {
            if (!isPlainObject(option) || typeof option.value !== 'string' || typeof option.label !== 'string') {
              errors.push(`${fCtx}.options[${oIndex}] requires string value and label`);
            }
          }
        }
      }
    }
  }

  // Validate endpointFields
  if (!Array.isArray(manifest.endpointFields) || manifest.endpointFields.length > 16) {
    errors.push(`${mCtx}.endpointFields must be an array of at most 16 items`);
  } else {
    const seenEndpoints = new Set();
    for (const [index, id] of manifest.endpointFields.entries()) {
      if (typeof id !== 'string' || !textFieldIds.has(id)) {
        errors.push(`${mCtx}.endpointFields[${index}] ("${String(id)}") must reference a field with type="text"`);
      } else if (seenEndpoints.has(id)) {
        errors.push(`${mCtx}.endpointFields[${index}] ("${id}") is duplicated`);
      }
      seenEndpoints.add(id);
    }
  }

  // Validate allowedHosts (strict safety)
  validateAllowedHosts(manifest.allowedHosts, mCtx, errors, { requirePublicHost: !isTemplate });

  // Validate optional updateURL in manifest (reject removed legacy updatePublicKey)
  if (manifest.updateURL != null) {
    const res = validateHTTPSURL(manifest.updateURL, {
      requirePublicHost: !isTemplate,
      disallowShorteners: true,
    });
    if (res.error) errors.push(`${mCtx}.updateURL ${res.error}`);
  }
  if ('updatePublicKey' in manifest) {
    errors.push(`${mCtx}.updatePublicKey is no longer supported (uPic verifies updates via HTTPS + SHA-256)`);
  }

  // Validate localization declarations and locale catalogs
  if (!isPlainObject(manifest.localizations)) {
    errors.push(`${mCtx}.localizations must declare "en" and "zh-Hans" catalogs`);
  } else {
    if (!Array.isArray(requiredCaps) || !requiredCaps.includes('metadata.localization')) {
      errors.push(`${mCtx}.localizations requires "metadata.localization" in requiredCapabilities`);
    }
    if (typeof manifest.defaultLocale !== 'string' || !LOCALE_CODE_RE.test(manifest.defaultLocale)) {
      errors.push(`${mCtx}.defaultLocale must be a valid BCP-47 locale code`);
    }
    for (const requiredLocale of ['en', 'zh-Hans']) {
      if (typeof manifest.localizations[requiredLocale] !== 'string') {
        errors.push(`${mCtx}.localizations["${requiredLocale}"] is required`);
      }
    }
    const slots = localizationSlots(manifest);
    const seenPaths = new Set();
    const seenLocales = new Set();
    for (const [locale, relPath] of Object.entries(manifest.localizations)) {
      if (!LOCALE_CODE_RE.test(locale) || seenLocales.has(locale.toLowerCase())) {
        errors.push(`${mCtx}.localizations has invalid or duplicate locale "${locale}"`);
        continue;
      }
      seenLocales.add(locale.toLowerCase());
      if (
        typeof relPath !== 'string' ||
        !/^locales\/[A-Za-z0-9][A-Za-z0-9._-]*\.json$/.test(relPath) ||
        seenPaths.has(relPath.toLowerCase())
      ) {
        errors.push(`${mCtx}.localizations["${locale}"] path "${String(relPath)}" must be a distinct locales/*.json path`);
        continue;
      }
      seenPaths.add(relPath.toLowerCase());
      const fullLocalePath = join(pluginDir, relPath);
      if (!existsSync(fullLocalePath)) {
        errors.push(`${label}: declared localization file ${relPath} does not exist`);
        continue;
      }
      try {
        const info = await lstat(fullLocalePath);
        if (!info.isFile() || info.isSymbolicLink()) {
          errors.push(`${label}/${relPath} must be a regular file, not a symlink`);
          continue;
        }
        const raw = await readFile(fullLocalePath);
        if (raw.length === 0 || raw.length > LOCALIZATION_LIMIT) {
          errors.push(`${label}/${relPath} must be non-empty and at most 256 KiB`);
          continue;
        }
        const catalog = JSON.parse(UTF8.decode(raw));
        if (!isPlainObject(catalog)) {
          errors.push(`${label}/${relPath} must be a flat JSON object`);
          continue;
        }
        for (const [key, text] of Object.entries(catalog)) {
          const slot = slots.get(key);
          if (!slot) {
            errors.push(`${label}/${relPath} contains unknown display slot "${key}"`);
            continue;
          }
          if (
            typeof text !== 'string' ||
            !text.isWellFormed() ||
            (slot.nonempty && !text.trim()) ||
            scalarLength(text) > slot.limit
          ) {
            errors.push(`${label}/${relPath}["${key}"] has invalid or oversized text`);
          }
        }
        if (typeof catalog['plugin.name'] !== 'string' || !catalog['plugin.name'].trim()) {
          errors.push(`${label}/${relPath} must define non-empty "plugin.name"`);
        }
        if (typeof catalog['plugin.description'] !== 'string' || !catalog['plugin.description'].trim()) {
          errors.push(`${label}/${relPath} must define non-empty "plugin.description"`);
        }
      } catch (error) {
        errors.push(`${label}/${relPath} could not be parsed as UTF-8 JSON: ${error.message}`);
      }
    }
  }

  // 3. Static checks on plugin.mjs (and plugin.js for community plugins)
  const mjsPath = join(pluginDir, 'plugin.mjs');
  if (existsSync(mjsPath)) {
    const source = stripJSComments(await readFile(mjsPath, 'utf8'));
    if (!/\bexport\s+(?:function|const)\s+prepareUpload\b|\bexport\s*\{[^}]*\bprepareUpload\b/.test(source)) {
      errors.push(`${label}/plugin.mjs must export prepareUpload`);
    }
    if (!/\bexport\s+(?:function|const)\s+finishUpload\b|\bexport\s*\{[^}]*\bfinishUpload\b/.test(source)) {
      errors.push(`${label}/plugin.mjs must export finishUpload`);
    }
    if (Array.isArray(requiredCaps) && requiredCaps.includes('object.delete')) {
      if (!/\bexport\s+(?:function|const)\s+prepareDelete\b|\bexport\s*\{[^}]*\bprepareDelete\b/.test(source)) {
        errors.push(`${label}/plugin.mjs must export prepareDelete when declaring object.delete`);
      }
      if (!/\bexport\s+(?:function|const)\s+finishDelete\b|\bexport\s*\{[^}]*\bfinishDelete\b/.test(source)) {
        errors.push(`${label}/plugin.mjs must export finishDelete when declaring object.delete`);
      }
    }
    if (/\bimport\s*\(/.test(source)) {
      errors.push(`${label}/plugin.mjs must not use dynamic import()`);
    }
    if (/\brequire\s*\(/.test(source)) {
      errors.push(`${label}/plugin.mjs must not call require()`);
    }
  }

  if (!isTemplate) {
    const jsPath = join(pluginDir, 'plugin.js');
    if (existsSync(jsPath)) {
      const built = await readFile(jsPath, 'utf8');
      if (!built.trim()) {
        errors.push(`${label}/plugin.js must not be empty; run upic-plugin-build --plugin .`);
      } else {
        if (!built.includes('globalThis.prepareUpload') || !built.includes('globalThis.finishUpload')) {
          errors.push(`${label}/plugin.js must expose globalThis.prepareUpload and globalThis.finishUpload`);
        }
        if (
          Array.isArray(requiredCaps) &&
          requiredCaps.includes('object.delete') &&
          (!built.includes('globalThis.prepareDelete') || !built.includes('globalThis.finishDelete'))
        ) {
          errors.push(`${label}/plugin.js must expose globalThis.prepareDelete and globalThis.finishDelete`);
        }
      }
    }
  }

  return { manifest };
}

/**
 * Validate registry.json, schema, template/, and plugins/*.
 * @param {{
 *   registryPath?: string,
 *   registry?: object,
 *   schemaPath?: string,
 *   pluginsDir?: string,
 *   templateDir?: string,
 *   allowPendingSha?: boolean,
 * }} [options]
 */
export async function validateAll(options = {}) {
  const registryPath = resolve(options.registryPath ?? join(defaultRepoRoot, 'registry.json'));
  const schemaPath = resolve(options.schemaPath ?? join(defaultRepoRoot, 'schema/registry.schema.json'));
  const pluginsDir = resolve(options.pluginsDir ?? join(defaultRepoRoot, 'plugins'));
  const templateDir = resolve(options.templateDir ?? join(defaultRepoRoot, 'template'));
  const allowPendingSha = Boolean(options.allowPendingSha);

  const errors = [];
  const warnings = [];

  // 1. Validate schema JSON syntax
  if (!existsSync(schemaPath)) {
    errors.push(`schema file not found: ${schemaPath}`);
  } else {
    try {
      const schema = JSON.parse(await readFile(schemaPath, 'utf8'));
      if (schema.$schema !== 'https://json-schema.org/draft/2020-12/schema') {
        errors.push('schema/registry.schema.json must use JSON Schema draft 2020-12');
      }
    } catch (error) {
      errors.push(`schema/registry.schema.json is not valid JSON: ${error.message}`);
    }
  }

  // 2. Validate registry.json
  let registry = options.registry;
  const registryById = new Map();
  if (registry === undefined && !existsSync(registryPath)) {
    errors.push(`registry file not found: ${registryPath}`);
  } else if (registry === undefined) {
    try {
      registry = JSON.parse(await readFile(registryPath, 'utf8'));
    } catch (error) {
      errors.push(`registry.json is not valid JSON: ${error.message}`);
    }
  }

  if (registry !== undefined) {
    if (!isPlainObject(registry)) {
      errors.push('registry.json root must be a JSON object');
    } else {
      for (const key of Object.keys(registry)) {
        if (!TOP_LEVEL_KEYS.has(key)) {
          errors.push(`registry.json has unexpected top-level key "${key}"`);
        }
      }
      if (registry.schemaVersion !== 1) {
        errors.push('registry.json.schemaVersion must be integer 1');
      }
      if (typeof registry.generatedAt !== 'string' || !ISO_UTC_RE.test(registry.generatedAt) || Number.isNaN(Date.parse(registry.generatedAt))) {
        errors.push('registry.json.generatedAt must be a valid UTC ISO-8601 timestamp');
      }
      const baseURLRes = validateHTTPSURL(registry.updateBaseURL, {
        requirePublicHost: true,
        disallowShorteners: true,
        disallowTrailingSlash: true,
        disallowQuery: true,
      });
      if (baseURLRes.error) {
        errors.push(`registry.json.updateBaseURL ${baseURLRes.error}`);
      }

      if (!Array.isArray(registry.plugins) || registry.plugins.length === 0) {
        errors.push('registry.json.plugins must be a non-empty array');
      } else {
        for (const [index, entry] of registry.plugins.entries()) {
          const ctx = `registry.json.plugins[${index}]${entry?.id ? ` (${entry.id})` : ''}`;
          if (!isPlainObject(entry)) {
            errors.push(`${ctx} must be an object`);
            continue;
          }
          for (const key of Object.keys(entry)) {
            if (!PLUGIN_ENTRY_KEYS.has(key)) {
              errors.push(`${ctx} has unexpected property "${key}"`);
            }
          }
          for (const reqKey of REQUIRED_PLUGIN_ENTRY_KEYS) {
            if (!(reqKey in entry)) {
              errors.push(`${ctx} is missing required property "${reqKey}"`);
            }
          }

          const validId = validatePluginID(entry.id, ctx, errors);
          if (validId) {
            if (registryById.has(entry.id)) {
              errors.push(`${ctx}.id ("${entry.id}") is duplicated in registry.json`);
            } else {
              registryById.set(entry.id, entry);
            }
          }

          if (typeof entry.name !== 'string' || !entry.name.trim() || scalarLength(entry.name) > 100) {
            errors.push(`${ctx}.name must be a non-empty string of at most 100 characters`);
          }
          validateLocaleMap(entry.localizedNames, `${ctx}.localizedNames`, 100, errors);

          if (typeof entry.description !== 'string' || !entry.description.trim() || scalarLength(entry.description) > 4000) {
            errors.push(`${ctx}.description must be a non-empty string of at most 4000 characters`);
          }
          validateLocaleMap(entry.localizedDescriptions, `${ctx}.localizedDescriptions`, 4000, errors);

          validateSemver(entry.version, ctx, errors);

          if (!['official', 'community'].includes(entry.tier)) {
            errors.push(`${ctx}.tier must be "official" or "community"`);
          }
          if (typeof entry.builtIn !== 'boolean') {
            errors.push(`${ctx}.builtIn must be a boolean`);
          } else if (entry.tier === 'official' && entry.builtIn !== true) {
            errors.push(`${ctx}.builtIn must be true for tier="official"`);
          } else if (entry.tier === 'community' && entry.builtIn !== false) {
            errors.push(`${ctx}.builtIn must be false for tier="community"`);
          }

          if (entry.tier === 'community' && typeof entry.id === 'string' && entry.id.startsWith('app.upic.')) {
            errors.push(`${ctx}.id ("${entry.id}") cannot use reserved official namespace "app.upic.*" for community plugins`);
          }

          if (typeof entry.author !== 'string' || !entry.author.trim() || scalarLength(entry.author) > 100) {
            errors.push(`${ctx}.author must be a non-empty string of at most 100 characters`);
          }
          if (typeof entry.license !== 'string' || !SPDX_RE.test(entry.license) || entry.license.length > 64) {
            errors.push(`${ctx}.license ("${String(entry.license)}") must be a valid SPDX license identifier`);
          }

          const homepageRes = validateHTTPSURL(entry.homepage, { requirePublicHost: true });
          if (homepageRes.error) errors.push(`${ctx}.homepage ${homepageRes.error}`);

          const repoRes = validateHTTPSURL(entry.repository, { requirePublicHost: true });
          if (repoRes.error) errors.push(`${ctx}.repository ${repoRes.error}`);

          // Official archives released before minimum host versions have no such field.
          if (entry.tier === 'community' || 'minHostVersion' in entry) {
            validateHostVersion(entry.minHostVersion, ctx, errors);
          }
          validateCapabilities(entry.capabilities, `${ctx}.capabilities`, errors);
          validateAllowedHosts(entry.allowedHosts, ctx, errors, {
            qiniuRegions: entry.tier === 'official' && entry.id === 'app.upic.qiniu',
          });

          if (entry.updateURL !== undefined && entry.updateURL !== null) {
            const updateURLRes = validateHTTPSURL(entry.updateURL, {
              requirePublicHost: true,
              disallowShorteners: true,
            });
            if (updateURLRes.error) errors.push(`${ctx}.updateURL ${updateURLRes.error}`);
          } else if (entry.tier === 'official') {
            errors.push(`${ctx}.updateURL is required for tier="official"`);
          }

          const packageURLRes = validateHTTPSURL(entry.packageURL, {
            requirePublicHost: true,
            disallowShorteners: true,
            requirePackageSuffix: true,
          });
          if (packageURLRes.error) errors.push(`${ctx}.packageURL ${packageURLRes.error}`);

          if (entry.tier === 'official' && typeof registry.updateBaseURL === 'string') {
            const expectedUpdateURL = `${registry.updateBaseURL}/${entry.id}.json`;
            const expectedPackageURL = `${registry.updateBaseURL}/packages/${entry.id}-${entry.version}.upicplugin`;
            if (typeof entry.updateURL === 'string' && entry.updateURL !== expectedUpdateURL) {
              errors.push(`${ctx}.updateURL must be "${expectedUpdateURL}"`);
            }
            if (entry.packageURL !== expectedPackageURL) {
              errors.push(`${ctx}.packageURL must be "${expectedPackageURL}"`);
            }
          }

          if (entry.sha256 === 'pending') {
            if (allowPendingSha && entry.tier === 'official') {
              warnings.push(`${ctx}.sha256 is "pending" (allowed only via --allow-pending-sha; run scripts/sync-official.mjs before publishing)`);
            } else {
              errors.push(`${ctx}.sha256 is "pending"; run scripts/sync-official.mjs to populate real SHA-256 digests`);
            }
          } else if (typeof entry.sha256 !== 'string' || !SHA256_RE.test(entry.sha256)) {
            errors.push(`${ctx}.sha256 must be a lowercase 64-character hex SHA-256 digest`);
          }
        }
      }
    }
  }

  // 3. Validate template/
  if (existsSync(templateDir)) {
    await validatePluginDirectory(templateDir, { label: 'template', isTemplate: true }, errors);
  } else {
    errors.push(`template directory not found: ${templateDir}`);
  }

  // 4. Validate community plugins under plugins/*
  let communityCount = 0;
  if (existsSync(pluginsDir)) {
    const entries = await readdir(pluginsDir, { withFileTypes: true });
    for (const dirEntry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
      if (dirEntry.name.startsWith('.') || !dirEntry.isDirectory()) continue;
      communityCount += 1;
      const slug = dirEntry.name;
      const pluginDir = join(pluginsDir, slug);
      if (!SLUG_RE.test(slug)) {
        errors.push(`plugins/${slug}: directory slug must match ^[a-z0-9][a-z0-9-]{1,62}$`);
      }
      const { manifest } = await validatePluginDirectory(
        pluginDir,
        { label: `plugins/${slug}`, isTemplate: false },
        errors,
      );
      if (manifest && typeof manifest.id === 'string') {
        const regEntry = registryById.get(manifest.id);
        if (!regEntry) {
          errors.push(`plugins/${slug}: plugin "${manifest.id}" must also be listed in registry.json`);
        } else {
          if (regEntry.tier !== 'community') {
            errors.push(`plugins/${slug}: registry.json entry for "${manifest.id}" must have tier="community"`);
          }
          if (regEntry.version !== manifest.version) {
            errors.push(`plugins/${slug}: manifest.version ("${manifest.version}") does not match registry.json version ("${regEntry.version}")`);
          }
          if (regEntry.minHostVersion !== manifest.minHostVersion) {
            errors.push(`plugins/${slug}: manifest.minHostVersion does not match registry.json minHostVersion`);
          }
          const mCaps = [...(manifest.requiredCapabilities ?? [])].sort().join(',');
          const rCaps = [...(regEntry.capabilities ?? [])].sort().join(',');
          if (mCaps !== rCaps) {
            errors.push(`plugins/${slug}: manifest.requiredCapabilities does not match registry.json capabilities`);
          }
          const mHosts = [...(manifest.allowedHosts ?? [])].sort().join(',');
          const rHosts = [...(regEntry.allowedHosts ?? [])].sort().join(',');
          if (mHosts !== rHosts) {
            errors.push(`plugins/${slug}: manifest.allowedHosts does not match registry.json allowedHosts`);
          }
          if (manifest.updateURL != null && regEntry.updateURL !== manifest.updateURL) {
            errors.push(`plugins/${slug}: manifest.updateURL does not match registry.json updateURL`);
          }
        }
      }
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    warnings,
    stats: {
      registryPlugins: Array.isArray(registry?.plugins) ? registry.plugins.length : 0,
      communityPluginDirs: communityCount,
    },
  };
}

async function main(argv) {
  const { values } = parseArgs({
    args: argv,
    allowPositionals: false,
    options: {
      registry: { type: 'string' },
      schema: { type: 'string' },
      'plugins-dir': { type: 'string' },
      'template-dir': { type: 'string' },
      'allow-pending-sha': { type: 'boolean', default: false },
      help: { type: 'boolean', short: 'h', default: false },
    },
  });

  if (values.help) {
    console.log(
      [
        'Usage: node scripts/validate-registry.mjs [options]',
        '',
        'Options:',
        '  --registry <path>      Path to registry.json (default: ./registry.json)',
        '  --schema <path>        Path to registry.schema.json (default: ./schema/registry.schema.json)',
        '  --plugins-dir <path>   Path to plugins directory (default: ./plugins)',
        '  --template-dir <path>  Path to template directory (default: ./template)',
        '  --allow-pending-sha    Allow "pending" sha256 on official entries prior to sync-official.mjs',
        '  -h, --help             Show this help message',
      ].join('\n'),
    );
    return;
  }

  const result = await validateAll({
    registryPath: values.registry,
    schemaPath: values.schema,
    pluginsDir: values['plugins-dir'],
    templateDir: values['template-dir'],
    allowPendingSha: values['allow-pending-sha'],
  });

  for (const warning of result.warnings) {
    console.warn(`WARN: ${warning}`);
  }

  if (!result.ok) {
    console.error(`Validation failed with ${result.errors.length} error(s):`);
    for (const error of result.errors) {
      console.error(`  - ${error}`);
    }
    process.exitCode = 1;
    return;
  }

  console.log(
    `OK: validated ${result.stats.registryPlugins} registry plugin(s), template/, and ${result.stats.communityPluginDirs} community plugin directory(ies).`,
  );
}

const isEntry =
  process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url;
if (isEntry) {
  main(process.argv.slice(2)).catch(error => {
    console.error(`Validation crashed: ${error.message}`);
    process.exitCode = 1;
  });
}
