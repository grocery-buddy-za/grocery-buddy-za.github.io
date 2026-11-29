import {useEffect, useRef, useState, type RefObject} from 'react';

export interface UseInViewOptions {
  rootMargin?: string;
  threshold?: number;
  triggerOnce?: boolean;
  disabled?: boolean;
}

type ObserverCallback = (entry: IntersectionObserverEntry) => void;

interface PooledObserver {
  observer: IntersectionObserver;
  callbacks: Map<Element, ObserverCallback>;
}

const observerPool = new Map<string, PooledObserver>();

function getPooledObserver(
  rootMargin: string,
  threshold: number
): PooledObserver | null {
  if (typeof window === 'undefined' || typeof IntersectionObserver === 'undefined') {
    return null;
  }

  const poolKey = `${rootMargin}::${threshold}`;
  const existing = observerPool.get(poolKey);
  if (existing) return existing;

  const callbacks = new Map<Element, ObserverCallback>();
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        const cb = callbacks.get(entry.target);
        if (cb) {
          cb(entry);
        }
      }
    },
    {rootMargin, threshold}
  );

  const pooled: PooledObserver = {observer, callbacks};
  observerPool.set(poolKey, pooled);
  return pooled;
}

function observeTarget(
  element: Element,
  rootMargin: string,
  threshold: number,
  callback: ObserverCallback
): () => void {
  const pooled = getPooledObserver(rootMargin, threshold);
  if (!pooled) {
    return () => {};
  }

  pooled.callbacks.set(element, callback);
  pooled.observer.observe(element);

  return () => {
    pooled.callbacks.delete(element);
    pooled.observer.unobserve(element);
    if (pooled.callbacks.size === 0) {
      pooled.observer.disconnect();
      observerPool.delete(`${rootMargin}::${threshold}`);
    }
  };
}

export function useInView<T extends Element = HTMLDivElement>({
  rootMargin = '250px',
  threshold = 0,
  triggerOnce = true,
  disabled = false,
}: UseInViewOptions = {}): [RefObject<T | null>, boolean] {
  const targetRef = useRef<T | null>(null);
  const [inView, setInView] = useState<boolean>(
    () => disabled || typeof IntersectionObserver === 'undefined'
  );

  useEffect(() => {
    if (disabled || typeof IntersectionObserver === 'undefined') {
      setInView(true);
      return;
    }

    if (triggerOnce && inView) {
      return;
    }

    const element = targetRef.current;
    if (!element) return;

    let unobserve: (() => void) | undefined;
    unobserve = observeTarget(element, rootMargin, threshold, (entry) => {
      const visible = entry.isIntersecting || entry.intersectionRatio > 0;
      if (visible) {
        setInView(true);
        if (triggerOnce && unobserve) {
          unobserve();
          unobserve = undefined;
        }
      } else if (!triggerOnce) {
        setInView(false);
      }
    });

    return () => {
      if (unobserve) {
        unobserve();
      }
    };
  }, [disabled, inView, rootMargin, threshold, triggerOnce]);

  return [targetRef, inView];
}
