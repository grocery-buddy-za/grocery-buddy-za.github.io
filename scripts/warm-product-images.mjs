import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {writeSplitProductImageManifests} from './split-product-images.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const PRIVATE_BRAND_RE =
  /\b(pnp|pick\s*n\s*pay|no\s*name|live\s*well|crafted\s*collection|ritebrand|rite\s*brand|pot\s*o['’]?\s*gold|simple\s*truth|forage|housebrand|dorsland|farmstead|championship|rooikrantz|kalahari|kitchen\s*pride|ubuntu|checkers|shoprite|spar|woolworths|w\.?lab|wbeauty|wcollection|medirite|makro|taste\s*&\s*more|best\s*cook|golden\s*ray|dew\s*drop|yum\s*fun|home\s*square|shibobo|dis-?chem|biogen|lifestyle\s*food|clicks|sorbet)\b/i;

const PNP_BRANDED_RE = /\b(pnp|pick\s*n\s*pay|no\s*name|live\s*well|crafted\s*collection)\b/i;
const CHECKERS_BRANDED_RE = /\b(checkers|forage\s*(?:&|and)\s*feast|simple\s*truth|housebrand)\b/i;
const SHOPRITE_BRANDED_RE = /\b(shoprite|ritebrand|rite\s*brand|pot\s*o['’]?\s*gold)\b/i;
const WOOLWORTHS_BRANDED_RE = /\b(woolworths|w\.?lab|wbeauty|wcollection)\b/i;
const MAKRO_BRANDED_RE = /\b(makro|taste\s*&\s*more|best\s*cook|golden\s*ray|dew\s*drop|yum\s*fun|home\s*square|shibobo)\b/i;
const DISCHEM_BRANDED_RE = /\b(dis-?chem)\b/i;
const CLICKS_BRANDED_RE = /\b(clicks)\b/i;
const SPAR_BRANDED_RE = /\b(my\s*spar|spar|superspar|kwikspar)\b/i;

const HOTLINK_STOP_WORDS = new Set([
  'and', 'the', 'with', 'for', 'in', 'of', 'on', 'or', 'pack', 'ea', 'each',
  'all', 'variants', 'selected', 'assorted', 'buy', 'any', 'save', 'now', 'only', 'per',
]);

const OPTIONAL_DESCRIPTOR_WORDS = new Set([
  'original', 'taste', 'plastic', 'can', 'cans', 'bottle', 'bottles', 'local', 'beer',
  'soft', 'drink', 'drinks', 'cold', 'regular', 'standard', 'long', 'life', 'uht',
  'process', 'wholegrain', 'high', 'fiber', 'fibre', 'everyday', 'bulk', 'value',
  'super', 'absorbent', 'printed', 'double', 'ply', 'fresh', 'pure', 'classic',
  '3in1', 'soluble', 'roast', 'ground', 'instant', 'unisex', 'diapers', 'nappies',
  'pants', 'pant', 'disposable', 'neutral', 'aerosol', 'spray', 'collection',
  'signature', 'limited', 'edition', 'men', 'women', 'bites', 'toffee', 'candy',
  'sweets', 'slabs', 'cream', 'filled', 'biscuit', 'biscuits', 'flavoured', 'flavored',
  'fruit', 'fruits', 'single', 'white', 'mini', 'econo', 'refill', 'concentrated',
  'laundry', 'frozen', 'crumbed', 'kg', 'adult', 'adults', 'children', 'chil', 'kids',
  'sensitive', 'gentle', 'unscented', 'daily', 'intensive', 'extra', 'ultra', 'advanced',
  'formula', 'care', 'active', 'total', 'triple', 'protective', 'invisible', 'tablet',
  'tablets', 'tabs', 'capsule', 'capsules', 'caps', 'softgel', 'softgels', 'sachet',
  'sachets', 'hydrating', 'moisturising', 'moisturizing', 'combination', 'oily', 'dry',
  'touch', 'light', 'shade', 'repair', 'velvety', 'spf50', 'spf30', 'spf15', 'spf',
]);

const SEASONING_OR_SAUCE_RE =
  /\b(sauce|seasoning|marinade|spice|spices|rub|gravy|glaze|chutney|dressing|sachet|mix)\b/i;
const SOLID_PROTEIN_OR_BASE_RE =
  /\b(chops?|steak|steaks|boerewors|wors|mince|burgers?|patties|nuggets?|strips|fillets?|breasts?|thighs?|drumsticks?|wings?|milk|cheese|yoghurt|yogurt|butter|oil|rice|bread)\b/i;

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
  if (targetStore !== 'dischem' && DISCHEM_BRANDED_RE.test(candidateName)) return true;
  if (targetStore !== 'clicks' && CLICKS_BRANDED_RE.test(candidateName)) return true;
  if (targetStore !== 'spar' && SPAR_BRANDED_RE.test(candidateName)) return true;
  return false;
}

function collapseSlashVariants(raw) {
  return raw.replace(
    /\s+\/\s+[^0-9]+?(?=\s+\d|\s+(?:bar|soap|milk|cheese|juice|bread|eggs?|rice|tea|coffee|drink|oil|wors|chicken|beef|pork|toilet|rolls?|pack)\b|$)/gi,
    ' '
  );
}

function stripPossessivesAndSpacing(raw) {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[™®©]/g, '')
    .replace(/['’]s\b/gi, '')
    .replace(/['’]/g, '')
    .replace(/\b(\d+),(\d+)\s*(kg|g|ml|l|ℓ)\b/gi, '$1.$2$3')
    .replace(/\b(\d+(?:\.\d+)?)\s+(kg|g|ml|l|ℓ)\b/gi, '$1$2')
    .replace(/\b(\d+)\s*[x×]\s*(\d+(?:\.\d+)?(?:kg|g|ml|l|ℓ))\b/gi, '$1x$2');
}

function cleanSearchTerm(raw, compact = false, stripStorePrefix = false) {
  let cleaned = stripPossessivesAndSpacing(collapseSlashVariants(raw))
    .replace(/^medirite\+?[:\s-]+/i, '')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/,\s*(?:aerosol|pack of \d+|case|bottle|tin|jar|sachet|pouch)\b/gi, ' ')
    .replace(/\s*-\s*for\s+(?:men|women|kids|babies)\b/gi, ' ')
    .replace(
      /\b(?:all variants|selected variants|assorted|per kg|p\/kg|buy any \d+|buy \d+(?: for)?|save r?\d+(?:[.,]\d+)?|value pack|combo|uht process|disposable)\b/gi,
      ' '
    )
    .replace(/\b\d+\s*-\s*\d+\s*kg\b/gi, ' ')
    .replace(/([a-z]{3,})\+([a-z]{3,})/gi, '$1 $2')
    .replace(/[/|–—-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^([a-z0-9'-]+)\s+\1\b/i, '$1')
    .trim();

  if (stripStorePrefix) {
    cleaned = cleaned
      .replace(/^(?:woolworths|checkers|shoprite|my\s*spar|superspar|kwikspar|spar|pick\s*n\s*pay|pnp|makro|dis-?chem|clicks)\s+/i, '')
      .trim();
  }

  if (compact) {
    const tokens = cleaned.split(/\s+/).filter(Boolean);
    const sizeTokens = tokens.filter((t) =>
      /^(?:\d+x)?\d+(?:[.,]\d+)?(?:g|kg|ml|l|ℓ|pk|s)$/i.test(t)
    );
    const core = tokens
      .filter(
        (t) =>
          !/^(?:cold|drink|hygiene|original|taste|less|sugar|classic|fresh|super|long|life|blend|value|uht|process|wholegrain|high|fiber|fibre|everyday|bulk|absorbent|printed|for|men|women|aerosol|sweets|toffee|candy|bites|slabs|fruit|milk|chocolate|neutral|collection|bottle|disposable|pack|of|1)$/i.test(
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
    .trim()
    .slice(0, 68);
}

function normalizeWordToken(tok) {
  if (tok.length > 4 && tok.endsWith('ies')) {
    return tok.slice(0, -3) + 'y';
  }
  if (tok.length > 4 && tok.endsWith('s') && !tok.endsWith('ss')) {
    return tok.slice(0, -1);
  }
  return tok;
}

function tokenizeName(s) {
  return cleanSearchTerm(s)
    .toLowerCase()
    .replace(/[^\w\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2 && !HOTLINK_STOP_WORDS.has(t))
    .map(normalizeWordToken);
}

const STAGE_PREFIX_RE =
  /(?:^|[\s_-])(?:gold|stage|no|size|step|number|tier|level|formula|baby|toddler|phase|type|series|model|pack)\s*$/i;

function normalizeUnitVal(rawVal, rawUnit) {
  let val = parseFloat(String(rawVal).replace(',', '.'));
  const u = String(rawUnit).toLowerCase().replace('ℓ', 'l');
  let unit;
  if (u === 'kg') { val *= 1000; unit = 'g'; }
  else if (u === 'mg') { val /= 1000; unit = 'g'; }
  else if (u === 'l' || u === 'lt' || u === 'ltr') { val *= 1000; unit = 'ml'; }
  else if (u === 'cl') { val *= 10; unit = 'ml'; }
  else if (u === 'g') { unit = 'g'; }
  else { unit = 'ml'; }
  return {value: Math.round(val * 100) / 100, unit};
}

function parseSizeAndPack(name, isSlug = false) {
  let s = String(name || '')
    .toLowerCase()
    .replace(/ℓ/g, 'l')
    .replace(/×/g, 'x')
    .replace(/(\d+),\s*(\d+)\s*(kg|g|ml|l|lt|ltr|cl|mg)\b/gi, '$1.$2$3')
    .replace(/\b\d+\s*[-–—]\s*\d+[\s_-]*kg\b/gi, ' ')
    .replace(/\b\d+[\s_-]*kg[\s_-]*(?:and|\+)[\s_-]*(?:up|over)\b/gi, ' ');
  if (isSlug) {
    s = s
      .replace(/\b(\d+)-x-(\d+)-(\d{1,3})-(kg|g|ml|l|lt|ltr|cl|mg)\b/gi, (_m, p, a, b, u) =>
        /^(?:kg|l|lt|ltr)$/i.test(u) || b.length === 1 ? `${p}x${a}.${b}${u}` : `${p}x${a} ${b}${u}`
      )
      .replace(/\b(\d+)-x-(\d+)-(kg|g|ml|l|lt|ltr|cl|mg)\b/gi, '$1x$2$3')
      .replace(/\b(\d+)-(\d{1,3})-(kg|g|ml|l|lt|ltr|cl|mg)\b/gi, (_m, a, b, u, offset, str) => {
        const before = str.slice(Math.max(0, offset - 16), offset);
        if (STAGE_PREFIX_RE.test(before)) return `${a} ${b}${u}`;
        return /^(?:kg|l|lt|ltr)$/i.test(u) || b.length === 1 ? `${a}.${b}${u}` : `${a} ${b}${u}`;
      });
  }
  s = s.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!s) return null;

  const multi = s.match(/\b(\d+)\s*x\s*(\d+(?:\.\d+)?)\s*(kg|g|ml|l|lt|ltr|cl|mg)\b/i);
  if (multi) {
    const count = Number(multi[1]);
    const {value, unit} = normalizeUnitVal(multi[2], multi[3]);
    if (count >= 1 && count <= 500 && Number.isFinite(value) && value > 0) {
      return {pack: count, unitValue: value, unit};
    }
  }
  const multiPackOnly = s.match(/\b(\d+)\s*x\s*(\d+)\s*(?:rolls?|pack|pk|pck|eggs?|sachets?|bags?|cans?|bottles?|tins?|bars?|pods?|caps(?:ules)?|tabs(?:lets)?|wipes?|pads?|sheets?|pcs?|pieces?|s\b)/i);
  if (multiPackOnly) {
    const total = Number(multiPackOnly[1]) * Number(multiPackOnly[2]);
    if (total >= 2 && total <= 500) return {pack: total, unitValue: null, unit: null};
  }
  const sizeMatch = s.match(/\b(\d+(?:\.\d+)?)\s*(kg|g|ml|l|lt|ltr|cl|mg)\b/i);
  const parsedSize = sizeMatch ? normalizeUnitVal(sizeMatch[1], sizeMatch[2]) : null;
  const packOf = s.match(/\b(?:pack|box|case|tray|bundle)\s*of\s*(\d+)\b/i);
  const packCountRe = /\b(\d+)\s*(?:pack|pk|pck|rolls?|eggs?|sachets?|bags?|cans?|bottles?|tins?|bars?|pods?|caps(?:ules)?|tabs(?:lets)?|wipes?|nappies|diapers|pads|sheets?|pcs?|pieces?|s\b)/gi;
  let packFromCount = 0;
  let pm;
  while ((pm = packCountRe.exec(s)) !== null) {
    const before = s.slice(Math.max(0, pm.index - 16), pm.index);
    if (/(?:^|[\s_-])(?:no|size|stage|step|number|tier|level|phase|type)\s*$/i.test(before)) continue;
    const n = Number(pm[1]);
    if (n >= 2 && n <= 500) { packFromCount = n; break; }
  }
  const rawPack = packOf ? Number(packOf[1]) : packFromCount;
  const hasPack = rawPack >= 2 && rawPack <= 500;
  if (parsedSize && Number.isFinite(parsedSize.value) && parsedSize.value > 0) {
    return {pack: hasPack ? rawPack : 1, unitValue: parsedSize.value, unit: parsedSize.unit};
  }
  if (hasPack) return {pack: rawPack, unitValue: null, unit: null};
  return null;
}

function isSizeAndPackCompatible(queryName, candidateName, tolerance = 0.03) {
  const q = parseSizeAndPack(queryName);
  const c = parseSizeAndPack(candidateName);
  if (!q && !c) return true;
  if (!q && c) return c.pack === 1;
  if (q && !c) return q.pack === 1;
  if (q.pack !== c.pack) return false;
  if (q.unit && c.unit) {
    if (q.unit !== c.unit) return false;
    if (q.unitValue && c.unitValue && Math.abs(q.unitValue - c.unitValue) / Math.max(q.unitValue, c.unitValue) > tolerance) {
      return false;
    }
  }
  return true;
}

function isStrictMatch(queryName, candidateName, store, candidateStore) {
  const sameStore = Boolean(
    candidateStore &&
      (candidateStore === store || (store === 'makro' && candidateStore === 'game'))
  );
  if (hasCompetingPrivateBrand(candidateName, store) && !sameStore) {
    return false;
  }
  if (
    SOLID_PROTEIN_OR_BASE_RE.test(queryName) &&
    !SEASONING_OR_SAUCE_RE.test(queryName) &&
    SEASONING_OR_SAUCE_RE.test(candidateName)
  ) {
    return false;
  }

  const qTokens = tokenizeName(queryName);
  const cTokensList = tokenizeName(candidateName);
  const cTokens = new Set(cTokensList);
  if (!qTokens.length || !cTokens.size) return false;

  const storeLeadRe = /^(?:woolworth|checker|checkers|shoprite|spar|myspar|superspar|kwikspar|makro|pnp|medirite|dischem|click|clicks)$/i;
  const leadCandidates =
    storeLeadRe.test(qTokens[0]) && qTokens.length > 1
      ? [qTokens[0], qTokens[1]]
      : [qTokens[0]];
  const leadMatched = leadCandidates.some(
    (tok) =>
      cTokens.has(tok) ||
      cTokensList.some(
        (ct) => ct.length >= 4 && tok.length >= 4 && (ct.startsWith(tok) || tok.startsWith(ct))
      )
  );
  if (!leadMatched) return false;

  const allNonSizeQ = qTokens.filter((t) => !/^(?:\d+x)?\d+(?:g|kg|ml|l|ℓ|s|pk)?$/i.test(t));
  const coreNonSizeQ = allNonSizeQ.filter((t) => !OPTIONAL_DESCRIPTOR_WORDS.has(t));
  const effectiveQ = coreNonSizeQ.length >= 2 ? coreNonSizeQ : allNonSizeQ;

  let hits = 0;
  for (const t of effectiveQ) {
    if (
      cTokens.has(t) ||
      cTokensList.some(
        (ct) => ct.length >= 4 && t.length >= 4 && (ct.startsWith(t) || t.startsWith(ct))
      )
    ) {
      hits++;
    }
  }
  const ratio = effectiveQ.length ? hits / effectiveQ.length : 0;
  if (ratio < 0.55 || hits < Math.min(2, effectiveQ.length)) return false;

  return isSizeAndPackCompatible(queryName, candidateName);
}

async function queryPnp(name, store, compact = false) {
  const term = cleanSearchTerm(name, compact, store !== 'pnp');
  if (term.length < 3) return null;
  try {
    const res = await fetch(
      `https://www.pnp.co.za/pnphybris/v2/pnp-spa/products/suggestions?term=${encodeURIComponent(
        term
      )}&max=6&storeCode=WC21&fields=FULL`,
      {
        headers: {Accept: 'application/json', 'User-Agent': 'GroceryBuddyZA/1.0'},
        signal: AbortSignal.timeout(1500),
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

async function queryTakealot(name, store, compact = false) {
  const term = cleanSearchTerm(name, compact, true);
  if (term.length < 3) return null;
  try {
    const res = await fetch(
      `https://api.takealot.com/rest/v-1-11-0/searches/products,filters?qsearch=${encodeURIComponent(
        term
      )}`,
      {
        headers: {Accept: 'application/json', 'User-Agent': 'GroceryBuddyZA/1.0'},
        signal: AbortSignal.timeout(1500),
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

async function queryOpenFoodFacts(name, store, compact = false) {
  const term = cleanSearchTerm(name, compact, true);
  if (term.length < 3) return null;
  try {
    const res = await fetch(
      `https://search.openfoodfacts.org/search?q=${encodeURIComponent(term)}&page_size=6`,
      {
        headers: {Accept: 'application/json', 'User-Agent': 'GroceryBuddyZA/1.0'},
        signal: AbortSignal.timeout(1400),
      }
    );
    if (!res.ok) return null;
    const data = await res.json();
    for (const hit of data.hits || []) {
      const candidate =
        hit.image_front_url || hit.image_front_small_url || hit.image_url;
      if (
        hit.product_name &&
        candidate &&
        /^https:\/\/images\.openfoodfacts\.org\//i.test(candidate) &&
        isStrictMatch(name, hit.product_name, store)
      ) {
        return candidate;
      }
    }
  } catch {
    return null;
  }
  return null;
}

async function queryOpenBeautyFacts(name, store, compact = false) {
  const term = cleanSearchTerm(name, compact, true);
  if (term.length < 3) return null;
  try {
    const res = await fetch(
      `https://world.openbeautyfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(
        term
      )}&search_simple=1&action=process&json=1&page_size=5`,
      {
        headers: {Accept: 'application/json', 'User-Agent': 'GroceryBuddyZA/1.0'},
        signal: AbortSignal.timeout(2200),
      }
    );
    if (!res.ok) return null;
    const data = await res.json();
    for (const p of data.products || []) {
      const candidate =
        p.image_front_url || p.image_front_small_url || p.image_url;
      if (
        p.product_name &&
        candidate &&
        /^https:\/\/images\.openbeautyfacts\.org\//i.test(candidate) &&
        isStrictMatch(name, p.product_name, store)
      ) {
        return candidate;
      }
    }
  } catch {
    return null;
  }
  return null;
}

let promoFomoCooldownUntil = 0;
let promoFomoInFlight = 0;
const PROMOFOMO_MAX_CONCURRENT = 16;
const promoFomoWaiters = [];

function acquirePromoFomoSlot() {
  if (promoFomoInFlight < PROMOFOMO_MAX_CONCURRENT) {
    promoFomoInFlight++;
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    promoFomoWaiters.push(resolve);
  });
}

function releasePromoFomoSlot() {
  promoFomoInFlight = Math.max(0, promoFomoInFlight - 1);
  const next = promoFomoWaiters.shift();
  if (next) {
    promoFomoInFlight++;
    next();
  }
}

async function queryPromoFomo(name, store, compact = false) {
  if (Date.now() < promoFomoCooldownUntil) return null;
  const term = cleanSearchTerm(name, compact, true);
  if (term.length < 3) return null;

  await acquirePromoFomoSlot();
  try {
    if (Date.now() < promoFomoCooldownUntil) return null;
    const res = await fetch('https://promofomo.co.za/search', {
      method: 'POST',
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        'Content-Type': 'application/x-www-form-urlencoded',
        Referer: 'https://promofomo.co.za/',
      },
      body: `search=${encodeURIComponent(term)}`,
      signal: AbortSignal.timeout(1200),
    });
    if (res.status === 403 || res.status === 429) {
      promoFomoCooldownUntil = Date.now() + 20_000;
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
        title: m[2].replace(/\s*\(\d+\)\s*$/, '').trim(),
        img: m[3].startsWith('http')
          ? m[3].replace('/thumbs/', '/')
          : `https://promofomo.co.za${m[3].replace('/thumbs/', '/')}`,
      }));

    cards.sort((a, b) => (a.cardStore === store ? 0 : 1) - (b.cardStore === store ? 0 : 1));
    const match = cards.find((c) => isStrictMatch(name, c.title, store, c.cardStore));
    return match ? match.img : null;
  } catch {
    promoFomoCooldownUntil = Date.now() + 5 * 60_000;
    return null;
  } finally {
    releasePromoFomoSlot();
  }
}

function firstValid(tasks) {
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

async function resolveDeep(item) {
  if (/\s\+\s/.test(item.name)) return null;
  const isPrivate = isPrivateStoreBrandName(item.name);

  if (item.store === 'pnp') {
    const fastPnp = await firstValid([
      queryPnp(item.name, 'pnp', false),
      queryPnp(item.name, 'pnp', true),
      ...(isPrivate ? [] : [queryTakealot(item.name, 'pnp', false)]),
    ]);
    if (fastPnp) return fastPnp;
    return queryPromoFomo(item.name, 'pnp', true);
  }

  if (isPrivate) {
    if (item.store === 'woolworths') return null;
    return queryPromoFomo(item.name, item.store, true);
  }

  if (item.store === 'dischem' || item.store === 'clicks') {
    const fastHit = await firstValid([
      queryTakealot(item.name, item.store, false),
      queryPnp(item.name, item.store, false),
      queryOpenBeautyFacts(item.name, item.store, false),
    ]);
    if (fastHit) return fastHit;

    return firstValid([
      queryTakealot(item.name, item.store, true),
      queryPnp(item.name, item.store, true),
      queryOpenBeautyFacts(item.name, item.store, true),
      queryOpenFoodFacts(item.name, item.store, true),
      queryPromoFomo(item.name, item.store, true),
    ]);
  }

  // Tier 1: fast PnP + Takealot + OpenFoodFacts in parallel
  const fastHit = await firstValid([
    queryPnp(item.name, item.store, false),
    queryTakealot(item.name, item.store, false),
    queryOpenFoodFacts(item.name, item.store, false),
  ]);
  if (fastHit) return fastHit;

  // Tier 2: compact tokens + PromoFomo
  return firstValid([
    queryPnp(item.name, item.store, true),
    queryTakealot(item.name, item.store, true),
    queryPromoFomo(item.name, item.store, true),
  ]);
}

const SPOTLIGHT_QUERIES = [
  'boerewors', 'chicken braai', 'lamb chops', 'briquettes', 'charcoal', 'braai spice',
  'hotdog rolls', 'cold drink', 'beer', 'cider', 'wine 750ml', 'schweppes',
  'gammon', 'turkey', 'chutney', 'custard 1kg', 'chips', 'rice', 'sunflower oil',
  'toilet paper', 'bread', 'milk', 'eggs', 'baked beans',
];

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
  'shampoo', 'deodorant', 'roll-on', 'toothpaste', 'soap', 'body wash', 'lotion',
  'noodles', 'pasta', 'spaghetti', 'peanut butter', 'jam', 'honey', 'cereal',
  'formula', 'wipes', 'dog food', 'cat food', 'huski', 'whiskas', 'pedigree',
];

const STORES = ['pnp', 'checkers', 'shoprite', 'spar', 'woolworths', 'makro', 'dischem', 'clicks'];

async function main() {
  const indexRaw = await fs.readFile(path.join(ROOT, 'public/catalogue-index.json'), 'utf8');
  const indexData = JSON.parse(indexRaw);
  const items = Array.isArray(indexData.items)
    ? indexData.items
    : (indexData.rows || []).map((r) => ({
        id: `${indexData.stores[r[0]]}-${r[1]}`,
        store: indexData.stores[r[0]],
        category: indexData.categories[r[2]],
        name: r[3],
        price: r[4],
        ...(r[5]?.b ? {barcode: r[5].b} : {}),
        ...(r[5]?.e ? {eans: r[5].e} : {}),
      }));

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

  // Clean out obvious sauce-on-meat mismatches if any existed previously
  for (const [k, url] of Object.entries(exact)) {
    if (
      SEASONING_OR_SAUCE_RE.test(url) &&
      SOLID_PROTEIN_OR_BASE_RE.test(k) &&
      !SEASONING_OR_SAUCE_RE.test(k)
    ) {
      delete exact[k];
    }
  }
  for (const [bk, url] of Object.entries(brand)) {
    if (
      SEASONING_OR_SAUCE_RE.test(url) &&
      SOLID_PROTEIN_OR_BASE_RE.test(bk) &&
      !SEASONING_OR_SAUCE_RE.test(bk)
    ) {
      delete brand[bk];
    }
  }

  const missesPath = '/tmp/gbza-warm-misses.json';
  const attemptedMisses = new Set();
  try {
    const rawMisses = JSON.parse(await fs.readFile(missesPath, 'utf8'));
    if (Array.isArray(rawMisses)) {
      for (const k of rawMisses) attemptedMisses.add(k);
    }
  } catch {
    // no prior misses
  }

  // Build deeply stratified candidate queue across all 5 stores and all 21 categories
  const selected = [];
  const seenKey = new Set();

  const pushCandidate = (it) => {
    const k = `${it.store}:${it.name.toLowerCase().trim()}`;
    if (seenKey.has(k)) return;
    seenKey.add(k);
    selected.push(it);
  };

  // 1) Seasonal spotlight matches
  for (const kw of SPOTLIGHT_QUERIES) {
    items.filter((i) => i.name.toLowerCase().includes(kw)).slice(0, 14).forEach(pushCandidate);
  }

  // 2) Top cheapest overall + top items per store
  const byPriceAsc = [...items].sort((a, b) => a.price - b.price);
  byPriceAsc.slice(0, 220).forEach(pushCandidate);
  for (const store of STORES) {
    byPriceAsc.filter((i) => i.store === store).slice(0, 160).forEach(pushCandidate);
  }

  // 3) Balanced items interleaved across ALL categories and stores
  const categories = [...new Set(items.map((i) => i.category).filter(Boolean))];
  const catStoreMap = new Map();
  for (const cat of categories) {
    catStoreMap.set(
      cat,
      STORES.map((s) => byPriceAsc.filter((i) => i.category === cat && i.store === s))
    );
  }
  for (let rank = 0; rank < 28; rank++) {
    for (const cat of categories) {
      const storeLists = catStoreMap.get(cat);
      for (const list of storeLists) {
        if (list[rank]) {
          pushCandidate(list[rank]);
        }
      }
    }
  }

  // 4) Priority keyword staples
  for (const kw of PRIORITY_KEYWORDS) {
    items.filter((i) => i.name.toLowerCase().includes(kw)).slice(0, 20).forEach(pushCandidate);
  }

  // Link any matching brand hits immediately before network warming
  let brandLinked = 0;
  for (const it of items) {
    const k = `${it.store}:${it.name.toLowerCase().trim()}`;
    if (!exact[k] && !isPrivateStoreBrandName(it.name)) {
      const bk = makeBrandKey(it.name);
      if (bk && brand[bk]) {
        exact[k] = brand[bk];
        brandLinked++;
      }
    }
  }

  const MAX_WARM = 2000;
  const todo = selected
    .filter((it) => {
      const k = `${it.store}:${it.name.toLowerCase().trim()}`;
      if (exact[k] || attemptedMisses.has(k)) return false;
      if (/\s\+\s/.test(it.name)) return false;
      // Skip private-brand items for retailers without a public unblocked API
      if (
        (it.store === 'woolworths' || it.store === 'dischem' || it.store === 'clicks') &&
        isPrivateStoreBrandName(it.name)
      ) {
        return false;
      }
      return true;
    })
    .slice(0, MAX_WARM);

  console.log(
    `Selected ${selected.length} candidates (${brandLinked} pre-linked via shared brands); warming ${todo.length} new items...`
  );

  const flushManifest = async () => {
    const payload = {
      v: 1,
      updated: new Date().toISOString().slice(0, 10),
      exactCount: Object.keys(exact).length,
      brandCount: Object.keys(brand).length,
      exact,
      brand,
    };
    await fs.writeFile(outPath, JSON.stringify(payload));
    await writeSplitProductImageManifests(payload, path.join(ROOT, 'public'));
    await fs.writeFile(missesPath, JSON.stringify([...attemptedMisses]));
    return payload;
  };

  const CONCURRENCY = 40;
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
        const url = await resolveDeep(it);
        if (url) {
          exact[k] = url;
          if (bk && !brand[bk]) brand[bk] = url;
          hits++;
        } else {
          attemptedMisses.add(k);
        }
      })
    );
    const doneCount = Math.min(i + CONCURRENCY, todo.length);
    if ((i / CONCURRENCY) % 5 === 0 || doneCount === todo.length) {
      console.log(`Progress: ${doneCount}/${todo.length} (hits: ${hits})`);
      await flushManifest();
    }
  }

  // Propagate newly found national brand images across matching catalogue items
  let postLinked = 0;
  for (const it of items) {
    const k = `${it.store}:${it.name.toLowerCase().trim()}`;
    if (!exact[k] && !isPrivateStoreBrandName(it.name)) {
      const bk = makeBrandKey(it.name);
      if (bk && brand[bk]) {
        exact[k] = brand[bk];
        postLinked++;
      }
    }
  }

  const payload = await flushManifest();
  const sizeKb = Math.round((await fs.stat(outPath)).size / 1024);

  const storeStats = {};
  const catStats = {};
  for (const it of items) {
    const k = `${it.store}:${it.name.toLowerCase().trim()}`;
    const hasImg = Boolean(exact[k] || (!isPrivateStoreBrandName(it.name) && brand[makeBrandKey(it.name)]));
    storeStats[it.store] = storeStats[it.store] || {hit: 0, total: 0};
    storeStats[it.store].total++;
    if (hasImg) storeStats[it.store].hit++;

    catStats[it.category] = catStats[it.category] || {hit: 0, total: 0};
    catStats[it.category].total++;
    if (hasImg) catStats[it.category].hit++;
  }

  console.log(
    `Saved public/product-images.json (${sizeKb} KB): ${payload.exactCount} exact (+${postLinked} cross-store linked), ${payload.brandCount} shared brands.`
  );
  console.log('Store coverage:', storeStats);
  console.log('Category coverage:', catStats);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
