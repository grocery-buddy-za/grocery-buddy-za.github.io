import {
  MULTI_ALC_BUNDLE_RE,
  NON_ALCOHOLIC_BEV_RE,
  NON_LIQUOR_CONTEXT_RE,
} from '../data/categories';
import {formatShortDate, formatZar, formatZarWhole} from './format';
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
  | 'spar'
  | 'woolworths'
  | 'makro'
  | 'dischem'
  | 'clicks';

export const MAX_SLIP_STORES = 3;
export const DAILY_CANDIDATE_POOL_LIMIT = 30;
export const NON_REPEAT_WINDOW_DAYS = 14;
export const RECENT_UPDATED_DAYS = 14;
export const TILL_SLIP_ROTATE_INTERVAL_MS = 4500;
const DAILY_SHUFFLE_SEED = 0x5a711101;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export const TILL_SLIP_STORES: readonly TillSlipStore[] = [
  'checkers',
  'pnp',
  'shoprite',
  'spar',
  'woolworths',
  'makro',
  'dischem',
  'clicks',
];

export const TILL_SLIP_STORE_LABELS: Record<TillSlipStore, string> = {
  checkers: 'Checkers',
  pnp: 'Pick n Pay',
  shoprite: 'Shoprite',
  spar: 'SPAR',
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
  updated?: string;
  inStock?: boolean;
  store: ShopKey;
  category?: CategoryKey;
  aisle?: string;
  isAgeRestricted?: boolean;
  multiBuy?: MultiBuyRule | null;
  size?: ParsedSize | null;
  url?: string;
  image?: string;
  imageWeb?: string;
  imageUrl?: string;
  fallbackImage?: string | null;
}

export interface TillSlipStoreRow {
  store: TillSlipStore;
  storeLabel: string;
  productId?: string;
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
  primaryProductId?: string;
  primaryStore?: TillSlipStore;
  productName: string;
  rawProductName?: string;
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
  updatedDate?: string;
  validUntilLabel: string;
  headline: TillSlipHeadline;
  screenReaderSummary: string;
  isStaple: boolean;
  matchedPreference: boolean;
  sourceKind: 'network' | 'cache' | 'seed';
  isExample?: boolean;
  image?: string;
  imageWeb?: string;
  imageUrl?: string;
  fallbackImage?: string | null;
}

export interface CanonicalSizeInfo {
  key: string;
  display: string;
  kind: 'mass' | 'vol' | 'count' | 'pack';
}

export interface PickTillSlipOptions {
  todayIso?: string;
  catalogueUpdated?: string;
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
  /\b(milk(?!\s*chocolate|\s*tart)|bread|loaf|eggs?|maize\s*meal|maizemeal|samp|rice|sunflower(?:\s*seed)?\s*oil|cooking\s*oil|canola\s*oil|olive\s*oil|chicken|sugar|cake\s*flour|bread\s*flour|wheat\s*flour|self\s*raising\s*flour|butter|margarine|baked\s*beans|toilet\s*(?:paper|rolls?)|bathroom\s*tissue|rooibos|five\s*roses|joko|coffee|rico?ffy|nescaf[eé]|jacobs)\b/i;

const STAPLE_TIER_2_RE =
  /\b(cheese|cheddar|gouda|yoghurt|yogurt|amasi|maas|custard|beef|mince|boerewors|wors|sausage|pork|lamb|fish|hake|tuna|pilchards?|pasta|spaghetti|macaroni|oats|weet-?bix|corn\s*flakes|cornflakes|porridge|peanut\s*butter|jam|tomato\s*sauce|mayonnaise|mayo|chutney|soup|stock|washing\s*powder|dishwash(?:ing)?|bleach|jik|soap|toothpaste|potatoes?|onions?|tomatoes?|apples?|bananas?|polony|viennas?|bacon|charcoal|briquettes|braai)\b/i;

const BRAAI_TOPIC_RE =
  /\b(braai|boerewors|wors|steak|rump|sirloin|ribs?|chops?|bangers?|charcoal|briquettes|biltong|sosatie|chakalaka)\b/i;

const FLAVOURED_SNACK_TRAP_RE =
  /\b(flavoured|flavour|chips|crisps|niknaks|simba|lay'?s|doritos|pringles|noodles|stock\s*cubes?|soup|crackers|biscuits|wafer|popcorn|pretzels|rusks)\b/i;

const PERSONAL_CARE_TRAP_RE =
  /\b(cocoa\s*butter|shea\s*butter|body\s*(?:butter|cream|lotion)|hand\s*(?:cream|lotion)|face\s*(?:cream|lotion)|shower\s*gel|body\s*wash|roll-?on|lotion|vaseline)\b/i;

const PET_FOOD_TRAP_RE =
  /\b(dog\s*food|cat\s*food|pet\s*food|puppy|kitten|whiskas|pedigree|bobtail|montego|husky)\b/i;

const SHORT_STAPLE_EXTRACTORS: Array<{regex: RegExp; label: string}> = [
  {regex: /\b(dog|cat|pet)\s*food|whiskas|pedigree|bobtail|montego|husky\b/i, label: 'pet food'},
  {regex: /\bpotato\s*chips|chips|crisps|doritos|niknaks\b/i, label: 'chips'},
  {regex: /\b2\s*minute\s*noodles|instant\s*noodles|ramen|noodles\b/i, label: 'noodles'},
  {regex: /\b(?:body|hand|face)\s*cream\b/i, label: 'body cream'},
  {regex: /\b(?:body|hand|face)\s*lotion|\blotion\b/i, label: 'body lotion'},
  {regex: /\b(?:cocoa|shea)\s*butter\b/i, label: 'skin care'},
  {regex: /\bsunflower(?:\s*seed)?\s*oil|cooking\s*oil\b/i, label: 'cooking oil'},
  {regex: /\bcanola\s*oil\b/i, label: 'canola oil'},
  {regex: /\bolive\s*oil\b/i, label: 'olive oil'},
  {regex: /\bfull\s*cream\s*milk\b/i, label: 'milk'},
  {regex: /\blow\s*fat\s*milk\b/i, label: 'milk'},
  {regex: /\blong\s*life\s*milk|uht.*milk\b/i, label: 'milk'},
  {regex: /\balmond\s*milk\b/i, label: 'almond milk'},
  {regex: /\bmilk\b/i, label: 'milk'},
  {regex: /\bbrown\s*bread\b/i, label: 'bread'},
  {regex: /\bwhite\s*bread\b/i, label: 'bread'},
  {regex: /\bbread|loaf\b/i, label: 'bread'},
  {regex: /\beggs?\b/i, label: 'eggs'},
  {regex: /\bmaize\s*meal|maizemeal\b/i, label: 'maize meal'},
  {regex: /\brice\b/i, label: 'rice'},
  {regex: /\bbaked\s*beans\b/i, label: 'baked beans'},
  {regex: /\bchicken\s*pies?\b/i, label: 'chicken pies'},
  {regex: /\bchicken\b/i, label: 'chicken'},
  {regex: /\bboerewors\b/i, label: 'boerewors'},
  {regex: /\bbraai|charcoal|briquettes\b/i, label: 'braai supplies'},
  {regex: /\bbeef\s*mince|mince\b/i, label: 'beef mince'},
  {regex: /\bcheddar\s*cheese|\bgouda\s*cheese|\bcheese\b/i, label: 'cheese'},
  {regex: /\byoghurt|yogurt\b/i, label: 'yoghurt'},
  {regex: /\bpeanut\s*butter\b/i, label: 'peanut butter'},
  {regex: /\bbutter\b/i, label: 'butter'},
  {regex: /\bmargarine\b/i, label: 'margarine'},
  {regex: /\bsugar\b/i, label: 'sugar'},
  {regex: /\bflour\b/i, label: 'flour'},
  {regex: /\bpasta|spaghetti|macaroni\b/i, label: 'pasta'},
  {regex: /\boats\b/i, label: 'oats'},
  {regex: /\bcereal|cornflakes|weet-?bix\b/i, label: 'cereal'},
  {regex: /\bcoffee|nescaf[eé]|rico?ffy|jacobs\b/i, label: 'coffee'},
  {regex: /\btea|rooibos\b/i, label: 'tea'},
  {regex: /\btoilet\s*(?:paper|rolls?)|bathroom\s*tissue\b/i, label: 'toilet paper'},
  {regex: /\bwashing\s*powder\b/i, label: 'washing powder'},
  {regex: /\bdishwash(?:ing)?(?:\s*liquid)?\b/i, label: 'dish soap'},
  {regex: /\bpilchards?\b/i, label: 'pilchards'},
  {regex: /\btuna\b/i, label: 'tuna'},
  {regex: /\bperi[- ]?peri\s*sauce\b/i, label: 'sauce'},
  {regex: /\btomato\s*sauce\b/i, label: 'tomato sauce'},
  {regex: /\bmayonnaise|mayo\b/i, label: 'mayonnaise'},
  {regex: /\bbacon|bangers?\b/i, label: 'breakfast meat'},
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
  return num.toFixed(2).replace(/\.?0+$/, '');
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
  const multiplier =
    u.startsWith('kg') || u.startsWith('kilo') || u === 'l' || u.startsWith('lt')
      ? 1000
      : 1;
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
  offer: SpecialOfferInput,
  maxPrice = 5000
): number | null {
  if (offer.multiBuy && offer.multiBuy.qty > 1) {
    const single = offer.multiBuy.singlePrice;
    if (Number.isFinite(single) && single > 0 && single <= maxPrice) {
      return round2(single);
    }
    const bundle = offer.multiBuy.bundlePrice || offer.price;
    if (Number.isFinite(bundle) && bundle > 0) {
      const unit = bundle / offer.multiBuy.qty;
      if (unit <= maxPrice) {
        return round2(unit);
      }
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

  if (!Number.isFinite(chosen) || chosen <= 0 || chosen > maxPrice) {
    return null;
  }
  return round2(chosen);
}

export function isTillSlipStore(store: ShopKey): store is TillSlipStore {
  return (
    store === 'checkers' ||
    store === 'pnp' ||
    store === 'shoprite' ||
    store === 'spar' ||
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

export function getUtcDayNumber(dateIso: string): number {
  if (ISO_DATE_RE.test(dateIso)) {
    const ms = Date.parse(`${dateIso}T00:00:00Z`);
    if (Number.isFinite(ms)) {
      return Math.floor(ms / 86_400_000);
    }
  }
  return Math.floor(Date.now() / 86_400_000);
}

export function getJhbWeekdayIndex(dateIso: string): number {
  if (ISO_DATE_RE.test(dateIso)) {
    const ms = Date.parse(`${dateIso}T12:00:00Z`);
    if (Number.isFinite(ms)) {
      return new Date(ms).getUTCDay();
    }
  }
  return new Date().getDay();
}

export function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function createMulberry32(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

/** Deterministic seeded Fisher-Yates shuffle (pure, returns a new array). */
export function seededShuffle<T>(items: readonly T[], seed: number): T[] {
  const copy = [...items];
  const rand = createMulberry32(seed);
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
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
  const isFlavouredSnackOrSeasoning =
    category === 'snacks' || FLAVOURED_SNACK_TRAP_RE.test(name);
  const isNonFoodStapleTrap =
    PERSONAL_CARE_TRAP_RE.test(name) ||
    category === 'pet' ||
    PET_FOOD_TRAP_RE.test(name);
  if (!isFlavouredSnackOrSeasoning && !isNonFoodStapleTrap && STAPLE_TIER_3_RE.test(name)) {
    return {isStaple: true, score: 30};
  }
  if (!isFlavouredSnackOrSeasoning && !isNonFoodStapleTrap && STAPLE_TIER_2_RE.test(name)) {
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

  const tail = words.length > 2 ? words.slice(-2) : words;
  let candidate = tail.join(' ').toLowerCase();
  if (candidate.length > 18) {
    candidate = tail[tail.length - 1].toLowerCase();
  }
  if (candidate.length > 18 || candidate.length < 3) {
    return 'this item';
  }
  return candidate;
}

export interface HeadlineContext {
  item: string;
  weekTopic: string;
  saveWhole: string;
}

/** 10 short contextual headline templates matching the picked product. */
export const TILL_SLIP_HEADLINE_TEMPLATES: ReadonlyArray<
  (ctx: HeadlineContext) => string
> = [
  (ctx) => `Same ${ctx.item}, different tills.`,
  (ctx) => `${ctx.weekTopic} week, different tills.`,
  (ctx) => `Who's cheapest for ${ctx.item}?`,
  (ctx) => `Don't overpay for ${ctx.item} today.`,
  (ctx) => `Compare ${ctx.item} before you tap.`,
  (ctx) => `Better till price for ${ctx.item}.`,
  (ctx) => `Save ${ctx.saveWhole} on ${ctx.item} today.`,
  (ctx) => `Today's till check: ${ctx.item}.`,
  (ctx) => `Spot the cheapest ${ctx.item} till.`,
  (ctx) => `Pay less at the till for ${ctx.item}.`,
];

function resolveWeekTopic(productName: string, shortLabel: string): string {
  if (BRAAI_TOPIC_RE.test(productName)) return 'Braai';
  if (shortLabel === 'coffee') return 'Coffee';
  if (shortLabel === 'milk') return 'Dairy';
  if (shortLabel === 'bread') return 'Bakery';
  if (shortLabel === 'breakfast meat' || shortLabel === 'eggs') {
    return 'Breakfast';
  }
  if (shortLabel === 'toilet paper' || shortLabel === 'washing powder') {
    return 'Household';
  }
  return 'Grocery';
}

export function buildTillSlipHeadline(
  productName: string,
  patternSeed: number,
  options?: {isTie?: boolean; isSingleStore?: boolean; savingRand?: number}
): TillSlipHeadline {
  const label = deriveShortProductLabel(productName);
  const safeLabel = label.length <= 18 ? label : 'this staple';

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

  const saveWhole =
    options?.savingRand && options.savingRand >= 1
      ? formatZarWhole(options.savingRand)
      : 'rand';
  const ctx: HeadlineContext = {
    item: safeLabel,
    weekTopic: resolveWeekTopic(productName, safeLabel),
    saveWhole,
  };

  const templateIndex =
    ((patternSeed % TILL_SLIP_HEADLINE_TEMPLATES.length) +
      TILL_SLIP_HEADLINE_TEMPLATES.length) %
    TILL_SLIP_HEADLINE_TEMPLATES.length;

  let chosen = TILL_SLIP_HEADLINE_TEMPLATES[templateIndex](ctx);
  if (chosen.length > 48) {
    chosen = `Same ${safeLabel}, different tills.`;
  }
  return {
    patternIndex: templateIndex,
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

function formatDateLabelShort(isoDate: string): string {
  return formatShortDate(isoDate).replace(/^0(?=\d\s)/, '');
}

function resolveGroupValidUntil(
  offers: Array<{offer: SpecialOfferInput; singlePrice: number}>,
  shopMeta?: Partial<Record<ShopKey, ShopMeta>>,
  catalogueUpdated?: string
): {validUntil: string; updatedDate: string; label: string} {
  const validDates: string[] = [];
  const updatedDates: string[] = [];

  for (const entry of offers) {
    const validTo =
      entry.offer.validTo || shopMeta?.[entry.offer.store]?.validUntil || '';
    if (validTo && ISO_DATE_RE.test(validTo)) {
      validDates.push(validTo);
    }
    const upd =
      entry.offer.updated ||
      shopMeta?.[entry.offer.store]?.lastUpdated ||
      catalogueUpdated ||
      '';
    if (upd && ISO_DATE_RE.test(upd)) {
      updatedDates.push(upd);
    }
  }

  updatedDates.sort();
  const latestUpdated = updatedDates[updatedDates.length - 1] || '';

  if (validDates.length > 0) {
    validDates.sort();
    const earliestValidUntil = validDates[0];
    return {
      validUntil: earliestValidUntil,
      updatedDate: latestUpdated,
      label: `Valid until ${formatDateLabelShort(earliestValidUntil)}`,
    };
  }

  if (latestUpdated) {
    return {
      validUntil: '',
      updatedDate: latestUpdated,
      label: `Prices as of ${formatDateLabelShort(latestUpdated)}`,
    };
  }

  return {
    validUntil: '',
    updatedDate: '',
    label: 'Weekly catalogue',
  };
}

function resolveRecencyScore(
  offers: Array<{offer: SpecialOfferInput}>,
  todayIso: string,
  shopMeta?: Partial<Record<ShopKey, ShopMeta>>,
  catalogueUpdated?: string
): number {
  const todayDay = getUtcDayNumber(todayIso);
  let bestDiff = Number.POSITIVE_INFINITY;
  for (const entry of offers) {
    const upd =
      entry.offer.updated ||
      shopMeta?.[entry.offer.store]?.lastUpdated ||
      catalogueUpdated ||
      '';
    if (upd && ISO_DATE_RE.test(upd)) {
      const diff = Math.max(0, todayDay - getUtcDayNumber(upd));
      if (diff < bestDiff) bestDiff = diff;
    }
  }
  if (!Number.isFinite(bestDiff)) return 1;
  if (bestDiff <= 7) return 3;
  if (bestDiff <= RECENT_UPDATED_DAYS) return 2;
  if (bestDiff <= 30) return 1;
  return 0;
}

interface ScoredGroupCandidate {
  itemId: string;
  primaryProductId: string;
  primaryStore: TillSlipStore;
  productName: string;
  rawProductName?: string;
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
  updatedDate: string;
  validUntilLabel: string;
  isStaple: boolean;
  relevanceScore: number;
  recencyScore: number;
  matchedPreference: boolean;
  image?: string;
  imageWeb?: string;
  imageUrl?: string;
  fallbackImage?: string | null;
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
    validUntilLabel: 'Current specials unavailable',
    headline: {
      patternIndex: 0,
      text: "Check today's current specials before you shop.",
      highlightTerm: 'specials',
    },
    screenReaderSummary:
      'Current specials could not be loaded right now. Tap retry to refresh or continue without signing in.',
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
  const savingRand =
    kind === 'multi_store' && picked.savingRand > 0 ? picked.savingRand : 0;
  const savingPct =
    kind === 'multi_store' && picked.savingRand > 0 ? picked.savingPct : 0;

  const headline = buildTillSlipHeadline(picked.productName, headlineSeed, {
    isTie,
    isSingleStore: kind === 'single_store',
    savingRand,
  });

  return {
    kind,
    itemId: picked.itemId,
    primaryProductId: picked.primaryProductId,
    primaryStore: picked.primaryStore,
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
    updatedDate: picked.updatedDate,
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
    isExample: false,
    image: picked.image,
    imageWeb: picked.imageWeb,
    imageUrl: picked.imageUrl,
    fallbackImage: picked.fallbackImage,
    rawProductName: picked.rawProductName,
  };
}

function makeExampleSlip(config: {
  id: string;
  productName: string;
  sizeLabel: string;
  category: CategoryKey;
  headlineText: string;
  patternIndex: number;
  stores: Array<{store: TillSlipStore; price: number}>;
}): TillSlipSelection {
  const sorted = [...config.stores].sort((a, b) => a.price - b.price);
  const lowestPrice = sorted[0].price;
  const highestPrice = sorted[sorted.length - 1].price;
  const savingRand = round2(highestPrice - lowestPrice);
  const savingPct = highestPrice > 0 ? savingRand / highestPrice : 0;
  const shortLabel = deriveShortProductLabel(config.productName);

  const rows: TillSlipStoreRow[] = sorted.map((s) => ({
    store: s.store,
    storeLabel: TILL_SLIP_STORE_LABELS[s.store],
    productId: `example-${config.id}-${s.store}`,
    price: s.price,
    formattedPrice: formatZar(s.price),
    isCheapest: s.price === lowestPrice,
    isSamePriceTie: false,
  }));

  return {
    kind: 'multi_store',
    itemId: `example::${config.id}`,
    primaryProductId: rows[0].productId,
    primaryStore: rows[0].store,
    productName: config.productName,
    shortProductLabel: shortLabel,
    sizeLabel: config.sizeLabel,
    category: config.category,
    stores: rows,
    highestPrice,
    lowestPrice,
    savingRand,
    savingPct,
    isTieForCheapest: false,
    validUntil: '',
    validUntilLabel: 'Example',
    headline: {
      patternIndex: config.patternIndex,
      text: config.headlineText,
      highlightTerm: shortLabel,
    },
    screenReaderSummary: buildScreenReaderSummary({
      productName: config.productName,
      sizeLabel: config.sizeLabel,
      stores: rows,
      savingRand,
      isTieForCheapest: false,
      validUntilLabel: 'Example comparison',
      kind: 'multi_store',
    }),
    isStaple: true,
    matchedPreference: false,
    sourceKind: 'seed',
    isExample: true,
  };
}

/** 7 built-in weekday sample slips (Sunday = 0 .. Saturday = 6), labelled "Example". */
export const EXAMPLE_TILL_SLIPS: readonly TillSlipSelection[] = [
  makeExampleSlip({
    id: 'sun-braai',
    productName: 'Eskort Pork Bangers',
    sizeLabel: '500g',
    category: 'meat',
    headlineText: 'Braai week, different tills.',
    patternIndex: 1,
    stores: [
      {store: 'shoprite', price: 49.99},
      {store: 'checkers', price: 59.99},
      {store: 'pnp', price: 64.99},
    ],
  }),
  makeExampleSlip({
    id: 'mon-coffee',
    productName: 'Jacobs Gold Instant Coffee',
    sizeLabel: '200g',
    category: 'hot',
    headlineText: 'Same coffee, different tills.',
    patternIndex: 0,
    stores: [
      {store: 'pnp', price: 159.99},
      {store: 'checkers', price: 179.99},
      {store: 'makro', price: 198.95},
    ],
  }),
  makeExampleSlip({
    id: 'tue-milk',
    productName: 'Clover Full Cream Milk',
    sizeLabel: '6 x 1L',
    category: 'dairy',
    headlineText: 'Same milk, different tills.',
    patternIndex: 0,
    stores: [
      {store: 'shoprite', price: 99.99},
      {store: 'checkers', price: 114.99},
      {store: 'pnp', price: 124.99},
    ],
  }),
  makeExampleSlip({
    id: 'wed-oil',
    productName: 'Sunfoil Pure Sunflower Oil',
    sizeLabel: '2L',
    category: 'pantry',
    headlineText: "Who's cheapest for cooking oil?",
    patternIndex: 2,
    stores: [
      {store: 'shoprite', price: 64.99},
      {store: 'checkers', price: 74.99},
      {store: 'pnp', price: 79.99},
    ],
  }),
  makeExampleSlip({
    id: 'thu-rice',
    productName: 'Tastic Long Grain Rice',
    sizeLabel: '2kg',
    category: 'pantry',
    headlineText: 'Better till price for rice.',
    patternIndex: 5,
    stores: [
      {store: 'checkers', price: 32.99},
      {store: 'shoprite', price: 34.99},
      {store: 'pnp', price: 42.99},
    ],
  }),
  makeExampleSlip({
    id: 'fri-maize',
    productName: 'Ace Super Maize Meal',
    sizeLabel: '5kg',
    category: 'pantry',
    headlineText: "Don't overpay for maize meal today.",
    patternIndex: 3,
    stores: [
      {store: 'shoprite', price: 69.99},
      {store: 'pnp', price: 79.99},
      {store: 'checkers', price: 84.99},
    ],
  }),
  makeExampleSlip({
    id: 'sat-eggs',
    productName: 'Nulaid Large Eggs',
    sizeLabel: '18 eggs',
    category: 'dairy',
    headlineText: 'Compare eggs before you tap.',
    patternIndex: 4,
    stores: [
      {store: 'checkers', price: 54.99},
      {store: 'shoprite', price: 59.99},
      {store: 'pnp', price: 68.99},
    ],
  }),
];

export function getExampleTillSlipForDay(
  todayIso: string = getJhbDateIso()
): TillSlipSelection {
  const weekday = getJhbWeekdayIndex(todayIso);
  return EXAMPLE_TILL_SLIPS[weekday % EXAMPLE_TILL_SLIPS.length];
}

export function selectTillSlipPool(
  offers: SpecialOfferInput[],
  options: PickTillSlipOptions = {},
  maxItems = DAILY_CANDIDATE_POOL_LIMIT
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

    // Show at most 3 stores on the slip: keep 2 cheapest + highest so winner and saving stay honest.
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
      productId: data.offer.id,
      price: data.singlePrice,
      formattedPrice: formatZar(data.singlePrice),
      isCheapest: data.singlePrice === lowestPrice,
      isSamePriceTie: isTieForCheapest && data.singlePrice === lowestPrice,
    }));

    const validity = resolveGroupValidUntil(
      visibleEntries.map(([, v]) => v),
      options.shopMeta,
      options.catalogueUpdated
    );
    const recencyScore = resolveRecencyScore(
      visibleEntries.map(([, v]) => v),
      todayIso,
      options.shopMeta,
      options.catalogueUpdated
    );
    const relevance = getRelevanceScore(group.displayName, group.category);
    const matchedPreference = matchesDevicePreference(
      group.displayName,
      group.category,
      options.preferences
    );

    const cheapestEntry = visibleEntries[0];
    const imageEntry =
      visibleEntries.find(
        ([, v]) => v.offer.imageWeb || v.offer.imageUrl || v.offer.image
      ) || cheapestEntry;

    const candidate: ScoredGroupCandidate = {
      itemId,
      primaryProductId: cheapestEntry[1].offer.id,
      primaryStore: cheapestEntry[0],
      productName: group.displayName,
      rawProductName: imageEntry[1].offer.name,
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
      updatedDate: validity.updatedDate,
      validUntilLabel: validity.label,
      isStaple: relevance.isStaple,
      relevanceScore: relevance.score,
      recencyScore,
      matchedPreference,
      image: imageEntry[1].offer.image,
      imageWeb: imageEntry[1].offer.imageWeb,
      imageUrl: imageEntry[1].offer.imageUrl,
      fallbackImage: imageEntry[1].offer.fallbackImage,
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
    if (a.recencyScore !== b.recencyScore) {
      return b.recencyScore - a.recencyScore;
    }
    if (a.isStaple !== b.isStaple) {
      return a.isStaple ? -1 : 1;
    }
    // Combined Rand + percentage savings score so both high-Rand and high-% staples rise into top 30
    const scoreA = a.savingRand * 0.7 + a.savingPct * 100 * 0.8 + a.relevanceScore * 0.25;
    const scoreB = b.savingRand * 0.7 + b.savingPct * 100 * 0.8 + b.relevanceScore * 0.25;
    if (Math.abs(scoreB - scoreA) > 0.05) {
      return scoreB - scoreA;
    }
    if (b.savingRand !== a.savingRand) {
      return b.savingRand - a.savingRand;
    }
    if (b.stores.length !== a.stores.length) {
      return b.stores.length - a.stores.length;
    }
    return a.itemId.localeCompare(b.itemId);
  };

  const dayNumber = getUtcDayNumber(todayIso);
  const limit = Math.max(1, maxItems);

  if (positiveMultiCandidates.length > 0) {
    positiveMultiCandidates.sort(compareCandidates);
    const prefPool = positiveMultiCandidates.filter((c) => c.matchedPreference);
    const recentPool = positiveMultiCandidates.filter((c) => c.recencyScore > 0);
    const recencyFiltered =
      recentPool.length >= NON_REPEAT_WINDOW_DAYS
        ? recentPool
        : positiveMultiCandidates;
    const staplePool = recencyFiltered.filter((c) => c.isStaple);
    const baseSource =
      prefPool.length > 0
        ? prefPool
        : staplePool.length >= NON_REPEAT_WINDOW_DAYS ||
            (recencyFiltered.length <= 4 && staplePool.length > 0)
          ? staplePool
          : recencyFiltered;

    // Top 30 ranked candidates sorted canonically before seeded shuffle so daily picks stay deterministic
    const topPool = baseSource
      .slice(0, Math.min(baseSource.length, DAILY_CANDIDATE_POOL_LIMIT))
      .sort((a, b) => a.itemId.localeCompare(b.itemId));

    const shuffled = seededShuffle(topPool, DAILY_SHUFFLE_SEED);
    const offset =
      ((dayNumber % shuffled.length) + shuffled.length) % shuffled.length;
    const rotated = [...shuffled.slice(offset), ...shuffled.slice(0, offset)];

    return rotated.slice(0, limit).map((picked, idx) =>
      candidateToSelection(
        picked,
        'multi_store',
        dayNumber + idx + (hashString(picked.itemId) % 7),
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
    const topTied = tiedMultiCandidates.slice(
      0,
      Math.min(tiedMultiCandidates.length, limit)
    );
    const shuffled = seededShuffle(topTied, DAILY_SHUFFLE_SEED);
    const offset =
      ((dayNumber % shuffled.length) + shuffled.length) % shuffled.length;
    const rotated = [...shuffled.slice(offset), ...shuffled.slice(0, offset)];
    return rotated.map((picked, idx) =>
      candidateToSelection(picked, 'multi_store', dayNumber + idx, sourceKind)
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
      .slice(0, limit)
      .map((picked, idx) =>
        candidateToSelection(picked, 'single_store', dayNumber + idx, sourceKind)
      );
  }

  return [buildEmptyTillSlip(sourceKind)];
}

export function selectTillSlipSpecial(
  offers: SpecialOfferInput[],
  options: PickTillSlipOptions = {}
): TillSlipSelection {
  return selectTillSlipPool(offers, options, DAILY_CANDIDATE_POOL_LIMIT)[0];
}

export function selectTillSlipPoolFromCatalogue(
  catalogue: IndexedProduct[],
  meta: CatalogueMeta | null,
  options: Omit<PickTillSlipOptions, 'shopMeta' | 'sourceKind'> = {},
  maxItems = DAILY_CANDIDATE_POOL_LIMIT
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
    image: p.image,
    imageWeb: p.image_web,
    imageUrl: p.image_url,
    fallbackImage: p.fallbackImage,
    validFrom: meta?.shops[p.store]?.validFrom,
    validTo: p.validUntil || meta?.shops[p.store]?.validUntil,
    updated: meta?.shops[p.store]?.lastUpdated || meta?.updated,
  }));

  return selectTillSlipPool(
    offers,
    {
      ...options,
      catalogueUpdated: options.catalogueUpdated || meta?.updated,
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
  return selectTillSlipPoolFromCatalogue(
    catalogue,
    meta,
    options,
    DAILY_CANDIDATE_POOL_LIMIT
  )[0];
}

/**
 * Resolves today's deterministic till slip from a loaded catalogue, falling back cleanly
 * to the 7 built-in weekday "Example" slips if the catalogue isn't loaded yet or has
 * no valid multi-store saving candidate.
 */
export function selectDailyTillSlip(
  catalogue: IndexedProduct[],
  meta: CatalogueMeta | null,
  todayIso: string = getJhbDateIso()
): TillSlipSelection {
  if (!meta || meta.source === 'seed' || catalogue.length === 0) {
    return getExampleTillSlipForDay(todayIso);
  }
  const pool = selectTillSlipPoolFromCatalogue(
    catalogue,
    meta,
    {todayIso, catalogueUpdated: meta.updated},
    DAILY_CANDIDATE_POOL_LIMIT
  );
  const pick = pool[0];
  if (pick && pick.kind === 'multi_store' && pick.savingRand > 0) {
    return pick;
  }
  return getExampleTillSlipForDay(todayIso);
}

export function wrapSlipPoolIndex(offset: number, poolLength: number): number {
  if (!Number.isFinite(poolLength) || poolLength <= 0) return 0;
  const normalized = Number.isFinite(offset) ? Math.trunc(offset) : 0;
  return ((normalized % poolLength) + poolLength) % poolLength;
}

export function shouldAutoRotateTillSlip(params: {
  poolLength: number;
  prefersReducedMotion: boolean;
  isPaused: boolean;
  isPageVisible: boolean;
}): boolean {
  const {poolLength, prefersReducedMotion, isPaused, isPageVisible} = params;
  return (
    poolLength > 1 &&
    !prefersReducedMotion &&
    !isPaused &&
    isPageVisible
  );
}

