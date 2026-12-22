import {
  Check,
  Copy,
  Download,
  Loader2,
  Share2,
  Shuffle,
  Sparkles,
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
  nextLayoutVariant,
  nextThemeId,
  readRecentPackProductIds,
  recordPackProductIds,
} from '../../lib/dailyContentPack';
import {getImage as getOnlineImage} from '../../lib/onlineImageIndex';
import {findProductImageUrls, getCanvasProxyImageUrl} from '../../lib/productImages';
import type {CatalogueMeta, IndexedProduct} from '../../types/grocery';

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

function DailyPackCardView({
  card,
  format,
  todayIso,
  fontsReady,
  loadImage,
  onCopyText,
  onShuffle,
  onRegisterCanvas,
}: {
  card: DailyPackCardData;
  format: DailyPackFormat;
  todayIso: string;
  fontsReady: boolean;
  loadImage: (src: string, crossOrigin?: 'anonymous') => Promise<HTMLImageElement | null>;
  onCopyText: (text: string) => Promise<boolean>;
  onShuffle: () => void;
  onRegisterCanvas: (slotId: DailyPackSlotId, el: HTMLCanvasElement | null) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [platform, setPlatform] = useState<DailyPackPlatform>(format === 'tiktok' ? 'tiktok' : 'instagram');
  const [copied, setCopied] = useState(false);
  const [rendering, setRendering] = useState(false);
  const [busyAction, setBusyAction] = useState<'download' | 'share' | null>(null);

  useEffect(() => {
    setPlatform(format === 'tiktok' ? 'tiktok' : 'instagram');
  }, [format]);

  useEffect(() => {
    onRegisterCanvas(card.slotId, canvasRef.current);
    return () => onRegisterCanvas(card.slotId, null);
  }, [card.slotId, onRegisterCanvas]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let cancelled = false;
    setRendering(true);

    const draw = async () => {
      const images: RenderDailyPackImages = {};
      if (card.status === 'ready') {
        if (card.slotId === 'family_basket' && card.basketItems) {
          const basketImgs = await Promise.all(
            card.basketItems.slice(0, 4).map((item) => resolveCanvasImageForProduct(item.product, loadImage))
          );
          images.basket = basketImgs;
          images.primary = basketImgs[0] ?? null;
        } else {
          images.primary = await resolveCanvasImageForProduct(card.primaryProduct, loadImage);
        }
      }
      if (cancelled || !canvasRef.current) return;
      renderDailyPackCanvas(canvasRef.current, card, format, images);
      setRendering(false);
    };

    void draw();
    return () => {
      cancelled = true;
    };
  }, [card, format, fontsReady, loadImage]);

  const theme = getThemeById(card.themeId);
  const activeCaption = card.captions[platform];
  const filename = `gb-pack-${todayIso}-${card.slotId}-${DAILY_PACK_FORMATS[format].width}x${DAILY_PACK_FORMATS[format].height}.png`;

  const handleDownload = async () => {
    if (!canvasRef.current || card.status !== 'ready') return;
    setBusyAction('download');
    try {
      const blob = await canvasToPngBlob(canvasRef.current);
      if (blob) triggerBlobDownload(blob, filename);
    } finally {
      setBusyAction(null);
    }
  };

  const handleShare = async () => {
    if (!canvasRef.current || card.status !== 'ready') return;
    setBusyAction('share');
    try {
      const blob = await canvasToPngBlob(canvasRef.current);
      if (blob) {
        await shareOrDownloadPng(blob, filename, `${card.time} ${card.title}`, activeCaption);
      }
    } finally {
      setBusyAction(null);
    }
  };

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
          <p className="mt-0.5 truncate text-xs text-zinc-500">
            {theme.label} · {card.layoutVariant === 'hero_center' ? 'Hero' : 'Editorial'}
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
          className={`block w-full h-auto ${format === 'tiktok' ? 'aspect-[9/16]' : 'aspect-[4/5]'}`}
        />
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

          {/* Card action buttons */}
          <div className="grid grid-cols-2 gap-1.5">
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
              <span>Download PNG</span>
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
  const canvasMapRef = useRef<Partial<Record<DailyPackSlotId, HTMLCanvasElement | null>>>({});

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
    // Per-card shuffle: re-roll only the slots that were individually shuffled.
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

  const registerCanvas = useCallback((slotId: DailyPackSlotId, el: HTMLCanvasElement | null) => {
    canvasMapRef.current[slotId] = el;
  }, []);

  const handleShuffleSlot = useCallback((card: DailyPackCardData) => {
    setSlotSeeds((prev) => ({...prev, [card.slotId]: (prev[card.slotId] ?? 0) + 1}));
    setThemeOverrides((prev) => ({...prev, [card.slotId]: nextThemeId(card.themeId)}));
    setLayoutOverrides((prev) => ({...prev, [card.slotId]: nextLayoutVariant(card.layoutVariant)}));
  }, []);

  const handleDownloadAll = async () => {
    setDownloadingAll(true);
    try {
      const dim = DAILY_PACK_FORMATS[format];
      for (const card of cards) {
        if (card.status !== 'ready') continue;
        const canvas = canvasMapRef.current[card.slotId];
        if (!canvas) continue;
        const blob = await canvasToPngBlob(canvas);
        if (blob) {
          triggerBlobDownload(blob, `gb-pack-${todayIso}-${card.slotId}-${dim.width}x${dim.height}.png`);
          await new Promise((r) => window.setTimeout(r, 250));
        }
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
            5 finished posts checked against live catalogue prices. No repeats within 7 days.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-zinc-300 bg-white p-0.5">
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
            onRegisterCanvas={registerCanvas}
          />
        ))}
      </div>
    </section>
  );
}
