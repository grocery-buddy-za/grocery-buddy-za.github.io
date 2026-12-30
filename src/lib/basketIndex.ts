import type {CategoryKey, ShopKey} from '../types/grocery';
import {buildShareFooterLine} from './shareLinks';
import {getStapleRuleForBasketIndexId, isCompoundTrapForStaple} from './stapleRules';

export type BasketIndexTier = 'branded' | 'storeBrand';
export type BasketUnit = 'g' | 'kg' | 'ml' | 'l' | 'pack';

export interface BasketIndexItemSpec {
  id: string;
  label: string;
  packSize: number;
  unit: BasketUnit;
  specText: string;
  category: CategoryKey;
  keywords: string[];
  excludeKeywords?: string[];
  brandHints?: string[];
  storeBrandHints?: string[];
}

export interface BasketIndexDefinition {
  version: number;
  description: string;
  items: BasketIndexItemSpec[];
}

export interface BasketIndexMapping {
  version: number;
  updatedAt: string;
  instructions?: string;
  tiers: Record<
    BasketIndexTier,
    Record<string, Partial<Record<ShopKey, string | null>>>
  >;
}

export interface BasketItemPriceEntry {
  itemId: string;
  label: string;
  specText: string;
  mappingKey: string | null;
  productName: string | null;
  price: number | null;
  cardPrice: number | null;
  effectivePrice: number | null;
  validUntil: string | null;
  missing: boolean;
  expired?: boolean;
}

export interface BasketShopTierResult {
  store: ShopKey;
  label: string;
  coveredCount: number;
  totalItems: number;
  missingItemIds: string[];
  complete: boolean;
  /** Strictly null unless coverage === 100% (never publish incomplete totals). */
  basketTotal: number | null;
  cheapestItem: {itemId: string; label: string; price: number} | null;
  dearestItem: {itemId: string; label: string; price: number} | null;
  statusText: string;
  items: BasketItemPriceEntry[];
  wowChangePct: number | null;
  momChangePct: number | null;
  sparNotice?: string;
}

export interface BasketTierSnapshot {
  tier: BasketIndexTier;
  shops: Record<ShopKey, BasketShopTierResult>;
  cheapestCompleteShop: {store: ShopKey; label: string; total: number} | null;
  dearestCompleteShop: {store: ShopKey; label: string; total: number} | null;
  gapRand: number | null;
}

export interface BasketIndexSnapshot {
  date: string;
  totalItems: number;
  tiers: Record<BasketIndexTier, BasketTierSnapshot>;
}

export interface BasketIndexArchive {
  version: number;
  methodologyVersion: string;
  disclaimer: string;
  contactEmail: string;
  sparNotice: string;
  lastUpdated: string;
  itemCount: number;
  items: Array<{
    id: string;
    label: string;
    specText: string;
    category: CategoryKey;
  }>;
  trendsReady: boolean;
  weeksArchived: number;
  minWeeksForTrends: number;
  snapshots: BasketIndexSnapshot[];
}

export interface ParsedPackSize {
  value: number;
  unit: BasketUnit;
  raw: string;
}

export interface CatalogueLookupItem {
  store: ShopKey;
  name: string;
  price: number;
  cardPrice?: number;
  barcode?: string;
  eans?: string[];
  validUntil?: string;
}

export const BASKET_INDEX_SHOPS: ShopKey[] = [
  'checkers',
  'pnp',
  'shoprite',
  'spar',
  'woolworths',
  'makro',
  'dischem',
  'clicks',
];

export const BASKET_INDEX_MIN_WEEKS_FOR_TRENDS = 4;
export const BASKET_INDEX_CONTACT_EMAIL = 'simphiwe@grocerybuddyza.co.za';
export const BASKET_INDEX_SPAR_NOTICE =
  'SPAR prices come from the SPAR2U app and may differ by branch.';
export const BASKET_INDEX_DISCLAIMER =
  'An independent tracked basket of 28 fixed-size packaged staples — NOT an official inflation measure or statistic.';

export function isBasketIndexPath(pathname: string): boolean {
  const clean = String(pathname || '').trim().toLowerCase();
  return clean === '/index' || clean === '/index/';
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function normalizeProductKeyName(name: string): string {
  return String(name || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function makeCatalogueProductKey(store: ShopKey, name: string): string {
  return `key:${store}:${normalizeProductKeyName(name)}`;
}

export function extractProductEans(item: {
  barcode?: string;
  eans?: string[];
}): string[] {
  const out = new Set<string>();
  const add = (val: unknown) => {
    const clean = String(val || '').replace(/\D+/g, '');
    if (clean.length >= 8 && clean.length <= 14) out.add(clean);
  };
  if (item.barcode) add(item.barcode);
  if (Array.isArray(item.eans)) {
    for (const e of item.eans) add(e);
  }
  return Array.from(out);
}

export function formatPackSizeKey(item: CatalogueLookupItem): string {
  const eans = extractProductEans(item);
  if (eans.length > 0) return `ean:${eans[0]}`;
  return makeCatalogueProductKey(item.store, item.name);
}

/**
 * Parses a fixed pack size from a product title for strict Basket Index validation.
 * Rejects multipacks (e.g. "6 x 1L") when matching a single-unit spec.
 */
export function parseBasketPackSize(name: string): ParsedPackSize | null {
  const text = String(name || '').toLowerCase();

  // Detect explicit multipacks like "6 x 1L" or "4 x 175g"
  const multi = text.match(/\b(\d+)\s*[x×]\s*(\d+(?:[.,]\d+)?)\s*(kg|g|ml|l)\b/i);
  if (multi) {
    const count = Number(multi[1]);
    if (count > 1) {
      return {value: count, unit: 'pack', raw: multi[0]};
    }
  }

  // Weight / volume
  const meas = text.match(/\b(\d+(?:[.,]\d+)?)\s*(kg|g|ml|l|lt|ltr|litre|litres|gram|grams)\b/i);
  if (meas) {
    const val = Number(meas[1].replace(',', '.'));
    const rawUnit = meas[2].toLowerCase();
    if (!Number.isFinite(val) || val <= 0) return null;
    if (rawUnit === 'kg') return {value: val, unit: 'kg', raw: meas[0]};
    if (rawUnit === 'g' || rawUnit === 'gram' || rawUnit === 'grams') {
      return {value: val, unit: 'g', raw: meas[0]};
    }
    if (rawUnit === 'ml') return {value: val, unit: 'ml', raw: meas[0]};
    return {value: val, unit: 'l', raw: meas[0]};
  }

  // Count-based packs (rolls, tea bags, eggs, nappies, soap multipacks)
  const countPatterns = [
    /\b(\d+)\s*(?:pack|pk|rolls?|s|ea|each|tea\s*bags?|bags?|eggs?|nappies|diapers|bars?)\b/i,
    /\((\d+)\s*s?\)/i,
  ];
  for (const re of countPatterns) {
    const m = text.match(re);
    if (m) {
      const val = Number(m[1]);
      if (Number.isFinite(val) && val > 0) {
        return {value: val, unit: 'pack', raw: m[0]};
      }
    }
  }

  return null;
}

function toBaseAmount(value: number, unit: BasketUnit): {kind: 'mass' | 'vol' | 'pack'; base: number} {
  if (unit === 'kg') return {kind: 'mass', base: value * 1000};
  if (unit === 'g') return {kind: 'mass', base: value};
  if (unit === 'l') return {kind: 'vol', base: value * 1000};
  if (unit === 'ml') return {kind: 'vol', base: value};
  return {kind: 'pack', base: value};
}

export function doesPackSizeMatchSpec(
  productName: string,
  spec: Pick<BasketIndexItemSpec, 'id' | 'packSize' | 'unit'>
): {ok: boolean; parsed: ParsedPackSize | null; reason?: string} {
  const parsed = parseBasketPackSize(productName);
  if (!parsed) {
    return {
      ok: false,
      parsed: null,
      reason: `Could not detect pack size in "${productName}" (expected ${spec.packSize}${spec.unit}).`,
    };
  }

  const expected = toBaseAmount(spec.packSize, spec.unit);
  const actual = toBaseAmount(parsed.value, parsed.unit);

  if (expected.kind !== actual.kind) {
    return {
      ok: false,
      parsed,
      reason: `Pack unit mismatch: "${productName}" parsed as ${parsed.value}${parsed.unit}, expected ${spec.packSize}${spec.unit}.`,
    };
  }

  // Allow 400g vs 410g tolerance for tinned tomatoes and baked beans, and 58-60pk for Size 3 nappies
  const tolerance =
    spec.id === 'tinned-tomatoes-400g' || spec.id === 'baked-beans-410g'
      ? 15
      : spec.id === 'nappies-size-3-60s'
        ? 2
        : Math.max(0.01, expected.base * 0.01);

  if (Math.abs(actual.base - expected.base) > tolerance) {
    return {
      ok: false,
      parsed,
      reason: `Pack size changed: "${productName}" is ${parsed.value}${parsed.unit}, expected ${spec.packSize}${spec.unit}.`,
    };
  }

  // Ensure 6x1L long-life milk does not accidentally match 6x500ml or 6x2L packs
  if (spec.id === 'long-life-milk-6x1l') {
    if (!/\b6\s*[x×]\s*1(?:\.0+)?\s*(?:l|lt|ltr|litre|litres)\b/i.test(productName)) {
      return {
        ok: false,
        parsed,
        reason: `Expected 6 × 1L multipack in "${productName}".`,
      };
    }
  }

  return {ok: true, parsed};
}

export interface MappingValidationError {
  tier: BasketIndexTier;
  itemId: string;
  store: ShopKey;
  mappingKey: string;
  reason: string;
}

export function resolveCatalogueItemByMappingKey(
  itemsForShop: CatalogueLookupItem[],
  store: ShopKey,
  mappingKey: string
): CatalogueLookupItem | null {
  const clean = mappingKey.trim();
  if (clean.startsWith('ean:')) {
    const targetEan = clean.slice(4).replace(/\D+/g, '');
    if (!targetEan) return null;
    return (
      itemsForShop.find((item) => extractProductEans(item).includes(targetEan)) ||
      null
    );
  }
  const expectedKey = clean.startsWith('key:')
    ? clean.toLowerCase()
    : makeCatalogueProductKey(store, clean);
  return (
    itemsForShop.find(
      (item) => makeCatalogueProductKey(store, item.name) === expectedKey
    ) || null
  );
}

export function computeTierSnapshot(params: {
  tier: BasketIndexTier;
  definition: BasketIndexDefinition;
  mapping: BasketIndexMapping;
  catalogueByShop: Partial<Record<ShopKey, CatalogueLookupItem[]>>;
  shopLabels: Record<ShopKey, string>;
  priorSnapshots?: BasketIndexSnapshot[];
  currentDate: string;
}): {snapshot: BasketTierSnapshot; errors: MappingValidationError[]} {
  const {tier, definition, mapping, catalogueByShop, shopLabels, priorSnapshots = [], currentDate} = params;
  const errors: MappingValidationError[] = [];
  const shops = {} as Record<ShopKey, BasketShopTierResult>;
  const totalItems = definition.items.length;

  for (const store of BASKET_INDEX_SHOPS) {
    const shopItems = catalogueByShop[store] || [];
    const entries: BasketItemPriceEntry[] = [];
    const missingItemIds: string[] = [];
    let runningTotal = 0;
    let cheapestItem: {itemId: string; label: string; price: number} | null = null;
    let dearestItem: {itemId: string; label: string; price: number} | null = null;

    for (const spec of definition.items) {
      const rawKey = mapping.tiers?.[tier]?.[spec.id]?.[store] ?? null;
      if (!rawKey) {
        missingItemIds.push(spec.id);
        entries.push({
          itemId: spec.id,
          label: spec.label,
          specText: spec.specText,
          mappingKey: null,
          productName: null,
          price: null,
          cardPrice: null,
          effectivePrice: null,
          validUntil: null,
          missing: true,
        });
        continue;
      }

      const found = resolveCatalogueItemByMappingKey(shopItems, store, rawKey);
      if (!found) {
        errors.push({
          tier,
          itemId: spec.id,
          store,
          mappingKey: rawKey,
          reason: `Mapping key "${rawKey}" was not found in current ${store} catalogue.`,
        });
        missingItemIds.push(spec.id);
        continue;
      }

      const sizeCheck = doesPackSizeMatchSpec(found.name, spec);
      if (!sizeCheck.ok) {
        errors.push({
          tier,
          itemId: spec.id,
          store,
          mappingKey: rawKey,
          reason: sizeCheck.reason || 'Pack size mismatch.',
        });
        missingItemIds.push(spec.id);
        continue;
      }

      const sharedRule = getStapleRuleForBasketIndexId(spec.id);
      if (sharedRule && isCompoundTrapForStaple(found.name, sharedRule)) {
        errors.push({
          tier,
          itemId: spec.id,
          store,
          mappingKey: rawKey,
          reason: `"${found.name}" violates shared ${sharedRule.label} staple rule (compound trap or excluded variant).`,
        });
        missingItemIds.push(spec.id);
        continue;
      }

      const price = round2(Number(found.price));
      const cardPrice =
        typeof found.cardPrice === 'number' && Number.isFinite(found.cardPrice) && found.cardPrice > 0
          ? round2(found.cardPrice)
          : price;
      const effectivePrice = Math.min(price, cardPrice);
      runningTotal = round2(runningTotal + effectivePrice);

      if (!cheapestItem || effectivePrice < cheapestItem.price) {
        cheapestItem = {itemId: spec.id, label: spec.label, price: effectivePrice};
      }
      if (!dearestItem || effectivePrice > dearestItem.price) {
        dearestItem = {itemId: spec.id, label: spec.label, price: effectivePrice};
      }

      entries.push({
        itemId: spec.id,
        label: spec.label,
        specText: spec.specText,
        mappingKey: rawKey,
        productName: found.name,
        price,
        cardPrice,
        effectivePrice,
        validUntil: found.validUntil || null,
        missing: false,
      });
    }

    const coveredCount = totalItems - missingItemIds.length;
    const complete = totalItems > 0 && coveredCount === totalItems;
    const basketTotal = complete ? round2(runningTotal) : null;

    // Look up WoW (~7 days) and MoM (~30 days) strictly from real prior archived snapshots
    let wowChangePct: number | null = null;
    let momChangePct: number | null = null;
    if (complete && basketTotal !== null && basketTotal > 0 && areTrendsReady(priorSnapshots)) {
      const wowSnap = findPriorSnapshotAtLeastDaysAgo(priorSnapshots, currentDate, 6, 10);
      const momSnap = findPriorSnapshotAtLeastDaysAgo(priorSnapshots, currentDate, 25, 35);
      const wowTotal = wowSnap?.tiers[tier]?.shops[store]?.basketTotal;
      const momTotal = momSnap?.tiers[tier]?.shops[store]?.basketTotal;
      if (typeof wowTotal === 'number' && wowTotal > 0) {
        wowChangePct = round2(((basketTotal - wowTotal) / wowTotal) * 100);
      }
      if (typeof momTotal === 'number' && momTotal > 0) {
        momChangePct = round2(((basketTotal - momTotal) / momTotal) * 100);
      }
    }

    shops[store] = {
      store,
      label: shopLabels[store] || store,
      coveredCount,
      totalItems,
      missingItemIds,
      complete,
      basketTotal,
      cheapestItem,
      dearestItem,
      statusText: complete
        ? `R${basketTotal!.toFixed(2)}`
        : `incomplete (${coveredCount} of ${totalItems})`,
      items: entries,
      wowChangePct,
      momChangePct,
      ...(store === 'spar' ? {sparNotice: BASKET_INDEX_SPAR_NOTICE} : {}),
    };
  }

  const completeShops = Object.values(shops)
    .filter((s): s is BasketShopTierResult & {basketTotal: number} => s.complete && s.basketTotal !== null)
    .sort((a, b) => a.basketTotal - b.basketTotal);

  const cheapestCompleteShop = completeShops[0]
    ? {store: completeShops[0].store, label: completeShops[0].label, total: completeShops[0].basketTotal}
    : null;
  const dearestCompleteShop =
    completeShops.length >= 2
      ? {
          store: completeShops[completeShops.length - 1].store,
          label: completeShops[completeShops.length - 1].label,
          total: completeShops[completeShops.length - 1].basketTotal,
        }
      : null;

  const gapRand =
    cheapestCompleteShop && dearestCompleteShop
      ? round2(dearestCompleteShop.total - cheapestCompleteShop.total)
      : null;

  return {
    snapshot: {
      tier,
      shops,
      cheapestCompleteShop,
      dearestCompleteShop,
      gapRand,
    },
    errors,
  };
}

function parseIsoDayMs(isoDate: string): number {
  const m = String(isoDate || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return NaN;
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

export function computeWeeksSpan(snapshots: Array<{date: string}>): number {
  if (snapshots.length === 0) return 0;
  const times = snapshots.map((s) => parseIsoDayMs(s.date)).filter(Number.isFinite);
  if (times.length === 0) return 0;
  if (times.length < 4) return times.length;
  const minT = Math.min(...times);
  const maxT = Math.max(...times);
  const daySpan = Math.floor((maxT - minT) / 86_400_000);
  // Require at least 4 distinct snapshots spanning at least 21 days (4 weekly points)
  return Math.min(times.length, Math.floor(daySpan / 7) + 1);
}

export function areTrendsReady(snapshots: Array<{date: string}>): boolean {
  if (snapshots.length < BASKET_INDEX_MIN_WEEKS_FOR_TRENDS) return false;
  const times = snapshots.map((s) => parseIsoDayMs(s.date)).filter(Number.isFinite);
  if (times.length < BASKET_INDEX_MIN_WEEKS_FOR_TRENDS) return false;
  const spanDays = (Math.max(...times) - Math.min(...times)) / 86_400_000;
  return spanDays >= 21;
}

function findPriorSnapshotAtLeastDaysAgo(
  snapshots: BasketIndexSnapshot[],
  currentDate: string,
  minDays: number,
  maxDays: number
): BasketIndexSnapshot | null {
  const currMs = parseIsoDayMs(currentDate);
  if (!Number.isFinite(currMs)) return null;
  let best: BasketIndexSnapshot | null = null;
  let bestDiff = Infinity;
  const target = (minDays + maxDays) / 2;
  for (const s of snapshots) {
    const ms = parseIsoDayMs(s.date);
    if (!Number.isFinite(ms)) continue;
    const daysAgo = (currMs - ms) / 86_400_000;
    if (daysAgo >= minDays && daysAgo <= maxDays) {
      const dist = Math.abs(daysAgo - target);
      if (dist < bestDiff) {
        bestDiff = dist;
        best = s;
      }
    }
  }
  return best;
}

/**
 * Idempotently appends (or replaces same-date) snapshot in chronological order.
 */
export function appendSnapshotIdempotent(
  existing: BasketIndexSnapshot[],
  nextSnapshot: BasketIndexSnapshot
): BasketIndexSnapshot[] {
  const filtered = (existing || []).filter((s) => s.date !== nextSnapshot.date);
  filtered.push(nextSnapshot);
  filtered.sort((a, b) => a.date.localeCompare(b.date));
  return filtered;
}

function escapeCsvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildBasketIndexCsv(
  snapshot: BasketIndexSnapshot,
  tier: BasketIndexTier
): string {
  const tierData = snapshot.tiers[tier];
  const header = [
    'date',
    'tier',
    'item_id',
    'item_label',
    'spec',
    ...BASKET_INDEX_SHOPS.map((s) => `${s}_price_zar`),
  ];
  const rows: string[] = [header.map(escapeCsvCell).join(',')];

  const firstShop = tierData.shops[BASKET_INDEX_SHOPS[0]];
  const itemSpecs = firstShop?.items || [];

  for (let i = 0; i < itemSpecs.length; i++) {
    const baseItem = itemSpecs[i];
    const row: Array<string | number | null> = [
      snapshot.date,
      tier,
      baseItem.itemId,
      baseItem.label,
      baseItem.specText,
      ...BASKET_INDEX_SHOPS.map((store) => {
        const entry = tierData.shops[store]?.items[i];
        return entry && !entry.missing && entry.effectivePrice !== null
          ? entry.effectivePrice.toFixed(2)
          : '';
      }),
    ];
    rows.push(row.map(escapeCsvCell).join(','));
  }

  // Summary total row (blank when incomplete — never fabricate totals)
  rows.push(
    [
      snapshot.date,
      tier,
      'TOTAL',
      'Basket Total (100% coverage only)',
      `${snapshot.totalItems} items`,
      ...BASKET_INDEX_SHOPS.map((store) => {
        const s = tierData.shops[store];
        return s?.complete && s.basketTotal !== null ? s.basketTotal.toFixed(2) : '';
      }),
    ]
      .map(escapeCsvCell)
      .join(',')
  );

  // Coverage row
  rows.push(
    [
      snapshot.date,
      tier,
      'COVERAGE',
      'Items Covered',
      `${snapshot.totalItems} items`,
      ...BASKET_INDEX_SHOPS.map((store) => {
        const s = tierData.shops[store];
        return s ? `${s.coveredCount}/${s.totalItems}` : `0/${snapshot.totalItems}`;
      }),
    ]
      .map(escapeCsvCell)
      .join(',')
  );

  return rows.join('\n');
}

export function buildBasketIndexShareText(
  snapshot: BasketIndexSnapshot,
  tier: BasketIndexTier,
  siteUrl = 'https://www.grocerybuddyza.co.za'
): string {
  const tierData = snapshot.tiers[tier];
  const tierLabel = tier === 'storeBrand' ? 'store-brand' : 'branded';
  const cleanSite = siteUrl.replace(/\/+$/, '');
  const footer = buildShareFooterLine('list');
  if (tierData.cheapestCompleteShop && tierData.dearestCompleteShop) {
    return `Cheapest ${tierLabel} basket this week: ${tierData.cheapestCompleteShop.label} R${tierData.cheapestCompleteShop.total.toFixed(2)} vs ${tierData.dearestCompleteShop.label} R${tierData.dearestCompleteShop.total.toFixed(2)} (${snapshot.date})\nTracked basket (not an official inflation measure): ${cleanSite}/index/\n${footer}`;
  }
  if (tierData.cheapestCompleteShop) {
    return `Grocery Buddy ${tierLabel} Basket Index (${snapshot.date}): ${tierData.cheapestCompleteShop.label} R${tierData.cheapestCompleteShop.total.toFixed(2)}\n${cleanSite}/index/\n${footer}`;
  }
  return `Grocery Buddy Basket Index (${snapshot.date}): building 100%-verified coverage across SA shops.\n${cleanSite}/index/\n${footer}`;
}

/**
 * Re-evaluates a static Basket Index snapshot on the shopper's device at viewing time
 * using the shared South African date rule. Expired entries are marked as ended/missing
 * and excluded from totals, coverage counts, and cheapest/dearest comparisons.
 */
export function filterExpiredBasketIndexSnapshot(
  snapshot: BasketIndexSnapshot,
  todayIso: string,
  shopValidUntil?: Partial<Record<ShopKey, string>>
): BasketIndexSnapshot {
  const cleanToday = /^\d{4}-\d{2}-\d{2}$/.test(todayIso.trim()) ? todayIso.trim() : '';
  if (!cleanToday) return snapshot;

  const filterTier = (tier: BasketIndexTier): BasketTierSnapshot => {
    const srcTier = snapshot.tiers[tier];
    const shops = {} as Record<ShopKey, BasketShopTierResult>;

    for (const store of BASKET_INDEX_SHOPS) {
      const srcShop = srcTier.shops[store];
      if (!srcShop) continue;

      const missingItemIds: string[] = [];
      let runningTotal = 0;
      let cheapestItem: {itemId: string; label: string; price: number} | null = null;
      let dearestItem: {itemId: string; label: string; price: number} | null = null;
      const fallbackUntil = shopValidUntil?.[store]?.trim() || '';

      const items: BasketItemPriceEntry[] = srcShop.items.map((entry) => {
        if (entry.missing || entry.effectivePrice === null) {
          missingItemIds.push(entry.itemId);
          return entry;
        }
        const effectiveUntil = (entry.validUntil && entry.validUntil.trim()) || fallbackUntil;
        const isExpired = Boolean(effectiveUntil && effectiveUntil < cleanToday);
        if (isExpired) {
          missingItemIds.push(entry.itemId);
          return {
            ...entry,
            price: null,
            cardPrice: null,
            effectivePrice: null,
            missing: true,
            expired: true,
          };
        }
        runningTotal = round2(runningTotal + entry.effectivePrice);
        if (!cheapestItem || entry.effectivePrice < cheapestItem.price) {
          cheapestItem = {
            itemId: entry.itemId,
            label: entry.label,
            price: entry.effectivePrice,
          };
        }
        if (!dearestItem || entry.effectivePrice > dearestItem.price) {
          dearestItem = {
            itemId: entry.itemId,
            label: entry.label,
            price: entry.effectivePrice,
          };
        }
        return entry;
      });

      const totalItems = srcShop.totalItems;
      const coveredCount = totalItems - missingItemIds.length;
      const complete = totalItems > 0 && coveredCount === totalItems;
      const basketTotal = complete ? round2(runningTotal) : null;
      const unchangedComplete = complete && srcShop.complete;

      shops[store] = {
        ...srcShop,
        coveredCount,
        missingItemIds,
        complete,
        basketTotal,
        cheapestItem,
        dearestItem,
        statusText: complete
          ? `R${basketTotal!.toFixed(2)}`
          : coveredCount === 0
            ? 'New specials coming'
            : `incomplete (${coveredCount} of ${totalItems})`,
        items,
        wowChangePct: unchangedComplete ? srcShop.wowChangePct : null,
        momChangePct: unchangedComplete ? srcShop.momChangePct : null,
      };
    }

    const completeShops = Object.values(shops)
      .filter(
        (s): s is BasketShopTierResult & {basketTotal: number} =>
          s.complete && s.basketTotal !== null
      )
      .sort((a, b) => a.basketTotal - b.basketTotal);

    const cheapestCompleteShop = completeShops[0]
      ? {
          store: completeShops[0].store,
          label: completeShops[0].label,
          total: completeShops[0].basketTotal,
        }
      : null;
    const dearestCompleteShop =
      completeShops.length >= 2
        ? {
            store: completeShops[completeShops.length - 1].store,
            label: completeShops[completeShops.length - 1].label,
            total: completeShops[completeShops.length - 1].basketTotal,
          }
        : null;
    const gapRand =
      cheapestCompleteShop && dearestCompleteShop
        ? round2(dearestCompleteShop.total - cheapestCompleteShop.total)
        : null;

    return {
      tier,
      shops,
      cheapestCompleteShop,
      dearestCompleteShop,
      gapRand,
    };
  };

  return {
    ...snapshot,
    tiers: {
      branded: filterTier('branded'),
      storeBrand: filterTier('storeBrand'),
    },
  };
}
