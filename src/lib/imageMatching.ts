import type {ShopKey} from '../types/grocery';

export const SPAR_OWN_BRAND_RE =
  /\b(my\s*spar|spar2u|spar|supa\s*spar|superspar|kwik\s*spar|kwikspar|savemor|save\s*mor)\b/i;

export const PRIVATE_BRAND_RE =
  /\b(pnp|pick\s*n\s*pay|no\s*name|live\s*well|crafted\s*collection|ritebrand|rite\s*brand|pot\s*o['’]?\s*gold|simple\s*truth|forage|housebrand|dorsland|farmstead|championship|rooikrantz|kalahari|kitchen\s*pride|ubuntu|checkers|shoprite|my\s*spar|spar2u|spar|supa\s*spar|superspar|kwik\s*spar|kwikspar|savemor|save\s*mor|woolworths|w\.?lab|wbeauty|wcollection|medirite|makro|taste\s*&\s*more|best\s*cook|golden\s*ray|dew\s*drop|yum\s*fun|home\s*square|shibobo|dis-?chem|biogen|lifestyle\s*food|clicks|sorbet)\b/i;

const PNP_BRANDED_RE =
  /\b(pnp|pick\s*n\s*pay|no\s*name|live\s*well|crafted\s*collection)\b/i;
const CHECKERS_BRANDED_RE =
  /\b(checkers|forage\s*(?:&|and)\s*feast|simple\s*truth|housebrand)\b/i;
const SHOPRITE_BRANDED_RE =
  /\b(shoprite|ritebrand|rite\s*brand|pot\s*o['’]?\s*gold)\b/i;
const WOOLWORTHS_BRANDED_RE = /\b(woolworths|w\.?lab|wbeauty|wcollection)\b/i;
const MAKRO_BRANDED_RE =
  /\b(makro|taste\s*&\s*more|best\s*cook|golden\s*ray|dew\s*drop|yum\s*fun|home\s*square|shibobo)\b/i;
const DISCHEM_BRANDED_RE = /\b(dis-?chem)\b/i;
const CLICKS_BRANDED_RE = /\b(clicks)\b/i;
const SPAR_BRANDED_RE = SPAR_OWN_BRAND_RE;

export function isSparOwnBrandName(raw: string): boolean {
  return SPAR_OWN_BRAND_RE.test(String(raw || ''));
}

const HOTLINK_STOP_WORDS = new Set([
  'and',
  'the',
  'with',
  'for',
  'in',
  'of',
  'on',
  'or',
  'pack',
  'ea',
  'each',
  'all',
  'variants',
  'selected',
  'assorted',
  'buy',
  'any',
  'save',
  'now',
  'only',
  'per',
]);

const OPTIONAL_DESCRIPTOR_WORDS = new Set([
  'original',
  'taste',
  'plastic',
  'can',
  'cans',
  'bottle',
  'bottles',
  'local',
  'beer',
  'soft',
  'drink',
  'drinks',
  'cold',
  'regular',
  'standard',
  'long',
  'life',
  'uht',
  'process',
  'wholegrain',
  'high',
  'fiber',
  'fibre',
  'everyday',
  'bulk',
  'value',
  'super',
  'absorbent',
  'printed',
  'double',
  'ply',
  'fresh',
  'pure',
  'classic',
  '3in1',
  'soluble',
  'roast',
  'ground',
  'instant',
  'unisex',
  'diapers',
  'nappies',
  'pants',
  'pant',
  'disposable',
  'neutral',
  'aerosol',
  'spray',
  'collection',
  'signature',
  'limited',
  'edition',
  'men',
  'women',
  'bites',
  'toffee',
  'candy',
  'sweets',
  'slabs',
  'cream',
  'filled',
  'biscuit',
  'biscuits',
  'flavoured',
  'flavored',
  'fruit',
  'fruits',
  'single',
  'white',
  'mini',
  'econo',
  'refill',
  'concentrated',
  'laundry',
  'frozen',
  'crumbed',
  'kg',
  'adult',
  'adults',
  'children',
  'chil',
  'kids',
  'sensitive',
  'gentle',
  'unscented',
  'daily',
  'intensive',
  'extra',
  'ultra',
  'advanced',
  'formula',
  'care',
  'active',
  'total',
  'triple',
  'protective',
  'invisible',
  'tablet',
  'tablets',
  'tabs',
  'capsule',
  'capsules',
  'caps',
  'softgel',
  'softgels',
  'sachet',
  'sachets',
  'hydrating',
  'moisturising',
  'moisturizing',
  'combination',
  'oily',
  'dry',
  'touch',
  'light',
  'shade',
  'repair',
  'velvety',
  'spf50',
  'spf30',
  'spf15',
  'spf',
]);

const SEASONING_OR_SAUCE_RE =
  /\b(sauce|seasoning|marinade|spice|spices|rub|gravy|glaze|chutney|dressing|sachet|mix)\b/i;
const SOLID_PROTEIN_OR_BASE_RE =
  /\b(chops?|steak|steaks|boerewors|wors|mince|burgers?|patties|nuggets?|strips|fillets?|breasts?|thighs?|drumsticks?|wings?|milk|cheese|yoghurt|yogurt|butter|oil|rice|bread)\b/i;

export function isPrivateStoreBrandName(raw: string): boolean {
  const stripped = raw.replace(/^medirite\+?[:\s-]+/i, '').trim();
  return PRIVATE_BRAND_RE.test(stripped) || /^m\s+(?!&\s*m)/i.test(stripped);
}

export function hasCompetingPrivateBrand(
  candidateName: string,
  targetStore: ShopKey
): boolean {
  if (targetStore !== 'pnp' && PNP_BRANDED_RE.test(candidateName)) return true;
  if (targetStore !== 'checkers' && CHECKERS_BRANDED_RE.test(candidateName)) {
    return true;
  }
  if (targetStore !== 'shoprite' && SHOPRITE_BRANDED_RE.test(candidateName)) {
    return true;
  }
  if (
    targetStore !== 'woolworths' &&
    WOOLWORTHS_BRANDED_RE.test(candidateName)
  ) {
    return true;
  }
  if (
    targetStore !== 'makro' &&
    (MAKRO_BRANDED_RE.test(candidateName) ||
      /^m\s+(?!&\s*m)/i.test(candidateName.trim()))
  ) {
    return true;
  }
  if (targetStore !== 'dischem' && DISCHEM_BRANDED_RE.test(candidateName)) {
    return true;
  }
  if (targetStore !== 'clicks' && CLICKS_BRANDED_RE.test(candidateName)) {
    return true;
  }
  if (targetStore !== 'spar' && SPAR_BRANDED_RE.test(candidateName)) {
    return true;
  }
  return false;
}

const GENERIC_UNBRANDED_TOKENS = new Set([
  'fresh','organic','free','range','selected','choice','value','everyday','classic','assorted',
  'mini','large','medium','small','jumbo','baby','extra','super','regular','plain','sweet',
  'hot','mild','spicy','smoked','salted','unsalted','roasted','grilled','cooked','raw','lean',
  'fatty','boneless','skinless','sliced','diced','minced','shredded','grated','whole','half',
  'quarter','split','loose','prepack','prepacked','pack','pk','rolls','roll','buns','bun',
  'hamburger','hotdog','hot','dog','bread','maize','brown','white','seeded','rye','wholewheat',
  'sourdough','ciabatta','baguette','croissant','croissants','loaf','loaves','muffin','muffins',
  'scone','scones','doughnut','doughnuts','donut','donuts','vetkoek','rusk','rusks','cake',
  'cakes','cupcake','cupcakes','tart','tarts','pie','pies','quiche','pastry','wraps','pita',
  'naan','rotis','roti','french','garlic','herb','herbs','mince','steak','steaks','chop',
  'chops','boerewors','wors','fillet','fillets','thigh','thighs','drumstick','drumsticks',
  'wing','wings','breast','breasts','chicken','beef','pork','lamb','mutton','veal','venison',
  'ostrich','turkey','duck','fish','hake','salmon','trout','snoek','calamari','prawns','bacon',
  'ham','polony','vienna','viennas','sausage','sausages','russians','russian','biltong',
  'droewors','patty','patties','burger','burgers','meatballs','sosaties','kebabs','ribs',
  'belly','shoulder','brisket','roast','chuck','rump','sirloin','porterhouse','tbone','texan',
  'grillers','griller','braai','stewing','stew','goulash','carrot','carrots','potato','potatoes',
  'onion','onions','tomato','tomatoes','banana','bananas','apple','apples','orange','oranges',
  'pear','pears','grape','grapes','avocado','avocados','pumpkin','butternut','cabbage',
  'lettuce','spinach','broccoli','cauliflower','cucumber','mushroom','mushrooms','pepper',
  'peppers','sweetcorn','corn','pineapple','watermelon','melon','strawberry','strawberries',
  'blueberry','blueberries','lemon','lemons','lime','limes','peach','peaches','plum','plums',
  'mango','mangoes','naartjie','naartjies','fruit','veg','vegetables','vegetable','egg','eggs',
  'cheese','cheddar','gouda','mozzarella','feta','butter','cream','milk','yoghurt','yogurt',
  'platter','salad','deli','bakery','liver','spread','south','african','baked','beans','tomato',
  'sauce','marrow','brine'
]);

const GENERIC_CONNECTOR_TOKENS = new Set([
  'and', 'or', 'of', 'with', 'in', 'on', 'for', 'to', 'per', 'the', 'no', 'a',
]);

/**
 * Returns true for unbranded fresh produce, bakery rolls/bread, butchery cuts,
 * or deli items whose name contains no packaged brand token so they never borrow
 * a competing supermarket's product photo.
 */
export function isGenericUnbrandedItemName(raw: string): boolean {
  const cleaned = cleanHotlinkSearchTerm(raw, false, true).toLowerCase();
  if (!cleaned) return false;
  const tokens = cleaned
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .filter(
      (t) =>
        !/^(?:\d+x)?\d+(?:[.,]\d+)?(?:g|kg|ml|l|ℓ|pk|s|m)?$/.test(t) &&
        !GENERIC_CONNECTOR_TOKENS.has(t)
    );
  if (tokens.length === 0) return true;
  return tokens.every((t) => GENERIC_UNBRANDED_TOKENS.has(t));
}

const COMPETING_STORE_URL_HINTS: ReadonlyArray<{
  owners: readonly ShopKey[];
  pattern: RegExp;
}> = [
  {
    owners: ['woolworths'],
    pattern: /woolworthsstatic\.co\.za|woolworths\.co\.za|\/img\/woolies\/|\/product_images\/woolworths\//i,
  },
  {
    owners: ['pnp'],
    pattern: /cdn-prd-02\.pnp\.co\.za|pnp\.co\.za|\/img\/pnp\/|\/product_images\/pnp\//i,
  },
  {
    owners: ['checkers'],
    pattern: /www\.checkers\.co\.za|\/img\/checkers\/|\/product_images\/checkers\//i,
  },
  {
    owners: ['shoprite'],
    pattern: /www\.shoprite\.co\.za|\/img\/shoprite\/|\/product_images\/shoprite\//i,
  },
  {
    owners: ['checkers', 'shoprite'],
    pattern: /catalog\.sixty60\.co\.za|cdn\.sixty60\.co\.za/i,
  },
  {
    owners: ['makro'],
    pattern: /makro\.co\.za|\/img\/makro\/|\/product_images\/makro\//i,
  },
  {
    owners: ['dischem'],
    pattern: /dischem\.co\.za|\/img\/dischem\/|\/product_images\/dischem\//i,
  },
  {
    owners: ['clicks'],
    pattern: /clicks\.co\.za|\/img\/clicks\/|\/product_images\/clicks\//i,
  },
  {
    owners: ['spar'],
    pattern: /spar\.co\.za|\/img\/spar\/|\/product_images\/spar\//i,
  },
  {
    owners: ['takealot'],
    pattern: /media\.takealot\.com|takealot\.com|\/img\/takealot\/|\/product_images\/takealot\//i,
  },
];

export function hasCompetingStoreUrlHost(
  url?: string | null,
  targetStore?: ShopKey
): boolean {
  if (!url || !targetStore) return false;
  const normalized = url.trim();
  if (!normalized) return false;
  for (const hint of COMPETING_STORE_URL_HINTS) {
    if (!hint.owners.includes(targetStore) && hint.pattern.test(normalized)) {
      return true;
    }
  }
  return false;
}

function collapseSlashVariants(raw: string): string {
  return raw.replace(
    /\s+\/\s+[^0-9]+?(?=\s+\d|\s+(?:bar|soap|milk|cheese|juice|bread|eggs?|rice|tea|coffee|drink|oil|wors|chicken|beef|pork|toilet|rolls?|pack)\b|$)/gi,
    ' '
  );
}

export function stripPossessivesAndSpacing(raw: string): string {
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

export function cleanHotlinkSearchTerm(
  raw: string,
  compact = false,
  stripStorePrefix = false
): string {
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
      .replace(
        /^(?:woolworths|checkers|shoprite|my\s*spar|superspar|kwikspar|spar|pick\s*n\s*pay|pnp|makro|dis-?chem|clicks)\s+/i,
        ''
      )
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

export function makeBrandCacheKey(raw: string): string {
  return cleanHotlinkSearchTerm(raw, false, true)
    .toLowerCase()
    .replace(/[^\w\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 68);
}

export function normalizeWordToken(tok: string): string {
  if (tok.length > 4 && tok.endsWith('ies')) {
    return tok.slice(0, -3) + 'y';
  }
  if (tok.length > 4 && tok.endsWith('s') && !tok.endsWith('ss')) {
    return tok.slice(0, -1);
  }
  return tok;
}

export function tokenizeHotlinkName(s: string): string[] {
  return cleanHotlinkSearchTerm(s)
    .toLowerCase()
    .replace(/[^\w\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2 && !HOTLINK_STOP_WORDS.has(t))
    .map(normalizeWordToken);
}

export interface ProductSizeAndPack {
  pack: number;
  hasExplicitPack: boolean;
  unitValue: number | null;
  unit: 'g' | 'ml' | null;
  totalValue: number | null;
}

const STAGE_PREFIX_RE =
  /(?:^|[\s_-])(?:gold|stage|no|size|step|number|tier|level|formula|baby|toddler|phase|type|series|model|pack|size)\s*$/i;

function normalizeUnitValue(
  rawVal: string,
  rawUnit: string
): {value: number; unit: 'g' | 'ml'} {
  let val = parseFloat(rawVal.replace(',', '.'));
  const u = rawUnit.toLowerCase().replace('ℓ', 'l');
  let unit: 'g' | 'ml';
  if (u === 'kg') {
    val *= 1000;
    unit = 'g';
  } else if (u === 'mg') {
    val /= 1000;
    unit = 'g';
  } else if (u === 'l' || u === 'lt' || u === 'ltr') {
    val *= 1000;
    unit = 'ml';
  } else if (u === 'cl') {
    val *= 10;
    unit = 'ml';
  } else if (u === 'g') {
    unit = 'g';
  } else {
    unit = 'ml';
  }
  return {value: Math.round(val * 100) / 100, unit};
}

function preprocessSizeText(raw: string, isSlug = false): string {
  let s = String(raw || '')
    .toLowerCase()
    .replace(/ℓ/g, 'l')
    .replace(/×/g, 'x')
    .replace(/(\d+),\s*(\d+)\s*(kg|g|ml|l|lt|ltr|cl|mg)\b/gi, '$1.$2$3');

  // Remove nappy/diaper weight ranges like "(6 - 10 kg)", "6-10-kg", "15 kg and up"
  s = s.replace(/\b\d+\s*[-–—]\s*\d+[\s_-]*kg\b/gi, ' ');
  s = s.replace(/\b\d+[\s_-]*kg[\s_-]*(?:and|\+)[\s_-]*(?:up|over)\b/gi, ' ');

  if (isSlug) {
    // Restore hyphenated multipacks in URL slugs: "6-x-1-l" -> "6x1l", "2-x-125-g" -> "2x125g"
    s = s.replace(
      /\b(\d+)-x-(\d+)-(\d{1,3})-(kg|g|ml|l|lt|ltr|cl|mg)\b/gi,
      (_m, p, a, b, u) => {
        const isMassOrVolBig = /^(?:kg|l|lt|ltr)$/i.test(u);
        if (isMassOrVolBig || b.length === 1) {
          return `${p}x${a}.${b}${u}`;
        }
        return `${p}x${a} ${b}${u}`;
      }
    );
    s = s.replace(
      /\b(\d+)-x-(\d+)-(kg|g|ml|l|lt|ltr|cl|mg)\b/gi,
      '$1x$2$3'
    );
    // Restore hyphenated decimals in URL slugs: "1-5-l" -> "1.5l", "31-3-g" -> "31.3g", "1-035-l" -> "1.035l"
    // Avoid stage numbers ("alula-gold-3-900-g") and weight ranges ("6-10-kg" already removed above).
    s = s.replace(
      /\b(\d+)-(\d{1,3})-(kg|g|ml|l|lt|ltr|cl|mg)\b/gi,
      (full, a, b, u, offset, str) => {
        const before = str.slice(Math.max(0, offset - 16), offset);
        if (STAGE_PREFIX_RE.test(before)) {
          return `${a} ${b}${u}`;
        }
        const isBigUnit = /^(?:kg|l|lt|ltr)$/i.test(u);
        if (isBigUnit || b.length === 1) {
          return `${a}.${b}${u}`;
        }
        return `${a} ${b}${u}`;
      }
    );
    s = s.replace(/[_-]+/g, ' ');
  } else {
    s = s.replace(/[_-]+/g, ' ');
  }

  return s.replace(/\s+/g, ' ').trim();
}

export function parseProductSizeAndPack(
  raw: string,
  options?: {isSlug?: boolean}
): ProductSizeAndPack | null {
  const s = preprocessSizeText(raw, Boolean(options?.isSlug));
  if (!s) return null;

  // 1) Multipack with unit size: "6 x 1 l", "6x250ml", "2 x 125 g", "1 x 1.5 l"
  const multiMatch = s.match(
    /\b(\d+)\s*x\s*(\d+(?:\.\d+)?)\s*(kg|g|ml|l|lt|ltr|cl|mg)\b/i
  );
  if (multiMatch) {
    const count = Number(multiMatch[1]);
    const {value, unit} = normalizeUnitValue(multiMatch[2], multiMatch[3]);
    if (count >= 1 && count <= 500 && Number.isFinite(value) && value > 0) {
      return {
        pack: count,
        hasExplicitPack: true,
        unitValue: value,
        unit,
        totalValue: Math.round(count * value * 100) / 100,
      };
    }
  }

  // 2) Multipack with count word: "1 x 18 rolls", "2 x 12 pack"
  const multiPackOnly = s.match(
    /\b(\d+)\s*x\s*(\d+)\s*(?:rolls?|pack|pk|pck|eggs?|sachets?|bags?|cans?|bottles?|tins?|bars?|pods?|caps(?:ules)?|tabs(?:lets)?|wipes?|pads?|sheets?|pcs?|pieces?|s\b)/i
  );
  if (multiPackOnly) {
    const p1 = Number(multiPackOnly[1]);
    const p2 = Number(multiPackOnly[2]);
    const total = p1 * p2;
    if (total >= 2 && total <= 500) {
      return {
        pack: total,
        hasExplicitPack: true,
        unitValue: null,
        unit: null,
        totalValue: null,
      };
    }
  }

  // 3) Single unit size (ignore "per kg" / "p/kg" with no number)
  const sizeMatch = s.match(
    /\b(\d+(?:\.\d+)?)\s*(kg|g|ml|l|lt|ltr|cl|mg)\b/i
  );
  const parsedSize = sizeMatch
    ? normalizeUnitValue(sizeMatch[1], sizeMatch[2])
    : null;

  // 4) Pack count words: "pack of 6", "6 pack", "6 pk", "18 rolls", "60s"
  const packOfMatch = s.match(/\b(?:pack|box|case|tray|bundle)\s*of\s*(\d+)\b/i);
  const packCountRe =
    /\b(\d+)\s*(?:pack|pk|pck|rolls?|eggs?|sachets?|bags?|cans?|bottles?|tins?|bars?|pods?|caps(?:ules)?|tabs(?:lets)?|wipes?|nappies|diapers|pads|sheets?|pcs?|pieces?|s\b)/gi;
  let packFromCount = 0;
  let m: RegExpExecArray | null;
  while ((m = packCountRe.exec(s)) !== null) {
    const before = s.slice(Math.max(0, m.index - 16), m.index);
    if (/(?:^|[\s_-])(?:no|size|stage|step|number|tier|level|phase|type)\s*$/i.test(before)) {
      continue;
    }
    const n = Number(m[1]);
    if (n >= 2 && n <= 500) {
      packFromCount = n;
      break;
    }
  }
  const rawPack = packOfMatch ? Number(packOfMatch[1]) : packFromCount;
  const hasPack = rawPack >= 2 && rawPack <= 500;

  if (parsedSize && Number.isFinite(parsedSize.value) && parsedSize.value > 0) {
    const pack = hasPack ? rawPack : 1;
    return {
      pack,
      hasExplicitPack: hasPack,
      unitValue: parsedSize.value,
      unit: parsedSize.unit,
      totalValue: Math.round(pack * parsedSize.value * 100) / 100,
    };
  }

  if (hasPack) {
    return {
      pack: rawPack,
      hasExplicitPack: true,
      unitValue: null,
      unit: null,
      totalValue: null,
    };
  }

  return null;
}

export function extractPackNumber(name: string): number | null {
  const parsed = parseProductSizeAndPack(name);
  return parsed && parsed.pack > 1 ? parsed.pack : null;
}

export function extractSizeGramsOrMl(name: string): number | null {
  const parsed = parseProductSizeAndPack(name);
  return parsed?.totalValue ?? null;
}

/**
 * Returns true only when the source product's size and pack count match the target item.
 * - Single (pack 1) never matches a multipack (e.g. 6 x 1L, 6 pack).
 * - Multipack counts must match exactly (6 x 250ml !== 1.5L, 8 pack !== 18 rolls).
 * - Units must match (200g !== 200ml).
 * - Per-unit sizes must match within tolerance (default 3%).
 */
export function isSizeAndPackCompatible(
  queryName: string,
  candidateName: string,
  options?: {
    candidateIsSlug?: boolean;
    tolerance?: number;
  }
): boolean {
  const q = parseProductSizeAndPack(queryName);
  const c = parseProductSizeAndPack(candidateName, {
    isSlug: options?.candidateIsSlug,
  });
  const tolerance = options?.tolerance ?? 0.03;

  if (!q && !c) return true;
  if (!q && c) {
    // Do not assign a multipack photo to an item with no pack count.
    return c.pack === 1;
  }
  if (q && !c) {
    // Do not assign an unsized candidate photo to an explicit multipack item.
    return q.pack === 1;
  }

  if (q!.pack !== c!.pack) {
    return false;
  }

  if (q!.unit && c!.unit) {
    if (q!.unit !== c!.unit) {
      return false;
    }
    if (q!.unitValue && c!.unitValue) {
      const diffRatio =
        Math.abs(q!.unitValue - c!.unitValue) /
        Math.max(q!.unitValue, c!.unitValue);
      if (diffRatio > tolerance) {
        return false;
      }
    }
  }

  return true;
}

const WOOLIES_CDN_SLUG_RE =
  /^https?:\/\/assets\.woolworthsstatic\.co\.za\/([^/?#]+)\.jpe?g/i;
const R2_OR_CUSTOM_SLUG_RE =
  /^https?:\/\/(?:images\.grocerybuddyza\.co\.za|pub-[a-f0-9]+\.r2\.dev)\/[^/]+\/([^/?#]+?)(?:-[a-f0-9]{6,16})?\.(?:webp|jpe?g|png)/i;

/**
 * Extracts the source product name embedded in a retailer CDN URL slug, when present.
 */
export function extractProductNameFromImageUrl(
  url?: string | null
): {name: string; isSlug: true} | null {
  if (!url) return null;
  const trimmed = String(url).trim();
  const wm = trimmed.match(WOOLIES_CDN_SLUG_RE);
  if (wm?.[1]) {
    let stem = decodeURIComponent(wm[1]);
    stem = stem.replace(/-\d{6,14}(?:_\d+)?$/, '');
    const slugName = stem.replace(/\s+/g, ' ').trim();
    if (slugName) return {name: slugName, isSlug: true};
  }
  const rm = trimmed.match(R2_OR_CUSTOM_SLUG_RE);
  if (rm?.[1]) {
    const stem = decodeURIComponent(rm[1]);
    // Skip pure hash filenames like "1ca9b814b8d6387d"
    if (/^[a-f0-9]{12,40}$/i.test(stem)) return null;
    if (stem.includes('-')) {
      return {name: stem, isSlug: true};
    }
  }
  return null;
}

/**
 * Checks whether an image URL whose filename/slug encodes a source product name
 * is compatible with the target item's size and pack count.
 */
export function isImageUrlSizeCompatible(
  itemName: string,
  imageUrl?: string | null
): boolean {
  if (!itemName || !imageUrl) return true;
  const extracted = extractProductNameFromImageUrl(imageUrl);
  if (!extracted) return true;
  return isSizeAndPackCompatible(itemName, extracted.name, {
    candidateIsSlug: extracted.isSlug,
  });
}

export function isStrictHotlinkMatch(
  queryName: string,
  candidateName: string,
  store: ShopKey,
  candidateStore?: string
): boolean {
  const sameStore = Boolean(
    candidateStore &&
      (candidateStore === store ||
        (store === 'makro' && candidateStore === 'game'))
  );
  if (hasCompetingPrivateBrand(candidateName, store) && !sameStore) {
    return false;
  }
  if (isGenericUnbrandedItemName(queryName) && !sameStore) {
    return false;
  }

  // Prevent sauces/marinades/spices from matching actual cuts/milk/staples
  if (
    SOLID_PROTEIN_OR_BASE_RE.test(queryName) &&
    !SEASONING_OR_SAUCE_RE.test(queryName) &&
    SEASONING_OR_SAUCE_RE.test(candidateName)
  ) {
    return false;
  }

  const qTokens = tokenizeHotlinkName(queryName);
  const cTokensList = tokenizeHotlinkName(candidateName);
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
        (ct) =>
          (ct.length >= 4 && tok.length >= 4 && (ct.startsWith(tok) || tok.startsWith(ct)))
      )
  );
  if (!leadMatched) {
    return false;
  }

  const allNonSizeQ = qTokens.filter(
    (t) => !/^(?:\d+x)?\d+(?:g|kg|ml|l|ℓ|s|pk)?$/i.test(t)
  );
  const coreNonSizeQ = allNonSizeQ.filter(
    (t) => !OPTIONAL_DESCRIPTOR_WORDS.has(t)
  );
  const effectiveQ = coreNonSizeQ.length >= 2 ? coreNonSizeQ : allNonSizeQ;

  let hits = 0;
  for (const t of effectiveQ) {
    if (
      cTokens.has(t) ||
      cTokensList.some(
        (ct) =>
          ct.length >= 4 &&
          t.length >= 4 &&
          (ct.startsWith(t) || t.startsWith(ct))
      )
    ) {
      hits++;
    }
  }
  const ratio = effectiveQ.length ? hits / effectiveQ.length : 0;
  if (ratio < 0.55 || hits < Math.min(2, effectiveQ.length)) {
    return false;
  }

  if (!isSizeAndPackCompatible(queryName, candidateName)) {
    return false;
  }

  return true;
}
