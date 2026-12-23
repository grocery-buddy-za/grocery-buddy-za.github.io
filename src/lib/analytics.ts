import {apiUrl} from './api';
import {
  buildGoatCounterPayload,
  diffDaysBetweenIso,
  getJhbDayKey,
  normalizeAnalyticsRef,
  normalizeDailyCampaignSlot,
  parseCampaignFromSearch,
  type AnalyticsEventName,
  type AnalyticsIngestPayload,
  type AnalyticsRefTag,
  type DailyCampaignSlot,
} from './analyticsCore';

const INSTALL_STATE_KEY = 'gb_install_state_v1';
const REF_SESSION_KEY = 'gb_ref_tag_v1';
const CAMPAIGN_SLOT_SESSION_KEY = 'gb_campaign_slot_v1';
const DAILY_VISIT_LOGGED_KEY = 'gb_daily_visit_logged_v1';

interface LocalInstallState {
  id: string;
  firstSeenDay: string;
  lastSeenDay: string;
  d1Recorded?: boolean;
  d7Recorded?: boolean;
}

function getGoatCounterEndpoint(): string {
  try {
    const raw = (import.meta.env.VITE_GOATCOUNTER_ENDPOINT || '').trim();
    if (!raw || !/^https:\/\/[a-z0-9.-]+\/count\/?$/i.test(raw)) return '';
    return raw;
  } catch {
    return '';
  }
}

function sendGoatCounterEvent(
  event: AnalyticsEventName,
  ref: AnalyticsRefTag,
  postType: DailyCampaignSlot | null
): void {
  const endpoint = getGoatCounterEndpoint();
  if (!endpoint) return;
  const gcPayload = buildGoatCounterPayload(event, {ref, postType});
  try {
    const params = new URLSearchParams({
      p: gcPayload.p,
      t: gcPayload.t,
      e: 'true',
      rnd: Math.random().toString(36).slice(2, 8),
    });
    const url = `${endpoint}?${params.toString()}`;
    if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
      const ok = navigator.sendBeacon(url);
      if (ok) return;
    }
    void fetch(url, {
      method: 'GET',
      mode: 'no-cors',
      credentials: 'omit',
      keepalive: true,
    }).catch(() => undefined);
  } catch {
    // Analytics must never interrupt the user
  }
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

export function captureCampaignFromLocation(): {
  ref: AnalyticsRefTag;
  postType: DailyCampaignSlot | null;
  hasTrackedCampaign: boolean;
} {
  if (typeof window === 'undefined') {
    return {ref: 'direct', postType: null, hasTrackedCampaign: false};
  }
  try {
    const parsed = parseCampaignFromSearch(window.location.search);
    if (parsed.hasTrackedCampaign) {
      window.sessionStorage.setItem(REF_SESSION_KEY, parsed.ref);
      if (parsed.postType) {
        window.sessionStorage.setItem(CAMPAIGN_SLOT_SESSION_KEY, parsed.postType);
      }
      return parsed;
    }
    const savedRef = window.sessionStorage.getItem(REF_SESSION_KEY);
    const savedSlot = window.sessionStorage.getItem(CAMPAIGN_SLOT_SESSION_KEY);
    const ref = savedRef ? normalizeAnalyticsRef(savedRef) : 'direct';
    const postType = savedSlot ? normalizeDailyCampaignSlot(savedSlot) : null;
    return {ref, postType, hasTrackedCampaign: Boolean(postType)};
  } catch {
    return {ref: 'direct', postType: null, hasTrackedCampaign: false};
  }
}

export function captureRefTagFromLocation(): AnalyticsRefTag {
  return captureCampaignFromLocation().ref;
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
 * Sends a cookieless, aggregate-only event to POST /api/e and optionally to
 * GoatCounter (when VITE_GOATCOUNTER_ENDPOINT is set).
 * Never transmits cookies, IP metadata, Google account IDs, search terms,
 * product names, or the local install ID.
 */
export function trackEvent(
  event: AnalyticsEventName,
  explicitRef?: string,
  explicitPostType?: DailyCampaignSlot | null
): void {
  if (typeof window === 'undefined') return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;

  const day = getJhbDayKey();
  const captured = captureCampaignFromLocation();
  const ref = explicitRef ? normalizeAnalyticsRef(explicitRef) : captured.ref;
  const postType =
    explicitPostType !== undefined
      ? normalizeDailyCampaignSlot(explicitPostType)
      : captured.postType;
  const flags = computeLocalInstallFlags(day);

  const payload: AnalyticsIngestPayload = {
    event,
    ref,
    day,
    ...(postType ? {postType} : {}),
    ...(flags.isNewToday ? {isNewToday: true} : {}),
    ...(flags.isReturning ? {isReturning: true} : {}),
    ...(flags.isD1 ? {isD1: true} : {}),
    ...(flags.isD7 ? {isD7: true} : {}),
    ...(flags.d1Eligible ? {d1Eligible: true} : {}),
    ...(flags.d7Eligible ? {d7Eligible: true} : {}),
  };

  sendGoatCounterEvent(event, ref, postType);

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

/**
 * Counts a visit arriving via a tracked daily post link once per browser session.
 */
export function trackDailyLinkVisitOncePerSession(): void {
  if (typeof window === 'undefined') return;
  try {
    const parsed = parseCampaignFromSearch(window.location.search);
    if (!parsed.hasTrackedCampaign) return;
    const key = `${parsed.ref}:${parsed.postType || 'none'}`;
    if (window.sessionStorage.getItem(DAILY_VISIT_LOGGED_KEY) === key) return;
    window.sessionStorage.setItem(DAILY_VISIT_LOGGED_KEY, key);
    trackEvent('daily_link_visit', parsed.ref, parsed.postType);
  } catch {
    // ignore storage errors
  }
}

export function isAnalyticsAdminPath(pathname: string): boolean {
  const clean = (pathname || '/').trim().replace(/\/+$/, '') || '/';
  return clean.toLowerCase() === '/metrics';
}
