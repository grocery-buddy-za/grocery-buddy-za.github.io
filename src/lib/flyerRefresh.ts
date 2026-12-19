import type {ShopKey} from '../types/grocery';
import type {StoreFlyerSlide} from './storeFlyers';

export const FLYER_REFRESH_INTERVAL_MS = 6 * 60 * 60 * 1000; // 6 hours
export const FLYER_DISK_CACHE_MAX_AGE_MS = 24 * 60 * 60 * 1000; // 24 hours
export const FLYER_INITIAL_WARMUP_DELAY_MS = 5_000;
export const FLYER_DISK_CACHE_PATH = '/tmp/gbza-live-flyers-cache.json';

export interface LiveFlyerEntry {
  storeKey: ShopKey;
  store: string;
  title: string;
  validLabel: string;
  url: string;
  color: string;
  image?: string;
  expiresOn?: string;
  flyers?: StoreFlyerSlide[];
  source: 'live';
}

export interface LiveFlyerCacheSnapshot {
  refreshedAt: string;
  nextRefreshAt: string;
  catalogues: LiveFlyerEntry[];
}

export interface StoreCataloguesApiResponse {
  catalogues?: LiveFlyerEntry[];
  refreshedAt?: string | null;
  nextRefreshAt?: string | null;
  refreshing?: boolean;
  cached?: boolean;
}

export function computeFlyerSchedule(
  refreshedAtMs: number,
  intervalMs: number = FLYER_REFRESH_INTERVAL_MS
): {refreshedAtIso: string; nextRefreshAtIso: string; expiresAtMs: number} {
  const safeMs =
    Number.isFinite(refreshedAtMs) && refreshedAtMs > 0
      ? refreshedAtMs
      : Date.now();
  const safeInterval = Math.max(60_000, intervalMs);
  const expiresAtMs = safeMs + safeInterval;
  return {
    refreshedAtIso: new Date(safeMs).toISOString(),
    nextRefreshAtIso: new Date(expiresAtMs).toISOString(),
    expiresAtMs,
  };
}

export function isValidLiveFlyerSnapshot(
  raw: unknown,
  nowMs: number = Date.now(),
  maxAgeMs: number = FLYER_DISK_CACHE_MAX_AGE_MS
): raw is LiveFlyerCacheSnapshot {
  if (!raw || typeof raw !== 'object') return false;
  const candidate = raw as Partial<LiveFlyerCacheSnapshot>;
  if (typeof candidate.refreshedAt !== 'string') return false;
  const refreshedMs = Date.parse(candidate.refreshedAt);
  if (!Number.isFinite(refreshedMs)) return false;
  if (nowMs - refreshedMs > maxAgeMs) return false;
  if (!Array.isArray(candidate.catalogues) || candidate.catalogues.length === 0) {
    return false;
  }
  return candidate.catalogues.every(
    (entry) =>
      entry &&
      typeof entry === 'object' &&
      typeof entry.storeKey === 'string' &&
      typeof entry.title === 'string' &&
      typeof entry.url === 'string'
  );
}

export function isCompleteLiveFlyerSnapshot(
  raw: unknown,
  nowMs: number = Date.now(),
  maxAgeMs: number = FLYER_DISK_CACHE_MAX_AGE_MS
): raw is LiveFlyerCacheSnapshot {
  if (!isValidLiveFlyerSnapshot(raw, nowMs, maxAgeMs)) return false;
  return raw.catalogues.some((entry) => entry.storeKey === 'spar');
}

export function isFlyerSnapshotStale(
  refreshedAtIso: string | null | undefined,
  nowMs: number = Date.now(),
  staleAfterMs: number = FLYER_REFRESH_INTERVAL_MS
): boolean {
  if (!refreshedAtIso) return true;
  const parsed = Date.parse(refreshedAtIso);
  if (!Number.isFinite(parsed)) return true;
  return nowMs - parsed >= staleAfterMs;
}

export function formatFlyerSyncAge(
  refreshedAtIso: string | null | undefined,
  nowMs: number = Date.now()
): string {
  if (!refreshedAtIso) return '';
  const parsed = Date.parse(refreshedAtIso);
  if (!Number.isFinite(parsed)) return '';
  const diffMs = Math.max(0, nowMs - parsed);
  const diffMins = Math.floor(diffMs / 60_000);
  if (diffMins < 2) return 'Just synced';
  if (diffMins < 60) return `Synced ${diffMins}m ago`;
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `Synced ${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  return `Synced ${diffDays}d ago`;
}
