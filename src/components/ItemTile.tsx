import {useEffect, useMemo, useRef, useState} from 'react';
import {matchItemTile, type TileDefinition} from '../data/tileLibrary';
import {useInView} from '../hooks/useIntersectionObserver';
import {
  buildRepoFallbackUrl,
  hasImageFailed,
  markHotlinkFailed,
  resolveFallbackImageSrc,
  resolveProductImageSrc,
  useDataSaverImages,
  useProductImage,
} from '../lib/productImages';
import type {CategoryKey, ShopKey} from '../types/grocery';

interface ItemTileProps {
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

const SIZE_MAP = {
  xs: 'h-9 w-9 rounded-lg p-1',
  sm: 'h-11 w-11 rounded-xl p-1.5',
  md: 'h-14 w-14 rounded-2xl p-2',
  lg: 'h-16 w-16 rounded-2xl p-2',
  xl: 'h-20 w-20 rounded-2xl p-2.5',
  card: 'w-full h-36 sm:h-40 lg:h-44 rounded-xl p-2',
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
}: ItemTileProps) {
  const {tile} = useMemo(() => {
    if (tileOverride) return {tile: tileOverride};
    return matchItemTile(name, category);
  }, [name, category, tileOverride]);

  const dataSaverImages = useDataSaverImages();
  const photosBlocked = dataSaverImages && !forceLoad;

  const [containerRef, inView] = useInView<HTMLDivElement>({
    rootMargin: '300px',
    disabled: priority,
  });

  const hasExplicitFields = Boolean(
    resolveProductImageSrc(imageWeb, store) ||
      resolveProductImageSrc(imageUrl, store) ||
      resolveProductImageSrc(image, store)
  );

  const explicitCandidates = useMemo<string[]>(() => {
    const list: string[] = [];
    const seen = new Set<string>();
    const add = (raw: string | undefined) => {
      const resolved = resolveProductImageSrc(raw, store);
      if (!resolved) return;
      if (seen.has(resolved) || hasImageFailed(resolved)) return;
      seen.add(resolved);
      list.push(resolved);
    };
    add(imageWeb);
    add(imageUrl);
    add(image);
    return list;
  }, [imageWeb, imageUrl, image, store]);

  const imgRef = useRef<HTMLImageElement | null>(null);
  const attemptedSrcsRef = useRef<Set<string>>(new Set());
  const [explicitIndex, setExplicitIndex] = useState(0);
  const [explicitExhausted, setExplicitExhausted] = useState(false);
  const [imgLoaded, setImgLoaded] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);
  const [fallbackFailed, setFallbackFailed] = useState(false);
  const [tier, setTier] = useState<1 | 2>(1);

  const usingExplicit =
    hasExplicitFields &&
    !explicitExhausted &&
    explicitIndex < explicitCandidates.length;

  const {imageUrl: resolvedImageUrl, cacheKey} = useProductImage(
    name,
    store,
    undefined,
    Boolean(tileOverride) ||
      (!inView && !priority) ||
      photosBlocked ||
      usingExplicit,
    priority
  );

  const ownCandidateUrl = useMemo<string | null>(() => {
    if (usingExplicit) {
      return explicitCandidates[explicitIndex] ?? null;
    }
    const normalized = resolveProductImageSrc(resolvedImageUrl, store);
    if (!normalized || hasImageFailed(normalized)) return null;
    return normalized;
  }, [
    usingExplicit,
    explicitCandidates,
    explicitIndex,
    resolvedImageUrl,
    store,
  ]);

  const resolvedFallbackUrl = useMemo<string | null>(() => {
    if (fallbackFailed) return null;
    const normalized = resolveFallbackImageSrc(fallbackImage);
    if (!normalized || hasImageFailed(normalized)) return null;
    return normalized;
  }, [fallbackImage, fallbackFailed]);

  const usingFallback = Boolean(!ownCandidateUrl && resolvedFallbackUrl && !fallbackFailed);

  const tier2RepoUrl = useMemo(() => {
    if (usingFallback || !ownCandidateUrl || !store) return null;
    const candidate = buildRepoFallbackUrl(store, ownCandidateUrl);
    if (!candidate || candidate === ownCandidateUrl || hasImageFailed(candidate)) {
      return null;
    }
    return candidate;
  }, [usingFallback, ownCandidateUrl, store]);

  const activeImageSrc = useMemo(() => {
    if (ownCandidateUrl) {
      if (tier === 2 && tier2RepoUrl) return tier2RepoUrl;
      return ownCandidateUrl;
    }
    if (usingFallback && resolvedFallbackUrl) {
      return resolvedFallbackUrl;
    }
    return null;
  }, [ownCandidateUrl, tier, tier2RepoUrl, usingFallback, resolvedFallbackUrl]);

  useEffect(() => {
    setExplicitIndex(0);
    setExplicitExhausted(false);
    setImgFailed(false);
    setFallbackFailed(false);
    setTier(1);
    setImgLoaded(false);
    attemptedSrcsRef.current.clear();
  }, [imageWeb, imageUrl, image, fallbackImage, store]);

  useEffect(() => {
    if (resolvedImageUrl && !usingExplicit && !usingFallback && !fallbackFailed) {
      setImgFailed(false);
      setTier(1);
      setImgLoaded(false);
    }
  }, [resolvedImageUrl, usingExplicit, usingFallback, fallbackFailed]);

  useEffect(() => {
    const img = imgRef.current;
    if (
      !photosBlocked &&
      inView &&
      activeImageSrc &&
      img &&
      img.getAttribute('src') === activeImageSrc &&
      img.complete &&
      img.naturalWidth > 0
    ) {
      setImgLoaded(true);
    } else {
      setImgLoaded(false);
    }
  }, [activeImageSrc, inView, photosBlocked]);

  const showPhoto =
    !photosBlocked &&
    inView &&
    Boolean(activeImageSrc) &&
    !imgFailed &&
    !tileOverride;
  const isCard = size === 'card';
  const dims = IMAGE_DIMENSIONS[size];

  const handleImageError = () => {
    if (activeImageSrc) {
      // One-time guard per URL so an errored image can never trigger a retry loop
      if (attemptedSrcsRef.current.has(activeImageSrc) && usingFallback) {
        setFallbackFailed(true);
        setImgFailed(true);
        setImgLoaded(false);
        return;
      }
      attemptedSrcsRef.current.add(activeImageSrc);
      markHotlinkFailed(activeImageSrc, undefined);
    }
    if (usingFallback) {
      setFallbackFailed(true);
      setImgFailed(true);
      setImgLoaded(false);
      return;
    }
    if (tier === 1 && tier2RepoUrl) {
      setTier(2);
      setImgLoaded(false);
      return;
    }
    if (ownCandidateUrl) {
      markHotlinkFailed(
        ownCandidateUrl,
        usingExplicit ? undefined : cacheKey
      );
    }
    if (usingExplicit) {
      if (explicitIndex + 1 < explicitCandidates.length) {
        setExplicitIndex((idx) => idx + 1);
      } else {
        setExplicitExhausted(true);
      }
      setTier(1);
      setImgLoaded(false);
      return;
    }
    if (!resolvedFallbackUrl) {
      setImgFailed(true);
    }
    setImgLoaded(false);
  };

  return (
    <div
      ref={containerRef}
      title={showPhoto && imgLoaded ? name : tile.label}
      aria-label={
        showPhoto && imgLoaded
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
      className={`relative overflow-hidden shrink-0 inline-flex items-center justify-center ${
        showPhoto && imgLoaded
          ? 'bg-white dark:bg-zinc-100 ring-1 ring-black/5 dark:ring-white/10'
          : 'bg-[var(--tile-bg)] dark:bg-[var(--tile-dark-bg)]'
      } transition-transform duration-150 motion-reduce:transition-none ${SIZE_MAP[size]} ${className}`}
    >
      {(inView || priority) && (
        <svg
          viewBox="0 0 64 64"
          className={`${
            isCard ? 'h-20 w-20 sm:h-24 sm:w-24' : 'h-full w-full'
          } overflow-visible transition-opacity duration-150 motion-reduce:transition-none ${
            showPhoto && imgLoaded ? 'opacity-0' : 'opacity-100'
          }`}
          aria-hidden="true"
        >
          {tile.renderArt()}
        </svg>
      )}

      {showPhoto && activeImageSrc && (
        <img
          ref={imgRef}
          src={activeImageSrc}
          alt={name}
          width={dims.width}
          height={dims.height}
          loading={priority ? 'eager' : 'lazy'}
          decoding="async"
          fetchPriority={priority ? 'high' : 'auto'}
          referrerPolicy="no-referrer"
          onLoad={(e) => {
            if (e.currentTarget.naturalWidth === 0) {
              handleImageError();
            } else {
              setImgLoaded(true);
            }
          }}
          onError={handleImageError}
          className={`absolute inset-0 h-full w-full object-contain ${
            isCard ? 'p-2 sm:p-2.5' : 'p-1'
          } transition-opacity duration-150 motion-reduce:transition-none ${
            imgLoaded ? 'opacity-100' : 'opacity-0'
          }`}
        />
      )}
    </div>
  );
}
