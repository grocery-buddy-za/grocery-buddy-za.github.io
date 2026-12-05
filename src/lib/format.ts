import {SHOPS} from '../data/categories';
import type {ShopKey, ShopMeta} from '../types/grocery';

export function formatZar(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const sign = safe < 0 ? '-' : '';
  const fixed = Math.abs(safe).toFixed(2);
  const [intPart, decPart] = fixed.split('.');
  const spacedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return `${sign}R${spacedInt}.${decPart}`;
}

export function formatZarWhole(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  const sign = safe < 0 ? '-' : '';
  const spacedInt = Math.abs(safe)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return `${sign}R${spacedInt}`;
}

export function formatShortDate(dateStr?: string): string {
  if (!dateStr) return '';
  const d = new Date(dateStr + 'T00:00:00');
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('en-ZA', {day: 'numeric', month: 'short'});
}

export function getShopInfo(key: ShopKey) {
  return SHOPS.find((s) => s.key === key) || SHOPS[0];
}

function getJhbTodayIso(): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Africa/Johannesburg',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

export function getShopFreshness(
  meta?: ShopMeta,
  itemOrValidUntil?: {validUntil?: string} | string,
  referenceTodayIso?: string
): {
  label: string;
  ended: boolean;
  expiringSoon: boolean;
  daysLeft: number | null;
  validUntil: string;
} {
  const itemValidUntil =
    typeof itemOrValidUntil === 'string'
      ? itemOrValidUntil
      : itemOrValidUntil?.validUntil;
  const effectiveValidUntil = itemValidUntil || meta?.validUntil || '';
  if (!effectiveValidUntil) {
    return {
      label: 'Weekly specials',
      ended: false,
      expiringSoon: false,
      daysLeft: null,
      validUntil: '',
    };
  }
  const today = referenceTodayIso || getJhbTodayIso();
  const todayMs = Date.parse(`${today}T00:00:00Z`);
  const untilMs = Date.parse(`${effectiveValidUntil}T00:00:00Z`);
  const daysLeft =
    Number.isFinite(todayMs) && Number.isFinite(untilMs)
      ? Math.round((untilMs - todayMs) / 86_400_000)
      : null;
  const ended = daysLeft !== null ? daysLeft < 0 : effectiveValidUntil < today;
  const expiringSoon = daysLeft !== null && daysLeft >= 0 && daysLeft <= 2;
  const formattedUntil = formatShortDate(effectiveValidUntil);
  let label = ended
    ? `Ended ${formattedUntil}`
    : `Valid until ${formattedUntil}`;
  if (daysLeft === 0) label = `Ends today (${formattedUntil})`;
  else if (daysLeft === 1) label = `Ends tomorrow (${formattedUntil})`;
  return {
    label,
    ended,
    expiringSoon,
    daysLeft,
    validUntil: effectiveValidUntil,
  };
}

export function classifyDealTiming(freshness: {
  ended: boolean;
  daysLeft: number | null;
}): 'ending_soon' | 'extended' | 'standard' {
  if (!freshness.ended && freshness.daysLeft !== null && freshness.daysLeft <= 2) {
    return 'ending_soon';
  }
  if (!freshness.ended && freshness.daysLeft !== null && freshness.daysLeft >= 14) {
    return 'extended';
  }
  return 'standard';
}

export interface LoyaltyProgramInfo {
  name: 'Xtra Savings' | 'Smart Shopper' | 'WRewards' | 'Makro mCard';
  textClass: string;
  surfaceClass: string;
  borderClass: string;
}

export function getStoreLoyaltyProgram(store: ShopKey): LoyaltyProgramInfo {
  if (store === 'pnp') {
    return {
      name: 'Smart Shopper',
      textClass: 'text-blue-700 dark:text-blue-300',
      surfaceClass: 'bg-blue-50/70 dark:bg-blue-950/30',
      borderClass: 'border-blue-200 dark:border-blue-900/60',
    };
  }
  if (store === 'shoprite') {
    return {
      name: 'Xtra Savings',
      textClass: 'text-red-700 dark:text-red-300',
      surfaceClass: 'bg-red-50/70 dark:bg-red-950/25',
      borderClass: 'border-red-200 dark:border-red-900/60',
    };
  }
  if (store === 'woolworths') {
    return {
      name: 'WRewards',
      textClass: 'text-zinc-800 dark:text-zinc-200',
      surfaceClass: 'bg-zinc-100/80 dark:bg-zinc-800/50',
      borderClass: 'border-zinc-300 dark:border-zinc-700',
    };
  }
  if (store === 'makro') {
    return {
      name: 'Makro mCard',
      textClass: 'text-sky-700 dark:text-sky-300',
      surfaceClass: 'bg-sky-50/70 dark:bg-sky-950/25',
      borderClass: 'border-sky-200 dark:border-sky-900/60',
    };
  }
  return {
    name: 'Xtra Savings',
    textClass: 'text-teal-700 dark:text-teal-300',
    surfaceClass: 'bg-teal-50/70 dark:bg-teal-950/25',
    borderClass: 'border-teal-200 dark:border-teal-900/60',
  };
}
