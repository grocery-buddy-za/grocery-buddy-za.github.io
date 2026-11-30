import {useEffect, useMemo, useRef, useState} from 'react';
import {matchItemTile, type TileDefinition} from '../data/tileLibrary';
import {useInView} from '../hooks/useIntersectionObserver';
import {
  getProxyImageUrl,
  markHotlinkFailed,
  useProductImage,
} from '../lib/productImages';
import type {CategoryKey, ShopKey} from '../types/grocery';

interface ItemTileProps {
  name: string;
  category?: CategoryKey;
  store?: ShopKey;
  image?: string;
  tileOverride?: TileDefinition;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | 'card';
  priority?: boolean;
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

export function ItemTile({
  name,
  category,
  store,
  image,
  tileOverride,
  size = 'md',
  priority = false,
  className = '',
}: ItemTileProps) {
  const {tile} = useMemo(() => {
    if (tileOverride) return {tile: tileOverride};
    return matchItemTile(name, category);
  }, [name, category, tileOverride]);

  const [containerRef, inView] = useInView<HTMLDivElement>({
    rootMargin: '250px',
    disabled: priority,
  });

  const {imageUrl, cacheKey} = useProductImage(
    name,
    store,
    image,
    Boolean(tileOverride) || !inView
  );

  const imgRef = useRef<HTMLImageElement | null>(null);
  const [imgLoaded, setImgLoaded] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);
  const [triedProxy, setTriedProxy] = useState(false);

  const activeImageSrc = useMemo(() => {
    if (!imageUrl) return null;
    if (triedProxy) {
      return getProxyImageUrl(imageUrl);
    }
    return imageUrl;
  }, [imageUrl, triedProxy]);

  useEffect(() => {
    setImgFailed(false);
    setTriedProxy(false);
    const img = imgRef.current;
    if (inView && imageUrl && img && img.complete && img.naturalWidth > 0) {
      setImgLoaded(true);
    } else {
      setImgLoaded(false);
    }
  }, [imageUrl, inView]);

  const showPhoto = inView && Boolean(activeImageSrc) && !imgFailed && !tileOverride;
  const isCard = size === 'card';

  const handleImageError = () => {
    if (imageUrl && !triedProxy) {
      const proxyUrl = getProxyImageUrl(imageUrl);
      if (proxyUrl) {
        setTriedProxy(true);
        setImgLoaded(false);
        return;
      }
    }
    if (activeImageSrc) {
      markHotlinkFailed(activeImageSrc, undefined);
    }
    if (imageUrl) {
      markHotlinkFailed(imageUrl, cacheKey);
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
          ? 'bg-white'
          : 'bg-[var(--tile-bg)] dark:bg-[var(--tile-dark-bg)]'
      } transition-transform duration-150 ${SIZE_MAP[size]} ${className}`}
    >
      {inView && (
        <svg
          viewBox="0 0 64 64"
          className={`${
            isCard ? 'h-20 w-20 sm:h-24 sm:w-24' : 'h-full w-full'
          } overflow-visible transition-opacity duration-150 ${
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
          fetchPriority={priority ? 'high' : 'low'}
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
          } transition-opacity duration-200 ${
            imgLoaded ? 'opacity-100' : 'opacity-0'
          }`}
        />
      )}
    </div>
  );
}
