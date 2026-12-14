import {useEffect, useMemo, useRef, useState} from 'react';
import {matchItemTile, type TileDefinition} from '../data/tileLibrary';
import {useInView} from '../hooks/useIntersectionObserver';
import {
  markOnlineImageFailed,
  PLACEHOLDER_PNG_URL,
  useOnlineProductImage,
} from '../lib/onlineImageIndex';
import {useDataSaverImages} from '../lib/productImages';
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
    rootMargin: '300px',
    disabled: priority,
  });

  const isStoreProduct = Boolean(store) && !tileOverride;
  const shouldLoadOnlineImage =
    isStoreProduct && !photosBlocked && (inView || priority);

  const onlineImageSrc = useOnlineProductImage(
    {
      id,
      barcode,
      eans,
      name,
      store,
      image,
      image_web: imageWeb,
      image_url: imageUrl,
    },
    shouldLoadOnlineImage
  );

  const imgRef = useRef<HTMLImageElement | null>(null);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const [imgLoaded, setImgLoaded] = useState(false);

  const activeImageSrc =
    isStoreProduct && failedSrc !== onlineImageSrc
      ? onlineImageSrc
      : PLACEHOLDER_PNG_URL;

  const isPlaceholder = activeImageSrc === PLACEHOLDER_PNG_URL;

  useEffect(() => {
    setFailedSrc(null);
    setImgLoaded(false);
  }, [id, barcode, name, store, image, imageWeb, imageUrl]);

  useEffect(() => {
    const img = imgRef.current;
    if (
      isStoreProduct &&
      !isPlaceholder &&
      img &&
      img.getAttribute('src') === activeImageSrc &&
      img.complete &&
      img.naturalWidth > 0
    ) {
      setImgLoaded(true);
    } else {
      setImgLoaded(false);
    }
  }, [activeImageSrc, isPlaceholder, isStoreProduct]);

  const isCard = size === 'card';
  const dims = IMAGE_DIMENSIONS[size];
  const imgPaddingClass = isCard ? 'p-2 sm:p-2.5' : 'p-1';

  const handleImageError = () => {
    if (activeImageSrc === PLACEHOLDER_PNG_URL) return;
    markOnlineImageFailed(activeImageSrc);
    setFailedSrc(activeImageSrc);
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
          referrerPolicy="no-referrer"
          className={`absolute inset-0 h-full w-full object-contain rounded-lg ${imgPaddingClass}`}
        />
      )}

      {isStoreProduct && (
        <img
          ref={imgRef}
          src={activeImageSrc}
          alt={name}
          width={dims.width}
          height={dims.height}
          loading={priority ? 'eager' : 'lazy'}
          fetchPriority={priority ? 'high' : 'auto'}
          decoding="async"
          referrerPolicy="no-referrer"
          onLoad={(e) => {
            if (e.currentTarget.naturalWidth === 0) {
              handleImageError();
            } else {
              setImgLoaded(true);
            }
          }}
          onError={handleImageError}
          className={`absolute inset-0 h-full w-full object-contain rounded-lg ${imgPaddingClass} transition-opacity duration-150 motion-reduce:transition-none ${
            isPlaceholder || imgLoaded ? 'opacity-100' : 'opacity-0'
          }`}
        />
      )}
    </div>
  );
}
