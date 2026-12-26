import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import type {ShopKey} from '../src/types/grocery';
import {
  buildLocalIndexLookup,
  buildNationalBrandReferences,
  buildWooliesSlugEntries,
  findCrossStoreNationalBrandImage,
  mapUrlToLocalIndexAsset,
  matchWooliesItemInIndex,
} from '../src/lib/imageIndexes';
import {
  cleanHotlinkSearchTerm,
  isImageUrlSizeCompatible,
  isPrivateStoreBrandName,
  isSizeAndPackCompatible,
  isStrictHotlinkMatch,
  makeBrandCacheKey,
} from '../src/lib/imageMatching';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

interface CatalogueFile {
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
}

interface ProductImagesManifest {
  v?: number;
  updated?: string;
  exactCount?: number;
  brandCount?: number;
  exact: Record<string, string>;
  brand: Record<string, string>;
}

interface GitHubTreeResp {
  tree?: Array<{path: string}>;
}

async function readIndexFile(filename: string): Promise<string> {
  for (const dir of ['data/indexes', 'public/assets/aistudio']) {
    try {
      return await fs.readFile(path.join(ROOT, dir, filename), 'utf8');
    } catch {
      // try next path
    }
  }
  return '{}';
}

async function fetchGitHubPublicImgHashes(): Promise<{
  woolies: Set<string>;
  checkers: Set<string>;
  pnp: Set<string>;
  shoprite: Set<string>;
}> {
  const woolies = new Set<string>();
  const checkers = new Set<string>();
  const pnp = new Set<string>();
  const shoprite = new Set<string>();
  try {
    // Metadata tree list only (never fetches binary image contents)
    const res = await fetch(
      'https://api.github.com/repos/Shampollionn/grocery-buddy-za-product-images/git/trees/main?recursive=1',
      {
        headers: {'User-Agent': 'GroceryBuddyZA/1.0'},
        signal: AbortSignal.timeout(12000),
      }
    );
    if (!res.ok) return {woolies, checkers, pnp, shoprite};
    const data = (await res.json()) as GitHubTreeResp;
    for (const node of data.tree || []) {
      const p = node.path || '';
      if (p.startsWith('public/img/woolies/') && /\.(jpg|jpeg|webp|png)$/i.test(p)) {
        woolies.add(path.basename(p, path.extname(p)).toLowerCase());
      } else if (
        p.startsWith('public/img/checkers/') &&
        /\.(webp|jpg|jpeg|png)$/i.test(p)
      ) {
        checkers.add(path.basename(p, path.extname(p)).toLowerCase());
      } else if (
        p.startsWith('public/img/pnp/') &&
        /\.(webp|jpg|jpeg|png)$/i.test(p)
      ) {
        pnp.add(path.basename(p, path.extname(p)).toLowerCase());
      } else if (
        p.startsWith('public/img/shoprite/') &&
        /\.(webp|jpg|jpeg|png)$/i.test(p)
      ) {
        shoprite.add(path.basename(p, path.extname(p)).toLowerCase());
      }
    }
  } catch {
    // Non-fatal
  }
  return {woolies, checkers, pnp, shoprite};
}

async function queryPnpSuggestions(
  name: string,
  term: string,
  store: ShopKey
): Promise<string | null> {
  if (term.length < 3) return null;
  try {
    const res = await fetch(
      `https://www.pnp.co.za/pnphybris/v2/pnp-spa/products/suggestions?term=${encodeURIComponent(
        term
      )}&max=6&storeCode=WC21&fields=FULL`,
      {
        headers: {Accept: 'application/json', 'User-Agent': 'GroceryBuddyZA/1.0'},
        signal: AbortSignal.timeout(1800),
      }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as {
      products?: Array<{name?: string; images?: Array<{url?: string}>}>;
    };
    const match = (data.products || []).find(
      (p) =>
        p?.name &&
        p?.images?.[0]?.url &&
        /^https:\/\//i.test(p.images[0].url) &&
        isStrictHotlinkMatch(name, p.name, store, 'pnp')
    );
    return match?.images?.[0]?.url || null;
  } catch {
    return null;
  }
}

async function queryTakealot(
  name: string,
  term: string,
  store: ShopKey
): Promise<string | null> {
  if (term.length < 3) return null;
  try {
    const res = await fetch(
      `https://api.takealot.com/rest/v-1-11-0/searches/products,filters?qsearch=${encodeURIComponent(
        term
      )}`,
      {
        headers: {Accept: 'application/json', 'User-Agent': 'GroceryBuddyZA/1.0'},
        signal: AbortSignal.timeout(1800),
      }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as {
      sections?: {
        products?: {
          results?: Array<{
            product_views?: {
              core?: {title?: string};
              gallery?: {images?: string[]};
            };
          }>;
        };
      };
    };
    for (const entry of (data.sections?.products?.results || []).slice(0, 6)) {
      const title = entry.product_views?.core?.title;
      const rawImg = entry.product_views?.gallery?.images?.[0];
      if (!title || !rawImg) continue;
      const finalImg = rawImg.replace(/\{size\}/g, 'fb');
      if (
        /^https:\/\/media\.takealot\.com\//i.test(finalImg) &&
        isStrictHotlinkMatch(name, title, store)
      ) {
        return finalImg;
      }
    }
    return null;
  } catch {
    return null;
  }
}

async function queryOpenFoodFacts(
  name: string,
  term: string,
  store: ShopKey
): Promise<string | null> {
  if (term.length < 3) return null;
  try {
    const res = await fetch(
      `https://search.openfoodfacts.org/search?q=${encodeURIComponent(
        term
      )}&page_size=5`,
      {
        headers: {Accept: 'application/json', 'User-Agent': 'GroceryBuddyZA/1.0'},
        signal: AbortSignal.timeout(1800),
      }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as {
      hits?: Array<{
        product_name?: string;
        image_front_url?: string;
        image_front_small_url?: string;
        image_url?: string;
      }>;
    };
    for (const hit of data.hits || []) {
      const candidate =
        hit.image_front_url || hit.image_front_small_url || hit.image_url;
      if (
        hit.product_name &&
        candidate &&
        /^https:\/\/images\.openfoodfacts\.org\//i.test(candidate) &&
        isStrictHotlinkMatch(name, hit.product_name, store)
      ) {
        return candidate;
      }
    }
    return null;
  } catch {
    return null;
  }
}

function firstValid(
  tasks: Array<Promise<string | null>>
): Promise<string | null> {
  if (!tasks.length) return Promise.resolve(null);
  return new Promise((resolve) => {
    let remaining = tasks.length;
    let settled = false;
    for (const task of tasks) {
      task.then(
        (url) => {
          if (!settled && url) {
            settled = true;
            resolve(url);
            return;
          }
          remaining--;
          if (!settled && remaining <= 0) {
            settled = true;
            resolve(null);
          }
        },
        () => {
          remaining--;
          if (!settled && remaining <= 0) {
            settled = true;
            resolve(null);
          }
        }
      );
    }
  });
}

async function main() {
  const indexesOnly = process.argv.includes('--indexes-only');
  const [
    catalogueRaw,
    manifestRaw,
    wooliesIdxRaw,
    checkersIdxRaw,
    pnpIdxRaw,
    ghHashes,
  ] = await Promise.all([
    fs.readFile(path.join(ROOT, 'public/catalogue.json'), 'utf8'),
    fs.readFile(path.join(ROOT, 'public/product-images.json'), 'utf8'),
    readIndexFile('images_index_6bbad947.json'),
    readIndexFile('images_index_c90e93ea.json'),
    readIndexFile('images_index_e7696499.json'),
    fetchGitHubPublicImgHashes(),
  ]);

  const catalogue = JSON.parse(catalogueRaw) as CatalogueFile;
  const manifest = JSON.parse(manifestRaw) as ProductImagesManifest;
  const wooliesIdx = JSON.parse(wooliesIdxRaw) as Record<string, string>;
  const checkersIdx = JSON.parse(checkersIdxRaw) as Record<string, string>;
  const pnpIdx = JSON.parse(pnpIdxRaw) as Record<string, string>;

  console.log(
    `Loaded indexes -> woolies: ${Object.keys(wooliesIdx).length}, checkers: ${Object.keys(checkersIdx).length}, pnp: ${Object.keys(pnpIdx).length}. Shampollionn repo files -> woolies: ${ghHashes.woolies.size}, checkers: ${ghHashes.checkers.size}, pnp: ${ghHashes.pnp.size}, shoprite: ${ghHashes.shoprite.size}`
  );

  const exact = manifest.exact || {};
  const brand = manifest.brand || {};

  // 1. Build reverse lookup for hosted Shampollionn woolies, checkers & pnp assets
  const lookup = buildLocalIndexLookup(
    wooliesIdx,
    checkersIdx,
    {
      woolies: ghHashes.woolies,
      checkers: ghHashes.checkers,
      pnp: ghHashes.pnp,
    },
    pnpIdx
  );

  // Normalize any existing indexed Woolworths/Sixty60/PnP/local URLs in exact to hosted GitHub Pages URLs
  let normalizedExact = 0;
  for (const [k, u] of Object.entries(exact)) {
    const mapped = mapUrlToLocalIndexAsset(u, lookup);
    if (mapped && mapped !== u) {
      exact[k] = mapped;
      normalizedExact++;
    }
  }

  // 2. Match Woolworths items directly against images_index_6bbad947.json slugs
  const woolEntries = buildWooliesSlugEntries(wooliesIdx, ghHashes.woolies);
  const woolItems = catalogue.shops.woolworths?.items || [];
  let woolUpgradedToLocal = 0;
  let woolNewLocal = 0;

  for (const item of woolItems) {
    const key = `woolworths:${item.name.toLowerCase().trim()}`;
    const existing = exact[key];
    if (existing && (existing.startsWith('/img/woolies/') || existing.includes('/img/woolies/'))) continue;
    const hit = matchWooliesItemInIndex(item.name, woolEntries);
    if (hit) {
      if (existing) woolUpgradedToLocal++;
      else woolNewLocal++;
      exact[key] = hit.localPath;
      if (!isPrivateStoreBrandName(item.name)) {
        const bk = makeBrandCacheKey(item.name);
        if (
          bk &&
          !brand[bk] &&
          isSizeAndPackCompatible(item.name, bk) &&
          isImageUrlSizeCompatible(bk, hit.localPath)
        ) {
          brand[bk] = hit.localPath;
        }
      }
    }
  }

  console.log(
    `Woolworths index sync -> upgraded ${woolUpgradedToLocal} CDN to hosted woolies, resolved ${woolNewLocal} missing. Normalized existing: exact=${normalizedExact}.`
  );

  // 3. Zero-cost cross-store national brand matching from all resolved items
  const allRefs: Array<{store: ShopKey; name: string; url: string}> = [];
  for (const [store, shopData] of Object.entries(catalogue.shops)) {
    for (const item of shopData.items || []) {
      const k = `${store}:${item.name.toLowerCase().trim()}`;
      const u = exact[k];
      if (u) {
        allRefs.push({store: store as ShopKey, name: item.name, url: u});
      }
    }
  }
  const refBuckets = buildNationalBrandReferences(allRefs);

  let crossStoreMatched = 0;
  const storesOrder: ShopKey[] = ['pnp', 'checkers', 'shoprite', 'spar', 'makro', 'dischem', 'clicks'];
  for (const store of storesOrder) {
    for (const item of catalogue.shops[store]?.items || []) {
      const k = `${store}:${item.name.toLowerCase().trim()}`;
      if (exact[k]) continue;
      if (!isPrivateStoreBrandName(item.name)) {
        const bk = makeBrandCacheKey(item.name);
        if (
          bk &&
          brand[bk] &&
          isSizeAndPackCompatible(item.name, bk) &&
          isImageUrlSizeCompatible(item.name, brand[bk])
        ) {
          exact[k] = brand[bk];
          crossStoreMatched++;
          continue;
        }
      }
      const crossUrl = findCrossStoreNationalBrandImage(
        item.name,
        store,
        refBuckets
      );
      if (crossUrl && isImageUrlSizeCompatible(item.name, crossUrl)) {
        exact[k] = crossUrl;
        if (!isPrivateStoreBrandName(item.name)) {
          const bk = makeBrandCacheKey(item.name);
          if (
            bk &&
            !brand[bk] &&
            isSizeAndPackCompatible(item.name, bk) &&
            isImageUrlSizeCompatible(bk, crossUrl)
          ) {
            brand[bk] = crossUrl;
          }
        }
        crossStoreMatched++;
      }
    }
  }
  console.log(`Cross-store national brand pass linked ${crossStoreMatched} items.`);

  const productImagesPath = path.join(ROOT, 'public/product-images.json');
  const flushManifest = async () => {
    const payload: ProductImagesManifest = {
      v: 1,
      updated: new Date().toISOString().slice(0, 10),
      exactCount: Object.keys(exact).length,
      brandCount: Object.keys(brand).length,
      exact,
      brand,
    };
    await fs.writeFile(productImagesPath, JSON.stringify(payload));
    return payload;
  };
  await flushManifest();

  if (indexesOnly) {
    console.log('Indexes-only mode complete; skipping external live retailer API fetches.');
    return;
  }

  // 4. Live multi-provider enrichment for remaining national-brand Checkers, PnP, Shoprite, Makro items
  const todo: Array<{store: ShopKey; name: string}> = [];
  const pnpMissing = (catalogue.shops.pnp?.items || []).filter(
    (it) => !exact[`pnp:${it.name.toLowerCase().trim()}`]
  );
  for (const it of pnpMissing) {
    todo.push({store: 'pnp', name: it.name});
  }

  for (const store of ['checkers', 'shoprite', 'spar', 'makro'] as const) {
    for (const it of catalogue.shops[store]?.items || []) {
      const k = `${store}:${it.name.toLowerCase().trim()}`;
      if (exact[k] || /\s\+\s/.test(it.name) || isPrivateStoreBrandName(it.name)) {
        continue;
      }
      todo.push({store, name: it.name});
    }
  }

  console.log(
    `Resolving ${todo.length} uncovered national-brand / PnP items via PnP Hybris, Takealot & OpenFoodFacts...`
  );

  let apiHits = 0;
  const CONCURRENCY = 28;
  for (let i = 0; i < todo.length; i += CONCURRENCY) {
    const slice = todo.slice(i, i + CONCURRENCY);
    await Promise.all(
      slice.map(async ({store, name}) => {
        const key = `${store}:${name.toLowerCase().trim()}`;
        if (exact[key]) return;
        const bk = !isPrivateStoreBrandName(name) ? makeBrandCacheKey(name) : '';
        if (bk && brand[bk]) {
          exact[key] = brand[bk];
          apiHits++;
          return;
        }
        const term = cleanHotlinkSearchTerm(name, false, true);
        const compactTerm = cleanHotlinkSearchTerm(name, true, true);

        let url = await firstValid([
          queryPnpSuggestions(name, term, store),
          queryTakealot(name, term, store),
          queryOpenFoodFacts(name, term, store),
        ]);
        if (!url && compactTerm && compactTerm !== term) {
          url = await firstValid([
            queryPnpSuggestions(name, compactTerm, store),
            queryTakealot(name, compactTerm, store),
            queryOpenFoodFacts(name, compactTerm, store),
          ]);
        }
        if (url) {
          const normalized = mapUrlToLocalIndexAsset(url, lookup) || url;
          exact[key] = normalized;
          if (bk && !brand[bk]) brand[bk] = normalized;
          apiHits++;
        }
      })
    );

    const done = Math.min(i + CONCURRENCY, todo.length);
    if ((i / CONCURRENCY) % 25 === 0 || done === todo.length) {
      console.log(`API enrichment progress: ${done}/${todo.length} (hits: ${apiHits})`);
      await flushManifest();
    }
  }

  // Final brand propagation pass after API enrichment
  let postLinked = 0;
  for (const store of ['pnp', 'checkers', 'shoprite', 'spar', 'woolworths', 'makro'] as const) {
    for (const it of catalogue.shops[store]?.items || []) {
      const k = `${store}:${it.name.toLowerCase().trim()}`;
      if (!exact[k] && !isPrivateStoreBrandName(it.name)) {
        const bk = makeBrandCacheKey(it.name);
        if (bk && brand[bk]) {
          exact[k] = brand[bk];
          postLinked++;
        }
      }
    }
  }

  const finalPayload = await flushManifest();
  console.log(`Final manifest saved -> exact: ${finalPayload.exactCount}, brand: ${finalPayload.brandCount}, postLinked: ${postLinked}`);

  for (const store of ['pnp', 'checkers', 'spar', 'woolworths', 'shoprite', 'makro'] as const) {
    const items = catalogue.shops[store]?.items || [];
    let cov = 0;
    let local = 0;
    for (const it of items) {
      const u = exact[`${store}:${it.name.toLowerCase().trim()}`];
      if (u) {
        cov++;
        if (u.startsWith('/img/')) local++;
      }
    }
    const pct = items.length ? Math.round((cov / items.length) * 100) : 0;
    console.log(`  ${store}: ${cov}/${items.length} (${pct}%, local=/img: ${local})`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
