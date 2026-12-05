import type {
  CatalogueMeta,
  CategoryKey,
  IndexedProduct,
  LoyaltyCardKey,
  ShopKey,
} from '../types/grocery';

export type TillSlipStoreId = 'checkers' | 'pnp' | 'shoprite';

export const TILL_SLIP_STORES: readonly TillSlipStoreId[] = [
  'checkers',
  'pnp',
  'shoprite',
];

export const TILL_SLIP_STORE_LABELS: Record<TillSlipStoreId, string> = {
  checkers: 'Checkers',
  pnp: 'Pick n Pay',
  shoprite: 'Shoprite',
};

/**
 * Expected data contract for each special offer evaluated for the till slip.
 */
export interface TillSlipOffer {
  id: string;
  name: string;
  size: string;
  store: TillSlipStoreId;
  price: number;
  wasPrice?: number | null;
  validFrom: string;
  validTo: string;
  inStock: boolean;
  category?: CategoryKey;
  unitPricePer100?: number | null;
  isAgeRestricted?: boolean;
}

export type TillSlipStampMode = 'cheapest' | 'same_price' | 'single_store';

export interface TillSlipStoreRow {
  store: TillSlipStoreId;
  storeLabel: string;
  productId: string;
  price: number;
  wasPrice: number | null;
  isCheapest: boolean;
  isTiedCheapest: boolean;
}

export interface TillSlipSelection {
  canonicalKey: string;
  displayName: string;
  shortHeadlineName: string;
  sizeLabel: string;
  category: CategoryKey;
  rows: TillSlipStoreRow[];
  savingsRand: number;
  savingsPct: number;
  stampMode: TillSlipStampMode;
  validFrom: string | null;
  validTo: string | null;
  validUntilFormatted: string | null;
  headline: string;
  screenReaderSummary: string;
  matchedUserPreference: boolean;
  isPlaceholder: false;
}

export interface TillSlipPreferences {
  favorites?: string[];
  lastViewedCategory?: CategoryKey | null;
}

export interface SelectTillSlipOptions {
  today?: string; // ISO YYYY-MM-DD
  preferences?: TillSlipPreferences;
  rotationOffset?: number;
  allowSingleStoreFallback?: boolean;
}

export interface ParsedSlipSize {
  signature: string;
  label: string;
  kind: 'mass' | 'vol' | 'count';
  packCount: number;
  totalBase: number;
}

const MAX_PLAUSIBLE_DISCOUNT_RATIO = 0.6;

const PACKAGING_FILLER_WORDS = new Set([
  'carton',
  'brick',
  'pack',
  'tub',
  'jar',
  'bottle',
  'can',
  'tin',
  'bag',
  'box',
  'sachet',
  'pouch',
  'sleeve',
  'value',
  'process',
  'processed',
  'ultra',
  'uht',
  'in',
  'with',
  'and',
  'the',
  'of',
  'for',
  'flavoured',
  'flavour',
  'quality',
  'original',
]);

const ALCOHOL_TOBACCO_RE =
  /\b(beer|lager|cider|wine|whisky|whiskey|vodka|gin|brandy|rum|tequila|liqueur|champagne|prosecco|savanna|hunters|castle|carling|heineken|stella|amstel|corona|klipdrift|richelieu|olof|smirnoff|gordon'?s|tanqueray|jameson|johnnie|jack\s*daniel|hennessy|jagermeister|amarula|baileys|nedbank|four\s*cousins|robertson\s*winery|tassenberg|cigar|cigarette|tobacco|vape|e-?cig|iqos|snuff|rizla|marlboro|peter\s*stuyvesant|dunhill|rothmans|camel|kent|benson|pall\s*mall)\b/i;

const NON_ALCOHOL_GUARD_RE =
  /\b(0\.0%|0%|non[- ]?alcoholic|alcohol[- ]?free|ginger\s*beer|root\s*beer|grape\s*juice|apple\s*juice|wine\s*gum|vinegar|baby|nappy)\b/i;

const MULTI_PACK_SIZE_RE =
  /(\d+)\s*[x×]\s*(\d+(?:[.,]\d+)?)\s*(kgs?|kilos?|gr|gms?|grams?|g|ml|ltrs?|lt|litres?|l|ℓ)\b/i;

const AFTER_PACK_SIZE_RE =
  /(\d+(?:[.,]\d+)?)\s*(kgs?|kilos?|gr|gms?|grams?|g|ml|ltrs?|lt|litres?|l|ℓ)\s*[x×]\s*(\d+)\b/i;

const SINGLE_SIZE_RE =
  /(\d+(?:[.,]\d+)?)\s*(kgs?|kilos?|gr|gms?|grams?|g|ml|ltrs?|lt|litres?|l|ℓ)\b/i;

const COUNT_SIZE_RE = /\b(\d+)\s*(?:s\b|-?\s*pack\b|pk\b|rolls?\b|pcs?\b|pieces?\b)/i;

const HIGH_STAPLE_RE =
  /\b(milk|bread|loaf|eggs?|maize\s*meal|pap|rice|sunflower\s*oil|cooking\s*oil|canola\s*oil|olive\s*oil|chicken|sugar|butter|margarine|rama|flora|stork|flour|baked\s*beans|cheddar|cheese|potatoes?|onions?|tomatoes?)\b/i;

const MEDIUM_STAPLE_RE =
  /\b(tea|rooibos|coffee|nescafe|rico|jacobs|cereal|oats|weet-?bix|corn\s*flakes|cornflakes|pasta|spaghetti|macaroni|noodles?|tomato\s*sauce|mayo|mayonnaise|yoghurt|yogurt|beef|mince|boerewors|wors|russians?|polony|bacon|tuna|pilchards?|toilet|washing\s*powder|dishwashing|soap|peanut\s*butter|jam)\b/i;

const OBSCURE_NON_STAPLE_RE =
  /\b(deodorant|body\s*wash|after\s*shave|shave|cologne|perfume|mascara|serum|dog\s*food|cat\s*food|litter|charger|cable|airfryer|kettle|toy|pool|braai\s*grid)\b/i;

export function formatZarSlip(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.max(0, amount) : 0;
  return `R${safe.toFixed(2)}`;
}

export function formatIsoDateShort(isoDate: string | null | undefined): string | null {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}/.test(isoDate)) return null;
  const datePart = isoDate.slice(0, 10);
  const dt = new Date(`${datePart}T12:00:00Z`);
  if (Number.isNaN(dt.getTime())) return null;
  return dt.toLocaleDateString('en-ZA', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function formatDayNameShort(isoDateOrTimestamp: string | number): string {
  const dt =
    typeof isoDateOrTimestamp === 'number'
      ? new Date(isoDateOrTimestamp)
      : /^\d{4}-\d{2}-\d{2}/.test(isoDateOrTimestamp)
        ? new Date(`${isoDateOrTimestamp.slice(0, 10)}T12:00:00Z`)
        : new Date(isoDateOrTimestamp);
  if (Number.isNaN(dt.getTime())) return 'earlier';
  return dt.toLocaleDateString('en-ZA', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });
}

function normalizeUnit(raw: string): 'mass' | 'vol' {
  const u = raw.toLowerCase().replace('ℓ', 'l');
  if (u === 'ml' || u.startsWith('l')) return 'vol';
  return 'mass';
}

function toBaseAmount(val: number, rawUnit: string): number {
  const u = rawUnit.toLowerCase().replace('ℓ', 'l');
  if (u.startsWith('kg') || u.startsWith('kilo') || u === 'l' || u.startsWith('lt') || u.startsWith('lit')) {
    return Math.round(val * 1000);
  }
  return Math.round(val);
}

function formatSizeDisplay(
  packCount: number,
  singleVal: number,
  rawUnit: string
): string {
  const u = rawUnit.toLowerCase().replace('ℓ', 'l');
  const normUnit =
    u.startsWith('kg') || u.startsWith('kilo')
      ? 'kg'
      : u === 'ml'
        ? 'ml'
        : u === 'g' || u.startsWith('gr') || u.startsWith('gm')
          ? 'g'
          : 'L';
  const cleanNum = Number.isInteger(singleVal)
    ? String(singleVal)
    : String(singleVal).replace(/\.0+$/, '');
  return packCount > 1
    ? `${packCount} x ${cleanNum}${normUnit}`
    : `${cleanNum}${normUnit}`;
}

export function parseSlipSize(rawSize: string, fallbackName = ''): ParsedSlipSize | null {
  const sources = [rawSize, fallbackName].filter((s) => s && s.trim().length > 0);
  for (const src of sources) {
    const multi = src.match(MULTI_PACK_SIZE_RE);
    if (multi) {
      const packCount = Number(multi[1]);
      const val = parseFloat(multi[2].replace(',', '.'));
      if (packCount > 0 && Number.isFinite(val) && val > 0) {
        const kind = normalizeUnit(multi[3]);
        const singleBase = toBaseAmount(val, multi[3]);
        const totalBase = packCount * singleBase;
        return {
          signature: `${kind}:${packCount}x${singleBase}`,
          label: formatSizeDisplay(packCount, val, multi[3]),
          kind,
          packCount,
          totalBase,
        };
      }
    }

    const after = src.match(AFTER_PACK_SIZE_RE);
    if (after) {
      const val = parseFloat(after[1].replace(',', '.'));
      const packCount = Number(after[3]);
      if (packCount > 0 && Number.isFinite(val) && val > 0) {
        const kind = normalizeUnit(after[2]);
        const singleBase = toBaseAmount(val, after[2]);
        const totalBase = packCount * singleBase;
        return {
          signature: `${kind}:${packCount}x${singleBase}`,
          label: formatSizeDisplay(packCount, val, after[2]),
          kind,
          packCount,
          totalBase,
        };
      }
    }

    const single = src.match(SINGLE_SIZE_RE);
    if (single) {
      const val = parseFloat(single[1].replace(',', '.'));
      if (Number.isFinite(val) && val > 0) {
        const kind = normalizeUnit(single[2]);
        const singleBase = toBaseAmount(val, single[2]);
        return {
          signature: `${kind}:1x${singleBase}`,
          label: formatSizeDisplay(1, val, single[2]),
          kind,
          packCount: 1,
          totalBase: singleBase,
        };
      }
    }

    const count = src.match(COUNT_SIZE_RE);
    if (count) {
      const qty = Number(count[1]);
      if (qty > 1 && qty <= 200) {
        return {
          signature: `count:${qty}`,
          label: `${qty}-pack`,
          kind: 'count',
          packCount: qty,
          totalBase: qty,
        };
      }
    }
  }
  return null;
}

function stripSizeFromName(name: string): string {
  return name
    .replace(MULTI_PACK_SIZE_RE, ' ')
    .replace(AFTER_PACK_SIZE_RE, ' ')
    .replace(SINGLE_SIZE_RE, ' ')
    .replace(COUNT_SIZE_RE, ' ')
    .replace(/\s+/g, ' ')
    .replace(/[-–,\s]+$/, '')
    .trim();
}

export function buildCanonicalVariantKey(
  name: string,
  parsedSize: ParsedSlipSize
): string {
  const withoutSize = stripSizeFromName(name)
    .toLowerCase()
    .replace(/['’]s\b/g, 's')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  const tokens = withoutSize
    .split(/\s+/)
    .filter((tok) => tok && !PACKAGING_FILLER_WORDS.has(tok))
    .sort();
  if (tokens.length === 0) return '';
  return `${tokens.join(' ')}|${parsedSize.signature}`;
}

export function isAgeRestrictedOffer(offer: TillSlipOffer): boolean {
  if (offer.isAgeRestricted) return true;
  if (offer.category === 'liquor') return true;
  if (NON_ALCOHOL_GUARD_RE.test(offer.name)) return false;
  return ALCOHOL_TOBACCO_RE.test(offer.name);
}

export function isOfferPriceValid(offer: TillSlipOffer): boolean {
  if (!Number.isFinite(offer.price) || offer.price <= 0) return false;
  if (
    offer.wasPrice !== undefined &&
    offer.wasPrice !== null &&
    Number.isFinite(offer.wasPrice) &&
    offer.wasPrice > 0
  ) {
    if (offer.wasPrice < offer.price) return false;
    const discountRatio = (offer.wasPrice - offer.price) / offer.wasPrice;
    if (discountRatio > MAX_PLAUSIBLE_DISCOUNT_RATIO) return false;
  }
  return true;
}

export function isOfferCurrentlyValid(offer: TillSlipOffer, todayIso: string): boolean {
  if (!todayIso) return true;
  const from = offer.validFrom ? offer.validFrom.slice(0, 10) : '';
  const to = offer.validTo ? offer.validTo.slice(0, 10) : '';
  if (to && /^\d{4}-\d{2}-\d{2}$/.test(to) && to < todayIso) {
    return false;
  }
  if (from && /^\d{4}-\d{2}-\d{2}$/.test(from) && from > todayIso) {
    return false;
  }
  return true;
}

const SWEET_OR_SAVOURY_MODIFIER_RE =
  /\b(chocolate|choc|nougat|candy|sweet|biscuit|wafer|chips?|crisps?|snack|russians?|grillers?|vienna|polony|dressing|salad|mini\s+.*rolls?)\b/i;

export function computeStapleRelevance(
  name: string,
  category?: CategoryKey
): number {
  if (OBSCURE_NON_STAPLE_RE.test(name)) return 0;
  if (SWEET_OR_SAVOURY_MODIFIER_RE.test(name)) {
    return category === 'deli' || category === 'meat' ? 10 : 4;
  }
  if (HIGH_STAPLE_RE.test(name)) return 36;
  if (MEDIUM_STAPLE_RE.test(name)) return 22;
  if (
    category === 'dairy' ||
    category === 'bakery' ||
    category === 'meat' ||
    category === 'produce'
  ) {
    return 14;
  }
  if (category === 'pantry') return 12;
  if (category === 'household' || category === 'drinks' || category === 'hot') {
    return 6;
  }
  return 0;
}

function normalizeDisplayToken(word: string): string {
  if (/^[A-Z]{4,}$/.test(word)) {
    return word.charAt(0) + word.slice(1).toLowerCase();
  }
  return word;
}

function summarizeShortItemName(displayName: string, sizeLabel: string): string {
  const cleaned = displayName
    .replace(/\b(uht|long\s*life|parboiled|pure|seed|super|quality|original|process|assorted)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const words = cleaned.split(/\s+/).filter(Boolean).map(normalizeDisplayToken);
  let short = '';
  for (const w of words) {
    const candidate = short ? `${short} ${w}` : w;
    if (candidate.length > 20) break;
    short = candidate;
  }
  short = short.replace(/\s+(?:&|and|with|in|for|of)$/i, '').trim();
  if (!short) {
    short = (words[0] || sizeLabel || 'weekly shop').slice(0, 20);
  }
  return short;
}

function stableHash(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function buildReactiveHeadline(
  shortItem: string,
  savingsRand: number,
  stampMode: TillSlipStampMode,
  canonicalKey: string,
  todayIso: string
): string {
  const itemLower = shortItem.length > 18 ? `${shortItem.slice(0, 17).trim()}…` : shortItem;
  const roundedSave = Math.round(savingsRand);

  const templates: string[] = [];
  if (stampMode === 'same_price') {
    templates.push(
      `Same price on ${itemLower} this week.`,
      `Price check: ${itemLower} right now.`,
      `${itemLower} prices across the big 3.`
    );
  } else if (stampMode === 'single_store') {
    templates.push(
      `This week's ${itemLower} special.`,
      `${itemLower} spotted on special.`,
      `Weekly check: ${itemLower}.`
    );
  } else {
    templates.push(`Who's cheapest for ${itemLower} this week?`);
    if (roundedSave >= 2) {
      templates.push(`Same ${itemLower}, R${roundedSave} less at the till.`);
    } else {
      templates.push(`Compare ${itemLower} before you shop.`);
    }
    templates.push(`This week's ${itemLower} check.`);
  }

  const idx = stableHash(`${canonicalKey}:${todayIso}`) % templates.length;
  const chosen = templates[idx];
  if (chosen.length <= 48) return chosen;
  return templates[templates.length - 1].slice(0, 48).trim();
}

export function buildScreenReaderSummary(
  displayName: string,
  sizeLabel: string,
  rows: TillSlipStoreRow[],
  savingsRand: number,
  stampMode: TillSlipStampMode
): string {
  const itemPrefix = sizeLabel ? `${displayName} ${sizeLabel}` : displayName;
  if (rows.length === 0) {
    return `${itemPrefix}: no store prices available right now.`;
  }

  if (stampMode === 'single_store' || rows.length === 1) {
    const r = rows[0];
    return `${itemPrefix}: ${r.storeLabel} ${formatZarSlip(r.price)}.`;
  }

  const rowParts = rows.map((r, i) => {
    if (stampMode === 'cheapest' && i === 0) {
      return `${r.storeLabel} ${formatZarSlip(r.price)}, cheapest`;
    }
    return `${r.storeLabel} ${formatZarSlip(r.price)}`;
  });

  if (stampMode === 'same_price' && savingsRand <= 0) {
    return `${itemPrefix}: ${rowParts.join(', ')}, same price across stores.`;
  }

  const suffix =
    stampMode === 'same_price' ? ' tied cheapest.' : '';
  return `${itemPrefix}: ${rowParts.join(', ')}.${suffix} You save ${formatZarSlip(savingsRand)}.`
    .replace(/\s+/g, ' ')
    .trim();
}

function dayRotationIndex(todayIso: string): number {
  const parsed = Date.parse(`${todayIso.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(parsed)) return 0;
  return Math.max(0, Math.floor(parsed / 86400000));
}

function pickCleanDisplayName(offers: TillSlipOffer[]): string {
  // Prefer mixed-case, descriptive non-shouting name and normalize all-caps brand tokens
  const candidates = offers
    .map((o) => stripSizeFromName(o.name))
    .filter(Boolean);
  if (candidates.length === 0) return offers[0]?.name || 'Weekly Special';
  candidates.sort((a, b) => {
    const aUpper = a === a.toUpperCase() ? 1 : 0;
    const bUpper = b === b.toUpperCase() ? 1 : 0;
    if (aUpper !== bUpper) return aUpper - bUpper;
    return a.length - b.length;
  });
  return candidates[0]
    .split(/\s+/)
    .map(normalizeDisplayToken)
    .join(' ');
}

function computeEarliestValidTo(offers: TillSlipOffer[]): string | null {
  const dates = offers
    .map((o) => o.validTo?.slice(0, 10) || '')
    .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))
    .sort();
  return dates[0] || null;
}

function computeLatestValidFrom(offers: TillSlipOffer[]): string | null {
  const dates = offers
    .map((o) => o.validFrom?.slice(0, 10) || '')
    .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))
    .sort();
  return dates[dates.length - 1] || null;
}

interface CandidateGroup {
  canonicalKey: string;
  size: ParsedSlipSize;
  byStore: Partial<Record<TillSlipStoreId, TillSlipOffer>>;
}

function evaluateCandidateGroup(
  group: CandidateGroup,
  todayIso: string,
  preferences?: TillSlipPreferences
): {selection: TillSlipSelection; score: number} | null {
  const rawOffers = Object.values(group.byStore).filter(
    (o): o is TillSlipOffer => Boolean(o)
  );
  if (rawOffers.length === 0) return null;

  const sortedOffers = [...rawOffers].sort((a, b) => {
    if (a.price !== b.price) return a.price - b.price;
    return a.store.localeCompare(b.store);
  });

  const minPrice = sortedOffers[0].price;
  const maxPrice = sortedOffers[sortedOffers.length - 1].price;
  const savingsRand = Math.round((maxPrice - minPrice) * 100) / 100;
  const savingsPct = maxPrice > 0 ? (savingsRand / maxPrice) * 100 : 0;

  if (maxPrice > 0 && savingsRand / maxPrice > MAX_PLAUSIBLE_DISCOUNT_RATIO) {
    // Reject >60% cross-store gap as likely data mismatch/error
    return null;
  }

  const cheapestCount = sortedOffers.filter(
    (o) => Math.abs(o.price - minPrice) < 0.005
  ).length;

  let stampMode: TillSlipStampMode;
  if (sortedOffers.length === 1) {
    stampMode = 'single_store';
  } else if (cheapestCount > 1) {
    stampMode = 'same_price';
  } else {
    stampMode = 'cheapest';
  }

  const rows: TillSlipStoreRow[] = sortedOffers.slice(0, 3).map((offer) => {
    const isMin = Math.abs(offer.price - minPrice) < 0.005;
    return {
      store: offer.store,
      storeLabel: TILL_SLIP_STORE_LABELS[offer.store],
      productId: offer.id,
      price: Math.round(offer.price * 100) / 100,
      wasPrice:
        offer.wasPrice && offer.wasPrice > offer.price
          ? Math.round(offer.wasPrice * 100) / 100
          : null,
      isCheapest: stampMode === 'cheapest' && isMin,
      isTiedCheapest: stampMode === 'same_price' && isMin,
    };
  });

  const displayName = pickCleanDisplayName(sortedOffers);
  const category = sortedOffers[0].category || 'other';
  const shortHeadlineName = summarizeShortItemName(displayName, group.size.label);
  const validTo = computeEarliestValidTo(sortedOffers);
  const validFrom = computeLatestValidFrom(sortedOffers);
  const validUntilFormatted = formatIsoDateShort(validTo);
  const headline = buildReactiveHeadline(
    shortHeadlineName,
    savingsRand,
    stampMode,
    group.canonicalKey,
    todayIso
  );
  const screenReaderSummary = buildScreenReaderSummary(
    displayName,
    group.size.label,
    rows,
    savingsRand,
    stampMode
  );

  // User preference check (signed-out device favourites / last category)
  const lowerName = displayName.toLowerCase();
  const favMatch = Boolean(
    preferences?.favorites?.some((fav) => {
      const tokens = fav
        .toLowerCase()
        .split(/\s+/)
        .filter((t) => t.length >= 3);
      return tokens.length > 0 && tokens.every((t) => lowerName.includes(t));
    })
  );
  const catMatch = Boolean(
    preferences?.lastViewedCategory &&
      preferences.lastViewedCategory !== 'all' &&
      category === preferences.lastViewedCategory
  );
  const matchedUserPreference = favMatch || catMatch;

  // Score: absolute rand saving first, then % saving, then everyday staple relevance
  const relevance = computeStapleRelevance(displayName, category);
  const storeCountBonus = sortedOffers.length === 3 ? 8 : 0;
  const score =
    savingsRand * 2.0 +
    savingsPct * 0.6 +
    relevance * 2.2 +
    storeCountBonus +
    (favMatch ? 40 : catMatch ? 18 : 0);

  return {
    score,
    selection: {
      canonicalKey: group.canonicalKey,
      displayName,
      shortHeadlineName,
      sizeLabel: group.size.label,
      category,
      rows,
      savingsRand,
      savingsPct: Math.round(savingsPct * 10) / 10,
      stampMode,
      validFrom,
      validTo,
      validUntilFormatted,
      headline,
      screenReaderSummary,
      matchedUserPreference,
      isPlaceholder: false,
    },
  };
}

/**
 * Pure, deterministic till-slip candidate selector.
 */
export function selectTillSlipSpecial(
  offers: TillSlipOffer[],
  options: SelectTillSlipOptions = {}
): TillSlipSelection | null {
  const todayIso = options.today || new Date().toISOString().slice(0, 10);
  const groups = new Map<string, CandidateGroup>();

  for (const offer of offers) {
    if (!offer || !TILL_SLIP_STORES.includes(offer.store)) continue;
    if (!offer.inStock) continue;
    if (isAgeRestrictedOffer(offer)) continue;
    if (!isOfferPriceValid(offer)) continue;
    if (!isOfferCurrentlyValid(offer, todayIso)) continue;

    const parsedSize = parseSlipSize(offer.size, offer.name);
    if (!parsedSize) continue; // Never compare items without clear matching size

    const canonicalKey = buildCanonicalVariantKey(offer.name, parsedSize);
    if (!canonicalKey) continue;

    let group = groups.get(canonicalKey);
    if (!group) {
      group = {canonicalKey, size: parsedSize, byStore: {}};
      groups.set(canonicalKey, group);
    }

    const existing = group.byStore[offer.store];
    if (!existing || offer.price < existing.price) {
      group.byStore[offer.store] = offer;
    }
  }

  const evaluated: Array<{selection: TillSlipSelection; score: number}> = [];
  const tiedOrSingleFallbacks: Array<{selection: TillSlipSelection; score: number}> = [];

  for (const group of groups.values()) {
    const storeCount = Object.keys(group.byStore).length;
    const res = evaluateCandidateGroup(group, todayIso, options.preferences);
    if (!res) continue;

    if (storeCount >= 2 && res.selection.savingsRand > 0) {
      evaluated.push(res);
    } else if (storeCount >= 2 || options.allowSingleStoreFallback) {
      tiedOrSingleFallbacks.push(res);
    }
  }

  let pool = evaluated;
  if (pool.length === 0) {
    // Prefer 2+ store same-price ties before single-store fallback
    const multiTies = tiedOrSingleFallbacks.filter(
      (item) => item.selection.rows.length >= 2
    );
    pool = multiTies.length > 0 ? multiTies : tiedOrSingleFallbacks;
  }

  if (pool.length === 0) return null;

  // If user has local favourites or last-viewed category and matching candidates exist, rotate among those first
  const preferredPool = pool.filter((item) => item.selection.matchedUserPreference);
  const activePool = preferredPool.length > 0 ? preferredPool : pool;

  activePool.sort((a, b) => {
    if (Math.abs(b.score - a.score) > 0.001) return b.score - a.score;
    if (b.selection.savingsRand !== a.selection.savingsRand) {
      return b.selection.savingsRand - a.selection.savingsRand;
    }
    if (b.selection.savingsPct !== a.selection.savingsPct) {
      return b.selection.savingsPct - a.selection.savingsPct;
    }
    return a.selection.canonicalKey.localeCompare(b.selection.canonicalKey);
  });

  const topN = activePool.slice(0, 5);
  const idx =
    (dayRotationIndex(todayIso) + (options.rotationOffset || 0)) % topN.length;
  return topN[idx].selection;
}

/**
 * Maps internal Grocery Buddy ZA catalogue items into the explicit TillSlipOffer contract.
 */
export function catalogueToTillSlipOffers(
  catalogue: IndexedProduct[],
  meta: CatalogueMeta | null,
  ownedCards: LoyaltyCardKey[] = ['xtra', 'smart_shopper', 'wrewards', 'mcard']
): TillSlipOffer[] {
  const out: TillSlipOffer[] = [];
  for (const prod of catalogue) {
    if (
      prod.store !== 'checkers' &&
      prod.store !== 'pnp' &&
      prod.store !== 'shoprite'
    ) {
      continue;
    }
    // Skip multi-buy bundles ("Buy 2 for R60") so single-unit comparisons stay apples-to-apples
    if (prod.multiBuy && prod.multiBuy.qty > 1) continue;

    const qualifiesForCard = !prod.card || ownedCards.includes(prod.card);
    const effectivePrice =
      qualifiesForCard && prod.cardPrice > 0 && prod.cardPrice < prod.price
        ? prod.cardPrice
        : prod.price;

    const shopMeta = meta?.shops?.[prod.store as ShopKey];
    const parsedSize = parseSlipSize('', prod.name);

    out.push({
      id: prod.id,
      name: prod.name,
      size: parsedSize?.label || '',
      store: prod.store,
      price: effectivePrice,
      wasPrice:
        qualifiesForCard && prod.cardPrice > 0 && prod.cardPrice < prod.price
          ? prod.price
          : null,
      validFrom: shopMeta?.validFrom || '',
      validTo: shopMeta?.validUntil || '',
      inStock: true,
      category: prod.category,
      unitPricePer100: prod.unitPrice?.cardUnitCost ?? prod.unitPrice?.unitCost ?? null,
      isAgeRestricted: prod.category === 'liquor',
    });
  }
  return out;
}
