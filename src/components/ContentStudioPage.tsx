import {
  AlertCircle,
  ArrowLeft,
  Check,
  ChevronDown,
  Copy,
  Download,
  ExternalLink,
  Film,
  Image as ImageIcon,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Trophy,
} from 'lucide-react';
import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {useJhbTodayIso} from '../hooks/useJhbTodayIso';
import {getApiJson, postApiJson} from '../lib/api';
import {
  extractFirebaseErrorCode,
  formatGoogleSignInError,
  isPopupCancelledCode,
  isPopupFallbackToRedirectCode,
} from '../lib/authHelpers';
import {
  auth,
  signInWithGooglePopup,
  signInWithGoogleRedirect,
  signOutFirebase,
  subscribeFirebaseAuth,
} from '../lib/firebase';
import type {GoogleUser} from '../lib/google';
import {
  buildCanvasImageAttemptUrls,
  buildContentSpecialsFromCatalogue,
  CANVAS_DIMENSIONS,
  CONTENT_ALL_STORES,
  CONTENT_STORE_LABELS,
  type ContentCanvasFormat,
  type ContentSpecialItem,
  type ContentThemeFilter,
  countStoresInContentItems,
  extractHashtags,
  filterAndSortContentItems,
  formatPlatformCopyText,
  type GeneratedCaptionsResponse,
  makePostDownloadFilename,
  pickCheapestOfTheWeek,
  renderTillSlipPostCanvas,
  sanitizeGeneratedCaptions,
} from '../lib/contentPost';
import {
  applyHashtagPlan,
  buildBasketHashtagPlan,
  buildCaptionsTargetKey,
  buildHashtagPlan,
} from '../lib/contentHashtags';
import {
  findProductImageUrls,
  getCanvasProxyImageUrl,
  preloadProductImagesManifest,
  preloadStoreProductImagesManifest,
  subscribeProductImagesManifest,
} from '../lib/productImages';
import {
  getImage as getOnlineImage,
  loadShopImageIndex,
  subscribeOnlineImageIndexes,
  toUrl as toOnlineImageUrl,
} from '../lib/onlineImageIndex';
import {
  BASKET_STORY_MAX_ITEMS,
  BASKET_STORY_MIN_ITEMS,
  buildBasketStoryData,
  type ContentVideoFormat,
  pickBasketStoryItems,
  prepareBasketImage,
} from '../lib/contentVideo';
import {
  type BasketImageAttempt,
  type BasketImagesLoadState,
  createBrowserBasketImageLoader,
} from '../lib/basketImages';
import {encodeSharedListLink} from '../lib/sharedListLink';
import {ContentVideoPlayer} from './ContentVideoPlayer';
import {BackToSchoolSection} from './content/BackToSchoolSection';
import {DailyPackSection} from './content/DailyPackSection';
import {CATEGORIES} from '../data/categories';
import type {CatalogueMeta, CategoryKey, IndexedProduct, ShopKey} from '../types/grocery';
import {ItemTile} from './ItemTile';
import {t} from '../lib/i18n';
import type {CatalogueLoadStatus} from './SignInScreen';

interface ContentStudioPageProps {
  catalogue: IndexedProduct[];
  catalogueMeta: CatalogueMeta | null;
  catalogueStatus: CatalogueLoadStatus;
  onRetryLoad: () => void;
}

const PLATFORMS: Array<{
  key: 'facebook' | 'instagram' | 'tiktok';
  label: string;
  hint: string;
}> = [
  {key: 'facebook', label: 'Facebook', hint: '1080×1080 · Community & family'},
  {key: 'instagram', label: 'Instagram', hint: '1080×1080 · Feed & save'},
  {key: 'tiktok', label: 'TikTok', hint: '1080×1920 · Short video & Reels'},
];

const THEME_FILTERS: Array<{
  key: ContentThemeFilter;
  label: string;
}> = [
  {key: 'all', label: 'All Items'},
  {key: 'backtoschool', label: 'Back to School'},
  {key: 'weekend', label: 'Weekend'},
  {key: 'braai', label: 'Braai & Meat'},
  {key: 'alcohol', label: 'Alcohol'},
  {key: 'staples', label: 'Staples'},
  {key: 'fresh', label: 'Fresh & Dairy'},
  {key: 'snacks', label: 'Snacks & Drinks'},
  {key: 'home', label: 'Home & Baby'},
  {key: 'bigsave', label: 'Biggest Savings'},
];

async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below
    }
  }
  if (typeof document !== 'undefined') {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    try {
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch {
      document.body.removeChild(ta);
      return false;
    }
  }
  return false;
}

function loadCanvasSafeImageElement(
  src: string,
  crossOrigin?: 'anonymous'
): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (typeof Image === 'undefined') {
      resolve(null);
      return;
    }
    const img = new Image();
    if (crossOrigin) {
      img.crossOrigin = crossOrigin;
    }
    img.decoding = 'async';
    let settled = false;
    const finish = (result: HTMLImageElement | null, reason?: 'timeout' | 'error' | 'empty') => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      img.onload = null;
      img.onerror = null;
      if (!result) {
        if (reason === 'timeout') {
          img.src = '';
        }
        console.warn(`[content-image] Failed to load (${reason ?? 'error'}): ${src}`);
      }
      resolve(result);
    };
    const timer = window.setTimeout(() => finish(null, 'timeout'), 12000);
    img.onload = () => {
      if (img.naturalWidth > 0 && img.naturalHeight > 0) {
        finish(img);
      } else {
        finish(null, 'empty');
      }
    };
    img.onerror = () => finish(null, 'error');
    img.src = src;
  });
}

function HashtagHelper({
  item,
  basketItems,
  isBasketMode,
}: {
  item: ContentSpecialItem | null;
  basketItems: ContentSpecialItem[];
  isBasketMode: boolean;
}) {
  const plan = useMemo(() => {
    if (isBasketMode) {
      return basketItems.length > 0 ? buildBasketHashtagPlan(basketItems) : null;
    }
    return item ? buildHashtagPlan(item) : null;
  }, [isBasketMode, basketItems, item]);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  if (!plan) return null;

  const copy = async (key: string, text: string) => {
    if (await copyTextToClipboard(text)) {
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((cur) => (cur === key ? null : cur)), 2000);
    }
  };

  const rows: Array<{key: string; label: string; tags: string[]}> = [
    ...PLATFORMS.map((p) => ({key: p.key, label: p.label, tags: plan.platforms[p.key]})),
    {key: 'bank', label: 'More tags (first comment)', tags: plan.bank},
  ];

  return (
    <div
      data-testid="hashtag-helper"
      className="mt-3 rounded-xl border border-zinc-200 bg-[var(--gb-slip-paper)] p-3.5 space-y-2.5"
    >
      <div>
        <h3 className="text-sm font-extrabold text-[var(--gb-slip-ink)]">
          {isBasketMode ? 'Hashtags for this basket' : 'Hashtags for this item'}
        </h3>
        <p className="text-xs text-zinc-500">
          {isBasketMode
            ? 'Basket niche + shops + local + broad tags. Works without signing in; Gemini captions use the same set.'
            : 'Product + niche + local + broad tags. Works without signing in; Gemini captions use the same set.'}
        </p>
      </div>
      {rows.map((row) => {
        const text = row.tags.join(' ');
        const isCopied = copiedKey === row.key;
        return (
          <div key={row.key} className="rounded-lg border border-zinc-200 bg-white px-2.5 py-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-xs font-bold uppercase tracking-wider text-zinc-500">
                {row.label}
              </span>
              <button
                type="button"
                data-testid={`copy-hashtags-${row.key}-btn`}
                onClick={() => void copy(row.key, text)}
                className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-bold transition-colors cursor-pointer ${
                  isCopied
                    ? 'border-emerald-700 bg-emerald-700 text-white'
                    : 'border-[var(--gb-slip-ink)] bg-white text-[var(--gb-slip-ink)] hover:bg-[var(--gb-slip-yellow)]'
                }`}
              >
                {isCopied ? (
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>{isCopied ? 'Copied!' : 'Copy'}</span>
              </button>
            </div>
            <p className="mt-0.5 break-words text-xs font-semibold leading-relaxed text-[var(--gb-slip-ink)]">
              {text}
            </p>
          </div>
        );
      })}
    </div>
  );
}

function ContentSpecialThumb({
  item,
  manifestTick,
}: {
  item: ContentSpecialItem;
  manifestTick: number;
}) {
  const resolvedUrl = useMemo(() => {
    void manifestTick;
    const candidates =
      item.imageCandidates.length > 0
        ? item.imageCandidates.map((c) => ({
            store: c.store,
            name: c.rawName,
            explicitImages: c.explicitImages,
          }))
        : [{name: item.productName}];
    return findProductImageUrls(candidates)[0] || undefined;
  }, [item, manifestTick]);

  const primary = item.imageCandidates[0];
  return (
    <ItemTile
      name={primary?.rawName || item.productName}
      category={item.category}
      store={primary?.store}
      imageWeb={resolvedUrl || primary?.explicitImages[0]}
      size="sm"
      className="border border-zinc-200 bg-white shrink-0"
    />
  );
}

export function ContentStudioPage({
  catalogue,
  catalogueMeta,
  catalogueStatus,
  onRetryLoad,
}: ContentStudioPageProps) {
  const [includeSingleStore, setIncludeSingleStore] = useState(true);
  const [themeFilter, setThemeFilter] = useState<ContentThemeFilter>('all');
  const [showMoreThemes, setShowMoreThemes] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState<'all' | CategoryKey>('all');
  const [storeFilter, setStoreFilter] = useState<'all' | ShopKey>('all');
  const [selectedId, setSelectedId] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [visibleLimit, setVisibleLimit] = useState(120);
  const [format, setFormat] = useState<ContentCanvasFormat>('square');
  const [visualMode, setVisualMode] = useState<'slip' | 'video'>('video');
  const [videoFormat, setVideoFormat] = useState<ContentVideoFormat>('price-race');
  const [basketShuffle, setBasketShuffle] = useState(0);
  const [pinnedIds, setPinnedIds] = useState<string[]>([]);
  const [includeBulkPacks, setIncludeBulkPacks] = useState(false);
  const [videoHeaderDims, setVideoHeaderDims] = useState<{
    width: number;
    height: number;
    durationSec: number;
  }>({
    width: 1080,
    height: 1920,
    durationSec: 5,
  });

  const [captions, setCaptions] = useState<GeneratedCaptionsResponse | null>(null);
  const [captionsForId, setCaptionsForId] = useState<string>('');
  const [generating, setGenerating] = useState(false);
  const [captionError, setCaptionError] = useState<string | null>(null);
  const [copiedPlatform, setCopiedPlatform] = useState<string | null>(null);

  const [fbUser, setFbUser] = useState<GoogleUser | null>(null);
  const [authChecking, setAuthChecking] = useState(true);
  const [adminAuthorized, setAdminAuthorized] = useState(false);
  const [adminActor, setAdminActor] = useState<string | null>(null);
  const [passcodeToken, setPasscodeToken] = useState<string | null>(null);
  const [passcodeAvailable, setPasscodeAvailable] = useState(false);
  const [showPasscodeForm, setShowPasscodeForm] = useState(false);
  const [passcodeInput, setPasscodeInput] = useState('');
  const [unlockingPasscode, setUnlockingPasscode] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [lastErrorCode, setLastErrorCode] = useState('');
  const [popupAttempts, setPopupAttempts] = useState(0);

  const [studioTab, setStudioTab] = useState<'today' | 'more'>('today');
  const [manifestTick, setManifestTick] = useState(0);
  const [loadedCanvasImage, setLoadedCanvasImage] = useState<HTMLImageElement | null>(
    null
  );
  const [canvasImageStatus, setCanvasImageStatus] = useState<
    'idle' | 'loading' | 'loaded' | 'none'
  >('idle');
  const [basketImages, setBasketImages] = useState<
    Map<string, HTMLImageElement | null>
  >(() => new Map());
  const [basketLoadState, setBasketLoadState] = useState<BasketImagesLoadState>({
    loadedCount: 0,
    totalCount: 0,
    isLoading: false,
  });

  const isEmbeddedIframe =
    typeof window !== 'undefined' && window.self !== window.top;

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const loadedImageCacheRef = useRef<Map<string, HTMLImageElement | null>>(new Map());
  const basketLoaderRef = useRef(
    createBrowserBasketImageLoader(prepareBasketImage)
  );
  const basketImagesReadyRef = useRef<
    Promise<Map<string, HTMLImageElement | null>> | undefined
  >(undefined);

  useEffect(() => {
    void preloadProductImagesManifest();
    const unsubLocal = subscribeProductImagesManifest(() => {
      loadedImageCacheRef.current.clear();
      basketLoaderRef.current.clearAllCaches();
      setManifestTick((t) => t + 1);
    });
    const unsubOnline = subscribeOnlineImageIndexes(() => {
      // Cache key includes attempts[0].src, so new URLs automatically refetch without
      // invalidating already-decoded canvas images.
      setManifestTick((t) => t + 1);
    });
    return () => {
      unsubLocal();
      unsubOnline();
    };
  }, []);

  const refreshAdminAuth = useCallback(
    async (overridePasscodeToken?: string | null) => {
      try {
        await auth.authStateReady().catch(() => undefined);
        const activePassToken =
          overridePasscodeToken !== undefined ? overridePasscodeToken : passcodeToken;
        let bearer = activePassToken || '';
        if (!bearer && auth.currentUser) {
          bearer = await auth.currentUser.getIdToken().catch(() => '');
        }

        const [contentAuthRes, finderAuthRes] = await Promise.all([
          getApiJson<{
            authorized?: boolean;
            actor?: string | null;
            geminiConfigured?: boolean;
          }>(
            '/api/content-auth/status',
            bearer ? {Authorization: `Bearer ${bearer}`} : undefined
          ).catch(() => null),
          getApiJson<{envConfigured?: boolean; claimed?: boolean}>(
            '/api/admin/image-finder/auth/status'
          ).catch(() => null),
        ]);

        if (finderAuthRes) {
          setPasscodeAvailable(
            Boolean(finderAuthRes.envConfigured || finderAuthRes.claimed)
          );
        }

        if (contentAuthRes) {
          setAdminAuthorized(Boolean(contentAuthRes.authorized));
          setAdminActor(contentAuthRes.actor || null);
          if (!contentAuthRes.authorized && activePassToken) {
            setPasscodeToken(null);
          }
        } else {
          setAdminAuthorized(false);
          setAdminActor(null);
        }
      } finally {
        setAuthChecking(false);
      }
    },
    [passcodeToken]
  );

  useEffect(() => {
    let active = true;
    const unsubscribe = subscribeFirebaseAuth((nextUser) => {
      if (!active) return;
      setFbUser(nextUser);
      if (nextUser) {
        setAuthError(null);
        setLastErrorCode('');
        setPopupAttempts(0);
      }
      void refreshAdminAuth();
    });
    void refreshAdminAuth();
    return () => {
      active = false;
      unsubscribe();
    };
  }, [refreshAdminAuth]);

  const todayIso = useJhbTodayIso();
  const allSpecials = useMemo(
    () =>
      buildContentSpecialsFromCatalogue(catalogue, catalogueMeta, {
        minStores: includeSingleStore ? 1 : 2,
        includeAlcohol: true,
        includeOutdoorBraai: true,
        includeAllCategories: true,
        todayIso,
      }),
    [catalogue, catalogueMeta, includeSingleStore, todayIso]
  );

  const themeCounts = useMemo(() => {
    const counts = {} as Record<ContentThemeFilter, number>;
    for (const t of THEME_FILTERS) {
      counts[t.key] =
        t.key === 'all'
          ? allSpecials.length
          : filterAndSortContentItems(allSpecials, t.key).length;
    }
    return counts;
  }, [allSpecials]);

  const themeFilteredItems = useMemo(
    () => filterAndSortContentItems(allSpecials, themeFilter),
    [allSpecials, themeFilter]
  );

  const categoryCounts = useMemo(() => {
    const counts: Partial<Record<CategoryKey, number>> = {};
    for (const item of themeFilteredItems) {
      counts[item.category] = (counts[item.category] || 0) + 1;
    }
    return counts;
  }, [themeFilteredItems]);

  const categoryFilteredItems = useMemo(
    () =>
      categoryFilter === 'all'
        ? themeFilteredItems
        : themeFilteredItems.filter((item) => item.category === categoryFilter),
    [themeFilteredItems, categoryFilter]
  );

  const storeCounts = useMemo(
    () => countStoresInContentItems(categoryFilteredItems),
    [categoryFilteredItems]
  );

  const filteredItems = useMemo(() => {
    const byStore =
      storeFilter === 'all'
        ? categoryFilteredItems
        : categoryFilteredItems.filter((item) =>
            item.stores.some((s) => s.store === storeFilter)
          );

    const q = searchQuery.trim().toLowerCase();
    if (!q) return byStore;
    const tokens = q.split(/\s+/).filter(Boolean);
    return byStore.filter((item) => {
      const hay = `${item.productName} ${item.sizeLabel} ${item.category} ${item.stores
        .map((s) => `${s.storeLabel} ${s.store}`)
        .join(' ')}`.toLowerCase();
      return tokens.every((tok) => hay.includes(tok));
    });
  }, [categoryFilteredItems, storeFilter, searchQuery]);

  // Reset pagination when filters or search change
  useEffect(() => {
    setVisibleLimit(120);
  }, [includeSingleStore, themeFilter, categoryFilter, storeFilter, searchQuery]);

  const cheapestOfWeek = useMemo(
    () => pickCheapestOfTheWeek(filteredItems.length > 0 ? filteredItems : allSpecials),
    [filteredItems, allSpecials]
  );

  const selectedItem: ContentSpecialItem | null = useMemo(() => {
    if (!selectedId || allSpecials.length === 0) return null;
    return (
      filteredItems.find((item) => item.id === selectedId) ||
      allSpecials.find((item) => item.id === selectedId) ||
      null
    );
  }, [allSpecials, filteredItems, selectedId]);

  const getItemCanvasAttempts = useCallback(
    (item: ContentSpecialItem): BasketImageAttempt[] => {
      const candidates =
        item.imageCandidates.length > 0
          ? item.imageCandidates.map((c) => ({
              store: c.store,
              name: c.rawName,
              explicitImages: c.explicitImages,
            }))
          : [{name: item.productName}];

      const onlineUrls: string[] = [];
      const seenStores = new Set<string>();
      for (const c of item.imageCandidates) {
        if (c.store && !seenStores.has(c.store)) {
          seenStores.add(c.store);
          void preloadStoreProductImagesManifest(c.store);
          void loadShopImageIndex(c.store);
        }
        const hit = getOnlineImage({
          store: c.store,
          name: c.rawName,
        });
        if (hit) {
          const resolved = toOnlineImageUrl(hit);
          if (resolved) onlineUrls.push(resolved);
        }
      }
      if (item.imageCandidates.length === 0) {
        const hit = getOnlineImage({name: item.productName});
        if (hit) {
          const resolved = toOnlineImageUrl(hit);
          if (resolved) onlineUrls.push(resolved);
        }
      }

      const matchedUrls = Array.from(
        new Set([...onlineUrls, ...findProductImageUrls(candidates)])
      );
      const currentHost =
        typeof window !== 'undefined' ? window.location.hostname : undefined;
      return buildCanvasImageAttemptUrls(
        matchedUrls,
        getCanvasProxyImageUrl,
        currentHost
      );
    },
    []
  );

  const isBasketMode = visualMode === 'video' && videoFormat === 'basket-story';

  const pinnedItems = useMemo(() => {
    if (pinnedIds.length === 0 || allSpecials.length === 0) return [];
    const byId = new Map<string, ContentSpecialItem>();
    for (const item of allSpecials) {
      byId.set(item.id, item);
    }
    const ordered: ContentSpecialItem[] = [];
    for (const id of pinnedIds) {
      const found = byId.get(id);
      if (found) ordered.push(found);
    }
    return ordered;
  }, [pinnedIds, allSpecials]);

  const basketItems = useMemo(
    () =>
      pickBasketStoryItems(
        filteredItems,
        basketShuffle,
        (item) =>
          basketLoaderRef.current.isPreferredForBasket(
            item.id,
            getItemCanvasAttempts(item)
          ),
        pinnedItems,
        {includeBulkPacks}
      ),
    [filteredItems, basketShuffle, getItemCanvasAttempts, pinnedItems, includeBulkPacks]
  );

  const basketSummaryData = useMemo(
    () => buildBasketStoryData(basketItems),
    [basketItems]
  );

  const loadItemCanvasImage = useCallback(
    async (
      item: ContentSpecialItem,
      isCancelled?: () => boolean
    ): Promise<{image: HTMLImageElement | null; hasAttempts: boolean}> => {
      const attempts = getItemCanvasAttempts(item);

      if (attempts.length === 0) {
        return {image: null, hasAttempts: false};
      }

      const cacheKey = `${item.id}::${attempts[0].src}`;
      if (loadedImageCacheRef.current.has(cacheKey)) {
        return {
          image: loadedImageCacheRef.current.get(cacheKey) || null,
          hasAttempts: true,
        };
      }

      let winner: HTMLImageElement | null = null;
      for (const attempt of attempts.slice(0, 6)) {
        if (isCancelled?.()) return {image: null, hasAttempts: true};
        const loaded = await loadCanvasSafeImageElement(
          attempt.src,
          attempt.crossOrigin
        );
        if (loaded) {
          winner = loaded;
          break;
        }
      }
      if (!isCancelled?.()) {
        loadedImageCacheRef.current.set(cacheKey, winner);
      }
      return {image: winner, hasAttempts: true};
    },
    [getItemCanvasAttempts]
  );

  // Resolve and preload CORS-safe product image whenever selectedItem or manifest changes
  useEffect(() => {
    if (studioTab !== 'more') return;
    if (!selectedItem) {
      setLoadedCanvasImage(null);
      setCanvasImageStatus('idle');
      return;
    }

    let active = true;
    setLoadedCanvasImage(null);
    setCanvasImageStatus('loading');

    void (async () => {
      const {image, hasAttempts} = await loadItemCanvasImage(
        selectedItem,
        () => !active
      );
      if (!active) return;
      if (!hasAttempts) {
        setLoadedCanvasImage(null);
        setCanvasImageStatus('none');
        return;
      }
      setLoadedCanvasImage(image);
      setCanvasImageStatus(image ? 'loaded' : 'none');
    })();

    return () => {
      active = false;
    };
  }, [studioTab, selectedItem, manifestTick, loadItemCanvasImage]);

  // Race attempt URLs in parallel per Basket Story item, update progressively,
  // warm cutout + dominant colour caches, and idle-prefetch the next 2 shuffle batches.
  useEffect(() => {
    if (studioTab !== 'more') return;
    if (basketItems.length === 0) {
      basketImagesReadyRef.current = Promise.resolve(new Map());
      setBasketImages(new Map());
      setBasketLoadState({loadedCount: 0, totalCount: 0, isLoading: false});
      return;
    }

    let active = true;
    let cancelPrefetch: (() => void) | null = null;
    const batchInputs = basketItems.map((bItem) => ({
      id: bItem.id,
      attempts: getItemCanvasAttempts(bItem),
    }));

    const {readyPromise, cancel} = basketLoaderRef.current.loadBatch(batchInputs, {
      onUpdate: (nextMap, state) => {
        if (!active) return;
        setBasketImages(nextMap);
        setBasketLoadState(state);
      },
      isCancelled: () => !active,
    });
    basketImagesReadyRef.current = readyPromise;

    void readyPromise.then(() => {
      if (!active || filteredItems.length === 0) return;
      const upcoming = [basketShuffle + 1, basketShuffle + 2].map((s) =>
        pickBasketStoryItems(
          filteredItems,
          s,
          (item) =>
            basketLoaderRef.current.isPreferredForBasket(
              item.id,
              getItemCanvasAttempts(item)
            ),
          pinnedItems,
          {includeBulkPacks}
        ).map((bItem) => ({
          id: bItem.id,
          attempts: getItemCanvasAttempts(bItem),
        }))
      );
      cancelPrefetch = basketLoaderRef.current.prefetchBatches(
        upcoming,
        () => !active
      );
    });

    return () => {
      active = false;
      cancel();
      cancelPrefetch?.();
    };
  }, [
    studioTab,
    basketItems,
    basketShuffle,
    filteredItems,
    manifestTick,
    getItemCanvasAttempts,
    pinnedItems,
    includeBulkPacks,
  ]);

  // Draw static till-slip PNG canvas when slip mode is active and an item is chosen
  useEffect(() => {
    if (visualMode !== 'slip' || !selectedItem) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    let active = true;

    renderTillSlipPostCanvas(canvas, selectedItem, format, loadedCanvasImage);

    if (typeof document !== 'undefined' && document.fonts?.ready) {
      void document.fonts.ready.then(() => {
        if (!active || !canvasRef.current) return;
        renderTillSlipPostCanvas(
          canvasRef.current,
          selectedItem,
          format,
          loadedCanvasImage
        );
      });
    }

    return () => {
      active = false;
    };
  }, [visualMode, selectedItem, format, loadedCanvasImage]);

  const handleTogglePinItem = useCallback((id: string) => {
    setPinnedIds((prev) => {
      if (prev.includes(id)) {
        return prev.filter((p) => p !== id);
      }
      if (prev.length >= BASKET_STORY_MAX_ITEMS) {
        return prev;
      }
      return [...prev, id];
    });
    setCaptionError(null);
  }, []);

  const handleUnpinItem = useCallback((id: string) => {
    setPinnedIds((prev) => prev.filter((p) => p !== id));
    setCaptionError(null);
  }, []);

  const handleClearPins = useCallback(() => {
    setPinnedIds([]);
    setCaptionError(null);
  }, []);

  const handleToggleBulkPacks = useCallback(() => {
    setIncludeBulkPacks((prev) => !prev);
  }, []);

  const handleSelectCheapestOfWeek = useCallback(() => {
    if (!cheapestOfWeek) return;
    if (isBasketMode) {
      handleTogglePinItem(cheapestOfWeek.id);
      return;
    }
    setSelectedId(cheapestOfWeek.id);
    setCaptionError(null);
  }, [cheapestOfWeek, isBasketMode, handleTogglePinItem]);

  const handleSelectItem = useCallback(
    (id: string) => {
      if (isBasketMode) {
        handleTogglePinItem(id);
        return;
      }
      setSelectedId(id);
      setCaptionError(null);
    },
    [isBasketMode, handleTogglePinItem]
  );

  const handleDownloadPng = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || !selectedItem) return;
    renderTillSlipPostCanvas(canvas, selectedItem, format, loadedCanvasImage);
    const filename = makePostDownloadFilename(selectedItem.productName, format);

    const triggerLink = (href: string, revoke?: boolean) => {
      const a = document.createElement('a');
      a.href = href;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      if (revoke) {
        window.setTimeout(() => URL.revokeObjectURL(href), 2000);
      }
    };

    if (typeof canvas.toBlob === 'function') {
      canvas.toBlob((blob) => {
        if (blob) {
          const url = URL.createObjectURL(blob);
          triggerLink(url, true);
        } else {
          triggerLink(canvas.toDataURL('image/png'));
        }
      }, 'image/png');
    } else {
      triggerLink(canvas.toDataURL('image/png'));
    }
  }, [selectedItem, format, loadedCanvasImage]);

  const handleVideoFormatDims = useCallback(
    (width: number, height: number, durationSec = 5) => {
      setVideoHeaderDims({width, height, durationSec});
    },
    []
  );

  const handleShuffleBasket = useCallback(() => {
    setBasketShuffle((prev) => prev + 1);
  }, []);

  const handleSwitchToMultiStore = useCallback(() => {
    setIncludeSingleStore(false);
  }, []);

  const handleAdminGoogleSignIn = useCallback(async () => {
    if (signingIn) return;
    setSigningIn(true);
    setAuthError(null);
    setCaptionError(null);
    setLastErrorCode('');
    try {
      await signInWithGooglePopup();
      await refreshAdminAuth();
    } catch (err) {
      const code = extractFirebaseErrorCode(err);
      if (!isPopupCancelledCode(code)) {
        console.error('[ContentStudio GoogleSignIn]', err);
      }
      setLastErrorCode(code);
      setPopupAttempts((prev) => prev + 1);
      setAuthError(formatGoogleSignInError(err, {isEmbeddedIframe}));
    } finally {
      setSigningIn(false);
    }
  }, [signingIn, isEmbeddedIframe, refreshAdminAuth]);

  const handleAdminRedirectSignIn = useCallback(async () => {
    if (signingIn || isEmbeddedIframe) return;
    setSigningIn(true);
    setAuthError(null);
    let navigating = false;
    try {
      await signInWithGoogleRedirect();
      navigating = true;
    } catch (err) {
      setAuthError(formatGoogleSignInError(err, {isEmbeddedIframe}));
    } finally {
      if (!navigating) {
        setSigningIn(false);
      }
    }
  }, [signingIn, isEmbeddedIframe]);

  const handleAdminSignOut = useCallback(async () => {
    setPasscodeToken(null);
    setAdminAuthorized(false);
    setAdminActor(null);
    setAuthError(null);
    setCaptionError(null);
    if (auth.currentUser) {
      await signOutFirebase().catch(() => undefined);
    }
    await refreshAdminAuth(null);
  }, [refreshAdminAuth]);

  const handlePasscodeSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      const trimmed = passcodeInput.trim();
      if (!trimmed || unlockingPasscode) return;
      setUnlockingPasscode(true);
      setAuthError(null);
      setCaptionError(null);
      try {
        const res = await postApiJson<{token?: string}>(
          '/api/admin/image-finder/auth/login',
          {passcode: trimmed}
        );
        if (!res.token) {
          throw new Error('Could not verify admin passcode.');
        }
        setPasscodeToken(res.token);
        setPasscodeInput('');
        setShowPasscodeForm(false);
        await refreshAdminAuth(res.token);
      } catch (err) {
        setAuthError(
          err instanceof Error && err.message.trim()
            ? err.message.trim()
            : 'Incorrect admin passcode.'
        );
      } finally {
        setUnlockingPasscode(false);
      }
    },
    [passcodeInput, unlockingPasscode, refreshAdminAuth]
  );

  const handleGenerateCaptions = useCallback(async () => {
    if (generating) return;
    if (isBasketMode) {
      if (basketItems.length < BASKET_STORY_MIN_ITEMS || !basketSummaryData) return;
    } else if (!selectedItem) {
      return;
    }
    setGenerating(true);
    setCaptionError(null);
    setCopiedPlatform(null);
    try {
      await auth.authStateReady().catch(() => undefined);
      let bearer = passcodeToken || '';
      if (!bearer && auth.currentUser) {
        bearer = await auth.currentUser.getIdToken().catch(() => '');
      }
      if (!bearer) {
        setCaptionError(
          'Sign in with your admin Gmail account (or admin passcode) below to generate social captions.'
        );
        setGenerating(false);
        return;
      }

      const targetKey = buildCaptionsTargetKey(
        isBasketMode,
        selectedItem,
        basketItems
      );

      let raw: GeneratedCaptionsResponse;
      if (isBasketMode && basketSummaryData) {
        raw = await postApiJson<GeneratedCaptionsResponse>(
          '/api/content-captions',
          {
            basket: basketSummaryData.entries.map((entry, idx) => ({
              productName: entry.name,
              sizeLabel: entry.sizeLabel,
              lowestPrice: entry.price,
              cheapestStoreLabel: entry.shopLabel,
              savings: entry.savings,
              category: entry.category,
              isBraai: entry.isBraai,
              isAlcohol: basketItems[idx]?.isAlcohol ?? false,
            })),
            total: basketSummaryData.total,
            totalSavings: basketSummaryData.totalSavings,
            personality: basketSummaryData.personality,
            validUntilLabel: basketSummaryData.validUntilLabel,
          },
          {Authorization: `Bearer ${bearer}`}
        );
      } else {
        const item = selectedItem!;
        raw = await postApiJson<GeneratedCaptionsResponse>(
          '/api/content-captions',
          {
            productName: item.productName,
            sizeLabel: item.sizeLabel,
            validUntilLabel: item.validUntilLabel,
            category: item.category,
            isAlcohol: item.isAlcohol,
            isBraai: item.isBraai,
            stores: item.stores.map((s) => ({
              storeLabel: s.storeLabel,
              price: s.price,
              isCheapest: s.isCheapest,
            })),
          },
          {Authorization: `Bearer ${bearer}`}
        );
      }

      // Hashtags come from our own plan (product/basket, niche, local, broad), not from the model.
      let nextCaptions = applyHashtagPlan(
        sanitizeGeneratedCaptions(raw),
        isBasketMode
          ? buildBasketHashtagPlan(basketItems)
          : buildHashtagPlan(selectedItem!)
      );

      const linkItems = isBasketMode
        ? basketItems
        : selectedItem
          ? [selectedItem]
          : [];
      if (linkItems.length > 0) {
        try {
          const linkRes = await encodeSharedListLink(
            linkItems.map((it) => ({
              name: it.sizeLabel
                ? `${it.productName} ${it.sizeLabel}`
                : it.productName,
              qty: 1,
            }))
          );
          if (linkRes.url && !linkRes.oversized) {
            const line = isBasketMode
              ? `Compare this basket: ${linkRes.url}`
              : `Compare this item: ${linkRes.url}`;
            const append = (cap: string) =>
              cap.includes(linkRes.url)
                ? cap
                : `${cap.trim()}\n\n${line}`.trim();
            nextCaptions = {
              ...nextCaptions,
              facebook: {
                ...nextCaptions.facebook,
                caption: append(nextCaptions.facebook.caption),
              },
              instagram: {
                ...nextCaptions.instagram,
                caption: append(nextCaptions.instagram.caption),
              },
              tiktok: {
                ...nextCaptions.tiktok,
                caption: append(nextCaptions.tiktok.caption),
              },
            };
          }
        } catch {
          // Keep generated captions if link encoding fails
        }
      }
      setCaptions(nextCaptions);
      setCaptionsForId(targetKey);
    } catch (err) {
      setCaptionError(
        err instanceof Error && err.message.trim()
          ? err.message.trim()
          : 'Could not generate captions right now. Please try again.'
      );
    } finally {
      setGenerating(false);
    }
  }, [isBasketMode, basketItems, basketSummaryData, selectedItem, generating, passcodeToken]);

  const handleCopyPlatform = useCallback(
    async (platform: 'facebook' | 'instagram' | 'tiktok') => {
      if (!captions) return;
      const copyText = formatPlatformCopyText(captions[platform]);
      if (!copyText) return;
      const ok = await copyTextToClipboard(copyText);
      if (ok) {
        setCopiedPlatform(platform);
        window.setTimeout(() => {
          setCopiedPlatform((cur) => (cur === platform ? null : cur));
        }, 2200);
      }
    },
    [captions]
  );

  const dims = CANVAS_DIMENSIONS[format];
  const captionsTargetKey = buildCaptionsTargetKey(
    isBasketMode,
    selectedItem,
    basketItems
  );
  const canGenerateCaptions = isBasketMode
    ? basketItems.length >= BASKET_STORY_MIN_ITEMS && Boolean(basketSummaryData)
    : Boolean(selectedItem);
  const captionsStale =
    Boolean(captions) && Boolean(captionsTargetKey) && captionsForId !== captionsTargetKey;

  return (
    <div
      data-testid="content-studio-scroll"
      className="h-dvh w-full overflow-y-auto overflow-x-hidden overscroll-contain bg-[var(--gb-studio-bg)] text-[var(--gb-slip-ink)] [-webkit-overflow-scrolling:touch]"
    >
      {/* Studio Top Bar */}
      <header className="border-b-2 border-[var(--gb-slip-ink)] bg-[var(--gb-slip-yellow)]">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-[var(--gb-slip-ink)] text-sm font-black text-[var(--gb-slip-yellow)]">
              GB
            </span>
            <div className="min-w-0">
              <div className="flex items-baseline gap-2">
                <h1
                  style={{fontFamily: 'var(--font-flyer)'}}
                  className="truncate text-lg sm:text-xl font-extrabold tracking-tight text-[var(--gb-slip-ink)]"
                >
                  Content Studio
                </h1>
                <span className="font-mono text-xs font-bold uppercase tracking-wider text-[var(--gb-slip-ink)]/75">
                  · Admin
                </span>
              </div>
              <p className="font-mono text-xs font-semibold text-[var(--gb-slip-ink)]/80">
                {allSpecials.length > 0
                  ? `${allSpecials.length.toLocaleString()} items across 8 stores`
                  : 'Daily pack & post tools'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!authChecking && (
              adminAuthorized ? (
                <button
                  type="button"
                  data-testid="content-header-signout-btn"
                  onClick={() => void handleAdminSignOut()}
                  title={`Authorised as ${adminActor || fbUser?.email || 'Admin'}`}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border-2 border-[var(--gb-slip-ink)] bg-[var(--gb-slip-ink)] px-3 py-1.5 text-xs font-bold text-[var(--gb-slip-yellow)] hover:bg-zinc-800 transition-colors cursor-pointer"
                >
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="max-w-[140px] truncate">
                    {adminActor || fbUser?.email || 'Admin unlocked'}
                  </span>
                  <LogOut className="h-3.5 w-3.5 shrink-0 opacity-80" aria-hidden="true" />
                </button>
              ) : (
                <button
                  type="button"
                  data-testid="content-header-signin-btn"
                  disabled={signingIn}
                  onClick={() => void handleAdminGoogleSignIn()}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border-2 border-[var(--gb-slip-ink)] bg-[var(--gb-slip-ink)] px-3 py-1.5 text-xs font-bold text-[var(--gb-slip-yellow)] hover:bg-zinc-800 disabled:opacity-60 transition-colors cursor-pointer"
                >
                  {signingIn ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>{fbUser ? 'Switch Google' : 'Sign in'}</span>
                </button>
              )
            )}

            <a
              href="/"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border-2 border-[var(--gb-slip-ink)] bg-[var(--gb-slip-paper)] px-3 py-1.5 text-xs font-bold text-[var(--gb-slip-ink)] hover:bg-white transition-colors whitespace-nowrap"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Back to app</span>
            </a>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-4 sm:px-6 sm:py-6 space-y-5">
        {/* Two-tab switcher: Today (default) and More tools */}
        <div
          role="tablist"
          aria-label="Content Studio sections"
          className="mx-auto grid max-w-2xl grid-cols-2 gap-1 rounded-2xl border-2 border-[var(--gb-slip-ink)] bg-white p-1"
        >
          <button
            type="button"
            role="tab"
            id="content-tab-today"
            aria-selected={studioTab === 'today'}
            aria-controls="content-panel-today"
            data-testid="content-tab-today"
            onClick={() => setStudioTab('today')}
            className={`inline-flex min-h-[44px] items-center justify-center rounded-xl px-3 text-sm font-extrabold transition-colors whitespace-nowrap cursor-pointer ${
              studioTab === 'today'
                ? 'bg-[var(--gb-slip-ink)] text-[var(--gb-slip-yellow)]'
                : 'text-[var(--gb-slip-ink)] hover:bg-[var(--gb-slip-paper)]'
            }`}
          >
            Today
          </button>
          <button
            type="button"
            role="tab"
            id="content-tab-more"
            aria-selected={studioTab === 'more'}
            aria-controls="content-panel-more"
            data-testid="content-tab-more"
            onClick={() => setStudioTab('more')}
            className={`inline-flex min-h-[44px] items-center justify-center rounded-xl px-3 text-sm font-extrabold transition-colors whitespace-nowrap cursor-pointer ${
              studioTab === 'more'
                ? 'bg-[var(--gb-slip-ink)] text-[var(--gb-slip-yellow)]'
                : 'text-[var(--gb-slip-ink)] hover:bg-[var(--gb-slip-paper)]'
            }`}
          >
            More tools
          </button>
        </div>

        {studioTab === 'today' ? (
          <div id="content-panel-today" role="tabpanel" aria-labelledby="content-tab-today">
            {!(catalogueStatus === 'loading' && allSpecials.length === 0) &&
            allSpecials.length === 0 ? (
              <div className="mx-auto flex max-w-2xl min-h-[320px] flex-col items-center justify-center gap-4 rounded-2xl border-2 border-[var(--gb-slip-ink)] bg-[var(--gb-slip-paper)] p-8 text-center">
                <p className="text-base font-bold text-[var(--gb-slip-ink)]">
                  No matching specials found right now.
                </p>
                <button
                  type="button"
                  onClick={onRetryLoad}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[var(--gb-slip-ink)] px-4 text-sm font-bold text-[var(--gb-slip-yellow)] cursor-pointer"
                >
                  <RefreshCw className="h-4 w-4" aria-hidden="true" />
                  <span>Reload current specials</span>
                </button>
              </div>
            ) : (
              <DailyPackSection
                catalogue={catalogue}
                catalogueMeta={catalogueMeta}
                isLoading={catalogueStatus === 'loading' && allSpecials.length < 200}
                onCopyText={copyTextToClipboard}
                loadImage={loadCanvasSafeImageElement}
              />
            )}
          </div>
        ) : catalogueStatus === 'loading' && allSpecials.length === 0 ? (
          <div
            id="content-panel-more"
            role="tabpanel"
            aria-labelledby="content-tab-more"
            className="flex min-h-[320px] flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-[var(--gb-slip-ink)]/25 bg-white p-8 text-center"
          >
            <Loader2 className="h-7 w-7 animate-spin text-[var(--gb-slip-ink)]" aria-hidden="true" />
            <p className="font-mono text-sm font-semibold text-[var(--gb-slip-ink)]">
              Loading current specials across all 8 supermarkets…
            </p>
          </div>
        ) : allSpecials.length === 0 ? (
          <div
            id="content-panel-more"
            role="tabpanel"
            aria-labelledby="content-tab-more"
            className="flex min-h-[320px] flex-col items-center justify-center gap-4 rounded-2xl border-2 border-[var(--gb-slip-ink)] bg-[var(--gb-slip-paper)] p-8 text-center"
          >
            <p className="text-base font-bold text-[var(--gb-slip-ink)]">
              No matching specials found right now.
            </p>
            <button
              type="button"
              onClick={onRetryLoad}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[var(--gb-slip-ink)] px-4 text-sm font-bold text-[var(--gb-slip-yellow)] cursor-pointer"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span>Reload current specials</span>
            </button>
          </div>
        ) : (
          <div
            id="content-panel-more"
            role="tabpanel"
            aria-labelledby="content-tab-more"
            className="space-y-6"
          >
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
            {/* LEFT: CURRENT & WEEKEND SPECIAL PICKER */}
            <section
              aria-label="Pick current special"
              className="lg:col-span-4 rounded-2xl border-2 border-[var(--gb-slip-ink)] bg-white p-4 shadow-[4px_4px_0px_var(--gb-slip-ink)]"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-zinc-200">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-sm font-extrabold uppercase tracking-wider text-[var(--gb-slip-ink)]">
                    {isBasketMode ? '1. Pin Basket Items' : '1. Pick Special'}
                  </h2>
                  {isBasketMode && (
                    <span
                      data-testid="picker-basket-pin-count"
                      className="rounded border border-[var(--gb-slip-ink)] bg-[var(--gb-slip-yellow)] px-1.5 py-0.5 font-mono text-xs font-extrabold text-[var(--gb-slip-ink)]"
                    >
                      In basket {pinnedIds.length}/{BASKET_STORY_MAX_ITEMS}
                    </span>
                  )}
                </div>
                {cheapestOfWeek && (
                  <button
                    type="button"
                    data-testid="pick-cheapest-week-btn"
                    onClick={handleSelectCheapestOfWeek}
                    aria-pressed={
                      isBasketMode
                        ? pinnedIds.includes(cheapestOfWeek.id)
                        : selectedItem?.id === cheapestOfWeek.id
                    }
                    className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border-2 px-2.5 py-1 text-xs font-extrabold transition-colors cursor-pointer ${
                      (
                        isBasketMode
                          ? pinnedIds.includes(cheapestOfWeek.id)
                          : selectedItem?.id === cheapestOfWeek.id
                      )
                        ? 'border-[var(--gb-slip-ink)] bg-[var(--gb-slip-yellow)] text-[var(--gb-slip-ink)]'
                        : 'border-[var(--gb-slip-ink)]/30 bg-[var(--gb-slip-paper)] text-[var(--gb-slip-ink)] hover:border-[var(--gb-slip-ink)]'
                    }`}
                  >
                    <Trophy className="h-3.5 w-3.5 text-[var(--gb-danger)]" aria-hidden="true" />
                    <span>Top pick</span>
                  </button>
                )}
              </div>

              {/* Search */}
              <div className="mt-3">
                <label htmlFor="content-special-search" className="sr-only">
                  Search specials
                </label>
                <div className="relative">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400"
                    aria-hidden="true"
                  />
                  <input
                    id="content-special-search"
                    data-testid="content-special-search"
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search books, pencils, easy meals, braai…"
                    className="min-h-[44px] w-full rounded-xl border border-zinc-300 bg-zinc-50 py-2.5 pl-9 pr-3 text-sm text-[var(--gb-slip-ink)] placeholder:text-zinc-400 focus:border-[var(--gb-slip-ink)] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              {/* Theme Filter Bar */}
              <div className="mt-3">
                <div
                  role="group"
                  aria-label="Special theme filters"
                  className="flex flex-wrap gap-2"
                >
                  {THEME_FILTERS.filter((tf) => {
                    const isPrimary =
                      tf.key === 'all' ||
                      tf.key === 'backtoschool' ||
                      tf.key === 'weekend' ||
                      tf.key === 'braai';
                    return (
                      isPrimary ||
                      showMoreThemes ||
                      themeFilter === tf.key
                    );
                  }).map((tf) => {
                    const active = themeFilter === tf.key;
                    return (
                      <button
                        key={tf.key}
                        type="button"
                        data-testid={`theme-filter-${tf.key}`}
                        aria-pressed={active}
                        onClick={() => setThemeFilter(tf.key)}
                        className={`min-h-[44px] rounded-lg border px-3 py-1 text-xs font-bold transition-colors motion-reduce:transition-none cursor-pointer ${
                          active
                            ? 'border-[var(--gb-slip-ink)] bg-[var(--gb-slip-ink)] text-[var(--gb-slip-yellow)]'
                            : 'border-zinc-300 bg-[var(--gb-slip-paper)] text-[var(--gb-slip-ink)] hover:border-[var(--gb-slip-ink)]'
                        }`}
                      >
                        {tf.label}{' '}
                        <span className={active ? 'text-[var(--gb-slip-yellow)]/80' : 'text-zinc-500'}>
                          ({themeCounts[tf.key].toLocaleString()})
                        </span>
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    data-testid="theme-filter-more"
                    aria-expanded={
                      showMoreThemes ||
                      themeFilter === 'alcohol' ||
                      themeFilter === 'staples'
                    }
                    onClick={() => setShowMoreThemes((prev) => !prev)}
                    className="inline-flex min-h-[44px] items-center gap-1 rounded-lg border border-zinc-300 bg-[var(--gb-slip-paper)] px-3 py-1 text-xs font-bold text-[var(--gb-slip-ink)] transition-colors motion-reduce:transition-none hover:border-[var(--gb-slip-ink)] cursor-pointer"
                  >
                    <span>
                      {t(
                        'en',
                        showMoreThemes ||
                          themeFilter === 'alcohol' ||
                          themeFilter === 'staples'
                          ? 'filter_less'
                          : 'filter_more'
                      )}
                    </span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 transition-transform duration-150 motion-reduce:transition-none ${
                        showMoreThemes ||
                        themeFilter === 'alcohol' ||
                        themeFilter === 'staples'
                          ? 'rotate-180'
                          : ''
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                </div>
              </div>

              {/* Category Filter */}
              <div className="mt-2.5">
                <label htmlFor="content-category-filter" className="sr-only">
                  Filter by category
                </label>
                <select
                  id="content-category-filter"
                  data-testid="content-category-filter"
                  value={categoryFilter}
                  onChange={(e) =>
                    setCategoryFilter(e.target.value as 'all' | CategoryKey)
                  }
                  className="min-h-[44px] w-full rounded-xl border border-zinc-300 bg-zinc-50 px-3 py-2 text-xs font-bold text-[var(--gb-slip-ink)] focus:border-[var(--gb-slip-ink)] focus:bg-white focus:outline-none cursor-pointer"
                >
                  <option value="all">
                    All Categories ({themeFilteredItems.length.toLocaleString()})
                  </option>
                  {CATEGORIES.filter((c) => (categoryCounts[c.key] || 0) > 0).map(
                    (c) => (
                      <option key={c.key} value={c.key}>
                        {c.label} ({(categoryCounts[c.key] || 0).toLocaleString()})
                      </option>
                    )
                  )}
                </select>
              </div>

              {/* All 7 Stores Filter Bar */}
              <div className="mt-2.5">
                <div className="mb-1 flex items-center justify-between text-xs font-bold text-zinc-600">
                  <span>Retailers</span>
                  <button
                    type="button"
                    data-testid="toggle-single-store-btn"
                    aria-pressed={!includeSingleStore}
                    onClick={() => setIncludeSingleStore((prev) => !prev)}
                    className={`min-h-[44px] rounded border px-2.5 py-0.5 font-mono text-xs font-bold transition-colors cursor-pointer ${
                      !includeSingleStore
                        ? 'border-[var(--gb-slip-ink)] bg-[var(--gb-slip-yellow)] text-[var(--gb-slip-ink)]'
                        : 'border-zinc-300 bg-zinc-50 text-zinc-700 hover:border-[var(--gb-slip-ink)]'
                    }`}
                  >
                    {includeSingleStore ? 'All items (1+)' : '2+ stores only'}
                  </button>
                </div>

                <div
                  role="group"
                  aria-label="Filter by supermarket"
                  className="flex flex-wrap gap-1.5"
                >
                  <button
                    type="button"
                    data-testid="store-filter-all"
                    aria-pressed={storeFilter === 'all'}
                    onClick={() => setStoreFilter('all')}
                    className={`min-h-[44px] rounded-lg border px-2.5 py-1 text-xs font-bold transition-colors cursor-pointer ${
                      storeFilter === 'all'
                        ? 'border-[var(--gb-slip-ink)] bg-[var(--gb-slip-yellow)] text-[var(--gb-slip-ink)]'
                        : 'border-zinc-300 bg-white text-zinc-700 hover:border-[var(--gb-slip-ink)]'
                    }`}
                  >
                    All Shops
                  </button>
                  {CONTENT_ALL_STORES.map((shop) => {
                    const active = storeFilter === shop;
                    const count = storeCounts[shop] || 0;
                    return (
                      <button
                        key={shop}
                        type="button"
                        data-testid={`store-filter-${shop}`}
                        aria-pressed={active}
                        onClick={() => setStoreFilter(shop)}
                        className={`min-h-[44px] rounded-lg border px-2.5 py-1 text-xs font-bold transition-colors cursor-pointer ${
                          active
                            ? 'border-[var(--gb-slip-ink)] bg-[var(--gb-slip-yellow)] text-[var(--gb-slip-ink)]'
                            : 'border-zinc-300 bg-white text-zinc-700 hover:border-[var(--gb-slip-ink)]'
                        }`}
                      >
                        {CONTENT_STORE_LABELS[shop]}{' '}
                        <span className="font-mono text-xs text-zinc-500">
                          ({count.toLocaleString()})
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="mt-2.5 flex items-center justify-between text-xs font-mono text-zinc-500">
                <span>{filteredItems.length.toLocaleString()} matching items</span>
                {(themeFilter !== 'all' ||
                  categoryFilter !== 'all' ||
                  storeFilter !== 'all' ||
                  searchQuery) && (
                  <button
                    type="button"
                    onClick={() => {
                      setThemeFilter('all');
                      setCategoryFilter('all');
                      setStoreFilter('all');
                      setSearchQuery('');
                    }}
                    className="min-h-[44px] px-2 font-sans font-bold text-[var(--gb-slip-ink)] underline cursor-pointer"
                  >
                    Reset filters
                  </button>
                )}
              </div>

              <div
                role="listbox"
                aria-label="Items ready for content creation"
                className="mt-2 max-h-[280px] lg:max-h-[430px] space-y-2 overflow-y-auto pr-1"
              >
                {filteredItems.length === 0 ? (
                  <div className="py-6 px-3 text-center space-y-3">
                    <p className="text-xs text-zinc-600">
                      No matching {includeSingleStore ? '' : 'multi-store '}items found for the current filters.
                    </p>
                    {!includeSingleStore && (
                      <button
                        type="button"
                        onClick={() => setIncludeSingleStore(true)}
                        className="inline-flex min-h-[44px] items-center justify-center rounded-xl border-2 border-[var(--gb-slip-ink)] bg-[var(--gb-slip-yellow)] px-3 text-xs font-extrabold text-[var(--gb-slip-ink)] cursor-pointer"
                      >
                        Include all single-store items
                      </button>
                    )}
                  </div>
                ) : (
                  <>
                    {filteredItems.slice(0, visibleLimit).map((item) => {
                    const pinOrder = isBasketMode ? pinnedIds.indexOf(item.id) : -1;
                    const isPinned = pinOrder >= 0;
                    const active = isBasketMode
                      ? isPinned
                      : item.id === selectedItem?.id;
                    const pinFull =
                      isBasketMode &&
                      !isPinned &&
                      pinnedIds.length >= BASKET_STORY_MAX_ITEMS;
                    const winnerLabel =
                      item.stores.length === 1
                        ? item.stores[0].storeLabel
                        : item.hasSingleWinner
                          ? item.cheapestStores[0]?.storeLabel
                          : item.priceDiff === 0
                            ? 'Same price'
                            : 'Tied';

                    const gridCols =
                      item.stores.length === 1
                        ? 'grid-cols-1'
                        : item.stores.length === 2
                          ? 'grid-cols-2'
                          : item.stores.length >= 4
                            ? 'grid-cols-2'
                            : 'grid-cols-3';

                    return (
                      <button
                        key={item.id}
                        type="button"
                        role="option"
                        data-testid="content-special-option"
                        data-item-id={item.id}
                        data-pinned={isPinned ? 'true' : 'false'}
                        aria-selected={active}
                        disabled={pinFull}
                        onClick={() => handleSelectItem(item.id)}
                        className={`w-full rounded-xl border-2 p-3 text-left transition-all cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed ${
                          active
                            ? 'border-[var(--gb-slip-ink)] bg-[var(--gb-slip-yellow)]/25'
                            : 'border-zinc-200 bg-[var(--gb-slip-paper)] hover:border-[var(--gb-slip-ink)]/50'
                        }`}
                      >
                        <div className="flex items-start gap-2.5">
                          <ContentSpecialThumb item={item} manifestTick={manifestTick} />
                          <div className="min-w-0 flex-1 flex items-start justify-between gap-2">
                            <span className="text-sm font-bold leading-snug text-[var(--gb-slip-ink)]">
                              {item.productName}
                            </span>
                            <div className="flex shrink-0 items-center gap-1">
                              {isPinned && (
                                <span
                                  data-testid="pinned-card-badge"
                                  className="inline-flex items-center gap-1 rounded border border-[var(--gb-slip-ink)] bg-[var(--gb-slip-ink)] px-1.5 py-0.5 font-mono text-xs font-extrabold text-[var(--gb-slip-yellow)]"
                                >
                                  <Check className="h-3 w-3 shrink-0" aria-hidden="true" />
                                  <span>{pinOrder + 1}</span>
                                </span>
                              )}
                              {item.isAlcohol && (
                                <span className="rounded border border-[var(--gb-danger)]/40 bg-red-50 px-1.5 py-0.5 font-mono text-xs font-bold text-[var(--gb-danger)]">
                                  18+
                                </span>
                              )}
                              {item.sizeLabel && (
                                <span className="rounded border border-[var(--gb-slip-ink)]/25 bg-white px-1.5 py-0.5 font-mono text-xs font-bold text-[var(--gb-slip-ink)]">
                                  {item.sizeLabel}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className={`mt-2 grid ${gridCols} gap-1.5 font-mono text-xs`}>
                          {item.stores.map((row) => (
                            <div
                              key={row.store}
                              className={`flex flex-col items-center justify-center rounded px-1.5 py-1 text-center ${
                                row.isCheapest
                                  ? 'bg-[var(--gb-slip-yellow)] font-extrabold text-[var(--gb-slip-ink)]'
                                  : 'bg-zinc-100 text-zinc-700'
                              }`}
                            >
                              <span className="text-xs font-semibold leading-tight">
                                {row.storeLabel}
                              </span>
                              <span className="tabular-nums font-bold leading-tight text-[var(--gb-slip-ink)]">
                                {row.formattedPrice}
                              </span>
                            </div>
                          ))}
                        </div>

                        <div className="mt-1.5 flex items-center justify-between text-xs font-semibold text-zinc-600">
                          <span>
                            {item.stores.length === 1 ? 'Special at: ' : 'Cheapest: '}
                            <strong className="text-[var(--gb-slip-ink)]">{winnerLabel}</strong>
                          </span>
                          <span className="font-mono text-xs font-bold text-zinc-500">
                            {item.stores.length === 1
                              ? '1-shop spotlight'
                              : `${item.stores.length} stores`}
                          </span>
                        </div>
                      </button>
                    );
                    })}
                    {filteredItems.length > visibleLimit && (
                      <button
                        type="button"
                        data-testid="load-more-content-items-btn"
                        onClick={() => setVisibleLimit((prev) => prev + 120)}
                        className="w-full min-h-[44px] rounded-xl border-2 border-[var(--gb-slip-ink)] bg-[var(--gb-slip-paper)] px-3 py-2 text-xs font-extrabold text-[var(--gb-slip-ink)] hover:bg-[var(--gb-slip-yellow)] transition-colors cursor-pointer"
                      >
                        Show more ({Math.min(visibleLimit, filteredItems.length).toLocaleString()} of {filteredItems.length.toLocaleString()})
                      </button>
                    )}
                  </>
                )}
              </div>
            </section>

            {/* MIDDLE: VIDEO MP4 & TILL-SLIP PNG PREVIEW */}
            <section
              aria-label="Post visual preview and export"
              className="lg:col-span-4 rounded-2xl border-2 border-[var(--gb-slip-ink)] bg-white p-4 shadow-[4px_4px_0px_var(--gb-slip-ink)]"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-zinc-200">
                <h2 className="text-sm font-extrabold uppercase tracking-wider text-[var(--gb-slip-ink)]">
                  2. Post Visual &amp; MP4
                </h2>
                <span className="font-mono text-xs font-bold text-zinc-600 tabular-nums">
                  {visualMode === 'video'
                    ? `${videoHeaderDims.width}×${videoHeaderDims.height} · ${videoHeaderDims.durationSec}s MP4`
                    : `${dims.width}×${dims.height}px`}
                </span>
              </div>

              {/* Visual Mode Switcher: Animated Video (MP4) vs Static Till Slip (PNG) */}
              <div
                role="tablist"
                aria-label="Post visual mode"
                className="mt-3 grid grid-cols-2 gap-1.5 rounded-xl bg-zinc-100 p-1"
              >
                <button
                  type="button"
                  role="tab"
                  data-testid="visual-mode-video"
                  aria-selected={visualMode === 'video'}
                  onClick={() => setVisualMode('video')}
                  className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-extrabold transition-colors cursor-pointer ${
                    visualMode === 'video'
                      ? 'bg-[var(--gb-slip-ink)] text-[var(--gb-slip-yellow)] shadow-sm'
                      : 'text-zinc-700 hover:text-[var(--gb-slip-ink)]'
                  }`}
                >
                  <Film className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Video (MP4)</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  data-testid="visual-mode-slip"
                  aria-selected={visualMode === 'slip'}
                  onClick={() => setVisualMode('slip')}
                  className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-extrabold transition-colors cursor-pointer ${
                    visualMode === 'slip'
                      ? 'bg-[var(--gb-slip-ink)] text-[var(--gb-slip-yellow)] shadow-sm'
                      : 'text-zinc-700 hover:text-[var(--gb-slip-ink)]'
                  }`}
                >
                  <ImageIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Till Slip (PNG)</span>
                </button>
              </div>

              {visualMode === 'slip' ? (
                <>
                  {/* Static Till Slip Format Switcher */}
                  <div
                    role="group"
                    aria-label="Image dimensions"
                    className="mt-2.5 grid grid-cols-2 gap-2"
                  >
                    {(['square', 'story'] as const).map((fmt) => {
                      const active = format === fmt;
                      return (
                        <button
                          key={fmt}
                          type="button"
                          data-testid={`format-${fmt}-btn`}
                          aria-pressed={active}
                          onClick={() => setFormat(fmt)}
                          className={`min-h-[44px] rounded-xl border-2 px-3 py-2 text-xs font-extrabold transition-colors cursor-pointer ${
                            active
                              ? 'border-[var(--gb-slip-ink)] bg-[var(--gb-slip-ink)] text-[var(--gb-slip-yellow)]'
                              : 'border-zinc-300 bg-zinc-50 text-[var(--gb-slip-ink)] hover:border-[var(--gb-slip-ink)]'
                          }`}
                        >
                          {CANVAS_DIMENSIONS[fmt].shortLabel}
                        </button>
                      );
                    })}
                  </div>

                  {/* Canvas Preview Container */}
                  <div className="mt-4 flex justify-center rounded-2xl border border-zinc-200 bg-zinc-100 p-3">
                    {!selectedItem ? (
                      <div
                        data-testid="slip-empty-state"
                        className="flex min-h-[300px] w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-zinc-300 bg-white px-6 text-center"
                      >
                        <p className="text-sm font-extrabold text-[var(--gb-slip-ink)]">
                          Pick a special on the left
                        </p>
                        <p className="text-xs text-zinc-600">
                          Select any product card or tap Top pick to preview and download.
                        </p>
                      </div>
                    ) : (
                      <canvas
                        ref={canvasRef}
                        data-testid="content-post-canvas"
                        data-format={format}
                        data-width={dims.width}
                        data-height={dims.height}
                        data-item-id={selectedItem.id}
                        data-has-image={canvasImageStatus}
                        aria-label={`Till-slip comparison post for ${selectedItem.productName}`}
                        className="block max-w-full w-auto max-h-[520px] h-auto rounded-xl shadow-md"
                      />
                    )}
                  </div>

                  <button
                    type="button"
                    data-testid="download-png-btn"
                    disabled={!selectedItem}
                    onClick={handleDownloadPng}
                    className="mt-4 inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border-2 border-[var(--gb-slip-ink)] bg-[var(--gb-slip-yellow)] px-4 text-sm font-extrabold text-[var(--gb-slip-ink)] hover:bg-[var(--gb-slip-yellow-hover)] active:scale-[0.99] disabled:opacity-50 disabled:cursor-not-allowed transition-all cursor-pointer"
                  >
                    <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Download PNG ({dims.fileTag})</span>
                  </button>
                </>
              ) : (
                <ContentVideoPlayer
                  selectedItem={selectedItem}
                  loadedCanvasImage={loadedCanvasImage}
                  canvasImageStatus={canvasImageStatus}
                  onSwitchMultiStore={handleSwitchToMultiStore}
                  onFormatMetaChange={handleVideoFormatDims}
                  videoFormat={videoFormat}
                  onVideoFormatChange={setVideoFormat}
                  basketItems={basketItems}
                  basketImages={basketImages}
                  basketLoadState={basketLoadState}
                  basketImagesReadyPromise={basketImagesReadyRef.current}
                  onShuffleBasket={handleShuffleBasket}
                  pinnedIds={pinnedIds}
                  includeBulkPacks={includeBulkPacks}
                  onToggleBulkPacks={handleToggleBulkPacks}
                  onUnpinItem={handleUnpinItem}
                  onClearPins={handleClearPins}
                />
              )}
            </section>

            {/* RIGHT: GEMINI CAPTIONS + COPY BUTTONS */}
            <section
              aria-label="Gemini social captions"
              className="lg:col-span-4 rounded-2xl border-2 border-[var(--gb-slip-ink)] bg-white p-4 shadow-[4px_4px_0px_var(--gb-slip-ink)]"
            >
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-zinc-200">
                <h2 className="text-sm font-extrabold uppercase tracking-wider text-[var(--gb-slip-ink)]">
                  3. Hooks &amp; Captions
                </h2>
                <span className="font-mono text-xs font-semibold text-zinc-500">
                  Max 4 hashtags · Rands only
                </span>
              </div>

              {/* Admin Sign-In Gate for Gemini Captions */}
              {!authChecking && (
                adminAuthorized ? (
                  <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs text-emerald-950">
                    <div className="flex min-w-0 items-center gap-2">
                      <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
                      <span className="truncate font-semibold">
                        Admin ready: {adminActor || fbUser?.email || 'Unlocked'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleAdminSignOut()}
                      className="min-h-[44px] shrink-0 px-2 font-bold text-emerald-900 underline cursor-pointer"
                    >
                      Sign out
                    </button>
                  </div>
                ) : (
                  <div
                    data-testid="content-admin-signin-card"
                    className="mt-3 rounded-xl border-2 border-[var(--gb-slip-ink)] bg-[var(--gb-slip-paper)] p-3.5 space-y-2.5"
                  >
                    <div className="flex items-start gap-2">
                      <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[var(--gb-slip-ink)]" aria-hidden="true" />
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold text-[var(--gb-slip-ink)]">
                          {fbUser
                            ? `Signed in as ${fbUser.email || fbUser.name || 'non-admin account'}`
                            : 'Admin sign-in required for Gemini captions'}
                        </p>
                        <p className="mt-0.5 text-xs leading-snug text-zinc-600">
                          {fbUser
                            ? 'This Google account does not have admin access. Switch to your admin Google account to generate captions.'
                            : 'Sign in with your admin Google account to generate hooks and captions. Picking specials and downloading PNGs already works.'}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      data-testid="content-admin-google-signin-btn"
                      disabled={signingIn}
                      onClick={() => void handleAdminGoogleSignIn()}
                      className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border-2 border-[var(--gb-slip-ink)] bg-white px-3 text-xs font-extrabold text-[var(--gb-slip-ink)] hover:bg-[var(--gb-slip-yellow)] disabled:opacity-60 transition-colors cursor-pointer"
                    >
                      {signingIn ? (
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      ) : (
                        <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden="true">
                          <path
                            fill="var(--gb-google-red)"
                            d="M12 10.2v3.9h5.5c-.24 1.26-.96 2.33-2.05 3.04l3.31 2.57c1.93-1.78 3.04-4.4 3.04-7.5 0-.72-.06-1.42-.19-2.09H12z"
                          />
                          <path
                            fill="var(--gb-google-blue)"
                            d="M12 22c2.7 0 4.97-.9 6.62-2.43l-3.31-2.57c-.92.62-2.1.99-3.31.99-2.54 0-4.7-1.72-5.47-4.03H3.11v2.64C4.75 19.86 8.11 22 12 22z"
                          />
                          <path
                            fill="var(--gb-google-yellow)"
                            d="M6.53 13.96A5.99 5.99 0 0 1 6.2 12c0-.68.12-1.34.33-1.96V7.4H3.11A9.99 9.99 0 0 0 2 12c0 1.61.39 3.13 1.11 4.6l3.42-2.64z"
                          />
                          <path
                            fill="var(--gb-google-green)"
                            d="M12 6.01c1.47 0 2.79.51 3.83 1.5l2.87-2.87C16.96 2.98 14.7 2 12 2 8.11 2 4.75 4.14 3.11 7.4l3.42 2.64C7.3 7.73 9.46 6.01 12 6.01z"
                          />
                        </svg>
                      )}
                      <span>
                        {signingIn
                          ? 'Signing in…'
                          : fbUser
                            ? 'Switch Google account (Admin)'
                            : 'Continue with Google (Admin)'}
                      </span>
                    </button>

                    {authError && (
                      <div
                        role="alert"
                        className="rounded-lg border border-amber-300 bg-amber-50 p-2.5 text-xs text-amber-950 space-y-2"
                      >
                        <p className="leading-snug font-medium">{authError}</p>
                        {isEmbeddedIframe ? (
                          <a
                            href={typeof window !== 'undefined' ? window.location.href : '/content'}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-lg bg-[var(--gb-slip-ink)] px-3 text-xs font-bold text-[var(--gb-slip-yellow)]"
                          >
                            <span>Open /content in new tab to sign in</span>
                            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                          </a>
                        ) : (
                          (popupAttempts >= 2 ||
                            isPopupFallbackToRedirectCode(lastErrorCode)) && (
                            <button
                              type="button"
                              disabled={signingIn}
                              onClick={() => void handleAdminRedirectSignIn()}
                              className="min-h-[44px] w-full text-center font-bold underline cursor-pointer"
                            >
                              Still blocked? Use redirect sign-in
                            </button>
                          )
                        )}
                      </div>
                    )}

                    {passcodeAvailable && (
                      <div className="pt-1 border-t border-zinc-200">
                        {!showPasscodeForm ? (
                          <button
                            type="button"
                            onClick={() => setShowPasscodeForm(true)}
                            className="inline-flex min-h-[44px] items-center gap-1.5 text-xs font-bold text-zinc-700 hover:text-[var(--gb-slip-ink)] underline cursor-pointer"
                          >
                            <KeyRound className="h-3 w-3" aria-hidden="true" />
                            <span>Or unlock with admin passcode</span>
                          </button>
                        ) : (
                          <form onSubmit={(e) => void handlePasscodeSubmit(e)} className="flex gap-1.5">
                            <label htmlFor="content-admin-passcode" className="sr-only">
                              Admin passcode
                            </label>
                            <input
                              id="content-admin-passcode"
                              type="password"
                              value={passcodeInput}
                              onChange={(e) => setPasscodeInput(e.target.value)}
                              placeholder="Admin passcode"
                              className="min-h-[44px] min-w-0 flex-1 rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs focus:border-[var(--gb-slip-ink)] focus:outline-none"
                            />
                            <button
                              type="submit"
                              disabled={unlockingPasscode || !passcodeInput.trim()}
                              className="min-h-[44px] rounded-lg bg-[var(--gb-slip-ink)] px-3 py-1.5 text-xs font-bold text-[var(--gb-slip-yellow)] disabled:opacity-50 cursor-pointer"
                            >
                              {unlockingPasscode ? '…' : 'Unlock'}
                            </button>
                          </form>
                        )}
                      </div>
                    )}
                  </div>
                )
              )}

              <button
                type="button"
                data-testid="generate-captions-btn"
                disabled={!canGenerateCaptions || generating}
                onClick={() => void handleGenerateCaptions()}
                className="mt-3 inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--gb-slip-ink)] px-4 text-sm font-extrabold text-[var(--gb-slip-yellow)] hover:bg-[var(--gb-slip-ink-hover)] active:scale-[0.99] disabled:opacity-60 disabled:cursor-not-allowed transition-all cursor-pointer"
              >
                {generating ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                )}
                <span>
                  {generating
                    ? 'Writing SA captions with Gemini…'
                    : captions
                      ? 'Regenerate Captions (Gemini)'
                      : 'Generate Captions (Gemini)'}
                </span>
              </button>

              {isBasketMode ? (
                basketSummaryData && (
                  <div
                    data-testid="captions-target-summary"
                    className="mt-2 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-2 font-mono text-xs text-zinc-700"
                  >
                    <p className="font-bold text-[var(--gb-slip-ink)]">
                      Basket: {basketSummaryData.entries.length} products,{' '}
                      {basketSummaryData.formattedTotal}
                    </p>
                    <p className="mt-0.5 leading-snug text-zinc-600">
                      {basketSummaryData.entries.map((entry) => entry.name).join(' · ')}
                    </p>
                  </div>
                )
              ) : (
                selectedItem && (
                  <p
                    data-testid="captions-target-summary"
                    className="mt-2 font-mono text-xs text-zinc-600"
                  >
                    Selected: <strong className="text-[var(--gb-slip-ink)]">{selectedItem.productName}</strong>
                    {selectedItem.sizeLabel ? ` (${selectedItem.sizeLabel})` : ''}
                  </p>
                )
              )}

              <HashtagHelper
                item={selectedItem}
                basketItems={basketItems}
                isBasketMode={isBasketMode}
              />

              {captionsStale && !generating && (
                <p
                  data-testid="captions-stale-warning"
                  className="mt-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900"
                >
                  {isBasketMode
                    ? 'Your basket changed. Click Regenerate Captions for updated prices.'
                    : 'You picked a different item. Click Regenerate Captions for updated prices.'}
                </p>
              )}

              {captionError && (
                <div
                  role="alert"
                  className="mt-3 flex items-start gap-2 rounded-xl border border-red-300 bg-red-50 p-3 text-xs text-red-900"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" aria-hidden="true" />
                  <span>{captionError}</span>
                </div>
              )}

              <div className="mt-4 space-y-3">
                {!captions ? (
                  <div className="rounded-xl border border-dashed border-zinc-300 bg-zinc-50 p-5 text-center text-xs leading-relaxed text-zinc-600">
                    Click <strong>Generate Captions (Gemini)</strong> to write tailored South African hooks and captions for Facebook, Instagram and TikTok using only the prices shown on your till slip.
                  </div>
                ) : (
                  PLATFORMS.map((platform) => {
                    const entry = captions[platform.key];
                    const combined = formatPlatformCopyText(entry);
                    const tagCount = extractHashtags(combined).length;
                    const isCopied = copiedPlatform === platform.key;

                    return (
                      <article
                        key={platform.key}
                        data-testid={`caption-card-${platform.key}`}
                        className="rounded-xl border border-zinc-200 bg-[var(--gb-slip-paper)] p-3.5 space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <h3 className="text-sm font-extrabold text-[var(--gb-slip-ink)]">
                              {platform.label}
                            </h3>
                            <p className="text-xs text-zinc-500">
                              {platform.hint} · {tagCount}/4 hashtags
                            </p>
                          </div>

                          <button
                            type="button"
                            data-testid={`copy-${platform.key}-btn`}
                            onClick={() => void handleCopyPlatform(platform.key)}
                            className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                              isCopied
                                ? 'border-emerald-700 bg-emerald-700 text-white'
                                : 'border-[var(--gb-slip-ink)] bg-white text-[var(--gb-slip-ink)] hover:bg-[var(--gb-slip-yellow)]'
                            }`}
                          >
                            {isCopied ? (
                              <Check className="h-3.5 w-3.5" aria-hidden="true" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                            <span>{isCopied ? 'Copied!' : `Copy ${platform.label}`}</span>
                          </button>
                        </div>

                        <div className="space-y-1.5 text-xs">
                          <div className="rounded-lg bg-white px-2.5 py-2 border border-zinc-200">
                            <span className="font-mono text-xs font-bold uppercase tracking-wider text-zinc-500">
                              Hook
                            </span>
                            <p className="mt-0.5 font-bold text-[var(--gb-slip-ink)]">
                              {entry.hook}
                            </p>
                          </div>

                          <div className="rounded-lg bg-white px-2.5 py-2 border border-zinc-200">
                            <span className="font-mono text-xs font-bold uppercase tracking-wider text-zinc-500">
                              Caption
                            </span>
                            <p className="mt-0.5 whitespace-pre-line leading-relaxed text-zinc-800">
                              {entry.caption}
                            </p>
                          </div>
                        </div>
                      </article>
                    );
                  })
                )}
              </div>
            </section>
            </div>

            <BackToSchoolSection
              catalogue={catalogue}
              catalogueMeta={catalogueMeta}
              onCopyText={copyTextToClipboard}
            />
          </div>
        )}
      </main>
    </div>
  );
}
