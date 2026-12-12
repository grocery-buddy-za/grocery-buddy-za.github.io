import {
  AlertCircle,
  ArrowLeft,
  Check,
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
  findProductImageUrls,
  getCanvasProxyImageUrl,
  preloadProductImagesManifest,
  subscribeProductImagesManifest,
} from '../lib/productImages';
import {
  buildPriceRaceConfigFromSpecial,
  buildPriceRaceHtml,
  convertLoadedImageToDataUrl,
  makePriceRaceFilename,
} from '../lib/priceRace';
import {CATEGORIES} from '../data/categories';
import type {CatalogueMeta, CategoryKey, IndexedProduct, ShopKey} from '../types/grocery';
import {ItemTile} from './ItemTile';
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
  {key: 'weekend', label: 'Weekend'},
  {key: 'braai', label: 'Braai & Meat'},
  {key: 'alcohol', label: 'Alcohol'},
  {key: 'staples', label: 'Staples'},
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
    const finish = (result: HTMLImageElement | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      img.onload = null;
      img.onerror = null;
      resolve(result);
    };
    const timer = window.setTimeout(() => finish(null), 9000);
    img.onload = () => {
      if (img.naturalWidth > 0 && img.naturalHeight > 0) {
        finish(img);
      } else {
        finish(null);
      }
    };
    img.onerror = () => finish(null);
    img.src = src;
  });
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
      forceLoad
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
  const [categoryFilter, setCategoryFilter] = useState<'all' | CategoryKey>('all');
  const [storeFilter, setStoreFilter] = useState<'all' | ShopKey>('all');
  const [selectedId, setSelectedId] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [visibleLimit, setVisibleLimit] = useState(120);
  const [format, setFormat] = useState<ContentCanvasFormat>('square');
  const [visualMode, setVisualMode] = useState<'slip' | 'race'>('slip');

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

  const [manifestTick, setManifestTick] = useState(0);
  const [loadedCanvasImage, setLoadedCanvasImage] = useState<HTMLImageElement | null>(
    null
  );
  const [canvasImageStatus, setCanvasImageStatus] = useState<
    'idle' | 'loading' | 'loaded' | 'none'
  >('idle');

  const isEmbeddedIframe =
    typeof window !== 'undefined' && window.self !== window.top;

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const loadedImageCacheRef = useRef<Map<string, HTMLImageElement | null>>(new Map());
  const userPickedManuallyRef = useRef(false);
  const upgradedFullPickRef = useRef(false);

  useEffect(() => {
    void preloadProductImagesManifest();
    return subscribeProductImagesManifest(() => {
      loadedImageCacheRef.current.clear();
      setManifestTick((t) => t + 1);
    });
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

  const allSpecials = useMemo(
    () =>
      buildContentSpecialsFromCatalogue(catalogue, catalogueMeta, {
        minStores: includeSingleStore ? 1 : 2,
        includeAlcohol: true,
        includeOutdoorBraai: true,
        includeAllCategories: true,
      }),
    [catalogue, catalogueMeta, includeSingleStore]
  );

  const themeCounts = useMemo(() => {
    return {
      all: allSpecials.length,
      weekend: filterAndSortContentItems(allSpecials, 'weekend').length,
      braai: filterAndSortContentItems(allSpecials, 'braai').length,
      alcohol: filterAndSortContentItems(allSpecials, 'alcohol').length,
      staples: filterAndSortContentItems(allSpecials, 'staples').length,
    };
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

  // Keep selected item synced with active filters / catalogue load
  useEffect(() => {
    const pool = filteredItems.length > 0 ? filteredItems : allSpecials;
    if (pool.length === 0) return;

    const shouldUpgradeToFullCatalogue =
      catalogue.length > 500 &&
      !upgradedFullPickRef.current &&
      !userPickedManuallyRef.current;

    if (
      !selectedId ||
      shouldUpgradeToFullCatalogue ||
      !pool.some((item) => item.id === selectedId)
    ) {
      const preferred = pickCheapestOfTheWeek(pool) || pool[0];
      setSelectedId(preferred.id);
      if (catalogue.length > 500) {
        upgradedFullPickRef.current = true;
      }
    }
  }, [filteredItems, allSpecials, selectedId, catalogue.length]);

  const selectedItem: ContentSpecialItem | null = useMemo(() => {
    if (allSpecials.length === 0) return null;
    return (
      filteredItems.find((item) => item.id === selectedId) ||
      allSpecials.find((item) => item.id === selectedId) ||
      cheapestOfWeek ||
      filteredItems[0] ||
      allSpecials[0]
    );
  }, [allSpecials, filteredItems, selectedId, cheapestOfWeek]);

  // Resolve and preload CORS-safe product image whenever selectedItem or manifest changes
  useEffect(() => {
    if (!selectedItem) {
      setLoadedCanvasImage(null);
      setCanvasImageStatus('idle');
      return;
    }

    const candidates =
      selectedItem.imageCandidates.length > 0
        ? selectedItem.imageCandidates.map((c) => ({
            store: c.store,
            name: c.rawName,
            explicitImages: c.explicitImages,
          }))
        : [{name: selectedItem.productName}];

    const matchedUrls = findProductImageUrls(candidates);
    const currentHost =
      typeof window !== 'undefined' ? window.location.hostname : undefined;
    const attempts = buildCanvasImageAttemptUrls(
      matchedUrls,
      getCanvasProxyImageUrl,
      currentHost
    );

    if (attempts.length === 0) {
      setLoadedCanvasImage(null);
      setCanvasImageStatus('none');
      return;
    }

    const cacheKey = `${selectedItem.id}::${attempts[0].src}`;
    if (loadedImageCacheRef.current.has(cacheKey)) {
      const cached = loadedImageCacheRef.current.get(cacheKey) || null;
      setLoadedCanvasImage(cached);
      setCanvasImageStatus(cached ? 'loaded' : 'none');
      return;
    }

    let active = true;
    setLoadedCanvasImage(null);
    setCanvasImageStatus('loading');

    (async () => {
      let winner: HTMLImageElement | null = null;
      for (const attempt of attempts.slice(0, 6)) {
        if (!active) return;
        const loaded = await loadCanvasSafeImageElement(
          attempt.src,
          attempt.crossOrigin
        );
        if (loaded) {
          winner = loaded;
          break;
        }
      }
      if (!active) return;
      loadedImageCacheRef.current.set(cacheKey, winner);
      setLoadedCanvasImage(winner);
      setCanvasImageStatus(winner ? 'loaded' : 'none');
    })();

    return () => {
      active = false;
    };
  }, [selectedItem, manifestTick]);

  // Draw canvas whenever item, product image, or size changes, ensuring Google Fonts are settled
  useEffect(() => {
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
  }, [selectedItem, format, loadedCanvasImage]);

  const handleSelectCheapestOfWeek = useCallback(() => {
    if (!cheapestOfWeek) return;
    userPickedManuallyRef.current = true;
    setSelectedId(cheapestOfWeek.id);
    setCaptionError(null);
  }, [cheapestOfWeek]);

  const handleSelectItem = useCallback((id: string) => {
    userPickedManuallyRef.current = true;
    setSelectedId(id);
    setCaptionError(null);
  }, []);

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

  const embeddedRaceImageUrl = useMemo(
    () => convertLoadedImageToDataUrl(loadedCanvasImage),
    [loadedCanvasImage]
  );

  const priceRaceHtml = useMemo(() => {
    if (!selectedItem) return '';
    const config = buildPriceRaceConfigFromSpecial(
      selectedItem,
      embeddedRaceImageUrl
    );
    return buildPriceRaceHtml(config, format);
  }, [selectedItem, embeddedRaceImageUrl, format]);

  const priceRaceBlobUrl = useMemo(() => {
    if (!priceRaceHtml || typeof Blob === 'undefined' || typeof URL === 'undefined') {
      return '';
    }
    try {
      const blob = new Blob([priceRaceHtml], {type: 'text/html;charset=utf-8'});
      return URL.createObjectURL(blob);
    } catch {
      return '';
    }
  }, [priceRaceHtml]);

  useEffect(() => {
    return () => {
      if (priceRaceBlobUrl && typeof URL !== 'undefined') {
        URL.revokeObjectURL(priceRaceBlobUrl);
      }
    };
  }, [priceRaceBlobUrl]);

  const handleDownloadPriceRaceHtml = useCallback(() => {
    if (!selectedItem || !priceRaceHtml) return;
    const filename = makePriceRaceFilename(selectedItem.productName, format);
    const blob = new Blob([priceRaceHtml], {type: 'text/html;charset=utf-8'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 2000);
  }, [selectedItem, priceRaceHtml, format]);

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
    if (!selectedItem || generating) return;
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
      const raw = await postApiJson<GeneratedCaptionsResponse>(
        '/api/content-captions',
        {
          productName: selectedItem.productName,
          sizeLabel: selectedItem.sizeLabel,
          validUntilLabel: selectedItem.validUntilLabel,
          category: selectedItem.category,
          isAlcohol: selectedItem.isAlcohol,
          isBraai: selectedItem.isBraai,
          stores: selectedItem.stores.map((s) => ({
            storeLabel: s.storeLabel,
            price: s.price,
            isCheapest: s.isCheapest,
          })),
        },
        {Authorization: `Bearer ${bearer}`}
      );
      setCaptions(sanitizeGeneratedCaptions(raw));
      setCaptionsForId(selectedItem.id);
    } catch (err) {
      setCaptionError(
        err instanceof Error && err.message.trim()
          ? err.message.trim()
          : 'Could not generate captions right now. Please try again.'
      );
    } finally {
      setGenerating(false);
    }
  }, [selectedItem, generating, passcodeToken]);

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
  const captionsStale =
    Boolean(captions) && Boolean(selectedItem) && captionsForId !== selectedItem?.id;

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-[#111111]">
      {/* Studio Top Bar */}
      <header className="border-b-2 border-[#111111] bg-[#FFD600]">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#111111] text-sm font-black text-[#FFD600]">
              GB
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1
                  style={{fontFamily: 'var(--font-flyer)'}}
                  className="truncate text-lg sm:text-xl font-extrabold tracking-tight text-[#111111]"
                >
                  Content Studio
                </h1>
                <span className="rounded border border-[#111111] bg-[#FFFDF7] px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[#111111]">
                  Admin
                </span>
              </div>
              <p className="font-mono text-[11px] font-semibold text-[#111111]/80">
                {allSpecials.length.toLocaleString()} items across 7 stores · Multi-store &amp; single-shop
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
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border-2 border-[#111111] bg-[#111111] px-3 py-1.5 text-xs font-bold text-[#FFD600] hover:bg-zinc-800 transition-colors cursor-pointer"
                >
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="max-w-[160px] truncate">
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
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border-2 border-[#111111] bg-[#111111] px-3 py-1.5 text-xs font-bold text-[#FFD600] hover:bg-zinc-800 disabled:opacity-60 transition-colors cursor-pointer"
                >
                  {signingIn ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>{fbUser ? 'Switch Gmail (Admin)' : 'Sign in (Admin)'}</span>
                </button>
              )
            )}

            <a
              href="/"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border-2 border-[#111111] bg-[#FFFDF7] px-3 py-1.5 text-xs font-bold text-[#111111] hover:bg-white transition-colors"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Back to app</span>
            </a>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-5 sm:px-6 lg:py-6">
        {catalogueStatus === 'loading' && allSpecials.length === 0 ? (
          <div className="flex min-h-[320px] flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-[#111111]/25 bg-white p-8 text-center">
            <Loader2 className="h-7 w-7 animate-spin text-[#111111]" aria-hidden="true" />
            <p className="font-mono text-sm font-semibold text-[#111111]">
              Loading weekly specials across all 7 supermarkets…
            </p>
          </div>
        ) : allSpecials.length === 0 ? (
          <div className="flex min-h-[320px] flex-col items-center justify-center gap-4 rounded-2xl border-2 border-[#111111] bg-[#FFFDF7] p-8 text-center">
            <p className="text-base font-bold text-[#111111]">
              No matching specials found right now.
            </p>
            <button
              type="button"
              onClick={onRetryLoad}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#111111] px-4 text-sm font-bold text-[#FFD600] cursor-pointer"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span>Reload weekly specials</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
            {/* LEFT: WEEKLY & WEEKEND SPECIAL PICKER */}
            <section
              aria-label="Pick weekly special"
              className="lg:col-span-4 rounded-2xl border-2 border-[#111111] bg-white p-4 shadow-[4px_4px_0px_#111111]"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-zinc-200">
                <h2 className="text-sm font-extrabold uppercase tracking-wider text-[#111111]">
                  1. Pick Special
                </h2>
                {cheapestOfWeek && (
                  <button
                    type="button"
                    data-testid="pick-cheapest-week-btn"
                    onClick={handleSelectCheapestOfWeek}
                    aria-pressed={selectedItem?.id === cheapestOfWeek.id}
                    className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border-2 px-2.5 py-1 text-xs font-extrabold transition-colors cursor-pointer ${
                      selectedItem?.id === cheapestOfWeek.id
                        ? 'border-[#111111] bg-[#FFD600] text-[#111111]'
                        : 'border-[#111111]/30 bg-[#FFFDF7] text-[#111111] hover:border-[#111111]'
                    }`}
                  >
                    <Trophy className="h-3.5 w-3.5 text-[#B91C1C]" aria-hidden="true" />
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
                    placeholder="Search any product, brand, braai, liquor…"
                    className="w-full rounded-xl border border-zinc-300 bg-zinc-50 py-2.5 pl-9 pr-3 text-sm text-[#111111] placeholder:text-zinc-400 focus:border-[#111111] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              {/* Theme Filter Bar */}
              <div className="mt-3">
                <div
                  role="group"
                  aria-label="Special theme filters"
                  className="flex flex-wrap gap-1.5"
                >
                  {THEME_FILTERS.map((t) => {
                    const active = themeFilter === t.key;
                    return (
                      <button
                        key={t.key}
                        type="button"
                        data-testid={`theme-filter-${t.key}`}
                        aria-pressed={active}
                        onClick={() => setThemeFilter(t.key)}
                        className={`min-h-[34px] rounded-lg border px-2.5 py-1 text-xs font-bold transition-colors cursor-pointer ${
                          active
                            ? 'border-[#111111] bg-[#111111] text-[#FFD600]'
                            : 'border-zinc-300 bg-[#FFFDF7] text-[#111111] hover:border-[#111111]'
                        }`}
                      >
                        {t.label}{' '}
                        <span className={active ? 'text-[#FFD600]/80' : 'text-zinc-500'}>
                          ({themeCounts[t.key].toLocaleString()})
                        </span>
                      </button>
                    );
                  })}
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
                  className="w-full rounded-xl border border-zinc-300 bg-zinc-50 px-3 py-2 text-xs font-bold text-[#111111] focus:border-[#111111] focus:bg-white focus:outline-none cursor-pointer"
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
                <div className="mb-1 flex items-center justify-between text-[11px] font-bold text-zinc-600">
                  <span>Retailers</span>
                  <button
                    type="button"
                    data-testid="toggle-single-store-btn"
                    aria-pressed={!includeSingleStore}
                    onClick={() => setIncludeSingleStore((prev) => !prev)}
                    className={`rounded border px-2 py-0.5 font-mono text-[10px] font-bold transition-colors cursor-pointer ${
                      !includeSingleStore
                        ? 'border-[#111111] bg-[#FFD600] text-[#111111]'
                        : 'border-zinc-300 bg-zinc-50 text-zinc-700 hover:border-[#111111]'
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
                    className={`min-h-[32px] rounded-lg border px-2 py-1 text-[11px] font-bold transition-colors cursor-pointer ${
                      storeFilter === 'all'
                        ? 'border-[#111111] bg-[#FFD600] text-[#111111]'
                        : 'border-zinc-300 bg-white text-zinc-700 hover:border-[#111111]'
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
                        className={`min-h-[32px] rounded-lg border px-2 py-1 text-[11px] font-bold transition-colors cursor-pointer ${
                          active
                            ? 'border-[#111111] bg-[#FFD600] text-[#111111]'
                            : 'border-zinc-300 bg-white text-zinc-700 hover:border-[#111111]'
                        }`}
                      >
                        {CONTENT_STORE_LABELS[shop]}{' '}
                        <span className="font-mono text-[10px] text-zinc-500">
                          ({count.toLocaleString()})
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="mt-2.5 flex items-center justify-between text-[11px] font-mono text-zinc-500">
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
                    className="font-sans font-bold text-[#111111] underline cursor-pointer"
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
                        className="inline-flex min-h-[38px] items-center justify-center rounded-xl border-2 border-[#111111] bg-[#FFD600] px-3 text-xs font-extrabold text-[#111111] cursor-pointer"
                      >
                        Include all single-store items
                      </button>
                    )}
                  </div>
                ) : (
                  <>
                    {filteredItems.slice(0, visibleLimit).map((item) => {
                    const active = item.id === selectedItem?.id;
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
                        aria-selected={active}
                        onClick={() => handleSelectItem(item.id)}
                        className={`w-full rounded-xl border-2 p-3 text-left transition-all cursor-pointer ${
                          active
                            ? 'border-[#111111] bg-[#FFD600]/25'
                            : 'border-zinc-200 bg-[#FFFDF7] hover:border-[#111111]/50'
                        }`}
                      >
                        <div className="flex items-start gap-2.5">
                          <ContentSpecialThumb item={item} manifestTick={manifestTick} />
                          <div className="min-w-0 flex-1 flex items-start justify-between gap-2">
                            <span className="text-sm font-bold leading-snug text-[#111111]">
                              {item.productName}
                            </span>
                            <div className="flex shrink-0 items-center gap-1">
                              {item.isAlcohol && (
                                <span className="rounded border border-[#B91C1C]/40 bg-red-50 px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#B91C1C]">
                                  18+
                                </span>
                              )}
                              {item.sizeLabel && (
                                <span className="rounded border border-[#111111]/25 bg-white px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#111111]">
                                  {item.sizeLabel}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className={`mt-2 grid ${gridCols} gap-1.5 font-mono text-[11px]`}>
                          {item.stores.map((row) => (
                            <div
                              key={row.store}
                              className={`flex flex-col items-center justify-center rounded px-1.5 py-1 text-center ${
                                row.isCheapest
                                  ? 'bg-[#FFD600] font-extrabold text-[#111111]'
                                  : 'bg-zinc-100 text-zinc-700'
                              }`}
                            >
                              <span className="text-[10px] font-semibold leading-tight">
                                {row.storeLabel}
                              </span>
                              <span className="tabular-nums font-bold leading-tight text-[#111111]">
                                {row.formattedPrice}
                              </span>
                            </div>
                          ))}
                        </div>

                        <div className="mt-1.5 flex items-center justify-between text-[11px] font-semibold text-zinc-600">
                          <span>
                            {item.stores.length === 1 ? 'Special at: ' : 'Cheapest: '}
                            <strong className="text-[#111111]">{winnerLabel}</strong>
                          </span>
                          <span className="font-mono text-[10px] font-bold text-zinc-500">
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
                        className="w-full min-h-[40px] rounded-xl border-2 border-[#111111] bg-[#FFFDF7] px-3 py-2 text-xs font-extrabold text-[#111111] hover:bg-[#FFD600] transition-colors cursor-pointer"
                      >
                        Show more ({Math.min(visibleLimit, filteredItems.length).toLocaleString()} of {filteredItems.length.toLocaleString()})
                      </button>
                    )}
                  </>
                )}
              </div>
            </section>

            {/* MIDDLE: CANVAS PREVIEW + PRICE RACE ANIMATION */}
            <section
              aria-label="Post visual preview and export"
              className="lg:col-span-4 rounded-2xl border-2 border-[#111111] bg-white p-4 shadow-[4px_4px_0px_#111111]"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-zinc-200">
                <h2 className="text-sm font-extrabold uppercase tracking-wider text-[#111111]">
                  2. Post Visual &amp; Race
                </h2>
                <span className="font-mono text-xs font-bold text-zinc-600 tabular-nums">
                  {dims.width}×{dims.height}px
                </span>
              </div>

              {/* Visual Mode Switcher: Static Till Slip PNG vs 5s Price Race Clip */}
              <div
                role="tablist"
                aria-label="Post visual mode"
                className="mt-3 grid grid-cols-2 gap-1.5 rounded-xl bg-zinc-100 p-1"
              >
                <button
                  type="button"
                  role="tab"
                  data-testid="visual-mode-slip"
                  aria-selected={visualMode === 'slip'}
                  onClick={() => setVisualMode('slip')}
                  className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-extrabold transition-colors cursor-pointer ${
                    visualMode === 'slip'
                      ? 'bg-[#111111] text-[#FFD600] shadow-sm'
                      : 'text-zinc-700 hover:text-[#111111]'
                  }`}
                >
                  <ImageIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Till Slip (PNG)</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  data-testid="visual-mode-race"
                  aria-selected={visualMode === 'race'}
                  onClick={() => setVisualMode('race')}
                  className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-extrabold transition-colors cursor-pointer ${
                    visualMode === 'race'
                      ? 'bg-[#111111] text-[#FFD600] shadow-sm'
                      : 'text-zinc-700 hover:text-[#111111]'
                  }`}
                >
                  <Film className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Price Race (5s)</span>
                </button>
              </div>

              {/* Format Switcher (applies to both PNG & Price Race HTML) */}
              <div
                role="group"
                aria-label="Image and clip dimensions"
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
                      className={`min-h-[42px] rounded-xl border-2 px-3 py-2 text-xs font-extrabold transition-colors cursor-pointer ${
                        active
                          ? 'border-[#111111] bg-[#111111] text-[#FFD600]'
                          : 'border-zinc-300 bg-zinc-50 text-[#111111] hover:border-[#111111]'
                      }`}
                    >
                      {CANVAS_DIMENSIONS[fmt].shortLabel}
                    </button>
                  );
                })}
              </div>

              {visualMode === 'slip' ? (
                <>
                  {/* Canvas Preview Container */}
                  <div className="mt-4 flex justify-center rounded-2xl border border-zinc-200 bg-zinc-100 p-3">
                    <canvas
                      ref={canvasRef}
                      data-testid="content-post-canvas"
                      data-format={format}
                      data-width={dims.width}
                      data-height={dims.height}
                      data-item-id={selectedItem?.id || ''}
                      data-has-image={canvasImageStatus}
                      aria-label={
                        selectedItem
                          ? `Till-slip comparison post for ${selectedItem.productName}`
                          : 'Till-slip comparison post preview'
                      }
                      className="block max-w-full w-auto max-h-[520px] h-auto rounded-xl shadow-md"
                    />
                  </div>

                  <button
                    type="button"
                    data-testid="download-png-btn"
                    disabled={!selectedItem}
                    onClick={handleDownloadPng}
                    className="mt-4 inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border-2 border-[#111111] bg-[#FFD600] px-4 text-sm font-extrabold text-[#111111] hover:bg-[#FFE033] active:scale-[0.99] disabled:opacity-50 transition-all cursor-pointer"
                  >
                    <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Download PNG ({dims.fileTag})</span>
                  </button>
                </>
              ) : (
                <>
                  {/* Price Race Animated HTML Clip Preview */}
                  <div className="mt-4 rounded-2xl border border-zinc-800 bg-[#0B0B0B] p-2">
                    {selectedItem && priceRaceHtml ? (
                      <iframe
                        key={`${selectedItem.id}-${format}-${embeddedRaceImageUrl ? 'img' : 'svg'}`}
                        data-testid="price-race-iframe"
                        title={`Price Race 5-second animation for ${selectedItem.productName}`}
                        srcDoc={priceRaceHtml}
                        className={`w-full rounded-xl border-0 bg-[#0B0B0B] ${
                          format === 'story' ? 'h-[520px]' : 'h-[430px]'
                        }`}
                      />
                    ) : (
                      <div className="flex h-[380px] items-center justify-center text-xs text-zinc-400">
                        Select a product to preview Price Race…
                      </div>
                    )}
                  </div>

                  {selectedItem && selectedItem.stores.length === 1 && (
                    <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-[11px] text-amber-950">
                      <span>
                        1-shop spotlight. Switch to multi-store items for a 2–5 shop Price Race.
                      </span>
                      <button
                        type="button"
                        onClick={() => setIncludeSingleStore(false)}
                        className="shrink-0 font-bold underline cursor-pointer"
                      >
                        2+ stores
                      </button>
                    </div>
                  )}

                  <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-3">
                    <button
                      type="button"
                      data-testid="download-price-race-btn"
                      disabled={!selectedItem}
                      onClick={handleDownloadPriceRaceHtml}
                      className="sm:col-span-2 inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border-2 border-[#111111] bg-[#FFD600] px-4 text-sm font-extrabold text-[#111111] hover:bg-[#FFE033] active:scale-[0.99] disabled:opacity-50 transition-all cursor-pointer"
                    >
                      <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>Download HTML ({dims.fileTag})</span>
                    </button>

                    {priceRaceBlobUrl && (
                      <a
                        href={priceRaceBlobUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        data-testid="open-price-race-tab-btn"
                        className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl border-2 border-[#111111] bg-[#FFFDF7] px-3 text-xs font-extrabold text-[#111111] hover:bg-zinc-100 transition-colors"
                      >
                        <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>Full tab</span>
                      </a>
                    )}
                  </div>

                  <p className="mt-2 font-mono text-[11px] text-zinc-500">
                    Self-contained 5s clip · No external images · {dims.width}×{dims.height}
                  </p>
                </>
              )}
            </section>

            {/* RIGHT: GEMINI CAPTIONS + COPY BUTTONS */}
            <section
              aria-label="Gemini social captions"
              className="lg:col-span-4 rounded-2xl border-2 border-[#111111] bg-white p-4 shadow-[4px_4px_0px_#111111]"
            >
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-zinc-200">
                <h2 className="text-sm font-extrabold uppercase tracking-wider text-[#111111]">
                  3. Hooks &amp; Captions
                </h2>
                <span className="font-mono text-[11px] font-semibold text-zinc-500">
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
                      className="shrink-0 font-bold text-emerald-900 underline cursor-pointer"
                    >
                      Sign out
                    </button>
                  </div>
                ) : (
                  <div
                    data-testid="content-admin-signin-card"
                    className="mt-3 rounded-xl border-2 border-[#111111] bg-[#FFFDF7] p-3.5 space-y-2.5"
                  >
                    <div className="flex items-start gap-2">
                      <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[#111111]" aria-hidden="true" />
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold text-[#111111]">
                          {fbUser
                            ? `Signed in as ${fbUser.email || fbUser.name || 'non-admin account'}`
                            : 'Admin sign-in required for Gemini captions'}
                        </p>
                        <p className="mt-0.5 text-[11px] leading-snug text-zinc-600">
                          {fbUser
                            ? 'This Google account does not have admin access. Switch to your admin Gmail account to generate captions.'
                            : 'Sign in with your admin Gmail account to generate hooks and captions. Picking specials and downloading PNGs already works.'}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      data-testid="content-admin-google-signin-btn"
                      disabled={signingIn}
                      onClick={() => void handleAdminGoogleSignIn()}
                      className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border-2 border-[#111111] bg-white px-3 text-xs font-extrabold text-[#111111] hover:bg-[#FFD600] disabled:opacity-60 transition-colors cursor-pointer"
                    >
                      {signingIn ? (
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      ) : (
                        <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden="true">
                          <path
                            fill="#EA4335"
                            d="M12 10.2v3.9h5.5c-.24 1.26-.96 2.33-2.05 3.04l3.31 2.57c1.93-1.78 3.04-4.4 3.04-7.5 0-.72-.06-1.42-.19-2.09H12z"
                          />
                          <path
                            fill="#4285F4"
                            d="M12 22c2.7 0 4.97-.9 6.62-2.43l-3.31-2.57c-.92.62-2.1.99-3.31.99-2.54 0-4.7-1.72-5.47-4.03H3.11v2.64C4.75 19.86 8.11 22 12 22z"
                          />
                          <path
                            fill="#FBBC05"
                            d="M6.53 13.96A5.99 5.99 0 0 1 6.2 12c0-.68.12-1.34.33-1.96V7.4H3.11A9.99 9.99 0 0 0 2 12c0 1.61.39 3.13 1.11 4.6l3.42-2.64z"
                          />
                          <path
                            fill="#34A853"
                            d="M12 6.01c1.47 0 2.79.51 3.83 1.5l2.87-2.87C16.96 2.98 14.7 2 12 2 8.11 2 4.75 4.14 3.11 7.4l3.42 2.64C7.3 7.73 9.46 6.01 12 6.01z"
                          />
                        </svg>
                      )}
                      <span>
                        {signingIn
                          ? 'Signing in…'
                          : fbUser
                            ? 'Switch Gmail account (Admin)'
                            : 'Continue with Gmail (Admin)'}
                      </span>
                    </button>

                    {authError && (
                      <div
                        role="alert"
                        className="rounded-lg border border-amber-300 bg-amber-50 p-2.5 text-[11px] text-amber-950 space-y-2"
                      >
                        <p className="leading-snug font-medium">{authError}</p>
                        {isEmbeddedIframe ? (
                          <a
                            href={typeof window !== 'undefined' ? window.location.href : '/content'}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex min-h-[36px] w-full items-center justify-center gap-1.5 rounded-lg bg-[#111111] px-3 text-xs font-bold text-[#FFD600]"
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
                              className="w-full text-center font-bold underline cursor-pointer"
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
                            className="inline-flex items-center gap-1.5 text-[11px] font-bold text-zinc-700 hover:text-[#111111] underline cursor-pointer"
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
                              className="min-w-0 flex-1 rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs focus:border-[#111111] focus:outline-none"
                            />
                            <button
                              type="submit"
                              disabled={unlockingPasscode || !passcodeInput.trim()}
                              className="rounded-lg bg-[#111111] px-3 py-1.5 text-xs font-bold text-[#FFD600] disabled:opacity-50 cursor-pointer"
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
                disabled={!selectedItem || generating}
                onClick={() => void handleGenerateCaptions()}
                className="mt-3 inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#111111] px-4 text-sm font-extrabold text-[#FFD600] hover:bg-[#27272A] active:scale-[0.99] disabled:opacity-60 transition-all cursor-pointer"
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

              {selectedItem && (
                <p className="mt-2 font-mono text-[11px] text-zinc-600">
                  Selected: <strong className="text-[#111111]">{selectedItem.productName}</strong>
                  {selectedItem.sizeLabel ? ` (${selectedItem.sizeLabel})` : ''}
                </p>
              )}

              {captionsStale && !generating && (
                <p className="mt-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">
                  You picked a different item. Click Regenerate Captions for updated prices.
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
                        className="rounded-xl border border-zinc-200 bg-[#FFFDF7] p-3.5 space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <h3 className="text-sm font-extrabold text-[#111111]">
                              {platform.label}
                            </h3>
                            <p className="text-[11px] text-zinc-500">
                              {platform.hint} · {tagCount}/4 hashtags
                            </p>
                          </div>

                          <button
                            type="button"
                            data-testid={`copy-${platform.key}-btn`}
                            onClick={() => void handleCopyPlatform(platform.key)}
                            className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                              isCopied
                                ? 'border-emerald-700 bg-emerald-700 text-white'
                                : 'border-[#111111] bg-white text-[#111111] hover:bg-[#FFD600]'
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
                            <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                              Hook
                            </span>
                            <p className="mt-0.5 font-bold text-[#111111]">
                              {entry.hook}
                            </p>
                          </div>

                          <div className="rounded-lg bg-white px-2.5 py-2 border border-zinc-200">
                            <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-500">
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
        )}
      </main>
    </div>
  );
}
