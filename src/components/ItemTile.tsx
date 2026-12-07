import {useEffect, useMemo, useRef, useState} from 'react';
import {matchItemTile, type TileDefinition} from '../data/tileLibrary';
import {useInView} from '../hooks/useIntersectionObserver';
import {
  getPreferredImageSrc,
  getProxyImageUrl,
  hasImageFailed,
  isHostedProductImageUrl,
  markHotlinkFailed,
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
  card: 'w-full h-36 sm:h-40 lg:h-44 rounded-xl p-2',
} as const;

export function ItemTile({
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
    rootMargin: '300px',
    disabled: priority,
  });

  const hasExplicitFields = Boolean(
    resolveProductImageSrc(imageWeb, store) ||
      resolveProductImageSrc(imageUrl, store) ||
      resolveProductImageSrc(image, store)
  );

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

  const imgRef = useRef<HTMLImageElement | null>(null);
  const [explicitIndex, setExplicitIndex] = useState(0);
  const [explicitExhausted, setExplicitExhausted] = useState(false);
  const [imgLoaded, setImgLoaded] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);
  const [srcMode, setSrcMode] = useState<'auto' | 'direct' | 'proxy'>('auto');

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

  const activeCandidate = useMemo<ImageCandidate | null>(() => {
    if (usingExplicit) {
      return explicitCandidates[explicitIndex] ?? null;
    }
    const normalized = resolveProductImageSrc(resolvedImageUrl, store);
    if (!normalized || hasImageFailed(normalized)) return null;
    return {
      url: normalized,
      allowProxy: !isHostedProductImageUrl(normalized),
    };
  }, [
    usingExplicit,
    explicitCandidates,
    explicitIndex,
    resolvedImageUrl,
    store,
  ]);

  const preferred = useMemo(() => {
    if (!activeCandidate) return null;
    return getPreferredImageSrc(
      activeCandidate.url,
      !activeCandidate.allowProxy
    );
  }, [activeCandidate]);

  const activeImageSrc = useMemo(() => {
    if (!activeCandidate || !preferred) return null;
    if (!activeCandidate.allowProxy) {
      return activeCandidate.url;
    }
    if (srcMode === 'proxy') return getProxyImageUrl(activeCandidate.url);
    if (srcMode === 'direct') return activeCandidate.url;
    return preferred.src;
  }, [activeCandidate, preferred, srcMode]);

  useEffect(() => {
    setExplicitIndex(0);
    setExplicitExhausted(false);
    setImgFailed(false);
    setSrcMode('auto');
    setImgLoaded(false);
  }, [imageWeb, imageUrl, image, store]);

  useEffect(() => {
    if (!usingExplicit) {
      setImgFailed(false);
      setSrcMode('auto');
      setImgLoaded(false);
    }
  }, [resolvedImageUrl, usingExplicit]);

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

  const handleImageError = () => {
    if (
      activeCandidate &&
      activeCandidate.allowProxy &&
      srcMode === 'auto' &&
      preferred
    ) {
      if (preferred.isProxied) {
        setSrcMode('direct');
        setImgLoaded(false);
        return;
      }
      const proxyUrl = getProxyImageUrl(activeCandidate.url);
      if (proxyUrl) {
        setSrcMode('proxy');
        setImgLoaded(false);
        return;
      }
    }
    if (activeImageSrc) {
      markHotlinkFailed(activeImageSrc, undefined);
    }
    if (activeCandidate) {
      markHotlinkFailed(
        activeCandidate.url,
        usingExplicit ? undefined : cacheKey
      );
    }
    if (usingExplicit) {
      if (explicitIndex + 1 < explicitCandidates.length) {
        setExplicitIndex((idx) => idx + 1);
      } else {
        setExplicitExhausted(true);
      }
      setSrcMode('auto');
      setImgLoaded(false);
      return;
    }
    setImgFailed(true);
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
