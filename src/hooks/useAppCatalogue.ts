import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {whenAllShopsNeeded} from '../lib/shopDemand';
import {
  getRawCatalogueSignature,
  getSplitCatalogueCount,
  getSplitCatalogueSignature,
  isPartialSplitCataloguePayload,
  shouldFetchFullCatalogue,
  shouldSkipCatalogueReindex,
} from '../lib/catalogueRefresh';
import {SHOPS} from '../data/categories';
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

const DEFERRED_SHOP_KEYS: readonly ShopKey[] = SHOPS.filter((s) => s.deferred).map(
  (s) => s.key
);
const DEFERRED_SHOP_SET = new Set<ShopKey>(DEFERRED_SHOP_KEYS);

function isDataSaverEnabled(): boolean {
  if (typeof navigator === 'undefined') return false;
  const conn = (navigator as Navigator & {connection?: {saveData?: boolean}}).connection;
  return Boolean(conn?.saveData);
}

function mergePreservingDeferredShops(
  prev: IndexedProduct[],
  next: IndexedProduct[]
): IndexedProduct[] {
  if (DEFERRED_SHOP_SET.size === 0) return next;
  const nextIds = new Set(next.map((p) => p.id));
  const kept: IndexedProduct[] = [];
  for (const item of prev) {
    if (DEFERRED_SHOP_SET.has(item.store) && !nextIds.has(item.id)) {
      kept.push(item);
    }
  }
  return kept.length > 0 ? [...next, ...kept] : next;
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
  const [loadedCategories, setLoadedCategories] = useState<Partial<Record<CategoryKey, boolean>>>({});
  const [loadingCategories, setLoadingCategories] = useState<Partial<Record<CategoryKey, boolean>>>({});
  const [categoryErrors, setCategoryErrors] = useState<Partial<Record<CategoryKey, string>>>({});

  const loadedChunksRef = useRef<Set<CategoryKey>>(new Set());
  const categoryLoadPromisesRef = useRef<Map<CategoryKey, Promise<void>>>(new Map());
  const loadedShopsRef = useRef<Set<ShopKey>>(new Set());
  const shopLoadPromisesRef = useRef<Map<ShopKey, Promise<boolean>>>(new Map());
  const catalogueBootStartedRef = useRef(false);
  const fullCatalogueLoadedRef = useRef(false);
  const fullLoadPromiseRef = useRef<Promise<boolean> | null>(null);
  const fullLoadRunIdRef = useRef(0);
  const cachedSplitSigRef = useRef('');
  const cachedRawSigRef = useRef('');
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
    if (category === 'all') return;
    if (loadedChunksRef.current.has(category)) return;
    // The full catalogue already holds every aisle. Fetching and merging one
    // again would rebuild the whole app, which made the first tap slow.
    if (fullCatalogueLoadedRef.current) {
      loadedChunksRef.current.add(category);
      setLoadedCategories((prev) => ({...prev, [category]: true}));
      return;
    }
    const inflight = categoryLoadPromisesRef.current.get(category);
    if (inflight) return inflight;

    const task = (async () => {
      if (mountedRef.current) {
        setLoadingCategories((prev) => ({...prev, [category]: true}));
        setCategoryErrors((prev) => {
          if (!prev[category]) return prev;
          const next = {...prev};
          delete next[category];
          return next;
        });
      }

      let hasCachedItems = false;
      const cachedChunk = await readCachedCategoryChunk(category);
      if (cachedChunk?.items?.length) {
        hasCachedItems = true;
        setCatalogue((prev) => mergeCategoryChunk(prev, cachedChunk));
        if (mountedRef.current) {
          setLoadedCategories((prev) => ({...prev, [category]: true}));
        }
      }

      const timeout = createTimeoutSignal(12_000);
      try {
        const res = await fetch(`/catalogue-cat-${category}.json`, {
          cache: 'no-cache',
          signal: timeout.signal,
        });
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        const chunk = (await res.json()) as CatalogueCategoryChunkPayload;
        if (!Array.isArray(chunk?.items)) {
          throw new Error('Invalid aisle data');
        }
        loadedChunksRef.current.add(category);
        if (chunk.items.length > 0) {
          setCatalogue((prev) => mergeCategoryChunk(prev, chunk));
          void writeCachedCategoryChunk(category, chunk);
        }
        if (mountedRef.current) {
          setLoadedCategories((prev) => ({...prev, [category]: true}));
          setCategoryErrors((prev) => {
            if (!prev[category]) return prev;
            const next = {...prev};
            delete next[category];
            return next;
          });
        }
      } catch (err) {
        loadedChunksRef.current.delete(category);
        if (mountedRef.current && !hasCachedItems) {
          const isOffline =
            typeof navigator !== 'undefined' && navigator.onLine === false;
          const detail =
            err instanceof Error && err.message && !err.message.includes('abort')
              ? ` (${err.message})`
              : '';
          setCategoryErrors((prev) => ({
            ...prev,
            [category]: isOffline
              ? "You're offline — couldn't load this aisle."
              : `Couldn't load the ${category} aisle right now${detail}.`,
          }));
        } else if (mountedRef.current) {
          setCatalogueWarning(
            `Couldn't refresh the latest ${category} aisle items. Showing saved prices.`
          );
        }
      } finally {
        timeout.cleanup();
        categoryLoadPromisesRef.current.delete(category);
        if (mountedRef.current) {
          setLoadingCategories((prev) => ({...prev, [category]: false}));
        }
      }
    })();

    categoryLoadPromisesRef.current.set(category, task);
    return task;
  }, []);

  const retryCategoryChunk = useCallback(
    async (category: CategoryKey) => {
      if (category === 'all') return;
      loadedChunksRef.current.delete(category);
      await loadCategoryChunk(category);
    },
    [loadCategoryChunk]
  );

  const fetchAndApplyFullCatalogue = useCallback(
    async (
      isActive: () => boolean,
      forceFetch = false,
      forceReindex = false
    ): Promise<boolean> => {
      if (!shouldFetchFullCatalogue(fullCatalogueLoadedRef.current, forceFetch)) {
        return true;
      }
      if (fullLoadPromiseRef.current && !forceFetch) return fullLoadPromiseRef.current;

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
              if (isActive() && getSplitCatalogueCount(splitPayload) > 0) {
                const nextSig = getSplitCatalogueSignature(splitPayload);
                if (
                  shouldSkipCatalogueReindex(
                    cachedSplitSigRef.current,
                    nextSig,
                    fullCatalogueLoadedRef.current,
                    forceReindex
                  )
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
                  setCatalogue((prev) =>
                    mergePreservingDeferredShops(prev, indexed.products)
                  );
                  setCatalogueMeta(indexed.meta);
                  setCatalogueStatus('ready');
                  setCatalogueWarning(null);
                  setFullCatalogueError(null);
                  fullCatalogueLoadedRef.current = true;
                  setFullCatalogueLoaded(true);
                  cachedSplitSigRef.current = nextSig;
                  cachedRawSigRef.current = '';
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
                const nextRawSig = getRawCatalogueSignature(payload);
                if (
                  shouldSkipCatalogueReindex(
                    cachedRawSigRef.current,
                    nextRawSig,
                    fullCatalogueLoadedRef.current,
                    forceReindex
                  )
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
                const indexed = await indexCatalogueAsync(
                  payload,
                  'network',
                  Date.now(),
                  isActive
                );
                if (indexed && isActive()) {
                  setCatalogue((prev) =>
                    mergePreservingDeferredShops(prev, indexed.products)
                  );
                  setCatalogueMeta(indexed.meta);
                  setCatalogueStatus('ready');
                  setCatalogueWarning(null);
                  setFullCatalogueError(null);
                  fullCatalogueLoadedRef.current = true;
                  setFullCatalogueLoaded(true);
                  cachedRawSigRef.current = nextRawSig;
                  cachedSplitSigRef.current = '';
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
    return fetchAndApplyFullCatalogue(() => mountedRef.current, false, false);
  }, [fetchAndApplyFullCatalogue]);

  const retryFullCatalogue = useCallback(() => {
    setFullCatalogueError(null);
    return fetchAndApplyFullCatalogue(() => mountedRef.current, true, false);
  }, [fetchAndApplyFullCatalogue]);

  const fetchAndApplyShopCatalogue = useCallback(
    async (shop: ShopKey, force = false): Promise<boolean> => {
      const isDeferred = DEFERRED_SHOP_SET.has(shop);
      if (!isDeferred && fullCatalogueLoadedRef.current) return true;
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
        const timeout = createTimeoutSignal(isDeferred ? 25_000 : 12_000);
        try {
          const res = await fetch(`/catalogue-shop-${shop}.json`, {
            cache: 'no-cache',
            signal: timeout.signal,
          });
          if (!res.ok) {
            return false;
          }
          const shopPayload = (await res.json()) as CatalogueSplitIndexPayload;
          if (!mountedRef.current || (!isDeferred && fullCatalogueLoadedRef.current)) {
            return fullCatalogueLoadedRef.current;
          }
          if (!Array.isArray(shopPayload?.rows) || !Array.isArray(shopPayload?.stores)) {
            return false;
          }
          const indexed = await indexSplitCatalogueAsync(
            shopPayload,
            'network',
            Date.now(),
            () => mountedRef.current && (isDeferred || !fullCatalogueLoadedRef.current)
          );
          if (!indexed || !mountedRef.current) {
            return !isDeferred && fullCatalogueLoadedRef.current;
          }
          if (!isDeferred && fullCatalogueLoadedRef.current) {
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
            if (!succeeded && (isDeferred || !fullCatalogueLoadedRef.current)) {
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

  // Once the core 8-shop catalogue is ready, lazily fetch deferred large shops
  // (e.g. Takealot) in the background without blocking the other shops.
  useEffect(() => {
    if (!fullCatalogueLoaded || DEFERRED_SHOP_KEYS.length === 0) return;
    if (isDataSaverEnabled()) return;
    let cancel = () => {};
    const timer = window.setTimeout(() => {
      cancel = whenAllShopsNeeded(() => {
        if (!mountedRef.current) return;
        for (const shop of DEFERRED_SHOP_KEYS) {
          if (!loadedShopsRef.current.has(shop)) {
            void fetchAndApplyShopCatalogue(shop, false);
          }
        }
      });
    }, 80);
    return () => {
      window.clearTimeout(timer);
      cancel();
    };
  }, [fullCatalogueLoaded, fetchAndApplyShopCatalogue]);

  const ensureShopCatalogue = useCallback(
    (shop: ShopKey) => {
      const isDeferred = DEFERRED_SHOP_SET.has(shop);
      if (loadedShopsRef.current.has(shop)) {
        return Promise.resolve(true);
      }
      if (!isDeferred && fullCatalogueLoadedRef.current) {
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
      let appliedFullCachedData = false;

      const cachedSplit = await readCachedSplitIndex();
      if (!isActive()) return;
      if (getSplitCatalogueCount(cachedSplit?.payload) > 0 && cachedSplit?.payload) {
        hasCachedData = true;
        const isFullSplitCache = !isPartialSplitCataloguePayload(cachedSplit.payload);
        const indexed = await indexSplitCatalogueAsync(
          cachedSplit.payload,
          'cache',
          cachedSplit.cachedAt,
          isActive
        );
        if (indexed && isActive()) {
          setCatalogue(indexed.products);
          setCatalogueMeta(indexed.meta);
          if (isFullSplitCache) {
            cachedSplitSigRef.current = getSplitCatalogueSignature(
              cachedSplit.payload
            );
            cachedRawSigRef.current = '';
            appliedFullCachedData = true;
            fullCatalogueLoadedRef.current = true;
            setFullCatalogueLoaded(true);
            setCatalogueStatus('ready');
          }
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
            cachedRawSigRef.current = getRawCatalogueSignature(cachedCat.payload);
            cachedSplitSigRef.current = '';
            appliedFullCachedData = true;
            fullCatalogueLoadedRef.current = true;
            setFullCatalogueLoaded(true);
            setCatalogueStatus('ready');
          }
        }
      }

      if (appliedFullCachedData) {
        const loaded = await fetchAndApplyFullCatalogue(isActive, true, false);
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
          if (isActive() && getSplitCatalogueCount(topPayload) > 0) {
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

      const loaded = await fetchAndApplyFullCatalogue(isActive, true, false);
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
    loadedCategories,
    loadingCategories,
    categoryErrors,
    ensureFullCatalogue,
    retryFullCatalogue,
    ensureShopCatalogue,
    retryShopCatalogue,
    byId,
    catalogueBootStartedRef,
    loadCategoryChunk,
    retryCategoryChunk,
    loadCatalogueData,
  };
}
