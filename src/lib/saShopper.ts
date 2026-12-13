import {
  getShopInfo,
  getShopUpdateAge,
  getStoreLoyaltyProgram,
} from './format';
import {
  formatEffectiveUnitPrice,
  getRelatedProducts,
  getSingleUnitPrice,
} from './matcher';
import type {
  IndexedProduct,
  LoyaltyCardKey,
  ShopKey,
  ShopMeta,
} from '../types/grocery';

/**
 * Curated South African grocery, household, pharmacy, baby & liquor brands.
 * Keeps brand filter chips clean (never exposes generic words like "Fresh" or "Large").
 */
interface BrandDef {
  key: string;
  label: string;
  patterns: RegExp[];
}

function escapeRe(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function makeBrand(label: string, aliases: string[] = []): BrandDef {
  const key = label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const all = [label, ...aliases];
  const patterns = all.map(
    (term) => new RegExp(`(?:^|[^a-z0-9])${escapeRe(term.toLowerCase())}(?:$|[^a-z0-9])`)
  );
  return {key, label, patterns};
}

export const SA_KNOWN_BRANDS: BrandDef[] = [
  // Oils, pantry & maize/rice
  makeBrand('Sunfoil'),
  makeBrand('Excella'),
  makeBrand('B-Well', ['b well']),
  makeBrand('Tastic'),
  makeBrand('Spekko'),
  makeBrand('Aunt Caroline'),
  makeBrand('Iwisa'),
  makeBrand('White Star'),
  makeBrand('Ace'),
  makeBrand('Nyala'),
  makeBrand('Sasko'),
  makeBrand('Albany'),
  makeBrand('Blue Ribbon'),
  makeBrand('Snowflake'),
  makeBrand('Golden Cloud'),
  makeBrand('Koo'),
  makeBrand('Rhodes'),
  makeBrand('All Gold'),
  makeBrand('Mrs Ball’s', ['mrs balls', "mrs ball's"]),
  makeBrand('Wellington’s', ['wellingtons', "wellington's"]),
  makeBrand('Nola'),
  makeBrand('Crosse & Blackwell', ['crosse and blackwell']),
  makeBrand('Hellmann’s', ['hellmanns', "hellmann's"]),
  makeBrand('Steers'),
  makeBrand('Nando’s', ['nandos', "nando's"]),
  makeBrand('Jimmy’s', ['jimmys', "jimmy's"]),
  makeBrand('Knorr'),
  makeBrand('Knorrox'),
  makeBrand('Robertsons'),
  makeBrand('Rajah'),
  makeBrand('Ina Paarman', ['ina paarman’s', "ina paarman's"]),
  makeBrand('Royco'),
  makeBrand('Fatti’s & Moni’s', ['fattis', "fatti's", 'fatti’s']),
  makeBrand('Polana'),
  makeBrand('Indomie'),
  makeBrand('Maggi'),
  makeBrand('Lucky Star'),
  makeBrand('Glenryck'),
  makeBrand('Bull Brand'),
  makeBrand('Saldanha'),
  makeBrand('Black Cat'),
  makeBrand('Yum Yum'),
  makeBrand('Selati'),
  makeBrand('Huletts'),
  makeBrand('Illovo'),
  makeBrand('Marmite'),
  makeBrand('Bovril'),
  makeBrand('Nutella'),
  // Dairy & spreads
  makeBrand('Clover'),
  makeBrand('Parmalat'),
  makeBrand('Woodlands'),
  makeBrand('First Choice'),
  makeBrand('Fair Cape'),
  makeBrand('Douglasdale'),
  makeBrand('Dewfresh'),
  makeBrand('Bonnita'),
  makeBrand('Lancewood'),
  makeBrand('Melrose'),
  makeBrand('Danone'),
  makeBrand('Nutriday'),
  makeBrand('Activia'),
  makeBrand('Yogi Sip'),
  makeBrand('Crystal Valley'),
  makeBrand('Rama'),
  makeBrand('Stork'),
  makeBrand('Flora'),
  makeBrand('Lurpak'),
  makeBrand('Kerrygold'),
  makeBrand('President'),
  // Meat & frozen
  makeBrand('Eskort'),
  makeBrand('Enterprise'),
  makeBrand('Rainbow'),
  makeBrand('County Fair'),
  makeBrand('Farmer Brown'),
  makeBrand('Goldi'),
  makeBrand('Supreme'),
  makeBrand('Sea Harvest'),
  makeBrand('I&J', ['i & j']),
  makeBrand('McCain'),
  makeBrand('Fry’s', ["fry's", 'frys']),
  makeBrand('Ola'),
  makeBrand('Magnum'),
  makeBrand('Dairymaid'),
  makeBrand('Gatti'),
  // Breakfast & hot drinks
  makeBrand('Kellogg’s', ['kelloggs', "kellogg's"]),
  makeBrand('Jungle'),
  makeBrand('Bokomo'),
  makeBrand('Weet-Bix', ['weetbix']),
  makeBrand('ProNutro'),
  makeBrand('Futurelife'),
  makeBrand('Morvite'),
  makeBrand('Taystee Wheat'),
  makeBrand('Milo'),
  makeBrand('Ricoffy'),
  makeBrand('Nescafé', ['nescafe']),
  makeBrand('Jacobs'),
  makeBrand('Douwe Egberts'),
  makeBrand('Frisco'),
  makeBrand('Koffiehuis'),
  makeBrand('L’OR', ["l'or"]),
  makeBrand('Lavazza'),
  makeBrand('Five Roses'),
  makeBrand('Joko'),
  makeBrand('Glen'),
  makeBrand('Freshpak'),
  makeBrand('Laager'),
  makeBrand('Twinings'),
  makeBrand('Cremora'),
  makeBrand('Ellis Brown'),
  // Drinks
  makeBrand('Coca-Cola', ['coca cola', 'coke']),
  makeBrand('Fanta'),
  makeBrand('Sprite'),
  makeBrand('Stoney'),
  makeBrand('Sparletta'),
  makeBrand('Schweppes'),
  makeBrand('Pepsi'),
  makeBrand('7Up', ['7 up']),
  makeBrand('Twist'),
  makeBrand('Jive'),
  makeBrand('Liqui-Fruit', ['liqui fruit', 'liquifruit']),
  makeBrand('Ceres'),
  makeBrand('Rhodes'),
  makeBrand('Tropika'),
  makeBrand('Oros'),
  makeBrand('Halls'),
  makeBrand('Appletiser'),
  makeBrand('Grapetiser'),
  makeBrand('Red Bull'),
  makeBrand('Monster'),
  makeBrand('Score'),
  makeBrand('Switch'),
  makeBrand('Dragon'),
  makeBrand('Energade'),
  makeBrand('Powerade'),
  makeBrand('Bonaqua'),
  makeBrand('Valpré', ['valpre']),
  makeBrand('Aquellé', ['aquelle']),
  makeBrand('Lipton'),
  makeBrand('Bos'),
  // Snacks, biscuits & confectionery
  makeBrand('Simba'),
  makeBrand('Lay’s', ['lays', "lay's"]),
  makeBrand('Doritos'),
  makeBrand('NikNaks', ['nik naks']),
  makeBrand('Fritos'),
  makeBrand('Willards'),
  makeBrand('Pringles'),
  makeBrand('Bakers'),
  makeBrand('Baumann’s', ['baumanns', "baumann's"]),
  makeBrand('Oreo'),
  makeBrand('Cadbury'),
  makeBrand('Nestlé', ['nestle']),
  makeBrand('Lindt'),
  makeBrand('Beacon'),
  makeBrand('Ferrero'),
  makeBrand('KitKat', ['kit kat']),
  makeBrand('Maynards'),
  makeBrand('Manhattan'),
  makeBrand('Stimorol'),
  makeBrand('Dentyne'),
  // Household & cleaning
  makeBrand('Sunlight'),
  makeBrand('Omo'),
  makeBrand('Ariel'),
  makeBrand('Surf'),
  makeBrand('Skip'),
  makeBrand('Maq'),
  makeBrand('Sta-Soft', ['sta soft', 'stasoft']),
  makeBrand('Comfort'),
  makeBrand('Handy Andy'),
  makeBrand('Domestos'),
  makeBrand('Jik'),
  makeBrand('Harpic'),
  makeBrand('Mr Muscle'),
  makeBrand('Vanish'),
  makeBrand('Finish'),
  makeBrand('Pine Gel'),
  makeBrand('Air Wick', ['airwick']),
  makeBrand('Glade'),
  makeBrand('Doom'),
  makeBrand('Mortein'),
  makeBrand('Peaceful Sleep'),
  makeBrand('Baby Soft', ['babysoft']),
  makeBrand('Twinsaver'),
  makeBrand('Kleenex'),
  makeBrand('Cuddlers'),
  // Personal care, baby & pharmacy
  makeBrand('Dove'),
  makeBrand('Nivea'),
  makeBrand('Vaseline'),
  makeBrand('Lux'),
  makeBrand('Protex'),
  makeBrand('Dettol'),
  makeBrand('Lifebuoy'),
  makeBrand('Palmolive'),
  makeBrand('Shield'),
  makeBrand('Rexona'),
  makeBrand('Axe'),
  makeBrand('Colgate'),
  makeBrand('Aquafresh'),
  makeBrand('Sensodyne'),
  makeBrand('Oral-B', ['oral b']),
  makeBrand('Listerine'),
  makeBrand('Garnier'),
  makeBrand('L’Oréal', ['loreal', "l'oreal", 'l oreal']),
  makeBrand('Eucerin'),
  makeBrand('Cetaphil'),
  makeBrand('CeraVe'),
  makeBrand('Bioderma'),
  makeBrand('Neutrogena'),
  makeBrand('Bio-Oil', ['bio oil']),
  makeBrand('Ingram’s', ['ingrams', "ingram's"]),
  makeBrand('Pond’s', ['ponds', "pond's"]),
  makeBrand('Johnson’s', ['johnsons', "johnson's"]),
  makeBrand('Pantene'),
  makeBrand('Tresemmé', ['tresemme']),
  makeBrand('Head & Shoulders'),
  makeBrand('Dark & Lovely', ['dark and lovely']),
  makeBrand('Gillette'),
  makeBrand('Bic'),
  makeBrand('Always'),
  makeBrand('Lil-Lets', ['lil lets']),
  makeBrand('Kotex'),
  makeBrand('Huggies'),
  makeBrand('Pampers'),
  makeBrand('Purity'),
  makeBrand('Cerelac'),
  makeBrand('Nan'),
  makeBrand('Panado'),
  makeBrand('Grand-Pa', ['grandpa', 'grand pa']),
  makeBrand('Disprin'),
  makeBrand('Nurofen'),
  makeBrand('Centrum'),
  makeBrand('Bioplus'),
  makeBrand('Berocca'),
  makeBrand('Corenza'),
  makeBrand('Med-Lemon', ['med lemon']),
  makeBrand('Eno'),
  makeBrand('Gaviscon'),
  makeBrand('Rennie'),
  makeBrand('Vicks'),
  makeBrand('Elastoplast'),
  // Pet
  makeBrand('Bobtail'),
  makeBrand('Husky'),
  makeBrand('Montego'),
  makeBrand('Pedigree'),
  makeBrand('Whiskas'),
  makeBrand('Pamper'),
  makeBrand('Promeal'),
  // Store private labels
  makeBrand('Woolworths', ['ww']),
  makeBrand('No Name'),
  makeBrand('Ritebrand'),
  makeBrand('Simple Truth'),
  makeBrand('Forage & Feast'),
  makeBrand('Housebrand'),
  makeBrand('Clicks'),
  makeBrand('Dis-Chem', ['dischem']),
  // Liquor
  makeBrand('Castle'),
  makeBrand('Carling'),
  makeBrand('Savanna'),
  makeBrand('Hunter’s', ['hunters', "hunter's"]),
  makeBrand('Heineken'),
  makeBrand('Windhoek'),
  makeBrand('Amstel'),
  makeBrand('Corona'),
  makeBrand('Brutal Fruit'),
  makeBrand('Bernini'),
  makeBrand('Klipdrift'),
  makeBrand('Richelieu'),
  makeBrand('KWV'),
  makeBrand('Nederburg'),
  makeBrand('Four Cousins'),
  makeBrand('Robertson Winery'),
  makeBrand('Smirnoff'),
  makeBrand('Gordon’s', ['gordons', "gordon's"]),
  makeBrand('Jameson'),
  makeBrand('Johnnie Walker'),
  makeBrand('Amarula'),
];

// Deduplicate brand definitions by key (keep first)
const BRAND_MAP = new Map<string, BrandDef>();
for (const def of SA_KNOWN_BRANDS) {
  if (!BRAND_MAP.has(def.key)) {
    BRAND_MAP.set(def.key, def);
  }
}
const UNIQUE_BRANDS = Array.from(BRAND_MAP.values());

/**
 * Returns true if the product carries an active discount/promo signal:
 * multi-buy bundle, combo deal, positive saving, card-only lower price,
 * or explicit struck-through regular ("was") price above shelf price.
 */
export function isItemOnSpecial(item: IndexedProduct): boolean {
  if (item.multiBuy) return true;
  if (item.combo.isCombo) return true;
  if (item.combo.saving > 0.01) return true;
  if (item.card && item.cardPrice > 0 && item.cardPrice + 0.01 < item.price) {
    return true;
  }
  if (
    typeof item.combo.regularPrice === 'number' &&
    item.combo.regularPrice > item.price + 0.01
  ) {
    return true;
  }
  return false;
}

/**
 * Checks whether an indexed product matches a known SA brand key.
 */
export function itemMatchesBrand(
  item: IndexedProduct,
  brandKey: string
): boolean {
  if (!brandKey || brandKey === 'all') return true;
  const def = BRAND_MAP.get(brandKey);
  if (!def) return false;
  const text = item.lowerName;
  return def.patterns.some((re) => re.test(text));
}

export interface BrandChipOption {
  key: string;
  label: string;
  count: number;
}

/**
 * Computes the most common recognised SA brands across a set of products.
 * Scans up to `maxScan` items if the slice is huge to stay fast on budget phones.
 */
export function extractTopBrands(
  items: IndexedProduct[],
  maxBrands = 10,
  minCount = 2
): BrandChipOption[] {
  if (items.length === 0) return [];
  const counts = new Map<string, number>();

  for (const item of items) {
    const text = item.lowerName;
    for (const def of UNIQUE_BRANDS) {
      if (def.patterns.some((re) => re.test(text))) {
        counts.set(def.key, (counts.get(def.key) || 0) + 1);
      }
    }
  }

  const effectiveMin = items.length <= 12 ? 1 : minCount;
  const ranked: BrandChipOption[] = [];
  for (const [key, count] of counts.entries()) {
    if (count < effectiveMin) continue;
    const def = BRAND_MAP.get(key);
    if (!def) continue;
    ranked.push({key, label: def.label, count});
  }

  ranked.sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
  return ranked.slice(0, maxBrands);
}

export interface StoreComparisonRow {
  store: ShopKey;
  storeLabel: string;
  product: IndexedProduct;
  normalPrice: number;
  cardPrice: number;
  effectivePrice: number;
  hasCardDiscount: boolean;
  loyaltyName: string;
  unitDisplay: string;
  isCurrent: boolean;
  isCheapest: boolean;
  exactBarcodeMatch: boolean;
  diffRand: number;
  diffPct: number;
  isStale: boolean;
  updatedShort: string;
}

export interface StoreComparisonResult {
  rows: StoreComparisonRow[];
  cheapestPrice: number;
  cheapestStoreLabel: string;
  dearestPrice: number;
  dearestStoreLabel: string;
  maxSavingRand: number;
  maxSavingPct: number;
}

const STOP_WORDS = new Set([
  'the',
  'and',
  'for',
  'with',
  'pack',
  'assorted',
  'each',
  'per',
  'buy',
  'any',
  'save',
  'new',
  'original',
  'classic',
  'value',
  'combo',
  'deal',
  'special',
  'select',
  'selected',
  'range',
  'free',
  'fresh',
]);

function significantTokens(name: string): string[] {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !STOP_WORDS.has(w) && !/^\d+(g|kg|ml|l|s|pk|x)?$/.test(w));
}

function sizeCloseEnough(a: IndexedProduct, b: IndexedProduct): boolean {
  if (!a.size || !b.size) return true;
  if (a.size.vol !== b.size.vol) return false;
  const ratio = Math.max(a.size.base, b.size.base) / Math.max(1, Math.min(a.size.base, b.size.base));
  return ratio <= 1.65;
}

/**
 * Builds a side-by-side store comparison table for a product:
 * includes the current item plus the closest match per rival store
 * (exact EAN barcode match first, then high-overlap related products).
 */
export function buildStoreComparisonRows(
  product: IndexedProduct,
  catalogue: IndexedProduct[],
  ownedCards: LoyaltyCardKey[],
  shopMetas?: Partial<Record<ShopKey, ShopMeta>>,
  todayOverride?: string
): StoreComparisonResult {
  const bestByStore = new Map<
    ShopKey,
    {item: IndexedProduct; exactBarcode: boolean; score: number}
  >();
  bestByStore.set(product.store, {
    item: product,
    exactBarcode: true,
    score: 10_000,
  });

  // 1. Exact EAN / barcode matches across other stores
  const baseEans = new Set((product.eans || []).map((e) => e.trim()).filter(Boolean));
  if (baseEans.size > 0) {
    for (const cand of catalogue) {
      if (cand.store === product.store || cand.id === product.id) continue;
      if (!cand.eans || cand.eans.length === 0) continue;
      const hit = cand.eans.some((e) => baseEans.has(e.trim()));
      if (!hit) continue;
      const prev = bestByStore.get(cand.store);
      const candPrice = getSingleUnitPrice(cand, ownedCards);
      if (
        !prev ||
        !prev.exactBarcode ||
        candPrice < getSingleUnitPrice(prev.item, ownedCards)
      ) {
        bestByStore.set(cand.store, {
          item: cand,
          exactBarcode: true,
          score: 5_000,
        });
      }
    }
  }

  // 2. Strong name/brand/size matches via getRelatedProducts
  const baseTokens = new Set(significantTokens(product.name));
  const related = getRelatedProducts(product, catalogue, 30);
  for (const cand of related) {
    if (cand.store === product.store) continue;
    if (bestByStore.get(cand.store)?.exactBarcode) continue;
    if (!sizeCloseEnough(product, cand)) continue;

    const candTokens = significantTokens(cand.name);
    let overlap = 0;
    for (const tk of candTokens) {
      if (baseTokens.has(tk)) overlap += 1;
    }
    const minNeeded = baseTokens.size >= 3 ? 2 : 1;
    if (overlap < minNeeded) continue;

    const sizeBonus =
      product.size && cand.size && product.size.vol === cand.size.vol && product.size.base === cand.size.base
        ? 3
        : 0;
    const aisleBonus = product.aisleKey === cand.aisleKey ? 1.5 : 0;
    const jaccard =
      overlap / Math.max(1, baseTokens.size + candTokens.length - overlap);
    const score = overlap * 2 + jaccard * 4 + sizeBonus + aisleBonus;

    const prev = bestByStore.get(cand.store);
    if (!prev || score > prev.score) {
      bestByStore.set(cand.store, {item: cand, exactBarcode: false, score});
    }
  }

  const rawRows = Array.from(bestByStore.values()).map(({item, exactBarcode}) => {
    const info = getShopInfo(item.store);
    const loyalty = getStoreLoyaltyProgram(item.store);
    const normalPrice = item.price;
    const hasCardDiscount =
      Boolean(item.card) && item.cardPrice > 0 && item.cardPrice + 0.01 < item.price;
    const cardPrice = hasCardDiscount ? item.cardPrice : item.price;
    const effectivePrice = getSingleUnitPrice(item, ownedCards);
    const unitDisplay = formatEffectiveUnitPrice(item, ownedCards) || item.unitDisplay || '';
    const age = getShopUpdateAge(shopMetas?.[item.store], todayOverride);

    return {
      store: item.store,
      storeLabel: info.label,
      product: item,
      normalPrice,
      cardPrice,
      effectivePrice,
      hasCardDiscount,
      loyaltyName: loyalty.name,
      unitDisplay,
      isCurrent: item.id === product.id,
      isCheapest: false,
      exactBarcodeMatch: exactBarcode,
      diffRand: 0,
      diffPct: 0,
      isStale: age.isStale,
      updatedShort: age.compactCardLabel,
    };
  });

  rawRows.sort(
    (a, b) =>
      a.effectivePrice - b.effectivePrice ||
      a.normalPrice - b.normalPrice ||
      a.storeLabel.localeCompare(b.storeLabel)
  );

  const cheapestPrice = rawRows[0]?.effectivePrice ?? 0;
  const dearestRow = rawRows[rawRows.length - 1];
  const dearestPrice = dearestRow?.effectivePrice ?? cheapestPrice;

  for (const row of rawRows) {
    const diff = Math.round((row.effectivePrice - cheapestPrice) * 100) / 100;
    row.diffRand = diff > 0.005 ? diff : 0;
    row.isCheapest = row.diffRand === 0;
    row.diffPct =
      row.diffRand > 0 && cheapestPrice > 0
        ? Math.round((row.diffRand / cheapestPrice) * 100)
        : 0;
  }

  const maxSavingRand =
    rawRows.length >= 2
      ? Math.max(0, Math.round((dearestPrice - cheapestPrice) * 100) / 100)
      : 0;
  const maxSavingPct =
    maxSavingRand > 0 && dearestPrice > 0
      ? Math.round((maxSavingRand / dearestPrice) * 100)
      : 0;

  return {
    rows: rawRows,
    cheapestPrice,
    cheapestStoreLabel: rawRows[0]?.storeLabel || '',
    dearestPrice,
    dearestStoreLabel: dearestRow?.storeLabel || '',
    maxSavingRand,
    maxSavingPct,
  };
}

export interface TravelDeliveryPreset {
  amount: number;
  label: string;
  shortLabel: string;
  hint: string;
}

export const TRAVEL_DELIVERY_PRESETS: TravelDeliveryPreset[] = [
  {
    amount: 0,
    label: 'Same mall / walk',
    shortLabel: 'Walk · R0',
    hint: 'R0 extra',
  },
  {
    amount: 25,
    label: 'Nearby drive',
    shortLabel: 'Drive · R25',
    hint: 'R25 petrol',
  },
  {
    amount: 35,
    label: 'Sixty60 / Dash / ASAP',
    shortLabel: 'App · R35',
    hint: 'R35 fee',
  },
  {
    amount: 45,
    label: 'Standard delivery',
    shortLabel: 'Delivery · R45',
    hint: 'R45 fee',
  },
  {
    amount: 60,
    label: 'Taxi / Uber',
    shortLabel: 'Taxi · R60',
    hint: 'R60 trip',
  },
];

const VAT_ZERO_NON_FOOD_CATEGORIES = new Set([
  'personal',
  'health',
  'pet',
  'household',
  'liquor',
  'appliances',
  'devices',
]);

/**
 * Identifies South African 0%-VAT essential goods (Schedule 2 Part B of the SA
 * VAT Act + 2019 extensions: brown bread, maize meal, samp, mealie rice, rice,
 * dried beans/lentils, tinned pilchards/sardines, plain milk/amasi/milk powder,
 * hen eggs, vegetable cooking oil excl. olive oil, fresh fruit & vegetables,
 * wheat/cake/bread flour, and sanitary pads).
 */
export function isVatZeroRatedItem(
  itemOrName:
    | string
    | {name: string; lowerName?: string; category?: string},
  explicitCategory?: string
): boolean {
  const raw =
    typeof itemOrName === 'string'
      ? itemOrName
      : itemOrName.lowerName || itemOrName.name;
  const text = raw.toLowerCase().trim();
  if (!text) return false;

  const category =
    explicitCategory ??
    (typeof itemOrName === 'string' ? undefined : itemOrName.category);

  // Sanitary pads / towels (0% VAT since April 2019, even inside personal care)
  if (
    /\b(sanitary\s+(?:pad|pads|towel|towels)|maxi\s+pads?|ultra\s+thin\s+pads?|always\s+ultra|stayfree\s+(?:maxi|ultra|pads?)|lil[-\s]?lets\s+pads?|kotex\s+(?:maxi|ultra|pads?))\b/.test(
      text
    ) &&
    !/\b(tampon|pantyliner|liner|wash|wipe)\b/.test(text)
  ) {
    return true;
  }

  // Non-food categories cannot qualify via food keywords (e.g. "Vichy Hydrating Milk")
  if (category && VAT_ZERO_NON_FOOD_CATEGORIES.has(category)) {
    return false;
  }

  // Non-food items & household/hardware containers (even if upstream misclassified as produce)
  if (
    /\b(cloth|duster|sponge|scourer|glove|nail\s+brush|shoe\s+polish|polish|dishwashing|detergent|bleach|cleaner|carry\s+bag|shopping\s+bag|container|dispenser|saver\s+with\s+lid|stainless\s+steel|tumbler|thermos|flask|candle|firelighter|charcoal|fertilis|compost|seedling|bouquet|flower)\b/.test(
      text
    )
  ) {
    return false;
  }

  // Global processed-food / pasta / confectionery / condiment exclusions
  if (
    /\b(chocolates?|fairy\s+eggs|easter|marshmallows?|kinder|candy|sweets?|biscuits?|rusks?|cookies?|wafers?|muffins?|chips|crisps|snacks?|flavoured|flavored|flavour|milkshakes?|ice\s*cream|custard|dessert|pudding|jelly|jellies|puffs?|pastry|pastries|quiches?|pies?|samoosas?|samosas?|swiss\s+roll|cakes?(?!\s+(?:wheat\s+)?flour)|yoghurt|yogurt|cheese|butter|margarine|spreading|spread|ghee|cream(?!\s+milk)|condensed|evaporated|creamer|cremora|ellis\s+brown|mayo|mayonnaise|sauce(?!\s*(?:\d|tin|can))|chutney|jam|marmalade|curd|compote|harissa|dukkah|vinaigrette|dressing|paste|puree|sun[-\s]?dried|soup|royco|knorrox|cook[-\s]?in|deli\b|juice|nectar|smoothie|cordial|oros|soda|coke|fanta|sprite|energade|energy\s+drinks?|sparkling|splash|tea|coffee|nescafe|ricoffy|pasta|linguini|linguine|spaghetti|macaroni|penne|fusilli|tagliatelle|noodles?|risotto|spices?|grinder|seasoning|crushed\s+chillies|chilli\s+flakes|curried|three\s+bean\s+salad|bean\s+salad|biltong|salted|roasted|beef|chicken|pork|lamb|mutton|bacon|boerewors|sausage|mince)\b/.test(
      text
    ) &&
    !/\b(pilchards?|sardines?)\b.*\btomato\s+sauce\b/.test(text)
  ) {
    return false;
  }

  // 1. Brown & wholewheat bread (white bread, rolls, buns, croissants remain 15% VAT)
  if (
    /\b(brown\s+(?:bread|loaf|toast|sliced)|whole\s*wheat\s+bread|wholegrain\s+bread|low\s+gi\s+brown)\b/.test(
      text
    ) &&
    !/\b(roll|rolls|bun|buns|croissant|brioche|garlic|crumpet|muffin|cake|white\s+bread)\b/.test(
      text
    )
  ) {
    return true;
  }

  // 2. Maize meal, samp, mealie rice & dried mealies
  if (
    /\b(maize\s*meal|mielie\s*meal|mealie\s*meal|super\s+maize|braai\s*pap|pap\s+meal|samp|mealie\s*rice|mielie\s*rice|dried\s+mealies)\b/.test(
      text
    ) &&
    !/\b(instant\s+porridge|flavoured|flavored|ready\s+to\s+eat)\b/.test(text)
  ) {
    return true;
  }

  // 3. Rice (excluding rice cakes, rice krispies, rice noodles, rice pudding)
  if (
    /\b(parboiled\s+rice|long\s+grain\s+rice|basmati\s+rice|jasmine\s+rice|brown\s+rice|white\s+rice|savoury\s+rice(?=\s+\d)|tastic.*rice|spekko.*rice|rice\s+\d+(?:g|kg))\b/.test(
      text
    ) &&
    !/\b(cake|cakes|crisp|krispies|cracker|puff|puffed|noodle|noodles|vinegar|milk|pudding|risotto|savoury\s+rice\s+mix)\b/.test(
      text
    )
  ) {
    return true;
  }

  // 4. Wheat flour & brown wheaten meal (cake flour, white/brown bread flour)
  if (
    /\b(cake\s+(?:wheat\s+)?flour|white\s+bread\s+flour|brown\s+bread\s+flour|whole\s*wheat\s+flour|brown\s+wheaten\s+meal|all\s+purpose\s+flour|bread\s+flour)\b/.test(
      text
    ) &&
    !/\b(self[-\s]?raising|premix|mix|pancake|flapjack|waffle|muffin|banana)\b/.test(
      text
    )
  ) {
    return true;
  }

  // 5. Dried beans, lentils & split peas (tinned baked beans in tomato sauce are 15% VAT)
  if (
    /\b(lentils|split\s+peas|dried\s+beans|dry\s+beans|sugar\s+beans|speckled\s+beans|butter\s+beans|haricot\s+beans)\b/.test(
      text
    ) &&
    !/\b(baked\s+beans|in\s+tomato|tomato\s+sauce|chilli|curry|canned|tinned)\b/.test(
      text
    )
  ) {
    return true;
  }

  // 6. Tinned pilchards & sardines
  if (/\b(pilchards?|sardines?)\b/.test(text) && !/\b(paste|risotto|pasta)\b/.test(text)) {
    return true;
  }

  // 7. Hen eggs (pack of 6, 12, 18, 30, free range eggs etc.)
  if (
    /\b(eggs?)\b/.test(text) &&
    !/\b(eggplant|roll|rolls|fried\s+rice|salad|benedict|tart|custard|nog|tub\s+600)\b/.test(
      text
    )
  ) {
    return true;
  }

  // 8. Milk (cow's milk — fresh, UHT/long-life, low-fat, skim, amasi/maas, milk powder)
  if (
    /\b(full\s+cream\s+milk|low\s+fat\s+milk|fat\s+free\s+milk|skim\s+milk|fresh\s+milk|long\s+life\s+milk|uht\s+(?:full\s+cream\s+|low\s+fat\s+|fat\s+free\s+)?milk|everfresh.*milk|milk\s+powder|dairy\s+(?:powder\s+)?blend|amasi|maas|inkomazi)\b/.test(
      text
    ) ||
    (/\bmilk\b/.test(text) &&
      /\b(\d+\s*(?:ml|l)|6\s*x\s*1\s*l)\b/.test(text) &&
      !/\b(almond|oat|soy|soya|coconut|rice|macadamia|cashew|body|skin|sun|spf|lotion|cleans|hydrat|baby\s+formula|lactogen|nan\b|s-?26|similac)\b/.test(
        text
      ))
  ) {
    return true;
  }

  // 9. Vegetable cooking oil (sunflower, canola, soya, maize/corn — excl. olive oil)
  if (
    /\b(sunflower\s+(?:cooking\s+)?oil|canola\s+oil|cooking\s+oil|vegetable\s+oil|soya\s+oil|maize\s+oil|corn\s+oil)\b/.test(
      text
    ) &&
    !/\b(olive|coconut|avocado|sesame|truffle|chilli|chili|bio|baby|body|hair|essential|blend\s+.*olive)\b/.test(
      text
    )
  ) {
    return true;
  }

  // 10. Fresh fruit & vegetables (explicit produce items — not tinned, pickled, dried, herbs/seeds/spices)
  const freshProduceMatch =
    /\b(potatoes|sweet\s+potatoes|onions|spring\s+onions|tomatoes|cherry\s+tomatoes|carrots|butternut|gem\s+squash|baby\s+marrows?|courgettes?|zucchini|cabbage|spinach|baby\s+spinach|kale|lettuce|broccoli|cauliflower|cucumber|beetroot|celery|leeks|green\s+beans|sugar\s+snap|mangetout|peas|sweetcorn|mealies|mushrooms|avocados?|bananas|apples|pears|oranges|naartjies|mandarins|clemengold|lemons|limes|grapefruit|grapes|plums|peaches|nectarines|apricots|mangoes?|pawpaw|papaya|pineapples?|watermelon|melon|strawberries|blueberries|raspberries|blackberries|kiwi(?:fruit)?|figs|pomegranate|green\s+peppers?|red\s+peppers?|yellow\s+peppers?|sweet\s+peppers?|robot\s+peppers?|fresh\s+chillies|jalapenos|fresh\s+garlic|fresh\s+ginger|ginger\s+root|fresh\s+coriander|fresh\s+parsley)\b/.test(
      text
    ) &&
    !/\b(canned|tinned|pickled|in\s+brine|vinegar|dried|dehydrated|seeds|powder|flakes|crushed|ground|fries|wedges|pie|tart|crouton|glaze|herb\s+butter|garlic\s+butter|traybake|battered|crumbed|stew|black\s+pepper|white\s+pepper|cayenne|peppercorn|fruit\s+salad|melon\s+medley|soup|mixed\s+vegetables\s+410g)\b/.test(
      text
    );

  if (freshProduceMatch) {
    return true;
  }

  return false;
}

export function getNextSpecialsLimit(
  currentLimit: number,
  pageSize: number,
  totalCount: number
): number {
  if (totalCount <= 0) return 0;
  if (currentLimit >= totalCount) return totalCount;
  return Math.min(currentLimit + Math.max(1, pageSize), totalCount);
}

export function parseSavedScrollY(raw: string | null | undefined): number {
  if (!raw) return 0;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed <= 0) return 0;
  return Math.round(parsed);
}

export function shouldRestoreSpecialsScroll(params: {
  savedY: number;
  alreadyRestored: boolean;
  catalogueLength: number;
  catalogueStatus?: 'loading' | 'ready' | 'error';
}): boolean {
  const {savedY, alreadyRestored, catalogueLength, catalogueStatus} = params;
  if (alreadyRestored || !Number.isFinite(savedY) || savedY <= 0) return false;
  return catalogueStatus === 'ready' || catalogueLength > 35;
}

export interface SearchShortcutEventInput {
  key: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  targetTagName?: string;
  isContentEditable?: boolean;
  isComposing?: boolean;
}

export function isSearchShortcutEvent(event: SearchShortcutEventInput): boolean {
  if (event.isComposing || event.altKey) return false;
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
    return true;
  }
  if (event.key !== '/' || event.ctrlKey || event.metaKey) {
    return false;
  }
  const tag = (event.targetTagName || '').toUpperCase();
  if (
    event.isContentEditable ||
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT'
  ) {
    return false;
  }
  return true;
}

export function shouldShowBackToTop(scrollY: number, visibleLimit: number): boolean {
  return (Number.isFinite(scrollY) && scrollY >= 900) || visibleLimit > 96;
}

export function stepCarouselIndex(
  current: number,
  delta: number,
  total: number
): number {
  if (!Number.isFinite(total) || total <= 0) return 0;
  const safeTotal = Math.floor(total);
  const safeCurrent = Number.isFinite(current) ? Math.trunc(current) : 0;
  const safeDelta = Number.isFinite(delta) ? Math.trunc(delta) : 0;
  return (((safeCurrent + safeDelta) % safeTotal) + safeTotal) % safeTotal;
}

export function shouldAdvanceSpecialsCarousel(params: {
  totalSlides: number;
  userStopped: boolean;
  pointerPaused: boolean;
  tabVisible: boolean;
  reducedMotion: boolean;
}): boolean {
  return (
    params.totalSlides > 1 &&
    !params.userStopped &&
    !params.pointerPaused &&
    params.tabVisible &&
    !params.reducedMotion
  );
}

/**
 * Rotates each carousel card's initial offer list so consecutive cards highlight
 * different South African supermarkets when multiple stores carry matching specials,
 * while preserving the underlying cheapest offer ID for honest badges.
 */
export function buildStoreCarouselRotation<
  T extends {offers: IndexedProduct[]},
>(items: T[]): Array<T & {cheapestOfferId: string | null}> {
  let prevStore: ShopKey | null = null;
  return items.map((item) => {
    const cheapestOfferId = item.offers[0]?.id ?? null;
    if (item.offers.length <= 1) {
      prevStore = item.offers[0]?.store ?? prevStore;
      return {...item, cheapestOfferId};
    }
    const candidateIdx = item.offers.findIndex(
      (offer) => offer.store !== prevStore
    );
    const rotateBy = candidateIdx >= 0 ? candidateIdx : 0;
    const rotatedOffers =
      rotateBy > 0
        ? [
            ...item.offers.slice(rotateBy),
            ...item.offers.slice(0, rotateBy),
          ]
        : item.offers;
    prevStore = rotatedOffers[0]?.store ?? prevStore;
    return {
      ...item,
      offers: rotatedOffers,
      cheapestOfferId,
    };
  });
}
