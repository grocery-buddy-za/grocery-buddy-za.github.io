/**
 * Pure helpers for static SEO landing page generation and verification.
 * Shared by scripts/generate-seo-pages.mjs, scripts/verify-seo-pages.mjs, and src/lib/seoPages.test.ts.
 */
import {computeUnitPrice, parsePackCount, parseSize} from '../src/lib/matcher.ts';

export const SPAR2U_NOTICE = 'SPAR2U app prices, in-store may differ';

export const DEFAULT_SITE_URL = 'https://www.grocerybuddyza.co.za';

export const LIVE_SHOPS = [
  { key: 'checkers', label: 'Checkers', color: '#007B7F', url: 'https://www.checkers.co.za' },
  { key: 'pnp', label: 'Pick n Pay', color: '#003876', url: 'https://www.pnp.co.za' },
  { key: 'shoprite', label: 'Shoprite', color: '#D9261C', url: 'https://www.shoprite.co.za' },
  { key: 'spar', label: 'SPAR', color: '#00843D', url: 'https://www.spar.co.za' },
  { key: 'woolworths', label: 'Woolworths', color: '#18181B', url: 'https://www.woolworths.co.za' },
  { key: 'makro', label: 'Makro', color: '#004B93', url: 'https://www.makro.co.za' },
  { key: 'dischem', label: 'Dis-Chem', color: '#007A33', url: 'https://www.dischem.co.za' },
  { key: 'clicks', label: 'Clicks', color: '#11468F', url: 'https://clicks.co.za' },
  { key: 'takealot', label: 'Takealot', color: '#0B79BF', url: 'https://www.takealot.com', onlineOnly: true },
];

export const SHOP_LABEL_MAP = Object.fromEntries(LIVE_SHOPS.map((s) => [s.key, s.label]));

export const CATEGORY_LABELS = {
  produce: 'Fresh Fruit & Vegetables',
  pantry: 'Food Cupboard',
  snacks: 'Chocolates, Chips & Snacks',
  meat: 'Meat, Poultry & Seafood',
  deli: 'Deli & Party',
  bakery: 'Bakery',
  dairy: 'Milk, Dairy & Eggs',
  frozen: 'Frozen Food',
  drinks: 'Beverages',
  hot: 'Coffee, Tea & Hot Drinks',
  liquor: 'Liquor Store',
  baby: 'Baby',
  health: 'Health & Wellness',
  personal: 'Personal Care & Beauty',
  household: 'Household & Cleaning',
  pet: 'Pet Care',
  appliances: 'Appliances & Kitchenware',
  devices: 'Tech, Audio & Office',
  outdoor: 'Outdoor, Braai & DIY',
  toys: 'Toys & Games',
  other: 'Everyday Essentials',
};

export const GENERIC_TITLE_WORDS = new Set([
  'smart', 'nestl', 'nestle', 'bake', 'baked', 'supreme', 'original', 'classic', 'regular',
  'fresh', 'frozen', 'instant', 'pure', 'natural', 'value', 'size', 'pack', 'bulk', 'mini',
  'large', 'small', 'medium', 'extra', 'super', 'ultra', 'mega', 'multi', 'total', 'daily',
  'best', 'good', 'easy', 'fast', 'real', 'rich', 'soft', 'mild', 'sweet', 'white', 'black',
  'blue', 'green', 'pink', 'gold', 'silver', 'dark', 'light', 'clear', 'whole', 'plus',
  'zero', 'lite', 'lean', 'organic', 'premium', 'quality', 'choice', 'select', 'grade',
  'brand', 'housebrand', 'special', 'deal', 'deals', 'offer', 'price', 'prices', 'sale',
  'save', 'assorted', 'selected', 'flavour', 'flavoured', 'flavor', 'flavored', 'style',
  'home', 'care', 'skin', 'body', 'face', 'hair', 'hand', 'wash', 'baby', 'kids', 'mens',
  'women', 'woman', 'adult', 'family', 'combo', 'bundle', 'hamper', 'twin', 'single',
  'double', 'triple', 'bottle', 'jar', 'tub', 'box', 'bag', 'tin', 'can', 'pouch', 'sachet',
  'refill', 'roll', 'rolls', 'liquid', 'solid', 'powder', 'foam', 'cream', 'spray',
]);

export const LEGAL_SITEMAP_PAGES = [
  { path: '/privacy.html', changefreq: 'monthly', priority: '0.4' },
  { path: '/terms.html', changefreq: 'monthly', priority: '0.4' },
  { path: '/legal.html', changefreq: 'monthly', priority: '0.4' },
  { path: '/delete-account.html', changefreq: 'monthly', priority: '0.3' },
];

/**
 * Convert any label/query into a clean URL slug.
 * e.g. "Coca-Cola 2L" -> "coca-cola-2l", "2.5kg white sugar" -> "2-5kg-white-sugar"
 */
export function toSeoSlug(raw) {
  return String(raw ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function escapeJsonForScript(obj) {
  return JSON.stringify(obj)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026');
}

export function formatZar(value) {
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) return '—';
  return `R${num.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')}`;
}

/**
 * Returns the Johannesburg ISO date string (YYYY-MM-DD) for a given Date.
 * Uses Africa/Johannesburg timezone (UTC+2, no DST).
 */
export function getJhbIsoDate(date = new Date()) {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Africa/Johannesburg',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(date);
    const y = parts.find((p) => p.type === 'year')?.value;
    const m = parts.find((p) => p.type === 'month')?.value;
    const d = parts.find((p) => p.type === 'day')?.value;
    if (y && m && d) return `${y}-${m}-${d}`;
  } catch {
    // fallback below (SAST is permanently UTC+2)
  }
  return new Date(date.getTime() + 2 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function normalizeIsoDate(raw) {
  const s = String(raw || '').trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : '';
}

/**
 * Formats an ISO date (YYYY-MM-DD) for visible display on SEO pages as "25 Dec 2026".
 * Leaves non-ISO values unchanged.
 */
export function formatSeoDisplayDate(iso) {
  const s = String(iso || '').trim();
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return s;
  const monthIdx = Number(m[2]) - 1;
  const day = Number(m[3]);
  if (monthIdx < 0 || monthIdx > 11 || day < 1 || day > 31) return s;
  return `${day} ${SHORT_MONTHS[monthIdx]} ${m[1]}`;
}

/**
 * Returns the effective validUntil date (item's own validUntil first, then shop's).
 */
export function getEffectiveValidUntil(item, shopMetaMap) {
  return (
    normalizeIsoDate(item?.validUntil) ||
    normalizeIsoDate(shopMetaMap?.[item?.store]?.validUntil) ||
    ''
  );
}

/**
 * Determines whether a catalogue item is in-date as of todayIso.
 * Excludes items whose effective validUntil is strictly before todayIso,
 * items whose validFrom is strictly after todayIso, and zero/negative/non-finite prices.
 */
export function isItemInDate(item, shopMetaMap, todayIso) {
  if (!item || typeof item.price !== 'number' || !Number.isFinite(item.price) || item.price <= 0) {
    return false;
  }
  const effectiveFrom = normalizeIsoDate(item.validFrom);
  if (effectiveFrom && effectiveFrom > todayIso) {
    return false;
  }
  const effectiveUntil = getEffectiveValidUntil(item, shopMetaMap);
  if (effectiveUntil && effectiveUntil < todayIso) {
    return false;
  }
  return true;
}

/**
 * Computes effective single-unit price when a product has a multi-buy bundle.
 */
export function getEffectivePrice(item) {
  const mb = item?.multiBuy;
  if (mb && Number.isFinite(mb.singlePrice) && mb.singlePrice > 0) {
    return mb.singlePrice;
  }
  return item.price;
}

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function normalizeForWordMatch(raw) {
  return String(raw ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

/**
 * Whole-word (or whole-phrase) matcher. Never matches substrings inside longer words.
 * Hyphens and punctuation act as word boundaries, except inside hyphenated phrases like "coca-cola".
 */
export function hasWholeWord(text, phrase) {
  const normText = normalizeForWordMatch(text);
  const normPhrase = normalizeForWordMatch(phrase).trim();
  if (!normPhrase) return false;
  const pattern = normPhrase
    .split(/[\s-]+/)
    .filter(Boolean)
    .map(escapeRegExp)
    .join('[\\s-]+');
  if (!pattern) return false;
  const re = new RegExp(`(?:^|[^a-z0-9])${pattern}(?:$|[^a-z0-9])`);
  return re.test(normText);
}

/**
 * Parses an explicit item/pack count from a product name using matcher.ts logic
 * (ignoring "N Ply" and "Size N", supporting "N Pack", "Pack of N", "N's", "Ns").
 */
export function parseItemCount(name) {
  const text = String(name || '');
  const parsedSize = parseSize(text);
  if (parsedSize?.packCount && parsedSize.packCount > 1) {
    return parsedSize.packCount;
  }
  return parsePackCount(text);
}

/**
 * Returns normalized unit price info using computeUnitPrice from src/lib/matcher.ts
 * so the app and SEO pages show identical unit prices.
 * Weight -> per 100g, Volume -> per 100ml, Count -> per item.
 */
export function computeUnitPriceInfo(name, price) {
  const p = Number(price);
  if (!Number.isFinite(p) || p <= 0) return null;

  const text = String(name || '');
  const size = parseSize(text);
  const packCount = size ? null : parsePackCount(text);
  if (!size && !(packCount && packCount > 1)) {
    return null;
  }

  const info = computeUnitPrice(text, p, p, size, null, packCount);
  if (!info) return null;

  if (info.unitKind === 'volume' && size && size.base > 0) {
    return {
      kind: 'volume',
      sortValue: info.unitCost,
      unitLabel: info.display,
      displayLabel:
        size.base >= 1000
          ? `R${(p / (size.base / 1000)).toFixed(2)} / L`
          : info.display,
    };
  }
  if (info.unitKind === 'mass' && size && size.base > 0) {
    return {
      kind: 'weight',
      sortValue: info.unitCost,
      unitLabel: info.display,
      displayLabel:
        size.base >= 1000
          ? `R${(p / (size.base / 1000)).toFixed(2)} / kg`
          : info.display,
    };
  }
  return {
    kind: 'count',
    sortValue: info.unitCost,
    unitLabel: info.display,
    displayLabel: info.display,
  };
}

/**
 * Extracts a human-readable unit price string from a product name and price.
 * Never invents sizes; returns '—' when no unit size is present.
 */
export function computeUnitPriceLabel(name, price, {normalized = false} = {}) {
  const info = computeUnitPriceInfo(name, price);
  if (!info) return '—';
  return normalized ? info.unitLabel : info.displayLabel;
}

/**
 * Returns true if the staple spec targets a single fixed size or pack count.
 */
export function isFixedSizeSpec(spec) {
  return Boolean(
    spec &&
      ((typeof spec.sizeGrams === 'number' && spec.sizeGrams > 0) ||
        (typeof spec.sizeMl === 'number' && spec.sizeMl > 0) ||
        (typeof spec.count === 'number' && spec.count > 0))
  );
}

/**
 * Strictly checks whether a product matches a curated staple spec:
 * 1) category filter (when provided)
 * 2) whole-word mustHaveWords (all required)
 * 3) whole-word mustNotHaveWords (none allowed)
 * 4) exact parsed size (via parseSize from src/lib/matcher.ts) and/or count with no pack-class mixing
 */
export function itemMatchesStapleSpec(item, spec) {
  if (!item || !spec || typeof item.name !== 'string') return false;

  if (Array.isArray(spec.categories) && spec.categories.length > 0) {
    if (!spec.categories.includes(item.category)) return false;
  }

  const mustHave = Array.isArray(spec.mustHaveWords) ? spec.mustHaveWords : [];
  if (mustHave.length === 0) return false;
  for (const word of mustHave) {
    if (!hasWholeWord(item.name, word)) return false;
  }

  const mustNotHave = Array.isArray(spec.mustNotHaveWords) ? spec.mustNotHaveWords : [];
  for (const word of mustNotHave) {
    if (hasWholeWord(item.name, word)) return false;
  }

  const hasGrams = typeof spec.sizeGrams === 'number' && spec.sizeGrams > 0;
  const hasMl = typeof spec.sizeMl === 'number' && spec.sizeMl > 0;
  const hasCount = typeof spec.count === 'number' && spec.count > 0;

  if (hasGrams || hasMl) {
    const parsed = parseSize(item.name);
    if (!parsed) return false;
    if (hasGrams && parsed.vol) return false;
    if (hasMl && !parsed.vol) return false;
    const expectedBase = hasGrams ? spec.sizeGrams : spec.sizeMl;
    if (Math.abs(parsed.base - expectedBase) > 0.5) return false;

    // Never mix pack-size classes on a fixed-size page:
    // If count is specified (e.g. 6 x 1L -> sizeMl: 6000, count: 6), packCount must match.
    // Otherwise reject multi-packs (e.g. 2 x 1kg must not appear on a single 2kg page).
    if (hasCount) {
      if ((parsed.packCount || 1) !== spec.count) return false;
    } else if (parsed.packCount && parsed.packCount > 1) {
      return false;
    }
  } else if (hasCount) {
    const parsedSize = parseSize(item.name);
    if (parsedSize) return false;
    const itemCount = parseItemCount(item.name);
    if (itemCount !== spec.count) return false;
  }

  return true;
}

/**
 * Checks whether a single product matches a curated spec and returns the violation reason (or null if valid).
 */
export function getStapleSpecViolation(item, spec) {
  if (!item || typeof item.name !== 'string') return 'missing product name';
  if (Array.isArray(spec.categories) && spec.categories.length > 0 && item.category) {
    if (!spec.categories.includes(item.category)) {
      return `category "${item.category}" not in [${spec.categories.join(', ')}]`;
    }
  }
  const mustHave = Array.isArray(spec.mustHaveWords) ? spec.mustHaveWords : [];
  for (const word of mustHave) {
    if (!hasWholeWord(item.name, word)) {
      return `missing required word "${word}"`;
    }
  }
  const mustNotHave = Array.isArray(spec.mustNotHaveWords) ? spec.mustNotHaveWords : [];
  for (const word of mustNotHave) {
    if (hasWholeWord(item.name, word)) {
      return `contains excluded word "${word}"`;
    }
  }
  const hasGrams = typeof spec.sizeGrams === 'number' && spec.sizeGrams > 0;
  const hasMl = typeof spec.sizeMl === 'number' && spec.sizeMl > 0;
  const hasCount = typeof spec.count === 'number' && spec.count > 0;
  if (hasGrams || hasMl) {
    const parsed = parseSize(item.name);
    if (!parsed) return 'missing parseable size';
    if (hasGrams && parsed.vol) return 'volume item on weight page';
    if (hasMl && !parsed.vol) return 'weight item on volume page';
    const expectedBase = hasGrams ? spec.sizeGrams : spec.sizeMl;
    if (Math.abs(parsed.base - expectedBase) > 0.5) {
      return `size mismatch: parsed ${parsed.base}${parsed.vol ? 'ml' : 'g'}, expected ${expectedBase}${hasMl ? 'ml' : 'g'}`;
    }
    if (hasCount) {
      if ((parsed.packCount || 1) !== spec.count) {
        return `pack count mismatch: got ${parsed.packCount || 1}, expected ${spec.count}`;
      }
    } else if (parsed.packCount && parsed.packCount > 1) {
      return `multi-pack (${parsed.packCount}x) mixed onto single-unit fixed-size page`;
    }
  } else if (hasCount) {
    if (parseSize(item.name)) return 'weight/volume item on count page';
    const itemCount = parseItemCount(item.name);
    if (itemCount !== spec.count) {
      return `count mismatch: got ${itemCount ?? 'none'}, expected ${spec.count}`;
    }
  }
  return null;
}

/**
 * Matches and ranks items strictly against a curated staple spec.
 * - Fixed-size pages rank by shelf (effective) price among that exact size only.
 * - Variable-size pages rank by normalized unit price (per 100g, per 100ml, per item) within the dominant unit kind.
 */
export function pickStapleMatches(items, spec, {limit = 10, minMatches = 3, minShops = 2} = {}) {
  const fixedSize = isFixedSizeSpec(spec);
  const rawMatches = [];
  for (const item of items) {
    if (itemMatchesStapleSpec(item, spec)) {
      rawMatches.push(item);
    }
  }

  let ranked = rawMatches;
  let dominantUnitKind = null;

  if (fixedSize) {
    ranked.sort((a, b) => getEffectivePrice(a) - getEffectivePrice(b) || a.name.localeCompare(b.name));
  } else {
    const withUnit = [];
    const kindCounts = new Map();
    for (const item of rawMatches) {
      const info = computeUnitPriceInfo(item.name, getEffectivePrice(item));
      if (!info) continue;
      withUnit.push({item, info});
      kindCounts.set(info.kind, (kindCounts.get(info.kind) || 0) + 1);
    }
    if (kindCounts.size > 0) {
      dominantUnitKind = [...kindCounts.entries()].sort((a, b) => b[1] - a[1])[0][0];
      const sameKind = withUnit.filter((x) => x.info.kind === dominantUnitKind);
      sameKind.sort(
        (a, b) => a.info.sortValue - b.info.sortValue || getEffectivePrice(a.item) - getEffectivePrice(b.item) || a.item.name.localeCompare(b.item.name)
      );
      ranked = sameKind.map((x) => x.item);
    } else {
      ranked.sort((a, b) => getEffectivePrice(a) - getEffectivePrice(b) || a.name.localeCompare(b.name));
    }
  }

  const shops = new Set(ranked.map((item) => item.store));
  const matches = ranked.slice(0, limit);
  const okCount = ranked.length >= minMatches;
  const okShops = shops.size >= minShops;

  return {
    matches,
    totalMatched: ranked.length,
    distinctShops: shops.size,
    fixedSize,
    unitPriceFirst: !fixedSize && dominantUnitKind !== null,
    dominantUnitKind,
    qualified: okCount && okShops,
    skipReason: !okCount
      ? `Only ${ranked.length} matching in-date items (need at least ${minMatches})`
      : !okShops
        ? `Only ${shops.size} shop (need at least ${minShops})`
        : null,
  };
}

/**
 * Normalizes a staple query into matching tokens.
 * Keeps decimal sizes like "2.5kg" and "2l" intact.
 */
export function tokenizeSearchQuery(query) {
  const clean = normalizeForWordMatch(query)
    .replace(/[^a-z0-9.\-\s]/g, ' ')
    .trim();
  if (!clean) return [];
  return clean.split(/\s+/).filter(Boolean);
}

/**
 * Matches a single product name against a list of query tokens using whole-word
 * matching and parsed size equality (never substring size matching).
 */
export function productMatchesTokens(nameOrLower, _compactIgnored, tokens) {
  if (!Array.isArray(tokens) || tokens.length === 0) return false;
  const text = String(nameOrLower || '');
  const parsedItemSize = parseSize(text);

  for (const tk of tokens) {
    const sizeMatch = tk.match(/^(\d+(?:\.\d+)?)(kg|g|l|ml)$/);
    if (sizeMatch) {
      const wantedSize = parseSize(tk);
      if (!wantedSize || !parsedItemSize) return false;
      if (wantedSize.vol !== parsedItemSize.vol) return false;
      if (Math.abs(parsedItemSize.base - wantedSize.base) > 0.5) return false;
    } else if (!hasWholeWord(text, tk)) {
      return false;
    }
  }
  return true;
}

/**
 * Filters and sorts matches for a free-text query, returning the top N cheapest in-date items.
 * Uses whole-word matching and parsed size equality.
 */
export function pickCheapestMatches(items, query, { limit = 10 } = {}) {
  const tokens = tokenizeSearchQuery(query);
  if (tokens.length === 0) return [];
  const matches = [];
  for (const item of items) {
    if (productMatchesTokens(item.name || item._lowerName || '', '', tokens)) {
      matches.push(item);
    }
  }
  matches.sort((a, b) => getEffectivePrice(a) - getEffectivePrice(b) || a.name.localeCompare(b.name));
  return matches.slice(0, limit);
}

/**
 * Returns true if a title core is just a single generic word (e.g. "Smart", "Bake", "Supreme").
 */
export function isSingleGenericWordTitle(title) {
  const cleaned = String(title || '')
    .replace(/^cheapest\s+/i, '')
    .replace(/\s+in\s+(?:south africa|sa)\b.*$/i, '')
    .replace(/\s*\|.*$/, '')
    .trim();
  const words = normalizeForWordMatch(cleaned)
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
  if (words.length !== 1) return false;
  const word = words[0];
  return GENERIC_TITLE_WORDS.has(word) || word.length < 3;
}

/**
 * Filters a pool strictly by the minimum results threshold for generating a page.
 */
export function meetsMinResults(items, minResults = 3) {
  return Array.isArray(items) && items.length >= minResults;
}

/**
 * Returns a SPAR notice string if any item or shop matches 'spar', else ''.
 * @param {{ shopKey?: string | null, items?: Array<{ store?: string }> }} [opts]
 */
export function getStoreNoticeForPage({ shopKey = null, items = [] } = {}) {
  if (shopKey === 'spar') return SPAR2U_NOTICE;
  if (Array.isArray(items) && items.some((it) => it.store === 'spar')) {
    return SPAR2U_NOTICE;
  }
  return '';
}

/**
 * Truncates text cleanly to a max length on a word boundary.
 */
export function truncateMeta(text, maxLen = 158) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  const sliced = clean.slice(0, maxLen - 1);
  const lastSpace = sliced.lastIndexOf(' ');
  return `${(lastSpace > 80 ? sliced.slice(0, lastSpace) : sliced).trim()}…`;
}

/**
 * Renders a compact, accessible, self-contained static HTML SEO landing page (< 60 KB).
 */
export function renderSeoPageHtml({
  siteUrl,
  canonicalPath,
  title,
  description,
  h1,
  intro,
  ctaHref,
  ctaLabel,
  catalogueDate,
  todayIso = getJhbIsoDate(),
  shopNotice,
  items,
  shopMetaMap,
  relatedLinks,
  breadcrumbs,
  unitPriceFirst = false,
  noindex = false,
  showFromPrice = false,
}) {
  const canonicalUrl = `${siteUrl.replace(/\/+$/, '')}${canonicalPath}`;
  const safeTitle = escapeHtml(title);
  const safeDesc = escapeHtml(truncateMeta(description, 158));
  const safeH1 = escapeHtml(h1);
  const safeIntro = escapeHtml(intro);
  const safeCtaHref = escapeHtml(ctaHref);
  const safeCtaLabel = escapeHtml(ctaLabel);
  const safeDate = escapeHtml(formatSeoDisplayDate(catalogueDate));
  const robotsTag = noindex ? '\n  <meta name="robots" content="noindex,follow" />' : '';
  const activeToday = normalizeIsoDate(todayIso) || getJhbIsoDate();

  // Remove ended offers from structured data at build time using SAST todayIso
  const schemaItems = items.filter((item) => isItemInDate(item, shopMetaMap, activeToday));
  const lowestItem = items.length > 0 ? items[0] : null;
  const hasFromInTitle = /From R\d/i.test(String(title || ''));
  const lowestPriceNum = lowestItem ? getEffectivePrice(lowestItem) : null;
  const fromBadgeHtml =
    (showFromPrice || hasFromInTitle) && lowestPriceNum !== null
      ? ` <span class="from-price" data-from-price>— From ${escapeHtml(formatZar(lowestPriceNum))}</span>`
      : '';

  const itemListSchema = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: h1,
    description: truncateMeta(description, 158),
    url: canonicalUrl,
    numberOfItems: schemaItems.length,
    itemListElement: schemaItems.map((item, idx) => {
      const price = getEffectivePrice(item);
      const until = getEffectiveValidUntil(item, shopMetaMap);
      const offer = {
        '@type': 'Offer',
        price: price.toFixed(2),
        priceCurrency: 'ZAR',
        seller: {
          '@type': 'Organization',
          name: SHOP_LABEL_MAP[item.store] || item.store,
        },
        ...(until ? { priceValidUntil: until } : {}),
      };
      return {
        '@type': 'ListItem',
        position: idx + 1,
        item: {
          '@type': 'Product',
          name: item.name,
          offers: offer,
        },
      };
    }),
  };

  const rowsHtml = items
    .map((item) => {
      const effPrice = getEffectivePrice(item);
      const shopLabel = SHOP_LABEL_MAP[item.store] || item.store;
      const unitPrice = computeUnitPriceLabel(item.name, effPrice, {normalized: unitPriceFirst});
      const untilIso = getEffectiveValidUntil(item, shopMetaMap);
      const untilDisplay = untilIso ? formatSeoDisplayDate(untilIso) : 'Check store';
      const dealNote = item.store === 'spar' ? ' *' : '';
      const rowAttrs = `data-price="${escapeHtml(effPrice.toFixed(2))}"${untilIso ? ` data-valid-until="${escapeHtml(untilIso)}"` : ''}`;
      if (unitPriceFirst) {
        return `<tr ${rowAttrs}>
  <td class="col-price">${escapeHtml(unitPrice)}</td>
  <td class="col-name">${escapeHtml(item.name)}</td>
  <td>${escapeHtml(shopLabel)}${dealNote}</td>
  <td class="col-num">${escapeHtml(formatZar(effPrice))}</td>
  <td>${escapeHtml(untilDisplay)}</td>
  <td>Prices checked on ${safeDate}</td>
</tr>`;
      }
      return `<tr ${rowAttrs}>
  <td class="col-name">${escapeHtml(item.name)}</td>
  <td>${escapeHtml(shopLabel)}${dealNote}</td>
  <td class="col-price">${escapeHtml(formatZar(effPrice))}</td>
  <td>${escapeHtml(unitPrice)}</td>
  <td>${escapeHtml(untilDisplay)}</td>
  <td>Prices checked on ${safeDate}</td>
</tr>`;
    })
    .join('\n');

  const headerHtml = unitPriceFirst
    ? `<tr>
            <th>Unit price</th>
            <th>Product</th>
            <th>Shop</th>
            <th>Price</th>
            <th>Deal ends</th>
            <th>Snapshot</th>
          </tr>`
    : `<tr>
            <th>Product</th>
            <th>Shop</th>
            <th>Price</th>
            <th>Unit price</th>
            <th>Deal ends</th>
            <th>Snapshot</th>
          </tr>`;

  const relatedHtml = relatedLinks.length
    ? `<nav class="related" aria-label="Related price comparisons">
  <h2>Related comparisons</h2>
  <ul>
    ${relatedLinks
      .slice(0, 12)
      .map((l) => `<li><a href="${escapeHtml(l.href)}">${escapeHtml(l.label)}</a></li>`)
      .join('\n    ')}
  </ul>
</nav>`
    : '';

  const breadcrumbHtml = breadcrumbs.length
    ? `<nav class="crumbs" aria-label="Breadcrumb">${breadcrumbs
        .map((b, idx) =>
          idx < breadcrumbs.length - 1
            ? `<a href="${escapeHtml(b.href)}">${escapeHtml(b.label)}</a> <span aria-hidden="true">/</span> `
            : `<span>${escapeHtml(b.label)}</span>`
        )
        .join('')}</nav>`
    : '';

  const noticeHtml = shopNotice
    ? `<p class="notice" role="note">${escapeHtml(shopNotice)}</p>`
    : '';

  return `<!doctype html>
<html lang="en-ZA">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle}</title>
  <meta name="description" content="${safeDesc}" />${robotsTag}
  <link rel="canonical" href="${escapeHtml(canonicalUrl)}" />
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="Grocery Buddy ZA" />
  <meta property="og:title" content="${safeTitle}" />
  <meta property="og:description" content="${safeDesc}" />
  <meta property="og:url" content="${escapeHtml(canonicalUrl)}" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${safeTitle}" />
  <meta name="twitter:description" content="${safeDesc}" />
  <script type="application/ld+json">${escapeJsonForScript(itemListSchema)}</script>
  <style>
    :root{--bg:#f8f9fa;--card:#ffffff;--ink:#111827;--muted:#4b5563;--line:#e5e7eb;--brand:#a10035;--brand-hover:#82002b;--soft:#fdf2f5}
    *{box-sizing:border-box}
    body{margin:0;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:var(--bg);color:var(--ink);line-height:1.5}
    .wrap{max-width:960px;margin:0 auto;padding:16px}
    header{background:var(--card);border-bottom:1px solid var(--line);padding:12px 16px}
    .brand{display:inline-flex;align-items:center;gap:8px;text-decoration:none;color:var(--ink);font-weight:800;font-size:18px}
    .crumbs{font-size:13px;color:var(--muted);margin:12px 0}
    .crumbs a{color:var(--muted);text-decoration:none}
    .crumbs a:hover{color:var(--brand)}
    .hero{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:20px;margin-bottom:16px}
    h1{font-size:clamp(24px,4vw,34px);line-height:1.2;margin:0 0 8px}
    .intro{margin:0 0 16px;color:var(--muted);font-size:15px}
    .cta{display:inline-block;background:var(--brand);color:#fff;text-decoration:none;font-weight:700;padding:12px 20px;border-radius:12px;font-size:15px}
    .cta:hover{background:var(--brand-hover)}
    .notice{margin:12px 0 0;padding:10px 12px;background:var(--soft);color:var(--brand);border-radius:10px;font-size:13px;font-weight:600}
    .from-price{white-space:nowrap}
    .empty-specials{margin:12px 0;padding:16px;border-radius:12px;background:var(--soft);color:var(--brand);font-weight:700;text-align:center}
    .card{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:16px;margin-bottom:16px;overflow-x:auto}
    h2{font-size:18px;margin:0 0 12px}
    table{width:100%;border-collapse:collapse;font-size:14px;min-width:600px}
    th,td{text-align:left;padding:10px 8px;border-bottom:1px solid var(--line);vertical-align:top}
    th{font-size:12px;text-transform:uppercase;letter-spacing:.03em;color:var(--muted)}
    .col-name{font-weight:600}
    .col-price{font-weight:800;white-space:nowrap;font-variant-numeric:tabular-nums}
    .col-num{white-space:nowrap;font-variant-numeric:tabular-nums}
    .related ul{list-style:none;padding:0;margin:0;display:flex;flex-wrap:wrap;gap:8px}
    .related a{display:inline-block;padding:8px 12px;background:var(--card);border:1px solid var(--line);border-radius:10px;text-decoration:none;color:var(--ink);font-size:13px;font-weight:600}
    .related a:hover{border-color:var(--brand);color:var(--brand)}
    footer{font-size:12px;color:var(--muted);padding:16px 0 32px;display:flex;flex-wrap:wrap;gap:12px;justify-content:space-between}
    footer a{color:var(--muted)}
  </style>
</head>
<body>
  <header>
    <div class="wrap" style="padding:0;display:flex;align-items:center;justify-content:space-between;gap:12px">
      <a class="brand" href="/">Grocery Buddy ZA</a>
      <a class="cta" style="padding:8px 14px;font-size:13px" href="/?view=buddy">Compare a full list</a>
    </div>
  </header>
  <main class="wrap">
    ${breadcrumbHtml}
    <section class="hero">
      <h1>${safeH1}${fromBadgeHtml}</h1>
      <p class="intro">${safeIntro}</p>
      <a class="cta" href="${safeCtaHref}">${safeCtaLabel}</a>
      ${noticeHtml}
    </section>
    <section class="card">
      <h2 data-match-heading${unitPriceFirst ? ' data-unit-price-first="1"' : ''}>Top ${items.length} cheapest in-date matches${unitPriceFirst ? ' (ranked by unit price)' : ''}</h2>
      <p class="empty-specials" data-empty-specials role="status" hidden>New specials coming</p>
      <table data-price-table>
        <thead>
          ${headerHtml}
        </thead>
        <tbody>
          ${rowsHtml}
        </tbody>
      </table>
      <p style="font-size:12px;color:var(--muted);margin:12px 0 0">Prices checked on ${safeDate}. Availability and prices vary by store and province.${shopNotice ? ` * ${escapeHtml(shopNotice)}.` : ''}</p>
    </section>
    ${relatedHtml}
    <footer>
      <span>Grocery Buddy ZA · Independent SA grocery price comparison</span>
      <span>
        <a href="/privacy.html">Privacy</a> ·
        <a href="/terms.html">Terms</a> ·
        <a href="/legal.html">Disclaimers</a>
      </span>
    </footer>
  </main>
  <script>(function(){function s(){try{var p=new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Johannesburg',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());var y=p.find(function(x){return x.type==='year'});var m=p.find(function(x){return x.type==='month'});var d=p.find(function(x){return x.type==='day'});if(y&&m&&d)return y.value+'-'+m.value+'-'+d.value}catch(e){}return new Date(Date.now()+7200000).toISOString().slice(0,10)}function f(n){return 'R'+n.toFixed(2).replace(/\\B(?=(\\d{3})+(?!\\d))/g,' ')}var t=s(),rows=document.querySelectorAll('tbody tr'),live=[],min=Infinity;for(var i=0;i<rows.length;i++){var r=rows[i],u=(r.getAttribute('data-valid-until')||'').trim();if(/^\\d{4}-\\d{2}-\\d{2}$/.test(u)&&u<t){r.hidden=true;r.style.display='none';continue}live.push(r);var pr=parseFloat(r.getAttribute('data-price')||'');if(isFinite(pr)&&pr>0&&pr<min)min=pr}var h=document.querySelector('[data-match-heading]'),tbl=document.querySelector('[data-price-table]'),emp=document.querySelector('[data-empty-specials]'),fp=document.querySelectorAll('[data-from-price]');if(live.length===0){if(tbl)tbl.hidden=true;if(emp)emp.hidden=false;if(h)h.textContent='New specials coming';for(var j=0;j<fp.length;j++){fp[j].textContent='';fp[j].hidden=true}if(document.title)document.title=document.title.replace(/\\s*[\\u2014-]\\s*From\\s+R[\\d\\s.,]+/i,'')}else{var suf=h&&h.getAttribute('data-unit-price-first')==='1'?' (ranked by unit price)':'';if(h)h.textContent='Top '+live.length+' cheapest in-date matches'+suf;if(isFinite(min)){var txt=f(min);for(var k=0;k<fp.length;k++){fp[k].textContent=' \\u2014 From '+txt;fp[k].hidden=false}if(document.title)document.title=document.title.replace(/From\\s+R[\\d\\s.,]+/i,'From '+txt)}}})();</script>
</body>
</html>
`;
}

/**
 * Generates sitemap.xml XML text from a list of URL entries.
 */
export function buildSitemapXml(entries) {
  const rows = entries
    .map((e) => {
      const lastmod = e.lastmod ? `\n    <lastmod>${escapeHtml(e.lastmod)}</lastmod>` : '';
      const changefreq = e.changefreq ? `\n    <changefreq>${escapeHtml(e.changefreq)}</changefreq>` : '';
      const priority = e.priority ? `\n    <priority>${escapeHtml(e.priority)}</priority>` : '';
      return `  <url>\n    <loc>${escapeHtml(e.loc)}</loc>${lastmod}${changefreq}${priority}\n  </url>`;
    })
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${rows}\n</urlset>\n`;
}

/**
 * Extracts string entries from COMMON_SA_SUGGESTIONS in src/lib/saSuggestions.ts.
 */
export function extractSaSuggestionsFromSource(tsSource) {
  const match = String(tsSource || '').match(/COMMON_SA_SUGGESTIONS[^=]*=\s*\[([\s\S]*?)\];/);
  if (!match) return [];
  const entries = [];
  const strRe = /'([^']+)'|"([^"]+)"/g;
  let m;
  while ((m = strRe.exec(match[1])) !== null) {
    const val = (m[1] || m[2] || '').trim();
    if (val) entries.push(val);
  }
  return entries;
}
