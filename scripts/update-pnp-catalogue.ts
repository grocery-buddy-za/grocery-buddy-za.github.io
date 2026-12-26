import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {
  cleanHotlinkSearchTerm,
  isImageUrlSizeCompatible,
  isPrivateStoreBrandName,
  isSizeAndPackCompatible,
  isStrictHotlinkMatch,
  makeBrandCacheKey,
} from '../src/lib/imageMatching';
import {
  buildPnpCatalogueItems,
  extractPnpDealDateRange,
  type RawPnpDealRow,
} from '../src/lib/pnpDeals';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

interface PnpSuggestionProduct {
  name?: string;
  images?: Array<{url?: string; format?: string}>;
}

function pickBestPnpRange(rows: RawPnpDealRow[]): {
  validFrom: string;
  validUntil: string;
} {
  const counts = new Map<string, number>();
  for (const row of rows) {
    const r = extractPnpDealDateRange(row.combo_sales_bonus);
    if (!r) continue;
    const key = `${r.validFrom}|${r.validUntil}`;
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  let bestKey = '2026-11-30|2026-12-13';
  let bestCount = -1;
  for (const [key, count] of counts.entries()) {
    if (count > bestCount) {
      bestCount = count;
      bestKey = key;
    }
  }
  const [validFrom, validUntil] = bestKey.split('|');
  return {validFrom, validUntil};
}

async function fetchPnpSuggestions(
  term: string
): Promise<Array<{name: string; url: string}>> {
  if (term.length < 3) return [];
  try {
    const res = await fetch(
      `https://www.pnp.co.za/pnphybris/v2/pnp-spa/products/suggestions?term=${encodeURIComponent(
        term
      )}&max=10&storeCode=WC21&fields=FULL`,
      {
        headers: {Accept: 'application/json', 'User-Agent': 'GroceryBuddyZA/1.0'},
        signal: AbortSignal.timeout(2500),
      }
    );
    if (!res.ok) return [];
    const data = (await res.json()) as {products?: PnpSuggestionProduct[]};
    const out: Array<{name: string; url: string}> = [];
    for (const p of data.products || []) {
      const name = String(p?.name || '').trim();
      const url = String(p?.images?.[0]?.url || '').trim();
      if (name && /^https:\/\/cdn-prd-02\.pnp\.co\.za\//i.test(url)) {
        out.push({name, url});
      }
    }
    return out;
  } catch {
    return [];
  }
}

async function main() {
  const dealsPath = path.join(ROOT, 'public/assets/aistudio/pnp_deals_fff89b68.txt');
  const imagesIndexPath = path.join(
    ROOT,
    'public/assets/aistudio/images_index_e7696499.json'
  );
  const cataloguePath = path.join(ROOT, 'public/catalogue.json');
  const productImagesPath = path.join(ROOT, 'public/product-images.json');

  const rawDeals = JSON.parse(await fs.readFile(dealsPath, 'utf8')) as RawPnpDealRow[];
  const imagesIndex = JSON.parse(
    await fs.readFile(imagesIndexPath, 'utf8')
  ) as Record<string, string>;
  const knownPnpImageUrls = new Set(Object.keys(imagesIndex));

  const catalogue = JSON.parse(await fs.readFile(cataloguePath, 'utf8')) as {
    v?: number;
    updated?: string;
    shops: Record<
      string,
      {
        validFrom?: string;
        validUntil?: string;
        items: Array<{name: string; [k: string]: unknown}>;
      }
    >;
  };

  const pnpItems = buildPnpCatalogueItems(rawDeals);
  const {validFrom, validUntil} = pickBestPnpRange(rawDeals);

  catalogue.updated = '2026-12-04';
  catalogue.shops.pnp = {
    validFrom,
    validUntil,
    items: pnpItems as unknown as Array<{name: string; [k: string]: unknown}>,
  };

  await fs.writeFile(cataloguePath, JSON.stringify(catalogue));
  console.log(
    `Updated public/catalogue.json shops.pnp -> ${pnpItems.length} items (${validFrom} to ${validUntil}).`
  );

  // Load and prune product-images.json
  const manifest = JSON.parse(await fs.readFile(productImagesPath, 'utf8')) as {
    v?: number;
    updated?: string;
    exactCount?: number;
    brandCount?: number;
    exact: Record<string, string>;
    brand: Record<string, string>;
  };

  const exact = manifest.exact || {};
  const brand = manifest.brand || {};

  const activePnpKeys = new Set(
    pnpItems.map((it) => `pnp:${it.name.toLowerCase().trim()}`)
  );
  let removedStalePnp = 0;
  for (const key of Object.keys(exact)) {
    if (key.startsWith('pnp:') && !activePnpKeys.has(key)) {
      delete exact[key];
      removedStalePnp++;
    }
  }

  // Link national-brand cache hits to current PnP items first
  let brandPreLinked = 0;
  for (const item of pnpItems) {
    const key = `pnp:${item.name.toLowerCase().trim()}`;
    if (!exact[key] && !isPrivateStoreBrandName(item.name)) {
      const bk = makeBrandCacheKey(item.name);
      if (
        bk &&
        brand[bk] &&
        isSizeAndPackCompatible(item.name, bk) &&
        isImageUrlSizeCompatible(item.name, brand[bk])
      ) {
        exact[key] = brand[bk];
        brandPreLinked++;
      }
    }
  }

  const discovered = new Map<string, {name: string; url: string}>();
  const recordDiscovered = (cand: {name: string; url: string}) => {
    const k = cand.name.toLowerCase().trim();
    const existing = discovered.get(k);
    if (!existing || (!knownPnpImageUrls.has(existing.url) && knownPnpImageUrls.has(cand.url))) {
      discovered.set(k, cand);
    }
  };

  const findInDiscovered = (targetName: string): string | null => {
    const exactMatch = discovered.get(targetName.toLowerCase().trim());
    if (exactMatch) return exactMatch.url;
    return null;
  };

  const missingItems = pnpItems.filter(
    (it) => !exact[`pnp:${it.name.toLowerCase().trim()}`]
  );
  console.log(
    `Pruned ${removedStalePnp} unavailable PnP images, pre-linked ${brandPreLinked} via brand cache. Resolving ${missingItems.length} missing PnP images...`
  );

  const CONCURRENCY = 36;
  let apiHits = 0;
  let poolHits = 0;
  let indexVerifiedHits = 0;

  const resolveForItem = async (name: string) => {
    const cacheKey = `pnp:${name.toLowerCase().trim()}`;
    if (exact[cacheKey]) return;

    const pooled = findInDiscovered(name);
    if (pooled) {
      exact[cacheKey] = pooled;
      if (knownPnpImageUrls.has(pooled)) indexVerifiedHits++;
      poolHits++;
      return;
    }

    const terms = [
      cleanHotlinkSearchTerm(name, false, false),
      cleanHotlinkSearchTerm(name, true, false),
    ].filter((t, idx, arr) => t.length >= 3 && arr.indexOf(t) === idx);

    for (const term of terms) {
      const candidates = await fetchPnpSuggestions(term);
      for (const cand of candidates) {
        recordDiscovered(cand);
      }
      // Prefer candidates present in images_index_e7696499.json first
      const sorted = [...candidates].sort(
        (a, b) =>
          (knownPnpImageUrls.has(b.url) ? 1 : 0) -
          (knownPnpImageUrls.has(a.url) ? 1 : 0)
      );
      const match = sorted.find((cand) =>
        isStrictHotlinkMatch(name, cand.name, 'pnp', 'pnp')
      );
      if (match) {
        exact[cacheKey] = match.url;
        if (!isPrivateStoreBrandName(name)) {
          const bk = makeBrandCacheKey(name);
          if (
            bk &&
            !brand[bk] &&
            isSizeAndPackCompatible(name, bk) &&
            isImageUrlSizeCompatible(bk, match.url)
          ) {
            brand[bk] = match.url;
          }
        }
        if (knownPnpImageUrls.has(match.url)) indexVerifiedHits++;
        apiHits++;
        return;
      }
    }
  };

  for (let i = 0; i < missingItems.length; i += CONCURRENCY) {
    const batch = missingItems.slice(i, i + CONCURRENCY);
    await Promise.all(batch.map((item) => resolveForItem(item.name)));
    const done = Math.min(i + CONCURRENCY, missingItems.length);
    if ((i / CONCURRENCY) % 15 === 0 || done === missingItems.length) {
      console.log(
        `PnP images progress: ${done}/${missingItems.length} (API hits: ${apiHits}, pooled hits: ${poolHits}, index-verified: ${indexVerifiedHits})`
      );
    }
  }

  // Final pass over remaining misses against all discovered suggestions + brand cache
  let finalPassHits = 0;
  for (const item of pnpItems) {
    const cacheKey = `pnp:${item.name.toLowerCase().trim()}`;
    if (exact[cacheKey]) continue;
    const pooled = findInDiscovered(item.name);
    if (pooled) {
      exact[cacheKey] = pooled;
      finalPassHits++;
      continue;
    }
    if (!isPrivateStoreBrandName(item.name)) {
      const bk = makeBrandCacheKey(item.name);
      if (
        bk &&
        brand[bk] &&
        isSizeAndPackCompatible(item.name, bk) &&
        isImageUrlSizeCompatible(item.name, brand[bk])
      ) {
        exact[cacheKey] = brand[bk];
        finalPassHits++;
      }
    }
  }

  // Also link newly learned national brands to other stores in catalogue.json
  let crossStoreLinked = 0;
  for (const [store, shopData] of Object.entries(catalogue.shops)) {
    if (store === 'pnp') continue;
    for (const entry of shopData.items || []) {
      const name = String(entry?.name || '').trim();
      if (!name || isPrivateStoreBrandName(name)) continue;
      const k = `${store}:${name.toLowerCase()}`;
      if (exact[k]) continue;
      const bk = makeBrandCacheKey(name);
      if (
        bk &&
        brand[bk] &&
        isSizeAndPackCompatible(name, bk) &&
        isImageUrlSizeCompatible(name, brand[bk])
      ) {
        exact[k] = brand[bk];
        crossStoreLinked++;
      }
    }
  }

  const outPayload = {
    v: 1,
    updated: '2026-12-04',
    exactCount: Object.keys(exact).length,
    brandCount: Object.keys(brand).length,
    exact,
    brand,
  };
  await fs.writeFile(productImagesPath, JSON.stringify(outPayload));

  const pnpCovered = pnpItems.filter(
    (it) => Boolean(exact[`pnp:${it.name.toLowerCase().trim()}`])
  ).length;

  console.log(
    `Done! PnP image coverage: ${pnpCovered}/${pnpItems.length} (${Math.round(
      (pnpCovered / pnpItems.length) * 100
    )}%). Added ${finalPassHits} final-pass + ${crossStoreLinked} cross-store brand links. Total exact: ${outPayload.exactCount}, brand: ${outPayload.brandCount}.`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
