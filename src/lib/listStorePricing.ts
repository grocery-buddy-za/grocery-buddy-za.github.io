import {SHOPS} from '../data/categories';
import {
  formatZar,
  getShopInfo,
  getStoreLoyaltyProgram,
  isSpecialCurrent,
} from './format';
import {extractBrandAndSize} from './imageFinder';
import {
  compareOffersByValue,
  computeProductCostForQty,
} from './matcher';
import {isSafeStapleSubstitute} from './stapleRules';
import {formatMultiBuyLabel} from './promoNormalizer';
import {
  buildCanonicalProductKey,
  extractCanonicalSize,
  type CanonicalSizeInfo,
} from './tillSlipPicker';
import type {
  CatalogueMeta,
  IndexedProduct,
  LoyaltyCardKey,
  ShopKey,
} from '../types/grocery';

export type ListMatchKind = 'barcode' | 'exact' | 'substitute';

export interface ListStoreItemMatch {
  sourceId: string;
  sourceName: string;
  qty: number;
  product: IndexedProduct;
  matchKind: ListMatchKind;
  isSubstitute: boolean;
  lineTotal: number;
  cardApplied: boolean;
  cardProgramName: string | null;
  cardLockedPrice: number | null;
  multiBuyApplied: boolean;
  multiBuyLabel: string | null;
  sizeLabel: string | null;
}

export interface ListStoreMissingItem {
  sourceId: string;
  name: string;
  qty: number;
  sizeLabel: string | null;
}

export interface ListStoreComparisonRow {
  store: ShopKey;
  label: string;
  total: number;
  foundCount: number;
  totalItems: number;
  missingCount: number;
  isComplete: boolean;
  isCheapest: boolean;
  isTiedCheapest: boolean;
  savingVsNextComplete: number | null;
  matchedItems: ListStoreItemMatch[];
  missingItems: ListStoreMissingItem[];
  substituteCount: number;
  hasAnyCardDiscountApplied: boolean;
  hasAnyMultiBuyApplied: boolean;
  potentialUnownedCardSaving: number;
}

export interface TwoStoreListSplit {
  stores: [ShopKey, ShopKey];
  labels: [string, string];
  total: number;
  coveredCount: number;
  totalItems: number;
  isComplete: boolean;
  substituteCount: number;
  missingItems: ListStoreMissingItem[];
  itemsByStore: Record<ShopKey, ListStoreItemMatch[]>;
  subtotalsByStore: Record<ShopKey, number>;
}

export interface CurrentListSummary {
  total: number;
  shopCount: number;
  pricedItemCount: number;
  expiredItemCount: number;
  /** Signed difference: current list total minus cheapest complete shop total. */
  diffVsCheapestComplete: number | null;
}

export interface ListStoreComparisonResult {
  totalItems: number;
  customItemsExcluded: number;
  cheapestCompleteStore: ShopKey | null;
  currentList: CurrentListSummary;
  rows: ListStoreComparisonRow[];
  bestTwoStoreSplit: TwoStoreListSplit | null;
  basisLabel: string;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/** Normalize barcode digits with 12<->13 digit UPC/EAN equivalence (matches matcher.ts). */
function normalizeEanVariants(eans?: string[]): Set<string> {
  const out = new Set<string>();
  if (!eans || !Array.isArray(eans)) return out;
  for (const raw of eans) {
    const digits = String(raw || '').replace(/\D/g, '').trim();
    if (digits.length < 6 || digits.length > 14) continue;
    out.add(digits);
    if (digits.length === 12) out.add(`0${digits}`);
    if (digits.length === 13 && digits.startsWith('0')) out.add(digits.slice(1));
  }
  return out;
}

const MATCH_STOP_WORDS = new Set([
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
]);

function getSortedCanonicalTokens(name: string, sizeInfo: CanonicalSizeInfo | null): string[] {
  if (sizeInfo) {
    const key = buildCanonicalProductKey(name, sizeInfo);
    const slug = key.split('::')[0] || '';
    return slug
      .split('-')
      .map((t) => t.trim())
      .filter((t) => t.length > 0 && !MATCH_STOP_WORDS.has(t))
      .sort();
  }
  return name
    .toLowerCase()
    .replace(/\((?:buy(?:\s+any)?\s+\d+|any\s+\d+|\d+\s*for\s*r[^)]*)\)/gi, ' ')
    .replace(/\b(?:buy(?:\s+any)?\s+\d+|xtra\s*savings|smart\s*shopper)\b/gi, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter((t) => t.length > 0 && !MATCH_STOP_WORDS.has(t))
    .sort();
}

function areTokenArraysEqual(a: string[], b: string[]): boolean {
  if (a.length === 0 || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

function isSameCanonicalSize(
  sourceSize: CanonicalSizeInfo | null,
  candSize: CanonicalSizeInfo | null
): boolean {
  if (sourceSize && candSize) return sourceSize.key === candSize.key;
  if (!sourceSize && !candSize) return true;
  return false;
}

function computeNormalizedBrand(name: string): string {
  const {brand} = extractBrandAndSize(name);
  return brand
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)[0] || '';
}

function isGenericAisle(aisleKey: string): boolean {
  return (
    !aisleKey ||
    aisleKey.endsWith('-general') ||
    aisleKey === 'other' ||
    aisleKey === 'all'
  );
}

function computeSubstituteScore(
  source: IndexedProduct,
  sourceSize: CanonicalSizeInfo | null,
  sourceTokens: string[],
  cand: IndexedProduct,
  candSize: CanonicalSizeInfo | null,
  candTokens: string[]
): number {
  // Never compare different sizes as the same — even for substitutes.
  if (!isSameCanonicalSize(sourceSize, candSize)) return 0;
  if (source.category && cand.category && source.category !== cand.category) {
    return 0;
  }
  if (!isSafeStapleSubstitute(source, cand)) {
    return 0;
  }
  if (sourceTokens.length === 0 || candTokens.length === 0) return 0;

  const sourceSet = new Set(sourceTokens);
  const candSet = new Set(candTokens);
  let shared = 0;
  for (const t of sourceSet) {
    if (candSet.has(t)) shared += 1;
  }
  if (shared === 0) return 0;

  const minLen = Math.min(sourceSet.size, candSet.size);
  const maxLen = Math.max(sourceSet.size, candSet.size);
  const overlapMin = shared / minLen;
  const jaccard = shared / (sourceSet.size + candSet.size - shared);

  const sameSubAisle =
    !isGenericAisle(source.aisleKey) &&
    !isGenericAisle(cand.aisleKey) &&
    source.aisleKey === cand.aisleKey;

  const sameBrand =
    computeNormalizedBrand(source.name) !== '' &&
    computeNormalizedBrand(source.name) === computeNormalizedBrand(cand.name);

  if (sameSubAisle) {
    if (shared >= 2 || (shared >= 1 && overlapMin >= 0.5 && maxLen <= 3)) {
      return 100 + jaccard * 50 + (sameBrand ? 10 : 0);
    }
    return 0;
  }

  // Fallback when sub-aisle is generic or differs within the same category: require stronger overlap.
  if (shared >= 2 && overlapMin >= 0.5 && jaccard >= 0.34) {
    return 60 + jaccard * 50 + (sameBrand ? 10 : 0);
  }
  return 0;
}

function buildMatchEntry(
  source: IndexedProduct,
  qty: number,
  product: IndexedProduct,
  matchKind: ListMatchKind,
  ownedCards: LoyaltyCardKey[],
  sizeLabel: string | null
): ListStoreItemMatch {
  const calc = computeProductCostForQty(product, qty, ownedCards);
  const hasCard = Boolean(product.card);
  const qualifiesForCard = !product.card || ownedCards.includes(product.card);
  const cardApplied = Boolean(
    hasCard &&
      qualifiesForCard &&
      ((product.cardPrice > 0 && product.cardPrice < product.price) ||
        calc.multiBuyApplied)
  );
  const cardLockedPrice =
    hasCard &&
    !qualifiesForCard &&
    product.cardPrice > 0 &&
    product.cardPrice < product.price
      ? round2(product.cardPrice)
      : null;
  const cardProgramName = hasCard ? getStoreLoyaltyProgram(product.store).name : null;
  const multiBuyLabel =
    product.multiBuy && product.multiBuy.qty > 1
      ? formatMultiBuyLabel(product.multiBuy, product.card, product.store)
      : null;

  return {
    sourceId: source.id,
    sourceName: source.name,
    qty,
    product,
    matchKind,
    isSubstitute: matchKind === 'substitute',
    lineTotal: round2(calc.cost),
    cardApplied,
    cardProgramName,
    cardLockedPrice,
    multiBuyApplied: calc.multiBuyApplied,
    multiBuyLabel,
    sizeLabel,
  };
}

export function buildRejectedSubstituteKey(sourceId: string, substituteProductId: string): string {
  return `${sourceId}::${substituteProductId}`;
}

interface IndexedCandidate {
  product: IndexedProduct;
  size: CanonicalSizeInfo | null;
  tokens: string[];
  eans: Set<string>;
}

function indexCandidate(product: IndexedProduct): IndexedCandidate {
  const size = extractCanonicalSize(product.name, product.size);
  return {
    product,
    size,
    tokens: getSortedCanonicalTokens(product.name, size),
    eans: normalizeEanVariants(product.eans),
  };
}

function findBestMatchAtStore(
  sourceMeta: IndexedCandidate,
  qty: number,
  store: ShopKey,
  storeCandidates: IndexedCandidate[],
  storeEanMap: Map<string, IndexedCandidate[]>,
  storeExactKeyMap: Map<string, IndexedCandidate[]>,
  ownedCards: LoyaltyCardKey[],
  rejectedSet: Set<string>
): {match: ListStoreItemMatch | null; potentialCardSaving: number} {
  if (storeCandidates.length === 0) {
    return {match: null, potentialCardSaving: 0};
  }

  // 1. Direct barcode match (still guarding against conflicting explicit sizes).
  const barcodeHits: IndexedProduct[] = [];
  const seenIds = new Set<string>();
  for (const ean of sourceMeta.eans) {
    const matches = storeEanMap.get(ean);
    if (!matches) continue;
    for (const c of matches) {
      if (seenIds.has(c.product.id)) continue;
      if (sourceMeta.size && c.size && sourceMeta.size.key !== c.size.key) continue;
      seenIds.add(c.product.id);
      barcodeHits.push(c.product);
    }
  }
  if (barcodeHits.length > 0) {
    barcodeHits.sort((a, b) => {
      const ca = computeProductCostForQty(a, qty, ownedCards).cost;
      const cb = computeProductCostForQty(b, qty, ownedCards).cost;
      return ca - cb || compareOffersByValue(a, b, ownedCards);
    });
    const best = barcodeHits[0];
    const calc = computeProductCostForQty(best, qty, ownedCards);
    return {
      match: buildMatchEntry(
        sourceMeta.product,
        qty,
        best,
        'barcode',
        ownedCards,
        sourceMeta.size?.display ?? null
      ),
      potentialCardSaving: calc.potentialCardSaving,
    };
  }

  // 2. Exact match: same brand, product tokens, and exact canonical size.
  const exactKey = `${sourceMeta.size?.key ?? 'nosize'}::${sourceMeta.tokens.join('-')}`;
  const exactHits = (storeExactKeyMap.get(exactKey) ?? [])
    .filter((c) => areTokenArraysEqual(sourceMeta.tokens, c.tokens) && isSameCanonicalSize(sourceMeta.size, c.size))
    .map((c) => c.product);

  // If the source item itself belongs to this store and is current, make sure it is included.
  if (
    sourceMeta.product.store === store &&
    !exactHits.some((p) => p.id === sourceMeta.product.id) &&
    storeCandidates.some((c) => c.product.id === sourceMeta.product.id)
  ) {
    exactHits.push(sourceMeta.product);
  }

  if (exactHits.length > 0) {
    exactHits.sort((a, b) => {
      const ca = computeProductCostForQty(a, qty, ownedCards).cost;
      const cb = computeProductCostForQty(b, qty, ownedCards).cost;
      return ca - cb || compareOffersByValue(a, b, ownedCards);
    });
    const best = exactHits[0];
    const calc = computeProductCostForQty(best, qty, ownedCards);
    return {
      match: buildMatchEntry(
        sourceMeta.product,
        qty,
        best,
        'exact',
        ownedCards,
        sourceMeta.size?.display ?? null
      ),
      potentialCardSaving: calc.potentialCardSaving,
    };
  }

  // 3. Clearly labeled substitute (same size, same category/aisle, high token overlap, not rejected).
  let bestSub: {cand: IndexedCandidate; score: number; cost: number} | null = null;
  for (const cand of storeCandidates) {
    if (rejectedSet.has(buildRejectedSubstituteKey(sourceMeta.product.id, cand.product.id))) {
      continue;
    }
    const score = computeSubstituteScore(
      sourceMeta.product,
      sourceMeta.size,
      sourceMeta.tokens,
      cand.product,
      cand.size,
      cand.tokens
    );
    if (score <= 0) continue;
    const cost = computeProductCostForQty(cand.product, qty, ownedCards).cost;
    if (
      !bestSub ||
      score > bestSub.score + 8 ||
      (Math.abs(score - bestSub.score) <= 8 && cost < bestSub.cost)
    ) {
      bestSub = {cand, score, cost};
    }
  }

  if (bestSub) {
    const calc = computeProductCostForQty(bestSub.cand.product, qty, ownedCards);
    return {
      match: buildMatchEntry(
        sourceMeta.product,
        qty,
        bestSub.cand.product,
        'substitute',
        ownedCards,
        bestSub.cand.size?.display ?? sourceMeta.size?.display ?? null
      ),
      potentialCardSaving: calc.potentialCardSaving,
    };
  }

  return {match: null, potentialCardSaving: 0};
}

function findBestTwoStoreSplit(
  items: Array<{product: IndexedProduct; qty: number; sizeLabel: string | null}>,
  matchByStoreAndItem: Map<ShopKey, Map<string, ListStoreItemMatch>>,
  bestSingleFoundCount: number
): TwoStoreListSplit | null {
  if (items.length < 2) return null;

  let best: TwoStoreListSplit | null = null;
  const shopKeys = SHOPS.map((s) => s.key);

  for (let i = 0; i < shopKeys.length; i++) {
    for (let j = i + 1; j < shopKeys.length; j++) {
      const sA = shopKeys[i];
      const sB = shopKeys[j];
      const mapA = matchByStoreAndItem.get(sA);
      const mapB = matchByStoreAndItem.get(sB);
      if (!mapA || !mapB || (mapA.size === 0 && mapB.size === 0)) continue;

      const itemsByStore = {} as Record<ShopKey, ListStoreItemMatch[]>;
      const subtotalsByStore = {} as Record<ShopKey, number>;
      itemsByStore[sA] = [];
      itemsByStore[sB] = [];
      subtotalsByStore[sA] = 0;
      subtotalsByStore[sB] = 0;

      let total = 0;
      let coveredCount = 0;
      let substituteCount = 0;
      const missingItems: ListStoreMissingItem[] = [];

      for (const item of items) {
        const mA = mapA.get(item.product.id);
        const mB = mapB.get(item.product.id);
        if (!mA && !mB) {
          missingItems.push({
            sourceId: item.product.id,
            name: item.product.name,
            qty: item.qty,
            sizeLabel: item.sizeLabel,
          });
          continue;
        }

        let chosen: ListStoreItemMatch;
        if (mA && !mB) {
          chosen = mA;
        } else if (mB && !mA) {
          chosen = mB;
        } else {
          const a = mA!;
          const b = mB!;
          // Prefer exact/barcode match over substitute; otherwise choose cheaper.
          if (a.isSubstitute !== b.isSubstitute) {
            chosen = a.isSubstitute ? b : a;
          } else {
            chosen = a.lineTotal <= b.lineTotal ? a : b;
          }
        }

        const chosenStore = chosen.product.store;
        itemsByStore[chosenStore].push(chosen);
        subtotalsByStore[chosenStore] = round2(
          subtotalsByStore[chosenStore] + chosen.lineTotal
        );
        total += chosen.lineTotal;
        coveredCount += 1;
        if (chosen.isSubstitute) substituteCount += 1;
      }

      if (itemsByStore[sA].length === 0 || itemsByStore[sB].length === 0) continue;
      if (coveredCount <= bestSingleFoundCount) continue;

      total = round2(total);
      const isComplete = missingItems.length === 0;
      if (
        !best ||
        coveredCount > best.coveredCount ||
        (coveredCount === best.coveredCount && total < best.total) ||
        (coveredCount === best.coveredCount &&
          total === best.total &&
          substituteCount < best.substituteCount)
      ) {
        best = {
          stores: [sA, sB],
          labels: [getShopInfo(sA).label, getShopInfo(sB).label],
          total,
          coveredCount,
          totalItems: items.length,
          isComplete,
          substituteCount,
          missingItems,
          itemsByStore,
          subtotalsByStore,
        };
      }
    }
  }

  return best;
}

export function compareListAcrossStores(input: {
  order: Record<string, number>;
  byId: Map<string, IndexedProduct>;
  catalogue: IndexedProduct[];
  ownedCards?: LoyaltyCardKey[];
  catalogueMeta?: CatalogueMeta | null;
  todayIso?: string;
  customItemsCount?: number;
  rejectedSubstituteKeys?: string[];
}): ListStoreComparisonResult {
  const {
    order,
    byId,
    catalogue,
    ownedCards = [],
    catalogueMeta,
    todayIso,
    customItemsCount = 0,
    rejectedSubstituteKeys = [],
  } = input;

  const rejectedSet = new Set(rejectedSubstituteKeys);

  const items: Array<{product: IndexedProduct; qty: number; meta: IndexedCandidate}> = [];
  for (const [id, qty] of Object.entries(order)) {
    const q = Math.max(0, Math.floor(qty || 0));
    if (q <= 0) continue;
    const prod = byId.get(id);
    if (!prod) continue;
    items.push({product: prod, qty: q, meta: indexCandidate(prod)});
  }

  if (items.length === 0) {
    return {
      totalItems: 0,
      customItemsExcluded: customItemsCount,
      cheapestCompleteStore: null,
      currentList: {
        total: 0,
        shopCount: 0,
        pricedItemCount: 0,
        expiredItemCount: 0,
        diffVsCheapestComplete: null,
      },
      rows: [],
      bestTwoStoreSplit: null,
      basisLabel: 'Based on current specials',
    };
  }

  // Group ONLY current (non-expired, valid price > 0) specials by store.
  const candidatesByStore = new Map<ShopKey, IndexedCandidate[]>();
  const eanMapByStore = new Map<ShopKey, Map<string, IndexedCandidate[]>>();
  const exactMapByStore = new Map<ShopKey, Map<string, IndexedCandidate[]>>();
  const seenProdIds = new Set<string>();

  const registerCandidate = (prod: IndexedProduct) => {
    if (seenProdIds.has(prod.id)) return;
    if (!Number.isFinite(prod.price) || prod.price <= 0) return;
    if (!isSpecialCurrent(prod, catalogueMeta?.shops?.[prod.store], todayIso)) return;
    seenProdIds.add(prod.id);

    const indexed = indexCandidate(prod);
    let storeList = candidatesByStore.get(prod.store);
    if (!storeList) {
      storeList = [];
      candidatesByStore.set(prod.store, storeList);
    }
    storeList.push(indexed);

    if (indexed.eans.size > 0) {
      let eanMap = eanMapByStore.get(prod.store);
      if (!eanMap) {
        eanMap = new Map();
        eanMapByStore.set(prod.store, eanMap);
      }
      for (const ean of indexed.eans) {
        let bucket = eanMap.get(ean);
        if (!bucket) {
          bucket = [];
          eanMap.set(ean, bucket);
        }
        bucket.push(indexed);
      }
    }

    const exactKey = `${indexed.size?.key ?? 'nosize'}::${indexed.tokens.join('-')}`;
    let exactMap = exactMapByStore.get(prod.store);
    if (!exactMap) {
      exactMap = new Map();
      exactMapByStore.set(prod.store, exactMap);
    }
    let exactBucket = exactMap.get(exactKey);
    if (!exactBucket) {
      exactBucket = [];
      exactMap.set(exactKey, exactBucket);
    }
    exactBucket.push(indexed);
  };

  for (const prod of catalogue) registerCandidate(prod);
  for (const item of items) registerCandidate(item.product);

  const matchByStoreAndItem = new Map<ShopKey, Map<string, ListStoreItemMatch>>();

  const rows: ListStoreComparisonRow[] = SHOPS.map((shop) => {
    const storeCands = candidatesByStore.get(shop.key) ?? [];
    const eanMap = eanMapByStore.get(shop.key) ?? new Map();
    const exactMap = exactMapByStore.get(shop.key) ?? new Map();

    const matchedItems: ListStoreItemMatch[] = [];
    const missingItems: ListStoreMissingItem[] = [];
    const itemMap = new Map<string, ListStoreItemMatch>();
    let total = 0;
    let potentialUnownedCardSaving = 0;
    let substituteCount = 0;
    let hasAnyCardDiscountApplied = false;
    let hasAnyMultiBuyApplied = false;

    for (const item of items) {
      const {match, potentialCardSaving} = findBestMatchAtStore(
        item.meta,
        item.qty,
        shop.key,
        storeCands,
        eanMap,
        exactMap,
        ownedCards,
        rejectedSet
      );
      if (match) {
        matchedItems.push(match);
        itemMap.set(item.product.id, match);
        total += match.lineTotal;
        potentialUnownedCardSaving += potentialCardSaving;
        if (match.isSubstitute) substituteCount += 1;
        if (match.cardApplied) hasAnyCardDiscountApplied = true;
        if (match.multiBuyApplied) hasAnyMultiBuyApplied = true;
      } else {
        missingItems.push({
          sourceId: item.product.id,
          name: item.product.name,
          qty: item.qty,
          sizeLabel: item.meta.size?.display ?? null,
        });
      }
    }

    matchByStoreAndItem.set(shop.key, itemMap);
    const foundCount = matchedItems.length;
    const missingCount = missingItems.length;

    return {
      store: shop.key,
      label: getShopInfo(shop.key).label,
      total: round2(total),
      foundCount,
      totalItems: items.length,
      missingCount,
      isComplete: missingCount === 0 && foundCount === items.length,
      isCheapest: false,
      isTiedCheapest: false,
      savingVsNextComplete: null,
      matchedItems,
      missingItems,
      substituteCount,
      hasAnyCardDiscountApplied,
      hasAnyMultiBuyApplied,
      potentialUnownedCardSaving: round2(potentialUnownedCardSaving),
    };
  });

  // Rank complete shops first, then fewest missing, then lowest total, then alphabetical.
  rows.sort((a, b) => {
    if (a.isComplete !== b.isComplete) return a.isComplete ? -1 : 1;
    if (a.missingCount !== b.missingCount) return a.missingCount - b.missingCount;
    if (a.foundCount === 0 && b.foundCount === 0) return a.label.localeCompare(b.label);
    if (a.total !== b.total) return a.total - b.total;
    return a.label.localeCompare(b.label);
  });

  const completeRows = rows.filter((r) => r.isComplete);
  let cheapestCompleteStore: ShopKey | null = null;
  if (completeRows.length > 0) {
    const minTotal = completeRows[0].total;
    const winners = completeRows.filter((r) => Math.abs(r.total - minTotal) < 0.005);
    cheapestCompleteStore = winners[0].store;
    const nextHigher = completeRows.find((r) => r.total > minTotal + 0.005);
    for (const w of winners) {
      w.isCheapest = true;
      w.isTiedCheapest = winners.length > 1;
      if (nextHigher && winners.length === 1) {
        w.savingVsNextComplete = round2(nextHigher.total - w.total);
      }
    }
  }

  // Only show 2-shop split when NO single shop has everything.
  const bestSingleFoundCount = rows[0]?.foundCount ?? 0;
  const bestTwoStoreSplit =
    cheapestCompleteStore === null
      ? findBestTwoStoreSplit(
          items.map((i) => ({
            product: i.product,
            qty: i.qty,
            sizeLabel: i.meta.size?.display ?? null,
          })),
          matchByStoreAndItem,
          bestSingleFoundCount
        )
      : null;

  // Compute shopper's current list total and shop count (ignoring expired specials).
  let currentTotal = 0;
  let currentPricedCount = 0;
  let currentExpiredCount = 0;
  const currentStores = new Set<ShopKey>();
  for (const item of items) {
    if (!isSpecialCurrent(item.product, catalogueMeta?.shops?.[item.product.store], todayIso)) {
      currentExpiredCount += 1;
      continue;
    }
    const calc = computeProductCostForQty(item.product, item.qty, ownedCards);
    currentTotal += calc.cost;
    currentPricedCount += 1;
    currentStores.add(item.product.store);
  }
  currentTotal = round2(currentTotal);

  const winningComplete =
    cheapestCompleteStore !== null
      ? rows.find((r) => r.store === cheapestCompleteStore) ?? null
      : null;
  const diffVsCheapestComplete =
    winningComplete && currentExpiredCount === 0 && currentPricedCount === items.length
      ? round2(currentTotal - winningComplete.total)
      : null;

  return {
    totalItems: items.length,
    customItemsExcluded: customItemsCount,
    cheapestCompleteStore,
    currentList: {
      total: currentTotal,
      shopCount: currentStores.size,
      pricedItemCount: currentPricedCount,
      expiredItemCount: currentExpiredCount,
      diffVsCheapestComplete,
    },
    rows,
    bestTwoStoreSplit,
    basisLabel: 'Based on current specials',
  };
}

export function formatSwapCountLabel(count: number): string | null {
  if (count <= 0) return null;
  return `includes ${count} ${count === 1 ? 'swap' : 'swaps'}`;
}

export function formatCurrentListComparisonLine(
  result: ListStoreComparisonResult
): string | null {
  const {total, shopCount, pricedItemCount, expiredItemCount, diffVsCheapestComplete} =
    result.currentList;
  if (result.totalItems === 0 || pricedItemCount === 0) return null;

  const shopPhrase = shopCount === 1 ? '1 shop' : `${shopCount} shops`;
  const base = `Your list: ${formatZar(total)} at ${shopPhrase}`;

  if (diffVsCheapestComplete === null) {
    if (expiredItemCount > 0) {
      return `${base} (${expiredItemCount} ended ${expiredItemCount === 1 ? 'item' : 'items'} left out).`;
    }
    return `${base}.`;
  }

  const tripPhrase = shopCount === 2 ? 'two trips' : `${shopCount} trips`;

  if (diffVsCheapestComplete < -0.005) {
    const less = formatZar(Math.abs(diffVsCheapestComplete));
    return shopCount >= 2
      ? `${base}, ${less} less, but ${tripPhrase}.`
      : `${base}, ${less} less.`;
  }

  if (diffVsCheapestComplete > 0.005) {
    return `${base} — switching saves ${formatZar(diffVsCheapestComplete)}.`;
  }

  return shopCount >= 2
    ? `${base}, same total, but ${tripPhrase}.`
    : `${base}, same total.`;
}

export function formatListStoreHeadline(result: ListStoreComparisonResult): string {
  if (result.totalItems === 0) return 'Add items to compare shops.';
  if (result.cheapestCompleteStore) {
    const winner = result.rows.find((r) => r.store === result.cheapestCompleteStore);
    if (winner) {
      const swapNote = formatSwapCountLabel(winner.substituteCount);
      const swapSuffix = swapNote ? ` (${swapNote})` : '';
      return winner.isTiedCheapest
        ? `Tied cheapest with all ${winner.totalItems} items at ${formatZar(winner.total)}${swapSuffix}`
        : `${winner.label} has all ${winner.totalItems} items for ${formatZar(winner.total)}${swapSuffix}`;
    }
  }
  if (result.bestTwoStoreSplit) {
    const s = result.bestTwoStoreSplit;
    const swapNote = formatSwapCountLabel(s.substituteCount);
    const swapSuffix = swapNote ? ` (${swapNote})` : '';
    return s.isComplete
      ? `No single shop has all items. Split between ${s.labels[0]} + ${s.labels[1]} for ${formatZar(s.total)}${swapSuffix}.`
      : `No single shop has all items. Best 2-shop split finds ${s.coveredCount} of ${s.totalItems} for ${formatZar(s.total)}${swapSuffix}.`;
  }
  return 'No single shop has all items on current specials.';
}

export interface SwapDescription {
  sourceId: string;
  sourceName: string;
  targetName: string;
  text: string;
}

export function buildSwapDescriptions(
  matches: ListStoreItemMatch[]
): SwapDescription[] {
  return matches
    .filter((m) => m.isSubstitute)
    .map((m) => ({
      sourceId: m.sourceId,
      sourceName: m.sourceName,
      targetName: m.product.name,
      text: `${m.sourceName} becomes ${m.product.name}`,
    }));
}

export function buildAppliedMoveMessage(
  shopLabel: string,
  missingCount: number
): string {
  const base = `List moved to ${shopLabel}`;
  if (missingCount > 0) {
    return `${base}. ${missingCount} missing ${missingCount === 1 ? 'item' : 'items'} kept unchanged.`;
  }
  return base;
}

export function applyOrderStoreReplacements(
  prevOrder: Record<string, number>,
  prevCheckedIds: string[],
  replacements: Array<{sourceId: string; targetId: string}>
): {order: Record<string, number>; checkedIds: string[]} {
  const nextOrder = {...prevOrder};
  const nextChecked = new Set(prevCheckedIds);
  const additions: Array<{targetId: string; qty: number; wasChecked: boolean}> = [];

  for (const {sourceId, targetId} of replacements) {
    if (!sourceId || !targetId || sourceId === targetId) continue;
    const qty = nextOrder[sourceId] || 0;
    if (qty <= 0) continue;
    const wasChecked = nextChecked.has(sourceId);
    delete nextOrder[sourceId];
    nextChecked.delete(sourceId);
    additions.push({targetId, qty, wasChecked});
  }

  for (const {targetId, qty, wasChecked} of additions) {
    nextOrder[targetId] = (nextOrder[targetId] || 0) + qty;
    if (wasChecked) nextChecked.add(targetId);
  }

  return {
    order: nextOrder,
    checkedIds: Array.from(nextChecked),
  };
}
