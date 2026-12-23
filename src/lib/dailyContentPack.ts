import {formatShortDate, formatZar} from './format';
import {APP_TAG, MAX_TAGS, buildHashtagPlan, buildBasketHashtagPlan} from './contentHashtags';
import {
  CONTENT_STORE_LABELS,
  buildContentComparisonKey,
  cleanContentProductName,
  enforceMaxHashtags,
  extractContentCanonicalSize,
  extractHashtags,
} from './contentPost';
import type {CatalogueMeta, CategoryKey, IndexedProduct, ShopKey} from '../types/grocery';

export type DailyPackSlotId =
  | 'price_gap'
  | 'hero_deal'
  | 'family_basket'
  | 'guess_the_price'
  | 'deadline';

export type DailyPackFormat = 'feed' | 'tiktok';
export type DailyPackPlatform = 'tiktok' | 'facebook' | 'instagram' | 'whatsapp';
export type DailyPackLayoutVariant = 'hero_center' | 'editorial_split';
export type DailyPackThemeId =
  | 'deep_green_lime'
  | 'navy_yellow'
  | 'white_red'
  | 'black_orange';

export interface DailyPackTheme {
  id: DailyPackThemeId;
  label: string;
  bg: string;
  bgAccent: string;
  text: string;
  muted: string;
  accent: string;
  accentText: string;
  cardBg: string;
  cardBorder: string;
  badgeBg: string;
  badgeText: string;
}

export const DAILY_PACK_THEMES: readonly DailyPackTheme[] = [
  {
    id: 'deep_green_lime',
    label: 'Deep Green / Lime',
    bg: '#083D2B',
    bgAccent: '#0D563D',
    text: '#FFFFFF',
    muted: '#CBE5D9',
    accent: '#C4F135',
    accentText: '#08291C',
    cardBg: '#FFFFFF',
    cardBorder: 'rgba(196, 241, 53, 0.45)',
    badgeBg: '#C4F135',
    badgeText: '#08291C',
  },
  {
    id: 'navy_yellow',
    label: 'Navy / Yellow',
    bg: '#0B1F3A',
    bgAccent: '#133059',
    text: '#FFFFFF',
    muted: '#C8D6EA',
    accent: '#FFD426',
    accentText: '#0B1F3A',
    cardBg: '#FFFFFF',
    cardBorder: 'rgba(255, 212, 38, 0.45)',
    badgeBg: '#FFD426',
    badgeText: '#0B1F3A',
  },
  {
    id: 'white_red',
    label: 'White / Red',
    bg: '#FBFBF9',
    bgAccent: '#F2F0EA',
    text: '#141414',
    muted: '#52525B',
    accent: '#C81E2B',
    accentText: '#FFFFFF',
    cardBg: '#FFFFFF',
    cardBorder: 'rgba(20, 20, 20, 0.14)',
    badgeBg: '#C81E2B',
    badgeText: '#FFFFFF',
  },
  {
    id: 'black_orange',
    label: 'Black / Orange',
    bg: '#101012',
    bgAccent: '#1C1C21',
    text: '#FFFFFF',
    muted: '#C9C9D1',
    accent: '#FF6B1A',
    accentText: '#101012',
    cardBg: '#FFFFFF',
    cardBorder: 'rgba(255, 107, 26, 0.45)',
    badgeBg: '#FF6B1A',
    badgeText: '#101012',
  },
];

export const DAILY_PACK_FORMATS: Record<
  DailyPackFormat,
  {
    width: number;
    height: number;
    label: string;
    shortLabel: string;
    safeTop: number;
    safeBottom: number;
    safeLeft: number;
    safeRight: number;
  }
> = {
  feed: {
    width: 1080,
    height: 1350,
    label: '1080×1350 (FB / IG / WA)',
    shortLabel: '1080×1350',
    safeTop: 64,
    safeBottom: 64,
    safeLeft: 64,
    safeRight: 64,
  },
  tiktok: {
    width: 1080,
    height: 1920,
    label: '1080×1920 (TikTok)',
    shortLabel: '1080×1920',
    safeTop: 168,
    safeBottom: 340,
    safeLeft: 68,
    safeRight: 168,
  },
};

export const DAILY_PACK_SLOT_META: Record<
  DailyPackSlotId,
  {time: string; title: string; defaultThemeId: DailyPackThemeId}
> = {
  price_gap: {time: '07:00', title: 'Price Gap', defaultThemeId: 'deep_green_lime'},
  hero_deal: {time: '10:00', title: 'Hero Deal', defaultThemeId: 'white_red'},
  family_basket: {time: '13:00', title: 'Family Basket', defaultThemeId: 'navy_yellow'},
  guess_the_price: {time: '16:00', title: 'Guess the Price', defaultThemeId: 'black_orange'},
  deadline: {time: '19:00', title: 'Deadline', defaultThemeId: 'white_red'},
};

export const DAILY_PACK_ORDER: readonly DailyPackSlotId[] = [
  'price_gap',
  'hero_deal',
  'family_basket',
  'guess_the_price',
  'deadline',
];

export const DAILY_PACK_VIDEO_SLOTS: ReadonlySet<DailyPackSlotId> = new Set<DailyPackSlotId>([
  'price_gap',
  'family_basket',
  'deadline',
]);

export function isDailyPackVideoSlot(slotId: DailyPackSlotId): boolean {
  return DAILY_PACK_VIDEO_SLOTS.has(slotId);
}

export const DAILY_PACK_FOOTER_URL = 'grocerybuddyza.co.za';
export const DAILY_PACK_TRACKING_BASE_URL = 'https://www.grocerybuddyza.co.za/';
export const DAILY_PACK_DISCLAIMER = 'Check in store. Not sponsored.';

/**
 * Builds a cookie-free tracked link unique to each social platform and daily post type.
 * Contains no personal information — only allowlisted source/campaign tags.
 */
export function buildDailyPostTrackingUrl(
  platform: DailyPackPlatform,
  slotId: DailyPackSlotId,
  baseUrl = DAILY_PACK_TRACKING_BASE_URL
): string {
  const cleanBase = (baseUrl || DAILY_PACK_TRACKING_BASE_URL).replace(/\?.*$/, '');
  const params = new URLSearchParams({
    utm_source: platform,
    utm_medium: 'social',
    utm_campaign: `daily_${slotId}`,
    ref: platform,
  });
  return `${cleanBase}?${params.toString()}`;
}
export const PACK_HISTORY_STORAGE_KEY = 'gb_za_daily_pack_history_v1';
export const PACK_POSTED_STORAGE_KEY = 'gb_za_daily_pack_posted_v1';
export const PACK_NO_REPEAT_DAYS = 7;

export interface DailyPackPostedState {
  dateIso: string;
  postedSlotIds: DailyPackSlotId[];
}

export function readPostedPackSlots(todayIso: string): Set<DailyPackSlotId> {
  if (typeof window === 'undefined' || !window.localStorage) return new Set();
  try {
    const raw = window.localStorage.getItem(PACK_POSTED_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw) as Partial<DailyPackPostedState>;
    if (!parsed || parsed.dateIso !== todayIso || !Array.isArray(parsed.postedSlotIds)) {
      return new Set();
    }
    const valid = parsed.postedSlotIds.filter((id): id is DailyPackSlotId =>
      DAILY_PACK_ORDER.includes(id as DailyPackSlotId)
    );
    return new Set(valid);
  } catch {
    return new Set();
  }
}

export function writePostedPackSlots(todayIso: string, posted: Set<DailyPackSlotId>): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    const payload: DailyPackPostedState = {
      dateIso: todayIso,
      postedSlotIds: DAILY_PACK_ORDER.filter((id) => posted.has(id)),
    };
    window.localStorage.setItem(PACK_POSTED_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // ignore storage quota errors
  }
}

export function togglePostedSlot(
  current: Set<DailyPackSlotId>,
  slotId: DailyPackSlotId
): Set<DailyPackSlotId> {
  const next = new Set(current);
  if (next.has(slotId)) {
    next.delete(slotId);
  } else {
    next.add(slotId);
  }
  return next;
}

export function findNextPostDueSlotId(
  cards: ReadonlyArray<Pick<DailyPackCardData, 'slotId' | 'status'>>,
  posted: ReadonlySet<DailyPackSlotId>
): DailyPackSlotId | null {
  for (const card of cards) {
    if (card.status === 'ready' && !posted.has(card.slotId)) {
      return card.slotId;
    }
  }
  return null;
}

export function formatPackDisplayDate(todayIso: string): string {
  const ms = parseIsoUtc(todayIso);
  if (ms === null) return todayIso;
  try {
    return new Intl.DateTimeFormat('en-ZA', {
      weekday: 'long',
      day: 'numeric',
      month: 'short',
      timeZone: 'UTC',
    }).format(new Date(ms));
  } catch {
    return todayIso;
  }
}

export function countPackMediaTypes(
  cards: ReadonlyArray<Pick<DailyPackCardData, 'slotId'>>
): {videos: number; pictures: number} {
  let videos = 0;
  let pictures = 0;
  for (const card of cards) {
    if (isDailyPackVideoSlot(card.slotId)) {
      videos += 1;
    } else {
      pictures += 1;
    }
  }
  return {videos, pictures};
}

const STAPLE_CATEGORIES = new Set<CategoryKey>([
  'pantry',
  'dairy',
  'bakery',
  'meat',
  'produce',
  'frozen',
  'hot',
  'snacks',
  'drinks',
  'household',
  'personal',
  'baby',
  'deli',
]);

const FOOD_AND_DRINK_CATEGORIES = new Set<CategoryKey>([
  'pantry',
  'dairy',
  'bakery',
  'meat',
  'produce',
  'frozen',
  'hot',
  'snacks',
  'drinks',
  'deli',
]);

const FOOD_AND_HOUSEHOLD_CATEGORIES = new Set<CategoryKey>([
  ...FOOD_AND_DRINK_CATEGORIES,
  'household',
]);

const CARD_LABEL_MAP: Record<string, string> = {
  xtra: 'Xtra Savings card',
  smart_shopper: 'Smart Shopper card',
  wrewards: 'WRewards member',
  mcard: 'mCard member',
  better_rewards: 'Better Rewards member',
  clubcard: 'ClubCard member',
  vitality: 'Vitality member',
};

const ALCOHOL_FREE_RE = /\b(?:alcohol[- ]?free|non[- ]?alcoholic|0\.0\s*%|0%\s*alcohol|ginger\s+beer|root\s+beer)\b/i;
const ALCOHOL_RE =
  /\b(?:wine|beer|lager|cider|whisky|whiskey|vodka|gin|rum|brandy|tequila|liqueur|liquor|champagne|prosecco|sparkling\s+wine|merlot|cabernet|shiraz|chardonnay|sauvignon|pinotage|chenin|bourbon|cognac|scotch|spirits?|shooter|seltzer|savanna|hunters|castle\s+lite|black\s+label|heineken|stella\s+artois|amstel|carling|windhoek|smirnoff|absolut|jc\s+le\s+roux|drostdy|kwv|klipdrift|richelieu|amarula|jagermeister|hennessy|glenfiddich|jack\s+daniels)\b/i;

const APPLIANCE_OR_ELECTRONICS_RE =
  /\b(?:air\s*fryer|microwave|kettle|toaster|blender|stand\s*mixer|hand\s*mixer|steam\s*iron|garment\s*steamer|ironing\s*board|vacuum|heater|desk\s*fan|pedestal\s*fan|tower\s*fan|fridge|freezer\s+chest|washing\s*machine|tumble\s*dryer|dishwasher\s*machine|stove|gas\s*stove|electric\s*oven|pressure\s*cooker|slow\s*cooker|rice\s*cooker|grill\s*maker|sandwich\s*maker|waffle\s*maker|contact\s*grill|roaster\s*grill|rib\s*roaster|coffee\s*machine|espresso\s*machine|gas\s*braai|charcoal\s*braai|fire\s*pit|braai\s*grill|rotisserie|bbq|barbecue|burner\s+glass|drop[- ]?in|television|oled|qled|led\s+tv|smart\s+tv|soundbar|speaker|headphone|earbud|earphone|airpods|laptop|notebook|tablet|ipad|smartphone|iphone|samsung\s+galaxy|charger|usb\s*cable|power\s*bank|wi[- ]?fi\s*router|printer|camera|console|playstation|xbox|nintendo|smartwatch|lamp|light\s*bulb|led\s+bulb|extension\s*cord|multi[- ]?plug|adapter|cordless\s*drill|drill|angle\s*grinder|jigsaw|battery|batteries|electric\s+toothbrush|shaver|trimmer|hair\s*dryer|straightener|curler|diffuser|humidifier|thermoscan|thermometer|bathroom\s*scale|kitchen\s*scale|sewing\s*machine|pressure\s*washer|generator|inverter|ups|monitor|keyboard|mouse|ssd|hard\s*drive|sd\s*card|bluetooth|wireless|mini\s*led|smart\s*plug)\b|\b\d{2,4}\s*w\b|\b(?:tv|4k|uhd)\b/i;

const SUPPLEMENT_OR_TONIC_RE =
  /\b(?:chlorophyll|collagen|probiotic|prebiotic|electrolyte|protein\s*powder|whey|creatine|spirulina|moringa|matcha\s*powder|turmeric\s*powder|ginger\s*shot|beetroot\s*powder|elderberry|echinacea|ashwagandha|ginseng|acv\s*gumm|gumm(?:y|ies)|tonic|wellness\s*shot|immune\s*shot|detox|slimming|weight\s*loss|glow\s*tea|beauty\s*tea|skin\s*tea|healing\s*tea|ulcer|bloat\w*|global\s*elite|constipat\w*|liver\s*cleanse|blood\s*pressure|cholesterol|diabetes|arthritis|forever\s*aloe|aloe\s*(?:vera|peaches|berry|nectar|gel\s*drink)|green\s*tea\s*extract|liquid\s*iron|omega\s*3|multivitamin|vitamin\s*[a-z0-9]|b12|zinc|magnesium|calcium|iron\s*tonic|babalas|hangover|energy\s*shot|sausage\s*tree|umvongothi|herbal|tincture|remedy|pcos|fibroid|fertility|womb|yoni|menopause|prostate|supplements?|capsules?|tablets?)\b|\b\d+\s*mg\b/i;

const PERSONAL_CARE_RE =
  /\b(?:shampoo|conditioner|body\s*wash|body\s*lotion|body\s*butter|body\s*oil|body\s*mist|body\s*spray|moisturis\w*|serum|cleanser|toner|facial|face\s*wash|face\s*mask|face\s*cream|night\s*cream|day\s*cream|eye\s*cream|sunscreen|spf\s*\d+|perfume|eau\s*de|parfum|cologne|edt\b|edp\b|deodorant|roll[- ]?on|antiperspirant|makeup|mascara|lipstick|lip\s*gloss|foundation|concealer|eyeliner|blusher|bronzer|primer|nail\s*polish|nail\s*care|cuticle|hair\s*(?:gel|oil|spray|dye|colour|color|mask|treatment|relaxer|care|brush|mousse)|foam\s*mousse|styling\s*gel|wax\s*stick|normal\s*hair|curly\s*hair|dry\s*hair|leave[- ]?in|scalp|dandruff|keratin|argan\s*oil|castor\s*oil|essential\s*oil|wig|braids?|weave|pomade|tooth\s*brush|toothbrush|toothpaste|mouthwash|dental|floss|razor|blade\s*men|oneblade|philips\s*blade|shav(?:e|ing)|epilator|wax\s*strip|sanitary|tampon|panty\s*liner|condom|lubricant|pain\s*relief|cough|flu|allergy|ointment|eczema|skincare|beauty|cosmetic|fragrance|bath\s*salt|bubble\s*bath|hand\s*cream|foot\s*cream|lip\s*balm|cotton\s*buds?|cotton\s*pads?|cotton\s*wool|tweezers?|pumice|loofah|baby\s*lotion|baby\s*shampoo|baby\s*oil|baby\s*powder|bum\s*cream|teether|stroller|pram|leggings|bodysuit|romper|toilet\s*trainer)\b/i;

const BABY_ESSENTIAL_RE = /\b(?:napp(?:y|ies)|diapers?|baby\s*wipes?|wet\s*wipes?|swim\s*pants?|pull[- ]?ups?)\b/i;

const HOUSEHOLD_ESSENTIAL_RE =
  /\b(?:washing\s*powder|laundry|detergent|fabric\s*softener|sta[- ]?soft|comfort|omo|surf|skip|ariel|maq|dishwash\w*|sunlight|handy\s*andy|domestos|jik|bleach|toilet\s*(?:paper|tissue|roll|cleaner|block)|bath(?:room)?\s*tissue|facial\s*tissue|tissues?|paper\s*towel|kitchen\s*towel|roller\s*towel|serviette|napkin|bin\s*bag|refuse\s*bag|black\s*bag|trash\s*bag|garbage\s*bag|freezer\s*bag|zip\s*bag|ziplock|cling\s*(?:wrap|film)|foil|baking\s*paper|wax\s*paper|sponge|scourer|dish\s*cloth|cleaning\s*cloth|microfibre|floor\s*cleaner|surface\s*cleaner|multi[- ]?surface|window\s*cleaner|oven\s*cleaner|drain\s*cleaner|disinfectant|air\s*freshener|doom|insect|fly\s*spray|mosquito|matches|firelighter|charcoal|briquette|dish\s*brush|scrub\s*brush|stain\s*remover|vanish|rubber\s*gloves|cleaning\s*gloves|mop\s+refill|broom|dustpan|napp(?:y|ies)|diapers?|baby\s*wipes?|wet\s*wipes?|soap\s+powder)\b/i;

const NON_FOOD_OR_DRINK_RE =
  /\b(?:styling\s*gel|hair\s*gel|hair\s*oil|body\s*wash|shampoo|conditioner|lotion|serum|perfume|deodorant|toothpaste|toothbrush|mouthwash|detergent|bleach|dishwash\w*|toilet\s*cleaner|dog\s*food|cat\s*food|pet\s*food|litter|kitchen\s*cloths?|terry\s*cotton|tea\s*towels?|bath\s*towels?|hand\s*towels?|dish\s*cloths?|duvet|pillow|cushion|blanket)\b/i;

const CROCKERY_COOKWARE_UTENSILS_RE =
  /\b(?:bowls?|cups?|mugs?|plates?|saucers?|chopsticks?|forks?|spoons?|knives?|cutlery|crockery|cookware|bakeware|utensils?|frying\s*pans?|saucepans?|roasting\s*pans?|baking\s*pans?|grill\s*pans?|cake\s*pans?|loaf\s*pans?|muffin\s*pans?|cast\s*iron\s*pans?|non[- ]?stick\s*pans?|pan\s*sets?|pots?\s+and\s+pans?|cooking\s*pots?|stock\s*pots?|soup\s*pots?|sauce\s*pots?|ceramic\s*pots?|clay\s*pots?|enamel\s*pots?|cast\s*iron\s*pots?|pot\s*sets?|flower\s*pots?|plant\s*pots?|woks?|skillets?|teapots?|tea\s*pots?|pitchers?|carafes?|tumblers?|goblets?|wine\s*glass(?:es)?|champagne\s*flutes?|water\s*glass(?:es)?|drinking\s*glass(?:es)?|glassware|muffin\s*trays?|baking\s*trays?|cake\s*tins?|loaf\s*tins?|casserole\s*dish(?:es)?|ramekins?|platters?|serving\s*(?:dish|tray|board|spoon|bowl|set)|chopping\s*boards?|cutting\s*boards?|spatulas?|whisks?|ladles?|tongs|colanders?|strainers?|sieves?|graters?|peelers?|mashers?|rolling\s*pins?|can\s*openers?|bottle\s*openers?|corkscrews?|garlic\s*press(?:es)?|lunch\s*box(?:es)?|lunchbox(?:es)?|food\s*containers?|storage\s*containers?|flasks?|thermos|travel\s*mugs?|water\s*bottles?|sipper\s*cups?|straw\s*cups?|coasters?|placemats?|tablecloths?|oven\s*gloves?|pot\s*holders?|aprons?|milk\s*jugs?|water\s*jugs?|glass\s*jugs?|measuring\s*jugs?|maternity\s*(?:and\s*)?nursing\s*bra|toilet\s*bowl)\b/i;

const EVERYDAY_STAPLE_SPOTLIGHT_RE =
  /\b(?:maize\s*meal|mielie\s*meal|mealie\s*meal|rice|flour|sugar|oil|sunflower\s*oil|canola\s*oil|olive\s*oil|pasta|spaghetti|macaroni|penne|noodles?|oats|porridge|cereal|weet[- ]?bix|weetbix|corn\s*flakes|muesli|samp|bread|loaf|milk|amasi|maas|yoghurt|yogurt|cheese|butter|margarine|spread|eggs?|chicken|beef|pork|lamb|mince|steak|boerewors|wors|sausage|bacon|vienna|polony|ham|fish|pilchards?|tuna|hake|baked\s*beans|beans|lentils?|peanut\s*butter|jam|honey|tomato\s*sauce|mayo(?:nnaise)?|chutney|soup|stock|spice|salt|tea|rooibos|coffee|nescafe|nescafé|jacobs|douwe\s*egberts|ricoffy|frisco|juice|water|cola|soft\s*drink|potato(?:es)?|onion|tomato|carrot|apple|banana|orange|spinach|cabbage|washing\s*powder|laundry|detergent|fabric\s*softener|sta[- ]?soft|dishwash\w*|sunlight|handy\s*andy|domestos|jik|bleach|toilet\s*(?:paper|tissue|roll)|paper\s*towel|bin\s*bag|refuse\s*bag|foil|cling\s*wrap|napp(?:y|ies)|diapers?|baby\s*wipes?|sauce|ketchup|vinegar|bicarbonate|baking\s*powder|tinned|canned|peas|corn|mixed\s*veg|frozen\s*chips)\b/i;

const DRINK_CATEGORY_SET = new Set<CategoryKey>(['drinks', 'hot']);

export function isCrockeryOrCookware(
  product: Pick<IndexedProduct, 'name' | 'category'>
): boolean {
  const name = product.name || '';
  if (CROCKERY_COOKWARE_UTENSILS_RE.test(name)) return true;
  // Catch standalone "pot" / "pots" / "pan" / "pans" / "jug" / "jugs" while sparing "Pot O' Gold" food brand & "Bubble Jug" gum
  if (/\bpots?\b/i.test(name) && !/\bpot\s+o['’]?\s*gold\b/i.test(name)) return true;
  if (/\bpans?\b/i.test(name)) return true;
  if (/\bjugs?\b/i.test(name) && !/\bbubble\s*jug\b/i.test(name)) return true;
  return false;
}

export function isSupplementOrTonic(product: Pick<IndexedProduct, 'name' | 'category'>): boolean {
  if (product.category === 'health') return true;
  return SUPPLEMENT_OR_TONIC_RE.test(product.name || '');
}

export function isEverydayStapleForSpotlight(
  product: Pick<IndexedProduct, 'name' | 'category'>
): boolean {
  if (!isDailyEssentialEligible(product)) return false;
  if (isSupplementOrTonic(product)) return false;
  if (product.category === 'bakery' || product.category === 'dairy' || product.category === 'meat' || product.category === 'produce') {
    return true;
  }
  return EVERYDAY_STAPLE_SPOTLIGHT_RE.test(product.name || '');
}

export type FamilyBasketKind =
  | 'starch'
  | 'protein'
  | 'bread_dairy'
  | 'household'
  | 'produce'
  | 'pantry_other'
  | 'drinks';

export const FAMILY_BASKET_MAX_TOTAL = 600;

export function isAlcoholProduct(product: Pick<IndexedProduct, 'name' | 'category'>): boolean {
  if (product.category === 'liquor') return true;
  const name = product.name || '';
  if (ALCOHOL_FREE_RE.test(name)) return false;
  return ALCOHOL_RE.test(name);
}

/**
 * Strict eligibility for Hero Deal, Family Basket, and Guess the Price:
 * ONLY food, non-alcoholic drinks, and everyday household essentials (such as washing powder,
 * toilet paper, and nappies). Strictly excludes alcohol, personal care, appliances, and electronics.
 */
export function isDailyEssentialEligible(product: Pick<IndexedProduct, 'name' | 'category'>): boolean {
  if (isAlcoholProduct(product)) return false;
  if (isSupplementOrTonic(product)) return false;
  if (isCrockeryOrCookware(product)) return false;
  const name = product.name || '';
  if (APPLIANCE_OR_ELECTRONICS_RE.test(name)) return false;

  if (product.category === 'baby') {
    return BABY_ESSENTIAL_RE.test(name) && !PERSONAL_CARE_RE.test(name);
  }
  if (product.category === 'household') {
    if (PERSONAL_CARE_RE.test(name)) return false;
    return HOUSEHOLD_ESSENTIAL_RE.test(name);
  }
  if (FOOD_AND_DRINK_CATEGORIES.has(product.category)) {
    if (PERSONAL_CARE_RE.test(name) || NON_FOOD_OR_DRINK_RE.test(name)) return false;
    return true;
  }
  return false;
}

export function classifyFamilyBasketKind(
  product: Pick<IndexedProduct, 'name' | 'category'>
): FamilyBasketKind | null {
  if (!isDailyEssentialEligible(product)) return null;
  const name = (product.name || '').toLowerCase();

  if (product.category === 'household' || product.category === 'baby') return 'household';
  if (product.category === 'drinks') return 'drinks';
  if (product.category === 'produce') return 'produce';
  if (product.category === 'bakery' || product.category === 'dairy') return 'bread_dairy';
  if (product.category === 'meat') return 'protein';

  if (product.category === 'frozen') {
    if (/\b(?:chips|fries|potato|wedges|hash\s*brown)\b/i.test(name)) return 'starch';
    if (/\b(?:green\s*beans?|runner\s*beans?|sugar\s*snap|veg|peas|corn|broccoli|spinach|mix(?:ed)?\s*veg|cauliflower|butternut|pumpkin)\b/i.test(name)) return 'produce';
    if (/\b(?:chicken|beef|burger|patt|fish|hake|sausage|meat|prawn|nugget|finger|strips)\b/i.test(name)) return 'protein';
    return 'pantry_other';
  }
  if (/\b(?:green\s*beans?|runner\s*beans?|sugar\s*snap|mange\s*tout)\b/i.test(name)) {
    return 'produce';
  }
  if (/\b(?:maize\s*meal|mielie\s*meal|mealie\s*meal|super\s*maize|rice|pasta|spaghetti|macaroni|penne|fusilli|lasagn|noodle|flour|cake\s*flour|bread\s*flour|oats|oatmeal|porridge|muesli|cereal|weet[- ]?bix|corn\s*flakes|samp|sorghum|couscous|quinoa|potato(?:es)?)\b/i.test(name)) {
    return 'starch';
  }
  if (/\b(?:chicken|beef|pork|lamb|mutton|mince|steak|sausage|boerewors|vienna|polony|bacon|ham|egg|eggs|fish|pilchard|tuna|sardine|hake|mackarel|mackerel|baked\s*beans|butter\s*beans|sugar\s*beans|kidney\s*beans|lentil|chickpea|soya|tofu|peanut\s*butter)\b/i.test(name)) {
    return 'protein';
  }
  if (/\b(?:bread|loaf|bun|roll|wrap|pita|bagel|milk|amasi|maas|yoghurt|yogurt|cheese|butter|margarine|spread|cream)\b/i.test(name) && !/\b(?:chocolate|truffle|candy|sweet|toffee|fudge|biscuit|cookie|wafer)\b/i.test(name)) {
    return 'bread_dairy';
  }
  if (HOUSEHOLD_ESSENTIAL_RE.test(name)) {
    return 'household';
  }
  if (product.category === 'deli') return 'protein';
  if (product.category === 'hot') return 'drinks';
  return 'pantry_other';
}

const ESTIMATE_NOTE_RE =
  /\b(?:est(?:imate|imated|imates)?|approx(?:imately)?|about|typical(?:ly)?|usually|avg|average|suggested|up\s+to)\b|~/i;
const ON_SELECTED_NOTE_RE = /\bon\s+selected\b/i;
const EXPLICIT_PREV_PRICE_WITH_RAND_RE =
  /\b(?:was|reg(?:ular)?|prev(?:ious)?|non[- ]?member(?:\s*price)?)\s*:?\s*r\s*\d/i;
const MULTI_BUY_OR_COMBO_NOTE_RE =
  /\b(?:buy\s+(?:any\s+)?\d+|buy\s+bulk|for\s+r\s*\d+|combo)\b/i;
const EXPLICIT_RAND_SAVING_NOTE_RE =
  /\bsav(?:e[sd]?|ing[s]?)\s*r\s*\d|\br\s*\d+(?:[.,]\d+)?\s*off\b/i;
const PERCENTAGE_NOTE_RE = /\d+\s*%/;
const MEMBER_CARD_TEXT_RE =
  /\b(?:members?|membership|card\s*(?:holders?|price|only)?|xtra\s*savings?|smart\s*(?:shopper|price)|wrewards|mydifference|mcard|clubcard|better\s*rewards|vitality|rewards?\s*(?:price|members?))\b/i;
const EXPLICIT_MEMBER_DEAL_NOTE_RE =
  /\b(?:for\s+members|members?\s+only|member\s+price|card\s+price)\b/i;

/**
 * Returns true ONLY when the source catalogue note explicitly states:
 * - a previous price in rands (e.g. "Was R99.99", "R25 (reg R32.99)"), OR
 * - an exact rand saving (e.g. "Save R20", "Save R20 = R79.99", "R15 off").
 * Strictly rejects percentages, "on selected" notes, estimates, and multi-buy/combo notes.
 */
export function isExplicitPrevPriceOrSavingNote(note?: string | null): boolean {
  const trimmed = String(note || '').trim();
  if (!trimmed) return false;
  if (ESTIMATE_NOTE_RE.test(trimmed)) return false;
  if (ON_SELECTED_NOTE_RE.test(trimmed)) return false;
  if (EXPLICIT_PREV_PRICE_WITH_RAND_RE.test(trimmed)) return true;
  if (PERCENTAGE_NOTE_RE.test(trimmed)) return false;
  if (MULTI_BUY_OR_COMBO_NOTE_RE.test(trimmed)) return false;
  return EXPLICIT_RAND_SAVING_NOTE_RE.test(trimmed);
}

export function hasMemberCardText(product: IndexedProduct): boolean {
  const text = [
    product.name,
    product.combo?.detailText,
    product.combo?.badgeText,
    product.multiBuy?.note,
  ]
    .filter(Boolean)
    .join(' ');
  return MEMBER_CARD_TEXT_RE.test(text);
}

function hasExplicitMemberDealNote(product: IndexedProduct): boolean {
  const text = [product.combo?.detailText, product.combo?.badgeText, product.multiBuy?.note]
    .filter(Boolean)
    .join(' ');
  return EXPLICIT_MEMBER_DEAL_NOTE_RE.test(text);
}

export function formatComparePriceLabel(truth: Pick<OfferPriceTruth, 'comparePriceLabel' | 'isCardPrice'>): string {
  if (truth.comparePriceLabel === 'non-member price') return 'non-member price';
  if (truth.comparePriceLabel === 'was') return 'was';
  return truth.isCardPrice ? 'non-member price' : 'was';
}

export interface OfferPriceTruth {
  /** Single-unit standard shelf price shown when not requiring card/multi-buy. */
  shelfPrice: number;
  /** Effective displayed price for a single unit (always clearly labeled if card/member/multi-buy). */
  displayPrice: number;
  /** Explicit prior price ONLY from `wasPrice` or verified `combo.regularPrice` with an explicit saving/previous note. Never an estimate. */
  wasPrice: number | null;
  /** Label for `wasPrice`: "non-member price" for member deals, "was" otherwise. */
  comparePriceLabel: 'non-member price' | 'was' | null;
  /** True when the displayed price requires a loyalty card or membership. */
  isCardPrice: boolean;
  /** Human label such as "Xtra Savings card" or "Multi-buy (2 for R50)". */
  priceLabel: string | null;
  /** True when the source offer is a multi-buy bundle (never present bundlePrice as single price). */
  isMultiBuy: boolean;
  multiBuyNote: string | null;
  /** Real saving (only from explicit wasPrice/regularPrice or card saving vs shelfPrice). */
  realSaving: number;
  /** Valid-until ISO date (YYYY-MM-DD) from item or store metadata. */
  validUntilIso: string | null;
  validUntilLabel: string;
}

export interface PriceGapPair {
  matchBasis: 'barcode' | 'name_size';
  matchValue: string;
  cheaper: IndexedProduct;
  dearer: IndexedProduct;
  cheaperTruth: OfferPriceTruth;
  dearerTruth: OfferPriceTruth;
  diff: number;
}

export interface DailyPackPlatformCaptions {
  tiktok: string;
  facebook: string;
  instagram: string;
  whatsapp: string;
}

export interface DailyPackCardData {
  slotId: DailyPackSlotId;
  time: string;
  title: string;
  status: 'ready' | 'empty';
  emptyReason?: string;
  themeId: DailyPackThemeId;
  layoutVariant: DailyPackLayoutVariant;
  /** Main product ids used (for 7-day repeat prevention). */
  productIds: string[];
  primaryProduct?: IndexedProduct;
  primaryTruth?: OfferPriceTruth;
  /** Populated for price_gap slot (first pair for compatibility + up to 3 pairs for video) */
  pair?: PriceGapPair;
  pairs?: PriceGapPair[];
  /** Populated for family_basket slot */
  basketStore?: ShopKey;
  basketItems?: Array<{product: IndexedProduct; truth: OfferPriceTruth}>;
  basketTotal?: number;
  basketRealSaving?: number;
  /** Populated for guess_the_price slot */
  guessOptions?: number[];
  guessAnswerIndex?: number;
  /** Populated for deadline slot */
  deadlineItems?: Array<{product: IndexedProduct; truth: OfferPriceTruth}>;
  validUntilIso?: string | null;
  validUntilLabel?: string;
  captions: DailyPackPlatformCaptions;
}

export interface DailyPackHistoryEntry {
  productId: string;
  dateIso: string;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function parseIsoUtc(iso: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!m) return null;
  const ms = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Number.isFinite(ms) ? ms : null;
}

export function getOfferValidUntilIso(
  product: IndexedProduct,
  catalogueMeta: CatalogueMeta | null
): string | null {
  const raw = product.validUntil || catalogueMeta?.shops?.[product.store]?.validUntil || '';
  return /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : null;
}

/**
 * Returns the product's OWN special end date (YYYY-MM-DD), never a store-wide catalogue fallback.
 */
export function getOwnOfferValidUntilIso(product: IndexedProduct): string | null {
  const raw = String(product.validUntil || '').trim();
  const iso = raw.slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso : null;
}

export function formatValidUntilText(validUntilIsoOrLabel?: string | null): string {
  const raw = String(validUntilIsoOrLabel || '').trim();
  if (!raw || raw === 'Check in store' || raw === '—') return 'Check in store';
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return `Valid until ${formatShortDate(raw)}`;
  return `Valid until ${raw}`;
}

export function isOfferActive(
  product: IndexedProduct,
  catalogueMeta: CatalogueMeta | null,
  todayIso: string
): boolean {
  if (!product || !Number.isFinite(product.price) || product.price <= 0) return false;
  // Store-level date is still checked strictly to skip expired catalogues.
  const validUntil = getOfferValidUntilIso(product, catalogueMeta);
  if (validUntil && validUntil < todayIso) return false;
  return true;
}

/**
 * Strictly extracts single-unit price truth from catalogue fields only.
 * Never treats a 2-for/multi-buy bundle price as a single-unit price.
 * Never invents or estimates a `wasPrice`.
 * Only exposes a `validUntilIso` when it comes from that product's OWN special.
 */
export function getOfferPriceTruth(
  product: IndexedProduct,
  _catalogueMeta: CatalogueMeta | null
): OfferPriceTruth {
  const shelfPrice = round2(product.price);
  const validUntilIso = getOwnOfferValidUntilIso(product);
  const validUntilLabel = validUntilIso ? formatShortDate(validUntilIso) : 'Check in store';

  const mb = product.multiBuy;
  const hasMultiBuy = Boolean(mb && mb.qty > 1 && Number.isFinite(mb.bundlePrice) && mb.bundlePrice > 0);

  const hasLowerCardPrice = Boolean(
    product.card &&
      Number.isFinite(product.cardPrice) &&
      product.cardPrice > 0 &&
      product.cardPrice < shelfPrice - 0.005
  );
  const hasCardText = Boolean(
    (product.card && hasMemberCardText(product)) || hasExplicitMemberDealNote(product)
  );
  const cardLabel = product.card
    ? CARD_LABEL_MAP[product.card] || 'Member / card price'
    : hasCardText
      ? 'Member price'
      : null;

  // Never show a multi-buy bundle price as a single price.
  // If singlePrice is provided, show singlePrice; otherwise keep shelfPrice and show multi-buy note separately.
  let displayPrice = shelfPrice;
  let isCardPrice = false;
  let priceLabel: string | null = null;
  let multiBuyNote: string | null = null;

  if (hasMultiBuy && mb) {
    isCardPrice = hasLowerCardPrice || hasCardText;
    const bundleNote = `${mb.qty} for ${formatZar(mb.bundlePrice)} (${formatZar(
      round2(mb.bundlePrice / mb.qty)
    )} ea)`;
    multiBuyNote = cardLabel ? `${cardLabel} · ${bundleNote}` : bundleNote;
    if (mb.singlePrice && mb.singlePrice > 0) {
      displayPrice = round2(mb.singlePrice);
      priceLabel =
        isCardPrice && cardLabel
          ? `${cardLabel} · Multi-buy: ${mb.qty} for ${formatZar(mb.bundlePrice)}`
          : `Multi-buy: ${mb.qty} for ${formatZar(mb.bundlePrice)}`;
    } else {
      displayPrice = shelfPrice;
      priceLabel =
        isCardPrice && cardLabel
          ? `${cardLabel} · Multi-buy available: ${mb.qty} for ${formatZar(mb.bundlePrice)}`
          : `Multi-buy available: ${mb.qty} for ${formatZar(mb.bundlePrice)}`;
    }
  } else if ((hasLowerCardPrice || hasCardText) && cardLabel) {
    displayPrice = hasLowerCardPrice ? round2(product.cardPrice) : shelfPrice;
    isCardPrice = true;
    priceLabel = cardLabel;
  }

  // Show prior/non-member price ONLY when:
  // 1) catalogue explicitly provides `wasPrice` (and its note isn't a % or "on selected" note), OR
  // 2) `wasPrice` is missing and `combo.regularPrice` is a single-item price backed by
  //    an explicit previous rand price or exact rand saving note (never a % or "on selected" note or estimate).
  const sourceNote = String(product.combo?.detailText || '').trim();
  const noteAllowsWasPrice = !sourceNote || isExplicitPrevPriceOrSavingNote(sourceNote);
  let wasPrice: number | null = null;
  if (
    typeof product.wasPrice === 'number' &&
    Number.isFinite(product.wasPrice) &&
    product.wasPrice > displayPrice + 0.005 &&
    product.wasPrice <= displayPrice * 3 &&
    noteAllowsWasPrice
  ) {
    wasPrice = round2(product.wasPrice);
  } else if (
    product.combo &&
    !product.combo.isCombo &&
    (product.combo.packQty ?? 1) <= 1 &&
    typeof product.combo.regularPrice === 'number' &&
    Number.isFinite(product.combo.regularPrice) &&
    product.combo.regularPrice > displayPrice + 0.005 &&
    product.combo.regularPrice <= displayPrice * 3 &&
    isExplicitPrevPriceOrSavingNote(product.combo.detailText)
  ) {
    wasPrice = round2(product.combo.regularPrice);
  }

  const comparePriceLabel: 'non-member price' | 'was' | null =
    wasPrice !== null ? (isCardPrice ? 'non-member price' : 'was') : null;

  let realSaving = 0;
  if (wasPrice !== null) {
    realSaving = round2(wasPrice - displayPrice);
  } else if (!hasMultiBuy && isCardPrice && shelfPrice > displayPrice + 0.005) {
    realSaving = round2(shelfPrice - displayPrice);
  }

  return {
    shelfPrice,
    displayPrice,
    wasPrice,
    comparePriceLabel,
    isCardPrice,
    priceLabel,
    isMultiBuy: hasMultiBuy,
    multiBuyNote,
    realSaving,
    validUntilIso,
    validUntilLabel,
  };
}

export function getExplicitProductPhotoUrl(product: IndexedProduct): string | null {
  const candidate = (product.image_web || product.image_url || product.image || '').trim();
  if (!candidate) return null;
  if (candidate.startsWith('/') || /^https?:\/\//i.test(candidate)) return candidate;
  return null;
}

export function defaultHasVerifiedPhoto(product: IndexedProduct): boolean {
  return Boolean(getExplicitProductPhotoUrl(product));
}

function normalizeEan(raw: string): string | null {
  const digits = String(raw || '').replace(/\D+/g, '');
  return digits.length >= 8 && digits.length <= 14 ? digits : null;
}

function isStapleEligible(product: IndexedProduct): boolean {
  if (product.category === 'liquor' || product.category === 'appliances' || product.category === 'devices' || product.category === 'toys') {
    return false;
  }
  if (isCrockeryOrCookware(product)) return false;
  return STAPLE_CATEGORIES.has(product.category);
}

/**
 * Finds valid same-product pairs across two different stores using ONLY:
 * 1) matching EAN barcode (>= 8 digits), OR
 * 2) exact canonical brand + product + size key (never loose/fuzzy matching).
 */
export function findStrictPriceGapPairs(
  products: IndexedProduct[],
  catalogueMeta: CatalogueMeta | null,
  todayIso: string,
  hasPhoto: (p: IndexedProduct) => boolean
): PriceGapPair[] {
  const eligible = products.filter(
    (p) =>
      isOfferActive(p, catalogueMeta, todayIso) &&
      isStapleEligible(p) &&
      hasPhoto(p) &&
      // Never compare a multi-buy bundle total against a single-unit shelf price
      !(p.multiBuy && p.multiBuy.qty > 1 && (!p.multiBuy.singlePrice || p.multiBuy.singlePrice <= 0))
  );

  const byEan = new Map<string, IndexedProduct[]>();
  const byNameSize = new Map<string, IndexedProduct[]>();

  for (const p of eligible) {
    let addedByEan = false;
    if (Array.isArray(p.eans)) {
      for (const rawEan of p.eans) {
        const ean = normalizeEan(rawEan);
        if (!ean) continue;
        const list = byEan.get(ean) || [];
        list.push(p);
        byEan.set(ean, list);
        addedByEan = true;
      }
    }
    if (!addedByEan) {
      const size = extractContentCanonicalSize(p.name, p.size ?? undefined, false);
      if (!size || size.key === 'unit:each') continue;
      const key = buildContentComparisonKey(p.name, size);
      if (!key || key.length < 6) continue;
      const list = byNameSize.get(key) || [];
      list.push(p);
      byNameSize.set(key, list);
    }
  }

  const pairs: PriceGapPair[] = [];
  const seenPairKey = new Set<string>();

  const collectFromGroups = (
    groups: Map<string, IndexedProduct[]>,
    matchBasis: 'barcode' | 'name_size'
  ) => {
    for (const [matchValue, list] of groups.entries()) {
      // Keep the lowest active price per store
      const bestByStore = new Map<ShopKey, {product: IndexedProduct; truth: OfferPriceTruth}>();
      for (const p of list) {
        const truth = getOfferPriceTruth(p, catalogueMeta);
        const prev = bestByStore.get(p.store);
        if (!prev || truth.displayPrice < prev.truth.displayPrice) {
          bestByStore.set(p.store, {product: p, truth});
        }
      }
      if (bestByStore.size < 2) continue;
      const entries = Array.from(bestByStore.values()).sort(
        (a, b) => a.truth.displayPrice - b.truth.displayPrice
      );
      const low = entries[0];
      const high = entries[entries.length - 1];
      const diff = round2(high.truth.displayPrice - low.truth.displayPrice);
      // Require meaningful real gap and guard against obvious pack-size mismatch (> 2.2x)
      if (diff < 2) continue;
      if (high.truth.displayPrice / low.truth.displayPrice > 2.2) continue;

      const pairKey = [low.product.id, high.product.id].sort().join('::');
      if (seenPairKey.has(pairKey)) continue;
      seenPairKey.add(pairKey);

      pairs.push({
        matchBasis,
        matchValue,
        cheaper: low.product,
        dearer: high.product,
        cheaperTruth: low.truth,
        dearerTruth: high.truth,
        diff,
      });
    }
  };

  collectFromGroups(byEan, 'barcode');
  collectFromGroups(byNameSize, 'name_size');

  pairs.sort((a, b) => {
    // Prefer exact barcode matches when gaps are close
    const basisScoreA = a.matchBasis === 'barcode' ? 1 : 0;
    const basisScoreB = b.matchBasis === 'barcode' ? 1 : 0;
    if (Math.abs(b.diff - a.diff) < 3 && basisScoreB !== basisScoreA) {
      return basisScoreB - basisScoreA;
    }
    return b.diff - a.diff;
  });

  const foodAndHousehold = pairs.filter(
    (p) =>
      FOOD_AND_HOUSEHOLD_CATEGORIES.has(p.cheaper.category) &&
      FOOD_AND_HOUSEHOLD_CATEGORIES.has(p.dearer.category) &&
      isDailyEssentialEligible(p.cheaper) &&
      isDailyEssentialEligible(p.dearer)
  );
  return foodAndHousehold.length > 0 ? foodAndHousehold : pairs;
}

export function readRecentPackProductIds(
  todayIso: string,
  days: number = PACK_NO_REPEAT_DAYS
): Set<string> {
  if (typeof window === 'undefined' || !window.localStorage) return new Set();
  const todayMs = parseIsoUtc(todayIso);
  if (todayMs === null) return new Set();
  try {
    const raw = window.localStorage.getItem(PACK_HISTORY_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw) as DailyPackHistoryEntry[];
    if (!Array.isArray(parsed)) return new Set();
    const cutoff = days * 86_400_000;
    const ids = new Set<string>();
    for (const entry of parsed) {
      if (!entry || typeof entry.productId !== 'string' || typeof entry.dateIso !== 'string') continue;
      const entryMs = parseIsoUtc(entry.dateIso);
      if (entryMs !== null && todayMs - entryMs > 0 && todayMs - entryMs < cutoff) {
        ids.add(entry.productId);
      }
    }
    return ids;
  } catch {
    return new Set();
  }
}

export function recordPackProductIds(
  productIds: string[],
  todayIso: string,
  days: number = PACK_NO_REPEAT_DAYS
): void {
  if (typeof window === 'undefined' || !window.localStorage || productIds.length === 0) return;
  const todayMs = parseIsoUtc(todayIso);
  if (todayMs === null) return;
  try {
    const raw = window.localStorage.getItem(PACK_HISTORY_STORAGE_KEY);
    const existing = raw ? (JSON.parse(raw) as DailyPackHistoryEntry[]) : [];
    const cutoff = days * 86_400_000;
    const kept = (Array.isArray(existing) ? existing : []).filter((entry) => {
      if (!entry || typeof entry.productId !== 'string' || typeof entry.dateIso !== 'string') return false;
      const ms = parseIsoUtc(entry.dateIso);
      return ms !== null && todayMs - ms >= 0 && todayMs - ms < cutoff;
    });
    const existingMap = new Map<string, string>();
    for (const e of kept) existingMap.set(e.productId, e.dateIso);
    for (const id of productIds) {
      if (id) existingMap.set(id, todayIso);
    }
    const next: DailyPackHistoryEntry[] = Array.from(existingMap.entries()).map(
      ([productId, dateIso]) => ({productId, dateIso})
    );
    window.localStorage.setItem(PACK_HISTORY_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
}

function buildGuessOptions(realPrice: number, seed: number): {options: number[]; answerIndex: number} {
  // Deterministic realistic SA retail distractors (±18% and ±34% rounded to .99)
  const downRaw = Math.max(5.99, realPrice * 0.78);
  const upRaw = realPrice * 1.28;
  const toRetail = (v: number) => Math.max(1.99, Math.floor(v) + 0.99);
  let low = toRetail(downRaw);
  let high = toRetail(upRaw);
  if (Math.abs(low - realPrice) < 2) low = round2(Math.max(1.99, realPrice - 5));
  if (Math.abs(high - realPrice) < 2) high = round2(realPrice + 6);
  const raw = [low, round2(realPrice), high];
  // Deduplicate cleanly
  const unique: number[] = [];
  for (const v of raw) {
    if (!unique.some((u) => Math.abs(u - v) < 0.5)) unique.push(v);
  }
  while (unique.length < 3) {
    unique.push(round2(realPrice + unique.length * 7));
  }
  // Rotate based on seed so the answer isn't always in the middle
  const rot = Math.abs(seed) % 3;
  const sorted = unique.slice(0, 3).sort((a, b) => a - b);
  const rotated = [sorted[rot % 3], sorted[(rot + 1) % 3], sorted[(rot + 2) % 3]];
  const answerIndex = rotated.findIndex((v) => Math.abs(v - realPrice) < 0.01);
  return {options: rotated, answerIndex: answerIndex >= 0 ? answerIndex : 0};
}

function pickCleanTags(
  platform: 'facebook' | 'instagram' | 'tiktok' | 'whatsapp',
  product?: IndexedProduct,
  basket?: IndexedProduct[]
): string[] {
  let raw: string[] = [];
  if (basket && basket.length > 0) {
    const stubItems = basket.map((p) => ({
      id: p.id,
      productName: cleanContentProductName(p.name),
      sizeLabel: p.unitDisplay || '',
      category: p.category,
      stores: [
        {
          store: p.store,
          storeLabel: CONTENT_STORE_LABELS[p.store],
          price: p.price,
          formattedPrice: formatZar(p.price),
          isCheapest: true,
          isTie: false,
        },
      ],
      cheapestStores: [],
      lowestPrice: p.price,
      highestPrice: p.price,
      priceDiff: 0,
      hasSingleWinner: true,
      isStaple: true,
      isBraai: false,
      isAlcohol: false,
      isWeekendSpecial: false,
      validUntilLabel: '',
      imageCandidates: [],
    }));
    const plan = buildBasketHashtagPlan(stubItems);
    raw = platform === 'whatsapp' ? plan.platforms.facebook : plan.platforms[platform];
  } else if (product) {
    const stub = {
      id: product.id,
      productName: cleanContentProductName(product.name),
      sizeLabel: product.unitDisplay || '',
      category: product.category,
      stores: [
        {
          store: product.store,
          storeLabel: CONTENT_STORE_LABELS[product.store],
          price: product.price,
          formattedPrice: formatZar(product.price),
          isCheapest: true,
          isTie: false,
        },
      ],
      cheapestStores: [],
      lowestPrice: product.price,
      highestPrice: product.price,
      priceDiff: 0,
      hasSingleWinner: true,
      isStaple: true,
      isBraai: false,
      isAlcohol: false,
      isWeekendSpecial: false,
      validUntilLabel: '',
      imageCandidates: [],
    };
    const plan = buildHashtagPlan(stub);
    raw = platform === 'whatsapp' ? plan.platforms.facebook : plan.platforms[platform];
  } else {
    raw = [APP_TAG, '#SouthAfrica', '#GroceryDeals', '#SaveMoneySA'];
  }
  const unique = Array.from(new Set(raw.filter((t) => t.startsWith('#'))));
  if (!unique.includes(APP_TAG)) unique.unshift(APP_TAG);
  return unique.slice(0, MAX_TAGS);
}

function finalizeCaption(body: string, tags: string[]): string {
  const cleanTags = tags.slice(0, MAX_TAGS).join(' ');
  const combined = `${body.trim()}\n\n${cleanTags}`;
  return enforceMaxHashtags(combined, MAX_TAGS);
}

function priceQualifiers(truth: OfferPriceTruth): string {
  const parts: string[] = [];
  if (truth.priceLabel) parts.push(truth.priceLabel);
  if (truth.multiBuyNote && !truth.priceLabel?.includes('Multi-buy')) {
    parts.push(`Multi-buy: ${truth.multiBuyNote}`);
  }
  return parts.length > 0 ? ` (${parts.join(' · ')})` : '';
}

function buildCaptionsForCard(card: Omit<DailyPackCardData, 'captions'>): DailyPackPlatformCaptions {
  if (card.status === 'empty') {
    const emptyMsg = card.emptyReason || 'No verified catalogue data for this slot today.';
    return {tiktok: emptyMsg, facebook: emptyMsg, instagram: emptyMsg, whatsapp: emptyMsg};
  }

  const footerFor = (platform: DailyPackPlatform) =>
    `${buildDailyPostTrackingUrl(platform, card.slotId)}\n${DAILY_PACK_FOOTER_URL} · ${DAILY_PACK_DISCLAIMER}`;

  if (card.slotId === 'price_gap' && card.pair) {
    const {cheaper, dearer, cheaperTruth, dearerTruth, diff, matchBasis} = card.pair;
    const name = cleanContentProductName(cheaper.name);
    const lowStore = CONTENT_STORE_LABELS[cheaper.store];
    const highStore = CONTENT_STORE_LABELS[dearer.store];
    const matchText = matchBasis === 'barcode' ? 'Same barcode' : 'Same brand & size';
    const facts = `${name}: ${formatZar(cheaperTruth.displayPrice)}${priceQualifiers(cheaperTruth)} at ${lowStore} vs ${formatZar(dearerTruth.displayPrice)}${priceQualifiers(dearerTruth)} at ${highStore} (${matchText}). Gap: ${formatZar(diff)}. ${formatValidUntilText(cheaperTruth.validUntilIso)}.`;

    return {
      tiktok: finalizeCaption(
        `Same item, ${formatZar(diff)} apart! 👀\n${facts}\nWhich shop is closer to you?\n${footerFor('tiktok')}`,
        pickCleanTags('tiktok', cheaper)
      ),
      facebook: finalizeCaption(
        `Before you drive out today — check this ${formatZar(diff)} price gap.\n${facts}\nDrop your local store below if you spotted a lower shelf price.\n${footerFor('facebook')}`,
        pickCleanTags('facebook', cheaper)
      ),
      instagram: finalizeCaption(
        `Save ${formatZar(diff)} on one item today.\n${facts}\nSave this post before your next grocery run.\n${footerFor('instagram')}`,
        pickCleanTags('instagram', cheaper)
      ),
      whatsapp: finalizeCaption(
        `Quick heads-up — ${formatZar(diff)} difference on ${name}!\n${facts}\nForward this to whoever does the shopping.\n${footerFor('whatsapp')}`,
        pickCleanTags('whatsapp', cheaper)
      ),
    };
  }

  if (card.slotId === 'hero_deal' && card.primaryProduct && card.primaryTruth) {
    const p = card.primaryProduct;
    const tr = card.primaryTruth;
    const name = cleanContentProductName(p.name);
    const store = CONTENT_STORE_LABELS[p.store];
    const wasText =
      tr.wasPrice !== null
        ? ` (${formatComparePriceLabel(tr)} ${formatZar(tr.wasPrice)}, save ${formatZar(tr.realSaving)})`
        : tr.isCardPrice && tr.realSaving > 0
          ? ` (non-member price ${formatZar(tr.shelfPrice)}, save ${formatZar(tr.realSaving)})`
          : '';
    const facts = `${name} is ${formatZar(tr.displayPrice)}${priceQualifiers(tr)} at ${store}${wasText}. ${formatValidUntilText(tr.validUntilIso)}.`;

    return {
      tiktok: finalizeCaption(
        `Today's standout price at ${store} 🔥\n${facts}\nWorth grabbing or skipping?\n${footerFor('tiktok')}`,
        pickCleanTags('tiktok', p)
      ),
      facebook: finalizeCaption(
        `Mid-morning price check: ${name} at ${store}.\n${facts}\nLet us know if you see stock on the shelf.\n${footerFor('facebook')}`,
        pickCleanTags('facebook', p)
      ),
      instagram: finalizeCaption(
        `${formatZar(tr.displayPrice)} at ${store} right now.\n${facts}\nBookmark this for your shopping list.\n${footerFor('instagram')}`,
        pickCleanTags('instagram', p)
      ),
      whatsapp: finalizeCaption(
        `Spotted this deal at ${store}:\n${facts}\nTap the link to compare nearby shops.\n${footerFor('whatsapp')}`,
        pickCleanTags('whatsapp', p)
      ),
    };
  }

  if (card.slotId === 'family_basket' && card.basketStore && card.basketItems) {
    const store = CONTENT_STORE_LABELS[card.basketStore];
    const lines = card.basketItems
      .map((item) => `• ${cleanContentProductName(item.product.name)}: ${formatZar(item.truth.displayPrice)}${priceQualifiers(item.truth)}`)
      .join('\n');
    const total = formatZar(card.basketTotal ?? 0);
    const savingText =
      (card.basketRealSaving ?? 0) > 0
        ? ` Verified catalogue savings: ${formatZar(card.basketRealSaving ?? 0)}.`
        : '';
    const facts = `4 staples at ${store}:\n${lines}\nTotal: ${total}.${savingText} ${formatValidUntilText(card.validUntilIso)}.`;

    return {
      tiktok: finalizeCaption(
        `4 staples, one ${store} stop: ${total} 🛒\n${facts}\nWould you add anything else?\n${footerFor('tiktok')}`,
        pickCleanTags('tiktok', undefined, card.basketItems.map((b) => b.product))
      ),
      facebook: finalizeCaption(
        `Lunchtime basket check — 4 everyday staples from ${store}.\n${facts}\nHow does this compare to what you paid this week?\n${footerFor('facebook')}`,
        pickCleanTags('facebook', undefined, card.basketItems.map((b) => b.product))
      ),
      instagram: finalizeCaption(
        `One-stop ${store} basket: ${total}.\n${facts}\nSave this 4-item check for the week.\n${footerFor('instagram')}`,
        pickCleanTags('instagram', undefined, card.basketItems.map((b) => b.product))
      ),
      whatsapp: finalizeCaption(
        `Quick ${store} basket total for 4 staples (${total}):\n${facts}\nSend to your family group before shopping.\n${footerFor('whatsapp')}`,
        pickCleanTags('whatsapp', undefined, card.basketItems.map((b) => b.product))
      ),
    };
  }

  if (card.slotId === 'guess_the_price' && card.primaryProduct && card.primaryTruth && card.guessOptions) {
    const p = card.primaryProduct;
    const tr = card.primaryTruth;
    const name = cleanContentProductName(p.name);
    const store = CONTENT_STORE_LABELS[p.store];
    const letters = ['A', 'B', 'C'];
    const opts = card.guessOptions.map((v, i) => `${letters[i]}) ${formatZar(v)}`).join(' · ');
    const answerLetter = letters[card.guessAnswerIndex ?? 0];
    const answerBlock = `Answer: ${answerLetter}) ${formatZar(tr.displayPrice)}${priceQualifiers(tr)} at ${store} (${formatValidUntilText(tr.validUntilIso)}).`;

    return {
      tiktok: finalizeCaption(
        `Guess the ${store} price for ${name}! 🤔\n${opts}\nComment A, B or C before reading below!\n...\n${answerBlock}\n${footerFor('tiktok')}`,
        pickCleanTags('tiktok', p)
      ),
      facebook: finalizeCaption(
        `Quick SA price quiz: What does ${name} cost at ${store} today?\n${opts}\nVote in the comments first, then peek below:\n\n${answerBlock}\n${footerFor('facebook')}`,
        pickCleanTags('facebook', p)
      ),
      instagram: finalizeCaption(
        `Can you guess the real shelf price? ${name} at ${store}.\n${opts}\nReply A, B or C — answer revealed below:\n.\n.\n${answerBlock}\n${footerFor('instagram')}`,
        pickCleanTags('instagram', p)
      ),
      whatsapp: finalizeCaption(
        `Test your family group: ${name} at ${store} — ${opts}?\n(Scroll down for the real price!)\n\n${answerBlock}\n${footerFor('whatsapp')}`,
        pickCleanTags('whatsapp', p)
      ),
    };
  }

  // Deadline slot
  const items = card.deadlineItems || [];
  const lead = items[0];
  const store = lead ? CONTENT_STORE_LABELS[lead.product.store] : 'SA stores';
  const listLines = items
    .map((item) => `• ${cleanContentProductName(item.product.name)} — ${formatZar(item.truth.displayPrice)}${priceQualifiers(item.truth)} (${CONTENT_STORE_LABELS[item.product.store]})`)
    .join('\n');
  const endDate = card.validUntilLabel || 'Check in store';
  const facts = `Ending ${endDate}:\n${listLines}`;

  return {
    tiktok: finalizeCaption(
      `Last chance — these end ${endDate}! ⏳\n${facts}\nHeading to ${store} tomorrow?\n${footerFor('tiktok')}`,
      pickCleanTags('tiktok', lead?.product, items.map((i) => i.product))
    ),
    facebook: finalizeCaption(
      `Evening reminder: active specials ending ${endDate}.\n${facts}\nDouble-check shelf tags in store before paying.\n${footerFor('facebook')}`,
      pickCleanTags('facebook', lead?.product, items.map((i) => i.product))
    ),
    instagram: finalizeCaption(
      `Ending soon (${endDate}). Don't miss these prices.\n${facts}\nShare with someone shopping before ${endDate}.\n${footerFor('instagram')}`,
      pickCleanTags('instagram', lead?.product, items.map((i) => i.product))
    ),
    whatsapp: finalizeCaption(
      `Heads-up — these specials end ${endDate}:\n${facts}\nCheck stock before you go.\n${footerFor('whatsapp')}`,
      pickCleanTags('whatsapp', lead?.product, items.map((i) => i.product))
    ),
  };
}

export interface BuildDailyPackOptions {
  todayIso: string;
  excludeProductIds?: Set<string>;
  hasPhoto?: (product: IndexedProduct) => boolean;
  themeOverrides?: Partial<Record<DailyPackSlotId, DailyPackThemeId>>;
  layoutOverrides?: Partial<Record<DailyPackSlotId, DailyPackLayoutVariant>>;
  seed?: number;
}

function rotatePick<T>(list: T[], offset: number): T | null {
  if (list.length === 0) return null;
  return list[Math.abs(offset) % list.length];
}

export function buildDailyContentPack(
  catalogue: IndexedProduct[],
  catalogueMeta: CatalogueMeta | null,
  opts: BuildDailyPackOptions
): DailyPackCardData[] {
  const {todayIso} = opts;
  const hasPhoto = opts.hasPhoto ?? defaultHasVerifiedPhoto;
  const seed = opts.seed ?? 0;
  const blockedIds = new Set<string>(opts.excludeProductIds ?? []);

  const usedInPack = new Set<string>();
  const isAvailable = (p: IndexedProduct) => !blockedIds.has(p.id) && !usedInPack.has(p.id);

  const activeEssentials = catalogue.filter(
    (p) => isOfferActive(p, catalogueMeta, todayIso) && isDailyEssentialEligible(p) && hasPhoto(p)
  );

  const layoutFor = (slotId: DailyPackSlotId, idx: number): DailyPackLayoutVariant => {
    const override = opts.layoutOverrides?.[slotId];
    if (override) return override;
    return idx % 2 === 0 ? 'hero_center' : 'editorial_split';
  };

  const themeFor = (slotId: DailyPackSlotId): DailyPackThemeId => {
    return opts.themeOverrides?.[slotId] ?? DAILY_PACK_SLOT_META[slotId].defaultThemeId;
  };

  const cards: DailyPackCardData[] = [];

  // 1) 07:00 Price Gap (strict barcode or exact brand+product+size match across 2 stores; up to 3 pairs for video)
  {
    const slotId: DailyPackSlotId = 'price_gap';
    const meta = DAILY_PACK_SLOT_META[slotId];
    const allPairs = findStrictPriceGapPairs(catalogue, catalogueMeta, todayIso, hasPhoto);
    const freshPairs = allPairs.filter((pair) => isAvailable(pair.cheaper) && isAvailable(pair.dearer));
    const pickedPairs: PriceGapPair[] = [];
    if (freshPairs.length > 0) {
      const start = Math.abs(seed) % freshPairs.length;
      const seenInSlot = new Set<string>();
      for (let i = 0; i < freshPairs.length && pickedPairs.length < 3; i++) {
        const candidate = freshPairs[(start + i) % freshPairs.length];
        if (seenInSlot.has(candidate.cheaper.id) || seenInSlot.has(candidate.dearer.id)) {
          continue;
        }
        seenInSlot.add(candidate.cheaper.id);
        seenInSlot.add(candidate.dearer.id);
        pickedPairs.push(candidate);
      }
    }
    const chosen = pickedPairs[0] ?? null;
    if (!chosen) {
      const partial: Omit<DailyPackCardData, 'captions'> = {
        slotId,
        time: meta.time,
        title: meta.title,
        status: 'empty',
        emptyReason: 'No verified same-barcode or exact brand/size price gap with photos available today.',
        themeId: themeFor(slotId),
        layoutVariant: layoutFor(slotId, 0),
        productIds: [],
      };
      cards.push({...partial, captions: buildCaptionsForCard(partial)});
    } else {
      const productIds: string[] = [];
      for (const p of pickedPairs) {
        usedInPack.add(p.cheaper.id);
        usedInPack.add(p.dearer.id);
        productIds.push(p.cheaper.id, p.dearer.id);
      }
      const partial: Omit<DailyPackCardData, 'captions'> = {
        slotId,
        time: meta.time,
        title: meta.title,
        status: 'ready',
        themeId: themeFor(slotId),
        layoutVariant: layoutFor(slotId, 0),
        productIds,
        primaryProduct: chosen.cheaper,
        primaryTruth: chosen.cheaperTruth,
        pair: chosen,
        pairs: pickedPairs,
        validUntilIso: chosen.cheaperTruth.validUntilIso,
        validUntilLabel: chosen.cheaperTruth.validUntilLabel,
      };
      cards.push({...partial, captions: buildCaptionsForCard(partial)});
    }
  }

  // 2) 10:00 Hero Deal — ONLY everyday staples (no supplements, no alcohol, no personal care/appliances);
  //    REQUIRES a verified previous rand price or exact rand saving (never % or "on selected").
  {
    const slotId: DailyPackSlotId = 'hero_deal';
    const meta = DAILY_PACK_SLOT_META[slotId];
    const heroCandidates = activeEssentials
      .filter((p) => isAvailable(p) && isEverydayStapleForSpotlight(p))
      .map((product) => ({product, truth: getOfferPriceTruth(product, catalogueMeta)}))
      .filter(({truth}) => truth.wasPrice !== null && truth.realSaving >= 2)
      .sort((a, b) => b.truth.realSaving / (b.truth.wasPrice || 1) - a.truth.realSaving / (a.truth.wasPrice || 1));

    const chosen = rotatePick(heroCandidates.slice(0, 20), seed);
    if (!chosen) {
      const partial: Omit<DailyPackCardData, 'captions'> = {
        slotId,
        time: meta.time,
        title: meta.title,
        status: 'empty',
        emptyReason:
          'No active food, drink, or everyday household essential with a verified catalogue "was" price or exact rand saving today.',
        themeId: themeFor(slotId),
        layoutVariant: layoutFor(slotId, 1),
        productIds: [],
      };
      cards.push({...partial, captions: buildCaptionsForCard(partial)});
    } else {
      usedInPack.add(chosen.product.id);
      const partial: Omit<DailyPackCardData, 'captions'> = {
        slotId,
        time: meta.time,
        title: meta.title,
        status: 'ready',
        themeId: themeFor(slotId),
        layoutVariant: layoutFor(slotId, 1),
        productIds: [chosen.product.id],
        primaryProduct: chosen.product,
        primaryTruth: chosen.truth,
        validUntilIso: chosen.truth.validUntilIso,
        validUntilLabel: chosen.truth.validUntilLabel,
      };
      cards.push({...partial, captions: buildCaptionsForCard(partial)});
    }
  }

  // 3) 13:00 Family Basket — 4 different kinds of food/drink/household staple from ONE shop, total under R600
  {
    const slotId: DailyPackSlotId = 'family_basket';
    const meta = DAILY_PACK_SLOT_META[slotId];
    const byStore = new Map<
      ShopKey,
      Array<{product: IndexedProduct; truth: OfferPriceTruth; kind: FamilyBasketKind}>
    >();
    for (const p of activeEssentials) {
      if (!isAvailable(p)) continue;
      const kind = classifyFamilyBasketKind(p);
      if (!kind) continue;
      const truth = getOfferPriceTruth(p, catalogueMeta);
      // Avoid a single oversized bulk item dominating a < R600 family basket
      if (truth.displayPrice <= 0 || truth.displayPrice >= FAMILY_BASKET_MAX_TOTAL - 10) continue;
      const list = byStore.get(p.store) || [];
      list.push({product: p, truth, kind});
      byStore.set(p.store, list);
    }

    const coreKindOrder: FamilyBasketKind[] = ['starch', 'protein', 'bread_dairy', 'household'];
    const fallbackKindOrder: FamilyBasketKind[] = ['produce', 'pantry_other', 'drinks'];

    const viableStores: Array<{
      store: ShopKey;
      picked: Array<{product: IndexedProduct; truth: OfferPriceTruth}>;
      total: number;
      realSaving: number;
    }> = [];

    for (const [store, entries] of byStore.entries()) {
      const byKind = new Map<
        FamilyBasketKind,
        Array<{product: IndexedProduct; truth: OfferPriceTruth; kind: FamilyBasketKind}>
      >();
      for (const e of entries) {
        const list = byKind.get(e.kind) || [];
        list.push(e);
        byKind.set(e.kind, list);
      }

      const orderedKinds = [...coreKindOrder, ...fallbackKindOrder].filter((k) => byKind.has(k));
      if (orderedKinds.length < 4) continue;

      const selectedKinds = orderedKinds.slice(0, 4);

      // Sort each kind by verified saving first, keeping affordable family-sized prices reachable under R600
      for (const k of selectedKinds) {
        byKind.get(k)!.sort(
          (a, b) =>
            (b.truth.realSaving > 0 ? 1 : 0) - (a.truth.realSaving > 0 ? 1 : 0) ||
            b.truth.realSaving - a.truth.realSaving ||
            a.truth.displayPrice - b.truth.displayPrice
        );
      }

      // First try picking the top saving item from each of the 4 kinds if total < R600
      const pickWithBudget = (preferCheapest: boolean) => {
        const picked: Array<{product: IndexedProduct; truth: OfferPriceTruth}> = [];
        let running = 0;
        const mins = selectedKinds.map((k) =>
          Math.min(...byKind.get(k)!.map((x) => x.truth.displayPrice))
        );
        for (let i = 0; i < selectedKinds.length; i++) {
          const kind = selectedKinds[i];
          const remainingMin = mins.slice(i + 1).reduce((s, v) => s + v, 0);
          const maxAllowed = FAMILY_BASKET_MAX_TOTAL - 0.01 - running - remainingMin;
          const pool = byKind.get(kind)!;
          const candidates = preferCheapest
            ? [...pool].sort((a, b) => a.truth.displayPrice - b.truth.displayPrice)
            : pool.filter((x) => x.truth.displayPrice <= Math.min(maxAllowed, 220));
          const choice = candidates.find((x) => x.truth.displayPrice <= maxAllowed);
          if (!choice) return null;
          picked.push({product: choice.product, truth: choice.truth});
          running = round2(running + choice.truth.displayPrice);
        }
        const total = round2(picked.reduce((sum, x) => sum + x.truth.displayPrice, 0));
        if (picked.length !== 4 || total >= FAMILY_BASKET_MAX_TOTAL) return null;
        return picked;
      };

      const picked = pickWithBudget(false) ?? pickWithBudget(true);
      if (picked) {
        const total = round2(picked.reduce((sum, x) => sum + x.truth.displayPrice, 0));
        const realSaving = round2(picked.reduce((sum, x) => sum + x.truth.realSaving, 0));
        viableStores.push({store, picked, total, realSaving});
      }
    }

    viableStores.sort((a, b) => b.realSaving - a.realSaving || a.total - b.total);
    const chosen = rotatePick(viableStores, seed);
    if (!chosen) {
      const partial: Omit<DailyPackCardData, 'captions'> = {
        slotId,
        time: meta.time,
        title: meta.title,
        status: 'empty',
        emptyReason:
          'No single store has 4 different kinds of food, drink, or everyday household staples under R600 today.',
        themeId: themeFor(slotId),
        layoutVariant: layoutFor(slotId, 2),
        productIds: [],
      };
      cards.push({...partial, captions: buildCaptionsForCard(partial)});
    } else {
      for (const item of chosen.picked) usedInPack.add(item.product.id);
      const ownDates = chosen.picked.map((x) => x.truth.validUntilIso);
      const earliestExpiry = ownDates.every((d): d is string => Boolean(d))
        ? ownDates.sort()[0]
        : null;
      const partial: Omit<DailyPackCardData, 'captions'> = {
        slotId,
        time: meta.time,
        title: meta.title,
        status: 'ready',
        themeId: themeFor(slotId),
        layoutVariant: layoutFor(slotId, 2),
        productIds: chosen.picked.map((x) => x.product.id),
        primaryProduct: chosen.picked[0].product,
        primaryTruth: chosen.picked[0].truth,
        basketStore: chosen.store,
        basketItems: chosen.picked,
        basketTotal: chosen.total,
        basketRealSaving: chosen.realSaving,
        validUntilIso: earliestExpiry,
        validUntilLabel: earliestExpiry ? formatShortDate(earliestExpiry) : 'Check in store',
      };
      cards.push({...partial, captions: buildCaptionsForCard(partial)});
    }
  }

  // 4) 16:00 Guess the Price — 1 everyday staple (no supplements) with 3 options (answer only in caption)
  {
    const slotId: DailyPackSlotId = 'guess_the_price';
    const meta = DAILY_PACK_SLOT_META[slotId];
    const candidates = activeEssentials
      .filter((p) => isAvailable(p) && isEverydayStapleForSpotlight(p) && p.price >= 15 && p.price <= 250)
      .map((product) => ({product, truth: getOfferPriceTruth(product, catalogueMeta)}))
      .sort((a, b) => b.truth.realSaving - a.truth.realSaving || a.product.name.localeCompare(b.product.name));
    const chosen = rotatePick(candidates.slice(0, 30), seed);
    if (!chosen) {
      const partial: Omit<DailyPackCardData, 'captions'> = {
        slotId,
        time: meta.time,
        title: meta.title,
        status: 'empty',
        emptyReason:
          'No everyday staple in the quiz price range with a verified photo is available right now.',
        themeId: themeFor(slotId),
        layoutVariant: layoutFor(slotId, 3),
        productIds: [],
      };
      cards.push({...partial, captions: buildCaptionsForCard(partial)});
    } else {
      usedInPack.add(chosen.product.id);
      const {options, answerIndex} = buildGuessOptions(chosen.truth.displayPrice, seed + chosen.product.name.length);
      const partial: Omit<DailyPackCardData, 'captions'> = {
        slotId,
        time: meta.time,
        title: meta.title,
        status: 'ready',
        themeId: themeFor(slotId),
        layoutVariant: layoutFor(slotId, 3),
        productIds: [chosen.product.id],
        primaryProduct: chosen.product,
        primaryTruth: chosen.truth,
        guessOptions: options,
        guessAnswerIndex: answerIndex,
        validUntilIso: chosen.truth.validUntilIso,
        validUntilLabel: chosen.truth.validUntilLabel,
      };
      cards.push({...partial, captions: buildCaptionsForCard(partial)});
    }
  }

  // 5) 19:00 Deadline — active essentials ending soonest, max 1 drink, mixed categories
  {
    const slotId: DailyPackSlotId = 'deadline';
    const meta = DAILY_PACK_SLOT_META[slotId];
    const dated = activeEssentials
      .filter((p) => isAvailable(p))
      .map((product) => ({product, truth: getOfferPriceTruth(product, catalogueMeta)}))
      .filter(({truth}) => Boolean(truth.validUntilIso && truth.validUntilIso >= todayIso))
      .sort((a, b) => {
        if (a.truth.validUntilIso !== b.truth.validUntilIso) {
          return (a.truth.validUntilIso || '').localeCompare(b.truth.validUntilIso || '');
        }
        return b.truth.realSaving - a.truth.realSaving;
      });

    const pickMixedDeadline = (pool: Array<{product: IndexedProduct; truth: OfferPriceTruth}>, startOffset: number) => {
      const picked: Array<{product: IndexedProduct; truth: OfferPriceTruth}> = [];
      const usedCats = new Set<string>();
      let drinkCount = 0;

      const isDrink = (entry: {product: IndexedProduct}) => DRINK_CATEGORY_SET.has(entry.product.category);
      const tryAdd = (entry: {product: IndexedProduct; truth: OfferPriceTruth}, requireNewCat: boolean) => {
        if (picked.length >= 4) return;
        if (picked.some((p) => p.product.id === entry.product.id)) return;
        if (isDrink(entry) && drinkCount >= 1) return;
        if (requireNewCat && usedCats.has(entry.product.category)) return;
        picked.push(entry);
        usedCats.add(entry.product.category);
        if (isDrink(entry)) drinkCount += 1;
      };

      // Pass 1: distinct categories (preferring non-drinks first so at most 1 drink appears cleanly)
      const ordered = pool.map((_, i) => pool[(startOffset + i) % pool.length]);
      for (const entry of ordered) {
        if (!isDrink(entry)) tryAdd(entry, true);
      }
      for (const entry of ordered) {
        if (isDrink(entry)) tryAdd(entry, true);
      }
      // Pass 2: if fewer than 4 categories exist on that date, fill remaining slots with non-drinks
      for (const entry of ordered) {
        if (!isDrink(entry)) tryAdd(entry, false);
      }
      return picked;
    };

    const uniqueDates = Array.from(
      new Set(dated.map((d) => d.truth.validUntilIso).filter((d): d is string => Boolean(d)))
    ).sort();

    let soonestDate: string | null = uniqueDates[0] ?? null;
    let picked: Array<{product: IndexedProduct; truth: OfferPriceTruth}> = [];

    // Prefer the soonest end date that offers at least 2 distinct categories (so we don't show 1 lone sparkling drink)
    for (const dateIso of uniqueDates) {
      const datePool = dated.filter((d) => d.truth.validUntilIso === dateIso);
      const offset = datePool.length > 0 ? (Math.abs(seed) * 4) % datePool.length : 0;
      const candidate = pickMixedDeadline(datePool, offset);
      const distinctCats = new Set(candidate.map((c) => c.product.category)).size;
      if (distinctCats >= 2) {
        soonestDate = dateIso;
        picked = candidate;
        break;
      }
      if (picked.length === 0 && candidate.length > 0) {
        soonestDate = dateIso;
        picked = candidate;
      }
    }

    if (picked.length === 0 || !soonestDate) {
      const partial: Omit<DailyPackCardData, 'captions'> = {
        slotId,
        time: meta.time,
        title: meta.title,
        status: 'empty',
        emptyReason: 'No active food or household specials with a confirmed end date and photo today.',
        themeId: themeFor(slotId),
        layoutVariant: layoutFor(slotId, 4),
        productIds: [],
      };
      cards.push({...partial, captions: buildCaptionsForCard(partial)});
    } else {
      for (const x of picked) usedInPack.add(x.product.id);
      const partial: Omit<DailyPackCardData, 'captions'> = {
        slotId,
        time: meta.time,
        title: meta.title,
        status: 'ready',
        themeId: themeFor(slotId),
        layoutVariant: layoutFor(slotId, 4),
        productIds: picked.map((x) => x.product.id),
        primaryProduct: picked[0].product,
        primaryTruth: picked[0].truth,
        deadlineItems: picked,
        validUntilIso: soonestDate,
        validUntilLabel: formatShortDate(soonestDate),
      };
      cards.push({...partial, captions: buildCaptionsForCard(partial)});
    }
  }

  return cards;
}

export function getThemeById(id: DailyPackThemeId): DailyPackTheme {
  return DAILY_PACK_THEMES.find((t) => t.id === id) ?? DAILY_PACK_THEMES[0];
}

export function nextThemeId(current: DailyPackThemeId): DailyPackThemeId {
  const idx = DAILY_PACK_THEMES.findIndex((t) => t.id === current);
  return DAILY_PACK_THEMES[(idx + 1) % DAILY_PACK_THEMES.length].id;
}

export function nextLayoutVariant(current: DailyPackLayoutVariant): DailyPackLayoutVariant {
  return current === 'hero_center' ? 'editorial_split' : 'hero_center';
}

export function countCaptionHashtags(caption: string): number {
  return extractHashtags(caption).length;
}
