import {Check, Image as ImageIcon, Plus, Share2} from 'lucide-react';
import {useEffect, useMemo, useRef, useState} from 'react';
import {matchItemTile, type TileDefinition} from '../data/tileLibrary';
import {useInView} from '../hooks/useIntersectionObserver';
import {formatZar, getShopInfo} from '../lib/format';
import {t, tFormat} from '../lib/i18n';
import {acquireImageLoadSlot} from '../lib/imageLoadQueue';
import {isImageUrlSizeCompatible} from '../lib/imageMatching';
import {
  markOnlineImageFailed,
  PLACEHOLDER_PNG_URL,
  useOnlineProductImage,
} from '../lib/onlineImageIndex';
import {
  getPreferredImageSrc,
  getProxyImageUrl,
  hasImageFailed,
  isHostedProductImageUrl,
  isStoreManifestLoaded,
  markHotlinkFailed,
  resolveProductImageSrc,
  useDataSaverImages,
  useProductImage,
} from '../lib/productImages';
import type {CategoryKey, LanguageCode, ShopKey} from '../types/grocery';

export interface ItemTileCompareSummary {
  language?: LanguageCode;
  cheapestStore: ShopKey;
  cheapestPrice: number;
  wasPrice?: number;
  sizeLabel?: string;
  otherStores?: Array<{store: ShopKey; price: number}>;
  inListQty?: number;
  onShare?: () => void;
  onAddToList?: () => void;
}

interface ItemTileProps {
  id?: string;
  barcode?: string;
  eans?: string[];
  name: string;
  category?: CategoryKey;
  store?: ShopKey;
  image?: string;
  imageWeb?: string;
  imageUrl?: string;
  fallbackImage?: string | null;
  tileOverride?: TileDefinition;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | 'card';
  priority?: boolean;
  forceLoad?: boolean;
  className?: string;
  compareSummary?: ItemTileCompareSummary;
}

interface ImageCandidate {
  url: string;
  allowProxy: boolean;
}

const SIZE_MAP = {
  xs: 'h-9 w-9 rounded-lg p-1',
  sm: 'h-11 w-11 rounded-xl p-1.5',
  md: 'h-14 w-14 rounded-2xl p-2',
  lg: 'h-16 w-16 rounded-2xl p-2',
  xl: 'h-20 w-20 rounded-2xl p-2.5',
  card: 'w-full aspect-square rounded-xl p-2',
} as const;

const IMAGE_DIMENSIONS: Record<
  NonNullable<ItemTileProps['size']>,
  {width: number; height: number}
> = {
  xs: {width: 36, height: 36},
  sm: {width: 44, height: 44},
  md: {width: 56, height: 56},
  lg: {width: 64, height: 64},
  xl: {width: 80, height: 80},
  card: {width: 176, height: 176},
};

export function ItemTile({
  id,
  barcode,
  eans,
  name,
  category,
  store,
  image,
  imageWeb,
  imageUrl,
  fallbackImage,
  tileOverride,
  size = 'md',
  priority = false,
  forceLoad = false,
  className = '',
  compareSummary,
}: ItemTileProps) {
  const {tile} = useMemo(() => {
    if (tileOverride) return {tile: tileOverride};
    return matchItemTile(name, category);
  }, [name, category, tileOverride]);

  const dataSaverImages = useDataSaverImages();
  const photosBlocked = dataSaverImages && !forceLoad;

  const [containerRef, inView] = useInView<HTMLDivElement>({
    rootMargin: '200px',
    disabled: priority,
  });

  const isStoreProduct = Boolean(store) && !tileOverride;
  const shouldLoad = isStoreProduct && !photosBlocked && (inView || priority);

  // RULE 1 (Primary): existing explicit URLs / hotlinks + product-images.json manifest
  const explicitCandidates = useMemo<ImageCandidate[]>(() => {
    const list: ImageCandidate[] = [];
    const seen = new Set<string>();
    const add = (raw: string | undefined, allowProxy: boolean) => {
      const resolved = resolveProductImageSrc(raw, store);
      if (!resolved) return;
      if (seen.has(resolved) || hasImageFailed(resolved)) return;
      if (!isImageUrlSizeCompatible(name, resolved)) return;
      seen.add(resolved);
      list.push({
        url: resolved,
        allowProxy: allowProxy && !isHostedProductImageUrl(resolved),
      });
    };
    add(imageWeb, false);
    add(imageUrl, true);
    add(image, true);
    if (fallbackImage) {
      add(fallbackImage, true);
    }
    return list;
  }, [imageWeb, imageUrl, image, fallbackImage, name, store]);

  const [explicitIndex, setExplicitIndex] = useState(0);
  const [explicitExhausted, setExplicitExhausted] = useState(false);
  const [primaryManifestFailed, setPrimaryManifestFailed] = useState(false);
  const [srcMode, setSrcMode] = useState<'auto' | 'direct' | 'proxy'>('auto');
  const [failedFallbackSrc, setFailedFallbackSrc] = useState<string | null>(null);
  const [imgLoaded, setImgLoaded] = useState(false);

  const hasExplicitCandidate =
    !explicitExhausted && explicitIndex < explicitCandidates.length;

  const {imageUrl: primaryManifestUrl, cacheKey} = useProductImage(
    name,
    store,
    undefined,
    !shouldLoad || hasExplicitCandidate || primaryManifestFailed,
    false
  );

  const primaryManifestCandidate = useMemo<ImageCandidate | null>(() => {
    if (hasExplicitCandidate || primaryManifestFailed) return null;
    const normalized = resolveProductImageSrc(primaryManifestUrl, store);
    if (!normalized || hasImageFailed(normalized)) return null;
    if (!isImageUrlSizeCompatible(name, normalized)) return null;
    return {
      url: normalized,
      allowProxy: !isHostedProductImageUrl(normalized),
    };
  }, [hasExplicitCandidate, primaryManifestFailed, primaryManifestUrl, name, store]);

  const primaryCandidate = hasExplicitCandidate
    ? (explicitCandidates[explicitIndex] ?? null)
    : primaryManifestCandidate;

  const primaryPreferred = useMemo(() => {
    if (!primaryCandidate) return null;
    return getPreferredImageSrc(primaryCandidate.url);
  }, [primaryCandidate]);

  const primarySrc = useMemo(() => {
    if (!primaryCandidate || !primaryPreferred) return null;
    if (!primaryCandidate.allowProxy) return primaryCandidate.url;
    if (srcMode === 'proxy') return getProxyImageUrl(primaryCandidate.url);
    if (srcMode === 'direct') return primaryCandidate.url;
    return primaryPreferred.src;
  }, [primaryCandidate, primaryPreferred, srcMode]);

  // RULE 2 (Secondary fallback ONLY): online shop index is fetched lazily
  // ONLY after Rule 1 finishes with no image OR Rule 1's image fails (onerror).
  const rule1Settled = primaryManifestFailed || isStoreManifestLoaded(store, name);
  const needsFallbackIndex = shouldLoad && !primaryCandidate && rule1Settled;

  const fallbackIndexSrc = useOnlineProductImage(
    {
      id,
      barcode,
      eans,
      name,
      store,
    },
    needsFallbackIndex
  );

  const usingFallbackIndex = needsFallbackIndex;
  const resolvedSrc = primarySrc
    ? primarySrc
    : usingFallbackIndex && fallbackIndexSrc !== failedFallbackSrc
      ? fallbackIndexSrc
      : PLACEHOLDER_PNG_URL;

  const isPlaceholder = !resolvedSrc || resolvedSrc === PLACEHOLDER_PNG_URL;

  // Cap concurrent active image loads to ~6 at a time
  const [slotUrl, setSlotUrl] = useState<string | null>(null);
  const releaseSlotRef = useRef<(() => void) | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    setExplicitIndex(0);
    setExplicitExhausted(false);
    setPrimaryManifestFailed(false);
    setSrcMode('auto');
    setFailedFallbackSrc(null);
    setImgLoaded(false);
  }, [id, barcode, name, store, image, imageWeb, imageUrl, fallbackImage]);

  useEffect(() => {
    releaseSlotRef.current?.();
    releaseSlotRef.current = null;

    if (!shouldLoad || isPlaceholder) {
      setSlotUrl(null);
      return;
    }

    let cancelled = false;
    const targetUrl = resolvedSrc;
    const release = acquireImageLoadSlot(() => {
      if (!cancelled) {
        setSlotUrl(targetUrl);
      }
    });
    releaseSlotRef.current = release;

    return () => {
      cancelled = true;
      release();
      if (releaseSlotRef.current === release) {
        releaseSlotRef.current = null;
      }
    };
  }, [shouldLoad, isPlaceholder, resolvedSrc]);

  const activeImageSrc = isPlaceholder ? PLACEHOLDER_PNG_URL : slotUrl;

  useEffect(() => {
    const img = imgRef.current;
    if (
      isStoreProduct &&
      !isPlaceholder &&
      activeImageSrc &&
      img &&
      img.getAttribute('src') === activeImageSrc &&
      img.complete &&
      img.naturalWidth > 0
    ) {
      setImgLoaded(true);
      releaseSlotRef.current?.();
      releaseSlotRef.current = null;
    } else {
      setImgLoaded(false);
    }
  }, [activeImageSrc, isPlaceholder, isStoreProduct]);

  const isCard = size === 'card';
  const dims = IMAGE_DIMENSIONS[size];
  const imgPaddingClass = isCard ? 'p-2 sm:p-2.5' : 'p-1';

  const handleImageLoad = (e: React.SyntheticEvent<HTMLImageElement>) => {
    if (e.currentTarget.naturalWidth === 0) {
      handleImageError();
      return;
    }
    setImgLoaded(true);
    releaseSlotRef.current?.();
    releaseSlotRef.current = null;
  };

  const handleImageError = () => {
    releaseSlotRef.current?.();
    releaseSlotRef.current = null;

    if (isPlaceholder || !activeImageSrc) return;

    // Rule 1 error handling: try proxy/direct fallback first before moving to next candidate / Rule 2
    if (primaryCandidate && !usingFallbackIndex) {
      if (primaryCandidate.allowProxy && srcMode === 'auto' && primaryPreferred) {
        if (primaryPreferred.isProxied) {
          setSrcMode('direct');
          setImgLoaded(false);
          return;
        }
        const proxyUrl = getProxyImageUrl(primaryCandidate.url);
        if (proxyUrl) {
          setSrcMode('proxy');
          setImgLoaded(false);
          return;
        }
      }
      markHotlinkFailed(activeImageSrc, undefined);
      markHotlinkFailed(
        primaryCandidate.url,
        hasExplicitCandidate ? undefined : cacheKey
      );
      if (hasExplicitCandidate) {
        if (explicitIndex + 1 < explicitCandidates.length) {
          setExplicitIndex((idx) => idx + 1);
        } else {
          setExplicitExhausted(true);
        }
      } else {
        setPrimaryManifestFailed(true);
      }
      setSrcMode('auto');
      setImgLoaded(false);
      return;
    }

    // Rule 2 error handling: mark failed and stop at placeholder (no retry loop)
    markOnlineImageFailed(activeImageSrc);
    setFailedFallbackSrc(activeImageSrc);
    setImgLoaded(false);
  };

  const tileMedia = (
    <div
      ref={containerRef}
      title={isStoreProduct ? name : tile.label}
      aria-label={
        isStoreProduct
          ? `${name} product photo`
          : `${name || tile.label} — ${tile.label} illustrated tile`
      }
      style={
        {
          '--tile-bg': tile.palette.bg,
          '--tile-dark-bg': tile.palette.darkBg,
          '--tile-ring': tile.palette.ring,
        } as React.CSSProperties
      }
      className={`relative overflow-hidden shrink-0 inline-flex items-center justify-center aspect-square ${
        isStoreProduct && imgLoaded
          ? 'bg-white dark:bg-zinc-100 ring-1 ring-black/5 dark:ring-white/10'
          : 'bg-zinc-100 dark:bg-zinc-800'
      } transition-transform duration-150 motion-reduce:transition-none ${SIZE_MAP[size]} ${className}`}
    >
      {!isStoreProduct && (inView || priority) && (
        <svg
          viewBox="0 0 64 64"
          className={`${
            isCard ? 'h-20 w-20 sm:h-24 sm:w-24' : 'h-full w-full'
          } overflow-visible`}
          aria-hidden="true"
        >
          {tile.renderArt()}
        </svg>
      )}

      {isStoreProduct && isPlaceholder && (
        <ImageIcon
          className={`${
            isCard ? 'h-8 w-8' : 'h-5 w-5'
          } text-zinc-400 dark:text-zinc-500`}
          aria-hidden="true"
        />
      )}

      {isStoreProduct && !isPlaceholder && activeImageSrc && (
        <img
          ref={imgRef}
          src={activeImageSrc}
          alt={name}
          width={dims.width}
          height={dims.height}
          loading={priority ? 'eager' : 'lazy'}
          fetchPriority={priority ? 'high' : undefined}
          decoding="async"
          referrerPolicy="no-referrer"
          onLoad={handleImageLoad}
          onError={handleImageError}
          className={`absolute inset-0 h-full w-full object-contain rounded-lg ${imgPaddingClass} transition-opacity duration-150 motion-reduce:transition-none ${
            imgLoaded ? 'opacity-100' : 'opacity-0'
          }`}
        />
      )}
    </div>
  );

  if (!compareSummary) {
    return tileMedia;
  }

  const lang = compareSummary.language || 'en';
  const shopLabel = getShopInfo(compareSummary.cheapestStore).label;
  const sortedOthers = (compareSummary.otherStores || [])
    .filter(
      (o) =>
        o.store !== compareSummary.cheapestStore &&
        Number.isFinite(o.price) &&
        o.price > 0
    )
    .sort((a, b) => a.price - b.price);
  const hasMultipleShops = sortedOthers.length > 0;
  const dearestPrice = hasMultipleShops
    ? Math.max(...sortedOthers.map((o) => o.price))
    : compareSummary.cheapestPrice;
  const savingVsDearest = hasMultipleShops
    ? dearestPrice - compareSummary.cheapestPrice
    : 0;
  const alsoText = hasMultipleShops
    ? sortedOthers
        .slice(0, 3)
        .map((o) => `${getShopInfo(o.store).label} ${formatZar(o.price)}`)
        .join(' · ')
    : '';
  const inListQty = compareSummary.inListQty || 0;
  const inList = inListQty > 0;

  return (
    <div className="flex flex-col justify-between rounded-2xl bg-[var(--gb-surface)] p-3 sm:p-4 shadow-[0_2px_10px_rgba(15,23,42,0.05)] dark:shadow-none">
      <div>
        <div className="flex items-start gap-3">
          {tileMedia}
          <div className="min-w-0 flex-1">
            <h3 className="line-clamp-2 text-sm font-medium leading-snug text-[var(--gb-text)]">
              {name}
            </h3>
            {compareSummary.sizeLabel && (
              <p className="mt-0.5 text-xs text-[var(--gb-text-muted)]">
                {compareSummary.sizeLabel}
              </p>
            )}
          </div>
        </div>

        <div className="mt-3">
          <p className="text-xs font-medium text-[var(--gb-text-muted)]">
            {hasMultipleShops
              ? tFormat(lang, 'card_cheapest_at', {store: shopLabel})
              : shopLabel}
          </p>
          {typeof compareSummary.wasPrice === 'number' &&
            Number.isFinite(compareSummary.wasPrice) &&
            compareSummary.wasPrice > compareSummary.cheapestPrice && (
              <p className="mt-1 text-xs text-[var(--gb-text-muted)] line-through tabular-nums">
                {tFormat(lang, 'card_was_price', {
                  price: formatZar(compareSummary.wasPrice),
                })}
              </p>
            )}
          <p className="gb-price mt-0.5 text-[28px] leading-tight font-medium tracking-tight text-[var(--gb-text)] tabular-nums">
            {formatZar(compareSummary.cheapestPrice)}
          </p>
          {typeof compareSummary.wasPrice === 'number' &&
            Number.isFinite(compareSummary.wasPrice) &&
            compareSummary.wasPrice > compareSummary.cheapestPrice && (
              <p className="mt-1 text-xs font-medium text-[var(--gb-savings)] tabular-nums">
                {tFormat(lang, 'card_save_amount', {
                  amount: formatZar(
                    compareSummary.wasPrice - compareSummary.cheapestPrice
                  ),
                })}
              </p>
            )}
          {hasMultipleShops && savingVsDearest > 0 && (
            <p className="mt-1 text-xs font-medium text-[var(--gb-savings)] tabular-nums">
              {tFormat(lang, 'card_save_vs_dearest', {
                amount: formatZar(savingVsDearest),
              })}
            </p>
          )}
          {hasMultipleShops && alsoText && (
            <p className="mt-1 line-clamp-1 text-xs text-[var(--gb-text-muted)] tabular-nums">
              {tFormat(lang, 'card_also_at', {stores: alsoText})}
            </p>
          )}
        </div>
      </div>

      {(compareSummary.onShare || compareSummary.onAddToList) && (
        <div className="mt-3 flex flex-col gap-2 pt-1">
          {compareSummary.onAddToList && (
            <button
              type="button"
              onClick={compareSummary.onAddToList}
              className={`inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-colors duration-150 motion-reduce:transition-none cursor-pointer ${
                inList
                  ? 'bg-[var(--gb-savings)] text-[var(--gb-on-brand)] hover:opacity-95'
                  : 'bg-[var(--gb-brand)] text-[var(--gb-on-brand)] hover:bg-[var(--gb-brand-hover)]'
              }`}
            >
              {inList ? (
                <>
                  <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{tFormat(lang, 'card_added_qty', {qty: inListQty})}</span>
                </>
              ) : (
                <>
                  <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{t(lang, 'card_add_to_list')}</span>
                </>
              )}
            </button>
          )}
          {compareSummary.onShare && (
            <button
              type="button"
              onClick={compareSummary.onShare}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl bg-[var(--gb-surface-alt)] px-3 py-2 text-xs font-semibold text-[var(--gb-text)] transition-opacity duration-150 motion-reduce:transition-none hover:opacity-85 cursor-pointer"
            >
              <Share2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{t(lang, 'card_share')}</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
