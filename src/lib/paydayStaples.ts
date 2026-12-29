import type {CatalogueMeta, IndexedProduct, LoyaltyCardKey} from '../types/grocery';
import {filterCurrentSpecials, formatZar, getShopInfo} from './format';
import {
  getSingleUnitPrice,
  searchSingleItemComparison,
} from './matcher';
import {buildShareFooterLine} from './shareLinks';

export interface PaydayStapleSpec {
  query: string;
  label: string;
}

export interface SeasonalStapleSpec extends PaydayStapleSpec {
  /** Optional category allow-list to avoid non-food / wrong-aisle matches. */
  categories?: readonly string[];
  /** Regex that must match the product name. */
  matchRe: RegExp;
  /** Regex to reject false positives (e.g. apple juice, pet treats, mugs). */
  excludeRe?: RegExp;
}

export interface SeasonalThemeConfig {
  id: string;
  title: string;
  subtitle: string;
  /** Inclusive start month (1–12) and day (1–31), evaluated in SA time. */
  startMonth: number;
  startDay: number;
  /** Inclusive end month (1–12) and day (1–31), evaluated in SA time. */
  endMonth: number;
  endDay: number;
  items: readonly SeasonalStapleSpec[];
}

export const PAYDAY_MIN_ITEMS = 4;

export const PAYDAY_STAPLES: readonly PaydayStapleSpec[] = [
  {query: 'maize meal 5kg', label: 'Maize meal 5kg'},
  {query: 'rice 2kg', label: 'Rice 2kg'},
  {query: 'cake flour 2.5kg', label: 'Cake flour 2.5kg'},
  {query: 'white sugar 2.5kg', label: 'White sugar 2.5kg'},
  {query: 'sunflower oil 2l', label: 'Sunflower oil 2L'},
  {query: 'large eggs 18', label: 'Large eggs 18'},
  {query: 'long life milk 1l', label: 'Long-life milk 1L'},
  {query: 'rooibos tea bags 80', label: 'Rooibos tea bags 80'},
  {query: 'baked beans 410g', label: 'Baked beans 410g'},
  {query: 'pilchards 400g', label: 'Pilchards 400g'},
  {query: 'washing powder 2kg', label: 'Washing powder 2kg'},
  {query: 'toothpaste 100ml', label: 'Toothpaste 100ml'},
];

const PET_AND_NON_FOOD_RE =
  /\b(dog|dogs|cat|cats|kitten|puppy|pet|bird|koi|fish\s*feed|fish\s*flakes?|cow\s*hoof|chewies|paws|bags\s*o'\s*wags|collar|leash|shampoo|conditioner|lotion|serum|lip\s*balm|perfume|candle|vape|high\s*chair|safety\s*gate|stroller|toy|toys)\b/i;

/**
 * Editable seasonal themes for the home page card.
 * Dates are inclusive month/day ranges in South African time (Africa/Johannesburg).
 */
export const SEASONAL_THEMES: readonly SeasonalThemeConfig[] = [
  {
    id: 'back-to-school',
    title: 'Back to school',
    subtitle: 'Lunchbox specials at their cheapest store today',
    startMonth: 1,
    startDay: 1,
    endMonth: 1,
    endDay: 31,
    items: [
      {
        query: 'bread',
        label: 'Bread',
        categories: ['bakery'],
        matchRe: /\bbread\b/i,
        excludeRe:
          /\b(rolls?|buns?|oats|granola|crumb|breadcrumbs?|gingerbread|shortbread|knife|board|bin|maker|machine|toaster|mix|spread|pudding|butter|garlic|cornbread|crispbread|rusks?|wraps?|pita|naan|roti|banana\s*bread|cereal|biscuit|chips?|crisps?|gluten\s*free)\b/i,
      },
      {
        query: 'peanut butter',
        label: 'Peanut butter',
        categories: ['pantry'],
        matchRe: /\bpeanut\s*butter\b/i,
        excludeRe:
          /\b(treats?|biscuits?|cookies?|choc|chocolate|fudge|bar|bars|balls?|puffs?|cereal|sauce|ice\s*cream|shake|milkshake|smoothie|cup|cups|stuffed|hoof|chew)\b/i,
      },
      {
        query: 'cheese',
        label: 'Cheese',
        categories: ['dairy'],
        matchRe: /\bcheese\b/i,
        excludeRe:
          /\b(cheesecake|cake|biscuit|cracker|chips?|crisps?|puffs?|puffed|corn|flyers|pretzels?|truda|chippa|niknaks|naks|snack|snacks|chive|onion|popcorn|dip|sauce|mac|macaroni|pasta|noodle|pizza|pie|burger|sausage|soup|grater|board|knife|flavour|flavoured|mouse|treat|tots|curls|rings|balls?|sticks?|bread|rolls?|buns?|croissant|wrap|toasted|toastie|toast|sandwich|dairy\s*free)\b/i,
      },
      {
        query: 'polony',
        label: 'Polony',
        categories: ['deli', 'meat', 'frozen'],
        matchRe: /\bpolony\b/i,
        excludeRe: /\b(sandwich|roll|bread|treat)\b/i,
      },
      {
        query: 'juice',
        label: 'Juice',
        categories: ['drinks'],
        matchRe: /\bjuice\b/i,
        excludeRe:
          /\b(lemon\s*juice|lime\s*juice|energy|monster|red\s*bull|prime|tonic|mixer|cocktail|gin|vodka|rum|whisky|cider|wine|beer|alcohol|ginger\s*shot|shot|sauce|marinade|gravy|ice|lolly|pop|sweets?|candy|jelly|gummy|lip)\b/i,
      },
      {
        query: 'yoghurt',
        label: 'Yoghurt',
        categories: ['dairy'],
        matchRe: /\byogh?urt\b/i,
        excludeRe:
          /\b(treat|fruities|biscuit|bar|cereal|granola|muesli|oats|chips?|crisps?|sweets?|choc|chocolate|coated|raisin|pop|ice\s*cream|lolly|dip|dressing|sauce|face|mask|body|wash|soap|alternative)\b/i,
      },
      {
        query: 'apples',
        label: 'Apples',
        categories: ['produce'],
        matchRe: /\bapples?\b/i,
        excludeRe:
          /\b(juice|nectar|cider|spritzer|sangria|drink|soda|water|tea|sauce|puree|pouch|pie|tart|cake|muffin|crumble|strudel|biscuit|cookie|bar|chips?|crisps?|dried|ring|rings|sweet|candy|gummy|jelly|vinegar|pineapple|custard\s*apple|rose\s*apple|wood\s*apple|star\s*apple|treats?|fragrance|scent|soap|air\s*freshener|cleaner)\b/i,
      },
    ],
  },
  {
    id: 'easter',
    title: 'Easter',
    subtitle: 'Easter favourites at their cheapest store today',
    startMonth: 3,
    startDay: 1,
    endMonth: 4,
    endDay: 4,
    items: [
      {
        query: 'fish',
        label: 'Fish',
        categories: ['meat', 'frozen', 'pantry'],
        matchRe:
          /\b(fish|hake|haddock|pilchards?|sardines?|tuna|mackerel|salmon|snoek|tilapia|basa|cod)\b/i,
        excludeRe:
          /\b(pretzel|pretzels|shaped|cracker|biscuit|chips?|crisps?|snack|snacks|paste|sauce|spice|seasoning|masala|stock|soup|oil|omega|capsule|tablet|supplement|vitamin|gel|batter\s*mix|tartare|tank|bowl|treat)\b/i,
      },
      {
        query: 'hot cross buns',
        label: 'Hot cross buns',
        categories: ['bakery'],
        matchRe: /\bhot\s*cross\s*buns?\b/i,
        excludeRe: /\b(flavour|flavoured|scent|tea|coffee|choc|chocolate\s*egg)\b/i,
      },
      {
        query: 'eggs',
        label: 'Eggs',
        categories: ['dairy', 'pantry', 'produce'],
        matchRe: /\beggs?\b/i,
        excludeRe:
          /\b(chocolate|easter\s*egg|cadbury|beacon|kinder|surprise|marshmallow|creme\s*egg|speckled|boiled|scotch|egg\s*noodles?|noodles?|pasta|mayo|mayonnaise|custard|biscuit|cake|mascara|timer|holder|pan|cup|slicer|feed|powder|eggplant|brinjal|aubergine|pickled|colouring|coloring|yellow|dye|essence)\b/i,
      },
      {
        query: 'butter',
        label: 'Butter',
        categories: ['dairy'],
        matchRe: /\bbutter\b/i,
        excludeRe:
          /\b(peanut|almond|cashew|hazelnut|macadamia|nut|seed|cocoa|shea|beauty|body|hair|lip|hand|foot|soap|\d+\s*ml|butter\s*chicken|butter\s*beans?|butternut|buttermilk|butterscotch|popcorn|potatoes?|potato|veg|vegetables?|corn|garlic|braai|biscuit|cookie|croissant|shortbread|toffee|fudge|cake|pie|sweets?|chicken|lettuce|mixed|salad|mix|flavoured)\b/i,
      },
    ],
  },
  {
    id: 'winter-warmers',
    title: 'Winter warmers',
    subtitle: 'Comfort staples at their cheapest store today',
    startMonth: 6,
    startDay: 1,
    endMonth: 7,
    endDay: 31,
    items: [
      {
        query: 'soup',
        label: 'Soup',
        categories: ['pantry'],
        matchRe: /\bsoup\b/i,
        excludeRe: /\b(bowl|spoon|pot|mug|maker|ladle)\b/i,
      },
      {
        query: 'samp',
        label: 'Samp',
        categories: ['pantry'],
        matchRe: /\bsamp\b/i,
        excludeRe: /\b(sample)\b/i,
      },
      {
        query: 'beans',
        label: 'Beans',
        categories: ['pantry'],
        matchRe: /\bbeans?\b/i,
        excludeRe:
          /\b(jelly\s*beans?|coffee|espresso|cocoa|vanilla|tonka|bean\s*bag|beanbag|chips?|crisps?|snack|candy|sweet|choc|chocolate)\b/i,
      },
      {
        query: 'oats',
        label: 'Oats',
        categories: ['pantry'],
        matchRe: /\boats?\b/i,
        excludeRe:
          /\b(milk|drink|yoghurt|yogurt|wash|bath|body|bar|bars|biscuit|cookie|cracker|chips?|bread|treat)\b/i,
      },
      {
        query: 'tea',
        label: 'Tea',
        categories: ['hot', 'pantry', 'drinks'],
        matchRe: /\b(tea|rooibos)\b/i,
        excludeRe:
          /\b(iced\s*tea|ice\s*tea|boba|bubble\s*tea|kombucha|tea\s*tree|teat|steak|teapot|tea\s*pot|towel|light|lights|biscuit|cake|infuser|strainer|mug|cup|kettle|set|soap|oil|wipes)\b/i,
      },
      {
        query: 'hot chocolate',
        label: 'Hot chocolate',
        categories: ['hot', 'pantry', 'drinks'],
        matchRe: /\b(hot\s*choc(?:olate)?|cocoa|milo)\b/i,
        excludeRe:
          /\b(coffee|cappuccino|latte|espresso|mug|cup|bomb|cake|biscuit|pudding|syrup|sauce|ice\s*cream|sweets?|marshmallow|lip|body)\b/i,
      },
    ],
  },
  {
    id: 'heritage-day-braai',
    title: 'Heritage Day braai',
    subtitle: 'Braai specials at their cheapest store today',
    startMonth: 9,
    startDay: 10,
    endMonth: 9,
    endDay: 24,
    items: [
      {
        query: 'boerewors',
        label: 'Boerewors',
        categories: ['meat', 'deli', 'frozen'],
        matchRe: /\bboerewors\b/i,
        excludeRe:
          /\b(spice|seasoning|relish|chutney|rolls?|buns?|burger|chips?|crisps?|puffed|bites|snack|flavour|flavoured|sauce|pie|treat|biltong|droewors)\b/i,
      },
      {
        query: 'chicken',
        label: 'Chicken',
        categories: ['meat', 'frozen', 'deli'],
        matchRe: /\bchicken\b/i,
        excludeRe:
          /\b(stock|soup|spice|dust|masala|curry|basting|sprinkle|coating|crumb|breadcrumbs?|spicy\s*chicken|robertson|knorr|stew\s*mix|mix|sachet|cube|seasoning|rub|braai\s*mix|marinade|gravy|sauce|paste|spread|refill|herb|qualifresh|noodles?|pasta|rice|pie|sausage\s*roll|chips?|crisps?|cheetos|puffcorn|puffs?|popcorn|snacks?|simba|lays|doritos|flavour|flavoured|biscuit|cracker|treat|food|pouch|kibble|feed|liver|livers|gizzards?|feet|necks?|polony|vienna|viennas|salami|ham|salad|sandwich|wrap|rolls?|burger\s*buns?)\b/i,
      },
      {
        query: 'braai wood',
        label: 'Braai wood',
        categories: ['outdoor', 'other', 'household'],
        matchRe:
          /\b(braai\s*wood|fire\s*wood|firewood|rooikrans|kameeldoring|sekelbos|swarthaak)\b/i,
        excludeRe:
          /\b(apple\s*wood|chips|chunks|smoke|smoker|plank|matches|lighter|firelighter|sauce|spice|rub|tongs|grid|stand|cover|chair|table|wood\s*glue|floor|polish|cleaner)\b/i,
      },
      {
        query: 'charcoal',
        label: 'Charcoal',
        categories: ['outdoor', 'other', 'household'],
        matchRe: /\b(charcoal|briquettes?)\b/i,
        excludeRe:
          /\b(mug|cup|china|ceramic|plate|bowl|glass|bottle|flask|vase|pot|pan|kettle|car\s*seat|cot|crib|chair|table|sofa|couch|rug|mat|towel|linen|sheet|duvet|pillow|blanket|curtain|throw|decor|frame|clock|lamp|shade|paint|grey|gray|clothing|shirt|pants|shorts|jacket|sock|shoe|boot|hat|cap|bag|backpack|case|cover|mask|cleanser|scrub|soap|toothpaste|toothbrush|deodorant|roll[- ]?on|water|kefir|juice|drink|capsule|tablet|activated|filter|litter|pencil|art|sketch|draw|bath)\b/i,
      },
      {
        query: 'rolls',
        label: 'Rolls',
        categories: ['bakery'],
        matchRe: /\b(rolls?|buns?)\b/i,
        excludeRe:
          /\b(toilet|towel|kitchen|household|tissue|paper|wrap|foil|cling|bin|bag|film|tape|ribbon|sushi|spring\s*roll|sausage\s*roll|cinnamon|swiss\s*roll|roll[- ]?on|deodorant|hot\s*cross)\b/i,
      },
    ],
  },
  {
    id: 'festive-season',
    title: 'Festive season',
    subtitle: 'Festive table specials at their cheapest store today',
    startMonth: 12,
    startDay: 1,
    endMonth: 12,
    endDay: 24,
    items: [
      {
        query: 'chicken',
        label: 'Chicken',
        categories: ['meat', 'frozen', 'deli'],
        matchRe: /\bchicken\b/i,
        excludeRe:
          /\b(stock|soup|spice|dust|masala|curry|basting|sprinkle|coating|crumb|breadcrumbs?|spicy\s*chicken|robertson|knorr|stew\s*mix|mix|sachet|cube|seasoning|rub|braai\s*mix|marinade|gravy|sauce|paste|spread|refill|herb|qualifresh|noodles?|pasta|rice|pie|sausage\s*roll|chips?|crisps?|cheetos|puffcorn|puffs?|popcorn|snacks?|simba|lays|doritos|flavour|flavoured|biscuit|cracker|treat|food|pouch|kibble|feed|liver|livers|gizzards?|feet|necks?|polony|vienna|viennas|salami|ham|salad|sandwich|wrap|rolls?|burger\s*buns?)\b/i,
      },
      {
        query: 'gammon',
        label: 'Gammon',
        categories: ['meat', 'deli', 'frozen'],
        matchRe: /\bgammon\b/i,
        excludeRe: /\b(glaze|sauce|spice|rub|flavour|flavoured|chips?|crisps?|sandwich)\b/i,
      },
      {
        query: 'rice',
        label: 'Rice',
        categories: ['pantry'],
        matchRe: /\brice\b/i,
        excludeRe:
          /\b(rice\s*cakes?|krispies|pudding|licorice|liquorice|crackers?|noodles?|paper|milk|drink|flour|vinegar|wine|syrup|chips?|crisps?|snack|soup|bowl|spice|robertson|seasoning|for\s*rice|mix|hulley|bicarbonate|baking|soda|sugar|icing|salt|cinnamon)\b/i,
      },
      {
        query: 'cooldrink',
        label: 'Cooldrink',
        categories: ['drinks'],
        matchRe:
          /\b(cooldrink|cool\s*drink|soft\s*drink|sparkling\s*(?:soft\s*)?drink|coca[- ]?cola|coke|fanta|sprite|sparletta|stoney|creme\s*soda|iron\s*brew|jive|twist|schweppes\s*(?:lemonade|ginger|dry\s*lemon)|kingsley)\b/i,
        excludeRe:
          /\b(tonic|soda\s*water|sparkling\s*water|mineral\s*water|energy|monster|red\s*bull|alcohol|whisky|brandy|gin|vodka|rum|can\s*cooler|cooler\s*box|lip|sweet|candy|jelly|gummy|ice)\b/i,
      },
      {
        query: 'custard',
        label: 'Custard',
        categories: ['dairy', 'pantry', 'frozen'],
        matchRe: /\bcustard\b/i,
        excludeRe:
          /\b(custard\s*apple|yoghurt|yogurt|flavoured|flavour|drink|slice|tart|pie|cake|donut|doughnut|bun|cream\s*puff|eclair|biscuit|cookie|bar|lip|soap|body|baby|pouch|jar)\b/i,
      },
    ],
  },
];

export const DEFAULT_PAYDAY_TITLE = 'Payday stock-up';
export const DEFAULT_PAYDAY_SUBTITLE = 'essentials at their cheapest store today';

export interface ActiveCardTheme {
  id: string;
  title: string;
  subtitle: string;
  seasonal: SeasonalThemeConfig | null;
}

export interface PaydayBasketItem {
  query: string;
  label: string;
  product: IndexedProduct;
  price: number;
}

function parseIsoDateUtc(iso: string): {year: number; month: number; day: number; utcMs: number} | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const utcMs = Date.UTC(year, month, day);
  const check = new Date(utcMs);
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  return {year, month, day, utcMs};
}

function daysInMonthUtc(year: number, monthIndex: number): number {
  return new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
}

function isMonthDayInRange(
  month: number,
  day: number,
  startMonth: number,
  startDay: number,
  endMonth: number,
  endDay: number
): boolean {
  const value = month * 100 + day;
  const start = startMonth * 100 + startDay;
  const end = endMonth * 100 + endDay;
  if (start <= end) {
    return value >= start && value <= end;
  }
  // Handles wrap-around ranges such as Dec 15 – Jan 10
  return value >= start || value <= end;
}

/**
 * Returns the active seasonal theme for `todayIso` (YYYY-MM-DD, South African date),
 * or `null` when today is outside all seasonal ranges.
 */
export function getActiveSeasonalTheme(todayIso: string): SeasonalThemeConfig | null {
  const parsed = parseIsoDateUtc(todayIso);
  if (!parsed) return null;
  const month = parsed.month + 1;
  const day = parsed.day;
  for (const theme of SEASONAL_THEMES) {
    if (
      isMonthDayInRange(
        month,
        day,
        theme.startMonth,
        theme.startDay,
        theme.endMonth,
        theme.endDay
      )
    ) {
      return theme;
    }
  }
  return null;
}

/**
 * Returns the theme that should be shown on the home page card for `todayIso`,
 * preferring any active seasonal theme (even outside payday) and falling back
 * to the standard Payday stock-up window.
 */
export function getActiveCardTheme(
  todayIso: string,
  paydayDay = 25,
  leadDays = 2,
  tailDays = 5
): ActiveCardTheme | null {
  const seasonal = getActiveSeasonalTheme(todayIso);
  if (seasonal) {
    return {
      id: seasonal.id,
      title: seasonal.title,
      subtitle: seasonal.subtitle,
      seasonal,
    };
  }
  if (isPaydayWindow(todayIso, paydayDay, leadDays, tailDays)) {
    return {
      id: 'payday',
      title: DEFAULT_PAYDAY_TITLE,
      subtitle: DEFAULT_PAYDAY_SUBTITLE,
      seasonal: null,
    };
  }
  return null;
}

export function getSeasonalThemeById(id: string): SeasonalThemeConfig | null {
  return SEASONAL_THEMES.find((theme) => theme.id === id) ?? null;
}

/**
 * Returns true when `todayIso` falls within `[payday - leadDays, payday + tailDays]`
 * for the previous, current, or next calendar month (handling year rollover and
 * clamping `paydayDay` to each month's last day).
 */
export function isPaydayWindow(
  todayIso: string,
  paydayDay = 25,
  leadDays = 2,
  tailDays = 5
): boolean {
  const parsed = parseIsoDateUtc(todayIso);
  if (!parsed) return false;
  const safePayday = Number.isFinite(paydayDay) ? Math.max(1, Math.min(31, Math.round(paydayDay))) : 25;
  const safeLead = Math.max(0, leadDays);
  const safeTail = Math.max(0, tailDays);

  for (let offset = -1; offset <= 1; offset++) {
    const candidate = new Date(Date.UTC(parsed.year, parsed.month + offset, 1));
    const y = candidate.getUTCFullYear();
    const m = candidate.getUTCMonth();
    const clampedDay = Math.min(safePayday, daysInMonthUtc(y, m));
    const paydayUtcMs = Date.UTC(y, m, clampedDay);
    const diffDays = Math.round((parsed.utcMs - paydayUtcMs) / 86_400_000);
    if (diffDays >= -safeLead && diffDays <= safeTail) {
      return true;
    }
  }
  return false;
}

export function matchesSeasonalStaple(
  product: Pick<IndexedProduct, 'name' | 'category' | 'price'>,
  spec: SeasonalStapleSpec
): boolean {
  if (!(Number.isFinite(product.price) && product.price > 0)) return false;
  if (spec.categories && spec.categories.length > 0) {
    if (!spec.categories.includes(product.category)) return false;
  }
  const name = product.name || '';
  if (!spec.matchRe.test(name)) return false;
  // Ignore the SA peanut butter brand "Black Cat" when rejecting pet products.
  const nameWithoutAllowedBrands = name.replace(/\bblack\s+cat\b/gi, '');
  if (PET_AND_NON_FOOD_RE.test(nameWithoutAllowedBrands)) return false;
  if (spec.excludeRe && spec.excludeRe.test(name)) return false;
  return true;
}

export function buildSeasonalBasket(
  specs: readonly SeasonalStapleSpec[],
  catalogue: IndexedProduct[],
  ownedCards: LoyaltyCardKey[] = [],
  catalogueMeta?: CatalogueMeta | null,
  todayOverride?: string
): PaydayBasketItem[] {
  const activeCatalogue = filterCurrentSpecials(
    catalogue,
    catalogueMeta?.shops,
    todayOverride
  );
  if (activeCatalogue.length === 0) return [];
  const items: PaydayBasketItem[] = [];
  for (const spec of specs) {
    let bestProduct: IndexedProduct | null = null;
    let bestPrice = Number.POSITIVE_INFINITY;
    for (const product of activeCatalogue) {
      if (!matchesSeasonalStaple(product, spec)) continue;
      const effectivePrice = getSingleUnitPrice(product, ownedCards);
      if (!(Number.isFinite(effectivePrice) && effectivePrice > 0)) continue;
      if (effectivePrice < bestPrice) {
        bestPrice = effectivePrice;
        bestProduct = product;
      }
    }
    if (!bestProduct) continue;
    items.push({
      query: spec.query,
      label: spec.label,
      product: bestProduct,
      price: bestPrice,
    });
  }
  return items;
}

export function buildPaydayBasket(
  catalogue: IndexedProduct[],
  ownedCards: LoyaltyCardKey[] = [],
  catalogueMeta?: CatalogueMeta | null,
  todayOverride?: string
): PaydayBasketItem[] {
  const activeCatalogue = filterCurrentSpecials(
    catalogue,
    catalogueMeta?.shops,
    todayOverride
  );
  if (activeCatalogue.length === 0) return [];
  const items: PaydayBasketItem[] = [];
  for (const staple of PAYDAY_STAPLES) {
    const result = searchSingleItemComparison(
      staple.query,
      activeCatalogue,
      ownedCards
    );
    const cheapest = result?.cheapestProduct;
    if (!cheapest) continue;
    const price = getSingleUnitPrice(cheapest, ownedCards);
    items.push({
      query: staple.query,
      label: staple.label,
      product: cheapest,
      price,
    });
  }
  return items;
}

export function buildCardBasket(
  theme: ActiveCardTheme,
  catalogue: IndexedProduct[],
  ownedCards: LoyaltyCardKey[] = [],
  catalogueMeta?: CatalogueMeta | null,
  todayOverride?: string
): PaydayBasketItem[] {
  if (theme.seasonal) {
    return buildSeasonalBasket(
      theme.seasonal.items,
      catalogue,
      ownedCards,
      catalogueMeta,
      todayOverride
    );
  }
  return buildPaydayBasket(catalogue, ownedCards, catalogueMeta, todayOverride);
}

export function paydayBasketTotal(items: PaydayBasketItem[]): number {
  const sum = items.reduce((acc, item) => acc + (Number.isFinite(item.price) ? item.price : 0), 0);
  return Math.round(sum * 100) / 100;
}

export function buildPaydayWhatsAppText(
  items: PaydayBasketItem[],
  themeTitle = DEFAULT_PAYDAY_TITLE
): string {
  const lines = items.map((item) => {
    const storeLabel = getShopInfo(item.product.store).label;
    return `• ${item.product.name} (${storeLabel}) — ${formatZar(item.price)}`;
  });
  const total = paydayBasketTotal(items);
  return [
    `${themeTitle} — Grocery Buddy ZA`,
    '',
    ...lines,
    '',
    `Total: ${formatZar(total)}`,
    '',
    buildShareFooterLine('list'),
  ].join('\n');
}
