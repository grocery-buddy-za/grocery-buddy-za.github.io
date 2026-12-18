import {SHOPS} from '../data/categories';
import {formatZar, getShopInfo} from './format';
import {
  ALL_LOYALTY_CARDS,
  classifyProduct,
  computeProductCostForQty,
  getEffectiveUnitCost,
  parsePackCount,
  parseSingleQuery,
  scoreCandidatesForQuery,
} from './matcher';
import type {
  BudgetBasketLine,
  BudgetItemTier,
  BudgetModeConfig,
  BudgetPacingInfo,
  BudgetPeriod,
  BudgetSolverResult,
  BudgetSwapStepKind,
  BudgetSwapSuggestion,
  CategoryKey,
  IndexedProduct,
  ListNeed,
  LoyaltyCardKey,
  ShopKey,
  ShopMode,
  SpendLogEntry,
} from '../types/grocery';

export const ALL_STORE_KEYS: ShopKey[] = SHOPS.map((s) => s.key);

export const DEFAULT_BUDGET_MODE_CONFIG: BudgetModeConfig = {
  enabled: false,
  amount: 1000,
  period: 'week',
  householdSize: 2,
  paydayDay: 25,
  allowedStores: ALL_STORE_KEYS,
  hasStorage: false,
};

const ESSENTIAL_CATEGORIES = new Set<CategoryKey>([
  'pantry',
  'dairy',
  'produce',
  'baby',
  'health',
]);

const NICE_TO_HAVE_CATEGORIES = new Set<CategoryKey>([
  'snacks',
  'liquor',
  'drinks',
  'toys',
  'outdoor',
  'appliances',
  'devices',
]);

const LOWEST_PRIORITY_RE =
  /\b(?:chips?|crisps?|simba|lay'?s|doritos|chocolate|cadbury|candy|sweets|biscuits?|cookies?|cake|ice\s*cream|soda|cooldrink|coca|coke|fanta|sprite|energy|red\s*bull|monster|beer|cider|wine|gin|vodka|whisky|brandy|rum|liquor|platter|party)\b/i;

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function getDefaultItemTier(
  need: Pick<ListNeed, 'id' | 'need'>,
  product?: IndexedProduct | null
): BudgetItemTier {
  const category = product?.category ?? classifyProduct(need.need);
  if (ESSENTIAL_CATEGORIES.has(category)) return 'essential';
  if (NICE_TO_HAVE_CATEGORIES.has(category)) return 'nice_to_have';
  return 'normal';
}

export function resolveItemTier(
  need: Pick<ListNeed, 'id' | 'need'>,
  product: IndexedProduct | null | undefined,
  tierOverrides: Record<string, BudgetItemTier> = {}
): BudgetItemTier {
  const override = tierOverrides[need.id];
  if (override === 'essential' || override === 'normal' || override === 'nice_to_have') {
    return override;
  }
  return getDefaultItemTier(need, product);
}

function getNiceToHaveRemovalPriority(
  needName: string,
  product: IndexedProduct | null
): number {
  if (!product) return 2;
  if (product.category === 'liquor') return 0;
  if (product.category === 'snacks' || product.category === 'toys') return 1;
  if (product.category === 'drinks') return 2;
  if (LOWEST_PRIORITY_RE.test(`${needName} ${product.name}`)) return 2;
  return 3;
}

function getUnitTotalQuantity(product: IndexedProduct): number {
  if (product.unitPrice && product.unitPrice.totalQuantity > 0) {
    return product.unitPrice.totalQuantity;
  }
  if (product.size && product.size.base > 0) {
    return product.size.base;
  }
  return product.packCount ?? parsePackCount(product.name) ?? 1;
}

function getUnitMetricKind(
  product: IndexedProduct
): 'mass' | 'volume' | 'count' {
  if (product.unitPrice) return product.unitPrice.unitKind;
  if (product.size) return product.size.vol ? 'volume' : 'mass';
  return 'count';
}

function hasSameUnitSize(a: IndexedProduct, b: IndexedProduct): boolean {
  const kindA = getUnitMetricKind(a);
  const kindB = getUnitMetricKind(b);
  if (kindA !== kindB) return false;
  const qtyA = getUnitTotalQuantity(a);
  const qtyB = getUnitTotalQuantity(b);
  if (kindA === 'count') {
    return qtyA === qtyB;
  }
  const ratio = qtyB / Math.max(qtyA, 1);
  return ratio >= 0.8 && ratio <= 1.25;
}

function isSameExactProduct(a: IndexedProduct, b: IndexedProduct): boolean {
  if (a.normalizedKey && b.normalizedKey && a.normalizedKey === b.normalizedKey) {
    return true;
  }
  return (
    a.lowerName.trim() === b.lowerName.trim() && hasSameUnitSize(a, b)
  );
}

function normalizeAllowedStores(stores: ShopKey[] | undefined): ShopKey[] {
  if (!stores || stores.length === 0) return ALL_STORE_KEYS;
  const valid = stores.filter((s) => ALL_STORE_KEYS.includes(s));
  return valid.length > 0 ? Array.from(new Set(valid)) : ALL_STORE_KEYS;
}

function resolveProductForNeedInAllowedStores(
  need: ListNeed,
  allowedStores: ShopKey[],
  allowedCatalogue: IndexedProduct[],
  byId: Map<string, IndexedProduct>,
  ownedCards: LoyaltyCardKey[],
  preferredMode?: ShopMode
): {product: IndexedProduct | null; singleByStore: Partial<Record<ShopKey, IndexedProduct>>} {
  const singleByStore: Partial<Record<ShopKey, IndexedProduct>> = {};
  const allowedSet = new Set<ShopKey>(allowedStores);
  const qty = Math.max(1, need.qty || 1);

  for (const [store, prodId] of Object.entries(need.picks || {}) as Array<
    [ShopKey, string | undefined]
  >) {
    if (!allowedSet.has(store) || !prodId) continue;
    const prod = byId.get(prodId);
    if (prod && allowedSet.has(prod.store)) {
      singleByStore[store] = prod;
    }
  }

  // Fallback query match if picks had no entry inside allowedStores
  if (Object.keys(singleByStore).length === 0 && allowedCatalogue.length > 0) {
    const parsed = parseSingleQuery(need.need);
    if (parsed.tokens.length > 0) {
      const scored = scoreCandidatesForQuery(
        parsed,
        allowedCatalogue,
        true,
        ownedCards
      );
      for (const s of allowedStores) {
        const hit = scored.find((x) => x.c.store === s && x.offTopic === 0);
        if (hit) singleByStore[s] = hit.c;
      }
    }
  }

  if (preferredMode && preferredMode !== 'mix' && singleByStore[preferredMode]) {
    return {product: singleByStore[preferredMode] || null, singleByStore};
  }

  const options = Object.values(singleByStore).filter((p): p is IndexedProduct =>
    Boolean(p)
  );
  if (options.length === 0) return {product: null, singleByStore};

  options.sort(
    (a, b) =>
      computeProductCostForQty(a, qty, ownedCards).cost -
      computeProductCostForQty(b, qty, ownedCards).cost
  );
  return {product: options[0], singleByStore};
}

export function computeBudgetPacing(params: {
  budget: number;
  period: BudgetPeriod;
  paydayDay: number;
  spendingHistory: SpendLogEntry[];
  now?: Date;
}): BudgetPacingInfo {
  const safeBudget = Math.max(0, Number(params.budget) || 0);
  const clampedPayday = Math.max(1, Math.min(31, Math.round(params.paydayDay || 25)));
  const now = params.now ? new Date(params.now.getTime()) : new Date();
  const todayUtc = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  );

  const daysInMonth = (year: number, monthIdx: number) =>
    new Date(Date.UTC(year, monthIdx + 1, 0)).getUTCDate();

  const curMonthPaydayDom = Math.min(
    clampedPayday,
    daysInMonth(todayUtc.getUTCFullYear(), todayUtc.getUTCMonth())
  );

  let nextPayday: Date;
  let lastPayday: Date;

  if (todayUtc.getUTCDate() < curMonthPaydayDom) {
    nextPayday = new Date(
      Date.UTC(todayUtc.getUTCFullYear(), todayUtc.getUTCMonth(), curMonthPaydayDom)
    );
    const prevMonth = todayUtc.getUTCMonth() - 1;
    const prevYear =
      prevMonth < 0 ? todayUtc.getUTCFullYear() - 1 : todayUtc.getUTCFullYear();
    const normPrevMonth = (prevMonth + 12) % 12;
    const prevDom = Math.min(clampedPayday, daysInMonth(prevYear, normPrevMonth));
    lastPayday = new Date(Date.UTC(prevYear, normPrevMonth, prevDom));
  } else {
    lastPayday = new Date(
      Date.UTC(todayUtc.getUTCFullYear(), todayUtc.getUTCMonth(), curMonthPaydayDom)
    );
    const nextMonth = todayUtc.getUTCMonth() + 1;
    const nextYear =
      nextMonth > 11 ? todayUtc.getUTCFullYear() + 1 : todayUtc.getUTCFullYear();
    const normNextMonth = nextMonth % 12;
    const nextDom = Math.min(clampedPayday, daysInMonth(nextYear, normNextMonth));
    nextPayday = new Date(Date.UTC(nextYear, normNextMonth, nextDom));
  }

  const msPerDay = 24 * 60 * 60 * 1000;
  const daysUntilPayday = Math.max(
    1,
    Math.round((nextPayday.getTime() - todayUtc.getTime()) / msPerDay)
  );
  const rawWeeks = daysUntilPayday / 7;
  const weeksUntilPayday =
    params.period === 'week'
      ? 1
      : params.period === 'fortnight'
        ? Math.max(1, Math.min(2, Number(rawWeeks.toFixed(1))))
        : Math.max(1, Number(rawWeeks.toFixed(1)));

  const cycleDays = params.period === 'week' ? 7 : params.period === 'fortnight' ? 14 : 30;
  const cycleStartMs =
    params.period === 'month'
      ? lastPayday.getTime()
      : todayUtc.getTime() - (cycleDays - 1) * msPerDay;

  const recentEntries = (params.spendingHistory || []).filter((entry) => {
    const parsed = Date.parse(`${entry.date}T00:00:00Z`);
    if (!Number.isFinite(parsed)) return false;
    return parsed >= cycleStartMs && parsed <= todayUtc.getTime() + msPerDay;
  });

  const hasHistoryData = recentEntries.length > 0;
  const spentSoFarThisCycle = round2(
    recentEntries.reduce((sum, e) => sum + Math.max(0, Number(e.totalSpent) || 0), 0)
  );

  const perWeekBudget = round2(
    safeBudget / (params.period === 'week' ? 1 : params.period === 'fortnight' ? 2 : 4.33)
  );
  const remainingCycleBudget = round2(Math.max(0, safeBudget - spentSoFarThisCycle));
  const weeksDivisor = Math.max(1, Math.ceil(weeksUntilPayday));
  const remainingPerWeek = round2(remainingCycleBudget / weeksDivisor);

  let onTrack = spentSoFarThisCycle <= safeBudget;
  if (hasHistoryData && safeBudget > 0) {
    const elapsedDays = Math.max(
      1,
      Math.round((todayUtc.getTime() - cycleStartMs) / msPerDay) + 1
    );
    const totalCycleDays =
      params.period === 'month'
        ? Math.max(28, Math.round((nextPayday.getTime() - lastPayday.getTime()) / msPerDay))
        : cycleDays;
    const expectedSpend = safeBudget * Math.min(1, elapsedDays / totalCycleDays);
    onTrack = spentSoFarThisCycle <= expectedSpend * 1.1 && spentSoFarThisCycle <= safeBudget;
  }

  return {
    daysUntilPayday,
    weeksUntilPayday,
    perWeekBudget,
    spentSoFarThisCycle,
    remainingCycleBudget,
    remainingPerWeek,
    onTrack,
    hasHistoryData,
  };
}

interface WorkingItem {
  need: ListNeed;
  tier: BudgetItemTier;
  qty: number;
  product: IndexedProduct | null;
}

function getWorkingCost(item: WorkingItem, ownedCards: LoyaltyCardKey[]): number {
  if (!item.product || item.qty <= 0) return 0;
  return computeProductCostForQty(item.product, item.qty, ownedCards).cost;
}

function runSwapLadder(params: {
  initialItems: WorkingItem[];
  budget: number;
  hasStorage: boolean;
  allowedCatalogue: IndexedProduct[];
  ownedCards: LoyaltyCardKey[];
  rejectedSwapIds: Set<string>;
}): {swaps: BudgetSwapSuggestion[]; finalItems: WorkingItem[]} {
  const {
    initialItems,
    budget,
    hasStorage,
    allowedCatalogue,
    ownedCards,
    rejectedSwapIds,
  } = params;

  const working: WorkingItem[] = initialItems.map((item) => ({...item}));
  const swaps: BudgetSwapSuggestion[] = [];
  let runningTotal = round2(
    working.reduce((sum, item) => sum + getWorkingCost(item, ownedCards), 0)
  );

  if (runningTotal <= budget) {
    return {swaps, finalItems: working};
  }

  const candidateCache = new Map<string, ReturnType<typeof scoreCandidatesForQuery>>();
  const getCandidates = (need: ListNeed) => {
    const cached = candidateCache.get(need.need);
    if (cached) return cached;
    const parsed = parseSingleQuery(need.need);
    if (parsed.tokens.length === 0) {
      candidateCache.set(need.need, []);
      return [];
    }
    const scored = scoreCandidatesForQuery(
      {...parsed, wantSize: null, wantPackCount: null},
      allowedCatalogue,
      true,
      ownedCards
    );
    const topScore = scored[0]?.score ?? 0;
    const minScore = Math.max(2, topScore - 6);
    const qualified = scored.filter(
      (c) => c.offTopic === 0 && c.coreHits >= 1 && c.score >= minScore
    );
    candidateCache.set(need.need, qualified);
    return qualified;
  };

  // Step (a): Same product at a cheaper allowed store
  while (runningTotal > budget) {
    let bestCandidate: {
      idx: number;
      swap: BudgetSwapSuggestion;
      newProduct: IndexedProduct;
    } | null = null;

    for (let i = 0; i < working.length; i++) {
      const item = working[i];
      if (!item.product || item.qty <= 0) continue;
      const curProd = item.product;
      const curCost = getWorkingCost(item, ownedCards);

      for (const alt of allowedCatalogue) {
        if (alt.id === curProd.id || alt.store === curProd.store) continue;
        if (!isSameExactProduct(curProd, alt)) continue;
        const altCost = computeProductCostForQty(alt, item.qty, ownedCards).cost;
        const saving = round2(curCost - altCost);
        if (saving < 0.05) continue;
        const id = `a:${item.need.id}:${curProd.id}->${alt.id}`;
        if (rejectedSwapIds.has(id)) continue;

        if (!bestCandidate || saving > bestCandidate.swap.savingAmount) {
          bestCandidate = {
            idx: i,
            newProduct: alt,
            swap: {
              id,
              step: 'store_switch',
              needId: item.need.id,
              itemName: item.need.need,
              description: `Swap ${curProd.name} (${getShopInfo(curProd.store).label}) for ${getShopInfo(alt.store).label}, save ${formatZar(saving)}`,
              fromProductId: curProd.id,
              fromProductName: curProd.name,
              fromStore: curProd.store,
              toProductId: alt.id,
              toProductName: alt.name,
              toStore: alt.store,
              fromQty: item.qty,
              toQty: item.qty,
              savingAmount: saving,
            },
          };
        }
      }
    }

    if (!bestCandidate) break;
    working[bestCandidate.idx].product = bestCandidate.newProduct;
    runningTotal = round2(runningTotal - bestCandidate.swap.savingAmount);
    swaps.push(bestCandidate.swap);
  }

  // Step (b): Same-size cheaper brand or store brand (comparing unit price)
  while (runningTotal > budget) {
    let bestCandidate: {
      idx: number;
      swap: BudgetSwapSuggestion;
      newProduct: IndexedProduct;
    } | null = null;

    for (let i = 0; i < working.length; i++) {
      const item = working[i];
      if (!item.product || item.qty <= 0) continue;
      const curProd = item.product;
      const curCost = getWorkingCost(item, ownedCards);
      const curUnit = getEffectiveUnitCost(curProd, ownedCards);
      const cands = getCandidates(item.need);

      for (const cand of cands) {
        if (cand.c.id === curProd.id) continue;
        if (cand.c.category !== curProd.category) continue;
        if (!hasSameUnitSize(curProd, cand.c)) continue;
        const candUnit = getEffectiveUnitCost(cand.c, ownedCards);
        if (candUnit >= curUnit - 0.001) continue;
        const altCost = computeProductCostForQty(cand.c, item.qty, ownedCards).cost;
        const saving = round2(curCost - altCost);
        if (saving < 0.05) continue;
        const id = `b:${item.need.id}:${curProd.id}->${cand.c.id}`;
        if (rejectedSwapIds.has(id)) continue;

        if (!bestCandidate || saving > bestCandidate.swap.savingAmount) {
          bestCandidate = {
            idx: i,
            newProduct: cand.c,
            swap: {
              id,
              step: 'cheaper_brand',
              needId: item.need.id,
              itemName: item.need.need,
              description: `Swap ${curProd.name} for ${cand.c.name}, save ${formatZar(saving)}`,
              fromProductId: curProd.id,
              fromProductName: curProd.name,
              fromStore: curProd.store,
              toProductId: cand.c.id,
              toProductName: cand.c.name,
              toStore: cand.c.store,
              fromQty: item.qty,
              toQty: item.qty,
              savingAmount: saving,
            },
          };
        }
      }
    }

    if (!bestCandidate) break;
    working[bestCandidate.idx].product = bestCandidate.newProduct;
    runningTotal = round2(runningTotal - bestCandidate.swap.savingAmount);
    swaps.push(bestCandidate.swap);
  }

  // Step (c): Larger pack with lower unit price (ONLY if hasStorage is true)
  if (hasStorage) {
    while (runningTotal > budget) {
      let bestCandidate: {
        idx: number;
        swap: BudgetSwapSuggestion;
        newProduct: IndexedProduct;
        newQty: number;
      } | null = null;

      for (let i = 0; i < working.length; i++) {
        const item = working[i];
        if (!item.product || item.qty <= 0) continue;
        const curProd = item.product;
        const curCost = getWorkingCost(item, ownedCards);
        const curUnit = getEffectiveUnitCost(curProd, ownedCards);
        const curKind = getUnitMetricKind(curProd);
        const curSingleQty = getUnitTotalQuantity(curProd);
        const cands = getCandidates(item.need);

        for (const cand of cands) {
          if (cand.c.id === curProd.id) continue;
          if (cand.c.category !== curProd.category) continue;
          if (getUnitMetricKind(cand.c) !== curKind) continue;
          const candSingleQty = getUnitTotalQuantity(cand.c);
          if (candSingleQty <= curSingleQty * 1.15) continue;
          const candUnit = getEffectiveUnitCost(cand.c, ownedCards);
          if (candUnit >= curUnit - 0.001) continue;

          const neededTotal = curSingleQty * item.qty;
          const nextQty = Math.max(1, Math.ceil(neededTotal / Math.max(1, candSingleQty)));
          const altCost = computeProductCostForQty(cand.c, nextQty, ownedCards).cost;
          const saving = round2(curCost - altCost);
          if (saving < 0.05) continue;

          const id = `c:${item.need.id}:${curProd.id}x${item.qty}->${cand.c.id}x${nextQty}`;
          if (rejectedSwapIds.has(id)) continue;

          if (!bestCandidate || saving > bestCandidate.swap.savingAmount) {
            bestCandidate = {
              idx: i,
              newProduct: cand.c,
              newQty: nextQty,
              swap: {
                id,
                step: 'bulk_pack',
                needId: item.need.id,
                itemName: item.need.need,
                description: `Swap ${item.qty}x ${curProd.name} for ${nextQty}x ${cand.c.name}, save ${formatZar(saving)}`,
                fromProductId: curProd.id,
                fromProductName: curProd.name,
                fromStore: curProd.store,
                toProductId: cand.c.id,
                toProductName: cand.c.name,
                toStore: cand.c.store,
                fromQty: item.qty,
                toQty: nextQty,
                savingAmount: saving,
              },
            };
          }
        }
      }

      if (!bestCandidate) break;
      working[bestCandidate.idx].product = bestCandidate.newProduct;
      working[bestCandidate.idx].qty = bestCandidate.newQty;
      runningTotal = round2(runningTotal - bestCandidate.swap.savingAmount);
      swaps.push(bestCandidate.swap);
    }
  }

  // Step (d): Reduce quantity of nice_to_have items (down to 1)
  while (runningTotal > budget) {
    let bestCandidate: {idx: number; swap: BudgetSwapSuggestion} | null = null;

    for (let i = 0; i < working.length; i++) {
      const item = working[i];
      if (item.tier !== 'nice_to_have' || !item.product || item.qty <= 1) continue;
      const curCost = getWorkingCost(item, ownedCards);
      const nextQty = item.qty - 1;
      const nextCost = computeProductCostForQty(item.product, nextQty, ownedCards).cost;
      const saving = round2(curCost - nextCost);
      if (saving < 0.05) continue;

      const id = `d:${item.need.id}:${item.qty}->${nextQty}`;
      if (rejectedSwapIds.has(id)) continue;

      if (!bestCandidate || saving > bestCandidate.swap.savingAmount) {
        bestCandidate = {
          idx: i,
          swap: {
            id,
            step: 'reduce_qty',
            needId: item.need.id,
            itemName: item.need.need,
            description: `Reduce ${item.product.name} (${item.qty} -> ${nextQty}), save ${formatZar(saving)}`,
            fromProductId: item.product.id,
            fromProductName: item.product.name,
            fromStore: item.product.store,
            fromQty: item.qty,
            toQty: nextQty,
            savingAmount: saving,
          },
        };
      }
    }

    if (!bestCandidate) break;
    working[bestCandidate.idx].qty = bestCandidate.swap.toQty;
    runningTotal = round2(runningTotal - bestCandidate.swap.savingAmount);
    swaps.push(bestCandidate.swap);
  }

  // Step (e): Suggest removing nice_to_have items, lowest priority first (NEVER drop essential)
  while (runningTotal > budget) {
    let bestCandidate: {
      idx: number;
      priority: number;
      swap: BudgetSwapSuggestion;
    } | null = null;

    for (let i = 0; i < working.length; i++) {
      const item = working[i];
      if (item.tier !== 'nice_to_have' || !item.product || item.qty <= 0) continue;
      const saving = round2(getWorkingCost(item, ownedCards));
      if (saving < 0.05) continue;
      const id = `e:${item.need.id}:remove`;
      if (rejectedSwapIds.has(id)) continue;

      const priority = getNiceToHaveRemovalPriority(item.need.need, item.product);
      if (
        !bestCandidate ||
        priority < bestCandidate.priority ||
        (priority === bestCandidate.priority && saving > bestCandidate.swap.savingAmount)
      ) {
        bestCandidate = {
          idx: i,
          priority,
          swap: {
            id,
            step: 'remove_nice_to_have',
            needId: item.need.id,
            itemName: item.need.need,
            description: `Drop ${item.product.name}, save ${formatZar(saving)}`,
            fromProductId: item.product.id,
            fromProductName: item.product.name,
            fromStore: item.product.store,
            fromQty: item.qty,
            toQty: 0,
            savingAmount: saving,
          },
        };
      }
    }

    if (!bestCandidate) break;
    working[bestCandidate.idx].qty = 0;
    runningTotal = round2(runningTotal - bestCandidate.swap.savingAmount);
    swaps.push(bestCandidate.swap);
  }

  return {swaps, finalItems: working};
}

const STEP_ORDER: Record<BudgetSwapStepKind, number> = {
  store_switch: 0,
  cheaper_brand: 1,
  bulk_pack: 2,
  reduce_qty: 3,
  remove_nice_to_have: 4,
};

export interface SolveBudgetBasketParams {
  needs: ListNeed[];
  config: BudgetModeConfig;
  byId: Map<string, IndexedProduct>;
  catalogue: IndexedProduct[];
  ownedCards?: LoyaltyCardKey[];
  tierOverrides?: Record<string, BudgetItemTier>;
  rejectedSwapIds?: string[];
  spendingHistory?: SpendLogEntry[];
  preferredMode?: ShopMode;
  now?: Date;
}

export function solveBudgetBasket(params: SolveBudgetBasketParams): BudgetSolverResult {
  const {
    needs,
    config,
    byId,
    catalogue,
    ownedCards = ALL_LOYALTY_CARDS,
    tierOverrides = {},
    rejectedSwapIds = [],
    spendingHistory = [],
    preferredMode = 'mix',
    now,
  } = params;

  const safeBudget = Math.max(0, round2(Number(config.amount) || 0));
  const allowedStores = normalizeAllowedStores(config.allowedStores);
  const allowedSet = new Set<ShopKey>(allowedStores);
  const allowedCatalogue = catalogue.filter((p) => allowedSet.has(p.store));

  const perStoreTotals = new Map<ShopKey, number>();
  const perStoreMissing = new Map<ShopKey, number>();
  for (const s of allowedStores) {
    perStoreTotals.set(s, 0);
    perStoreMissing.set(s, 0);
  }

  let initialSplitTotal = 0;
  const initialWorking: WorkingItem[] = needs.map((need) => {
    const qty = Math.max(1, need.qty || 1);
    const {product, singleByStore} = resolveProductForNeedInAllowedStores(
      need,
      allowedStores,
      allowedCatalogue,
      byId,
      ownedCards,
      preferredMode
    );
    const cheapestOpt = Object.values(singleByStore)
      .filter((p): p is IndexedProduct => Boolean(p))
      .sort(
        (a, b) =>
          computeProductCostForQty(a, qty, ownedCards).cost -
          computeProductCostForQty(b, qty, ownedCards).cost
      )[0];
    if (cheapestOpt) {
      initialSplitTotal += computeProductCostForQty(cheapestOpt, qty, ownedCards).cost;
    }

    for (const s of allowedStores) {
      const storeProd = singleByStore[s];
      if (storeProd) {
        perStoreTotals.set(
          s,
          (perStoreTotals.get(s) || 0) +
            computeProductCostForQty(storeProd, qty, ownedCards).cost
        );
      } else {
        perStoreMissing.set(s, (perStoreMissing.get(s) || 0) + 1);
      }
    }

    const tier = resolveItemTier(need, product, tierOverrides);
    return {need, tier, qty, product};
  });

  initialSplitTotal = round2(initialSplitTotal);

  let initialSingleStoreBest: {store: ShopKey; total: number} | null = null;
  for (const s of allowedStores) {
    if ((perStoreMissing.get(s) || 0) === 0 && needs.length > 0) {
      const t = round2(perStoreTotals.get(s) || 0);
      if (!initialSingleStoreBest || t < initialSingleStoreBest.total) {
        initialSingleStoreBest = {store: s, total: t};
      }
    }
  }

  const initialLines: BudgetBasketLine[] = initialWorking.map((item) => ({
    needId: item.need.id,
    needName: item.need.need,
    tier: item.tier,
    qty: item.qty,
    product: item.product,
    lineCost: round2(getWorkingCost(item, ownedCards)),
  }));

  const initialTotal = round2(
    initialLines.reduce((sum, l) => sum + l.lineCost, 0)
  );

  const rejectedSet = new Set(rejectedSwapIds);

  // Run baseline (with zero rejections) so any rejected swap stays visible to un-reject
  const baselinePass = runSwapLadder({
    initialItems: initialWorking,
    budget: safeBudget,
    hasStorage: Boolean(config.hasStorage),
    allowedCatalogue,
    ownedCards,
    rejectedSwapIds: new Set<string>(),
  });

  const activePass =
    rejectedSet.size === 0
      ? baselinePass
      : runSwapLadder({
          initialItems: initialWorking,
          budget: safeBudget,
          hasStorage: Boolean(config.hasStorage),
          allowedCatalogue,
          ownedCards,
          rejectedSwapIds: rejectedSet,
        });

  const activeIds = new Set(activePass.swaps.map((s) => s.id));
  const mergedSwaps = [...activePass.swaps];
  for (const baseSwap of baselinePass.swaps) {
    if (rejectedSet.has(baseSwap.id) && !activeIds.has(baseSwap.id)) {
      mergedSwaps.push(baseSwap);
    }
  }
  mergedSwaps.sort(
    (a, b) => STEP_ORDER[a.step] - STEP_ORDER[b.step] || b.savingAmount - a.savingAmount
  );

  const finalLines: BudgetBasketLine[] = activePass.finalItems.map((item) => ({
    needId: item.need.id,
    needName: item.need.need,
    tier: item.tier,
    qty: item.qty,
    product: item.product,
    lineCost: round2(getWorkingCost(item, ownedCards)),
  }));

  const finalTotal = round2(finalLines.reduce((sum, l) => sum + l.lineCost, 0));
  const remainingAfterSwaps = round2(safeBudget - finalTotal);
  const fitsBudget = finalTotal <= safeBudget + 0.005;

  const essentialsTotal = round2(
    finalLines
      .filter((l) => l.tier === 'essential')
      .reduce((sum, l) => sum + l.lineCost, 0)
  );
  const essentialsExceedBudget = essentialsTotal > safeBudget + 0.005;
  const essentialsShortfall = essentialsExceedBudget
    ? round2(essentialsTotal - safeBudget)
    : 0;

  const acceptedSwapIds = activePass.swaps.map((s) => s.id);
  const acceptedSavingsTotal = round2(Math.max(0, initialTotal - finalTotal));

  const order: Record<string, number> = {};
  for (const line of finalLines) {
    if (line.product && line.qty > 0) {
      order[line.product.id] = (order[line.product.id] || 0) + line.qty;
    }
  }

  const pacing = computeBudgetPacing({
    budget: safeBudget,
    period: config.period,
    paydayDay: config.paydayDay,
    spendingHistory,
    now,
  });

  return {
    budget: safeBudget,
    period: config.period,
    initialTotal,
    initialSingleStoreBest,
    initialSplitTotal,
    headroom: round2(Math.max(0, safeBudget - initialTotal)),
    overBy: round2(Math.max(0, initialTotal - safeBudget)),
    finalTotal,
    remainingAfterSwaps,
    fitsBudget,
    essentialsTotal,
    essentialsExceedBudget,
    essentialsShortfall,
    acceptedSavingsTotal,
    swaps: mergedSwaps,
    acceptedSwapIds,
    lines: finalLines,
    initialLines,
    order,
    pacing,
  };
}
