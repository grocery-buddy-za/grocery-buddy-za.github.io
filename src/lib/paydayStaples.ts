import type {CatalogueMeta, IndexedProduct, LoyaltyCardKey} from '../types/grocery';
import {filterCurrentSpecials, formatZar, getShopInfo} from './format';
import {
  getSingleUnitPrice,
  searchSingleItemComparison,
} from './matcher';
import {buildShareFooterLine} from './shareLinks';

export interface PaydayStapleSpec {
  query: string;
  label: string;
}

export const PAYDAY_STAPLES: readonly PaydayStapleSpec[] = [
  {query: 'maize meal 5kg', label: 'Maize meal 5kg'},
  {query: 'rice 2kg', label: 'Rice 2kg'},
  {query: 'cake flour 2.5kg', label: 'Cake flour 2.5kg'},
  {query: 'white sugar 2.5kg', label: 'White sugar 2.5kg'},
  {query: 'sunflower oil 2l', label: 'Sunflower oil 2L'},
  {query: 'large eggs 18', label: 'Large eggs 18'},
  {query: 'long life milk 1l', label: 'Long-life milk 1L'},
  {query: 'rooibos tea bags 80', label: 'Rooibos tea bags 80'},
  {query: 'baked beans 410g', label: 'Baked beans 410g'},
  {query: 'pilchards 400g', label: 'Pilchards 400g'},
  {query: 'washing powder 2kg', label: 'Washing powder 2kg'},
  {query: 'toothpaste 100ml', label: 'Toothpaste 100ml'},
];

export interface PaydayBasketItem {
  query: string;
  label: string;
  product: IndexedProduct;
  price: number;
}

function parseIsoDateUtc(iso: string): {year: number; month: number; day: number; utcMs: number} | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const utcMs = Date.UTC(year, month, day);
  const check = new Date(utcMs);
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  return {year, month, day, utcMs};
}

function daysInMonthUtc(year: number, monthIndex: number): number {
  return new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
}

/**
 * Returns true when `todayIso` falls within `[payday - leadDays, payday + tailDays]`
 * for the previous, current, or next calendar month (handling year rollover and
 * clamping `paydayDay` to each month's last day).
 */
export function isPaydayWindow(
  todayIso: string,
  paydayDay = 25,
  leadDays = 2,
  tailDays = 5
): boolean {
  const parsed = parseIsoDateUtc(todayIso);
  if (!parsed) return false;
  const safePayday = Number.isFinite(paydayDay) ? Math.max(1, Math.min(31, Math.round(paydayDay))) : 25;
  const safeLead = Math.max(0, leadDays);
  const safeTail = Math.max(0, tailDays);

  for (let offset = -1; offset <= 1; offset++) {
    const candidate = new Date(Date.UTC(parsed.year, parsed.month + offset, 1));
    const y = candidate.getUTCFullYear();
    const m = candidate.getUTCMonth();
    const clampedDay = Math.min(safePayday, daysInMonthUtc(y, m));
    const paydayUtcMs = Date.UTC(y, m, clampedDay);
    const diffDays = Math.round((parsed.utcMs - paydayUtcMs) / 86_400_000);
    if (diffDays >= -safeLead && diffDays <= safeTail) {
      return true;
    }
  }
  return false;
}

export function buildPaydayBasket(
  catalogue: IndexedProduct[],
  ownedCards: LoyaltyCardKey[] = [],
  catalogueMeta?: CatalogueMeta | null,
  todayOverride?: string
): PaydayBasketItem[] {
  const activeCatalogue = filterCurrentSpecials(
    catalogue,
    catalogueMeta?.shops,
    todayOverride
  );
  if (activeCatalogue.length === 0) return [];
  const items: PaydayBasketItem[] = [];
  for (const staple of PAYDAY_STAPLES) {
    const result = searchSingleItemComparison(
      staple.query,
      activeCatalogue,
      ownedCards
    );
    const cheapest = result?.cheapestProduct;
    if (!cheapest) continue;
    const price = getSingleUnitPrice(cheapest, ownedCards);
    items.push({
      query: staple.query,
      label: staple.label,
      product: cheapest,
      price,
    });
  }
  return items;
}

export function paydayBasketTotal(items: PaydayBasketItem[]): number {
  const sum = items.reduce((acc, item) => acc + (Number.isFinite(item.price) ? item.price : 0), 0);
  return Math.round(sum * 100) / 100;
}

export function buildPaydayWhatsAppText(items: PaydayBasketItem[]): string {
  const lines = items.map((item) => {
    const storeLabel = getShopInfo(item.product.store).label;
    return `• ${item.product.name} (${storeLabel}) — ${formatZar(item.price)}`;
  });
  const total = paydayBasketTotal(items);
  return [
    'Payday stock-up — Grocery Buddy ZA',
    '',
    ...lines,
    '',
    `Total: ${formatZar(total)}`,
    '',
    buildShareFooterLine('list'),
  ].join('\n');
}
