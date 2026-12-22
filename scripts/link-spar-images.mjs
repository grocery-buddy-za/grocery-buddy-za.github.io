import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {writeSplitProductImageManifests} from './split-product-images.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

export const SOURCE_STORES = [
  'pnp',
  'checkers',
  'shoprite',
  'woolworths',
  'makro',
  'dischem',
  'clicks',
];

const UNIT_PATTERN =
  '(?:kg|g|mg|ml|cl|l|pk|pack|s|rolls?|tabs?|caps?|sheets?|wipes?|pads?|teabags?|bags?|eggs?|pcs?)';
const DECIMAL_COMMA_SIZE_RE = new RegExp(
  `(\\d+),(\\d+)\\s*(${UNIT_PATTERN})\\b`,
  'gi'
);
const MULTIPACK_SIZE_RE = new RegExp(
  `\\b(\\d+)\\s*[x×]\\s*(\\d+(?:\\.\\d+)?)\\s*(${UNIT_PATTERN})\\b`,
  'gi'
);
const SINGLE_SIZE_RE = new RegExp(
  `\\b(\\d+(?:\\.\\d+)?)\\s*(${UNIT_PATTERN})\\b`,
  'gi'
);
const SIZE_TOKEN_RE = new RegExp(
  `^(?:\\d+x)?\\d+(?:\\.\\d+)?${UNIT_PATTERN}$`
);

/**
 * Produces a canonical order-independent key from a product name, or null if
 * the name has no explicit size/unit token.
 */
export function makeSparMatchKey(rawName) {
  let normalized = String(rawName || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/ℓ/g, 'l')
    .replace(DECIMAL_COMMA_SIZE_RE, '$1.$2$3')
    .replace(MULTIPACK_SIZE_RE, '$1x$2$3')
    .replace(SINGLE_SIZE_RE, '$1$2');

  // Replace punctuation with spaces while preserving decimal points between digits.
  normalized = normalized
    .replace(/[^a-z0-9.]+/g, ' ')
    .replace(/(?<!\d)\.|\.(?!\d)/g, ' ')
    .trim();

  if (!normalized) return null;

  const tokens = normalized.split(/\s+/).filter(Boolean);
  if (!tokens.some((tok) => SIZE_TOKEN_RE.test(tok))) return null;

  tokens.sort();
  return tokens.join(' ');
}

function getExactUrl(exact, store, name) {
  const key = `${store}:${String(name || '').toLowerCase().trim()}`;
  const url = exact[key];
  return typeof url === 'string' && url.trim() ? url.trim() : null;
}

/**
 * Links SPAR catalogue products to existing image URLs from other stores using
 * exact token + size matching only, respecting SOURCE_STORES priority order.
 */
export function linkSparImages(catalogue, manifest) {
  const shops = catalogue?.shops || {};
  const exact = manifest?.exact || {};
  const nextExact = {...exact};

  const index = new Map();
  for (const store of SOURCE_STORES) {
    const items = Array.isArray(shops[store]?.items) ? shops[store].items : [];
    for (const item of items) {
      const name = item?.name;
      if (typeof name !== 'string' || !name.trim()) continue;
      const url = getExactUrl(exact, store, name);
      if (!url) continue;
      const matchKey = makeSparMatchKey(name);
      if (!matchKey || index.has(matchKey)) continue;
      index.set(matchKey, {store, name, url});
    }
  }

  const sparItems = Array.isArray(shops.spar?.items) ? shops.spar.items : [];
  const matches = [];
  const byStore = {};
  let alreadyLinked = 0;

  for (const item of sparItems) {
    const name = item?.name;
    if (typeof name !== 'string' || !name.trim()) continue;
    const sparKey = `spar:${name.toLowerCase().trim()}`;
    if (typeof nextExact[sparKey] === 'string' && nextExact[sparKey].trim()) {
      alreadyLinked += 1;
      continue;
    }

    const matchKey = makeSparMatchKey(name);
    if (!matchKey) continue;

    const hit = index.get(matchKey);
    if (!hit) continue;

    nextExact[sparKey] = hit.url;
    byStore[hit.store] = (byStore[hit.store] || 0) + 1;
    matches.push({
      sparKey,
      sparName: name,
      sourceStore: hit.store,
      sourceName: hit.name,
      url: hit.url,
    });
  }

  return {
    nextExact,
    linkedCount: matches.length,
    alreadyLinked,
    byStore,
    matches,
  };
}

async function main() {
  const publicDir = path.join(ROOT, 'public');
  const cataloguePath = path.join(publicDir, 'catalogue.json');
  const manifestPath = path.join(publicDir, 'product-images.json');

  const [catalogueRaw, manifestRaw] = await Promise.all([
    fs.readFile(cataloguePath, 'utf8'),
    fs.readFile(manifestPath, 'utf8'),
  ]);

  const catalogue = JSON.parse(catalogueRaw);
  const manifest = JSON.parse(manifestRaw);

  const result = linkSparImages(catalogue, manifest);
  const payload = {
    ...manifest,
    updated:
      result.linkedCount > 0
        ? new Date().toISOString().slice(0, 10)
        : manifest.updated || new Date().toISOString().slice(0, 10),
    exactCount: Object.keys(result.nextExact).length,
    brandCount: Object.keys(manifest.brand || {}).length,
    exact: result.nextExact,
  };

  if (result.linkedCount > 0) {
    await fs.writeFile(manifestPath, JSON.stringify(payload));
  }
  await writeSplitProductImageManifests(payload, publicDir);

  const totalSparLinked = result.linkedCount + result.alreadyLinked;
  console.log(
    `Linked ${result.linkedCount} new SPAR products (${totalSparLinked} total SPAR entries in product-images.json).`
  );
  if (result.linkedCount > 0) {
    console.log('By source store:', result.byStore);
  }
  if (process.argv.includes('--examples') && result.matches.length > 0) {
    console.log('Examples:');
    for (const m of result.matches.slice(0, 10)) {
      console.log(
        `  "${m.sparName}" -> [${m.sourceStore}] "${m.sourceName}" (${m.url})`
      );
    }
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
