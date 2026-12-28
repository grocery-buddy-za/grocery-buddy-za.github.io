import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

export const EXPIRY_WARNING_DAYS = 3;
export const MAX_SPECIAL_SPAN_DAYS = 42;
export const INTENTIONAL_LONG_PROMO_DATES = {
  makro: ['2027-02-07'], // Back-to-school promo intentionally runs past 8 weeks (confirmed by owner)
};

export function isIntentionalLongPromoDate(shop, validUntil) {
  const key = String(shop || '').trim().toLowerCase();
  const date = String(validUntil || '').trim();
  const allowed = INTENTIONAL_LONG_PROMO_DATES[key];
  return Array.isArray(allowed) && allowed.includes(date);
}
export const PRICE_SWING_THRESHOLD = 0.6;
export const COUNT_DROP_THRESHOLD = 0.3;
export const WORST_ITEMS_PER_SHOP = 30;
export const DEFAULT_REPORT_PATH = path.join(ROOT, 'catalogue-report.md');
export const DEFAULT_HISTORY_STATE_DIR = path.join(ROOT, 'price-history-state');
export const DEFAULT_COUNTS_BASELINE_PATH = path.join(
  DEFAULT_HISTORY_STATE_DIR,
  '_counts.json'
);

const SIZE_UNIT_RE =
  /\b\d+(?:[.,]\d+)?\s*(?:mg|g|gr|kg|ml|l|lt|ltr|cl|oz|lb|mm|cm|m|w|kw|v|hz|gb|tb|mb|mah|ah|pk|pack|pcs|pc|piece|pieces|roll|rolls|ply|sh|sheet|sheets|wipe|wipes|cap|caps|capsule|capsules|tab|tabs|tablet|tablets|sachet|sachets|pod|pods|bag|bags|box|boxes|tray|trays|tub|tubs|tin|tins|can|cans|bottle|bottles|jar|jars|punnet|bunch|head|pair|pairs|set|sets|ea|each|s|'s|ct|count|litre|litres|liter|liters|gram|grams|inch|in|ft|yd|bar|bars|slice|slices|biscuit|biscuits|egg|eggs|diaper|diapers|nappy|nappies|pad|pads|liner|liners|tampon|tampons|plaster|plasters|tea\s*bags?|teabags?|serves?|servings?|doses?|wash(?:es)?|loads?|pulls?)\b|\b\d+\s*[x×]\s*\d+|\bper\s*kg\b|\bp\/kg\b|\b\d+\s*(?:"|'')|\b(?:bulk|twin\s*pack|value\s*pack|multi\s*pack|family\s*pack|refill\s*\d+|size\s+\d+|size\s+(?:xs|s|m|l|xl|xxl|2xl|3xl)|(?:newborn|nb|xs|xl|xxl|2xl|3xl|s\/m|m\/l))\b|\b(?:each|per\s+unit)\b|\(\d+(?:s|sh|pk)?\)/i;

const MEMBER_MENTION_RE =
  /\b(xtra\s*savings|smart\s*shopper|smart\s*price|wrewards|mydifference|my\s*difference|clubcard|benefit\s*card|for\s+members|members?\s+only|member\s+price|card\s+price|rewards?\s+price|loyalty\s+price|with\s+(?:your\s+)?(?:card|app))\b/i;

const UNSTRUCTURED_MULTIBUY_RE =
  /\b(?:buy(?:\s+any)?|any)\s+(\d+)\s+for\s+r\s*(\d[\d\s,.]*)|\b(\d+)\s+for\s+r\s*(\d[\d\s,.]*)/i;

export function getJhbTodayIso(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Johannesburg',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const year = parts.find((p) => p.type === 'year')?.value ?? '1970';
  const month = parts.find((p) => p.type === 'month')?.value ?? '01';
  const day = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${year}-${month}-${day}`;
}

function parseIsoDayMs(isoDate) {
  if (typeof isoDate !== 'string') return null;
  const match = isoDate.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const ms = Date.UTC(year, month - 1, day);
  const check = new Date(ms);
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  return Number.isFinite(ms) ? ms : null;
}

export function computeDaysLeft(validUntil, todayIso = getJhbTodayIso()) {
  const targetMs = parseIsoDayMs(validUntil);
  const todayMs = parseIsoDayMs(todayIso);
  if (targetMs === null || todayMs === null) return null;
  return Math.round((targetMs - todayMs) / 86_400_000);
}

function computeSpanDays(fromIso, toIso) {
  const fromMs = parseIsoDayMs(fromIso);
  const toMs = parseIsoDayMs(toIso);
  if (fromMs === null || toMs === null) return null;
  return Math.round((toMs - fromMs) / 86_400_000);
}

function parseComparableTimestamp(value) {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  const dateOnly = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (dateOnly) {
    return parseIsoDayMs(trimmed);
  }
  const ms = Date.parse(trimmed);
  return Number.isFinite(ms) ? ms : null;
}

function parseProductPrice(rawPrice) {
  if (typeof rawPrice === 'number') {
    return Number.isFinite(rawPrice) ? rawPrice : NaN;
  }
  if (typeof rawPrice === 'string') {
    const cleaned = rawPrice.trim();
    if (!cleaned) return NaN;
    const normalized = cleaned.replace(/^R\s*/i, '').replace(/,/g, '').trim();
    if (!/^-?\d+(?:\.\d+)?$/.test(normalized)) return NaN;
    const parsed = Number(normalized);
    return Number.isFinite(parsed) ? parsed : NaN;
  }
  return NaN;
}

export function normalizeHistoryName(name) {
  return String(name || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function fnv1a(str, seed) {
  let h = seed >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

export function historyKey(name) {
  const norm = normalizeHistoryName(name);
  return fnv1a(norm, 2166136261).toString(36) + fnv1a(norm, 2654435761).toString(36);
}

function parseRandAmount(text) {
  const cleaned = String(text || '').replace(/\s+/g, '').replace(',', '.');
  const num = Number(cleaned);
  return Number.isFinite(num) && num > 0 ? num : null;
}

function round2(n) {
  return Math.round(n * 100) / 100;
}

function formatZar(n) {
  return Number.isFinite(n) ? `R${n.toFixed(2)}` : String(n);
}

function escapeMdCell(value) {
  return String(value ?? '')
    .replace(/\|/g, '\\|')
    .replace(/\r?\n/g, ' ')
    .trim();
}

function shouldRunItemQualityChecks(items, forceInclude) {
  if (forceInclude === true) return true;
  if (forceInclude === false) return false;
  if (!Array.isArray(items) || items.length === 0) return false;
  return items.some((it) => it && typeof it === 'object' && Object.keys(it).length > 0);
}

function buildPreviousPriceLookupForShop(shop, masterUpdated, options = {}) {
  const map = new Map();
  if (options.previousPrices && typeof options.previousPrices === 'object') {
    const shopMap = options.previousPrices[shop];
    if (shopMap instanceof Map) return shopMap;
    if (shopMap && typeof shopMap === 'object') {
      for (const [k, v] of Object.entries(shopMap)) {
        if (typeof v === 'number' && v > 0) {
          map.set(k, {price: v, date: ''});
        } else if (v && typeof v === 'object' && typeof v.price === 'number' && v.price > 0) {
          map.set(k, {price: v.price, date: String(v.date || '')});
        }
      }
      return map;
    }
  }

  const prevMasterItems = options.previousMaster?.shops?.[shop]?.items;
  if (Array.isArray(prevMasterItems)) {
    const prevDate = String(options.previousMaster?.updated || '');
    for (const item of prevMasterItems) {
      if (!item || typeof item !== 'object') continue;
      const num = parseProductPrice(item.price);
      if (num > 0 && item.name) {
        map.set(historyKey(item.name), {price: num, date: prevDate});
      }
    }
    return map;
  }

  const state = options.priceHistoryStates?.[shop];
  if (state && Array.isArray(state.days) && state.series && typeof state.series === 'object') {
    const latestDay = state.days[state.days.length - 1] || '';
    for (const [key, series] of Object.entries(state.series)) {
      if (!Array.isArray(series) || series.length < 2) continue;
      const lastDay = state.days[series[series.length - 2]] || '';
      if (masterUpdated && latestDay === masterUpdated) {
        if (lastDay === masterUpdated && series.length >= 4) {
          const prevPrice = Number(series[series.length - 3]);
          const prevDay = state.days[series[series.length - 4]] || '';
          if (prevPrice > 0) map.set(key, {price: prevPrice, date: prevDay});
        }
      } else {
        const prevPrice = Number(series[series.length - 1]);
        if (prevPrice > 0) map.set(key, {price: prevPrice, date: lastDay});
      }
    }
  }
  return map;
}

function emptyShopQuality(shop, itemsCount) {
  return {
    shop,
    items: itemsCount,
    previousCount: null,
    countChangePct: null,
    dateSpanDays: null,
    emptyShop: itemsCount === 0,
    countDropped: false,
    shopDateIssue: null,
    counts: {
      badPrice: 0,
      badDate: 0,
      multiBuyAsSingle: 0,
      unlabelledMemberPrice: 0,
      priceSwing: 0,
      missingSize: 0,
      duplicateWithDiffPrices: 0,
    },
    worstItems: [],
  };
}

function addItemFlag(flaggedByIndex, idx, item, flag, severity, detail) {
  let entry = flaggedByIndex.get(idx);
  if (!entry) {
    entry = {
      index: idx,
      name: String(item?.name ?? '').trim() || `(unnamed item #${idx})`,
      rawPrice: item?.price,
      priceDisplay:
        item?.price === undefined || item?.price === null || String(item.price).trim() === ''
          ? 'missing'
          : Number.isFinite(parseProductPrice(item.price))
            ? formatZar(parseProductPrice(item.price))
            : String(item.price),
      blocking: false,
      severity: 0,
      flags: [],
      details: [],
    };
    flaggedByIndex.set(idx, entry);
  }
  if (flag === 'bad_price') entry.blocking = true;
  if (!entry.flags.includes(flag)) entry.flags.push(flag);
  entry.severity = Math.max(entry.severity, severity) + (entry.flags.length > 1 ? 5 : 0);
  entry.details.push(detail);
}

export function analyzeShopQuality(shop, shopData, options = {}) {
  const today = options.today || getJhbTodayIso();
  const maxSpanDays =
    typeof options.maxSpecialSpanDays === 'number'
      ? options.maxSpecialSpanDays
      : MAX_SPECIAL_SPAN_DAYS;
  const priceSwingThreshold =
    typeof options.priceSwingThreshold === 'number'
      ? options.priceSwingThreshold
      : PRICE_SWING_THRESHOLD;
  const countDropThreshold =
    typeof options.countDropThreshold === 'number'
      ? options.countDropThreshold
      : COUNT_DROP_THRESHOLD;
  const worstLimit =
    typeof options.worstItemsLimit === 'number'
      ? options.worstItemsLimit
      : WORST_ITEMS_PER_SHOP;

  const items = Array.isArray(shopData?.items) ? shopData.items : [];
  const validFrom = typeof shopData?.validFrom === 'string' ? shopData.validFrom.trim() : '';
  const validUntil = typeof shopData?.validUntil === 'string' ? shopData.validUntil.trim() : '';
  const quality = emptyShopQuality(shop, items.length);

  // Shop-level date checks
  const spanDays = validFrom && validUntil ? computeSpanDays(validFrom, validUntil) : null;
  quality.dateSpanDays = spanDays;
  const daysLeft = computeDaysLeft(validUntil, today);
  if (!validUntil || parseIsoDayMs(validUntil) === null) {
    quality.shopDateIssue = `Missing or invalid validUntil (${validUntil || 'empty'})`;
  } else if (spanDays !== null && spanDays < 0) {
    quality.shopDateIssue = `validUntil (${validUntil}) is before validFrom (${validFrom})`;
  } else if (spanDays !== null && spanDays > maxSpanDays) {
    quality.shopDateIssue = `Special runs ${spanDays} days (${validFrom} to ${validUntil}, > ${maxSpanDays}d / 6 weeks)`;
  } else if (daysLeft !== null && daysLeft < 0) {
    quality.shopDateIssue = `Expired ${Math.abs(daysLeft)} day${Math.abs(daysLeft) === 1 ? '' : 's'} ago (${validUntil})`;
  }

  // Shop-level count drop (> 30%)
  const prevCount =
    options.previousCounts && typeof options.previousCounts[shop] === 'number'
      ? options.previousCounts[shop]
      : null;
  if (prevCount !== null && prevCount > 0) {
    quality.previousCount = prevCount;
    const changePct = (items.length - prevCount) / prevCount;
    quality.countChangePct = round2(changePct * 100);
    if (changePct < -countDropThreshold) {
      quality.countDropped = true;
    }
  }

  const runItems = shouldRunItemQualityChecks(items, options.includeQuality);
  if (!runItems) {
    return quality;
  }

  const prevPriceLookup = buildPreviousPriceLookupForShop(shop, options.masterUpdated || '', options);
  const flaggedByIndex = new Map();
  const duplicateGroups = new Map(); // normName -> { prices: Set<number>, indices: number[], names: string[] }

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    if (!item || typeof item !== 'object') {
      quality.counts.badPrice++;
      addItemFlag(flaggedByIndex, i, {}, 'bad_price', 120, 'Unreadable item entry');
      continue;
    }

    const name = String(item.name ?? '').trim();
    const note = String(item.combo?.note ?? '');
    const mb = item.multiBuy && typeof item.multiBuy === 'object' ? item.multiBuy : null;
    const mbNote = String(mb?.note ?? '');
    const combinedText = [name, note, mbNote].filter(Boolean).join(' ');

    // 5c. Zero or unreadable price (BLOCKING)
    const price = parseProductPrice(item.price);
    const hasValidPrice = Number.isFinite(price) && price > 0;
    if (!hasValidPrice) {
      quality.counts.badPrice++;
      const reason =
        item.price === undefined || item.price === null || String(item.price).trim() === ''
          ? 'Missing price'
          : Number.isFinite(price)
            ? `Zero or negative price (${item.price})`
            : `Unreadable price (${String(item.price)})`;
      addItemFlag(flaggedByIndex, i, item, 'bad_price', 120, reason);
    }

    // 1. Item-level missing/implausible end date
    if (typeof item.validUntil === 'string' && item.validUntil.trim()) {
      const ivu = item.validUntil.trim();
      const ivuMs = parseIsoDayMs(ivu);
      if (ivuMs === null) {
        quality.counts.badDate++;
        addItemFlag(flaggedByIndex, i, item, 'bad_date', 55, `Invalid item validUntil (${ivu})`);
      } else {
        const refFrom = validFrom || today;
        const itemSpan = computeSpanDays(refFrom, ivu);
        const itemDaysLeft = computeDaysLeft(ivu, today);
        if (validFrom && itemSpan !== null && itemSpan < 0) {
          quality.counts.badDate++;
          addItemFlag(
            flaggedByIndex,
            i,
            item,
            'bad_date',
            55,
            `Item validUntil (${ivu}) is before validFrom (${validFrom})`
          );
        } else if (itemSpan !== null && itemSpan > maxSpanDays && !isIntentionalLongPromoDate(shop, ivu)) {
          quality.counts.badDate++;
          addItemFlag(
            flaggedByIndex,
            i,
            item,
            'bad_date',
            45 + Math.min(20, itemSpan / 10),
            `Item runs ${itemSpan} days (${refFrom} to ${ivu}, > ${maxSpanDays}d)`
          );
        } else if (itemDaysLeft !== null && itemDaysLeft < 0) {
          quality.counts.badDate++;
          addItemFlag(
            flaggedByIndex,
            i,
            item,
            'bad_date',
            42 + Math.min(15, Math.abs(itemDaysLeft)),
            `Item expired ${Math.abs(itemDaysLeft)}d ago (${ivu})`
          );
        }
      }
    }

    // 2. Multi-buy price that could show as a single-item price
    const mbQty = Number(mb?.qty);
    const mbBundlePrice = Number(mb?.bundlePrice);
    const mbSinglePrice = Number(mb?.singlePrice);
    if (mb && Number.isFinite(mbQty) && mbQty > 1 && Number.isFinite(mbBundlePrice) && mbBundlePrice > 0) {
      if (hasValidPrice && Math.abs(price - mbBundlePrice) <= 0.02) {
        quality.counts.multiBuyAsSingle++;
        const singleLabel =
          Number.isFinite(mbSinglePrice) && mbSinglePrice > 0
            ? `single ${formatZar(mbSinglePrice)}`
            : 'single price missing';
        addItemFlag(
          flaggedByIndex,
          i,
          item,
          'multibuy_as_single',
          65 + Math.min(15, mbQty),
          `Bundle price ${formatZar(mbBundlePrice)} for ${mbQty} stored as item price (${singleLabel})`
        );
      } else if (!Number.isFinite(mbSinglePrice) || mbSinglePrice <= 0 || mbSinglePrice >= mbBundlePrice) {
        quality.counts.multiBuyAsSingle++;
        addItemFlag(
          flaggedByIndex,
          i,
          item,
          'multibuy_as_single',
          58,
          `Multi-buy (${mbQty} for ${formatZar(mbBundlePrice)}) lacks valid singlePrice`
        );
      }
    } else if (!mb) {
      const mbMatch = combinedText.match(UNSTRUCTURED_MULTIBUY_RE);
      if (mbMatch) {
        const qty = Number(mbMatch[1] || mbMatch[3]);
        const advTotal = parseRandAmount(mbMatch[2] || mbMatch[4]);
        if (qty > 1 && advTotal !== null) {
          const matchesBundle = hasValidPrice && Math.abs(price - advTotal) <= 0.02;
          quality.counts.multiBuyAsSingle++;
          addItemFlag(
            flaggedByIndex,
            i,
            item,
            'multibuy_as_single',
            matchesBundle ? 68 : 40,
            matchesBundle
              ? `Unstructured multi-buy (${qty} for ${formatZar(advTotal)}) stored as item price`
              : `Unstructured multi-buy mention (${qty} for ${formatZar(advTotal)}) without multiBuy metadata`
          );
        }
      }
    }

    // 3. Member or card prices that aren't labelled
    const hasCardLabel = Boolean(typeof item.card === 'string' && item.card.trim());
    const cardPriceNum = parseProductPrice(item.cardPrice);
    const hasCardPrice = Number.isFinite(cardPriceNum) && cardPriceNum > 0;
    const mentionsMember = MEMBER_MENTION_RE.test(combinedText);
    if (!hasCardLabel && (hasCardPrice || mentionsMember)) {
      quality.counts.unlabelledMemberPrice++;
      const detail = hasCardPrice
        ? `Has cardPrice (${formatZar(cardPriceNum)}) without card label`
        : `Mentions member/card offer ("${combinedText.match(MEMBER_MENTION_RE)?.[0] || 'member'}") without card label`;
      addItemFlag(flaggedByIndex, i, item, 'unlabelled_member_price', 72, detail);
    }

    // 4. Price changed by > 60% since last catalogue
    if (hasValidPrice && name) {
      const prev = prevPriceLookup.get(historyKey(name));
      if (prev && prev.price > 0) {
        const pct = (price - prev.price) / prev.price;
        if (Math.abs(pct) > priceSwingThreshold) {
          quality.counts.priceSwing++;
          const pctLabel = `${pct > 0 ? '+' : ''}${Math.round(pct * 100)}%`;
          const dateLabel = prev.date ? ` (was ${prev.date})` : '';
          addItemFlag(
            flaggedByIndex,
            i,
            item,
            'price_swing',
            60 + Math.min(35, Math.abs(pct) * 15),
            `Price swung ${pctLabel}: ${formatZar(prev.price)} → ${formatZar(price)}${dateLabel}`
          );
        }
      }
    }

    // 5a. Missing size
    if (name && !SIZE_UNIT_RE.test(name)) {
      quality.counts.missingSize++;
      addItemFlag(flaggedByIndex, i, item, 'missing_size', 15, 'No size, weight, volume, or pack count in name');
    }

    // 5b. Track duplicates with different prices
    if (hasValidPrice && name) {
      const normName = normalizeHistoryName(name);
      if (normName) {
        let group = duplicateGroups.get(normName);
        if (!group) {
          group = {prices: new Set(), indices: [], priceList: []};
          duplicateGroups.set(normName, group);
        }
        const rounded = round2(price);
        if (!group.priceList.some((p) => Math.abs(p - rounded) <= 0.01)) {
          group.prices.add(rounded);
          group.priceList.push(rounded);
        }
        group.indices.push(i);
      }
    }
  }

  for (const [, group] of duplicateGroups) {
    if (group.priceList.length >= 2) {
      const sorted = [...group.priceList].sort((a, b) => a - b);
      const minP = sorted[0];
      const maxP = sorted[sorted.length - 1];
      const spreadPct = minP > 0 ? Math.round(((maxP - minP) / minP) * 100) : 0;
      const summaryPrices = sorted.map((p) => formatZar(p)).join(', ');
      quality.counts.duplicateWithDiffPrices++;
      for (const idx of group.indices) {
        addItemFlag(
          flaggedByIndex,
          idx,
          items[idx],
          'duplicate_diff_price',
          44 + Math.min(25, spreadPct / 4),
          `Duplicate product in ${shop} with ${sorted.length} prices: ${summaryPrices}`
        );
      }
    }
  }

  const worst = [...flaggedByIndex.values()].sort((a, b) => {
    if (a.blocking !== b.blocking) return a.blocking ? -1 : 1;
    if (b.severity !== a.severity) return b.severity - a.severity;
    return a.name.localeCompare(b.name);
  });

  quality.worstItems = worst.slice(0, worstLimit);
  return quality;
}

export function verifyCatalogueData(master, index, options = {}) {
  const today = options.today || getJhbTodayIso();
  const expiryWarningDays =
    typeof options.expiryWarningDays === 'number'
      ? options.expiryWarningDays
      : EXPIRY_WARNING_DAYS;
  const maxSpecialSpanDays =
    typeof options.maxSpecialSpanDays === 'number'
      ? options.maxSpecialSpanDays
      : MAX_SPECIAL_SPAN_DAYS;

  const masterShops = master?.shops && typeof master.shops === 'object' ? master.shops : {};
  const indexShops = index?.shops && typeof index.shops === 'object' ? index.shops : {};

  const masterUpdated = typeof master?.updated === 'string' ? master.updated.trim() : '';
  const indexUpdated = typeof index?.updated === 'string' ? index.updated.trim() : '';

  const errors = [];
  const blockingErrors = [];
  const warnings = [];
  const rows = [];
  const qualityByShop = {};

  const masterUpdatedMs = parseComparableTimestamp(masterUpdated);
  const indexUpdatedMs = parseComparableTimestamp(indexUpdated);
  if (masterUpdated !== indexUpdated && (masterUpdated || indexUpdated)) {
    const msg =
      masterUpdatedMs !== null && indexUpdatedMs !== null && masterUpdatedMs < indexUpdatedMs
        ? `BLOCKING: Master updated (${masterUpdated}) is older than index updated (${indexUpdated}).`
        : `BLOCKING: Master updated (${masterUpdated || 'missing'}) differs from index updated (${indexUpdated || 'missing'}).`;
    blockingErrors.push(msg);
    errors.push(msg);
  }

  const indexKeys = Object.keys(indexShops);
  const masterKeys = Object.keys(masterShops);
  const allShopKeys = [...indexKeys, ...masterKeys.filter((k) => !(k in indexShops))];

  for (const shop of allShopKeys) {
    const inIndex = Object.prototype.hasOwnProperty.call(indexShops, shop);
    const inMaster = Object.prototype.hasOwnProperty.call(masterShops, shop);
    const indexMeta = inIndex ? indexShops[shop] : null;
    const masterMeta = inMaster ? masterShops[shop] : null;

    const indexItems =
      inIndex && typeof indexMeta?.itemCount === 'number' ? indexMeta.itemCount : inIndex ? 0 : null;
    const masterItems =
      inMaster && Array.isArray(masterMeta?.items) ? masterMeta.items.length : inMaster ? 0 : null;

    const masterValidFrom =
      typeof masterMeta?.validFrom === 'string' ? masterMeta.validFrom.trim() : '';
    const indexValidFrom =
      typeof indexMeta?.validFrom === 'string' ? indexMeta.validFrom.trim() : '';
    const masterValidUntil =
      typeof masterMeta?.validUntil === 'string' ? masterMeta.validUntil.trim() : '';
    const indexValidUntil =
      typeof indexMeta?.validUntil === 'string' ? indexMeta.validUntil.trim() : '';

    const validFrom = indexValidFrom || masterValidFrom;
    const validUntil = indexValidUntil || masterValidUntil;

    const daysLeft = computeDaysLeft(validUntil, today);
    let status = 'ok';

    if (inIndex && !inMaster) {
      status = 'error';
      const msg = `BLOCKING: Shop "${shop}" is in catalogue-index.json but missing from catalogue.json.`;
      blockingErrors.push(msg);
      errors.push(msg);
    } else if (inMaster && !inIndex) {
      status = 'error';
      const msg = `BLOCKING: Shop "${shop}" is in catalogue.json but missing from catalogue-index.json.`;
      blockingErrors.push(msg);
      errors.push(msg);
    } else if (inIndex && inMaster) {
      if (masterItems !== indexItems) {
        status = 'error';
        const msg = `BLOCKING: Shop "${shop}" item count mismatch: master has ${masterItems}, index has ${indexItems}.`;
        blockingErrors.push(msg);
        errors.push(msg);
      }
      if (masterValidFrom !== indexValidFrom) {
        status = 'error';
        const msg = `BLOCKING: Shop "${shop}" validFrom mismatch: master has ${masterValidFrom || 'missing'}, index has ${indexValidFrom || 'missing'}.`;
        blockingErrors.push(msg);
        errors.push(msg);
      }
      if (masterValidUntil !== indexValidUntil) {
        status = 'error';
        const msg = `BLOCKING: Shop "${shop}" validUntil mismatch: master has ${masterValidUntil || 'missing'}, index has ${indexValidUntil || 'missing'}.`;
        blockingErrors.push(msg);
        errors.push(msg);
      }
    }

    const q = analyzeShopQuality(
      shop,
      {
        validFrom,
        validUntil,
        items: Array.isArray(masterMeta?.items) ? masterMeta.items : [],
      },
      {
        ...options,
        today,
        masterUpdated,
        maxSpecialSpanDays,
      }
    );
    qualityByShop[shop] = q;

    // Blocking deploy checks: empty shop or zero/unreadable prices
    const effectiveCount = masterItems !== null ? masterItems : (indexItems ?? 0);
    if (effectiveCount === 0) {
      status = 'error';
      const msg = `BLOCKING: Shop "${shop}" is empty (0 products).`;
      blockingErrors.push(msg);
      errors.push(msg);
    }
    if (q.counts.badPrice > 0) {
      status = 'error';
      const msg = `BLOCKING: Shop "${shop}" has ${q.counts.badPrice} zero or unreadable price${q.counts.badPrice === 1 ? '' : 's'}.`;
      blockingErrors.push(msg);
      errors.push(msg);
    }

    // Shop-level date warnings
    const spanDays = validFrom && validUntil ? computeSpanDays(validFrom, validUntil) : null;
    if (daysLeft === null) {
      if (status === 'ok') status = 'warning';
      warnings.push(`Shop "${shop}" is missing a valid YYYY-MM-DD validUntil date.`);
    } else if (daysLeft < 0) {
      if (status === 'ok') status = 'warning';
      warnings.push(
        `Shop "${shop}" expired ${Math.abs(daysLeft)} day${Math.abs(daysLeft) === 1 ? '' : 's'} ago (${validUntil}).`
      );
    } else if (daysLeft <= expiryWarningDays) {
      if (status === 'ok') status = 'warning';
      warnings.push(
        daysLeft === 0
          ? `Shop "${shop}" expires today (${validUntil}).`
          : `Shop "${shop}" expires in ${daysLeft} day${daysLeft === 1 ? '' : 's'} (${validUntil}).`
      );
    }
    if (spanDays !== null && spanDays > maxSpecialSpanDays) {
      if (status === 'ok') status = 'warning';
      warnings.push(
        `Shop "${shop}" specials run ${spanDays} days (${validFrom} to ${validUntil}, over 6 weeks).`
      );
    } else if (spanDays !== null && spanDays < 0) {
      if (status === 'ok') status = 'warning';
      warnings.push(
        `Shop "${shop}" validUntil (${validUntil}) is earlier than validFrom (${validFrom}).`
      );
    }

    // Quality warning summaries
    if (q.countDropped && q.previousCount !== null && q.countChangePct !== null) {
      if (status === 'ok') status = 'warning';
      warnings.push(
        `Shop "${shop}" product count dropped ${Math.abs(q.countChangePct)}% (${q.previousCount} -> ${q.items}).`
      );
    }
    if (q.counts.badDate > 0) {
      if (status === 'ok') status = 'warning';
      warnings.push(
        `Shop "${shop}" has ${q.counts.badDate} item${q.counts.badDate === 1 ? '' : 's'} with missing, expired, or implausible end dates.`
      );
    }
    if (q.counts.multiBuyAsSingle > 0) {
      if (status === 'ok') status = 'warning';
      warnings.push(
        `Shop "${shop}" has ${q.counts.multiBuyAsSingle} multi-buy price${q.counts.multiBuyAsSingle === 1 ? '' : 's'} that could show as a single-item price.`
      );
    }
    if (q.counts.unlabelledMemberPrice > 0) {
      if (status === 'ok') status = 'warning';
      warnings.push(
        `Shop "${shop}" has ${q.counts.unlabelledMemberPrice} unlabelled member/card price${q.counts.unlabelledMemberPrice === 1 ? '' : 's'}.`
      );
    }
    if (q.counts.priceSwing > 0) {
      if (status === 'ok') status = 'warning';
      warnings.push(
        `Shop "${shop}" has ${q.counts.priceSwing} product${q.counts.priceSwing === 1 ? '' : 's'} with a price change over 60%.`
      );
    }
    if (q.counts.duplicateWithDiffPrices > 0) {
      if (status === 'ok') status = 'warning';
      warnings.push(
        `Shop "${shop}" has ${q.counts.duplicateWithDiffPrices} duplicate product${q.counts.duplicateWithDiffPrices === 1 ? '' : 's'} with conflicting prices.`
      );
    }
    if (q.counts.missingSize > 0) {
      if (status === 'ok') status = 'warning';
      warnings.push(
        `Shop "${shop}" has ${q.counts.missingSize} product${q.counts.missingSize === 1 ? '' : 's'} missing a size/unit.`
      );
    }

    rows.push({
      shop,
      items: indexItems !== null ? indexItems : (masterItems ?? 0),
      masterItems,
      indexItems,
      validFrom,
      validUntil,
      daysLeft,
      status,
    });
  }

  return {
    today,
    masterUpdated,
    indexUpdated,
    expiryWarningDays,
    maxSpecialSpanDays,
    rows,
    quality: qualityByShop,
    blockingErrors,
    errors,
    warnings,
    ok: errors.length === 0,
    deployAllowed: blockingErrors.length === 0,
  };
}

export function getVerifyExitCode(report, options = {}) {
  if (options.warnOnly) return 0;
  if (options.gate) {
    return (report.blockingErrors?.length ?? 0) > 0 ? 1 : 0;
  }
  if (report.errors.length > 0) return 1;
  if (options.strict && report.warnings.length > 0) return 1;
  return 0;
}

export function formatCatalogueReport(report) {
  const lines = [];
  lines.push(
    `Catalogue sync check (today ${report.today} JHB) | master: ${report.masterUpdated || 'unknown'} | index: ${report.indexUpdated || 'unknown'}`
  );
  lines.push(
    `${'Shop'.padEnd(13)} ${'Items'.padStart(7)}  ${'validFrom'.padEnd(10)}  ${'validUntil'.padEnd(10)}  ${'Days left'.padStart(9)}  Status`
  );
  lines.push('-'.repeat(72));

  for (const row of report.rows) {
    const daysText =
      row.daysLeft === null
        ? 'unknown'
        : row.daysLeft < 0
          ? `${row.daysLeft} (exp)`
          : String(row.daysLeft);
    const statusText =
      row.status === 'error'
        ? 'ERROR'
        : row.status === 'warning'
          ? 'WARN'
          : 'OK';
    lines.push(
      `${row.shop.padEnd(13)} ${String(row.items).padStart(7)}  ${(row.validFrom || '—').padEnd(10)}  ${(row.validUntil || '—').padEnd(10)}  ${daysText.padStart(9)}  ${statusText}`
    );
  }

  if (report.blockingErrors?.length > 0) {
    lines.push('');
    lines.push(`BLOCKING ERRORS (${report.blockingErrors.length}) — deploy stopped:`);
    for (const err of report.blockingErrors) {
      lines.push(`  - ${err}`);
    }
  }

  if (report.errors.length > 0) {
    lines.push('');
    lines.push(`ERRORS (${report.errors.length}):`);
    for (const err of report.errors) {
      lines.push(`  - ${err}`);
    }
  }

  if (report.warnings.length > 0) {
    lines.push('');
    lines.push(`WARNINGS (${report.warnings.length}):`);
    for (const warn of report.warnings) {
      lines.push(`  - ${warn}`);
    }
  }

  if (report.errors.length === 0 && report.warnings.length === 0) {
    lines.push('');
    lines.push('All shops are in sync and not expiring soon.');
  }

  return lines.join('\n');
}

function maxSpanDaysText(days) {
  return typeof days === 'number' && Number.isFinite(days) ? `${days}d` : `${MAX_SPECIAL_SPAN_DAYS}d`;
}

export function generateCatalogueMarkdownReport(report) {
  const lines = [];
  lines.push('# Catalogue Quality Report');
  lines.push('');
  lines.push(
    `- **Generated (JHB):** ${report.today}`
  );
  lines.push(
    `- **Master updated:** ${report.masterUpdated || 'unknown'} | **Index updated:** ${report.indexUpdated || 'unknown'}`
  );
  lines.push(
    `- **Deploy gate:** ${report.deployAllowed ? 'PASS (master/index in sync, no empty shops or zero/unreadable prices)' : `BLOCKED (${report.blockingErrors.length} blocking issue${report.blockingErrors.length === 1 ? '' : 's'})`}`
  );
  lines.push(
    `- **Policy:** Zero/unreadable prices, empty shops, and master/index count or date mismatches stop the deploy. Everything else is a warning. No prices are changed automatically.`
  );
  lines.push('');

  lines.push('## Summary by shop');
  lines.push('');
  lines.push(
    '| Shop | Items | Prev / Δ | Dates (span) | Zero / bad price (BLOCK) | Bad item dates | Multi-buy risk | Unlabelled member | >60% swings | Duplicates | Missing size | Status |'
  );
  lines.push(
    '| --- | ---: | ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |'
  );

  for (const row of report.rows) {
    const q = report.quality?.[row.shop] || emptyShopQuality(row.shop, row.items);
    const prevCol =
      q.previousCount !== null && q.countChangePct !== null
        ? `${q.previousCount} (${q.countChangePct > 0 ? '+' : ''}${q.countChangePct}%)`
        : '—';
    const spanCol =
      row.validFrom && row.validUntil
        ? `${row.validFrom} → ${row.validUntil}${q.dateSpanDays !== null ? ` (${q.dateSpanDays}d)` : ''}`
        : row.validUntil || 'missing';
    const statusLabel = q.emptyShop || q.counts.badPrice > 0 ? 'BLOCKED' : row.status === 'warning' ? 'WARN' : 'OK';
    lines.push(
      `| ${row.shop} | ${row.items} | ${prevCol} | ${spanCol} | ${q.counts.badPrice} | ${q.counts.badDate} | ${q.counts.multiBuyAsSingle} | ${q.counts.unlabelledMemberPrice} | ${q.counts.priceSwing} | ${q.counts.duplicateWithDiffPrices} | ${q.counts.missingSize} | ${statusLabel} |`
    );
  }

  if (report.blockingErrors?.length > 0) {
    lines.push('');
    lines.push('## Blocking errors (stop deploy)');
    lines.push('');
    for (const err of report.blockingErrors) {
      lines.push(`- ${err}`);
    }
  }

  for (const row of report.rows) {
    const q = report.quality?.[row.shop] || emptyShopQuality(row.shop, row.items);
    lines.push('');
    lines.push(`## ${row.shop}`);
    lines.push('');
    lines.push(`- **Products:** ${row.items}${q.previousCount !== null ? ` (previous: ${q.previousCount}, ${q.countChangePct > 0 ? '+' : ''}${q.countChangePct}%)` : ''}`);
    lines.push(`- **Valid dates:** ${row.validFrom || '—'} → ${row.validUntil || '—'}${q.dateSpanDays !== null ? ` (${q.dateSpanDays} days)` : ''}`);
    const approvedLongDates = INTENTIONAL_LONG_PROMO_DATES[String(row.shop || '').trim().toLowerCase()];
    if (Array.isArray(approvedLongDates) && approvedLongDates.length > 0) {
      lines.push(`- **Approved extended promo date(s):** ${approvedLongDates.join(', ')} (allowed past the ${maxSpanDaysText(report.maxSpecialSpanDays)} / 8-week span check)`);
    }
    if (q.shopDateIssue) {
      lines.push(`- **Shop date warning:** ${q.shopDateIssue}`);
    }
    if (q.emptyShop) {
      lines.push('- **BLOCKING:** Shop has 0 products.');
    }
    if (q.countDropped) {
      lines.push(`- **Count drop warning:** Dropped by ${Math.abs(q.countChangePct)}% (> 30%).`);
    }
    lines.push('');

    if (q.worstItems.length === 0) {
      lines.push('No flagged items.');
      continue;
    }

    lines.push(`### Worst ${q.worstItems.length} flagged item${q.worstItems.length === 1 ? '' : 's'} (max ${WORST_ITEMS_PER_SHOP})`);
    lines.push('');
    lines.push('| # | Level | Product | Price | Flags | Details |');
    lines.push('| ---: | --- | --- | ---: | --- | --- |');
    q.worstItems.forEach((item, idx) => {
      const level = item.blocking ? 'BLOCK' : 'WARN';
      lines.push(
        `| ${idx + 1} | ${level} | ${escapeMdCell(item.name)} | ${escapeMdCell(item.priceDisplay)} | ${escapeMdCell(item.flags.join(', '))} | ${escapeMdCell(item.details.join('; '))} |`
      );
    });
  }

  lines.push('');
  return lines.join('\n');
}

function readJsonIfExists(filePath) {
  try {
    if (!fs.existsSync(filePath)) return null;
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return null;
  }
}

function loadPriceHistoryStates(historyStateDir, shopKeys) {
  const states = {};
  for (const shop of shopKeys) {
    const parsed = readJsonIfExists(path.join(historyStateDir, `${shop}.json`));
    if (parsed && Array.isArray(parsed.days) && parsed.series) {
      states[shop] = parsed;
    }
  }
  return states;
}

function loadPreviousCounts(options, currentUpdated) {
  if (options.previousCounts) return options.previousCounts;
  if (options.previousCountsPath) {
    const raw = readJsonIfExists(options.previousCountsPath);
    if (raw && typeof raw === 'object') {
      if (raw.counts && typeof raw.counts === 'object') return raw.counts;
      return raw;
    }
  }
  if (options.previousMaster?.shops) {
    const counts = {};
    for (const [k, s] of Object.entries(options.previousMaster.shops)) {
      if (Array.isArray(s?.items)) counts[k] = s.items.length;
    }
    return counts;
  }
  if (options.previousIndex?.shops) {
    const counts = {};
    for (const [k, s] of Object.entries(options.previousIndex.shops)) {
      if (typeof s?.itemCount === 'number') counts[k] = s.itemCount;
    }
    return counts;
  }

  if (options.masterPath || options.indexPath) {
    return null;
  }

  const baseline = readJsonIfExists(DEFAULT_COUNTS_BASELINE_PATH);
  if (baseline?.counts && typeof baseline.counts === 'object') {
    if (baseline.updated && baseline.updated !== currentUpdated && baseline.counts) {
      return baseline.counts;
    }
    if (baseline.previousCounts && typeof baseline.previousCounts === 'object') {
      return baseline.previousCounts;
    }
  }

  // Opportunistic fallback inside a git checkout (safe no-op outside git)
  try {
    const out = execFileSync('git', ['show', 'HEAD:public/catalogue-index.json'], {
      cwd: ROOT,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      maxBuffer: 32 * 1024 * 1024,
    });
    const prevIdx = JSON.parse(out);
    if (prevIdx?.shops && typeof prevIdx.shops === 'object' && prevIdx.updated !== currentUpdated) {
      const counts = {};
      for (const [k, s] of Object.entries(prevIdx.shops)) {
        if (typeof s?.itemCount === 'number') counts[k] = s.itemCount;
      }
      return counts;
    }
  } catch {
    // Ignore when not in a git repo or HEAD has no index
  }

  return null;
}

export function saveCountsBaseline(report, baselinePath = DEFAULT_COUNTS_BASELINE_PATH) {
  const existing = readJsonIfExists(baselinePath);
  const currentCounts = {};
  for (const row of report.rows) {
    currentCounts[row.shop] = row.items;
  }
  const previousCounts =
    existing && existing.updated && existing.updated !== report.masterUpdated
      ? existing.counts || null
      : existing?.previousCounts || null;
  const payload = {
    updated: report.masterUpdated || report.indexUpdated || report.today,
    counts: currentCounts,
    ...(previousCounts ? {previousCounts} : {}),
  };
  fs.mkdirSync(path.dirname(baselinePath), {recursive: true});
  fs.writeFileSync(baselinePath, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
  return payload;
}

export function verifyCatalogueFiles(options = {}) {
  const masterPath = options.masterPath || path.join(ROOT, 'public/catalogue.json');
  const indexPath = options.indexPath || path.join(ROOT, 'public/catalogue-index.json');
  const master = JSON.parse(fs.readFileSync(masterPath, 'utf8'));
  const index = JSON.parse(fs.readFileSync(indexPath, 'utf8'));

  const shopKeys = [
    ...new Set([
      ...Object.keys(index?.shops || {}),
      ...Object.keys(master?.shops || {}),
    ]),
  ];
  const historyStateDir = options.historyStateDir || DEFAULT_HISTORY_STATE_DIR;
  const previousMaster = options.previousMasterPath
    ? readJsonIfExists(options.previousMasterPath)
    : options.previousMaster;
  const previousIndex = options.previousIndexPath
    ? readJsonIfExists(options.previousIndexPath)
    : options.previousIndex;
  const priceHistoryStates =
    options.priceHistoryStates ||
    (!options.masterPath && !previousMaster ? loadPriceHistoryStates(historyStateDir, shopKeys) : {});
  const previousCounts = loadPreviousCounts(
    {
      ...options,
      previousMaster,
      previousIndex,
    },
    master?.updated || index?.updated || ''
  );

  return verifyCatalogueData(master, index, {
    today: options.today,
    expiryWarningDays: options.expiryWarningDays,
    maxSpecialSpanDays: options.maxSpecialSpanDays,
    includeQuality: options.includeQuality,
    previousMaster,
    previousCounts,
    priceHistoryStates,
  });
}

function parseCliArgs(argv) {
  let strict = false;
  let warnOnly = false;
  let gate = false;
  let noReport = false;
  let updateBaseline = false;
  let masterPath;
  let indexPath;
  let prevMasterPath;
  let prevIndexPath;
  let prevCountsPath;
  let reportPath;
  let today;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--strict') strict = true;
    else if (arg === '--warn-only') warnOnly = true;
    else if (arg === '--gate') gate = true;
    else if (arg === '--no-report') noReport = true;
    else if (arg === '--update-baseline') updateBaseline = true;
    else if (arg === '--master' && argv[i + 1]) masterPath = argv[++i];
    else if (arg === '--index' && argv[i + 1]) indexPath = argv[++i];
    else if (arg === '--prev-master' && argv[i + 1]) prevMasterPath = argv[++i];
    else if (arg === '--prev-index' && argv[i + 1]) prevIndexPath = argv[++i];
    else if (arg === '--prev-counts' && argv[i + 1]) prevCountsPath = argv[++i];
    else if (arg === '--report' && argv[i + 1]) reportPath = argv[++i];
    else if (arg === '--today' && argv[i + 1]) today = argv[++i];
  }
  return {
    strict,
    warnOnly,
    gate,
    noReport,
    updateBaseline,
    masterPath,
    indexPath,
    prevMasterPath,
    prevIndexPath,
    prevCountsPath,
    reportPath,
    today,
  };
}

function runCli() {
  const args = parseCliArgs(process.argv.slice(2));
  try {
    const report = verifyCatalogueFiles({
      masterPath: args.masterPath,
      indexPath: args.indexPath,
      previousMasterPath: args.prevMasterPath,
      previousIndexPath: args.prevIndexPath,
      previousCountsPath: args.prevCountsPath,
      today: args.today,
    });
    console.log(formatCatalogueReport(report));

    const shouldWriteReport =
      !args.noReport &&
      (Boolean(args.reportPath) || (!args.masterPath && !args.indexPath));
    if (shouldWriteReport) {
      const target = args.reportPath ? path.resolve(args.reportPath) : DEFAULT_REPORT_PATH;
      fs.writeFileSync(target, generateCatalogueMarkdownReport(report), 'utf8');
      console.log(`\nWrote quality report to ${path.relative(ROOT, target) || target}`);
    }

    if (args.updateBaseline) {
      saveCountsBaseline(report);
    }

    const code = getVerifyExitCode(report, {
      strict: args.strict,
      warnOnly: args.warnOnly,
      gate: args.gate,
    });
    if (code !== 0) {
      process.exitCode = code;
    }
  } catch (err) {
    console.error(
      `Catalogue verification failed: ${err instanceof Error ? err.message : String(err)}`
    );
    if (!args.warnOnly) {
      process.exitCode = 1;
    }
  }
}

const isMain =
  typeof process.argv[1] === 'string' &&
  path.basename(process.argv[1]) === 'verify-catalogue.mjs' &&
  path.resolve(process.argv[1]) === __filename;

if (isMain) {
  runCli();
}
