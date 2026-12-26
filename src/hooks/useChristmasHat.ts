import {useEffect, useState} from 'react';
import {getNextChristmasHatCheckMs, isChristmasHatActive} from '../lib/seasonalTheme';

/**
 * Evaluates on the shopper's device whether the temporary Christmas hat should
 * be shown, and automatically hides it at 1 January 2027 00:00 SAST even if
 * the app stays open or runs from a cached/installed PWA copy.
 */
export function useChristmasHat(): boolean {
  const [active, setActive] = useState<boolean>(() => isChristmasHatActive());

  useEffect(() => {
    let timerId: number | undefined;

    const scheduleOrHide = () => {
      if (timerId !== undefined) {
        window.clearTimeout(timerId);
        timerId = undefined;
      }
      const now = Date.now();
      const stillActive = isChristmasHatActive(now);
      setActive(stillActive);
      if (!stillActive) return;
      const delay = getNextChristmasHatCheckMs(now);
      if (delay !== null) {
        timerId = window.setTimeout(scheduleOrHide, delay);
      }
    };

    scheduleOrHide();

    const handleVisibilityOrFocus = () => {
      scheduleOrHide();
    };

    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    window.addEventListener('focus', handleVisibilityOrFocus);

    return () => {
      if (timerId !== undefined) {
        window.clearTimeout(timerId);
      }
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.removeEventListener('focus', handleVisibilityOrFocus);
    };
  }, []);

  return active;
}
