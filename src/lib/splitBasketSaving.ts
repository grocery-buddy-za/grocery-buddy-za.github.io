import type {ShopKey} from '../types/grocery';

export interface SplitBasketItemInput {
  id: string;
  /** Effective line total per store for this item (only stores that stock it). */
  pricesByStore: Partial<Record<ShopKey, number>>;
}

export interface SplitBasketShopTotal {
  store: ShopKey;
  label: string;
  total: number;
  matchedCount: number;
  totalNeeds: number;
}

export interface SplitBasketSavingResult {
  cheapestShop: SplitBasketShopTotal | null;
  dearestTotal: number;
  savingVsDearest: number;
  hasMissingAnywhere: boolean;
  mixTotal: number;
  splitSaving: number;
  secondStore: ShopKey | null;
  secondStoreLabel: string | null;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Computes the single-shop winner and the pure split-basket saving:
 *   splitSaving = cheapestSingleShopTotal - sum(cheapest available price per item across shops)
 *
 * Returns splitSaving = 0 when:
 * - there is only 1 shop,
 * - any item has no price at any shop (`hasMissingAnywhere === true`),
 * - or splitting does not beat the cheapest single-shop total.
 */
export function computeSplitBasketSaving(
  items: SplitBasketItemInput[],
  shopTotals: SplitBasketShopTotal[]
): SplitBasketSavingResult {
  const validShops = shopTotals.filter(
    (s) => Number.isFinite(s.total) && s.matchedCount > 0
  );

  if (validShops.length === 0) {
    return {
      cheapestShop: null,
      dearestTotal: 0,
      savingVsDearest: 0,
      hasMissingAnywhere: items.length > 0,
      mixTotal: 0,
      splitSaving: 0,
      secondStore: null,
      secondStoreLabel: null,
    };
  }

  // Prefer shops that carry all items when picking the cheapest single shop;
  // fall back to highest matchedCount, then lowest total.
  const sortedShops = [...validShops].sort((a, b) => {
    if (b.matchedCount !== a.matchedCount) return b.matchedCount - a.matchedCount;
    return a.total - b.total;
  });

  const cheapestShop = sortedShops[0];
  const dearestTotal =
    validShops.length >= 2
      ? Math.max(...validShops.map((s) => s.total))
      : cheapestShop.total;
  const savingVsDearest =
    validShops.length >= 2
      ? round2(Math.max(0, dearestTotal - cheapestShop.total))
      : 0;

  let hasMissingAnywhere = false;
  let mixTotal = 0;
  const savingByOtherStore = new Map<ShopKey, number>();

  for (const item of items) {
    const entries = Object.entries(item.pricesByStore).filter(
      ([, price]) => typeof price === 'number' && Number.isFinite(price) && price > 0
    ) as Array<[ShopKey, number]>;

    if (entries.length === 0) {
      hasMissingAnywhere = true;
      continue;
    }

    entries.sort((a, b) => a[1] - b[1]);
    const [bestStore, bestPrice] = entries[0];
    mixTotal += bestPrice;

    if (bestStore !== cheapestShop.store) {
      const basePrice = item.pricesByStore[cheapestShop.store];
      if (typeof basePrice === 'number' && Number.isFinite(basePrice) && basePrice > bestPrice) {
        savingByOtherStore.set(
          bestStore,
          (savingByOtherStore.get(bestStore) || 0) + (basePrice - bestPrice)
        );
      }
    }
  }

  mixTotal = round2(mixTotal);

  if (validShops.length < 2 || hasMissingAnywhere || items.length === 0) {
    return {
      cheapestShop,
      dearestTotal: round2(dearestTotal),
      savingVsDearest,
      hasMissingAnywhere,
      mixTotal,
      splitSaving: 0,
      secondStore: null,
      secondStoreLabel: null,
    };
  }

  const rawSaving = round2(cheapestShop.total - mixTotal);
  if (rawSaving <= 0) {
    return {
      cheapestShop,
      dearestTotal: round2(dearestTotal),
      savingVsDearest,
      hasMissingAnywhere: false,
      mixTotal,
      splitSaving: 0,
      secondStore: null,
      secondStoreLabel: null,
    };
  }

  let secondStore: ShopKey | null = null;
  let bestOtherContribution = -1;
  for (const [store, contribution] of savingByOtherStore.entries()) {
    if (contribution > bestOtherContribution) {
      bestOtherContribution = contribution;
      secondStore = store;
    }
  }

  const secondStoreLabel = secondStore
    ? validShops.find((s) => s.store === secondStore)?.label ?? secondStore
    : null;

  return {
    cheapestShop,
    dearestTotal: round2(dearestTotal),
    savingVsDearest,
    hasMissingAnywhere: false,
    mixTotal,
    splitSaving: rawSaving,
    secondStore,
    secondStoreLabel,
  };
}
