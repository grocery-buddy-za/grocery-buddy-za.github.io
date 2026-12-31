import {isNonAlcoholicBeverage} from '../data/categories';
import type {CategoryKey} from '../types/grocery';

/**
 * Extracts a retailer-provided aisle/category/department string from a raw
 * catalogue record, if the shop's source data supplies one.
 */
export function extractSourceCategory(raw: unknown): string | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const obj = raw as Record<string, unknown>;
  const candidates = [
    obj.sourceCategory,
    obj.source_category,
    obj.category,
    obj.aisle,
    obj.department,
    obj.subcategory,
    obj.sub_category,
  ];
  for (const val of candidates) {
    if (typeof val === 'string') {
      const trimmed = val.trim();
      if (trimmed) return trimmed;
    }
  }
  return undefined;
}

const SOURCE_CATEGORY_MAP: Array<{re: RegExp; category: CategoryKey}> = [
  // Pets
  {re: /\b(?:pet|pets|pet\s*care|pet\s*food|pet\s*toys?|dog|cat)\b/i, category: 'pet'},
  // Baby
  {re: /\b(?:baby|infant|toddler|nappies|diapers|formula)\b/i, category: 'baby'},
  // Home & Tableware/Glassware (before liquor/hot so "Wine Glasses" and "Beer Mugs" map to appliances)
  {
    re: /\b(?:glassware|drinkware|tableware|dinnerware|crockery|dinner\s*sets?|(?:wine|beer|gin|cocktail|whisky|whiskey|champagne)\s*glass(?:es)?|(?:beer|coffee|tea)\s*mugs?)\b/i,
    category: 'appliances',
  },
  // Liquor (before beverages so "Wine & Beverages" or "Alcoholic Beverages" wins; alcohol-free checked in mapSourceCategory)
  {
    re: /\b(?:liquor|alcohol|bottle\s*store|wine|beer|spirits?|cider|ready\s*to\s*drink\s*alcohol|rtd\s*alcohol|tops\s*at\s*spar)\b/i,
    category: 'liquor',
  },
  // Electronics, Office & Stationery
  {
    re: /\b(?:electronics?|tech|technology|mobile|cellphones?|computers?|gaming|office|stationery|pens?\s*(?:&|and)\s*pencils?|school\s*supplies|audio|tvs?)\b/i,
    category: 'devices',
  },
  // Toys & Games
  {re: /\b(?:toys?|games?|puzzles?|kids?\s*play)\b/i, category: 'toys'},
  // Outdoor, Garden, DIY, Braai
  {
    re: /\b(?:outdoor|garden|braai|charcoal|diy|hardware|automotive|auto|camping|pool|patio|luggage)\b/i,
    category: 'outdoor',
  },
  // Home & Appliances
  {
    re: /\b(?:appliances?|kitchenware|cookware|bakeware|tableware|crockery|glassware|homeware|bedding|linen|home\s*&\s*living|small\s*appliances?)\b/i,
    category: 'appliances',
  },
  // Household & Cleaning
  {
    re: /\b(?:household|cleaning|laundry|detergents?|paper\s*products?|toiletries?\s*&\s*paper|home\s*care|dishwashing|pest\s*control|candles?|batteries?)\b/i,
    category: 'household',
  },
  // Health & Wellness / Pharmacy
  {
    re: /\b(?:health|wellness|pharmacy|medicines?|vitamins?|supplements?|first\s*aid|sports?\s*nutrition|self[- ]?care|otc|clinic)\b/i,
    category: 'health',
  },
  // Personal Care, Beauty & Cosmetics
  {
    re: /\b(?:personal\s*care|beauty|cosmetics?|skincare|skin\s*care|hair\s*care|haircare|oral\s*care|bath\s*(?:&|and)\s*body|fragrance|perfume|grooming|shaving|feminine\s*care|toiletries?|hygiene)\b/i,
    category: 'personal',
  },
  // Frozen Food
  {re: /\b(?:frozen|ice\s*cream|frozen\s*food|frozen\s*veg|frozen\s*meat)\b/i, category: 'frozen'},
  // Coffee, Tea & Hot Drinks
  {
    re: /\b(?:hot\s*drinks?|coffee|tea|hot\s*beverages?|coffee\s*(?:&|and)\s*tea)\b/i,
    category: 'hot',
  },
  // Beverages / Soft Drinks
  {
    re: /\b(?:beverages?|soft\s*drinks?|cold\s*drinks?|cooldrinks?|drinks?|juices?|water|energy\s*drinks?|cordials?|squash)\b/i,
    category: 'drinks',
  },
  // Fresh Fruit & Vegetables / Produce
  {
    re: /\b(?:fresh\s*produce|produce|fruit\s*(?:&|and)\s*veg(?:etables?)?|fruits?\s*(?:&|and)\s*vegetables?|fresh\s*fruit|fresh\s*veg(?:etables?)?|fresh\s*herbs?|salads?)\b/i,
    category: 'produce',
  },
  // Bakery
  {re: /\b(?:bakery|in[- ]?store\s*bakery|bread|baked\s*goods|cakes?\s*(?:&|and)\s*pastries)\b/i, category: 'bakery'},
  // Dairy & Eggs
  {re: /\b(?:dairy|milk|cheese|eggs?|yoghurt|yogurt|chilled\s*dairy|milk\s*(?:&|and)\s*eggs?)\b/i, category: 'dairy'},
  // Deli & Prepared
  {
    re: /\b(?:deli|delicatessen|cold\s*meats?|charcuterie|sushi|ready\s*meals?|prepared\s*food|party\s*platters?)\b/i,
    category: 'deli',
  },
  // Meat, Poultry & Seafood
  {
    re: /\b(?:butchery|meat|poultry|seafood|fish|fishmonger|beef|chicken|pork|lamb|fresh\s*meat)\b/i,
    category: 'meat',
  },
  // Snacks & Confectionery
  {
    re: /\b(?:snacks?|confectionery|chocolates?|sweets?|candy|crisps|chips|biscuits?|cookies?|nuts?\s*(?:&|and)\s*dried\s*fruit|dried\s*fruit)\b/i,
    category: 'snacks',
  },
  // Pantry / Food Cupboard
  {
    re: /\b(?:food\s*cupboard|pantry|groceries|grocery|dry\s*goods|cupboard|baking|condiments?|sauces?|spices?|herbs?\s*(?:&|and)\s*spices?|canned|tinned|pasta|rice|grains?|cereals?|breakfast|oils?\s*(?:&|and)\s*vinegars?|spreads?)\b/i,
    category: 'pantry',
  },
];

/**
 * Maps a retailer-supplied category/aisle breadcrumb (e.g. "Food > Fresh Produce > Fruit")
 * to our internal CategoryKey, checking the most specific segment first (right to left).
 */
export function mapSourceCategory(rawSource?: string | null): CategoryKey | null {
  if (!rawSource || typeof rawSource !== 'string') return null;
  const cleaned = rawSource.trim();
  if (!cleaned) return null;

  // Split breadcrumb paths like "Food > Groceries > Fresh Fruit & Veg"
  const segments = cleaned
    .split(/\s*[>/|\\]\s*/)
    .map((s) => s.trim())
    .filter(Boolean);

  for (let i = segments.length - 1; i >= 0; i--) {
    const seg = segments[i];
    if (isNonAlcoholicBeverage(seg)) return 'drinks';
    for (const entry of SOURCE_CATEGORY_MAP) {
      if (entry.re.test(seg)) return entry.category;
    }
  }

  if (isNonAlcoholicBeverage(cleaned)) return 'drinks';
  for (const entry of SOURCE_CATEGORY_MAP) {
    if (entry.re.test(cleaned)) return entry.category;
  }

  return null;
}

/**
 * Shops whose current raw catalogue snapshot supplies zero sourceCategory/aisle fields.
 */
export function findShopsWithoutSourceCategory(
  shops: Record<string, {items?: Array<unknown>}>
): string[] {
  const missing: string[] = [];
  for (const [shopKey, shop] of Object.entries(shops)) {
    const items = Array.isArray(shop?.items) ? shop.items : [];
    const hasAny = items.some((it) => Boolean(extractSourceCategory(it)));
    if (!hasAny) missing.push(shopKey);
  }
  return missing;
}
