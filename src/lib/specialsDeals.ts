import {classifyDealTiming, formatZarWhole, getShopFreshness, getShopInfo} from './format';
import {
  ALL_LOYALTY_CARDS,
  getEffectivePrice,
  getEffectiveUnitCost,
  getSingleUnitPrice,
} from './matcher';
import type {
  CatalogueMeta,
  DealTimingFilter,
  IndexedProduct,
  LoyaltyCardKey,
  ShopKey,
  SortOption,
  WatchedItem,
} from '../types/grocery';

export interface ProductDiscountInfo {
  hasDiscount: boolean;
  savingAmount: number;
  pctOff: number;
  wasPrice: number | null;
  isCardDeal: boolean;
  isMultiBuy: boolean;
  badgeLabel: string;
}

export interface CrossStoreOfferEntry {
  product: IndexedProduct;
  effectiveUnitPrice: number;
}

export interface CrossStoreComparisonIndex {
  byEan: Map<string, CrossStoreOfferEntry[]>;
  byStrictKey: Map<string, CrossStoreOfferEntry[]>;
}

export interface CheaperStoreAlternative {
  product: IndexedProduct;
  store: ShopKey;
  storeLabel: string;
  sourceUnitPrice: number;
  targetUnitPrice: number;
  savingPerUnit: number;
  pctCheaper: number;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Computes accurate single-item (loyalty card or "was" promo) AND multi-buy savings
 * so cards, badges, and sort-by-discount treat all real savings consistently.
 */
export function getProductDiscountInfo(
  product: IndexedProduct,
  ownedCards: LoyaltyCardKey[] = ALL_LOYALTY_CARDS
): ProductDiscountInfo {
  const cardApplies = !product.card || ownedCards.includes(product.card);

  // 1. Single-item loyalty card markdown (e.g., Xtra Savings / Smart Shopper / WRewards)
  if (
    cardApplies &&
    product.card &&
    product.cardPrice > 0 &&
    product.cardPrice < product.price
  ) {
    const savingAmount = round2(product.price - product.cardPrice);
    const pctOff = Math.round((savingAmount / product.price) * 100);
    if (savingAmount >= 0.5 && pctOff >= 1 && pctOff <= 95) {
      return {
        hasDiscount: true,
        savingAmount,
        pctOff,
        wasPrice: product.price,
        isCardDeal: true,
        isMultiBuy: false,
        badgeLabel: `-${pctOff}% · Save ${savingAmount >= 10 ? formatZarWhole(savingAmount) : `R${savingAmount.toFixed(2)}`}`,
      };
    }
  }

  // 2. Non-card single-item markdown ("wasPrice" from All Members / PnP / Makro promos)
  if (
    typeof product.wasPrice === 'number' &&
    product.wasPrice > product.price &&
    !product.multiBuy
  ) {
    const savingAmount = round2(product.wasPrice - product.price);
    const pctOff = Math.round((savingAmount / product.wasPrice) * 100);
    if (savingAmount >= 0.5 && pctOff >= 1 && pctOff <= 95) {
      return {
        hasDiscount: true,
        savingAmount,
        pctOff,
        wasPrice: product.wasPrice,
        isCardDeal: false,
        isMultiBuy: false,
        badgeLabel: `-${pctOff}% · Save ${savingAmount >= 10 ? formatZarWhole(savingAmount) : `R${savingAmount.toFixed(2)}`}`,
      };
    }
  }

  // 3. Multi-buy bundle markdown (only if user qualifies or no card required)
  if (
    cardApplies &&
    product.multiBuy &&
    product.multiBuy.qty > 1 &&
    product.multiBuy.singlePrice > 0
  ) {
    const regularTotal = round2(product.multiBuy.singlePrice * product.multiBuy.qty);
    const savingAmount = round2(regularTotal - product.multiBuy.bundlePrice);
    const pctOff =
      regularTotal > 0 ? Math.round((savingAmount / regularTotal) * 100) : 0;
    if (savingAmount >= 0.5 && pctOff >= 1 && pctOff <= 95) {
      return {
        hasDiscount: true,
        savingAmount,
        pctOff,
        wasPrice: null,
        isCardDeal: Boolean(product.card),
        isMultiBuy: true,
        badgeLabel: `-${pctOff}% · Save ${savingAmount >= 10 ? formatZarWhole(savingAmount) : `R${savingAmount.toFixed(2)}`}`,
      };
    }
  }

  // 4. Generic combo fallback
  if (cardApplies && product.combo.isCombo && product.combo.saving >= 0.5) {
    const regularEst = product.price + product.combo.saving;
    const pctOff = Math.round((product.combo.saving / regularEst) * 100);
    if (pctOff >= 1 && pctOff <= 95) {
      return {
        hasDiscount: true,
        savingAmount: round2(product.combo.saving),
        pctOff,
        wasPrice: null,
        isCardDeal: Boolean(product.card),
        isMultiBuy: product.combo.packQty > 1,
        badgeLabel: `-${pctOff}% · Save ${product.combo.saving >= 10 ? formatZarWhole(product.combo.saving) : `R${product.combo.saving.toFixed(2)}`}`,
      };
    }
  }

  return {
    hasDiscount: false,
    savingAmount: 0,
    pctOff: 0,
    wasPrice: null,
    isCardDeal: false,
    isMultiBuy: false,
    badgeLabel: '',
  };
}

export function sortSpecialsProducts(
  products: IndexedProduct[],
  sortBy: SortOption,
  ownedCards: LoyaltyCardKey[] = ALL_LOYALTY_CARDS
): IndexedProduct[] {
  const sorted = [...products];
  if (sortBy === 'p-asc') {
    sorted.sort(
      (a, b) =>
        getEffectivePrice(a, ownedCards) - getEffectivePrice(b, ownedCards) ||
        a.price - b.price
    );
  } else if (sortBy === 'p-desc') {
    sorted.sort(
      (a, b) =>
        getEffectivePrice(b, ownedCards) - getEffectivePrice(a, ownedCards) ||
        b.price - a.price
    );
  } else if (sortBy === 'u-asc') {
    sorted.sort((a, b) => {
      const aHas = a.unitPrice ? 0 : 1;
      const bHas = b.unitPrice ? 0 : 1;
      if (aHas !== bHas) return aHas - bHas;
      const aCost = a.unitPrice
        ? getEffectiveUnitCost(a, ownedCards)
        : getEffectivePrice(a, ownedCards);
      const bCost = b.unitPrice
        ? getEffectiveUnitCost(b, ownedCards)
        : getEffectivePrice(b, ownedCards);
      return aCost - bCost || a.price - b.price;
    });
  } else if (sortBy === 'v') {
    const cache = new Map<string, ProductDiscountInfo>();
    const getInfo = (p: IndexedProduct) => {
      let info = cache.get(p.id);
      if (!info) {
        info = getProductDiscountInfo(p, ownedCards);
        cache.set(p.id, info);
      }
      return info;
    };
    sorted.sort((a, b) => {
      const da = getInfo(a);
      const db = getInfo(b);
      return (
        db.savingAmount - da.savingAmount ||
        db.pctOff - da.pctOff ||
        getEffectivePrice(a, ownedCards) - getEffectivePrice(b, ownedCards)
      );
    });
  } else if (sortBy === 'd-pct') {
    const cache = new Map<string, ProductDiscountInfo>();
    const getInfo = (p: IndexedProduct) => {
      let info = cache.get(p.id);
      if (!info) {
        info = getProductDiscountInfo(p, ownedCards);
        cache.set(p.id, info);
      }
      return info;
    };
    sorted.sort((a, b) => {
      const da = getInfo(a);
      const db = getInfo(b);
      return (
        db.pctOff - da.pctOff ||
        db.savingAmount - da.savingAmount ||
        getEffectivePrice(a, ownedCards) - getEffectivePrice(b, ownedCards)
      );
    });
  } else if (sortBy === 's-asc') {
    sorted.sort((a, b) => a.name.localeCompare(b.name));
  } else if (sortBy === 's-desc') {
    sorted.sort((a, b) => b.name.localeCompare(a.name));
  }
  return sorted;
}

export function matchesTimingFilter(
  product: IndexedProduct,
  timingFilter: DealTimingFilter,
  catalogueMeta: CatalogueMeta | null,
  referenceTodayIso?: string
): boolean {
  if (timingFilter === 'all') return true;
  const fresh = getShopFreshness(
    catalogueMeta?.shops[product.store],
    product,
    referenceTodayIso
  );
  const bucket = classifyDealTiming(fresh);
  if (timingFilter === 'ending_soon') return bucket === 'ending_soon';
  if (timingFilter === 'extended') return bucket === 'extended';
  return true;
}

export function isProductMatchingWatchedList(
  product: IndexedProduct,
  watchedItems: WatchedItem[]
): boolean {
  if (!watchedItems.length) return false;
  for (const w of watchedItems) {
    const q = w.query.toLowerCase().trim();
    if (!q) continue;
    if (product.lowerName === q) return true;
    const tokens = q.split(/\s+/).filter((tok) => tok.length > 1);
    if (
      tokens.length > 0 &&
      tokens.every((tok) => product.lowerName.includes(tok))
    ) {
      return true;
    }
  }
  return false;
}

const COMPARE_NOISE_WORDS = new Set([
  'each',
  'ea',
  'pack',
  'pck',
  'pk',
  'special',
  'promo',
  'combo',
  'deal',
  'buy',
  'any',
  'for',
  'and',
  'with',
  'the',
  'in',
  'of',
  'all',
  'xtra',
  'savings',
  'smart',
  'shopper',
  'wrewards',
  'clubcard',
  'selected',
  'assorted',
]);

const VARIANT_GUARD_TOKENS = new Set([
  'zero',
  'lite',
  'light',
  'diet',
  'decaf',
  'unsalted',
  'salted',
  'sugar',
  'free',
  'mini',
  'family',
  'twin',
  'refill',
  'brown',
  'white',
  'wholewheat',
  'full',
  'low',
  'skim',
  'fat',
  'original',
  'spicy',
  'hot',
  'mild',
  'chilli',
  'garlic',
  'cheese',
  'tomato',
  'butter',
  'plain',
  'vanilla',
  'chocolate',
  'strawberry',
]);

/**
 * Builds a strict canonical key for exact cross-store product comparison.
 * Separates different sizes (250g vs 500g), multipack counts (1x vs 6x), and flavor/sugar variants.
 */
export function buildStrictCrossStoreKey(product: IndexedProduct): string | null {
  const cleaned = product.lowerName
    .replace(/\((?:buy|pack|combo|xtra|smart)[^)]*\)/gi, ' ')
    .replace(/\b(?:buy\s+(?:any\s+)?\d+|pack\s+of\s+\d+|\d+\s+for\s+r[\d,.]+)\b/gi, ' ')
    .replace(/(\d+(?:[.,]\d+)?)\s*(kgs?|kilos?|gr|gms?|grams?|g|ml|ltrs?|lt|litres?|l|ℓ)\b/gi, ' ')
    .replace(/\b\d+\s*[x×]\s*/gi, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .trim();

  if (!cleaned) return null;
  const words = cleaned
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !COMPARE_NOISE_WORDS.has(w));
  if (words.length < 2) return null;

  const uniqueSortedWords = Array.from(new Set(words)).sort();
  if (uniqueSortedWords.length < 2) return null;

  const sizeTag = product.size
    ? `${product.size.vol ? 'v' : 'm'}:${Math.round(product.size.base)}`
    : 'nosize';
  const packTag =
    product.packCount && product.packCount > 1
      ? `pk:${product.packCount}`
      : 'pk:1';

  return `${product.category}|${sizeTag}|${packTag}|${uniqueSortedWords.join('-')}`;
}

function hasCompatibleVariants(a: IndexedProduct, b: IndexedProduct): boolean {
  const aTokens = new Set(a.lowerName.replace(/[^a-z0-9\s]/g, ' ').split(/\s+/));
  const bTokens = new Set(b.lowerName.replace(/[^a-z0-9\s]/g, ' ').split(/\s+/));
  for (const v of VARIANT_GUARD_TOKENS) {
    if (aTokens.has(v) !== bTokens.has(v)) {
      return false;
    }
  }
  if (Boolean(a.size) !== Boolean(b.size)) return false;
  if (a.size && b.size) {
    if (a.size.vol !== b.size.vol) return false;
    const ratio = a.size.base / Math.max(1, b.size.base);
    if (ratio < 0.95 || ratio > 1.05) return false;
  }
  if ((a.packCount || 1) !== (b.packCount || 1)) return false;
  return true;
}

export function buildCrossStoreIndex(
  catalogue: IndexedProduct[],
  ownedCards: LoyaltyCardKey[] = ALL_LOYALTY_CARDS,
  catalogueMeta: CatalogueMeta | null = null,
  referenceTodayIso?: string
): CrossStoreComparisonIndex {
  const byEan = new Map<string, CrossStoreOfferEntry[]>();
  const byStrictKey = new Map<string, CrossStoreOfferEntry[]>();

  for (const product of catalogue) {
    if (catalogueMeta) {
      const fresh = getShopFreshness(
        catalogueMeta.shops[product.store],
        product,
        referenceTodayIso
      );
      if (fresh.ended) continue;
    }
    const effectiveUnitPrice = getSingleUnitPrice(product, ownedCards);
    if (!Number.isFinite(effectiveUnitPrice) || effectiveUnitPrice <= 0) continue;

    const entry: CrossStoreOfferEntry = {product, effectiveUnitPrice};

    if (product.eans && product.eans.length > 0) {
      for (const rawEan of product.eans) {
        const ean = rawEan.trim();
        if (ean.length < 6) continue;
        let list = byEan.get(ean);
        if (!list) {
          list = [];
          byEan.set(ean, list);
        }
        list.push(entry);
      }
    }

    const strictKey = buildStrictCrossStoreKey(product);
    if (strictKey) {
      let list = byStrictKey.get(strictKey);
      if (!list) {
        list = [];
        byStrictKey.set(strictKey, list);
      }
      list.push(entry);
    }
  }

  const sortBucket = (bucket: CrossStoreOfferEntry[]) => {
    if (bucket.length > 1) {
      bucket.sort((a, b) => a.effectiveUnitPrice - b.effectiveUnitPrice);
    }
  };
  for (const bucket of byEan.values()) sortBucket(bucket);
  for (const bucket of byStrictKey.values()) sortBucket(bucket);

  return {byEan, byStrictKey};
}

export function findCheaperStoreAlternative(
  product: IndexedProduct,
  index: CrossStoreComparisonIndex,
  ownedCards: LoyaltyCardKey[] = ALL_LOYALTY_CARDS,
  minSavingZar = 1.0
): CheaperStoreAlternative | null {
  const sourceUnitPrice = getSingleUnitPrice(product, ownedCards);
  if (!Number.isFinite(sourceUnitPrice) || sourceUnitPrice <= 0) return null;

  const candidates: CrossStoreOfferEntry[] = [];

  if (product.eans && product.eans.length > 0) {
    for (const rawEan of product.eans) {
      const bucket = index.byEan.get(rawEan.trim());
      if (bucket) candidates.push(...bucket);
    }
  }

  const strictKey = buildStrictCrossStoreKey(product);
  if (strictKey) {
    const bucket = index.byStrictKey.get(strictKey);
    if (bucket) candidates.push(...bucket);
  }

  let best: CrossStoreOfferEntry | null = null;
  for (const cand of candidates) {
    if (cand.product.store === product.store) continue;
    if (cand.product.category !== product.category) continue;
    // Sanity bounds: never flag wildly different pack sizes / accessories (<35% of price)
    if (cand.effectiveUnitPrice < sourceUnitPrice * 0.35) continue;
    const saving = round2(sourceUnitPrice - cand.effectiveUnitPrice);
    if (saving < minSavingZar) continue;
    if (!hasCompatibleVariants(product, cand.product)) continue;
    if (!best || cand.effectiveUnitPrice < best.effectiveUnitPrice) {
      best = cand;
    }
  }

  if (!best) return null;

  const savingPerUnit = round2(sourceUnitPrice - best.effectiveUnitPrice);
  const pctCheaper = Math.round((savingPerUnit / sourceUnitPrice) * 100);
  if (pctCheaper < 2) return null;

  return {
    product: best.product,
    store: best.product.store,
    storeLabel: getShopInfo(best.product.store).label,
    sourceUnitPrice,
    targetUnitPrice: best.effectiveUnitPrice,
    savingPerUnit,
    pctCheaper,
  };
}
