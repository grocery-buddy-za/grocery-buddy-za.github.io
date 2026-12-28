import {
  getSingleUnitPrice,
  normalizeProductKey,
  parseSingleQuery,
  scoreCandidatesForQuery,
} from './matcher';
import type {
  IndexedProduct,
  LoyaltyCardKey,
  ParsedReceiptSlip,
  PersonalInflationItem,
  PersonalInflationResult,
  ReceiptLineItem,
  StoredReceiptSlip,
} from '../types/grocery';
import {buildShareFooterLine} from './shareLinks';

export const MIN_REPEAT_PRODUCTS_FOR_INFLATION = 8;

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function normalizeReceiptProductName(name: string): string {
  const key = normalizeProductKey(name);
  if (key.length >= 2) return key;
  return name
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function hasLinePriceMismatch(
  qty: number,
  unitPrice: number,
  lineTotal: number
): boolean {
  if (!Number.isFinite(qty) || !Number.isFinite(unitPrice) || !Number.isFinite(lineTotal)) {
    return true;
  }
  if (qty <= 0 || unitPrice < 0 || lineTotal < 0) return true;
  const expected = qty * unitPrice;
  return Math.abs(expected - lineTotal) > 0.05;
}

export function normalizeParsedReceipt(
  raw: unknown,
  fallbackDateIso = new Date().toISOString().slice(0, 10)
): ParsedReceiptSlip | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const store =
    typeof obj.store === 'string' && obj.store.trim()
      ? obj.store.trim().slice(0, 60)
      : '';
  if (!store) return null;

  const rawDate = typeof obj.date === 'string' ? obj.date.trim() : '';
  const date = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : fallbackDateIso;

  const branch =
    typeof obj.branch === 'string' && obj.branch.trim()
      ? obj.branch.trim().slice(0, 80)
      : undefined;

  if (!Array.isArray(obj.lines) || obj.lines.length === 0) return null;

  const lines: ReceiptLineItem[] = [];
  for (let idx = 0; idx < Math.min(obj.lines.length, 120); idx++) {
    const lineRaw = obj.lines[idx];
    if (!lineRaw || typeof lineRaw !== 'object') continue;
    const item = lineRaw as Record<string, unknown>;
    const name =
      typeof item.name === 'string' ? item.name.trim().slice(0, 120) : '';
    if (!name) continue;

    const rawQty = Number(item.qty);
    const qty = Number.isFinite(rawQty) && rawQty > 0 ? round2(Math.min(999, rawQty)) : 1;

    const rawLineTotal = Number(item.lineTotal);
    const rawUnitPrice = Number(item.unitPrice);
    const lineTotal =
      Number.isFinite(rawLineTotal) && rawLineTotal >= 0
        ? round2(rawLineTotal)
        : Number.isFinite(rawUnitPrice) && rawUnitPrice >= 0
          ? round2(rawUnitPrice * qty)
          : NaN;
    const unitPrice =
      Number.isFinite(rawUnitPrice) && rawUnitPrice >= 0
        ? round2(rawUnitPrice)
        : Number.isFinite(lineTotal) && qty > 0
          ? round2(lineTotal / qty)
          : NaN;

    if (!Number.isFinite(lineTotal) || !Number.isFinite(unitPrice)) continue;

    lines.push({
      id: `line-${idx + 1}`,
      name,
      normalisedName: normalizeReceiptProductName(name),
      qty,
      unitPrice,
      lineTotal,
      confidenceFlag: hasLinePriceMismatch(qty, unitPrice, lineTotal),
    });
  }

  if (lines.length === 0) return null;

  const computedTotal = round2(lines.reduce((sum, l) => sum + l.lineTotal, 0));
  const rawTotal = Number(obj.total);
  const total =
    Number.isFinite(rawTotal) && rawTotal > 0 ? round2(rawTotal) : computedTotal;

  return {
    store,
    ...(branch ? {branch} : {}),
    date,
    lines,
    total,
  };
}

export function matchReceiptLineToCatalogue(
  line: ReceiptLineItem,
  catalogue: IndexedProduct[],
  ownedCards: LoyaltyCardKey[] = []
): ReceiptLineItem {
  if (!catalogue.length || !line.name.trim()) return line;
  const parsed = parseSingleQuery(line.name);
  if (!parsed.tokens.length) return line;

  const cands = scoreCandidatesForQuery(parsed, catalogue, true, ownedCards).filter(
    (c) => c.offTopic === 0 && c.score >= 5
  );
  const best = cands[0]?.c;
  if (!best) return line;

  return {
    ...line,
    productId: best.id,
    matchedProductName: best.name,
    unitMetric: best.unitPrice?.unitMetric,
    unitAmount: best.unitPrice?.totalQuantity,
  };
}

export function matchReceiptLinesToCatalogue(
  lines: ReceiptLineItem[],
  catalogue: IndexedProduct[],
  ownedCards: LoyaltyCardKey[] = []
): ReceiptLineItem[] {
  return lines.map((line) => matchReceiptLineToCatalogue(line, catalogue, ownedCards));
}

export function buildStoredReceiptSlip(
  parsed: ParsedReceiptSlip,
  createdAt = Date.now(),
  id = `slip-${createdAt.toString(36)}`
): StoredReceiptSlip {
  const cleanDate = /^\d{4}-\d{2}-\d{2}$/.test(parsed.date)
    ? parsed.date
    : new Date(createdAt).toISOString().slice(0, 10);
  const lines = parsed.lines.map((l, idx) => {
    const qty = Math.max(0.01, round2(Number(l.qty) || 1));
    const unitPrice = Math.max(0, round2(Number(l.unitPrice) || 0));
    const lineTotal = Math.max(0, round2(Number(l.lineTotal) || 0));
    return {
      id: l.id || `line-${idx + 1}`,
      name: l.name.trim().slice(0, 120),
      normalisedName: normalizeReceiptProductName(l.name),
      qty,
      unitPrice,
      lineTotal,
      confidenceFlag: hasLinePriceMismatch(qty, unitPrice, lineTotal),
      ...(l.productId ? {productId: l.productId} : {}),
      ...(l.matchedProductName ? {matchedProductName: l.matchedProductName} : {}),
      ...(l.unitMetric ? {unitMetric: l.unitMetric} : {}),
      ...(typeof l.unitAmount === 'number' && Number.isFinite(l.unitAmount)
        ? {unitAmount: l.unitAmount}
        : {}),
    };
  });

  const computedTotal = round2(lines.reduce((s, l) => s + l.lineTotal, 0));
  const total =
    Number.isFinite(parsed.total) && parsed.total > 0
      ? round2(parsed.total)
      : computedTotal;

  // Store only structured text/numbers — strictly no image bytes or branch PII
  return {
    id,
    store: parsed.store.trim().slice(0, 60),
    date: cleanDate,
    monthKey: cleanDate.slice(0, 7),
    lines,
    total,
    createdAt,
  };
}

interface MonthObservation {
  monthKey: string;
  date: string;
  totalSpend: number;
  totalQty: number;
  displayName: string;
}

function getInflationBucketKey(line: ReceiptLineItem): string {
  if (line.productId) return `prod:${line.productId}`;
  const norm = line.normalisedName || normalizeReceiptProductName(line.name);
  return `txt:${norm}`;
}

function getComparableUnitPrice(line: ReceiptLineItem): number {
  const qty = Math.max(0.01, line.qty || 1);
  if (line.lineTotal > 0) return round2(line.lineTotal / qty);
  return round2(Math.max(0, line.unitPrice));
}

export function computePersonalInflation(
  slips: StoredReceiptSlip[]
): PersonalInflationResult {
  const allMonths = new Set<string>();
  const productBuckets = new Map<string, Map<string, MonthObservation>>();

  const sortedSlips = [...slips].sort((a, b) => a.date.localeCompare(b.date));

  for (const slip of sortedSlips) {
    const monthKey =
      /^\d{4}-\d{2}$/.test(slip.monthKey)
        ? slip.monthKey
        : slip.date.slice(0, 7);
    if (!/^\d{4}-\d{2}$/.test(monthKey)) continue;
    allMonths.add(monthKey);

    for (const line of slip.lines) {
      if (!line.name.trim()) continue;
      const unitP = getComparableUnitPrice(line);
      if (unitP <= 0) continue;
      const qty = Math.max(0.01, Number(line.qty) || 1);
      const bucketKey = getInflationBucketKey(line);

      let monthMap = productBuckets.get(bucketKey);
      if (!monthMap) {
        monthMap = new Map<string, MonthObservation>();
        productBuckets.set(bucketKey, monthMap);
      }

      const existing = monthMap.get(monthKey);
      const lineSpend = unitP * qty;
      if (existing) {
        existing.totalSpend += lineSpend;
        existing.totalQty += qty;
        existing.date = slip.date;
      } else {
        monthMap.set(monthKey, {
          monthKey,
          date: slip.date,
          totalSpend: lineSpend,
          totalQty: qty,
          displayName: line.matchedProductName || line.name,
        });
      }
    }
  }

  const repeatItems: PersonalInflationItem[] = [];
  let baselineSpendSum = 0;
  let latestSpendSum = 0;

  for (const [key, monthMap] of productBuckets.entries()) {
    if (monthMap.size < 2) continue;
    const months = [...monthMap.values()].sort((a, b) =>
      a.monthKey.localeCompare(b.monthKey)
    );
    const first = months[0];
    const latest = months[months.length - 1];
    const firstUnitPrice = round2(first.totalSpend / Math.max(0.01, first.totalQty));
    const latestUnitPrice = round2(latest.totalSpend / Math.max(0.01, latest.totalQty));
    if (firstUnitPrice <= 0 || latestUnitPrice <= 0) continue;

    const changePct = round2(((latestUnitPrice - firstUnitPrice) / firstUnitPrice) * 100);
    // Quantity-weighted Laspeyres-style basket cost using user's latest purchased qty
    const weightQty = latest.totalQty;
    baselineSpendSum += firstUnitPrice * weightQty;
    latestSpendSum += latestUnitPrice * weightQty;

    repeatItems.push({
      key,
      displayName: latest.displayName,
      firstMonth: first.monthKey,
      latestMonth: latest.monthKey,
      firstUnitPrice,
      latestUnitPrice,
      latestQty: round2(weightQty),
      changePct,
      monthCount: months.length,
    });
  }

  repeatItems.sort((a, b) => Math.abs(b.changePct) - Math.abs(a.changePct));
  const repeatProductCount = repeatItems.length;

  if (repeatProductCount < MIN_REPEAT_PRODUCTS_FOR_INFLATION) {
    return {
      status: 'insufficient_data',
      repeatProductCount,
      minimumRequired: MIN_REPEAT_PRODUCTS_FOR_INFLATION,
      slipCount: slips.length,
      monthCount: allMonths.size,
      weightedInflationPct: null,
      items: repeatItems,
    };
  }

  const weightedInflationPct =
    baselineSpendSum > 0
      ? round2(((latestSpendSum - baselineSpendSum) / baselineSpendSum) * 100)
      : 0;

  return {
    status: 'ready',
    repeatProductCount,
    minimumRequired: MIN_REPEAT_PRODUCTS_FOR_INFLATION,
    slipCount: slips.length,
    monthCount: allMonths.size,
    weightedInflationPct,
    items: repeatItems,
  };
}

export function buildPersonalInflationShareSummaryText(
  result: PersonalInflationResult
): string {
  if (result.status !== 'ready' || result.weightedInflationPct === null) {
    return '';
  }
  const sign = result.weightedInflationPct > 0 ? '+' : '';
  return `My Personal Grocery Basket Change: ${sign}${result.weightedInflationPct.toFixed(1)}% across ${result.repeatProductCount} repeat items (${result.monthCount} months) · Grocery Buddy ZA\n${buildShareFooterLine('list')}`;
}

export {getSingleUnitPrice};
