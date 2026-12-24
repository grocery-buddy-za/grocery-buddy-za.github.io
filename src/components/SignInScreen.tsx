import {
  ArrowRight,
  Check,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import {useEffect, useMemo, useRef, useState} from 'react';
import {
  detectInAppBrowser,
  extractFirebaseErrorCode,
  getOpenInChromeHref,
  isAuthStorageBlocked,
  isMissingInitialStateError,
  isPopupCancelledCode,
  isPopupFallbackToRedirectCode,
} from '../lib/authHelpers';
import {
  signInWithGooglePopup,
  signInWithGoogleRedirect,
} from '../lib/firebase';
import {PRICE_DROP_PUSH_ALERTS_ENABLED} from '../lib/webPush';
import type {GoogleUser} from '../lib/google';
import {t} from '../lib/i18n';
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
  selectTillSlipPoolFromCatalogue,
  shouldAutoRotateTillSlip,
  wrapSlipPoolIndex,
  type TillSlipSelection,
} from '../lib/tillSlipPicker';
import {shareTillSlip} from '../lib/tillSlipShare';
import type {CatalogueMeta, IndexedProduct, LanguageCode} from '../types/grocery';
import {TillSlipArtwork} from './TillSlipArtwork';

export type CatalogueLoadStatus = 'loading' | 'ready' | 'error';

interface SignInScreenProps {
  catalogue: IndexedProduct[];
  catalogueMeta: CatalogueMeta | null;
  catalogueStatus: CatalogueLoadStatus;
  language?: LanguageCode;
  watchedQueries?: string[];
  activeNeedQueries?: string[];
  user: GoogleUser | null;
  onSignIn: (user: GoogleUser) => void;
  onContinueAsGuest: () => void;
  onInspectProduct?: (selection: TillSlipSelection) => void;
  onRetryLoad?: () => void;
  onError: (message?: string) => void;
}

function BrowserChromeIcon({className}: {className?: string}) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="10" />
      <circle cx="12" cy="12" r="4" />
      <line x1="21.17" x2="12" y1="8" y2="8" />
      <line x1="3.95" x2="8.54" y1="6.06" y2="14" />
      <line x1="10.88" x2="15.46" y1="21.94" y2="14" />
    </svg>
  );
}

function OfficialGoogleLogo() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0" aria-hidden="true">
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
  );
}

export function SignInScreen({
  catalogue,
  catalogueMeta,
  catalogueStatus,
  language = 'en',
  user,
  onSignIn,
  onContinueAsGuest,
  onInspectProduct,
  onError,
}: SignInScreenProps) {
  const todayIso = useMemo(() => getJhbDateIso(), []);
  const [cachedRecord] = useState(() => readCachedTillSlip(todayIso));
  const [signingIn, setSigningIn] = useState(false);
  const [blockedBrowserState, setBlockedBrowserState] = useState(false);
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
    if (livePool.length > 0) return livePool;
    if (cachedRecord?.pool && cachedRecord.pool.length > 0) {
      return cachedRecord.pool.map((item) => ({
        ...item,
        sourceKind: 'cache' as const,
      }));
    }
    if (cachedRecord?.selection) {
      return [{...cachedRecord.selection, sourceKind: 'cache' as const}];
    }
    return examplePool;
  }, [livePool, cachedRecord, examplePool]);

  const hasLivePool = livePool.length > 0;
  useEffect(() => {
    if (hasLivePool) setPoolOffset(0);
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

  const startGoogleSignIn = async () => {
    if (signingIn) return;
    const inApp = detectInAppBrowser();
    const storageBlocked = isAuthStorageBlocked();
    if (inApp.isInApp || storageBlocked) {
      console.error('[SignInScreen] Sign-in blocked before launch', {
        inApp,
        storageBlocked,
      });
      setBlockedBrowserState(true);
      onError(t(language, 'signin_blocked_title'));
      return;
    }

    setSigningIn(true);
    setBlockedBrowserState(false);

    try {
      const outcome = await signInWithGooglePopup();
      onSignIn(outcome.user);
    } catch (err) {
      const code = extractFirebaseErrorCode(err);
      console.error('[SignInScreen]', err);

      if (
        !isEmbeddedIframe &&
        isPopupFallbackToRedirectCode(code) &&
        !isMissingInitialStateError(err)
      ) {
        let navigating = false;
        try {
          await signInWithGoogleRedirect();
          navigating = true;
          return;
        } catch (redirectErr) {
          console.error('[SignInScreen] Redirect fallback failed', redirectErr);
        } finally {
          if (!navigating) {
            setSigningIn(false);
          }
        }
      }

      if (!isPopupCancelledCode(code) || isMissingInitialStateError(err)) {
        setBlockedBrowserState(true);
      } else {
        setBlockedBrowserState(true);
      }
      onError(t(language, 'signin_blocked_title'));
    } finally {
      setSigningIn(false);
    }
  };

  const openInChromeHref = useMemo(() => {
    const url =
      typeof window !== 'undefined'
        ? window.location.href
        : 'https://grocerybuddyza.co.za/?view=signin';
    return getOpenInChromeHref(url);
  }, []);

  if (blockedBrowserState) {
    return (
      <main
        data-testid="signin-blocked-screen"
        className="min-h-[100dvh] w-full bg-[var(--gb-canvas)] dark:bg-[var(--gb-canvas-dark)] text-[var(--gb-text)] flex items-center justify-center p-5"
      >
        <div className="w-full max-w-md rounded-3xl bg-[var(--gb-surface)] border border-[var(--gb-border)] p-6 sm:p-8 shadow-xl space-y-5">
          <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--gb-brand-soft)] text-[var(--gb-brand)]">
            <BrowserChromeIcon className="h-6 w-6" />
          </div>

          <div className="space-y-2">
            <h1 className="text-[27px] font-extrabold leading-tight tracking-tight text-[var(--gb-text)]">
              {t(language, 'signin_blocked_title')}
            </h1>
            <p className="text-sm leading-relaxed text-[var(--gb-text-secondary)]">
              {t(language, 'signin_blocked_sub')}
            </p>
          </div>

          <div className="space-y-3 pt-1">
            <a
              href={openInChromeHref}
              target={isEmbeddedIframe ? '_blank' : undefined}
              rel={isEmbeddedIframe ? 'noopener noreferrer' : undefined}
              className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-[var(--gb-brand)] px-5 text-base font-bold text-[var(--gb-on-brand)] hover:bg-[var(--gb-brand-hover)] transition-colors"
            >
              <BrowserChromeIcon className="h-5 w-5 shrink-0" />
              <span>{t(language, 'signin_open_chrome')}</span>
            </a>

            <button
              type="button"
              onClick={() => void startGoogleSignIn()}
              disabled={signingIn}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface-alt)] px-5 text-sm font-bold text-[var(--gb-text)] hover:opacity-90 disabled:opacity-60 transition-opacity cursor-pointer"
            >
              <RefreshCw className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{t(language, 'signin_try_again')}</span>
            </button>

            <button
              type="button"
              data-testid="guest-continue-button"
              onClick={onContinueAsGuest}
              className="flex min-h-[48px] w-full items-center justify-center rounded-2xl px-4 text-sm font-semibold text-[var(--gb-text-secondary)] hover:text-[var(--gb-text)] transition-colors cursor-pointer"
            >
              {t(language, 'signin_cta_guest')}
            </button>
          </div>

          <p className="text-xs leading-relaxed text-[var(--gb-text-muted)] text-center">
            {t(language, 'signin_guest_footnote')}
          </p>
        </div>
      </main>
    );
  }

  const benefits = [
    t(language, 'signin_benefit_compare'),
    t(language, 'signin_benefit_sync'),
    ...(PRICE_DROP_PUSH_ALERTS_ENABLED ? [t(language, 'signin_benefit_alerts')] : []),
  ];

  return (
    <main
      data-testid="signin-flyer-screen"
      className="min-h-[100dvh] w-full bg-[#FFD600] text-[#111111] flex flex-col justify-between lg:items-center lg:justify-center lg:p-8"
    >
      <div className="w-full max-w-5xl flex-1 lg:flex-none flex flex-col justify-between lg:grid lg:grid-cols-12 lg:gap-10 lg:items-center">
        <TillSlipArtwork
          selection={effectiveSelection}
          showOfflineBadge={showOfflineBadge}
          prefersReducedMotion={prefersReducedMotion}
          sharePending={sharePending}
          shareStatusText={shareStatusText}
          onPauseChange={setIsSlipPaused}
          onInspectProduct={onInspectProduct}
          onShareSlip={() => void handleShareSlip()}
        />

        {/* Sheet rising over yellow top on mobile, cleanly paired dark/surface card on desktop */}
        <section
          aria-label="Sign in options"
          className="-mt-3 lg:mt-0 w-full rounded-t-[28px] lg:rounded-[28px] bg-[var(--gb-slip-ink)] dark:bg-[var(--gb-surface)] dark:border dark:border-[var(--gb-border)] px-5 pt-6 pb-[max(1.25rem,env(safe-area-inset-bottom,0px))] sm:px-7 sm:py-7 lg:col-span-5 text-white dark:text-[var(--gb-text)] shadow-2xl"
        >
          <div className="mx-auto max-w-md space-y-4">
            <div className="space-y-2">
              <span className="inline-flex items-center rounded-full bg-[var(--gb-savings-bg)] px-3 py-1 text-xs font-semibold text-[var(--gb-savings-on-soft)]">
                {t(language, 'signin_badge')}
              </span>

              <h1
                style={{fontFamily: 'var(--font-flyer)'}}
                className="text-[27px] font-extrabold leading-tight tracking-tight text-white dark:text-[var(--gb-text)]"
              >
                {user
                  ? `${t(language, 'signed_in_as')} ${user.name || user.email}`
                  : t(language, 'signin_headline')}
              </h1>

              <p className="text-[14.5px] leading-snug text-zinc-300 dark:text-[var(--gb-text-secondary)]">
                {t(language, 'signin_subtext')}
              </p>
            </div>

            {!user && (
              <ul
                aria-label="App benefits"
                className="space-y-2 text-sm text-zinc-200 dark:text-[var(--gb-text-secondary)]"
              >
                {benefits.map((line) => (
                  <li key={line} className="flex items-center gap-2.5">
                    <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--gb-savings)] text-white">
                      <Check className="h-3 w-3 stroke-[3]" aria-hidden="true" />
                    </span>
                    <span className="truncate">{line}</span>
                  </li>
                ))}
              </ul>
            )}

            {user ? (
              <button
                type="button"
                onClick={onContinueAsGuest}
                className="inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-[#FFD600] px-5 text-base font-extrabold text-[#111111] hover:bg-[#FFE033] transition-colors cursor-pointer"
              >
                <span>{t(language, 'open_order')}</span>
                <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
              </button>
            ) : (
              <div className="space-y-2.5 pt-1">
                <button
                  type="button"
                  data-testid="gmail-signin-button"
                  onClick={() => void startGoogleSignIn()}
                  disabled={signingIn}
                  className="inline-flex min-h-[52px] w-full items-center justify-center gap-3 rounded-2xl bg-white px-5 text-base font-bold text-zinc-900 shadow-sm hover:bg-zinc-100 active:scale-[0.99] disabled:opacity-65 transition-all cursor-pointer"
                >
                  {signingIn ? (
                    <Loader2
                      className="h-5 w-5 animate-spin text-zinc-900"
                      aria-hidden="true"
                    />
                  ) : (
                    <OfficialGoogleLogo />
                  )}
                  <span>{t(language, 'signin_cta_google')}</span>
                </button>

                <button
                  type="button"
                  data-testid="guest-continue-button"
                  onClick={onContinueAsGuest}
                  className="inline-flex min-h-[48px] w-full items-center justify-center rounded-2xl border border-zinc-600 dark:border-[var(--gb-border)] bg-transparent px-4 text-sm font-semibold text-zinc-100 dark:text-[var(--gb-text)] hover:bg-white/10 dark:hover:bg-[var(--gb-surface-alt)] transition-colors cursor-pointer"
                >
                  {t(language, 'signin_cta_guest')}
                </button>

                <p className="text-[13px] text-center text-zinc-400 dark:text-[var(--gb-text-muted)]">
                  {t(language, 'signin_microcopy')}
                </p>
              </div>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}
