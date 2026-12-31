import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {
  CLASSIFICATION_ORDER,
  classifyProductDetailed,
} from '../src/lib/categoriser.ts';
import {
  extractSourceCategory,
  findShopsWithoutSourceCategory,
} from '../src/lib/sourceCategory.ts';
import {
  inferCardFromPromoText,
  normalizeCataloguePromoItem,
} from '../src/lib/promoNormalizer.ts';
import {getAisleForCategory} from '../src/lib/matcher.ts';
import {formatCatalogueReport, verifyCatalogueData} from './verify-catalogue.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const SHOPS = [
  {key: 'checkers', url: 'https://www.checkers.co.za'},
  {key: 'pnp', url: 'https://www.pnp.co.za'},
  {key: 'shoprite', url: 'https://www.shoprite.co.za'},
  {key: 'spar', url: 'https://www.spar.co.za'},
  {key: 'woolworths', url: 'https://www.woolworths.co.za'},
  {key: 'makro', url: 'https://www.makro.co.za'},
  {key: 'dischem', url: 'https://www.dischem.co.za'},
  {key: 'clicks', url: 'https://clicks.co.za'},
  {key: 'takealot', url: 'https://www.takealot.com', onlineOnly: true, deferred: true},
];

const DEFERRED_SHOPS = new Set(SHOPS.filter((s) => s.deferred).map((s) => s.key));

const ALL_CATEGORIES = [...CLASSIFICATION_ORDER, 'other'];

function round2(n) {
  return Math.round(n * 100) / 100;
}

function isMultiItemBundle(name, comboNote = '') {
  if (/\b(?:all\s+\d+|both|hamper)\b/i.test(name)) return true;
  if (/^(?:staples|fruit|veg|braai|breakfast)\s+combo:/i.test(name)) return true;
  if (/\s\+\s/.test(name) && !/\(buy\s*(?:any\s*)?\d+\)/i.test(name)) return true;
  if (/buy all per combo/i.test(comboNote)) return true;
  return false;
}

function normalizeEntry(rawEntry) {
  if (Array.isArray(rawEntry)) {
    const [name, price, packQty, singleEst, image] = rawEntry;
    return {
      name: String(name || ''),
      price: Number(price) || 0,
      image: typeof image === 'string' && image.trim() ? image.trim() : undefined,
      combo:
        (packQty && packQty > 1) ||
        (singleEst && Number(singleEst) > Number(price))
          ? {
              packQty: packQty && packQty > 0 ? Number(packQty) : 1,
              singleEst: singleEst ? Number(singleEst) : undefined,
            }
          : undefined,
    };
  }
  return rawEntry;
}

function deriveMultiBuy(item) {
  const price = Number(item.price) || 0;
  if (item.multiBuy && item.multiBuy.qty > 1) {
    return item.multiBuy;
  }
  const name = String(item.name || '');
  const note = String(item.combo?.note || '');
  if (isMultiItemBundle(name, note)) return null;

  let qty = item.combo?.packQty && item.combo.packQty > 1 ? Number(item.combo.packQty) : 0;
  if (!qty) {
    const m = name.match(/\b(?:buy(?:\s+any)?|any)\s+(\d+)\b/i);
    if (m && Number(m[1]) > 1) qty = Number(m[1]);
  }
  if (qty <= 1) return null;

  const isExplicitSameItemMultiBuy =
    /\b(?:buy(?:\s+any)?\s+\d+|any\s+\d+\s+for|\d+\s+for\s+r)/i.test(name) ||
    /\b(?:buy\s+any\s+\d+|\d+\s+for\s+r)/i.test(note);
  if (!isExplicitSameItemMultiBuy && !item.combo?.singleEst) {
    return null;
  }

  let singlePrice = 0;
  const noteSingle = note.match(/vs\s*~?\s*R?\s*(\d+(?:[.,]\d+)?)\s*(?:each|single)/i);
  if (noteSingle) {
    singlePrice = parseFloat(noteSingle[1].replace(',', '.'));
  } else if (item.combo?.singleEst && item.combo.singleEst > price) {
    singlePrice = round2(Number(item.combo.singleEst) / qty);
  } else {
    singlePrice = round2(price / qty);
  }

  return {
    qty,
    bundlePrice: round2(price),
    singlePrice: round2(Math.max(singlePrice, price / qty)),
    ...(note ? {note} : {}),
  };
}

async function main() {
  const force = process.argv.includes('--force');
  const masterPath = path.join(ROOT, 'public/catalogue.json');
  const indexPath = path.join(ROOT, 'public/catalogue-index.json');
  const rawText = await fs.readFile(masterPath, 'utf8');
  const payload = JSON.parse(rawText);

  let existingIndex = null;
  try {
    const existingRaw = await fs.readFile(indexPath, 'utf8');
    existingIndex = JSON.parse(existingRaw);
  } catch (err) {
    if (err && typeof err === 'object' && 'code' in err && err.code === 'ENOENT') {
      existingIndex = null;
    } else {
      throw err;
    }
  }

  if (existingIndex) {
    const report = verifyCatalogueData(payload, existingIndex);
    if (report.errors.length > 0) {
      console.error(formatCatalogueReport(report));
      if (!force) {
        console.error(
          '\nAborted: catalogue-index.json has newer or mismatched data compared to public/catalogue.json.\nReconcile public/catalogue.json first, or re-run with --force if you intend to overwrite it.'
        );
        process.exit(1);
      }
      console.warn('\n--force supplied: proceeding despite catalogue sync errors.');
    } else if (report.warnings.length > 0) {
      console.warn(formatCatalogueReport(report));
    }
  }

  const shopMetas = {};
  const categoryBuckets = Object.fromEntries(
    ALL_CATEGORIES.map((c) => [c, []])
  );
  const categoryCounts = Object.fromEntries(
    ALL_CATEGORIES.map((c) => [c, 0])
  );
  const indexItems = [];
  const deferredItemsByShop = Object.fromEntries(
    [...DEFERRED_SHOPS].map((k) => [k, []])
  );

  const missingSourceShops = findShopsWithoutSourceCategory(payload.shops || {});
  if (missingSourceShops.length > 0) {
    console.log(
      `Shops with NO sourceCategory in master catalogue (${missingSourceShops.length}/${SHOPS.length}): ${missingSourceShops.join(', ')}`
    );
  }
  const produceReview = [];
  let strongOverridesOverSource = 0;

  for (const shop of SHOPS) {
    const rawShop = payload.shops?.[shop.key];
    const items = Array.isArray(rawShop?.items) ? rawShop.items : [];
    const isDeferred = DEFERRED_SHOPS.has(shop.key);
    shopMetas[shop.key] = {
      validFrom: rawShop?.validFrom || '',
      validUntil: rawShop?.validUntil || '',
      itemCount: items.length,
      ...(shop.onlineOnly ? {onlineOnly: true} : {}),
      ...(isDeferred ? {deferred: true} : {}),
    };

    items.forEach((rawEntry, idx) => {
      const sourceCategory = extractSourceCategory(rawEntry);
      const item = normalizeCataloguePromoItem(normalizeEntry(rawEntry), shop.key);
      const price = Number(item.price) || 0;
      if (!item.name || price <= 0) return;

      const isNoCardOrMultiBuy =
        shop.key === 'dischem' || shop.key === 'clicks' || shop.key === 'takealot';
      const trimmedName = String(item.name || '').trim();
      const normSource = sourceCategory && sourceCategory.trim() ? sourceCategory : undefined;
      const detailed = classifyProductDetailed(trimmedName || item.name, {
        sourceCategory: normSource,
      });
      if (normSource && detailed.reason.startsWith('strong-type:')) {
        strongOverridesOverSource += 1;
      }
      const category = detailed.category;
      const {aisleKey, aisle} = getAisleForCategory(item.name, category);
      if (detailed.reason.startsWith('unapproved-produce-candidate:')) {
        produceReview.push({
          shop: shop.key,
          name: item.name,
          headTerm: detailed.headTerm,
          reason: detailed.reason,
          ...(sourceCategory ? {sourceCategory} : {}),
        });
      }
      const multiBuy = isNoCardOrMultiBuy ? null : deriveMultiBuy(item);
      const rawCardPrice = isNoCardOrMultiBuy
        ? undefined
        : (item.cardPrice ?? item.card_price);
      const cardPrice =
        typeof rawCardPrice === 'number' && rawCardPrice > 0
          ? rawCardPrice
          : undefined;
      const card =
        shop.key === 'takealot'
          ? undefined
          : item.card ||
            inferCardFromPromoText(shop.key, item.combo?.note, item.multiBuy?.note) ||
            undefined;
      const eans = Array.isArray(item.eans) && item.eans.length > 0 ? item.eans : undefined;
      const comboNote =
        typeof item.combo?.note === 'string' && item.combo.note.trim()
          ? item.combo.note.trim()
          : undefined;
      const rawSingleEst = Number(item.combo?.singleEst);
      const regularPrice =
        !multiBuy &&
        Number.isFinite(rawSingleEst) &&
        rawSingleEst > price
          ? round2(rawSingleEst)
          : undefined;
      const hasSingleItemNote =
        Boolean(comboNote) &&
        !multiBuy &&
        !(cardPrice && cardPrice < price && !regularPrice);

      const imageWeb =
        typeof item.image_web === 'string' && item.image_web.trim()
          ? item.image_web.trim()
          : undefined;
      const imageUrl =
        typeof item.image_url === 'string' && item.image_url.trim()
          ? item.image_url.trim()
          : undefined;
      const fallbackImage =
        typeof item.fallbackImage === 'string' && item.fallbackImage.trim()
          ? item.fallbackImage.trim()
          : undefined;

      const id = `${shop.key}-${idx}`;
      const indexEntry = {
        id,
        name: item.name,
        price,
        ...(cardPrice && cardPrice !== price ? {cardPrice} : {}),
        ...(card ? {card} : {}),
        store: shop.key,
        category,
        aisleKey,
        aisle,
        ...(sourceCategory ? {sourceCategory} : {}),
        ...(typeof item.barcode === 'string' && item.barcode.trim()
          ? {barcode: item.barcode.trim()}
          : {}),
        ...(eans ? {eans} : {}),
        ...(imageWeb ? {image_web: imageWeb} : {}),
        ...(imageUrl ? {image_url: imageUrl} : {}),
        ...(fallbackImage ? {fallbackImage} : {}),
        ...(regularPrice ? {regularPrice} : {}),
        ...(hasSingleItemNote ? {comboNote} : {}),
        ...(typeof item.validUntil === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(item.validUntil.trim())
          ? {validUntil: item.validUntil.trim()}
          : {}),
        ...(multiBuy
          ? {
              multiBuy: {
                qty: multiBuy.qty,
                bundlePrice: multiBuy.bundlePrice,
                singlePrice: multiBuy.singlePrice,
              },
            }
          : {}),
      };

      const promoName =
        typeof item.promoName === 'string' && item.promoName.trim()
          ? item.promoName.trim()
          : undefined;
      const fullEntry = {
        ...indexEntry,
        ...(multiBuy ? {multiBuy} : {}),
        ...(comboNote ? {comboNote} : {}),
        ...(promoName ? {promoName} : {}),
        ...(item.url ? {url: item.url} : {}),
      };

      if (isDeferred) {
        deferredItemsByShop[shop.key].push(indexEntry);
      } else {
        indexItems.push(indexEntry);
        categoryBuckets[category].push(fullEntry);
        categoryCounts[category] += 1;
      }
    });
  }

  const storeKeys = SHOPS.map((s) => s.key);
  const storeIdxMap = new Map(storeKeys.map((k, i) => [k, i]));
  const catIdxMap = new Map(ALL_CATEGORIES.map((c, i) => [c, i]));
  const aisles = [];
  const aisleIdxMap = new Map();
  const getAisleIdx = (aisleKey, aisle) => {
    const mapKey = `${aisleKey}\0${aisle}`;
    let idx = aisleIdxMap.get(mapKey);
    if (idx === undefined) {
      idx = aisles.length;
      aisles.push([aisleKey, aisle]);
      aisleIdxMap.set(mapKey, idx);
    }
    return idx;
  };
  const encodeEntry = (entry) => {
    const dash = entry.id.lastIndexOf('-');
    const localIdx = dash >= 0 ? Number(entry.id.slice(dash + 1)) : 0;
    const storeIdx = storeIdxMap.get(entry.store) ?? 0;
    const catIdx = catIdxMap.get(entry.category) ?? catIdxMap.get('other') ?? 0;
    const meta = {};
    if (entry.aisleKey && entry.aisle) {
      meta.a = getAisleIdx(entry.aisleKey, entry.aisle);
    }
    if (entry.cardPrice !== undefined) meta.cp = entry.cardPrice;
    if (entry.card !== undefined) meta.c = entry.card;
    if (entry.barcode !== undefined) meta.b = entry.barcode;
    if (entry.eans !== undefined) meta.e = entry.eans;
    if (entry.regularPrice !== undefined) meta.rp = entry.regularPrice;
    if (entry.comboNote !== undefined) meta.cn = entry.comboNote;
    if (entry.validUntil !== undefined) meta.vu = entry.validUntil;
    if (entry.multiBuy !== undefined) {
      meta.mb = {
        q: entry.multiBuy.qty,
        bp: entry.multiBuy.bundlePrice,
        sp: entry.multiBuy.singlePrice,
      };
    }
    if (entry.image_web !== undefined) meta.iw = entry.image_web;
    if (entry.image_url !== undefined) meta.iu = entry.image_url;
    if (entry.fallbackImage !== undefined) meta.fi = entry.fallbackImage;
    if (entry.sourceCategory !== undefined) meta.sc = entry.sourceCategory;
    return Object.keys(meta).length > 0
      ? [storeIdx, localIdx, catIdx, entry.name, entry.price, meta]
      : [storeIdx, localIdx, catIdx, entry.name, entry.price];
  };
  const compactRows = indexItems.map(encodeEntry);

  const indexPayload = {
    v: 13,
    updated: payload.updated || '',
    totalItems: compactRows.length,
    shops: shopMetas,
    categoryCounts,
    stores: storeKeys,
    categories: ALL_CATEGORIES,
    aisles,
    rows: compactRows,
  };

  await fs.writeFile(
    path.join(ROOT, 'public/catalogue-index.json'),
    JSON.stringify(indexPayload)
  );

  for (const shop of SHOPS) {
    const shopStoreIdx = storeIdxMap.get(shop.key);
    const isDeferred = DEFERRED_SHOPS.has(shop.key);
    const shopRows = isDeferred
      ? (deferredItemsByShop[shop.key] || []).map(encodeEntry)
      : compactRows.filter((row) => row[0] === shopStoreIdx);
    const shopCategoryCounts = Object.fromEntries(
      ALL_CATEGORIES.map((c) => [c, 0])
    );
    for (const row of shopRows) {
      const cat = ALL_CATEGORIES[row[2]] ?? 'other';
      shopCategoryCounts[cat] = (shopCategoryCounts[cat] || 0) + 1;
    }
    const shopPayload = {
      v: 13,
      updated: payload.updated || '',
      shop: shop.key,
      isPartial: true,
      ...(isDeferred ? {deferred: true} : {}),
      ...(shop.onlineOnly ? {onlineOnly: true} : {}),
      totalItems: shopRows.length,
      shops: shopMetas,
      categoryCounts: shopCategoryCounts,
      stores: storeKeys,
      categories: ALL_CATEGORIES,
      aisles,
      rows: shopRows,
    };
    await fs.writeFile(
      path.join(ROOT, `public/catalogue-shop-${shop.key}.json`),
      JSON.stringify(shopPayload)
    );
  }

  for (const cat of ALL_CATEGORIES) {
    const chunkPayload = {
      v: 12,
      updated: payload.updated || '',
      category: cat,
      items: categoryBuckets[cat],
    };
    await fs.writeFile(
      path.join(ROOT, `public/catalogue-cat-${cat}.json`),
      JSON.stringify(chunkPayload)
    );
  }

  await fs.writeFile(
    path.join(ROOT, 'produce-review.json'),
    JSON.stringify(
      {
        updated: payload.updated || '',
        totalPending: produceReview.length,
        items: produceReview,
      },
      null,
      2
    ) + '\n'
  );

  console.log(
    `Split ${indexItems.length} items into catalogue-index.json + ${SHOPS.length} shop indexes + ${ALL_CATEGORIES.length} category chunks (${produceReview.length} pending produce review, ${strongOverridesOverSource} strong-type overrides over sourceCategory).`
  );
  console.log('Category counts:', categoryCounts);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
