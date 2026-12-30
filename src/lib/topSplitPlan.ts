import {SHOPS} from '../data/categories';
import {
  DEFAULT_DELIVERY_RULES,
  type FuelPreferences,
  type ShoppingTripMode,
  type StoreDeliveryRule,
} from './deliveryRules';
import {formatZar, getShopInfo} from './format';
import {
  computeProductCostForQty,
  evaluateNeedOffer,
  getNeedComparisonAnchor,
  type NeedComparisonAnchor,
} from './matcher';
import {computeRoundTripFuelCost} from './trueCost';
import {buildShareFooterLine} from './shareLinks';
import type {IndexedProduct, ListNeed, LoyaltyCardKey, ShopKey} from '../types/grocery';

export interface SplitPlanItem {
  needId: string;
  productId: string;
  name: string;
  qty: number;
  lineTotal: number;
}

export interface SingleStorePlan {
  store: ShopKey;
  label: string;
  goodsTotal: number;
  tripOrDeliveryCost: number;
  trueCostTotal: number;
  matchedCount: number;
  totalNeeds: number;
  needsChoiceCount?: number;
  items: SplitPlanItem[];
}

export interface TwoStoreSplitPlan {
  stores: [ShopKey, ShopKey];
  labels: [string, string];
  goodsTotal: number;
  tripOrDeliveryCost: number;
  trueCostTotal: number;
  netSaving: number;
  rawGoodsSaving: number;
  itemsByStore: Record<ShopKey, SplitPlanItem[]>;
  subtotalsByStore: Record<ShopKey, number>;
}

export interface TopSplitComparison {
  mode: ShoppingTripMode;
  cheapestSingle: SingleStorePlan | null;
  bestTwoStoreSplit: TwoStoreSplitPlan | null;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function deliveryFeeForSubtotal(
  store: ShopKey,
  subtotal: number,
  deliveryRules: Partial<Record<ShopKey, StoreDeliveryRule>>
): number {
  const rule = deliveryRules[store] ?? DEFAULT_DELIVERY_RULES[store];
  if (
    rule.freeThreshold !== null &&
    rule.freeThreshold > 0 &&
    subtotal >= rule.freeThreshold
  ) {
    return 0;
  }
  return round2(Math.max(0, rule.fee));
}

function tripCostForStores(
  stores: ShopKey[],
  branchDistancesKm: Partial<Record<ShopKey, number | null>>,
  fuel: FuelPreferences,
  fallbackExtraStopCost: number
): number {
  let total = 0;
  for (let i = 0; i < stores.length; i++) {
    const store = stores[i];
    const dist = branchDistancesKm[store];
    if (typeof dist === 'number' && Number.isFinite(dist) && dist > 0) {
      total += computeRoundTripFuelCost(dist, fuel);
    } else if (i > 0) {
      total += Math.max(0, fallbackExtraStopCost);
    }
  }
  return round2(total);
}

/**
 * Evaluates the cheapest single store against every valid 2-store combination
 * using the shopper's delivery rules or round-trip fuel cost.
 */
export function computeTopSplitPlan(input: {
  needs: ListNeed[];
  byId: Map<string, IndexedProduct>;
  ownedCards: LoyaltyCardKey[];
  mode: ShoppingTripMode;
  deliveryRules?: Partial<Record<ShopKey, StoreDeliveryRule>>;
  fuel: FuelPreferences;
  branchDistancesKm?: Partial<Record<ShopKey, number | null>>;
  fallbackExtraStopCost?: number;
}): TopSplitComparison {
  const {
    needs,
    byId,
    ownedCards,
    mode,
    deliveryRules = DEFAULT_DELIVERY_RULES,
    fuel,
    branchDistancesKm = {},
    fallbackExtraStopCost = 20,
  } = input;

  if (needs.length === 0) {
    return {mode, cheapestSingle: null, bestTwoStoreSplit: null};
  }

  const anchorByNeed = new Map<string, NeedComparisonAnchor | null>();
  for (const need of needs) {
    anchorByNeed.set(need.id, getNeedComparisonAnchor(need, byId));
  }

  const singlePlans: SingleStorePlan[] = [];

  for (const shop of SHOPS) {
    let goodsTotal = 0;
    let matchedCount = 0;
    let needsChoiceCount = 0;
    const items: SplitPlanItem[] = [];

    for (const need of needs) {
      const pid = need.picks[shop.key];
      const prod = pid ? byId.get(pid) : undefined;
      if (!prod) continue;
      const evalOffer = evaluateNeedOffer(need, prod, anchorByNeed.get(need.id) ?? null);
      if (!evalOffer.comparable) {
        needsChoiceCount += 1;
        continue;
      }
      const lineTotal = round2(
        computeProductCostForQty(prod, evalOffer.packsNeeded, ownedCards).cost
      );
      goodsTotal += lineTotal;
      matchedCount += 1;
      items.push({
        needId: need.id,
        productId: prod.id,
        name: prod.name,
        qty: evalOffer.packsNeeded,
        lineTotal,
      });
    }

    if (matchedCount === 0) continue;
    goodsTotal = round2(goodsTotal);
    const tripOrDeliveryCost =
      mode === 'delivery'
        ? deliveryFeeForSubtotal(shop.key, goodsTotal, deliveryRules)
        : tripCostForStores([shop.key], branchDistancesKm, fuel, fallbackExtraStopCost);

    singlePlans.push({
      store: shop.key,
      label: getShopInfo(shop.key).label,
      goodsTotal,
      tripOrDeliveryCost,
      trueCostTotal: round2(goodsTotal + tripOrDeliveryCost),
      matchedCount,
      totalNeeds: needs.length,
      needsChoiceCount,
      items,
    });
  }

  if (singlePlans.length === 0) {
    return {mode, cheapestSingle: null, bestTwoStoreSplit: null};
  }

  // Prefer stores matching the most items, then lowest true cost (goods + delivery/fuel).
  singlePlans.sort(
    (a, b) =>
      b.matchedCount - a.matchedCount ||
      a.trueCostTotal - b.trueCostTotal ||
      a.goodsTotal - b.goodsTotal
  );
  const cheapestSingle = singlePlans[0];

  let bestTwoStoreSplit: TwoStoreSplitPlan | null = null;
  const candidateStores = singlePlans.map((p) => p.store);

  for (let i = 0; i < candidateStores.length; i++) {
    for (let j = i + 1; j < candidateStores.length; j++) {
      const sA = candidateStores[i];
      const sB = candidateStores[j];

      const itemsByStore: Record<ShopKey, SplitPlanItem[]> = {} as Record<
        ShopKey,
        SplitPlanItem[]
      >;
      const subtotalsByStore: Record<ShopKey, number> = {} as Record<
        ShopKey,
        number
      >;
      itemsByStore[sA] = [];
      itemsByStore[sB] = [];
      subtotalsByStore[sA] = 0;
      subtotalsByStore[sB] = 0;

      let matchedCount = 0;
      let goodsTotal = 0;

      for (const need of needs) {
        const anchor = anchorByNeed.get(need.id) ?? null;
        const pidA = need.picks[sA];
        const pidB = need.picks[sB];
        const rawA = pidA ? byId.get(pidA) : undefined;
        const rawB = pidB ? byId.get(pidB) : undefined;
        const evalA = rawA ? evaluateNeedOffer(need, rawA, anchor) : null;
        const evalB = rawB ? evaluateNeedOffer(need, rawB, anchor) : null;
        const prodA = rawA && evalA?.comparable ? rawA : undefined;
        const prodB = rawB && evalB?.comparable ? rawB : undefined;
        if (!prodA && !prodB) continue;

        const packsA = prodA ? evalA!.packsNeeded : 0;
        const packsB = prodB ? evalB!.packsNeeded : 0;
        const costA = prodA
          ? round2(computeProductCostForQty(prodA, packsA, ownedCards).cost)
          : Infinity;
        const costB = prodB
          ? round2(computeProductCostForQty(prodB, packsB, ownedCards).cost)
          : Infinity;

        const useA = costA <= costB;
        const chosenStore = useA ? sA : sB;
        const chosenProd = (useA ? prodA : prodB) as IndexedProduct;
        const chosenCost = useA ? costA : costB;
        const chosenQty = useA ? packsA : packsB;

        matchedCount += 1;
        goodsTotal += chosenCost;
        subtotalsByStore[chosenStore] = round2(
          subtotalsByStore[chosenStore] + chosenCost
        );
        itemsByStore[chosenStore].push({
          needId: need.id,
          productId: chosenProd.id,
          name: chosenProd.name,
          qty: chosenQty,
          lineTotal: chosenCost,
        });
      }

      // Must actually use both stores and cover at least as many items as the cheapest single store.
      if (
        matchedCount < cheapestSingle.matchedCount ||
        itemsByStore[sA].length === 0 ||
        itemsByStore[sB].length === 0
      ) {
        continue;
      }

      goodsTotal = round2(goodsTotal);
      const tripOrDeliveryCost =
        mode === 'delivery'
          ? round2(
              deliveryFeeForSubtotal(sA, subtotalsByStore[sA], deliveryRules) +
                deliveryFeeForSubtotal(sB, subtotalsByStore[sB], deliveryRules)
            )
          : tripCostForStores([sA, sB], branchDistancesKm, fuel, fallbackExtraStopCost);

      const trueCostTotal = round2(goodsTotal + tripOrDeliveryCost);
      const netSaving = round2(cheapestSingle.trueCostTotal - trueCostTotal);
      const rawGoodsSaving = round2(cheapestSingle.goodsTotal - goodsTotal);

      if (
        !bestTwoStoreSplit ||
        trueCostTotal < bestTwoStoreSplit.trueCostTotal ||
        (trueCostTotal === bestTwoStoreSplit.trueCostTotal &&
          goodsTotal < bestTwoStoreSplit.goodsTotal)
      ) {
        bestTwoStoreSplit = {
          stores: [sA, sB],
          labels: [getShopInfo(sA).label, getShopInfo(sB).label],
          goodsTotal,
          tripOrDeliveryCost,
          trueCostTotal,
          netSaving,
          rawGoodsSaving,
          itemsByStore,
          subtotalsByStore,
        };
      }
    }
  }

  return {
    mode,
    cheapestSingle,
    bestTwoStoreSplit,
  };
}

export function buildTopSplitWhatsAppText(
  plan: TopSplitComparison,
  listName: string
): string {
  const modeLabel = plan.mode === 'delivery' ? 'delivery' : 'fuel';
  const lines: string[] = [`Grocery Buddy ZA — ${listName}`];

  if (plan.cheapestSingle) {
    lines.push(
      `Cheapest single store: ${plan.cheapestSingle.label}, ${formatZar(plan.cheapestSingle.trueCostTotal)}`
    );
  }

  if (plan.bestTwoStoreSplit) {
    const split = plan.bestTwoStoreSplit;
    const savingText =
      split.netSaving > 0
        ? `saves ${formatZar(split.netSaving)} after ${modeLabel}`
        : split.netSaving === 0
          ? `same total after ${modeLabel}`
          : `${formatZar(Math.abs(split.netSaving))} more after ${modeLabel}`;
    lines.push(
      `Best split across 2 stores (${split.labels[0]} + ${split.labels[1]}): ${formatZar(split.trueCostTotal)} (${savingText})`
    );
    lines.push('');
    for (const store of split.stores) {
      const storeItems = split.itemsByStore[store] || [];
      lines.push(
        `*${getShopInfo(store).label}* (${formatZar(split.subtotalsByStore[store] ?? 0)}):`
      );
      for (const item of storeItems) {
        lines.push(`- ${item.qty}x ${item.name} (${formatZar(item.lineTotal)})`);
      }
      lines.push('');
    }
  } else if (plan.cheapestSingle) {
    lines.push('');
    lines.push(`*${plan.cheapestSingle.label}*:`);
    for (const item of plan.cheapestSingle.items) {
      lines.push(`- ${item.qty}x ${item.name} (${formatZar(item.lineTotal)})`);
    }
  }

  return `${lines.join('\n').trim()}\n\n${buildShareFooterLine('list')}`;
}
