import {useEffect, useState} from 'react';
import {prepareRelatedProducts} from '../lib/matcher';
import type {IndexedProduct} from '../types/grocery';

/**
 * Returns the catalogue once this product's matches are worked out, or null
 * until then. When the catalogue changes, the old results stay on screen
 * while the new ones are prepared.
 */
export function useRelatedMatches(
  product: IndexedProduct | null,
  catalogue: IndexedProduct[]
): IndexedProduct[] | null {
  const [ready, setReady] = useState<{id: string; catalogue: IndexedProduct[]} | null>(null);

  useEffect(() => {
    if (!product) {
      setReady(null);
      return;
    }
    let cancelled = false;
    let timer = 0;
    // Let the sheet paint before starting.
    const frame = requestAnimationFrame(() => {
      timer = window.setTimeout(() => {
        void prepareRelatedProducts(product, catalogue, () => cancelled).then((done) => {
          if (done && !cancelled) setReady({id: product.id, catalogue});
        });
      }, 0);
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
    };
  }, [product, catalogue]);

  return product && ready?.id === product.id ? ready.catalogue : null;
}
