import {useEffect, useRef, useState} from 'react';
import {useInView} from '../hooks/useIntersectionObserver';
import {PLACEHOLDER_IMAGE_URL} from '../lib/imgUrl';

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
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setLoaded(false);
    setFailed(false);
    const img = imgRef.current;
    if (inView && img && img.complete && img.naturalWidth > 0) {
      setLoaded(true);
    }
  }, [src, inView]);

  const handleError = () => {
    setFailed(true);
    setLoaded(true);
    onError?.();
  };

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
          src={failed ? PLACEHOLDER_IMAGE_URL : src}
          alt={alt}
          loading="eager"
          decoding="async"
          fetchPriority={priority ? 'high' : 'auto'}
          referrerPolicy={referrerPolicy}
          onLoad={(e) => {
            if (e.currentTarget.naturalWidth === 0 && !failed) {
              handleError();
            } else {
              setLoaded(true);
            }
          }}
          onError={() => {
            if (!failed) handleError();
          }}
          className={`${className} transition-opacity duration-150 motion-reduce:transition-none ${
            loaded ? 'opacity-100' : 'opacity-0'
          }`}
        />
      )}
    </div>
  );
}
