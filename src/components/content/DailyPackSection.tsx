import {
  Check,
  Copy,
  Download,
  Film,
  Image as ImageIcon,
  Loader2,
  Play,
  Share2,
  Shuffle,
  VolumeX,
  X,
} from 'lucide-react';
import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {trackEvent} from '../../lib/analytics';
import {buildCanvasImageAttemptUrls} from '../../lib/contentPost';
import {
  canvasToPngBlob,
  renderDailyPackCanvas,
  shareOrDownloadPng,
  triggerBlobDownload,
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
  countPackMediaTypes,
  findNextPostDueSlotId,
  formatPackDisplayDate,
  getExplicitProductPhotoUrl,
  getThemeById,
  isDailyPackVideoSlot,
  nextLayoutVariant,
  nextThemeId,
  readPostedPackSlots,
  readRecentPackProductIds,
  recordPackProductIds,
  togglePostedSlot,
  writePostedPackSlots,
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
import {getJhbTodayIso} from '../../lib/format';
import {exportCustomFramesMp4} from '../../lib/mp4Exporter';
import {
  getImage as getOnlineImage,
  loadShopImageIndex,
  subscribeOnlineImageIndexes,
  toUrl as toOnlineImageUrl,
} from '../../lib/onlineImageIndex';
import {
  findProductImageUrls,
  getCanvasProxyImageUrl,
  preloadStoreProductImagesManifest,
  subscribeProductImagesManifest,
} from '../../lib/productImages';
import type {CatalogueMeta, IndexedProduct, ShopKey} from '../../types/grocery';
import {DailyPackVideoModal} from './DailyPackVideoModal';

const DAILY_PACK_ALL_SHOPS: readonly ShopKey[] = [
  'checkers',
  'pnp',
  'shoprite',
  'spar',
  'woolworths',
  'makro',
  'dischem',
  'clicks',
  'takealot',
];

const loadedCanvasImageCache = new Map<string, HTMLImageElement>();
const inflightCanvasImageCache = new Map<string, Promise<HTMLImageElement | null>>();

const PACK_PLATFORMS: Array<{key: DailyPackPlatform; label: string}> = [
  {key: 'tiktok', label: 'TikTok'},
  {key: 'facebook', label: 'Facebook'},
  {key: 'instagram', label: 'Instagram'},
  {key: 'whatsapp', label: 'WhatsApp'},
];

const GOOGLE_FONTS_LINK_ID = 'gb-daily-pack-fonts';
const GOOGLE_FONTS_HREF =
  'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Space+Grotesk:wght@600;700&display=swap';
const MAX_PHOTO_RETRIES_PER_SLOT = 12;

interface DailyPackSectionProps {
  catalogue: IndexedProduct[];
  catalogueMeta: CatalogueMeta | null;
  isLoading?: boolean;
  onCopyText: (text: string) => Promise<boolean>;
  loadImage: (src: string, crossOrigin?: 'anonymous') => Promise<HTMLImageElement | null>;
}

function isLoadedImage(img: HTMLImageElement | null | undefined): img is HTMLImageElement {
  return Boolean(img && img.naturalWidth > 0 && img.naturalHeight > 0);
}

function getCandidateUrlsForProduct(product: IndexedProduct): string[] {
  const urls: string[] = [];
  const explicit = getExplicitProductPhotoUrl(product);
  if (explicit) urls.push(explicit);
  const onlineRaw = getOnlineImage(product);
  const online = onlineRaw ? toOnlineImageUrl(onlineRaw) : null;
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
  const onlineRaw = getOnlineImage(product);
  if (onlineRaw && toOnlineImageUrl(onlineRaw)) return true;
  return findProductImageUrls([{name: product.name, store: product.store, explicitImages: []}]).length > 0;
}

async function loadImageOnceCached(
  src: string,
  crossOrigin: 'anonymous' | undefined,
  loadImage: (src: string, crossOrigin?: 'anonymous') => Promise<HTMLImageElement | null>
): Promise<HTMLImageElement | null> {
  const key = `${crossOrigin ?? ''}:${src}`;
  const cached = loadedCanvasImageCache.get(key);
  if (isLoadedImage(cached)) return cached;
  const inflight = inflightCanvasImageCache.get(key);
  if (inflight) return inflight;
  const promise = loadImage(src, crossOrigin)
    .then((img) => {
      if (isLoadedImage(img)) {
        loadedCanvasImageCache.set(key, img);
        return img;
      }
      return null;
    })
    .finally(() => {
      inflightCanvasImageCache.delete(key);
    });
  inflightCanvasImageCache.set(key, promise);
  return promise;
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
  for (let pass = 0; pass < 2; pass += 1) {
    for (const attempt of attempts) {
      const img = await loadImageOnceCached(attempt.src, attempt.crossOrigin, loadImage);
      if (isLoadedImage(img)) return img;
    }
    if (pass === 0 && attempts.length > 0) {
      await new Promise((resolve) => window.setTimeout(resolve, 350));
    }
  }
  return null;
}

async function resolveDailyVideoImages(
  card: DailyPackCardData,
  loadImage: (src: string, crossOrigin?: 'anonymous') => Promise<HTMLImageElement | null>
): Promise<{images: DailyVideoImages; missingIds: string[]}> {
  if (card.status !== 'ready') return {images: {}, missingIds: []};
  const missingIds: string[] = [];

  if (card.slotId === 'price_gap') {
    const pairs = getCardPairs(card);
    const pairImgs = await Promise.all(
      pairs.map(async (pair) => {
        const [cheaper, dearer] = await Promise.all([
          resolveCanvasImageForProduct(pair.cheaper, loadImage),
          resolveCanvasImageForProduct(pair.dearer, loadImage),
        ]);
        if (!isLoadedImage(cheaper)) missingIds.push(pair.cheaper.id);
        if (!isLoadedImage(dearer)) missingIds.push(pair.dearer.id);
        return {cheaper, dearer};
      })
    );
    return {
      images: {pairs: pairImgs, primary: pairImgs[0]?.cheaper ?? null},
      missingIds,
    };
  }

  if (card.slotId === 'family_basket' && card.basketItems) {
    const items = card.basketItems.slice(0, 4);
    const imgs = await Promise.all(
      items.map((item) => resolveCanvasImageForProduct(item.product, loadImage))
    );
    imgs.forEach((img, idx) => {
      if (!isLoadedImage(img)) missingIds.push(items[idx].product.id);
    });
    return {images: {basket: imgs, primary: imgs[0] ?? null}, missingIds};
  }

  if (card.slotId === 'deadline' && card.deadlineItems) {
    const items = card.deadlineItems.slice(0, 4);
    const imgs = await Promise.all(
      items.map((item) => resolveCanvasImageForProduct(item.product, loadImage))
    );
    imgs.forEach((img, idx) => {
      if (!isLoadedImage(img)) missingIds.push(items[idx].product.id);
    });
    return {images: {deadline: imgs, primary: imgs[0] ?? null}, missingIds};
  }

  const primary = await resolveCanvasImageForProduct(card.primaryProduct, loadImage);
  if (card.primaryProduct && !isLoadedImage(primary)) {
    missingIds.push(card.primaryProduct.id);
  }
  return {images: {primary}, missingIds};
}

function makeCardCacheKey(card: DailyPackCardData): string {
  return `${card.slotId}:${card.themeId}:${card.layoutVariant}:${card.productIds.join(',')}`;
}

function getPlatformLabel(platform: DailyPackPlatform): string {
  return PACK_PLATFORMS.find((p) => p.key === platform)?.label ?? platform;
}

function hasAllRequiredVideoImages(card: DailyPackCardData, imgs: DailyVideoImages): boolean {
  if (card.slotId === 'price_gap') {
    const pairs = getCardPairs(card);
    if (pairs.length === 0 || !imgs.pairs || imgs.pairs.length < pairs.length) return false;
    return pairs.every((_, idx) => isLoadedImage(imgs.pairs?.[idx]?.cheaper) && isLoadedImage(imgs.pairs?.[idx]?.dearer));
  }
  if (card.slotId === 'family_basket') {
    const count = Math.min(4, card.basketItems?.length ?? 0);
    if (count === 0 || !imgs.basket || imgs.basket.length < count) return false;
    return imgs.basket.slice(0, count).every((img) => isLoadedImage(img));
  }
  if (card.slotId === 'deadline') {
    const count = Math.min(4, card.deadlineItems?.length ?? 0);
    if (count === 0 || !imgs.deadline || imgs.deadline.length < count) return false;
    return imgs.deadline.slice(0, count).every((img) => isLoadedImage(img));
  }
  return isLoadedImage(imgs.primary);
}

function DailyPackSkeletonCard({index}: {index: number}) {
  return (
    <div
      aria-hidden="true"
      className="flex flex-col rounded-2xl border-2 border-[var(--gb-slip-ink)]/15 bg-white p-4 sm:p-5 space-y-4"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-2 flex-1">
          <div className="h-5 w-44 rounded bg-zinc-200" />
          <div className="h-4 w-32 rounded bg-zinc-100" />
        </div>
        <div className="h-11 w-28 rounded-xl bg-zinc-100 shrink-0" />
      </div>
      <div
        className={`w-full max-w-[460px] mx-auto rounded-xl bg-zinc-100 ${
          index % 2 === 0 ? 'aspect-[9/16]' : 'aspect-[4/5]'
        }`}
      />
      <div className="space-y-2">
        <div className="h-12 w-full rounded-xl bg-zinc-200" />
        <div className="grid grid-cols-3 gap-2">
          <div className="h-11 rounded-xl bg-zinc-100" />
          <div className="h-11 rounded-xl bg-zinc-100" />
          <div className="h-11 rounded-xl bg-zinc-100" />
        </div>
      </div>
    </div>
  );
}

function DailyPackCardView({
  card,
  format,
  todayIso,
  fontsReady,
  isPosted,
  isNextDue,
  onTogglePosted,
  loadImage,
  onCopyText,
  onShuffle,
  onPhotoFailed,
  onPhotoReady,
  onPhotoStatus,
  onRegisterExporter,
}: {
  card: DailyPackCardData;
  format: DailyPackFormat;
  todayIso: string;
  fontsReady: boolean;
  isPosted: boolean;
  isNextDue: boolean;
  onTogglePosted: () => void;
  loadImage: (src: string, crossOrigin?: 'anonymous') => Promise<HTMLImageElement | null>;
  onCopyText: (text: string) => Promise<boolean>;
  onShuffle: () => void;
  onPhotoFailed: (slotId: DailyPackSlotId, productIds: string[]) => void;
  onPhotoReady: (productIds: string[]) => void;
  onPhotoStatus: (slotId: DailyPackSlotId, status: 'loading' | 'ready' | 'missing') => void;
  onRegisterExporter: (
    slotId: DailyPackSlotId,
    exporter: (() => Promise<void>) | null
  ) => void;
}) {
  const isVideo = isDailyPackVideoSlot(card.slotId);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoImagesRef = useRef<DailyVideoImages>({});
  const primaryImageRef = useRef<HTMLImageElement | null>(null);
  const cachedMp4Ref = useRef<{key: string; blob: Blob} | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const [videoImages, setVideoImages] = useState<DailyVideoImages>({});
  const [platform, setPlatform] = useState<DailyPackPlatform>(
    isVideo || format === 'tiktok' ? 'tiktok' : 'instagram'
  );
  const [copied, setCopied] = useState(false);
  const [rendering, setRendering] = useState(card.status === 'ready');
  const [photoStatus, setPhotoStatus] = useState<'loading' | 'ready' | 'missing'>(
    card.status === 'ready' ? 'loading' : 'missing'
  );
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

  // Load required product photos only when the card's products change — never
  // re-fetch just because fonts finished loading or picture format toggled.
  useEffect(() => {
    if (card.status !== 'ready') {
      setRendering(false);
      setPhotoStatus('missing');
      primaryImageRef.current = null;
      videoImagesRef.current = {};
      setVideoImages({});
      return;
    }

    let cancelled = false;
    setRendering(true);
    setPhotoStatus('loading');
    onPhotoStatus(card.slotId, 'loading');
    setExportError(null);

    const load = async () => {
      if (isVideo) {
        const {images: imgs, missingIds} = await resolveDailyVideoImages(card, loadImage);
        if (cancelled) return;
        if (missingIds.length > 0 || !hasAllRequiredVideoImages(card, imgs)) {
          videoImagesRef.current = {};
          setVideoImages({});
          setPhotoStatus('missing');
          setRendering(false);
          onPhotoFailed(card.slotId, missingIds.length > 0 ? missingIds : card.productIds);
          return;
        }
        videoImagesRef.current = imgs;
        setVideoImages(imgs);
        setPhotoStatus('ready');
        setRendering(false);
        onPhotoReady(card.productIds);
        return;
      }

      const primary = await resolveCanvasImageForProduct(card.primaryProduct, loadImage);
      if (cancelled) return;
      if (!isLoadedImage(primary)) {
        primaryImageRef.current = null;
        setPhotoStatus('missing');
        setRendering(false);
        onPhotoFailed(card.slotId, card.primaryProduct ? [card.primaryProduct.id] : card.productIds);
        return;
      }
      primaryImageRef.current = primary;
      setPhotoStatus('ready');
      setRendering(false);
      onPhotoReady(card.productIds);
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [card, isVideo, loadImage, onPhotoFailed, onPhotoReady, onPhotoStatus]);

  // Redraw preview canvas whenever loaded photos, fonts, or picture format update.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || card.status !== 'ready' || photoStatus !== 'ready') return;
    if (isVideo) {
      const imgs = videoImagesRef.current;
      if (!hasAllRequiredVideoImages(card, imgs)) return;
      canvas.width = DAILY_VIDEO_WIDTH;
      canvas.height = DAILY_VIDEO_HEIGHT;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        renderDailyPackVideoFrame(ctx, card, 0.25, imgs, timeline ?? undefined);
      }
      return;
    }
    const primary = primaryImageRef.current;
    if (!isLoadedImage(primary)) return;
    renderDailyPackCanvas(canvas, card, format, {primary});
  }, [card, format, fontsReady, isVideo, photoStatus, timeline]);

  useEffect(() => {
    onPhotoStatus(card.slotId, card.status !== 'ready' ? 'missing' : photoStatus);
  }, [card.slotId, card.status, onPhotoStatus, photoStatus]);

  const theme = getThemeById(card.themeId);
  const activeCaption = card.captions[platform];
  const pngFilename = `gb-pack-${todayIso}-${card.slotId}-${DAILY_PACK_FORMATS[format].width}x${DAILY_PACK_FORMATS[format].height}.png`;
  const mp4Filename = `gb-reel-${todayIso}-${card.slotId}-1080x1920.mp4`;
  const canExport = card.status === 'ready' && !rendering && photoStatus === 'ready';

  const ensureMp4Blob = useCallback(async (): Promise<Blob | null> => {
    if (!canExport) {
      setExportError('Wait until every product photo finishes loading before exporting.');
      return null;
    }
    const key = makeCardCacheKey(card);
    if (cachedMp4Ref.current?.key === key) {
      return cachedMp4Ref.current.blob;
    }

    const imgs = videoImagesRef.current;
    if (!hasAllRequiredVideoImages(card, imgs)) {
      setExportError('One or more product photos did not load. Shuffle to pick another deal.');
      return null;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setExportError(null);
    setProgress({pct: 2, stage: 'Preparing video…'});

    try {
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
  }, [canExport, card]);

  const handleDownload = useCallback(async () => {
    if (!canExport) return;
    if (!isVideo && !isLoadedImage(primaryImageRef.current)) {
      setExportError('Product photo is not ready yet. Shuffle to pick another deal.');
      return;
    }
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
  }, [canExport, ensureMp4Blob, isVideo, mp4Filename, pngFilename]);

  const handleShare = useCallback(async () => {
    if (!canExport) return;
    if (!isVideo && !isLoadedImage(primaryImageRef.current)) {
      setExportError('Product photo is not ready yet. Shuffle to pick another deal.');
      return;
    }
    setBusyAction('share');
    try {
      if (isVideo) {
        const blob = await ensureMp4Blob();
        if (blob) {
          await shareOrDownloadMp4(blob, mp4Filename, `${card.time} ${card.title}`, activeCaption);
          trackEvent('item_shared');
        }
      } else if (canvasRef.current) {
        const blob = await canvasToPngBlob(canvasRef.current);
        if (blob) {
          await shareOrDownloadPng(blob, pngFilename, `${card.time} ${card.title}`, activeCaption);
          trackEvent('item_shared');
        }
      }
    } finally {
      setBusyAction(null);
    }
  }, [activeCaption, canExport, card.time, card.title, ensureMp4Blob, isVideo, mp4Filename, pngFilename]);

  useEffect(() => {
    if (!canExport) {
      onRegisterExporter(card.slotId, null);
      return;
    }
    onRegisterExporter(card.slotId, handleDownload);
    return () => onRegisterExporter(card.slotId, null);
  }, [canExport, card.slotId, handleDownload, onRegisterExporter]);

  const handleCopyCaption = async () => {
    const ok = await onCopyText(activeCaption);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }
  };

  const cardSurfaceClass = isNextDue
    ? 'border-2 border-[var(--gb-slip-ink)] bg-white shadow-[0_0_0_4px_var(--gb-slip-yellow),0_10px_28px_-14px_rgba(17,17,17,0.35)]'
    : isPosted
      ? 'border border-zinc-300 bg-zinc-50/90 opacity-85'
      : 'border-2 border-[var(--gb-slip-ink)]/20 bg-white';

  const mediaSummary = isVideo
    ? `Video · ${timeline?.totalDurationSec.toFixed(1)}s`
    : 'Picture';

  const showMissingNotice = card.status === 'ready' && !rendering && photoStatus === 'missing';
  const actionsDisabled = !canExport || busyAction !== null;

  return (
    <article
      data-testid={`daily-pack-card-${card.slotId}`}
      data-next-due={isNextDue ? 'true' : 'false'}
      data-posted={isPosted ? 'true' : 'false'}
      data-photo-status={photoStatus}
      className={`flex flex-col rounded-2xl p-3.5 sm:p-5 space-y-4 min-w-0 transition-opacity ${cardSurfaceClass}`}
    >
      {/* Card header: time, title, platform/type metadata, and Mark as posted tick */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <span className="font-mono text-sm font-extrabold text-[var(--gb-slip-ink)] tabular-nums">
              {card.time}
            </span>
            <h3 className="text-base sm:text-lg font-extrabold tracking-tight text-[var(--gb-slip-ink)] leading-tight">
              {card.title}
            </h3>
          </div>
          {isNextDue && (
            <p
              data-testid={`daily-pack-next-due-${card.slotId}`}
              className="text-xs font-extrabold uppercase tracking-wider text-amber-800"
            >
              Next post due
            </p>
          )}
          <p className="flex items-center gap-1.5 text-xs sm:text-sm text-zinc-600 whitespace-nowrap">
            {isVideo ? (
              <Film className="h-3.5 w-3.5 shrink-0 text-[var(--gb-slip-ink)]" aria-hidden="true" />
            ) : (
              <ImageIcon className="h-3.5 w-3.5 shrink-0 text-[var(--gb-slip-ink)]" aria-hidden="true" />
            )}
            <span className="font-semibold text-[var(--gb-slip-ink)]">{mediaSummary}</span>
            <span aria-hidden="true">·</span>
            <span>{getPlatformLabel(platform)}</span>
          </p>
          <p className="truncate text-xs text-zinc-500">{theme.label}</p>
        </div>

        <button
          type="button"
          onClick={onTogglePosted}
          aria-pressed={isPosted}
          data-testid={`daily-pack-posted-${card.slotId}`}
          className={`inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-xl border px-3 text-xs font-extrabold whitespace-nowrap cursor-pointer transition-colors ${
            isPosted
              ? 'border-emerald-700 bg-emerald-700 text-white hover:bg-emerald-800'
              : 'border-[var(--gb-slip-ink)]/30 bg-white text-[var(--gb-slip-ink)] hover:border-[var(--gb-slip-ink)] hover:bg-[var(--gb-slip-paper)]'
          }`}
        >
          <span
            className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded border ${
              isPosted
                ? 'border-white/70 bg-white text-emerald-700'
                : 'border-[var(--gb-slip-ink)]/50 bg-white'
            }`}
            aria-hidden="true"
          >
            {isPosted && <Check className="h-3.5 w-3.5 stroke-[3]" />}
          </span>
          <span>{isPosted ? 'Posted' : 'Mark as posted'}</span>
        </button>
      </div>

      {card.status === 'empty' || showMissingNotice ? (
        <div
          data-testid={`daily-pack-empty-${card.slotId}`}
          className="flex flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed border-zinc-300 bg-[var(--gb-slip-paper)] px-5 py-10 text-center"
        >
          <p className="max-w-md text-sm font-medium leading-relaxed text-zinc-700">
            {showMissingNotice
              ? 'The product photo failed to load, so export is blocked. Shuffle to try another deal.'
              : card.emptyReason || 'No verified deal matches this post right now.'}
          </p>
          <button
            type="button"
            onClick={onShuffle}
            data-testid={`daily-pack-shuffle-${card.slotId}`}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border-2 border-[var(--gb-slip-ink)] bg-white px-5 text-sm font-extrabold text-[var(--gb-slip-ink)] hover:bg-[var(--gb-slip-yellow)] whitespace-nowrap cursor-pointer"
          >
            <Shuffle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Shuffle</span>
          </button>
        </div>
      ) : (
        <>
          {/* Large real design preview */}
          <div className="relative mx-auto w-full max-w-[460px] overflow-hidden rounded-xl border border-zinc-200 bg-zinc-100">
            <canvas
              ref={canvasRef}
              className={`block w-full h-auto ${isVideo || format === 'tiktok' ? 'aspect-[9/16]' : 'aspect-[4/5]'} ${
                canExport ? 'opacity-100' : 'opacity-0'
              }`}
            />
            {isVideo && canExport && (
              <button
                type="button"
                onClick={() => setPreviewOpen(true)}
                data-testid={`daily-pack-preview-${card.slotId}`}
                aria-label={`Play preview of ${card.title}`}
                className="absolute inset-x-0 bottom-0 flex min-h-[56px] items-end justify-between gap-2 bg-gradient-to-t from-black/80 via-black/45 to-transparent px-3 pb-3 pt-10 text-white hover:from-black/90 transition-colors cursor-pointer"
              >
                <span className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[var(--gb-slip-yellow)] px-3 text-xs font-extrabold text-[var(--gb-slip-ink)] shadow whitespace-nowrap">
                  <Play className="h-3.5 w-3.5 fill-current shrink-0" aria-hidden="true" />
                  <span>Play preview</span>
                </span>
                <span className="inline-flex items-center gap-1 pb-2 text-xs font-bold text-white/95 whitespace-nowrap">
                  <VolumeX className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Silent · 1080×1920</span>
                </span>
              </button>
            )}
            {(rendering || photoStatus === 'loading') && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-zinc-100 text-[var(--gb-slip-ink)]">
                <Loader2 className="h-6 w-6 animate-spin" aria-hidden="true" />
                <span className="text-xs font-bold">Loading product photo…</span>
              </div>
            )}
          </div>

          {progress && (
            <div className="space-y-1.5 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2.5">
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
                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-100 cursor-pointer"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}

          {exportError && (
            <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs font-medium text-red-700">
              {exportError}
            </p>
          )}

          {/* One primary action (Share) + 3 smaller actions (>= 44px each) */}
          <div className="space-y-2">
            <button
              type="button"
              onClick={() => void handleShare()}
              disabled={actionsDisabled}
              data-testid={`daily-pack-share-${card.slotId}`}
              className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border-2 border-[var(--gb-slip-ink)] bg-[var(--gb-slip-ink)] px-4 text-sm font-extrabold text-white hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap cursor-pointer"
            >
              {busyAction === 'share' || rendering || photoStatus === 'loading' ? (
                <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />
              ) : (
                <Share2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              )}
              <span>
                {busyAction === 'share'
                  ? 'Preparing…'
                  : rendering || photoStatus === 'loading'
                    ? 'Loading photo…'
                    : 'Share'}
              </span>
            </button>

            <div className="grid grid-cols-[1fr_1.3fr_1fr] gap-2">
              <button
                type="button"
                onClick={() => void handleDownload()}
                disabled={actionsDisabled}
                data-testid={`daily-pack-download-${card.slotId}`}
                aria-label={isVideo ? `Download ${card.title} MP4` : `Download ${card.title} PNG`}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border-2 border-[var(--gb-slip-ink)] bg-[var(--gb-slip-yellow)] px-2 text-xs font-extrabold text-[var(--gb-slip-ink)] hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap cursor-pointer"
              >
                {busyAction === 'download' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" aria-hidden="true" />
                ) : (
                  <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                )}
                <span>Download</span>
              </button>

              <button
                type="button"
                onClick={() => void handleCopyCaption()}
                data-testid={`daily-pack-copy-${card.slotId}`}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-zinc-300 bg-white px-2 text-xs font-bold text-[var(--gb-slip-ink)] hover:bg-[var(--gb-slip-paper)] whitespace-nowrap cursor-pointer"
              >
                {copied ? (
                  <Check className="h-3.5 w-3.5 text-emerald-700 shrink-0" aria-hidden="true" />
                ) : (
                  <Copy className="h-3.5 w-3.5 shrink-0 hidden min-[375px]:inline" aria-hidden="true" />
                )}
                <span>{copied ? 'Copied' : 'Copy caption'}</span>
              </button>

              <button
                type="button"
                onClick={onShuffle}
                data-testid={`daily-pack-shuffle-${card.slotId}`}
                aria-label={`Shuffle ${card.title}`}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-zinc-300 bg-white px-2 text-xs font-bold text-[var(--gb-slip-ink)] hover:bg-[var(--gb-slip-paper)] whitespace-nowrap cursor-pointer"
              >
                <Shuffle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Shuffle</span>
              </button>
            </div>
          </div>

          {/* Platform caption selector & preview */}
          <div className="space-y-2 border-t border-zinc-200 pt-3">
            <div className="grid grid-cols-2 min-[375px]:grid-cols-4 gap-1.5">
              {PACK_PLATFORMS.map((p) => {
                const active = platform === p.key;
                return (
                  <button
                    key={p.key}
                    type="button"
                    onClick={() => setPlatform(p.key)}
                    aria-pressed={active}
                    className={`min-h-[44px] rounded-xl px-2 text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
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
            <p className="max-h-28 overflow-y-auto whitespace-pre-line rounded-xl border border-zinc-200 bg-[var(--gb-slip-paper)] px-3 py-2.5 text-xs leading-relaxed text-zinc-800">
              {activeCaption}
            </p>
          </div>
        </>
      )}

      {previewOpen && isVideo && canExport && (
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
  isLoading = false,
  onCopyText,
  loadImage,
}: DailyPackSectionProps) {
  const todayIso = useMemo(() => getJhbTodayIso(), []);
  const displayDate = useMemo(() => formatPackDisplayDate(todayIso), [todayIso]);
  const [format, setFormat] = useState<DailyPackFormat>('feed');
  const [fontsReady, setFontsReady] = useState(false);
  const [downloadingAll, setDownloadingAll] = useState(false);
  const [packSeed, setPackSeed] = useState(0);
  const [slotSeeds, setSlotSeeds] = useState<Partial<Record<DailyPackSlotId, number>>>({});
  const [themeOverrides, setThemeOverrides] = useState<Partial<Record<DailyPackSlotId, DailyPackThemeId>>>({});
  const [layoutOverrides, setLayoutOverrides] = useState<Partial<Record<DailyPackSlotId, DailyPackLayoutVariant>>>({});
  const [failedPhotoIds, setFailedPhotoIds] = useState<Set<string>>(() => new Set());
  const [readyExporterCount, setReadyExporterCount] = useState(0);
  const [photoStatuses, setPhotoStatuses] = useState<
    Partial<Record<DailyPackSlotId, 'loading' | 'ready' | 'missing'>>
  >({});
  const [postedSlots, setPostedSlots] = useState<Set<DailyPackSlotId>>(() =>
    readPostedPackSlots(todayIso)
  );
  const [onlineIndexTick, setOnlineIndexTick] = useState(0);
  const [onlineIndexesSettled, setOnlineIndexesSettled] = useState(false);
  const retryCountsRef = useRef<Partial<Record<DailyPackSlotId, number>>>({});
  const exporterMapRef = useRef<Partial<Record<DailyPackSlotId, () => Promise<void>>>>({});
  const stableCardsRef = useRef<Partial<Record<DailyPackSlotId, {sig: string; card: DailyPackCardData}>>>({});

  useEffect(() => {
    setPostedSlots(readPostedPackSlots(todayIso));
  }, [todayIso]);

  // Ensure all 8 store image indexes are loaded and Today cards recompute when they arrive.
  useEffect(() => {
    let active = true;
    const unsubscribeOnline = subscribeOnlineImageIndexes(() => {
      if (active) setOnlineIndexTick((t) => t + 1);
    });
    const unsubscribeManifest = subscribeProductImagesManifest(() => {
      if (active) setOnlineIndexTick((t) => t + 1);
    });
    void Promise.allSettled(
      DAILY_PACK_ALL_SHOPS.flatMap((shop) => [
        loadShopImageIndex(shop),
        preloadStoreProductImagesManifest(shop),
      ])
    ).then(() => {
      if (!active) return;
      setOnlineIndexesSettled(true);
      setOnlineIndexTick((t) => t + 1);
    });
    return () => {
      active = false;
      unsubscribeOnline();
      unsubscribeManifest();
    };
  }, []);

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
  const combinedExcludedIds = useMemo(() => {
    const merged = new Set<string>(recentExcludedIds);
    for (const id of failedPhotoIds) merged.add(id);
    return merged;
  }, [recentExcludedIds, failedPhotoIds]);

  const cards = useMemo(() => {
    void onlineIndexTick;
    if (isLoading && catalogue.length < 200) return [];
    const basePack = buildDailyContentPack(catalogue, catalogueMeta, {
      todayIso,
      excludeProductIds: combinedExcludedIds,
      hasPhoto: hasAnyKnownPhoto,
      themeOverrides,
      layoutOverrides,
      seed: packSeed,
    });
    return basePack.map((baseCard) => {
      const extraSeed = slotSeeds[baseCard.slotId];
      const nextCard = !extraSeed
        ? baseCard
        : (buildDailyContentPack(catalogue, catalogueMeta, {
            todayIso,
            excludeProductIds: combinedExcludedIds,
            hasPhoto: hasAnyKnownPhoto,
            themeOverrides,
            layoutOverrides,
            seed: packSeed + extraSeed,
          }).find((c) => c.slotId === baseCard.slotId) ?? baseCard);
      // Preserve reference identity when a card's content did not change so
      // retrying one failed slot does not cancel healthy sibling photo loads.
      const sig = `${nextCard.status}:${makeCardCacheKey(nextCard)}`;
      const prev = stableCardsRef.current[nextCard.slotId];
      if (prev && prev.sig === sig) {
        return prev.card;
      }
      stableCardsRef.current[nextCard.slotId] = {sig, card: nextCard};
      return nextCard;
    });
  }, [catalogue, catalogueMeta, isLoading, onlineIndexTick, todayIso, combinedExcludedIds, themeOverrides, layoutOverrides, packSeed, slotSeeds]);

  const handlePhotoFailed = useCallback((slotId: DailyPackSlotId, productIds: string[]) => {
    if (productIds.length === 0) return;
    const tries = retryCountsRef.current[slotId] ?? 0;
    if (tries >= MAX_PHOTO_RETRIES_PER_SLOT) return;
    retryCountsRef.current[slotId] = tries + 1;
    setFailedPhotoIds((prev) => {
      let changed = false;
      const next = new Set(prev);
      for (const id of productIds) {
        if (!next.has(id)) {
          next.add(id);
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, []);

  const handlePhotoReady = useCallback(
    (productIds: string[]) => {
      if (productIds.length > 0) {
        recordPackProductIds(productIds, todayIso);
      }
    },
    [todayIso]
  );

  const handlePhotoStatus = useCallback(
    (slotId: DailyPackSlotId, status: 'loading' | 'ready' | 'missing') => {
      setPhotoStatuses((prev) => (prev[slotId] === status ? prev : {...prev, [slotId]: status}));
    },
    []
  );

  const registerExporter = useCallback(
    (slotId: DailyPackSlotId, exporter: (() => Promise<void>) | null) => {
      if (exporter) {
        exporterMapRef.current[slotId] = exporter;
      } else {
        delete exporterMapRef.current[slotId];
      }
      setReadyExporterCount(Object.keys(exporterMapRef.current).length);
    },
    []
  );

  const handleTogglePosted = useCallback(
    (slotId: DailyPackSlotId) => {
      setPostedSlots((prev) => {
        const next = togglePostedSlot(prev, slotId);
        writePostedPackSlots(todayIso, next);
        return next;
      });
    },
    [todayIso]
  );

  const handleShuffleSlot = useCallback((card: DailyPackCardData) => {
    retryCountsRef.current[card.slotId] = 0;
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

  const waitingForIndexes = !onlineIndexesSettled && cards.every((c) => c.status !== 'ready');
  const readyCount = cards.filter((c) => c.status === 'ready').length;
  const anyPhotoLoading =
    waitingForIndexes ||
    cards.some(
      (c) => c.status === 'ready' && photoStatuses[c.slotId] !== 'ready' && photoStatuses[c.slotId] !== 'missing'
    );
  const totalCount = cards.length > 0 ? cards.length : 5;
  const postedCount = cards.filter((c) => postedSlots.has(c.slotId)).length;
  const mediaCounts =
    (isLoading && cards.length === 0) || waitingForIndexes
      ? {videos: 3, pictures: 2}
      : countPackMediaTypes(cards);
  const nextDueSlotId = findNextPostDueSlotId(cards, postedSlots);
  const progressPct = totalCount > 0 ? Math.round((postedCount / totalCount) * 100) : 0;

  return (
    <section data-testid="daily-pack-section" className="mx-auto max-w-2xl space-y-5">
      {/* Today Header */}
      <div className="space-y-4 rounded-2xl border-2 border-[var(--gb-slip-ink)] bg-[var(--gb-slip-paper)] p-4 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 space-y-1">
            <h2
              data-testid="daily-pack-date"
              className="text-xl sm:text-2xl font-extrabold tracking-tight text-[var(--gb-slip-ink)] leading-tight"
            >
              {displayDate}
            </h2>
            <p
              data-testid="daily-pack-media-summary"
              className="text-sm font-medium text-zinc-700"
            >
              {mediaCounts.videos} videos, {mediaCounts.pictures} pictures
            </p>
          </div>

          <button
            type="button"
            onClick={() => void handleDownloadAll()}
            disabled={downloadingAll || readyExporterCount === 0 || anyPhotoLoading || isLoading}
            data-testid="daily-pack-download-all"
            className="inline-flex min-h-[44px] w-full sm:w-auto shrink-0 items-center justify-center gap-2 rounded-xl border-2 border-[var(--gb-slip-ink)] bg-[var(--gb-slip-yellow)] px-4 text-sm font-extrabold text-[var(--gb-slip-ink)] hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap cursor-pointer"
          >
            {downloadingAll || anyPhotoLoading ? (
              <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />
            ) : (
              <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            <span>
              {downloadingAll
                ? 'Downloading…'
                : anyPhotoLoading
                  ? `Loading photos (${readyExporterCount}/${readyCount})`
                  : 'Download all'}
            </span>
          </button>
        </div>

        {/* Daily posting progress */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-xs font-bold text-[var(--gb-slip-ink)]">
            <span data-testid="daily-pack-progress" className="tabular-nums">
              {postedCount} of {totalCount} posted
            </span>
            {readyCount < totalCount && !isLoading && (
              <span className="text-zinc-600 tabular-nums">{readyCount} ready</span>
            )}
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-200">
            <div
              className="h-full bg-[var(--gb-slip-ink)] transition-all duration-200"
              style={{width: `${progressPct}%`}}
            />
          </div>
        </div>

        {/* Secondary controls: picture size & shuffle pack */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-300/70 pt-3">
          <div
            className="inline-flex rounded-xl border border-zinc-300 bg-white p-0.5"
            title="Picture size (videos are always 1080×1920)"
          >
            {(['feed', 'tiktok'] as const).map((fmt) => {
              const active = format === fmt;
              return (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => setFormat(fmt)}
                  aria-pressed={active}
                  data-testid={`daily-pack-format-${fmt}`}
                  className={`min-h-[44px] rounded-lg px-3 text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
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
            onClick={() => {
              retryCountsRef.current = {};
              setPackSeed((s) => s + 1);
            }}
            disabled={isLoading}
            className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl border border-zinc-300 bg-white px-3.5 text-xs font-bold text-[var(--gb-slip-ink)] hover:bg-zinc-100 disabled:opacity-60 whitespace-nowrap cursor-pointer"
          >
            <Shuffle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Shuffle pack</span>
          </button>
        </div>
      </div>

      {/* Loading state or full-width card stack */}
      {(isLoading && cards.length === 0) || waitingForIndexes ? (
        <div data-testid="daily-pack-loading" className="space-y-5">
          <p className="flex items-center justify-center gap-2 text-sm font-semibold text-zinc-700">
            <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />
            <span>Loading today&apos;s specials across all 8 supermarkets…</span>
          </p>
          <DailyPackSkeletonCard index={0} />
          <DailyPackSkeletonCard index={1} />
        </div>
      ) : (
        <div className="flex flex-col gap-6">
          {cards.map((card) => (
            <DailyPackCardView
              key={card.slotId}
              card={card}
              format={format}
              todayIso={todayIso}
              fontsReady={fontsReady}
              isPosted={postedSlots.has(card.slotId)}
              isNextDue={nextDueSlotId === card.slotId}
              onTogglePosted={() => handleTogglePosted(card.slotId)}
              loadImage={loadImage}
              onCopyText={onCopyText}
              onShuffle={() => handleShuffleSlot(card)}
              onPhotoFailed={handlePhotoFailed}
              onPhotoReady={handlePhotoReady}
              onPhotoStatus={handlePhotoStatus}
              onRegisterExporter={registerExporter}
            />
          ))}
        </div>
      )}
    </section>
  );
}
