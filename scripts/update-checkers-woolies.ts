import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {
  extractCheckersDateRange,
  mergeCheckersCatalogueItems,
  type CheckersCatalogueEntry,
  type RawCheckersDealRow,
} from '../src/lib/checkersDeals';
import {
  cleanHotlinkSearchTerm,
  extractPackNumber,
  extractSizeGramsOrMl,
  isPrivateStoreBrandName,
  isStrictHotlinkMatch,
  makeBrandCacheKey,
  tokenizeHotlinkName,
} from '../src/lib/imageMatching';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const WOOLIES_CNSTRC_KEYS = [
  'key_tw9hKe0fkfgEf36D',
  'key_SsbVHddjxFcZQ9uI',
  'key_rXBR0B5yFpbXTQ65',
];

function md5Short(url: string): string {
  return crypto.createHash('md5').update(url).digest('hex').slice(0, 16);
}

interface GitHubTreeResp {
  tree?: Array<{path: string}>;
}

async function fetchGitHubPublicImgHashes(): Promise<{
  woolies: Set<string>;
  checkers: Set<string>;
}> {
  const woolies = new Set<string>();
  const checkers = new Set<string>();
  try {
    const res = await fetch(
      'https://api.github.com/repos/grocery-buddy-za/grocery-buddy-za.github.io/git/trees/main?recursive=1',
      {
        headers: {'User-Agent': 'GroceryBuddyZA/1.0'},
        signal: AbortSignal.timeout(15000),
      }
    );
    if (!res.ok) return {woolies, checkers};
    const data = (await res.json()) as GitHubTreeResp;
    for (const node of data.tree || []) {
      if (node.path.startsWith('public/img/woolies/') && node.path.endsWith('.jpg')) {
        woolies.add(path.basename(node.path, '.jpg'));
      } else if (
        node.path.startsWith('public/img/checkers/') &&
        node.path.endsWith('.webp')
      ) {
        checkers.add(path.basename(node.path, '.webp'));
      }
    }
  } catch {
    // Non-fatal if GitHub API is unreachable
  }
  return {woolies, checkers};
}

function isWooliesTokenMatch(queryName: string, candName: string): boolean {
  if (isStrictHotlinkMatch(queryName, candName, 'woolworths', 'woolworths')) {
    return true;
  }
  const qPack = extractPackNumber(queryName);
  const cPack = extractPackNumber(candName);
  if (qPack && cPack && qPack !== cPack) return false;
  const qSize = extractSizeGramsOrMl(queryName);
  const cSize = extractSizeGramsOrMl(candName);
  if (qSize && cSize && Math.abs(qSize - cSize) / Math.max(qSize, 1) > 0.2) {
    return false;
  }
  const qTokens = tokenizeHotlinkName(queryName).filter(
    (t) => !/^(?:\d+x)?\d+(?:g|kg|ml|l|ℓ|s|pk)?$/i.test(t)
  );
  const cTokens = new Set(tokenizeHotlinkName(candName));
  if (qTokens.length < 2 || cTokens.size < 2) return false;
  let hits = 0;
  for (const t of qTokens) {
    if (cTokens.has(t)) hits++;
  }
  return hits >= Math.min(3, qTokens.length) && hits / qTokens.length >= 0.72;
}

async function queryWoolworthsCnstrc(
  term: string,
  key: string
): Promise<Array<{name: string; url: string}>> {
  if (term.length < 3) return [];
  try {
    const res = await fetch(
      `https://ac.cnstrc.com/search/${encodeURIComponent(
        term
      )}?key=${encodeURIComponent(key)}&num_results_per_page=8`,
      {
        headers: {Accept: 'application/json', 'User-Agent': 'GroceryBuddyZA/1.0'},
        signal: AbortSignal.timeout(3000),
      }
    );
    if (!res.ok) return [];
    const data = (await res.json()) as {
      response?: {
        results?: Array<{value?: string; data?: {image_url?: string}}>;
      };
    };
    const out: Array<{name: string; url: string}> = [];
    for (const r of data.response?.results || []) {
      const name = String(r.value || '').trim();
      const url = String(r.data?.image_url || '').trim();
      if (name && /^https:\/\/assets\.woolworthsstatic\.co\.za\//i.test(url)) {
        out.push({name, url});
      }
    }
    return out;
  } catch {
    return [];
  }
}

async function queryPnpSuggestions(
  term: string,
  store: 'checkers' | 'woolworths'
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
        isStrictHotlinkMatch(term, p.name, store, 'pnp')
    );
    return match?.images?.[0]?.url || null;
  } catch {
    return null;
  }
}

async function queryTakealot(
  name: string,
  term: string,
  store: 'checkers' | 'woolworths'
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

let promoCooldownUntil = 0;
async function queryPromoFomo(
  name: string,
  term: string,
  store: 'checkers' | 'woolworths'
): Promise<string | null> {
  if (Date.now() < promoCooldownUntil || term.length < 3) return null;
  try {
    const res = await fetch('https://promofomo.co.za/search', {
      method: 'POST',
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        'Content-Type': 'application/x-www-form-urlencoded',
        Referer: 'https://promofomo.co.za/',
      },
      body: `search=${encodeURIComponent(term)}`,
      signal: AbortSignal.timeout(1800),
    });
    if (res.status === 403 || res.status === 429) {
      promoCooldownUntil = Date.now() + 20_000;
      return null;
    }
    if (!res.ok) return null;
    const html = await res.text();
    const cards = [
      ...html.matchAll(
        /<a\s+href="\/product\/([^"]+)"\s+title="([^"]+)"[^>]*>\s*<img\s+src="([^"]+)"/gi
      ),
    ]
      .filter((m) => !/no[-_]?image[-_]?available|placeholder/i.test(m[3]))
      .map((m) => ({
        cardStore: m[1].split('/')[0].toLowerCase(),
        title: m[2].replace(/\s*\(\d+\)\s*$/, '').replace(/&nbsp;/gi, ' ').trim(),
        img: m[3].startsWith('http')
          ? m[3].replace('/thumbs/', '/')
          : `https://promofomo.co.za${m[3].replace('/thumbs/', '/')}`,
      }));

    cards.sort(
      (a, b) => (a.cardStore === store ? 0 : 1) - (b.cardStore === store ? 0 : 1)
    );
    const match = cards.find((c) =>
      isStrictHotlinkMatch(name, c.title, store, c.cardStore)
    );
    return match ? match.img : null;
  } catch {
    return null;
  }
}

async function main() {
  const dealsPath = path.join(
    ROOT,
    'public/assets/aistudio/checkers_deals_056cf616.txt'
  );
  const cataloguePath = path.join(ROOT, 'public/catalogue.json');
  const productImagesPath = path.join(ROOT, 'public/product-images.json');

  const rawDeals = JSON.parse(
    await fs.readFile(dealsPath, 'utf8')
  ) as RawCheckersDealRow[];
  const catalogue = JSON.parse(await fs.readFile(cataloguePath, 'utf8')) as {
    v?: number;
    updated?: string;
    shops: Record<
      string,
      {
        validFrom?: string;
        validUntil?: string;
        items: CheckersCatalogueEntry[];
      }
    >;
  };

  // 1. Merge Checkers catalogue items (preserve existing, update overlaps, add missing)
  const existingCheckers = catalogue.shops.checkers?.items || [];
  const mergeResult = mergeCheckersCatalogueItems(existingCheckers, rawDeals);

  let maxValidUntil = catalogue.shops.checkers?.validUntil || '2026-12-06';
  for (const row of rawDeals) {
    const r = extractCheckersDateRange(row.combo_sales_bonus);
    if (r && r.validUntil > maxValidUntil && r.validUntil <= '2027-01-31') {
      maxValidUntil = r.validUntil;
    }
  }

  catalogue.updated = '2026-12-04';
  catalogue.shops.checkers = {
    validFrom: catalogue.shops.checkers?.validFrom || '2026-11-23',
    validUntil: maxValidUntil,
    items: mergeResult.items,
  };
  await fs.writeFile(cataloguePath, JSON.stringify(catalogue));
  console.log(
    `Updated public/catalogue.json shops.checkers -> ${mergeResult.items.length} items (preserved ${mergeResult.preservedCount}, updated ${mergeResult.updatedCount}, added ${mergeResult.addedCount}; validUntil ${maxValidUntil}).`
  );

  // 2. Fetch GitHub public/img/woolies and public/img/checkers hashes
  const ghHashes = await fetchGitHubPublicImgHashes();
  console.log(
    `Fetched GitHub public/img hashes -> woolies: ${ghHashes.woolies.size}, checkers: ${ghHashes.checkers.size}`
  );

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

  // 3. Resolve Woolworths images via Constructor.io and map to /img/woolies/<hash>.jpg when available on GitHub
  const wooliesItems = catalogue.shops.woolworths?.items || [];
  let wooliesLocalImg = 0;
  let wooliesCdnImg = 0;
  const wooliesPool = new Map<string, string>();

  const resolveWooliesItem = async (name: string) => {
    const key = `woolworths:${name.toLowerCase().trim()}`;
    const existingUrl = exact[key];
    if (existingUrl && existingUrl.startsWith('/img/woolies/')) {
      wooliesLocalImg++;
      return;
    }

    const terms = [
      cleanHotlinkSearchTerm(name, false, true),
      cleanHotlinkSearchTerm(name, true, true),
    ].filter((t, i, arr) => t.length >= 3 && arr.indexOf(t) === i);

    const pooled = wooliesPool.get(name.toLowerCase().trim());
    let matchedUrl: string | null = pooled || null;

    if (!matchedUrl) {
      outer: for (const term of terms) {
        for (const apiKey of WOOLIES_CNSTRC_KEYS) {
          const results = await queryWoolworthsCnstrc(term, apiKey);
          for (const r of results) {
            const rk = r.name.toLowerCase().trim();
            if (!wooliesPool.has(rk)) wooliesPool.set(rk, r.url);
          }
          const hit = results.find((r) => isWooliesTokenMatch(name, r.name));
          if (hit) {
            matchedUrl = hit.url;
            break outer;
          }
          if (results.length > 0) break; // only fallback keys if primary returned empty
        }
      }
    }

    if (matchedUrl) {
      const h = md5Short(matchedUrl);
      if (ghHashes.woolies.has(h)) {
        exact[key] = `/img/woolies/${h}.jpg`;
        wooliesLocalImg++;
      } else {
        exact[key] = matchedUrl;
        wooliesCdnImg++;
      }
    }
  };

  const W_CONCURRENCY = 28;
  for (let i = 0; i < wooliesItems.length; i += W_CONCURRENCY) {
    const slice = wooliesItems.slice(i, i + W_CONCURRENCY);
    await Promise.all(slice.map((it) => resolveWooliesItem(it.name)));
    if ((i / W_CONCURRENCY) % 10 === 0 || i + W_CONCURRENCY >= wooliesItems.length) {
      console.log(
        `Woolies images progress: ${Math.min(i + W_CONCURRENCY, wooliesItems.length)}/${wooliesItems.length} (local /img/woolies: ${wooliesLocalImg}, CDN: ${wooliesCdnImg})`
      );
    }
  }

  const flushManifest = async () => {
    const outPayload = {
      v: 1,
      updated: '2026-12-04',
      exactCount: Object.keys(exact).length,
      brandCount: Object.keys(brand).length,
      exact,
      brand,
    };
    await fs.writeFile(productImagesPath, JSON.stringify(outPayload));
    return outPayload;
  };

  await flushManifest();

  // 4. Pre-link Checkers items via brand cache, then resolve remaining deals items
  let checkersBrandLinked = 0;
  for (const item of mergeResult.items) {
    const key = `checkers:${item.name.toLowerCase().trim()}`;
    if (!exact[key] && !isPrivateStoreBrandName(item.name)) {
      const bk = makeBrandCacheKey(item.name);
      if (bk && brand[bk]) {
        exact[key] = brand[bk];
        checkersBrandLinked++;
      }
    }
  }

  const newDealNames = new Set(
    rawDeals.map((d) => String(d.product_name || '').toLowerCase().trim())
  );
  const checkersTodo = [
    ...mergeResult.items.filter(
      (it) =>
        newDealNames.has(it.name.toLowerCase().trim()) &&
        !exact[`checkers:${it.name.toLowerCase().trim()}`]
    ),
    ...mergeResult.items.filter(
      (it) =>
        !newDealNames.has(it.name.toLowerCase().trim()) &&
        !exact[`checkers:${it.name.toLowerCase().trim()}`]
    ),
  ].slice(0, 1200);

  console.log(
    `Checkers brand pre-linked: ${checkersBrandLinked}. Resolving ${checkersTodo.length} missing Checkers images...`
  );

  const firstValid = (tasks: Array<Promise<string | null>>): Promise<string | null> => {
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
  };

  let checkersResolved = 0;
  const resolveCheckersItem = async (name: string) => {
    const key = `checkers:${name.toLowerCase().trim()}`;
    if (exact[key]) return;
    const isPrivate = isPrivateStoreBrandName(name);
    const bk = !isPrivate ? makeBrandCacheKey(name) : '';
    if (bk && brand[bk]) {
      exact[key] = brand[bk];
      checkersResolved++;
      return;
    }

    const term = cleanHotlinkSearchTerm(name, false, true);
    const compactTerm = cleanHotlinkSearchTerm(name, true, true);

    const tasks: Array<Promise<string | null>> = [];
    if (Date.now() >= promoCooldownUntil) {
      tasks.push(queryPromoFomo(name, term, 'checkers'));
    }
    if (!isPrivate) {
      tasks.push(
        queryPnpSuggestions(cleanHotlinkSearchTerm(name, false, false), 'checkers'),
        queryTakealot(name, term, 'checkers')
      );
    }

    let url = await firstValid(tasks);
    if (!url && compactTerm !== term) {
      const fallbackTasks: Array<Promise<string | null>> = [];
      if (Date.now() >= promoCooldownUntil) {
        fallbackTasks.push(queryPromoFomo(name, compactTerm, 'checkers'));
      }
      if (!isPrivate) {
        fallbackTasks.push(queryPnpSuggestions(compactTerm, 'checkers'));
      }
      url = await firstValid(fallbackTasks);
    }
    if (url) {
      exact[key] = url;
      if (bk && !brand[bk]) brand[bk] = url;
      checkersResolved++;
    }
  };

  const C_CONCURRENCY = 28;
  for (let i = 0; i < checkersTodo.length; i += C_CONCURRENCY) {
    const slice = checkersTodo.slice(i, i + C_CONCURRENCY);
    await Promise.all(slice.map((it) => resolveCheckersItem(it.name)));
    const doneCount = Math.min(i + C_CONCURRENCY, checkersTodo.length);
    if ((i / C_CONCURRENCY) % 8 === 0 || doneCount === checkersTodo.length) {
      console.log(
        `Checkers images progress: ${doneCount}/${checkersTodo.length} (hits: ${checkersResolved})`
      );
      await flushManifest();
    }
  }

  // Final brand propagation pass across Checkers
  let checkersPostLinked = 0;
  for (const item of mergeResult.items) {
    const key = `checkers:${item.name.toLowerCase().trim()}`;
    if (!exact[key] && !isPrivateStoreBrandName(item.name)) {
      const bk = makeBrandCacheKey(item.name);
      if (bk && brand[bk]) {
        exact[key] = brand[bk];
        checkersPostLinked++;
      }
    }
  }

  const outPayload = await flushManifest();

  const wooliesCovered = wooliesItems.filter(
    (it) => Boolean(exact[`woolworths:${it.name.toLowerCase().trim()}`])
  ).length;
  const checkersCovered = mergeResult.items.filter(
    (it) => Boolean(exact[`checkers:${it.name.toLowerCase().trim()}`])
  ).length;

  console.log(
    `Done! Woolworths image coverage: ${wooliesCovered}/${wooliesItems.length} (${Math.round(
      (wooliesCovered / Math.max(1, wooliesItems.length)) * 100
    )}%). Checkers image coverage: ${checkersCovered}/${mergeResult.items.length} (${Math.round(
      (checkersCovered / Math.max(1, mergeResult.items.length)) * 100
    )}%) (+${checkersPostLinked} post-linked). Total exact: ${outPayload.exactCount}.`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
