export const ANALYTICS_EVENTS = [
  'app_open',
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

export const ANALYTICS_REFS = ['whatsapp', 'tiktok', 'play', 'direct', 'other'] as const;

export type AnalyticsRefTag = (typeof ANALYTICS_REFS)[number];

export const ANALYTICS_REF_SET: ReadonlySet<string> = new Set(ANALYTICS_REFS);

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
  updatedAt: number;
}

export interface AnalyticsIngestPayload {
  event: AnalyticsEventName;
  ref: AnalyticsRefTag;
  day: string;
  isNewToday?: boolean;
  isReturning?: boolean;
  isD1?: boolean;
  isD7?: boolean;
  d1Eligible?: boolean;
  d7Eligible?: boolean;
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
  if (clean === 'play' || clean === 'googleplay' || clean === 'google-play') return 'play';
  return 'other';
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

  return {
    ok: true,
    payload: {
      event: body.event,
      ref: normalizeAnalyticsRef(body.ref),
      day: safeDay,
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
      }
    : createEmptyAnalyticsDay(payload.day);

  rec.totalEvents += 1;
  rec.events[payload.event] = (rec.events[payload.event] || 0) + 1;
  rec.refs[payload.ref] = (rec.refs[payload.ref] || 0) + 1;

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
    days,
  };
}
