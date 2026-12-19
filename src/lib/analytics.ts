import {apiUrl} from './api';
import {
  diffDaysBetweenIso,
  getJhbDayKey,
  normalizeAnalyticsRef,
  type AnalyticsEventName,
  type AnalyticsIngestPayload,
  type AnalyticsRefTag,
} from './analyticsCore';

const INSTALL_STATE_KEY = 'gb_install_state_v1';
const REF_SESSION_KEY = 'gb_ref_tag_v1';

interface LocalInstallState {
  id: string;
  firstSeenDay: string;
  lastSeenDay: string;
  d1Recorded?: boolean;
  d7Recorded?: boolean;
}

function generateLocalInstallId(): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
  } catch {
    // fallback below
  }
  return `i_${Math.random().toString(36).slice(2)}_${Date.now().toString(36)}`;
}

function readLocalInstallState(): LocalInstallState | null {
  try {
    const raw = window.localStorage.getItem(INSTALL_STATE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LocalInstallState>;
    if (
      typeof parsed.id === 'string' &&
      typeof parsed.firstSeenDay === 'string' &&
      typeof parsed.lastSeenDay === 'string'
    ) {
      return parsed as LocalInstallState;
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

function writeLocalInstallState(state: LocalInstallState): void {
  try {
    window.localStorage.setItem(INSTALL_STATE_KEY, JSON.stringify(state));
  } catch {
    // ignore quota/private-mode errors
  }
}

export function captureRefTagFromLocation(): AnalyticsRefTag {
  if (typeof window === 'undefined') return 'direct';
  try {
    const params = new URLSearchParams(window.location.search);
    const rawRef = params.get('ref');
    if (rawRef) {
      const normalized = normalizeAnalyticsRef(rawRef);
      window.sessionStorage.setItem(REF_SESSION_KEY, normalized);
      return normalized;
    }
    const saved = window.sessionStorage.getItem(REF_SESSION_KEY);
    if (saved) return normalizeAnalyticsRef(saved);
  } catch {
    // ignore storage errors
  }
  return 'direct';
}

function computeLocalInstallFlags(today: string): {
  isNewToday: boolean;
  isReturning: boolean;
  isD1: boolean;
  isD7: boolean;
  d1Eligible: boolean;
  d7Eligible: boolean;
} {
  if (typeof window === 'undefined') {
    return {
      isNewToday: false,
      isReturning: false,
      isD1: false,
      isD7: false,
      d1Eligible: false,
      d7Eligible: false,
    };
  }

  const existing = readLocalInstallState();
  if (!existing) {
    // Random ID stays strictly on-device in localStorage — never sent to the server
    writeLocalInstallState({
      id: generateLocalInstallId(),
      firstSeenDay: today,
      lastSeenDay: today,
    });
    return {
      isNewToday: true,
      isReturning: false,
      isD1: false,
      isD7: false,
      d1Eligible: false,
      d7Eligible: false,
    };
  }

  if (existing.lastSeenDay === today) {
    return {
      isNewToday: false,
      isReturning: false,
      isD1: false,
      isD7: false,
      d1Eligible: false,
      d7Eligible: false,
    };
  }

  const daysSinceFirst = diffDaysBetweenIso(existing.firstSeenDay, today);
  const d1Eligible = daysSinceFirst >= 1 && !existing.d1Recorded;
  const isD1 = daysSinceFirst === 1 && !existing.d1Recorded;
  const d7Eligible = daysSinceFirst >= 7 && !existing.d7Recorded;
  const isD7 = daysSinceFirst >= 7 && daysSinceFirst <= 14 && !existing.d7Recorded;

  writeLocalInstallState({
    ...existing,
    lastSeenDay: today,
    d1Recorded: existing.d1Recorded || daysSinceFirst >= 1,
    d7Recorded: existing.d7Recorded || daysSinceFirst >= 7,
  });

  return {
    isNewToday: true,
    isReturning: daysSinceFirst >= 1,
    isD1,
    isD7,
    d1Eligible,
    d7Eligible,
  };
}

/**
 * Sends a cookieless, aggregate-only event to POST /api/e.
 * Never transmits cookies, IP metadata, Google account IDs, or the local install ID.
 */
export function trackEvent(
  event: AnalyticsEventName,
  explicitRef?: string
): void {
  if (typeof window === 'undefined') return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;

  const day = getJhbDayKey();
  const ref = explicitRef
    ? normalizeAnalyticsRef(explicitRef)
    : captureRefTagFromLocation();
  const flags = computeLocalInstallFlags(day);

  const payload: AnalyticsIngestPayload = {
    event,
    ref,
    day,
    ...(flags.isNewToday ? {isNewToday: true} : {}),
    ...(flags.isReturning ? {isReturning: true} : {}),
    ...(flags.isD1 ? {isD1: true} : {}),
    ...(flags.isD7 ? {isD7: true} : {}),
    ...(flags.d1Eligible ? {d1Eligible: true} : {}),
    ...(flags.d7Eligible ? {d7Eligible: true} : {}),
  };

  try {
    const body = JSON.stringify(payload);
    if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
      const blob = new Blob([body], {type: 'application/json'});
      const ok = navigator.sendBeacon(apiUrl('/api/e'), blob);
      if (ok) return;
    }
    void fetch(apiUrl('/api/e'), {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body,
      keepalive: true,
      credentials: 'omit',
    }).catch(() => undefined);
  } catch {
    // Analytics must never interrupt the user
  }
}

export function isAnalyticsAdminPath(pathname: string): boolean {
  const clean = (pathname || '/').trim().replace(/\/+$/, '') || '/';
  return clean.toLowerCase() === '/metrics';
}
