export const ANALYTICS_EVENTS = [
  'app_open',
  'daily_link_visit',
  'search_run',
  'basket_item_added',
  'item_shared',
  'list_created',
  'compare_run',
  'list_shared',
  'pwa_installed',
  'install_card_shown',
  'install_clicked',
  'install_accepted',
  'install_dismissed',
  'specials_viewed',
  'budget_set',
  'stokvel_created',
  'receipt_scanned',
  'photo_list_used',
] as const;

export type AnalyticsEventName = (typeof ANALYTICS_EVENTS)[number];

export const ANALYTICS_EVENT_SET: ReadonlySet<string> = new Set(ANALYTICS_EVENTS);

export const ANALYTICS_REFS = [
  'whatsapp',
  'tiktok',
  'facebook',
  'instagram',
  'play',
  'direct',
  'other',
] as const;

export type AnalyticsRefTag = (typeof ANALYTICS_REFS)[number];

export const ANALYTICS_REF_SET: ReadonlySet<string> = new Set(ANALYTICS_REFS);

export const DAILY_CAMPAIGN_SLOTS = [
  'price_gap',
  'hero_deal',
  'family_basket',
  'guess_the_price',
  'deadline',
] as const;

export type DailyCampaignSlot = (typeof DAILY_CAMPAIGN_SLOTS)[number];

export const DAILY_CAMPAIGN_SLOT_SET: ReadonlySet<string> = new Set(DAILY_CAMPAIGN_SLOTS);

export interface AnalyticsDayRecord {
  day: string;
  totalEvents: number;
  uniqueUsers: number;
  returningUsers: number;
  d1Eligible: number;
  d1Returned: number;
  d7Eligible: number;
  d7Returned: number;
  events: Partial<Record<AnalyticsEventName, number>>;
  refs: Partial<Record<AnalyticsRefTag, number>>;
  campaignVisits?: Record<string, number>;
  updatedAt: number;
}

export interface AnalyticsIngestPayload {
  event: AnalyticsEventName;
  ref: AnalyticsRefTag;
  day: string;
  postType?: DailyCampaignSlot;
  isNewToday?: boolean;
  isReturning?: boolean;
  isD1?: boolean;
  isD7?: boolean;
  d1Eligible?: boolean;
  d7Eligible?: boolean;
}

export interface ParsedCampaignTag {
  ref: AnalyticsRefTag;
  postType: DailyCampaignSlot | null;
  hasTrackedCampaign: boolean;
}

export interface GoatCounterPayload {
  p: string;
  t: string;
  e: true;
}

export function isValidAnalyticsEvent(value: unknown): value is AnalyticsEventName {
  return typeof value === 'string' && ANALYTICS_EVENT_SET.has(value);
}

export function normalizeAnalyticsRef(value: unknown): AnalyticsRefTag {
  if (typeof value !== 'string') return 'direct';
  const clean = value.trim().toLowerCase();
  if (!clean || clean === 'direct' || clean === 'none') return 'direct';
  if (clean === 'whatsapp' || clean === 'wa') return 'whatsapp';
  if (clean === 'tiktok' || clean === 'tt') return 'tiktok';
  if (clean === 'facebook' || clean === 'fb' || clean === 'meta') return 'facebook';
  if (clean === 'instagram' || clean === 'ig' || clean === 'insta') return 'instagram';
  if (clean === 'play' || clean === 'googleplay' || clean === 'google-play') return 'play';
  return 'other';
}

export function normalizeDailyCampaignSlot(value: unknown): DailyCampaignSlot | null {
  if (typeof value !== 'string') return null;
  const clean = value
    .trim()
    .toLowerCase()
    .replace(/^daily_/, '');
  return DAILY_CAMPAIGN_SLOT_SET.has(clean) ? (clean as DailyCampaignSlot) : null;
}

/**
 * Extracts only allowlisted platform (`ref` / `utm_source`) and daily post type
 * (`utm_campaign=daily_<slot>`) from a query string. Never retains arbitrary text.
 */
export function parseCampaignFromSearch(search: string): ParsedCampaignTag {
  try {
    const params = new URLSearchParams(search || '');
    const rawRef = params.get('ref') || params.get('utm_source') || '';
    const ref = normalizeAnalyticsRef(rawRef);
    const rawCampaign = params.get('utm_campaign') || params.get('post') || '';
    const postType = normalizeDailyCampaignSlot(rawCampaign);
    const hasTrackedCampaign = Boolean(
      postType || (rawRef && ref !== 'direct' && ref !== 'other')
    );
    return {ref, postType, hasTrackedCampaign};
  } catch {
    return {ref: 'direct', postType: null, hasTrackedCampaign: false};
  }
}

/**
 * Builds a strictly cookie-free, PII-free GoatCounter custom-event payload.
 * Never includes search query strings, product names, user IDs, or URLs.
 */
export function buildGoatCounterPayload(
  event: AnalyticsEventName,
  opts: {ref?: AnalyticsRefTag; postType?: DailyCampaignSlot | null} = {}
): GoatCounterPayload {
  const safeRef = normalizeAnalyticsRef(opts.ref);
  const safePostType = normalizeDailyCampaignSlot(opts.postType);

  if (event === 'daily_link_visit' && safePostType) {
    return {
      p: `/e/daily_link_visit/${safeRef}/${safePostType}`,
      t: `Daily link visit (${safeRef} · ${safePostType})`,
      e: true,
    };
  }
  if (event === 'daily_link_visit') {
    return {
      p: `/e/daily_link_visit/${safeRef}`,
      t: `Daily link visit (${safeRef})`,
      e: true,
    };
  }
  return {
    p: `/e/${event}`,
    t: event.replace(/_/g, ' '),
    e: true,
  };
}

export const DEFAULT_GOATCOUNTER_ENDPOINT = 'https://grocerybuddyza.goatcounter.com/count';

const PRODUCTION_ANALYTICS_HOSTS: ReadonlySet<string> = new Set([
  'grocerybuddyza.co.za',
  'www.grocerybuddyza.co.za',
  'grocery-buddy-za.github.io',
]);

/**
 * Validates and normalizes a GoatCounter /count endpoint URL.
 * Strips accidental trailing slashes, query strings (e.g. ?p=manual-test&e=true), and hashes.
 */
export function normalizeGoatCounterEndpoint(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    const u = new URL(trimmed);
    if (u.protocol !== 'https:') return '';
    const cleanPath = u.pathname.replace(/\/+$/, '');
    if (cleanPath !== '/count') return '';
    return `${u.origin}${cleanPath}`;
  } catch {
    return '';
  }
}

/**
 * Uses VITE_GOATCOUNTER_ENDPOINT when explicitly set; otherwise defaults to the
 * live Grocery Buddy ZA GoatCounter endpoint on production hosts only (skipping
 * localhost/preview so dev traffic never pollutes live stats).
 */
export function resolveGoatCounterEndpoint(
  envEndpoint: unknown,
  hostname: string
): string {
  const explicit = normalizeGoatCounterEndpoint(envEndpoint);
  if (explicit) return explicit;
  const host = (hostname || '').trim().toLowerCase();
  if (PRODUCTION_ANALYTICS_HOSTS.has(host)) {
    return DEFAULT_GOATCOUNTER_ENDPOINT;
  }
  return '';
}

export function isValidDayKey(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

export function getJhbDayKey(date: Date = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Africa/Johannesburg',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(date);
    const y = parts.find((p) => p.type === 'year')?.value;
    const m = parts.find((p) => p.type === 'month')?.value;
    const d = parts.find((p) => p.type === 'day')?.value;
    if (y && m && d) return `${y}-${m}-${d}`;
  } catch {
    // fallback below
  }
  return date.toISOString().slice(0, 10);
}

export function diffDaysBetweenIso(fromDay: string, toDay: string): number {
  const from = Date.parse(`${fromDay}T00:00:00Z`);
  const to = Date.parse(`${toDay}T00:00:00Z`);
  if (!Number.isFinite(from) || !Number.isFinite(to)) return 0;
  return Math.round((to - from) / 86_400_000);
}

export function validateAnalyticsIngestPayload(
  rawBody: unknown,
  fallbackDay = getJhbDayKey()
): {ok: true; payload: AnalyticsIngestPayload} | {ok: false; error: string} {
  if (!rawBody || typeof rawBody !== 'object' || Array.isArray(rawBody)) {
    return {ok: false, error: 'Invalid analytics payload.'};
  }
  const body = rawBody as Record<string, unknown>;
  if (!isValidAnalyticsEvent(body.event)) {
    return {ok: false, error: 'Unknown analytics event.'};
  }
  const day = isValidDayKey(body.day) ? body.day : fallbackDay;
  // Clamp unreasonable future/stale dates to server day
  const drift = Math.abs(diffDaysBetweenIso(day, fallbackDay));
  const safeDay = drift <= 2 ? day : fallbackDay;
  const postType = normalizeDailyCampaignSlot(body.postType);

  return {
    ok: true,
    payload: {
      event: body.event,
      ref: normalizeAnalyticsRef(body.ref),
      day: safeDay,
      ...(postType ? {postType} : {}),
      isNewToday: body.isNewToday === true,
      isReturning: body.isReturning === true,
      isD1: body.isD1 === true,
      isD7: body.isD7 === true,
      d1Eligible: body.d1Eligible === true,
      d7Eligible: body.d7Eligible === true,
    },
  };
}

export function createEmptyAnalyticsDay(day: string): AnalyticsDayRecord {
  return {
    day,
    totalEvents: 0,
    uniqueUsers: 0,
    returningUsers: 0,
    d1Eligible: 0,
    d1Returned: 0,
    d7Eligible: 0,
    d7Returned: 0,
    events: {},
    refs: {},
    campaignVisits: {},
    updatedAt: Date.now(),
  };
}

export function applyAnalyticsEventToDay(
  existing: AnalyticsDayRecord | undefined,
  payload: AnalyticsIngestPayload,
  now = Date.now()
): AnalyticsDayRecord {
  const rec: AnalyticsDayRecord = existing
    ? {
        ...existing,
        events: {...existing.events},
        refs: {...existing.refs},
        campaignVisits: {...(existing.campaignVisits || {})},
      }
    : createEmptyAnalyticsDay(payload.day);

  rec.totalEvents += 1;
  rec.events[payload.event] = (rec.events[payload.event] || 0) + 1;
  rec.refs[payload.ref] = (rec.refs[payload.ref] || 0) + 1;

  if (payload.event === 'daily_link_visit' && payload.postType) {
    const campaignKey = `${payload.ref}:${payload.postType}`;
    rec.campaignVisits = rec.campaignVisits || {};
    rec.campaignVisits[campaignKey] = (rec.campaignVisits[campaignKey] || 0) + 1;
  }

  if (payload.isNewToday) rec.uniqueUsers += 1;
  if (payload.isReturning) rec.returningUsers += 1;
  if (payload.d1Eligible) rec.d1Eligible += 1;
  if (payload.isD1) rec.d1Returned += 1;
  if (payload.d7Eligible) rec.d7Eligible += 1;
  if (payload.isD7) rec.d7Returned += 1;

  rec.updatedAt = now;
  return rec;
}

export interface AnalyticsMetricsSummary {
  rangeDays: number;
  startDay: string;
  endDay: string;
  totalEvents: number;
  totalUniqueUserDays: number;
  totalReturningUserDays: number;
  d1ReturnRatePct: number | null;
  d7ReturnRatePct: number | null;
  d1Returned: number;
  d1Eligible: number;
  d7Returned: number;
  d7Eligible: number;
  eventTotals: Record<AnalyticsEventName, number>;
  refTotals: Record<AnalyticsRefTag, number>;
  campaignVisitTotals?: Record<string, number>;
  days: AnalyticsDayRecord[];
}

export function buildMetricsSummary(
  recordsByDay: Record<string, AnalyticsDayRecord>,
  rangeDays = 30,
  endDay = getJhbDayKey()
): AnalyticsMetricsSummary {
  const safeRange = Math.max(1, Math.min(90, Math.floor(rangeDays)));
  const endMs = Date.parse(`${endDay}T00:00:00Z`);
  const days: AnalyticsDayRecord[] = [];

  const eventTotals = Object.fromEntries(
    ANALYTICS_EVENTS.map((e) => [e, 0])
  ) as Record<AnalyticsEventName, number>;
  const refTotals = Object.fromEntries(
    ANALYTICS_REFS.map((r) => [r, 0])
  ) as Record<AnalyticsRefTag, number>;
  const campaignVisitTotals: Record<string, number> = {};

  let totalEvents = 0;
  let totalUniqueUserDays = 0;
  let totalReturningUserDays = 0;
  let d1Eligible = 0;
  let d1Returned = 0;
  let d7Eligible = 0;
  let d7Returned = 0;

  for (let i = safeRange - 1; i >= 0; i--) {
    const dayKey = new Date(endMs - i * 86_400_000).toISOString().slice(0, 10);
    const rec = recordsByDay[dayKey] || createEmptyAnalyticsDay(dayKey);
    days.push(rec);
    totalEvents += rec.totalEvents || 0;
    totalUniqueUserDays += rec.uniqueUsers || 0;
    totalReturningUserDays += rec.returningUsers || 0;
    d1Eligible += rec.d1Eligible || 0;
    d1Returned += rec.d1Returned || 0;
    d7Eligible += rec.d7Eligible || 0;
    d7Returned += rec.d7Returned || 0;

    for (const ev of ANALYTICS_EVENTS) {
      eventTotals[ev] += rec.events?.[ev] || 0;
    }
    for (const rf of ANALYTICS_REFS) {
      refTotals[rf] += rec.refs?.[rf] || 0;
    }
    if (rec.campaignVisits) {
      for (const [k, v] of Object.entries(rec.campaignVisits)) {
        campaignVisitTotals[k] = (campaignVisitTotals[k] || 0) + (v || 0);
      }
    }
  }

  return {
    rangeDays: safeRange,
    startDay: days[0]?.day || endDay,
    endDay,
    totalEvents,
    totalUniqueUserDays,
    totalReturningUserDays,
    d1ReturnRatePct:
      d1Eligible > 0 ? Math.round((d1Returned / d1Eligible) * 1000) / 10 : null,
    d7ReturnRatePct:
      d7Eligible > 0 ? Math.round((d7Returned / d7Eligible) * 1000) / 10 : null,
    d1Returned,
    d1Eligible,
    d7Returned,
    d7Eligible,
    eventTotals,
    refTotals,
    campaignVisitTotals,
    days,
  };
}
