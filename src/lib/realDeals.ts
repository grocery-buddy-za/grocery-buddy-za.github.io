import type {IndexedProduct, ShopKey} from '../types/grocery';
import {isSpecialCurrent} from './format';
import {
  analysePriceHistory,
  historyKey,
  seriesToPoints,
  type HistoryShard,
  type PriceInsight,
} from './priceHistory';

export interface RealDeal {
  product: IndexedProduct;
  insight: PriceInsight;
  saving: number;
  score: number;
}

export interface RankRealDealsOptions {
  maxPerStore?: number;
  maxTotal?: number;
  minTrackedDays?: number;
  minSavingZar?: number;
  minSavingPct?: number;
  /** Optional store-level validUntil dates (YYYY-MM-DD) used when a product omits its own validUntil. */
  storeValidUntil?: Partial<Record<ShopKey, string>>;
}

export function rankRealDeals(
  products: IndexedProduct[],
  shardsByStore: Partial<Record<ShopKey, HistoryShard | null>>,
  todayIso: string,
  opts: RankRealDealsOptions = {}
): RealDeal[] {
  const maxPerStore = opts.maxPerStore ?? 3;
  const maxTotal = opts.maxTotal ?? 12;
  const minTrackedDays = opts.minTrackedDays ?? 14;
  const minSavingZar = opts.minSavingZar ?? 5;
  const minSavingPct = opts.minSavingPct ?? 0.15;

  const candidates: RealDeal[] = [];
  const seenIds = new Set<string>();

  for (const product of products) {
    if (!product || seenIds.has(product.id)) continue;
    const shard = shardsByStore[product.store];
    if (!shard) continue;

    // Must be active under the shared SA date rule (item validUntil first, then shop validUntil)
    const fallbackValidUntil = opts.storeValidUntil?.[product.store];
    const shopMeta = fallbackValidUntil
      ? {validFrom: '', validUntil: fallbackValidUntil, itemCount: 0}
      : undefined;
    if (!isSpecialCurrent(product, shopMeta, todayIso)) continue;

    const key = historyKey(product.name);
    const points = seriesToPoints(shard, key);
    if (points.length === 0) continue;

    const insight = analysePriceHistory(points, product.price, todayIso);
    if (insight.verdict !== 'lowest' && insight.verdict !== 'good') continue;
    if (insight.trackedDays < minTrackedDays) continue;

    // Guard against inflated typical prices relative to the retailer's own wasPrice
    if (product.wasPrice && product.wasPrice > 0 && insight.typical > product.wasPrice * 1.1) {
      continue;
    }

    const saving = insight.typical - product.price;
    if (saving < minSavingZar && insight.savingVsTypical < minSavingPct) continue;

    const score = insight.savingVsTypical * 100 + (insight.verdict === 'lowest' ? 5 : 0);
    seenIds.add(product.id);
    candidates.push({product, insight, saving, score});
  }

  candidates.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (b.saving !== a.saving) return b.saving - a.saving;
    return a.product.name.localeCompare(b.product.name);
  });

  const storeCounts = new Map<ShopKey, number>();
  const picked: RealDeal[] = [];
  for (const deal of candidates) {
    if (picked.length >= maxTotal) break;
    const store = deal.product.store;
    const count = storeCounts.get(store) ?? 0;
    if (count >= maxPerStore) continue;
    storeCounts.set(store, count + 1);
    picked.push(deal);
  }

  return picked;
}
