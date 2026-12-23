import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  shouldBackgroundLoadHeavyAssets,
  shouldPrefetchSecondaryViews,
} from '../lib/authHelpers';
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

function getNetworkConnectionHint() {
  const nav =
    typeof navigator !== 'undefined'
      ? (navigator as Navigator & {
          connection?: {
            saveData?: boolean;
            effectiveType?: string;
            downlink?: number;
          };
        })
      : null;
  return {
    online: nav ? nav.onLine !== false : true,
    saveData: Boolean(nav?.connection?.saveData),
    effectiveType: nav?.connection?.effectiveType,
    downlink: nav?.connection?.downlink,
  };
}

function getSplitCount(p: CatalogueSplitIndexPayload | undefined): number {
  return p ? (p.rows?.length ?? p.items?.length ?? p.totalItems ?? 0) : 0;
}

function splitSignature(p: CatalogueSplitIndexPayload | undefined): string {
  return p
    ? `${p.v}|${p.updated}|${getSplitCount(p)}|${JSON.stringify(p.shops || {})}`
    : '';
}

function isPartialSplitPayload(
  p: CatalogueSplitIndexPayload | undefined
): boolean {
  if (!p) return false;
  return Boolean((p as {isPartial?: boolean}).isPartial);
}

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
  const [fullCatalogueLoaded, setFullCatalogueLoaded] = useState(false);
  const [isLoadingFullCatalogue, setIsLoadingFullCatalogue] = useState(false);

  const loadedChunksRef = useRef<Set<CategoryKey>>(new Set());
  const catalogueBootStartedRef = useRef(false);
  const fullCatalogueLoadedRef = useRef(false);
  const fullLoadPromiseRef = useRef<Promise<boolean> | null>(null);
  const cachedSplitSigRef = useRef('');
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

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

  const fetchAndApplyFullCatalogue = useCallback(
    async (isActive: () => boolean, force = false): Promise<boolean> => {
      if (!force && fullCatalogueLoadedRef.current) return true;
      if (fullLoadPromiseRef.current && !force) return fullLoadPromiseRef.current;

      const task = (async () => {
        if (isActive()) {
          setIsLoadingFullCatalogue(true);
        }
        try {
          const res = await fetch('/catalogue-index.json', {
            cache: 'no-cache',
            signal: AbortSignal.timeout(15_000),
          }).catch(() => null);

          if (res && res.ok) {
            const splitPayload =
              (await res.json()) as CatalogueSplitIndexPayload;
            if (isActive() && getSplitCount(splitPayload) > 0) {
              const nextSig = splitSignature(splitPayload);
              if (
                !force &&
                cachedSplitSigRef.current &&
                nextSig === cachedSplitSigRef.current
              ) {
                setCatalogueMeta((prev) =>
                  prev
                    ? {...prev, source: 'network', lastSyncedAt: Date.now()}
                    : prev
                );
                fullCatalogueLoadedRef.current = true;
                setFullCatalogueLoaded(true);
                setCatalogueStatus('ready');
                setCatalogueWarning(null);
                return true;
              }
              const indexed = await indexSplitCatalogueAsync(
                splitPayload,
                'network',
                Date.now(),
                isActive
              );
              if (!indexed || !isActive()) return false;
              setCatalogue(indexed.products);
              setCatalogueMeta(indexed.meta);
              setCatalogueStatus('ready');
              setCatalogueWarning(null);
              fullCatalogueLoadedRef.current = true;
              setFullCatalogueLoaded(true);
              cachedSplitSigRef.current = nextSig;
              loadedChunksRef.current.clear();
              await writeCachedSplitIndex(splitPayload);
              return true;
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
              if (!indexed || !isActive()) return false;
              setCatalogue(indexed.products);
              setCatalogueMeta(indexed.meta);
              setCatalogueStatus('ready');
              setCatalogueWarning(null);
              fullCatalogueLoadedRef.current = true;
              setFullCatalogueLoaded(true);
              await writeCachedCatalogue(payload);
              onRecordPriceSnapshot((prev) => ({
                ...prev,
                priceSnapshots: recordCatalogueSnapshot(
                  payload,
                  prev.priceSnapshots
                ),
              }));
              return true;
            }
          }
        } catch {
          // Offline fallback keeps cached or top-specials data usable
        } finally {
          if (isActive()) {
            setIsLoadingFullCatalogue(false);
          }
          fullLoadPromiseRef.current = null;
        }
        return false;
      })();

      fullLoadPromiseRef.current = task;
      return task;
    },
    [onRecordPriceSnapshot]
  );

  const ensureFullCatalogue = useCallback(() => {
    if (fullCatalogueLoadedRef.current) return Promise.resolve(true);
    return fetchAndApplyFullCatalogue(() => mountedRef.current, false);
  }, [fetchAndApplyFullCatalogue]);

  const loadCatalogueData = useCallback(
    async (isActive: () => boolean) => {
      setCatalogueStatus('loading');
      setCatalogueWarning(null);
      let hasCachedData = false;
      let hasFullCachedData = false;

      const cachedSplit = await readCachedSplitIndex();
      if (!isActive()) return;
      if (getSplitCount(cachedSplit?.payload) > 0 && cachedSplit?.payload) {
        hasCachedData = true;
        hasFullCachedData = !isPartialSplitPayload(cachedSplit.payload);
        cachedSplitSigRef.current = splitSignature(cachedSplit.payload);
        const indexed = await indexSplitCatalogueAsync(
          cachedSplit.payload,
          'cache',
          cachedSplit.cachedAt,
          isActive
        );
        if (indexed && isActive()) {
          setCatalogue(indexed.products);
          setCatalogueMeta(indexed.meta);
          if (hasFullCachedData) {
            fullCatalogueLoadedRef.current = true;
            setFullCatalogueLoaded(true);
            setCatalogueStatus('ready');
          }
        }
      } else {
        const cachedCat = await readCachedCatalogue();
        if (isActive() && cachedCat?.payload) {
          hasCachedData = true;
          hasFullCachedData = true;
          const indexed = await indexCatalogueAsync(
            cachedCat.payload,
            'cache',
            cachedCat.cachedAt,
            isActive
          );
          if (indexed && isActive()) {
            setCatalogue(indexed.products);
            setCatalogueMeta(indexed.meta);
            fullCatalogueLoadedRef.current = true;
            setFullCatalogueLoaded(true);
            setCatalogueStatus('ready');
          }
        }
      }

      if (hasFullCachedData) {
        const loaded = await fetchAndApplyFullCatalogue(isActive, true);
        if (!loaded && isActive()) {
          setCatalogueStatus('ready');
          setCatalogueWarning(
            typeof navigator !== 'undefined' && navigator.onLine === false
              ? 'Showing saved offline prices because your device is offline.'
              : 'Couldn’t reach the server for the latest catalogue — showing previously saved prices.'
          );
        }
        return;
      }

      // First visit: load the tiny top-specials payload (~7 KB gz) so home is usable immediately
      try {
        const topRes = await fetch('/catalogue-top.json', {
          cache: 'no-cache',
          signal: AbortSignal.timeout(8_000),
        });
        if (topRes.ok) {
          const topPayload =
            (await topRes.json()) as CatalogueSplitIndexPayload;
          if (isActive() && getSplitCount(topPayload) > 0) {
            const indexed = await indexSplitCatalogueAsync(
              topPayload,
              'network',
              Date.now(),
              isActive
            );
            if (indexed && isActive()) {
              setCatalogue(indexed.products);
              setCatalogueMeta(indexed.meta);
              setCatalogueStatus('ready');
              return;
            }
          }
        }
      } catch {
        // Fall through to full catalogue attempt if top specials unavailable
      }

      const loaded = await fetchAndApplyFullCatalogue(isActive, true);
      if (!loaded && isActive()) {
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
    [fetchAndApplyFullCatalogue]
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
        const runIdleWarmup = () => {
          if (!active) return;
          const hint = getNetworkConnectionHint();
          if (shouldBackgroundLoadHeavyAssets(hint) && !fullCatalogueLoadedRef.current) {
            void fetchAndApplyFullCatalogue(() => active, false);
          }
          if (shouldPrefetchSecondaryViews(hint)) {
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
          const idleId = idleWin.requestIdleCallback(runIdleWarmup, {timeout: 2500});
          cancelIdle = () => idleWin.cancelIdleCallback?.(idleId);
          return;
        }
        const timer = window.setTimeout(runIdleWarmup, 1800);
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
  }, [fetchAndApplyFullCatalogue, isSigninView, loadCatalogueData]);

  return {
    catalogue,
    catalogueMeta,
    catalogueStatus,
    catalogueWarning,
    fullCatalogueLoaded,
    isLoadingFullCatalogue,
    ensureFullCatalogue,
    byId,
    catalogueBootStartedRef,
    loadCategoryChunk,
    loadCatalogueData,
  };
}
