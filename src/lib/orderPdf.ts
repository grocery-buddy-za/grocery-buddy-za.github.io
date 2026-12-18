import {jsPDF} from 'jspdf';
import {SHOPS} from '../data/categories';
import {formatZar, getJhbTodayIso, getShopInfo} from './format';
import {
  ALL_LOYALTY_CARDS,
  computeOrderLineSaving,
  computeProductCostForQty,
  formatEffectiveUnitPrice,
  getSingleUnitPrice,
} from './matcher';
import type {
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
}

export interface OrderPdfStoreSection {
  store: ShopKey;
  label: string;
  color: string;
  items: OrderPdfLineItem[];
  subtotal: number;
  savedSubtotal: number;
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
  catalogueUpdated?: string;
  sortByAisle?: boolean;
  showUnitPrices?: boolean;
  includeChecked?: boolean;
  now?: Date;
}

export interface RenderOrderPdfOptions {
  includePrices?: boolean;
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

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return [158, 11, 56];
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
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
  ownedCards = ALL_LOYALTY_CARDS,
  catalogueUpdated,
  sortByAisle = true,
  showUnitPrices = true,
  includeChecked = true,
  now = new Date(),
}: BuildOrderPdfOptions): OrderPdfSummary {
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

      const calc = computeProductCostForQty(item, qty, ownedCards);
      const effEach = getSingleUnitPrice(item, ownedCards);
      const lineSaved = computeOrderLineSaving(item, qty, ownedCards);

      const notes: string[] = [];
      if (item.multiBuy) {
        notes.push(
          `${item.multiBuy.qty} for ${formatZar(item.multiBuy.bundlePrice)}${
            calc.multiBuyApplied ? ' (applied)' : ''
          }`
        );
      }
      if (item.card && item.cardPrice < item.price) {
        notes.push(
          ownedCards.includes(item.card)
            ? 'Card price'
            : `Shelf (${formatZar(item.cardPrice)} w/ card)`
        );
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
      totalItems += 1;
      totalUnits += qty;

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

export function generateOrderPdfDocument(
  summary: OrderPdfSummary,
  options: RenderOrderPdfOptions = {}
): jsPDF {
  const includePrices = options.includePrices ?? true;
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pageWidth = 210;
  const pageHeight = 297;
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;
  const bottomLimit = pageHeight - 16;

  let y = 0;

  const drawTopHeader = (isContinuation: boolean) => {
    if (!isContinuation) {
      // Brand gradient-inspired header band (#9E0B38 + #005AA9 accent bar)
      doc.setFillColor(158, 11, 56);
      doc.rect(0, 0, pageWidth, 24, 'F');
      doc.setFillColor(0, 90, 169);
      doc.rect(0, 24, pageWidth, 1.8, 'F');

      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(17);
      doc.text('Grocery Buddy ZA', margin, 11.5);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.5);
      doc.text(
        includePrices
          ? 'Shopping List & Order Summary'
          : 'Printable Shopping Checklist',
        margin,
        18
      );

      doc.setFontSize(8.5);
      doc.text(
        sanitizePdfText(`Date: ${summary.generatedAtLabel}`),
        pageWidth - margin,
        11,
        {align: 'right'}
      );
      doc.text(
        sanitizePdfText(`Specials updated: ${summary.catalogueUpdatedLabel}`),
        pageWidth - margin,
        17.5,
        {align: 'right'}
      );
      y = 32;
    } else {
      doc.setFillColor(158, 11, 56);
      doc.rect(0, 0, pageWidth, 10, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.text('Grocery Buddy ZA - Order Summary (continued)', margin, 6.6);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.text(
        sanitizePdfText(summary.generatedAtLabel),
        pageWidth - margin,
        6.6,
        {align: 'right'}
      );
      y = 16;
    }
  };

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > bottomLimit) {
      doc.addPage();
      drawTopHeader(true);
    }
  };

  const drawCheckbox = (x: number, boxY: number, checked: boolean) => {
    doc.setLineWidth(0.35);
    if (checked) {
      doc.setFillColor(4, 120, 87);
      doc.setDrawColor(4, 120, 87);
      doc.roundedRect(x, boxY, 3.8, 3.8, 0.7, 0.7, 'FD');
      doc.setDrawColor(255, 255, 255);
      doc.setLineWidth(0.5);
      doc.line(x + 0.85, boxY + 2.0, x + 1.6, boxY + 2.75);
      doc.line(x + 1.6, boxY + 2.75, x + 3.0, boxY + 1.05);
    } else {
      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(161, 161, 170);
      doc.roundedRect(x, boxY, 3.8, 3.8, 0.7, 0.7, 'FD');
    }
  };

  drawTopHeader(false);

  // KPI Summary Card
  doc.setFillColor(247, 247, 248);
  doc.setDrawColor(228, 228, 233);
  doc.setLineWidth(0.3);
  doc.roundedRect(margin, y, contentWidth, 18, 2.5, 2.5, 'FD');

  const cols = includePrices ? 4 : 2;
  const colW = contentWidth / cols;
  const stats: Array<{label: string; value: string; accent?: [number, number, number]}> = [
    {
      label: 'ITEMS IN LIST',
      value: `${summary.totalItems} item${summary.totalItems === 1 ? '' : 's'} (${summary.totalUnits} qty)`,
    },
  ];
  if (includePrices) {
    stats.push(
      {
        label: 'ESTIMATED TOTAL',
        value: formatZar(summary.totalCost),
      },
      {
        label: 'EST. SPECIALS SAVED',
        value: formatZar(summary.estimatedSaved),
        accent: [4, 120, 87],
      },
      {
        label: summary.budget > 0 ? 'BUDGET TARGET' : 'STORES',
        value:
          summary.budget > 0
            ? formatZar(summary.budget)
            : `${summary.stores.length} store${summary.stores.length === 1 ? '' : 's'}`,
      }
    );
  } else {
    stats.push({
      label: 'STORES',
      value: `${summary.stores.length} store${summary.stores.length === 1 ? '' : 's'}`,
    });
  }

  stats.forEach((stat, idx) => {
    const sx = margin + idx * colW + 4;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(113, 113, 122);
    doc.text(stat.label, sx, y + 6.2);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    if (stat.accent) {
      doc.setTextColor(stat.accent[0], stat.accent[1], stat.accent[2]);
    } else {
      doc.setTextColor(24, 24, 27);
    }
    doc.text(sanitizePdfText(stat.value), sx, y + 13);
  });

  y += 23;

  // Store-grouped sections
  for (const section of summary.stores) {
    ensureSpace(18);

    const [sr, sg, sb] = hexToRgb(section.color);
    doc.setFillColor(sr, sg, sb);
    doc.rect(margin, y, 2.2, 8.5, 'F');
    doc.setFillColor(244, 244, 246);
    doc.rect(margin + 2.2, y, contentWidth - 2.2, 8.5, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(24, 24, 27);
    doc.text(
      sanitizePdfText(`${section.label} (${section.items.length})`),
      margin + 5,
      y + 5.7
    );

    if (includePrices) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.text(
        sanitizePdfText(formatZar(section.subtotal)),
        pageWidth - margin - 3,
        y + 5.7,
        {align: 'right'}
      );
    }

    y += 10.5;

    // Column headers
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(113, 113, 122);
    doc.text('ITEM & DETAILS', margin + 7, y + 3);
    doc.text('QTY', includePrices ? pageWidth - margin - 34 : pageWidth - margin - 6, y + 3, {
      align: 'right',
    });
    if (includePrices) {
      doc.text('TOTAL', pageWidth - margin - 3, y + 3, {align: 'right'});
    }
    y += 4.5;
    doc.setDrawColor(228, 228, 233);
    doc.setLineWidth(0.25);
    doc.line(margin, y, pageWidth - margin, y);
    y += 1.5;

    for (const item of section.items) {
      const nameMaxWidth = includePrices ? contentWidth - 46 : contentWidth - 20;
      const cleanName = sanitizePdfText(item.name);
      doc.setFont('helvetica', item.checked ? 'normal' : 'bold');
      doc.setFontSize(9.2);
      const wrappedName: string[] = doc.splitTextToSize(cleanName, nameMaxWidth).slice(0, 2);

      const metaParts = [item.aisle];
      if (includePrices) {
        metaParts.push(`${formatZar(item.unitPriceEach)} ea`);
      }
      if (item.unitDisplay) {
        metaParts.push(item.unitDisplay);
      }
      if (item.promoNote) {
        metaParts.push(item.promoNote);
      }
      const metaLine = sanitizePdfText(metaParts.filter(Boolean).join(' - '));
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      const wrappedMeta: string[] = metaLine
        ? doc.splitTextToSize(metaLine, nameMaxWidth).slice(0, 1)
        : [];

      const rowHeight = Math.max(
        9.5,
        wrappedName.length * 4.2 + wrappedMeta.length * 3.5 + 3.2
      );
      ensureSpace(rowHeight + 1);

      drawCheckbox(margin + 1.2, y + 1.4, item.checked);

      doc.setFont('helvetica', item.checked ? 'normal' : 'bold');
      doc.setFontSize(9.2);
      if (item.checked) {
        doc.setTextColor(161, 161, 170);
      } else {
        doc.setTextColor(24, 24, 27);
      }
      wrappedName.forEach((line, idx) => {
        const lineY = y + 4.1 + idx * 4.2;
        doc.text(line, margin + 7.2, lineY);
        if (item.checked) {
          const textW = doc.getTextWidth(line);
          doc.setDrawColor(161, 161, 170);
          doc.setLineWidth(0.25);
          doc.line(margin + 7.2, lineY - 1.1, margin + 7.2 + textW, lineY - 1.1);
        }
      });

      if (wrappedMeta.length > 0) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.5);
        doc.setTextColor(113, 113, 122);
        doc.text(wrappedMeta[0], margin + 7.2, y + 4.1 + wrappedName.length * 4.2);
      }

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(63, 63, 70);
      doc.text(
        `x${item.qty}`,
        includePrices ? pageWidth - margin - 34 : pageWidth - margin - 6,
        y + 4.3,
        {align: 'right'}
      );

      if (includePrices) {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9.5);
        doc.setTextColor(24, 24, 27);
        doc.text(
          sanitizePdfText(formatZar(item.lineTotal)),
          pageWidth - margin - 3,
          y + 4.3,
          {align: 'right'}
        );
      }

      y += rowHeight;
      doc.setDrawColor(240, 240, 243);
      doc.setLineWidth(0.2);
      doc.line(margin + 7, y, pageWidth - margin, y);
      y += 1.2;
    }

    y += 4;
  }

  // Extra / Non-special items section
  if (summary.customItems.length > 0) {
    ensureSpace(16);
    doc.setFillColor(82, 82, 91);
    doc.rect(margin, y, 2.2, 8.5, 'F');
    doc.setFillColor(244, 244, 246);
    doc.rect(margin + 2.2, y, contentWidth - 2.2, 8.5, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(24, 24, 27);
    doc.text(
      `Extra / Non-special Items (${summary.customItems.length})`,
      margin + 5,
      y + 5.7
    );
    if (includePrices) {
      doc.setFontSize(10);
      doc.text(
        sanitizePdfText(formatZar(summary.customSubtotal)),
        pageWidth - margin - 3,
        y + 5.7,
        {align: 'right'}
      );
    }

    y += 10.5;

    for (const item of summary.customItems) {
      const nameMaxWidth = includePrices ? contentWidth - 46 : contentWidth - 20;
      doc.setFont('helvetica', item.checked ? 'normal' : 'bold');
      doc.setFontSize(9.2);
      const wrappedName: string[] = doc
        .splitTextToSize(sanitizePdfText(item.name), nameMaxWidth)
        .slice(0, 2);
      const rowHeight = Math.max(8.5, wrappedName.length * 4.2 + 3.2);
      ensureSpace(rowHeight + 1);

      drawCheckbox(margin + 1.2, y + 1.2, item.checked);

      doc.setTextColor(item.checked ? 161 : 24, item.checked ? 161 : 24, item.checked ? 170 : 27);
      wrappedName.forEach((line, idx) => {
        const lineY = y + 4 + idx * 4.2;
        doc.text(line, margin + 7.2, lineY);
        if (item.checked) {
          const textW = doc.getTextWidth(line);
          doc.setDrawColor(161, 161, 170);
          doc.setLineWidth(0.25);
          doc.line(margin + 7.2, lineY - 1.1, margin + 7.2 + textW, lineY - 1.1);
        }
      });

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(63, 63, 70);
      doc.text(
        `x${item.qty}`,
        includePrices ? pageWidth - margin - 34 : pageWidth - margin - 6,
        y + 4.2,
        {align: 'right'}
      );

      if (includePrices) {
        doc.setFontSize(9.5);
        doc.setTextColor(24, 24, 27);
        doc.text(
          sanitizePdfText(formatZar(item.lineTotal)),
          pageWidth - margin - 3,
          y + 4.2,
          {align: 'right'}
        );
      }

      y += rowHeight;
      doc.setDrawColor(240, 240, 243);
      doc.setLineWidth(0.2);
      doc.line(margin + 7, y, pageWidth - margin, y);
      y += 1.2;
    }

    y += 4;
  }

  // Grand total callout footer box
  if (includePrices) {
    ensureSpace(22);
    doc.setFillColor(255, 241, 244);
    doc.setDrawColor(254, 205, 216);
    doc.setLineWidth(0.35);
    doc.roundedRect(margin, y, contentWidth, 16, 2.5, 2.5, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(135, 9, 47);
    doc.text('Estimated Basket Total', margin + 4.5, y + 6.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(113, 113, 122);
    doc.text(
      sanitizePdfText(
        `Est. specials saved: ${formatZar(summary.estimatedSaved)} - Prices may differ in store`
      ),
      margin + 4.5,
      y + 12.2
    );

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13.5);
    doc.setTextColor(24, 24, 27);
    doc.text(
      sanitizePdfText(formatZar(summary.totalCost)),
      pageWidth - margin - 4.5,
      y + 10,
      {align: 'right'}
    );
  }

  // Page footer on every page
  const pageCount = doc.getNumberOfPages();
  for (let p = 1; p <= pageCount; p++) {
    doc.setPage(p);
    doc.setDrawColor(228, 228, 233);
    doc.setLineWidth(0.2);
    doc.line(margin, pageHeight - 12, pageWidth - margin, pageHeight - 12);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(113, 113, 122);
    doc.text(
      'Grocery Buddy ZA - Weekly SA Specials Comparison',
      margin,
      pageHeight - 7.5
    );
    doc.text(
      `Page ${p} of ${pageCount}`,
      pageWidth - margin,
      pageHeight - 7.5,
      {align: 'right'}
    );
  }

  return doc;
}

export function buildOrderPdfBlob(
  summary: OrderPdfSummary,
  options: RenderOrderPdfOptions = {}
): Blob {
  const doc = generateOrderPdfDocument(summary, options);
  return doc.output('blob');
}

export function downloadOrderPdf(
  summary: OrderPdfSummary,
  options: RenderOrderPdfOptions = {}
): void {
  const doc = generateOrderPdfDocument(summary, options);
  doc.save(summary.fileName);
}

export interface BuildOrderShareTextOptions {
  order: Record<string, number>;
  byId: Map<string, IndexedProduct>;
  customItems?: CustomListItem[];
  ownedCards?: LoyaltyCardKey[];
  catalogueUpdated?: string;
}

export function buildOrderShareText({
  order,
  byId,
  customItems = [],
  ownedCards = ALL_LOYALTY_CARDS,
  catalogueUpdated,
}: BuildOrderShareTextOptions): string {
  const summary = buildOrderPdfSummary({
    order,
    byId,
    customItems,
    ownedCards,
    catalogueUpdated,
    sortByAisle: false,
    showUnitPrices: false,
  });

  const lines: string[] = ['Grocery Buddy ZA Order:'];
  for (const section of summary.stores) {
    lines.push(`\n${section.label}:`);
    for (const item of section.items) {
      lines.push(`- ${item.qty}x ${item.name} (${formatZar(item.lineTotal)})`);
    }
  }
  if (summary.customItems.length > 0) {
    lines.push('\nOther items:');
    for (const item of summary.customItems) {
      lines.push(`- ${item.qty}x ${item.name} (${formatZar(item.lineTotal)})`);
    }
  }

  lines.push(`\nEstimated total: ${formatZar(summary.totalCost)}`);
  if (summary.estimatedSaved > 0) {
    lines.push(`Estimated savings: ${formatZar(summary.estimatedSaved)}`);
  }
  lines.push('Prices vary by store and province.');

  return lines.join('\n');
}

