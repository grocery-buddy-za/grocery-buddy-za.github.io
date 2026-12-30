import {SHOPS} from '../data/categories';
import {
  ENDED_ITEM_NOTICE,
  formatShortDate,
  formatZar,
  getEffectiveValidUntil,
  getJhbTodayIso,
  getShopInfo,
  getStoreLoyaltyProgram,
  isSpecialExpired,
} from './format';
import {
  computeOrderLineSaving,
  computeProductCostForQty,
  formatEffectiveUnitPrice,
  getSingleUnitPrice,
} from './matcher';
import {formatMultiBuyLabel} from './promoNormalizer';
import {buildShareFooterLine} from './shareLinks';
import type {
  CatalogueMeta,
  CustomListItem,
  IndexedProduct,
  LoyaltyCardKey,
  ShopKey,
} from '../types/grocery';

export interface OrderPdfLineItem {
  id: string;
  name: string;
  qty: number;
  aisle: string;
  checked: boolean;
  unitPriceEach: number;
  lineTotal: number;
  lineSaved: number;
  unitDisplay: string;
  promoNote: string;
  validUntil?: string;
  shareNote?: string;
  expired?: boolean;
}

export interface OrderPdfStoreSection {
  store: ShopKey;
  label: string;
  color: string;
  items: OrderPdfLineItem[];
  subtotal: number;
  savedSubtotal: number;
  onlineOnly?: boolean;
}

export interface OrderPdfCustomItem {
  id: string;
  name: string;
  qty: number;
  estimatedPrice: number;
  lineTotal: number;
  checked: boolean;
}

export interface OrderPdfSummary {
  title: string;
  generatedAtLabel: string;
  dateIso: string;
  catalogueUpdatedLabel: string;
  fileName: string;
  stores: OrderPdfStoreSection[];
  customItems: OrderPdfCustomItem[];
  customSubtotal: number;
  totalItems: number;
  totalUnits: number;
  checkedItemsCount: number;
  totalCost: number;
  estimatedSaved: number;
  budget: number;
  remainingBudget: number;
}

export interface BuildOrderPdfOptions {
  order: Record<string, number>;
  byId: Map<string, IndexedProduct>;
  checkedIds?: string[];
  customItems?: CustomListItem[];
  budget?: number;
  ownedCards?: LoyaltyCardKey[];
  catalogueMeta?: CatalogueMeta | null;
  catalogueUpdated?: string;
  todayOverride?: string;
  sortByAisle?: boolean;
  showUnitPrices?: boolean;
  includeChecked?: boolean;
  now?: Date;
}

/**
 * Normalizes text into clean printable ASCII/Latin-1 so standard PDF fonts
 * render South African Rand values and item names without garbled glyphs.
 */
export function sanitizePdfText(raw: string): string {
  return String(raw || '')
    .replace(/[\u2018\u2019\u201A]/g, "'")
    .replace(/[\u201C\u201D\u201E]/g, '"')
    .replace(/[\u2013\u2014\u2212]/g, '-')
    .replace(/\u00B7|\u2022/g, '-')
    .replace(/\u2192/g, '->')
    .replace(/\u00D7/g, 'x')
    .replace(/\u00A0/g, ' ')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function roundMoney(value: number): number {
  return Math.round((Number.isFinite(value) ? value : 0) * 100) / 100;
}

function formatCatalogueCheckedDate(raw?: string): string {
  const clean = typeof raw === 'string' ? raw.trim() : '';
  if (!clean || clean === 'recently') return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) {
    const d = new Date(`${clean}T00:00:00`);
    if (!Number.isNaN(d.getTime())) {
      try {
        return d.toLocaleDateString('en-ZA', {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
        });
      } catch {
        return clean;
      }
    }
  }
  return clean;
}

function formatDateStamp(now: Date): {dateIso: string; generatedAtLabel: string} {
  const dateIso = getJhbTodayIso(now.getTime());
  let generatedAtLabel = dateIso;
  try {
    generatedAtLabel = now.toLocaleDateString('en-ZA', {
      timeZone: 'Africa/Johannesburg',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    generatedAtLabel = dateIso;
  }
  return {dateIso, generatedAtLabel};
}

export function buildOrderPdfSummary({
  order,
  byId,
  checkedIds = [],
  customItems = [],
  budget = 0,
  ownedCards = [],
  catalogueMeta,
  catalogueUpdated,
  todayOverride,
  sortByAisle = true,
  showUnitPrices = true,
  includeChecked = true,
  now = new Date(),
}: BuildOrderPdfOptions): OrderPdfSummary {
  const todayIso = todayOverride || getJhbTodayIso(now.getTime());
  const checkedSet = new Set(checkedIds);
  const grouped: Record<ShopKey, Array<{item: IndexedProduct; qty: number}>> = {
    checkers: [],
    pnp: [],
    shoprite: [],
    spar: [],
    woolworths: [],
    makro: [],
    dischem: [],
    clicks: [],
    takealot: [],
  };

  for (const [id, qty] of Object.entries(order)) {
    if (!Number.isFinite(qty) || qty <= 0) continue;
    const item = byId.get(id);
    if (!item) continue;
    if (!includeChecked && checkedSet.has(id)) continue;
    grouped[item.store].push({item, qty});
  }

  if (sortByAisle) {
    for (const store of Object.keys(grouped) as ShopKey[]) {
      grouped[store].sort(
        (a, b) =>
          a.item.aisle.localeCompare(b.item.aisle) ||
          a.item.name.localeCompare(b.item.name)
      );
    }
  }

  const stores: OrderPdfStoreSection[] = [];
  let rawTotalCost = 0;
  let rawEstimatedSaved = 0;
  let totalItems = 0;
  let totalUnits = 0;
  let checkedItemsCount = 0;

  for (const shop of SHOPS) {
    const entries = grouped[shop.key];
    if (!entries.length) continue;

    const shopInfo = getShopInfo(shop.key);
    let rawSubtotal = 0;
    let rawSavedSubtotal = 0;
    const items: OrderPdfLineItem[] = entries.map(({item, qty}) => {
      const isChecked = checkedSet.has(item.id);
      if (isChecked) checkedItemsCount += 1;

      const expired = isSpecialExpired(
        item,
        catalogueMeta?.shops[item.store],
        todayIso
      );
      totalItems += 1;
      totalUnits += qty;

      if (expired) {
        return {
          id: item.id,
          name: item.name,
          qty,
          aisle: item.aisle,
          checked: isChecked,
          unitPriceEach: 0,
          lineTotal: 0,
          lineSaved: 0,
          unitDisplay: '',
          promoNote: ENDED_ITEM_NOTICE,
          expired: true,
        };
      }

      const calc = computeProductCostForQty(item, qty, ownedCards);
      const effEach = getSingleUnitPrice(item, ownedCards);
      const lineSaved = computeOrderLineSaving(item, qty, ownedCards);

      const notes: string[] = [];
      const shareLabels: string[] = [];
      const validUntil = getEffectiveValidUntil(item, catalogueMeta?.shops[item.store]);
      const cardProgramName = item.card ? getStoreLoyaltyProgram(item.store).name : '';

      if (item.multiBuy) {
        const mbLabel = formatMultiBuyLabel(item.multiBuy, item.card, item.store);
        notes.push(`${mbLabel}${calc.multiBuyApplied ? ' (applied)' : ''}`);
        shareLabels.push(mbLabel);
      }
      if (item.card && item.cardPrice < item.price) {
        const hasCard = ownedCards.includes(item.card);
        notes.push(
          hasCard
            ? 'Card price'
            : `Shelf (${formatZar(item.cardPrice)} w/ card)`
        );
        if (!item.multiBuy) {
          shareLabels.push(
            hasCard
              ? cardProgramName
              : `${formatZar(item.cardPrice)} w/ ${cardProgramName}`
          );
        }
      } else if (!item.multiBuy && item.combo.detailText) {
        notes.push(item.combo.detailText);
      } else if (
        !item.multiBuy &&
        item.combo.regularPrice &&
        item.combo.regularPrice > item.price
      ) {
        notes.push(`Was ${formatZar(item.combo.regularPrice)}`);
      }

      rawSubtotal += calc.cost;
      rawSavedSubtotal += lineSaved;

      return {
        id: item.id,
        name: item.name,
        qty,
        aisle: item.aisle,
        checked: isChecked,
        unitPriceEach: roundMoney(effEach),
        lineTotal: roundMoney(calc.cost),
        lineSaved: roundMoney(lineSaved),
        unitDisplay: showUnitPrices
          ? formatEffectiveUnitPrice(item, ownedCards)
          : '',
        promoNote: notes.join(' - '),
        ...(validUntil ? {validUntil} : {}),
        ...(shareLabels.length > 0 ? {shareNote: shareLabels.join(', ')} : {}),
        expired: false,
      };
    });

    rawTotalCost += rawSubtotal;
    rawEstimatedSaved += rawSavedSubtotal;

    stores.push({
      store: shop.key,
      label: shopInfo.label,
      color: shop.color,
      items,
      subtotal: roundMoney(rawSubtotal),
      savedSubtotal: roundMoney(rawSavedSubtotal),
      ...(shopInfo.onlineOnly ? {onlineOnly: true} : {}),
    });
  }

  const filteredCustomItems: OrderPdfCustomItem[] = [];
  let rawCustomSubtotal = 0;
  for (const c of customItems) {
    if (!includeChecked && c.checked) continue;
    const qty = Number.isFinite(c.qty) && c.qty > 0 ? c.qty : 1;
    const estPrice = Math.max(0, Number(c.estimatedPrice) || 0);
    const rawLine = estPrice * qty;
    if (c.checked) checkedItemsCount += 1;
    totalItems += 1;
    totalUnits += qty;
    rawCustomSubtotal += rawLine;
    filteredCustomItems.push({
      id: c.id,
      name: c.name,
      qty,
      estimatedPrice: roundMoney(estPrice),
      lineTotal: roundMoney(rawLine),
      checked: Boolean(c.checked),
    });
  }

  const customSubtotal = roundMoney(rawCustomSubtotal);
  const totalCost = roundMoney(rawTotalCost + rawCustomSubtotal);
  const estimatedSaved = roundMoney(rawEstimatedSaved);
  const safeBudget = roundMoney(Math.max(0, budget));
  const remainingBudget = roundMoney(safeBudget - totalCost);
  const {dateIso, generatedAtLabel} = formatDateStamp(now);

  return {
    title: 'Grocery Buddy ZA',
    generatedAtLabel,
    dateIso,
    catalogueUpdatedLabel: catalogueUpdated || 'recently',
    fileName: `grocery-buddy-za-order-${dateIso}.pdf`,
    stores,
    customItems: filteredCustomItems,
    customSubtotal,
    totalItems,
    totalUnits,
    checkedItemsCount,
    totalCost,
    estimatedSaved,
    budget: safeBudget,
    remainingBudget,
  };
}

export interface BuildOrderShareTextOptions {
  order: Record<string, number>;
  byId: Map<string, IndexedProduct>;
  customItems?: CustomListItem[];
  ownedCards?: LoyaltyCardKey[];
  catalogueMeta?: CatalogueMeta | null;
  catalogueUpdated?: string;
  todayOverride?: string;
}

export function buildOrderShareText({
  order,
  byId,
  customItems = [],
  ownedCards = [],
  catalogueMeta,
  catalogueUpdated,
  todayOverride,
}: BuildOrderShareTextOptions): string {
  const summary = buildOrderPdfSummary({
    order,
    byId,
    customItems,
    ownedCards,
    catalogueMeta,
    catalogueUpdated,
    todayOverride,
    sortByAisle: false,
    showUnitPrices: false,
  });

  const catalogueDate = formatCatalogueCheckedDate(
    catalogueUpdated || catalogueMeta?.updated
  );
  const lines: string[] = ['Grocery Buddy ZA Order:'];
  if (catalogueDate) {
    lines.push(`Prices checked on ${catalogueDate}`);
  }
  for (const section of summary.stores) {
    lines.push(
      `\n${section.label}${section.onlineOnly ? ' (excludes delivery)' : ''}:`
    );
    for (const item of section.items) {
      if (item.expired) {
        lines.push(`- ${item.qty}x ${item.name} (${ENDED_ITEM_NOTICE})`);
      } else {
        const parts: string[] = [formatZar(item.lineTotal)];
        if (item.shareNote) {
          parts.push(item.shareNote);
        }
        if (item.validUntil) {
          parts.push(`ends ${formatShortDate(item.validUntil)}`);
        }
        lines.push(`- ${item.qty}x ${item.name} (${parts.join(', ')})`);
      }
    }
  }
  if (summary.customItems.length > 0) {
    lines.push('\nOther items:');
    for (const item of summary.customItems) {
      lines.push(`- ${item.qty}x ${item.name} (${formatZar(item.lineTotal)})`);
    }
  }

  const hasOnlineOnly = summary.stores.some((s) => s.onlineOnly);
  lines.push(
    `\nEstimated total: ${formatZar(summary.totalCost)}${hasOnlineOnly ? ' (excludes delivery)' : ''}`
  );
  if (summary.estimatedSaved > 0) {
    lines.push(`Estimated savings: ${formatZar(summary.estimatedSaved)}`);
  }
  lines.push('Prices vary by store and province.');
  lines.push(buildShareFooterLine('list'));

  return lines.join('\n');
}
