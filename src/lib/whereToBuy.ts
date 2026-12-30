import {SHOPS} from '../data/categories';
import type {
  CatalogueMeta,
  IndexedProduct,
  ListNeed,
  LoyaltyCardKey,
  ShopComparisonRow,
  ShopKey,
} from '../types/grocery';
import {formatShortDate, formatZar} from './format';
import {computeProductCostForQty, getSingleUnitPrice} from './matcher';

export type TravelMode = 'car' | 'taxi' | 'walking';
export type WhereToBuyTab = 'best_value' | 'cheapest' | 'nearest';

export interface TravelPreferences {
  mode: TravelMode;
  costPerKm: number;
  taxiTripCost: number;
}

export interface StoreBranchResult {
  store: ShopKey;
  storeLabel: string;
  color: string;
  placeId: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
  distanceKm: number | null;
  googleMapsUri: string;
  businessStatus?: string;
  openingHoursRaw?: string;
  todayHoursLabel?: string;
  isOpenNow?: boolean | null;
  statusLabel?: string;
  phone?: string;
}

export interface WhereToBuyRow {
  store: ShopKey;
  label: string;
  branch: StoreBranchResult | null;
  distanceKm: number | null;
  basketTotal: number;
  directTotal: number;
  matchedCount: number;
  totalNeeds: number;
  missingItems: string[];
  missingCount: number;
  unmatchedCount: number;
  substituteCount: number;
  extraTravelCost: number;
  storeSavingVsNearest: number;
  netSaving: number;
  worthTheTrip: boolean;
  summarySentence: string;
  openStatus: {
    badge: string;
    detail: string;
    isOpen: boolean | null;
  };
  googleMapsUrl: string;
  wazeUrl: string;
  telUrl: string | null;
  phoneSearchUrl: string;
}

export interface SplitShopSuggestion {
  primaryStore: ShopKey;
  primaryLabel: string;
  secondaryStore: ShopKey;
  secondaryLabel: string;
  primaryBranch: StoreBranchResult;
  secondaryBranch: StoreBranchResult;
  primaryItems: Array<{need: string; qty: number; productName: string; cost: number}>;
  secondaryItems: Array<{need: string; qty: number; productName: string; cost: number}>;
  splitGoodsTotal: number;
  bestSingleStore: ShopKey;
  bestSingleLabel: string;
  bestSingleGoodsTotal: number;
  goodsSaving: number;
  extraDistanceKm: number;
  extraTravelCost: number;
  netSaving: number;
  summarySentence: string;
}

export interface WhereToBuyResult {
  rows: WhereToBuyRow[];
  nearestBaselineStore: ShopKey | null;
  nearestBaselineLabel: string | null;
  nearestKm: number | null;
  nearestStoreTotal: number | null;
  splitSuggestion: SplitShopSuggestion | null;
}

export const DEFAULT_TRAVEL_PREFS: TravelPreferences = {
  mode: 'car',
  costPerKm: 4.0,
  taxiTripCost: 25.0,
};

export const TRAVEL_PREFS_STORAGE_KEY = 'gb_za_travel_prefs_v1';
export const AREA_BRANCH_CACHE_STORAGE_KEY = 'gb_za_area_branches_cache_v1';
export const LAST_BRANCHES_STORAGE_KEY = 'gb_za_last_branches_v1';
const AREA_BRANCH_CACHE_TTL_MS = 1000 * 60 * 60 * 6;
const MAX_AREA_CACHE_ENTRIES = 12;

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function sanitizeTravelPreferences(
  raw: Partial<TravelPreferences> | null | undefined
): TravelPreferences {
  const mode: TravelMode =
    raw?.mode === 'taxi' || raw?.mode === 'walking' || raw?.mode === 'car'
      ? raw.mode
      : DEFAULT_TRAVEL_PREFS.mode;
  const parsedKm = Number(raw?.costPerKm);
  const costPerKm =
    Number.isFinite(parsedKm) && parsedKm >= 0 && parsedKm <= 100
      ? round2(parsedKm)
      : DEFAULT_TRAVEL_PREFS.costPerKm;
  const parsedTaxi = Number(raw?.taxiTripCost);
  const taxiTripCost =
    Number.isFinite(parsedTaxi) && parsedTaxi >= 0 && parsedTaxi <= 1000
      ? round2(parsedTaxi)
      : DEFAULT_TRAVEL_PREFS.taxiTripCost;
  return {mode, costPerKm, taxiTripCost};
}

export function readTravelPreferences(): TravelPreferences {
  try {
    const raw = window.localStorage.getItem(TRAVEL_PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_TRAVEL_PREFS;
    return sanitizeTravelPreferences(JSON.parse(raw) as Partial<TravelPreferences>);
  } catch {
    return DEFAULT_TRAVEL_PREFS;
  }
}

export function writeTravelPreferences(prefs: TravelPreferences): TravelPreferences {
  const clean = sanitizeTravelPreferences(prefs);
  try {
    window.localStorage.setItem(TRAVEL_PREFS_STORAGE_KEY, JSON.stringify(clean));
  } catch {
    // ignore storage quota errors
  }
  return clean;
}

/**
 * Privacy-preserving cache key rounded to 2 decimal places (~1.1 km grid cell),
 * or normalized area query string. Never persists exact user coordinates.
 */
export function buildTwoDecimalAreaCacheKey(params: {
  coords?: {lat: number; lng: number} | null;
  area?: string;
  stores: ShopKey[];
}): string {
  const sortedStores = [...new Set(params.stores)].sort().join(',');
  if (
    params.coords &&
    Number.isFinite(params.coords.lat) &&
    Number.isFinite(params.coords.lng)
  ) {
    return `grid:${params.coords.lat.toFixed(2)},${params.coords.lng.toFixed(2)}|${sortedStores}`;
  }
  const cleanArea = (params.area || '').trim().toLowerCase().replace(/\s+/g, ' ');
  return `area:${cleanArea}|${sortedStores}`;
}

interface AreaCacheEntry {
  areaLabel: string;
  branches: StoreBranchResult[];
  failedStores: ShopKey[];
  savedAt: number;
}

export function readAreaCachedBranches(key: string): AreaCacheEntry | null {
  if (!key || key.startsWith('area:|')) return null;
  try {
    const raw = window.localStorage.getItem(AREA_BRANCH_CACHE_STORAGE_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, AreaCacheEntry>;
    const entry = map?.[key];
    if (!entry || !Array.isArray(entry.branches) || entry.branches.length === 0) return null;
    if (Date.now() - (entry.savedAt || 0) > AREA_BRANCH_CACHE_TTL_MS) return null;
    return entry;
  } catch {
    return null;
  }
}

export function writeAreaCachedBranches(
  key: string,
  areaLabel: string,
  branches: StoreBranchResult[],
  failedStores: ShopKey[] = []
): void {
  if (!key || branches.length === 0) return;
  try {
    const raw = window.localStorage.getItem(AREA_BRANCH_CACHE_STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as Record<string, AreaCacheEntry>) : {};
    const next: Record<string, AreaCacheEntry> = parsed && typeof parsed === 'object' ? {...parsed} : {};
    next[key] = {
      areaLabel,
      branches,
      failedStores,
      savedAt: Date.now(),
    };
    const entries = Object.entries(next).sort((a, b) => (b[1]?.savedAt || 0) - (a[1]?.savedAt || 0));
    const trimmed = Object.fromEntries(entries.slice(0, MAX_AREA_CACHE_ENTRIES));
    window.localStorage.setItem(AREA_BRANCH_CACHE_STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    // ignore storage quota errors
  }
}

export function haversineDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function pickNearestBranchPerChain(
  branches: StoreBranchResult[]
): Map<ShopKey, StoreBranchResult> {
  const byStore = new Map<ShopKey, StoreBranchResult>();
  for (const branch of branches) {
    const existing = byStore.get(branch.store);
    if (!existing) {
      byStore.set(branch.store, branch);
      continue;
    }
    const curKm = branch.distanceKm ?? Number.POSITIVE_INFINITY;
    const prevKm = existing.distanceKm ?? Number.POSITIVE_INFINITY;
    if (curKm < prevKm) {
      byStore.set(branch.store, branch);
    }
  }
  return byStore;
}

export function computeExtraTravelCost(params: {
  branchKm: number | null;
  nearestKm: number | null;
  mode: TravelMode;
  costPerKm: number;
  taxiTripCost: number;
}): number {
  const {branchKm, nearestKm, mode, costPerKm, taxiTripCost} = params;
  if (mode === 'walking') return 0;
  if (
    branchKm === null ||
    nearestKm === null ||
    !Number.isFinite(branchKm) ||
    !Number.isFinite(nearestKm)
  ) {
    return 0;
  }
  const extraOneWayKm = Math.max(0, branchKm - nearestKm);
  if (mode === 'taxi') {
    return extraOneWayKm > 0.05 ? round2(Math.max(0, taxiTripCost)) : 0;
  }
  return round2(extraOneWayKm * 2 * Math.max(0, costPerKm));
}

export function formatBranchOpenStatus(branch: StoreBranchResult | null): {
  badge: string;
  detail: string;
  isOpen: boolean | null;
} {
  if (!branch) {
    return {
      badge: 'Location needed',
      detail: 'Tap Find near me or enter a suburb to see hours',
      isOpen: null,
    };
  }
  if (branch.isOpenNow === true) {
    return {
      badge: 'Open',
      detail: branch.statusLabel || branch.todayHoursLabel || 'Open now',
      isOpen: true,
    };
  }
  if (branch.isOpenNow === false) {
    return {
      badge: 'Closed',
      detail: branch.statusLabel || branch.todayHoursLabel || 'Closed now',
      isOpen: false,
    };
  }
  return {
    badge: 'Hours',
    detail: branch.statusLabel || branch.todayHoursLabel || 'Hours not listed in map data',
    isOpen: null,
  };
}

export function buildWazeDirectionsUrl(branch: StoreBranchResult | null, chainLabel: string): string {
  if (branch && Number.isFinite(branch.lat) && Number.isFinite(branch.lng)) {
    return `https://waze.com/ul?ll=${branch.lat},${branch.lng}&navigate=yes`;
  }
  return `https://waze.com/ul?q=${encodeURIComponent(`${chainLabel} South Africa`)}&navigate=yes`;
}

export function buildGoogleMapsDirectionsUrl(
  branch: StoreBranchResult | null,
  chainLabel: string
): string {
  if (branch?.googleMapsUri) return branch.googleMapsUri;
  if (branch && Number.isFinite(branch.lat) && Number.isFinite(branch.lng)) {
    return `https://www.google.com/maps/dir/?api=1&destination=${branch.lat},${branch.lng}`;
  }
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    `${chainLabel} South Africa`
  )}`;
}

export function buildTelHref(phone?: string): string | null {
  if (!phone) return null;
  const cleaned = phone.trim().replace(/[^+\d]/g, '');
  if (cleaned.length < 7) return null;
  return `tel:${cleaned}`;
}

export function buildBranchPhoneSearchUrl(
  branch: StoreBranchResult | null,
  chainLabel: string
): string {
  const q = branch
    ? `${branch.name} ${branch.address} phone number`
    : `${chainLabel} South Africa store phone number`;
  return `https://www.google.com/search?q=${encodeURIComponent(q)}`;
}

function formatPlainSummarySentence(params: {
  storeLabel: string;
  nearestLabel: string | null;
  isNearestBaseline: boolean;
  missingCount: number;
  unmatchedCount: number;
  missingItems: string[];
  matchedCount: number;
  totalNeeds: number;
  storeSavingVsNearest: number;
  extraTravelCost: number;
  netSaving: number;
  hasDistances: boolean;
  mode: TravelMode;
  branchKm: number | null;
  nearestKm: number | null;
}): {sentence: string; worthTheTrip: boolean} {
  const {
    nearestLabel,
    isNearestBaseline,
    missingCount,
    unmatchedCount,
    missingItems,
    matchedCount,
    totalNeeds,
    storeSavingVsNearest,
    extraTravelCost,
    netSaving,
    hasDistances,
    mode,
    branchKm,
    nearestKm,
  } = params;

  if (unmatchedCount > 0) {
    const preview = missingItems.slice(0, 2).join(', ');
    const more = missingItems.length > 2 ? ` +${missingItems.length - 2} more` : '';
    return {
      sentence: `Missing ${missingCount} ${missingCount === 1 ? 'item' : 'items'} (${preview}${more}) — covers ${matchedCount} of ${totalNeeds} items.`,
      worthTheTrip: false,
    };
  }

  if (!hasDistances || branchKm === null || nearestKm === null) {
    return {
      sentence:
        missingCount > 0
          ? `Covers ${totalNeeds} items using ${missingCount} substitute${missingCount === 1 ? '' : 's'} — locate branches to factor travel.`
          : 'Tap Find near me or enter your suburb to factor travel cost.',
      worthTheTrip: true,
    };
  }

  if (isNearestBaseline) {
    return {
      sentence:
        missingCount > 0
          ? `Closest branch (${branchKm.toFixed(1)} km), using ${missingCount} substitute${missingCount === 1 ? '' : 's'}.`
          : `Closest branch (${branchKm.toFixed(1)} km) — baseline for travel comparison.`,
      worthTheTrip: true,
    };
  }

  const extraKmEachWay = Math.max(0, round2(branchKm - nearestKm));

  if (storeSavingVsNearest > 0 && netSaving > 0) {
    if (mode === 'walking') {
      return {
        sentence: `Save ${formatZar(netSaving)} with R0.00 fare (+${extraKmEachWay.toFixed(1)} km walk each way).`,
        worthTheTrip: true,
      };
    }
    if (extraTravelCost <= 0.01) {
      return {
        sentence: `Save ${formatZar(netSaving)} with R0.00 extra travel.`,
        worthTheTrip: true,
      };
    }
    return {
      sentence: `Save ${formatZar(netSaving)} after ${formatZar(extraTravelCost)} extra travel`,
      worthTheTrip: true,
    };
  }

  if (storeSavingVsNearest > 0 && extraTravelCost > storeSavingVsNearest) {
    const verb = mode === 'taxi' ? 'extra by taxi' : 'more to drive';
    return {
      sentence: `Saves ${formatZar(storeSavingVsNearest)} but costs ${formatZar(extraTravelCost)} ${verb}. Not worth the trip.`,
      worthTheTrip: false,
    };
  }

  if (storeSavingVsNearest === 0 && extraTravelCost <= 0.01) {
    return {
      sentence: `Same basket total as ${nearestLabel || 'nearest store'} at the same distance.`,
      worthTheTrip: true,
    };
  }

  const extraBasketCost = Math.max(0, round2(-storeSavingVsNearest));
  if (extraTravelCost > 0) {
    return {
      sentence: `Costs ${formatZar(extraBasketCost)} more in store plus ${formatZar(extraTravelCost)} extra travel vs ${nearestLabel || 'nearest store'}.`,
      worthTheTrip: false,
    };
  }
  return {
    sentence: `Costs ${formatZar(extraBasketCost)} more in store than ${nearestLabel || 'nearest store'}.`,
    worthTheTrip: false,
  };
}

export function buildWhereToBuyRankings(params: {
  comparisonRows: ShopComparisonRow[];
  branches: StoreBranchResult[];
  travelPrefs: TravelPreferences;
  needs?: ListNeed[];
  byId?: Map<string, IndexedProduct>;
  ownedCards?: LoyaltyCardKey[];
}): WhereToBuyResult {
  const {
    comparisonRows,
    branches,
    travelPrefs,
    needs = [],
    byId,
    ownedCards = [],
  } = params;
  const onlineOnlyKeys = new Set(
    SHOPS.filter((s) => s.onlineOnly).map((s) => s.key)
  );
  const activeRows = comparisonRows.filter(
    (r) => r.totalNeeds > 0 && r.matchedCount > 0 && !onlineOnlyKeys.has(r.store)
  );
  if (activeRows.length === 0) {
    return {
      rows: [],
      nearestBaselineStore: null,
      nearestBaselineLabel: null,
      nearestKm: null,
      nearestStoreTotal: null,
      splitSuggestion: null,
    };
  }

  const branchByStore = pickNearestBranchPerChain(branches);

  const enrichedBase = activeRows.map((row) => {
    const branch = branchByStore.get(row.store) || null;
    const unmatchedCount = Math.max(0, row.missing.length - row.substitutes.length);
    const basketTotal = round2(
      row.missing.length === 0 ? row.total : row.totalWithSubstitutes
    );
    return {
      row,
      branch,
      distanceKm: branch?.distanceKm ?? null,
      unmatchedCount,
      basketTotal,
    };
  });

  // Baseline for travel comparison: nearest branch among stores with best item coverage.
  const minUnmatched = Math.min(...enrichedBase.map((e) => e.unmatchedCount));
  const withValidDist = enrichedBase.filter(
    (e) => e.distanceKm !== null && e.unmatchedCount === minUnmatched
  );
  const distCandidates =
    withValidDist.length > 0
      ? withValidDist
      : enrichedBase.filter((e) => e.distanceKm !== null);

  distCandidates.sort(
    (a, b) =>
      (a.distanceKm ?? Number.POSITIVE_INFINITY) -
        (b.distanceKm ?? Number.POSITIVE_INFINITY) ||
      a.basketTotal - b.basketTotal
  );

  const baseline = distCandidates[0] || null;
  const nearestKm = baseline?.distanceKm ?? null;
  const nearestStoreTotal = baseline ? baseline.basketTotal : null;
  const nearestBaselineStore = baseline?.row.store ?? null;
  const nearestBaselineLabel = baseline?.row.label ?? null;

  const rows: WhereToBuyRow[] = enrichedBase.map((entry) => {
    const {row, branch, distanceKm, unmatchedCount, basketTotal} = entry;
    const isNearestBaseline = Boolean(
      nearestBaselineStore && row.store === nearestBaselineStore
    );

    const extraTravelCost =
      nearestKm !== null && distanceKm !== null
        ? computeExtraTravelCost({
            branchKm: distanceKm,
            nearestKm,
            mode: travelPrefs.mode,
            costPerKm: travelPrefs.costPerKm,
            taxiTripCost: travelPrefs.taxiTripCost,
          })
        : 0;

    const storeSavingVsNearest =
      nearestStoreTotal !== null && unmatchedCount === 0
        ? round2(nearestStoreTotal - basketTotal)
        : nearestStoreTotal !== null && unmatchedCount === minUnmatched
          ? round2(nearestStoreTotal - basketTotal)
          : 0;

    const netSaving =
      nearestKm !== null && distanceKm !== null && nearestStoreTotal !== null && unmatchedCount === minUnmatched
        ? round2(storeSavingVsNearest - extraTravelCost)
        : 0;

    const {sentence, worthTheTrip} = formatPlainSummarySentence({
      storeLabel: row.label,
      nearestLabel: nearestBaselineLabel,
      isNearestBaseline,
      missingCount: row.missing.length,
      unmatchedCount,
      missingItems: row.missing,
      matchedCount: row.matchedCount,
      totalNeeds: row.totalNeeds,
      storeSavingVsNearest,
      extraTravelCost,
      netSaving,
      hasDistances: nearestKm !== null && distanceKm !== null,
      mode: travelPrefs.mode,
      branchKm: distanceKm,
      nearestKm,
    });

    return {
      store: row.store,
      label: row.label,
      branch,
      distanceKm,
      basketTotal,
      directTotal: round2(row.total),
      matchedCount: row.matchedCount,
      totalNeeds: row.totalNeeds,
      missingItems: row.missing,
      missingCount: row.missing.length,
      unmatchedCount,
      substituteCount: row.substitutes.length,
      extraTravelCost,
      storeSavingVsNearest,
      netSaving,
      worthTheTrip,
      summarySentence: sentence,
      openStatus: formatBranchOpenStatus(branch),
      googleMapsUrl: buildGoogleMapsDirectionsUrl(branch, row.label),
      wazeUrl: buildWazeDirectionsUrl(branch, row.label),
      telUrl: buildTelHref(branch?.phone),
      phoneSearchUrl: buildBranchPhoneSearchUrl(branch, row.label),
    };
  });

  const splitSuggestion =
    needs.length >= 2 && byId
      ? computeTwoStoreSplitSuggestion({
          rows,
          needs,
          byId,
          ownedCards,
          travelPrefs,
          nearestKm,
        })
      : null;

  return {
    rows,
    nearestBaselineStore,
    nearestBaselineLabel,
    nearestKm,
    nearestStoreTotal,
    splitSuggestion,
  };
}

export function sortWhereToBuyRows(
  rows: WhereToBuyRow[],
  tab: WhereToBuyTab
): WhereToBuyRow[] {
  const copy = [...rows];
  if (tab === 'nearest') {
    return copy.sort((a, b) => {
      const aDist = a.distanceKm ?? Number.POSITIVE_INFINITY;
      const bDist = b.distanceKm ?? Number.POSITIVE_INFINITY;
      if (aDist !== bDist) return aDist - bDist;
      return a.unmatchedCount - b.unmatchedCount || a.basketTotal - b.basketTotal;
    });
  }
  if (tab === 'cheapest') {
    return copy.sort((a, b) => {
      if (a.unmatchedCount !== b.unmatchedCount) {
        return a.unmatchedCount - b.unmatchedCount;
      }
      if (a.basketTotal !== b.basketTotal) {
        return a.basketTotal - b.basketTotal;
      }
      return (
        (a.distanceKm ?? Number.POSITIVE_INFINITY) -
        (b.distanceKm ?? Number.POSITIVE_INFINITY)
      );
    });
  }
  // 'best_value' (default): full coverage first, then highest netSaving, then lowest total + extraTravel
  return copy.sort((a, b) => {
    if (a.unmatchedCount !== b.unmatchedCount) {
      return a.unmatchedCount - b.unmatchedCount;
    }
    if (b.netSaving !== a.netSaving) {
      return b.netSaving - a.netSaving;
    }
    const aNetTotal = a.basketTotal + a.extraTravelCost;
    const bNetTotal = b.basketTotal + b.extraTravelCost;
    if (aNetTotal !== bNetTotal) return aNetTotal - bNetTotal;
    return (
      (a.distanceKm ?? Number.POSITIVE_INFINITY) -
      (b.distanceKm ?? Number.POSITIVE_INFINITY)
    );
  });
}

export function computeTwoStoreSplitSuggestion(params: {
  rows: WhereToBuyRow[];
  needs: ListNeed[];
  byId: Map<string, IndexedProduct>;
  ownedCards: LoyaltyCardKey[];
  travelPrefs: TravelPreferences;
  nearestKm: number | null;
}): SplitShopSuggestion | null {
  const {rows, needs, byId, ownedCards, travelPrefs, nearestKm} = params;
  if (needs.length < 2) return null;

  const branchRows = rows.filter(
    (r) =>
      r.branch !== null &&
      r.distanceKm !== null &&
      Number.isFinite(r.branch.lat) &&
      Number.isFinite(r.branch.lng)
  );
  if (branchRows.length < 2) return null;

  const bestSingleCandidates = sortWhereToBuyRows(rows, 'best_value').filter(
    (r) => r.branch !== null && r.distanceKm !== null
  );
  const bestSingle = bestSingleCandidates[0];
  if (!bestSingle || bestSingle.distanceKm === null) return null;

  const maxCoveredSingle = bestSingle.totalNeeds - bestSingle.unmatchedCount;
  const bestSingleNetTotal = round2(bestSingle.basketTotal + bestSingle.extraTravelCost);

  let winner: SplitShopSuggestion | null = null;

  for (let i = 0; i < branchRows.length; i++) {
    for (let j = i + 1; j < branchRows.length; j++) {
      const a = branchRows[i];
      const b = branchRows[j];
      const branchA = a.branch!;
      const branchB = b.branch!;
      if (a.distanceKm === null || b.distanceKm === null) continue;

      const itemsA: SplitShopSuggestion['primaryItems'] = [];
      const itemsB: SplitShopSuggestion['secondaryItems'] = [];
      let splitGoodsTotal = 0;
      let coveredCount = 0;

      for (const need of needs) {
        const qty = need.qty || 1;
        const idA = need.picks[a.store];
        const idB = need.picks[b.store];
        const prodA = idA ? byId.get(idA) : undefined;
        const prodB = idB ? byId.get(idB) : undefined;
        if (!prodA && !prodB) continue;

        coveredCount++;
        const costA = prodA
          ? computeProductCostForQty(prodA, qty, ownedCards).cost
          : Number.POSITIVE_INFINITY;
        const costB = prodB
          ? computeProductCostForQty(prodB, qty, ownedCards).cost
          : Number.POSITIVE_INFINITY;

        if (costA <= costB && prodA) {
          splitGoodsTotal += costA;
          itemsA.push({
            need: need.need,
            qty,
            productName: prodA.name,
            cost: round2(costA),
          });
        } else if (prodB) {
          splitGoodsTotal += costB;
          itemsB.push({
            need: need.need,
            qty,
            productName: prodB.name,
            cost: round2(costB),
          });
        }
      }

      if (coveredCount < maxCoveredSingle) continue;
      if (itemsA.length === 0 || itemsB.length === 0) continue;

      splitGoodsTotal = round2(splitGoodsTotal);
      const goodsSaving = round2(bestSingle.basketTotal - splitGoodsTotal);
      if (goodsSaving <= 0.01) continue;

      const hopKm = round2(
        haversineDistanceKm(branchA.lat, branchA.lng, branchB.lat, branchB.lng)
      );
      const splitRoundTripKm = round2(a.distanceKm + hopKm + b.distanceKm);
      const baselineRoundTripKm =
        nearestKm !== null ? round2(2 * nearestKm) : round2(2 * bestSingle.distanceKm);
      const bestSingleTripKm = round2(2 * bestSingle.distanceKm);

      const extraKmVsBaseline = Math.max(0, round2(splitRoundTripKm - baselineRoundTripKm));
      const extraKmVsBestSingle = Math.max(0, round2(splitRoundTripKm - bestSingleTripKm));

      let splitTravelCostFromBaseline = 0;
      if (travelPrefs.mode === 'car') {
        splitTravelCostFromBaseline = round2(
          extraKmVsBaseline * Math.max(0, travelPrefs.costPerKm)
        );
      } else if (travelPrefs.mode === 'taxi') {
        const separateStop = hopKm > 0.35;
        const awayFromBaseline =
          Math.min(a.distanceKm, b.distanceKm) > (nearestKm ?? 0) + 0.05;
        const tripCount = (awayFromBaseline ? 1 : 0) + (separateStop ? 1 : 0);
        splitTravelCostFromBaseline = round2(tripCount * Math.max(0, travelPrefs.taxiTripCost));
      }

      const incrementalExtraCostVsBestSingle = Math.max(
        0,
        round2(splitTravelCostFromBaseline - bestSingle.extraTravelCost)
      );
      const netSaving = round2(bestSingleNetTotal - (splitGoodsTotal + splitTravelCostFromBaseline));

      if (netSaving <= 0) continue;

      const primaryFirst = itemsA.length >= itemsB.length;
      const primaryRow = primaryFirst ? a : b;
      const secondaryRow = primaryFirst ? b : a;
      const primaryItems = primaryFirst ? itemsA : itemsB;
      const secondaryItems = primaryFirst ? itemsB : itemsA;

      if (!winner || netSaving > winner.netSaving) {
        winner = {
          primaryStore: primaryRow.store,
          primaryLabel: primaryRow.label,
          secondaryStore: secondaryRow.store,
          secondaryLabel: secondaryRow.label,
          primaryBranch: primaryRow.branch!,
          secondaryBranch: secondaryRow.branch!,
          primaryItems,
          secondaryItems,
          splitGoodsTotal,
          bestSingleStore: bestSingle.store,
          bestSingleLabel: bestSingle.label,
          bestSingleGoodsTotal: bestSingle.basketTotal,
          goodsSaving,
          extraDistanceKm: extraKmVsBestSingle,
          extraTravelCost: incrementalExtraCostVsBestSingle,
          netSaving,
          summarySentence:
            incrementalExtraCostVsBestSingle > 0
              ? `Split between ${primaryRow.label} (${primaryItems.length}) and ${secondaryRow.label} (${secondaryItems.length}) to save ${formatZar(netSaving)} after ${formatZar(incrementalExtraCostVsBestSingle)} extra travel.`
              : `Split between ${primaryRow.label} (${primaryItems.length}) and ${secondaryRow.label} (${secondaryItems.length}) to save ${formatZar(netSaving)} with R0.00 extra travel.`,
        };
      }
    }
  }

  return winner;
}

export interface QuickCheapestNearYouInfo {
  store: ShopKey;
  storeLabel: string;
  distanceKm: number;
  price: number;
  branchName: string;
  text: string;
}

export function formatQuickCheapestNearYou(params: {
  result: {
    perStore: Array<{
      store: ShopKey;
      label: string;
      best: IndexedProduct | null;
    }>;
  } | null;
  branches: StoreBranchResult[];
  ownedCards?: LoyaltyCardKey[];
}): QuickCheapestNearYouInfo | null {
  const {result, branches, ownedCards = []} = params;
  if (!result || branches.length === 0) return null;

  const branchByStore = pickNearestBranchPerChain(branches);
  let best: QuickCheapestNearYouInfo | null = null;

  for (const row of result.perStore) {
    if (!row.best) continue;
    const branch = branchByStore.get(row.store);
    if (!branch || branch.distanceKm === null || !Number.isFinite(branch.distanceKm)) {
      continue;
    }
    const price = getSingleUnitPrice(row.best, ownedCards);
    if (
      !best ||
      price < best.price - 0.005 ||
      (Math.abs(price - best.price) <= 0.005 && branch.distanceKm < best.distanceKm)
    ) {
      const distStr = `${branch.distanceKm.toFixed(1)} km`;
      best = {
        store: row.store,
        storeLabel: row.label,
        distanceKm: branch.distanceKm,
        price,
        branchName: branch.name,
        text: `Cheapest near you: ${row.label}, ${distStr}, ${formatZar(price)}`,
      };
    }
  }

  return best;
}

export function formatSpecialsValidityFootnote(meta: CatalogueMeta | null): string {
  if (!meta?.shops) {
    return 'Specials validity dates depend on each chain flyer and branch stock.';
  }
  const dates = SHOPS.map((s) => meta.shops[s.key]?.validUntil)
    .filter((d): d is string => Boolean(d && /^\d{4}-\d{2}-\d{2}$/.test(d)))
    .sort();
  if (dates.length === 0) {
    return 'Specials validity dates depend on each chain flyer and branch stock.';
  }
  const earliest = dates[0];
  const latest = dates[dates.length - 1];
  const range =
    earliest === latest
      ? formatShortDate(earliest)
      : `${formatShortDate(earliest)} to ${formatShortDate(latest)}`;
  return `Specials valid while stocks last (current chain flyers expire ${range}). Chain prices shown; branch stock and local markdowns may differ.`;
}
