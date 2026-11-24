import {SHOPS} from '../data/categories';
import type {ShopKey, ShopMeta} from '../types/grocery';

export function formatZar(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return (
    'R' +
    safe.toLocaleString('en-ZA', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })
  );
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

export function getShopFreshness(meta?: ShopMeta): {
  label: string;
  ended: boolean;
} {
  if (!meta || !meta.validUntil) {
    return {label: 'Weekly specials', ended: false};
  }
  const today = new Date().toISOString().slice(0, 10);
  const ended = meta.validUntil < today;
  const formattedUntil = formatShortDate(meta.validUntil);
  return {
    label: ended ? `Ended ${formattedUntil}` : `Valid until ${formattedUntil}`,
    ended,
  };
}
