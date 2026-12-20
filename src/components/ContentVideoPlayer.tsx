import {
  AlertCircle,
  Code2,
  Download,
  ExternalLink,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  Shuffle,
  X,
} from 'lucide-react';
import {memo, useCallback, useEffect, useMemo, useRef, useState} from 'react';
import type {ContentSpecialItem} from '../lib/contentPost';
import {
  BASKET_STORY_MIN_ITEMS,
  type BasketStoryContext,
  type BasketStyle,
  buildPriceDropClipHtml,
  CONTENT_VIDEO_SPECS,
  type ContentVideoFormat,
  makeVideoDownloadFilename,
  renderContentVideoFrame,
} from '../lib/contentVideo';
import type {BasketImagesLoadState} from '../lib/basketImages';
import {exportContentVideoMp4} from '../lib/mp4Exporter';

interface ContentVideoPlayerProps {
  selectedItem: ContentSpecialItem | null;
  loadedCanvasImage: HTMLImageElement | null;
  canvasImageStatus: 'idle' | 'loading' | 'loaded' | 'none';
  onSwitchMultiStore: () => void;
  onFormatMetaChange?: (width: number, height: number, durationSec: number) => void;
  videoFormat?: ContentVideoFormat;
  onVideoFormatChange?: (format: ContentVideoFormat) => void;
  basketItems?: ContentSpecialItem[];
  basketImages?: Map<string, HTMLImageElement | null>;
  basketLoadState?: BasketImagesLoadState;
  basketImagesReadyPromise?: Promise<Map<string, HTMLImageElement | null>>;
  onShuffleBasket?: () => void;
  pinnedIds?: string[];
  includeBulkPacks?: boolean;
  onToggleBulkPacks?: () => void;
  onUnpinItem?: (id: string) => void;
  onClearPins?: () => void;
}

export const ContentVideoPlayer = memo(function ContentVideoPlayer({
  selectedItem,
  loadedCanvasImage,
  canvasImageStatus,
  onSwitchMultiStore,
  onFormatMetaChange,
  videoFormat: controlledFormat,
  onVideoFormatChange,
  basketItems,
  basketImages,
  basketLoadState,
  basketImagesReadyPromise,
  onShuffleBasket,
  pinnedIds = [],
  includeBulkPacks = false,
  onToggleBulkPacks,
  onUnpinItem,
  onClearPins,
}: ContentVideoPlayerProps) {
  const [internalVideoFormat, setInternalVideoFormat] =
    useState<ContentVideoFormat>('price-race');
  const videoFormat = controlledFormat ?? internalVideoFormat;
  const setVideoFormat = useCallback(
    (next: ContentVideoFormat) => {
      if (onVideoFormatChange) onVideoFormatChange(next);
      else setInternalVideoFormat(next);
    },
    [onVideoFormatChange]
  );
  const [basketStyle, setBasketStyle] = useState<BasketStyle>('keynote');
  const [videoTimeSec, setVideoTimeSec] = useState<number>(0);
  const [videoPlaying, setVideoPlaying] = useState<boolean>(true);
  const [exportingMp4, setExportingMp4] = useState<boolean>(false);
  const [exportProgress, setExportProgress] = useState<{pct: number; stage: string} | null>(
    null
  );
  const [exportError, setExportError] = useState<string | null>(null);

  const videoCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const exportAbortRef = useRef<AbortController | null>(null);

  const spec = CONTENT_VIDEO_SPECS[videoFormat];
  const basketItemsList = useMemo(() => basketItems ?? [], [basketItems]);
  const basketReady = basketItemsList.length >= BASKET_STORY_MIN_ITEMS;
  const isBasketFormat = videoFormat === 'basket-story';
  const basketLoading = Boolean(isBasketFormat && basketLoadState?.isLoading);
  const basketContext = useMemo<BasketStoryContext | undefined>(
    () =>
      isBasketFormat
        ? {
            items: basketItemsList,
            images: basketImages,
            style: basketStyle,
            readyPromise: basketImagesReadyPromise,
          }
        : undefined,
    [isBasketFormat, basketItemsList, basketImages, basketStyle, basketImagesReadyPromise]
  );
  const canRenderPreview = isBasketFormat ? basketReady : Boolean(selectedItem);

  useEffect(() => {
    onFormatMetaChange?.(spec.width, spec.height, spec.durationSec);
  }, [spec.width, spec.height, spec.durationSec, onFormatMetaChange]);

  // Reset MP4 video preview playback when item or format changes
  useEffect(() => {
    setExportError(null);
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) {
      setVideoTimeSec(Math.max(0, spec.durationSec - 0.05));
      setVideoPlaying(false);
    } else {
      setVideoTimeSec(0);
      setVideoPlaying(true);
    }
  }, [selectedItem?.id, videoFormat, spec.durationSec]);

  // Advance playback clock locally inside this isolated player component
  useEffect(() => {
    if (!videoPlaying || !canRenderPreview) return;
    const duration = spec.durationSec;
    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.1, Math.max(0, (now - lastTs) / 1000));
      lastTs = now;
      let shouldContinue = true;
      setVideoTimeSec((prev) => {
        const next = prev + dt;
        if (next >= duration) {
          shouldContinue = false;
          setVideoPlaying(false);
          return duration;
        }
        return next;
      });
      if (shouldContinue) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [videoPlaying, canRenderPreview, spec.durationSec]);

  // Render live MP4 preview canvas frame whenever timestamp, format, item, or image updates
  useEffect(() => {
    const targetItem = selectedItem ?? basketItemsList[0];
    if (!targetItem && !isBasketFormat) return;
    const canvas = videoCanvasRef.current;
    if (!canvas) return;
    if (canvas.width !== spec.width) canvas.width = spec.width;
    if (canvas.height !== spec.height) canvas.height = spec.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let active = true;
    const dummyOrItem =
      targetItem ??
      ({
        id: 'empty-basket',
        productName: 'Basket',
        sizeLabel: '',
        category: 'other',
        stores: [],
        cheapestStores: [],
        lowestPrice: 0,
        highestPrice: 0,
        priceDiff: 0,
        hasSingleWinner: false,
        isStaple: false,
        isBraai: false,
        isAlcohol: false,
        isWeekendSpecial: false,
        validUntilLabel: '',
        imageCandidates: [],
      } as ContentSpecialItem);

    renderContentVideoFrame(
      ctx,
      videoFormat,
      dummyOrItem,
      videoTimeSec,
      loadedCanvasImage,
      basketContext
    );

    if (typeof document !== 'undefined' && document.fonts?.ready) {
      void document.fonts.ready.then(() => {
        if (!active || !videoCanvasRef.current) return;
        const readyCtx = videoCanvasRef.current.getContext('2d');
        if (!readyCtx) return;
        renderContentVideoFrame(
          readyCtx,
          videoFormat,
          dummyOrItem,
          videoTimeSec,
          loadedCanvasImage,
          basketContext
        );
      });
    }

    return () => {
      active = false;
    };
  }, [
    videoFormat,
    spec.width,
    spec.height,
    selectedItem,
    basketItemsList,
    isBasketFormat,
    videoTimeSec,
    loadedCanvasImage,
    basketContext,
  ]);

  const handleReplayVideo = useCallback(() => {
    setVideoTimeSec(0);
    setVideoPlaying(true);
  }, []);

  const handleTogglePlayVideo = useCallback(() => {
    if (videoTimeSec >= spec.durationSec - 0.02) {
      setVideoTimeSec(0);
      setVideoPlaying(true);
      return;
    }
    setVideoPlaying((prev) => !prev);
  }, [spec.durationSec, videoTimeSec]);

  const handleCancelMp4Export = useCallback(() => {
    exportAbortRef.current?.abort();
    exportAbortRef.current = null;
  }, []);

  const handleDownloadMp4 = useCallback(async () => {
    const targetItem = selectedItem ?? basketItemsList[0];
    if (!targetItem || !canRenderPreview || exportingMp4 || basketLoading) return;
    const controller = new AbortController();
    exportAbortRef.current = controller;
    setExportingMp4(true);
    setExportError(null);
    setExportProgress({pct: 2, stage: 'Preparing frames…'});

    try {
      const blob = await exportContentVideoMp4({
        format: videoFormat,
        item: targetItem,
        productImage: loadedCanvasImage,
        basket: basketContext,
        signal: controller.signal,
        onProgress: (pct, stage) => {
          setExportProgress({pct, stage});
        },
      });

      const filename = makeVideoDownloadFilename(
        isBasketFormat ? `basket-${basketStyle}` : targetItem.productName,
        videoFormat
      );
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
    } catch (err) {
      if ((err as {name?: string})?.name !== 'AbortError') {
        setExportError(
          err instanceof Error && err.message.trim()
            ? err.message.trim()
            : 'Could not export MP4 video right now. Please try again.'
        );
      }
    } finally {
      if (exportAbortRef.current === controller) {
        exportAbortRef.current = null;
      }
      setExportingMp4(false);
      setExportProgress(null);
    }
  }, [
    selectedItem,
    basketItemsList,
    canRenderPreview,
    exportingMp4,
    basketLoading,
    videoFormat,
    loadedCanvasImage,
    basketContext,
    isBasketFormat,
    basketStyle,
  ]);

  useEffect(() => {
    return () => {
      exportAbortRef.current?.abort();
    };
  }, []);

  const handleDownloadHtmlClip = useCallback(() => {
    if (!selectedItem) return;
    const html = buildPriceDropClipHtml(
      selectedItem,
      loadedCanvasImage?.src || undefined
    );
    const slug =
      selectedItem.productName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 38) || 'weekly-special';
    const blob = new Blob([html], {type: 'text/html;charset=utf-8'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `grocery-buddy-${slug}-price-drop-1080x1350.html`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  }, [selectedItem, loadedCanvasImage]);

  return (
    <>
      {/* MP4 Animation Format Switcher (6 templates tailored per social platform) */}
      <div
        role="group"
        aria-label="Animated MP4 format"
        className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-3"
      >
        {(
          [
            'price-race',
            'braai-till-check',
            'price-drop',
            'keynote-reveal',
            'bento-grid',
            'spotlight-split',
            'basket-story',
          ] as const
        ).map((vFmt) => {
          const itemSpec = CONTENT_VIDEO_SPECS[vFmt];
          const active = videoFormat === vFmt;
          const basketDisabled = vFmt === 'basket-story' && !basketReady;
          const testId =
            vFmt === 'price-race'
              ? 'video-format-price-race'
              : vFmt === 'price-drop'
                ? 'video-format-price-drop'
                : vFmt === 'braai-till-check'
                  ? 'video-format-braai-till'
                  : `video-format-${vFmt}`;
          return (
            <button
              key={vFmt}
              type="button"
              data-testid={testId}
              aria-pressed={active}
              disabled={exportingMp4 || basketDisabled}
              onClick={() => setVideoFormat(vFmt)}
              className={`min-h-[48px] rounded-xl border-2 px-3 py-2 text-left transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
                active
                  ? 'border-[var(--gb-slip-ink)] bg-[var(--gb-slip-ink)] text-[var(--gb-slip-yellow)]'
                  : 'border-zinc-300 bg-zinc-50 text-[var(--gb-slip-ink)] hover:border-[var(--gb-slip-ink)]'
              }`}
            >
              <div className="text-xs font-extrabold leading-tight">
                {itemSpec.title}
              </div>
              <div
                className={`mt-0.5 font-mono text-xs font-semibold ${
                  active ? 'text-[var(--gb-slip-yellow)]/85' : 'text-zinc-500'
                }`}
              >
                {itemSpec.subtitle}
              </div>
            </button>
          );
        })}
      </div>

      {isBasketFormat && (
        <div
          data-testid="basket-story-panel"
          className="mt-2.5 rounded-xl border border-zinc-300 bg-[var(--gb-slip-paper)] p-3 space-y-2.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs font-extrabold uppercase tracking-wider text-[var(--gb-slip-ink)]">
                  Basket ({basketItemsList.length} {basketItemsList.length === 1 ? 'product' : 'products'})
                </span>
                <span
                  data-testid="basket-pin-count"
                  className="rounded border border-[var(--gb-slip-ink)]/25 bg-white px-1.5 py-0.5 font-mono text-xs font-bold text-[var(--gb-slip-ink)]"
                >
                  In basket {pinnedIds.length}/5
                </span>
              </div>
              {basketLoading && basketLoadState && (
                <p
                  data-testid="basket-loading-photos"
                  aria-live="polite"
                  className="mt-0.5 flex items-center gap-1.5 font-mono text-xs font-semibold text-zinc-600"
                >
                  <Loader2 className="h-3 w-3 animate-spin shrink-0" aria-hidden="true" />
                  <span>
                    Loading photos {basketLoadState.loadedCount}/{basketLoadState.totalCount}
                  </span>
                </p>
              )}
            </div>
            <div className="flex items-center gap-2">
              {pinnedIds.length > 0 && onClearPins && (
                <button
                  type="button"
                  data-testid="basket-clear-pins-btn"
                  disabled={exportingMp4}
                  onClick={onClearPins}
                  className="min-h-[44px] px-2 text-xs font-bold text-zinc-700 underline hover:text-[var(--gb-slip-ink)] disabled:opacity-50 cursor-pointer"
                >
                  Clear picks
                </button>
              )}
              {onShuffleBasket && (
                <button
                  type="button"
                  data-testid="basket-shuffle-btn"
                  disabled={exportingMp4 || basketItemsList.length === 0}
                  onClick={onShuffleBasket}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border-2 border-[var(--gb-slip-ink)] bg-white px-3 text-xs font-extrabold text-[var(--gb-slip-ink)] hover:bg-[var(--gb-slip-yellow)] disabled:opacity-50 transition-colors cursor-pointer"
                >
                  <Shuffle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Shuffle other slots</span>
                </button>
              )}
            </div>
          </div>

          {onToggleBulkPacks && (
            <label className="flex min-h-[44px] cursor-pointer items-center gap-2 rounded-lg border border-zinc-200 bg-white px-2.5 text-xs font-bold text-[var(--gb-slip-ink)]">
              <input
                type="checkbox"
                data-testid="basket-include-bulk-toggle"
                checked={includeBulkPacks}
                disabled={exportingMp4}
                onChange={onToggleBulkPacks}
                className="h-4 w-4 accent-[var(--gb-slip-ink)] cursor-pointer"
              />
              <span>Include bulk packs</span>
            </label>
          )}

          <div
            role="group"
            aria-label="Basket Story visual style"
            className="grid grid-cols-2 gap-2"
          >
            {(
              [
                {id: 'keynote', label: 'Keynote'},
                {id: 'material', label: 'Material'},
                {id: 'wrapped', label: 'Wrapped'},
                {id: 'receipt', label: 'Receipt'},
              ] as const
            ).map((opt) => {
              const active = basketStyle === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  data-testid={`basket-style-${opt.id}`}
                  aria-pressed={active}
                  disabled={exportingMp4}
                  onClick={() => setBasketStyle(opt.id)}
                  className={`min-h-[44px] rounded-lg border-2 px-2.5 text-xs font-extrabold transition-colors cursor-pointer disabled:opacity-50 ${
                    active
                      ? 'border-[var(--gb-slip-ink)] bg-[var(--gb-slip-yellow)] text-[var(--gb-slip-ink)]'
                      : 'border-zinc-300 bg-white text-[var(--gb-slip-ink)] hover:border-[var(--gb-slip-ink)]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
          {!basketReady ? (
            <p className="text-xs font-bold text-amber-900">
              Needs at least 3 products in the current filter.
            </p>
          ) : (
            <ol className="space-y-1 text-xs font-semibold text-[var(--gb-slip-ink)]">
              {basketItemsList.map((bItem, idx) => {
                const isPinned = pinnedIds.includes(bItem.id);
                return (
                  <li
                    key={bItem.id}
                    data-testid="basket-preview-item"
                    data-item-id={bItem.id}
                    data-pinned={isPinned ? 'true' : 'false'}
                    className="flex min-h-[36px] items-center justify-between gap-2 rounded-lg bg-white/70 px-2 py-0.5"
                  >
                    <span className="min-w-0 flex-1 truncate">
                      <span className="font-mono text-zinc-500 mr-1.5">{idx + 1}.</span>
                      {bItem.productName}
                      {isPinned && (
                        <span className="ml-1.5 rounded bg-[var(--gb-slip-yellow)] px-1.5 py-0.5 font-mono text-xs font-extrabold uppercase text-[var(--gb-slip-ink)]">
                          Pinned
                        </span>
                      )}
                    </span>
                    {isPinned && onUnpinItem && (
                      <button
                        type="button"
                        data-testid={`basket-unpin-${bItem.id}`}
                        aria-label={`Unpin ${bItem.productName}`}
                        disabled={exportingMp4}
                        onClick={() => onUnpinItem(bItem.id)}
                        className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md border border-zinc-300 bg-white text-zinc-700 hover:border-[var(--gb-slip-ink)] hover:text-[var(--gb-slip-ink)] cursor-pointer disabled:opacity-50"
                      >
                        <X className="h-4 w-4" aria-hidden="true" />
                      </button>
                    )}
                  </li>
                );
              })}
            </ol>
          )}
        </div>
      )}

      {/* Live Canvas Video Player */}
      <div className="mt-3 rounded-2xl border border-zinc-800 bg-[var(--gb-video-bg)] p-3">
        {!canRenderPreview && !isBasketFormat ? (
          <div
            data-testid="video-empty-state"
            className="flex min-h-[300px] flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-white/20 bg-white/5 px-6 text-center"
          >
            <p className="text-sm font-extrabold text-[var(--gb-slip-yellow)]">
              Pick a special on the left
            </p>
            <p className="text-xs text-zinc-300">
              Select any product card or tap Top pick to preview and download.
            </p>
          </div>
        ) : (
          <div className="flex justify-center">
            <canvas
              ref={videoCanvasRef}
              data-testid="content-video-canvas"
              data-video-format={videoFormat}
              data-basket-style={isBasketFormat ? basketStyle : undefined}
              data-time={videoTimeSec.toFixed(2)}
              data-item-id={selectedItem?.id || ''}
              data-has-image={canvasImageStatus}
              aria-label={
                isBasketFormat
                  ? `${spec.title} ${spec.durationSec}-second MP4 preview (${basketItemsList.length} products)`
                  : selectedItem
                    ? `${spec.title} ${spec.durationSec}-second MP4 preview for ${selectedItem.productName}`
                    : 'Animated MP4 preview'
              }
              className="block max-w-full w-auto max-h-[480px] h-auto rounded-xl shadow-lg"
            />
          </div>
        )}

        {/* Playback Controls + Timeline Scrubber + Replay */}
        <div className="mt-3 flex items-center gap-2 border-t border-white/10 pt-2.5">
          <button
            type="button"
            data-testid="video-play-toggle-btn"
            aria-label={videoPlaying ? 'Pause preview' : 'Play preview'}
            disabled={!canRenderPreview}
            onClick={handleTogglePlayVideo}
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-white/20 bg-white/10 text-white hover:bg-[var(--gb-slip-yellow)] hover:text-[var(--gb-slip-ink)] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            {videoPlaying ? (
              <Pause className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Play className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>

          <input
            type="range"
            data-testid="video-scrubber"
            aria-label="Seek video preview timeline"
            disabled={!canRenderPreview}
            min={0}
            max={spec.durationSec}
            step={0.05}
            value={Math.min(spec.durationSec, videoTimeSec)}
            onChange={(e) => {
              setVideoPlaying(false);
              setVideoTimeSec(Number(e.target.value));
            }}
            className="h-1.5 min-w-0 flex-1 accent-[var(--gb-slip-yellow)] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
          />

          <span className="shrink-0 font-mono text-xs font-bold text-zinc-300 tabular-nums">
            {videoTimeSec.toFixed(1)}s / {spec.durationSec.toFixed(1)}s
          </span>

          <button
            type="button"
            data-testid="video-replay-btn"
            disabled={!canRenderPreview}
            onClick={handleReplayVideo}
            className="inline-flex h-11 shrink-0 items-center gap-1 rounded-lg border border-[var(--gb-slip-yellow)]/40 bg-[var(--gb-slip-yellow)] px-3 text-xs font-extrabold text-[var(--gb-slip-ink)] hover:bg-[var(--gb-slip-yellow-hover)] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Replay</span>
          </button>
        </div>
      </div>

      {selectedItem && selectedItem.stores.length === 1 && (
        <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-950">
          <span>
            1-shop spotlight. Switch to multi-store items for a multi-shop race.
          </span>
          <button
            type="button"
            onClick={onSwitchMultiStore}
            className="min-h-[44px] shrink-0 px-2 font-bold underline cursor-pointer"
          >
            2+ stores
          </button>
        </div>
      )}

      {exportError && (
        <div
          role="alert"
          className="mt-3 flex items-start gap-2 rounded-xl border border-red-300 bg-red-50 p-2.5 text-xs text-red-900"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" aria-hidden="true" />
          <span>{exportError}</span>
        </div>
      )}

      <div className="mt-3 flex gap-2">
        <button
          type="button"
          data-testid="download-mp4-btn"
          disabled={!canRenderPreview || exportingMp4 || basketLoading}
          onClick={() => void handleDownloadMp4()}
          className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl border-2 border-[var(--gb-slip-ink)] bg-[var(--gb-slip-yellow)] px-4 text-sm font-extrabold text-[var(--gb-slip-ink)] hover:bg-[var(--gb-slip-yellow-hover)] active:scale-[0.99] disabled:opacity-70 disabled:cursor-not-allowed transition-all cursor-pointer"
        >
          {exportingMp4 ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />
              <span>
                {exportProgress
                  ? `${exportProgress.stage} ${exportProgress.pct}%`
                  : 'Exporting MP4…'}
              </span>
            </>
          ) : basketLoading && basketLoadState ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />
              <span>
                Loading photos {basketLoadState.loadedCount}/{basketLoadState.totalCount}
              </span>
            </>
          ) : (
            <>
              <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                Download MP4 ({spec.width}×{spec.height})
              </span>
            </>
          )}
        </button>

        {exportingMp4 && (
          <button
            type="button"
            data-testid="cancel-mp4-btn"
            onClick={handleCancelMp4Export}
            className="inline-flex min-h-[48px] items-center justify-center rounded-xl border-2 border-[var(--gb-slip-ink)] bg-white px-3 text-xs font-extrabold text-[var(--gb-slip-ink)] hover:bg-zinc-100 cursor-pointer"
          >
            Cancel
          </button>
        )}
      </div>

      {exportingMp4 && exportProgress && (
        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-zinc-200">
          <div
            className="h-full bg-[var(--gb-slip-ink)] transition-all duration-150"
            style={{width: `${exportProgress.pct}%`}}
          />
        </div>
      )}

      {videoFormat === 'price-drop' && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="download-price-drop-html-btn"
            disabled={!selectedItem}
            onClick={handleDownloadHtmlClip}
            className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl border-2 border-[var(--gb-slip-ink)] bg-white px-3 text-xs font-extrabold text-[var(--gb-slip-ink)] hover:bg-zinc-100 disabled:opacity-60 cursor-pointer"
          >
            <Code2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Download HTML Clip (1-file)</span>
          </button>
          <a
            href="/price-drop-clip.html"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-zinc-300 bg-zinc-50 px-3 text-xs font-bold text-zinc-800 hover:border-[var(--gb-slip-ink)]"
          >
            <span>Open standalone clip</span>
            <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          </a>
        </div>
      )}

      <p className="mt-2 font-mono text-xs text-zinc-500">
        True H.264 MP4 (.mp4) · {spec.durationSec.toFixed(1)}s · {spec.fps}fps · {spec.width}×{spec.height}
      </p>
    </>
  );
});
