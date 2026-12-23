import {useCallback, useDeferredValue, useEffect, useMemo, useRef, useState} from 'react';
import {CATEGORIES, SHOPS} from '../data/categories';
import {CATALOGUES, type StoreCatalogueCard} from '../data/storeCatalogues';
import {getApiJson, postApiJson} from '../lib/api';
import type {StoreCataloguesApiResponse} from '../lib/flyerRefresh';
import {trackEvent} from '../lib/analytics';
import {
  EXPIRED_SHOP_NOTICE,
  getJhbTodayIso,
  getShopFreshness,
  isShopCatalogueExpired,
} from '../lib/format';
import {
  CATEGORY_AISLE_MAP,
  getEffectiveUnitCost,
  getGranularAislesForCategory,
  getProductSavingAmount,
  getSingleUnitPrice,
  inferAisleForQuery,
  parseSingleQuery,
  scoreCandidatesForQuery,
  searchSingleItemComparison,
  suggestFuzzyTokenCorrections,
} from '../lib/matcher';
import {loadHistoryShard, type HistoryShard} from '../lib/priceHistory';
import {useDataSaverImages} from '../lib/productImages';
import {rankRealDeals} from '../lib/realDeals';
import {
  extractTopBrands,
  getNextSpecialsLimit,
  isItemOnSpecial,
  isSearchShortcutEvent,
  isVatZeroRatedItem,
  itemMatchesBrand,
  parseSavedScrollY,
  shouldRestoreSpecialsScroll,
} from '../lib/saShopper';
import {
  buildSeasonalCarouselSlides,
  clampCarouselIndex,
  getActiveRows,
  getJohannesburgTimeParts,
  getSectionBoundaries,
  stepCarouselIndex,
} from '../lib/seasonalCarousel';
import {isFlyerSlideActive, type StoreFlyerSlide} from '../lib/storeFlyers';
import type {MergedStoreCatalogue} from '../components/specials/SpecialsStoreFlyersRow';
import type {
  CatalogueMeta,
  CategoryKey,
  IndexedProduct,
  LoyaltyCardKey,
  ShopKey,
  SortOption,
  WatchedItem,
} from '../types/grocery';

import {
  addRecentSearch,
  clearRecentSearches,
  getTopCategorySuggestions,
  persistRecentSearches,
  readRecentSearches,
  type WorkerSearchFilters,
} from '../lib/specialsSearch';
import {useSpecialsSearchWorker} from './useSpecialsSearchWorker';
import {waitForCurrentImageBatch} from '../lib/imageLoadQueue';

export const SPECIALS_PAGE_SIZE = 24;
const SPECIALS_STATE_KEY = 'gb_za_specials_state_v1';
const SPECIALS_SCROLL_KEY = 'gb_za_specials_scroll_y';

export interface SavedSpecialsFilters {
  searchQuery: string;
  selectedCategory: CategoryKey;
  selectedAisle: string;
  selectedShop: 'all' | ShopKey;
  selectedBrand: string;
  sortBy: SortOption;
  onSpecialOnly: boolean;
  vatZeroOnly: boolean;
  combosOnly: boolean;
  hideEnded: boolean;
  visibleLimit: number;
}

function readSavedSpecialsFilters(): SavedSpecialsFilters {
  const defaults: SavedSpecialsFilters = {
    searchQuery: '',
    selectedCategory: 'all',
    selectedAisle: 'all',
    selectedShop: 'all',
    selectedBrand: 'all',
    sortBy: 'best',
    onSpecialOnly: false,
    vatZeroOnly: false,
    combosOnly: false,
    hideEnded: true,
    visibleLimit: SPECIALS_PAGE_SIZE,
  };
  if (typeof window === 'undefined') return defaults;
  const params = new URLSearchParams(window.location.search);
  const urlQuery = (params.get('q') || '').trim();
  const urlShop = (params.get('shop') || '').trim();
  const urlCat = (params.get('category') || '').trim();
  const validShopKey = (v: unknown): v is 'all' | ShopKey =>
    v === 'all' ||
    v === 'checkers' ||
    v === 'pnp' ||
    v === 'shoprite' ||
    v === 'spar' ||
    v === 'woolworths' ||
    v === 'makro' ||
    v === 'dischem' ||
    v === 'clicks';
  const validCatKey = (v: unknown): v is CategoryKey =>
    CATEGORIES.some((c) => c.key === v);

  if (urlQuery || urlShop || urlCat) {
    return {
      ...defaults,
      searchQuery: urlQuery,
      selectedShop: validShopKey(urlShop) ? urlShop : 'all',
      selectedCategory: validCatKey(urlCat) ? urlCat : 'all',
    };
  }

  try {
    const raw = window.sessionStorage.getItem(SPECIALS_STATE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<SavedSpecialsFilters>;
    const validCat = validCatKey(parsed.selectedCategory);
    const validShop = validShopKey(parsed.selectedShop);
    const validSort =
      parsed.sortBy === 'best' ||
      parsed.sortBy === 'p-asc' ||
      parsed.sortBy === 'p-desc' ||
      parsed.sortBy === 'u-asc' ||
      parsed.sortBy === 's-asc' ||
      parsed.sortBy === 's-desc' ||
      parsed.sortBy === 'v';
    return {
      searchQuery: typeof parsed.searchQuery === 'string' ? parsed.searchQuery : '',
      selectedCategory: validCat ? parsed.selectedCategory! : 'all',
      selectedAisle:
        validCat &&
        parsed.selectedCategory !== 'all' &&
        typeof parsed.selectedAisle === 'string' &&
        parsed.selectedAisle.trim()
          ? parsed.selectedAisle
          : 'all',
      selectedShop: validShop ? parsed.selectedShop! : 'all',
      selectedBrand:
        typeof parsed.selectedBrand === 'string' && parsed.selectedBrand.trim()
          ? parsed.selectedBrand
          : 'all',
      sortBy: validSort ? parsed.sortBy! : 'best',
      onSpecialOnly: Boolean(parsed.onSpecialOnly),
      vatZeroOnly: Boolean(parsed.vatZeroOnly),
      combosOnly: Boolean(parsed.combosOnly),
      hideEnded: typeof parsed.hideEnded === 'boolean' ? parsed.hideEnded : true,
      visibleLimit:
        typeof parsed.visibleLimit === 'number' && parsed.visibleLimit >= SPECIALS_PAGE_SIZE
          ? parsed.visibleLimit
          : SPECIALS_PAGE_SIZE,
    };
  } catch {
    return defaults;
  }
}

export function useSpecialsData({
  catalogue,
  catalogueMeta,
  catalogueStatus,
  ownedCards,
  watchedItems,
  onSelectCategoryChunk,
}: {
  catalogue: IndexedProduct[];
  catalogueMeta: CatalogueMeta | null;
  catalogueStatus: 'loading' | 'ready' | 'error';
  ownedCards: LoyaltyCardKey[];
  watchedItems: WatchedItem[];
  onSelectCategoryChunk?: (cat: CategoryKey) => void;
}) {
  const dataSaverImages = useDataSaverImages();
  const [initialFilters] = useState<SavedSpecialsFilters>(() => readSavedSpecialsFilters());
  const [searchQuery, setSearchQuery] = useState(initialFilters.searchQuery);
  const [debouncedQuery, setDebouncedQuery] = useState(initialFilters.searchQuery);
  const deferredSearchQuery = useDeferredValue(debouncedQuery);

  const [selectedCategory, setSelectedCategory] = useState<CategoryKey>(
    initialFilters.selectedCategory
  );
  const [selectedAisle, setSelectedAisle] = useState(initialFilters.selectedAisle);
  const [selectedShop, setSelectedShop] = useState<'all' | ShopKey>(initialFilters.selectedShop);
  const [selectedBrand, setSelectedBrand] = useState(initialFilters.selectedBrand);
  const [sortBy, setSortBy] = useState<SortOption>(initialFilters.sortBy);
  const [onSpecialOnly, setOnSpecialOnly] = useState(initialFilters.onSpecialOnly);
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [verifiedIds, setVerifiedIds] = useState<Set<string> | null>(null);
  const [vatZeroOnly, setVatZeroOnly] = useState(initialFilters.vatZeroOnly);
  const [combosOnly, setCombosOnly] = useState(initialFilters.combosOnly);
  const [hideEnded, setHideEnded] = useState(initialFilters.hideEnded);
  const [visibleLimit, setVisibleLimit] = useState(initialFilters.visibleLimit);
  const [confirmed18Plus, setConfirmed18Plus] = useState(false);
  const [now, setNow] = useState(() => new Date());
  const [liveByStore, setLiveByStore] = useState<
    Partial<Record<ShopKey, StoreCatalogueCard>>
  >({});
  const [failedCoverUrls, setFailedCoverUrls] = useState<Record<string, true>>({});
  const [seasonalSlideIdx, setSeasonalSlideIdx] = useState(0);
  const [seasonalCycleTick, setSeasonalCycleTick] = useState(0);
  const [manualStoreOffsets, setManualStoreOffsets] = useState<Record<string, number>>({});
  const [seasonalHoverPaused, setSeasonalHoverPaused] = useState(false);
  const [seasonalManualPaused, setSeasonalManualPaused] = useState(false);
  const [scrollDepthY, setScrollDepthY] = useState(0);
  const [flyerRefreshedAt, setFlyerRefreshedAt] = useState<string | null>(null);
  const [isRefreshingFlyers, setIsRefreshingFlyers] = useState(false);
  const [recentSearches, setRecentSearches] = useState<string[]>(() => readRecentSearches());

  const loadMoreRef = useRef<HTMLDivElement | null>(null);
  const resultsRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const seasonalTrackRef = useRef<HTMLDivElement | null>(null);
  const seasonalCardRefs = useRef<Array<HTMLDivElement | null>>([]);
  const programmaticScrollUntilRef = useRef(0);
  const seasonalScrollTimerRef = useRef<number | null>(null);
  const filterDidMountRef = useRef(false);
  const hasRestoredScrollRef = useRef(false);

  useEffect(() => {
    if (searchQuery === debouncedQuery) return;
    if (!searchQuery.trim()) {
      setDebouncedQuery(searchQuery);
      return;
    }
    const timer = window.setTimeout(() => setDebouncedQuery(searchQuery), 160);
    return () => window.clearTimeout(timer);
  }, [searchQuery, debouncedQuery]);

  useEffect(() => {
    try {
      window.sessionStorage.setItem(
        SPECIALS_STATE_KEY,
        JSON.stringify({
          searchQuery,
          selectedCategory,
          selectedAisle,
          selectedShop,
          selectedBrand,
          sortBy,
          onSpecialOnly,
          vatZeroOnly,
          combosOnly,
          hideEnded,
          visibleLimit,
        })
      );
    } catch {
      // ignore quota
    }
  }, [
    searchQuery,
    selectedCategory,
    selectedAisle,
    selectedShop,
    selectedBrand,
    sortBy,
    onSpecialOnly,
    vatZeroOnly,
    combosOnly,
    hideEnded,
    visibleLimit,
  ]);

  useEffect(() => {
    if (!verifiedOnly || catalogue.length < 200) return;
    let cancelled = false;
    const storeKeys = SHOPS.map((shop) => shop.key);
    void Promise.all(
      storeKeys.map(async (store) => [store, await loadHistoryShard(store)] as const)
    ).then((entries) => {
      if (cancelled) return;
      const shards: Partial<Record<ShopKey, HistoryShard | null>> = {};
      for (const [store, shard] of entries) {
        shards[store] = shard;
      }
      const storeValidUntil: Partial<Record<ShopKey, string>> = {};
      if (catalogueMeta?.shops) {
        for (const store of storeKeys) {
          const expiry = catalogueMeta.shops[store]?.validUntil;
          if (expiry) storeValidUntil[store] = expiry;
        }
      }
      const deals = rankRealDeals(catalogue, shards, getJhbTodayIso(), {
        maxTotal: Infinity,
        maxPerStore: Infinity,
        storeValidUntil,
      });
      setVerifiedIds(new Set(deals.map((deal) => deal.product.id)));
    });
    return () => {
      cancelled = true;
    };
  }, [verifiedOnly, catalogue, catalogueMeta]);

  useEffect(() => {
    let savedY = 0;
    try {
      savedY = parseSavedScrollY(window.sessionStorage.getItem(SPECIALS_SCROLL_KEY));
    } catch {
      savedY = 0;
    }
    if (
      !shouldRestoreSpecialsScroll({
        savedY,
        alreadyRestored: hasRestoredScrollRef.current,
        catalogueLength: catalogue.length,
        catalogueStatus,
      })
    ) {
      return;
    }
    hasRestoredScrollRef.current = true;
    let raf1 = 0;
    let raf2 = 0;
    raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => {
        const scrollEl = document.getElementById('scroll-area');
        scrollEl?.scrollTo({top: savedY, behavior: 'auto'});
      });
    });
    return () => {
      if (raf1) cancelAnimationFrame(raf1);
      if (raf2) cancelAnimationFrame(raf2);
    };
  }, [catalogue.length, catalogueStatus]);

  useEffect(() => {
    const scrollEl = document.getElementById('scroll-area');
    if (!scrollEl) return;
    let scrollTimer: ReturnType<typeof setTimeout> | null = null;
    const onScroll = () => {
      if (scrollTimer) return;
      scrollTimer = setTimeout(() => {
        scrollTimer = null;
        const y = Math.round(scrollEl.scrollTop);
        setScrollDepthY(y);
        try {
          window.sessionStorage.setItem(SPECIALS_SCROLL_KEY, String(y));
        } catch {
          // ignore
        }
      }, 200);
    };
    scrollEl.addEventListener('scroll', onScroll, {passive: true});
    return () => {
      scrollEl.removeEventListener('scroll', onScroll);
      if (scrollTimer) clearTimeout(scrollTimer);
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        isSearchShortcutEvent({
          key: e.key,
          ctrlKey: e.ctrlKey,
          metaKey: e.metaKey,
          altKey: e.altKey,
          targetTagName: target?.tagName,
          isContentEditable: target?.isContentEditable,
          isComposing: e.isComposing,
        })
      ) {
        e.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
      } else if (e.key === 'Escape' && document.activeElement === searchInputRef.current) {
        if (searchQuery) {
          setSearchQuery('');
          setDebouncedQuery('');
        } else {
          searchInputRef.current?.blur();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [searchQuery]);

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  const applyLiveCataloguesResponse = useCallback((res: StoreCataloguesApiResponse) => {
    if (typeof res.refreshedAt === 'string' && res.refreshedAt) {
      setFlyerRefreshedAt(res.refreshedAt);
    }
    if (!Array.isArray(res.catalogues)) return;
    const next: Partial<Record<ShopKey, StoreCatalogueCard>> = {};
    for (const item of res.catalogues) {
      if (
        !item.storeKey ||
        ![
          'pnp',
          'shoprite',
          'spar',
          'checkers',
          'woolworths',
          'makro',
          'dischem',
          'clicks',
        ].includes(item.storeKey)
      ) {
        continue;
      }
      const validFlyers = Array.isArray(item.flyers)
        ? item.flyers.filter(
            (f) => f && typeof f.image === 'string' && /^https:\/\/[^/\s]+/i.test(f.image)
          )
        : [];
      const hasPrimary =
        typeof item.image === 'string' && /^https:\/\/[^/\s]+/i.test(item.image);
      if (validFlyers.length > 0 || hasPrimary) {
        next[item.storeKey] = {
          ...(item as unknown as StoreCatalogueCard),
          ...(validFlyers.length > 0 ? {flyers: validFlyers} : {}),
        };
      }
    }
    if (Object.keys(next).length > 0) setLiveByStore(next);
  }, []);

  const handleRefreshFlyers = useCallback(async () => {
    if (isRefreshingFlyers) return;
    setIsRefreshingFlyers(true);
    try {
      const res = await postApiJson<StoreCataloguesApiResponse>('/api/store-catalogues/refresh', {});
      applyLiveCataloguesResponse(res);
    } catch {
      try {
        const res = await getApiJson<StoreCataloguesApiResponse>('/api/store-catalogues?refresh=1');
        applyLiveCataloguesResponse(res);
      } catch {
        // Offline keeps built-in catalogues
      }
    } finally {
      setIsRefreshingFlyers(false);
    }
  }, [applyLiveCataloguesResponse, isRefreshingFlyers]);

  useEffect(() => {
    let cancelled = false;
    getApiJson<StoreCataloguesApiResponse>('/api/store-catalogues')
      .then((res) => {
        if (!cancelled) applyLiveCataloguesResponse(res);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [applyLiveCataloguesResponse]);

  const mergedCatalogues: MergedStoreCatalogue[] = useMemo(() => {
    const {isoDate: todayIso} = getJohannesburgTimeParts(now);
    return CATALOGUES.map((baseCat) => {
      const liveCat = baseCat.storeKey ? liveByStore[baseCat.storeKey] : undefined;
      const shopMeta = baseCat.storeKey ? catalogueMeta?.shops[baseCat.storeKey] : undefined;
      const freshness = shopMeta?.validUntil ? getShopFreshness(shopMeta) : null;
      const freshLabel = freshness
        ? freshness.ended
          ? EXPIRED_SHOP_NOTICE
          : freshness.label
        : baseCat.validLabel;
      const expiresOn = shopMeta?.validUntil || liveCat?.expiresOn || baseCat.expiresOn;

      const rawLive: StoreFlyerSlide[] = liveCat
        ? liveCat.flyers && liveCat.flyers.length > 0
          ? liveCat.flyers
          : liveCat.image
            ? [{title: liveCat.title, validLabel: liveCat.validLabel, image: liveCat.image, expiresOn: liveCat.expiresOn}]
            : []
        : [];
      const activeLive = freshness?.ended
        ? []
        : rawLive.filter((s) => !failedCoverUrls[s.image] && isFlyerSlideActive(s, todayIso));

      const rawBase: StoreFlyerSlide[] =
        baseCat.flyers && baseCat.flyers.length > 0
          ? baseCat.flyers
          : baseCat.image
            ? [{title: baseCat.title, validLabel: baseCat.validLabel, image: baseCat.image, expiresOn: baseCat.expiresOn}]
            : [];
      const activeBase = freshness?.ended
        ? []
        : rawBase.filter((s) => !failedCoverUrls[s.image] && isFlyerSlideActive(s, todayIso));

      const slides = activeLive.length > 0 ? activeLive : activeBase;
      const primary = slides[0];
      return {
        ...baseCat,
        title: freshness?.ended ? EXPIRED_SHOP_NOTICE : primary?.title || baseCat.title,
        validLabel: freshness?.ended ? EXPIRED_SHOP_NOTICE : primary?.validLabel || freshLabel,
        image: freshness?.ended ? undefined : primary?.image,
        expiresOn,
        slides,
        shopEndedLabel: freshness?.ended ? EXPIRED_SHOP_NOTICE : undefined,
      };
    });
  }, [liveByStore, failedCoverUrls, now, catalogueMeta]);

  const activeSeasonalRows = useMemo(() => getActiveRows(now), [now]);
  const seasonalSlides = useMemo(
    () => buildSeasonalCarouselSlides(activeSeasonalRows, confirmed18Plus),
    [activeSeasonalRows, confirmed18Plus]
  );
  const seasonalSections = useMemo(() => getSectionBoundaries(seasonalSlides), [seasonalSlides]);
  const clampedSeasonalIdx = clampCarouselIndex(seasonalSlideIdx, seasonalSlides.length);
  const activeSeasonalSlide = seasonalSlides[clampedSeasonalIdx] ?? null;

  const seasonalOffersMap = useMemo(() => {
    const todayIso = getJhbTodayIso();
    const map = new Map<string, IndexedProduct[]>();
    const queryCache = new Map<string, IndexedProduct[]>();
    const activeCatalogue = catalogue.filter(
      (p) => !isShopCatalogueExpired(catalogueMeta?.shops[p.store], todayIso)
    );
    for (const row of activeSeasonalRows) {
      for (const card of row.cards) {
        let offers = queryCache.get(card.query);
        if (offers === undefined) {
          const res = searchSingleItemComparison(card.query, activeCatalogue, ownedCards);
          if (res) {
            const perStoreOffers = res.perStore
              .map((s) => s.best)
              .filter((p): p is IndexedProduct => Boolean(p));
            if (perStoreOffers.length > 1) offers = perStoreOffers;
            else {
              const seen = new Set(perStoreOffers.map((p) => p.id));
              offers = [...perStoreOffers, ...res.allMatches.filter((p) => !seen.has(p.id)).slice(0, 3)];
            }
          } else {
            offers = [];
          }
          queryCache.set(card.query, offers);
        }
        map.set(`${row.id}:${card.title}`, offers);
      }
    }
    return map;
  }, [activeSeasonalRows, catalogue, catalogueMeta, ownedCards]);

  const hasActiveSearch = Boolean(searchQuery.trim() || deferredSearchQuery.trim());
  const isSeasonalAutoPaused = seasonalHoverPaused || seasonalManualPaused || hasActiveSearch;
  useEffect(() => {
    if (isSeasonalAutoPaused) return;
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
    const storeTimer = window.setInterval(() => {
      if (document.visibilityState === 'visible') setSeasonalCycleTick((n) => (n + 1) % 1200);
    }, 1800);
    const slideTimer =
      seasonalSlides.length > 1
        ? window.setInterval(() => {
            if (document.visibilityState === 'visible') {
              setSeasonalSlideIdx((idx) => stepCarouselIndex(idx, 1, seasonalSlides.length));
            }
          }, 4800)
        : null;
    return () => {
      window.clearInterval(storeTimer);
      if (slideTimer !== null) window.clearInterval(slideTimer);
    };
  }, [isSeasonalAutoPaused, seasonalSlides.length]);

  useEffect(() => {
    const track = seasonalTrackRef.current;
    const cardEl = seasonalCardRefs.current[clampedSeasonalIdx];
    if (!track || !cardEl) return;
    const reduced =
      typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    programmaticScrollUntilRef.current = Date.now() + 550;
    track.scrollTo({left: Math.max(0, cardEl.offsetLeft), behavior: reduced ? 'auto' : 'smooth'});
  }, [clampedSeasonalIdx]);

  const handleSeasonalTrackScroll = useCallback(() => {
    if (Date.now() < programmaticScrollUntilRef.current) return;
    if (seasonalScrollTimerRef.current !== null) window.clearTimeout(seasonalScrollTimerRef.current);
    seasonalScrollTimerRef.current = window.setTimeout(() => {
      const track = seasonalTrackRef.current;
      if (!track) return;
      let nearestIdx = 0;
      let nearestDist = Infinity;
      for (let i = 0; i < seasonalSlides.length; i++) {
        const el = seasonalCardRefs.current[i];
        if (!el) continue;
        const dist = Math.abs(el.offsetLeft - track.scrollLeft);
        if (dist < nearestDist) {
          nearestDist = dist;
          nearestIdx = i;
        }
      }
      setSeasonalSlideIdx((prev) => (prev === nearestIdx ? prev : nearestIdx));
    }, 110);
  }, [seasonalSlides.length]);

  useEffect(() => {
    return () => {
      if (seasonalScrollTimerRef.current !== null) window.clearTimeout(seasonalScrollTimerRef.current);
    };
  }, []);

  const hasAnyActiveCatalogueImage = useMemo(
    () => mergedCatalogues.some((cat) => cat.slides.length > 0),
    [mergedCatalogues]
  );

  const watchedQueries = useMemo(() => watchedItems.map((w) => w.query.toLowerCase()), [watchedItems]);
  const isProductWatched = useCallback(
    (prod: IndexedProduct) =>
      watchedQueries.some(
        (q) =>
          prod.lowerName === q ||
          q.split(/\s+/).every((tok) => tok.length > 1 && prod.lowerName.includes(tok))
      ),
    [watchedQueries]
  );

  const inferredAisle = useMemo(
    () => inferAisleForQuery(deferredSearchQuery, catalogue),
    [deferredSearchQuery, catalogue]
  );
  const inferredAisleLabel = useMemo(
    () => (inferredAisle ? CATEGORIES.find((c) => c.key === inferredAisle)?.shortLabel || null : null),
    [inferredAisle]
  );

  const granularAisleOptions = useMemo(() => {
    if (selectedCategory === 'all') return [];
    const q = deferredSearchQuery.trim().toLowerCase();
    const tokens = q ? q.split(/\s+/).filter(Boolean) : [];
    const todayIso = getJhbTodayIso();
    const shopMetas = catalogueMeta?.shops;
    const counts = new Map<string, number>();

    for (const item of catalogue) {
      if (item.category !== selectedCategory) continue;
      if (selectedShop !== 'all' && item.store !== selectedShop) continue;
      if (onSpecialOnly && !isItemOnSpecial(item)) continue;
      if (vatZeroOnly && !isVatZeroRatedItem(item)) continue;
      if (combosOnly && !item.combo.isCombo) continue;
      if (selectedBrand !== 'all' && !itemMatchesBrand(item, selectedBrand)) continue;
      if (isShopCatalogueExpired(shopMetas?.[item.store], todayIso)) continue;
      if (hideEnded) {
        const until = item.validUntil || shopMetas?.[item.store]?.validUntil || '';
        if (until && until < todayIso) continue;
      }
      if (tokens.length > 0) {
        const barcodeDigits = q.replace(/\D+/g, '');
        const isBarcodeQuery =
          /^\d{6,14}$/.test(q) ||
          (tokens.length === 1 && barcodeDigits.length >= 6 && barcodeDigits.length <= 14 && barcodeDigits === q);
        const matchesEan =
          isBarcodeQuery && Boolean(item.eans?.some((ean) => ean === barcodeDigits || ean.includes(barcodeDigits)));
        if (!matchesEan && !tokens.every((tok) => item.lowerName.includes(tok))) continue;
      }
      counts.set(item.aisleKey, (counts.get(item.aisleKey) || 0) + 1);
    }

    const defined = getGranularAislesForCategory(selectedCategory);
    const config = CATEGORY_AISLE_MAP[selectedCategory];
    const options: Array<{key: string; label: string; count: number}> = [];
    for (const sub of defined) {
      const count = counts.get(sub.key) || 0;
      if (count > 0) options.push({key: sub.key, label: sub.label, count});
    }
    if (config) {
      const defCount = counts.get(config.defaultAisleKey) || 0;
      if (defCount > 0) {
        options.push({key: config.defaultAisleKey, label: `Other ${config.defaultAisleLabel}`, count: defCount});
      }
    }
    return options;
  }, [catalogue, catalogueMeta, selectedCategory, selectedShop, selectedBrand, onSpecialOnly, vatZeroOnly, combosOnly, hideEnded, deferredSearchQuery]);

  const catalogueById = useMemo(() => {
    const map = new Map<string, IndexedProduct>();
    for (const item of catalogue) map.set(item.id, item);
    return map;
  }, [catalogue]);

  const topCategorySuggestions = useMemo(() => getTopCategorySuggestions(), []);

  const workerFilters = useMemo<WorkerSearchFilters>(() => {
    const shopValidUntil: Partial<Record<ShopKey, string>> = {};
    const metas = catalogueMeta?.shops;
    if (metas) {
      for (const [k, m] of Object.entries(metas)) {
        if (m?.validUntil) shopValidUntil[k as ShopKey] = m.validUntil;
      }
    }
    return {
      selectedShop,
      selectedCategory,
      selectedAisle,
      onSpecialOnly,
      vatZeroOnly,
      combosOnly,
      hideEnded,
      todayIso: getJhbTodayIso(),
      shopValidUntil,
    };
  }, [catalogueMeta, selectedShop, selectedCategory, selectedAisle, onSpecialOnly, vatZeroOnly, combosOnly, hideEnded]);

  const workerSearch = useSpecialsSearchWorker({
    catalogue,
    query: deferredSearchQuery,
    suggestionQuery: searchQuery,
    filters: workerFilters,
  });

  const saveRecentSearch = useCallback((rawQuery: string) => {
    const trimmed = rawQuery.trim();
    if (!trimmed) return;
    setRecentSearches((prev) => persistRecentSearches(addRecentSearch(trimmed, prev)));
  }, []);

  const handleClearRecentSearches = useCallback(() => {
    clearRecentSearches();
    setRecentSearches([]);
  }, []);

  const {productsBeforeBrand, fuzzyUsedQuery} = useMemo(() => {
    const q = deferredSearchQuery.trim().toLowerCase();
    const tokens = q ? q.split(/\s+/).filter(Boolean) : [];
    const isBarcodeQuery = /^\d{6,14}$/.test(q);

    const workerMatches: IndexedProduct[] = [];
    if (workerSearch.matchedIds) {
      for (const id of workerSearch.matchedIds) {
        const item = catalogueById.get(id);
        if (item) workerMatches.push(item);
      }
    }

    if (!q) {
      return {productsBeforeBrand: workerMatches, fuzzyUsedQuery: null};
    }

    const getFallbackPool = (ignoreCategory = false) => {
      const todayIso = getJhbTodayIso();
      const shopMetas = catalogueMeta?.shops;
      return catalogue.filter((item) => {
        if (selectedShop !== 'all' && item.store !== selectedShop) return false;
        if (isShopCatalogueExpired(shopMetas?.[item.store], todayIso)) return false;
        if (!ignoreCategory) {
          if (selectedCategory !== 'all' && item.category !== selectedCategory) return false;
          if (selectedCategory !== 'all' && selectedAisle !== 'all' && item.aisleKey !== selectedAisle) return false;
        }
        if (onSpecialOnly && !isItemOnSpecial(item)) return false;
        if (vatZeroOnly && !isVatZeroRatedItem(item)) return false;
        if (combosOnly && !item.combo.isCombo) return false;
        if (hideEnded) {
          const until = item.validUntil || shopMetas?.[item.store]?.validUntil || '';
          if (until && until < todayIso) return false;
        }
        return true;
      });
    };

    const eanMatches = isBarcodeQuery
      ? workerMatches.filter((item) => item.eans?.some((ean) => ean === q || ean.includes(q)))
      : [];

    let effectiveQuery = deferredSearchQuery.trim();
    let parsedQuery = parseSingleQuery(effectiveQuery);
    let candidatePool = workerMatches;
    let corrected: string | null = null;

    if (candidatePool.length === 0 && eanMatches.length === 0) {
      const tryPool = (ignoreCategory: boolean) => {
        const basePool = getFallbackPool(ignoreCategory);
        const matchAllTokens = (activeTokens: string[]) =>
          activeTokens.length === 0
            ? []
            : basePool.filter((item) => activeTokens.every((tk) => item.lowerName.includes(tk)));

        // Allow size-parsed queries like "2l milk" to match items written "Milk 2 L"
        let hits = parsedQuery.tokens.length > 0 ? matchAllTokens(parsedQuery.tokens) : [];
        let nextCorrected: string | null = null;
        let nextEffectiveQuery = effectiveQuery;
        let nextParsed = parsedQuery;

        // Keep fuzzy fallback when neither exact/EAN nor token matching finds anything
        if (hits.length === 0 && tokens.length > 0) {
          const fuzzy = suggestFuzzyTokenCorrections(tokens, catalogue);
          if (fuzzy.changed) {
            const fuzzyHits = matchAllTokens(fuzzy.correctedTokens);
            if (fuzzyHits.length > 0) {
              hits = fuzzyHits;
              nextCorrected = fuzzy.correctedTokens.join(' ');
              nextEffectiveQuery = nextCorrected;
              nextParsed = parseSingleQuery(nextEffectiveQuery);
            }
          }
        }
        return {hits, nextCorrected, nextEffectiveQuery, nextParsed};
      };

      let attempt = tryPool(false);
      if (attempt.hits.length === 0 && selectedCategory !== 'all') {
        attempt = tryPool(true);
      }
      candidatePool = attempt.hits;
      corrected = attempt.nextCorrected;
      effectiveQuery = attempt.nextEffectiveQuery;
      parsedQuery = attempt.nextParsed;
    }

    const scoredProducts =
      candidatePool.length > 0 && parsedQuery.tokens.length > 0
        ? scoreCandidatesForQuery(parsedQuery, candidatePool, false, ownedCards).map((s) => s.c)
        : candidatePool;

    // Pin exact/partial barcode EAN matches first, then append ranked query matches without duplicates
    const seen = new Set<string>();
    const combined: IndexedProduct[] = [];
    for (const item of eanMatches) {
      if (!seen.has(item.id)) {
        seen.add(item.id);
        combined.push(item);
      }
    }
    const rankedList = scoredProducts.length > 0 ? scoredProducts : candidatePool;
    for (const item of rankedList) {
      if (!seen.has(item.id)) {
        seen.add(item.id);
        combined.push(item);
      }
    }

    return {productsBeforeBrand: combined, fuzzyUsedQuery: corrected};
  }, [
    workerSearch.matchedIds,
    catalogueById,
    catalogue,
    catalogueMeta,
    deferredSearchQuery,
    selectedCategory,
    selectedAisle,
    selectedShop,
    onSpecialOnly,
    vatZeroOnly,
    combosOnly,
    hideEnded,
    ownedCards,
  ]);

  const showBrandChips =
    deferredSearchQuery.trim().length > 0 ||
    selectedCategory !== 'all' ||
    selectedShop !== 'all' ||
    onSpecialOnly ||
    vatZeroOnly ||
    combosOnly ||
    selectedBrand !== 'all';

  const topBrands = useMemo(() => {
    if (!showBrandChips || productsBeforeBrand.length === 0) return [];
    const slice = productsBeforeBrand.length > 4500 ? productsBeforeBrand.slice(0, 4500) : productsBeforeBrand;
    return extractTopBrands(slice, 10, 2);
  }, [showBrandChips, productsBeforeBrand]);

  const filteredProducts = useMemo(() => {
    const branded =
      selectedBrand !== 'all'
        ? productsBeforeBrand.filter((item) => itemMatchesBrand(item, selectedBrand))
        : productsBeforeBrand;
    const base = verifiedOnly
      ? verifiedIds
        ? branded.filter((item) => verifiedIds.has(item.id))
        : []
      : branded;
    const hasQuery = deferredSearchQuery.trim().length > 0;
    if (sortBy === 'best' && hasQuery) {
      return base;
    }
    const sorted = [...base];
    if (sortBy === 'best' || sortBy === 'p-asc') {
      sorted.sort((a, b) => getSingleUnitPrice(a, ownedCards) - getSingleUnitPrice(b, ownedCards) || a.price - b.price);
    } else if (sortBy === 'p-desc') {
      sorted.sort((a, b) => getSingleUnitPrice(b, ownedCards) - getSingleUnitPrice(a, ownedCards) || b.price - a.price);
    } else if (sortBy === 'u-asc') {
      sorted.sort((a, b) => {
        const aHas = a.unitPrice ? 0 : 1;
        const bHas = b.unitPrice ? 0 : 1;
        if (aHas !== bHas) return aHas - bHas;
        const aCost = a.unitPrice ? getEffectiveUnitCost(a, ownedCards) : getSingleUnitPrice(a, ownedCards);
        const bCost = b.unitPrice ? getEffectiveUnitCost(b, ownedCards) : getSingleUnitPrice(b, ownedCards);
        return aCost - bCost || a.price - b.price;
      });
    } else if (sortBy === 's-asc') sorted.sort((a, b) => a.name.localeCompare(b.name));
    else if (sortBy === 's-desc') sorted.sort((a, b) => b.name.localeCompare(a.name));
    else if (sortBy === 'v') {
      sorted.sort(
        (a, b) =>
          getProductSavingAmount(b, ownedCards) - getProductSavingAmount(a, ownedCards) ||
          getSingleUnitPrice(a, ownedCards) - getSingleUnitPrice(b, ownedCards)
      );
    }
    return sorted;
  }, [productsBeforeBrand, selectedBrand, verifiedOnly, verifiedIds, sortBy, ownedCards, deferredSearchQuery]);

  useEffect(() => {
    if (!filterDidMountRef.current) {
      filterDidMountRef.current = true;
      return;
    }
    setVisibleLimit(SPECIALS_PAGE_SIZE);
  }, [deferredSearchQuery, selectedCategory, selectedAisle, selectedShop, selectedBrand, onSpecialOnly, verifiedOnly, verifiedIds, vatZeroOnly, combosOnly, hideEnded, sortBy]);

  const visibleProducts = useMemo(() => filteredProducts.slice(0, visibleLimit), [filteredProducts, visibleLimit]);

  useEffect(() => {
    if (visibleLimit >= filteredProducts.length) return;
    const sentinel = loadMoreRef.current;
    if (!sentinel || typeof IntersectionObserver === 'undefined') return;
    let active = true;
    let pendingBatch = false;
    const observer = new IntersectionObserver(
      (entries) => {
        if (pendingBatch || !entries.some((entry) => entry.isIntersecting)) {
          return;
        }
        pendingBatch = true;
        void waitForCurrentImageBatch(2500).then(() => {
          if (!active) return;
          setVisibleLimit((prev) =>
            getNextSpecialsLimit(prev, SPECIALS_PAGE_SIZE, filteredProducts.length)
          );
          pendingBatch = false;
        });
      },
      {rootMargin: '200px 0px'}
    );
    observer.observe(sentinel);
    return () => {
      active = false;
      observer.disconnect();
    };
  }, [visibleLimit, filteredProducts.length]);


  const jumpToSearchResults = (rawQuery = searchQuery) => {
    setSearchQuery(rawQuery);
    setDebouncedQuery(rawQuery);
    const trimmed = rawQuery.trim();
    if (trimmed) {
      saveRecentSearch(trimmed);
      // Count search only — never send the search query text itself
      trackEvent('search_run');
      const targetAisle = inferAisleForQuery(trimmed, catalogue);
      if (targetAisle) onSelectCategoryChunk?.(targetAisle);
    }
    searchInputRef.current?.blur();
    requestAnimationFrame(() => resultsRef.current?.scrollIntoView({behavior: 'smooth', block: 'start'}));
  };

  const resetAllFilters = useCallback(() => {
    setSearchQuery('');
    setSelectedCategory('all');
    setSelectedAisle('all');
    setSelectedShop('all');
    setSelectedBrand('all');
    setSortBy('best');
    setOnSpecialOnly(false);
    setVerifiedOnly(false);
    setVatZeroOnly(false);
    setCombosOnly(false);
    setHideEnded(true);
  }, []);

  return {
    dataSaverImages,
    searchQuery,
    setSearchQuery,
    debouncedQuery,
    setDebouncedQuery,
    deferredSearchQuery,
    selectedCategory,
    setSelectedCategory,
    selectedAisle,
    setSelectedAisle,
    selectedShop,
    setSelectedShop,
    selectedBrand,
    setSelectedBrand,
    sortBy,
    setSortBy,
    onSpecialOnly,
    setOnSpecialOnly,
    verifiedOnly,
    setVerifiedOnly,
    verifiedLoading: verifiedOnly && verifiedIds === null,
    vatZeroOnly,
    setVatZeroOnly,
    combosOnly,
    setCombosOnly,
    hideEnded,
    setHideEnded,
    visibleLimit,
    setVisibleLimit,
    now,
    failedCoverUrls,
    setFailedCoverUrls,
    seasonalSlideIdx,
    setSeasonalSlideIdx,
    seasonalCycleTick,
    manualStoreOffsets,
    setManualStoreOffsets,
    seasonalManualPaused,
    setSeasonalManualPaused,
    setSeasonalHoverPaused,
    setConfirmed18Plus,
    scrollDepthY,
    flyerRefreshedAt,
    isRefreshingFlyers,
    loadMoreRef,
    resultsRef,
    searchInputRef,
    seasonalTrackRef,
    seasonalCardRefs,
    mergedCatalogues,
    seasonalSlides,
    seasonalSections,
    clampedSeasonalIdx,
    activeSeasonalSlide,
    seasonalOffersMap,
    hasAnyActiveCatalogueImage,
    isProductWatched,
    inferredAisle,
    inferredAisleLabel,
    granularAisleOptions,
    fuzzyUsedQuery,
    topBrands,
    filteredProducts,
    visibleProducts,
    handleRefreshFlyers,
    handleSeasonalTrackScroll,
    jumpToSearchResults,
    resetAllFilters,
    hasActiveSearch,
    recentSearches,
    saveRecentSearch,
    handleClearRecentSearches,
    autocompleteSuggestions: workerSearch.suggestions,
    topCategorySuggestions,
  };
}
