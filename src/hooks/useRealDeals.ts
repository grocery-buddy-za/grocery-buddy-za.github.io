import {useEffect, useMemo, useState} from 'react';
import {SHOPS} from '../data/categories';
import {useJhbTodayIso} from './useJhbTodayIso';
import {loadHistoryShard, type HistoryShard} from '../lib/priceHistory';
import {rankRealDeals, type RealDeal} from '../lib/realDeals';
import type {CatalogueMeta, IndexedProduct, ShopKey} from '../types/grocery';

const STORE_KEYS: ShopKey[] = SHOPS.map((shop) => shop.key);

/**
 * Loads tracked price-history shards lazily during idle time once the full catalogue is loaded,
 * and returns the top verified deals across all stores.
 */
export function useRealDeals(
  catalogue: IndexedProduct[],
  catalogueMeta?: CatalogueMeta | null,
  enabled = false
): RealDeal[] {
  const todayIso = useJhbTodayIso();
  const [shardsByStore, setShardsByStore] = useState<Partial<Record<ShopKey, HistoryShard | null>> | null>(null);
  const readyToLoad = enabled && catalogue.length > 200;

  useEffect(() => {
    if (!readyToLoad) return;
    let cancelled = false;
    let idleId: number | null = null;
    let timeoutId: ReturnType<typeof setTimeout> | null = null;

    const loadAllShards = () => {
      void Promise.all(
        STORE_KEYS.map(async (store) => [store, await loadHistoryShard(store)] as const)
      ).then((entries) => {
        if (cancelled) return;
        const map: Partial<Record<ShopKey, HistoryShard | null>> = {};
        for (const [store, shard] of entries) {
          map[store] = shard;
        }
        setShardsByStore(map);
      });
    };

    const win = typeof window !== 'undefined' ? window : undefined;
    if (win && typeof win.requestIdleCallback === 'function') {
      idleId = win.requestIdleCallback(loadAllShards, {timeout: 2000});
    } else {
      timeoutId = setTimeout(loadAllShards, 150);
    }

    return () => {
      cancelled = true;
      if (idleId !== null && win && typeof win.cancelIdleCallback === 'function') {
        win.cancelIdleCallback(idleId);
      }
      if (timeoutId !== null) {
        clearTimeout(timeoutId);
      }
    };
  }, [readyToLoad]);

  return useMemo(() => {
    if (!readyToLoad || !shardsByStore) return [];
    const storeValidUntil: Partial<Record<ShopKey, string>> = {};
    if (catalogueMeta?.shops) {
      for (const store of STORE_KEYS) {
        const expiry = catalogueMeta.shops[store]?.validUntil;
        if (expiry) storeValidUntil[store] = expiry;
      }
    }
    return rankRealDeals(catalogue, shardsByStore, todayIso, {storeValidUntil});
  }, [readyToLoad, shardsByStore, catalogue, catalogueMeta, todayIso]);
}
