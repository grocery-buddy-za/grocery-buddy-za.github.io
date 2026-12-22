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

export function extractPackNumber(name: string): number | null {
  const m = name.match(/\b(\d+)\s*(?:-?\s*pack|pk|s\b|eggs\b|rolls\b)/i);
  if (!m) return null;
  const n = Number(m[1]);
  return n >= 2 && n <= 200 ? n : null;
}

export function extractSizeGramsOrMl(name: string): number | null {
  const m = name.match(
    /(?:(\d+)\s*[x×]\s*)?(\d+(?:[.,]\d+)?)\s*(kg|g|ml|l|ℓ)\b/i
  );
  if (!m) return null;
  const mult = Number(m[1]) || 1;
  const val = parseFloat(m[2].replace(',', '.')) * mult;
  const unit = m[3].toLowerCase().replace('ℓ', 'l');
  return unit === 'kg' || unit === 'l' ? val * 1000 : val;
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

  const qPack = extractPackNumber(queryName);
  const cPack = extractPackNumber(candidateName);
  if (qPack && cPack && qPack !== cPack) {
    return false;
  }

  const qSize = extractSizeGramsOrMl(queryName);
  const cSize = extractSizeGramsOrMl(candidateName);
  if (qSize && cSize && Math.abs(qSize - cSize) / Math.max(qSize, 1) > 0.35) {
    return false;
  }

  return true;
}
