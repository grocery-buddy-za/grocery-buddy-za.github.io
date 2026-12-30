import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

export const MANIFEST_STORES = [
  'pnp',
  'checkers',
  'shoprite',
  'spar',
  'woolworths',
  'makro',
  'dischem',
  'clicks',
  'takealot',
];

export function getBrandBucketForKey(key) {
  const normalized = String(key || '').toLowerCase().trim();
  const match = normalized.match(/[a-z0-9]/);
  if (!match) return '0';
  return /[a-z]/.test(match[0]) ? match[0] : '0';
}

export async function writeSplitProductImageManifests(payload, publicDir) {
  const updated = payload.updated || new Date().toISOString().slice(0, 10);
  const exactByStore = Object.fromEntries(MANIFEST_STORES.map((s) => [s, {}]));

  for (const [key, url] of Object.entries(payload.exact || {})) {
    const colonIdx = key.indexOf(':');
    if (colonIdx <= 0) continue;
    const store = key.slice(0, colonIdx);
    if (!exactByStore[store]) {
      exactByStore[store] = {};
    }
    exactByStore[store][key] = url;
  }

  const brand = payload.brand || {};
  const brandPayload = {
    v: payload.v || 1,
    updated,
    brandCount: Object.keys(brand).length,
    brand,
  };

  await fs.writeFile(
    path.join(publicDir, 'product-images-brand.json'),
    JSON.stringify(brandPayload)
  );

  const brandBuckets = {};
  for (const [key, url] of Object.entries(brand)) {
    const bucket = getBrandBucketForKey(key);
    if (!brandBuckets[bucket]) {
      brandBuckets[bucket] = {};
    }
    brandBuckets[bucket][key] = url;
  }

  const brandBucketSizes = {};
  for (const bucket of Object.keys(brandBuckets).sort()) {
    const bucketEntries = brandBuckets[bucket];
    const bucketPayload = {
      v: payload.v || 1,
      updated,
      bucket,
      brandCount: Object.keys(bucketEntries).length,
      brand: bucketEntries,
    };
    const json = JSON.stringify(bucketPayload);
    await fs.writeFile(
      path.join(publicDir, `product-images-brand-${bucket}.json`),
      json
    );
    brandBucketSizes[bucket] = {
      brandCount: bucketPayload.brandCount,
      kb: Math.round(Buffer.byteLength(json) / 1024),
    };
  }

  const sizes = {};
  for (const store of Object.keys(exactByStore)) {
    const storeExact = exactByStore[store];
    const storePayload = {
      v: payload.v || 1,
      updated,
      store,
      exactCount: Object.keys(storeExact).length,
      exact: storeExact,
    };
    const filePath = path.join(publicDir, `product-images-${store}.json`);
    const json = JSON.stringify(storePayload);
    await fs.writeFile(filePath, json);

    const storeBuckets = {};
    const prefix = `${store}:`;
    for (const [key, url] of Object.entries(storeExact)) {
      const namePart = key.startsWith(prefix) ? key.slice(prefix.length) : key;
      const bucket = getBrandBucketForKey(namePart);
      if (!storeBuckets[bucket]) {
        storeBuckets[bucket] = {};
      }
      storeBuckets[bucket][key] = url;
    }
    for (const bucket of Object.keys(storeBuckets).sort()) {
      const bucketEntries = storeBuckets[bucket];
      const bucketPayload = {
        v: payload.v || 1,
        updated,
        store,
        bucket,
        exactCount: Object.keys(bucketEntries).length,
        exact: bucketEntries,
      };
      await fs.writeFile(
        path.join(publicDir, `product-images-${store}-${bucket}.json`),
        JSON.stringify(bucketPayload)
      );
    }

    sizes[store] = {
      exactCount: storePayload.exactCount,
      kb: Math.round(Buffer.byteLength(json) / 1024),
      shardCount: Object.keys(storeBuckets).length,
    };
  }

  return {
    brandCount: brandPayload.brandCount,
    brandKb: Math.round(Buffer.byteLength(JSON.stringify(brandPayload)) / 1024),
    brandBucketCount: Object.keys(brandBucketSizes).length,
    stores: sizes,
  };
}

async function main() {
  const publicDir = path.join(ROOT, 'public');
  const manifestPath = path.join(publicDir, 'product-images.json');
  const raw = await fs.readFile(manifestPath, 'utf8');
  const payload = JSON.parse(raw);
  const summary = await writeSplitProductImageManifests(payload, publicDir);
  console.log('Split product-images.json into per-store and brand manifests:', summary);
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
