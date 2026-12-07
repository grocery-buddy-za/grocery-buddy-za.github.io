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

  // Preload the upcoming (and previous) flyer cover so slide transitions are instant
  useEffect(() => {
    if (!hasMultiple || typeof window === 'undefined') return;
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
      className="group snap-start shrink-0 w-[47%] min-w-[160px] sm:w-[205px] lg:w-[220px] rounded-2xl bg-white dark:bg-zinc-900 overflow-hidden shadow-[0_2px_10px_rgba(15,23,42,0.05)] dark:shadow-none transition-transform hover:-translate-y-0.5 flex flex-col justify-between"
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
              loading="eager"
              decoding="async"
              onError={handleImageError}
              className="h-full w-full object-contain rounded-lg bg-white transition-transform duration-300 group-hover:scale-[1.02]"
            />
          </a>

          {hasMultiple && (
            <>
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-2 right-2 rounded-md bg-zinc-900/75 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-white tabular-nums"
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
                className="absolute left-1.5 top-1/2 -translate-y-1/2 inline-flex h-7 w-7 items-center justify-center rounded-full bg-white/92 text-zinc-800 shadow-sm ring-1 ring-zinc-900/12 hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-600 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100 transition-opacity"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </button>

              <button
                type="button"
                aria-label={`Next ${store} flyer`}
                onClick={(e) => {
                  e.stopPropagation();
                  setSlideIndex((prev) => stepFlyerIndex(prev, 1, total));
                }}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 inline-flex h-7 w-7 items-center justify-center rounded-full bg-white/92 text-zinc-800 shadow-sm ring-1 ring-zinc-900/12 hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-600 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100 transition-opacity"
              >
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>

              <div
                role="group"
                aria-label={`${store} flyer pages`}
                className="absolute bottom-2 left-1/2 -translate-x-1/2 flex items-center gap-1 rounded-full bg-zinc-900/60 px-1.5 py-1 backdrop-blur-[2px]"
              >
                {visibleSlides.map((slide, idx) => {
                  const isActive = idx === safeIndex;
                  return (
                    <button
                      key={`${slide.image}-${idx}`}
                      type="button"
                      aria-label={`Show ${store} flyer ${idx + 1} of ${total}: ${slide.title}`}
                      aria-pressed={isActive}
                      onClick={(e) => {
                        e.stopPropagation();
                        setSlideIndex(idx);
                      }}
                      className={`h-1.5 rounded-full transition-all focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white ${
                        isActive
                          ? 'w-3.5 bg-white'
                          : 'w-1.5 bg-white/55 hover:bg-white/85'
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
              className="text-[11px] font-medium text-zinc-700 dark:text-zinc-300 truncate"
            >
              {displayTitle}
            </p>
            <p className="text-[10.5px] text-zinc-500 dark:text-zinc-400 truncate">
              {displayValidLabel}
            </p>
            {limitedBadge && (
              <p className="mt-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-400 truncate">
                {limitedBadge}
              </p>
            )}
          </div>
        </div>
        <a
          href={targetUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="flex min-h-[36px] items-center justify-center gap-1 rounded-xl bg-orange-600 px-2.5 py-1.5 text-[11px] sm:text-xs font-semibold text-white hover:bg-orange-700 transition-colors whitespace-nowrap"
        >
          <span>Browse website</span>
          <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
        </a>
      </div>
    </article>
  );
}
