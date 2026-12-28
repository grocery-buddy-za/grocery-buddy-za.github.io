import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import type {RawCatalogueItem, ShopKey} from '../src/types/grocery';
import {
  buildNationalBrandReferences,
  buildWooliesSlugEntries,
  findCrossStoreNationalBrandImage,
  matchWooliesItemInIndex,
} from '../src/lib/imageIndexes';
import {
  isImageUrlSizeCompatible,
  isPrivateStoreBrandName,
  isSizeAndPackCompatible,
  makeBrandCacheKey,
} from '../src/lib/imageMatching';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

interface RawWooliesRow {
  store?: string;
  product_name?: string;
  barcode?: string | number;
  regular_price?: number | string;
  combo_sales_bonus?: string;
}

function normalizeBarcode(raw: unknown): string | null {
  const digits = String(raw ?? '').replace(/\D+/g, '').trim();
  if (digits.length >= 6 && digits.length <= 14) {
    return digits;
  }
  return null;
}

function mergeEans(primary?: string[], secondary?: string[]): string[] | undefined {
  const out: string[] = [];
  for (const list of [primary, secondary]) {
    if (!Array.isArray(list)) continue;
    for (const code of list) {
      if (code && !out.includes(code)) out.push(code);
    }
  }
  return out.length > 0 ? out : undefined;
}

interface ParsedMultiBuy {
  qty: number;
  bundlePrice: number;
  isMyDiff: boolean;
  rawClause: string;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function fmtR(n: number): string {
  const r = round2(n);
  return Number.isInteger(r) ? String(r) : r.toFixed(2);
}

function normalizeNameKey(name: string): string {
  return name.toLowerCase().replace(/\s+/g, ' ').trim();
}

function isMismatchedCrossPromoClause(name: string, clause: string): boolean {
  // Known upstream scraper artifact: 9 Ariel laundry items include leaked juice blend promos
  if (
    /100%\s*fruit\s*(?:&|and)\s*veg(?:etable)?\s*juice\s*blends/i.test(clause) &&
    /\b(?:ariel|washing\s+pods|washing\s+liquid|laundry\s+detergent|power\s+gel)\b/i.test(
      name
    )
  ) {
    return true;
  }
  return false;
}

function parseMultiBuyClause(
  clause: string,
  baseSingle: number
): ParsedMultiBuy | null {
  const isMyDiff =
    /^mydifference\s*:/i.test(clause) ||
    /\(\s*wrewards\s*\/\s*mydifference\s*\)/i.test(clause);

  const cleaned = clause
    .replace(/^mydifference\s*:\s*/i, '')
    .replace(/\s*\(\s*wrewards\s*\/\s*mydifference\s*\)\s*/gi, '')
    .replace(/\s+/g, ' ')
    .trim();

  // Cross-product multi-item bundles stay note-only (e.g. "Buy Noodles, StirFry and a Sauce for R125", "Buy both for R439 ...")
  if (
    /^buy\s+both\b/i.test(cleaned) ||
    /^buy\s+noodles,\s*stirfry\b/i.test(cleaned)
  ) {
    return null;
  }

  // 1) "Buy [any] N for R<bundle> ..."
  let m = cleaned.match(/^buy\s+(?:any\s+)?(\d{1,2})\s+for\s+r\s*(\d+(?:\.\d+)?)\b/i);
  if (m) {
    const qty = Number(m[1]);
    const bundlePrice = round2(Number(m[2]));
    if (qty > 1 && bundlePrice > 0 && bundlePrice < round2(qty * baseSingle)) {
      return {qty, bundlePrice, isMyDiff, rawClause: clause};
    }
    return null;
  }

  // 2) "Buy [any] N pay for P ..." or "Buy [any] N for P ..." (no R)
  m =
    cleaned.match(/^buy\s+(?:any\s+)?(\d{1,2})\s*,?\s*pay\s+for\s+(\d{1,2})\b/i) ||
    cleaned.match(/^buy\s+(?:any\s+)?(\d{1,2})\s+for\s+(\d{1,2})\b(?!\s*%)/i);
  if (m) {
    const qty = Number(m[1]);
    const paid = Number(m[2]);
    if (qty > paid && paid >= 1) {
      const bundlePrice = round2(paid * baseSingle);
      if (bundlePrice > 0 && bundlePrice < round2(qty * baseSingle)) {
        return {qty, bundlePrice, isMyDiff, rawClause: clause};
      }
    }
    return null;
  }

  // 3) "Buy [any] N save R<amount> ..."
  m = cleaned.match(/^buy\s+(?:any\s+)?(\d{1,2})\s+save\s+r\s*(\d+(?:\.\d+)?)\b/i);
  if (m) {
    const qty = Number(m[1]);
    const save = Number(m[2]);
    const bundlePrice = round2(qty * baseSingle - save);
    if (qty > 1 && save > 0 && bundlePrice > 0 && bundlePrice < round2(qty * baseSingle)) {
      return {qty, bundlePrice, isMyDiff, rawClause: clause};
    }
    return null;
  }

  // 4) "Buy [any] N save <pct>% ..."
  m = cleaned.match(/^buy\s+(?:any\s+)?(\d{1,2})\s+save\s+(\d+(?:\.\d+)?)\s*%/i);
  if (m) {
    const qty = Number(m[1]);
    const pct = Number(m[2]);
    if (qty > 1 && pct > 0 && pct < 100) {
      const bundlePrice = round2(qty * baseSingle * (1 - pct / 100));
      if (bundlePrice > 0 && bundlePrice < round2(qty * baseSingle)) {
        return {qty, bundlePrice, isMyDiff, rawClause: clause};
      }
    }
    return null;
  }

  return null;
}

function effectiveUnitPrice(item: RawCatalogueItem): number {
  if (item.multiBuy && item.multiBuy.qty > 1) {
    const bp =
      item.cardPrice && item.cardPrice > 0 && item.cardPrice < item.multiBuy.bundlePrice
        ? item.cardPrice
        : item.multiBuy.bundlePrice;
    return bp / item.multiBuy.qty;
  }
  if (item.cardPrice && item.cardPrice > 0 && item.cardPrice < item.price) {
    return item.cardPrice;
  }
  return item.price;
}

function convertWoolworthsRow(
  row: RawWooliesRow,
  stats: {strippedMismatchedClauses: number; parsedSales: number; parsedMultiBuy: number; parsedDualCard: number; parsedCardOnly: number; noteOnly: number}
): RawCatalogueItem | null {
  const name = String(row.product_name || '').replace(/\s+/g, ' ').trim();
  const reg = round2(Number(row.regular_price) || 0);
  if (!name || !Number.isFinite(reg) || reg <= 0) return null;

  const barcode = normalizeBarcode(row.barcode);
  const eansField = barcode ? {eans: [barcode]} : {};

  const rawBonus = String(row.combo_sales_bonus || '').trim();
  if (!rawBonus) {
    return {name, price: reg, ...eansField};
  }

  const rawClauses = rawBonus
    .split(/\s*;\s*/)
    .map((s) => s.replace(/\s+/g, ' ').trim())
    .filter(Boolean);

  const clauses: string[] = [];
  for (const cl of rawClauses) {
    if (isMismatchedCrossPromoClause(name, cl)) {
      stats.strippedMismatchedClauses += 1;
      continue;
    }
    clauses.push(cl);
  }

  if (clauses.length === 0) {
    return {name, price: reg, ...eansField};
  }

  let salePrice: number | null = null;
  const nonSaleClauses: string[] = [];
  for (const cl of clauses) {
    const sm = cl.match(/^sale\s*:\s*r\s*(\d+(?:\.\d+)?)$/i);
    if (sm) {
      const sp = round2(Number(sm[1]));
      if (sp > 0 && sp < reg) {
        salePrice = salePrice === null ? sp : Math.min(salePrice, sp);
      }
    } else {
      nonSaleClauses.push(cl);
    }
  }

  const baseSingle = salePrice !== null ? salePrice : reg;
  const parsedMultiBuys: ParsedMultiBuy[] = [];
  const otherNotes: string[] = [];

  for (const cl of nonSaleClauses) {
    const mb = parseMultiBuyClause(cl, baseSingle);
    if (mb) {
      parsedMultiBuys.push(mb);
    } else {
      otherNotes.push(cl);
    }
  }

  const noteParts: string[] = [];
  if (salePrice !== null) {
    noteParts.push(`Sale: R${fmtR(salePrice)} (reg R${fmtR(reg)})`);
  }
  for (const cl of nonSaleClauses) {
    if (/^reduced price shown$/i.test(cl)) {
      noteParts.push('Reduced price shown');
    } else {
      noteParts.push(cl);
    }
  }
  const fullNote = noteParts.join('; ');

  if (parsedMultiBuys.length > 0) {
    const general = parsedMultiBuys
      .filter((m) => !m.isMyDiff)
      .sort((a, b) => a.bundlePrice / a.qty - b.bundlePrice / b.qty || a.qty - b.qty);
    const myDiff = parsedMultiBuys
      .filter((m) => m.isMyDiff)
      .sort((a, b) => a.bundlePrice / a.qty - b.bundlePrice / b.qty || a.qty - b.qty);

    if (general.length > 0 && myDiff.length > 0 && general[0].qty === myDiff[0].qty && myDiff[0].bundlePrice < general[0].bundlePrice) {
      const g = general[0];
      const d = myDiff[0];
      stats.parsedDualCard += 1;
      stats.parsedMultiBuy += 1;
      return {
        name,
        price: g.bundlePrice,
        cardPrice: d.bundlePrice,
        card: 'wrewards',
        ...eansField,
        multiBuy: {
          qty: g.qty,
          bundlePrice: g.bundlePrice,
          singlePrice: baseSingle,
          note: fullNote,
        },
        combo: {
          packQty: g.qty,
          singleEst: round2(g.qty * reg),
          note: fullNote,
        },
      };
    }

    if (general.length > 0) {
      const g = general[0];
      stats.parsedMultiBuy += 1;
      return {
        name,
        price: g.bundlePrice,
        ...eansField,
        multiBuy: {
          qty: g.qty,
          bundlePrice: g.bundlePrice,
          singlePrice: baseSingle,
          note: fullNote,
        },
        combo: {
          packQty: g.qty,
          singleEst: round2(g.qty * reg),
          note: fullNote,
        },
      };
    }

    // MyDifference-only multi-buy
    const d = myDiff[0];
    stats.parsedCardOnly += 1;
    stats.parsedMultiBuy += 1;
    return {
      name,
      price: d.bundlePrice,
      card: 'wrewards',
      ...eansField,
      multiBuy: {
        qty: d.qty,
        bundlePrice: d.bundlePrice,
        singlePrice: baseSingle,
        note: fullNote,
      },
      combo: {
        packQty: d.qty,
        singleEst: round2(d.qty * reg),
        note: fullNote,
      },
    };
  }

  if (salePrice !== null) {
    stats.parsedSales += 1;
    return {
      name,
      price: salePrice,
      ...eansField,
      combo: {
        packQty: 1,
        singleEst: reg,
        note: fullNote,
      },
    };
  }

  // Informational / cross-product combo note only
  stats.noteOnly += 1;
  return {
    name,
    price: reg,
    ...eansField,
    combo: {
      packQty: 1,
      singleEst: reg,
      note: otherNotes
        .map((n) => (/^reduced price shown$/i.test(n) ? 'Reduced price shown' : n))
        .join('; '),
    },
  };
}

async function main() {
  const inputArg = process.argv[2] || 'data/imports/woolworths_deals_f2c4c14c.txt';
  const validFrom = process.argv[3] || '2026-12-08';
  const validUntil = process.argv[4] || '2026-12-20';
  const inputPath = path.isAbsolute(inputArg) ? inputArg : path.join(ROOT, inputArg);
  const shopsDir = path.join(ROOT, 'data/catalogue');
  const wooliesPath = path.join(shopsDir, 'woolworths.json');

  const rawRows = JSON.parse(await fs.readFile(inputPath, 'utf8')) as RawWooliesRow[];
  const existingWoolies = JSON.parse(await fs.readFile(wooliesPath, 'utf8')) as {
    validFrom?: string;
    validUntil?: string;
    items: RawCatalogueItem[];
  };

  const oldCount = existingWoolies.items?.length || 0;
  const stats = {
    strippedMismatchedClauses: 0,
    parsedSales: 0,
    parsedMultiBuy: 0,
    parsedDualCard: 0,
    parsedCardOnly: 0,
    noteOnly: 0,
  };

  const byKey = new Map<string, RawCatalogueItem>();
  let skippedInvalid = 0;
  let dedupedCount = 0;

  for (const row of rawRows) {
    const item = convertWoolworthsRow(row, stats);
    if (!item) {
      skippedInvalid += 1;
      continue;
    }
    const key = normalizeNameKey(item.name);
    const prev = byKey.get(key);
    if (!prev) {
      byKey.set(key, item);
      continue;
    }
    dedupedCount += 1;
    const prevUnit = effectiveUnitPrice(prev);
    const nextUnit = effectiveUnitPrice(item);
    const prevHasPromo = Boolean(prev.multiBuy || prev.combo || prev.card);
    const nextHasPromo = Boolean(item.multiBuy || item.combo || item.card);
    const pickNext =
      nextUnit < prevUnit - 0.005 ||
      (Math.abs(nextUnit - prevUnit) <= 0.005 && nextHasPromo && !prevHasPromo);
    if (pickNext) {
      const merged = mergeEans(item.eans, prev.eans);
      byKey.set(key, merged ? {...item, eans: merged} : item);
    } else {
      const merged = mergeEans(prev.eans, item.eans);
      if (merged) prev.eans = merged;
    }
  }

  const newItems = Array.from(byKey.values());
  await fs.writeFile(
    wooliesPath,
    JSON.stringify({
      validFrom,
      validUntil,
      items: newItems,
    })
  );

  // Local offline image-index pass (zero external calls unless GitHub tree is needed; reuse existing manifest & local slug index)
  let imageSummary = '';
  try {
    const manifestPath = path.join(ROOT, 'public/product-images.json');
    const woolIdxPath = path.join(ROOT, 'data/indexes/images_index_6bbad947.json');
    const manifest = JSON.parse(await fs.readFile(manifestPath, 'utf8')) as {
      v?: number;
      updated?: string;
      exactCount?: number;
      brandCount?: number;
      exact: Record<string, string>;
      brand: Record<string, string>;
    };
    const exact = manifest.exact || {};
    const brand = manifest.brand || {};

    let existingHits = 0;
    let slugHits = 0;
    let brandHits = 0;
    let crossStoreHits = 0;

    let woolEntries: ReturnType<typeof buildWooliesSlugEntries> = [];
    try {
      const woolIdx = JSON.parse(await fs.readFile(woolIdxPath, 'utf8')) as Record<string, string>;
      // Collect hashes we already know exist on GitHub Pages from existing /img/woolies/ entries
      const knownHashes = new Set<string>();
      for (const u of Object.values(exact)) {
        const hm = u.match(/^\/img\/woolies\/([^/.]+)\.(?:jpg|jpeg|webp|png)$/i);
        if (hm) knownHashes.add(hm[1].toLowerCase());
      }
      // Also include all keys in woolIdx if local hashes set is fetched or non-empty
      woolEntries = buildWooliesSlugEntries(woolIdx, knownHashes.size > 0 ? knownHashes : undefined);
    } catch {
      // Optional local index file
    }

    const allRefs: Array<{store: ShopKey; name: string; url: string}> = [];
    const shopFiles = await fs.readdir(shopsDir);
    for (const file of shopFiles) {
      if (!file.endsWith('.json')) continue;
      const store = path.basename(file, '.json');
      if (store === 'woolworths') continue;
      const shopData = JSON.parse(
        await fs.readFile(path.join(shopsDir, file), 'utf8')
      ) as {items?: RawCatalogueItem[]};
      for (const it of shopData.items || []) {
        const itName = Array.isArray(it) ? String(it[0] || '') : String(it.name || '');
        const u = exact[`${store}:${itName.toLowerCase().trim()}`];
        if (u) allRefs.push({store: store as ShopKey, name: itName, url: u});
      }
    }
    const refBuckets = buildNationalBrandReferences(allRefs);

    for (const item of newItems) {
      const key = `woolworths:${item.name.toLowerCase().trim()}`;
      if (exact[key]) {
        existingHits += 1;
        continue;
      }
      if (woolEntries.length > 0) {
        const hit = matchWooliesItemInIndex(item.name, woolEntries);
        if (hit) {
          exact[key] = hit.localPath;
          slugHits += 1;
          continue;
        }
      }
      if (!isPrivateStoreBrandName(item.name)) {
        const bk = makeBrandCacheKey(item.name);
        if (
          bk &&
          brand[bk] &&
          isSizeAndPackCompatible(item.name, bk) &&
          isImageUrlSizeCompatible(item.name, brand[bk])
        ) {
          exact[key] = brand[bk];
          brandHits += 1;
          continue;
        }
        const cross = findCrossStoreNationalBrandImage(item.name, 'woolworths', refBuckets);
        if (cross && isImageUrlSizeCompatible(item.name, cross)) {
          exact[key] = cross;
          crossStoreHits += 1;
        }
      }
    }

    if (slugHits + brandHits + crossStoreHits > 0) {
      manifest.updated = validFrom;
      manifest.exactCount = Object.keys(exact).length;
      manifest.brandCount = Object.keys(brand).length;
      manifest.exact = exact;
      manifest.brand = brand;
      await fs.writeFile(manifestPath, JSON.stringify(manifest));
    }

    const totalCovered = existingHits + slugHits + brandHits + crossStoreHits;
    imageSummary = `Images covered: ${totalCovered}/${newItems.length} (existing=${existingHits}, slug=${slugHits}, brand=${brandHits}, crossStore=${crossStoreHits})`;
  } catch (err) {
    imageSummary = `Image sync skipped: ${err instanceof Error ? err.message : String(err)}`;
  }

  const prices = newItems.map((i) => i.price);
  console.log(
    JSON.stringify(
      {
        rawRows: rawRows.length,
        oldCount,
        newCount: newItems.length,
        skippedInvalid,
        dedupedCount,
        validFrom,
        validUntil,
        minPrice: Math.min(...prices),
        maxPrice: Math.max(...prices),
        ...stats,
        imageSummary,
      },
      null,
      2
    )
  );

  // Spot-check key items
  const sampleNames = [
    'Ariel 3-in-1 Automatic Washing Pods 21 x 27 g',
    '100 % Cranberry Fruit Juice Blend 1 L',
    'PlantLove™ Dairy Free Cheese with Coconut Oil 300 g',
    'Dove Men+Care Extra Fresh Body, Face and Hair Wash 400 ml',
    'Salted Butter 500 g',
    'Artisanally Made Turkish Delight Selection 370 g',
  ];
  console.log('--- SPOT CHECK ---');
  for (const s of sampleNames) {
    console.log(JSON.stringify(byKey.get(normalizeNameKey(s)) || {missing: s}));
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
