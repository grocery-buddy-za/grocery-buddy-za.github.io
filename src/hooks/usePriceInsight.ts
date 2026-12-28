import {useEffect, useMemo, useState} from 'react';
import {getJhbTodayIso} from '../lib/format';
import {
  analysePriceHistory,
  historyKey,
  loadHistoryShard,
  seriesToPoints,
  type HistoryShard,
  type PriceInsight,
} from '../lib/priceHistory';
import type {IndexedProduct} from '../types/grocery';

/**
 * Real, tracked price history for one product (null while loading or when we have no record).
 * Shards are fetched once per store and cached for the session.
 */
export function usePriceInsight(product: IndexedProduct | null | undefined): PriceInsight | null {
  const store = product?.store;
  const [shard, setShard] = useState<HistoryShard | null>(null);

  useEffect(() => {
    let cancelled = false;
    setShard(null);
    if (!store) return;
    void loadHistoryShard(store).then((s) => {
      if (!cancelled) setShard(s);
    });
    return () => {
      cancelled = true;
    };
  }, [store]);

  const name = product?.name;
  const price = product?.price;
  return useMemo(() => {
    if (!shard || !name || typeof price !== 'number') return null;
    const points = seriesToPoints(shard, historyKey(name));
    if (points.length === 0) return null;
    return analysePriceHistory(points, price, getJhbTodayIso());
  }, [shard, name, price]);
}
