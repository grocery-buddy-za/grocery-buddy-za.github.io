import {SHOPS} from '../data/categories';
import type {
  IndexedProduct,
  ListNeed,
  LoyaltyCardKey,
  LoyaltyProgramName,
  ShopComparisonRow,
  ShopKey,
  SubstituteSuggestion,
} from '../types/grocery';
import {
  DEFAULT_DELIVERY_RULES,
  DEFAULT_FUEL_PREFERENCES,
  isDeliveryRuleStale,
  type FuelPreferences,
  type ShoppingTripMode,
  type StoreDeliveryRule,
} from './deliveryRules';
import {formatZar, formatZarWhole, getShopInfo, getStoreLoyaltyProgram} from './format';
import {computeProductCostForQty} from './matcher';
import {formatMultiBuyLabel} from './promoNormalizer';
import {
  SUPPORTED_LOYALTY_CARDS,
  computeRoundTripFuelCost,
  findUnlockFreeDeliveryHint,
  type CardWalletEntry,
  type FreeDeliveryHint,
} from './trueCost';

export type TravelCostBasis = 'fuel' | 'extra_stop' | 'delivery';

export interface UnifiedStoreLine {
  needId: string;
  need: string;
  productId: string;
  productName: string;
  qty: number;
  lineTotal: number;
  unitDisplay: string;
  card: LoyaltyCardKey | null;
  hasCardDeal: boolean;
  hasOwnedCardDeal: boolean;
  multiBuyLabel: string | null;
}

export interface UnifiedStoreRow {
  store: ShopKey;
  label: string;
  matchedCount: number;
  totalNeeds: number;
  missingItems: string[];
  hasAllItems: boolean;
  goodsTotal: number;
  noCardGoodsTotal: number;
  ownedCardSaving: number;
  travelCost: number;
  travelIncluded: boolean;
  travelBasis: TravelCostBasis;
  travelLabel: string;
  distanceKm: number | null;
  total: number;
  diffVsBestSingle: number;
  deliveryFee: number;
  belowMinOrder: boolean;
  minOrder: number;
  minOrderShortfall: number;
  freeThreshold: number | null;
  serviceName: string;
  lastVerified: string;
  isRuleStale: boolean;
  freeDeliveryHint: FreeDeliveryHint | null;
  substitutes: SubstituteSuggestion[];
  totalWithSubstitutes: number;
  sizeMismatchCount: number;
  loyaltyProgram: LoyaltyProgramName;
  requiredCard: LoyaltyCardKey | null;
  items: UnifiedStoreLine[];
}

export interface UnifiedSplitPlan {
  stores: [ShopKey, ShopKey];
  labels: [string, string];
  matchedCount: number;
  totalNeeds: number;
  goodsTotal: number;
  travelCost: number;
  travelIncluded: boolean;
  travelBasis: TravelCostBasis;
  travelLabel: string;
  extraTravelCost: number;
  total: number;
  rawGoodsSaving: number;
  netSaving: number;
  coversMoreItems: boolean;
  recommended: boolean;
  itemsByStore: Partial<Record<ShopKey, UnifiedStoreLine[]>>;
  subtotalsByStore: Partial<Record<ShopKey, number>>;
  deliveryFeesByStore: Partial<Record<ShopKey, number>>;
  fuelCostsByStore: Partial<Record<ShopKey, number>>;
  allItems: UnifiedStoreLine[];
}

export interface ResultsComparisonPlan {
  mode: ShoppingTripMode;
  travelBasis: TravelCostBasis;
  travelBasisLabel: string;
  hasKnownDistances: boolean;
  allMatchedHaveDistances: boolean;
  travelIncludedForSingle: boolean;
  costPerExtraStore: number;
  fuel: FuelPreferences;
  totalNeeds: number;
  storeRows: UnifiedStoreRow[];
  bestSingle: UnifiedStoreRow | null;
  runnerUp: UnifiedStoreRow | null;
  dearestSameCoverage: UnifiedStoreRow | null;
  savingVsDearest: number;
  bestSplit: UnifiedSplitPlan | null;
  recommendedStrategy: 'single' | 'split' | 'none';
  recommendedTotal: number;
  recommendedGoodsTotal: number;
  recommendedTravelCost: number;
  recommendedTravelIncluded: boolean;
  recommendedTravelLabel: string;
  recommendedItemsFound: number;
  recommendedStoreLabels: string[];
  recommendedStores: ShopKey[];
  recommendedLines: UnifiedStoreLine[];
  verdictHeadline: string;
  verdictSubline: string;
  ownedCardSavings: CardWalletEntry[];
  unownedCardSavings: CardWalletEntry[];
  anyRuleStale: boolean;
}

export interface ResultsComparisonInput {
  needs: ListNeed[];
  byId: Map<string, IndexedProduct>;
  catalogue?: IndexedProduct[];
  ownedCards: LoyaltyCardKey[];
  mode: ShoppingTripMode;
  deliveryRules?: Record<ShopKey, StoreDeliveryRule>;
  fuel?: FuelPreferences;
  branchDistancesKm?: Partial<Record<ShopKey, number | null>>;
  costPerExtraStore?: number;
  comparisonRows?: ShopComparisonRow[];
  referenceDate?: Date;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function validDistance(raw: number | null | undefined): number | null {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) {
    return round2(raw);
  }
  return null;
}

function computeDeliveryFeeForSubtotal(
  rule: StoreDeliveryRule,
  subtotal: number
): {fee: number; qualifiesFree: boolean} {
  if (subtotal <= 0) return {fee: 0, qualifiesFree: false};
  const qualifiesFree =
    rule.freeThreshold !== null && rule.freeThreshold > 0 && subtotal >= rule.freeThreshold;
  return {
    fee: qualifiesFree ? 0 : round2(Math.max(0, rule.fee)),
    qualifiesFree,
  };
}

function makeLine(
  need: ListNeed,
  product: IndexedProduct,
  ownedCards: LoyaltyCardKey[]
): UnifiedStoreLine {
  const qty = need.qty || 1;
  const lineTotal = round2(computeProductCostForQty(product, qty, ownedCards).cost);
  const hasCardDeal = Boolean(product.card && product.cardPrice < product.price);
  const hasOwnedCardDeal = hasCardDeal && Boolean(product.card && ownedCards.includes(product.card));
  return {
    needId: need.id,
    need: need.need,
    productId: product.id,
    productName: product.name,
    qty,
    lineTotal,
    unitDisplay: product.unitDisplay || '',
    card: product.card ?? null,
    hasCardDeal,
    hasOwnedCardDeal,
    multiBuyLabel: product.multiBuy
      ? formatMultiBuyLabel(product.multiBuy, product.card, product.store)
      : null,
  };
}

/**
 * Single source of truth for the "Find best prices" results screen.
 * Every card, heading, store row, split verdict, travel cost, and savings figure
 * reads directly from the returned object so no two numbers can ever disagree.
 */
export function computeResultsComparison(
  input: ResultsComparisonInput
): ResultsComparisonPlan {
  const {
    needs,
    byId,
    catalogue = [],
    ownedCards,
    mode,
    deliveryRules = DEFAULT_DELIVERY_RULES,
    fuel = DEFAULT_FUEL_PREFERENCES,
    branchDistancesKm = {},
    costPerExtraStore = 40,
    comparisonRows = [],
    referenceDate = new Date(),
  } = input;

  const safeExtraStopCost = round2(Math.max(0, Number.isFinite(costPerExtraStore) ? costPerExtraStore : 40));
  const compByStore = new Map<ShopKey, ShopComparisonRow>();
  for (const r of comparisonRows) compByStore.set(r.store, r);

  // Build base per-store goods totals first so we know which stores matched.
  const baseRows: Array<{
    store: ShopKey;
    label: string;
    matchedCount: number;
    missingItems: string[];
    goodsTotal: number;
    noCardGoodsTotal: number;
    ownedCardSaving: number;
    distanceKm: number | null;
    items: UnifiedStoreLine[];
  }> = [];

  for (const shop of SHOPS) {
    const store = shop.key;
    const items: UnifiedStoreLine[] = [];
    const missingItems: string[] = [];
    let goodsTotal = 0;
    let noCardGoodsTotal = 0;

    for (const need of needs) {
      const pid = need.picks[store];
      const prod = pid ? byId.get(pid) : undefined;
      if (!prod) {
        missingItems.push(need.need);
        continue;
      }
      const line = makeLine(need, prod, ownedCards);
      items.push(line);
      goodsTotal = round2(goodsTotal + line.lineTotal);
      noCardGoodsTotal = round2(
        noCardGoodsTotal + round2(computeProductCostForQty(prod, line.qty, []).cost)
      );
    }

    if (items.length === 0) continue;

    baseRows.push({
      store,
      label: getShopInfo(store).label,
      matchedCount: items.length,
      missingItems,
      goodsTotal,
      noCardGoodsTotal,
      ownedCardSaving: round2(Math.max(0, noCardGoodsTotal - goodsTotal)),
      distanceKm: validDistance(branchDistancesKm[store]),
      items,
    });
  }

  const knownDistCount = baseRows.filter((r) => r.distanceKm !== null).length;
  const hasKnownDistances = mode === 'in_person' && knownDistCount > 0;
  const allMatchedHaveDistances =
    mode === 'in_person' && baseRows.length > 0 && knownDistCount === baseRows.length;

  const travelBasis: TravelCostBasis =
    mode === 'delivery'
      ? 'delivery'
      : hasKnownDistances
        ? 'fuel'
        : 'extra_stop';

  const travelBasisLabel =
    travelBasis === 'delivery'
      ? 'Delivery fees'
      : travelBasis === 'fuel'
        ? `Return fuel (${fuel.consumptionLPer100km} L/100km · ${formatZar(fuel.pricePerLitre)}/L)`
        : `Extra-stop cost (${formatZarWhole(safeExtraStopCost)}/extra stop)`;

  // Enrich single-store rows with the ONE active travel cost basis.
  const storeRows: UnifiedStoreRow[] = baseRows.map((base) => {
    const rule = deliveryRules[base.store] ?? DEFAULT_DELIVERY_RULES[base.store];
    const isRuleStale = isDeliveryRuleStale(rule, referenceDate);
    const compRow = compByStore.get(base.store);
    const loyaltyInfo = getStoreLoyaltyProgram(base.store);

    let deliveryFee = 0;
    let qualifiesFree = false;
    let travelCost = 0;
    let travelIncluded = false;
    let travelLabel = "Travel isn't included";
    let rowTravelBasis: TravelCostBasis = travelBasis;

    const isOnlineOnly = Boolean(getShopInfo(base.store).onlineOnly);

    if (isOnlineOnly) {
      travelCost = 0;
      travelIncluded = false;
      rowTravelBasis = 'delivery';
      travelLabel = 'Online only · excludes delivery';
    } else if (mode === 'delivery') {
      const del = computeDeliveryFeeForSubtotal(rule, base.goodsTotal);
      deliveryFee = del.fee;
      qualifiesFree = del.qualifiesFree;
      travelCost = deliveryFee;
      travelIncluded = true;
      rowTravelBasis = 'delivery';
      travelLabel = qualifiesFree
        ? `Free delivery (≥ ${formatZar(rule.freeThreshold!)})`
        : deliveryFee === 0
          ? 'Free delivery'
          : `${formatZar(deliveryFee)} ${rule.serviceName}`;
    } else if (base.distanceKm !== null) {
      travelCost = computeRoundTripFuelCost(base.distanceKm, fuel);
      travelIncluded = true;
      rowTravelBasis = 'fuel';
      travelLabel = `${formatZar(travelCost)} return fuel (${base.distanceKm.toFixed(1)} km)`;
    } else {
      travelCost = 0;
      travelIncluded = false;
      rowTravelBasis = 'extra_stop';
      travelLabel = "Travel isn't included";
    }

    const belowMinOrder =
      mode === 'delivery' && rule.minOrder > 0 && base.goodsTotal < rule.minOrder;
    const minOrderShortfall = belowMinOrder
      ? round2(rule.minOrder - base.goodsTotal)
      : 0;

    const freeDeliveryHint =
      !isOnlineOnly && mode === 'delivery'
        ? findUnlockFreeDeliveryHint({
            store: base.store,
            itemsTotal: base.goodsTotal,
            rule,
            catalogue,
          })
        : null;

    const total = round2(base.goodsTotal + travelCost);
    const substitutes = compRow?.substitutes ?? [];
    const totalWithSubstitutes = compRow?.totalWithSubstitutes ?? base.goodsTotal;

    return {
      store: base.store,
      label: base.label,
      matchedCount: base.matchedCount,
      totalNeeds: needs.length,
      missingItems: base.missingItems,
      hasAllItems: needs.length > 0 && base.matchedCount === needs.length,
      goodsTotal: base.goodsTotal,
      noCardGoodsTotal: base.noCardGoodsTotal,
      ownedCardSaving: base.ownedCardSaving,
      travelCost,
      travelIncluded,
      travelBasis: rowTravelBasis,
      travelLabel,
      distanceKm: base.distanceKm,
      total,
      diffVsBestSingle: 0,
      deliveryFee,
      belowMinOrder,
      minOrder: round2(rule.minOrder),
      minOrderShortfall,
      freeThreshold: rule.freeThreshold,
      serviceName: rule.serviceName,
      lastVerified: rule.lastVerified,
      isRuleStale,
      freeDeliveryHint,
      substitutes,
      totalWithSubstitutes,
      sizeMismatchCount: compRow?.sizeMismatchCount ?? 0,
      loyaltyProgram: compRow?.loyaltyProgram ?? loyaltyInfo.name,
      requiredCard: compRow?.requiredCard ?? loyaltyInfo.cardKey ?? null,
      items: base.items,
    };
  });

  // Always rank full-coverage / highest-coverage stores first, then lowest total.
  storeRows.sort(
    (a, b) =>
      b.matchedCount - a.matchedCount ||
      a.total - b.total ||
      a.goodsTotal - b.goodsTotal
  );

  const bestSingle = storeRows[0] ?? null;
  const runnerUp = storeRows[1] ?? null;

  for (const row of storeRows) {
    row.diffVsBestSingle = bestSingle ? round2(row.total - bestSingle.total) : 0;
  }

  const sameCoverageRows = bestSingle
    ? storeRows.filter((r) => r.matchedCount === bestSingle.matchedCount)
    : [];
  const dearestSameCoverage =
    sameCoverageRows.length >= 2
      ? sameCoverageRows[sameCoverageRows.length - 1]
      : null;
  const savingVsDearest =
    bestSingle && dearestSameCoverage
      ? round2(Math.max(0, dearestSameCoverage.total - bestSingle.total))
      : 0;

  // Card wallet analysis: strictly separates owned vs unowned loyalty cards.
  const cardWallet: CardWalletEntry[] = SUPPORTED_LOYALTY_CARDS.map((cardMeta) => {
    const owned = ownedCards.includes(cardMeta.key);
    let potentialSaving = 0;

    for (const need of needs) {
      let bestNeedSaving = 0;
      for (const store of cardMeta.stores) {
        const pid = need.picks[store];
        const product = pid ? byId.get(pid) : undefined;
        if (!product) continue;
        const baseCost = computeProductCostForQty(product, need.qty || 1, []).cost;
        const cardCost = computeProductCostForQty(product, need.qty || 1, [cardMeta.key]).cost;
        const saving = round2(Math.max(0, baseCost - cardCost));
        if (saving > bestNeedSaving) bestNeedSaving = saving;
      }
      potentialSaving = round2(potentialSaving + bestNeedSaving);
    }

    const message =
      potentialSaving > 0
        ? owned
          ? `Saving you ${formatZar(potentialSaving)} on your basket`
          : `You'd save ${formatZar(potentialSaving)} with a ${cardMeta.label} card`
        : owned
          ? 'No extra promo savings on these items'
          : `No extra ${cardMeta.label} savings on these items`;

    return {
      card: cardMeta.key,
      label: cardMeta.label,
      storeHint: cardMeta.storeHint,
      stores: cardMeta.stores,
      owned,
      potentialSaving,
      message,
    };
  });

  const ownedCardSavings = cardWallet.filter((c) => c.owned);
  const unownedCardSavings = cardWallet.filter((c) => !c.owned);

  // Evaluate every valid 2-store split using the exact same pricing & travel basis.
  let bestSplit: UnifiedSplitPlan | null = null;
  if (bestSingle && storeRows.length >= 2 && needs.length >= 2) {
    for (let i = 0; i < storeRows.length; i++) {
      for (let j = i + 1; j < storeRows.length; j++) {
        const sA = storeRows[i].store;
        const sB = storeRows[j].store;
        const rowA = storeRows[i];
        const rowB = storeRows[j];

        const linesA: UnifiedStoreLine[] = [];
        const linesB: UnifiedStoreLine[] = [];
        let subA = 0;
        let subB = 0;
        let matchedCount = 0;
        const allItems: UnifiedStoreLine[] = [];

        for (const need of needs) {
          const pidA = need.picks[sA];
          const pidB = need.picks[sB];
          const prodA = pidA ? byId.get(pidA) : undefined;
          const prodB = pidB ? byId.get(pidB) : undefined;
          if (!prodA && !prodB) continue;

          const lineA = prodA ? makeLine(need, prodA, ownedCards) : null;
          const lineB = prodB ? makeLine(need, prodB, ownedCards) : null;

          let chosenStore: ShopKey;
          let chosenLine: UnifiedStoreLine;
          if (lineA && lineB) {
            if (lineA.lineTotal <= lineB.lineTotal) {
              chosenStore = sA;
              chosenLine = lineA;
            } else {
              chosenStore = sB;
              chosenLine = lineB;
            }
          } else if (lineA) {
            chosenStore = sA;
            chosenLine = lineA;
          } else {
            chosenStore = sB;
            chosenLine = lineB!;
          }

          matchedCount += 1;
          allItems.push(chosenLine);
          if (chosenStore === sA) {
            linesA.push(chosenLine);
            subA = round2(subA + chosenLine.lineTotal);
          } else {
            linesB.push(chosenLine);
            subB = round2(subB + chosenLine.lineTotal);
          }
        }

        // Must actually use both stores and cover at least as many items as best single store.
        if (
          matchedCount < bestSingle.matchedCount ||
          linesA.length === 0 ||
          linesB.length === 0
        ) {
          continue;
        }

        const goodsTotal = round2(subA + subB);
        const deliveryFeesByStore: Partial<Record<ShopKey, number>> = {};
        const fuelCostsByStore: Partial<Record<ShopKey, number>> = {};

        let travelCost = 0;
        let travelIncluded = false;
        let splitTravelBasis: TravelCostBasis = travelBasis;
        let travelLabel = '';

        const onlineA = Boolean(getShopInfo(sA).onlineOnly);
        const onlineB = Boolean(getShopInfo(sB).onlineOnly);

        if (onlineA || onlineB) {
          const otherStore = onlineA ? sB : sA;
          const otherRow = onlineA ? rowB : rowA;
          const otherSub = onlineA ? subB : subA;
          const onlineStore = onlineA ? sA : sB;
          const onlineLabel = onlineA ? rowA.label : rowB.label;
          if (mode === 'delivery') {
            const otherRule = deliveryRules[otherStore] ?? DEFAULT_DELIVERY_RULES[otherStore];
            const otherFee = computeDeliveryFeeForSubtotal(otherRule, otherSub).fee;
            deliveryFeesByStore[otherStore] = otherFee;
            deliveryFeesByStore[onlineStore] = 0;
            travelCost = round2(otherFee);
            travelIncluded = false;
            splitTravelBasis = 'delivery';
            travelLabel =
              otherFee > 0
                ? `${formatZar(otherFee)} ${otherRow.label} delivery (${onlineLabel} excludes delivery)`
                : `Free ${otherRow.label} delivery (${onlineLabel} excludes delivery)`;
          } else {
            const otherFuel =
              otherRow.distanceKm !== null
                ? computeRoundTripFuelCost(otherRow.distanceKm, fuel)
                : 0;
            if (otherFuel > 0) fuelCostsByStore[otherStore] = otherFuel;
            travelCost = round2(otherFuel);
            travelIncluded = false;
            splitTravelBasis = otherFuel > 0 ? 'fuel' : 'extra_stop';
            travelLabel =
              otherFuel > 0
                ? `${formatZar(otherFuel)} return fuel (${onlineLabel} excludes delivery)`
                : `${onlineLabel} online only · excludes delivery`;
          }
        } else if (mode === 'delivery') {
          const ruleA = deliveryRules[sA] ?? DEFAULT_DELIVERY_RULES[sA];
          const ruleB = deliveryRules[sB] ?? DEFAULT_DELIVERY_RULES[sB];
          const feeA = computeDeliveryFeeForSubtotal(ruleA, subA).fee;
          const feeB = computeDeliveryFeeForSubtotal(ruleB, subB).fee;
          deliveryFeesByStore[sA] = feeA;
          deliveryFeesByStore[sB] = feeB;
          travelCost = round2(feeA + feeB);
          travelIncluded = true;
          splitTravelBasis = 'delivery';
          travelLabel =
            travelCost === 0
              ? 'Free delivery at both stores'
              : `${formatZar(travelCost)} delivery (${formatZar(feeA)} + ${formatZar(feeB)})`;
        } else if (rowA.distanceKm !== null && rowB.distanceKm !== null) {
          const fA = computeRoundTripFuelCost(rowA.distanceKm, fuel);
          const fB = computeRoundTripFuelCost(rowB.distanceKm, fuel);
          fuelCostsByStore[sA] = fA;
          fuelCostsByStore[sB] = fB;
          travelCost = round2(fA + fB);
          travelIncluded = true;
          splitTravelBasis = 'fuel';
          const totalKm = round2(rowA.distanceKm + rowB.distanceKm);
          travelLabel = `${formatZar(travelCost)} return fuel (${totalKm.toFixed(1)} km total)`;
        } else if (rowA.distanceKm === null && rowB.distanceKm === null) {
          travelCost = safeExtraStopCost;
          travelIncluded = false;
          splitTravelBasis = 'extra_stop';
          travelLabel = `${formatZar(safeExtraStopCost)} extra-stop cost (first store travel isn't included)`;
        } else {
          // One store has known distance, the other doesn't: combine known fuel + extra-stop allowance explicitly.
          const knownFuel =
            rowA.distanceKm !== null
              ? computeRoundTripFuelCost(rowA.distanceKm, fuel)
              : computeRoundTripFuelCost(rowB.distanceKm, fuel);
          if (rowA.distanceKm !== null) fuelCostsByStore[sA] = knownFuel;
          else fuelCostsByStore[sB] = knownFuel;
          travelCost = round2(knownFuel + safeExtraStopCost);
          travelIncluded = false;
          splitTravelBasis = 'extra_stop';
          travelLabel = `${formatZar(knownFuel)} return fuel + ${formatZar(safeExtraStopCost)} extra-stop cost`;
        }

        const total = round2(goodsTotal + travelCost);
        const rawGoodsSaving = round2(bestSingle.goodsTotal - goodsTotal);
        const extraTravelCost = round2(travelCost - bestSingle.travelCost);
        const netSaving = round2(bestSingle.total - total);
        const coversMoreItems = matchedCount > bestSingle.matchedCount;
        const recommended = coversMoreItems ? true : netSaving > 0;

        const candidate: UnifiedSplitPlan = {
          stores: [sA, sB],
          labels: [rowA.label, rowB.label],
          matchedCount,
          totalNeeds: needs.length,
          goodsTotal,
          travelCost,
          travelIncluded,
          travelBasis: splitTravelBasis,
          travelLabel,
          extraTravelCost,
          total,
          rawGoodsSaving,
          netSaving,
          coversMoreItems,
          recommended,
          itemsByStore: {
            [sA]: linesA,
            [sB]: linesB,
          },
          subtotalsByStore: {
            [sA]: subA,
            [sB]: subB,
          },
          deliveryFeesByStore,
          fuelCostsByStore,
          allItems,
        };

        if (
          !bestSplit ||
          candidate.matchedCount > bestSplit.matchedCount ||
          (candidate.matchedCount === bestSplit.matchedCount &&
            (candidate.total < bestSplit.total ||
              (candidate.total === bestSplit.total &&
                candidate.goodsTotal < bestSplit.goodsTotal)))
        ) {
          bestSplit = candidate;
        }
      }
    }
  }

  let recommendedStrategy: 'single' | 'split' | 'none' = 'none';
  let recommendedTotal = 0;
  let recommendedGoodsTotal = 0;
  let recommendedTravelCost = 0;
  let recommendedTravelIncluded = false;
  let recommendedTravelLabel = "Travel isn't included";
  let recommendedItemsFound = 0;
  let recommendedStoreLabels: string[] = [];
  let recommendedStores: ShopKey[] = [];
  let recommendedLines: UnifiedStoreLine[] = [];
  let verdictHeadline = 'No matching specials found';
  let verdictSubline = 'Try simpler names like milk, bread, eggs.';

  if (bestSingle && bestSplit && bestSplit.recommended) {
    recommendedStrategy = 'split';
    recommendedTotal = bestSplit.total;
    recommendedGoodsTotal = bestSplit.goodsTotal;
    recommendedTravelCost = bestSplit.travelCost;
    recommendedTravelIncluded = bestSplit.travelIncluded;
    recommendedTravelLabel = bestSplit.travelLabel;
    recommendedItemsFound = bestSplit.matchedCount;
    recommendedStoreLabels = [...bestSplit.labels];
    recommendedStores = [...bestSplit.stores];
    recommendedLines = bestSplit.allItems;

    if (bestSplit.coversMoreItems) {
      verdictHeadline = `Split covers ${bestSplit.matchedCount} of ${needs.length} items`;
      verdictSubline = `${bestSingle.label} alone only has ${bestSingle.matchedCount} of ${needs.length} items.`;
    } else {
      const costName =
        bestSplit.travelBasis === 'delivery'
          ? 'delivery fees'
          : bestSplit.travelBasis === 'fuel'
            ? 'fuel'
            : 'extra-stop cost';
      verdictHeadline = `Split saves ${formatZar(bestSplit.netSaving)} after ${costName}`;
      verdictSubline = `Cheaper than ${bestSingle.label} alone (${formatZar(bestSingle.total)}).`;
    }
  } else if (bestSingle) {
    recommendedStrategy = 'single';
    recommendedTotal = bestSingle.total;
    recommendedGoodsTotal = bestSingle.goodsTotal;
    recommendedTravelCost = bestSingle.travelCost;
    recommendedTravelIncluded = bestSingle.travelIncluded;
    recommendedTravelLabel = bestSingle.travelLabel;
    recommendedItemsFound = bestSingle.matchedCount;
    recommendedStoreLabels = [bestSingle.label];
    recommendedStores = [bestSingle.store];
    recommendedLines = bestSingle.items;

    verdictHeadline = 'One store is best';
    if (bestSplit && bestSplit.rawGoodsSaving > 0) {
      const costName =
        bestSplit.travelBasis === 'delivery'
          ? 'delivery fees'
          : bestSplit.travelBasis === 'fuel'
            ? 'extra fuel'
            : 'extra-stop cost';
      verdictSubline = `Splitting (${bestSplit.labels[0]} + ${bestSplit.labels[1]}) saves ${formatZar(bestSplit.rawGoodsSaving)} on shelf prices, not enough to beat ${formatZar(Math.max(0, bestSplit.extraTravelCost))} ${costName}.`;
    } else if (bestSplit) {
      verdictSubline = `${bestSingle.label} matches or beats splitting across 2 stores.`;
    } else if (dearestSameCoverage && savingVsDearest > 0) {
      verdictSubline = `Saves ${formatZar(savingVsDearest)} vs ${dearestSameCoverage.label}.`;
    } else {
      verdictSubline = bestSingle.hasAllItems
        ? 'All items found at one store.'
        : `${bestSingle.matchedCount} of ${needs.length} items found among current specials.`;
    }
  }

  return {
    mode,
    travelBasis,
    travelBasisLabel,
    hasKnownDistances,
    allMatchedHaveDistances,
    travelIncludedForSingle: bestSingle?.travelIncluded ?? false,
    costPerExtraStore: safeExtraStopCost,
    fuel,
    totalNeeds: needs.length,
    storeRows,
    bestSingle,
    runnerUp,
    dearestSameCoverage,
    savingVsDearest,
    bestSplit,
    recommendedStrategy,
    recommendedTotal,
    recommendedGoodsTotal,
    recommendedTravelCost,
    recommendedTravelIncluded,
    recommendedTravelLabel,
    recommendedItemsFound,
    recommendedStoreLabels,
    recommendedStores,
    recommendedLines,
    verdictHeadline,
    verdictSubline,
    ownedCardSavings,
    unownedCardSavings,
    anyRuleStale: storeRows.some((r) => r.isRuleStale),
  };
}
