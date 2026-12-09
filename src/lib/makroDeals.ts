import type {RawCatalogueItem} from '../types/grocery';

export interface RawMakroDealRow {
  store?: string;
  product_name?: string;
  regular_price?: number | string;
  combo_sales_bonus?: string;
}

export interface MakroCatalogueObject {
  name: string;
  price: number;
  combo: {
    packQty: number;
    singleEst: number;
    note: string;
  };
}

export interface MergeMakroStats {
  existingCount: number;
  rawRowCount: number;
  skippedInvalid: number;
  skippedExisting: number;
  dedupedIncoming: number;
  addedCount: number;
  addedWithSale: number;
}

export interface MergeMakroResult {
  items: Array<RawCatalogueItem | MakroCatalogueObject>;
  addedItems: MakroCatalogueObject[];
  stats: MergeMakroStats;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Normalizes Makro product names for duplicate detection across slight
 * punctuation, apostrophe, and unit-spacing differences (e.g. "Choc O Break"
 * vs "Choc-O-Break", "500 g" vs "500g").
 */
export function normalizeMakroNameKey(name: string): string {
  return String(name || '')
    .toLowerCase()
    .replace(/[\u2018\u2019\u2032'`]/g, '')
    .replace(/(\d)\s+(g|kg|ml|l|pack)\b/g, '$1$2')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function extractMakroItemName(entry: RawCatalogueItem): string {
  if (Array.isArray(entry)) {
    return String(entry[0] || '').trim();
  }
  return String(entry?.name || '').trim();
}

export function parseMakroSalePrice(
  bonus: string | undefined,
  regularPrice: number
): number | null {
  if (!bonus) return null;
  const m = String(bonus).match(/sale\s*:\s*r\s*(\d+(?:[.,]\d+)?)/i);
  if (!m) return null;
  const parsed = round2(parseFloat(m[1].replace(',', '.')));
  if (!Number.isFinite(parsed) || parsed <= 0 || parsed >= regularPrice) {
    return null;
  }
  return parsed;
}

export function convertMakroRow(
  row: RawMakroDealRow
): MakroCatalogueObject | null {
  if (row.store && !/^makro$/i.test(String(row.store).trim())) {
    return null;
  }
  const name = String(row.product_name || '')
    .replace(/\s+/g, ' ')
    .trim();
  const reg = round2(Number(row.regular_price));
  if (!name || !Number.isFinite(reg) || reg <= 0) {
    return null;
  }

  const salePrice = parseMakroSalePrice(row.combo_sales_bonus, reg);
  const effectivePrice = salePrice !== null ? salePrice : reg;

  return {
    name,
    price: effectivePrice,
    combo: {
      packQty: 1,
      singleEst: reg,
      note: '',
    },
  };
}

function hasSaleReduction(item: MakroCatalogueObject): boolean {
  return item.combo.singleEst > item.price + 0.005;
}

/**
 * Merges incoming Makro deals into an existing Makro catalogue array using
 * strict "insert if missing, do nothing if exists" semantics.
 *
 * All existing items stay untouched in their original array positions (preserving
 * existing prices, promos, metadata, and index-based `makro-N` IDs).
 * Duplicate rows within `incomingRows` for a missing product collapse to the
 * lowest effective price (or sale offer on equal price).
 */
export function mergeMissingMakroItems(
  existingItems: RawCatalogueItem[],
  incomingRows: RawMakroDealRow[]
): MergeMakroResult {
  const existingKeys = new Set<string>();
  for (const item of existingItems) {
    const key = normalizeMakroNameKey(extractMakroItemName(item));
    if (key) existingKeys.add(key);
  }

  const pendingByKey = new Map<string, MakroCatalogueObject>();
  let skippedInvalid = 0;
  let skippedExisting = 0;
  let dedupedIncoming = 0;

  for (const row of incomingRows) {
    const converted = convertMakroRow(row);
    if (!converted) {
      skippedInvalid += 1;
      continue;
    }

    const key = normalizeMakroNameKey(converted.name);
    if (!key) {
      skippedInvalid += 1;
      continue;
    }

    if (existingKeys.has(key)) {
      skippedExisting += 1;
      continue;
    }

    const prev = pendingByKey.get(key);
    if (!prev) {
      pendingByKey.set(key, converted);
      continue;
    }

    dedupedIncoming += 1;
    const prevSale = hasSaleReduction(prev);
    const nextSale = hasSaleReduction(converted);
    if (
      converted.price < prev.price - 0.005 ||
      (Math.abs(converted.price - prev.price) <= 0.005 &&
        nextSale &&
        !prevSale)
    ) {
      pendingByKey.set(key, converted);
    }
  }

  const addedItems = Array.from(pendingByKey.values());
  const addedWithSale = addedItems.filter(hasSaleReduction).length;

  return {
    items: [...existingItems, ...addedItems],
    addedItems,
    stats: {
      existingCount: existingItems.length,
      rawRowCount: incomingRows.length,
      skippedInvalid,
      skippedExisting,
      dedupedIncoming,
      addedCount: addedItems.length,
      addedWithSale,
    },
  };
}
