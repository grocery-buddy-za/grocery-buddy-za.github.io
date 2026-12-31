import {useEffect} from 'react';

/**
 * Marks the current document with `noindex, nofollow` while `active` is true,
 * restoring or removing the meta tag on cleanup.
 */
export function useRobotsNoindex(active: boolean): void {
  useEffect(() => {
    if (!active) return;
    if (typeof document === 'undefined') return;
    const prev = document.querySelector<HTMLMetaElement>('meta[name="robots"]');
    const created = !prev;
    const meta = prev ?? document.createElement('meta');
    const prevContent = prev?.getAttribute('content') ?? null;
    meta.name = 'robots';
    meta.content = 'noindex, nofollow';
    if (created) {
      document.head.appendChild(meta);
    }
    return () => {
      if (created) {
        meta.remove();
      } else if (prevContent !== null) {
        meta.setAttribute('content', prevContent);
      }
    };
  }, [active]);
}
