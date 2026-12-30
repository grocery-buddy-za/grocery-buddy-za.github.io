import {CATEGORIES, SHOPS} from '../data/categories';
import type {
  CategoryKey,
  IndexedProduct,
  ListNeed,
  LoyaltyCardKey,
} from '../types/grocery';
import {
  classifyProduct,
  getSingleUnitPrice,
  normalizeSaText,
  searchSingleItemComparison,
} from './matcher';

const SHOP_LABEL_MAP = new Map(SHOPS.map((s) => [s.key, s.label]));

export interface DraftMatchAlternative {
  product: IndexedProduct;
  unitPrice: number;
  shopLabel: string;
}

export interface DraftItemMatch {
  product: IndexedProduct;
  unitPrice: number;
  shopLabel: string;
  alternatives: DraftMatchAlternative[];
  isPinned: boolean;
}

export interface DraftItem {
  id: string;
  label: string;
  qty: number;
  isCustom?: boolean;
}

export type DraftDuplicateMatch = {
  existingIndex: number;
  existingItem: DraftItem;
  matchType: 'exact' | 'similar';
};

export interface PendingDraftDuplicate {
  incoming: DraftItem;
  existingId: string;
  existingLabel: string;
}

const CATEGORY_SHORT_LABELS = new Map(
  CATEGORIES.map((c) => [c.key, c.shortLabel])
);

const KEEP_LOWER_WORDS = new Set(['and', 'or', 'in', 'of', 'with', 'for', 'n']);
const BRAND_CASE_MAP: Record<string, string> = {
  'coca-cola': 'Coca-Cola',
  pnp: 'PnP',
  uht: 'UHT',
  sa: 'SA',
};

const DRAFT_FILLER_WORDS = new Set([
  'a',
  'an',
  'the',
  'of',
  'and',
  'with',
  'for',
  'fresh',
  'large',
  'medium',
  'small',
  'extra',
  'xl',
  'jumbo',
  'regular',
  'standard',
  'family',
  'value',
  'pack',
  'pk',
  'loaf',
  'loaves',
  'bottle',
  'bottles',
  'bag',
  'bags',
  'box',
  'boxes',
  'tin',
  'tins',
  'can',
  'cans',
  'tub',
  'tubs',
  'jar',
  'jars',
  'carton',
  'cartons',
  'sachet',
  'sachets',
  'pouch',
  'pouches',
  'tray',
  'trays',
  'unit',
  'units',
  'each',
]);

/**
 * Words that change what a base product fundamentally IS, so e.g.
 * "almond milk" !== "milk", "peanut butter" !== "butter", "garlic bread" !== "bread".
 */
const DISTINCT_PRODUCT_MODIFIERS: ReadonlyArray<{
  base: string;
  incompatible: ReadonlySet<string>;
}> = [
  {
    base: 'milk',
    incompatible: new Set([
      'almond',
      'soy',
      'soya',
      'oat',
      'coconut',
      'rice',
      'condensed',
      'evaporated',
      'powder',
      'powdered',
      'milkshake',
      'shake',
      'chocolate',
      'strawberry',
      'banana',
      'caramel',
      'vanilla',
      'buttermilk',
      'formula',
      'tart',
      'biscuit',
    ]),
  },
  {
    base: 'bread',
    incompatible: new Set([
      'garlic',
      'ginger',
      'banana',
      'corn',
      'pita',
      'naan',
      'roti',
      'flat',
      'flatbread',
      'crumb',
      'crumbs',
      'breadcrumb',
      'breadcrumbs',
      'pudding',
      'flour',
      'mix',
      'roll',
      'rolls',
      'bun',
      'buns',
      'cracker',
      'biscuit',
    ]),
  },
  {
    base: 'butter',
    incompatible: new Set([
      'peanut',
      'almond',
      'cashew',
      'nut',
      'cocoa',
      'body',
      'chicken',
      'garlic',
      'biscuit',
      'shortbread',
      'buttermilk',
      'seed',
    ]),
  },
  {
    base: 'oil',
    incompatible: new Set([
      'baby',
      'body',
      'hair',
      'coconut',
      'castor',
      'essential',
      'motor',
      'engine',
      'lamp',
      'olive',
      'avocado',
      'sesame',
      'fish',
      'massage',
      'beard',
      'mineral',
    ]),
  },
  {
    base: 'sugar',
    incompatible: new Set([
      'free',
      'iced',
      'icing',
      'castor',
      'caster',
      'vanilla',
      'snap',
      'snaps',
      'scrub',
      'wax',
      'syrup',
    ]),
  },
  {
    base: 'egg',
    incompatible: new Set([
      'chocolate',
      'easter',
      'marshmallow',
      'noodle',
      'noodles',
      'pasta',
      'roll',
      'rolls',
      'plant',
      'eggplant',
      'mayo',
      'mayonnaise',
      'fried',
    ]),
  },
  {
    base: 'rice',
    incompatible: new Set([
      'cake',
      'cakes',
      'milk',
      'paper',
      'vinegar',
      'noodle',
      'noodles',
      'flour',
      'crisp',
      'crisps',
      'cracker',
      'crackers',
      'pudding',
      'cereal',
    ]),
  },
  {
    base: 'tomato',
    incompatible: new Set(['sauce', 'paste', 'puree', 'soup', 'juice', 'ketchup', 'relish', 'chutney']),
  },
  {
    base: 'potato',
    incompatible: new Set(['sweet', 'chip', 'chips', 'crisp', 'crisps', 'salad', 'flour', 'starch']),
  },
  {
    base: 'cream',
    incompatible: new Set([
      'ice',
      'sour',
      'face',
      'hand',
      'body',
      'shaving',
      'hair',
      'dental',
      'sun',
      'soda',
      'biscuit',
      'cheese',
      'mushroom',
      'chicken',
      'spinach',
      'soup',
    ]),
  },
  {
    base: 'chicken',
    incompatible: new Set(['soup', 'stock', 'cube', 'cubes', 'spice', 'seasoning', 'flavoured', 'flavour', 'noodle', 'noodles', 'pie', 'pies', 'sausage', 'polony']),
  },
  {
    base: 'cheese',
    incompatible: new Set(['cake', 'cheesecake', 'sauce', 'curl', 'curls', 'puff', 'puffs', 'cracker', 'crackers', 'soup', 'powder']),
  },
  {
    base: 'tea',
    incompatible: new Set(['ice', 'iced', 'tree', 'towel', 'towels', 'strainer', 'kettle', 'cake', 'biscuit']),
  },
  {
    base: 'coffee',
    incompatible: new Set(['cake', 'mug', 'filter', 'filters', 'mate', 'creamer', 'table', 'scrub', 'body']),
  },
  {
    base: 'flour',
    incompatible: new Set(['tortilla', 'tortillas']),
  },
];

// Variety adjectives that represent distinct variants when BOTH sides specify conflicting ones
const CONFLICTING_VARIETY_GROUPS: ReadonlyArray<ReadonlySet<string>> = [
  new Set(['white', 'brown', 'wholewheat', 'seed', 'seeded', 'multigrain', 'rye', 'sourdough']),
  new Set(['olive', 'sunflower', 'canola', 'vegetable', 'coconut', 'avocado']),
  new Set(['beef', 'chicken', 'pork', 'lamb', 'mutton', 'fish', 'tuna', 'veg', 'vegetable', 'veggie']),
  new Set(['full', 'low', 'skim', 'skimmed', 'fat-free']),
  new Set(['sparkling', 'still']),
  new Set(['green', 'black', 'red', 'rooibos', 'chamomile', 'mint']),
  new Set(['instant', 'filter', 'ground', 'bean', 'beans', 'espresso']),
];

function singularizeSimple(word: string): string {
  if (word.length > 4 && word.endsWith('ies')) return `${word.slice(0, -3)}y`;
  if (word.length > 4 && word.endsWith('es') && !word.endsWith('oes')) {
    return word.slice(0, -2);
  }
  if (word.length > 3 && word.endsWith('s') && !word.endsWith('ss')) {
    return word.slice(0, -1);
  }
  return word;
}

function normalizeDraftExactKey(raw: string): string {
  const norm = normalizeSaText(raw)
    .replace(/(\d)\s*(kg)\b/gi, '$1kg')
    .replace(/(\d)\s*(?:gr|g)\b/gi, '$1g')
    .replace(/(\d)\s*(?:ltr|lt|l|ℓ)\b/gi, '$1l')
    .replace(/(\d)\s*(ml)\b/gi, '$1ml')
    .replace(/(\d)\s*[x×]\s*(\d)/gi, '$1x$2')
    .replace(/(\d)\s*(?:pk|pack)\b/gi, '$1pack')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return norm.split(' ').filter(Boolean).map(singularizeSimple).join(' ');
}

function extractDraftCoreTokens(raw: string): string[] {
  const stripped = normalizeSaText(raw)
    .replace(/\b\d+\s*[x×]\s*\d+(?:[.,]\d+)?\s*(?:kg|gr|g|ltr|lt|ml|l|ℓ|pk|pack)?\b/gi, ' ')
    .replace(/\b\d+(?:[.,]\d+)?\s*(?:kg|gr|g|ltr|lt|ml|l|ℓ|pk|pack)\b/gi, ' ')
    .replace(/\b\d+\b/g, ' ')
    .replace(/[^a-z\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return stripped
    .split(' ')
    .map((w) => singularizeSimple(w))
    .filter((w) => w.length > 1 && !DRAFT_FILLER_WORDS.has(w));
}

function hasIncompatibleModifier(shorterSet: Set<string>, longerSet: Set<string>): boolean {
  for (const rule of DISTINCT_PRODUCT_MODIFIERS) {
    if (shorterSet.has(rule.base)) {
      for (const tok of longerSet) {
        if (!shorterSet.has(tok) && rule.incompatible.has(tok)) {
          return true;
        }
      }
    }
  }
  return false;
}

function hasConflictingVariety(setA: Set<string>, setB: Set<string>): boolean {
  for (const group of CONFLICTING_VARIETY_GROUPS) {
    const aVals = [...setA].filter((tok) => group.has(tok));
    const bVals = [...setB].filter((tok) => group.has(tok));
    if (aVals.length > 0 && bVals.length > 0) {
      const overlap = aVals.some((v) => bVals.includes(v));
      if (!overlap) return true;
    }
  }
  return false;
}

function extractDraftSizeSignature(raw: string): string {
  const norm = normalizeSaText(raw)
    .replace(/(\d)\s*[x×]\s*(\d+(?:[.,]\d+)?)\s*(kg|gr|g|ltr|lt|ml|l|ℓ|pk|pack)/gi, '$1x$2$3')
    .replace(/(\d+(?:[.,]\d+)?)\s*(kg|gr|g|ltr|lt|ml|l|ℓ|pk|pack)\b/gi, '$1$2');
  const match = norm.match(/\b(\d+(?:[.,]\d+)?(?:x\d+(?:[.,]\d+)?)?(?:kg|gr|g|ltr|lt|ml|l|ℓ|pk|pack))\b/i);
  if (match) {
    return match[1]
      .toLowerCase()
      .replace(/gr$/, 'g')
      .replace(/(?:ltr|lt|ℓ)$/, 'l')
      .replace(/pk$/, 'pack');
  }
  const countMatch = norm.match(/\b(\d{1,3})\s+(?:large\s+|medium\s+|extra\s+large\s+)?eggs?\b/i);
  return countMatch ? `${countMatch[1]}count` : '';
}

export function findMatchingDraftItem(
  existing: DraftItem[],
  incomingLabel: string
): DraftDuplicateMatch | null {
  const incomingExact = normalizeDraftExactKey(incomingLabel);
  if (!incomingExact) return null;

  // 1) Exact match (ignores case, spacing, simple plurals, size spacing, SA synonyms)
  for (let i = 0; i < existing.length; i++) {
    if (normalizeDraftExactKey(existing[i].label) === incomingExact) {
      return {existingIndex: i, existingItem: existing[i], matchType: 'exact'};
    }
  }

  // 2) Similar match (e.g. "milk" vs "2l milk", "bread" vs "Albany white bread")
  const incomingTokens = extractDraftCoreTokens(incomingLabel);
  if (incomingTokens.length === 0) return null;
  const incomingSet = new Set(incomingTokens);
  const incomingSize = extractDraftSizeSignature(incomingLabel);

  for (let i = 0; i < existing.length; i++) {
    const candidateTokens = extractDraftCoreTokens(existing[i].label);
    if (candidateTokens.length === 0) continue;
    const candidateSet = new Set(candidateTokens);

    if (hasConflictingVariety(incomingSet, candidateSet)) continue;

    // Identical core tokens (e.g. "milk" vs "2l milk", "2l milk" vs "1l milk", "eggs" vs "18 eggs")
    const sameCore =
      incomingSet.size === candidateSet.size &&
      [...incomingSet].every((t) => candidateSet.has(t));
    if (sameCore) {
      const candidateSize = extractDraftSizeSignature(existing[i].label);
      if (incomingSize === candidateSize) {
        return {existingIndex: i, existingItem: existing[i], matchType: 'exact'};
      }
      return {existingIndex: i, existingItem: existing[i], matchType: 'similar'};
    }

    // One core token set is a strict subset of the other
    // (e.g. {"bread"} ⊂ {"albany", "white", "bread"}, {"milk"} ⊂ {"clover", "full", "cream", "milk"})
    const [shorter, longer] =
      incomingSet.size < candidateSet.size
        ? [incomingSet, candidateSet]
        : [candidateSet, incomingSet];
    const isSubset = [...shorter].every((t) => longer.has(t));
    if (!isSubset) continue;

    // Reject if the extra word turns it into a fundamentally different product
    if (hasIncompatibleModifier(shorter, longer)) continue;

    return {existingIndex: i, existingItem: existing[i], matchType: 'similar'};
  }

  return null;
}

export function makeDraftId(seed = ''): string {
  return `draft-${Date.now().toString(36)}-${seed}-${Math.random().toString(36).slice(2, 6)}`;
}

export function parseEntryToDraftItem(raw: string, idx = 0): DraftItem | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  let qty = 1;
  let label = trimmed;
  const multMatch =
    trimmed.match(/^(\d+)\s*[x×]\s*(.+)$/i) ||
    trimmed.match(/^(.+?)\s*[x×]\s*(\d+)$/i);
  if (multMatch) {
    if (/^\d+$/.test(multMatch[1])) {
      qty = Math.max(1, Math.min(99, Number(multMatch[1]) || 1));
      label = multMatch[2].trim();
    } else {
      qty = Math.max(1, Math.min(99, Number(multMatch[2]) || 1));
      label = multMatch[1].trim();
    }
  }
  if (!label) return null;
  return {
    id: makeDraftId(String(idx)),
    label,
    qty,
  };
}

export function parseListTextToDraft(text: string): DraftItem[] {
  return text
    .split(/[,\n;]+/)
    .map((part, i) => parseEntryToDraftItem(part, i))
    .filter((x): x is DraftItem => Boolean(x));
}

export function needsToDraft(needs: ListNeed[]): DraftItem[] {
  return needs.map((n, i) => ({
    id: n.id || makeDraftId(String(i)),
    label: n.need,
    qty: Math.max(1, n.qty || 1),
  }));
}

export function draftToSearchString(items: DraftItem[]): string {
  return items
    .map((item) =>
      item.qty > 1 ? `${item.qty}x ${item.label}` : item.label
    )
    .join(', ');
}

function toDisplayTitle(raw: string): string {
  return raw
    .trim()
    .split(/\s+/)
    .map((word, idx) => {
      const lower = word.toLowerCase();
      if (BRAND_CASE_MAP[lower]) return BRAND_CASE_MAP[lower];
      if (idx > 0 && KEEP_LOWER_WORDS.has(lower)) return lower;
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join(' ');
}

function normalizeSizeToken(raw: string): string {
  return raw
    .trim()
    .replace(/\s*[x×]\s*/gi, ' × ')
    .replace(/(\d)\s*(kg)\b/gi, '$1kg')
    .replace(/(\d)\s*(?:gr|g)\b/gi, '$1g')
    .replace(/(\d)\s*(?:ltr|lt|l|ℓ)\b/gi, '$1L')
    .replace(/(\d)\s*(ml)\b/gi, '$1ml')
    .replace(/(\d)\s*(?:pk|pack)\b/gi, '$1 pack');
}

export function formatDraftItemDisplay(label: string): {
  title: string;
  subLabel: string;
  category: CategoryKey;
} {
  const cleaned = label.trim().replace(/\s+/g, ' ');
  const category = classifyProduct(cleaned);

  const multiSizeMatch = cleaned.match(
    /\b(\d+\s*[x×]\s*\d+(?:[.,]\d+)?\s*(?:kg|gr|g|ltr|lt|ml|l|ℓ|pk|pack))\b/i
  );
  const singleSizeMatch = !multiSizeMatch
    ? cleaned.match(/\b(\d+(?:[.,]\d+)?\s*(?:kg|gr|g|ltr|lt|ml|l|ℓ))\b/i)
    : null;
  const countMatch =
    !multiSizeMatch && !singleSizeMatch
      ? cleaned.match(
          /(?:^|\b)(\d{1,3})\s+(?=(?:large\s+|medium\s+|extra\s+large\s+)?(?:eggs|toilet\s*rolls?|rolls?|tins?|cans?|sachets?|bags?)\b)/i
        ) || cleaned.match(/\b(\d{1,3}\s*(?:pk|pack))\b/i)
      : null;

  let extractedSize = '';
  let remainder = cleaned;

  if (multiSizeMatch) {
    extractedSize = normalizeSizeToken(multiSizeMatch[1]);
    remainder = cleaned.replace(multiSizeMatch[0], ' ');
  } else if (singleSizeMatch) {
    extractedSize = normalizeSizeToken(singleSizeMatch[1]);
    remainder = cleaned.replace(singleSizeMatch[0], ' ');
  } else if (countMatch) {
    extractedSize = /^\d+$/.test(countMatch[1])
      ? `${countMatch[1]} pack`
      : normalizeSizeToken(countMatch[1]);
    remainder = cleaned.replace(countMatch[0], ' ');
  }

  remainder = remainder.replace(/\s+/g, ' ').trim();
  const title = toDisplayTitle(remainder || cleaned);
  const fallbackCategory =
    CATEGORY_SHORT_LABELS.get(category) || 'Grocery staple';

  return {
    title,
    subLabel: extractedSize || fallbackCategory,
    category,
  };
}

export function normalizeDraftPriceKey(label: string): string {
  return label.trim().toLowerCase();
}

export function buildDraftMatchMapFromLabels(
  labels: string[],
  catalogue: IndexedProduct[],
  ownedCards: LoyaltyCardKey[] = [],
  fullCatalogueLoaded = true,
  pinnedOverrides?: Record<string, string>
): Map<string, DraftItemMatch> {
  const matches = new Map<string, DraftItemMatch>();
  if (!fullCatalogueLoaded || catalogue.length === 0) return matches;
  const byId = pinnedOverrides && Object.keys(pinnedOverrides).length > 0
    ? new Map(catalogue.map((p) => [p.id, p]))
    : null;

  for (const raw of labels) {
    const key = normalizeDraftPriceKey(raw);
    if (!key || matches.has(key)) continue;

    const res = searchSingleItemComparison(raw, catalogue, ownedCards);
    const seenIds = new Set<string>();
    const alts: DraftMatchAlternative[] = [];

    if (res) {
      for (const storeRes of res.perStore) {
        const candidates = [
          ...(storeRes.best ? [storeRes.best] : []),
          ...storeRes.alternatives,
        ];
        for (const p of candidates) {
          if (seenIds.has(p.id)) continue;
          seenIds.add(p.id);
          alts.push({
            product: p,
            unitPrice: getSingleUnitPrice(p, ownedCards),
            shopLabel: SHOP_LABEL_MAP.get(p.store) ?? p.store,
          });
        }
      }
      if (res.cheapestProduct && !seenIds.has(res.cheapestProduct.id)) {
        seenIds.add(res.cheapestProduct.id);
        alts.push({
          product: res.cheapestProduct,
          unitPrice: getSingleUnitPrice(res.cheapestProduct, ownedCards),
          shopLabel:
            SHOP_LABEL_MAP.get(res.cheapestProduct.store) ??
            res.cheapestProduct.store,
        });
      }
    }

    alts.sort((a, b) => a.unitPrice - b.unitPrice);

    const overrideId = pinnedOverrides?.[key];
    const pinnedProd = overrideId && byId ? byId.get(overrideId) ?? null : null;

    if (pinnedProd) {
      const pinnedAlt: DraftMatchAlternative = {
        product: pinnedProd,
        unitPrice: getSingleUnitPrice(pinnedProd, ownedCards),
        shopLabel: SHOP_LABEL_MAP.get(pinnedProd.store) ?? pinnedProd.store,
      };
      if (!seenIds.has(pinnedProd.id)) {
        alts.unshift(pinnedAlt);
      }
      matches.set(key, {
        product: pinnedAlt.product,
        unitPrice: pinnedAlt.unitPrice,
        shopLabel: pinnedAlt.shopLabel,
        alternatives: alts,
        isPinned: true,
      });
    } else if (res?.cheapestProduct) {
      const chosen =
        alts.find((a) => a.product.id === res.cheapestProduct!.id) ?? {
          product: res.cheapestProduct,
          unitPrice: getSingleUnitPrice(res.cheapestProduct, ownedCards),
          shopLabel:
            SHOP_LABEL_MAP.get(res.cheapestProduct.store) ??
            res.cheapestProduct.store,
        };
      matches.set(key, {
        product: chosen.product,
        unitPrice: chosen.unitPrice,
        shopLabel: chosen.shopLabel,
        alternatives: alts,
        isPinned: false,
      });
    }
  }
  return matches;
}

export function buildDraftPriceMapFromLabels(
  labels: string[],
  catalogue: IndexedProduct[],
  ownedCards: LoyaltyCardKey[] = [],
  fullCatalogueLoaded = true,
  pinnedOverrides?: Record<string, string>
): Map<string, number> {
  const prices = new Map<string, number>();
  const matches = buildDraftMatchMapFromLabels(
    labels,
    catalogue,
    ownedCards,
    fullCatalogueLoaded,
    pinnedOverrides
  );
  for (const [key, match] of matches.entries()) {
    prices.set(key, match.unitPrice);
  }
  return prices;
}

export function buildDraftPriceMap(
  items: Pick<DraftItem, 'label'>[],
  catalogue: IndexedProduct[],
  ownedCards: LoyaltyCardKey[] = [],
  fullCatalogueLoaded = true
): Map<string, number> {
  return buildDraftPriceMapFromLabels(
    items.map((item) => item.label),
    catalogue,
    ownedCards,
    fullCatalogueLoaded
  );
}

export function getDraftItemUnitPrice(
  label: string,
  priceMap: Map<string, number>
): number | null {
  const unitPrice = priceMap.get(normalizeDraftPriceKey(label));
  return typeof unitPrice === 'number' ? unitPrice : null;
}

export function computeDraftBasketEstimate(
  items: Pick<DraftItem, 'label' | 'qty'>[],
  priceMap: Map<string, number>
): {total: number; matchedCount: number; unmatchedCount: number; totalUnits: number} {
  let total = 0;
  let matchedCount = 0;
  let unmatchedCount = 0;
  let totalUnits = 0;
  for (const item of items) {
    totalUnits += item.qty;
    const unitPrice = getDraftItemUnitPrice(item.label, priceMap);
    if (unitPrice !== null) {
      matchedCount += 1;
      total += unitPrice * item.qty;
    } else {
      unmatchedCount += 1;
    }
  }
  return {
    total: Math.round(total * 100) / 100,
    matchedCount,
    unmatchedCount,
    totalUnits,
  };
}


