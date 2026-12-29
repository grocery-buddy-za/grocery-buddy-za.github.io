import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {recordCatalogueSnapshot} from '../lib/insights';
import {
  indexCatalogue,
  indexCatalogueAsync,
  indexSplitCatalogueAsync,
  mergeCategoryChunk,
} from '../lib/matcher';
import {setOnlineImageLookupPaused} from '../lib/onlineImageIndex';
import {setProductImageManifestLookupPaused} from '../lib/productImages';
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
import {mergeShopCatalogueProducts} from '../lib/specialsLoading';
import type {
  CatalogueCategoryChunkPayload,
  CatalogueMeta,
  CatalogueSplitIndexPayload,
  CategoryKey,
  IndexedProduct,
  RawCataloguePayload,
  ShopKey,
} from '../types/grocery';
import type {CatalogueLoadStatus} from '../components/SignInScreen';
function createTimeoutSignal(ms: number): {
  signal: AbortSignal;
  cleanup: () => void;
} {
  const controller = new AbortController();
  const timer = setTimeout(() => {
    try {
      controller.abort();
    } catch {
      // ignore abort errors
    }
  }, ms);
  return {
    signal: controller.signal,
    cleanup: () => clearTimeout(timer),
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
  const [fullCatalogueError, setFullCatalogueError] = useState<string | null>(
    null
  );
  const [loadedShops, setLoadedShops] = useState<Partial<Record<ShopKey, boolean>>>({});
  const [loadingShops, setLoadingShops] = useState<Partial<Record<ShopKey, boolean>>>({});
  const [shopErrors, setShopErrors] = useState<Partial<Record<ShopKey, string>>>({});

  const loadedChunksRef = useRef<Set<CategoryKey>>(new Set());
  const loadedShopsRef = useRef<Set<ShopKey>>(new Set());
  const shopLoadPromisesRef = useRef<Map<ShopKey, Promise<boolean>>>(new Map());
  const catalogueBootStartedRef = useRef(false);
  const fullCatalogueLoadedRef = useRef(false);
  const fullLoadPromiseRef = useRef<Promise<boolean> | null>(null);
  const fullLoadRunIdRef = useRef(0);
  const cachedSplitSigRef = useRef('');
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const hasAnyShopLoaded = Object.keys(loadedShops).length > 0;
  const shouldPauseDeferredImageLookups = !fullCatalogueLoaded && !hasAnyShopLoaded;
  if (shouldPauseDeferredImageLookups) {
    setOnlineImageLookupPaused(true);
    setProductImageManifestLookupPaused(true);
  }

  useEffect(() => {
    setOnlineImageLookupPaused(shouldPauseDeferredImageLookups);
    setProductImageManifestLookupPaused(shouldPauseDeferredImageLookups);
    return () => {
      setOnlineImageLookupPaused(false);
      setProductImageManifestLookupPaused(false);
    };
  }, [shouldPauseDeferredImageLookups]);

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

    const timeout = createTimeoutSignal(10_000);
    try {
      const res = await fetch(`/catalogue-cat-${category}.json`, {
        cache: 'no-cache',
        signal: timeout.signal,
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
    } finally {
      timeout.cleanup();
    }
  }, []);

  const fetchAndApplyFullCatalogue = useCallback(
    async (isActive: () => boolean, force = false): Promise<boolean> => {
      if (!force && fullCatalogueLoadedRef.current) return true;
      if (fullLoadPromiseRef.current && !force) return fullLoadPromiseRef.current;

      const runId = ++fullLoadRunIdRef.current;
      const task = (async (): Promise<boolean> => {
        let succeeded = false;
        if (isActive()) {
          setIsLoadingFullCatalogue(true);
          setFullCatalogueError(null);
        }
        try {
          const indexTimeout = createTimeoutSignal(15_000);
          try {
            const res = await fetch('/catalogue-index.json', {
              cache: 'no-cache',
              signal: indexTimeout.signal,
            });

            if (res.ok) {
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
                  setFullCatalogueError(null);
                  setCatalogueStatus('ready');
                  setCatalogueWarning(null);
                  succeeded = true;
                  return true;
                }
                const indexed = await indexSplitCatalogueAsync(
                  splitPayload,
                  'network',
                  Date.now(),
                  isActive
                );
                if (indexed && isActive()) {
                  setCatalogue(indexed.products);
                  setCatalogueMeta(indexed.meta);
                  setCatalogueStatus('ready');
                  setCatalogueWarning(null);
                  setFullCatalogueError(null);
                  fullCatalogueLoadedRef.current = true;
                  setFullCatalogueLoaded(true);
                  cachedSplitSigRef.current = nextSig;
                  loadedChunksRef.current.clear();
                  void writeCachedSplitIndex(splitPayload);
                  succeeded = true;
                  return true;
                }
              }
            }
          } catch {
            // Fallback to monolithic /catalogue.json below
          } finally {
            indexTimeout.cleanup();
          }

          if (!isActive()) return false;

          const fallbackTimeout = createTimeoutSignal(20_000);
          try {
            const res = await fetch('/catalogue.json', {
              cache: 'no-cache',
              signal: fallbackTimeout.signal,
            });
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
                if (indexed && isActive()) {
                  setCatalogue(indexed.products);
                  setCatalogueMeta(indexed.meta);
                  setCatalogueStatus('ready');
                  setCatalogueWarning(null);
                  setFullCatalogueError(null);
                  fullCatalogueLoadedRef.current = true;
                  setFullCatalogueLoaded(true);
                  void writeCachedCatalogue(payload);
                  onRecordPriceSnapshot((prev) => ({
                    ...prev,
                    priceSnapshots: recordCatalogueSnapshot(
                      payload,
                      prev.priceSnapshots
                    ),
                  }));
                  succeeded = true;
                  return true;
                }
              }
            }
          } catch {
            // Offline fallback keeps cached or top-specials data usable
          } finally {
            fallbackTimeout.cleanup();
          }

          return false;
        } finally {
          if (fullLoadRunIdRef.current === runId) {
            fullLoadPromiseRef.current = null;
          }
          if (isActive()) {
            setIsLoadingFullCatalogue(false);
            if (!succeeded) {
              setFullCatalogueError(
                typeof navigator !== 'undefined' && navigator.onLine === false
                  ? 'You appear to be offline. Reconnect and tap Retry to search the full catalogue.'
                  : 'Couldn’t load the full catalogue right now. Tap Retry to try again.'
              );
            }
          }
        }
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

  const retryFullCatalogue = useCallback(() => {
    setFullCatalogueError(null);
    return fetchAndApplyFullCatalogue(() => mountedRef.current, true);
  }, [fetchAndApplyFullCatalogue]);

  const fetchAndApplyShopCatalogue = useCallback(
    async (shop: ShopKey, force = false): Promise<boolean> => {
      if (fullCatalogueLoadedRef.current) return true;
      if (!force && loadedShopsRef.current.has(shop)) return true;
      const inflight = shopLoadPromisesRef.current.get(shop);
      if (inflight && !force) return inflight;

      const task = (async (): Promise<boolean> => {
        let succeeded = false;
        if (mountedRef.current) {
          setLoadingShops((prev) => (prev[shop] ? prev : {...prev, [shop]: true}));
          setShopErrors((prev) => {
            if (!prev[shop]) return prev;
            const next = {...prev};
            delete next[shop];
            return next;
          });
        }
        const timeout = createTimeoutSignal(12_000);
        try {
          const res = await fetch(`/catalogue-shop-${shop}.json`, {
            cache: 'no-cache',
            signal: timeout.signal,
          });
          if (!res.ok) {
            return false;
          }
          const shopPayload = (await res.json()) as CatalogueSplitIndexPayload;
          if (!mountedRef.current || fullCatalogueLoadedRef.current) {
            return fullCatalogueLoadedRef.current;
          }
          if (!Array.isArray(shopPayload?.rows) || !Array.isArray(shopPayload?.stores)) {
            return false;
          }
          const indexed = await indexSplitCatalogueAsync(
            shopPayload,
            'network',
            Date.now(),
            () => mountedRef.current && !fullCatalogueLoadedRef.current
          );
          if (!indexed || !mountedRef.current) {
            return fullCatalogueLoadedRef.current;
          }
          if (fullCatalogueLoadedRef.current) {
            return true;
          }
          setCatalogue((prev) =>
            mergeShopCatalogueProducts(prev, indexed.products, shop)
          );
          setCatalogueMeta((prev) =>
            prev
              ? {
                  ...prev,
                  updated: indexed.meta.updated || prev.updated,
                  shops: {...prev.shops, ...indexed.meta.shops},
                }
              : indexed.meta
          );
          loadedShopsRef.current.add(shop);
          setLoadedShops((prev) => (prev[shop] ? prev : {...prev, [shop]: true}));
          setCatalogueStatus('ready');
          succeeded = true;
          return true;
        } catch {
          return false;
        } finally {
          timeout.cleanup();
          shopLoadPromisesRef.current.delete(shop);
          if (mountedRef.current) {
            setLoadingShops((prev) => {
              if (!prev[shop]) return prev;
              const next = {...prev};
              delete next[shop];
              return next;
            });
            if (!succeeded && !fullCatalogueLoadedRef.current) {
              setShopErrors((prev) => ({
                ...prev,
                [shop]:
                  typeof navigator !== 'undefined' && navigator.onLine === false
                    ? 'You appear to be offline. Reconnect and tap Retry to load this shop.'
                    : 'Couldn’t load this shop’s specials right now. Tap Retry to try again.',
              }));
            }
          }
        }
      })();

      shopLoadPromisesRef.current.set(shop, task);
      return task;
    },
    []
  );

  const ensureShopCatalogue = useCallback(
    (shop: ShopKey) => {
      if (fullCatalogueLoadedRef.current || loadedShopsRef.current.has(shop)) {
        return Promise.resolve(true);
      }
      return fetchAndApplyShopCatalogue(shop, false);
    },
    [fetchAndApplyShopCatalogue]
  );

  const retryShopCatalogue = useCallback(
    (shop: ShopKey) => {
      setShopErrors((prev) => {
        if (!prev[shop]) return prev;
        const next = {...prev};
        delete next[shop];
        return next;
      });
      return fetchAndApplyShopCatalogue(shop, true);
    },
    [fetchAndApplyShopCatalogue]
  );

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
      const topTimeout = createTimeoutSignal(8_000);
      try {
        const topRes = await fetch('/catalogue-top.json', {
          cache: 'no-cache',
          signal: topTimeout.signal,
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
      } finally {
        topTimeout.cleanup();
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
    let startTimer: number | undefined;

    const startBoot = () => {
      if (!active || catalogueBootStartedRef.current) return;
      catalogueBootStartedRef.current = true;
      void loadCatalogueData(() => active);
    };

    if (isSigninView) {
      startTimer = window.setTimeout(startBoot, 120);
    } else {
      startBoot();
    }

    return () => {
      active = false;
      if (startTimer !== undefined) window.clearTimeout(startTimer);
    };
  }, [isSigninView, loadCatalogueData]);

  // After the first screen paints, start loading the full catalogue in the background
  // so search and cross-shop price comparison populate automatically.
  useEffect(() => {
    if (
      isSigninView ||
      catalogueStatus !== 'ready' ||
      fullCatalogueLoaded ||
      isLoadingFullCatalogue ||
      fullCatalogueError
    ) {
      return;
    }
    let cancelled = false;
    let raf1 = 0;
    let raf2 = 0;
    let idleId: number | null = null;
    let timeoutId: number | null = null;

    const triggerBackgroundLoad = () => {
      if (cancelled || fullCatalogueLoadedRef.current) return;
      void ensureFullCatalogue();
    };

    const scheduleAfterPaint = () => {
      if (cancelled || fullCatalogueLoadedRef.current) return;
      const w = window as Window & {
        requestIdleCallback?: (cb: () => void, opts?: {timeout: number}) => number;
        cancelIdleCallback?: (id: number) => void;
      };
      if (typeof w.requestIdleCallback === 'function') {
        idleId = w.requestIdleCallback(triggerBackgroundLoad, {timeout: 2000});
      } else {
        timeoutId = window.setTimeout(triggerBackgroundLoad, 800);
      }
    };

    if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
      raf1 = window.requestAnimationFrame(() => {
        if (cancelled) return;
        raf2 = window.requestAnimationFrame(scheduleAfterPaint);
      });
    } else {
      timeoutId = window.setTimeout(triggerBackgroundLoad, 800);
    }

    return () => {
      cancelled = true;
      if (raf1 && typeof window.cancelAnimationFrame === 'function') {
        window.cancelAnimationFrame(raf1);
      }
      if (raf2 && typeof window.cancelAnimationFrame === 'function') {
        window.cancelAnimationFrame(raf2);
      }
      const w = window as Window & {cancelIdleCallback?: (id: number) => void};
      if (idleId !== null && typeof w.cancelIdleCallback === 'function') {
        w.cancelIdleCallback(idleId);
      }
      if (timeoutId !== null) {
        window.clearTimeout(timeoutId);
      }
    };
  }, [
    isSigninView,
    catalogueStatus,
    fullCatalogueLoaded,
    isLoadingFullCatalogue,
    fullCatalogueError,
    ensureFullCatalogue,
  ]);

  return {
    catalogue,
    catalogueMeta,
    catalogueStatus,
    catalogueWarning,
    fullCatalogueLoaded,
    isLoadingFullCatalogue,
    fullCatalogueError,
    loadedShops,
    loadingShops,
    shopErrors,
    ensureFullCatalogue,
    retryFullCatalogue,
    ensureShopCatalogue,
    retryShopCatalogue,
    byId,
    catalogueBootStartedRef,
    loadCategoryChunk,
    loadCatalogueData,
  };
}
