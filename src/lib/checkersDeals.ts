export interface RawCheckersDealRow {
  store?: string;
  product_name?: string;
  regular_price?: number | string;
  combo_sales_bonus?: string;
  sold_per?: string;
}

export interface CheckersCatalogueEntry {
  name: string;
  price: number;
  cardPrice?: number;
  card?: 'xtra';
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
  [k: string]: unknown;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function parseRandNum(raw: string): number {
  return parseFloat(String(raw).replace(/[,\s\u00a0]/g, ''));
}

function fmtR(n: number): string {
  const rounded = round2(n);
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2);
}

export function extractCheckersDateRange(
  bonus?: string
): {validFrom: string; validUntil: string} | null {
  if (!bonus) return null;
  const m = bonus.match(
    /\[valid\s+(\d{4}-\d{2}-\d{2})\s+to\s+(\d{4}-\d{2}-\d{2})\]/i
  );
  if (!m) return null;
  return {validFrom: m[1], validUntil: m[2]};
}

export function getCheckersEffectiveUnitPrice(
  item: Pick<CheckersCatalogueEntry, 'price' | 'cardPrice' | 'multiBuy'>
): number {
  if (item.cardPrice && item.cardPrice > 0) {
    return item.cardPrice;
  }
  if (item.multiBuy && item.multiBuy.qty > 1) {
    return round2(item.multiBuy.bundlePrice / item.multiBuy.qty);
  }
  return item.price;
}

function parseSingleCheckersClause(
  name: string,
  reg: number,
  clause: string,
  isKg: boolean
): CheckersCatalogueEntry {
  const isXtra = /\(Xtra Savings Members?\)/i.test(clause);
  const core = clause
    .replace(/\s*\(Xtra Savings Members?\)/gi, '')
    .replace(/\s*\(sold per kg\)/gi, '')
    .trim();

  if (!core) {
    return {name, price: reg};
  }

  // Cross-product multi-item combos ("Buy Both ... For R...", "Buy All 3 ... For R...", "Buy A ... And ... For R...")
  if (/^Buy\s+(?:Both|All\s+\d+|Any\s+Selected|A\s+)/i.test(core)) {
    const forR = core.match(/\s+For\s+R\s*([\d,\s\u00a0]+(?:\.\d+)?)$/i);
    const note = forR ? core : core;
    return {
      name,
      price: reg,
      ...(isXtra ? {card: 'xtra' as const} : {}),
      combo: {
        packQty: 1,
        singleEst: reg,
        note: `${isXtra ? 'Xtra Savings: ' : ''}${note}`,
      },
    };
  }

  // "Now R89.99"
  let m = core.match(/^Now\s+R\s*([\d,\s\u00a0]+(?:\.\d+)?)$/i);
  if (m) {
    const promo = round2(parseRandNum(m[1]));
    if (promo > 0 && promo < reg) {
      if (isXtra) {
        return {
          name,
          price: reg,
          cardPrice: promo,
          card: 'xtra',
          combo: {
            packQty: 1,
            singleEst: reg,
            note: `Xtra Savings: R${fmtR(promo)}${isKg ? '/kg' : ''} (reg R${fmtR(reg)}${isKg ? '/kg' : ''})`,
          },
        };
      }
      return {
        name,
        price: promo,
        combo: {
          packQty: 1,
          singleEst: reg,
          note: `Sale: R${fmtR(promo)}${isKg ? '/kg' : ''} (reg R${fmtR(reg)}${isKg ? '/kg' : ''})`,
        },
      };
    }
  }

  // "Save R50 = R99.99" or "Save R1,000 = R2999.99"
  m = core.match(
    /^Save\s+R\s*([\d,\s\u00a0]+(?:\.\d+)?)\s*=\s*R\s*([\d,\s\u00a0]+(?:\.\d+)?)$/i
  );
  if (m) {
    const promo = round2(parseRandNum(m[2]));
    if (promo > 0 && promo < reg) {
      if (isXtra) {
        return {
          name,
          price: reg,
          cardPrice: promo,
          card: 'xtra',
          combo: {
            packQty: 1,
            singleEst: reg,
            note: `Xtra Savings: R${fmtR(promo)}${isKg ? '/kg' : ''} (reg R${fmtR(reg)}${isKg ? '/kg' : ''})`,
          },
        };
      }
      return {
        name,
        price: promo,
        combo: {
          packQty: 1,
          singleEst: reg,
          note: `Sale: R${fmtR(promo)}${isKg ? '/kg' : ''} (reg R${fmtR(reg)}${isKg ? '/kg' : ''})`,
        },
      };
    }
  }

  // "Save 20% = R63.99"
  m = core.match(
    /^Save\s+(\d+(?:\.\d+)?)%\s*=\s*R\s*([\d,\s\u00a0]+(?:\.\d+)?)$/i
  );
  if (m) {
    const pct = Number(m[1]);
    const promo = round2(parseRandNum(m[2]));
    if (promo > 0 && promo < reg) {
      if (isXtra) {
        return {
          name,
          price: reg,
          cardPrice: promo,
          card: 'xtra',
          combo: {
            packQty: 1,
            singleEst: reg,
            note: `Xtra Savings: R${fmtR(promo)} (Save ${pct}%, reg R${fmtR(reg)})`,
          },
        };
      }
      return {
        name,
        price: promo,
        combo: {
          packQty: 1,
          singleEst: reg,
          note: `Save ${pct}%: R${fmtR(promo)} (reg R${fmtR(reg)})`,
        },
      };
    }
  }

  // "Buy [Any] 3 ... For R99" or "Buy3 ... For R40"
  m = core.match(
    /^Buy\s*(?:Any\s+)?(\d+)\s+.+?\s+For\s+R\s*([\d,\s\u00a0]+(?:\.\d+)?)$/i
  );
  if (m) {
    const qty = Number(m[1]);
    const bundlePrice = round2(parseRandNum(m[2]));
    if (qty > 1 && bundlePrice > 0) {
      const prefix = /^Buy\s+Any\b/i.test(core) ? `Any ${qty}` : `${qty}`;
      const note = `${prefix} for R${fmtR(bundlePrice)} (vs R${fmtR(reg)} each)`;
      return {
        name,
        price: bundlePrice,
        ...(isXtra ? {card: 'xtra' as const} : {}),
        multiBuy: {qty, bundlePrice, singlePrice: reg, note},
        combo: {packQty: qty, singleEst: round2(qty * reg), note},
      };
    }
    if (qty === 1 && bundlePrice > 0 && bundlePrice < reg) {
      return isXtra
        ? {
            name,
            price: reg,
            cardPrice: bundlePrice,
            card: 'xtra',
            combo: {
              packQty: 1,
              singleEst: reg,
              note: `Xtra Savings: R${fmtR(bundlePrice)} (reg R${fmtR(reg)})`,
            },
          }
        : {
            name,
            price: bundlePrice,
            combo: {
              packQty: 1,
              singleEst: reg,
              note: `Sale: R${fmtR(bundlePrice)} (reg R${fmtR(reg)})`,
            },
          };
    }
  }

  // "Buy [Any] N ... And Save X%"
  m = core.match(
    /^Buy\s*(?:Any\s+)?(\d+)\s+.+?\s+And\s+Save\s+(\d+(?:\.\d+)?)%$/i
  );
  if (m) {
    const qty = Number(m[1]);
    const pct = Number(m[2]);
    if (qty > 1 && pct > 0 && pct < 100) {
      const bundlePrice = round2(qty * reg * (1 - pct / 100));
      const note = `Any ${qty} for R${fmtR(bundlePrice)} (Save ${pct}%, vs R${fmtR(reg)} each)`;
      return {
        name,
        price: bundlePrice,
        ...(isXtra ? {card: 'xtra' as const} : {}),
        multiBuy: {qty, bundlePrice, singlePrice: reg, note},
        combo: {packQty: qty, singleEst: round2(qty * reg), note},
      };
    }
  }

  // "Buy [Any] N ... And Save RX"
  m = core.match(
    /^Buy\s*(?:Any\s+)?(\d+)\s+.+?\s+And\s+Save\s+R\s*([\d,\s\u00a0]+(?:\.\d+)?)$/i
  );
  if (m) {
    const qty = Number(m[1]);
    const saveAmt = parseRandNum(m[2]);
    const bundlePrice = round2(qty * reg - saveAmt);
    if (qty > 1 && bundlePrice > 0 && bundlePrice < qty * reg) {
      const note = `Any ${qty} for R${fmtR(bundlePrice)} (Save R${fmtR(saveAmt)}, vs R${fmtR(reg)} each)`;
      return {
        name,
        price: bundlePrice,
        ...(isXtra ? {card: 'xtra' as const} : {}),
        multiBuy: {qty, bundlePrice, singlePrice: reg, note},
        combo: {packQty: qty, singleEst: round2(qty * reg), note},
      };
    }
  }

  // "Buy [Any] N ... And Get The Cheapest Free"
  m = core.match(
    /^Buy\s*(?:Any\s+)?(\d+)\s+.+?\s+And\s+Get\s+The\s+Cheapest\s+Free$/i
  );
  if (m) {
    const qty = Number(m[1]);
    if (qty > 1) {
      const bundlePrice = round2((qty - 1) * reg);
      const note = `Buy ${qty}, Pay for ${qty - 1} (vs R${fmtR(reg)} each)`;
      return {
        name,
        price: bundlePrice,
        ...(isXtra ? {card: 'xtra' as const} : {}),
        multiBuy: {qty, bundlePrice, singlePrice: reg, note},
        combo: {packQty: qty, singleEst: round2(qty * reg), note},
      };
    }
  }

  // "Buy ... And Add A 2nd For Free"
  if (/And\s+Add\s+(?:A\s+)?2nd\s+For\s+Free/i.test(core)) {
    const note = `Buy 2, Pay for 1 (vs R${fmtR(reg)} each)`;
    return {
      name,
      price: reg,
      ...(isXtra ? {card: 'xtra' as const} : {}),
      multiBuy: {qty: 2, bundlePrice: reg, singlePrice: reg, note},
      combo: {packQty: 2, singleEst: round2(2 * reg), note},
    };
  }

  return {name, price: reg};
}

export function convertCheckersDealRow(
  row: RawCheckersDealRow
): CheckersCatalogueEntry | null {
  const name = String(row.product_name || '').trim();
  const reg = round2(Number(row.regular_price) || 0);
  if (!name || reg <= 0) return null;

  const rawBonus = String(row.combo_sales_bonus || '').trim();
  if (!rawBonus) {
    return {name, price: reg};
  }

  const isKg = /\(sold per kg\)/i.test(rawBonus) || row.sold_per === 'kg';
  const stripped = rawBonus
    .replace(
      /\s*\[valid\s+\d{4}-\d{2}-\d{2}\s+to\s+\d{4}-\d{2}-\d{2}\]\s*/gi,
      ' '
    )
    .trim();

  const clauses = stripped
    .split(/\s*;\s*/)
    .map((s) => s.trim())
    .filter(Boolean);

  if (clauses.length === 0) {
    return {name, price: reg};
  }

  let best = parseSingleCheckersClause(name, reg, clauses[0], isKg);
  for (let i = 1; i < clauses.length; i++) {
    const cand = parseSingleCheckersClause(name, reg, clauses[i], isKg);
    const bestUnit = getCheckersEffectiveUnitPrice(best);
    const candUnit = getCheckersEffectiveUnitPrice(cand);
    if (
      candUnit < bestUnit ||
      (candUnit === bestUnit && cand.cardPrice && !best.cardPrice)
    ) {
      best = cand;
    }
  }

  return best;
}

export function buildCheckersDealItems(
  rows: RawCheckersDealRow[]
): CheckersCatalogueEntry[] {
  const byKey = new Map<string, CheckersCatalogueEntry>();
  for (const row of rows) {
    const converted = convertCheckersDealRow(row);
    if (!converted) continue;
    const key = converted.name.toLowerCase().trim();
    const existing = byKey.get(key);
    if (
      !existing ||
      getCheckersEffectiveUnitPrice(converted) <
        getCheckersEffectiveUnitPrice(existing)
    ) {
      byKey.set(key, converted);
    }
  }
  return Array.from(byKey.values());
}

export interface CheckersMergeResult {
  items: CheckersCatalogueEntry[];
  preservedCount: number;
  updatedCount: number;
  addedCount: number;
}

function sameEntryShape(
  a: CheckersCatalogueEntry,
  b: CheckersCatalogueEntry
): boolean {
  return (
    Math.abs((a.price || 0) - (b.price || 0)) < 0.005 &&
    Math.abs((a.cardPrice || 0) - (b.cardPrice || 0)) < 0.005 &&
    (a.card || '') === (b.card || '') &&
    Boolean(a.multiBuy) === Boolean(b.multiBuy) &&
    (!a.multiBuy ||
      !b.multiBuy ||
      (a.multiBuy.qty === b.multiBuy.qty &&
        Math.abs(a.multiBuy.bundlePrice - b.multiBuy.bundlePrice) < 0.005 &&
        Math.abs(a.multiBuy.singlePrice - b.multiBuy.singlePrice) < 0.005))
  );
}

export function mergeCheckersCatalogueItems(
  existingItems: CheckersCatalogueEntry[],
  dealRows: RawCheckersDealRow[]
): CheckersMergeResult {
  const newDeals = buildCheckersDealItems(dealRows);
  const dealsByKey = new Map<string, CheckersCatalogueEntry>();
  for (const d of newDeals) {
    dealsByKey.set(d.name.toLowerCase().trim(), d);
  }

  const seenKeys = new Set<string>();
  const merged: CheckersCatalogueEntry[] = [];
  let preservedCount = 0;
  let updatedCount = 0;

  for (const existing of existingItems) {
    const key = String(existing.name || '').toLowerCase().trim();
    if (!key || seenKeys.has(key)) continue;
    seenKeys.add(key);

    const dealUpdate = dealsByKey.get(key);
    if (!dealUpdate) {
      merged.push(existing);
      preservedCount++;
      continue;
    }

    // Preserve extra metadata fields (like eans or image) while applying updated pricing/promo
    const nextEntry: CheckersCatalogueEntry = {
      ...existing,
      name: dealUpdate.name,
      price: dealUpdate.price,
    };
    if (dealUpdate.cardPrice !== undefined) {
      nextEntry.cardPrice = dealUpdate.cardPrice;
    } else {
      delete nextEntry.cardPrice;
    }
    if (dealUpdate.card !== undefined) {
      nextEntry.card = dealUpdate.card;
    } else {
      delete nextEntry.card;
    }
    if (dealUpdate.multiBuy !== undefined) {
      nextEntry.multiBuy = dealUpdate.multiBuy;
    } else {
      delete nextEntry.multiBuy;
    }
    if (dealUpdate.combo !== undefined) {
      nextEntry.combo = dealUpdate.combo;
    } else {
      delete nextEntry.combo;
    }

    if (sameEntryShape(existing, nextEntry)) {
      merged.push(existing);
      preservedCount++;
    } else {
      merged.push(nextEntry);
      updatedCount++;
    }
  }

  let addedCount = 0;
  for (const deal of newDeals) {
    const key = deal.name.toLowerCase().trim();
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);
    merged.push(deal);
    addedCount++;
  }

  return {
    items: merged,
    preservedCount,
    updatedCount,
    addedCount,
  };
}
