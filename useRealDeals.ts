import {useEffect, useState} from 'react';
import {getJhbTodayIso} from '../lib/format';
import {loadHistoryShard, type HistoryShard} from '../lib/priceHistory';
import {rankRealDeals, type RealDeal} from '../lib/realDeals';
import type {CatalogueMeta, IndexedProduct} from '../types/grocery';

/** Verified deals for the Home shelf. Computed once per catalogue load, off the first paint. */
export function useRealDeals(
  catalogue: IndexedProduct[],
  catalogueMeta: CatalogueMeta | null,
  enabled = true
): RealDeal[] {
  const [deals, setDeals] = useState<RealDeal[]>([]);
  const ready = catalogue.length > 200;

  useEffect(() => {
    if (!enabled || !ready) return;
    let cancelled = false;
    const stores = Array.from(new Set(catalogue.map((p) => p.store)));
    const run = async () => {
      const loaded = await Promise.all(stores.map(async (s) => [s, await loadHistoryShard(s)] as const));
      if (cancelled) return;
      const shards: Record<string, HistoryShard | null> = {};
      for (const [s, shard] of loaded) shards[s] = shard;
      const today = getJhbTodayIso();
      const result = rankRealDeals(catalogue, shards, today, {
        isActive: (p) => {
          const until = p.validUntil || catalogueMeta?.shops?.[p.store]?.validUntil || '';
          return !until || until >= today;
        },
      });
      if (!cancelled) setDeals(result);
    };
    const idle = (window as unknown as {requestIdleCallback?: (cb: () => void) => number}).requestIdleCallback;
    const handle = idle ? idle(() => void run()) : window.setTimeout(() => void run(), 300);
    return () => {
      cancelled = true;
      if (!idle) window.clearTimeout(handle);
    };
  }, [catalogue, catalogueMeta, enabled, ready]);

  return deals;
}
