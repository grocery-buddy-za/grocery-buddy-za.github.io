import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {shouldPrefetchSecondaryViews} from '../lib/authHelpers';
import {recordCatalogueSnapshot} from '../lib/insights';
import {
  indexCatalogue,
  indexCatalogueAsync,
  indexSplitCatalogueAsync,
  mergeCategoryChunk,
} from '../lib/matcher';
import {setOnlineImageLookupPaused} from '../lib/onlineImageIndex';
import {
  type PersistedAppState,
  readCachedCatalogue,
  readCachedCategoryChunk,
  readCachedSplitIndex,
  SEED_CATALOGUE,
  writeCachedCatalogue,
  writeCachedCategoryChunk,
  writeCachedSplitIndex,
} from '../lib/offlineDb';
import type {
  CatalogueCategoryChunkPayload,
  CatalogueMeta,
  CatalogueSplitIndexPayload,
  CategoryKey,
  IndexedProduct,
  RawCataloguePayload,
} from '../types/grocery';
import type {CatalogueLoadStatus} from '../components/SignInScreen';

export function useAppCatalogue(
  isSigninView: boolean,
  onRecordPriceSnapshot: (
    updater: (prev: PersistedAppState) => PersistedAppState
  ) => void
) {
  const initialIndex = useMemo(
    () => indexCatalogue(SEED_CATALOGUE, 'seed', Date.now()),
    []
  );
  const [catalogue, setCatalogue] = useState<IndexedProduct[]>(
    initialIndex.products
  );
  const [catalogueMeta, setCatalogueMeta] = useState<CatalogueMeta | null>(
    initialIndex.meta
  );
  const [catalogueStatus, setCatalogueStatus] =
    useState<CatalogueLoadStatus>('loading');
  const [catalogueWarning, setCatalogueWarning] = useState<string | null>(null);
  const loadedChunksRef = useRef<Set<CategoryKey>>(new Set());
  const catalogueBootStartedRef = useRef(false);

  const isSeedBoot =
    catalogueStatus === 'loading' && catalogueMeta?.source === 'seed';
  if (isSeedBoot) {
    setOnlineImageLookupPaused(true);
  }

  useEffect(() => {
    setOnlineImageLookupPaused(isSeedBoot);
    return () => {
      setOnlineImageLookupPaused(false);
    };
  }, [isSeedBoot]);

  const byId = useMemo(() => {
    const map = new Map<string, IndexedProduct>();
    for (const item of catalogue) {
      map.set(item.id, item);
    }
    return map;
  }, [catalogue]);

  const loadCategoryChunk = useCallback(async (category: CategoryKey) => {
    if (category === 'all' || loadedChunksRef.current.has(category)) return;
    loadedChunksRef.current.add(category);

    const cachedChunk = await readCachedCategoryChunk(category);
    if (cachedChunk?.items?.length) {
      setCatalogue((prev) => mergeCategoryChunk(prev, cachedChunk));
    }

    try {
      const res = await fetch(`/catalogue-cat-${category}.json`, {
        cache: 'no-cache',
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) {
        loadedChunksRef.current.delete(category);
        setCatalogueWarning(
          `Couldn't refresh extra details for the ${category} aisle (HTTP ${res.status}). Showing core catalogue prices.`
        );
        return;
      }
      const chunk = (await res.json()) as CatalogueCategoryChunkPayload;
      if (chunk?.items?.length) {
        setCatalogue((prev) => mergeCategoryChunk(prev, chunk));
        void writeCachedCategoryChunk(category, chunk);
      }
    } catch {
      loadedChunksRef.current.delete(category);
      if (typeof navigator === 'undefined' || navigator.onLine !== false) {
        setCatalogueWarning(
          `Couldn't load extra details for the ${category} aisle right now. Tap Retry to refresh.`
        );
      }
    }
  }, []);

  const loadCatalogueData = useCallback(
    async (isActive: () => boolean) => {
      setCatalogueStatus('loading');
      setCatalogueWarning(null);
      let hasCachedData = false;

      const indexFetchPromise = fetch('/catalogue-index.json', {
        cache: 'no-cache',
        signal: AbortSignal.timeout(12_000),
      }).catch(() => null);

      const getSplitCount = (p: CatalogueSplitIndexPayload | undefined) =>
        p ? (p.rows?.length ?? p.items?.length ?? p.totalItems ?? 0) : 0;

      const splitSignature = (p: CatalogueSplitIndexPayload | undefined) =>
        p
          ? `${p.v}|${p.updated}|${getSplitCount(p)}|${JSON.stringify(p.shops || {})}`
          : '';

      const cachedSplit = await readCachedSplitIndex();
      if (!isActive()) return;
      let cachedSplitSig = '';
      if (getSplitCount(cachedSplit?.payload) > 0 && cachedSplit?.payload) {
        hasCachedData = true;
        cachedSplitSig = splitSignature(cachedSplit.payload);
        const indexed = await indexSplitCatalogueAsync(
          cachedSplit.payload,
          'cache',
          cachedSplit.cachedAt,
          isActive
        );
        if (indexed && isActive()) {
          setCatalogue(indexed.products);
          setCatalogueMeta(indexed.meta);
        }
      } else {
        const cachedCat = await readCachedCatalogue();
        if (isActive() && cachedCat?.payload) {
          hasCachedData = true;
          const indexed = await indexCatalogueAsync(
            cachedCat.payload,
            'cache',
            cachedCat.cachedAt,
            isActive
          );
          if (indexed && isActive()) {
            setCatalogue(indexed.products);
            setCatalogueMeta(indexed.meta);
          }
        }
      }

      try {
        const res = await indexFetchPromise;
        if (res && res.ok) {
          const splitPayload = (await res.json()) as CatalogueSplitIndexPayload;
          if (isActive() && getSplitCount(splitPayload) > 0) {
            const nextSig = splitSignature(splitPayload);
            if (cachedSplitSig && nextSig === cachedSplitSig) {
              setCatalogueMeta((prev) =>
                prev ? {...prev, source: 'network', lastSyncedAt: Date.now()} : prev
              );
              setCatalogueStatus('ready');
              return;
            }
            const indexed = await indexSplitCatalogueAsync(
              splitPayload,
              'network',
              Date.now(),
              isActive
            );
            if (!indexed || !isActive()) return;
            setCatalogue(indexed.products);
            setCatalogueMeta(indexed.meta);
            setCatalogueStatus('ready');
            loadedChunksRef.current.clear();
            await writeCachedSplitIndex(splitPayload);
            return;
          }
        }
      } catch {
        // Fallback to monolithic /catalogue.json below
      }

      try {
        const res = await fetch('/catalogue.json', {cache: 'no-cache'});
        if (res.ok) {
          const payload = (await res.json()) as RawCataloguePayload;
          if (
            isActive() &&
            payload?.shops &&
            Object.values(payload.shops).some(
              (s) => Array.isArray(s.items) && s.items.length > 0
            )
          ) {
            const indexed = await indexCatalogueAsync(
              payload,
              'network',
              Date.now(),
              isActive
            );
            if (!indexed || !isActive()) return;
            setCatalogue(indexed.products);
            setCatalogueMeta(indexed.meta);
            setCatalogueStatus('ready');
            await writeCachedCatalogue(payload);
            onRecordPriceSnapshot((prev) => ({
              ...prev,
              priceSnapshots: recordCatalogueSnapshot(payload, prev.priceSnapshots),
            }));
            return;
          }
        }
      } catch {
        // Offline fallback uses IndexedDB cache or enters honest error state
      }

      if (isActive()) {
        if (hasCachedData) {
          setCatalogueStatus('ready');
          setCatalogueWarning(
            typeof navigator !== 'undefined' && navigator.onLine === false
              ? 'Showing saved offline prices because your device is offline.'
              : 'Couldn’t reach the server for the latest catalogue — showing previously saved prices.'
          );
        } else {
          setCatalogueStatus('error');
        }
      }
    },
    [onRecordPriceSnapshot]
  );

  useEffect(() => {
    if (catalogueBootStartedRef.current) return;
    let active = true;
    let cancelIdle: (() => void) | undefined;
    let startTimer: number | undefined;

    const startBoot = () => {
      if (!active || catalogueBootStartedRef.current) return;
      catalogueBootStartedRef.current = true;
      void loadCatalogueData(() => active).finally(() => {
        if (!active) return;
        const nav =
          typeof navigator !== 'undefined'
            ? (navigator as Navigator & {connection?: {saveData?: boolean}})
            : null;
        const online = nav ? nav.onLine !== false : true;
        const saveData = Boolean(nav?.connection?.saveData);
        const runIdleWarmup = () => {
          if (!active) return;
          if (shouldPrefetchSecondaryViews({online, saveData})) {
            void import('../components/BuddyView');
            void import('../components/SpecialsView');
            void import('../components/OrderView');
            void import('../components/PantryMealBuddyView');
          }
        };
        const idleWin = window as Window & {
          requestIdleCallback?: (cb: () => void, opts?: {timeout: number}) => number;
          cancelIdleCallback?: (id: number) => void;
        };
        if (typeof idleWin.requestIdleCallback === 'function') {
          const idleId = idleWin.requestIdleCallback(runIdleWarmup, {timeout: 1500});
          cancelIdle = () => idleWin.cancelIdleCallback?.(idleId);
          return;
        }
        const timer = window.setTimeout(runIdleWarmup, 900);
        cancelIdle = () => window.clearTimeout(timer);
      });
    };

    if (isSigninView) {
      startTimer = window.setTimeout(startBoot, 120);
    } else {
      startBoot();
    }

    return () => {
      active = false;
      if (startTimer !== undefined) window.clearTimeout(startTimer);
      cancelIdle?.();
    };
  }, [isSigninView, loadCatalogueData]);

  return {
    catalogue,
    catalogueMeta,
    catalogueStatus,
    catalogueWarning,
    byId,
    catalogueBootStartedRef,
    loadCategoryChunk,
    loadCatalogueData,
  };
}
