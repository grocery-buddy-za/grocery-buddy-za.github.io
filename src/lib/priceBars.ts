import {isSpecialCurrent} from './format';
import {getSingleUnitPrice, type SingleItemStoreResult} from './matcher';
import type {
  CatalogueMeta,
  IndexedProduct,
  LoyaltyCardKey,
  ShopKey,
  SpendLogEntry,
} from '../types/grocery';

export interface StorePriceBarRow {
  store: ShopKey;
  label: string;
  price: number;
  barPct: number;
  isCheapest: boolean;
  product: IndexedProduct;
}

export interface StorePriceBarsSummary {
  rows: StorePriceBarRow[];
  cheapestPrice: number;
  dearestPrice: number;
  saveVsDearest: number;
  savingsPct: number;
}

export interface WeeklyHighlightDeal {
  product: IndexedProduct;
  effectivePrice: number;
  savingAmount: number;
}

export interface MonthlySavingsSummary {
  savedThisMonth: number;
  goalAmount: number;
  remainingToGoal: number;
  progressPct: number;
  hasLoggedEntries: boolean;
}

export function computeStorePriceBars(
  perStore: SingleItemStoreResult[],
  ownedCards: LoyaltyCardKey[]
): StorePriceBarsSummary {
  const matched = perStore
    .filter((row): row is SingleItemStoreResult & {best: IndexedProduct} =>
      Boolean(row.best)
    )
    .map((row) => ({
      store: row.store,
      label: row.label,
      product: row.best,
      price: getSingleUnitPrice(row.best, ownedCards),
    }))
    .sort((a, b) => a.price - b.price);

  if (matched.length === 0) {
    return {
      rows: [],
      cheapestPrice: 0,
      dearestPrice: 0,
      saveVsDearest: 0,
      savingsPct: 0,
    };
  }

  const cheapestPrice = matched[0].price;
  const dearestPrice = matched[matched.length - 1].price;
  const saveVsDearest = Math.max(0, Number((dearestPrice - cheapestPrice).toFixed(2)));
  const savingsPct =
    dearestPrice > 0 && saveVsDearest > 0
      ? Math.round((saveVsDearest / dearestPrice) * 100)
      : 0;

  const rows: StorePriceBarRow[] = matched.map((entry, idx) => {
    const ratio = dearestPrice > 0 ? entry.price / dearestPrice : 1;
    const barPct = Math.max(22, Math.min(100, Math.round(ratio * 100)));
    return {
      store: entry.store,
      label: entry.label,
      price: entry.price,
      barPct,
      isCheapest: idx === 0 || entry.price <= cheapestPrice + 0.001,
      product: entry.product,
    };
  });

  return {
    rows,
    cheapestPrice,
    dearestPrice,
    saveVsDearest,
    savingsPct,
  };
}

const FOOD_DRINK_CATEGORIES = new Set([
  'produce',
  'pantry',
  'snacks',
  'meat',
  'deli',
  'bakery',
  'dairy',
  'frozen',
  'drinks',
  'hot',
]);

const NON_GROCERY_DEAL_NOISE_RE =
  /\b(?:fisher-price|lego|barbie|hot tub|scuba|robotic pool|tissot|watch|perfume|eau de|serum|spf|sunscreen|cleanser|moisturizer|moisturizing|activator|dermatological|vitamin|toothbrush|curling|shampoo|conditioner|lotion|deodorant|makeup|mascara|lipstick|rose water|for men|sausage tree|mondia|mulondo|sweetroot|wine|brandy|whisky|whiskey|vodka|gin|rum|tequila|beer|cider|lager|champagne|prosecco|liqueur)\b/i;

export function pickTopWeeklyDeals(
  catalogue: IndexedProduct[],
  ownedCards: LoyaltyCardKey[],
  catalogueMeta: CatalogueMeta | null,
  limit = 8,
  todayOverride?: string
): WeeklyHighlightDeal[] {
  const foodDeals: WeeklyHighlightDeal[] = [];
  const householdDeals: WeeklyHighlightDeal[] = [];
  const fallbackDeals: WeeklyHighlightDeal[] = [];
  const seenKeys = new Set<string>();

  for (const prod of catalogue) {
    if (!isSpecialCurrent(prod, catalogueMeta?.shops[prod.store], todayOverride)) {
      continue;
    }

    const effPrice = getSingleUnitPrice(prod, ownedCards);
    if (effPrice <= 0) continue;

    const regularPrice = prod.combo?.regularPrice;
    const comboSaving =
      regularPrice && regularPrice > effPrice && regularPrice <= effPrice * 2.5
        ? regularPrice - effPrice
        : 0;
    const cardSaving =
      prod.card && prod.cardPrice < prod.price && ownedCards.includes(prod.card)
        ? prod.price - prod.cardPrice
        : 0;
    const multiSaving =
      prod.multiBuy &&
      prod.multiBuy.qty > 1 &&
      prod.multiBuy.singlePrice * prod.multiBuy.qty > prod.multiBuy.bundlePrice
        ? (prod.multiBuy.singlePrice * prod.multiBuy.qty - prod.multiBuy.bundlePrice) /
          prod.multiBuy.qty
        : 0;
    const directComboSaving =
      prod.combo?.saving && prod.combo.saving <= effPrice * 1.4
        ? prod.combo.saving
        : 0;

    const savingAmount = Number(
      Math.max(comboSaving, cardSaving, multiSaving, directComboSaving).toFixed(2)
    );
    if (savingAmount < 2 || savingAmount >= effPrice * 0.98) continue;

    const dedupeKey = `${prod.store}:${prod.normalizedKey}`;
    if (seenKeys.has(dedupeKey)) continue;
    seenKeys.add(dedupeKey);

    const deal: WeeklyHighlightDeal = {
      product: prod,
      effectivePrice: effPrice,
      savingAmount,
    };

    if (NON_GROCERY_DEAL_NOISE_RE.test(prod.name)) {
      fallbackDeals.push(deal);
    } else if (FOOD_DRINK_CATEGORIES.has(prod.category) && effPrice <= 450) {
      foodDeals.push(deal);
    } else if (prod.category === 'household' && effPrice <= 450) {
      householdDeals.push(deal);
    } else {
      fallbackDeals.push(deal);
    }
  }

  const bySavingDesc = (a: WeeklyHighlightDeal, b: WeeklyHighlightDeal) => {
    if (b.savingAmount !== a.savingAmount) {
      return b.savingAmount - a.savingAmount;
    }
    return a.effectivePrice - b.effectivePrice;
  };

  foodDeals.sort(bySavingDesc);
  householdDeals.sort(bySavingDesc);
  fallbackDeals.sort(bySavingDesc);

  // Interleave stores (max 2 per store initially) so users see variety across SA retailers
  const combined = [...foodDeals, ...householdDeals, ...fallbackDeals];
  const diversified: WeeklyHighlightDeal[] = [];
  const storeCounts = new Map<ShopKey, number>();

  for (const deal of combined) {
    const count = storeCounts.get(deal.product.store) || 0;
    if (count < 2) {
      diversified.push(deal);
      storeCounts.set(deal.product.store, count + 1);
    }
    if (diversified.length >= limit) break;
  }

  if (diversified.length < limit) {
    const pickedIds = new Set(diversified.map((d) => d.product.id));
    for (const deal of combined) {
      if (pickedIds.has(deal.product.id)) continue;
      diversified.push(deal);
      if (diversified.length >= limit) break;
    }
  }

  return diversified.slice(0, Math.max(1, limit));
}

export function computeMonthlySavingsSummary(
  spendingHistory: SpendLogEntry[],
  monthKey: string,
  goalAmount = 500,
  extraSavedAmount = 0
): MonthlySavingsSummary {
  const safeGoal = Math.max(50, goalAmount);
  const monthlyEntries = spendingHistory.filter((entry) => entry.monthKey === monthKey);
  const extraSaved = Number.isFinite(extraSavedAmount) ? Math.max(0, extraSavedAmount) : 0;
  const savedThisMonth = Number(
    (
      monthlyEntries.reduce((sum, entry) => sum + Math.max(0, entry.estimatedSaved || 0), 0) +
      extraSaved
    ).toFixed(2)
  );
  const remainingToGoal = Number(Math.max(0, safeGoal - savedThisMonth).toFixed(2));
  const progressPct = Math.min(100, Math.max(0, Math.round((savedThisMonth / safeGoal) * 100)));

  return {
    savedThisMonth,
    goalAmount: safeGoal,
    remainingToGoal,
    progressPct,
    hasLoggedEntries: monthlyEntries.length > 0 || extraSaved > 0,
  };
}
