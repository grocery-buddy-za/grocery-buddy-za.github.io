import {
  Check,
  Copy,
  Download,
  Film,
  Loader2,
  Play,
  Share2,
  Shuffle,
  Sparkles,
  VolumeX,
  X,
} from 'lucide-react';
import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {getJhbTodayIso} from '../../lib/format';
import {buildCanvasImageAttemptUrls} from '../../lib/contentPost';
import {
  canvasToPngBlob,
  renderDailyPackCanvas,
  shareOrDownloadPng,
  triggerBlobDownload,
  type RenderDailyPackImages,
} from '../../lib/dailyContentCanvas';
import {
  DAILY_PACK_FORMATS,
  type DailyPackCardData,
  type DailyPackFormat,
  type DailyPackLayoutVariant,
  type DailyPackPlatform,
  type DailyPackSlotId,
  type DailyPackThemeId,
  buildDailyContentPack,
  getExplicitProductPhotoUrl,
  getThemeById,
  isDailyPackVideoSlot,
  nextLayoutVariant,
  nextThemeId,
  readRecentPackProductIds,
  recordPackProductIds,
} from '../../lib/dailyContentPack';
import {
  DAILY_VIDEO_FPS,
  DAILY_VIDEO_HEIGHT,
  DAILY_VIDEO_WIDTH,
  computeDailyVideoTimeline,
  getCardPairs,
  renderDailyPackVideoFrame,
  shareOrDownloadMp4,
  type DailyVideoImages,
} from '../../lib/dailyPackVideo';
import {exportCustomFramesMp4} from '../../lib/mp4Exporter';
import {getImage as getOnlineImage} from '../../lib/onlineImageIndex';
import {findProductImageUrls, getCanvasProxyImageUrl} from '../../lib/productImages';
import type {CatalogueMeta, IndexedProduct} from '../../types/grocery';
import {DailyPackVideoModal} from './DailyPackVideoModal';

const PACK_PLATFORMS: Array<{key: DailyPackPlatform; label: string}> = [
  {key: 'tiktok', label: 'TikTok'},
  {key: 'facebook', label: 'Facebook'},
  {key: 'instagram', label: 'Instagram'},
  {key: 'whatsapp', label: 'WhatsApp'},
];

const GOOGLE_FONTS_LINK_ID = 'gb-daily-pack-fonts';
const GOOGLE_FONTS_HREF =
  'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Space+Grotesk:wght@600;700&display=swap';

interface DailyPackSectionProps {
  catalogue: IndexedProduct[];
  catalogueMeta: CatalogueMeta | null;
  onCopyText: (text: string) => Promise<boolean>;
  loadImage: (src: string, crossOrigin?: 'anonymous') => Promise<HTMLImageElement | null>;
}

function getCandidateUrlsForProduct(product: IndexedProduct): string[] {
  const urls: string[] = [];
  const explicit = getExplicitProductPhotoUrl(product);
  if (explicit) urls.push(explicit);
  const online = getOnlineImage(product);
  if (online && !urls.includes(online)) urls.push(online);
  const manifestUrls = findProductImageUrls([
    {name: product.name, store: product.store, explicitImages: explicit ? [explicit] : []},
  ]);
  for (const u of manifestUrls) {
    if (u && !urls.includes(u)) urls.push(u);
  }
  return urls;
}

function hasAnyKnownPhoto(product: IndexedProduct): boolean {
  if (getExplicitProductPhotoUrl(product)) return true;
  if (getOnlineImage(product)) return true;
  return findProductImageUrls([{name: product.name, store: product.store, explicitImages: []}]).length > 0;
}

async function resolveCanvasImageForProduct(
  product: IndexedProduct | undefined,
  loadImage: (src: string, crossOrigin?: 'anonymous') => Promise<HTMLImageElement | null>
): Promise<HTMLImageElement | null> {
  if (!product) return null;
  const rawUrls = getCandidateUrlsForProduct(product);
  if (rawUrls.length === 0) return null;
  const originHost = typeof window !== 'undefined' ? window.location.hostname : undefined;
  const attempts = buildCanvasImageAttemptUrls(rawUrls, getCanvasProxyImageUrl, originHost);
  for (const attempt of attempts) {
    const img = await loadImage(attempt.src, attempt.crossOrigin);
    if (img) return img;
  }
  return null;
}

async function resolveDailyVideoImages(
  card: DailyPackCardData,
  loadImage: (src: string, crossOrigin?: 'anonymous') => Promise<HTMLImageElement | null>
): Promise<DailyVideoImages> {
  if (card.status !== 'ready') return {};
  if (card.slotId === 'price_gap') {
    const pairs = getCardPairs(card);
    const pairImgs = await Promise.all(
      pairs.map(async (pair) => {
        const [cheaper, dearer] = await Promise.all([
          resolveCanvasImageForProduct(pair.cheaper, loadImage),
          resolveCanvasImageForProduct(pair.dearer, loadImage),
        ]);
        return {cheaper, dearer};
      })
    );
    return {pairs: pairImgs, primary: pairImgs[0]?.cheaper ?? null};
  }
  if (card.slotId === 'family_basket' && card.basketItems) {
    const imgs = await Promise.all(
      card.basketItems.slice(0, 4).map((item) => resolveCanvasImageForProduct(item.product, loadImage))
    );
    return {basket: imgs, primary: imgs[0] ?? null};
  }
  if (card.slotId === 'deadline' && card.deadlineItems) {
    const imgs = await Promise.all(
      card.deadlineItems.slice(0, 4).map((item) => resolveCanvasImageForProduct(item.product, loadImage))
    );
    return {deadline: imgs, primary: imgs[0] ?? null};
  }
  return {primary: await resolveCanvasImageForProduct(card.primaryProduct, loadImage)};
}

function makeCardCacheKey(card: DailyPackCardData): string {
  return `${card.slotId}:${card.themeId}:${card.layoutVariant}:${card.productIds.join(',')}`;
}

function DailyPackCardView({
  card,
  format,
  todayIso,
  fontsReady,
  loadImage,
  onCopyText,
  onShuffle,
  onRegisterExporter,
}: {
  card: DailyPackCardData;
  format: DailyPackFormat;
  todayIso: string;
  fontsReady: boolean;
  loadImage: (src: string, crossOrigin?: 'anonymous') => Promise<HTMLImageElement | null>;
  onCopyText: (text: string) => Promise<boolean>;
  onShuffle: () => void;
  onRegisterExporter: (
    slotId: DailyPackSlotId,
    exporter: (() => Promise<void>) | null
  ) => void;
}) {
  const isVideo = isDailyPackVideoSlot(card.slotId);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoImagesRef = useRef<DailyVideoImages>({});
  const cachedMp4Ref = useRef<{key: string; blob: Blob} | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const [videoImages, setVideoImages] = useState<DailyVideoImages>({});
  const [platform, setPlatform] = useState<DailyPackPlatform>(
    isVideo || format === 'tiktok' ? 'tiktok' : 'instagram'
  );
  const [copied, setCopied] = useState(false);
  const [rendering, setRendering] = useState(false);
  const [busyAction, setBusyAction] = useState<'download' | 'share' | null>(null);
  const [progress, setProgress] = useState<{pct: number; stage: string} | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);

  const timeline = useMemo(
    () => (isVideo ? computeDailyVideoTimeline(card) : null),
    [card, isVideo]
  );

  useEffect(() => {
    if (isVideo) {
      setPlatform('tiktok');
    } else {
      setPlatform(format === 'tiktok' ? 'tiktok' : 'instagram');
    }
  }, [format, isVideo]);

  useEffect(() => {
    setExportError(null);
    return () => {
      abortRef.current?.abort();
    };
  }, [card.slotId, card.themeId, card.layoutVariant, card.productIds]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let cancelled = false;
    setRendering(true);

    const draw = async () => {
      if (isVideo) {
        const imgs = await resolveDailyVideoImages(card, loadImage);
        if (cancelled || !canvasRef.current) return;
        videoImagesRef.current = imgs;
        setVideoImages(imgs);
        canvasRef.current.width = DAILY_VIDEO_WIDTH;
        canvasRef.current.height = DAILY_VIDEO_HEIGHT;
        const ctx = canvasRef.current.getContext('2d');
        if (ctx) {
          // Render crisp poster frame at start of hook (product already on screen)
          renderDailyPackVideoFrame(ctx, card, 0.25, imgs, timeline ?? undefined);
        }
        setRendering(false);
        return;
      }

      const images: RenderDailyPackImages = {};
      if (card.status === 'ready') {
        images.primary = await resolveCanvasImageForProduct(card.primaryProduct, loadImage);
      }
      if (cancelled || !canvasRef.current) return;
      renderDailyPackCanvas(canvasRef.current, card, format, images);
      setRendering(false);
    };

    void draw();
    return () => {
      cancelled = true;
    };
  }, [card, format, fontsReady, isVideo, loadImage, timeline]);

  const theme = getThemeById(card.themeId);
  const activeCaption = card.captions[platform];
  const pngFilename = `gb-pack-${todayIso}-${card.slotId}-${DAILY_PACK_FORMATS[format].width}x${DAILY_PACK_FORMATS[format].height}.png`;
  const mp4Filename = `gb-reel-${todayIso}-${card.slotId}-1080x1920.mp4`;

  const ensureMp4Blob = useCallback(async (): Promise<Blob | null> => {
    const key = makeCardCacheKey(card);
    if (cachedMp4Ref.current?.key === key) {
      return cachedMp4Ref.current.blob;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setExportError(null);
    setProgress({pct: 2, stage: 'Preparing video…'});

    try {
      const imgs =
        Object.keys(videoImagesRef.current).length > 0
          ? videoImagesRef.current
          : await resolveDailyVideoImages(card, loadImage);
      videoImagesRef.current = imgs;

      const tl = computeDailyVideoTimeline(card);
      const blob = await exportCustomFramesMp4({
        width: DAILY_VIDEO_WIDTH,
        height: DAILY_VIDEO_HEIGHT,
        fps: DAILY_VIDEO_FPS,
        durationSec: tl.totalDurationSec,
        signal: controller.signal,
        onProgress: (pct, stage) => setProgress({pct, stage}),
        renderFrame: (ctx, tSec) => {
          renderDailyPackVideoFrame(ctx, card, tSec, imgs, tl);
        },
      });
      cachedMp4Ref.current = {key, blob};
      return blob;
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        return null;
      }
      setExportError(err instanceof Error ? err.message : 'Could not export MP4 right now.');
      return null;
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      setProgress(null);
    }
  }, [card, loadImage]);

  const handleDownload = useCallback(async () => {
    if (card.status !== 'ready') return;
    setBusyAction('download');
    try {
      if (isVideo) {
        const blob = await ensureMp4Blob();
        if (blob) triggerBlobDownload(blob, mp4Filename);
      } else if (canvasRef.current) {
        const blob = await canvasToPngBlob(canvasRef.current);
        if (blob) triggerBlobDownload(blob, pngFilename);
      }
    } finally {
      setBusyAction(null);
    }
  }, [card.status, ensureMp4Blob, isVideo, mp4Filename, pngFilename]);

  const handleShare = useCallback(async () => {
    if (card.status !== 'ready') return;
    setBusyAction('share');
    try {
      if (isVideo) {
        const blob = await ensureMp4Blob();
        if (blob) {
          await shareOrDownloadMp4(blob, mp4Filename, `${card.time} ${card.title}`, activeCaption);
        }
      } else if (canvasRef.current) {
        const blob = await canvasToPngBlob(canvasRef.current);
        if (blob) {
          await shareOrDownloadPng(blob, pngFilename, `${card.time} ${card.title}`, activeCaption);
        }
      }
    } finally {
      setBusyAction(null);
    }
  }, [activeCaption, card.status, card.time, card.title, ensureMp4Blob, isVideo, mp4Filename, pngFilename]);

  useEffect(() => {
    if (card.status !== 'ready') {
      onRegisterExporter(card.slotId, null);
      return;
    }
    onRegisterExporter(card.slotId, handleDownload);
    return () => onRegisterExporter(card.slotId, null);
  }, [card.slotId, card.status, handleDownload, onRegisterExporter]);

  const handleCopyCaption = async () => {
    const ok = await onCopyText(activeCaption);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <article
      data-testid={`daily-pack-card-${card.slotId}`}
      className="flex flex-col rounded-2xl border-2 border-[var(--gb-slip-ink)] bg-white p-3 sm:p-3.5 shadow-[4px_4px_0_0_var(--gb-slip-ink)] space-y-3 min-w-0"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="rounded-md bg-[var(--gb-slip-ink)] px-2 py-0.5 font-mono text-xs font-bold text-[var(--gb-slip-yellow)] tabular-nums">
              {card.time}
            </span>
            <h3 className="truncate text-sm font-extrabold text-[var(--gb-slip-ink)]">
              {card.title}
            </h3>
          </div>
          <p className="mt-0.5 flex items-center gap-1.5 truncate text-xs text-zinc-500">
            {isVideo ? (
              <>
                <Film className="h-3.5 w-3.5 shrink-0 text-[var(--gb-slip-ink)]" aria-hidden="true" />
                <span className="font-semibold text-[var(--gb-slip-ink)]">
                  Video · {timeline?.totalDurationSec.toFixed(1)}s
                </span>
                <span>· {theme.label}</span>
              </>
            ) : (
              <span>
                Picture · {theme.label} · {card.layoutVariant === 'hero_center' ? 'Hero' : 'Editorial'}
              </span>
            )}
          </p>
        </div>

        <button
          type="button"
          onClick={onShuffle}
          data-testid={`daily-pack-shuffle-${card.slotId}`}
          aria-label={`Shuffle ${card.title}`}
          className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl border border-zinc-300 bg-[var(--gb-slip-paper)] px-2.5 text-xs font-bold text-[var(--gb-slip-ink)] hover:bg-zinc-100 cursor-pointer"
        >
          <Shuffle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Shuffle</span>
        </button>
      </div>

      {/* Live canvas preview */}
      <div className="relative overflow-hidden rounded-xl border border-zinc-200 bg-zinc-100">
        <canvas
          ref={canvasRef}
          className={`block w-full h-auto ${isVideo || format === 'tiktok' ? 'aspect-[9/16]' : 'aspect-[4/5]'}`}
        />
        {isVideo && card.status === 'ready' && !rendering && (
          <button
            type="button"
            onClick={() => setPreviewOpen(true)}
            aria-label={`Play preview of ${card.title}`}
            className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-2 bg-gradient-to-t from-black/80 via-black/45 to-transparent px-3 pb-3 pt-10 text-white hover:from-black/90 transition-colors cursor-pointer"
          >
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--gb-slip-yellow)] px-2.5 py-1.5 text-xs font-extrabold text-[var(--gb-slip-ink)] shadow">
              <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
              <span>Play preview</span>
            </span>
            <span className="inline-flex items-center gap-1 rounded-md bg-black/75 px-2 py-1 text-xs font-bold text-white">
              <VolumeX className="h-3 w-3" aria-hidden="true" />
              <span>Silent · 1080×1920</span>
            </span>
          </button>
        )}
        {rendering && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/25">
            <Loader2 className="h-6 w-6 animate-spin text-white" aria-hidden="true" />
          </div>
        )}
      </div>

      {card.status === 'empty' ? (
        <p className="rounded-xl border border-dashed border-zinc-300 bg-zinc-50 px-3 py-2 text-xs text-zinc-600">
          {card.emptyReason || 'No verified catalogue data for this slot today.'}
        </p>
      ) : (
        <>
          {/* Platform caption tabs */}
          <div className="space-y-1.5">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1">
              {PACK_PLATFORMS.map((p) => {
                const active = platform === p.key;
                return (
                  <button
                    key={p.key}
                    type="button"
                    onClick={() => setPlatform(p.key)}
                    aria-pressed={active}
                    className={`min-h-[38px] rounded-lg px-1.5 text-xs font-bold transition-colors cursor-pointer truncate ${
                      active
                        ? 'bg-[var(--gb-slip-ink)] text-white'
                        : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200'
                    }`}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>
            <p className="max-h-24 overflow-y-auto whitespace-pre-line rounded-xl border border-zinc-200 bg-[var(--gb-slip-paper)] px-2.5 py-2 text-xs leading-relaxed text-zinc-800">
              {activeCaption}
            </p>
          </div>

          {progress && (
            <div className="space-y-1.5 rounded-xl border border-zinc-200 bg-zinc-50 px-2.5 py-2">
              <div className="flex items-center justify-between gap-2 text-xs font-semibold text-zinc-700">
                <span className="truncate">{progress.stage}</span>
                <span className="shrink-0 tabular-nums">{progress.pct}%</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-zinc-200">
                  <div
                    className="h-full bg-[var(--gb-slip-ink)] transition-all duration-150"
                    style={{width: `${Math.min(100, Math.max(2, progress.pct))}%`}}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => abortRef.current?.abort()}
                  aria-label="Cancel MP4 export"
                  className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-100 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}

          {exportError && (
            <p className="rounded-xl border border-red-200 bg-red-50 px-2.5 py-2 text-xs font-medium text-red-700">
              {exportError}
            </p>
          )}

          {/* Card action buttons */}
          <div className="grid grid-cols-2 gap-1.5">
            {isVideo && (
              <button
                type="button"
                onClick={() => setPreviewOpen(true)}
                data-testid={`daily-pack-preview-${card.slotId}`}
                className="col-span-2 inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border-2 border-[var(--gb-slip-ink)] bg-white px-3 text-xs font-extrabold text-[var(--gb-slip-ink)] hover:bg-zinc-50 cursor-pointer"
              >
                <Play className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Preview video ({timeline?.totalDurationSec.toFixed(1)}s)</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => void handleDownload()}
              disabled={busyAction !== null}
              data-testid={`daily-pack-download-${card.slotId}`}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border-2 border-[var(--gb-slip-ink)] bg-[var(--gb-slip-yellow)] px-2.5 text-xs font-extrabold text-[var(--gb-slip-ink)] hover:opacity-90 disabled:opacity-60 cursor-pointer"
            >
              {busyAction === 'download' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              )}
              <span>{isVideo ? 'Download MP4' : 'Download PNG'}</span>
            </button>

            <button
              type="button"
              onClick={() => void handleShare()}
              disabled={busyAction !== null}
              data-testid={`daily-pack-share-${card.slotId}`}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border-2 border-[var(--gb-slip-ink)] bg-[var(--gb-slip-ink)] px-2.5 text-xs font-extrabold text-white hover:opacity-90 disabled:opacity-60 cursor-pointer"
            >
              {busyAction === 'share' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Share2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              )}
              <span>Share</span>
            </button>

            <button
              type="button"
              onClick={() => void handleCopyCaption()}
              data-testid={`daily-pack-copy-${card.slotId}`}
              className="col-span-2 inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-zinc-300 bg-white px-3 text-xs font-bold text-[var(--gb-slip-ink)] hover:bg-zinc-50 cursor-pointer"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
              ) : (
                <Copy className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              )}
              <span>{copied ? 'Copied caption + hashtags' : 'Copy caption + hashtags'}</span>
            </button>
          </div>
        </>
      )}

      {previewOpen && isVideo && (
        <DailyPackVideoModal
          card={card}
          images={videoImages}
          encodingProgress={progress}
          busyAction={busyAction}
          onClose={() => setPreviewOpen(false)}
          onDownloadMp4={() => void handleDownload()}
          onShareMp4={() => void handleShare()}
        />
      )}
    </article>
  );
}

export function DailyPackSection({
  catalogue,
  catalogueMeta,
  onCopyText,
  loadImage,
}: DailyPackSectionProps) {
  const todayIso = useMemo(() => getJhbTodayIso(), []);
  const [format, setFormat] = useState<DailyPackFormat>('feed');
  const [fontsReady, setFontsReady] = useState(false);
  const [downloadingAll, setDownloadingAll] = useState(false);
  const [packSeed, setPackSeed] = useState(0);
  const [slotSeeds, setSlotSeeds] = useState<Partial<Record<DailyPackSlotId, number>>>({});
  const [themeOverrides, setThemeOverrides] = useState<Partial<Record<DailyPackSlotId, DailyPackThemeId>>>({});
  const [layoutOverrides, setLayoutOverrides] = useState<Partial<Record<DailyPackSlotId, DailyPackLayoutVariant>>>({});
  const exporterMapRef = useRef<Partial<Record<DailyPackSlotId, () => Promise<void>>>>({});

  // Load Space Grotesk & Inter strictly inside Content Studio (no edits to other pages).
  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (!document.getElementById(GOOGLE_FONTS_LINK_ID)) {
      const link = document.createElement('link');
      link.id = GOOGLE_FONTS_LINK_ID;
      link.rel = 'stylesheet';
      link.href = GOOGLE_FONTS_HREF;
      document.head.appendChild(link);
    }
    let cancelled = false;
    if (document.fonts?.ready) {
      void document.fonts.ready.then(() => {
        if (!cancelled) setFontsReady(true);
      });
    } else {
      setFontsReady(true);
    }
    return () => {
      cancelled = true;
    };
  }, []);

  const recentExcludedIds = useMemo(() => readRecentPackProductIds(todayIso), [todayIso]);

  const cards = useMemo(() => {
    const basePack = buildDailyContentPack(catalogue, catalogueMeta, {
      todayIso,
      excludeProductIds: recentExcludedIds,
      hasPhoto: hasAnyKnownPhoto,
      themeOverrides,
      layoutOverrides,
      seed: packSeed,
    });
    return basePack.map((baseCard) => {
      const extraSeed = slotSeeds[baseCard.slotId];
      if (!extraSeed) return baseCard;
      const altPack = buildDailyContentPack(catalogue, catalogueMeta, {
        todayIso,
        excludeProductIds: recentExcludedIds,
        hasPhoto: hasAnyKnownPhoto,
        themeOverrides,
        layoutOverrides,
        seed: packSeed + extraSeed,
      });
      return altPack.find((c) => c.slotId === baseCard.slotId) ?? baseCard;
    });
  }, [catalogue, catalogueMeta, todayIso, recentExcludedIds, themeOverrides, layoutOverrides, packSeed, slotSeeds]);

  useEffect(() => {
    const usedIds = cards.flatMap((c) => c.productIds);
    if (usedIds.length > 0) {
      recordPackProductIds(usedIds, todayIso);
    }
  }, [cards, todayIso]);

  const registerExporter = useCallback(
    (slotId: DailyPackSlotId, exporter: (() => Promise<void>) | null) => {
      if (exporter) {
        exporterMapRef.current[slotId] = exporter;
      } else {
        delete exporterMapRef.current[slotId];
      }
    },
    []
  );

  const handleShuffleSlot = useCallback((card: DailyPackCardData) => {
    setSlotSeeds((prev) => ({...prev, [card.slotId]: (prev[card.slotId] ?? 0) + 1}));
    setThemeOverrides((prev) => ({...prev, [card.slotId]: nextThemeId(card.themeId)}));
    setLayoutOverrides((prev) => ({...prev, [card.slotId]: nextLayoutVariant(card.layoutVariant)}));
  }, []);

  const handleDownloadAll = async () => {
    setDownloadingAll(true);
    try {
      for (const card of cards) {
        if (card.status !== 'ready') continue;
        const fn = exporterMapRef.current[card.slotId];
        if (!fn) continue;
        await fn();
        await new Promise((r) => window.setTimeout(r, 250));
      }
    } finally {
      setDownloadingAll(false);
    }
  };

  const readyCount = cards.filter((c) => c.status === 'ready').length;

  return (
    <section
      data-testid="daily-pack-section"
      className="mb-6 rounded-2xl border-2 border-[var(--gb-slip-ink)] bg-[var(--gb-slip-paper)] p-3.5 sm:p-5 space-y-4"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 shrink-0 text-[var(--gb-slip-ink)]" aria-hidden="true" />
            <h2 className="text-lg sm:text-xl font-extrabold tracking-tight text-[var(--gb-slip-ink)]">
              Today&apos;s Pack ({readyCount}/5 ready)
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-zinc-600">
            3 silent 1080×1920 MP4 videos + 2 picture posts. Checked against live catalogue prices.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-zinc-300 bg-white p-0.5" title="Picture size (videos are always 1080×1920)">
            {(['feed', 'tiktok'] as const).map((fmt) => {
              const active = format === fmt;
              return (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => setFormat(fmt)}
                  aria-pressed={active}
                  data-testid={`daily-pack-format-${fmt}`}
                  className={`min-h-[40px] rounded-lg px-3 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[var(--gb-slip-ink)] text-white'
                      : 'text-zinc-700 hover:bg-zinc-100'
                  }`}
                >
                  {DAILY_PACK_FORMATS[fmt].shortLabel}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setPackSeed((s) => s + 1)}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-zinc-300 bg-white px-3 text-xs font-bold text-[var(--gb-slip-ink)] hover:bg-zinc-100 cursor-pointer"
          >
            <Shuffle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Shuffle pack</span>
          </button>

          <button
            type="button"
            onClick={() => void handleDownloadAll()}
            disabled={downloadingAll || readyCount === 0}
            data-testid="daily-pack-download-all"
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border-2 border-[var(--gb-slip-ink)] bg-[var(--gb-slip-yellow)] px-3.5 text-xs font-extrabold text-[var(--gb-slip-ink)] hover:opacity-90 disabled:opacity-60 cursor-pointer whitespace-nowrap"
          >
            {downloadingAll ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            )}
            <span>Download all 5</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map((card) => (
          <DailyPackCardView
            key={card.slotId}
            card={card}
            format={format}
            todayIso={todayIso}
            fontsReady={fontsReady}
            loadImage={loadImage}
            onCopyText={onCopyText}
            onShuffle={() => handleShuffleSlot(card)}
            onRegisterExporter={registerExporter}
          />
        ))}
      </div>
    </section>
  );
}
