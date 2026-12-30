import {SHOPS} from '../data/categories';
import type {
  CategoryKey,
  LoyaltyCardKey,
  LoyaltyProgramName,
  ShopKey,
  ShopMeta,
} from '../types/grocery';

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

const shortDateCache = new Map<string, string>();

export function formatShortDate(dateStr?: string): string {
  if (!dateStr) return '';
  const cached = shortDateCache.get(dateStr);
  if (cached !== undefined) return cached;
  const d = new Date(dateStr + 'T00:00:00');
  const result = Number.isNaN(d.getTime())
    ? dateStr
    : d.toLocaleDateString('en-ZA', {day: 'numeric', month: 'short'});
  if (shortDateCache.size > 500) {
    shortDateCache.clear();
  }
  shortDateCache.set(dateStr, result);
  return result;
}

export function getShopInfo(key: ShopKey) {
  return SHOPS.find((s) => s.key === key) || SHOPS[0];
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

let cachedJhbIso = '';
let cachedJhbAt = 0;

export function getJhbTodayIso(nowMs?: number): string {
  const now = typeof nowMs === 'number' && Number.isFinite(nowMs) ? nowMs : Date.now();
  const useCache = typeof nowMs !== 'number';
  if (useCache && cachedJhbIso && now - cachedJhbAt < 60_000) {
    return cachedJhbIso;
  }
  let formatted = '';
  try {
    formatted = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Africa/Johannesburg',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date(now));
  } catch {
    formatted = new Date(now).toISOString().slice(0, 10);
  }
  if (useCache) {
    cachedJhbIso = formatted;
    cachedJhbAt = now;
  }
  return formatted;
}

export function getJhbMonthKey(now: Date | number = Date.now()): string {
  const ms = now instanceof Date ? now.getTime() : now;
  return getJhbTodayIso(ms).slice(0, 7);
}

function normalizeIsoDate(raw?: string | null): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  return ISO_DATE_RE.test(trimmed) ? trimmed : '';
}

function resolveTodayIso(todayOverride?: string): string {
  return normalizeIsoDate(todayOverride) || getJhbTodayIso();
}

export function getEffectiveValidUntil(
  item?: {validUntil?: string | null} | null,
  meta?: ShopMeta | null
): string {
  return normalizeIsoDate(item?.validUntil) || normalizeIsoDate(meta?.validUntil);
}

export function getShopFreshness(
  meta?: ShopMeta,
  item?: {validUntil?: string} | null,
  todayOverride?: string
): {
  label: string;
  ended: boolean;
  expiringSoon: boolean;
  daysLeft: number | null;
  validUntil: string;
} {
  const effectiveValidUntil = getEffectiveValidUntil(item, meta);
  if (!effectiveValidUntil) {
    return {
      label: 'Current specials',
      ended: false,
      expiringSoon: false,
      daysLeft: null,
      validUntil: '',
    };
  }
  const today = resolveTodayIso(todayOverride);
  const todayMs = Date.parse(`${today}T00:00:00Z`);
  const untilMs = Date.parse(`${effectiveValidUntil}T00:00:00Z`);
  const daysLeft =
    Number.isFinite(todayMs) && Number.isFinite(untilMs)
      ? Math.round((untilMs - todayMs) / 86_400_000)
      : null;
  const ended =
    daysLeft !== null ? daysLeft < 0 : effectiveValidUntil < today;
  const expiringSoon = daysLeft !== null && daysLeft >= 0 && daysLeft <= 2;
  const formattedUntil = formatShortDate(effectiveValidUntil);
  let label = ended
    ? `Prices ended ${formattedUntil}`
    : `Prices valid until ${formattedUntil}`;
  if (daysLeft === 0) label = `Prices valid until today (${formattedUntil})`;
  else if (daysLeft === 1)
    label = `Prices valid until tomorrow (${formattedUntil})`;
  return {
    label,
    ended,
    expiringSoon,
    daysLeft,
    validUntil: effectiveValidUntil,
  };
}

export const EXPIRED_SHOP_NOTICE = 'New specials coming';
export const ENDED_ITEM_NOTICE = 'Ended, check in store';

export function isShopCatalogueExpired(
  meta?: ShopMeta,
  todayOverride?: string
): boolean {
  const validUntil = normalizeIsoDate(meta?.validUntil);
  if (!validUntil) return false;
  const today = resolveTodayIso(todayOverride);
  return validUntil < today;
}

export function isItemPromoUnavailable(
  meta?: ShopMeta,
  item?: {validFrom?: string | null; validUntil?: string | null} | null,
  todayOverride?: string
): {hidden: boolean; reason: 'expired' | 'upcoming' | null} {
  const today = resolveTodayIso(todayOverride);
  const itemFrom = normalizeIsoDate(item?.validFrom);
  if (itemFrom && itemFrom > today) {
    return {hidden: true, reason: 'upcoming'};
  }
  const effectiveUntil = getEffectiveValidUntil(item, meta);
  if (effectiveUntil && effectiveUntil < today) {
    return {hidden: true, reason: 'expired'};
  }
  return {hidden: false, reason: null};
}

/**
 * Single shared SA-time expiry check: valid through the end of validUntil,
 * using the item's own validUntil first and falling back to the shop's validUntil.
 */
export function isSpecialExpired(
  item?: {validUntil?: string | null} | null,
  shopMeta?: ShopMeta | null,
  todayOverride?: string
): boolean {
  const effectiveUntil = getEffectiveValidUntil(item, shopMeta);
  if (!effectiveUntil) return false;
  return effectiveUntil < resolveTodayIso(todayOverride);
}

/**
 * Returns true when a special is currently live (started and not expired)
 * under the shared South African date rule.
 */
export function isSpecialCurrent(
  item: {validFrom?: string | null; validUntil?: string | null} | null | undefined,
  shopMeta?: ShopMeta | null,
  todayOverride?: string
): boolean {
  if (!item) return false;
  return !isItemPromoUnavailable(shopMeta ?? undefined, item, todayOverride).hidden;
}

export function filterCurrentSpecials<
  T extends {store: ShopKey; validFrom?: string; validUntil?: string},
>(
  catalogue: T[],
  shopMetas?: Partial<Record<ShopKey, ShopMeta>> | null,
  todayOverride?: string
): T[] {
  const today = resolveTodayIso(todayOverride);
  return catalogue.filter((item) =>
    isSpecialCurrent(item, shopMetas?.[item.store], today)
  );
}

export function getCurrentShopItemCounts(
  catalogue: Array<{store: ShopKey; validFrom?: string; validUntil?: string}>,
  shopMetas?: Partial<Record<ShopKey, ShopMeta>> | null,
  todayOverride?: string
): Partial<Record<ShopKey, number>> {
  const today = resolveTodayIso(todayOverride);
  const loadedByShop: Partial<Record<ShopKey, number>> = {};
  const currentByShop: Partial<Record<ShopKey, number>> = {};
  const expiredByShop: Partial<Record<ShopKey, number>> = {};
  const allShops = new Set<ShopKey>();

  if (shopMetas) {
    for (const key of Object.keys(shopMetas) as ShopKey[]) {
      allShops.add(key);
    }
  }
  for (const item of catalogue) {
    allShops.add(item.store);
    loadedByShop[item.store] = (loadedByShop[item.store] || 0) + 1;
    if (isSpecialCurrent(item, shopMetas?.[item.store], today)) {
      currentByShop[item.store] = (currentByShop[item.store] || 0) + 1;
    } else {
      expiredByShop[item.store] = (expiredByShop[item.store] || 0) + 1;
    }
  }

  const out: Partial<Record<ShopKey, number>> = {};
  for (const store of allShops) {
    const meta = shopMetas?.[store];
    const metaCount = meta?.itemCount || 0;
    const loaded = loadedByShop[store] || 0;
    const current = currentByShop[store] || 0;
    const expired = expiredByShop[store] || 0;
    if (metaCount <= 0 || loaded >= metaCount) {
      out[store] = current;
    } else if (isShopCatalogueExpired(meta, today)) {
      // Only items with an explicit extended item-level validUntil can survive
      out[store] = current;
    } else {
      out[store] = Math.max(0, metaCount - expired);
    }
  }
  return out;
}

export function countCurrentSpecials(
  catalogue: Array<{store: ShopKey; validFrom?: string; validUntil?: string}>,
  shopMetas?: Partial<Record<ShopKey, ShopMeta>> | null,
  todayOverride?: string
): number {
  const counts = getCurrentShopItemCounts(catalogue, shopMetas, todayOverride);
  let total = 0;
  for (const value of Object.values(counts)) {
    total += value || 0;
  }
  return total;
}

export const STALE_PRICE_DAYS = 7;

export interface ShopUpdateAge {
  updatedDate: string;
  updatedLabel: string;
  daysAgo: number | null;
  isStale: boolean;
  shortLabel: string;
  compactCardLabel: string;
  ageText: string;
}

export function getShopUpdateAge(
  meta?: ShopMeta,
  todayOverride?: string
): ShopUpdateAge {
  const rawLast =
    typeof meta?.lastUpdated === 'string' && ISO_DATE_RE.test(meta.lastUpdated.trim())
      ? meta.lastUpdated.trim()
      : '';
  const rawFrom =
    typeof meta?.validFrom === 'string' && ISO_DATE_RE.test(meta.validFrom.trim())
      ? meta.validFrom.trim()
      : '';
  const updatedDate = rawLast || rawFrom;
  if (!updatedDate) {
    return {
      updatedDate: '',
      updatedLabel: '',
      daysAgo: null,
      isStale: false,
      shortLabel: '',
      compactCardLabel: '',
      ageText: '',
    };
  }

  const today =
    todayOverride && ISO_DATE_RE.test(todayOverride)
      ? todayOverride
      : getJhbTodayIso();
  const todayMs = Date.parse(`${today}T00:00:00Z`);
  const updatedMs = Date.parse(`${updatedDate}T00:00:00Z`);
  const daysAgo =
    Number.isFinite(todayMs) && Number.isFinite(updatedMs)
      ? Math.round((todayMs - updatedMs) / 86_400_000)
      : null;
  const isStale = daysAgo !== null && daysAgo > STALE_PRICE_DAYS;
  const updatedLabel = formatShortDate(updatedDate);

  let shortLabel = `Updated ${updatedLabel}`;
  let compactCardLabel = `Upd ${updatedLabel}`;
  let ageText = updatedLabel;

  if (daysAgo === 0) {
    shortLabel = 'Updated today';
    compactCardLabel = 'Upd today';
    ageText = 'today';
  } else if (daysAgo === 1) {
    shortLabel = 'Updated yesterday';
    compactCardLabel = 'Upd yday';
    ageText = 'yesterday';
  } else if (daysAgo !== null && daysAgo > 1) {
    ageText = `${daysAgo} days ago`;
    if (isStale) {
      compactCardLabel = `Upd ${updatedLabel} (${daysAgo}d ago)`;
    }
  } else if (daysAgo !== null && daysAgo < 0) {
    shortLabel = `Starts ${updatedLabel}`;
    compactCardLabel = `From ${updatedLabel}`;
    ageText = `starts ${updatedLabel}`;
  }

  return {
    updatedDate,
    updatedLabel,
    daysAgo,
    isStale,
    shortLabel,
    compactCardLabel,
    ageText,
  };
}

export interface VitalityPartnerInfo {
  program: 'HealthyCare' | 'HealthyFood';
  headline: string;
  detail: string;
  linkedCardName: LoyaltyProgramName;
}

export interface LoyaltyProgramInfo {
  name: LoyaltyProgramName;
  cardKey?: Exclude<LoyaltyCardKey, 'vitality'>;
  shortBenefit: string;
  textClass: string;
  surfaceClass: string;
  borderClass: string;
  vitality?: VitalityPartnerInfo;
}

export function getStoreLoyaltyProgram(store: ShopKey): LoyaltyProgramInfo {
  if (store === 'pnp') {
    return {
      name: 'Smart Shopper',
      cardKey: 'smart_shopper',
      shortBenefit: 'Instant Smart Price deals & points on groceries (no longer a Vitality partner).',
      textClass: 'text-blue-700 dark:text-blue-300',
      surfaceClass: 'bg-blue-50/70 dark:bg-blue-950/30',
      borderClass: 'border-blue-200 dark:border-blue-900/60',
    };
  }
  if (store === 'shoprite') {
    return {
      name: 'Xtra Savings',
      cardKey: 'xtra',
      shortBenefit: 'Instant card-only price cuts and multi-buy specials at the till.',
      textClass: 'text-red-700 dark:text-red-300',
      surfaceClass: 'bg-red-50/70 dark:bg-red-950/25',
      borderClass: 'border-red-200 dark:border-red-900/60',
    };
  }
  if (store === 'spar') {
    return {
      name: 'SPAR Rewards',
      shortBenefit:
        'In-store & weekly SPAR specials for all shoppers (swipe SPAR Rewards where available).',
      textClass: 'text-emerald-700 dark:text-emerald-300',
      surfaceClass: 'bg-emerald-50/70 dark:bg-emerald-950/25',
      borderClass: 'border-emerald-200 dark:border-emerald-900/60',
    };
  }
  if (store === 'woolworths') {
    return {
      name: 'WRewards',
      cardKey: 'wrewards',
      shortBenefit: 'Instant member savings on selected Woolworths items.',
      textClass: 'text-zinc-800 dark:text-zinc-200',
      surfaceClass: 'bg-zinc-100/80 dark:bg-zinc-800/50',
      borderClass: 'border-zinc-300 dark:border-zinc-700',
      vitality: {
        program: 'HealthyFood',
        headline: 'Up to 25% back in Discovery Miles (up to 75% w/ Discovery Bank)',
        detail:
          'Applies to qualifying HealthyFood items in-store, online & Dash when your WRewards card is linked (10% base or secondary partner).',
        linkedCardName: 'WRewards',
      },
    };
  }
  if (store === 'makro') {
    return {
      name: 'Makro mCard',
      cardKey: 'mcard',
      shortBenefit: 'Digital Makro card for bulk deals and member specials.',
      textClass: 'text-sky-700 dark:text-sky-300',
      surfaceClass: 'bg-sky-50/70 dark:bg-sky-950/25',
      borderClass: 'border-sky-200 dark:border-sky-900/60',
    };
  }
  if (store === 'dischem') {
    return {
      name: 'Better Rewards',
      cardKey: 'better_rewards',
      shortBenefit:
        'Instant 10% off 10 000+ items across 140+ brands (+5% for 30 days after a dispensary purchase; stackable with Capitec).',
      textClass: 'text-emerald-700 dark:text-emerald-300',
      surfaceClass: 'bg-emerald-50/70 dark:bg-emerald-950/25',
      borderClass: 'border-emerald-200 dark:border-emerald-900/60',
      vitality: {
        program: 'HealthyCare',
        headline: 'Up to 25% back in Discovery Miles (up to 50% w/ Discovery Bank)',
        detail:
          'Applies to qualifying HealthyCare "V" items when linked to your Dis-Chem Better Rewards card (primary partner gets max rate; 10% base/secondary).',
        linkedCardName: 'Better Rewards',
      },
    };
  }
  if (store === 'clicks') {
    return {
      name: 'ClubCard',
      cardKey: 'clubcard',
      shortBenefit:
        '2% cashback on qualifying spend plus instant 10% off selected health & beauty, BabyClub extras & SeniorsClub double cashback Wednesdays.',
      textClass: 'text-indigo-700 dark:text-indigo-300',
      surfaceClass: 'bg-indigo-50/70 dark:bg-indigo-950/25',
      borderClass: 'border-indigo-200 dark:border-indigo-900/60',
      vitality: {
        program: 'HealthyCare',
        headline: 'Up to 25% back in Discovery Miles (up to 50% w/ Discovery Bank)',
        detail:
          'Applies to qualifying HealthyCare "V" items when linked to your Clicks ClubCard (primary partner gets max rate; 10% base/secondary).',
        linkedCardName: 'ClubCard',
      },
    };
  }
  if (store === 'takealot') {
    return {
      name: 'No loyalty card',
      shortBenefit: 'Online only — price shown is for everyone and excludes delivery.',
      textClass: 'text-sky-700 dark:text-sky-300',
      surfaceClass: 'bg-sky-50/70 dark:bg-sky-950/25',
      borderClass: 'border-sky-200 dark:border-sky-900/60',
    };
  }
  return {
    name: 'Xtra Savings',
    cardKey: 'xtra',
    shortBenefit: 'Instant card-only price cuts and multi-buy specials at Checkers & Sixty60.',
    textClass: 'text-teal-700 dark:text-teal-300',
    surfaceClass: 'bg-teal-50/70 dark:bg-teal-950/25',
    borderClass: 'border-teal-200 dark:border-teal-900/60',
    vitality: {
      program: 'HealthyFood',
      headline: 'Up to 25% back in Discovery Miles (up to 75% w/ Discovery Bank)',
      detail:
        'Applies to qualifying HealthyFood items in-store & on Sixty60 when your Xtra Savings card is linked (10% base or secondary partner).',
      linkedCardName: 'Xtra Savings',
    },
  };
}

const HEALTHYCARE_CATEGORIES = new Set<CategoryKey>([
  'health',
  'personal',
  'baby',
]);

const HEALTHYFOOD_CATEGORIES = new Set<CategoryKey>([
  'produce',
  'meat',
  'dairy',
  'pantry',
]);

export function getProductVitalityInfo(
  store: ShopKey,
  category: CategoryKey
): VitalityPartnerInfo | null {
  const program = getStoreLoyaltyProgram(store);
  if (!program.vitality) return null;
  if (
    program.vitality.program === 'HealthyCare' &&
    HEALTHYCARE_CATEGORIES.has(category)
  ) {
    return program.vitality;
  }
  if (
    program.vitality.program === 'HealthyFood' &&
    HEALTHYFOOD_CATEGORIES.has(category)
  ) {
    return program.vitality;
  }
  return null;
}
