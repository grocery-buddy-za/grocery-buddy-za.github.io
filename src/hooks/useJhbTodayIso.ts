import {useEffect, useState} from 'react';
import {getJhbTodayIso} from '../lib/format';

/**
 * Returns today's YYYY-MM-DD in Africa/Johannesburg time and automatically
 * refreshes when the SA calendar day rolls over or the tab regains focus.
 */
export function useJhbTodayIso(): string {
  const [todayIso, setTodayIso] = useState<string>(() => getJhbTodayIso());

  useEffect(() => {
    if (typeof window === 'undefined') return;
    let timerId = 0;

    const syncAndSchedule = () => {
      const nowMs = Date.now();
      const next = getJhbTodayIso(nowMs);
      setTodayIso((prev) => (prev === next ? prev : next));

      // Africa/Johannesburg is permanently UTC+2 (no DST).
      const jhbNowMs = nowMs + 2 * 60 * 60 * 1000;
      const msInDay = 86_400_000;
      const msUntilNextJhbMidnight = msInDay - (jhbNowMs % msInDay) + 1000;
      window.clearTimeout(timerId);
      timerId = window.setTimeout(
        syncAndSchedule,
        Math.min(Math.max(msUntilNextJhbMidnight, 60_000), msInDay)
      );
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        syncAndSchedule();
      }
    };

    syncAndSchedule();
    window.addEventListener('focus', syncAndSchedule);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.clearTimeout(timerId);
      window.removeEventListener('focus', syncAndSchedule);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  return todayIso;
}
