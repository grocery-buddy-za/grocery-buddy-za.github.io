import {ChevronLeft, ChevronRight, ExternalLink} from 'lucide-react';
import {useEffect, useMemo, useState} from 'react';
import {
  getPreferredImageSrc,
  getProxyImageUrl,
  isImageBackendUnavailable,
} from '../lib/productImages';
import {
  clampFlyerIndex,
  stepFlyerIndex,
  type StoreFlyerSlide,
} from '../lib/storeFlyers';

export interface StoreFlyerCardProps {
  store: string;
  color: string;
  url: string;
  fallbackTitle: string;
  fallbackValidLabel: string;
  slides: StoreFlyerSlide[];
  limitedBadge?: string;
  shopEndedLabel?: string;
  cardIndex: number;
  failedCoverUrls: Record<string, true>;
  onMarkUrlFailed: (rawUrl: string) => void;
}

const ROTATE_INTERVAL_MS = 4500;
const STAGGER_STEP_MS = 650;

export function StoreFlyerCard({
  store,
  color,
  url,
  fallbackTitle,
  fallbackValidLabel,
  slides,
  limitedBadge,
  shopEndedLabel,
  cardIndex,
  failedCoverUrls,
  onMarkUrlFailed,
}: StoreFlyerCardProps) {
  const [slideIndex, setSlideIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [overrideSrcByRaw, setOverrideSrcByRaw] = useState<
    Record<string, string>
  >({});

  const visibleSlides = useMemo(
    () => slides.filter((s) => Boolean(s.image) && !failedCoverUrls[s.image]),
    [slides, failedCoverUrls]
  );
  const total = visibleSlides.length;
  const safeIndex = clampFlyerIndex(slideIndex, total);
  const activeSlide = total > 0 ? visibleSlides[safeIndex] : null;
  const hasMultiple = total > 1;

  useEffect(() => {
    if (!hasMultiple || paused) return;
    if (typeof window === 'undefined') return;
    const prefersReducedMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) return;

    let intervalId: number | null = null;
    const initialDelay =
      ROTATE_INTERVAL_MS + (cardIndex % 6) * STAGGER_STEP_MS;
    const startTimer = window.setTimeout(() => {
      setSlideIndex((prev) => stepFlyerIndex(prev, 1, total));
      intervalId = window.setInterval(() => {
        setSlideIndex((prev) => stepFlyerIndex(prev, 1, total));
      }, ROTATE_INTERVAL_MS);
    }, initialDelay);

    return () => {
      window.clearTimeout(startTimer);
      if (intervalId !== null) window.clearInterval(intervalId);
    };
  }, [hasMultiple, paused, total, cardIndex]);

  const resolveSlideSrc = (rawUrl: string): string => {
    if (!rawUrl) return '';
    if (overrideSrcByRaw[rawUrl]) return overrideSrcByRaw[rawUrl];
    if (rawUrl.startsWith('/')) return rawUrl;
    return getPreferredImageSrc(rawUrl).src;
  };

  const rawImageUrl = activeSlide?.image || '';
  const resolvedSrc = useMemo(
    () => resolveSlideSrc(rawImageUrl),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rawImageUrl, overrideSrcByRaw]
  );

  // Preload adjacent flyer cover only for top visible cards after interaction/rotation
  useEffect(() => {
    if (!hasMultiple || typeof window === 'undefined') return;
    if (cardIndex >= 2 && !paused && slideIndex === 0) return;
    const indicesToPreload = [
      stepFlyerIndex(safeIndex, 1, total),
      stepFlyerIndex(safeIndex, -1, total),
    ];
    const seen = new Set<string>();
    for (const idx of indicesToPreload) {
      const candidateRaw = visibleSlides[idx]?.image;
      if (!candidateRaw || candidateRaw === rawImageUrl) continue;
      const src = resolveSlideSrc(candidateRaw);
      if (!src || seen.has(src)) continue;
      seen.add(src);
      const preloader = new window.Image();
      preloader.decoding = 'async';
      preloader.src = src;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasMultiple, safeIndex, total, visibleSlides, rawImageUrl, overrideSrcByRaw]);

  const handleImageError = () => {
    if (!rawImageUrl) return;
    if (rawImageUrl.startsWith('/')) {
      onMarkUrlFailed(rawImageUrl);
      return;
    }
    const alreadyOverridden = overrideSrcByRaw[rawImageUrl];
    const proxyUrl = !isImageBackendUnavailable()
      ? getProxyImageUrl(rawImageUrl)
      : null;

    // If we tried proxy first, fall back once to direct URL
    if (proxyUrl && resolvedSrc === proxyUrl && alreadyOverridden !== rawImageUrl) {
      setOverrideSrcByRaw((prev) => ({...prev, [rawImageUrl]: rawImageUrl}));
      return;
    }
    // If we tried direct URL first, fall back once to proxy URL
    if (proxyUrl && resolvedSrc === rawImageUrl && alreadyOverridden !== proxyUrl) {
      setOverrideSrcByRaw((prev) => ({...prev, [rawImageUrl]: proxyUrl}));
      return;
    }
    onMarkUrlFailed(rawImageUrl);
  };

  const displayTitle = activeSlide?.title || fallbackTitle;
  const displayValidLabel =
    shopEndedLabel && !activeSlide?.expiresOn
      ? shopEndedLabel
      : activeSlide?.validLabel || fallbackValidLabel;
  const targetUrl = url;

  return (
    <article
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setPaused(false);
        }
      }}
      onTouchStart={() => setPaused(true)}
      aria-label={`${store} store flyer${hasMultiple ? ` (${safeIndex + 1} of ${total})` : ''}`}
      data-flyer-store={store.toLowerCase()}
      data-flyer-count={total}
      data-flyer-index={safeIndex}
      className="group snap-start shrink-0 w-[85%] md:w-[205px] lg:w-[220px] rounded-2xl bg-white dark:bg-zinc-900 overflow-hidden shadow-[0_2px_10px_rgba(15,23,42,0.05)] dark:shadow-none transition-transform hover:-translate-y-0.5 flex flex-col justify-between"
    >
      {activeSlide && resolvedSrc && (
        <div className="relative h-40 sm:h-44 w-full bg-white p-1.5">
          <a
            href={targetUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Open ${store} website (${displayTitle})`}
            className="block h-full w-full focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-600 rounded-lg"
          >
            <img
              src={resolvedSrc}
              alt={`${store} ${displayTitle} flyer`}
              width={220}
              height={176}
              loading={cardIndex < 2 ? 'eager' : 'lazy'}
              decoding="async"
              referrerPolicy="no-referrer"
              onError={handleImageError}
              className="h-full w-full object-contain rounded-lg bg-white transition-transform duration-300 group-hover:scale-[1.02]"
            />
          </a>

          {hasMultiple && (
            <>
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-2 right-2 rounded-md bg-zinc-950/90 px-2 py-0.5 text-xs font-semibold leading-none text-white tabular-nums shadow-xs"
              >
                {safeIndex + 1}/{total}
              </span>

              <button
                type="button"
                aria-label={`Previous ${store} flyer`}
                onClick={(e) => {
                  e.stopPropagation();
                  setSlideIndex((prev) => stepFlyerIndex(prev, -1, total));
                }}
                className="hidden md:inline-flex absolute left-0 top-1/2 -translate-y-1/2 h-11 w-11 items-center justify-center rounded-full text-zinc-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-600 md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100 transition-opacity"
              >
                <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-white/95 shadow-sm ring-1 ring-zinc-900/15 hover:bg-white">
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                </span>
              </button>

              <button
                type="button"
                aria-label={`Next ${store} flyer`}
                onClick={(e) => {
                  e.stopPropagation();
                  setSlideIndex((prev) => stepFlyerIndex(prev, 1, total));
                }}
                className="hidden md:inline-flex absolute right-0 top-1/2 -translate-y-1/2 h-11 w-11 items-center justify-center rounded-full text-zinc-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-600 md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100 transition-opacity"
              >
                <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-white/95 shadow-sm ring-1 ring-zinc-900/15 hover:bg-white">
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </span>
              </button>

              <div
                aria-hidden="true"
                className="pointer-events-none absolute bottom-2 left-1/2 -translate-x-1/2 flex items-center gap-1 rounded-full bg-zinc-950/75 px-2 py-1"
              >
                {visibleSlides.map((slide, idx) => {
                  const isActive = idx === safeIndex;
                  return (
                    <span
                      key={`${slide.image}-${idx}`}
                      className={`h-1.5 rounded-full transition-all ${
                        isActive ? 'w-3.5 bg-white' : 'w-1.5 bg-white/60'
                      }`}
                    />
                  );
                })}
              </div>
            </>
          )}
        </div>
      )}

      <div className="p-2.5 sm:p-3 space-y-2">
        <div className="flex items-start gap-2 min-w-0">
          <span
            aria-hidden="true"
            className="mt-0.5 h-8 w-1 shrink-0 rounded-full"
            style={{backgroundColor: color}}
          />
          <div className="min-w-0 flex-1">
            <p className="text-xs sm:text-sm font-bold text-zinc-900 dark:text-zinc-100 truncate">
              {store}
            </p>
            <p
              title={displayTitle}
              className="text-xs font-medium leading-snug text-zinc-700 dark:text-zinc-300 line-clamp-2 md:truncate"
            >
              {displayTitle}
            </p>
            <p className="text-xs text-zinc-600 dark:text-zinc-400 truncate">
              {displayValidLabel}
            </p>
            {limitedBadge && (
              <p className="mt-0.5 text-xs font-semibold text-amber-700 dark:text-amber-400 truncate">
                {limitedBadge}
              </p>
            )}
          </div>
        </div>
        <a
          href={targetUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-orange-600 px-3 py-2 text-xs font-semibold text-white hover:bg-orange-700 transition-colors whitespace-nowrap"
        >
          <span>Browse website</span>
          <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        </a>
      </div>
    </article>
  );
}
