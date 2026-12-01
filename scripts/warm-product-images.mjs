import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const PRIVATE_BRAND_RE =
  /\b(pnp|pick\s*n\s*pay|no\s*name|live\s*well|crafted\s*collection|ritebrand|rite\s*brand|pot\s*o['’]?\s*gold|simple\s*truth|forage|housebrand|dorsland|farmstead|championship|rooikrantz|kalahari|kitchen\s*pride|ubuntu|checkers|shoprite|spar|woolworths|w\.?lab|wbeauty|wcollection|medirite|makro|taste\s*&\s*more|best\s*cook|golden\s*ray|dew\s*drop|yum\s*fun|home\s*square|shibobo)\b/i;

const PNP_BRANDED_RE = /\b(pnp|pick\s*n\s*pay|no\s*name|live\s*well|crafted\s*collection)\b/i;
const CHECKERS_BRANDED_RE = /\b(checkers|forage\s*(?:&|and)\s*feast|simple\s*truth|housebrand)\b/i;
const SHOPRITE_BRANDED_RE = /\b(shoprite|ritebrand|rite\s*brand|pot\s*o['’]?\s*gold)\b/i;
const WOOLWORTHS_BRANDED_RE = /\b(woolworths|w\.?lab|wbeauty|wcollection)\b/i;
const MAKRO_BRANDED_RE = /\b(makro|taste\s*&\s*more|best\s*cook|golden\s*ray|dew\s*drop|yum\s*fun|home\s*square|shibobo)\b/i;

const HOTLINK_STOP_WORDS = new Set([
  'and', 'the', 'with', 'for', 'in', 'of', 'on', 'or', 'pack', 'ea', 'each',
  'all', 'variants', 'selected', 'assorted', 'buy', 'any', 'save', 'now', 'only', 'per',
]);

const OPTIONAL_DESCRIPTOR_WORDS = new Set([
  'original', 'taste', 'plastic', 'can', 'cans', 'bottle', 'bottles', 'local', 'beer',
  'soft', 'drink', 'drinks', 'cold', 'regular', 'standard', 'long', 'life', 'uht',
  'process', 'wholegrain', 'high', 'fiber', 'fibre', 'everyday', 'bulk', 'value',
  'super', 'absorbent', 'printed', 'double', 'ply', 'fresh', 'pure', 'classic',
  '3in1', 'soluble', 'roast', 'ground', 'instant', 'unisex', 'diapers', 'pants', 'pant',
]);

function isPrivateStoreBrandName(rawName) {
  const stripped = rawName.replace(/^medirite\+?[:\s-]+/i, '').trim();
  return PRIVATE_BRAND_RE.test(stripped) || /^m\s+(?!&\s*m)/i.test(stripped);
}

function hasCompetingPrivateBrand(candidateName, targetStore) {
  if (targetStore !== 'pnp' && PNP_BRANDED_RE.test(candidateName)) return true;
  if (targetStore !== 'checkers' && CHECKERS_BRANDED_RE.test(candidateName)) return true;
  if (targetStore !== 'shoprite' && SHOPRITE_BRANDED_RE.test(candidateName)) return true;
  if (targetStore !== 'woolworths' && WOOLWORTHS_BRANDED_RE.test(candidateName)) return true;
  if (
    targetStore !== 'makro' &&
    (MAKRO_BRANDED_RE.test(candidateName) || /^m\s+(?!&\s*m)/i.test(candidateName.trim()))
  ) {
    return true;
  }
  return false;
}

function collapseSlashVariants(raw) {
  return raw.replace(
    /\s+\/\s+[^0-9]+?(?=\s+\d|\s+(?:bar|soap|milk|cheese|juice|bread|eggs?|rice|tea|coffee|drink|oil|wors|chicken|beef|pork|toilet|rolls?|pack)\b|$)/gi,
    ' '
  );
}

function cleanSearchTerm(raw, compact = false, stripStorePrefix = false) {
  let cleaned = collapseSlashVariants(raw)
    .replace(/[™®©]/g, '')
    .replace(/^medirite\+?[:\s-]+/i, '')
    .replace(/\([^)]*\)/g, ' ')
    .replace(
      /\b(?:all variants|selected variants|assorted|per kg|buy any \d+|buy \d+(?: for)?|save r?\d+(?:[.,]\d+)?|value pack|combo|uht process)\b/gi,
      ' '
    )
    .replace(/['’]/g, '')
    .replace(/[/|–—-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (stripStorePrefix) {
    cleaned = cleaned
      .replace(/^(?:woolworths|checkers|shoprite|pick\s*n\s*pay|pnp|makro)\s+/i, '')
      .trim();
  }

  if (compact) {
    const tokens = cleaned.split(/\s+/).filter(Boolean);
    const sizeTokens = tokens.filter((t) => /^\d+(?:[.,]\d+)?(?:g|kg|ml|l|ℓ|pk|s)$/i.test(t));
    const core = tokens
      .filter(
        (t) =>
          !/^(?:cold|drink|hygiene|original|taste|less|sugar|classic|fresh|super|long|life|blend|value|uht|process|wholegrain|high|fiber|fibre|everyday|bulk|absorbent|printed)$/i.test(
            t
          )
      )
      .slice(0, 5);
    cleaned = [...new Set([...core, ...sizeTokens])].join(' ');
  }
  return cleaned.slice(0, 68).trim();
}

function makeBrandKey(name) {
  return cleanSearchTerm(name, false, true)
    .toLowerCase()
    .replace(/[^\w\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenizeName(s) {
  return cleanSearchTerm(s)
    .toLowerCase()
    .replace(/[^\w\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2 && !HOTLINK_STOP_WORDS.has(t));
}

function extractPackNumber(name) {
  const m = name.match(/\b(\d+)\s*(?:-?\s*pack|pk|s\b|eggs\b|rolls\b)/i);
  if (!m) return null;
  const n = Number(m[1]);
  return n >= 2 && n <= 200 ? n : null;
}

function extractSizeGramsOrMl(name) {
  const m = name.match(/(?:(\d+)\s*[x×]\s*)?(\d+(?:[.,]\d+)?)\s*(kg|g|ml|l|ℓ)\b/i);
  if (!m) return null;
  const mult = Number(m[1]) || 1;
  const val = parseFloat(m[2].replace(',', '.')) * mult;
  const unit = m[3].toLowerCase().replace('ℓ', 'l');
  return unit === 'kg' || unit === 'l' ? val * 1000 : val;
}

function isStrictMatch(queryName, candidateName, store, candidateStore) {
  const sameStore = Boolean(
    candidateStore &&
      (candidateStore === store || (store === 'makro' && candidateStore === 'game'))
  );
  if (hasCompetingPrivateBrand(candidateName, store) && !sameStore) {
    return false;
  }
  const qTokens = tokenizeName(queryName);
  const cTokensList = tokenizeName(candidateName);
  const cTokens = new Set(cTokensList);
  if (!qTokens.length || !cTokens.size) return false;

  const storeLeadRe = /^(?:woolworths|checkers|shoprite|makro|pnp|medirite)$/i;
  const leadCandidates =
    storeLeadRe.test(qTokens[0]) && qTokens.length > 1
      ? [qTokens[0], qTokens[1]]
      : [qTokens[0]];
  const leadMatched = leadCandidates.some(
    (tok) =>
      cTokens.has(tok) ||
      cTokensList.some((ct) => ct.startsWith(tok) || tok.startsWith(ct))
  );
  if (!leadMatched) return false;

  const allNonSizeQ = qTokens.filter((t) => !/^\d+(?:g|kg|ml|l|ℓ|s|pk)?$/i.test(t));
  const coreNonSizeQ = allNonSizeQ.filter((t) => !OPTIONAL_DESCRIPTOR_WORDS.has(t));
  const effectiveQ = coreNonSizeQ.length >= 2 ? coreNonSizeQ : allNonSizeQ;

  let hits = 0;
  for (const t of effectiveQ) {
    if (
      cTokens.has(t) ||
      cTokensList.some((ct) => ct.length >= 4 && t.length >= 4 && (ct.startsWith(t) || t.startsWith(ct)))
    ) {
      hits++;
    }
  }
  const ratio = effectiveQ.length ? hits / effectiveQ.length : 0;
  if (ratio < 0.55 || hits < Math.min(2, effectiveQ.length)) return false;

  const qPack = extractPackNumber(queryName);
  const cPack = extractPackNumber(candidateName);
  if (qPack && cPack && qPack !== cPack) return false;

  const qSize = extractSizeGramsOrMl(queryName);
  const cSize = extractSizeGramsOrMl(candidateName);
  if (qSize && cSize && Math.abs(qSize - cSize) / Math.max(qSize, 1) > 0.35) return false;

  return true;
}

async function queryPnp(name, store) {
  const term = cleanSearchTerm(name, false, store !== 'pnp');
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
    const data = await res.json();
    const match = (data.products || []).find(
      (p) =>
        p?.name &&
        p?.images?.[0]?.url &&
        /^https:\/\//i.test(p.images[0].url) &&
        isStrictMatch(name, p.name, store, 'pnp')
    );
    return match?.images?.[0]?.url || null;
  } catch {
    return null;
  }
}

async function queryTakealot(name, store) {
  const term = cleanSearchTerm(name, false, true);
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
    const data = await res.json();
    const results = data.sections?.products?.results || [];
    for (const entry of results.slice(0, 6)) {
      const title = entry.product_views?.core?.title;
      const rawImg = entry.product_views?.gallery?.images?.[0];
      if (!title || !rawImg) continue;
      const finalImg = rawImg.replace(/\{size\}/g, 'fb');
      if (
        /^https:\/\/media\.takealot\.com\//i.test(finalImg) &&
        isStrictMatch(name, title, store)
      ) {
        return finalImg;
      }
    }
  } catch {
    return null;
  }
  return null;
}

async function resolveFast(item) {
  if (/\s\+\s/.test(item.name)) return null;
  const isPrivate = isPrivateStoreBrandName(item.name);
  if (item.store === 'pnp') {
    const u = await queryPnp(item.name, 'pnp');
    if (u) return u;
    return isPrivate ? null : queryTakealot(item.name, 'pnp');
  }
  if (isPrivate) return null;
  const [pnpUrl, tkUrl] = await Promise.all([
    queryPnp(item.name, item.store),
    queryTakealot(item.name, item.store),
  ]);
  return pnpUrl || tkUrl;
}

const PRIORITY_KEYWORDS = [
  'milk', 'bread', 'eggs', 'rice', 'maize', 'oil', 'butter', 'margarine', 'rama',
  'cheese', 'cheddar', 'gouda', 'chicken', 'boerewors', 'mince', 'lamb', 'pork',
  'bacon', 'baked beans', 'koo', 'all gold', 'tomato', 'onions', 'potatoes',
  'sugar', 'flour', 'coffee', 'nescafe', 'rico', 'jacobs', 'tea', 'rooibos',
  'coca-cola', 'coke', 'oros', 'juice', 'liquifruit', 'ceres', 'water', 'beer',
  'cider', 'savanna', 'whisky', 'brandy', 'wine', 'toilet paper', 'twinsaver',
  'baby soft', 'sunlight', 'omo', 'skip', 'surf', 'sta-soft', 'dettol', 'domestos',
  'colgate', 'nivea', 'dove', 'vaseline', 'pampers', 'huggies', 'simba', 'lays',
  'doritos', 'weet-bix', 'corn flakes', 'oats', 'jungle', 'tuna', 'pilchards',
  'custard', 'yogurt', 'yoghurt', 'ice cream', 'chips', 'chocolate', 'cadbury',
  'lindt', 'biscuits', 'oreo', 'briquettes', 'charcoal', 'spice', 'chutney',
];

async function main() {
  const indexRaw = await fs.readFile(path.join(ROOT, 'public/catalogue-index.json'), 'utf8');
  const indexData = JSON.parse(indexRaw);
  const items = indexData.items || [];

  const exact = {};
  const brand = {};

  const outPath = path.join(ROOT, 'public/product-images.json');
  try {
    const existing = JSON.parse(await fs.readFile(outPath, 'utf8'));
    Object.assign(exact, existing.exact || {});
    Object.assign(brand, existing.brand || {});
  } catch {
    // fresh manifest
  }

  // Build prioritized unique candidate queue:
  // 1) Top cheapest items (initial SpecialsView sort = price asc)
  // 2) Top keyword staples across all stores
  // 3) Top items per store
  const selected = [];
  const seenKey = new Set();

  const pushCandidate = (it) => {
    const k = `${it.store}:${it.name.toLowerCase().trim()}`;
    if (seenKey.has(k)) return;
    seenKey.add(k);
    selected.push(it);
  };

  const byPriceAsc = [...items].sort((a, b) => a.price - b.price);
  byPriceAsc.slice(0, 140).forEach(pushCandidate);

  for (const store of ['pnp', 'checkers', 'shoprite', 'woolworths', 'makro']) {
    byPriceAsc.filter((i) => i.store === store).slice(0, 80).forEach(pushCandidate);
  }

  for (const kw of PRIORITY_KEYWORDS) {
    const matches = items.filter((i) => i.name.toLowerCase().includes(kw)).slice(0, 16);
    matches.forEach(pushCandidate);
  }

  const MAX_WARM = 950;
  const todo = selected.slice(0, MAX_WARM).filter((it) => {
    const k = `${it.store}:${it.name.toLowerCase().trim()}`;
    if (exact[k]) return false;
    if (!isPrivateStoreBrandName(it.name)) {
      const bk = makeBrandKey(it.name);
      if (bk && brand[bk]) {
        exact[k] = brand[bk];
        return false;
      }
    }
    return true;
  });

  console.log(`Selected ${selected.length} candidates; warming ${todo.length} items...`);

  const CONCURRENCY = 20;
  let hits = 0;
  for (let i = 0; i < todo.length; i += CONCURRENCY) {
    const slice = todo.slice(i, i + CONCURRENCY);
    await Promise.all(
      slice.map(async (it) => {
        const k = `${it.store}:${it.name.toLowerCase().trim()}`;
        const bk = !isPrivateStoreBrandName(it.name) ? makeBrandKey(it.name) : '';
        if (bk && brand[bk]) {
          exact[k] = brand[bk];
          hits++;
          return;
        }
        const url = await resolveFast(it);
        if (url) {
          exact[k] = url;
          if (bk) brand[bk] = url;
          hits++;
        }
      })
    );
    if ((i / CONCURRENCY) % 10 === 0) {
      console.log(`Progress: ${Math.min(i + CONCURRENCY, todo.length)}/${todo.length} (hits: ${hits})`);
    }
  }

  const payload = {
    v: 1,
    updated: new Date().toISOString().slice(0, 10),
    exactCount: Object.keys(exact).length,
    brandCount: Object.keys(brand).length,
    exact,
    brand,
  };

  await fs.writeFile(outPath, JSON.stringify(payload));
  const sizeKb = Math.round((await fs.stat(outPath)).size / 1024);
  console.log(`Saved public/product-images.json (${sizeKb} KB): ${payload.exactCount} exact, ${payload.brandCount} shared brands.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
