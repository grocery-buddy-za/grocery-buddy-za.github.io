import {
  AlertCircle,
  ArrowRight,
  Check,
  ExternalLink,
  Loader2,
  RefreshCw,
  WifiOff,
} from 'lucide-react';
import {useEffect, useMemo, useState} from 'react';
import {
  extractFirebaseErrorCode,
  formatGoogleSignInError,
  formatLoginSavingsHighlight,
  isPopupCancelledCode,
  isPopupFallbackToRedirectCode,
} from '../lib/authHelpers';
import {
  signInWithGooglePopup,
  signInWithGoogleRedirect,
} from '../lib/firebase';
import type {GoogleUser} from '../lib/google';
import {
  formatCachedDayLabel,
  readCachedTillSlip,
  readLastViewedCategory,
  writeCachedTillSlipPool,
} from '../lib/tillSlipCache';
import {
  MAX_SLIP_STORES,
  selectTillSlipPoolFromCatalogue,
  type TillSlipSelection,
} from '../lib/tillSlipPicker';
import {formatZar} from '../lib/format';
import type {CatalogueMeta, IndexedProduct} from '../types/grocery';

export type CatalogueLoadStatus = 'loading' | 'ready' | 'error';

interface SignInScreenProps {
  catalogue: IndexedProduct[];
  catalogueMeta: CatalogueMeta | null;
  catalogueStatus: CatalogueLoadStatus;
  watchedQueries: string[];
  activeNeedQueries: string[];
  user: GoogleUser | null;
  onSignIn: (user: GoogleUser) => void;
  onContinueAsGuest: () => void;
  onRetryLoad: () => void;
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
      className="block h-2.5 w-full fill-[#FFFDF7]"
    >
      <polygon points={points.join(' ')} />
    </svg>
  );
}

export function SignInScreen({
  catalogue,
  catalogueMeta,
  catalogueStatus,
  watchedQueries,
  activeNeedQueries,
  user,
  onSignIn,
  onContinueAsGuest,
  onRetryLoad,
  onError,
}: SignInScreenProps) {
  const [cachedRecord] = useState(() => readCachedTillSlip());
  const [rotationOffset, setRotationOffset] = useState(0);
  const [isSlipPaused, setIsSlipPaused] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [inlineError, setInlineError] = useState<string | null>(null);
  const [lastErrorCode, setLastErrorCode] = useState('');
  const [popupAttempts, setPopupAttempts] = useState(0);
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
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    const mq =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;
    const handleMotion = () => setPrefersReducedMotion(Boolean(mq?.matches));
    mq?.addEventListener?.('change', handleMotion);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      mq?.removeEventListener?.('change', handleMotion);
    };
  }, []);

  const watchedKey = watchedQueries.join('\u0001');
  const needsKey = activeNeedQueries.join('\u0001');

  const preferences = useMemo(
    () => ({
      favoriteQueries: watchedQueries,
      activeNeedQueries,
      lastViewedCategory: readLastViewedCategory(),
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [watchedKey, needsKey]
  );

  const cachedPool = useMemo(() => {
    if (!cachedRecord) return [];
    const list = cachedRecord.pool?.length
      ? cachedRecord.pool
      : [cachedRecord.selection];
    return list.filter((s) => s && s.kind !== 'empty');
  }, [cachedRecord]);

  const hasCachedSelection = cachedPool.length > 0;

  const livePool: TillSlipSelection[] | null = useMemo(() => {
    if (catalogueStatus === 'loading' && !hasCachedSelection) {
      return null;
    }
    if (catalogueStatus === 'error' && catalogue.length === 0) {
      return null;
    }
    return selectTillSlipPoolFromCatalogue(
      catalogue,
      catalogueMeta,
      {preferences},
      6
    );
  }, [catalogue, catalogueMeta, catalogueStatus, hasCachedSelection, preferences]);

  // Cache fresh non-seed picks on device for future instant/offline opens
  useEffect(() => {
    if (
      livePool &&
      livePool.length > 0 &&
      livePool[0].kind !== 'empty' &&
      livePool[0].sourceKind === 'network'
    ) {
      writeCachedTillSlipPool(livePool, catalogueMeta?.updated || '');
    }
  }, [livePool, catalogueMeta?.updated]);

  // Determine active rotating pool + current item
  const effectivePool = useMemo<TillSlipSelection[]>(() => {
    if (catalogueStatus === 'loading') {
      return cachedPool;
    }
    if (livePool && livePool.length > 0 && livePool[0].kind !== 'empty') {
      if (livePool[0].sourceKind === 'seed' && cachedPool.length > 0) {
        return cachedPool;
      }
      return livePool;
    }
    if (cachedPool.length > 0) {
      return cachedPool;
    }
    return livePool || [];
  }, [catalogueStatus, livePool, cachedPool]);

  const effectiveSelection = useMemo<TillSlipSelection | null>(() => {
    if (effectivePool.length === 0) return null;
    return effectivePool[rotationOffset % effectivePool.length] || effectivePool[0];
  }, [effectivePool, rotationOffset]);

  const isLoadingSkeleton =
    catalogueStatus === 'loading' && !effectiveSelection;
  const isErrorOrEmpty =
    !isLoadingSkeleton &&
    (!effectiveSelection || effectiveSelection.kind === 'empty');

  useEffect(() => {
    if (
      effectivePool.length <= 1 ||
      isLoadingSkeleton ||
      isErrorOrEmpty ||
      isSlipPaused ||
      prefersReducedMotion
    ) {
      return;
    }
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        setRotationOffset((prev) => (prev + 1) % effectivePool.length);
      }
    }, 4000);
    return () => window.clearInterval(timer);
  }, [
    effectivePool.length,
    isLoadingSkeleton,
    isErrorOrEmpty,
    isSlipPaused,
    prefersReducedMotion,
  ]);

  const isStaleOrOffline = useMemo(() => {
    if (!effectiveSelection || effectiveSelection.kind === 'empty') return false;
    if (isOffline) return true;
    if (effectiveSelection.sourceKind === 'cache') return true;
    if (catalogueStatus === 'error' && hasCachedSelection) return true;
    return false;
  }, [effectiveSelection, isOffline, catalogueStatus, hasCachedSelection]);

  const staleDayLabel = useMemo(() => {
    if (cachedRecord?.dayLabel) return cachedRecord.dayLabel;
    if (catalogueMeta?.lastSyncedAt) {
      return formatCachedDayLabel(catalogueMeta.lastSyncedAt);
    }
    return 'earlier this week';
  }, [cachedRecord, catalogueMeta?.lastSyncedAt]);

  const showSampleBadge =
    Boolean(effectiveSelection) &&
    effectiveSelection?.kind !== 'empty' &&
    effectiveSelection?.sourceKind === 'seed';

  const headlineText = isLoadingSkeleton
    ? 'Checking this week’s specials across stores…'
    : isErrorOrEmpty
      ? 'Compare Checkers, Pick n Pay, Shoprite & more.'
      : effectiveSelection!.headline.text;

  const savingsHighlight = useMemo(
    () =>
      formatLoginSavingsHighlight(
        effectiveSelection?.kind,
        effectiveSelection?.savingRand
      ),
    [effectiveSelection?.kind, effectiveSelection?.savingRand]
  );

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
    <div
      data-testid="signin-flyer-screen"
      className="min-h-[100dvh] w-full bg-[#FFD600] text-[#111111] flex flex-col justify-between lg:items-center lg:justify-center lg:p-8"
    >
      <div className="w-full max-w-[1060px] flex-1 lg:flex-none flex flex-col justify-between lg:grid lg:grid-cols-12 lg:gap-10 lg:items-center">
        {/* TOP / LEFT: FLYER YELLOW HERO + TILTED THERMAL TILL SLIP */}
        <section
          aria-label="Weekly till special spotlight"
          className="flex-1 flex flex-col items-center justify-center px-4 pt-5 pb-5 sm:px-8 sm:py-8 lg:flex-none lg:col-span-7 lg:p-2 lg:items-start"
        >
          {/* Brand strip + dynamic 2-line max headline */}
          <div className="w-full max-w-[390px] lg:max-w-lg text-center lg:text-left space-y-1.5 sm:space-y-2.5">
            <div className="inline-flex items-center gap-2">
              <span className="inline-flex h-5 w-5 sm:h-6 sm:w-6 items-center justify-center rounded-md bg-[#111111] text-[10px] sm:text-[11px] font-black tracking-tight text-[#FFD600]">
                GB
              </span>
              <span className="font-mono text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.14em] text-[#111111]">
                Checkers · Pick n Pay · Shoprite &amp; more
              </span>
            </div>

            <h1
              style={{fontFamily: 'var(--font-flyer)'}}
              className="line-clamp-2 text-[clamp(1.45rem,5.5vw,2.65rem)] font-extrabold leading-[1.05] tracking-[-0.03em] text-[#111111] text-balance"
            >
              {headlineText}
            </h1>
          </div>

          {/* Slightly tilted till-slip card with fixed skeleton footprint */}
          <div
            onPointerEnter={() => setIsSlipPaused(true)}
            onPointerLeave={() => setIsSlipPaused(false)}
            onFocus={() => setIsSlipPaused(true)}
            onBlur={() => setIsSlipPaused(false)}
            className="mt-3.5 sm:mt-7 w-full max-w-[348px] lg:mx-0"
          >
            {isLoadingSkeleton ? (
              <div
                data-testid="till-slip-skeleton"
                aria-busy="true"
                aria-label="Loading weekly special comparison"
                className="-rotate-1 drop-shadow-[0_14px_24px_rgba(17,17,17,0.2)]"
              >
                <TornEdgeSvg position="top" />
                <div className="bg-[#FFFDF7] px-4 py-3.5 sm:px-5 sm:py-4 min-h-[238px] sm:min-h-[272px] flex flex-col justify-between font-mono">
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2 border-b-2 border-dashed border-[#111111]/20 pb-2">
                      <span className="h-3 w-28 rounded bg-[#111111]/12 animate-pulse" />
                      <span className="h-3 w-20 rounded bg-[#111111]/12 animate-pulse" />
                    </div>
                    <div className="space-y-2 pt-0.5">
                      <span className="block h-5 w-4/5 rounded bg-[#111111]/15 animate-pulse" />
                      <span className="block h-4 w-20 rounded bg-[#111111]/12 animate-pulse" />
                    </div>
                  </div>
                  <div className="space-y-2.5 border-t-2 border-b-2 border-dashed border-[#111111]/20 py-3 my-2.5">
                    <div className="flex justify-between">
                      <span className="h-4 w-28 rounded bg-[#111111]/15 animate-pulse" />
                      <span className="h-4 w-16 rounded bg-[#111111]/15 animate-pulse" />
                    </div>
                    <div className="flex justify-between">
                      <span className="h-4 w-24 rounded bg-[#111111]/12 animate-pulse" />
                      <span className="h-4 w-16 rounded bg-[#111111]/12 animate-pulse" />
                    </div>
                    <div className="flex justify-between">
                      <span className="h-4 w-28 rounded bg-[#111111]/10 animate-pulse" />
                      <span className="h-4 w-16 rounded bg-[#111111]/10 animate-pulse" />
                    </div>
                  </div>
                  <div className="flex items-center justify-between pt-1">
                    <span className="h-4 w-20 rounded bg-[#111111]/15 animate-pulse" />
                    <span className="h-7 w-24 rounded bg-[#111111]/18 animate-pulse" />
                  </div>
                </div>
                <TornEdgeSvg position="bottom" />
              </div>
            ) : isErrorOrEmpty ? (
              <div
                data-testid="till-slip-empty"
                role="region"
                aria-label={
                  effectiveSelection?.screenReaderSummary ||
                  'Weekly specials could not be loaded right now.'
                }
                className="-rotate-1 drop-shadow-[0_14px_24px_rgba(17,17,17,0.2)]"
              >
                <TornEdgeSvg position="top" />
                <div className="bg-[#FFFDF7] px-4 py-4 sm:px-5 sm:py-5 min-h-[238px] sm:min-h-[272px] flex flex-col justify-between font-mono text-[#111111]">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between border-b-2 border-dashed border-[#111111]/25 pb-2.5 text-[11px] font-bold uppercase tracking-wider">
                      <span>GROCERY BUDDY ZA</span>
                      <span>OFFLINE SLIP</span>
                    </div>
                    <div className="pt-2 space-y-2">
                      <p className="text-base font-extrabold leading-snug text-[#111111]">
                        Specials couldn&apos;t load
                      </p>
                      <p className="font-sans text-xs leading-relaxed text-[#3F3F46]">
                        We need a quick connection to fetch this week&apos;s
                        specials across Checkers, Pick n Pay, Shoprite &amp;
                        more. No guesses shown.
                      </p>
                    </div>
                  </div>

                  <div className="pt-4 border-t-2 border-dashed border-[#111111]/25">
                    <button
                      type="button"
                      onClick={onRetryLoad}
                      className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#111111] px-4 font-sans text-sm font-bold text-[#FFD600] hover:bg-[#27272A] active:scale-[0.99] transition-all cursor-pointer"
                    >
                      <RefreshCw className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>Retry loading specials</span>
                    </button>
                  </div>
                </div>
                <TornEdgeSvg position="bottom" />
              </div>
            ) : (
              <div
                key={effectiveSelection!.itemId}
                data-testid="till-slip-card"
                role="region"
                aria-label={effectiveSelection!.screenReaderSummary}
                className="gb-receipt-print-in drop-shadow-[0_14px_24px_rgba(17,17,17,0.22)]"
              >
                <TornEdgeSvg position="top" />
                <div
                  aria-hidden="true"
                  className="bg-[#FFFDF7] px-4 py-3.5 sm:px-5 sm:py-4 min-h-[238px] sm:min-h-[272px] flex flex-col font-mono text-[#111111]"
                >
                  {/* Receipt header strip */}
                  <div>
                    <div className="flex items-center justify-between gap-2 border-b-2 border-dashed border-[#111111]/25 pb-2 text-[10px] font-bold uppercase tracking-[0.08em] text-[#27272A]">
                      <span>TILL CHECK · SA</span>
                      {showSampleBadge ? (
                        <span className="rounded border border-[#111111] bg-[#FFD600] px-1.5 py-0.5 text-[9px] font-extrabold text-[#111111]">
                          SAMPLE PRICES
                        </span>
                      ) : isStaleOrOffline ? (
                        <span className="inline-flex items-center gap-1 text-[#9A3412]">
                          <WifiOff className="h-3 w-3" />
                          <span>Prices from {staleDayLabel}</span>
                        </span>
                      ) : (
                        <span>{effectiveSelection!.validUntilLabel}</span>
                      )}
                    </div>

                    {/* Product Name + Normalized Size */}
                    <div className="pt-2.5 pb-2.5 flex items-start justify-between gap-2.5">
                      <p
                        title={effectiveSelection!.productName}
                        className="line-clamp-2 text-[15px] font-extrabold leading-tight tracking-tight text-[#111111] break-words min-w-0"
                      >
                        {effectiveSelection!.productName}
                      </p>
                      {effectiveSelection!.sizeLabel && (
                        <span className="shrink-0 rounded border border-[#111111]/35 bg-[#F4F1E8] px-1.5 py-0.5 text-[11px] font-bold text-[#111111]">
                          {effectiveSelection!.sizeLabel}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Store Rows sorted cheapest first (at most 3 stores) */}
                  <div className="border-t-2 border-b-2 border-dashed border-[#111111]/25 py-2.5 space-y-2">
                    {effectiveSelection!.stores
                      .slice(0, MAX_SLIP_STORES)
                      .map((row) => {
                      const showCheapestStamp =
                        effectiveSelection!.kind === 'multi_store' &&
                        row.isCheapest &&
                        !row.isSamePriceTie;
                      const showTieStamp =
                        effectiveSelection!.kind === 'multi_store' &&
                        row.isSamePriceTie;
                      const showSingleStamp =
                        effectiveSelection!.kind === 'single_store';

                      return (
                        <div
                          key={row.store}
                          className={`flex items-center justify-between gap-2 ${
                            row.isCheapest ? 'font-extrabold' : 'font-medium text-[#3F3F46]'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="truncate text-[13px] tracking-tight">
                              {row.storeLabel}
                            </span>
                            {showCheapestStamp && (
                              <span className="-rotate-6 shrink-0 rounded-sm border-2 border-[#B91C1C] bg-[#FFFDF7] px-1.5 py-0.5 text-[9px] font-black uppercase tracking-widest text-[#B91C1C]">
                                CHEAPEST
                              </span>
                            )}
                            {showTieStamp && (
                              <span className="-rotate-2 shrink-0 rounded-sm border-2 border-[#111111] bg-[#FFD600] px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wider text-[#111111]">
                                SAME PRICE
                              </span>
                            )}
                            {showSingleStamp && (
                              <span className="-rotate-3 shrink-0 rounded-sm border-2 border-[#111111] bg-[#FFFDF7] px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wider text-[#111111]">
                                ON SPECIAL
                              </span>
                            )}
                          </div>
                          <span className="shrink-0 text-[15px] tabular-nums text-[#111111]">
                            {row.formattedPrice}
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  {/* Computed YOU SAVE Footer */}
                  <div className="mt-auto pt-3 flex items-baseline justify-between gap-2">
                    {effectiveSelection!.kind === 'single_store' ? (
                      <>
                        <span className="text-[11px] font-bold uppercase tracking-wider text-[#3F3F46]">
                          ONLY 1 STORE ON SPECIAL
                        </span>
                        <span className="text-sm font-extrabold text-[#111111] tabular-nums">
                          {effectiveSelection!.stores[0]?.formattedPrice}
                        </span>
                      </>
                    ) : effectiveSelection!.savingRand > 0 ? (
                      <>
                        <span className="text-xs font-extrabold uppercase tracking-[0.12em] text-[#111111]">
                          YOU SAVE
                        </span>
                        <span
                          data-testid="till-slip-saving"
                          className="text-2xl font-black tracking-tight text-[#B91C1C] tabular-nums"
                        >
                          {formatZar(effectiveSelection!.savingRand)}
                        </span>
                      </>
                    ) : (
                      <>
                        <span className="text-xs font-extrabold uppercase tracking-[0.1em] text-[#111111]">
                          PRICE MATCH
                        </span>
                        <span className="text-sm font-extrabold text-[#111111] tabular-nums">
                          Same price
                        </span>
                      </>
                    )}
                  </div>
                </div>
                <TornEdgeSvg position="bottom" />
              </div>
            )}
          </div>
        </section>

        {/* BOTTOM / RIGHT: INK-BLACK SHEET WITH GMAIL-ONLY SIGN IN */}
        <section
          aria-label="Sign in options"
          className="w-full rounded-t-[28px] lg:rounded-[28px] bg-[#111111] px-5 pt-5 pb-[max(1.25rem,env(safe-area-inset-bottom,0px))] sm:px-7 sm:py-7 lg:col-span-5 text-white shadow-[0_-12px_36px_rgba(17,17,17,0.22)] lg:shadow-[0_24px_60px_rgba(17,17,17,0.3)]"
        >
          <div className="mx-auto max-w-md space-y-3.5 sm:space-y-4">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/35 bg-emerald-950/85 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.09em] text-emerald-300">
              <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              <span>Free for SA shoppers</span>
            </div>

            <div className="space-y-1.5">
              <h2
                style={{fontFamily: 'var(--font-flyer)'}}
                className="text-[1.45rem] sm:text-[1.75rem] font-extrabold leading-[1.12] tracking-tight text-white"
              >
                {user
                  ? `Signed in as ${user.name || user.email}`
                  : 'Same trolley. Less rands.'}
              </h2>
              <p className="text-[13px] sm:text-sm leading-snug sm:leading-relaxed text-zinc-300">
                {user ? (
                  'Your grocery lists, pantry and price alerts are backed up with Gmail.'
                ) : (
                  <>
                    {savingsHighlight.prefix}
                    {savingsHighlight.amountLabel && (
                      <strong className="font-extrabold text-[#FFD600] tabular-nums">
                        {savingsHighlight.amountLabel}
                      </strong>
                    )}
                    {savingsHighlight.suffix}
                  </>
                )}
              </p>
            </div>

            {user ? (
              <button
                type="button"
                onClick={onContinueAsGuest}
                className="inline-flex min-h-[50px] sm:min-h-[52px] w-full items-center justify-center gap-2 rounded-full bg-[#FFD600] px-5 text-sm sm:text-base font-extrabold text-[#111111] hover:bg-[#FFE033] active:scale-[0.99] transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD600] focus-visible:ring-offset-2 focus-visible:ring-offset-[#111111]"
              >
                <span>Open my Grocery Buddy</span>
                <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
              </button>
            ) : (
              <>
                <ul
                  aria-label="Why sign in with Gmail"
                  className="space-y-2 pt-0.5"
                >
                  {[
                    'Compare Checkers, Pick n Pay, Shoprite & more',
                    'Your shopping list on every phone',
                    'Alerts when prices drop',
                  ].map((benefit) => (
                    <li key={benefit} className="flex items-start gap-2.5">
                      <span
                        aria-hidden="true"
                        className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#FFD600] text-[#111111]"
                      >
                        <Check className="h-3 w-3" strokeWidth={3} />
                      </span>
                      <span className="text-[13px] font-medium leading-snug text-zinc-200">
                        {benefit}
                      </span>
                    </li>
                  ))}
                </ul>

                <div className="space-y-2 pt-1">
                  <button
                    type="button"
                    data-testid="gmail-signin-button"
                    onClick={() => void handleGmailPopupSignIn()}
                    disabled={signingIn}
                    className="inline-flex min-h-[50px] sm:min-h-[52px] w-full items-center justify-center gap-2.5 rounded-full bg-white px-5 text-sm sm:text-[15px] font-bold text-[#111111] shadow-sm hover:bg-zinc-100 active:scale-[0.99] disabled:opacity-65 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD600] focus-visible:ring-offset-2 focus-visible:ring-offset-[#111111]"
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
                        : 'Continue with Gmail — it’s free'}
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
                    className="inline-flex min-h-[44px] w-full items-center justify-center rounded-xl px-4 text-[13px] sm:text-sm font-semibold text-zinc-300 hover:text-white active:scale-[0.99] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400"
                  >
                    <span>Continue without signing in</span>
                  </button>

                  <p className="text-center text-[11px] sm:text-xs font-medium text-zinc-400">
                    No spam · No card needed · Takes 5 seconds
                  </p>
                </div>
              </>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
