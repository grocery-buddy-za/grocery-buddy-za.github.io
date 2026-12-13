import {
  ArrowRight,
  ArrowUp,
  Bell,
  BellRing,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  ImageOff,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Scale,
  ScanBarcode,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Store,
  Tag,
  X,
} from 'lucide-react';
import {memo, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState} from 'react';
import {
  CATEGORIES,
  COMING_SOON_SHOPS,
  SHOPS,
} from '../data/categories';
import {CATEGORY_FALLBACK_TILES} from '../data/tileFallbacks';
import {getApiJson, postApiJson} from '../lib/api';
import {
  formatFlyerSyncAge,
  type StoreCataloguesApiResponse,
} from '../lib/flyerRefresh';
import {
  formatZar,
  getJhbTodayIso,
  getShopFreshness,
  getShopInfo,
  getStoreLoyaltyProgram,
} from '../lib/format';
import {t} from '../lib/i18n';
import {writeLastViewedCategory} from '../lib/tillSlipCache';
import {
  prefetchProductImages,
  setDataSaverImages,
  useDataSaverImages,
} from '../lib/productImages';
import {
  extractTopBrands,
  getNextSpecialsLimit,
  isItemOnSpecial,
  isSearchShortcutEvent,
  isVatZeroRatedItem,
  itemMatchesBrand,
  parseSavedScrollY,
  shouldRestoreSpecialsScroll,
  shouldShowBackToTop,
} from '../lib/saShopper';
import {
  isFlyerSlideActive,
  type StoreFlyerSlide,
} from '../lib/storeFlyers';
import {
  buildSeasonalCarouselSlides,
  clampCarouselIndex,
  getActiveRows,
  getJohannesburgTimeParts,
  getSectionBoundaries,
  resolveRowStartSlideIndex,
  resolveStoreOfferIndex,
  SEASONAL_ROWS,
  stepCarouselIndex,
  type SeasonalCardItem,
  type SeasonalRowConfig,
} from '../lib/seasonalCarousel';
import {InfoTooltip} from './InfoTooltip';
import {
  ALL_LOYALTY_CARDS,
  CATEGORY_AISLE_MAP,
  formatEffectiveUnitPrice,
  getEffectiveMultiBuyBundlePrice,
  getEffectiveUnitCost,
  getGranularAislesForCategory,
  getProductSavingAmount,
  getSingleUnitPrice,
  inferAisleForQuery,
  searchSingleItemComparison,
  suggestFuzzyTokenCorrections,
} from '../lib/matcher';
import type {
  CatalogueMeta,
  CategoryKey,
  IndexedProduct,
  LanguageCode,
  LoyaltyCardKey,
  ShopKey,
  SortOption,
  WatchedItem,
} from '../types/grocery';
import {ItemTile} from './ItemTile';
import {ShopLogo} from './ShopLogo';
import {SpecialsGridSkeleton} from './ViewSkeleton';
import {StoreFlyerCard} from './StoreFlyerCard';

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
  flyers?: StoreFlyerSlide[];
}

/**
 * Store Flyers Convention (saved preference):
 * Keep all distinct active flyers per store (especially Shoprite's concurrent
 * Christmas, Clover Dairy, Cash & Carry Stokvel/Mid-Month, and LiquorShop
 * leaflets) in `flyers[]` so each store card rotates through them offline and
 * on static hosting whenever `/api/store-catalogues` is unavailable.
 */
export const CATALOGUES: StoreCatalogueCard[] = [
  {
    storeKey: 'pnp',
    store: 'Pick n Pay',
    title: 'Weekly Specials',
    validLabel: '7 – 13 Dec 2026',
    url: 'https://www.pnp.co.za',
    color: '#003876',
    image: '/catalogue-pnp.jpg',
    expiresOn: '2026-12-27',
    flyers: [
      {
        title: 'Weekly Specials',
        validLabel: '7 – 13 Dec 2026',
        image: '/catalogue-pnp.jpg',
        expiresOn: '2026-12-13',
      },
    ],
  },
  {
    storeKey: 'shoprite',
    store: 'Shoprite',
    title: 'Christmas Favourites',
    validLabel: '30 Nov – 27 Dec 2026',
    url: 'https://www.shoprite.co.za',
    color: '#D9261C',
    image: '/catalogue-shoprite.webp',
    expiresOn: '2026-12-27',
    flyers: [
      {
        title: 'Christmas Favourites',
        validLabel: '30 Nov – 27 Dec 2026',
        image: '/catalogue-shoprite.webp',
        expiresOn: '2026-12-27',
      },
    ],
  },
  {
    storeKey: 'checkers',
    store: 'Checkers',
    title: 'Festive Entertaining, But Better',
    validLabel: '30 Nov – 27 Dec 2026',
    url: 'https://www.checkers.co.za',
    color: '#007B7F',
    image: '/catalogue-checkers.webp',
    expiresOn: '2026-12-27',
    flyers: [
      {
        title: 'Festive Entertaining, But Better',
        validLabel: '30 Nov – 27 Dec 2026',
        image: '/catalogue-checkers.webp',
        expiresOn: '2026-12-27',
      },
    ],
  },
  {
    storeKey: 'woolworths',
    store: 'Woolworths',
    title: 'Daily Difference',
    validLabel: '8 – 20 Dec 2026',
    url: 'https://www.woolworths.co.za/content/look/wconnect-store-catalogue/_/A-cmp216143',
    color: '#18181B',
    image: '/catalogue-woolworths.jpg',
    expiresOn: '2026-12-20',
  },
  {
    storeKey: 'makro',
    store: 'Makro',
    title: 'From Start to Festive',
    validLabel: '1 – 15 Dec 2026',
    url: 'https://www.makro.co.za',
    color: '#004B93',
    image: '/catalogue-makro.jpg',
    expiresOn: '2026-12-31',
    flyers: [
      {
        title: 'From Start to Festive',
        validLabel: '1 – 15 Dec 2026',
        image: '/catalogue-makro.jpg',
        expiresOn: '2026-12-15',
      },
    ],
  },
  {
    storeKey: 'dischem',
    store: 'Dis-Chem',
    title: 'Save More',
    validLabel: '17 Nov – 13 Dec 2026',
    url: 'https://www.dischem.co.za',
    color: '#007A33',
    image: '/catalogue-dischem.jpg',
    expiresOn: '2026-12-24',
    flyers: [
      {
        title: 'Save More',
        validLabel: '17 Nov – 13 Dec 2026',
        image: '/catalogue-dischem.jpg',
        expiresOn: '2026-12-13',
      },
    ],
  },
  {
    storeKey: 'clicks',
    store: 'Clicks',
    title: 'Gift Guide',
    validLabel: '27 Oct – 24 Dec 2026',
    url: 'https://clicks.co.za',
    color: '#11468F',
    image: '/catalogue-clicks.jpg',
    expiresOn: '2026-12-24',
    flyers: [
      {
        title: 'Gift Guide',
        validLabel: '27 Oct – 24 Dec 2026',
        image: '/catalogue-clicks.jpg',
        expiresOn: '2026-12-24',
      },
    ],
  },
];

export {
  getActiveRows,
  SEASONAL_ROWS,
  type SeasonalCardItem,
  type SeasonalRowConfig,
};

export function isCatalogueCoverActive(
  cat: StoreCatalogueCard,
  date: Date = new Date()
): boolean {
  if (!cat.image) return false;
  if (!cat.expiresOn) return true;
  const {isoDate} = getJohannesburgTimeParts(date);
  return isoDate <= cat.expiresOn;
}

interface SpecialsViewProps {
  language: LanguageCode;
  catalogue: IndexedProduct[];
  catalogueMeta: CatalogueMeta | null;
  catalogueStatus?: 'loading' | 'ready' | 'error';
  catalogueWarning?: string | null;
  onRetryLoad?: () => void;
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
    sortBy: 'p-asc',
    onSpecialOnly: false,
    vatZeroOnly: false,
    combosOnly: false,
    hideEnded: false,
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
      parsed.selectedShop === 'makro' ||
      parsed.selectedShop === 'dischem' ||
      parsed.selectedShop === 'clicks';
    const validSort =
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
      sortBy: validSort ? parsed.sortBy! : 'p-asc',
      onSpecialOnly: Boolean(parsed.onSpecialOnly),
      vatZeroOnly: Boolean(parsed.vatZeroOnly),
      combosOnly: Boolean(parsed.combosOnly),
      hideEnded: Boolean(parsed.hideEnded),
      visibleLimit:
        typeof parsed.visibleLimit === 'number' && parsed.visibleLimit >= PAGE_SIZE
          ? parsed.visibleLimit
          : PAGE_SIZE,
    };
  } catch {
    return defaults;
  }
}

interface SpecialsProductCardProps {
  item: IndexedProduct;
  itemIdx: number;
  qty: number;
  watched: boolean;
  shopMetaForItem?: CatalogueMeta['shops'][ShopKey];
  ownedCards: LoyaltyCardKey[];
  unitPricesEnabled: boolean;
  onOpenProduct: (id: string) => void;
  onToggleOrder: (id: string) => void;
  onToggleWatch: (item: IndexedProduct) => void;
}

const SpecialsProductCard = memo(function SpecialsProductCard({
  item,
  itemIdx,
  qty,
  watched,
  shopMetaForItem,
  ownedCards,
  unitPricesEnabled,
  onOpenProduct,
  onToggleOrder,
  onToggleWatch,
}: SpecialsProductCardProps) {
  const inOrder = qty > 0;
  const fresh = getShopFreshness(shopMetaForItem, item);
  const isVatZero = isVatZeroRatedItem(item);
  const unitText = unitPricesEnabled
    ? formatEffectiveUnitPrice(item, ownedCards)
    : '';

  return (
    <article
      className={`[content-visibility:auto] [contain-intrinsic-size:auto_330px] group flex flex-col justify-between overflow-hidden rounded-2xl p-2.5 sm:p-3 transition-all ${
        inOrder
          ? 'bg-emerald-50/80 dark:bg-emerald-950/30 shadow-sm'
          : fresh.ended
            ? 'bg-zinc-50/90 dark:bg-zinc-900/70 ring-1 ring-red-200/80 dark:ring-red-900/50'
            : 'bg-white dark:bg-zinc-900 shadow-[0_2px_10px_rgba(15,23,42,0.05)] dark:shadow-none'
      }`}
    >
      <div>
        <button
          type="button"
          onClick={() => onOpenProduct(item.id)}
          aria-label={`View ${item.name} details`}
          className="block w-full text-left focus-visible:outline-2 focus-visible:outline-orange-600 rounded-xl"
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
        </button>
        <div className="mt-2 flex items-center justify-between gap-1.5">
          <button
            type="button"
            onClick={() => onOpenProduct(item.id)}
            aria-label={`Compare ${item.name} at ${getShopInfo(item.store).label}`}
            className="inline-flex min-h-[44px] items-center rounded-lg text-left focus-visible:outline-2 focus-visible:outline-orange-600"
          >
            <ShopLogo store={item.store} size="sm" />
          </button>
          {item.url && /^https?:\/\//i.test(item.url) && (
            <a
              href={item.url}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`Open ${item.name} at retailer`}
              className="-mr-1.5 flex h-11 w-11 items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
            >
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
            </a>
          )}
        </div>
        <button
          type="button"
          onClick={() => onOpenProduct(item.id)}
          className="block w-full text-left focus-visible:outline-2 focus-visible:outline-orange-600 rounded-xl"
        >
          {/* Prominent tabular price + optional unit price alongside */}
          <div className="mt-1 flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
            <span className="font-mono text-lg sm:text-xl font-extrabold text-zinc-900 dark:text-zinc-100 tabular-nums shrink-0">
              {formatZar(getSingleUnitPrice(item, ownedCards))}
            </span>
            {unitText && (
              <span className="text-xs font-medium text-zinc-600 dark:text-zinc-400 tabular-nums whitespace-nowrap">
                ({unitText})
              </span>
            )}
            {!item.multiBuy &&
              (item.card && item.cardPrice < item.price ? (
                <span className="text-xs font-semibold text-[#005AA9] dark:text-sky-300">
                  {ownedCards.includes(item.card)
                    ? `${getStoreLoyaltyProgram(item.store).name} · Was ${formatZar(item.price)}`
                    : `${getStoreLoyaltyProgram(item.store).name}: ${formatZar(item.cardPrice)}`}
                </span>
              ) : (
                item.combo.regularPrice &&
                item.combo.regularPrice > item.price && (
                  <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400 line-through tabular-nums whitespace-nowrap">
                    {formatZar(item.combo.regularPrice)}
                  </span>
                )
              ))}
          </div>

          {/* Multi-buy / Combo / Sale promo strip */}
          {item.multiBuy ? (
            (() => {
              const bundleTotal = getEffectiveMultiBuyBundlePrice(
                item,
                ownedCards
              );
              const eachPrice = bundleTotal / item.multiBuy.qty;
              const needsCard =
                Boolean(item.card) && !ownedCards.includes(item.card!);
              return (
                <div className="mt-1 inline-flex max-w-full items-center gap-0.5 rounded-md bg-[#EEF5FC] dark:bg-sky-950/50 px-2 py-0.5 text-xs font-semibold italic text-[#005AA9] dark:text-sky-300 tabular-nums">
                  <span className="truncate">
                    {needsCard ? 'Card: ' : ''}
                    {item.multiBuy.qty} For {formatZar(bundleTotal)} ·{' '}
                    {formatZar(eachPrice)} ea
                  </span>
                  <ChevronRight className="h-3 w-3 shrink-0" aria-hidden="true" />
                </div>
              );
            })()
          ) : item.combo.isCombo ? (
            <div className="mt-1 inline-flex max-w-full items-center gap-0.5 rounded-md bg-[#EEF5FC] dark:bg-sky-950/50 px-2 py-0.5 text-xs font-semibold italic text-[#005AA9] dark:text-sky-300">
              <span className="truncate">{item.combo.badgeText}</span>
              <ChevronRight className="h-3 w-3 shrink-0" aria-hidden="true" />
            </div>
          ) : (
            (item.combo.saving > 0 || Boolean(item.combo.detailText)) && (
              <div
                title={item.combo.detailText || undefined}
                className="mt-1 inline-flex max-w-full items-center gap-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/45 px-2 py-0.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300 tabular-nums"
              >
                <span className="truncate">
                  {item.combo.badgeText || item.combo.detailText}
                </span>
                <ChevronRight className="h-3 w-3 shrink-0" aria-hidden="true" />
              </div>
            )
          )}

          <p
            className={`mt-1 flex flex-wrap items-center gap-1 text-xs font-medium ${
              fresh.ended
                ? 'text-red-700 dark:text-red-400 font-semibold'
                : fresh.expiringSoon
                  ? 'text-amber-700 dark:text-amber-300 font-semibold'
                  : 'text-zinc-600 dark:text-zinc-400'
            }`}
          >
            {fresh.ended && (
              <span className="rounded bg-red-100 dark:bg-red-950/70 px-1.5 py-0.5 text-xs font-bold uppercase tracking-wide text-red-800 dark:text-red-300">
                Ended
              </span>
            )}
            <span>{fresh.label}</span>
            {isVatZero && (
              <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                · 0% VAT
              </span>
            )}
          </p>

          <h3 className="mt-1 line-clamp-2 min-h-[2.35rem] text-xs sm:text-sm font-medium leading-snug text-zinc-800 dark:text-zinc-200">
            {item.name}
          </h3>
        </button>
      </div>

      <div className="mt-2.5 flex items-center gap-1.5 pt-1">
        <button
          type="button"
          onClick={() => onToggleOrder(item.id)}
          className={`flex min-h-[48px] min-w-0 flex-1 items-center justify-center gap-1.5 rounded-xl px-2 text-xs font-semibold whitespace-nowrap transition-colors ${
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
          className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl transition-colors ${
            watched
              ? 'bg-orange-50 dark:bg-orange-950/50 text-orange-700 dark:text-orange-300'
              : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200/80 dark:hover:bg-zinc-700'
          }`}
        >
          {watched ? <BellRing className="h-4 w-4" /> : <Bell className="h-4 w-4" />}
        </button>
      </div>
    </article>
  );
});

export function SpecialsView({
  language,
  catalogue,
  catalogueMeta,
  catalogueStatus = 'ready',
  catalogueWarning = null,
  onRetryLoad,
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
  const [comingSoonNotice, setComingSoonNotice] = useState<string | null>(null);
  const unitPricesEnabled = showUnitPrices ?? localShowUnitPrices;
  const handleToggleUnitPrices = () => {
    if (onToggleUnitPrices) onToggleUnitPrices();
    else setLocalShowUnitPrices((v) => !v);
  };
  const [initialFilters] = useState<SavedSpecialsFilters>(() =>
    readSavedSpecialsFilters()
  );
  const [searchQuery, setSearchQuery] = useState(initialFilters.searchQuery);
  const [debouncedQuery, setDebouncedQuery] = useState(initialFilters.searchQuery);
  const deferredSearchQuery = useDeferredValue(debouncedQuery);

  useEffect(() => {
    if (searchQuery === debouncedQuery) return;
    if (!searchQuery.trim()) {
      setDebouncedQuery(searchQuery);
      return;
    }
    const timer = window.setTimeout(() => {
      setDebouncedQuery(searchQuery);
    }, 160);
    return () => window.clearTimeout(timer);
  }, [searchQuery, debouncedQuery]);
  const [selectedCategory, setSelectedCategory] = useState<CategoryKey>(
    initialFilters.selectedCategory
  );
  const [selectedAisle, setSelectedAisle] = useState<string>(
    initialFilters.selectedAisle
  );
  const [selectedShop, setSelectedShop] = useState<'all' | ShopKey>(
    initialFilters.selectedShop
  );
  const [selectedBrand, setSelectedBrand] = useState<string>(
    initialFilters.selectedBrand
  );
  const [sortBy, setSortBy] = useState<SortOption>(initialFilters.sortBy);
  const [onSpecialOnly, setOnSpecialOnly] = useState(initialFilters.onSpecialOnly);
  const [vatZeroOnly, setVatZeroOnly] = useState(initialFilters.vatZeroOnly);
  const [combosOnly, setCombosOnly] = useState(initialFilters.combosOnly);
  const [hideEnded, setHideEnded] = useState(initialFilters.hideEnded);
  const [visibleLimit, setVisibleLimit] = useState(initialFilters.visibleLimit);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [confirmed18Plus, setConfirmed18Plus] = useState(false);
  const [now, setNow] = useState(() => new Date());
  const [liveByStore, setLiveByStore] = useState<
    Partial<Record<ShopKey, StoreCatalogueCard>>
  >({});
  const [failedCoverUrls, setFailedCoverUrls] = useState<Record<string, true>>({});
  const [seasonalSlideIdx, setSeasonalSlideIdx] = useState(0);
  const [seasonalCycleTick, setSeasonalCycleTick] = useState(0);
  const [manualStoreOffsets, setManualStoreOffsets] = useState<
    Record<string, number>
  >({});
  const [seasonalHoverPaused, setSeasonalHoverPaused] = useState(false);
  const [seasonalManualPaused, setSeasonalManualPaused] = useState(false);
  const [scrollDepthY, setScrollDepthY] = useState(0);
  const loadMoreRef = useRef<HTMLDivElement | null>(null);
  const resultsRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const seasonalTrackRef = useRef<HTMLDivElement | null>(null);
  const seasonalCardRefs = useRef<Array<HTMLDivElement | null>>([]);
  const programmaticScrollUntilRef = useRef<number>(0);
  const seasonalScrollTimerRef = useRef<number | null>(null);
  const filterDidMountRef = useRef(false);
  const hasRestoredScrollRef = useRef(false);

  const activeFilterCount =
    (sortBy !== 'p-asc' ? 1 : 0) +
    (onSpecialOnly ? 1 : 0) +
    (vatZeroOnly ? 1 : 0) +
    (selectedBrand !== 'all' ? 1 : 0) +
    (combosOnly ? 1 : 0) +
    (hideEnded ? 1 : 0) +
    (!unitPricesEnabled ? 1 : 0);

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
      // ignore storage quota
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
    let rafId1 = 0;
    let rafId2 = 0;
    rafId1 = requestAnimationFrame(() => {
      rafId2 = requestAnimationFrame(() => {
        window.scrollTo({top: savedY, behavior: 'auto'});
      });
    });

    return () => {
      if (rafId1) cancelAnimationFrame(rafId1);
      if (rafId2) cancelAnimationFrame(rafId2);
    };
  }, [catalogue.length, catalogueStatus]);

  useEffect(() => {
    let scrollTimer: ReturnType<typeof setTimeout> | null = null;
    const onScroll = () => {
      if (scrollTimer) return;
      scrollTimer = setTimeout(() => {
        scrollTimer = null;
        const y = Math.round(window.scrollY);
        setScrollDepthY(y);
        try {
          window.sessionStorage.setItem(SPECIALS_SCROLL_KEY, String(y));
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
    const id = window.setInterval(() => {
      setNow(new Date());
    }, 60_000);
    return () => window.clearInterval(id);
  }, []);

  const [flyerRefreshedAt, setFlyerRefreshedAt] = useState<string | null>(null);
  const [isRefreshingFlyers, setIsRefreshingFlyers] = useState(false);

  const applyLiveCataloguesResponse = useCallback(
    (res: StoreCataloguesApiResponse) => {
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
              (f) =>
                f &&
                typeof f.image === 'string' &&
                /^https:\/\/[^/\s]+/i.test(f.image)
            )
          : [];
        const hasPrimaryImg =
          typeof item.image === 'string' &&
          /^https:\/\/[^/\s]+/i.test(item.image);
        if (validFlyers.length > 0 || hasPrimaryImg) {
          next[item.storeKey] = {
            ...(item as unknown as StoreCatalogueCard),
            ...(validFlyers.length > 0 ? {flyers: validFlyers} : {}),
          };
        }
      }
      if (Object.keys(next).length > 0) {
        setLiveByStore(next);
      }
    },
    []
  );

  const handleRefreshFlyers = useCallback(async () => {
    if (isRefreshingFlyers) return;
    setIsRefreshingFlyers(true);
    try {
      const res = await postApiJson<StoreCataloguesApiResponse>(
        '/api/store-catalogues/refresh',
        {}
      );
      applyLiveCataloguesResponse(res);
    } catch {
      try {
        const res = await getApiJson<StoreCataloguesApiResponse>(
          '/api/store-catalogues?refresh=1'
        );
        applyLiveCataloguesResponse(res);
      } catch {
        // Offline or static hosting keeps built-in catalogues cleanly
      }
    } finally {
      setIsRefreshingFlyers(false);
    }
  }, [applyLiveCataloguesResponse, isRefreshingFlyers]);

  useEffect(() => {
    let cancelled = false;
    getApiJson<StoreCataloguesApiResponse>('/api/store-catalogues')
      .then((res) => {
        if (cancelled) return;
        applyLiveCataloguesResponse(res);
      })
      .catch(() => {
        // Offline or static hosting keeps built-in catalogues until expiry
      });
    return () => {
      cancelled = true;
    };
  }, [applyLiveCataloguesResponse]);

  const mergedCatalogues = useMemo(() => {
    const {isoDate: todayIso} = getJohannesburgTimeParts(now);
    return CATALOGUES.map((baseCat) => {
      const liveCat = baseCat.storeKey
        ? liveByStore[baseCat.storeKey]
        : undefined;
      const shopMeta = baseCat.storeKey
        ? catalogueMeta?.shops[baseCat.storeKey]
        : undefined;
      const freshness = shopMeta?.validUntil
        ? getShopFreshness(shopMeta)
        : null;
      const freshLabel = freshness ? freshness.label : baseCat.validLabel;
      const expiresOn =
        shopMeta?.validUntil || liveCat?.expiresOn || baseCat.expiresOn;

      const rawLiveSlides: StoreFlyerSlide[] = liveCat
        ? liveCat.flyers && liveCat.flyers.length > 0
          ? liveCat.flyers
          : liveCat.image
            ? [
                {
                  title: liveCat.title,
                  validLabel: liveCat.validLabel,
                  image: liveCat.image,
                  expiresOn: liveCat.expiresOn,
                },
              ]
            : []
        : [];

      const activeLiveSlides = rawLiveSlides.filter(
        (s) => !failedCoverUrls[s.image] && isFlyerSlideActive(s, todayIso)
      );

      const rawBaseSlides: StoreFlyerSlide[] =
        baseCat.flyers && baseCat.flyers.length > 0
          ? baseCat.flyers
          : baseCat.image
            ? [
                {
                  title: baseCat.title,
                  validLabel: baseCat.validLabel,
                  image: baseCat.image,
                  expiresOn: baseCat.expiresOn,
                },
              ]
            : [];

      const activeBaseSlides = rawBaseSlides.filter(
        (s) => !failedCoverUrls[s.image] && isFlyerSlideActive(s, todayIso)
      );

      const slides =
        activeLiveSlides.length > 0 ? activeLiveSlides : activeBaseSlides;
      const primary = slides[0];

      return {
        ...baseCat,
        title: primary?.title || baseCat.title,
        validLabel: primary?.validLabel || freshLabel,
        image: primary?.image,
        expiresOn,
        slides,
        shopEndedLabel: freshness?.ended ? freshness.label : undefined,
      };
    });
  }, [liveByStore, failedCoverUrls, now, catalogueMeta]);

  const activeSeasonalRows = useMemo(() => getActiveRows(now), [now]);
  const seasonalSlides = useMemo(
    () => buildSeasonalCarouselSlides(activeSeasonalRows, confirmed18Plus),
    [activeSeasonalRows, confirmed18Plus]
  );
  const seasonalSections = useMemo(
    () => getSectionBoundaries(seasonalSlides),
    [seasonalSlides]
  );
  const clampedSeasonalIdx = clampCarouselIndex(
    seasonalSlideIdx,
    seasonalSlides.length
  );
  const activeSeasonalSlide = seasonalSlides[clampedSeasonalIdx] ?? null;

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

  const isSeasonalAutoPaused = seasonalHoverPaused || seasonalManualPaused;

  useEffect(() => {
    if (isSeasonalAutoPaused) return;
    if (
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }
    const storeTimer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        setSeasonalCycleTick((t) => (t + 1) % 1200);
      }
    }, 1800);
    const slideTimer =
      seasonalSlides.length > 1
        ? window.setInterval(() => {
            if (document.visibilityState === 'visible') {
              setSeasonalSlideIdx((idx) =>
                stepCarouselIndex(idx, 1, seasonalSlides.length)
              );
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
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    programmaticScrollUntilRef.current = Date.now() + 550;
    track.scrollTo({
      left: Math.max(0, cardEl.offsetLeft),
      behavior: reduced ? 'auto' : 'smooth',
    });
  }, [clampedSeasonalIdx]);

  const handleSeasonalTrackScroll = useCallback(() => {
    if (Date.now() < programmaticScrollUntilRef.current) return;
    if (seasonalScrollTimerRef.current !== null) {
      window.clearTimeout(seasonalScrollTimerRef.current);
    }
    seasonalScrollTimerRef.current = window.setTimeout(() => {
      const track = seasonalTrackRef.current;
      if (!track) return;
      const scrollLeft = track.scrollLeft;
      let nearestIdx = 0;
      let nearestDist = Infinity;
      for (let i = 0; i < seasonalSlides.length; i++) {
        const el = seasonalCardRefs.current[i];
        if (!el) continue;
        const dist = Math.abs(el.offsetLeft - scrollLeft);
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
      if (seasonalScrollTimerRef.current !== null) {
        window.clearTimeout(seasonalScrollTimerRef.current);
      }
    };
  }, []);
  const hasAnyActiveCatalogueImage = useMemo(
    () => mergedCatalogues.some((cat) => cat.slides.length > 0),
    [mergedCatalogues]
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
    () => inferAisleForQuery(deferredSearchQuery, catalogue),
    [deferredSearchQuery, catalogue]
  );

  const inferredAisleLabel = useMemo(() => {
    if (!inferredAisle) return null;
    return (
      CATEGORIES.find((c) => c.key === inferredAisle)?.shortLabel || null
    );
  }, [inferredAisle]);

  const granularAisleOptions = useMemo(() => {
    if (selectedCategory === 'all') return [];
    const q = deferredSearchQuery.trim().toLowerCase();
    const tokens = q ? q.split(/\s+/).filter(Boolean) : [];
    const todayIso = hideEnded ? getJhbTodayIso() : '';
    const shopMetas = catalogueMeta?.shops;
    const counts = new Map<string, number>();

    for (const item of catalogue) {
      if (item.category !== selectedCategory) continue;
      if (selectedShop !== 'all' && item.store !== selectedShop) continue;
      if (onSpecialOnly && !isItemOnSpecial(item)) continue;
      if (vatZeroOnly && !isVatZeroRatedItem(item)) continue;
      if (combosOnly && !item.combo.isCombo) continue;
      if (selectedBrand !== 'all' && !itemMatchesBrand(item, selectedBrand)) continue;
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
        if (!matchesEan && !tokens.every((t) => item.lowerName.includes(t))) {
          continue;
        }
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
  }, [
    catalogue,
    catalogueMeta,
    selectedCategory,
    selectedShop,
    selectedBrand,
    onSpecialOnly,
    vatZeroOnly,
    combosOnly,
    hideEnded,
    deferredSearchQuery,
  ]);

  const {productsBeforeBrand, fuzzyUsedQuery} = useMemo(() => {
    const q = deferredSearchQuery.trim().toLowerCase();
    const tokens = q ? q.split(/\s+/).filter(Boolean) : [];
    const todayIso = hideEnded ? getJhbTodayIso() : '';
    const shopMetas = catalogueMeta?.shops;

    const matchesBaseFilters = (item: IndexedProduct) => {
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
      if (onSpecialOnly && !isItemOnSpecial(item)) return false;
      if (vatZeroOnly && !isVatZeroRatedItem(item)) return false;
      if (combosOnly && !item.combo.isCombo) return false;
      if (hideEnded) {
        const until = item.validUntil || shopMetas?.[item.store]?.validUntil || '';
        if (until && until < todayIso) return false;
      }
      return true;
    };

    const isBarcodeQuery = /^\d{6,14}$/.test(q);
    const runTokenFilter = (activeTokens: string[]) =>
      catalogue.filter((item) => {
        if (!matchesBaseFilters(item)) return false;
        if (isBarcodeQuery && activeTokens === tokens) {
          if (item.eans?.some((ean) => ean === q || ean.includes(q))) {
            return true;
          }
        }
        if (activeTokens.length > 0) {
          for (const tk of activeTokens) {
            if (!item.lowerName.includes(tk)) return false;
          }
        }
        return true;
      });

    let filtered = runTokenFilter(tokens);
    let corrected: string | null = null;
    if (filtered.length === 0 && tokens.length > 0) {
      const fuzzy = suggestFuzzyTokenCorrections(tokens, catalogue);
      if (fuzzy.changed) {
        const fuzzyHits = runTokenFilter(fuzzy.correctedTokens);
        if (fuzzyHits.length > 0) {
          filtered = fuzzyHits;
          corrected = fuzzy.correctedTokens.join(' ');
        }
      }
    }
    return {productsBeforeBrand: filtered, fuzzyUsedQuery: corrected};
  }, [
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
    const slice =
      productsBeforeBrand.length > 4500
        ? productsBeforeBrand.slice(0, 4500)
        : productsBeforeBrand;
    return extractTopBrands(slice, 10, 2);
  }, [showBrandChips, productsBeforeBrand]);

  const filteredProducts = useMemo(() => {
    const base =
      selectedBrand !== 'all'
        ? productsBeforeBrand.filter((item) =>
            itemMatchesBrand(item, selectedBrand)
          )
        : productsBeforeBrand;
    const sorted = [...base];
    if (sortBy === 'p-asc') {
      sorted.sort(
        (a, b) =>
          getSingleUnitPrice(a, ownedCards) -
            getSingleUnitPrice(b, ownedCards) || a.price - b.price
      );
    } else if (sortBy === 'p-desc') {
      sorted.sort(
        (a, b) =>
          getSingleUnitPrice(b, ownedCards) -
            getSingleUnitPrice(a, ownedCards) || b.price - a.price
      );
    } else if (sortBy === 'u-asc') {
      sorted.sort((a, b) => {
        const aHas = a.unitPrice ? 0 : 1;
        const bHas = b.unitPrice ? 0 : 1;
        if (aHas !== bHas) return aHas - bHas;
        const aCost = a.unitPrice
          ? getEffectiveUnitCost(a, ownedCards)
          : getSingleUnitPrice(a, ownedCards);
        const bCost = b.unitPrice
          ? getEffectiveUnitCost(b, ownedCards)
          : getSingleUnitPrice(b, ownedCards);
        return aCost - bCost || a.price - b.price;
      });
    } else if (sortBy === 's-asc') sorted.sort((a, b) => a.name.localeCompare(b.name));
    else if (sortBy === 's-desc') sorted.sort((a, b) => b.name.localeCompare(a.name));
    else if (sortBy === 'v') {
      sorted.sort(
        (a, b) =>
          getProductSavingAmount(b, ownedCards) -
            getProductSavingAmount(a, ownedCards) ||
          getSingleUnitPrice(a, ownedCards) - getSingleUnitPrice(b, ownedCards)
      );
    }
    return sorted;
  }, [productsBeforeBrand, selectedBrand, sortBy, ownedCards]);

  useEffect(() => {
    if (!filterDidMountRef.current) {
      filterDidMountRef.current = true;
      return;
    }
    setVisibleLimit(PAGE_SIZE);
  }, [
    deferredSearchQuery,
    selectedCategory,
    selectedAisle,
    selectedShop,
    selectedBrand,
    onSpecialOnly,
    vatZeroOnly,
    combosOnly,
    hideEnded,
    sortBy,
  ]);

  const visibleProducts = useMemo(
    () => filteredProducts.slice(0, visibleLimit),
    [filteredProducts, visibleLimit]
  );

  useEffect(() => {
    if (visibleLimit >= filteredProducts.length) return;
    const sentinel = loadMoreRef.current;
    if (!sentinel || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisibleLimit((prev) =>
            getNextSpecialsLimit(prev, PAGE_SIZE, filteredProducts.length)
          );
        }
      },
      {rootMargin: '400px 0px'}
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [visibleLimit, filteredProducts.length]);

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
    setDebouncedQuery(rawQuery);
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
    <div className="space-y-5 min-w-0 max-w-full">
      <h1 className="sr-only">{t(language, 'nav_specials')} — South African Store Specials &amp; Flyers</h1>
      {/* Search & Store Bar (scrolls naturally on small phones to preserve feed space, sticky on sm+) */}
      <section className="sm:sticky sm:top-[64px] z-20 rounded-2xl bg-white/95 dark:bg-zinc-900/95 backdrop-blur-md p-2.5 sm:p-3.5 shadow-[0_2px_12px_rgba(15,23,42,0.06)] dark:shadow-none border border-zinc-200/70 dark:border-zinc-800/80 space-y-2">
        <div className="flex items-center gap-2">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              jumpToSearchResults();
            }}
            className="flex flex-1 min-w-0 items-center gap-1 rounded-xl bg-zinc-100/90 dark:bg-zinc-950 px-3 min-h-[48px] focus-within:ring-2 focus-within:ring-orange-600 focus-within:bg-white dark:focus-within:bg-zinc-900"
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
              className="min-h-[44px] min-w-0 flex-1 bg-transparent px-1.5 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none"
            />
            {searchQuery.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setDebouncedQuery('');
                  searchInputRef.current?.focus();
                }}
                aria-label="Clear search"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-200/70 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </form>

          {onOpenBarcodeScanner && (
            <button
              type="button"
              onClick={onOpenBarcodeScanner}
              aria-label="Scan barcode for 7-store price check"
              className="inline-flex min-h-[48px] min-w-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-orange-50 dark:bg-orange-950/45 px-3 text-xs font-semibold text-orange-800 dark:text-orange-200 hover:bg-orange-100 dark:hover:bg-orange-950/65 transition-colors whitespace-nowrap"
            >
              <ScanBarcode className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="hidden md:inline">Scan</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setFiltersOpen((v) => !v)}
            aria-expanded={filtersOpen}
            aria-label="Toggle sort and filters"
            className={`inline-flex min-h-[48px] min-w-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
              filtersOpen || activeFilterCount > 0
                ? 'bg-orange-600 text-white'
                : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200/70 dark:hover:bg-zinc-700'
            }`}
          >
            <SlidersHorizontal className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="hidden md:inline">Filters</span>
            {activeFilterCount > 0 && (
              <span className="font-mono tabular-nums">({activeFilterCount})</span>
            )}
          </button>
        </div>

        {/* Store selector strip (all 7 active stores + honest coming-soon status for SPAR & Boxer) */}
        <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none pb-0.5 pr-4 scroll-px-2">
          <button
            type="button"
            onClick={() => {
              setSelectedShop('all');
              setComingSoonNotice(null);
            }}
            className={`min-h-[44px] shrink-0 rounded-xl px-3.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              selectedShop === 'all'
                ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900'
                : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-700'
            }`}
          >
            {t(language, 'all_stores')}
          </button>
          {SHOPS.map((shop) => {
            const meta = catalogueMeta?.shops[shop.key];
            const count = meta?.itemCount;
            const fresh = getShopFreshness(meta);
            return (
              <button
                key={shop.key}
                type="button"
                title={fresh.label}
                onClick={() => {
                  setSelectedShop(shop.key);
                  setComingSoonNotice(null);
                }}
                className={`inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-xl px-3.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  selectedShop === shop.key
                    ? 'bg-orange-600 text-white shadow-2xs'
                    : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-700'
                }`}
              >
                <span>{shop.label}</span>
                {typeof count === 'number' && count > 0 && (
                  <span className="font-mono text-xs opacity-80 tabular-nums">
                    ({count.toLocaleString('en-ZA')})
                  </span>
                )}
                {fresh.ended && (
                  <span
                    className={`rounded px-1.5 py-0.5 text-xs font-bold uppercase ${
                      selectedShop === shop.key
                        ? 'bg-white/20 text-white'
                        : 'bg-red-100 dark:bg-red-950/70 text-red-700 dark:text-red-300'
                    }`}
                  >
                    Ended
                  </span>
                )}
              </button>
            );
          })}
          {COMING_SOON_SHOPS.map((cs) => (
            <button
              key={cs.key}
              type="button"
              onClick={() =>
                setComingSoonNotice(
                  `${cs.label} specials are not loaded in the catalogue yet (0 items — coming soon).`
                )
              }
              className="inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-xl border border-dashed border-zinc-300 dark:border-zinc-700 px-3.5 text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100/70 dark:hover:bg-zinc-800/50 whitespace-nowrap"
            >
              <span>{cs.label}</span>
              <span className="text-xs opacity-80">(Soon)</span>
            </button>
          ))}
        </div>

        {/* Quick SA shopper toggles & dynamic brand chips */}
        <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none pb-0.5 pr-4 scroll-px-2">
          <button
            type="button"
            onClick={() => setOnSpecialOnly((v) => !v)}
            aria-pressed={onSpecialOnly}
            className={`inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              onSpecialOnly
                ? 'bg-emerald-700 text-white shadow-2xs'
                : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200/80 dark:hover:bg-zinc-700'
            }`}
          >
            <Tag className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>On special</span>
          </button>

          <button
            type="button"
            onClick={() => setVatZeroOnly((v) => !v)}
            aria-pressed={vatZeroOnly}
            title="Show South African 0% VAT basic essentials (brown bread, maize meal, rice, plain milk, eggs, fresh veg & fruit, sanitary pads)"
            className={`inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              vatZeroOnly
                ? 'bg-emerald-700 text-white shadow-2xs'
                : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200/80 dark:hover:bg-zinc-700'
            }`}
          >
            <span>0% VAT basics</span>
          </button>

          <button
            type="button"
            onClick={() => setDataSaverImages(!dataSaverImages)}
            aria-pressed={dataSaverImages}
            title="Hide product photos to save mobile data — tap Load photo on any item"
            className={`inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              dataSaverImages
                ? 'bg-sky-700 text-white shadow-2xs'
                : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200/80 dark:hover:bg-zinc-700'
            }`}
          >
            <ImageOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{dataSaverImages ? 'Data saver: On' : 'Data saver'}</span>
          </button>

          <InfoTooltip
            mode="guide"
            label="Price guide"
            className="shrink-0 bg-zinc-100 dark:bg-zinc-800"
          />

          {(topBrands.length > 0 || selectedBrand !== 'all') && (
            <>
              <span
                aria-hidden="true"
                className="mx-0.5 h-5 w-px shrink-0 bg-zinc-200 dark:bg-zinc-700"
              />
              {selectedBrand !== 'all' && (
                <button
                  type="button"
                  onClick={() => setSelectedBrand('all')}
                  className="inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-xl bg-zinc-200/90 dark:bg-zinc-700 px-3 text-xs font-semibold text-zinc-900 dark:text-zinc-100 hover:bg-zinc-300 dark:hover:bg-zinc-600 whitespace-nowrap"
                >
                  <span>All brands</span>
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
              {selectedBrand !== 'all' &&
                !topBrands.some((b) => b.key === selectedBrand) && (
                  <button
                    type="button"
                    onClick={() => setSelectedBrand('all')}
                    aria-pressed="true"
                    className="inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-xl bg-zinc-900 dark:bg-zinc-100 px-3.5 text-xs font-semibold text-white dark:text-zinc-900 whitespace-nowrap capitalize"
                  >
                    <span>{selectedBrand.replace(/-/g, ' ')}</span>
                  </button>
                )}
              {topBrands.map((brand) => {
                const active = selectedBrand === brand.key;
                return (
                  <button
                    key={brand.key}
                    type="button"
                    aria-pressed={active}
                    onClick={() =>
                      setSelectedBrand((prev) =>
                        prev === brand.key ? 'all' : brand.key
                      )
                    }
                    className={`inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-xl px-3.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900'
                        : 'border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                    }`}
                  >
                    <span>{brand.label}</span>
                    <span className="font-mono text-xs opacity-70 tabular-nums">
                      ({brand.count})
                    </span>
                  </button>
                );
              })}
            </>
          )}
        </div>

        {comingSoonNotice && (
          <div
            role="status"
            className="flex items-center justify-between gap-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 px-3 py-2 text-xs text-zinc-700 dark:text-zinc-200"
          >
            <span>{comingSoonNotice}</span>
            <button
              type="button"
              onClick={() => setComingSoonNotice(null)}
              aria-label="Dismiss store notice"
              className="rounded-lg p-1 text-zinc-500 hover:bg-zinc-200 dark:hover:bg-zinc-700"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Collapsible secondary filters */}
        {filtersOpen && (
          <div className="gb-fade-slide-in pt-2 border-t border-zinc-100 dark:border-zinc-800 flex flex-wrap items-center gap-2">
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              aria-label="Sort specials"
              className="min-h-[44px] flex-1 sm:flex-initial sm:min-w-[180px] rounded-xl bg-zinc-100/90 dark:bg-zinc-950 px-3 text-xs font-semibold text-zinc-800 dark:text-zinc-200 focus:ring-2 focus:ring-orange-600 focus:outline-none"
            >
              <option value="p-asc">Price: Low to High</option>
              <option value="p-desc">Price: High to Low</option>
              <option value="u-asc">Unit Price: Best Value</option>
              <option value="v">Best Combo Savings</option>
              <option value="s-asc">Name: A to Z</option>
              <option value="s-desc">Name: Z to A</option>
            </select>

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

            <button
              type="button"
              onClick={() => setHideEnded((v) => !v)}
              aria-pressed={hideEnded}
              title="Hide specials whose catalogue validity date has passed"
              className={`inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                hideEnded
                  ? 'bg-red-700 text-white'
                  : 'bg-zinc-100/90 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200/70 dark:hover:bg-zinc-700'
              }`}
            >
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Hide ended</span>
            </button>

            <span className="w-full sm:w-auto sm:ml-auto text-[11px] text-zinc-500 dark:text-zinc-400">
              More stores coming soon: Spar · Boxer
            </span>
          </div>
        )}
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
                    <span className="inline-flex items-center justify-center rounded-full bg-white/20 px-2.5 py-1 text-xs font-extrabold italic tracking-wide text-white uppercase">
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
                  className={`line-clamp-2 w-full px-0.5 text-xs leading-tight transition-colors ${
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
              className={`min-h-[44px] shrink-0 rounded-full px-3.5 text-xs font-semibold transition-colors whitespace-nowrap ${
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
                className={`min-h-[44px] shrink-0 rounded-full px-3.5 text-xs font-semibold transition-colors whitespace-nowrap tabular-nums ${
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

      {/* Rotating & alternating seasonal specials carousel */}
      <section
        aria-labelledby="right-now-heading"
        aria-roledescription="carousel"
        className="space-y-3 min-w-0 max-w-full"
      >
        <div className="space-y-1 px-0.5">
          <div className="flex items-center justify-between gap-2">
            <h2
              id="right-now-heading"
              data-testid="seasonal-carousel-heading"
              aria-live="polite"
              className="font-display min-w-0 text-lg sm:text-xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100 flex items-center gap-2 whitespace-nowrap"
            >
              <Clock
                className="h-4 w-4 shrink-0 text-orange-600 dark:text-orange-300"
                aria-hidden="true"
              />
              <span className="truncate">
                {activeSeasonalSlide?.rowHeading || 'Featured specials'}
              </span>
            </h2>

            <div className="flex items-center gap-1 shrink-0">
              {seasonalSlides.length > 0 && (
                <span
                  data-testid="seasonal-carousel-counter"
                  className="font-mono text-xs font-medium text-zinc-600 dark:text-zinc-400 tabular-nums mr-1"
                >
                  {clampedSeasonalIdx + 1}/{seasonalSlides.length}
                </span>
              )}
              <button
                type="button"
                onClick={() =>
                  setSeasonalSlideIdx((idx) =>
                    stepCarouselIndex(idx, -1, seasonalSlides.length)
                  )
                }
                disabled={seasonalSlides.length <= 1}
                aria-label="Previous seasonal deal"
                data-testid="seasonal-prev-btn"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-zinc-200/75 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 hover:bg-zinc-300/80 dark:hover:bg-zinc-700 disabled:opacity-40 transition-colors"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() =>
                  setSeasonalSlideIdx((idx) =>
                    stepCarouselIndex(idx, 1, seasonalSlides.length)
                  )
                }
                disabled={seasonalSlides.length <= 1}
                aria-label="Next seasonal deal"
                data-testid="seasonal-next-btn"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-zinc-200/75 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 hover:bg-zinc-300/80 dark:hover:bg-zinc-700 disabled:opacity-40 transition-colors"
              >
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => setSeasonalManualPaused((p) => !p)}
                aria-pressed={seasonalManualPaused}
                aria-label={
                  seasonalManualPaused
                    ? 'Resume rotating seasonal deals'
                    : 'Pause rotating seasonal deals'
                }
                data-testid="seasonal-pause-btn"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-zinc-100 dark:bg-zinc-800/80 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200/80 dark:hover:bg-zinc-700 transition-colors"
              >
                {seasonalManualPaused ? (
                  <Play className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Pause className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          {seasonalSections.length > 1 && (
            <nav
              aria-label="Seasonal themes"
              className="flex flex-wrap items-center gap-x-2 gap-y-0.5"
            >
              {seasonalSections.map((sec, secIdx) => {
                const isActiveSection =
                  activeSeasonalSlide?.rowId === sec.rowId;
                return (
                  <span
                    key={sec.rowId}
                    className="inline-flex items-center gap-2"
                  >
                    {secIdx > 0 && (
                      <span
                        aria-hidden="true"
                        className="text-xs text-zinc-400 dark:text-zinc-600"
                      >
                        ·
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        setSeasonalSlideIdx(
                          resolveRowStartSlideIndex(seasonalSlides, sec.rowId)
                        )
                      }
                      aria-current={isActiveSection ? 'true' : undefined}
                      className={`inline-flex min-h-[44px] -my-2 items-center text-xs transition-colors whitespace-nowrap ${
                        isActiveSection
                          ? 'font-bold text-orange-700 dark:text-orange-300 underline decoration-2 underline-offset-4'
                          : 'font-medium text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                      }`}
                    >
                      {sec.rowHeading}
                    </button>
                  </span>
                );
              })}
            </nav>
          )}
        </div>

        <div
          ref={seasonalTrackRef}
          data-testid="seasonal-carousel-track"
          onScroll={handleSeasonalTrackScroll}
          className="relative flex overflow-x-auto snap-x snap-mandatory gap-0 sm:gap-3 scrollbar-none pb-1"
          onMouseEnter={() => setSeasonalHoverPaused(true)}
          onMouseLeave={() => setSeasonalHoverPaused(false)}
          onFocus={() => setSeasonalHoverPaused(true)}
          onBlur={() => setSeasonalHoverPaused(false)}
          onTouchStart={() => setSeasonalHoverPaused(true)}
          onTouchEnd={() => setSeasonalHoverPaused(false)}
        >
          {seasonalSlides.map((slide, slideIdx) => {
            const isActiveSlide = slideIdx === clampedSeasonalIdx;

            if (slide.slideType === 'age-gate') {
              return (
                <div
                  key={slide.key}
                  ref={(el) => {
                    seasonalCardRefs.current[slideIdx] = el;
                  }}
                  data-testid={`seasonal-slide-${slideIdx}`}
                  className="snap-center sm:snap-start shrink-0 w-full sm:w-[260px]"
                >
                  <button
                    type="button"
                    onClick={() => setConfirmed18Plus(true)}
                    className={`w-full h-full min-h-[260px] rounded-2xl bg-orange-50/90 dark:bg-orange-950/30 p-4 text-left shadow-[0_2px_10px_rgba(15,23,42,0.05)] dark:shadow-none transition-colors flex flex-col justify-between ${
                      isActiveSlide ? 'ring-1 ring-orange-500/40' : ''
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-orange-700 dark:text-orange-300">
                          {slide.rowHeading}
                        </span>
                        <ShieldCheck
                          className="h-4 w-4 text-orange-700 dark:text-orange-300"
                          aria-hidden="true"
                        />
                      </div>
                      <p className="mt-2 text-base font-bold text-zinc-900 dark:text-zinc-100">
                        Show weekend drinks
                      </p>
                      <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
                        18+ only. Please drink responsibly.
                      </p>
                    </div>
                    <span className="mt-4 inline-flex min-h-[44px] items-center gap-1.5 text-xs font-semibold text-orange-700 dark:text-orange-300">
                      <span>Tap to confirm I&apos;m 18+</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                  </button>
                </div>
              );
            }

            const card = slide.card!;
            const offers =
              seasonalOffersMap.get(`${slide.rowId}:${card.title}`) ?? [];
            const manualOffset = manualStoreOffsets[slide.key] ?? 0;
            const activeIdx = resolveStoreOfferIndex(
              offers.length,
              seasonalCycleTick + manualOffset,
              slideIdx
            );
            const activeOffer = offers[activeIdx] ?? null;
            const isCheapestOffer = activeIdx === 0 && offers.length > 1;

            return (
              <div
                key={slide.key}
                ref={(el) => {
                  seasonalCardRefs.current[slideIdx] = el;
                }}
                data-testid={`seasonal-slide-${slideIdx}`}
                data-seasonal-row={slide.rowId}
                className={`snap-center sm:snap-start shrink-0 w-full sm:w-[232px] md:w-[248px] rounded-2xl bg-white dark:bg-zinc-900 p-3 text-left shadow-[0_2px_10px_rgba(15,23,42,0.05)] dark:shadow-none flex flex-col justify-between gap-2 transition-shadow ${
                  isActiveSlide ? 'sm:ring-1 sm:ring-orange-500/45' : ''
                }`}
              >
                <div>
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <span className="text-xs font-bold tracking-tight text-orange-700 dark:text-orange-300 truncate">
                      {card.title}
                    </span>
                    {offers.length > 1 && (
                      <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 shrink-0 tabular-nums">
                        {offers.length} stores
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      activeOffer
                        ? onOpenProduct(activeOffer.id)
                        : onQuickItemShortcut(card.query)
                    }
                    className="group w-full text-left focus-visible:outline-2 focus-visible:outline-orange-600 rounded-xl"
                  >
                    {activeOffer ? (
                      <ItemTile
                        key={activeOffer.id}
                        name={activeOffer.name}
                        category={activeOffer.category}
                        store={activeOffer.store}
                        image={activeOffer.image}
                        imageWeb={activeOffer.image_web}
                        imageUrl={activeOffer.image_url}
                        size="card"
                        priority={slideIdx < 3}
                        className="group-hover:scale-[1.02]"
                      />
                    ) : catalogueStatus === 'loading' ? (
                      <div
                        aria-hidden="true"
                        className="h-32 sm:h-36 w-full rounded-xl bg-zinc-100 dark:bg-zinc-800 animate-pulse"
                      />
                    ) : null}
                  </button>

                  <div className="mt-1.5 flex items-center justify-between gap-1.5 min-h-[44px]">
                    <div className="flex items-center gap-1.5 min-w-0">
                      {activeOffer ? (
                        <ShopLogo store={activeOffer.store} size="sm" />
                      ) : (
                        <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400 truncate">
                          {catalogueStatus === 'loading'
                            ? 'Loading store prices…'
                            : '7-store comparison'}
                        </span>
                      )}
                    </div>
                    {activeOffer && offers.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setManualStoreOffsets((prev) => ({
                            ...prev,
                            [slide.key]: ((prev[slide.key] ?? 0) + 1) % offers.length,
                          }))
                        }
                        aria-label={`Switch store for ${card.title}, showing store ${activeIdx + 1} of ${offers.length}`}
                        className="inline-flex min-h-[44px] items-center gap-1 rounded-lg px-2 font-mono text-xs font-semibold text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-orange-700 dark:hover:text-orange-300 tabular-nums shrink-0"
                      >
                        <span>
                          {activeIdx + 1}/{offers.length}
                        </span>
                        <RefreshCw className="h-3 w-3" aria-hidden="true" />
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      activeOffer
                        ? onOpenProduct(activeOffer.id)
                        : onQuickItemShortcut(card.query)
                    }
                    className="block w-full text-left focus-visible:outline-2 focus-visible:outline-orange-600 rounded-xl"
                  >
                    {activeOffer ? (
                      <>
                        <div className="flex items-baseline gap-1.5">
                          <span className="font-mono text-lg font-extrabold text-zinc-900 dark:text-zinc-100 tabular-nums">
                            {formatZar(getSingleUnitPrice(activeOffer, ownedCards))}
                          </span>
                          {isCheapestOffer && (
                            <span className="text-xs font-bold text-[#005AA9] dark:text-sky-300">
                              Cheapest
                            </span>
                          )}
                        </div>
                        {activeOffer.multiBuy &&
                          (() => {
                            const bundleTotal = getEffectiveMultiBuyBundlePrice(
                              activeOffer,
                              ownedCards
                            );
                            const eachPrice = bundleTotal / activeOffer.multiBuy.qty;
                            const needsCard =
                              Boolean(activeOffer.card) &&
                              !ownedCards.includes(activeOffer.card!);
                            return (
                              <div className="mt-1 inline-flex max-w-full items-center gap-0.5 rounded-md bg-[#EEF5FC] dark:bg-sky-950/50 px-2 py-0.5 text-xs font-semibold italic text-[#005AA9] dark:text-sky-300 tabular-nums">
                                <span className="truncate">
                                  {needsCard ? 'Card: ' : ''}
                                  {activeOffer.multiBuy.qty} For{' '}
                                  {formatZar(bundleTotal)} · {formatZar(eachPrice)}{' '}
                                  ea
                                </span>
                                <ChevronRight
                                  className="h-3 w-3 shrink-0"
                                  aria-hidden="true"
                                />
                              </div>
                            );
                          })()}
                        <p className="mt-1.5 text-xs font-semibold text-zinc-900 dark:text-zinc-100 line-clamp-2 min-h-[2rem] leading-snug">
                          {activeOffer.name}
                        </p>
                      </>
                    ) : (
                      <>
                        <p className="mt-1 text-sm font-bold text-zinc-900 dark:text-zinc-100 truncate">
                          {card.title}
                        </p>
                        {card.sublabel && (
                          <p className="mt-0.5 text-xs text-zinc-600 dark:text-zinc-400">
                            {card.sublabel}
                          </p>
                        )}
                      </>
                    )}
                  </button>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      activeOffer
                        ? onOpenProduct(activeOffer.id)
                        : onQuickItemShortcut(card.query)
                    }
                    className="inline-flex min-h-[44px] items-center gap-1 text-xs font-semibold text-orange-700 dark:text-orange-300 hover:underline"
                  >
                    <span>{activeOffer ? 'View deal' : 'Cheapest price'}</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onQuickItemShortcut(card.query)}
                    className="inline-flex min-h-[44px] items-center gap-1 px-1 text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 whitespace-nowrap"
                  >
                    <Search className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Compare</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {seasonalSlides.length > 1 && (
          <div
            aria-hidden="true"
            className="flex items-center gap-1 px-0.5"
          >
            {seasonalSlides.map((slide, idx) => {
              const isCurrent = idx === clampedSeasonalIdx;
              const isSameSection =
                activeSeasonalSlide?.rowId === slide.rowId;
              return (
                <span
                  key={slide.key}
                  className={`h-1.5 flex-1 rounded-full transition-colors ${
                    isCurrent
                      ? 'bg-orange-600 dark:bg-orange-400'
                      : isSameSection
                        ? 'bg-orange-200 dark:bg-orange-900/50'
                        : 'bg-zinc-200 dark:bg-zinc-800'
                  }`}
                />
              );
            })}
          </div>
        )}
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
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
              {formatFlyerSyncAge(flyerRefreshedAt, now.getTime()) ||
                (hasAnyActiveCatalogueImage
                  ? 'Official flyers'
                  : 'Weekly specials')}
            </span>
            <button
              type="button"
              onClick={() => void handleRefreshFlyers()}
              disabled={isRefreshingFlyers}
              aria-label="Refresh weekly retailer flyers"
              data-testid="refresh-flyers-btn"
              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-zinc-100 dark:bg-zinc-800 px-2.5 text-[11px] font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200/80 dark:hover:bg-zinc-700 disabled:opacity-60 whitespace-nowrap"
            >
              <RefreshCw
                className={`h-3 w-3 ${isRefreshingFlyers ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>{isRefreshingFlyers ? 'Syncing…' : 'Refresh'}</span>
            </button>
          </div>
        </div>
        <div className="flex overflow-x-auto snap-x snap-mandatory gap-3 scrollbar-none pb-1">
          {mergedCatalogues.map((cat, idx) => (
            <StoreFlyerCard
              key={cat.store}
              store={cat.store}
              color={cat.color}
              url={cat.url}
              fallbackTitle={cat.title}
              fallbackValidLabel={cat.validLabel}
              slides={cat.slides}
              limitedBadge={cat.limitedBadge}
              shopEndedLabel={cat.shopEndedLabel}
              cardIndex={idx}
              failedCoverUrls={failedCoverUrls}
              onMarkUrlFailed={(rawUrl) => {
                setFailedCoverUrls((prev) =>
                  prev[rawUrl] ? prev : {...prev, [rawUrl]: true}
                );
              }}
            />
          ))}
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
          <span className="inline-flex flex-wrap items-center gap-1 text-xs text-zinc-600 dark:text-zinc-400">
            {selectedShop !== 'all' &&
              (() => {
                const selectedFresh = getShopFreshness(
                  catalogueMeta?.shops[selectedShop]
                );
                return (
                  <>
                    <span
                      className={
                        selectedFresh.ended
                          ? 'font-semibold text-red-700 dark:text-red-400'
                          : selectedFresh.expiringSoon
                            ? 'font-semibold text-amber-700 dark:text-amber-300'
                            : ''
                      }
                    >
                      {selectedFresh.label}
                    </span>
                    <span aria-hidden="true">·</span>
                  </>
                );
              })()}
            <span className="inline-flex items-center gap-0.5">
              <span>Prices may differ by store/province</span>
              <InfoTooltip
                topic="province"
                ariaLabel="Why prices may differ by store or province"
                className="-my-2 -mx-1"
              />
            </span>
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
            className="min-h-[44px] inline-flex items-center font-semibold text-orange-700 dark:text-orange-300 hover:underline"
          >
            Jump to {inferredAisleLabel} aisle →
          </button>
        )}
      </div>

      {selectedShop !== 'all' &&
        (selectedShop === 'dischem' ||
          selectedShop === 'clicks' ||
          (ownedCards.includes('vitality') &&
            Boolean(getStoreLoyaltyProgram(selectedShop).vitality))) && (() => {
          const loyalty = getStoreLoyaltyProgram(selectedShop);
          return (
            <div
              className={`flex items-start gap-2 rounded-xl border px-3 py-2 text-xs leading-snug ${loyalty.surfaceClass} ${loyalty.borderClass} text-zinc-700 dark:text-zinc-200`}
            >
              <ShieldCheck
                className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${loyalty.textClass}`}
                aria-hidden="true"
              />
              <p className="min-w-0">
                <strong className={loyalty.textClass}>{loyalty.name}:</strong>{' '}
                {loyalty.shortBenefit}
                {loyalty.vitality && (
                  <>
                    {' '}
                    <strong className="text-rose-700 dark:text-rose-300">
                      Vitality {loyalty.vitality.program}:
                    </strong>{' '}
                    {loyalty.vitality.headline} on marked &ldquo;V&rdquo; items (link your {loyalty.name}).
                  </>
                )}
              </p>
            </div>
          );
        })()}

      {catalogueWarning && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200/80 dark:border-amber-900/60 bg-amber-50/90 dark:bg-amber-950/35 px-3.5 py-2 text-xs text-amber-900 dark:text-amber-200"
        >
          <span>{catalogueWarning}</span>
          {onRetryLoad && (
            <button
              type="button"
              onClick={onRetryLoad}
              className="min-h-[44px] rounded-xl bg-white dark:bg-zinc-900 px-3.5 text-xs font-semibold text-zinc-800 dark:text-zinc-100"
            >
              Retry
            </button>
          )}
        </div>
      )}

      {fuzzyUsedQuery && (
        <p
          role="status"
          className="rounded-xl border border-sky-200/80 dark:border-sky-900/60 bg-sky-50/90 dark:bg-sky-950/35 px-3.5 py-2 text-xs text-sky-950 dark:text-sky-200"
        >
          No exact match for &ldquo;{deferredSearchQuery.trim()}&rdquo; — showing closest matches for{' '}
          <strong>&ldquo;{fuzzyUsedQuery}&rdquo;</strong>.
        </p>
      )}

      {/* Product Grid */}
      {catalogueStatus === 'loading' && catalogue.length <= 30 ? (
        <SpecialsGridSkeleton />
      ) : catalogueStatus === 'error' && catalogue.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-zinc-900 p-8 text-center shadow-[0_2px_10px_rgba(15,23,42,0.05)] dark:shadow-none space-y-3">
          <p className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
            Ag no — we couldn&apos;t load this week&apos;s specials right now
          </p>
          <p className="mx-auto max-w-md text-xs text-zinc-500 dark:text-zinc-400">
            Check your connection or tap below to try fetching the latest prices again.
          </p>
          {onRetryLoad && (
            <button
              type="button"
              onClick={onRetryLoad}
              className="min-h-[48px] rounded-xl bg-orange-600 px-5 text-xs sm:text-sm font-semibold text-white hover:bg-orange-700 transition-colors"
            >
              Try again
            </button>
          )}
        </div>
      ) : filteredProducts.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-zinc-900 p-8 text-center shadow-[0_2px_10px_rgba(15,23,42,0.05)] dark:shadow-none">
          <p className="text-sm font-semibold text-zinc-800 dark:text-zinc-200">
            {searchQuery.trim()
              ? `No specials available for “${searchQuery.trim()}” right now`
              : 'No matching specials found'}
          </p>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            {selectedShop !== 'all'
              ? 'Not listed at this store right now. Check all stores or reset filters.'
              : 'Try a shorter item name like milk, bread or eggs, or pick another aisle.'}
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            {selectedShop !== 'all' && (
              <button
                type="button"
                onClick={() => setSelectedShop('all')}
                className="min-h-[48px] rounded-xl bg-orange-600 px-5 py-2 text-xs font-semibold text-white hover:bg-orange-700"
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
                setSelectedBrand('all');
                setOnSpecialOnly(false);
                setVatZeroOnly(false);
                setCombosOnly(false);
                setHideEnded(false);
              }}
              className="min-h-[48px] rounded-xl bg-zinc-900 dark:bg-zinc-100 px-5 py-2 text-xs font-semibold text-white dark:text-zinc-900"
            >
              Reset filters
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2.5 sm:gap-3 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {visibleProducts.map((item, itemIdx) => (
            <SpecialsProductCard
              key={item.id}
              item={item}
              itemIdx={itemIdx}
              qty={order[item.id] || 0}
              watched={isProductWatched(item)}
              shopMetaForItem={catalogueMeta?.shops[item.store]}
              ownedCards={ownedCards}
              unitPricesEnabled={unitPricesEnabled}
              onOpenProduct={onOpenProduct}
              onToggleOrder={onToggleOrder}
              onToggleWatch={onToggleWatch}
            />
          ))}
        </div>
      )}

      {(visibleLimit < filteredProducts.length ||
        shouldShowBackToTop(scrollDepthY, visibleLimit)) && (
        <div
          ref={visibleLimit < filteredProducts.length ? loadMoreRef : undefined}
          className="pt-3 flex flex-col items-center gap-2"
        >
          {visibleLimit < filteredProducts.length && (
            <>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                Showing {visibleProducts.length.toLocaleString('en-ZA')} of{' '}
                {filteredProducts.length.toLocaleString('en-ZA')} specials
              </p>
              <button
                type="button"
                onClick={() =>
                  setVisibleLimit((prev) =>
                    getNextSpecialsLimit(prev, PAGE_SIZE, filteredProducts.length)
                  )
                }
                className="min-h-[48px] rounded-xl bg-white dark:bg-zinc-900 px-5 py-2.5 text-xs font-semibold text-zinc-800 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-700 shadow-[0_2px_10px_rgba(15,23,42,0.05)] dark:shadow-none hover:bg-zinc-50 dark:hover:bg-zinc-800"
              >
                Load more specials ({(filteredProducts.length - visibleLimit).toLocaleString('en-ZA')} remaining)
              </button>
            </>
          )}
          {shouldShowBackToTop(scrollDepthY, visibleLimit) && (
            <button
              type="button"
              onClick={() => window.scrollTo({top: 0, behavior: 'smooth'})}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 px-4 text-xs font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-colors"
            >
              <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Back to top</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
