import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {buildContentSpecialsFromCatalogue} from '../src/lib/contentPost';
import {filterCurrentSpecials, getJhbTodayIso} from '../src/lib/format';
import {indexSplitCatalogue} from '../src/lib/matcher';
import {
  TODAY_FEED_VERSION,
  selectTodayFeedCandidates,
} from '../src/lib/todayFeed';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

function enrichCandidate(item, productLookup, shops) {
  const enrichRow = (row) => {
    const candidate = item.imageCandidates.find((c) => c.store === row.store);
    const rawKey = `${row.store}::${(candidate?.rawName || item.productName).toLowerCase().trim()}`;
    const fallbackKey = `${row.store}::${item.productName.toLowerCase().trim()}`;
    const hit = productLookup.get(rawKey) || productLookup.get(fallbackKey);
    const shopMeta = shops?.[row.store];
    const enriched = {...row};
    if (hit?.id) enriched.productId = hit.id;
    if (hit?.validFrom && hit.validFrom !== shopMeta?.validFrom) {
      enriched.validFrom = hit.validFrom;
    }
    if (hit?.validUntil && hit.validUntil !== shopMeta?.validUntil) {
      enriched.validUntil = hit.validUntil;
    }
    return enriched;
  };

  const stores = item.stores.map(enrichRow);
  const cheapestStores = stores.filter((s) => s.isCheapest);
  return {
    ...item,
    stores,
    cheapestStores,
  };
}

export function buildTodayFeedFromIndexPayload(indexPayload, nowMs = Date.now()) {
  const todayIso = getJhbTodayIso(nowMs);
  const {products, meta} = indexSplitCatalogue(indexPayload, 'cache', nowMs);
  const activeCatalogue = filterCurrentSpecials(products, meta.shops, todayIso);

  const productLookup = new Map();
  for (const prod of activeCatalogue) {
    const key = `${prod.store}::${prod.name.toLowerCase().trim()}`;
    if (!productLookup.has(key)) {
      productLookup.set(key, {
        id: prod.id,
        validFrom: prod.validFrom,
        validUntil: prod.validUntil,
      });
    }
  }

  const contentItems = buildContentSpecialsFromCatalogue(activeCatalogue, meta, {
    todayIso,
  });
  const selected = selectTodayFeedCandidates(contentItems);

  const items = selected.map((item) => enrichCandidate(item, productLookup, meta.shops));
  return {
    v: TODAY_FEED_VERSION,
    updated: meta.updated || todayIso,
    builtForDate: todayIso,
    shops: meta.shops || {},
    items,
  };
}

async function main() {
  const publicDir = path.join(ROOT, 'public');
  const indexPath = path.join(publicDir, 'catalogue-index.json');
  const outPath = path.join(publicDir, 'catalogue-today.json');
  const raw = await fs.readFile(indexPath, 'utf8');
  const indexPayload = JSON.parse(raw);
  const payload = buildTodayFeedFromIndexPayload(indexPayload);
  const json = JSON.stringify(payload);
  await fs.writeFile(outPath, json);
  console.log(
    `Built public/catalogue-today.json (${payload.items.length} candidates, ${(Buffer.byteLength(json) / 1024).toFixed(1)} KB raw)`
  );
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
