import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const ONLINE_IMAGE_INDEX_BASE =
  'https://shampollionn.github.io/grocery-images/image_index/';
const R2_UNKNOWN_PREFIXES = [
  'https://images.grocerybuddyza.co.za/unknown/',
  'https://pub-68ada4a1b5094bbe9709740628f15c68.r2.dev/unknown/',
];
const SHOPS = [
  'checkers',
  'pnp',
  'shoprite',
  'spar',
  'woolworths',
  'makro',
  'dischem',
  'clicks',
];

function collectValues(rec) {
  return rec && typeof rec === 'object' ? Object.values(rec) : [];
}

async function checkShop(shop, catalogueCount) {
  const url = `${ONLINE_IMAGE_INDEX_BASE}${shop}.json`;
  try {
    const res = await fetch(url, {
      cache: 'no-cache',
      signal: AbortSignal.timeout(12_000),
    });
    if (!res.ok) {
      return {
        shop,
        catalogueCount,
        status: `HTTP ${res.status}`,
        indexCount: 0,
        unknownR2Count: 0,
        ok: false,
      };
    }
    const data = await res.json();
    const values = [
      ...collectValues(data.byId),
      ...collectValues(data.byBarcode),
      ...collectValues(data.byName),
    ];
    let unknownR2Count = 0;
    for (const v of values) {
      if (
        typeof v === 'string' &&
        R2_UNKNOWN_PREFIXES.some((prefix) => v.trim().startsWith(prefix))
      ) {
        unknownR2Count += 1;
      }
    }
    const indexCount =
      typeof data.count === 'number' ? data.count : Object.keys(data.byName || {}).length;
    return {
      shop,
      catalogueCount,
      status: 'OK',
      indexCount,
      unknownR2Count,
      ok: true,
    };
  } catch (err) {
    return {
      shop,
      catalogueCount,
      status: err instanceof Error ? err.message : String(err),
      indexCount: 0,
      unknownR2Count: 0,
      ok: false,
    };
  }
}

async function main() {
  const indexRaw = await fs.readFile(
    path.join(ROOT, 'public/catalogue-index.json'),
    'utf8'
  );
  const indexData = JSON.parse(indexRaw);
  const results = await Promise.all(
    SHOPS.map((shop) =>
      checkShop(shop, indexData.shops?.[shop]?.itemCount ?? 0)
    )
  );

  let hasIssues = false;
  console.log(`Catalogue updated: ${indexData.updated || 'unknown'}`);
  console.log('Shop'.padEnd(13), 'Items'.padStart(7), 'Index'.padStart(8), 'UnknownR2'.padStart(10), ' Status');
  console.log('-'.repeat(56));
  for (const r of results) {
    const note =
      !r.ok
        ? `ISSUE (${r.status})`
        : r.unknownR2Count > 0
          ? `OK (auto-repaired /unknown/ x${r.unknownR2Count})`
          : 'OK';
    if (!r.ok) hasIssues = true;
    console.log(
      r.shop.padEnd(13),
      String(r.catalogueCount).padStart(7),
      String(r.indexCount).padStart(8),
      String(r.unknownR2Count).padStart(10),
      ` ${note}`
    );
  }
  if (hasIssues) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
