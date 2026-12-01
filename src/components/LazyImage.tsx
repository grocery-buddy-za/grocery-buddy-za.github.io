import {useEffect, useRef, useState} from 'react';
import {useInView} from '../hooks/useIntersectionObserver';

interface LazyImageProps {
  src: string;
  alt: string;
  className?: string;
  containerClassName?: string;
  rootMargin?: string;
  priority?: boolean;
  referrerPolicy?: React.HTMLAttributeReferrerPolicy;
  onError?: () => void;
}

export function LazyImage({
  src,
  alt,
  className = '',
  containerClassName = '',
  rootMargin = '400px',
  priority = false,
  referrerPolicy = 'no-referrer',
  onError,
}: LazyImageProps) {
  const [containerRef, inView] = useInView<HTMLDivElement>({
    rootMargin,
    disabled: priority,
  });
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    setLoaded(false);
    const img = imgRef.current;
    if (inView && img && img.complete && img.naturalWidth > 0) {
      setLoaded(true);
    }
  }, [src, inView]);

  return (
    <div
      ref={containerRef}
      className={`relative overflow-hidden ${containerClassName}`}
    >
      {!loaded && (
        <div
          aria-hidden="true"
          className="absolute inset-0 animate-pulse bg-zinc-100 dark:bg-zinc-800 rounded-lg"
        />
      )}
      {inView && (
        <img
          ref={imgRef}
          src={src}
          alt={alt}
          loading="eager"
          decoding="async"
          fetchPriority={priority ? 'high' : 'auto'}
          referrerPolicy={referrerPolicy}
          onLoad={(e) => {
            if (e.currentTarget.naturalWidth === 0) {
              onError?.();
            } else {
              setLoaded(true);
            }
          }}
          onError={onError}
          className={`${className} transition-opacity duration-150 motion-reduce:transition-none ${
            loaded ? 'opacity-100' : 'opacity-0'
          }`}
        />
      )}
    </div>
  );
}
