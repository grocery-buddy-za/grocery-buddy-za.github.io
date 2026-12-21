/**
 * Price history helpers.
 *
 * History is built offline from catalogue-index.json snapshots (scripts/update-price-history.mjs)
 * and shipped per store as public/price-history/<store>.json. Only items whose price actually
 * changed are shipped, so the files stay small.
 *
 * Shard format: {v: 1, store, days: ['2026-11-24', ...], series: {key: [dayIdx, price, dayIdx, price, ...]}}
 * A series lists a point every time the price CHANGED (first point = first time we saw the item).
 */

import type {LanguageCode} from '../types/grocery';
import {tFormat} from './i18n';

export interface HistoryShard {
  v: 1;
  store: string;
  days: string[];
  series: Record<string, number[]>;
}

export interface HistoryPoint {
  date: string;
  price: number;
}

export type PriceVerdict = 'lowest' | 'good' | 'usual' | 'high' | 'none';

export interface PriceInsight {
  verdict: PriceVerdict;
  /** Days between the first and last observation we hold for this item. */
  trackedDays: number;
  observations: number;
  lowest: number;
  highest: number;
  /** Most common (time-weighted) price over the tracked period. */
  typical: number;
  /** Positive = cheaper than typical, as a fraction (0.2 = 20% cheaper). */
  savingVsTypical: number;
  points: HistoryPoint[];
}

/** Need at least this long a track record before we say anything about a price. */
export const MIN_TRACKED_DAYS = 7;
export const MIN_OBSERVATIONS = 2;
/** Big single-step price jumps (>= 1.5x) usually indicate a pack/multi-buy change, not a real special. */
export const MAX_PLAUSIBLE_STEP_RATIO = 1.5;

function stepRatio(a: number, b: number): number {
  if (!Number.isFinite(a) || !Number.isFinite(b) || a <= 0 || b <= 0) {
    return Infinity;
  }
  return Math.max(a / b, b / a);
}

/**
 * Keep only the history segment after the most recent discontinuous jump
 * (where consecutive prices differ by a factor of MAX_PLAUSIBLE_STEP_RATIO or more).
 */
export function trimAtDiscontinuity(points: HistoryPoint[]): HistoryPoint[] {
  for (let i = points.length - 1; i >= 1; i--) {
    if (stepRatio(points[i - 1].price, points[i].price) >= MAX_PLAUSIBLE_STEP_RATIO) {
      return points.slice(i);
    }
  }
  return points;
}

export function normalizeHistoryName(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function fnv1a(str: string, seed: number): number {
  let h = seed >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

/** Stable key for a product within one store's shard (two 32-bit hashes of the normalised name). */
export function historyKey(name: string): string {
  const norm = normalizeHistoryName(name);
  return fnv1a(norm, 2166136261).toString(36) + fnv1a(norm, 2654435761).toString(36);
}

export function seriesToPoints(shard: HistoryShard, key: string): HistoryPoint[] {
  const flat = shard.series[key];
  if (!flat || flat.length < 2) return [];
  const out: HistoryPoint[] = [];
  for (let i = 0; i + 1 < flat.length; i += 2) {
    const date = shard.days[flat[i]];
    const price = flat[i + 1];
    if (date && Number.isFinite(price)) out.push({date, price});
  }
  return out;
}

function daysBetween(a: string, b: string): number {
  const ms = Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`);
  return Math.max(0, Math.round(ms / 86_400_000));
}

/**
 * Judge today's price against what we have tracked. Deliberately conservative: with a short or
 * thin record we return verdict 'none' rather than guess.
 *
 * @param points  price changes for the item (oldest first)
 * @param currentPrice  price shown in the app today
 * @param todayIso  YYYY-MM-DD used to weight the last price up to today
 */
export function analysePriceHistory(
  rawPoints: HistoryPoint[],
  currentPrice: number,
  todayIso: string
): PriceInsight {
  let points = trimAtDiscontinuity(rawPoints);
  if (
    points.length > 0 &&
    stepRatio(points[points.length - 1].price, currentPrice) >= MAX_PLAUSIBLE_STEP_RATIO
  ) {
    points = [];
  }

  const empty: PriceInsight = {
    verdict: 'none',
    trackedDays: 0,
    observations: points.length,
    lowest: currentPrice,
    highest: currentPrice,
    typical: currentPrice,
    savingVsTypical: 0,
    points,
  };
  if (points.length < MIN_OBSERVATIONS || !Number.isFinite(currentPrice) || currentPrice <= 0) {
    return empty;
  }

  // Include today's price as the latest point if it differs from the last recorded change.
  const timeline = [...points];
  const last = timeline[timeline.length - 1];
  if (Math.abs(last.price - currentPrice) > 0.005 && todayIso > last.date) {
    timeline.push({date: todayIso, price: currentPrice});
  }

  const trackedDays = daysBetween(timeline[0].date, todayIso > last.date ? todayIso : last.date);
  const prices = timeline.map((p) => p.price);
  const lowest = Math.min(...prices);
  const highest = Math.max(...prices);

  // Time-weighted price frequency -> "typical" (mode) price.
  const weight = new Map<number, number>();
  for (let i = 0; i < timeline.length; i++) {
    const start = timeline[i].date;
    const end = i + 1 < timeline.length ? timeline[i + 1].date : todayIso > start ? todayIso : start;
    const span = Math.max(1, daysBetween(start, end));
    const key = Math.round(timeline[i].price * 100) / 100;
    weight.set(key, (weight.get(key) || 0) + span);
  }
  let typical = currentPrice;
  let best = -1;
  weight.forEach((w, price) => {
    if (w > best || (w === best && price > typical)) {
      best = w;
      typical = price;
    }
  });

  const savingVsTypical = typical > 0 ? (typical - currentPrice) / typical : 0;

  let verdict: PriceVerdict = 'none';
  if (trackedDays >= MIN_TRACKED_DAYS) {
    const atLowest = currentPrice <= lowest + 0.005;
    if (atLowest && highest > currentPrice + 0.005 && savingVsTypical >= 0.03) verdict = 'lowest';
    else if (savingVsTypical >= 0.1) verdict = 'good';
    else if (savingVsTypical <= -0.1) verdict = 'high';
    else verdict = 'usual';
  }

  return {
    verdict,
    trackedDays,
    observations: timeline.length,
    lowest,
    highest,
    typical,
    savingVsTypical,
    points: timeline,
  };
}

export function describeVerdict(insight: PriceInsight, lang?: LanguageCode): string | null {
  if (insight.verdict === 'none') return null;
  const days = insight.trackedDays;
  const pct = Math.round(Math.abs(insight.savingVsTypical) * 100);
  if (lang) {
    switch (insight.verdict) {
      case 'lowest':
        return tFormat(lang, 'price_lowest_in_days', {n: days});
      case 'good':
        return tFormat(lang, 'price_pct_below_usual', {pct});
      case 'high':
        return tFormat(lang, 'price_pct_above_usual', {pct});
      default:
        return 'Around its usual price';
    }
  }
  switch (insight.verdict) {
    case 'lowest':
      return `Lowest price in ${days} days we've tracked`;
    case 'good':
      return `${pct}% below its usual price`;
    case 'high':
      return `${pct}% above its usual price`;
    default:
      return 'Around its usual price';
  }
}

export function describeVerdictShort(insight: PriceInsight, lang?: LanguageCode): string | null {
  if (insight.verdict === 'none') return null;
  const pct = Math.round(Math.abs(insight.savingVsTypical) * 100);
  if (lang) {
    switch (insight.verdict) {
      case 'lowest':
        return tFormat(lang, 'price_lowest_in_days', {n: insight.trackedDays});
      case 'good':
        return tFormat(lang, 'price_pct_below_usual', {pct});
      case 'high':
        return tFormat(lang, 'price_pct_above_usual', {pct});
      default:
        return null;
    }
  }
  switch (insight.verdict) {
    case 'lowest':
      return `Lowest in ${insight.trackedDays} days`;
    case 'good':
      return `${pct}% below usual`;
    case 'high':
      return `${pct}% above usual`;
    default:
      return null;
  }
}

// ---- lazy shard loading (client) ----

const shardCache = new Map<string, Promise<HistoryShard | null>>();

export function loadHistoryShard(store: string): Promise<HistoryShard | null> {
  let p = shardCache.get(store);
  if (!p) {
    p = fetch(`/price-history/${encodeURIComponent(store)}.json`)
      .then((res) => (res.ok ? (res.json() as Promise<HistoryShard>) : null))
      .then((data) => (data && data.v === 1 && data.series && Array.isArray(data.days) ? data : null))
      .catch(() => null);
    shardCache.set(store, p);
  }
  return p;
}
