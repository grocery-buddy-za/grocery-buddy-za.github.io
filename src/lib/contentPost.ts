import {formatShortDate, formatZar, isSpecialCurrent} from './format';
import {
  cleanDisplayProductName,
  extractCanonicalSize,
  getJhbDateIso,
  isAgeRestrictedOffer,
  MAX_PLAUSIBLE_SAVING_RATIO,
  resolveSingleUnitOfferPrice,
  type CanonicalSizeInfo,
  type SpecialOfferInput,
} from './tillSlipPicker';
import {formatMultiBuyLabel, inferCardFromPromoText} from './promoNormalizer';
import {PRODUCT_IMAGES_HOST} from './imgUrl';
import type {CatalogueMeta, CategoryKey, IndexedProduct, ShopKey} from '../types/grocery';

export type ContentStoreKey = 'checkers' | 'pnp' | 'shoprite';
export type ContentCanvasFormat = 'square' | 'story';
export type ContentThemeFilter =
  | 'all'
  | 'weekend'
  | 'braai'
  | 'backtoschool'
  | 'alcohol'
  | 'staples'
  | 'fresh'
  | 'snacks'
  | 'home'
  | 'bigsave';

const FRESH_CATEGORIES = new Set<CategoryKey>(['produce', 'dairy', 'bakery', 'deli', 'frozen']);
const SNACK_CATEGORIES = new Set<CategoryKey>(['snacks', 'drinks', 'hot']);
const HOME_CATEGORIES = new Set<CategoryKey>(['household', 'baby', 'personal', 'health', 'pet']);
/** Smallest price gap (Rand) between the cheapest and dearest shop for the "Biggest savings" theme. */
export const BIG_SAVE_MIN_DIFF = 5;

export const CONTENT_TARGET_STORES: readonly ContentStoreKey[] = [
  'checkers',
  'pnp',
  'shoprite',
];

export const CONTENT_ALL_STORES: readonly ShopKey[] = [
  'checkers',
  'pnp',
  'shoprite',
  'spar',
  'woolworths',
  'makro',
  'dischem',
  'clicks',
  'takealot',
];

export const CONTENT_STORE_LABELS: Record<ShopKey, string> = {
  checkers: 'Checkers',
  pnp: 'Pick n Pay',
  shoprite: 'Shoprite',
  spar: 'SPAR',
  woolworths: 'Woolworths',
  makro: 'Makro',
  dischem: 'Dis-Chem',
  clicks: 'Clicks',
  takealot: 'Takealot',
};

export const CONTENT_SHORT_STORE_LABELS: Record<ShopKey, string> = {
  checkers: 'CHECKERS',
  pnp: 'PNP',
  shoprite: 'SHOPRITE',
  spar: 'SPAR',
  woolworths: 'WOOLIES',
  makro: 'MAKRO',
  dischem: 'DIS-CHEM',
  clicks: 'CLICKS',
  takealot: 'TAKEALOT',
};

export const CONTENT_WEBSITE_URL = 'www.grocerybuddyza.co.za';

export const CANVAS_DIMENSIONS: Record<
  ContentCanvasFormat,
  {width: number; height: number; label: string; shortLabel: string; fileTag: string}
> = {
  square: {
    width: 1080,
    height: 1080,
    label: '1080×1080 (Facebook / Instagram)',
    shortLabel: '1080×1080 · FB / IG',
    fileTag: '1080x1080',
  },
  story: {
    width: 1080,
    height: 1920,
    label: '1080×1920 (TikTok / Reels)',
    shortLabel: '1080×1920 · TikTok / Reels',
    fileTag: '1080x1920',
  },
};

export interface ContentStorePriceRow {
  store: ShopKey;
  storeLabel: string;
  price: number;
  formattedPrice: string;
  isCheapest: boolean;
  isTie: boolean;
  hasPromo?: boolean;
  promoNote?: string;
}

export interface ContentImageCandidate {
  store: ShopKey;
  rawName: string;
  explicitImages: string[];
}

export interface ContentSpecialItem {
  id: string;
  productName: string;
  sizeLabel: string;
  category: CategoryKey;
  stores: ContentStorePriceRow[];
  cheapestStores: ContentStorePriceRow[];
  lowestPrice: number;
  highestPrice: number;
  priceDiff: number;
  hasSingleWinner: boolean;
  isStaple: boolean;
  isBraai: boolean;
  isAlcohol: boolean;
  isWeekendSpecial: boolean;
  validUntilLabel: string;
  imageCandidates: ContentImageCandidate[];
}

export type ThreeStoreSpecialItem = ContentSpecialItem;

export interface ContentSpecialsOptions {
  todayIso?: string;
  shopMeta?: Partial<Record<ShopKey, {validUntil?: string; validFrom?: string}>>;
  stores?: readonly ShopKey[];
  minStores?: number;
  includeAlcohol?: boolean;
  includeOutdoorBraai?: boolean;
  includeAllCategories?: boolean;
  allowUnsizedSingleStore?: boolean;
}

export interface PlatformCaption {
  hook: string;
  caption: string;
}

export interface GeneratedCaptionsResponse {
  facebook: PlatformCaption;
  instagram: PlatformCaption;
  tiktok: PlatformCaption;
  generatedAt?: number;
}

const HARD_EXCLUDED_CATEGORIES = new Set<CategoryKey>([
  'appliances',
  'devices',
  'toys',
]);

const NON_FOOD_TRAP_RE =
  /\b(bath\s*oil|skin\s*oil|body\s*oil|massage\s*oil|hair\s*oil|baby\s*oil|beard\s*oil|essential\s*oil|motor\s*oil|engine\s*oil|tanning\s*oil|tissue\s*oil|bio-?oil|truffle|nougat|perfume|eau\s*de|mascara|lipstick)\b/i;

const MULTI_ITEM_COMBO_RE =
  /\b(combo\s*pack|hamper|buy\s+all|both\s+for|starter\s*pack)\b/i;

const STAPLE_PRIORITY_RE =
  /\b(milk|bread|loaf|eggs?|maize\s*meal|maizemeal|samp|rice|sunflower(?:\s*seed)?\s*oil|cooking\s*oil|canola\s*oil|sugar|flour|butter|margarine|baked\s*beans|beans|chutney|mayonnaise|mayo|peri[- ]?peri|rusks|cheese|yoghurt|chicken|beef|mince|boerewors|pasta|spaghetti|oats|peanut\s*butter|coffee|tea|rooibos|toilet\s*(?:paper|rolls?)|washing\s*powder|soap|toothpaste)\b/i;

const BRAAI_MEAT_RE =
  /\b(boerewors|wors|braai|steak|rump|sirloin|rib[- ]?eye|t-?bone|porterhouse|chops?|ribs?|sosaties?|kebab|burger\s*patt(?:y|ies)|pork\s*belly|lamb|beef|brisket|chicken\s*(?:braaipack|braai\s*pack|thighs?|wings?|drumsticks?|flattie|sosatie))\b/i;

const BRAAI_OUTDOOR_RE =
  /\b(braai|charcoal|briquette|briquettes|firelight(?:er|ers)?|kindling|grid|tongs|skottel|potjie|lumpwood|namchar|weber|charka)\b/i;

const BRAAI_PANTRY_RE =
  /\b(braai|boerewors|chakalaka|charcoal|briquette|firelight(?:er|ers)?|braai\s*salt|braai\s*spice|braai\s*relish|marinade|basting|sparerib|spare\s*rib|garlic\s*(?:bread|roll)|roosterkoek|braai\s*pap|krummel\s*pap|steakhouse)\b/i;

const NON_BRAAI_CONTEXT_RE =
  /\b(toothbrush|toothpaste|facial|serum|scrub|mask|cleanser|shampoo|conditioner|soap|lotion|cream|deodorant|lipstick|mascara|vinegar|wine\s*gums?|jelly\s*sweets?|gummies|candy|chocolate|biscuit|pet\s*food|dog\s*food|cat\s*food|posh\s*pets|pets?|soup|lasagne|pasta\s*sauce|(?:liquid|beef|chicken)\s*stock)\b/i;

const ALCOHOL_KEYWORD_RE =
  /\b(beer|lager|pilsner|cider|wine|merlot|cabernet|shiraz|pinotage|chenin|sauvignon|chardonnay|ros[eé]|brandy|whisky|whiskey|bourbon|gin|vodka|rum|tequila|cognac|liqueur|shooters?|aperitif|vermouth|champagne|prosecco|cap\s*classique|mcc|savanna|hunters|castle|carling\s*black\s*label|heineken|amstel|windhoek|stella\s*artois|corona|budweiser|flying\s*fish|brutal\s*fruit|smirnoff|klipdrift|richelieu|viceroy|kwv|olof\s*bergh|jameson|johnnie\s*walker|jack\s*daniel|jagermeister|amarula|gordon'?s|tanqueray|inverkroggie|bains|three\s*ships|neders?burg|nederburg|robertson\s*winery|drop\s*kick|four\s*cousins|spier|kloovenburg|tassenberg|drostdy)\b/i;

const NON_ALCOHOL_TRAP_RE =
  /\b(wine\s*gums?|vinegar|alcohol[- ]?free|non[- ]?alcoholic|0\.?0\s*%|zero\s*alcohol|dealcoholi[sz]ed|stemmed\s*glass|wine\s*glass|goblet|opener|corkscrew|glaze|sauce|marinade|flavour(?:ed)?\s*(?:crisps|chips|sauce))\b/i;

const BTS_PET_AND_JUNK_RE =
  /\b(dog|dogs|puppy|kitten|pet|pets|bird|koi|collar|leash|chewies|hoof|paws|bags\s*o'\s*wags|floor\s*polish|furniture\s*polish|wood\s*polish|car\s*polish|silver\s*polish|nexcare|bandage|elastoplast|swaddle|plush|nappy|nappies|diaper|diapers|preggy|maternity|formula|teat|dummy|pacifier|condom|lubricant|razor|tampon|sanitary|cigarette|tobacco|vape|lighter|intel|ryzen|core\s*i\d|ssd|ram\b|ddr\d|windows\s*1\d|macbook|chromebook|laptop|processor|graphics|gaming|eyeliner|eye\s*liner|eye\s*pencil|lip\s*liner|lip\s*pencil|eyebrow|brow\s*pencil|mascara|lipstick|concealer|foundation|eyeshadow|blusher|makeup|make[- ]?up|hair\s*scissors|beard\s*scissors|nail\s*scissors|kitchen\s*knife|knife\s*set|cuticle|nail\s*file|hair\s*brush|pastel\s*pink\s*brush|shampoo|conditioner|body\s*wash|perfume|cologne|eau\s*de|serum|facial|cleanser|moisturiser|deodorant|insulin|epipen|carling|johnnie\s*walker|whisky|whiskey|vodka|brandy|lager|cider|wine|beer|gin|rum|tequila)\b/i;

const BTS_STATIONERY_RE =
  /\b(pencils?|ballpoint|gel\s*pen|rollerball|fountain\s*pen|fine\s*point\s*(?:ballpoint\s*)?pens?|pens?\s*\d+[- ]?pack|bic\s+(?:clic|orange|cristal|kids|evolution)|staedtler|highlighter|markers?|kokis?|crayons?|oil\s*pastels?|soft\s*pastels?|exercise\s*books?|counter\s*books?|hardcover\s*(?:counter\s*)?books?|school\s*books?|composition\s*books?|workbooks?|textbooks?|dictionar(?:y|ies)|colouring\s*books?|exam\s*pads?|writing\s*pads?|note\s*pads?|notepads?|notebooks?|flip\s*files?|ring\s*binders?|lever\s*arch|manilla?\s*folder|display\s*book|project\s*book|book\s*covers?|plastic\s*covers?|brown\s*paper\s*roll|sticky\s*notes?|post[- ]?it|glue\s*sticks?|pritt|bostik|pva\s*glue|craft\s*glue|school\s*scissors|safety\s*scissors|blunt\s*(?:nose\s*)?scissors|rulers?|protractors?|compass(?:es)?\s*set|maths?\s*set|geometry\s*set|sharpener|erasers?|correction\s*(?:tape|fluid|pen)|tipp[- ]?ex|pencil\s*(?:case|bag|box|pouch)|scientific\s*calculator|calculator|stationery|clipboard|index\s*cards?|label\s*(?:stickers?|sheets?|pack)|name\s*labels?|chalk|whiteboard|prestik)\b/i;

const BTS_GEAR_AND_UNIFORM_RE =
  /\b(school\s*bags?|backpacks?|rucksacks?|book\s*bags?|lunch\s*box(?:es)?|lunchbox(?:es)?|lunch\s*bags?|bento|sandwich\s*box|insulated\s*lunch|water\s*bottles?|sports\s*bottles?|flask|thermos|school\s*shoes?|school\s*socks?|school\s*shirts?|school\s*uniform|school\s*jerseys?|shoe\s*polish|kiwi\s*(?:shoe|polish)|nugget\s*(?:shoe|polish))\b/i;

const BTS_EASY_MEALS_RE =
  /\b(2\s*min(?:ute)?\s*noodles?|instant\s*noodles?|maggi|indomie|cup[- ]?a[- ]?soup|baked\s*beans|pilchards?|canned\s*tuna|shredded\s*tuna|tuna\s*(?:chunks?|in\s*(?:brine|oil|water))|macaroni|spaghetti|penne|fusilli|pasta\s*sauce|two[- ]?minute|viennas?|polony|russians?|frankfurters?|fish\s*fingers?|chicken\s*nuggets?|chicken\s*burgers?|chicken\s*strips?|chicken\s*pops?|sausage\s*rolls?|corn\s*dogs?|toastie|pita|wraps?|white\s*bread|brown\s*bread|wholewheat\s*bread|seeded\s*bread|albany\s*(?:superior|everyday)|sasko|blue\s*ribbon|peanut\s*butter|apricot\s*jam|strawberry\s*jam|marmite|bovril|cheddar\s*cheese|gouda\s*cheese|edam\s*cheese|mozzarella\s*cheese|cheese\s*slices?|processed\s*cheese|yogh?urt|drinking\s*yogh?urt|juice\s*box(?:es)?|100%\s*(?:fruit\s*)?juice|fruit\s*juice|nectar\s*blend|oats|weet[- ]?bix|corn\s*flakes|cornflakes|muesli\s*bars?|cereal\s*bars?|oat\s*bars?|rusks?|crackers?|popcorn|pretzels?)\b/i;

const BTS_PRODUCE_FRUIT_RE =
  /\b(apples?|bananas?|naartjies?|mandarins?|oranges?|pears?|grapes?|plums?|peaches?|nectarines?|strawberr(?:y|ies)|blueberr(?:y|ies))\b/i;

const BTS_EASY_MEAL_EXCLUDE_RE =
  /\b(energy|monster|red\s*bull|prime|tonic|mixer|cider|spritzer|sangria|cocktail|chips?|crisps?|puffs?|puffed|cheetos|puffcorn|niknaks|naks|truda|chippa|flyers|cheese\s*cake|cheesecake|bread\s*rolls?|breadcrumbs?|shortbread|gingerbread|banana\s*bread\s*oats|spice|seasoning|stock|robertson|knorr\s*stew|biscuits?|cookies?|cake|tart|pie\s*dish|soup\s*bowl|juice\s*shot|lemon\s*juice|lime\s*juice|dairy\s*free|alternative)\b/i;

const PER_KG_RE = /\b(?:per|p\s*\/)\s*kg\b|\/\s*kg\b/i;

const KEY_FILLER_WORDS = new Set([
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
  'bottle',
  'bottles',
  'can',
  'cans',
  'tin',
  'tins',
  'jar',
  'jars',
  'bag',
  'bags',
  'box',
  'boxes',
  'tub',
  'tubs',
  'pouch',
  'sachet',
  'nrb',
  'nrbs',
  'non',
  'returnable',
  'carton',
  'case',
  'shrink',
  'multipack',
  'avg',
  'kg',
  'p',
]);

function round2(val: number): number {
  return Math.round(val * 100) / 100;
}

export function isContentAdminPath(pathname: string): boolean {
  return /^\/content\/?$/i.test(pathname.trim());
}

export function isAlcoholProduct(
  name: string,
  category?: CategoryKey
): boolean {
  if (category === 'liquor') return true;
  if (NON_ALCOHOL_TRAP_RE.test(name)) return false;
  if (
    category === 'personal' ||
    category === 'health' ||
    category === 'baby' ||
    category === 'pet' ||
    category === 'household' ||
    category === 'snacks' ||
    category === 'appliances' ||
    category === 'devices' ||
    category === 'toys'
  ) {
    return false;
  }
  return ALCOHOL_KEYWORD_RE.test(name);
}

export function isBackToSchoolProduct(
  name: string,
  category?: CategoryKey
): boolean {
  if (!name) return false;
  if (category === 'liquor' || category === 'pet' || category === 'baby') {
    return false;
  }
  const safeName = name.replace(/\bblack\s+cat\b/gi, '');
  if (BTS_PET_AND_JUNK_RE.test(safeName)) return false;

  if (BTS_STATIONERY_RE.test(safeName)) {
    // Prevent generic "bottle/label/paper" false hits in food aisles
    if (
      category === 'personal' ||
      category === 'pantry' ||
      category === 'drinks' ||
      category === 'dairy' ||
      category === 'meat' ||
      category === 'deli' ||
      category === 'produce' ||
      category === 'frozen' ||
      category === 'bakery' ||
      category === 'snacks' ||
      category === 'hot'
    ) {
      return false;
    }
    return true;
  }

  if (BTS_GEAR_AND_UNIFORM_RE.test(safeName)) {
    if (
      category === 'drinks' &&
      !/\b(water\s*bottle|sports\s*bottle|flask|thermos)\b/i.test(safeName)
    ) {
      return false;
    }
    if (category === 'pantry' || category === 'meat' || category === 'deli' || category === 'frozen' || category === 'dairy' || category === 'bakery' || category === 'produce') {
      return false;
    }
    return true;
  }

  if (category === 'produce') {
    return (
      BTS_PRODUCE_FRUIT_RE.test(safeName) &&
      !/\b(juice|nectar|cider|spritzer|sangria|drink|puree|vinegar|pie|tart|cake|muffin|crumble|dried|treats?)\b/i.test(safeName) &&
      !BTS_EASY_MEAL_EXCLUDE_RE.test(safeName)
    );
  }

  if (
    category === 'pantry' ||
    category === 'bakery' ||
    category === 'dairy' ||
    category === 'deli' ||
    category === 'meat' ||
    category === 'frozen' ||
    category === 'drinks' ||
    category === 'snacks' ||
    category === 'hot'
  ) {
    if (BTS_EASY_MEAL_EXCLUDE_RE.test(safeName)) return false;
    return BTS_EASY_MEALS_RE.test(safeName);
  }

  return false;
}

export function isBraaiProduct(
  name: string,
  category?: CategoryKey
): boolean {
  if (NON_BRAAI_CONTEXT_RE.test(name)) return false;
  if (
    category === 'personal' ||
    category === 'health' ||
    category === 'baby' ||
    category === 'pet' ||
    category === 'appliances' ||
    category === 'devices' ||
    category === 'toys' ||
    category === 'liquor'
  ) {
    return false;
  }
  if (category === 'meat') return BRAAI_MEAT_RE.test(name);
  if (category === 'outdoor') return BRAAI_OUTDOOR_RE.test(name);
  return BRAAI_PANTRY_RE.test(name);
}

export function cleanContentProductName(name: string): string {
  return cleanDisplayProductName(name)
    .replace(/\b1\s*[x×]\s*/gi, ' ')
    .replace(PER_KG_RE, ' ')
    .replace(/\bpack\s+of\b/gi, ' ')
    .replace(/\bnon[- ]?returnable\b|\bnrbs?\b/gi, ' ')
    .replace(/\bavg\.?\b/gi, ' ')
    .replace(/\(\s*[-–/]\s*[^)]*\)/g, ' ')
    .replace(/\(\s*\)/g, ' ')
    .replace(/\s*[-–/,]\s*$/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function extractContentCanonicalSize(
  name: string,
  parsedSize?: SpecialOfferInput['size'],
  allowUnsized = false
): CanonicalSizeInfo | null {
  const standard = extractCanonicalSize(name, parsedSize);
  if (standard) return standard;

  if (PER_KG_RE.test(name)) {
    return {
      key: 'mass:per-kg',
      display: 'per kg',
      kind: 'mass',
    };
  }

  if (allowUnsized) {
    return {
      key: 'unit:each',
      display: '',
      kind: 'count',
    };
  }

  return null;
}

export function buildContentComparisonKey(
  name: string,
  sizeInfo: CanonicalSizeInfo
): string {
  const cleaned = cleanContentProductName(name)
    .toLowerCase()
    .replace(/[’'`]/g, '')
    .replace(/\byoghurt\b/g, 'yogurt')
    .replace(/\bcreme\b/g, 'cream')
    .replace(/\bmaizemeal\b/g, 'maize meal')
    .replace(/\bwholewheat\b/g, 'whole wheat')
    .replace(/\bperiperi\b/g, 'peri peri')
    .replace(/\buht\b/g, 'long life')
    .replace(/\bmrs\s+h\s*s\s+balls?\b/g, 'mrs balls')
    .replace(/\bmrs\s+balls?\b/g, 'mrs balls')
    .replace(/\brobertsons\b/g, 'robertson')
    .replace(/\bbraai\s*pack\b/g, 'braaipack')
    .replace(/\bpork\s+braai\s+chops\b/g, 'pork braai chops')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

  const tokens = Array.from(
    new Set(
      cleaned
        .split(/\s+/)
        .filter((tok) => tok.length > 0 && !KEY_FILLER_WORDS.has(tok))
    )
  ).sort();

  if (tokens.length === 0) return '';
  return `${tokens.join('-')}::${sizeInfo.key}`;
}

function formatValidUntilLabel(
  offers: Partial<Record<ShopKey, SpecialOfferInput>>,
  targetStores: readonly ShopKey[],
  shopMeta?: Partial<Record<ShopKey, {validUntil?: string}>>
): string {
  const dates: string[] = [];
  for (const store of targetStores) {
    const offer = offers[store];
    if (!offer) continue;
    const d = offer.validTo || shopMeta?.[store]?.validUntil || '';
    if (/^\d{4}-\d{2}-\d{2}$/.test(d)) {
      dates.push(d);
    }
  }
  if (dates.length === 0) return 'This week’s specials';
  dates.sort();
  const short = formatShortDate(dates[0]).replace(/^0(?=\d\s)/, '');
  return `Valid until ${short}`;
}

function pickCleanestDisplayName(variants: string[]): string {
  const cleaned = variants
    .map((v) => cleanContentProductName(v))
    .filter((v) => v.length > 0);
  if (cleaned.length === 0) return variants[0] || '';
  cleaned.sort((a, b) => {
    const aDirty = /\b(jar|bottle|can|tin|pouch|pack|nrb)\b/i.test(a) ? 1 : 0;
    const bDirty = /\b(jar|bottle|can|tin|pouch|pack|nrb)\b/i.test(b) ? 1 : 0;
    if (aDirty !== bDirty) return aDirty - bDirty;
    return a.length - b.length;
  });
  return cleaned[0];
}

function buildPromoNote(offer: SpecialOfferInput, resolvedPrice: number): string | undefined {
  if (offer.multiBuy && offer.multiBuy.qty > 1) {
    const inferredCard =
      offer.card ??
      inferCardFromPromoText(offer.store, offer.multiBuy.note);
    return formatMultiBuyLabel(offer.multiBuy, inferredCard, offer.store);
  }
  if (
    offer.cardPrice !== undefined &&
    Number.isFinite(offer.cardPrice) &&
    offer.cardPrice > 0 &&
    offer.cardPrice <= resolvedPrice + 0.001 &&
    offer.cardPrice < offer.price
  ) {
    return `Promo ${formatZar(offer.cardPrice)}`;
  }
  return undefined;
}

export function buildContentSpecialsFromOffers(
  offers: SpecialOfferInput[],
  options?: ContentSpecialsOptions
): ContentSpecialItem[] {
  const todayIso = options?.todayIso || getJhbDateIso();
  const targetStores =
    options?.stores && options.stores.length > 0
      ? options.stores
      : CONTENT_ALL_STORES;
  const targetStoreSet = new Set<ShopKey>(targetStores);
  const minStores = Math.max(1, Math.min(options?.minStores ?? 2, targetStores.length));
  const includeAlcohol = options?.includeAlcohol ?? true;
  const includeOutdoorBraai = options?.includeOutdoorBraai ?? true;
  const includeAllCategories = options?.includeAllCategories ?? true;
  const allowUnsized = options?.allowUnsizedSingleStore ?? minStores === 1;

  const groups = new Map<
    string,
    {
      names: string[];
      sizeLabel: string;
      category: CategoryKey;
      hasBraaiSignal: boolean;
      hasAlcoholSignal: boolean;
      hasPromoSignal: boolean;
      byStore: Partial<Record<ShopKey, {offer: SpecialOfferInput; price: number}>>;
      allOffers: Array<{offer: SpecialOfferInput; price: number}>;
    }
  >();

  for (const offer of offers) {
    if (!offer || !targetStoreSet.has(offer.store)) continue;
    if (offer.inStock === false) continue;

    const category = offer.category || 'other';
    if (!includeAllCategories && HARD_EXCLUDED_CATEGORIES.has(category)) continue;
    if (!includeAlcohol && category === 'liquor') continue;
    if (!includeAllCategories && !includeOutdoorBraai && category === 'outdoor') continue;
    if (!includeAllCategories && NON_FOOD_TRAP_RE.test(offer.name)) continue;

    if (
      !includeAlcohol &&
      isAgeRestrictedOffer(offer.name, category, offer.isAgeRestricted)
    ) {
      continue;
    }

    if (!includeAllCategories && category === 'outdoor' && !isBraaiProduct(offer.name, category)) {
      continue;
    }

    if (
      !isSpecialCurrent(
        {validFrom: offer.validFrom, validUntil: offer.validTo},
        options?.shopMeta?.[offer.store]
          ? {validFrom: options.shopMeta[offer.store]?.validFrom || '', validUntil: options.shopMeta[offer.store]?.validUntil || '', itemCount: 0}
          : undefined,
        todayIso
      )
    ) {
      continue;
    }

    if (
      !includeAllCategories &&
      (MULTI_ITEM_COMBO_RE.test(offer.name) ||
        (/\s\+\s/.test(offer.name) && !/\(buy\s*(?:any\s*)?\d+\)/i.test(offer.name)))
    ) {
      continue;
    }

    const price = resolveSingleUnitOfferPrice(
      offer,
      includeAllCategories ? 500_000 : 5000
    );
    if (price === null) continue;

    const sizeInfo = extractContentCanonicalSize(
      offer.name,
      offer.size,
      allowUnsized
    );
    if (!sizeInfo) continue;

    const baseKey = buildContentComparisonKey(offer.name, sizeInfo);
    if (!baseKey) continue;

    // Never falsely merge two unrelated unsized items if allowUnsized matched 'unit:each'
    const key =
      sizeInfo.key === 'unit:each' && minStores === 1
        ? `${baseKey}::${offer.store}`
        : baseKey;

    let group = groups.get(key);
    if (!group) {
      group = {
        names: [],
        sizeLabel: sizeInfo.display,
        category,
        hasBraaiSignal: false,
        hasAlcoholSignal: false,
        hasPromoSignal: false,
        byStore: {},
        allOffers: [],
      };
      groups.set(key, group);
    }

    group.names.push(offer.name);
    group.allOffers.push({offer, price});
    if (isAlcoholProduct(offer.name, category)) {
      group.hasAlcoholSignal = true;
      group.category = 'liquor';
    }
    if (isBraaiProduct(offer.name, category)) {
      group.hasBraaiSignal = true;
    }
    if (buildPromoNote(offer, price) !== undefined) {
      group.hasPromoSignal = true;
    }

    const prev = group.byStore[offer.store];
    if (!prev || price < prev.price) {
      group.byStore[offer.store] = {offer, price};
    }
  }

  const results: ContentSpecialItem[] = [];

  const pushGroupResult = (
    id: string,
    matchedStores: ShopKey[],
    group: {
      names: string[];
      sizeLabel: string;
      category: CategoryKey;
      hasBraaiSignal: boolean;
      hasAlcoholSignal: boolean;
      hasPromoSignal: boolean;
      byStore: Partial<Record<ShopKey, {offer: SpecialOfferInput; price: number}>>;
      allOffers: Array<{offer: SpecialOfferInput; price: number}>;
    }
  ) => {
    const prices = matchedStores.map((s) => group.byStore[s]!.price);
    const lowestPrice = Math.min(...prices);
    const highestPrice = Math.max(...prices);
    const priceDiff = round2(highestPrice - lowestPrice);
    const cheapestCount = prices.filter((p) => p === lowestPrice).length;
    const isSingleStore = matchedStores.length === 1;
    const hasSingleWinner = !isSingleStore && cheapestCount === 1;
    const isTieForLowest = !isSingleStore && cheapestCount > 1;

    const stores: ContentStorePriceRow[] = matchedStores.map((store) => {
      const entry = group.byStore[store]!;
      const isCheapest = entry.price === lowestPrice;
      const promoNote = buildPromoNote(entry.offer, entry.price);
      return {
        store,
        storeLabel: CONTENT_STORE_LABELS[store],
        price: entry.price,
        formattedPrice: formatZar(entry.price),
        isCheapest,
        isTie: isCheapest && isTieForLowest,
        hasPromo: Boolean(promoNote),
        promoNote,
      };
    });

    if (matchedStores.length > 3) {
      stores.sort((a, b) => a.price - b.price || a.storeLabel.localeCompare(b.storeLabel));
    }

    const productName = pickCleanestDisplayName(group.names);
    const isAlcohol = group.hasAlcoholSignal || isAlcoholProduct(productName, group.category);
    const isBraai = group.hasBraaiSignal || isBraaiProduct(productName, group.category);
    const isStaple =
      !NON_FOOD_TRAP_RE.test(productName) && STAPLE_PRIORITY_RE.test(productName);
    const isWeekendSpecial =
      isBraai ||
      isAlcohol ||
      group.category === 'meat' ||
      group.category === 'drinks' ||
      group.category === 'snacks' ||
      group.category === 'deli' ||
      group.hasPromoSignal;

    const offerMap: Partial<Record<ShopKey, SpecialOfferInput>> = {};
    for (const s of matchedStores) {
      offerMap[s] = group.byStore[s]!.offer;
    }

    const sortedCandidateOffers = [...group.allOffers].sort((a, b) => {
      const aHasExplicit = Boolean(
        a.offer.imageWeb || a.offer.imageUrl || a.offer.image
      );
      const bHasExplicit = Boolean(
        b.offer.imageWeb || b.offer.imageUrl || b.offer.image
      );
      if (aHasExplicit !== bHasExplicit) return aHasExplicit ? -1 : 1;
      return a.price - b.price;
    });
    const imageCandidates: ContentImageCandidate[] = [];
    const seenCandidates = new Set<string>();
    for (const entry of sortedCandidateOffers) {
      const dedupeKey = `${entry.offer.store}:${entry.offer.name.toLowerCase().trim()}`;
      if (seenCandidates.has(dedupeKey)) continue;
      seenCandidates.add(dedupeKey);
      const explicitImages = [
        entry.offer.imageWeb,
        entry.offer.imageUrl,
        entry.offer.image,
      ].filter((u): u is string => typeof u === 'string' && u.trim().length > 0);
      imageCandidates.push({
        store: entry.offer.store,
        rawName: entry.offer.name,
        explicitImages,
      });
    }

    results.push({
      id,
      productName,
      sizeLabel: group.sizeLabel,
      category: group.category,
      stores,
      cheapestStores: stores.filter((s) => s.isCheapest),
      lowestPrice,
      highestPrice,
      priceDiff,
      hasSingleWinner,
      isStaple,
      isBraai,
      isAlcohol,
      isWeekendSpecial,
      validUntilLabel: formatValidUntilLabel(
        offerMap,
        matchedStores,
        options?.shopMeta
      ),
      imageCandidates,
    });
  };

  for (const [id, group] of groups.entries()) {
    const matchedStores = targetStores.filter((s) => Boolean(group.byStore[s]));
    if (matchedStores.length < minStores) continue;

    const prices = matchedStores.map((s) => group.byStore[s]!.price);
    const lowestPrice = Math.min(...prices);
    const highestPrice = Math.max(...prices);
    const priceDiff = round2(highestPrice - lowestPrice);
    const spreadRatio = highestPrice > 0 ? priceDiff / highestPrice : 0;

    if (matchedStores.length >= 2 && spreadRatio > MAX_PLAUSIBLE_SAVING_RATIO) {
      if (minStores === 1) {
        // Split outlier multi-store spreads into individual 1-shop spotlights
        // instead of discarding valid catalogue items.
        for (const s of matchedStores) {
          const entry = group.byStore[s]!;
          pushGroupResult(`${id}::${s}`, [s], {
            names: [entry.offer.name],
            sizeLabel: group.sizeLabel,
            category: entry.offer.category || group.category,
            hasBraaiSignal: isBraaiProduct(entry.offer.name, entry.offer.category || group.category),
            hasAlcoholSignal: isAlcoholProduct(entry.offer.name, entry.offer.category || group.category),
            hasPromoSignal: buildPromoNote(entry.offer, entry.price) !== undefined,
            byStore: {[s]: entry},
            allOffers: [entry],
          });
        }
      }
      continue;
    }

    pushGroupResult(id, matchedStores, group);
  }

  results.sort((a, b) => {
    const aMulti = a.stores.length >= 2 ? 1 : 0;
    const bMulti = b.stores.length >= 2 ? 1 : 0;
    if (aMulti !== bMulti) return bMulti - aMulti;
    if (a.hasSingleWinner !== b.hasSingleWinner) {
      return a.hasSingleWinner ? -1 : 1;
    }
    if (a.isStaple !== b.isStaple) {
      return a.isStaple ? -1 : 1;
    }
    if (b.priceDiff !== a.priceDiff) {
      return b.priceDiff - a.priceDiff;
    }
    if (b.stores.length !== a.stores.length) {
      return b.stores.length - a.stores.length;
    }
    if (a.lowestPrice !== b.lowestPrice) {
      return a.lowestPrice - b.lowestPrice;
    }
    return a.productName.localeCompare(b.productName);
  });

  return results;
}

export function buildThreeStoreSpecialsFromOffers(
  offers: SpecialOfferInput[],
  options?: {
    todayIso?: string;
    shopMeta?: Partial<Record<ShopKey, {validUntil?: string}>>;
  }
): ThreeStoreSpecialItem[] {
  return buildContentSpecialsFromOffers(offers, {
    todayIso: options?.todayIso,
    shopMeta: options?.shopMeta,
    stores: CONTENT_TARGET_STORES,
    minStores: 3,
    includeAlcohol: false,
    includeOutdoorBraai: false,
    includeAllCategories: false,
    allowUnsizedSingleStore: false,
  });
}

function mapCatalogueToOffers(
  catalogue: IndexedProduct[],
  meta: CatalogueMeta | null
): SpecialOfferInput[] {
  return catalogue.map((p) => ({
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
    validFrom: p.validFrom || meta?.shops[p.store]?.validFrom,
    validTo: p.validUntil || meta?.shops[p.store]?.validUntil,
  }));
}

export function buildContentSpecialsFromCatalogue(
  catalogue: IndexedProduct[],
  meta: CatalogueMeta | null,
  options?: ContentSpecialsOptions
): ContentSpecialItem[] {
  return buildContentSpecialsFromOffers(mapCatalogueToOffers(catalogue, meta), {
    ...options,
    shopMeta: options?.shopMeta || meta?.shops,
  });
}

export function buildThreeStoreSpecialsFromCatalogue(
  catalogue: IndexedProduct[],
  meta: CatalogueMeta | null,
  todayIso?: string
): ThreeStoreSpecialItem[] {
  return buildThreeStoreSpecialsFromOffers(mapCatalogueToOffers(catalogue, meta), {
    todayIso,
    shopMeta: meta?.shops,
  });
}

export function matchesContentTheme(
  item: ContentSpecialItem,
  theme: ContentThemeFilter
): boolean {
  switch (theme) {
    case 'all':
      return true;
    case 'weekend':
      return item.isWeekendSpecial;
    case 'braai':
      return item.isBraai;
    case 'backtoschool':
      return isBackToSchoolProduct(item.productName, item.category);
    case 'alcohol':
      return item.isAlcohol;
    case 'staples':
      return item.isStaple;
    case 'fresh':
      return FRESH_CATEGORIES.has(item.category);
    case 'snacks':
      return SNACK_CATEGORIES.has(item.category);
    case 'home':
      return HOME_CATEGORIES.has(item.category);
    case 'bigsave':
      return item.stores.length >= 2 && item.priceDiff >= BIG_SAVE_MIN_DIFF;
    default:
      return true;
  }
}

export function filterAndSortContentItems(
  items: ContentSpecialItem[],
  theme: ContentThemeFilter
): ContentSpecialItem[] {
  const filtered = items.filter((item) => matchesContentTheme(item, theme));
  if (theme === 'weekend') {
    return [...filtered].sort((a, b) => {
      const aScore = (a.isBraai ? 4 : 0) + (a.isAlcohol ? 4 : 0) + (a.hasSingleWinner ? 2 : 0) + (a.stores.some((s) => s.hasPromo) ? 1 : 0);
      const bScore = (b.isBraai ? 4 : 0) + (b.isAlcohol ? 4 : 0) + (b.hasSingleWinner ? 2 : 0) + (b.stores.some((s) => s.hasPromo) ? 1 : 0);
      if (bScore !== aScore) return bScore - aScore;
      if (b.priceDiff !== a.priceDiff) return b.priceDiff - a.priceDiff;
      return a.lowestPrice - b.lowestPrice;
    });
  }
  if (theme === 'backtoschool') {
    const score = (item: ContentSpecialItem): number => {
      const n = item.productName;
      if (BTS_STATIONERY_RE.test(n)) return 3;
      if (BTS_GEAR_AND_UNIFORM_RE.test(n)) return 2;
      return 1;
    };
    return [...filtered].sort((a, b) => {
      const sa = score(a);
      const sb = score(b);
      if (sb !== sa) return sb - sa;
      if (b.stores.length !== a.stores.length) return b.stores.length - a.stores.length;
      if (b.priceDiff !== a.priceDiff) return b.priceDiff - a.priceDiff;
      return a.lowestPrice - b.lowestPrice;
    });
  }
  if (theme === 'bigsave') {
    return [...filtered].sort((a, b) => b.priceDiff - a.priceDiff || a.lowestPrice - b.lowestPrice);
  }
  return filtered;
}

export function countStoresInContentItems(
  items: ContentSpecialItem[]
): Record<ShopKey, number> {
  const counts: Record<ShopKey, number> = {
    checkers: 0,
    pnp: 0,
    shoprite: 0,
    spar: 0,
    woolworths: 0,
    makro: 0,
    dischem: 0,
    clicks: 0,
    takealot: 0,
  };
  for (const item of items) {
    for (const s of item.stores) {
      counts[s.store] = (counts[s.store] || 0) + 1;
    }
  }
  return counts;
}

export function pickCheapestOfTheWeek(
  items: ContentSpecialItem[]
): ContentSpecialItem | null {
  if (!items || items.length === 0) return null;
  const sorted = [...items].sort((a, b) => {
    const aMulti = a.stores.length >= 2 ? 1 : 0;
    const bMulti = b.stores.length >= 2 ? 1 : 0;
    if (aMulti !== bMulti) return bMulti - aMulti;
    if (a.hasSingleWinner !== b.hasSingleWinner) {
      return a.hasSingleWinner ? -1 : 1;
    }
    if (a.isStaple !== b.isStaple) {
      return a.isStaple ? -1 : 1;
    }
    if (b.priceDiff !== a.priceDiff) {
      return b.priceDiff - a.priceDiff;
    }
    if (a.lowestPrice !== b.lowestPrice) {
      return a.lowestPrice - b.lowestPrice;
    }
    return a.productName.localeCompare(b.productName);
  });
  return sorted[0] || null;
}

export function selectDisplayStoresForSlip(
  stores: ContentStorePriceRow[],
  maxRows = 4
): ContentStorePriceRow[] {
  if (stores.length <= maxRows) return stores;
  const sortedByPrice = [...stores].sort((a, b) => a.price - b.price);
  const picked: ContentStorePriceRow[] = [];
  const used = new Set<ShopKey>();

  // Always include cheapest first
  picked.push(sortedByPrice[0]);
  used.add(sortedByPrice[0].store);

  // Also include highest priced to highlight full spread
  const priciest = sortedByPrice[sortedByPrice.length - 1];
  if (!used.has(priciest.store) && picked.length < maxRows) {
    used.add(priciest.store);
  }

  for (const row of sortedByPrice) {
    if (picked.length >= maxRows - (used.has(priciest.store) && !picked.includes(priciest) ? 1 : 0)) {
      break;
    }
    if (!used.has(row.store)) {
      picked.push(row);
      used.add(row.store);
    }
  }

  if (!picked.includes(priciest) && picked.length < maxRows) {
    picked.push(priciest);
  }

  return picked.sort((a, b) => a.price - b.price);
}

export function extractHashtags(text: string): string[] {
  return text.match(/#[A-Za-z0-9_]+/g) || [];
}

export function enforceMaxHashtags(text: string, maxHashtags = 4): string {
  let count = 0;
  return text
    .replace(/#[A-Za-z0-9_]+/g, (tag) => {
      count += 1;
      return count <= maxHashtags ? tag : '';
    })
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

const GENERIC_BRAND_STOP_WORDS = new Set([
  'the',
  'new',
  'fresh',
  'original',
  'classic',
  'value',
  'pack',
  'combo',
  'buy',
  'save',
  'selected',
  'assorted',
  'large',
  'medium',
  'small',
  'mini',
  'family',
  'super',
  'extra',
  'full',
  'cream',
  'low',
  'fat',
  'free',
  'white',
  'brown',
  'black',
  'gold',
  'red',
  'blue',
  'green',
]);

const CATEGORY_HASHTAG_MAP: Record<string, string> = {
  pantry: '#SouthAfricanFood',
  dairy: '#SouthAfricanFood',
  meat: '#BraaiSA',
  produce: '#FreshProduceSA',
  bakery: '#FreshBreadSA',
  frozen: '#GroceryDealsSA',
  deli: '#SouthAfricanFood',
  snacks: '#SnacksSA',
  drinks: '#DrinksSA',
  hot: '#CoffeeLoversSA',
  liquor: '#DrinksSA',
  baby: '#BabyDealsSA',
  pet: '#PetCareSA',
  health: '#HealthSA',
  personal: '#BeautySA',
  household: '#HouseholdDealsSA',
  appliances: '#HomeDealsSA',
  outdoor: '#BraaiSA',
  toys: '#ToysSA',
  devices: '#TechDealsSA',
};

const STORE_HASHTAG_MAP: Record<string, string> = {
  checkers: '#Checkers',
  pnp: '#PicknPay',
  'pick n pay': '#PicknPay',
  'pick & pay': '#PicknPay',
  shoprite: '#Shoprite',
  spar: '#SPAR',
  woolworths: '#Woolworths',
  woolies: '#Woolworths',
  makro: '#Makro',
  dischem: '#DisChem',
  'dis-chem': '#DisChem',
  clicks: '#Clicks',
  takealot: '#Takealot',
};

function toPascalHashtag(raw: string): string {
  const words = raw
    .normalize('NFKD')
    .replace(/[^A-Za-z0-9\s]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return '';
  const body = words
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join('');
  return body ? `#${body}` : '';
}

function extractBrandHashtag(productName: string): string {
  const cleaned = productName
    .replace(/\b\d+(?:\.\d+)?\s*(?:ml|l|g|kg|s|pk|pack|x)\b/gi, ' ')
    .replace(/[^A-Za-z0-9'\s&-]+/g, ' ')
    .trim();
  const tokens = cleaned.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return '';

  const first = tokens[0].replace(/[^A-Za-z0-9]/g, '');
  // Keep well-known two-word brands together (e.g. White Star, Coca Cola, Black Label)
  const twoWordPrefixes = new Set([
    'white',
    'coca',
    'black',
    'blue',
    'sun',
    'pick',
    'four',
    'three',
    'old',
    'red',
    'golden',
    'la',
    'portia',
    'royal',
    'first',
  ]);
  const secondRaw = (tokens[1] || '').replace(/[^A-Za-z0-9]/g, '');
  if (
    first &&
    twoWordPrefixes.has(first.toLowerCase()) &&
    /^[A-Za-z]{2,}$/.test(secondRaw) &&
    !GENERIC_BRAND_STOP_WORDS.has(secondRaw.toLowerCase())
  ) {
    return toPascalHashtag(`${first} ${secondRaw}`);
  }

  if (!first || first.length < 2 || GENERIC_BRAND_STOP_WORDS.has(first.toLowerCase())) {
    if (secondRaw && secondRaw.length >= 2 && !GENERIC_BRAND_STOP_WORDS.has(secondRaw.toLowerCase())) {
      return toPascalHashtag(secondRaw);
    }
    return '';
  }

  return toPascalHashtag(first);
}

/**
 * Builds up to 4 popular, relevant South African hashtags covering:
 * 1) the product brand, 2) the cheapest/featured shop,
 * 3) the food/category tag, and 4) #GroceryBuddyZA.
 */
export function buildSuggestedHashtags(options: {
  productName: string;
  category?: string;
  storeLabels?: string[];
  isBraai?: boolean;
  isAlcohol?: boolean;
}): string[] {
  const tags: string[] = [];
  const seen = new Set<string>();
  const add = (tag: string) => {
    const clean = tag.trim();
    if (!clean || !/^#[A-Za-z0-9_]+$/.test(clean)) return;
    const key = clean.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    tags.push(clean);
  };

  // 1. Brand hashtag
  const brandTag = extractBrandHashtag(options.productName || '');
  if (brandTag) add(brandTag);

  // 2. Shop hashtag (first/cheapest store label)
  const firstStore = (options.storeLabels?.[0] || '').toLowerCase().trim();
  if (firstStore) {
    const mapped = STORE_HASHTAG_MAP[firstStore];
    add(mapped || toPascalHashtag(firstStore));
  }

  // 3. Food / category popular hashtag
  if (options.isBraai) {
    add('#BraaiSA');
  } else if (options.isAlcohol) {
    add('#DrinksSA');
  } else {
    const catKey = String(options.category || '').toLowerCase().trim();
    add(CATEGORY_HASHTAG_MAP[catKey] || '#GroceryDealsSA');
  }

  // 4. Community / app anchor
  add('#GroceryBuddyZA');

  return tags.slice(0, 4);
}

export function formatPlatformCopyText(copy: PlatformCaption): string {
  const hook = copy.hook.trim();
  const caption = copy.caption.trim();
  if (!hook) return caption;
  if (!caption) return hook;
  return `${hook}\n\n${caption}`;
}

export function sanitizeGeneratedCaptions(raw: unknown): GeneratedCaptionsResponse {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Record<
    string,
    unknown
  >;

  const sanitizePlatform = (key: 'facebook' | 'instagram' | 'tiktok'): PlatformCaption => {
    const entry = (obj[key] && typeof obj[key] === 'object'
      ? obj[key]
      : {}) as Record<string, unknown>;
    const hook = enforceMaxHashtags(
      typeof entry.hook === 'string' ? entry.hook : '',
      2
    );
    const caption = enforceMaxHashtags(
      typeof entry.caption === 'string' ? entry.caption : '',
      4
    );

    // Also enforce max 4 hashtags combined across hook + caption
    const hookTags = extractHashtags(hook);
    const remaining = Math.max(0, 4 - hookTags.length);
    return {
      hook,
      caption: enforceMaxHashtags(caption, remaining),
    };
  };

  return {
    facebook: sanitizePlatform('facebook'),
    instagram: sanitizePlatform('instagram'),
    tiktok: sanitizePlatform('tiktok'),
    generatedAt:
      typeof obj.generatedAt === 'number' ? obj.generatedAt : Date.now(),
  };
}

export function makePostDownloadFilename(
  productName: string,
  format: ContentCanvasFormat
): string {
  const slug =
    productName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 42) || 'weekly-special';
  return `grocery-buddy-${slug}-${CANVAS_DIMENSIONS[format].fileTag}.png`;
}

export function wrapCanvasTextLines(
  measureWidth: (text: string) => number,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [''];

  const lines: string[] = [];
  let current = '';

  for (let i = 0; i < words.length; i += 1) {
    const word = words[i];
    const candidate = current ? `${current} ${word}` : word;
    if (measureWidth(candidate) <= maxWidth || !current) {
      current = candidate;
    } else {
      lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) {
        const rest = words.slice(i).join(' ');
        if (measureWidth(rest) <= maxWidth) {
          lines.push(rest);
        } else {
          let trimmed = rest;
          while (trimmed.length > 3 && measureWidth(`${trimmed}…`) > maxWidth) {
            trimmed = trimmed.slice(0, -1).trimEnd();
          }
          lines.push(`${trimmed}…`);
        }
        return lines;
      }
    }
  }

  if (current) {
    lines.push(current);
  }
  return lines.slice(0, maxLines);
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawTornReceiptPaper(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  toothHeight: number,
  teethCount: number
): void {
  const step = w / teethCount;
  ctx.beginPath();
  ctx.moveTo(x, y + toothHeight);
  for (let i = 0; i < teethCount; i += 1) {
    ctx.lineTo(x + i * step + step / 2, y);
    ctx.lineTo(x + (i + 1) * step, y + toothHeight);
  }
  ctx.lineTo(x + w, y + h - toothHeight);
  for (let i = teethCount - 1; i >= 0; i -= 1) {
    ctx.lineTo(x + i * step + step / 2, y + h);
    ctx.lineTo(x + i * step, y + h - toothHeight);
  }
  ctx.closePath();
}

function drawDashedDivider(
  ctx: CanvasRenderingContext2D,
  x1: number,
  x2: number,
  y: number,
  color: string,
  lineWidth: number
): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.setLineDash([12, 10]);
  ctx.beginPath();
  ctx.moveTo(x1, y);
  ctx.lineTo(x2, y);
  ctx.stroke();
  ctx.restore();
}

export interface ContainDrawRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function computeContainDrawRect(
  imgWidth: number,
  imgHeight: number,
  boxX: number,
  boxY: number,
  boxW: number,
  boxH: number,
  padding = 0
): ContainDrawRect {
  if (imgWidth <= 0 || imgHeight <= 0 || boxW <= 0 || boxH <= 0) {
    return {x: boxX, y: boxY, width: Math.max(0, boxW), height: Math.max(0, boxH)};
  }
  const availW = Math.max(1, boxW - padding * 2);
  const availH = Math.max(1, boxH - padding * 2);
  const scale = Math.min(availW / imgWidth, availH / imgHeight);
  const drawW = imgWidth * scale;
  const drawH = imgHeight * scale;
  return {
    x: boxX + (boxW - drawW) / 2,
    y: boxY + (boxH - drawH) / 2,
    width: drawW,
    height: drawH,
  };
}

export interface CanvasImageAttempt {
  src: string;
  crossOrigin?: 'anonymous';
}

const CANVAS_CORS_DIRECT_HOSTS = new Set([
  PRODUCT_IMAGES_HOST,
  'shampollionn.github.io',
  'grocery-buddy-za.github.io',
  'www.grocerybuddyza.co.za',
  'grocerybuddyza.co.za',
  'images.openfoodfacts.org',
  'images.openbeautyfacts.org',
]);

export function buildCanvasImageAttemptUrls(
  urls: string[],
  makeProxyUrl?: (url: string) => string | null,
  currentOriginHost?: string
): CanvasImageAttempt[] {
  const attempts: CanvasImageAttempt[] = [];
  const seen = new Set<string>();

  const push = (src: string | null | undefined, crossOrigin?: 'anonymous') => {
    if (!src) return;
    const trimmed = src.trim();
    if (!trimmed || seen.has(trimmed)) return;
    seen.add(trimmed);
    attempts.push(crossOrigin ? {src: trimmed, crossOrigin} : {src: trimmed});
  };

  for (const raw of urls) {
    const trimmed = String(raw || '').trim();
    if (!trimmed) continue;
    if (trimmed.startsWith('/') || /^data:image\//i.test(trimmed)) {
      push(trimmed);
      continue;
    }
    if (!/^https?:\/\//i.test(trimmed)) continue;

    let hostname = '';
    try {
      hostname = new URL(trimmed).hostname.toLowerCase();
    } catch {
      continue;
    }

    const isDirectCorsSafe =
      CANVAS_CORS_DIRECT_HOSTS.has(hostname) ||
      (Boolean(currentOriginHost) && hostname === currentOriginHost?.toLowerCase());

    if (isDirectCorsSafe) {
      push(trimmed, 'anonymous');
      if (makeProxyUrl) {
        push(makeProxyUrl(trimmed), 'anonymous');
      }
    } else if (makeProxyUrl) {
      // Proxy external retailer CDNs through same-origin /api/image-proxy so
      // drawing onto <canvas> never taints PNG export or logs CORS errors.
      const proxied = makeProxyUrl(trimmed);
      if (proxied) {
        push(proxied, 'anonymous');
      }
    }
  }

  return attempts;
}

function drawFramedProductPhoto(
  ctx: CanvasRenderingContext2D,
  productImage: HTMLImageElement,
  boxX: number,
  boxY: number,
  boxW: number,
  boxH: number,
  radius: number,
  padding: number
): void {
  ctx.save();
  ctx.shadowColor = 'rgba(17, 17, 17, 0.1)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 6;
  ctx.fillStyle = '#FFFFFF';
  drawRoundedRectPath(ctx, boxX, boxY, boxW, boxH, radius);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.strokeStyle = 'rgba(17, 17, 17, 0.18)';
  ctx.lineWidth = 2;
  drawRoundedRectPath(ctx, boxX, boxY, boxW, boxH, radius);
  ctx.stroke();
  ctx.restore();

  const rect = computeContainDrawRect(
    productImage.naturalWidth,
    productImage.naturalHeight,
    boxX,
    boxY,
    boxW,
    boxH,
    padding
  );

  ctx.save();
  drawRoundedRectPath(ctx, boxX + 2, boxY + 2, boxW - 4, boxH - 4, Math.max(4, radius - 2));
  ctx.clip();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(productImage, rect.x, rect.y, rect.width, rect.height);
  ctx.restore();
}

export function renderTillSlipPostCanvas(
  canvas: HTMLCanvasElement,
  item: ContentSpecialItem | null,
  format: ContentCanvasFormat,
  productImage?: HTMLImageElement | null
): void {
  const {width, height} = CANVAS_DIMENSIONS[format];
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const isStory = format === 'story';
  const YELLOW = '#FFD600';
  const INK = '#111111';
  const PAPER = '#FFFDF7';
  const PAPER_BADGE = '#F4F1E8';
  const CRIMSON = '#B91C1C';
  const MUTED_INK = '#3F3F46';

  const DISPLAY_FONT =
    '"Bricolage Grotesque", "Outfit", ui-sans-serif, system-ui, sans-serif';
  const MONO_FONT = '"JetBrains Mono", ui-monospace, SFMono-Regular, monospace';
  const SANS_FONT =
    '"Plus Jakarta Sans", ui-sans-serif, system-ui, sans-serif';

  // 1. Yellow flyer canvas background
  ctx.fillStyle = YELLOW;
  ctx.fillRect(0, 0, width, height);

  // Subtle decorative receipt grid marks along side margins for crisp print texture
  ctx.save();
  ctx.fillStyle = 'rgba(17, 17, 17, 0.06)';
  const dotStep = 44;
  for (let gx = 28; gx < width; gx += dotStep) {
    for (let gy = 28; gy < height; gy += dotStep) {
      ctx.fillRect(gx, gy, 3, 3);
    }
  }
  ctx.restore();

  // Outer crisp ink frame inset
  const frameInset = 24;
  ctx.save();
  ctx.strokeStyle = 'rgba(17, 17, 17, 0.14)';
  ctx.lineWidth = 3;
  drawRoundedRectPath(
    ctx,
    frameInset,
    frameInset,
    width - frameInset * 2,
    height - frameInset * 2,
    24
  );
  ctx.stroke();
  ctx.restore();

  // Footer band geometry (fixed at bottom)
  const footerHeight = isStory ? 180 : 126;
  const footerY = height - footerHeight;

  // Top header block
  const headerTop = isStory ? 148 : 54;
  const contentPadX = 76;

  // GB mark + brand tagline
  ctx.save();
  const badgeSize = isStory ? 54 : 46;
  ctx.fillStyle = INK;
  drawRoundedRectPath(ctx, contentPadX, headerTop, badgeSize, badgeSize, 12);
  ctx.fill();

  ctx.fillStyle = YELLOW;
  ctx.font = `900 ${isStory ? 24 : 21}px ${DISPLAY_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('GB', contentPadX + badgeSize / 2, headerTop + badgeSize / 2 + 1);

  ctx.fillStyle = INK;
  ctx.textAlign = 'left';
  ctx.font = `700 ${isStory ? 24 : 20}px ${MONO_FONT}`;
  const headerSub = item?.isAlcohol
    ? 'GROCERY BUDDY ZA · 18+ TILL CHECK'
    : item?.isBraai
      ? 'GROCERY BUDDY ZA · WEEKEND BRAAI CHECK'
      : 'GROCERY BUDDY ZA · WEEKLY TILL CHECK';
  ctx.fillText(
    headerSub,
    contentPadX + badgeSize + 18,
    headerTop + badgeSize / 2 + 1
  );
  ctx.restore();

  // Punchy yellow-sheet flyer headline
  const headlineY = headerTop + (isStory ? 84 : 68);
  ctx.save();
  ctx.fillStyle = INK;
  ctx.font = `800 ${isStory ? 62 : 48}px ${DISPLAY_FONT}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  let headlineLine = "WHO'S CHEAPEST THIS WEEK?";
  if (item && item.stores.length === 1) {
    headlineLine = item.isBraai
      ? 'WEEKEND BRAAI SPECIAL'
      : 'WEEKEND SPECIAL SPOTLIGHT';
  } else if (item && item.priceDiff === 0) {
    headlineLine = 'SAME TILL PRICE CHECK';
  } else if (item && item.isBraai) {
    headlineLine = 'WEEKEND BRAAI TILL CHECK';
  }
  ctx.fillText(headlineLine, contentPadX, headlineY);
  ctx.restore();

  // Till-slip receipt geometry
  const slipX = isStory ? 72 : 78;
  const slipW = width - slipX * 2;
  const slipTop = headlineY + (isStory ? 102 : 76);
  const slipBottomGap = isStory ? 110 : 40;
  const slipH = footerY - slipTop - slipBottomGap;
  const toothH = 18;
  const teethCount = 26;

  // Draw till-slip shadow + warm thermal paper
  ctx.save();
  ctx.shadowColor = 'rgba(17, 17, 17, 0.24)';
  ctx.shadowBlur = 34;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 18;
  ctx.fillStyle = PAPER;
  drawTornReceiptPaper(ctx, slipX, slipTop, slipW, slipH, toothH, teethCount);
  ctx.fill();
  ctx.restore();

  // Crisp subtle paper border
  ctx.save();
  ctx.strokeStyle = 'rgba(17, 17, 17, 0.12)';
  ctx.lineWidth = 2;
  drawTornReceiptPaper(ctx, slipX, slipTop, slipW, slipH, toothH, teethCount);
  ctx.stroke();
  ctx.restore();

  const innerPadX = 48;
  const innerX = slipX + innerPadX;
  const innerRight = slipX + slipW - innerPadX;
  const innerW = innerRight - innerX;

  if (!item) {
    ctx.save();
    ctx.fillStyle = INK;
    ctx.font = `700 34px ${MONO_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(
      'Loading current specials…',
      width / 2,
      slipTop + slipH / 2
    );
    ctx.restore();
  } else {
    const displayStores = selectDisplayStoresForSlip(item.stores, 4);
    const storeHeaderText =
      item.stores.length > 4
        ? `${displayStores
            .slice(0, 3)
            .map((s) => CONTENT_SHORT_STORE_LABELS[s.store])
            .join(' · ')} +${item.stores.length - 3}`
        : displayStores
            .map((s) => CONTENT_SHORT_STORE_LABELS[s.store])
            .join(' · ');

    // Slip header strip
    const metaY = slipTop + toothH + (isStory ? 44 : 30);
    ctx.save();
    ctx.fillStyle = MUTED_INK;
    ctx.font = `700 ${isStory ? 21 : 18}px ${MONO_FONT}`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    const validText = item.validUntilLabel.toUpperCase();
    const validW = ctx.measureText(validText).width;
    ctx.fillText(validText, innerRight, metaY);

    ctx.textAlign = 'left';
    const maxStoreHeaderW = innerW - validW - 24;
    let fittedStoreHeader = storeHeaderText;
    while (
      fittedStoreHeader.length > 6 &&
      ctx.measureText(fittedStoreHeader).width > maxStoreHeaderW
    ) {
      fittedStoreHeader = fittedStoreHeader.slice(0, -2).trimEnd() + '…';
    }
    ctx.fillText(fittedStoreHeader, innerX, metaY);
    ctx.restore();

    const div1Y = metaY + (isStory ? 44 : 34);
    drawDashedDivider(ctx, innerX, innerRight, div1Y, 'rgba(17, 17, 17, 0.25)', 3);

    // Product Name + Size badge + optional framed Product Photo
    const hasProductImage = Boolean(
      productImage &&
        productImage.complete &&
        productImage.naturalWidth > 0 &&
        productImage.naturalHeight > 0
    );

    let titleBlockBottom: number;

    if (hasProductImage && productImage) {
      if (isStory) {
        // Story (1080x1920): large centered hero product showcase above centered title & size pill
        const photoSize = 248;
        const photoX = (width - photoSize) / 2;
        const photoY = div1Y + 28;
        drawFramedProductPhoto(
          ctx,
          productImage,
          photoX,
          photoY,
          photoSize,
          photoSize,
          22,
          16
        );

        const titleY = photoY + photoSize + 24;
        const titleFontSize = 42;
        const titleLineHeight = 50;
        ctx.save();
        ctx.font = `800 ${titleFontSize}px ${DISPLAY_FONT}`;
        const titleLines = wrapCanvasTextLines(
          (txt) => ctx.measureText(txt).width,
          item.productName,
          innerW - 24,
          2
        );
        ctx.fillStyle = INK;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        titleLines.forEach((line, idx) => {
          ctx.fillText(line, width / 2, titleY + idx * titleLineHeight);
        });
        ctx.restore();

        const badgesY = titleY + titleLines.length * titleLineHeight + 14;
        const pillH = 44;
        const badges: Array<{text: string; bg: string; border: string; ink: string}> = [];
        if (item.sizeLabel) {
          badges.push({
            text: item.sizeLabel,
            bg: PAPER_BADGE,
            border: 'rgba(17, 17, 17, 0.35)',
            ink: INK,
          });
        }
        if (item.isAlcohol) {
          badges.push({
            text: '18+ ONLY',
            bg: '#FEF2F2',
            border: 'rgba(185, 28, 28, 0.45)',
            ink: CRIMSON,
          });
        }

        if (badges.length > 0) {
          ctx.save();
          ctx.font = `700 22px ${MONO_FONT}`;
          const badgeMetrics = badges.map((b) => ({
            ...b,
            w: Math.ceil(ctx.measureText(b.text).width) + 32,
          }));
          const gap = 12;
          const totalBadgesW =
            badgeMetrics.reduce((acc, b) => acc + b.w, 0) +
            gap * (badgeMetrics.length - 1);
          let bx = (width - totalBadgesW) / 2;
          for (const b of badgeMetrics) {
            ctx.fillStyle = b.bg;
            ctx.strokeStyle = b.border;
            ctx.lineWidth = 2.5;
            drawRoundedRectPath(ctx, bx, badgesY, b.w, pillH, 10);
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = b.ink;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(b.text, bx + b.w / 2, badgesY + pillH / 2 + 1);
            bx += b.w + gap;
          }
          ctx.restore();
          titleBlockBottom = badgesY + pillH;
        } else {
          titleBlockBottom = titleY + titleLines.length * titleLineHeight;
        }
      } else {
        // Square (1080x1080): crisp framed product photo on left + title & size pills on right
        const photoSize = 136;
        const photoX = innerX;
        const photoY = div1Y + 20;
        drawFramedProductPhoto(
          ctx,
          productImage,
          photoX,
          photoY,
          photoSize,
          photoSize,
          16,
          10
        );

        const textX = photoX + photoSize + 24;
        const textMaxW = innerRight - textX;
        const titleY = photoY + 2;
        const titleFontSize = 34;
        const titleLineHeight = 42;

        ctx.save();
        ctx.font = `800 ${titleFontSize}px ${DISPLAY_FONT}`;
        const titleLines = wrapCanvasTextLines(
          (txt) => ctx.measureText(txt).width,
          item.productName,
          textMaxW,
          item.sizeLabel || item.isAlcohol ? 2 : 3
        );
        ctx.fillStyle = INK;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        titleLines.forEach((line, idx) => {
          ctx.fillText(line, textX, titleY + idx * titleLineHeight);
        });
        ctx.restore();

        const badgesY = titleY + titleLines.length * titleLineHeight + 10;
        const pillH = 38;
        const badges: Array<{text: string; bg: string; border: string; ink: string}> = [];
        if (item.sizeLabel) {
          badges.push({
            text: item.sizeLabel,
            bg: PAPER_BADGE,
            border: 'rgba(17, 17, 17, 0.35)',
            ink: INK,
          });
        }
        if (item.isAlcohol) {
          badges.push({
            text: '18+',
            bg: '#FEF2F2',
            border: 'rgba(185, 28, 28, 0.45)',
            ink: CRIMSON,
          });
        }

        let rightColumnBottom = titleY + titleLines.length * titleLineHeight;
        if (badges.length > 0) {
          ctx.save();
          ctx.font = `700 20px ${MONO_FONT}`;
          let bx = textX;
          for (const b of badges) {
            const bw = Math.ceil(ctx.measureText(b.text).width) + 28;
            ctx.fillStyle = b.bg;
            ctx.strokeStyle = b.border;
            ctx.lineWidth = 2;
            drawRoundedRectPath(ctx, bx, badgesY, bw, pillH, 9);
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = b.ink;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(b.text, bx + bw / 2, badgesY + pillH / 2 + 1);
            bx += bw + 10;
          }
          ctx.restore();
          rightColumnBottom = badgesY + pillH;
        }

        titleBlockBottom = Math.max(photoY + photoSize, rightColumnBottom);
      }
    } else {
      const titleY = div1Y + (isStory ? 38 : 22);
      const sizeFontSize = isStory ? 25 : 21;
      let reservedSizeW = 0;
      if (item.sizeLabel) {
        ctx.save();
        ctx.font = `700 ${sizeFontSize}px ${MONO_FONT}`;
        reservedSizeW = Math.ceil(ctx.measureText(item.sizeLabel).width) + 34;
        ctx.restore();
      }

      const titleFontSize = isStory ? 44 : 36;
      const titleLineHeight = isStory ? 54 : 44;
      ctx.save();
      ctx.font = `800 ${titleFontSize}px ${DISPLAY_FONT}`;
      const titleLines = wrapCanvasTextLines(
        (txt) => ctx.measureText(txt).width,
        item.productName,
        innerW - (reservedSizeW > 0 ? reservedSizeW + 18 : 0),
        isStory ? 3 : 2
      );

      ctx.fillStyle = INK;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      titleLines.forEach((line, idx) => {
        ctx.fillText(line, innerX, titleY + idx * titleLineHeight);
      });
      ctx.restore();

      const pillH = isStory ? 50 : 42;
      if (item.sizeLabel && reservedSizeW > 0) {
        const pillW = reservedSizeW;
        const pillX = innerRight - pillW;
        const pillY = titleY + 2;
        ctx.save();
        ctx.fillStyle = PAPER_BADGE;
        ctx.strokeStyle = 'rgba(17, 17, 17, 0.35)';
        ctx.lineWidth = 2.5;
        drawRoundedRectPath(ctx, pillX, pillY, pillW, pillH, 10);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = INK;
        ctx.font = `700 ${sizeFontSize}px ${MONO_FONT}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(item.sizeLabel, pillX + pillW / 2, pillY + pillH / 2 + 1);
        ctx.restore();
      }

      titleBlockBottom =
        titleY +
        Math.max(
          titleLines.length * titleLineHeight,
          item.sizeLabel ? pillH + 6 : titleLineHeight
        );
    }

    const div2Y = titleBlockBottom + (isStory ? 24 : 16);
    drawDashedDivider(ctx, innerX, innerRight, div2Y, 'rgba(17, 17, 17, 0.25)', 3);

    // Dynamic 1..4 store rows
    const rowCount = displayStores.length;
    const slipFooterAreaH = isStory ? 166 : 110;
    const rowsStartY = div2Y + (isStory ? 32 : 18);
    const rowsEndY = slipTop + slipH - toothH - slipFooterAreaH;
    const availableRowsH = Math.max(200, rowsEndY - rowsStartY);
    const rowGap = rowCount === 4 ? (isStory ? 18 : 12) : isStory ? 26 : 16;
    const maxSingleRowH = isStory ? 200 : 140;
    const rawRowH = Math.floor((availableRowsH - rowGap * (rowCount - 1)) / rowCount);
    const rowH = Math.min(maxSingleRowH, rawRowH);
    const totalRowsBlockH = rowH * rowCount + rowGap * (rowCount - 1);
    const verticalOffset =
      rowCount < 3 ? Math.max(0, Math.floor((availableRowsH - totalRowsBlockH) / 2)) : 0;

    displayStores.forEach((row, idx) => {
      const ry = rowsStartY + verticalOffset + idx * (rowH + rowGap);

      if (row.isCheapest) {
        ctx.save();
        ctx.fillStyle = YELLOW;
        ctx.strokeStyle = INK;
        ctx.lineWidth = 4;
        drawRoundedRectPath(ctx, innerX - 6, ry, innerW + 12, rowH, 18);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      } else {
        ctx.save();
        ctx.fillStyle = '#F7F4EC';
        ctx.strokeStyle = 'rgba(17, 17, 17, 0.14)';
        ctx.lineWidth = 2;
        drawRoundedRectPath(ctx, innerX, ry, innerW, rowH, 16);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      const rowCenterY = ry + rowH / 2;
      const compact = rowCount >= 4;
      const storeFontSize = isStory ? (compact ? 31 : 35) : compact ? 25 : 29;
      const priceFontSize = isStory ? (compact ? 38 : 42) : compact ? 31 : 35;

      // Measure price first so stamp never overlaps price
      ctx.save();
      ctx.font = `${row.isCheapest ? 900 : 700} ${priceFontSize}px ${MONO_FONT}`;
      const priceW = ctx.measureText(row.formattedPrice).width;
      ctx.restore();

      // Store label
      ctx.save();
      ctx.fillStyle = row.isCheapest ? INK : MUTED_INK;
      ctx.font = `${row.isCheapest ? 800 : 700} ${storeFontSize}px ${MONO_FONT}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(row.storeLabel, innerX + 24, rowCenterY + 1);
      const storeLabelW = ctx.measureText(row.storeLabel).width;
      ctx.restore();

      // Cheapest / Tie / Special stamp next to store name if there is horizontal room
      if (row.isCheapest) {
        const badgeText =
          rowCount === 1 ? 'SPECIAL' : row.isTie ? 'SAME PRICE' : 'CHEAPEST';
        const stampX = innerX + 24 + storeLabelW + 16;
        ctx.save();
        ctx.font = `900 ${isStory ? (compact ? 18 : 20) : compact ? 15 : 17}px ${MONO_FONT}`;
        const textW = ctx.measureText(badgeText).width;
        const stampW = textW + 22;
        const stampH = isStory ? (compact ? 36 : 42) : compact ? 28 : 34;

        if (stampX + stampW < innerRight - 24 - priceW - 14) {
          ctx.translate(stampX + stampW / 2, rowCenterY);
          ctx.rotate(row.isTie ? -0.02 : -0.04);
          ctx.fillStyle = row.isTie ? INK : PAPER;
          ctx.strokeStyle = row.isTie ? INK : CRIMSON;
          ctx.lineWidth = 3.5;
          drawRoundedRectPath(ctx, -stampW / 2, -stampH / 2, stampW, stampH, 6);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = row.isTie ? YELLOW : CRIMSON;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(badgeText, 0, 1);
        }
        ctx.restore();
      }

      // Price on right
      ctx.save();
      ctx.fillStyle = INK;
      ctx.font = `${row.isCheapest ? 900 : 700} ${priceFontSize}px ${MONO_FONT}`;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(row.formattedPrice, innerRight - 22, rowCenterY + 1);
      ctx.restore();
    });

    // Bottom till-slip summary inside receipt
    const div3Y = rowsEndY + (isStory ? 28 : 16);
    drawDashedDivider(ctx, innerX, innerRight, div3Y, 'rgba(17, 17, 17, 0.25)', 3);

    const slipBottomY = div3Y + (slipTop + slipH - toothH - div3Y) / 2;
    ctx.save();
    ctx.textBaseline = 'middle';
    if (displayStores.length === 1) {
      const only = displayStores[0];
      ctx.fillStyle = INK;
      ctx.font = `800 ${isStory ? 25 : 21}px ${MONO_FONT}`;
      ctx.textAlign = 'left';
      ctx.fillText(
        `${only.storeLabel.toUpperCase()} SPECIAL`,
        innerX,
        slipBottomY
      );

      ctx.fillStyle = CRIMSON;
      ctx.font = `900 ${isStory ? 48 : 38}px ${MONO_FONT}`;
      ctx.textAlign = 'right';
      ctx.fillText(only.formattedPrice, innerRight, slipBottomY);
    } else if (item.hasSingleWinner && item.cheapestStores[0]) {
      const winner = item.cheapestStores[0];
      ctx.fillStyle = INK;
      ctx.font = `800 ${isStory ? 25 : 21}px ${MONO_FONT}`;
      ctx.textAlign = 'left';
      ctx.fillText(
        `CHEAPEST AT ${winner.storeLabel.toUpperCase()}`,
        innerX,
        slipBottomY
      );

      ctx.fillStyle = CRIMSON;
      ctx.font = `900 ${isStory ? 48 : 38}px ${MONO_FONT}`;
      ctx.textAlign = 'right';
      ctx.fillText(winner.formattedPrice, innerRight, slipBottomY);
    } else {
      ctx.fillStyle = INK;
      ctx.font = `800 ${isStory ? 25 : 21}px ${MONO_FONT}`;
      ctx.textAlign = 'left';
      ctx.fillText(
        item.priceDiff === 0
          ? `ALL ${item.stores.length} STORES SAME PRICE`
          : 'TIED CHEAPEST TILL',
        innerX,
        slipBottomY
      );

      ctx.fillStyle = INK;
      ctx.font = `900 ${isStory ? 44 : 36}px ${MONO_FONT}`;
      ctx.textAlign = 'right';
      ctx.fillText(formatZar(item.lowestPrice), innerRight, slipBottomY);
    }
    ctx.restore();
  }

  // Ink-black bottom bar with website URL
  ctx.save();
  ctx.fillStyle = INK;
  ctx.fillRect(0, footerY, width, footerHeight);

  ctx.fillStyle = YELLOW;
  ctx.font = `800 ${isStory ? 40 : 34}px ${MONO_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(
    CONTENT_WEBSITE_URL,
    width / 2,
    footerY + (isStory ? footerHeight * 0.38 : footerHeight * 0.39)
  );

  ctx.fillStyle = '#E4E4E7';
  ctx.font = `600 ${isStory ? 21 : 17}px ${SANS_FONT}`;
  const footerSub = item?.isAlcohol
    ? '18+ Only · Enjoy responsibly · Compare all 8 SA supermarkets'
    : 'Compare all 8 SA supermarkets in seconds';
  ctx.fillText(
    footerSub,
    width / 2,
    footerY + (isStory ? footerHeight * 0.68 : footerHeight * 0.7)
  );
  ctx.restore();
}
