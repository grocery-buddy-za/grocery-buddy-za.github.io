import {
  analysePriceHistory,
  historyKey,
  seriesToPoints,
  type HistoryShard,
  type PriceInsight,
} from './priceHistory';
import type {IndexedProduct} from '../types/grocery';

export interface RealDeal {
  product: IndexedProduct;
  insight: PriceInsight;
  /** Rands saved against the usual price. */
  saving: number;
  score: number;
}

export interface RankRealDealsOptions {
  limit?: number;
  /** Max deals from one store, so the shelf isn't a single retailer. */
  perStoreCap?: number;
  /** Ignore trivial savings: need at least this many Rands off the usual price... */
  minSavingZar?: number;
  /** ...or at least this fraction off (whichever is met). */
  minSavingFraction?: number;
  /** The shelf makes a bigger claim than a card note, so it needs a longer track record. */
  minTrackedDays?: number;
  isActive?: (product: IndexedProduct) => boolean;
}

/**
 * Specials whose price is genuinely good against the history we have tracked
 * (lowest tracked price, or clearly under the usual price). Never invents history:
 * products without a tracked price change are simply not eligible.
 */
export function rankRealDeals(
  products: readonly IndexedProduct[],
  shards: Record<string, HistoryShard | null | undefined>,
  todayIso: string,
  opts: RankRealDealsOptions = {}
): RealDeal[] {
  const limit = opts.limit ?? 12;
  const perStoreCap = opts.perStoreCap ?? 3;
  const minSavingZar = opts.minSavingZar ?? 5;
  const minSavingFraction = opts.minSavingFraction ?? 0.15;
  const minTrackedDays = opts.minTrackedDays ?? 14;

  const candidates: RealDeal[] = [];
  for (const product of products) {
    const shard = shards[product.store];
    if (!shard || !(product.price > 0)) continue;
    if (opts.isActive && !opts.isActive(product)) continue;
    const key = historyKey(product.name);
    if (!shard.series[key]) continue;
    const points = seriesToPoints(shard, key);
    if (points.length < 2) continue;
    const insight = analysePriceHistory(points, product.price, todayIso);
    if (insight.verdict !== 'lowest' && insight.verdict !== 'good') continue;
    if (insight.trackedDays < minTrackedDays) continue;
    // Cross-check with the store's own "was" price: if our "usual price" is well above what the store itself
    // calls the regular price, the old record is probably a pack/bundle price, so don't call it a deal.
    const was = product.wasPrice ?? 0;
    if (was > 0 && insight.typical > was * 1.1) continue;
    const saving = insight.typical - product.price;
    if (saving < minSavingZar && insight.savingVsTypical < minSavingFraction) continue;
    const score = insight.savingVsTypical * 100 + (insight.verdict === 'lowest' ? 5 : 0);
    candidates.push({product, insight, saving, score});
  }

  candidates.sort((a, b) => b.score - a.score || b.saving - a.saving);

  const perStore = new Map<string, number>();
  const seenNames = new Set<string>();
  const out: RealDeal[] = [];
  for (const c of candidates) {
    const n = perStore.get(c.product.store) ?? 0;
    const nameKey = `${c.product.store}|${historyKey(c.product.name)}`;
    if (n >= perStoreCap || seenNames.has(nameKey)) continue;
    seenNames.add(nameKey);
    perStore.set(c.product.store, n + 1);
    out.push(c);
    if (out.length >= limit) break;
  }
  return out;
}
