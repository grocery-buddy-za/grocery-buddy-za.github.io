import type {ShopKey} from '../types/grocery';

export interface RewardPerk {
  title: string;
  offer: string;
  stores: string[];
  note: string;
  link: string;
  lastChecked: string;
}

export interface RewardCardAccent {
  barClass: string;
  titleClass: string;
  ctaClass: string;
}

const REWARDS_ENABLED_SHOPS: ReadonlySet<ShopKey> = new Set<ShopKey>([
  'checkers',
  'shoprite',
]);

export const REWARDS_AFFILIATION_NOTICE =
  'Grocery Buddy is not affiliated with these providers.';

export function getRewardSafeLink(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    return parsed.href;
  } catch {
    return null;
  }
}

export function parseRewardsPerks(raw: unknown): RewardPerk[] {
  if (!Array.isArray(raw)) return [];
  const result: RewardPerk[] = [];

  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const record = item as Record<string, unknown>;
    const title = typeof record.title === 'string' ? record.title.trim() : '';
    const offer = typeof record.offer === 'string' ? record.offer.trim() : '';
    const lastChecked =
      typeof record.lastChecked === 'string' ? record.lastChecked.trim() : '';
    const note = typeof record.note === 'string' ? record.note.trim() : '';
    const stores = Array.isArray(record.stores)
      ? record.stores
          .filter((s): s is string => typeof s === 'string')
          .map((s) => s.trim().toLowerCase())
          .filter(Boolean)
      : [];

    if (!title || !offer || !lastChecked || stores.length === 0) continue;

    result.push({
      title,
      offer,
      stores,
      note,
      link: getRewardSafeLink(record.link) ?? '',
      lastChecked,
    });
  }

  return result;
}

export function isRewardsShop(shop: 'all' | ShopKey): shop is 'checkers' | 'shoprite' {
  return shop !== 'all' && REWARDS_ENABLED_SHOPS.has(shop);
}

export function filterRewardsForShop(
  perks: readonly RewardPerk[],
  shop: 'all' | ShopKey,
): RewardPerk[] {
  if (!isRewardsShop(shop)) return [];
  return perks.filter((perk) => perk.stores.includes(shop));
}

export function getRewardCardAccent(title: string): RewardCardAccent {
  const key = title.trim().toLowerCase();
  if (key.includes('astron')) {
    return {
      barClass: 'bg-amber-600 dark:bg-amber-500',
      titleClass: 'text-amber-800 dark:text-amber-300',
      ctaClass:
        'bg-amber-50 text-amber-900 border-amber-200 hover:bg-amber-100 dark:bg-amber-950/50 dark:text-amber-200 dark:border-amber-800/70 dark:hover:bg-amber-900/60',
    };
  }
  if (key.includes('standard bank') || key.includes('ucount')) {
    return {
      barClass: 'bg-blue-700 dark:bg-blue-500',
      titleClass: 'text-blue-800 dark:text-blue-300',
      ctaClass:
        'bg-blue-50 text-blue-900 border-blue-200 hover:bg-blue-100 dark:bg-blue-950/50 dark:text-blue-200 dark:border-blue-800/70 dark:hover:bg-blue-900/60',
    };
  }
  if (key.includes('discovery') || key.includes('vitality')) {
    return {
      barClass: 'bg-emerald-700 dark:bg-emerald-500',
      titleClass: 'text-emerald-800 dark:text-emerald-300',
      ctaClass:
        'bg-emerald-50 text-emerald-900 border-emerald-200 hover:bg-emerald-100 dark:bg-emerald-950/50 dark:text-emerald-200 dark:border-emerald-800/70 dark:hover:bg-emerald-900/60',
    };
  }
  if (key.includes('absa')) {
    return {
      barClass: 'bg-rose-700 dark:bg-rose-500',
      titleClass: 'text-rose-800 dark:text-rose-300',
      ctaClass:
        'bg-rose-50 text-rose-900 border-rose-200 hover:bg-rose-100 dark:bg-rose-950/50 dark:text-rose-200 dark:border-rose-800/70 dark:hover:bg-rose-900/60',
    };
  }
  if (key.includes('xtra savings')) {
    return {
      barClass: 'bg-[var(--gb-store-checkers)]',
      titleClass: 'text-[#006164] dark:text-[#5EEAD4]',
      ctaClass:
        'bg-[#E6F4F4] text-[#005558] border-[#B3DFDF] hover:bg-[#D3ECEC] dark:bg-[#0D2E30] dark:text-[#7CE7E2] dark:border-[#1B575A] dark:hover:bg-[#134245]',
    };
  }
  return {
    barClass: 'bg-[var(--gb-brand)]',
    titleClass: 'text-[var(--gb-brand)]',
    ctaClass:
      'bg-[var(--gb-brand-soft)] text-[var(--gb-brand-on-soft)] border-[var(--gb-border)] hover:opacity-90',
  };
}
