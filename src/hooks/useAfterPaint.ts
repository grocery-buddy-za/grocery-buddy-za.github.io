import {useEffect, useState} from 'react';

/** True once the screen has had a chance to paint for this id. */
export function useAfterPaint(id: string | undefined): boolean {
  const [readyId, setReadyId] = useState<string | null>(null);
  useEffect(() => {
    if (!id) {
      setReadyId(null);
      return;
    }
    let timer = 0;
    const frame = requestAnimationFrame(() => {
      timer = window.setTimeout(() => setReadyId(id), 0);
    });
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
    };
  }, [id]);
  return Boolean(id) && readyId === id;
}
