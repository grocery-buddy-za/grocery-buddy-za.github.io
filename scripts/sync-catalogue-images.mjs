import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {CATALOGUE_SHOPS, DEFAULT_OUT_PATH, DEFAULT_SHOPS_DIR} from './merge-catalogue.mjs';
import {writeSplitProductImageManifests} from './split-product-images.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

export const DEFAULT_PUBLIC_DIR = path.join(ROOT, 'public');

function isValidHttpsImageUrl(raw) {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed || !/^https:\/\//i.test(trimmed) || /\s/.test(trimmed)) {
    return false;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' && Boolean(parsed.hostname);
  } catch {
    return false;
  }
}

function stripImageFromItem(item) {
  if (Array.isArray(item)) {
    if (item.length > 4 && item[4] !== undefined) {
      return {item: item.slice(0, 4), removed: true};
    }
    return {item, removed: false};
  }
  if (item && typeof item === 'object' && 'image' in item) {
    const copy = {...item};
    delete copy.image;
    return {item: copy, removed: true};
  }
  return {item, removed: false};
}

function harvestMissingImagesFromItems(shop, items, nextExact, stats) {
  if (!Array.isArray(items)) return;
  for (const item of items) {
    let rawName = '';
    let rawImage = '';
    if (Array.isArray(item)) {
      rawName = typeof item[0] === 'string' ? item[0].trim() : '';
      rawImage = typeof item[4] === 'string' ? item[4].trim() : '';
    } else if (item && typeof item === 'object') {
      rawName = typeof item.name === 'string' ? item.name.trim() : '';
      rawImage = typeof item.image === 'string' ? item.image.trim() : '';
    }
    if (!rawName || !rawImage) continue;
    if (!isValidHttpsImageUrl(rawImage)) {
      stats.skippedInvalid += 1;
      continue;
    }

    const key = `${shop}:${rawName.toLowerCase()}`;
    const existing = nextExact[key];
    if (typeof existing === 'string' && existing.trim()) {
      stats.keptExisting += 1;
      continue;
    }

    nextExact[key] = rawImage;
    stats.added += 1;
    stats.addedByStore[shop] = (stats.addedByStore[shop] || 0) + 1;
  }
}

/**
 * Adds missing HTTPS `image` URLs from per-shop catalogue files (and any remaining
 * `image` fields in `public/catalogue.json`) into `public/product-images.json`
 * and its split per-store / shard manifests without overwriting existing entries.
 * Never downloads, copies, or uploads images. Also strips `image` from
 * `public/catalogue.json` if any remain.
 */
export async function syncCatalogueImages(options = {}) {
  const shopsDir = options.shopsDir ? path.resolve(options.shopsDir) : DEFAULT_SHOPS_DIR;
  const publicDir = options.publicDir ? path.resolve(options.publicDir) : DEFAULT_PUBLIC_DIR;
  const cataloguePath = options.cataloguePath
    ? path.resolve(options.cataloguePath)
    : path.join(publicDir, 'catalogue.json');
  const manifestPath = path.join(publicDir, 'product-images.json');
  const shopsList =
    Array.isArray(options.shops) && options.shops.length > 0 ? options.shops : CATALOGUE_SHOPS;
  const forceWriteSplit = Boolean(options.forceWriteSplit);
  const dryRun = Boolean(options.dryRun);

  if (!fs.existsSync(manifestPath)) {
    throw new Error(`Missing image manifest: ${manifestPath}`);
  }

  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const currentExact =
    manifest && typeof manifest.exact === 'object' && manifest.exact ? manifest.exact : {};
  const nextExact = {...currentExact};

  const stats = {
    added: 0,
    keptExisting: 0,
    skippedInvalid: 0,
    strippedFromMaster: 0,
    addedByStore: {},
  };

  for (const shop of shopsList) {
    const filePath = path.join(shopsDir, `${shop}.json`);
    if (!fs.existsSync(filePath)) continue;
    const raw = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    if (raw && typeof raw === 'object' && Array.isArray(raw.items)) {
      harvestMissingImagesFromItems(shop, raw.items, nextExact, stats);
    }
  }

  // Safety net: harvest any remaining `image` fields in public/catalogue.json and strip them.
  let masterUpdated = false;
  let masterPayload = null;
  if (fs.existsSync(cataloguePath)) {
    masterPayload = JSON.parse(fs.readFileSync(cataloguePath, 'utf8'));
    const masterShops = masterPayload?.shops || {};
    for (const shop of Object.keys(masterShops)) {
      const shopData = masterShops[shop];
      if (!shopData || !Array.isArray(shopData.items)) continue;
      harvestMissingImagesFromItems(shop, shopData.items, nextExact, stats);
      let shopUpdated = false;
      const strippedItems = shopData.items.map((item) => {
        const res = stripImageFromItem(item);
        if (res.removed) {
          stats.strippedFromMaster += 1;
          shopUpdated = true;
          masterUpdated = true;
        }
        return res.item;
      });
      if (shopUpdated) {
        shopData.items = strippedItems;
      }
    }
  }

  if (!dryRun && masterUpdated && masterPayload) {
    const tmpMaster = `${cataloguePath}.tmp-${process.pid}`;
    fs.writeFileSync(tmpMaster, JSON.stringify(masterPayload), 'utf8');
    fs.renameSync(tmpMaster, cataloguePath);
  }

  const nextPayload = {
    ...manifest,
    v: manifest.v || 1,
    updated:
      stats.added > 0
        ? options.updated || new Date().toISOString().slice(0, 10)
        : manifest.updated || new Date().toISOString().slice(0, 10),
    exactCount: Object.keys(nextExact).length,
    brandCount: Object.keys(manifest.brand || {}).length,
    exact: nextExact,
  };

  let splitSummary = null;
  if (!dryRun && (stats.added > 0 || forceWriteSplit)) {
    const tmpManifest = `${manifestPath}.tmp-${process.pid}`;
    fs.writeFileSync(tmpManifest, JSON.stringify(nextPayload), 'utf8');
    fs.renameSync(tmpManifest, manifestPath);
    splitSummary = await writeSplitProductImageManifests(nextPayload, publicDir);
  }

  return {
    ...stats,
    totalExact: nextPayload.exactCount,
    wroteManifest: !dryRun && (stats.added > 0 || forceWriteSplit),
    splitSummary,
  };
}

function parseCliArgs(argv) {
  let shopsDir = DEFAULT_SHOPS_DIR;
  let publicDir = DEFAULT_PUBLIC_DIR;
  let cataloguePath = DEFAULT_OUT_PATH;
  let forceWriteSplit = false;
  let dryRun = false;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--force-split') forceWriteSplit = true;
    else if (arg === '--dry-run') dryRun = true;
    else if (arg === '--shops-dir' && argv[i + 1]) shopsDir = argv[++i];
    else if (arg === '--public-dir' && argv[i + 1]) publicDir = argv[++i];
    else if (arg === '--catalogue' && argv[i + 1]) cataloguePath = argv[++i];
  }
  return {shopsDir, publicDir, cataloguePath, forceWriteSplit, dryRun};
}

async function runCli() {
  const args = parseCliArgs(process.argv.slice(2));
  const result = await syncCatalogueImages({
    shopsDir: args.shopsDir,
    publicDir: args.publicDir,
    cataloguePath: args.cataloguePath,
    forceWriteSplit: args.forceWriteSplit,
    dryRun: args.dryRun,
  });
  const byStoreStr = Object.entries(result.addedByStore)
    .map(([s, n]) => `${s}: +${n}`)
    .join(', ');
  console.log(
    `Catalogue images synced: +${result.added} new${byStoreStr ? ` (${byStoreStr})` : ''}, ${result.keptExisting} existing kept, ${result.skippedInvalid} invalid skipped, ${result.strippedFromMaster} image field(s) stripped from public/catalogue.json. Total exact: ${result.totalExact}.`
  );
}

const isMain =
  typeof process.argv[1] === 'string' &&
  path.basename(process.argv[1]) === 'sync-catalogue-images.mjs' &&
  path.resolve(process.argv[1]) === __filename;

if (isMain) {
  runCli().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
