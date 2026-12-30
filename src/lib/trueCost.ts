import {SHOPS} from '../data/categories';
import type {
  IndexedProduct,
  ListNeed,
  LoyaltyCardKey,
  LoyaltyProgramName,
  ShopKey,
} from '../types/grocery';
import {
  DEFAULT_DELIVERY_RULES,
  DEFAULT_FUEL_PREFERENCES,
  isDeliveryRuleStale,
  type FuelPreferences,
  type ShoppingTripMode,
  type StoreDeliveryRule,
} from './deliveryRules';
import {formatZar} from './format';
import {computeProductCostForQty} from './matcher';

export interface LoyaltyCardMeta {
  key: LoyaltyCardKey;
  label: LoyaltyProgramName;
  stores: ShopKey[];
  storeHint: string;
}

export const SUPPORTED_LOYALTY_CARDS: LoyaltyCardMeta[] = [
  {
    key: 'xtra',
    label: 'Xtra Savings',
    stores: ['checkers', 'shoprite'],
    storeHint: 'Checkers & Shoprite',
  },
  {
    key: 'smart_shopper',
    label: 'Smart Shopper',
    stores: ['pnp'],
    storeHint: 'Pick n Pay',
  },
  {
    key: 'wrewards',
    label: 'WRewards',
    stores: ['woolworths'],
    storeHint: 'Woolworths',
  },
  {
    key: 'mcard',
    label: 'Makro mCard',
    stores: ['makro'],
    storeHint: 'Makro',
  },
  {
    key: 'better_rewards',
    label: 'Better Rewards',
    stores: ['dischem'],
    storeHint: 'Dis-Chem',
  },
  {
    key: 'clubcard',
    label: 'ClubCard',
    stores: ['clicks'],
    storeHint: 'Clicks',
  },
];

export interface FreeDeliveryTopUpItem {
  productId: string;
  name: string;
  price: number;
  qty: number;
}

export interface FreeDeliveryHint {
  threshold: number;
  shortfall: number;
  deliveryFeeSaved: number;
  suggestedItems: FreeDeliveryTopUpItem[];
  addedItemsCost: number;
  netSaving: number;
}

export interface TrueCostStoreRow {
  store: ShopKey;
  label: string;
  matchedCount: number;
  totalNeeds: number;
  missingItems: string[];
  itemsTotal: number;
  ownedCardSaving: number;
  deliveryFee: number;
  belowMinOrder: boolean;
  minOrder: number;
  minOrderShortfall: number;
  tripCost: number;
  distanceKm: number | null;
  trueCostTotal: number;
  isRuleStale: boolean;
  lastVerified: string;
  serviceName: string;
  freeThreshold: number | null;
  freeDeliveryHint: FreeDeliveryHint | null;
}

export interface CardWalletEntry {
  card: LoyaltyCardKey;
  label: LoyaltyProgramName;
  storeHint: string;
  stores: ShopKey[];
  owned: boolean;
  potentialSaving: number;
  message: string;
}

export interface TrueCostSplitComparison {
  storesUsed: ShopKey[];
  storeLabels: string[];
  splitGoodsTotal: number;
  splitDeliveryTotal: number;
  splitTripTotal: number;
  extraTripCost: number;
  splitTrueCostTotal: number;
  bestSingleStore: ShopKey | null;
  bestSingleLabel: string | null;
  bestSingleTrueCostTotal: number;
  rawGoodsSaving: number;
  netTrueCostSaving: number;
  splitWinsAfterTravel: boolean;
  summarySentence: string;
}

export interface TrueCostAnalysis {
  mode: ShoppingTripMode;
  rankedRows: TrueCostStoreRow[];
  winner: TrueCostStoreRow | null;
  runnerUp: TrueCostStoreRow | null;
  winnerSentence: string;
  anyRuleStale: boolean;
  splitComparison: TrueCostSplitComparison;
  ownedCardSavings: CardWalletEntry[];
  unownedCardSavings: CardWalletEntry[];
}

export interface TrueCostInput {
  needs: ListNeed[];
  byId: Map<string, IndexedProduct>;
  catalogue?: IndexedProduct[];
  ownedCards: LoyaltyCardKey[];
  mode: ShoppingTripMode;
  deliveryRules?: Record<ShopKey, StoreDeliveryRule>;
  fuel?: FuelPreferences;
  branchDistancesKm?: Partial<Record<ShopKey, number | null>>;
  fallbackExtraStopCost?: number;
  referenceDate?: Date;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function computeRoundTripFuelCost(
  distanceKm: number | null | undefined,
  fuel: FuelPreferences = DEFAULT_FUEL_PREFERENCES
): number {
  if (distanceKm === null || distanceKm === undefined || !Number.isFinite(distanceKm) || distanceKm <= 0) {
    return 0;
  }
  const roundTripKm = distanceKm * 2;
  const litresUsed = (roundTripKm * Math.max(0, fuel.consumptionLPer100km)) / 100;
  return round2(litresUsed * Math.max(0, fuel.pricePerLitre));
}

/**
 * Finds 1 or 2 cheapest valid catalogue items at `store` whose combined price is >= `shortfall`
 * and strictly cheaper than `deliveryFee`, returning a positive net-saving top-up hint or null.
 */
export function findUnlockFreeDeliveryHint(params: {
  store: ShopKey;
  itemsTotal: number;
  rule: StoreDeliveryRule;
  catalogue: IndexedProduct[];
}): FreeDeliveryHint | null {
  const {store, itemsTotal, rule, catalogue} = params;
  if (
    itemsTotal <= 0 ||
    rule.fee <= 0 ||
    rule.freeThreshold === null ||
    rule.freeThreshold <= 0
  ) {
    return null;
  }

  const shortfall = round2(rule.freeThreshold - itemsTotal);
  // Only show hint when basket is within R50 of the threshold (and hasn't reached it yet)
  if (shortfall <= 0 || shortfall > 50) {
    return null;
  }

  // Gather candidate affordable items at this store sorted by shelf price ascending
  const candidates = catalogue
    .filter(
      (p) =>
        p.store === store &&
        Number.isFinite(p.price) &&
        p.price > 0 &&
        p.price < rule.fee
    )
    .sort((a, b) => a.price - b.price || a.name.localeCompare(b.name));

  if (candidates.length === 0) return null;

  let bestOption: {items: FreeDeliveryTopUpItem[]; addedCost: number} | null = null;

  // Option A: Single cheapest item covering >= shortfall
  for (const prod of candidates) {
    if (prod.price + 1e-9 >= shortfall) {
      bestOption = {
        items: [{productId: prod.id, name: prod.name, price: round2(prod.price), qty: 1}],
        addedCost: round2(prod.price),
      };
      break;
    }
  }

  // Option B: Up to 2 units / 2 cheapest items covering >= shortfall (only if cheaper than Option A)
  const cap = Math.min(candidates.length, 40);
  for (let i = 0; i < cap; i++) {
    const first = candidates[i];
    if (first.price >= shortfall) continue; // Already checked single item above
    for (let j = i; j < cap; j++) {
      const second = candidates[j];
      const combined = round2(first.price + second.price);
      if (combined + 1e-9 < shortfall) continue;
      if (combined >= rule.fee) break;
      if (!bestOption || combined < bestOption.addedCost) {
        const items: FreeDeliveryTopUpItem[] =
          first.id === second.id
            ? [{productId: first.id, name: first.name, price: round2(first.price), qty: 2}]
            : [
                {productId: first.id, name: first.name, price: round2(first.price), qty: 1},
                {productId: second.id, name: second.name, price: round2(second.price), qty: 1},
              ];
        bestOption = {items, addedCost: combined};
      }
      break;
    }
  }

  if (!bestOption) return null;

  const netSaving = round2(rule.fee - bestOption.addedCost);
  // Show hint ONLY if the net saving is genuinely positive
  if (netSaving <= 0) return null;

  return {
    threshold: round2(rule.freeThreshold),
    shortfall,
    deliveryFeeSaved: round2(rule.fee),
    suggestedItems: bestOption.items,
    addedItemsCost: bestOption.addedCost,
    netSaving,
  };
}

export function calculateTrueCost(input: TrueCostInput): TrueCostAnalysis {
  const {
    needs,
    byId,
    catalogue = [],
    ownedCards,
    mode,
    deliveryRules = DEFAULT_DELIVERY_RULES,
    fuel = DEFAULT_FUEL_PREFERENCES,
    branchDistancesKm = {},
    fallbackExtraStopCost = 20,
    referenceDate = new Date(),
  } = input;

  const storeLabelMap = new Map(SHOPS.map((s) => [s.key, s.label]));
  const rows: TrueCostStoreRow[] = [];

  for (const shop of SHOPS) {
    const store = shop.key;
    const rule = deliveryRules[store] ?? DEFAULT_DELIVERY_RULES[store];
    const stale = isDeliveryRuleStale(rule, referenceDate);

    let itemsTotal = 0;
    let noCardItemsTotal = 0;
    let matchedCount = 0;
    const missingItems: string[] = [];

    for (const need of needs) {
      const pid = need.picks[store];
      const product = pid ? byId.get(pid) : undefined;
      if (!product) {
        missingItems.push(need.need);
        continue;
      }
      matchedCount += 1;
      itemsTotal += computeProductCostForQty(product, need.qty, ownedCards).cost;
      noCardItemsTotal += computeProductCostForQty(product, need.qty, []).cost;
    }

    itemsTotal = round2(itemsTotal);
    noCardItemsTotal = round2(noCardItemsTotal);
    const ownedCardSaving = round2(Math.max(0, noCardItemsTotal - itemsTotal));

    const isOnlineOnly = Boolean(shop.onlineOnly);
    const freeThreshold = rule.freeThreshold;
    const qualifiesFreeDelivery =
      !isOnlineOnly && freeThreshold !== null && freeThreshold > 0 && itemsTotal >= freeThreshold;
    const deliveryFee =
      !isOnlineOnly && mode === 'delivery' && matchedCount > 0 && !qualifiesFreeDelivery
        ? round2(rule.fee)
        : 0;

    const belowMinOrder =
      !isOnlineOnly &&
      mode === 'delivery' &&
      matchedCount > 0 &&
      rule.minOrder > 0 &&
      itemsTotal < rule.minOrder;
    const minOrderShortfall = belowMinOrder
      ? round2(rule.minOrder - itemsTotal)
      : 0;

    const rawDist = isOnlineOnly ? null : branchDistancesKm[store];
    const distanceKm =
      typeof rawDist === 'number' && Number.isFinite(rawDist) && rawDist >= 0
        ? round2(rawDist)
        : null;

    const tripCost =
      !isOnlineOnly && mode === 'in_person' && matchedCount > 0
        ? computeRoundTripFuelCost(distanceKm, fuel)
        : 0;

    const trueCostTotal = round2(
      itemsTotal + (mode === 'delivery' ? deliveryFee : tripCost)
    );

    const freeDeliveryHint =
      !isOnlineOnly && mode === 'delivery'
        ? findUnlockFreeDeliveryHint({
            store,
            itemsTotal,
            rule,
            catalogue,
          })
        : null;

    rows.push({
      store,
      label: shop.label,
      matchedCount,
      totalNeeds: needs.length,
      missingItems,
      itemsTotal,
      ownedCardSaving,
      deliveryFee,
      belowMinOrder,
      minOrderShortfall,
      minOrder: round2(rule.minOrder),
      tripCost,
      distanceKm,
      trueCostTotal,
      isRuleStale: stale,
      lastVerified: rule.lastVerified,
      serviceName: rule.serviceName,
      freeThreshold,
      freeDeliveryHint,
    });
  }

  // Only rank stores that matched at least 1 item (or keep all sorted gracefully if empty)
  const matchedRows = rows.filter((r) => r.matchedCount > 0);
  const rankedRows = [...matchedRows].sort((a, b) => {
    if (b.matchedCount !== a.matchedCount) return b.matchedCount - a.matchedCount;
    if (a.trueCostTotal !== b.trueCostTotal) return a.trueCostTotal - b.trueCostTotal;
    return a.itemsTotal - b.itemsTotal;
  });

  const winner = rankedRows[0] ?? null;
  const runnerUp = rankedRows[1] ?? null;

  // Card wallet analysis: separate owned vs unowned card savings clearly
  const cardWallet: CardWalletEntry[] = SUPPORTED_LOYALTY_CARDS.map((cardMeta) => {
    const owned = ownedCards.includes(cardMeta.key);
    let potentialSaving = 0;

    for (const need of needs) {
      let bestNeedSaving = 0;
      for (const store of cardMeta.stores) {
        const pid = need.picks[store];
        const product = pid ? byId.get(pid) : undefined;
        if (!product) continue;
        const baseCost = computeProductCostForQty(product, need.qty, []).cost;
        const cardCost = computeProductCostForQty(product, need.qty, [cardMeta.key]).cost;
        const saving = round2(Math.max(0, baseCost - cardCost));
        if (saving > bestNeedSaving) {
          bestNeedSaving = saving;
        }
      }
      potentialSaving += bestNeedSaving;
    }

    potentialSaving = round2(potentialSaving);
    const message =
      potentialSaving > 0
        ? owned
          ? `Saving you ${formatZar(potentialSaving)} on your basket`
          : `You'd save ${formatZar(potentialSaving)} with a ${cardMeta.label} card`
        : owned
        ? 'No extra promo savings on these items'
        : `No unowned ${cardMeta.label} savings on these items`;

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

  // Split basket comparison including extra trip / delivery cost
  const storeSubtotalMap = new Map<ShopKey, number>();
  let splitGoodsTotal = 0;

  for (const need of needs) {
    let bestStore: ShopKey | null = null;
    let bestCost = Infinity;

    for (const shop of SHOPS) {
      const pid = need.picks[shop.key];
      const product = pid ? byId.get(pid) : undefined;
      if (!product) continue;
      const cost = computeProductCostForQty(product, need.qty, ownedCards).cost;
      if (cost < bestCost) {
        bestCost = cost;
        bestStore = shop.key;
      }
    }

    if (bestStore !== null && Number.isFinite(bestCost)) {
      splitGoodsTotal += bestCost;
      storeSubtotalMap.set(
        bestStore,
        round2((storeSubtotalMap.get(bestStore) ?? 0) + bestCost)
      );
    }
  }
  splitGoodsTotal = round2(splitGoodsTotal);

  const storesUsed = Array.from(storeSubtotalMap.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([store]) => store);

  let splitDeliveryTotal = 0;
  let splitTripTotal = 0;
  let extraTripCost = 0;

  if (mode === 'delivery') {
    for (const store of storesUsed) {
      const rule = deliveryRules[store] ?? DEFAULT_DELIVERY_RULES[store];
      const sub = storeSubtotalMap.get(store) ?? 0;
      const free =
        rule.freeThreshold !== null && rule.freeThreshold > 0 && sub >= rule.freeThreshold;
      if (!free) {
        splitDeliveryTotal += rule.fee;
      }
    }
    splitDeliveryTotal = round2(splitDeliveryTotal);
    const baseDelivery = winner?.deliveryFee ?? 0;
    extraTripCost = round2(Math.max(0, splitDeliveryTotal - baseDelivery));
  } else if (storesUsed.length > 0) {
    for (let i = 0; i < storesUsed.length; i++) {
      const s = storesUsed[i];
      const dist = branchDistancesKm[s];
      const legCost =
        dist !== null && dist !== undefined && dist > 0
          ? computeRoundTripFuelCost(dist, fuel)
          : i === 0
          ? 0
          : round2(Math.max(0, fallbackExtraStopCost));
      splitTripTotal += legCost;
    }
    splitTripTotal = round2(splitTripTotal);
    const baseTrip = winner?.tripCost ?? 0;
    extraTripCost = round2(Math.max(0, splitTripTotal - baseTrip));
  }

  const splitTrueCostTotal = round2(
    splitGoodsTotal + (mode === 'delivery' ? splitDeliveryTotal : splitTripTotal)
  );
  const bestSingleTrueCostTotal = winner?.trueCostTotal ?? 0;
  const rawGoodsSaving = winner
    ? round2(Math.max(0, winner.itemsTotal - splitGoodsTotal))
    : 0;
  const netTrueCostSaving = winner
    ? round2(bestSingleTrueCostTotal - splitTrueCostTotal)
    : 0;
  const splitWinsAfterTravel =
    storesUsed.length >= 2 && winner !== null && netTrueCostSaving > 0;

  const storeLabels = storesUsed.map((s) => storeLabelMap.get(s) ?? s);
  let splitSummarySentence = 'Add at least two items from different shops to compare splitting.';
  if (winner && storesUsed.length >= 2) {
    if (splitWinsAfterTravel) {
      splitSummarySentence =
        mode === 'delivery'
          ? `Splitting across ${storeLabels.join(' + ')} still saves ${formatZar(netTrueCostSaving)} after delivery fees.`
          : `Splitting across ${storeLabels.join(' + ')} still saves ${formatZar(netTrueCostSaving)} after ${formatZar(extraTripCost)} extra travel cost.`;
    } else if (rawGoodsSaving > 0) {
      splitSummarySentence =
        mode === 'delivery'
          ? `${winner.label} wins 1-stop: splitting saves ${formatZar(rawGoodsSaving)} on shelf prices, but extra delivery fees leave you ${formatZar(Math.abs(netTrueCostSaving))} worse off.`
          : `${winner.label} wins 1-stop: splitting saves ${formatZar(rawGoodsSaving)} on shelf prices, but ${formatZar(extraTripCost)} extra trip cost outweighs it.`;
    } else {
      splitSummarySentence = `${winner.label} is already cheaper than splitting across multiple stores.`;
    }
  } else if (winner) {
    splitSummarySentence = `One stop at ${winner.label} covers your cheapest prices without extra travel.`;
  }

  let winnerSentence = 'Add items to your list to see the true cost per store.';
  if (winner) {
    const winnerShop = SHOPS.find((s) => s.key === winner.store);
    const modeDetail = winnerShop?.onlineOnly
      ? '(online only, excludes delivery)'
      : mode === 'delivery'
        ? winner.deliveryFee === 0
          ? 'with free delivery unlocked'
          : `including ${formatZar(winner.deliveryFee)} delivery`
        : winner.distanceKm !== null
          ? `including ${formatZar(winner.tripCost)} return fuel (${winner.distanceKm} km)`
          : 'based on shelf total (set area for trip fuel)';

    if (runnerUp && runnerUp.matchedCount === winner.matchedCount) {
      const lead = round2(runnerUp.trueCostTotal - winner.trueCostTotal);
      winnerSentence =
        lead > 0
          ? `${winner.label} wins at ${formatZar(winner.trueCostTotal)} ${modeDetail}, beating ${runnerUp.label} by ${formatZar(lead)}.`
          : `${winner.label} ties for cheapest at ${formatZar(winner.trueCostTotal)} ${modeDetail}.`;
    } else {
      winnerSentence = `${winner.label} wins at ${formatZar(winner.trueCostTotal)} ${modeDetail} (${winner.matchedCount}/${winner.totalNeeds} items matched).`;
    }
  }

  return {
    mode,
    rankedRows,
    winner,
    runnerUp,
    winnerSentence,
    anyRuleStale: rankedRows.some((r) => r.isRuleStale),
    splitComparison: {
      storesUsed,
      storeLabels,
      splitGoodsTotal,
      splitDeliveryTotal,
      splitTripTotal,
      extraTripCost,
      splitTrueCostTotal,
      bestSingleStore: winner?.store ?? null,
      bestSingleLabel: winner?.label ?? null,
      bestSingleTrueCostTotal,
      rawGoodsSaving,
      netTrueCostSaving,
      splitWinsAfterTravel,
      summarySentence: splitSummarySentence,
    },
    ownedCardSavings,
    unownedCardSavings,
  };
}
