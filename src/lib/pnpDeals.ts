export interface RawPnpDealRow {
  store?: string;
  product_name?: string;
  regular_price?: number | string;
  combo_sales_bonus?: string;
  sold_per?: string;
}

export interface CatalogueProductEntry {
  name: string;
  price: number;
  cardPrice?: number;
  card?: 'smart_shopper';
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
  return parseFloat(String(raw).replace(/[\s\u00a0]/g, ''));
}

function fmtR(n: number): string {
  return Number(n).toFixed(2);
}

export function extractPnpDealDateRange(
  bonus?: string
): {validFrom: string; validUntil: string} | null {
  if (!bonus) return null;
  const m = bonus.match(
    /\[valid\s+(\d{4}-\d{2}-\d{2})\s+to\s+(\d{4}-\d{2}-\d{2})\]/i
  );
  if (!m) return null;
  return {validFrom: m[1], validUntil: m[2]};
}

export function getEffectiveUnitPrice(item: CatalogueProductEntry): number {
  if (item.cardPrice && item.cardPrice > 0) {
    return item.cardPrice;
  }
  if (item.multiBuy && item.multiBuy.qty > 1) {
    return round2(item.multiBuy.bundlePrice / item.multiBuy.qty);
  }
  return item.price;
}

export function convertPnpDealRow(
  row: RawPnpDealRow
): CatalogueProductEntry | null {
  const name = String(row.product_name || '').trim();
  const reg = round2(Number(row.regular_price) || 0);
  if (!name || reg <= 0) return null;

  const rawBonus = String(row.combo_sales_bonus || '').trim();
  const stripped = rawBonus
    .replace(
      /\s*\[valid\s+\d{4}-\d{2}-\d{2}\s+to\s+\d{4}-\d{2}-\d{2}\]\s*/gi,
      ' '
    )
    .trim();
  const isKg = /\(sold per kg\)/i.test(stripped) || row.sold_per === 'kg';
  const isSmartShopper =
    /\b(Smart Shopper|Coffee Club|Wine Club|Baby Club|Pet Club|Collectaboks)\b/i.test(
      stripped
    );

  let prefix = 'Smart Shopper';
  if (/PnP app deal/i.test(stripped)) prefix = 'PnP App';
  else if (/^Coffee Club/i.test(stripped)) prefix = 'Coffee Club';
  else if (/^Wine Club/i.test(stripped)) prefix = 'Wine Club';
  else if (/^Baby Club/i.test(stripped)) prefix = 'Baby Club';
  else if (/^Pet Club/i.test(stripped)) prefix = 'Pet Club';
  else if (/^Collectaboks/i.test(stripped)) prefix = 'Collectaboks';

  const core = stripped
    .replace(
      /\s*\((?:Smart Price|Smart Shopper card|PnP app deal|Collectaboks|sold per kg|[^)]*Smart Shopper[^)]*)\)/gi,
      ''
    )
    .replace(
      /^(?:Coffee Club|Wine Club|Baby Club|Pet Club|Collectaboks)\s*:\s*/i,
      ''
    )
    .trim();

  const clauses = core
    .split(/\s*;\s*/)
    .map((s) => s.trim())
    .filter(Boolean);

  let salePrice: number | null = null;
  let otherClause: string | null = null;
  for (const cl of clauses) {
    const sm = cl.match(
      /^Sale:\s*R\s*([\d\s\u00a0]+(?:\.\d+)?)(?:\/kg)?$/i
    );
    if (sm) {
      salePrice = round2(parseRandNum(sm[1]));
    } else if (!/^Combo For R/i.test(cl)) {
      otherClause = cl;
    }
  }

  if (salePrice !== null && otherClause) {
    const rm = otherClause.match(/^R\s*([\d\s\u00a0]+(?:\.\d+)?)$/i);
    if (rm && isSmartShopper) {
      const cardPrice = round2(parseRandNum(rm[1]));
      return {
        name,
        price: salePrice,
        cardPrice,
        card: 'smart_shopper',
        combo: {
          packQty: 1,
          singleEst: reg,
          note: `Sale R${fmtR(salePrice)} · Smart Shopper R${fmtR(cardPrice)} (reg R${fmtR(reg)})`,
        },
      };
    }
    const pm = otherClause.match(/^Save\s+(\d+(?:\.\d+)?)%$/i);
    if (pm && isSmartShopper) {
      const pct = Number(pm[1]);
      const cardPrice = round2(salePrice * (1 - pct / 100));
      return {
        name,
        price: salePrice,
        cardPrice,
        card: 'smart_shopper',
        combo: {
          packQty: 1,
          singleEst: reg,
          note: `Smart Shopper: Save ${pct}% on Sale R${fmtR(salePrice)} (reg R${fmtR(reg)})`,
        },
      };
    }
    return {
      name,
      price: salePrice,
      combo: {
        packQty: 1,
        singleEst: reg,
        note: `Sale: R${fmtR(salePrice)}${isKg ? '/kg' : ''} (reg R${fmtR(reg)}${isKg ? '/kg' : ''})`,
      },
    };
  }

  if (salePrice !== null) {
    return {
      name,
      price: salePrice,
      combo: {
        packQty: 1,
        singleEst: reg,
        note: `Sale: R${fmtR(salePrice)}${isKg ? '/kg' : ''} (reg R${fmtR(reg)}${isKg ? '/kg' : ''})`,
      },
    };
  }

  const target = otherClause || '';
  if (!target) {
    return {name, price: reg};
  }

  let m = target.match(
    /^(?:Buy\s+)?(\d+)\s+For\s+R\s*([\d\s\u00a0]+(?:\.\d+)?)$/i
  );
  if (m) {
    const qty = Number(m[1]);
    const promo = round2(parseRandNum(m[2]));
    if (qty === 1) {
      if (isSmartShopper) {
        return {
          name,
          price: reg,
          cardPrice: promo,
          card: 'smart_shopper',
          combo: {
            packQty: 1,
            singleEst: reg,
            note: `${prefix}: 1 For R${fmtR(promo)} (reg R${fmtR(reg)})`,
          },
        };
      }
      return {
        name,
        price: promo,
        combo: {
          packQty: 1,
          singleEst: reg,
          note: `${prefix === 'PnP App' ? 'PnP App: ' : ''}1 For R${fmtR(promo)} (reg R${fmtR(reg)})`,
        },
      };
    }
    if (qty > 1) {
      const noteHead = isSmartShopper ? `${prefix}: ` : '';
      const note = `${noteHead}${qty} For R${fmtR(promo)} (R${fmtR(reg)} each)`;
      return {
        name,
        price: promo,
        ...(isSmartShopper ? {card: 'smart_shopper'} : {}),
        multiBuy: {qty, bundlePrice: promo, singlePrice: reg, note},
        combo: {packQty: qty, singleEst: round2(qty * reg), note},
      };
    }
  }

  m = target.match(/^Buy\s+(\d+),?\s+Pay\s+For\s+(\d+)$/i);
  if (m) {
    const qty = Number(m[1]);
    const pay = Number(m[2]);
    const bundlePrice = round2(pay * reg);
    const noteHead = isSmartShopper ? `${prefix}: ` : '';
    const note = `${noteHead}Buy ${qty}, Pay For ${pay} (R${fmtR(reg)} each)`;
    return {
      name,
      price: bundlePrice,
      ...(isSmartShopper ? {card: 'smart_shopper'} : {}),
      multiBuy: {qty, bundlePrice, singlePrice: reg, note},
      combo: {packQty: qty, singleEst: round2(qty * reg), note},
    };
  }

  m = target.match(/^Buy\s+(\d+),?\s+Save\s+(\d+(?:\.\d+)?)%$/i);
  if (m) {
    const qty = Number(m[1]);
    const pct = Number(m[2]);
    const bundlePrice = round2(qty * reg * (1 - pct / 100));
    const noteHead = isSmartShopper ? `${prefix}: ` : '';
    const note = `${noteHead}Buy ${qty}, Save ${pct}% (R${fmtR(reg)} each)`;
    return {
      name,
      price: bundlePrice,
      ...(isSmartShopper ? {card: 'smart_shopper'} : {}),
      multiBuy: {qty, bundlePrice, singlePrice: reg, note},
      combo: {packQty: qty, singleEst: round2(qty * reg), note},
    };
  }

  m = target.match(
    /^Buy\s+(\d+),?\s+Save\s+R\s*([\d\s\u00a0]+(?:\.\d+)?)$/i
  );
  if (m) {
    const qty = Number(m[1]);
    const saveAmt = parseRandNum(m[2]);
    const bundlePrice = round2(qty * reg - saveAmt);
    const noteHead = isSmartShopper ? `${prefix}: ` : '';
    const note = `${noteHead}Buy ${qty}, Save R${fmtR(saveAmt)} (R${fmtR(reg)} each)`;
    return {
      name,
      price: bundlePrice,
      ...(isSmartShopper ? {card: 'smart_shopper'} : {}),
      multiBuy: {qty, bundlePrice, singlePrice: reg, note},
      combo: {packQty: qty, singleEst: round2(qty * reg), note},
    };
  }

  m = target.match(/^R\s*([\d\s\u00a0]+(?:\.\d+)?)$/i);
  if (m) {
    const promo = round2(parseRandNum(m[1]));
    if (isSmartShopper) {
      return {
        name,
        price: reg,
        cardPrice: promo,
        card: 'smart_shopper',
        combo: {
          packQty: 1,
          singleEst: reg,
          note: `${prefix}: R${fmtR(promo)} (reg R${fmtR(reg)})`,
        },
      };
    }
    return {
      name,
      price: promo,
      combo: {
        packQty: 1,
        singleEst: reg,
        note: `Sale: R${fmtR(promo)} (reg R${fmtR(reg)})`,
      },
    };
  }

  m = target.match(/^Save\s+(\d+(?:\.\d+)?)%$/i);
  if (m) {
    const pct = Number(m[1]);
    const promo = round2(reg * (1 - pct / 100));
    if (isSmartShopper) {
      return {
        name,
        price: reg,
        cardPrice: promo,
        card: 'smart_shopper',
        combo: {
          packQty: 1,
          singleEst: reg,
          note: `${prefix}: Save ${pct}% (reg R${fmtR(reg)})`,
        },
      };
    }
    return {
      name,
      price: promo,
      combo: {
        packQty: 1,
        singleEst: reg,
        note: `Save ${pct}% (reg R${fmtR(reg)})`,
      },
    };
  }

  return {name, price: reg};
}

export function buildPnpCatalogueItems(
  rows: RawPnpDealRow[]
): CatalogueProductEntry[] {
  const byKey = new Map<string, CatalogueProductEntry>();
  for (const row of rows) {
    const converted = convertPnpDealRow(row);
    if (!converted) continue;
    const key = converted.name.toLowerCase().trim();
    const existing = byKey.get(key);
    if (
      !existing ||
      getEffectiveUnitPrice(converted) < getEffectiveUnitPrice(existing)
    ) {
      byKey.set(key, converted);
    }
  }
  return Array.from(byKey.values());
}
