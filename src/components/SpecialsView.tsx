import {
  ArrowRight,
  Bell,
  BellRing,
  CalendarClock,
  Check,
  ChevronRight,
  Clock,
  ExternalLink,
  Plus,
  Scale,
  ScanBarcode,
  Search,
  ShieldCheck,
  Store,
  Tag,
  TrendingDown,
  X,
} from 'lucide-react';
import {useEffect, useMemo, useRef, useState} from 'react';
import {
  CATEGORIES,
  COMING_SOON_SHOPS,
  SHOPS,
} from '../data/categories';
import {CATEGORY_FALLBACK_TILES} from '../data/tileFallbacks';
import {getApiJson} from '../lib/api';
import {formatZar, getShopFreshness} from '../lib/format';
import {t} from '../lib/i18n';
import {writeLastViewedCategory} from '../lib/tillSlipCache';
import {
  getProxyImageUrl,
  isImageBackendUnavailable,
  prefetchProductImages,
  useDataSaverImages,
} from '../lib/productImages';
import {
  ALL_LOYALTY_CARDS,
  CATEGORY_AISLE_MAP,
  formatEffectiveUnitPrice,
  getEffectivePrice,
  getGranularAislesForCategory,
  inferAisleForQuery,
  searchSingleItemComparison,
} from '../lib/matcher';
import {
  buildCrossStoreIndex,
  findCheaperStoreAlternative,
  getProductDiscountInfo,
  isProductMatchingWatchedList,
  matchesTimingFilter,
  sortSpecialsProducts,
} from '../lib/specialsDeals';
import type {
  CatalogueMeta,
  CategoryKey,
  DealTimingFilter,
  IndexedProduct,
  LanguageCode,
  LoyaltyCardKey,
  ShopKey,
  SortOption,
  WatchedItem,
} from '../types/grocery';
import {ItemTile} from './ItemTile';
import {LazyImage} from './LazyImage';
import {ShopLogo} from './ShopLogo';

export interface StoreCatalogueCard {
  storeKey?: ShopKey;
  store: string;
  title: string;
  validLabel: string;
  url: string;
  color: string;
  image?: string;
  expiresOn?: string; // Inclusive YYYY-MM-DD in Africa/Johannesburg
  limitedBadge?: string;
}

export const CATALOGUES: StoreCatalogueCard[] = [
  {
    storeKey: 'pnp',
    store: 'Pick n Pay',
    title: 'Pick n Pay Weekly Specials',
    validLabel: '30 Nov – 6 Dec 2026',
    url: 'https://www.pnp.co.za',
    color: '#003876',
    image: '/catalogue-pnp.jpg',
    expiresOn: '2026-12-06',
  },
  {
    storeKey: 'shoprite',
    store: 'Shoprite',
    title: 'Christmas Guaranteed With Our Low Prices',
    validLabel: '23 Nov – 6 Dec 2026',
    url: 'https://www.shoprite.co.za',
    color: '#D9261C',
    image: '/catalogue-shoprite.webp',
    expiresOn: '2026-12-06',
  },
  {
    storeKey: 'checkers',
    store: 'Checkers',
    title: 'Month End Promotion',
    validLabel: '23 Nov – 6 Dec 2026',
    url: 'https://www.checkers.co.za',
    color: '#007B7F',
    image: '/catalogue-checkers.webp',
    expiresOn: '2026-12-06',
  },
  {
    storeKey: 'woolworths',
    store: 'Woolworths',
    title: 'Daily Difference',
    validLabel: '23 Nov – 6 Dec 2026',
    url: 'https://www.woolworths.co.za/content/look/wconnect-store-catalogue/_/A-cmp216143',
    color: '#18181B',
    image: '/catalogue-woolworths.jpg',
    expiresOn: '2026-12-06',
  },
  {
    storeKey: 'makro',
    store: 'Makro',
    title: 'From Start to Festive',
    validLabel: '1 – 15 Dec 2026',
    url: 'https://www.makro.co.za',
    color: '#004B93',
    image: '/catalogue-makro.jpg',
    expiresOn: '2026-12-15',
  },
];

export interface SeasonalCardItem {
  title: string;
  query: string;
  sublabel?: string;
}

export interface SeasonalRowConfig {
  id:
    | 'weekend-braai'
    | 'weekend-drinks'
    | 'festive-season'
    | 'payday-stock-up'
    | 'midweek-basics';
  heading: string;
  requires18Plus?: boolean;
  cards: SeasonalCardItem[];
}

export const SEASONAL_ROWS: SeasonalRowConfig[] = [
  {
    id: 'weekend-braai',
    heading: 'Weekend braai',
    cards: [
      {title: 'Boerewors', query: 'boerewors'},
      {title: 'Chicken braai packs', query: 'chicken braaipack'},
      {title: 'Lamb chops', query: 'lamb chops'},
      {title: 'Charcoal / briquettes', query: 'briquettes'},
      {title: 'Braai spice', query: 'braai spice'},
      {title: 'Rolls', query: 'hotdog rolls'},
      {title: 'Cold drinks', query: 'cold drinks'},
    ],
  },
  {
    id: 'weekend-drinks',
    heading: 'Weekend drinks',
    requires18Plus: true,
    cards: [
      {
        title: 'Beer',
        query: 'beer',
        sublabel: '18+ only. Please drink responsibly.',
      },
      {
        title: 'Cider',
        query: 'cider',
        sublabel: '18+ only. Please drink responsibly.',
      },
      {
        title: 'Wine',
        query: 'wine 750ml',
        sublabel: '18+ only. Please drink responsibly.',
      },
      {
        title: 'Mixers',
        query: 'schweppes',
        sublabel: '18+ only. Please drink responsibly.',
      },
    ],
  },
  {
    id: 'festive-season',
    heading: 'Festive season',
    cards: [
      {title: 'Gammon / ham', query: 'gammon'},
      {title: 'Turkey', query: 'turkey'},
      {title: 'Trimmings', query: 'chutney'},
      {title: 'Desserts', query: 'custard 1kg'},
      {title: 'Snacks', query: 'chips'},
      {title: 'Braai for the holidays', query: 'boerewors'},
    ],
  },
  {
    id: 'payday-stock-up',
    heading: 'Payday stock-up',
    cards: [
      {title: 'Staples', query: 'staples'},
      {title: 'Bulk rice / maize meal', query: 'long grain rice'},
      {title: 'Oil', query: 'sunflower oil'},
      {title: 'Toilet paper', query: 'toilet paper'},
    ],
  },
  {
    id: 'midweek-basics',
    heading: 'Midweek basics',
    cards: [
      {title: 'Bread', query: 'bread'},
      {title: 'Milk', query: 'milk'},
      {title: 'Eggs', query: 'eggs'},
      {title: 'Tinned food', query: 'baked beans'},
    ],
  },
];

function getJohannesburgTimeParts(date: Date): {
  year: number;
  month: number;
  day: number;
  weekday: string;
  hour: number;
  minute: number;
  daysInMonth: number;
  isoDate: string;
} {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Africa/Johannesburg',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date);

  const byType = new Map(parts.map((p) => [p.type, p.value]));
  const year = Number(byType.get('year'));
  const month = Number(byType.get('month'));
  const day = Number(byType.get('day'));
  const weekday = byType.get('weekday') || 'Mon';
  const rawHour = Number(byType.get('hour'));
  const hour = rawHour === 24 ? 0 : rawHour;
  const minute = Number(byType.get('minute'));
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const isoDate = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

  return {year, month, day, weekday, hour, minute, daysInMonth, isoDate};
}

export function isCatalogueCoverActive(
  cat: StoreCatalogueCard,
  date: Date = new Date()
): boolean {
  if (!cat.image) return false;
  if (!cat.expiresOn) return true;
  const {isoDate} = getJohannesburgTimeParts(date);
  return isoDate <= cat.expiresOn;
}

export function getActiveRows(date: Date): SeasonalRowConfig[] {
  const {month, day, weekday, hour, minute, daysInMonth} =
    getJohannesburgTimeParts(date);
  const beforeSundayCutoff =
    weekday === 'Sun' && (hour < 18 || (hour === 18 && minute === 0));

  const isWeekendBraai =
    (weekday === 'Thu' && hour >= 12) ||
    weekday === 'Fri' ||
    weekday === 'Sat' ||
    beforeSundayCutoff;

  const isWeekendDrinks =
    (weekday === 'Fri' && hour >= 12) ||
    weekday === 'Sat' ||
    beforeSundayCutoff;

  const isFestiveSeason = (month === 11 && day >= 15) || month === 12;

  const isPaydayWindow =
    (day >= 25 && day <= 28) || day >= daysInMonth - 2;

  const active: SeasonalRowConfig[] = [];

  for (const row of SEASONAL_ROWS) {
    if (row.id === 'weekend-braai' && isWeekendBraai) active.push(row);
    else if (row.id === 'weekend-drinks' && isWeekendDrinks) active.push(row);
    else if (row.id === 'festive-season' && isFestiveSeason) active.push(row);
    else if (row.id === 'payday-stock-up' && isPaydayWindow) active.push(row);
    else if (row.id === 'midweek-basics' && active.length === 0) {
      active.push(row);
    }
  }

  return active;
}

interface SpecialsViewProps {
  language: LanguageCode;
  catalogue: IndexedProduct[];
  catalogueMeta: CatalogueMeta | null;
  order: Record<string, number>;
  ownedCards?: LoyaltyCardKey[];
  watchedItems: WatchedItem[];
  showUnitPrices?: boolean;
  onToggleUnitPrices?: () => void;
  onSelectCategoryChunk?: (cat: CategoryKey) => void;
  onToggleOrder: (id: string) => void;
  onToggleWatch: (product: IndexedProduct) => void;
  onOpenProduct: (id: string) => void;
  onQuickItemShortcut: (query: string) => void;
  onOpenBarcodeScanner?: () => void;
}

const PAGE_SIZE = 48;
const SPECIALS_STATE_KEY = 'gb_za_specials_state_v1';
const SPECIALS_SCROLL_KEY = 'gb_za_specials_scroll_y';

interface SavedSpecialsFilters {
  searchQuery: string;
  selectedCategory: CategoryKey;
  selectedAisle: string;
  selectedShop: 'all' | ShopKey;
  sortBy: SortOption;
  combosOnly: boolean;
  bigDiscountsOnly: boolean;
  watchedOnly: boolean;
  timingFilter: DealTimingFilter;
  visibleLimit: number;
}

function readSavedSpecialsFilters(): SavedSpecialsFilters {
  const defaults: SavedSpecialsFilters = {
    searchQuery: '',
    selectedCategory: 'all',
    selectedAisle: 'all',
    selectedShop: 'all',
    sortBy: 'p-asc',
    combosOnly: false,
    bigDiscountsOnly: false,
    watchedOnly: false,
    timingFilter: 'all',
    visibleLimit: PAGE_SIZE,
  };
  if (typeof window === 'undefined') return defaults;
  try {
    const raw = window.sessionStorage.getItem(SPECIALS_STATE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<SavedSpecialsFilters>;
    const validCat = CATEGORIES.some((c) => c.key === parsed.selectedCategory);
    const validShop =
      parsed.selectedShop === 'all' ||
      parsed.selectedShop === 'checkers' ||
      parsed.selectedShop === 'pnp' ||
      parsed.selectedShop === 'shoprite' ||
      parsed.selectedShop === 'woolworths' ||
      parsed.selectedShop === 'makro';
    const validSort =
      parsed.sortBy === 'p-asc' ||
      parsed.sortBy === 'p-desc' ||
      parsed.sortBy === 'u-asc' ||
      parsed.sortBy === 's-asc' ||
      parsed.sortBy === 's-desc' ||
      parsed.sortBy === 'v' ||
      parsed.sortBy === 'd-pct';
    const validTiming =
      parsed.timingFilter === 'all' ||
      parsed.timingFilter === 'ending_soon' ||
      parsed.timingFilter === 'extended';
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
      sortBy: validSort ? parsed.sortBy! : 'p-asc',
      combosOnly: Boolean(parsed.combosOnly),
      bigDiscountsOnly: Boolean(parsed.bigDiscountsOnly),
      watchedOnly: Boolean(parsed.watchedOnly),
      timingFilter: validTiming ? parsed.timingFilter! : 'all',
      visibleLimit:
        typeof parsed.visibleLimit === 'number' && parsed.visibleLimit >= PAGE_SIZE
          ? parsed.visibleLimit
          : PAGE_SIZE,
    };
  } catch {
    return defaults;
  }
}

export function SpecialsView({
  language,
  catalogue,
  catalogueMeta,
  order,
  ownedCards = ALL_LOYALTY_CARDS,
  watchedItems,
  showUnitPrices,
  onToggleUnitPrices,
  onSelectCategoryChunk,
  onToggleOrder,
  onToggleWatch,
  onOpenProduct,
  onQuickItemShortcut,
  onOpenBarcodeScanner,
}: SpecialsViewProps) {
  const dataSaverImages = useDataSaverImages();
  const [localShowUnitPrices, setLocalShowUnitPrices] = useState(true);
  const unitPricesEnabled = showUnitPrices ?? localShowUnitPrices;
  const handleToggleUnitPrices = () => {
    if (onToggleUnitPrices) onToggleUnitPrices();
    else setLocalShowUnitPrices((v) => !v);
  };
  const [initialFilters] = useState<SavedSpecialsFilters>(() =>
    readSavedSpecialsFilters()
  );
  const [searchQuery, setSearchQuery] = useState(initialFilters.searchQuery);
  const [selectedCategory, setSelectedCategory] = useState<CategoryKey>(
    initialFilters.selectedCategory
  );
  const [selectedAisle, setSelectedAisle] = useState<string>(
    initialFilters.selectedAisle
  );
  const [selectedShop, setSelectedShop] = useState<'all' | ShopKey>(
    initialFilters.selectedShop
  );
  const [sortBy, setSortBy] = useState<SortOption>(initialFilters.sortBy);
  const [combosOnly, setCombosOnly] = useState(initialFilters.combosOnly);
  const [bigDiscountsOnly, setBigDiscountsOnly] = useState(
    initialFilters.bigDiscountsOnly
  );
  const [watchedOnly, setWatchedOnly] = useState(initialFilters.watchedOnly);
  const [timingFilter, setTimingFilter] = useState<DealTimingFilter>(
    initialFilters.timingFilter
  );
  const [visibleLimit, setVisibleLimit] = useState(initialFilters.visibleLimit);
  const [confirmed18Plus, setConfirmed18Plus] = useState(false);
  const [now, setNow] = useState(() => new Date());
  const [liveByStore, setLiveByStore] = useState<
    Partial<Record<ShopKey, StoreCatalogueCard>>
  >({});
  const [failedCoverUrls, setFailedCoverUrls] = useState<Record<string, true>>({});
  const [proxiedCoverUrls, setProxiedCoverUrls] = useState<Record<string, string>>({});
  const [seasonalCycleTick, setSeasonalCycleTick] = useState(0);
  const [seasonalPaused, setSeasonalPaused] = useState(false);
  const loadMoreRef = useRef<HTMLDivElement | null>(null);
  const resultsRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const filterDidMountRef = useRef(false);

  useEffect(() => {
    try {
      window.sessionStorage.setItem(
        SPECIALS_STATE_KEY,
        JSON.stringify({
          searchQuery,
          selectedCategory,
          selectedAisle,
          selectedShop,
          sortBy,
          combosOnly,
          bigDiscountsOnly,
          watchedOnly,
          timingFilter,
          visibleLimit,
        })
      );
    } catch {
      // ignore storage quota
    }
  }, [
    searchQuery,
    selectedCategory,
    selectedAisle,
    selectedShop,
    sortBy,
    combosOnly,
    bigDiscountsOnly,
    watchedOnly,
    timingFilter,
    visibleLimit,
  ]);

  useEffect(() => {
    let restored = false;
    const savedRaw = window.sessionStorage.getItem(SPECIALS_SCROLL_KEY);
    const savedY = savedRaw ? Number(savedRaw) : 0;
    if (savedY > 0 && catalogue.length > 0 && !restored) {
      restored = true;
      requestAnimationFrame(() => {
        window.scrollTo({top: savedY, behavior: 'auto'});
      });
    }

    let scrollTimer: ReturnType<typeof setTimeout> | null = null;
    const onScroll = () => {
      if (scrollTimer) return;
      scrollTimer = setTimeout(() => {
        scrollTimer = null;
        try {
          window.sessionStorage.setItem(
            SPECIALS_SCROLL_KEY,
            String(Math.round(window.scrollY))
          );
        } catch {
          // ignore
        }
      }, 200);
    };
    window.addEventListener('scroll', onScroll, {passive: true});
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (scrollTimer) clearTimeout(scrollTimer);
    };
  }, [catalogue.length]);

  useEffect(() => {
    const id = window.setInterval(() => {
      setNow(new Date());
    }, 60_000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    let cancelled = false;
    getApiJson<{catalogues?: StoreCatalogueCard[]}>('/api/store-catalogues')
      .then((res) => {
        if (cancelled || !Array.isArray(res.catalogues)) return;
        const next: Partial<Record<ShopKey, StoreCatalogueCard>> = {};
        for (const item of res.catalogues) {
          if (
            item.storeKey &&
            ['pnp', 'shoprite', 'checkers', 'woolworths', 'makro'].includes(item.storeKey) &&
            typeof item.image === 'string' &&
            /^https:\/\/[^/\s]+/i.test(item.image)
          ) {
            next[item.storeKey] = item;
          }
        }
        if (Object.keys(next).length > 0) {
          setLiveByStore(next);
        }
      })
      .catch(() => {
        // Offline or static hosting keeps built-in catalogues until expiry
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const mergedCatalogues = useMemo(
    () =>
      CATALOGUES.map((baseCat) => {
        const liveCat = baseCat.storeKey
          ? liveByStore[baseCat.storeKey]
          : undefined;
        if (
          liveCat?.image &&
          !failedCoverUrls[liveCat.image] &&
          isCatalogueCoverActive(liveCat, now)
        ) {
          const resolvedSrc = proxiedCoverUrls[liveCat.image] || liveCat.image;
          return {
            ...baseCat,
            ...liveCat,
            image: resolvedSrc,
            store: baseCat.store,
            url: baseCat.url,
            color: baseCat.color,
          };
        }
        return baseCat;
      }),
    [liveByStore, failedCoverUrls, proxiedCoverUrls, now]
  );

  const activeSeasonalRows = useMemo(() => getActiveRows(now), [now]);
  const seasonalOffersMap = useMemo(() => {
    const map = new Map<string, IndexedProduct[]>();
    const queryCache = new Map<string, IndexedProduct[]>();
    for (const row of activeSeasonalRows) {
      for (const card of row.cards) {
        let offers = queryCache.get(card.query);
        if (offers === undefined) {
          const res = searchSingleItemComparison(
            card.query,
            catalogue,
            ownedCards
          );
          if (res) {
            const perStoreOffers = res.perStore
              .map((s) => s.best)
              .filter((p): p is IndexedProduct => Boolean(p));
            if (perStoreOffers.length > 1) {
              offers = perStoreOffers;
            } else {
              const seen = new Set(perStoreOffers.map((p) => p.id));
              const extra = res.allMatches
                .filter((p) => !seen.has(p.id))
                .slice(0, 3);
              offers = [...perStoreOffers, ...extra];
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
  }, [activeSeasonalRows, catalogue, ownedCards]);

  useEffect(() => {
    if (seasonalPaused) return;
    if (
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        setSeasonalCycleTick((t) => (t + 1) % 1200);
      }
    }, 3400);
    return () => window.clearInterval(id);
  }, [seasonalPaused]);
  const hasAnyActiveCatalogueImage = useMemo(
    () =>
      mergedCatalogues.some(
        (cat) =>
          isCatalogueCoverActive(cat, now) &&
          Boolean(cat.image) &&
          !failedCoverUrls[cat.image!]
      ),
    [mergedCatalogues, now, failedCoverUrls]
  );

  const watchedQueries = useMemo(
    () => watchedItems.map((w) => w.query.toLowerCase()),
    [watchedItems]
  );

  const isProductWatched = (prod: IndexedProduct) =>
    watchedQueries.some(
      (q) =>
        prod.lowerName === q ||
        q.split(/\s+/).every((tok) => tok.length > 1 && prod.lowerName.includes(tok))
    );

  const inferredAisle = useMemo(
    () => inferAisleForQuery(searchQuery, catalogue),
    [searchQuery, catalogue]
  );

  const inferredAisleLabel = useMemo(() => {
    if (!inferredAisle) return null;
    return (
      CATEGORIES.find((c) => c.key === inferredAisle)?.shortLabel || null
    );
  }, [inferredAisle]);

  const granularAisleOptions = useMemo(() => {
    if (selectedCategory === 'all') return [];
    const q = searchQuery.trim().toLowerCase();
    const tokens = q ? q.split(/\s+/).filter(Boolean) : [];
    const counts = new Map<string, number>();

    for (const item of catalogue) {
      if (item.category !== selectedCategory) continue;
      if (selectedShop !== 'all' && item.store !== selectedShop) continue;
      if (combosOnly && !item.combo.isCombo) continue;
      if (tokens.length > 0 && !tokens.every((t) => item.lowerName.includes(t))) {
        continue;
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
        options.push({
          key: config.defaultAisleKey,
          label: `Other ${config.defaultAisleLabel}`,
          count: defCount,
        });
      }
    }
    return options;
  }, [catalogue, selectedCategory, selectedShop, combosOnly, searchQuery]);

  const crossStoreIndex = useMemo(
    () => buildCrossStoreIndex(catalogue, ownedCards, catalogueMeta),
    [catalogue, ownedCards, catalogueMeta]
  );

  const watchedMatchCount = useMemo(() => {
    if (watchedItems.length === 0) return 0;
    let count = 0;
    for (const item of catalogue) {
      if (isProductMatchingWatchedList(item, watchedItems)) count++;
    }
    return count;
  }, [catalogue, watchedItems]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const tokens = q ? q.split(/\s+/).filter(Boolean) : [];

    const filtered = catalogue.filter((item) => {
      if (selectedShop !== 'all' && item.store !== selectedShop) return false;
      if (selectedCategory !== 'all' && item.category !== selectedCategory) {
        return false;
      }
      if (
        selectedCategory !== 'all' &&
        selectedAisle !== 'all' &&
        item.aisleKey !== selectedAisle
      ) {
        return false;
      }
      if (combosOnly && !item.combo.isCombo) return false;
      if (
        bigDiscountsOnly &&
        getProductDiscountInfo(item, ownedCards).pctOff < 20
      ) {
        return false;
      }
      if (
        watchedOnly &&
        !isProductMatchingWatchedList(item, watchedItems)
      ) {
        return false;
      }
      if (
        timingFilter !== 'all' &&
        !matchesTimingFilter(item, timingFilter, catalogueMeta)
      ) {
        return false;
      }
      if (tokens.length > 0) {
        for (const t of tokens) {
          if (!item.lowerName.includes(t)) return false;
        }
      }
      return true;
    });

    return sortSpecialsProducts(filtered, sortBy, ownedCards);
  }, [
    catalogue,
    catalogueMeta,
    searchQuery,
    selectedCategory,
    selectedAisle,
    selectedShop,
    combosOnly,
    bigDiscountsOnly,
    watchedOnly,
    timingFilter,
    watchedItems,
    sortBy,
    ownedCards,
  ]);

  useEffect(() => {
    if (!filterDidMountRef.current) {
      filterDidMountRef.current = true;
      return;
    }
    setVisibleLimit(PAGE_SIZE);
  }, [
    searchQuery,
    selectedCategory,
    selectedAisle,
    selectedShop,
    combosOnly,
    bigDiscountsOnly,
    watchedOnly,
    timingFilter,
    sortBy,
  ]);

  const visibleProducts = useMemo(
    () => filteredProducts.slice(0, visibleLimit),
    [filteredProducts, visibleLimit]
  );

  useEffect(() => {
    if (dataSaverImages || catalogue.length === 0) return;
    const queue: IndexedProduct[] = [];
    const seenIds = new Set<string>();
    const pushItem = (item: IndexedProduct) => {
      if (seenIds.has(item.id)) return;
      seenIds.add(item.id);
      queue.push(item);
    };
    for (const offers of seasonalOffersMap.values()) {
      for (const offer of offers.slice(0, 3)) {
        pushItem(offer);
      }
    }
    for (const item of filteredProducts.slice(0, 24)) {
      pushItem(item);
    }
    if (queue.length > 0) {
      prefetchProductImages(queue, true);
    }
  }, [dataSaverImages, catalogue.length, seasonalOffersMap, filteredProducts]);

  const jumpToSearchResults = (rawQuery = searchQuery) => {
    const trimmed = rawQuery.trim();
    if (trimmed) {
      const targetAisle = inferAisleForQuery(trimmed, catalogue);
      if (targetAisle) {
        onSelectCategoryChunk?.(targetAisle);
      }
    }
    searchInputRef.current?.blur();
    requestAnimationFrame(() => {
      resultsRef.current?.scrollIntoView({behavior: 'smooth', block: 'start'});
    });
  };

  return (
    <div className="space-y-6 min-w-0 max-w-full">
      {/* Search & Store Filter Bar */}
      <section className="rounded-2xl bg-white dark:bg-zinc-900 p-3.5 sm:p-4 shadow-[0_2px_10px_rgba(15,23,42,0.04)] dark:shadow-none">
        <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              jumpToSearchResults();
            }}
            className="flex flex-1 min-w-0 items-center gap-1.5 rounded-full bg-zinc-100/90 dark:bg-zinc-950 p-1 pl-3.5 focus-within:ring-2 focus-within:ring-orange-600 focus-within:bg-white dark:focus-within:bg-zinc-900"
          >
            <Search
              className="pointer-events-none h-4 w-4 shrink-0 text-zinc-400"
              aria-hidden="true"
            />
            <input
              ref={searchInputRef}
              type="search"
              enterKeyHint="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t(language, 'specials_search_placeholder')}
              aria-label="Search store specials"
              className="min-h-[38px] min-w-0 flex-1 bg-transparent px-1.5 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none"
            />
            {searchQuery.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  searchInputRef.current?.focus();
                }}
                aria-label="Clear search"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-zinc-400 hover:bg-zinc-200/70 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
            <button
              type="submit"
              className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-full bg-orange-600 px-3.5 sm:px-4 text-xs font-semibold text-white hover:bg-orange-700 active:scale-[0.98] transition-colors whitespace-nowrap"
            >
              <span>Search</span>
            </button>
          </form>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              aria-label="Sort specials"
              className="min-h-[44px] w-full sm:w-auto sm:min-w-[185px] shrink-0 rounded-xl bg-zinc-100/90 dark:bg-zinc-950 px-3 text-xs font-semibold text-zinc-800 dark:text-zinc-200 focus:ring-2 focus:ring-orange-600 focus:outline-none"
            >
              <option value="p-asc">Price: Low to High</option>
              <option value="p-desc">Price: High to Low</option>
              <option value="v">Biggest Savings (R Off)</option>
              <option value="d-pct">Biggest Discounts (% Off)</option>
              <option value="u-asc">Unit Price: Best Value</option>
              <option value="s-asc">Name: A to Z</option>
              <option value="s-desc">Name: Z to A</option>
            </select>

            <select
              value={timingFilter}
              onChange={(e) => setTimingFilter(e.target.value as DealTimingFilter)}
              aria-label="Filter by deal expiry"
              className={`min-h-[44px] flex-1 sm:flex-none shrink-0 rounded-xl px-3 text-xs font-semibold focus:ring-2 focus:ring-orange-600 focus:outline-none ${
                timingFilter !== 'all'
                  ? 'bg-amber-100/90 dark:bg-amber-950/50 text-amber-900 dark:text-amber-200'
                  : 'bg-zinc-100/90 dark:bg-zinc-950 text-zinc-800 dark:text-zinc-200'
              }`}
            >
              <option value="all">All dates</option>
              <option value="ending_soon">Ending soon (≤2d)</option>
              <option value="extended">Extended (14d+)</option>
            </select>

            {onOpenBarcodeScanner && (
              <button
                type="button"
                onClick={onOpenBarcodeScanner}
                aria-label="Scan barcode for 5-store price check"
                className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl bg-orange-50 dark:bg-orange-950/45 px-3.5 text-xs font-semibold text-orange-800 dark:text-orange-200 hover:bg-orange-100 dark:hover:bg-orange-950/65 transition-colors whitespace-nowrap"
              >
                <ScanBarcode className="h-4 w-4" aria-hidden="true" />
                <span>Scan</span>
              </button>
            )}
          </div>
        </div>

        {/* Deal quick-filters */}
        <div className="mt-2.5 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setBigDiscountsOnly((v) => !v)}
            aria-pressed={bigDiscountsOnly}
            className={`inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              bigDiscountsOnly
                ? 'bg-emerald-700 text-white'
                : 'bg-zinc-100/90 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200/70 dark:hover:bg-zinc-700'
            }`}
          >
            <Tag className="h-3.5 w-3.5" aria-hidden="true" />
            <span>20%+ off</span>
          </button>

          <button
            type="button"
            onClick={() => setWatchedOnly((v) => !v)}
            aria-pressed={watchedOnly}
            className={`inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              watchedOnly
                ? 'bg-orange-600 text-white'
                : 'bg-zinc-100/90 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200/70 dark:hover:bg-zinc-700'
            }`}
          >
            <BellRing className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              Watched{watchedMatchCount > 0 ? ` (${watchedMatchCount})` : ''}
            </span>
          </button>

          <button
            type="button"
            onClick={handleToggleUnitPrices}
            aria-pressed={unitPricesEnabled}
            title="Show or hide price per 100g, 100ml, or item"
            className={`inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              unitPricesEnabled
                ? 'bg-orange-100/90 dark:bg-orange-950/40 text-orange-800 dark:text-orange-300'
                : 'bg-zinc-100/90 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200/70 dark:hover:bg-zinc-700'
            }`}
          >
            <Scale className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Unit prices</span>
          </button>

          <button
            type="button"
            onClick={() => setCombosOnly((v) => !v)}
            aria-pressed={combosOnly}
            className={`min-h-[44px] shrink-0 rounded-xl px-3.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              combosOnly
                ? 'bg-[#005AA9] text-white'
                : 'bg-zinc-100/90 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200/70 dark:hover:bg-zinc-700'
            }`}
          >
            {t(language, 'combos_only')}
          </button>
        </div>

        {/* Store filter + Coming soon shops */}
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedShop('all')}
            className={`min-h-[36px] rounded-full px-3.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              selectedShop === 'all'
                ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900'
                : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-700'
            }`}
          >
            {t(language, 'all_stores')}
          </button>
          {SHOPS.map((shop) => (
            <button
              key={shop.key}
              type="button"
              onClick={() => setSelectedShop(shop.key)}
              className={`min-h-[36px] rounded-full px-3.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                selectedShop === shop.key
                  ? 'bg-orange-600 text-white shadow-2xs'
                  : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-700'
              }`}
            >
              {shop.label}
              {shop.limitedSelection && (
                <span
                  className={`ml-1 text-[10px] font-medium ${
                    selectedShop === shop.key
                      ? 'text-orange-100'
                      : 'text-amber-700 dark:text-amber-400'
                  }`}
                >
                  (Limited)
                </span>
              )}
            </button>
          ))}
          {COMING_SOON_SHOPS.map((cs) => (
            <span
              key={cs.key}
              title={`${cs.label} specials integration is coming soon`}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-zinc-100/70 dark:bg-zinc-800/60 px-3 text-xs text-zinc-500 dark:text-zinc-400 whitespace-nowrap"
            >
              <span>{cs.label}</span>
              <span className="text-[11px] font-semibold text-orange-700 dark:text-orange-300">
                · {t(language, 'coming_soon')}
              </span>
            </span>
          ))}
        </div>
      </section>

      {/* Shop the aisle — 2-row squircle grid on mobile matching retail app look */}
      <section aria-labelledby="shop-aisle-heading" className="space-y-3 min-w-0 max-w-full">
        <div className="flex items-center justify-between gap-2 px-0.5">
          <h2
            id="shop-aisle-heading"
            className="font-display text-lg sm:text-xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100"
          >
            Shop the aisle
          </h2>
          {selectedCategory !== 'all' && (
            <button
              type="button"
              onClick={() => {
                setSelectedCategory('all');
                setSelectedAisle('all');
                writeLastViewedCategory('all');
              }}
              className="text-xs font-semibold text-orange-700 dark:text-orange-300 hover:underline whitespace-nowrap"
            >
              Show all aisles
            </button>
          )}
        </div>

        <div className="grid grid-rows-2 grid-flow-col auto-cols-[84px] sm:auto-cols-[96px] gap-x-2.5 gap-y-3.5 overflow-x-auto scrollbar-none pb-1 lg:grid-flow-row lg:grid-rows-none lg:grid-cols-11 lg:gap-3 lg:overflow-visible">
          {CATEGORIES.map((cat) => {
            const selected = selectedCategory === cat.key;
            const isAllTile = cat.key === 'all';
            const tile = CATEGORY_FALLBACK_TILES[cat.key];
            return (
              <button
                key={cat.key}
                type="button"
                onClick={() => {
                  setSelectedCategory(cat.key);
                  setSelectedAisle('all');
                  writeLastViewedCategory(cat.key);
                  onSelectCategoryChunk?.(cat.key);
                }}
                aria-pressed={selected}
                className="group flex flex-col items-center gap-1.5 text-center focus-visible:outline-2 focus-visible:outline-orange-600 rounded-2xl"
              >
                <span
                  className={`flex h-[74px] w-[74px] sm:h-[82px] sm:w-[82px] lg:h-[72px] lg:w-[72px] xl:h-[80px] xl:w-[80px] items-center justify-center rounded-2xl transition-all duration-150 ${
                    isAllTile
                      ? selected
                        ? 'bg-orange-600 text-white shadow-md'
                        : 'bg-orange-700 text-white shadow-[0_3px_10px_rgba(15,23,42,0.12)] group-hover:-translate-y-0.5'
                      : selected
                        ? 'bg-orange-50 dark:bg-orange-950/50 shadow-sm'
                        : 'bg-white dark:bg-zinc-900 shadow-[0_2px_10px_rgba(15,23,42,0.05)] dark:shadow-none group-hover:-translate-y-0.5'
                  }`}
                >
                  {isAllTile ? (
                    <span className="inline-flex items-center justify-center rounded-full bg-white/20 px-2.5 py-1 text-[10px] font-extrabold italic tracking-wide text-white uppercase">
                      SHOP ALL
                    </span>
                  ) : (
                    <svg
                      viewBox="0 0 64 64"
                      className="h-12 w-12 sm:h-[52px] sm:w-[52px] lg:h-11 lg:w-11 xl:h-12 xl:w-12"
                      aria-hidden="true"
                    >
                      {tile.renderArt()}
                    </svg>
                  )}
                </span>
                <span
                  className={`line-clamp-2 w-full px-0.5 text-[11px] sm:text-xs leading-tight transition-colors ${
                    selected
                      ? 'font-bold text-orange-700 dark:text-orange-300'
                      : 'font-medium text-zinc-800 dark:text-zinc-200 group-hover:text-zinc-950 dark:group-hover:text-white'
                  }`}
                >
                  {isAllTile ? 'Shop all specials' : cat.shortLabel}
                </span>
              </button>
            );
          })}
        </div>

        {selectedCategory !== 'all' && granularAisleOptions.length > 0 && (
          <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none pt-1">
            <button
              type="button"
              onClick={() => setSelectedAisle('all')}
              className={`min-h-[34px] shrink-0 rounded-full px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                selectedAisle === 'all'
                  ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900'
                  : 'bg-white dark:bg-zinc-900 shadow-2xs text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
              }`}
            >
              All in{' '}
              {CATEGORIES.find((c) => c.key === selectedCategory)?.shortLabel ||
                'aisle'}
            </button>
            {granularAisleOptions.map((sub) => (
              <button
                key={sub.key}
                type="button"
                onClick={() =>
                  setSelectedAisle((prev) =>
                    prev === sub.key ? 'all' : sub.key
                  )
                }
                className={`min-h-[34px] shrink-0 rounded-full px-3 text-xs font-semibold transition-colors whitespace-nowrap tabular-nums ${
                  selectedAisle === sub.key
                    ? 'bg-orange-600 text-white'
                    : 'bg-white dark:bg-zinc-900 shadow-2xs text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                }`}
              >
                {sub.label}{' '}
                <span
                  className={
                    selectedAisle === sub.key
                      ? 'text-orange-100'
                      : 'text-zinc-500 dark:text-zinc-400'
                  }
                >
                  ({sub.count})
                </span>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Right now seasonal deals snap row */}
      <section aria-labelledby="right-now-heading" className="space-y-3 min-w-0 max-w-full">
        <div className="flex items-center justify-between gap-2 px-0.5">
          <div>
            <h2
              id="right-now-heading"
              className="font-display text-lg sm:text-xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100 flex items-center gap-2 whitespace-nowrap"
            >
              <Clock
                className="h-4 w-4 text-orange-600 dark:text-orange-300"
                aria-hidden="true"
              />
              <span>
                {activeSeasonalRows[0]?.heading || 'Featured specials'}
              </span>
            </h2>
            <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 truncate">
              {activeSeasonalRows.map((r) => r.heading).join(' · ')}
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              document
                .getElementById('specials-product-grid')
                ?.scrollIntoView({behavior: 'smooth'})
            }
            aria-label="Jump to all specials"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-zinc-200/75 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 hover:bg-zinc-300/80 dark:hover:bg-zinc-700 transition-colors"
          >
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div
          className="flex overflow-x-auto snap-x snap-mandatory gap-3 scrollbar-none pb-1"
          onMouseEnter={() => setSeasonalPaused(true)}
          onMouseLeave={() => setSeasonalPaused(false)}
          onFocus={() => setSeasonalPaused(true)}
          onBlur={() => setSeasonalPaused(false)}
          onTouchStart={() => setSeasonalPaused(true)}
          onTouchEnd={() => setSeasonalPaused(false)}
        >
          {activeSeasonalRows.map((row) => {
            if (row.requires18Plus && !confirmed18Plus) {
              return (
                <button
                  key={`${row.id}-gate`}
                  type="button"
                  onClick={() => setConfirmed18Plus(true)}
                  className="snap-start shrink-0 min-w-[70%] sm:min-w-[260px] rounded-2xl bg-orange-50/90 dark:bg-orange-950/30 p-4 text-left shadow-[0_2px_10px_rgba(15,23,42,0.05)] dark:shadow-none transition-colors flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-orange-700 dark:text-orange-300">
                        {row.heading}
                      </span>
                      <ShieldCheck
                        className="h-4 w-4 text-orange-700 dark:text-orange-300"
                        aria-hidden="true"
                      />
                    </div>
                    <p className="mt-1 text-sm font-bold text-zinc-900 dark:text-zinc-100">
                      Show weekend drinks
                    </p>
                    <p className="mt-0.5 text-[11px] text-zinc-600 dark:text-zinc-400">
                      18+ only. Please drink responsibly.
                    </p>
                  </div>
                  <span className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-orange-700 dark:text-orange-300">
                    <span>Tap to confirm I&apos;m 18+</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                </button>
              );
            }

            return row.cards.map((card, cardIdx) => {
              const offers =
                seasonalOffersMap.get(`${row.id}:${card.title}`) ?? [];
              const activeIdx =
                offers.length > 0
                  ? (seasonalCycleTick + cardIdx) % offers.length
                  : 0;
              const activeOffer = offers[activeIdx] ?? null;
              const isCheapestOffer = activeIdx === 0 && offers.length > 1;
              return (
                <div
                  key={`${row.id}-${card.title}`}
                  className="snap-start shrink-0 w-[62%] min-w-[205px] sm:w-[225px] md:w-[240px] rounded-2xl bg-white dark:bg-zinc-900 p-3 text-left shadow-[0_2px_10px_rgba(15,23,42,0.05)] dark:shadow-none flex flex-col justify-between gap-2"
                >
                  <button
                    type="button"
                    onClick={() =>
                      activeOffer
                        ? onOpenProduct(activeOffer.id)
                        : onQuickItemShortcut(card.query)
                    }
                    className="group w-full text-left focus-visible:outline-2 focus-visible:outline-orange-600 rounded-xl"
                  >
                    {activeOffer && (
                      <ItemTile
                        name={activeOffer.name}
                        category={activeOffer.category}
                        store={activeOffer.store}
                        image={activeOffer.image}
                        imageWeb={activeOffer.image_web}
                        imageUrl={activeOffer.image_url}
                        size="card"
                        priority={cardIdx < 3}
                        className="group-hover:scale-[1.02]"
                      />
                    )}

                    <div className="mt-2 flex items-center justify-between gap-1.5">
                      {activeOffer ? (
                        <ShopLogo store={activeOffer.store} size="sm" />
                      ) : (
                        <span className="text-[11px] font-bold text-orange-700 dark:text-orange-300 truncate">
                          {row.heading}
                        </span>
                      )}
                      {activeOffer && offers.length > 1 && (
                        <span className="font-mono text-[10px] text-zinc-400 dark:text-zinc-500 tabular-nums">
                          {activeIdx + 1}/{offers.length}
                        </span>
                      )}
                    </div>

                    {activeOffer ? (
                      <>
                        <div className="mt-1.5 flex items-baseline gap-1.5">
                          <span className="font-mono text-lg font-extrabold text-zinc-900 dark:text-zinc-100 tabular-nums">
                            {formatZar(getEffectivePrice(activeOffer, ownedCards))}
                          </span>
                          {isCheapestOffer && (
                            <span className="text-[10px] font-bold text-[#005AA9] dark:text-sky-300">
                              Cheapest
                            </span>
                          )}
                        </div>
                        {activeOffer.multiBuy && (
                          <div className="mt-1 inline-flex max-w-full items-center gap-0.5 rounded-md bg-[#EEF5FC] dark:bg-sky-950/50 px-2 py-0.5 text-[11px] font-semibold italic text-[#005AA9] dark:text-sky-300 tabular-nums">
                            <span className="truncate">
                              {activeOffer.multiBuy.qty} For{' '}
                              {formatZar(activeOffer.multiBuy.bundlePrice)}
                            </span>
                            <ChevronRight className="h-3 w-3 shrink-0" aria-hidden="true" />
                          </div>
                        )}
                        <p className="mt-1.5 text-xs font-semibold text-zinc-900 dark:text-zinc-100 line-clamp-2 min-h-[2rem] leading-snug">
                          {activeOffer.name}
                        </p>
                      </>
                    ) : (
                      <>
                        <p className="mt-2 text-sm font-bold text-zinc-900 dark:text-zinc-100 truncate">
                          {card.title}
                        </p>
                        {card.sublabel && (
                          <p className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                            {card.sublabel}
                          </p>
                        )}
                      </>
                    )}
                  </button>

                  <div className="flex items-center justify-between gap-2 pt-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        activeOffer
                          ? onOpenProduct(activeOffer.id)
                          : onQuickItemShortcut(card.query)
                      }
                      className="inline-flex min-h-[32px] items-center gap-1 text-xs font-semibold text-orange-700 dark:text-orange-300 hover:underline"
                    >
                      <span>{activeOffer ? 'View deal' : 'Cheapest price'}</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onQuickItemShortcut(card.query)}
                      className="inline-flex min-h-[32px] items-center gap-1 text-[11px] font-medium text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 whitespace-nowrap"
                    >
                      <Search className="h-3 w-3" aria-hidden="true" />
                      <span>Compare</span>
                    </button>
                  </div>
                </div>
              );
            });
          })}
        </div>
      </section>

      {/* Store specials horizontal snap row */}
      <section aria-labelledby="store-specials-heading" className="space-y-2.5 min-w-0 max-w-full">
        <div className="flex items-center justify-between px-0.5">
          <h2
            id="store-specials-heading"
            className="font-display text-base sm:text-lg font-bold text-zinc-900 dark:text-zinc-100 flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            <Store
              className="h-4 w-4 text-orange-600 dark:text-orange-300"
              aria-hidden="true"
            />
            <span>Store flyers</span>
          </h2>
          <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
            {hasAnyActiveCatalogueImage ? 'Official flyers' : 'Weekly specials'}
          </span>
        </div>
        <div className="flex overflow-x-auto snap-x snap-mandatory gap-3 scrollbar-none pb-1">
          {mergedCatalogues.map((cat) => {
            const showCover =
              isCatalogueCoverActive(cat, now) &&
              Boolean(cat.image) &&
              !failedCoverUrls[cat.image!];
            return (
              <a
                key={cat.store}
                href={cat.url}
                target="_blank"
                rel="noopener noreferrer"
                className="group snap-start shrink-0 w-[47%] min-w-[160px] sm:w-[205px] lg:w-[220px] rounded-2xl bg-white dark:bg-zinc-900 overflow-hidden shadow-[0_2px_10px_rgba(15,23,42,0.05)] dark:shadow-none transition-transform hover:-translate-y-0.5 flex flex-col justify-between"
              >
                {showCover && cat.image && (
                  <LazyImage
                    src={cat.image}
                    alt={`${cat.store} ${cat.title} flyer`}
                    priority
                    containerClassName="h-40 sm:h-44 w-full bg-white p-1.5"
                    className="h-full w-full object-contain rounded-lg transition-transform duration-200 group-hover:scale-[1.02]"
                    onError={() => {
                      const currentUrl = cat.image;
                      if (!currentUrl) return;
                      const liveUrl = cat.storeKey
                        ? liveByStore[cat.storeKey]?.image
                        : undefined;
                      if (
                        liveUrl &&
                        currentUrl === liveUrl &&
                        !isImageBackendUnavailable() &&
                        !proxiedCoverUrls[liveUrl]
                      ) {
                        const proxyUrl = getProxyImageUrl(liveUrl);
                        if (proxyUrl) {
                          setProxiedCoverUrls((prev) => ({
                            ...prev,
                            [liveUrl]: proxyUrl,
                          }));
                          return;
                        }
                      }
                      if (liveUrl && (currentUrl === liveUrl || currentUrl === proxiedCoverUrls[liveUrl])) {
                        setFailedCoverUrls((prev) =>
                          prev[liveUrl] ? prev : {...prev, [liveUrl]: true}
                        );
                        return;
                      }
                      setFailedCoverUrls((prev) =>
                        prev[currentUrl] ? prev : {...prev, [currentUrl]: true}
                      );
                    }}
                  />
                )}
                <div className="p-2.5 sm:p-3 space-y-2">
                  <div className="flex items-start gap-2 min-w-0">
                    <span
                      aria-hidden="true"
                      className="mt-0.5 h-7 w-1 shrink-0 rounded-full"
                      style={{backgroundColor: cat.color}}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs sm:text-sm font-bold text-zinc-900 dark:text-zinc-100 truncate">
                        {cat.store}
                      </p>
                      <p className="text-[11px] text-zinc-600 dark:text-zinc-400 truncate">
                        {showCover ? cat.validLabel : cat.title}
                      </p>
                      {cat.limitedBadge && (
                        <p className="mt-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-400 truncate">
                          {cat.limitedBadge}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="flex min-h-[36px] items-center justify-center gap-1 rounded-xl bg-orange-600 px-2.5 py-1.5 text-[11px] sm:text-xs font-semibold text-white group-hover:bg-orange-700 transition-colors whitespace-nowrap">
                    <span>Browse website</span>
                    <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                  </div>
                </div>
              </a>
            );
          })}
        </div>
      </section>

      {/* Results count & inferred aisle */}
      <div
        id="specials-product-grid"
        ref={resultsRef}
        className="scroll-mt-20 flex flex-wrap items-center justify-between gap-2 px-0.5 text-xs text-zinc-600 dark:text-zinc-400"
      >
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <h2 className="font-display text-base sm:text-lg font-bold text-zinc-900 dark:text-zinc-100 mr-1">
            {searchQuery.trim() ? `Results for “${searchQuery.trim()}”` : 'All specials'}
          </h2>
          <span className="tabular-nums">
            Showing {visibleProducts.length.toLocaleString('en-ZA')} of{' '}
            {filteredProducts.length.toLocaleString('en-ZA')}
          </span>
          <span aria-hidden="true">·</span>
          <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
            Updated {catalogueMeta?.updated || 'recently'} · May differ in store
          </span>
        </div>
        {inferredAisleLabel && selectedCategory === 'all' && (
          <button
            type="button"
            onClick={() => {
              if (!inferredAisle) return;
              setSelectedCategory(inferredAisle);
              setSelectedAisle('all');
              onSelectCategoryChunk?.(inferredAisle);
            }}
            className="font-semibold text-orange-700 dark:text-orange-300 hover:underline"
          >
            Jump to {inferredAisleLabel} aisle →
          </button>
        )}
      </div>

      {/* Product Grid */}
      {filteredProducts.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-zinc-900 p-8 text-center shadow-[0_2px_10px_rgba(15,23,42,0.05)] dark:shadow-none">
          <p className="text-sm font-semibold text-zinc-800 dark:text-zinc-200">
            {watchedOnly && watchedItems.length === 0
              ? 'No watched items yet'
              : searchQuery.trim()
                ? `No specials available for “${searchQuery.trim()}”`
                : 'No matching specials found'}
          </p>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            {watchedOnly && watchedItems.length === 0
              ? 'Tap the bell icon on any special to watch it and see your tracked deals here.'
              : selectedShop !== 'all'
                ? 'Not listed in this store right now. Try searching across all stores or clearing filters.'
                : 'Try a shorter item name, clear your search, or switch to another aisle.'}
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            {selectedShop !== 'all' && (
              <button
                type="button"
                onClick={() => setSelectedShop('all')}
                className="min-h-[44px] rounded-xl bg-orange-600 px-4 py-2 text-xs font-semibold text-white hover:bg-orange-700"
              >
                Check all stores
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setSelectedCategory('all');
                setSelectedAisle('all');
                setSelectedShop('all');
                setCombosOnly(false);
                setBigDiscountsOnly(false);
                setWatchedOnly(false);
                setTimingFilter('all');
              }}
              className="min-h-[44px] rounded-xl bg-zinc-900 dark:bg-zinc-100 px-4 py-2 text-xs font-semibold text-white dark:text-zinc-900"
            >
              Reset filters
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2.5 sm:gap-3 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {visibleProducts.map((item, itemIdx) => {
            const qty = order[item.id] || 0;
            const inOrder = qty > 0;
            const watched = isProductWatched(item);
            const fresh = getShopFreshness(catalogueMeta?.shops[item.store], item);
            const discount = getProductDiscountInfo(item, ownedCards);
            const cheaperAlt = findCheaperStoreAlternative(
              item,
              crossStoreIndex,
              ownedCards,
              1.0
            );
            const unitText = unitPricesEnabled
              ? formatEffectiveUnitPrice(item, ownedCards)
              : '';

            return (
              <article
                key={item.id}
                className={`group flex flex-col justify-between overflow-hidden rounded-2xl p-2.5 sm:p-3 transition-all ${
                  inOrder
                    ? 'bg-emerald-50/80 dark:bg-emerald-950/30 shadow-sm'
                    : 'bg-white dark:bg-zinc-900 shadow-[0_2px_10px_rgba(15,23,42,0.05)] dark:shadow-none'
                }`}
              >
                <div>
                  <button
                    type="button"
                    onClick={() => onOpenProduct(item.id)}
                    className="w-full text-left focus-visible:outline-2 focus-visible:outline-orange-600 rounded-xl"
                  >
                    <ItemTile
                      name={item.name}
                      category={item.category}
                      store={item.store}
                      image={item.image}
                      imageWeb={item.image_web}
                      imageUrl={item.image_url}
                      size="card"
                      priority={itemIdx < 8}
                      className="group-hover:scale-[1.01]"
                    />
                    <div className="mt-2.5 flex items-center justify-between gap-1.5">
                      <ShopLogo store={item.store} size="sm" />
                      {discount.hasDiscount && (
                        <span
                          className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold tabular-nums shrink-0 ${
                            discount.pctOff >= 20
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                              : 'bg-sky-50 text-[#005AA9] dark:bg-sky-950/50 dark:text-sky-300'
                          }`}
                        >
                          -{discount.pctOff}%
                        </span>
                      )}
                    </div>

                    {/* Prominent tabular price + optional unit price alongside */}
                    <div className="mt-1.5 flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
                      <span className="font-mono text-lg sm:text-xl font-extrabold text-zinc-900 dark:text-zinc-100 tabular-nums shrink-0">
                        {formatZar(getEffectivePrice(item, ownedCards))}
                      </span>
                      {unitText && (
                        <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 tabular-nums whitespace-nowrap">
                          ({unitText})
                        </span>
                      )}
                      {discount.wasPrice && discount.wasPrice > getEffectivePrice(item, ownedCards) ? (
                        <span className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-300 whitespace-nowrap tabular-nums">
                          Save {formatZar(discount.savingAmount)} · Was {formatZar(discount.wasPrice)}
                        </span>
                      ) : (
                        item.card &&
                        item.cardPrice < item.price && (
                          <span className="text-[10px] font-semibold text-[#005AA9] dark:text-sky-300 whitespace-nowrap">
                            {ownedCards.includes(item.card)
                              ? `Was ${formatZar(item.price)}`
                              : `Card ${formatZar(item.cardPrice)}`}
                          </span>
                        )
                      )}
                    </div>

                    {/* Multi-buy / Combo promo strip matching screenshot */}
                    {item.multiBuy ? (
                      <div className="mt-1 inline-flex max-w-full items-center gap-0.5 rounded-md bg-[#EEF5FC] dark:bg-sky-950/50 px-2 py-0.5 text-[11px] font-semibold italic text-[#005AA9] dark:text-sky-300 tabular-nums">
                        <span className="truncate">
                          {item.multiBuy.qty} For {formatZar(item.multiBuy.bundlePrice)}
                        </span>
                        <ChevronRight className="h-3 w-3 shrink-0" aria-hidden="true" />
                      </div>
                    ) : (
                      item.combo.isCombo && (
                        <div className="mt-1 inline-flex max-w-full items-center gap-0.5 rounded-md bg-[#EEF5FC] dark:bg-sky-950/50 px-2 py-0.5 text-[11px] font-semibold italic text-[#005AA9] dark:text-sky-300">
                          <span className="truncate">{item.combo.badgeText}</span>
                          <ChevronRight className="h-3 w-3 shrink-0" aria-hidden="true" />
                        </div>
                      )
                    )}

                    <p
                      className={`mt-1 flex items-center gap-1 text-[10px] font-medium ${
                        fresh.ended
                          ? 'text-red-700 dark:text-red-400 font-semibold'
                          : fresh.expiringSoon
                            ? 'text-amber-700 dark:text-amber-300 font-semibold'
                            : 'text-zinc-500 dark:text-zinc-400'
                      }`}
                    >
                      {item.validUntil && !fresh.ended && (
                        <CalendarClock className="h-3 w-3 shrink-0 opacity-75" aria-hidden="true" />
                      )}
                      <span>{fresh.label}</span>
                    </p>

                    <h3 className="mt-1 line-clamp-2 min-h-[2.35rem] text-xs sm:text-sm font-medium leading-snug text-zinc-800 dark:text-zinc-200">
                      {item.name}
                    </h3>
                  </button>

                  {cheaperAlt && (
                    <button
                      type="button"
                      onClick={() => onOpenProduct(cheaperAlt.product.id)}
                      className="mt-1.5 inline-flex max-w-full items-center gap-1 rounded-lg bg-amber-50 dark:bg-amber-950/40 px-2 py-1 text-left text-[10px] font-semibold text-amber-800 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-950/60 transition-colors tabular-nums"
                    >
                      <TrendingDown className="h-3 w-3 shrink-0" aria-hidden="true" />
                      <span className="truncate">
                        Cheaper at {cheaperAlt.storeLabel} (-{formatZar(cheaperAlt.savingPerUnit)})
                      </span>
                    </button>
                  )}
                </div>

                <div className="mt-2.5 flex items-center gap-1 sm:gap-1.5 pt-1.5">
                  <button
                    type="button"
                    onClick={() => onToggleOrder(item.id)}
                    className={`flex min-h-[38px] sm:min-h-[40px] min-w-0 flex-1 items-center justify-center gap-1 rounded-xl px-1.5 sm:px-2 text-[11px] sm:text-xs font-semibold whitespace-nowrap transition-colors ${
                      inOrder
                        ? 'bg-emerald-700 text-white hover:bg-emerald-800'
                        : 'bg-orange-600 text-white hover:bg-orange-700'
                    }`}
                  >
                    {inOrder ? (
                      <>
                        <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>Added ({qty})</span>
                      </>
                    ) : (
                      <>
                        <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>Add</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleWatch(item)}
                    aria-label={
                      watched
                        ? `Remove ${item.name} from watchlist`
                        : `Watch ${item.name} for specials`
                    }
                    title={watched ? 'Watching price' : 'Watch for specials'}
                    className={`flex min-h-[38px] sm:min-h-[40px] w-8 sm:w-9 shrink-0 items-center justify-center rounded-xl transition-colors ${
                      watched
                        ? 'bg-orange-50 dark:bg-orange-950/50 text-orange-700 dark:text-orange-300'
                        : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200/80 dark:hover:bg-zinc-700'
                    }`}
                  >
                    {watched ? (
                      <BellRing className="h-4 w-4" />
                    ) : (
                      <Bell className="h-4 w-4" />
                    )}
                  </button>
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Open ${item.name} at retailer`}
                    className="flex min-h-[38px] sm:min-h-[40px] w-8 sm:w-9 shrink-0 items-center justify-center rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200/80 dark:hover:bg-zinc-700"
                  >
                    <ExternalLink className="h-4 w-4" />
                  </a>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {visibleLimit < filteredProducts.length && (
        <div ref={loadMoreRef} className="pt-2 flex justify-center">
          <button
            type="button"
            onClick={() =>
              setVisibleLimit((prev) =>
                Math.min(prev + PAGE_SIZE, filteredProducts.length)
              )
            }
            className="min-h-[44px] rounded-xl bg-white dark:bg-zinc-900 px-5 py-2.5 text-xs font-semibold text-zinc-700 dark:text-zinc-200 shadow-[0_2px_10px_rgba(15,23,42,0.05)] dark:shadow-none hover:bg-zinc-50 dark:hover:bg-zinc-800"
          >
            Load more specials ({filteredProducts.length - visibleLimit} remaining)
          </button>
        </div>
      )}
    </div>
  );
}
