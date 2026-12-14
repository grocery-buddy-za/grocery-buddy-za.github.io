export interface RawShopriteDealRow {
  store?: string;
  product_name?: string;
  barcode?: string;
  regular_price?: number | string;
  combo_sales_bonus?: string;
  sold_per?: string;
}

export interface ShopriteCatalogueEntry {
  name: string;
  price: number;
  cardPrice?: number;
  card?: 'xtra';
  eans?: string[];
  validUntil?: string;
  multiBuy?: {
    qty: number;
    bundlePrice: number;
    singlePrice: number;
    note?: string;
  };
  combo?: {
    packQty: number;
    singleEst?: number;
    note?: string;
  };
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function parseRandNum(raw: string): number {
  return parseFloat(String(raw).replace(/[,\s\u00a0]/g, ''));
}

function fmtR(n: number): string {
  return Number(n).toFixed(2);
}

export function extractShopriteDealDateRange(
  bonus?: string
): {validFrom: string; validUntil: string} | null {
  if (!bonus) return null;
  const m = bonus.match(
    /\[valid\s+(\d{4}-\d{2}-\d{2})\s+to\s+(\d{4}-\d{2}-\d{2})\]/i
  );
  if (!m) return null;
  return {validFrom: m[1], validUntil: m[2]};
}

export function pickBestShopriteRange(rows: RawShopriteDealRow[]): {
  validFrom: string;
  validUntil: string;
} {
  const counts = new Map<string, number>();
  for (const row of rows) {
    if (!row.combo_sales_bonus) continue;
    for (const match of row.combo_sales_bonus.matchAll(
      /\[valid\s+(\d{4}-\d{2}-\d{2})\s+to\s+(\d{4}-\d{2}-\d{2})\]/gi
    )) {
      const key = `${match[1]}|${match[2]}`;
      counts.set(key, (counts.get(key) || 0) + 1);
    }
  }
  let bestKey = '2026-11-23|2026-12-06';
  let bestCount = -1;
  for (const [key, count] of counts.entries()) {
    if (count > bestCount) {
      bestCount = count;
      bestKey = key;
    }
  }
  const [validFrom, validUntil] = bestKey.split('|');
  return {validFrom, validUntil};
}

export function getShopriteEffectiveUnitPrice(
  item: ShopriteCatalogueEntry
): number {
  if (item.cardPrice && item.cardPrice > 0) {
    return item.cardPrice;
  }
  if (item.multiBuy && item.multiBuy.qty > 1) {
    return round2(item.multiBuy.bundlePrice / item.multiBuy.qty);
  }
  return item.price;
}

function buildSinglePromoEntry(
  name: string,
  reg: number,
  promo: number,
  isXtra: boolean,
  validUntil?: string
): ShopriteCatalogueEntry | null {
  if (!Number.isFinite(promo) || promo <= 0 || promo >= reg) return null;
  if (isXtra) {
    return {
      name,
      price: reg,
      cardPrice: promo,
      card: 'xtra',
      ...(validUntil ? {validUntil} : {}),
      combo: {
        packQty: 1,
        singleEst: reg,
        note: `Xtra Savings: R${fmtR(promo)} (reg R${fmtR(reg)})`,
      },
    };
  }
  return {
    name,
    price: promo,
    ...(validUntil ? {validUntil} : {}),
    combo: {
      packQty: 1,
      singleEst: reg,
      note: `R${fmtR(promo)} (reg R${fmtR(reg)})`,
    },
  };
}

function buildMultiBuyEntry(
  name: string,
  reg: number,
  qty: number,
  bundlePrice: number,
  isXtra: boolean,
  validUntil?: string
): ShopriteCatalogueEntry | null {
  if (
    !Number.isFinite(qty) ||
    qty <= 1 ||
    !Number.isFinite(bundlePrice) ||
    bundlePrice <= 0
  ) {
    return null;
  }
  const singleEst = round2(qty * reg);
  if (bundlePrice >= singleEst) {
    return null;
  }
  const eachPrice = round2(bundlePrice / qty);
  const head = isXtra ? 'Xtra Savings: ' : '';
  const note = `${head}Buy ${qty} for R${fmtR(bundlePrice)} (R${fmtR(eachPrice)} each vs R${fmtR(reg)} single)`;
  return {
    name,
    price: bundlePrice,
    ...(isXtra ? {card: 'xtra'} : {}),
    ...(validUntil ? {validUntil} : {}),
    multiBuy: {
      qty,
      bundlePrice,
      singlePrice: reg,
      note,
    },
    combo: {
      packQty: qty,
      singleEst,
      note,
    },
  };
}

function convertClause(
  name: string,
  reg: number,
  rawClause: string
): ShopriteCatalogueEntry | null {
  const isXtra =
    !/\(All Members\)/i.test(rawClause) &&
    /\(Xtra Savings Members\)/i.test(rawClause);
  const validUntil = extractShopriteDealDateRange(rawClause)?.validUntil;

  const cl = rawClause
    .replace(
      /\s*\[valid\s+\d{4}-\d{2}-\d{2}\s+to\s+\d{4}-\d{2}-\d{2}\]\s*/gi,
      ' '
    )
    .replace(/\s*\((?:Xtra Savings Members|All Members)\)\s*/gi, ' ')
    .trim();

  if (!cl) return null;

  // 1) Now R44.99 | Now R2,599.99
  let m = cl.match(/^Now\s+R([\d,\s\u00a0]+(?:\.\d+)?)$/i);
  if (m) {
    return buildSinglePromoEntry(
      name,
      reg,
      round2(parseRandNum(m[1])),
      isXtra,
      validUntil
    );
  }

  // 2) Save R10 = R89.99 | Save 10% = R62.99
  m = cl.match(
    /^Save\s+(?:R[\d,\s\u00a0]+(?:\.\d+)?|\d+(?:\.\d+)?%)\s*=\s*R([\d,\s\u00a0]+(?:\.\d+)?)$/i
  );
  if (m) {
    return buildSinglePromoEntry(
      name,
      reg,
      round2(parseRandNum(m[1])),
      isXtra,
      validUntil
    );
  }

  // Multi-item bundles ("Buy All 3 ...", "Buy Both ...") are excluded from single-SKU pricing
  if (/^Buy\s+(?:All|Both)\b/i.test(cl)) {
    return null;
  }

  // 3) Buy (Any )?2 ... For R169.99 Each
  m = cl.match(
    /^Buy\s+(?:Any\s+)?(\d+)\b.*?\bFor\s+R([\d,\s\u00a0]+(?:\.\d+)?)\s+Each$/i
  );
  if (m) {
    const qty = Number(m[1]);
    const each = round2(parseRandNum(m[2]));
    return buildMultiBuyEntry(
      name,
      reg,
      qty,
      round2(qty * each),
      isXtra,
      validUntil
    );
  }

  // 4) Buy (Any )?3 ... For R99 (same-item / mix-and-match variant)
  m = cl.match(
    /^Buy\s+(?:Any\s+)?(\d+)\b.*?\bFor\s+R([\d,\s\u00a0]+(?:\.\d+)?)$/i
  );
  if (m) {
    const qty = Number(m[1]);
    const bundlePrice = round2(parseRandNum(m[2]));
    return buildMultiBuyEntry(name, reg, qty, bundlePrice, isXtra, validUntil);
  }

  // 5) Buy 2 ... And Add 1 Free
  m = cl.match(
    /^Buy\s+(?:Any\s+)?(\d+)\b.*?\bAnd\s+Add\s+(\d+)\s+Free$/i
  );
  if (m) {
    const paid = Number(m[1]);
    const free = Number(m[2]);
    return buildMultiBuyEntry(
      name,
      reg,
      paid + free,
      round2(paid * reg),
      isXtra,
      validUntil
    );
  }

  // 6) Buy Any Selected ... And Add A 2nd For Free | Buy Any 2 Selected ... And Add The Cheapest Free
  m = cl.match(
    /^Buy\s+(?:Any\s+(?:\d+\s+)?)?Selected\b.*?\bAnd\s+Add\s+(?:A\s+2nd\s+For|The\s+Cheapest)\s+Free$/i
  );
  if (m) {
    return buildMultiBuyEntry(name, reg, 2, round2(reg), isXtra, validUntil);
  }

  // 7) Buy 2 ... And Save R8
  m = cl.match(
    /^Buy\s+(?:Any\s+)?(\d+)\b.*?\bAnd\s+Save\s+R([\d,\s\u00a0]+(?:\.\d+)?)$/i
  );
  if (m) {
    const qty = Number(m[1]);
    const saveAmt = parseRandNum(m[2]);
    return buildMultiBuyEntry(
      name,
      reg,
      qty,
      round2(qty * reg - saveAmt),
      isXtra,
      validUntil
    );
  }

  // 8) Buy 2 ... And Save 15%
  m = cl.match(
    /^Buy\s+(?:Any\s+)?(\d+)\b.*?\bAnd\s+Save\s+(\d+(?:\.\d+)?)%$/i
  );
  if (m) {
    const qty = Number(m[1]);
    const pct = Number(m[2]);
    return buildMultiBuyEntry(
      name,
      reg,
      qty,
      round2(qty * reg * (1 - pct / 100)),
      isXtra,
      validUntil
    );
  }

  return null;
}

export function convertShopriteDealRow(
  row: RawShopriteDealRow
): ShopriteCatalogueEntry | null {
  const name = String(row.product_name || '').trim();
  const reg = round2(Number(row.regular_price) || 0);
  if (!name || reg <= 0) return null;

  const rawBarcode = String(row.barcode || '').trim();
  const eans = /^\d{4,18}$/.test(rawBarcode) ? [rawBarcode] : undefined;

  const rawBonus = String(row.combo_sales_bonus || '').trim();
  if (!rawBonus) {
    return {name, price: reg, ...(eans ? {eans} : {})};
  }

  const clauses = rawBonus
    .split(/\s*;\s*/)
    .map((s) => s.trim())
    .filter(Boolean);

  let best: ShopriteCatalogueEntry | null = null;
  let bestEffective = reg;

  for (const clause of clauses) {
    const candidate = convertClause(name, reg, clause);
    if (!candidate) continue;
    const eff = getShopriteEffectiveUnitPrice(candidate);
    if (eff < bestEffective) {
      best = candidate;
      bestEffective = eff;
    }
  }

  const resolved = best ?? {name, price: reg};
  return eans ? {...resolved, eans} : resolved;
}

export function buildShopriteCatalogueItems(
  rows: RawShopriteDealRow[]
): ShopriteCatalogueEntry[] {
  const byKey = new Map<string, ShopriteCatalogueEntry>();
  for (const row of rows) {
    const converted = convertShopriteDealRow(row);
    if (!converted) continue;
    const key = converted.name.toLowerCase().trim();
    const existing = byKey.get(key);
    if (
      !existing ||
      getShopriteEffectiveUnitPrice(converted) <
        getShopriteEffectiveUnitPrice(existing)
    ) {
      byKey.set(key, converted);
    }
  }
  return Array.from(byKey.values());
}
