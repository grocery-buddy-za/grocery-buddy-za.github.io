import type {CategoryKey, IndexedProduct, ParsedSize} from '../types/grocery';

export type StapleId =
  | 'bread'
  | 'milk'
  | 'eggs'
  | 'sugar'
  | 'rice'
  | 'cooking_oil'
  | 'maize_meal';

export interface StapleRule {
  id: StapleId;
  label: string;
  /** Allowed top-level categories (aisles) for this staple. */
  allowedCategories: readonly CategoryKey[];
  /** Optional allowed granular aisle keys when the product has one. */
  allowedAisles?: readonly string[];
  /** Match kind: mass (g), volume (ml), or raw pack count. */
  sizeKind: 'mass' | 'vol' | 'count';
  /** Minimum normal size in base units (g, ml, or egg count). */
  minSize: number;
  /** Maximum normal size in base units (g, ml, or egg count). */
  maxSize: number;
  /** Default comparison size when shopper omits a size/count. */
  defaultSize: number;
  /** Tolerance around target comparison size so shops compare identical sizes. */
  targetTolerance: number;
  /** Must match at least one positive product-type pattern. */
  requiredRe: RegExp;
  /** Raw-text compound/hyphenated traps that must NEVER count as this staple. */
  compoundTrapRe: RegExp;
  /** Disallowed product modifier words (checked with word boundaries). */
  excludeRe: RegExp;
  /** Optional preference boost pattern (e.g. plain/parboiled/full cream). */
  preferRe?: RegExp;
}

export const STAPLE_RULES: Record<StapleId, StapleRule> = {
  bread: {
    id: 'bread',
    label: 'Bread',
    allowedCategories: ['bakery'],
    allowedAisles: ['bakery-bread'],
    sizeKind: 'mass',
    minSize: 600,
    maxSize: 800,
    defaultSize: 700,
    targetTolerance: 25,
    requiredRe: /\b(?:bread|loaf)\b/i,
    compoundTrapRe:
      /bread[-\s]*in[-\s]*a[-\s]*mug|short[-\s]*bread|flat[-\s]*bread|bread[-\s]*crumbs?|ginger[-\s]*bread|banana\s+bread|garlic\s+bread|corn\s+bread|bread\s+mix|bread\s+flour|bread\s+maker|bread\s+bin|bread\s+board|bread\s+knife|bread\s+butter\s+pudding|bread\s+pudding|low\s+carb\s+bread|keto\s+bread|protein\s+bread|gluten[-\s]*free\s+bread/i,
    excludeRe:
      /\b(?:garlic|banana|ginger|corn|naan|roti|pita|pitta|flatbread|wrap|wraps|roll|rolls|bun|buns|baguette|ciabatta|croissant|rusk|rusks|cracker|crackers|biscuit|biscuits|shortbread|crumb|crumbs|breadcrumb|breadcrumbs|crouton|croutons|pudding|flour|mix|premix|mug|maker|toaster|bin|board|knife|cake|cakes|sourdough|focaccia|brioche|panini|hot\s*dog|burger|hamburger|muffin|muffins|crumpet|crumpets|toasted|sandwich|protein|keto|wafer|wafers|chip|chips|crisp|crisps|pastry|pie|pies|pizza|dough|pretzel|pretzels|bagel|bagels|gluten[-\s]*free|low\s*carb|rye|seeded|scones?|waffles?|pancakes?|tortilla|tortillas|popcorn|cereal|pasta|noodles?)\b/i,
    preferRe: /\b(?:superior|sliced|thick\s+slice|sandwich|white|brown)\b/i,
  },
  milk: {
    id: 'milk',
    label: 'Milk',
    allowedCategories: ['dairy'],
    allowedAisles: ['dairy-milk', 'dairy-general'],
    sizeKind: 'vol',
    minSize: 1900,
    maxSize: 2100,
    defaultSize: 2000,
    targetTolerance: 100,
    requiredRe: /\bmilk\b/i,
    compoundTrapRe:
      /milk[-\s]*shake|milk[-\s]*tart|butter[-\s]*milk|coco[-\s]*nut\s+milk|almond\s+milk|oat\s+milk|soy(?:a)?\s+milk|rice\s+milk|milk\s+powder|powdered\s+milk|condensed\s+milk|evaporated\s+milk|milk\s+chocolate|growth\s+milk|toddler\s+milk|infant\s+milk|formula\s+milk|body\s+milk|cleansing\s+milk|bath\s+milk|milk\s+bath|milk\s+drink|dairy\s+blend|flavou?red\s+milk|milk\s+biscuit/i,
    excludeRe:
      /\b(?:almond|soy|soya|oat|coconut|rice|condensed|evaporated|powder|powdered|milkshake|shake|chocolate|choc|strawberry|banana|caramel|vanilla|buttermilk|formula|growth|toddler|stage|infant|baby|kefir|flavou?red|flavour|lactose|yoghurt|yogurt|ice\s*cream|sour\s*cream|whipping\s*cream|double\s*cream|heavy\s*cream|pouring\s*cream|cooking\s*cream|fresh\s*cream|cream\s+cheese|cream\s+soda|creamer|coffee|tea|biscuit|biscuits|tart|tarts|lotion|bath|cleanser|cleansing|soap|wash|mask|body|face|hair|hand|shampoo|conditioner|dairy\s*blend|blend|dessert|pudding|custard|butter|cheese|mageu|amasi|maas|drink)\b/i,
    preferRe: /\b(?:full\s*cream|fresh|uht|long\s*life|low\s*fat)\b/i,
  },
  eggs: {
    id: 'eggs',
    label: 'Eggs',
    allowedCategories: ['dairy'],
    allowedAisles: ['dairy-eggs', 'dairy-general'],
    sizeKind: 'count',
    minSize: 6,
    maxSize: 60,
    defaultSize: 18,
    targetTolerance: 0,
    requiredRe: /\beggs?\b/i,
    compoundTrapRe:
      /egg[-\s]*free|free\s+of\s+egg|egg[-\s]*mayo|egg\s+mayonnaise|egg\s+sandwich|bacon\s*(?:&|and)\s*egg|egg\s+noodles?|egg\s+pasta|egg[-\s]*plant|egg\s+roll|chocolate\s+egg|easter\s+egg|surprise\s+egg|kinder\s+egg|vibrat(?:ing|or)\s+egg|egg\s+conditioner|egg\s+shampoo|egg\s+white\s+liquid|liquid\s+egg|boiled\s+egg|fried\s+egg|poached\s+egg|scrambled\s+egg|egg\s+tart|egg\s+pie|egg\s+salad|egg\s+replacer/i,
    excludeRe:
      /\b(?:boiled|hard[-\s]*boiled|soft[-\s]*boiled|fried|poached|scrambled|liquid|powder|powdered|pasteurised|mayo|mayonnaise|sandwich|sandwiches|bacon|toasted|toast|chocolate|choc|easter|kinder|surprise|marshmallow|candy|sweets?|fantastical|multi[-\s]*colou?red|colou?red|speckled|toy|toys|conditioner|shampoo|hair|vibrating|vibrator|massager|noodle|noodles|pasta|eggplant|cake|cakes|muffin|muffins|tart|tarts|quiche|omelette|cookie|cookies|biscuit|biscuits|roll|rolls|bun|buns|pie|pies|salad|wrap|wraps|burger|sausage|ham|cheese|dip|sauce|replacer|vegan|single|1s|1pk|1\s*pack)\b/i,
    preferRe: /\b(?:large|medium|extra\s*large|jumbo|free\s*range|grain|chilled)\b/i,
  },
  sugar: {
    id: 'sugar',
    label: 'Sugar',
    allowedCategories: ['pantry'],
    allowedAisles: ['pantry-baking-spreads', 'pantry-staples', 'pantry-general'],
    sizeKind: 'mass',
    minSize: 2000,
    maxSize: 2500,
    defaultSize: 2000,
    targetTolerance: 0,
    requiredRe: /\b(?:white|brown|refined|raw|golden\s+brown|light\s+brown|dark\s+brown|pure\s+white)\s+(?:cane\s+)?sugar\b|\bsugar\b/i,
    compoundTrapRe:
      /sugar[-\s]*free|no\s+sugar|zero\s+sugar|added\s+sugar|low\s+sugar|less\s+sugar|reduced\s+sugar|blood\s+sugar|sugar\s+support|sugar\s+scrub|sugar\s+wax|sugar\s+paste|sugar\s+snap|sugar\s+cone|sugar\s+syrup|sugar\s+substitute|icing\s+sugar|casto?r\s+sugar|sugar\s+spice|sugar\s+coated/i,
    excludeRe:
      /\b(?:free|zero|no|reduced|low|less|blood|icing|castor|caster|demerara|muscovado|coconut|vanilla|sweetener|sweeteners|stevia|xylitol|erythritol|aspartame|saccharin|canderel|equal|mint|mints|papermints?|breath|refresher|refreshers|gum|candy|candies|sweets?|chocolate|choc|biscuit|biscuits|cookie|cookies|scrub|wax|syrup|caplet|caplets|tablet|tablets|capsule|capsules|supplement|supplements|vitamin|vitamins|health|support|tea|coffee|milk|yoghurt|yogurt|drink|drinks|juice|cereal|oats|flour|jam|sauce|glaze|spice|rub|snap|snaps|cones?|beans|corn|peas|coating|coated|decoration|sprinkles|fondant)\b/i,
    preferRe: /\b(?:white|brown)\b/i,
  },
  rice: {
    id: 'rice',
    label: 'Rice',
    allowedCategories: ['pantry'],
    allowedAisles: ['pantry-staples', 'pantry-general'],
    sizeKind: 'mass',
    minSize: 1950,
    maxSize: 2050,
    defaultSize: 2000,
    targetTolerance: 50,
    requiredRe: /\brice\b/i,
    compoundTrapRe:
      /rice\s+flour|rice\s+milk|rice\s+paper|rice\s+vinegar|rice\s+noodles?|rice\s+cakes?|rice\s+crackers?|rice\s+crisps?|rice\s+crispies|rice\s+pudding|rice\s+mask|rice\s+cream|rice\s+water|rice\s+serum|rice\s+soap|rice\s+wash|rice\s+bran|rice\s+drink|rice\s+cereal|ginseng\s*(?:&|and)\s*rice/i,
    excludeRe:
      /\b(?:flour|milk|paper|vinegar|noodle|noodles|cake|cakes|cracker|crackers|crisp|crisps|crispies|pudding|mask|skincare|serum|cream|lotion|soap|wash|cleanser|shampoo|body|face|hair|cereal|popped|puffed|microwave|ready|instant|kit|mix|soup|salad|sushi|basmati|jasmine|arborio|risotto|wild|black|red|meal|bowl|flavou?red|seasoned|briyani|biryani|paella|pilaf|egg|chicken|beef|cheese|veg|vegetable|mushroom|curry|tomato|pepper|spice|sauce)\b/i,
    preferRe: /\b(?:parboiled|long\s*grain|white\s+rice)\b/i,
  },
  cooking_oil: {
    id: 'cooking_oil',
    label: 'Cooking oil',
    allowedCategories: ['pantry'],
    allowedAisles: ['pantry-oils-sauces', 'pantry-staples', 'pantry-general'],
    sizeKind: 'vol',
    minSize: 750,
    maxSize: 2000,
    defaultSize: 2000,
    targetTolerance: 0,
    requiredRe: /\b(?:sunflower|vegetable|cooking)\b.*\boil\b|\boil\b.*\b(?:sunflower|vegetable|cooking)\b/i,
    compoundTrapRe:
      /reduced\s+oil|low\s+oil|oil[-\s]*free|oil\s+mayo|oil\s+mayonnaise|oil\s+dressing|salad\s+dressing|mayo|mayonnaise|bath\s+oil|baby\s+oil|hair\s+oil|body\s+oil|bio[-\s]*oil|massage\s+oil|essential\s+oil|beard\s+oil|motor\s+oil|engine\s+oil|solid\s+vegetable\s+oil|spray\s*(?:&|and|'|n)\s*cook|cook\s*'?n\s*bake|in\s+(?:sunflower|vegetable|oil)|olive\s+oil|avocado\s+oil|avo\s+oil|coconut\s+oil|canola\s+oil|sesame\s+oil/i,
    excludeRe:
      /\b(?:mayo|mayonnaise|dressing|lite|light|reduced|salad|sandwich|spread|margarine|butter|canola|olive|avocado|avo|coconut|sesame|truffle|flax|macadamia|grapeseed|castor|essential|massage|beard|hair|body|baby|bath|soluble|motor|engine|lamp|lubricant|spray|holsum|solid|shortening|dripping|ghee|lard|anchovy|anchovies|tuna|sardine|sardines|pilchard|pilchards|mackerel|mussels|artichoke|artichokes|sun[-\s]*dried|pesto|dip|marinade|sauce|soup|serum|cleanser|lotion|cream|soap|wash|balm|fragrance|perfume|diffuser|burner|scented|margarine|vinegar|pickle|pickled|olives|tomatoes|peppers|beans|chips|crisps|noodles|popcorn|rice|tuna|fish)\b/i,
    preferRe: /\b(?:sunflower|cooking|vegetable)\b/i,
  },
  maize_meal: {
    id: 'maize_meal',
    label: 'Maize meal',
    allowedCategories: ['pantry'],
    allowedAisles: ['pantry-staples', 'pantry-general'],
    sizeKind: 'mass',
    minSize: 4900,
    maxSize: 5100,
    defaultSize: 5000,
    targetTolerance: 100,
    requiredRe: /\b(?:maize\s+meal|mielie\s+meal|super\s+maize|maize\s+super\s+meal)\b/i,
    compoundTrapRe:
      /instant\s+maize|maize\s+porridge|polenta\s+maize|corn\s*flour|maize\s+bread|maize\s+snack|maize\s+chips?|dog\s+food|pet\s+food/i,
    excludeRe:
      /\b(?:instant|flavou?r|flavou?red|porridge|sorghum|samp|polenta|grits|cornflour|bread|chip|chips|crisp|crisps|snack|snacks|biscuit|biscuits|dog|pet|mix|premix|muffin|cake|vanilla|strawberry|banana|chocolate|peanut|ginger|mageu|mahewu|drink|beverage)\b/i,
    preferRe: /\b(?:super\s+maize|no\.?\s*1|white\s+star|iwisa|ace|super\s+white)\b/i,
  },
};

export const STAPLE_RULE_LIST: readonly StapleRule[] = Object.values(STAPLE_RULES);

/**
 * Checks whether a raw query refers to one of the 7 core staples without
 * requesting an incompatible specialty variant or out-of-range size.
 */
export function detectStapleRule(
  rawQuery: string,
  parsedSize?: ParsedSize | null,
  parsedPackCount?: number | null
): StapleRule | null {
  const lower = String(rawQuery || '')
    .toLowerCase()
    .replace(/[ëéèê]/g, 'e')
    .replace(/\bm[ie]+lie\s*meal\b/g, 'maize meal')
    .trim();
  if (!lower) return null;

  // Strip explicit size/count/qty prefixes for checking the core staple phrase
  const cleaned = lower
    .replace(/^\d+\s*[x×]\s*/i, '')
    .replace(/\b\d+\s*[x×]\s*\d+(?:[.,]\d+)?\s*(?:kg|g|gr|ml|l|lt|ltr|litres?|pack|pk)\b/gi, ' ')
    .replace(/\b\d+(?:[.,]\d+)?\s*(?:kg|g|gr|ml|l|lt|ltr|litres?)\b/gi, ' ')
    .replace(/\b(?:half\s*(?:a\s*)?dozen|\d*\s*dozen|tray\s*(?:of\s*)?\d+|\d+\s*(?:pack|pk|eggs?|s)?)\b/gi, ' ')
    .replace(/\b(?:a|an|the|of|some|please|fresh|raw|large|medium|extra\s+large|jumbo|long\s*life|uht|full\s*cream|low\s*fat|sliced|thick\s*slice|loaf|loaves|bag|bottle|carton|tray|superior|parboiled|long\s*grain|pure|golden|light|dark|super|no\.?\s*1|white|brown|sunflower|vegetable|cooking)\b/gi, ' ')
    .replace(/[^a-z\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  let candidateId: StapleId | null = null;
  if (cleaned === 'bread' || cleaned === 'bread loaf') {
    candidateId = 'bread';
  } else if (cleaned === 'milk') {
    candidateId = 'milk';
  } else if (cleaned === 'egg' || cleaned === 'eggs') {
    candidateId = 'eggs';
  } else if (cleaned === 'sugar') {
    candidateId = 'sugar';
  } else if (cleaned === 'rice') {
    candidateId = 'rice';
  } else if (cleaned === 'oil') {
    // Only treat bare "oil" or "cooking/sunflower/vegetable oil" as cooking oil
    if (/\b(?:olive|avocado|avo|coconut|canola|sesame|truffle|baby|hair|body|bath|essential|massage|bio-?oil|motor|engine|beard|castor)\b/i.test(lower)) {
      return null;
    }
    candidateId = 'cooking_oil';
  } else if (cleaned === 'maize meal') {
    candidateId = 'maize_meal';
  }

  if (!candidateId) return null;
  const rule = STAPLE_RULES[candidateId];

  // Respect explicit specialty/variety modifiers in the user's query
  if (rule.compoundTrapRe.test(lower)) return null;
  if (candidateId === 'bread' && rule.excludeRe.test(lower)) return null;
  if (candidateId === 'milk' && /\b(?:almond|soy|soya|oat|coconut|condensed|evaporated|powder|powdered|shake|milkshake|chocolate|strawberry|banana|caramel|vanilla|buttermilk|formula|growth|lactose|skim|fat\s*free)\b/i.test(lower)) return null;
  if (candidateId === 'milk' && /\b6\s*[x×]\s*1\b/i.test(lower)) return null;
  if (candidateId === 'eggs' && rule.excludeRe.test(lower)) return null;
  if (candidateId === 'sugar' && /\b(?:icing|castor|caster|demerara|muscovado|coconut|vanilla|free|zero|sweetener|stevia|brown\s+sugar\s+substitute)\b/i.test(lower)) return null;
  if (candidateId === 'rice' && /\b(?:basmati|jasmine|arborio|risotto|wild|black|red|brown|flour|milk|paper|vinegar|noodle|cake|cracker|crisp|pudding|microwave|instant)\b/i.test(lower)) return null;
  if (candidateId === 'cooking_oil' && /\b(?:canola|olive|avocado|avo|coconut|sesame|truffle|mayo|mayonnaise|dressing|spray|baby|hair|body|bath|essential|massage|bio-?oil|motor|engine|solid|holsum)\b/i.test(lower)) return null;
  if (candidateId === 'maize_meal' && /\b(?:instant|porridge|sorghum|samp|polenta|grits|cornflour)\b/i.test(lower)) return null;

  // Respect explicit out-of-range size/count requests (e.g. "10kg maize meal", "1l milk", "6x1l milk")
  if (rule.sizeKind === 'mass' && parsedSize) {
    if (parsedSize.vol) return null;
    if (parsedSize.base < rule.minSize || parsedSize.base > rule.maxSize) return null;
  } else if (rule.sizeKind === 'vol' && parsedSize) {
    if (!parsedSize.vol) return null;
    if (parsedSize.base < rule.minSize || parsedSize.base > rule.maxSize) return null;
  } else if (rule.sizeKind === 'count' && typeof parsedPackCount === 'number' && parsedPackCount > 0) {
    if (parsedPackCount < rule.minSize || parsedPackCount > rule.maxSize) return null;
  }

  return rule;
}

/**
 * Checks whether a product is a compound/hyphenated non-staple trap
 * (e.g. "sugar-free", "reduced oil mayo", "bread-in-a-mug", "boiled egg").
 */
export function isCompoundTrapForStaple(productName: string, rule: StapleRule): boolean {
  const raw = String(productName || '').toLowerCase();
  if (rule.compoundTrapRe.test(raw)) return true;
  if (rule.excludeRe.test(raw)) return true;
  return false;
}

export function extractStapleMeasure(
  product: {name: string; size?: ParsedSize | null; packCount?: number | null},
  rule: StapleRule
): number | null {
  if (rule.sizeKind === 'count') {
    const raw = String(product.name || '');
    // Reject explicit "1s", "single", "each", "2 x 18" multipacks when matching single egg cartons
    if (/\b2\s*[x×]\s*\d+/i.test(raw)) return null;
    if (typeof product.packCount === 'number' && product.packCount > 0) {
      return product.packCount;
    }
    const trayM =
      raw.match(/\btray\s*(?:of\s*)?(\d+)\b/i) ||
      raw.match(/\b(\d+)\s*[-\s]?tray\b/i);
    if (trayM) return Number(trayM[1]) || null;
    const direct = raw.match(/\b(\d+)\s*(?:-?\s*(?:pack|pk|pck|pcs|pieces|eggs?)|'?s\b)/i);
    if (direct) return Number(direct[1]) || null;
    if (/\bhalf\s*(?:a\s*)?dozen\b/i.test(raw)) return 6;
    if (/\bdozen\b/i.test(raw)) return 12;
    return null;
  }

  // Mass or Volume: reject multipacks like "6 x 1 L" or "2 x 2 L"
  if (/\b\d+\s*[x×]\s*\d+(?:[.,]\d+)?\s*(?:kg|g|gr|ml|l|lt|ltr|litres?)\b/i.test(product.name)) {
    return null;
  }

  if (!product.size || product.size.base <= 0) return null;
  if (rule.sizeKind === 'vol' && !product.size.vol) return null;
  if (rule.sizeKind === 'mass' && product.size.vol) return null;
  return Math.round(product.size.base);
}

/**
 * Strict validation: product MUST match type, aisle, exclusions/traps, and normal size range.
 */
export function matchesStapleRule(
  product: Pick<IndexedProduct, 'name' | 'category' | 'aisleKey' | 'size' | 'packCount'>,
  rule: StapleRule,
  options?: {
    /** Optional query colour preference for bread ('white' | 'brown') or sugar ('white' | 'brown'). */
    wantColor?: 'white' | 'brown' | null;
    /** Require exact target size (within rule.targetTolerance). */
    targetSize?: number | null;
    /** Skip size range check (useful only for inspecting type validity). */
    ignoreSize?: boolean;
  }
): boolean {
  const rawName = String(product.name || '').trim();
  if (!rawName) return false;

  // 1) Product type phrase check
  if (!rule.requiredRe.test(rawName)) return false;

  // 2) Compound trap & exclusion word check (runs on raw text preserving hyphens!)
  if (isCompoundTrapForStaple(rawName, rule)) return false;

  // 3) Category & aisle check
  if (!rule.allowedCategories.includes(product.category)) return false;
  if (
    rule.allowedAisles &&
    product.aisleKey &&
    !rule.allowedAisles.includes(product.aisleKey)
  ) {
    return false;
  }

  // 4) Colour preference when explicitly requested (e.g. "white bread", "brown sugar")
  if (options?.wantColor === 'white') {
    if (!/\bwhite\b/i.test(rawName)) return false;
    if (rule.id === 'bread' && /\bbrown\b/i.test(rawName)) return false;
    if (rule.id === 'sugar' && /\bbrown\b/i.test(rawName)) return false;
  } else if (options?.wantColor === 'brown') {
    if (!/\bbrown\b/i.test(rawName)) return false;
    if (rule.id === 'bread' && /\bwhite\b/i.test(rawName)) return false;
    if (rule.id === 'sugar' && /\bwhite\b/i.test(rawName)) return false;
  }

  // 5) Size / pack count check
  if (!options?.ignoreSize) {
    const measure = extractStapleMeasure(product, rule);
    if (measure === null) return false;
    if (measure < rule.minSize || measure > rule.maxSize) return false;
    if (typeof options?.targetSize === 'number' && options.targetSize > 0) {
      if (Math.abs(measure - options.targetSize) > rule.targetTolerance) {
        return false;
      }
    }
  }

  return true;
}

/**
 * Picks the single canonical comparison size across shops for a staple rule.
 * Prefers the user's explicit size/count, then the rule's defaultSize if any shop carries it,
 * otherwise the valid size carried by the most shops.
 */
export function resolveStapleTargetSize(
  rule: StapleRule,
  candidates: ReadonlyArray<{store: string; product: Pick<IndexedProduct, 'name' | 'size' | 'packCount'>}>,
  explicitSize?: number | null
): number {
  if (typeof explicitSize === 'number' && explicitSize > 0) {
    return Math.round(explicitSize);
  }
  const byBucket = new Map<number, Set<string>>();
  for (const c of candidates) {
    const m = extractStapleMeasure(c.product, rule);
    if (m === null || m < rule.minSize || m > rule.maxSize) continue;
    // Normalize small tolerances (e.g. 690-710 -> 700, 1990-2010 -> 2000)
    let bucket = m;
    if (Math.abs(m - rule.defaultSize) <= rule.targetTolerance) {
      bucket = rule.defaultSize;
    }
    const stores = byBucket.get(bucket) || new Set<string>();
    stores.add(c.store);
    byBucket.set(bucket, stores);
  }

  if ((byBucket.get(rule.defaultSize)?.size ?? 0) >= 1) {
    return rule.defaultSize;
  }

  let bestBucket = rule.defaultSize;
  let bestCount = -1;
  for (const [bucket, stores] of byBucket.entries()) {
    if (stores.size > bestCount || (stores.size === bestCount && Math.abs(bucket - rule.defaultSize) < Math.abs(bestBucket - rule.defaultSize))) {
      bestBucket = bucket;
      bestCount = stores.size;
    }
  }
  return bestBucket;
}

/**
 * Maps a Basket Index item spec id to a shared StapleRule when applicable.
 */
export function getStapleRuleForBasketIndexId(itemId: string): StapleRule | null {
  switch (itemId) {
    case 'white-bread-700g':
    case 'brown-bread-700g':
      return STAPLE_RULES.bread;
    case 'full-cream-milk-2l':
      return STAPLE_RULES.milk;
    case 'eggs-18s':
      return STAPLE_RULES.eggs;
    case 'white-sugar-2-5kg':
    case 'brown-sugar-2kg':
      return STAPLE_RULES.sugar;
    case 'rice-2kg':
      return STAPLE_RULES.rice;
    case 'cooking-oil-2l':
    case 'cooking-oil-750ml':
      return STAPLE_RULES.cooking_oil;
    case 'maize-meal-5kg':
      return STAPLE_RULES.maize_meal;
    default:
      return null;
  }
}

export function formatStapleSizeLabel(size: number, kind: StapleRule['sizeKind']): string {
  if (kind === 'count') return `${size} pack`;
  if (kind === 'vol') {
    return size >= 1000 ? `${Number((size / 1000).toFixed(2))}L` : `${size}ml`;
  }
  return size >= 1000 ? `${Number((size / 1000).toFixed(2))}kg` : `${size}g`;
}

/**
 * Guards substitute matching in Cheapest Store so a core staple item is never
 * substituted with a compound trap (e.g. "reduced oil mayo" for cooking oil,
 * "sugar-free mints" for sugar, "bread-in-a-mug" for bread, "boiled egg" for eggs).
 */
export function isSafeStapleSubstitute(
  sourceProduct: Pick<IndexedProduct, 'name' | 'category' | 'aisleKey' | 'size' | 'packCount'>,
  candidateProduct: Pick<IndexedProduct, 'name' | 'category' | 'aisleKey' | 'size' | 'packCount'>
): boolean {
  for (const rule of STAPLE_RULE_LIST) {
    if (matchesStapleRule(sourceProduct, rule, {ignoreSize: true})) {
      return matchesStapleRule(candidateProduct, rule, {ignoreSize: true});
    }
  }
  return true;
}
