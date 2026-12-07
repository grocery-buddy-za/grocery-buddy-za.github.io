import {
  MULTI_ALC_BUNDLE_RE,
  NON_ALCOHOLIC_BEV_RE,
  NON_LIQUOR_CONTEXT_RE,
} from '../data/categories';
import {formatShortDate, formatZar} from './format';
import type {
  CatalogueMeta,
  CategoryKey,
  IndexedProduct,
  LoyaltyCardKey,
  MultiBuyRule,
  ParsedSize,
  ShopKey,
  ShopMeta,
} from '../types/grocery';

export type TillSlipStore =
  | 'checkers'
  | 'pnp'
  | 'shoprite'
  | 'woolworths'
  | 'makro'
  | 'dischem'
  | 'clicks';

export const MAX_SLIP_STORES = 3;

export const TILL_SLIP_STORES: readonly TillSlipStore[] = [
  'checkers',
  'pnp',
  'shoprite',
  'woolworths',
  'makro',
  'dischem',
  'clicks',
];

export const TILL_SLIP_STORE_LABELS: Record<TillSlipStore, string> = {
  checkers: 'Checkers',
  pnp: 'Pick n Pay',
  shoprite: 'Shoprite',
  woolworths: 'Woolworths',
  makro: 'Makro',
  dischem: 'Dis-Chem',
  clicks: 'Clicks',
};

/** Maximum allowed savings fraction (~60%) before treating an offer/spread as a data error. */
export const MAX_PLAUSIBLE_SAVING_RATIO = 0.6;

/** Explicit data contract expected from the weekly specials source. */
export interface SpecialOfferInput {
  id: string;
  name: string;
  price: number;
  cardPrice?: number;
  card?: LoyaltyCardKey | null;
  wasPrice?: number;
  validFrom?: string;
  validTo?: string;
  inStock?: boolean;
  store: ShopKey;
  category?: CategoryKey;
  aisle?: string;
  isAgeRestricted?: boolean;
  multiBuy?: MultiBuyRule | null;
  size?: ParsedSize | null;
  url?: string;
}

export interface TillSlipStoreRow {
  store: TillSlipStore;
  storeLabel: string;
  price: number;
  formattedPrice: string;
  isCheapest: boolean;
  isSamePriceTie: boolean;
}

export interface TillSlipHeadline {
  patternIndex: number;
  text: string;
  highlightTerm: string;
}

export interface DeviceSlipPreferences {
  favoriteQueries?: string[];
  activeNeedQueries?: string[];
  lastViewedCategory?: CategoryKey | null;
}

export interface TillSlipSelection {
  kind: 'multi_store' | 'single_store' | 'empty';
  itemId: string;
  productName: string;
  shortProductLabel: string;
  sizeLabel: string;
  category: CategoryKey;
  stores: TillSlipStoreRow[];
  highestPrice: number;
  lowestPrice: number;
  savingRand: number;
  savingPct: number;
  isTieForCheapest: boolean;
  validUntil: string;
  validUntilLabel: string;
  headline: TillSlipHeadline;
  screenReaderSummary: string;
  isStaple: boolean;
  matchedPreference: boolean;
  sourceKind: 'network' | 'cache' | 'seed';
}

export interface CanonicalSizeInfo {
  key: string;
  display: string;
  kind: 'mass' | 'vol' | 'count' | 'pack';
}

export interface PickTillSlipOptions {
  todayIso?: string;
  shopMeta?: Partial<Record<ShopKey, ShopMeta>>;
  preferences?: DeviceSlipPreferences;
  sourceKind?: 'network' | 'cache' | 'seed';
}

const ALCOHOL_OR_TOBACCO_RE =
  /\b(beer|lager|pilsener|draught|stout|milkstout|cider|wine|champagne|prosecco|cap\s*classique|mcc|gin|vodka|whisky|whiskey|rum|brandy|cognac|tequila|liqueur|spirit\s*cooler|spirit\s*aperitif|savanna|hunters|hunter'?s|flying\s*fish|brutal\s*fruit|smirnoff|klipdrift|richelieu|viceroy|kwv|amarula|castle\s+(?:lager|lite|milk\s*stout|double\s*malt)|carling|black\s*label|heineken|stella\s*artois|windhoek|strongbow|jameson|johnnie\s*walker|jack\s*daniel|j[äa]germeister|4th\s*street|namaqua|four\s*cousins|drostdy|robertson\s*winery|nederburg|tobacco|cigarette|cigarettes|vape|vapes|e-?cig|e-?cigarette|nicotine|iqos|hubbly|snus|dunhill|peter\s*stuyvesant|marlboro|rothmans|chesterfield|camel\s*filter)\b/i;

const MULTI_ITEM_COMBO_RE =
  /\b(combo\s*pack|hamper|buy\s+all|both\s+for|starter\s*pack)\b/i;

const EXCLUDED_NON_GROCERY_CATEGORIES = new Set<CategoryKey>([
  'appliances',
  'devices',
  'outdoor',
  'toys',
  'liquor',
]);

const NON_FOOD_OIL_OR_CANDY_TRAP_RE =
  /\b(bath\s*oil|skin\s*oil|body\s*oil|massage\s*oil|hair\s*oil|baby\s*oil|beard\s*oil|essential\s*oil|motor\s*oil|engine\s*oil|tanning\s*oil|tissue\s*oil|bio-?oil|truffle|nougat|milk\s*chocolate|chocolate\s*bar|perfume|eau\s*de|deodorant|anti-?perspirant|shampoo|conditioner|face\s*wash|moisturi[sz]er|lip\s*balm|mascara|lipstick)\b/i;

const STAPLE_TIER_3_RE =
  /\b(milk(?!\s*chocolate|\s*tart)|bread|loaf|eggs?|maize\s*meal|maizemeal|samp|rice|sunflower(?:\s*seed)?\s*oil|cooking\s*oil|canola\s*oil|olive\s*oil|chicken|sugar|cake\s*flour|bread\s*flour|wheat\s*flour|self\s*raising\s*flour|butter|margarine|baked\s*beans|toilet\s*(?:paper|rolls?)|bathroom\s*tissue|rooibos|five\s*roses|joko|coffee|rico?ffy|nescaf[eé])\b/i;

const STAPLE_TIER_2_RE =
  /\b(cheese|cheddar|gouda|yoghurt|yogurt|amasi|maas|custard|beef|mince|boerewors|wors|sausage|pork|lamb|fish|hake|tuna|pilchards?|pasta|spaghetti|macaroni|oats|weet-?bix|corn\s*flakes|cornflakes|porridge|peanut\s*butter|jam|tomato\s*sauce|mayonnaise|mayo|chutney|soup|stock|washing\s*powder|dishwash(?:ing)?|bleach|jik|soap|toothpaste|potatoes?|onions?|tomatoes?|apples?|bananas?|polony|viennas?|bacon)\b/i;

const SHORT_STAPLE_EXTRACTORS: Array<{regex: RegExp; label: string}> = [
  {regex: /\bsunflower(?:\s*seed)?\s*oil|cooking\s*oil\b/i, label: 'cooking oil'},
  {regex: /\bcanola\s*oil\b/i, label: 'canola oil'},
  {regex: /\bolive\s*oil\b/i, label: 'olive oil'},
  {regex: /\bfull\s*cream\s*milk\b/i, label: 'full cream milk'},
  {regex: /\blow\s*fat\s*milk\b/i, label: 'low fat milk'},
  {regex: /\blong\s*life\s*milk|uht.*milk\b/i, label: 'long-life milk'},
  {regex: /\balmond\s*milk\b/i, label: 'almond milk'},
  {regex: /\bmilk\b/i, label: 'milk'},
  {regex: /\bbrown\s*bread\b/i, label: 'brown bread'},
  {regex: /\bwhite\s*bread\b/i, label: 'white bread'},
  {regex: /\bbread|loaf\b/i, label: 'bread'},
  {regex: /\beggs?\b/i, label: 'eggs'},
  {regex: /\bmaize\s*meal|maizemeal\b/i, label: 'maize meal'},
  {regex: /\brice\b/i, label: 'rice'},
  {regex: /\bbaked\s*beans\b/i, label: 'baked beans'},
  {regex: /\bchicken\s*pies?\b/i, label: 'chicken pies'},
  {regex: /\bchicken\b/i, label: 'chicken'},
  {regex: /\bboerewors\b/i, label: 'boerewors'},
  {regex: /\bbeef\s*mince|mince\b/i, label: 'beef mince'},
  {regex: /\bcheddar\s*cheese\b/i, label: 'cheddar cheese'},
  {regex: /\bcheese\b/i, label: 'cheese'},
  {regex: /\byoghurt|yogurt\b/i, label: 'yoghurt'},
  {regex: /\bbutter\b/i, label: 'butter'},
  {regex: /\bmargarine\b/i, label: 'margarine'},
  {regex: /\bsugar\b/i, label: 'sugar'},
  {regex: /\bflour\b/i, label: 'flour'},
  {regex: /\bpasta|spaghetti|macaroni\b/i, label: 'pasta'},
  {regex: /\boats\b/i, label: 'oats'},
  {regex: /\bcereal|cornflakes|weet-?bix\b/i, label: 'cereal'},
  {regex: /\bpeanut\s*butter\b/i, label: 'peanut butter'},
  {regex: /\bcoffee\b/i, label: 'coffee'},
  {regex: /\btea|rooibos\b/i, label: 'tea'},
  {regex: /\btoilet\s*(?:paper|rolls?)|bathroom\s*tissue\b/i, label: 'toilet paper'},
  {regex: /\bwashing\s*powder\b/i, label: 'washing powder'},
  {regex: /\bdishwash(?:ing)?(?:\s*liquid)?\b/i, label: 'dishwashing liquid'},
  {regex: /\bpilchards?\b/i, label: 'pilchards'},
  {regex: /\btuna\b/i, label: 'tuna'},
  {regex: /\bperi[- ]?peri\s*sauce\b/i, label: 'peri-peri sauce'},
  {regex: /\btomato\s*sauce\b/i, label: 'tomato sauce'},
  {regex: /\bmayonnaise|mayo\b/i, label: 'mayonnaise'},
  {regex: /\bbacon\b/i, label: 'bacon'},
  {regex: /\bpotatoes?\b/i, label: 'potatoes'},
  {regex: /\bonions?\b/i, label: 'onions'},
];

const SIZE_UNIT_PATTERN = '(kgs?|kilos?|gr|gms?|grams?|g|ml|ltrs?|lt|litres?|l|ℓ)';
const PACK_BEFORE_RE = new RegExp(
  `\\b(\\d+)\\s*[x×]\\s*(\\d+(?:[.,]\\d+)?)\\s*${SIZE_UNIT_PATTERN}\\b`,
  'i'
);
const PACK_AFTER_RE = new RegExp(
  `\\b(\\d+(?:[.,]\\d+)?)\\s*${SIZE_UNIT_PATTERN}\\s*[x×]\\s*(\\d+)\\b`,
  'i'
);
const SINGLE_UNIT_RE = new RegExp(
  `\\b(\\d+(?:[.,]\\d+)?)\\s*${SIZE_UNIT_PATTERN}\\b`,
  'i'
);
const COUNT_PACK_RE =
  /\b(\d+)\s*-?\s*(pack|rolls?|eggs?|sachets?|tea\s*bags?|bags?|pk|slices|tabs?|capsules)\b/i;
const COUNT_SUFFIX_RE = /\b(\d+)\s*s\b/i;

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function formatTrimmedNumber(num: number): string {
  const fixed = num.toFixed(2).replace(/\.?0+$/, '');
  return fixed;
}

function normalizeUnitFamily(raw: string): 'mass' | 'vol' {
  const u = raw.toLowerCase().replace('ℓ', 'l');
  if (u === 'ml' || u === 'l' || u.startsWith('lt')) return 'vol';
  return 'mass';
}

function toBaseAmount(rawNum: string, rawUnit: string): {
  base: number;
  kind: 'mass' | 'vol';
} | null {
  const numeric = parseFloat(rawNum.replace(',', '.'));
  if (!Number.isFinite(numeric) || numeric <= 0) return null;
  const u = rawUnit.toLowerCase().replace('ℓ', 'l');
  const kind = normalizeUnitFamily(u);
  const multiplier = u.startsWith('kg') || u.startsWith('kilo') || u === 'l' || u.startsWith('lt') ? 1000 : 1;
  return {base: numeric * multiplier, kind};
}

function formatBaseUnit(base: number, kind: 'mass' | 'vol'): string {
  if (kind === 'vol') {
    if (base >= 1000) return `${formatTrimmedNumber(base / 1000)}L`;
    return `${formatTrimmedNumber(base)}ml`;
  }
  if (base >= 1000) return `${formatTrimmedNumber(base / 1000)}kg`;
  return `${formatTrimmedNumber(base)}g`;
}

export function extractCanonicalSize(
  name: string,
  parsedSize?: ParsedSize | null
): CanonicalSizeInfo | null {
  const before = name.match(PACK_BEFORE_RE);
  if (before) {
    const packCount = Number(before[1]);
    const unit = toBaseAmount(before[2], before[3]);
    if (packCount > 1 && packCount <= 100 && unit) {
      const scaledBase = Math.round(unit.base * 10);
      return {
        key: `pack:${packCount}x${scaledBase}${unit.kind[0]}`,
        display: `${packCount} x ${formatBaseUnit(unit.base, unit.kind)}`,
        kind: 'pack',
      };
    }
  }

  const after = name.match(PACK_AFTER_RE);
  if (after) {
    const packCount = Number(after[3]);
    const unit = toBaseAmount(after[1], after[2]);
    if (packCount > 1 && packCount <= 100 && unit) {
      const scaledBase = Math.round(unit.base * 10);
      return {
        key: `pack:${packCount}x${scaledBase}${unit.kind[0]}`,
        display: `${packCount} x ${formatBaseUnit(unit.base, unit.kind)}`,
        kind: 'pack',
      };
    }
  }

  const single = name.match(SINGLE_UNIT_RE);
  if (single) {
    const unit = toBaseAmount(single[1], single[2]);
    if (unit) {
      const scaledBase = Math.round(unit.base * 10);
      return {
        key: `${unit.kind}:${scaledBase}`,
        display: formatBaseUnit(unit.base, unit.kind),
        kind: unit.kind,
      };
    }
  }

  const countMatch = name.match(COUNT_PACK_RE);
  if (countMatch) {
    const count = Number(countMatch[1]);
    const unitWord = countMatch[2].toLowerCase();
    if (count >= 2 && count <= 500) {
      return {
        key: `count:${count}`,
        display:
          unitWord.startsWith('egg') || /\beggs?\b/i.test(name)
            ? `${count} eggs`
            : `${count}-pack`,
        kind: 'count',
      };
    }
  }

  const suffixCount = name.match(COUNT_SUFFIX_RE);
  if (suffixCount) {
    const count = Number(suffixCount[1]);
    if (count >= 2 && count <= 500) {
      return {
        key: `count:${count}`,
        display: /\beggs?\b/i.test(name) ? `${count} eggs` : `${count}-pack`,
        kind: 'count',
      };
    }
  }

  if (parsedSize && parsedSize.base > 0) {
    const kind = parsedSize.vol ? 'vol' : 'mass';
    if (parsedSize.packCount && parsedSize.packCount > 1) {
      const eachBase = parsedSize.base / parsedSize.packCount;
      return {
        key: `pack:${parsedSize.packCount}x${Math.round(eachBase * 10)}${kind[0]}`,
        display: `${parsedSize.packCount} x ${formatBaseUnit(eachBase, kind)}`,
        kind: 'pack',
      };
    }
    return {
      key: `${kind}:${Math.round(parsedSize.base * 10)}`,
      display: formatBaseUnit(parsedSize.base, kind),
      kind,
    };
  }

  return null;
}

const CANONICAL_STOP_WORDS = new Set([
  'in',
  'with',
  'and',
  'the',
  'of',
  'for',
  'a',
  'an',
  'on',
  'each',
  'per',
  'pack',
  'promo',
  'special',
  'value',
  'original',
  'classic',
  'pure',
]);

export function buildCanonicalProductKey(
  name: string,
  sizeInfo: CanonicalSizeInfo
): string {
  const stripped = name
    .replace(PACK_BEFORE_RE, ' ')
    .replace(PACK_AFTER_RE, ' ')
    .replace(SINGLE_UNIT_RE, ' ')
    .replace(COUNT_PACK_RE, ' ')
    .replace(COUNT_SUFFIX_RE, ' ')
    .replace(/\((?:buy(?:\s+any)?\s+\d+|any\s+\d+|\d+\s*for\s*r[^)]*)\)/gi, ' ')
    .replace(/\b(?:buy(?:\s+any)?\s+\d+|xtra\s*savings|smart\s*shopper)\b/gi, ' ')
    .toLowerCase()
    .replace(/\byoghurt\b/g, 'yogurt')
    .replace(/\bcreme\b/g, 'cream')
    .replace(/\bmaizemeal\b/g, 'maize meal')
    .replace(/\bwholewheat\b/g, 'whole wheat')
    .replace(/\bperiperi\b/g, 'peri peri')
    .replace(/\buht\b/g, 'long life')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

  const tokens = stripped
    .split(/\s+/)
    .filter((tok) => tok.length > 0 && !CANONICAL_STOP_WORDS.has(tok));

  const slug = tokens.slice(0, 7).join('-');
  return `${slug}::${sizeInfo.key}`;
}

export function cleanDisplayProductName(name: string): string {
  return name
    .replace(/\s*\(buy(?:\s+any)?\s+\d+[^)]*\)\s*/gi, ' ')
    .replace(PACK_BEFORE_RE, ' ')
    .replace(PACK_AFTER_RE, ' ')
    .replace(SINGLE_UNIT_RE, ' ')
    .replace(COUNT_PACK_RE, ' ')
    .replace(/\b\d+\s*s\b/gi, ' ')
    .replace(/\s*[-–/]\s*$/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function isAgeRestrictedOffer(
  name: string,
  category?: CategoryKey,
  isAgeRestrictedFlag?: boolean
): boolean {
  if (isAgeRestrictedFlag) return true;
  if (category === 'liquor') return true;
  if (!ALCOHOL_OR_TOBACCO_RE.test(name)) return false;
  if (MULTI_ALC_BUNDLE_RE.test(name)) return true;
  if (NON_ALCOHOLIC_BEV_RE.test(name)) return false;
  if (NON_LIQUOR_CONTEXT_RE.test(name)) return false;
  return true;
}

export function resolveSingleUnitOfferPrice(
  offer: SpecialOfferInput
): number | null {
  if (offer.multiBuy && offer.multiBuy.qty > 1) {
    const single = offer.multiBuy.singlePrice;
    if (Number.isFinite(single) && single > 0) {
      return round2(single);
    }
    const bundle = offer.multiBuy.bundlePrice || offer.price;
    if (Number.isFinite(bundle) && bundle > 0) {
      return round2(bundle / offer.multiBuy.qty);
    }
    return null;
  }

  const basePrice = Number(offer.price);
  const cardPrice =
    offer.cardPrice !== undefined ? Number(offer.cardPrice) : NaN;

  const chosen =
    Number.isFinite(cardPrice) &&
    cardPrice > 0 &&
    (!Number.isFinite(basePrice) || cardPrice <= basePrice)
      ? cardPrice
      : basePrice;

  if (!Number.isFinite(chosen) || chosen <= 0 || chosen > 5000) {
    return null;
  }
  return round2(chosen);
}

export function isTillSlipStore(store: ShopKey): store is TillSlipStore {
  return (
    store === 'checkers' ||
    store === 'pnp' ||
    store === 'shoprite' ||
    store === 'woolworths' ||
    store === 'makro' ||
    store === 'dischem' ||
    store === 'clicks'
  );
}

export function getJhbDateIso(date: Date = new Date()): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Africa/Johannesburg',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

export function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function getRelevanceScore(name: string, category: CategoryKey): {
  isStaple: boolean;
  score: number;
} {
  if (
    EXCLUDED_NON_GROCERY_CATEGORIES.has(category) ||
    NON_FOOD_OIL_OR_CANDY_TRAP_RE.test(name)
  ) {
    return {isStaple: false, score: 0};
  }
  if (STAPLE_TIER_3_RE.test(name)) {
    return {isStaple: true, score: 30};
  }
  if (STAPLE_TIER_2_RE.test(name)) {
    return {isStaple: true, score: 20};
  }
  if (
    category === 'dairy' ||
    category === 'bakery' ||
    category === 'pantry' ||
    category === 'meat' ||
    category === 'produce'
  ) {
    return {isStaple: false, score: 10};
  }
  if (
    category === 'hot' ||
    category === 'drinks' ||
    category === 'frozen' ||
    category === 'household' ||
    category === 'baby' ||
    category === 'deli'
  ) {
    return {isStaple: false, score: 6};
  }
  return {isStaple: false, score: 2};
}

function matchesDevicePreference(
  name: string,
  category: CategoryKey,
  preferences?: DeviceSlipPreferences
): boolean {
  if (!preferences) return false;
  const lower = name.toLowerCase();

  const queries = [
    ...(preferences.favoriteQueries || []),
    ...(preferences.activeNeedQueries || []),
  ];
  for (const rawQ of queries) {
    const q = rawQ.trim().toLowerCase();
    if (!q) continue;
    const tokens = q
      .split(/\s+/)
      .filter((t) => t.length >= 3 && !/^\d+(?:g|kg|ml|l)$/.test(t));
    if (tokens.length > 0 && tokens.every((tok) => lower.includes(tok))) {
      return true;
    }
  }

  if (
    preferences.lastViewedCategory &&
    preferences.lastViewedCategory !== 'all' &&
    preferences.lastViewedCategory !== 'liquor' &&
    preferences.lastViewedCategory === category
  ) {
    return true;
  }

  return false;
}

export function deriveShortProductLabel(productName: string): string {
  for (const entry of SHORT_STAPLE_EXTRACTORS) {
    if (entry.regex.test(productName)) {
      return entry.label;
    }
  }

  const cleaned = cleanDisplayProductName(productName)
    .replace(PACK_BEFORE_RE, ' ')
    .replace(PACK_AFTER_RE, ' ')
    .replace(SINGLE_UNIT_RE, ' ')
    .replace(COUNT_PACK_RE, ' ')
    .replace(COUNT_SUFFIX_RE, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const words = cleaned.split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'this staple';

  // Prefer the last 2 descriptive noun words if brand comes first, capped <= 20 chars
  const tail = words.length > 2 ? words.slice(-2) : words;
  let candidate = tail.join(' ').toLowerCase();
  if (candidate.length > 20) {
    candidate = tail[tail.length - 1].toLowerCase();
  }
  if (candidate.length > 20 || candidate.length < 3) {
    return 'this item';
  }
  return candidate;
}

export function buildTillSlipHeadline(
  productName: string,
  patternSeed: number,
  options?: {isTie?: boolean; isSingleStore?: boolean}
): TillSlipHeadline {
  const label = deriveShortProductLabel(productName);
  const safeLabel = label.length <= 20 ? label : 'this staple';

  if (options?.isSingleStore) {
    return {
      patternIndex: 0,
      text: `Spotted a special on ${safeLabel} this week.`,
      highlightTerm: safeLabel,
    };
  }

  if (options?.isTie) {
    return {
      patternIndex: 0,
      text: `Same till price for ${safeLabel} this week.`,
      highlightTerm: safeLabel,
    };
  }

  const patternIndex = Math.abs(patternSeed) % 3;
  const templates = [
    `Who's cheapest for ${safeLabel} this week?`,
    `Same ${safeLabel}, different tills.`,
    `Don't overpay for ${safeLabel} today.`,
  ];
  let chosen = templates[patternIndex];
  if (chosen.length > 48) {
    chosen = `Who's cheapest for ${safeLabel}?`;
  }
  return {
    patternIndex,
    text: chosen,
    highlightTerm: safeLabel,
  };
}

export function buildScreenReaderSummary(params: {
  productName: string;
  sizeLabel: string;
  stores: TillSlipStoreRow[];
  savingRand: number;
  isTieForCheapest: boolean;
  validUntilLabel: string;
  kind: TillSlipSelection['kind'];
}): string {
  const {
    productName,
    sizeLabel,
    stores,
    savingRand,
    isTieForCheapest,
    validUntilLabel,
    kind,
  } = params;

  if (kind === 'empty' || stores.length === 0) {
    return 'Weekly till specials are currently unavailable. Retry when back online.';
  }

  const titleWithSize = sizeLabel
    ? `${productName} ${sizeLabel}`
    : productName;

  if (kind === 'single_store') {
    const only = stores[0];
    return `${titleWithSize}: ${only.storeLabel} ${only.formattedPrice}. ${validUntilLabel}.`;
  }

  const allSame =
    isTieForCheapest && stores.every((s) => s.price === stores[0].price);

  if (allSame) {
    const names = stores.map((s) => s.storeLabel).join(' and ');
    return `${titleWithSize}: ${names} same price at ${stores[0].formattedPrice}. ${validUntilLabel}.`;
  }

  const storePhrases = stores.map((row) =>
    row.isCheapest
      ? `${row.storeLabel} ${row.formattedPrice}, ${row.isSamePriceTie ? 'tied cheapest' : 'cheapest'}`
      : `${row.storeLabel} ${row.formattedPrice}`
  );

  const saveClause =
    savingRand > 0 ? ` You save ${formatZar(savingRand)}.` : '';
  return `${titleWithSize}: ${storePhrases.join(', ')}.${saveClause} ${validUntilLabel}.`;
}

function resolveGroupValidUntil(
  offers: Array<{offer: SpecialOfferInput; singlePrice: number}>,
  shopMeta?: Partial<Record<ShopKey, ShopMeta>>
): {validUntil: string; label: string} {
  const dates: string[] = [];
  for (const entry of offers) {
    const d =
      entry.offer.validTo || shopMeta?.[entry.offer.store]?.validUntil || '';
    if (d && /^\d{4}-\d{2}-\d{2}$/.test(d)) {
      dates.push(d);
    }
  }
  if (dates.length === 0) {
    return {validUntil: '', label: 'This week’s specials'};
  }
  dates.sort();
  const earliestValidUntil = dates[0];
  const shortDate = formatShortDate(earliestValidUntil).replace(/^0(?=\d\s)/, '');
  return {
    validUntil: earliestValidUntil,
    label: `Valid until ${shortDate}`,
  };
}

interface ScoredGroupCandidate {
  itemId: string;
  productName: string;
  shortProductLabel: string;
  sizeLabel: string;
  category: CategoryKey;
  stores: TillSlipStoreRow[];
  highestPrice: number;
  lowestPrice: number;
  savingRand: number;
  savingPct: number;
  isTieForCheapest: boolean;
  validUntil: string;
  validUntilLabel: string;
  isStaple: boolean;
  relevanceScore: number;
  matchedPreference: boolean;
}

function buildEmptyTillSlip(
  sourceKind: 'network' | 'cache' | 'seed'
): TillSlipSelection {
  return {
    kind: 'empty',
    itemId: 'empty',
    productName: '',
    shortProductLabel: 'groceries',
    sizeLabel: '',
    category: 'other',
    stores: [],
    highestPrice: 0,
    lowestPrice: 0,
    savingRand: 0,
    savingPct: 0,
    isTieForCheapest: false,
    validUntil: '',
    validUntilLabel: 'Weekly specials unavailable',
    headline: {
      patternIndex: 0,
      text: "Check this week's specials before you shop.",
      highlightTerm: 'specials',
    },
    screenReaderSummary:
      'Weekly specials could not be loaded right now. Tap retry to refresh or continue without signing in.',
    isStaple: false,
    matchedPreference: false,
    sourceKind,
  };
}

function candidateToSelection(
  picked: ScoredGroupCandidate,
  kind: 'multi_store' | 'single_store',
  headlineSeed: number,
  sourceKind: 'network' | 'cache' | 'seed'
): TillSlipSelection {
  const isTie = kind === 'multi_store' && picked.savingRand <= 0;
  const headline = buildTillSlipHeadline(picked.productName, headlineSeed, {
    isTie,
    isSingleStore: kind === 'single_store',
  });
  const savingRand = kind === 'multi_store' && picked.savingRand > 0 ? picked.savingRand : 0;
  const savingPct = kind === 'multi_store' && picked.savingRand > 0 ? picked.savingPct : 0;

  return {
    kind,
    itemId: picked.itemId,
    productName: picked.productName,
    shortProductLabel: picked.shortProductLabel,
    sizeLabel: picked.sizeLabel,
    category: picked.category,
    stores: picked.stores,
    highestPrice: picked.highestPrice,
    lowestPrice: picked.lowestPrice,
    savingRand,
    savingPct,
    isTieForCheapest: isTie ? true : picked.isTieForCheapest,
    validUntil: picked.validUntil,
    validUntilLabel: picked.validUntilLabel,
    headline,
    screenReaderSummary: buildScreenReaderSummary({
      productName: picked.productName,
      sizeLabel: picked.sizeLabel,
      stores: picked.stores,
      savingRand,
      isTieForCheapest: isTie ? true : picked.isTieForCheapest,
      validUntilLabel: picked.validUntilLabel,
      kind,
    }),
    isStaple: picked.isStaple,
    matchedPreference: picked.matchedPreference,
    sourceKind,
  };
}

export function selectTillSlipPool(
  offers: SpecialOfferInput[],
  options: PickTillSlipOptions = {},
  maxItems = 6
): TillSlipSelection[] {
  const todayIso = options.todayIso || getJhbDateIso();
  const sourceKind = options.sourceKind || 'network';

  const eligibleOffers: Array<{
    offer: SpecialOfferInput;
    singlePrice: number;
    sizeInfo: CanonicalSizeInfo;
    canonicalKey: string;
    category: CategoryKey;
  }> = [];

  for (const offer of offers) {
    if (!offer || !isTillSlipStore(offer.store)) continue;
    if (offer.inStock === false) continue;

    const category = offer.category || 'other';
    if (EXCLUDED_NON_GROCERY_CATEGORIES.has(category)) continue;
    if (NON_FOOD_OIL_OR_CANDY_TRAP_RE.test(offer.name)) continue;
    if (isAgeRestrictedOffer(offer.name, category, offer.isAgeRestricted)) {
      continue;
    }

    const validTo =
      offer.validTo || options.shopMeta?.[offer.store]?.validUntil;
    if (validTo && validTo < todayIso) continue;

    if (
      MULTI_ITEM_COMBO_RE.test(offer.name) ||
      (/\s\+\s/.test(offer.name) &&
        !/\(buy\s*(?:any\s*)?\d+\)/i.test(offer.name))
    ) {
      continue;
    }

    const singlePrice = resolveSingleUnitOfferPrice(offer);
    if (singlePrice === null) continue;

    if (offer.wasPrice && offer.wasPrice > singlePrice) {
      const discountRatio = (offer.wasPrice - singlePrice) / offer.wasPrice;
      if (discountRatio > MAX_PLAUSIBLE_SAVING_RATIO) {
        continue;
      }
    }

    const sizeInfo = extractCanonicalSize(offer.name, offer.size);
    if (!sizeInfo) continue;

    const canonicalKey = buildCanonicalProductKey(offer.name, sizeInfo);
    if (!canonicalKey || canonicalKey.startsWith('::')) continue;

    eligibleOffers.push({
      offer,
      singlePrice,
      sizeInfo,
      canonicalKey,
      category,
    });
  }

  // Group by canonical product + exact normalized size, keeping cheapest valid offer per store
  const groups = new Map<
    string,
    {
      displayName: string;
      sizeLabel: string;
      category: CategoryKey;
      byStore: Map<
        TillSlipStore,
        {offer: SpecialOfferInput; singlePrice: number}
      >;
    }
  >();

  for (const entry of eligibleOffers) {
    const store = entry.offer.store as TillSlipStore;
    let group = groups.get(entry.canonicalKey);
    if (!group) {
      group = {
        displayName: cleanDisplayProductName(entry.offer.name),
        sizeLabel: entry.sizeInfo.display,
        category: entry.category,
        byStore: new Map(),
      };
      groups.set(entry.canonicalKey, group);
    }

    const existing = group.byStore.get(store);
    if (!existing || entry.singlePrice < existing.singlePrice) {
      group.byStore.set(store, {
        offer: entry.offer,
        singlePrice: entry.singlePrice,
      });
    }
  }

  const positiveMultiCandidates: ScoredGroupCandidate[] = [];
  const tiedMultiCandidates: ScoredGroupCandidate[] = [];
  const singleStoreCandidates: ScoredGroupCandidate[] = [];

  for (const [itemId, group] of groups.entries()) {
    const storeEntries = Array.from(group.byStore.entries()).sort(
      (a, b) => a[1].singlePrice - b[1].singlePrice
    );
    if (storeEntries.length === 0) continue;

    // Display at most 3 shops on the till slip: when 4+ match, keep cheapest 2 + highest
    // so both the lowest winner and full Rand saving stay consistent with visible rows.
    const visibleEntries =
      storeEntries.length <= MAX_SLIP_STORES
        ? storeEntries
        : [
            storeEntries[0],
            storeEntries[1],
            storeEntries[storeEntries.length - 1],
          ];

    const prices = visibleEntries.map(([, v]) => v.singlePrice);
    const lowestPrice = prices[0];
    const highestPrice = prices[prices.length - 1];
    const savingRand = round2(highestPrice - lowestPrice);
    const savingPct = highestPrice > 0 ? savingRand / highestPrice : 0;

    // Exclude cross-store spreads > ~60% as likely mismatch / pricing error
    if (visibleEntries.length >= 2 && savingPct > MAX_PLAUSIBLE_SAVING_RATIO) {
      continue;
    }

    const cheapestCount = visibleEntries.filter(
      ([, v]) => v.singlePrice === lowestPrice
    ).length;
    const isTieForCheapest = visibleEntries.length >= 2 && cheapestCount > 1;

    const stores: TillSlipStoreRow[] = visibleEntries.map(([store, data]) => ({
      store,
      storeLabel: TILL_SLIP_STORE_LABELS[store],
      price: data.singlePrice,
      formattedPrice: formatZar(data.singlePrice),
      isCheapest: data.singlePrice === lowestPrice,
      isSamePriceTie: isTieForCheapest && data.singlePrice === lowestPrice,
    }));

    const validity = resolveGroupValidUntil(
      visibleEntries.map(([, v]) => v),
      options.shopMeta
    );
    const relevance = getRelevanceScore(group.displayName, group.category);
    const matchedPreference = matchesDevicePreference(
      group.displayName,
      group.category,
      options.preferences
    );

    const candidate: ScoredGroupCandidate = {
      itemId,
      productName: group.displayName,
      shortProductLabel: deriveShortProductLabel(group.displayName),
      sizeLabel: group.sizeLabel,
      category: group.category,
      stores,
      highestPrice,
      lowestPrice,
      savingRand,
      savingPct,
      isTieForCheapest,
      validUntil: validity.validUntil,
      validUntilLabel: validity.label,
      isStaple: relevance.isStaple,
      relevanceScore: relevance.score,
      matchedPreference,
    };

    if (visibleEntries.length >= 2) {
      if (savingRand > 0) {
        positiveMultiCandidates.push(candidate);
      } else {
        tiedMultiCandidates.push(candidate);
      }
    } else {
      singleStoreCandidates.push(candidate);
    }
  }

  const compareCandidates = (
    a: ScoredGroupCandidate,
    b: ScoredGroupCandidate
  ): number => {
    if (a.matchedPreference !== b.matchedPreference) {
      return a.matchedPreference ? -1 : 1;
    }
    if (a.isStaple !== b.isStaple) {
      return a.isStaple ? -1 : 1;
    }
    if (b.savingRand !== a.savingRand) {
      return b.savingRand - a.savingRand;
    }
    if (Math.abs(b.savingPct - a.savingPct) > 0.0001) {
      return b.savingPct - a.savingPct;
    }
    if (b.relevanceScore !== a.relevanceScore) {
      return b.relevanceScore - a.relevanceScore;
    }
    if (b.stores.length !== a.stores.length) {
      return b.stores.length - a.stores.length;
    }
    return a.itemId.localeCompare(b.itemId);
  };

  const daySeed = hashString(todayIso);

  if (positiveMultiCandidates.length > 0) {
    positiveMultiCandidates.sort(compareCandidates);
    const prefPool = positiveMultiCandidates.filter((c) => c.matchedPreference);
    const staplePool = positiveMultiCandidates.filter((c) => c.isStaple);
    const rotationSource =
      prefPool.length > 0
        ? prefPool
        : staplePool.length > 0
          ? staplePool
          : positiveMultiCandidates;
    const rotationBase = rotationSource.slice(0, Math.max(1, maxItems));
    const offset = daySeed % rotationBase.length;
    const rotated = [
      ...rotationBase.slice(offset),
      ...rotationBase.slice(0, offset),
    ];
    return rotated.map((picked, idx) =>
      candidateToSelection(
        picked,
        'multi_store',
        daySeed + picked.stores.length + idx,
        sourceKind
      )
    );
  }

  if (tiedMultiCandidates.length > 0) {
    tiedMultiCandidates.sort((a, b) => {
      if (a.matchedPreference !== b.matchedPreference) {
        return a.matchedPreference ? -1 : 1;
      }
      if (a.isStaple !== b.isStaple) return a.isStaple ? -1 : 1;
      if (b.relevanceScore !== a.relevanceScore) {
        return b.relevanceScore - a.relevanceScore;
      }
      if (b.stores.length !== a.stores.length) {
        return b.stores.length - a.stores.length;
      }
      return a.itemId.localeCompare(b.itemId);
    });
    const topTied = tiedMultiCandidates.slice(0, Math.max(1, maxItems));
    const offset = daySeed % topTied.length;
    const rotated = [...topTied.slice(offset), ...topTied.slice(0, offset)];
    return rotated.map((picked, idx) =>
      candidateToSelection(picked, 'multi_store', daySeed + idx, sourceKind)
    );
  }

  if (singleStoreCandidates.length > 0) {
    singleStoreCandidates.sort((a, b) => {
      if (a.matchedPreference !== b.matchedPreference) {
        return a.matchedPreference ? -1 : 1;
      }
      if (a.isStaple !== b.isStaple) return a.isStaple ? -1 : 1;
      if (b.relevanceScore !== a.relevanceScore) {
        return b.relevanceScore - a.relevanceScore;
      }
      return a.lowestPrice - b.lowestPrice;
    });
    return singleStoreCandidates
      .slice(0, Math.max(1, maxItems))
      .map((picked, idx) =>
        candidateToSelection(picked, 'single_store', daySeed + idx, sourceKind)
      );
  }

  return [buildEmptyTillSlip(sourceKind)];
}

export function selectTillSlipSpecial(
  offers: SpecialOfferInput[],
  options: PickTillSlipOptions = {}
): TillSlipSelection {
  return selectTillSlipPool(offers, options, 5)[0];
}

export function selectTillSlipPoolFromCatalogue(
  catalogue: IndexedProduct[],
  meta: CatalogueMeta | null,
  options: Omit<PickTillSlipOptions, 'shopMeta' | 'sourceKind'> = {},
  maxItems = 6
): TillSlipSelection[] {
  const offers: SpecialOfferInput[] = catalogue.map((p) => ({
    id: p.id,
    name: p.name,
    price: p.price,
    cardPrice: p.cardPrice,
    card: p.card,
    store: p.store,
    category: p.category,
    aisle: p.aisle,
    multiBuy: p.multiBuy,
    size: p.size,
    url: p.url,
    validFrom: meta?.shops[p.store]?.validFrom,
    validTo: p.validUntil || meta?.shops[p.store]?.validUntil,
  }));

  return selectTillSlipPool(
    offers,
    {
      ...options,
      shopMeta: meta?.shops,
      sourceKind: meta?.source || 'seed',
    },
    maxItems
  );
}

export function selectTillSlipFromCatalogue(
  catalogue: IndexedProduct[],
  meta: CatalogueMeta | null,
  options: Omit<PickTillSlipOptions, 'shopMeta' | 'sourceKind'> = {}
): TillSlipSelection {
  return selectTillSlipPoolFromCatalogue(catalogue, meta, options, 5)[0];
}
