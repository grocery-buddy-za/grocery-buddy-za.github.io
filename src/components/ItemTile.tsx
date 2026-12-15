import {useEffect, useMemo, useRef, useState} from 'react';
import {matchItemTile, type TileDefinition} from '../data/tileLibrary';
import {useInView} from '../hooks/useIntersectionObserver';
import {acquireImageLoadSlot} from '../lib/imageLoadQueue';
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
import type {CategoryKey, ShopKey} from '../types/grocery';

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
  tileOverride,
  size = 'md',
  priority = false,
  forceLoad = false,
  className = '',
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
      seen.add(resolved);
      list.push({
        url: resolved,
        allowProxy: allowProxy && !isHostedProductImageUrl(resolved),
      });
    };
    add(imageWeb, false);
    add(imageUrl, true);
    add(image, true);
    return list;
  }, [imageWeb, imageUrl, image, store]);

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
    return {
      url: normalized,
      allowProxy: !isHostedProductImageUrl(normalized),
    };
  }, [hasExplicitCandidate, primaryManifestFailed, primaryManifestUrl, store]);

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
  const rule1Settled = primaryManifestFailed || isStoreManifestLoaded(store);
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
  }, [id, barcode, name, store, image, imageWeb, imageUrl]);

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

  return (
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

      {isStoreProduct && !isPlaceholder && !imgLoaded && (
        <img
          src={PLACEHOLDER_PNG_URL}
          alt=""
          aria-hidden="true"
          width={dims.width}
          height={dims.height}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          className={`absolute inset-0 h-full w-full object-contain rounded-lg ${imgPaddingClass}`}
        />
      )}

      {isStoreProduct && activeImageSrc && (
        <img
          ref={imgRef}
          src={activeImageSrc}
          alt={name}
          width={dims.width}
          height={dims.height}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onLoad={handleImageLoad}
          onError={handleImageError}
          className={`absolute inset-0 h-full w-full object-contain rounded-lg ${imgPaddingClass} transition-opacity duration-150 motion-reduce:transition-none ${
            isPlaceholder || imgLoaded ? 'opacity-100' : 'opacity-0'
          }`}
        />
      )}
    </div>
  );
}
