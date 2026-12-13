import {
  AlertCircle,
  ArrowRight,
  Check,
  ExternalLink,
  Loader2,
  RefreshCw,
  Share2,
  WifiOff,
} from 'lucide-react';
import {useEffect, useMemo, useRef, useState} from 'react';
import {
  extractFirebaseErrorCode,
  formatGoogleSignInError,
  isPopupCancelledCode,
  isPopupFallbackToRedirectCode,
} from '../lib/authHelpers';
import {formatZar, formatZarWhole} from '../lib/format';
import {
  signInWithGooglePopup,
  signInWithGoogleRedirect,
} from '../lib/firebase';
import type {GoogleUser} from '../lib/google';
import {
  readCachedTillSlip,
  writeCachedTillSlipPool,
} from '../lib/tillSlipCache';
import {
  DAILY_CANDIDATE_POOL_LIMIT,
  EXAMPLE_TILL_SLIPS,
  TILL_SLIP_ROTATE_INTERVAL_MS,
  getJhbDateIso,
  getJhbWeekdayIndex,
  MAX_SLIP_STORES,
  selectTillSlipPoolFromCatalogue,
  shouldAutoRotateTillSlip,
  wrapSlipPoolIndex,
  type TillSlipSelection,
} from '../lib/tillSlipPicker';
import {shareTillSlip} from '../lib/tillSlipShare';
import type {CatalogueMeta, IndexedProduct} from '../types/grocery';
import {ItemTile} from './ItemTile';

export type CatalogueLoadStatus = 'loading' | 'ready' | 'error';

interface SignInScreenProps {
  catalogue: IndexedProduct[];
  catalogueMeta: CatalogueMeta | null;
  catalogueStatus: CatalogueLoadStatus;
  watchedQueries?: string[];
  activeNeedQueries?: string[];
  user: GoogleUser | null;
  onSignIn: (user: GoogleUser) => void;
  onContinueAsGuest: () => void;
  onInspectProduct?: (selection: TillSlipSelection) => void;
  onRetryLoad?: () => void;
  onError: (message?: string) => void;
}

function TornEdgeSvg({position}: {position: 'top' | 'bottom'}) {
  const teeth = 24;
  const width = 240;
  const step = width / teeth;
  const points: string[] = [];

  if (position === 'top') {
    points.push('0,10');
    for (let i = 0; i < teeth; i += 1) {
      const xMid = i * step + step / 2;
      const xEnd = (i + 1) * step;
      points.push(`${xMid},0`, `${xEnd},10`);
    }
    points.push(`${width},10`);
  } else {
    points.push('0,0');
    for (let i = 0; i < teeth; i += 1) {
      const xMid = i * step + step / 2;
      const xEnd = (i + 1) * step;
      points.push(`${xMid},10`, `${xEnd},0`);
    }
    points.push(`${width},0`);
  }

  return (
    <svg
      viewBox={`0 0 ${width} 10`}
      preserveAspectRatio="none"
      aria-hidden="true"
      className="block h-1.5 sm:h-2.5 w-full fill-[#FFFDF7]"
    >
      <polygon points={points.join(' ')} />
    </svg>
  );
}

export function SignInScreen({
  catalogue,
  catalogueMeta,
  catalogueStatus,
  user,
  onSignIn,
  onContinueAsGuest,
  onInspectProduct,
  onError,
}: SignInScreenProps) {
  const todayIso = useMemo(() => getJhbDateIso(), []);
  const [cachedRecord] = useState(() => readCachedTillSlip(todayIso));
  const [signingIn, setSigningIn] = useState(false);
  const [inlineError, setInlineError] = useState<string | null>(null);
  const [lastErrorCode, setLastErrorCode] = useState('');
  const [popupAttempts, setPopupAttempts] = useState(0);
  const [poolOffset, setPoolOffset] = useState(0);
  const [isSlipPaused, setIsSlipPaused] = useState(false);
  const [isPageVisible, setIsPageVisible] = useState(() =>
    typeof document !== 'undefined'
      ? document.visibilityState === 'visible'
      : true
  );
  const [sharePending, setSharePending] = useState(false);
  const [shareStatusText, setShareStatusText] = useState<string | null>(null);
  const shareTimerRef = useRef<number | null>(null);

  const [isOffline, setIsOffline] = useState(() =>
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(() =>
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false
  );

  const isEmbeddedIframe =
    typeof window !== 'undefined' && window.self !== window.top;

  useEffect(() => {
    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);
    const handleVisibility = () =>
      setIsPageVisible(document.visibilityState === 'visible');
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    document.addEventListener('visibilitychange', handleVisibility);
    const mq =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;
    const handleMotion = () => setPrefersReducedMotion(Boolean(mq?.matches));
    mq?.addEventListener?.('change', handleMotion);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      document.removeEventListener('visibilitychange', handleVisibility);
      mq?.removeEventListener?.('change', handleMotion);
      if (shareTimerRef.current) {
        window.clearTimeout(shareTimerRef.current);
      }
    };
  }, []);

  const hasLoadedCatalogue =
    catalogueStatus !== 'error' &&
    catalogue.length > 0 &&
    Boolean(catalogueMeta) &&
    catalogueMeta?.source !== 'seed';

  const livePool = useMemo<TillSlipSelection[]>(() => {
    if (!hasLoadedCatalogue) return [];
    const pool = selectTillSlipPoolFromCatalogue(
      catalogue,
      catalogueMeta,
      {todayIso, catalogueUpdated: catalogueMeta?.updated},
      DAILY_CANDIDATE_POOL_LIMIT
    );
    return pool.filter(
      (item) =>
        item &&
        !item.isExample &&
        item.kind === 'multi_store' &&
        item.savingRand > 0
    );
  }, [hasLoadedCatalogue, catalogue, catalogueMeta, todayIso]);

  // Cache today's deterministic live pool once computed (never caches Example fallback)
  useEffect(() => {
    if (livePool.length > 0) {
      writeCachedTillSlipPool(
        livePool,
        catalogueMeta?.updated || '',
        todayIso
      );
    }
  }, [livePool, catalogueMeta?.updated, todayIso]);

  const examplePool = useMemo<TillSlipSelection[]>(() => {
    const startIdx = getJhbWeekdayIndex(todayIso) % EXAMPLE_TILL_SLIPS.length;
    return [
      ...EXAMPLE_TILL_SLIPS.slice(startIdx),
      ...EXAMPLE_TILL_SLIPS.slice(0, startIdx),
    ];
  }, [todayIso]);

  const effectivePool = useMemo<TillSlipSelection[]>(() => {
    if (livePool.length > 0) {
      return livePool;
    }
    if (cachedRecord?.pool && cachedRecord.pool.length > 0) {
      return cachedRecord.pool.map((item) => ({
        ...item,
        sourceKind: 'cache' as const,
      }));
    }
    if (cachedRecord?.selection) {
      return [
        {
          ...cachedRecord.selection,
          sourceKind: 'cache' as const,
        },
      ];
    }
    return examplePool;
  }, [livePool, cachedRecord, examplePool]);

  const hasLivePool = livePool.length > 0;
  useEffect(() => {
    if (hasLivePool) {
      setPoolOffset(0);
    }
  }, [hasLivePool]);

  const effectiveSelection =
    effectivePool[wrapSlipPoolIndex(poolOffset, effectivePool.length)];

  useEffect(() => {
    if (
      !shouldAutoRotateTillSlip({
        poolLength: effectivePool.length,
        prefersReducedMotion,
        isPaused: isSlipPaused,
        isPageVisible,
      })
    ) {
      return;
    }
    const timer = window.setInterval(() => {
      setPoolOffset((prev) => prev + 1);
    }, TILL_SLIP_ROTATE_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [effectivePool.length, prefersReducedMotion, isSlipPaused, isPageVisible]);

  const showOfflineBadge = !effectiveSelection.isExample && isOffline;

  const headlineText = effectiveSelection.headline.text;

  const handleShareSlip = async () => {
    if (sharePending) return;
    setSharePending(true);
    try {
      const outcome = await shareTillSlip(effectiveSelection);
      if (outcome.message) {
        setShareStatusText(outcome.message);
        if (shareTimerRef.current) {
          window.clearTimeout(shareTimerRef.current);
        }
        shareTimerRef.current = window.setTimeout(() => {
          setShareStatusText(null);
        }, 2800);
      }
    } finally {
      setSharePending(false);
    }
  };

  const handleGmailPopupSignIn = async () => {
    if (signingIn) return;
    setSigningIn(true);
    setInlineError(null);
    setLastErrorCode('');
    try {
      const outcome = await signInWithGooglePopup();
      onSignIn(outcome.user);
    } catch (err) {
      const code = extractFirebaseErrorCode(err);
      if (!isPopupCancelledCode(code)) {
        console.error('[SignInScreen]', err);
      }
      setLastErrorCode(code);
      setPopupAttempts((prev) => prev + 1);
      const message = formatGoogleSignInError(err, {isEmbeddedIframe});
      setInlineError(message);
      onError(message);
    } finally {
      setSigningIn(false);
    }
  };

  const handleGmailRedirectSignIn = async () => {
    if (signingIn || isEmbeddedIframe) return;
    setSigningIn(true);
    setInlineError(null);
    let navigating = false;
    try {
      await signInWithGoogleRedirect();
      navigating = true;
    } catch (err) {
      const message = formatGoogleSignInError(err, {isEmbeddedIframe});
      setInlineError(message);
      onError(message);
    } finally {
      if (!navigating) {
        setSigningIn(false);
      }
    }
  };

  return (
    <main
      data-testid="signin-flyer-screen"
      className="min-h-[100dvh] w-full bg-[#FFD600] text-[#111111] flex flex-col justify-between lg:items-center lg:justify-center lg:p-8"
    >
      <div className="w-full max-w-5xl flex-1 lg:flex-none flex flex-col justify-between lg:grid lg:grid-cols-12 lg:gap-10 lg:items-center">
        {/* TOP / LEFT: CENTERED FLYER HERO + TILTED THERMAL TILL SLIP */}
        <section
          aria-label="Daily till comparison spotlight"
          className="flex-1 flex flex-col items-center justify-center px-3.5 pt-2 pb-1.5 sm:px-8 sm:py-5 lg:col-span-7 lg:items-start lg:p-2"
        >
          {/* Brand strip + dynamic 2-line max headline */}
          <div className="w-full max-w-[390px] lg:max-w-lg text-center lg:text-left space-y-1 sm:space-y-2">
            <div className="inline-flex items-center gap-1.5 sm:gap-2">
              <span className="inline-flex h-5 w-5 sm:h-6 sm:w-6 items-center justify-center rounded-md bg-[#111111] text-[10px] sm:text-[11px] font-black tracking-tight text-[#FFD600]">
                GB
              </span>
              <span className="font-mono text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.12em] sm:tracking-[0.14em] text-[#111111]">
                Checkers · Pick n Pay · Shoprite &amp; more
              </span>
            </div>

            <h1
              style={{fontFamily: 'var(--font-flyer)'}}
              className="line-clamp-2 text-[clamp(1.2rem,4.7vw,2.65rem)] font-extrabold leading-[1.06] tracking-[-0.03em] text-[#111111] text-balance"
            >
              {headlineText}
            </h1>
          </div>

          {/* Tilted thermal till-slip card: prints in once (~600ms), text-first, tap to compare */}
          <div className="mt-1.5 sm:mt-5 w-full max-w-[348px] sm:max-w-[356px] lg:mx-0">
            <div
              data-testid="till-slip-card"
              role="region"
              aria-label={effectiveSelection.screenReaderSummary}
              onMouseEnter={() => setIsSlipPaused(true)}
              onMouseLeave={() => setIsSlipPaused(false)}
              onFocusCapture={() => setIsSlipPaused(true)}
              onBlurCapture={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                  setIsSlipPaused(false);
                }
              }}
              className={`${
                prefersReducedMotion
                  ? '-rotate-1'
                  : 'gb-receipt-print-in'
              } drop-shadow-[0_12px_20px_rgba(17,17,17,0.2)]`}
            >
              <TornEdgeSvg position="top" />
              <div className="bg-[#FFFDF7] px-3.5 py-1.5 sm:px-5 sm:py-3.5 font-mono text-[#111111]">
                <button
                  type="button"
                  data-testid="till-slip-compare-button"
                  onClick={() => onInspectProduct?.(effectiveSelection)}
                  aria-label={`Compare prices for ${effectiveSelection.productName}. ${effectiveSelection.screenReaderSummary}`}
                  className="block w-full text-left rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#111111] cursor-pointer group"
                >
                  <div
                    key={effectiveSelection.itemId}
                    className={prefersReducedMotion ? '' : 'gb-fade-slide-in'}
                  >
                  {/* Receipt header strip */}
                  <div className="flex items-center justify-between gap-2 border-b-2 border-dashed border-[#111111]/25 pb-1.5 sm:pb-2 text-[10px] font-bold uppercase tracking-[0.08em] text-[#27272A]">
                    <span>TILL CHECK · SA</span>
                    {effectiveSelection.isExample ? (
                      <span
                        data-testid="till-slip-example-label"
                        className="font-extrabold text-[#9A3412]"
                      >
                        Example
                      </span>
                    ) : showOfflineBadge ? (
                      <span className="inline-flex items-center gap-1 text-[#9A3412]">
                        <WifiOff className="h-3 w-3 shrink-0" aria-hidden="true" />
                        <span>{effectiveSelection.validUntilLabel}</span>
                      </span>
                    ) : (
                      <span data-testid="till-slip-date-label">
                        {effectiveSelection.validUntilLabel}
                      </span>
                    )}
                  </div>

                  {/* Text-first Product Name + Optional Photo Tile + Size */}
                  <div className="py-1.5 sm:py-2.5 flex items-center gap-2 sm:gap-2.5">
                    <ItemTile
                      name={effectiveSelection.productName}
                      category={effectiveSelection.category}
                      store={effectiveSelection.primaryStore}
                      image={effectiveSelection.image}
                      imageWeb={effectiveSelection.imageWeb}
                      imageUrl={effectiveSelection.imageUrl}
                      fallbackImage={effectiveSelection.fallbackImage}
                      size="xs"
                      priority={false}
                      className="rounded-md border border-[#111111]/12 bg-[#F4F1E8]"
                    />
                    <div className="min-w-0 flex-1">
                      <p
                        title={effectiveSelection.productName}
                        className="line-clamp-2 text-[13px] sm:text-[15px] font-extrabold leading-tight tracking-tight text-[#111111] break-words group-hover:underline decoration-[#111111]/40 underline-offset-2"
                      >
                        {effectiveSelection.productName}
                      </p>
                    </div>
                    {effectiveSelection.sizeLabel && (
                      <span className="shrink-0 rounded border border-[#111111]/35 bg-[#F4F1E8] px-1.5 py-0.5 text-[10.5px] sm:text-[11px] font-bold text-[#111111]">
                        {effectiveSelection.sizeLabel}
                      </span>
                    )}
                  </div>

                  {/* Store Rows sorted cheapest first (up to 3 stores) */}
                  <div className="border-t-2 border-b-2 border-dashed border-[#111111]/25 py-1.5 sm:py-2.5 space-y-1 sm:space-y-2">
                    {effectiveSelection.stores
                      .slice(0, MAX_SLIP_STORES)
                      .map((row) => {
                        const showCheapestStamp =
                          effectiveSelection.kind === 'multi_store' &&
                          row.isCheapest &&
                          !row.isSamePriceTie;
                        const showTieStamp =
                          effectiveSelection.kind === 'multi_store' &&
                          row.isSamePriceTie;

                        return (
                          <div
                            key={row.store}
                            className={`flex items-center justify-between gap-2 ${
                              row.isCheapest
                                ? 'font-extrabold'
                                : 'font-medium text-[#3F3F46]'
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="truncate text-[12.5px] sm:text-[13px] tracking-tight">
                                {row.storeLabel}
                              </span>
                              {showCheapestStamp && (
                                <span className="-rotate-3 shrink-0 rounded-sm border-2 border-[#B91C1C] bg-[#FFFDF7] px-1.5 py-0.5 text-[8.5px] sm:text-[9px] font-black uppercase tracking-widest text-[#B91C1C]">
                                  CHEAPEST
                                </span>
                              )}
                              {showTieStamp && (
                                <span className="-rotate-2 shrink-0 rounded-sm border-2 border-[#111111] bg-[#FFD600] px-1.5 py-0.5 text-[8.5px] sm:text-[9px] font-black uppercase tracking-wider text-[#111111]">
                                  SAME PRICE
                                </span>
                              )}
                            </div>
                            <span className="shrink-0 text-[14px] sm:text-[15px] tabular-nums text-[#111111]">
                              {row.formattedPrice}
                            </span>
                          </div>
                        );
                      })}
                  </div>

                  {/* Computed YOU SAVE Footer immediately below divider (no blank gap) */}
                  <div className="pt-1.5 sm:pt-2.5 flex items-baseline justify-between gap-2">
                    {effectiveSelection.savingRand > 0 ? (
                      <>
                        <span className="text-[11px] sm:text-xs font-extrabold uppercase tracking-[0.12em] text-[#111111]">
                          YOU SAVE
                        </span>
                        <span
                          data-testid="till-slip-saving"
                          className="text-xl sm:text-2xl font-black tracking-tight text-[#B91C1C] tabular-nums"
                        >
                          {formatZar(effectiveSelection.savingRand)}
                        </span>
                      </>
                    ) : (
                      <>
                        <span className="text-[11px] sm:text-xs font-extrabold uppercase tracking-[0.1em] text-[#111111]">
                          PRICE MATCH
                        </span>
                        <span className="text-sm font-extrabold text-[#111111] tabular-nums">
                          Same price
                        </span>
                      </>
                    )}
                  </div>
                  </div>
                </button>

                {/* Slip utility footer: Compare hint + Share button */}
                <div className="mt-1 sm:mt-2.5 pt-1 sm:pt-2 border-t border-dashed border-[#111111]/20 flex items-center justify-between gap-2 font-sans">
                  <button
                    type="button"
                    onClick={() => onInspectProduct?.(effectiveSelection)}
                    className="inline-flex min-h-[30px] sm:min-h-[36px] min-w-0 items-center gap-1 text-[11px] font-semibold text-[#52525B] hover:text-[#111111] transition-colors cursor-pointer"
                  >
                    <span className="truncate">Tap slip to compare</span>
                    <ArrowRight className="h-3 w-3 shrink-0" aria-hidden="true" />
                  </button>

                  <button
                    type="button"
                    data-testid="till-slip-share-button"
                    disabled={sharePending}
                    onClick={(e) => {
                      e.stopPropagation();
                      void handleShareSlip();
                    }}
                    aria-label="Share this till slip"
                    className="inline-flex min-h-[30px] sm:min-h-[36px] shrink-0 items-center gap-1.5 rounded-lg border border-[#111111]/20 bg-[#F4F1E8]/80 px-2.5 py-0.5 sm:py-1 text-[11px] font-bold text-[#111111] hover:bg-[#111111] hover:text-[#FFD600] active:scale-[0.98] disabled:opacity-60 transition-colors cursor-pointer"
                  >
                    {shareStatusText ? (
                      <>
                        <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>{shareStatusText}</span>
                      </>
                    ) : (
                      <>
                        <Share2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>Share</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
              <TornEdgeSvg position="bottom" />
            </div>

            <p className="mt-1 sm:mt-2.5 text-center lg:text-left text-[10.5px] sm:text-[11px] font-semibold text-[#111111]/80">
              Prices vary by store and province.
            </p>
          </div>
        </section>

        {/* BOTTOM / RIGHT: INK-BLACK SHEET WITH GMAIL-ONLY SIGN IN */}
        <section
          aria-label="Sign in options"
          className="w-full rounded-t-[22px] sm:rounded-t-[28px] lg:rounded-[28px] bg-[#111111] px-4 pt-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom,0px))] sm:px-7 sm:py-6 lg:col-span-5 text-white shadow-[0_-10px_30px_rgba(17,17,17,0.18)] lg:shadow-[0_22px_50px_rgba(17,17,17,0.3)]"
        >
          <div className="mx-auto max-w-md space-y-1.5 sm:space-y-3.5">
            <div className="space-y-0.5 sm:space-y-1">
              <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-emerald-400">
                Free for SA shoppers · No spam
              </p>
              <h2
                style={{fontFamily: 'var(--font-flyer)'}}
                className="text-[19px] sm:text-2xl font-extrabold leading-tight tracking-tight text-white"
              >
                {user
                  ? `Signed in as ${user.name || user.email}`
                  : 'Same trolley. Less rands.'}
              </h2>
              <p className="text-[11.5px] sm:text-sm leading-snug text-zinc-300">
                {user ? (
                  'Your grocery lists, pantry and price alerts are backed up with Gmail.'
                ) : effectiveSelection.savingRand >= 1 ? (
                  <>
                    Save up to{' '}
                    <span className="font-bold text-[#FFD600]">
                      {formatZarWhole(effectiveSelection.savingRand)}
                    </span>{' '}
                    on a single item by checking prices before you shop.
                  </>
                ) : (
                  'Check prices across SA supermarkets before you shop.'
                )}
              </p>
            </div>

            {!user && (
              <ul
                aria-label="App benefits"
                className="space-y-1 sm:space-y-1.5 text-[11.5px] sm:text-[13px] text-zinc-200"
              >
                <li className="flex items-center gap-2">
                  <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#FFD600] text-[#111111]">
                    <Check className="h-2.5 w-2.5 stroke-[3]" aria-hidden="true" />
                  </span>
                  <span>Compare Checkers, Pick n Pay, Shoprite &amp; more</span>
                </li>
                <li className="flex items-center gap-2">
                  <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#FFD600] text-[#111111]">
                    <Check className="h-2.5 w-2.5 stroke-[3]" aria-hidden="true" />
                  </span>
                  <span>Your shopping list on every phone</span>
                </li>
                <li className="flex items-center gap-2">
                  <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#FFD600] text-[#111111]">
                    <Check className="h-2.5 w-2.5 stroke-[3]" aria-hidden="true" />
                  </span>
                  <span>Alerts when prices drop</span>
                </li>
              </ul>
            )}

            {user ? (
              <button
                type="button"
                onClick={onContinueAsGuest}
                className="inline-flex min-h-[48px] sm:min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-[#FFD600] px-5 text-sm sm:text-base font-extrabold text-[#111111] hover:bg-[#FFE033] active:scale-[0.99] transition-all cursor-pointer"
              >
                <span>Open my Grocery Buddy</span>
                <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
              </button>
            ) : (
              <div className="space-y-2 sm:space-y-2.5">
                <button
                  type="button"
                  data-testid="gmail-signin-button"
                  onClick={() => void handleGmailPopupSignIn()}
                  disabled={signingIn}
                  className="inline-flex min-h-[44px] sm:min-h-[50px] w-full items-center justify-center gap-2.5 rounded-2xl bg-white px-4 text-[13.5px] sm:text-base font-bold text-[#111111] shadow-sm hover:bg-zinc-100 active:scale-[0.99] disabled:opacity-65 transition-all cursor-pointer"
                >
                  {signingIn ? (
                    <Loader2
                      className="h-5 w-5 animate-spin text-[#111111]"
                      aria-hidden="true"
                    />
                  ) : (
                    <svg
                      viewBox="0 0 24 24"
                      className="h-5 w-5 shrink-0"
                      aria-hidden="true"
                    >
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
                      ? 'Signing in with Gmail…'
                      : "Continue with Gmail — it's free"}
                  </span>
                </button>

                {inlineError && (
                  <div
                    role="alert"
                    className="rounded-2xl bg-amber-950/75 border border-amber-500/40 p-3.5 text-xs text-amber-100 space-y-2.5"
                  >
                    <div className="flex items-start gap-2">
                      <AlertCircle
                        className="mt-0.5 h-4 w-4 shrink-0 text-amber-300"
                        aria-hidden="true"
                      />
                      <p className="leading-snug">{inlineError}</p>
                    </div>
                    {isEmbeddedIframe ? (
                      <a
                        href={
                          typeof window !== 'undefined'
                            ? window.location.href
                            : '/'
                        }
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl bg-[#FFD600] px-3 text-xs font-extrabold text-[#111111] hover:bg-[#FFE033] transition-colors"
                      >
                        <span>Open in new tab to sign in</span>
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      </a>
                    ) : (
                      <div className="space-y-1.5">
                        <button
                          type="button"
                          disabled={signingIn}
                          onClick={() => void handleGmailPopupSignIn()}
                          className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl bg-[#FFD600] px-3 text-xs font-extrabold text-[#111111] hover:bg-[#FFE033] disabled:opacity-60 transition-colors cursor-pointer"
                        >
                          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Try again</span>
                        </button>
                        {(popupAttempts >= 2 ||
                          isPopupFallbackToRedirectCode(lastErrorCode)) && (
                          <button
                            type="button"
                            disabled={signingIn}
                            onClick={() => void handleGmailRedirectSignIn()}
                            className="inline-flex w-full items-center justify-center py-1 text-[11px] font-medium text-amber-200/80 underline underline-offset-2 hover:text-amber-100 disabled:opacity-60 transition-colors cursor-pointer"
                          >
                            Still blocked? Use redirect sign-in (last resort)
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}

                <button
                  type="button"
                  data-testid="guest-continue-button"
                  onClick={onContinueAsGuest}
                  className="inline-flex min-h-[42px] sm:min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl border border-zinc-700/80 bg-zinc-900/80 px-4 text-[13px] sm:text-sm font-semibold text-zinc-200 hover:bg-zinc-800 hover:text-white active:scale-[0.99] transition-all cursor-pointer"
                >
                  <span>Continue without signing in</span>
                </button>
              </div>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}
