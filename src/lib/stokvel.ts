import {SHOPS} from '../data/categories';
import type {
  IndexedProduct,
  ListNeed,
  LoyaltyCardKey,
  ShopKey,
  Stokvel,
  StokvelHamperLine,
  StokvelHamperTemplateKey,
  StokvelLedgerEntry,
  StokvelMember,
} from '../types/grocery';
import {
  DEFAULT_FUEL_PREFERENCES,
  type FuelPreferences,
} from './deliveryRules';
import {formatZar} from './format';
import {
  computeProductCostForQty,
  getEffectiveUnitCost,
  parseSingleQuery,
  scoreCandidatesForQuery,
} from './matcher';
import {computeSplitBasketSaving} from './splitBasketSaving';
import {computeRoundTripFuelCost} from './trueCost';
import {buildShareFooterLine} from './shareLinks';
import {matchesStapleRule} from './stapleRules';

export interface HamperTemplateDef {
  key: Exclude<StokvelHamperTemplateKey, 'custom'>;
  label: string;
  description: string;
  lines: Array<{query: string; qtyPerHamper: number}>;
}

export const HAMPER_TEMPLATES: HamperTemplateDef[] = [
  {
    key: 'festive',
    label: 'Festive hamper',
    description: 'Staples, baking & holiday treats for December sharing.',
    lines: [
      {query: 'rice 2kg', qtyPerHamper: 1},
      {query: 'maize meal 5kg', qtyPerHamper: 1},
      {query: 'cooking oil 2l', qtyPerHamper: 1},
      {query: 'sugar 2.5kg', qtyPerHamper: 1},
      {query: 'cake flour 2.5kg', qtyPerHamper: 1},
      {query: 'long life milk 6x1l', qtyPerHamper: 1},
      {query: 'baked beans 410g', qtyPerHamper: 2},
      {query: 'biscuits', qtyPerHamper: 1},
      {query: 'cold drink 2l', qtyPerHamper: 2},
    ],
  },
  {
    key: 'monthly_staples',
    label: 'Monthly staples',
    description: 'Core pantry essentials that feed a household all month.',
    lines: [
      {query: 'maize meal 5kg', qtyPerHamper: 1},
      {query: 'rice 2kg', qtyPerHamper: 1},
      {query: 'cooking oil 2l', qtyPerHamper: 1},
      {query: 'sugar 2.5kg', qtyPerHamper: 1},
      {query: 'baked beans 410g', qtyPerHamper: 4},
      {query: 'pilchards 400g', qtyPerHamper: 2},
      {query: 'long life milk 6x1l', qtyPerHamper: 1},
      {query: 'washing powder 2kg', qtyPerHamper: 1},
    ],
  },
  {
    key: 'braai',
    label: 'Braai pack',
    description: 'Group braai essentials for weekends and celebrations.',
    lines: [
      {query: 'boerewors', qtyPerHamper: 1},
      {query: 'chicken drumsticks', qtyPerHamper: 1},
      {query: 'chakalaka', qtyPerHamper: 2},
      {query: 'tomato sauce 700ml', qtyPerHamper: 1},
      {query: 'maize meal 2.5kg', qtyPerHamper: 1},
      {query: 'cold drink 2l', qtyPerHamper: 2},
    ],
  },
];

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

/**
 * Strips digits and contact punctuation so only a clean single first name is kept.
 * Stokvel Mode never stores phone numbers, emails, or ID numbers.
 */
export function sanitizeFirstName(raw: string, fallback = 'Member'): string {
  const token = String(raw || '')
    .replace(/[0-9+@#().,:;!?]/g, ' ')
    .trim()
    .split(/\s+/)[0];
  return (token || fallback).slice(0, 32);
}

/**
 * Splits a Rand total across `memberCount` members rounded to 2 decimals,
 * distributing any leftover cents across the first members so the shares sum
 * strictly identically to `total`.
 */
export function allocateExactCentShares(total: number, memberCount: number): number[] {
  const n = Math.max(0, Math.floor(memberCount));
  if (n === 0) return [];
  const totalCents = Math.max(0, Math.round(total * 100));
  const baseCents = Math.floor(totalCents / n);
  const remainder = totalCents - baseCents * n;
  return Array.from({length: n}, (_, idx) =>
    (baseCents + (idx < remainder ? 1 : 0)) / 100
  );
}

export function getEffectiveHamperCount(stokvel: Pick<Stokvel, 'members' | 'sharedBulkBuy'>): number {
  if (stokvel.sharedBulkBuy) return 1;
  return Math.max(1, stokvel.members.length);
}

export function monthKeyFromDate(date: Date = new Date()): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function parseMonthKey(key: string): {year: number; month: number} | null {
  const match = String(key || '').match(/^(\d{4})-(\d{2})$/);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (!Number.isFinite(year) || !Number.isFinite(month) || month < 1 || month > 12) {
    return null;
  }
  return {year, month};
}

export function addMonthsToKey(key: string, delta: number): string {
  const parsed = parseMonthKey(key);
  if (!parsed) return key;
  const totalMonths = parsed.year * 12 + (parsed.month - 1) + delta;
  const nextYear = Math.floor(totalMonths / 12);
  const nextMonth = ((totalMonths % 12) + 12) % 12 + 1;
  return `${nextYear}-${String(nextMonth).padStart(2, '0')}`;
}

export function formatMonthKeyShort(key: string): string {
  const parsed = parseMonthKey(key);
  if (!parsed) return key;
  const names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${names[parsed.month - 1]} ${String(parsed.year).slice(-2)}`;
}

/**
 * Generates inclusive YYYY-MM list from the stokvel start month (createdAt) up to
 * the targetDate month (or current month + 2 if no targetDate is set), capped at 12 months.
 */
export function buildStokvelMonthKeys(
  stokvel: Pick<Stokvel, 'createdAt' | 'targetDate' | 'ledger'>,
  referenceDate: Date = new Date()
): string[] {
  const refKey = monthKeyFromDate(referenceDate);
  const createdKey = monthKeyFromDate(new Date(stokvel.createdAt || referenceDate.getTime()));
  let startKey = createdKey <= refKey ? createdKey : refKey;

  for (const entry of stokvel.ledger || []) {
    if (parseMonthKey(entry.monthKey) && entry.monthKey < startKey) {
      startKey = entry.monthKey;
    }
  }

  let endKey =
    stokvel.targetDate && /^\d{4}-\d{2}-\d{2}$/.test(stokvel.targetDate)
      ? stokvel.targetDate.slice(0, 7)
      : addMonthsToKey(refKey, 2);

  if (endKey < startKey) endKey = startKey;

  const keys: string[] = [];
  let cursor = startKey;
  while (cursor <= endKey && keys.length < 12) {
    keys.push(cursor);
    cursor = addMonthsToKey(cursor, 1);
  }
  return keys;
}

export function getMemberMonthlyAmount(
  member: StokvelMember,
  defaultMonthly: number
): number {
  if (
    typeof member.contributionOverride === 'number' &&
    Number.isFinite(member.contributionOverride) &&
    member.contributionOverride >= 0
  ) {
    return round2(member.contributionOverride);
  }
  return round2(Math.max(0, defaultMonthly));
}

export interface MemberStanding {
  memberId: string;
  firstName: string;
  monthlyAmount: number;
  paidAmount: number;
  expectedToDate: number;
  behindAmount: number;
  paidMonths: number;
  dueMonths: number;
}

export interface StokvelPotProjection {
  monthKeys: string[];
  dueMonthKeys: string[];
  futureMonthKeys: string[];
  paidSoFar: number;
  expectedToDate: number;
  projectedRemaining: number;
  projectedTotalPot: number;
  totalBehind: number;
  membersBehind: MemberStanding[];
  memberStandings: MemberStanding[];
}

export function computeStokvelPotProjection(
  stokvel: Stokvel,
  referenceDate: Date = new Date()
): StokvelPotProjection {
  const monthKeys = buildStokvelMonthKeys(stokvel, referenceDate);
  const currentMonthKey = monthKeyFromDate(referenceDate);
  const dueMonthKeys = monthKeys.filter((mk) => mk <= currentMonthKey);
  const futureMonthKeys = monthKeys.filter((mk) => mk > currentMonthKey);

  const ledger = stokvel.ledger || [];
  const ledgerMap = new Map<string, StokvelLedgerEntry>();
  for (const entry of ledger) {
    ledgerMap.set(`${entry.memberId}|${entry.monthKey}`, entry);
  }

  let paidSoFar = 0;
  let expectedToDate = 0;
  let projectedRemaining = 0;

  const memberStandings: MemberStanding[] = stokvel.members.map((member) => {
    const monthlyAmount = getMemberMonthlyAmount(member, stokvel.monthlyContribution);
    let memberPaid = 0;
    let memberExpectedDue = 0;
    let paidMonths = 0;

    for (const mk of monthKeys) {
      const entry = ledgerMap.get(`${member.id}|${mk}`);
      const isPaid = Boolean(entry?.paidOn);
      const cellAmount =
        entry && Number.isFinite(entry.amount) && entry.amount >= 0
          ? round2(entry.amount)
          : monthlyAmount;

      if (isPaid) {
        memberPaid += cellAmount;
        paidMonths += 1;
      }

      if (mk <= currentMonthKey) {
        memberExpectedDue += monthlyAmount;
      } else if (!isPaid) {
        projectedRemaining += monthlyAmount;
      }
    }

    memberPaid = round2(memberPaid);
    memberExpectedDue = round2(memberExpectedDue);
    paidSoFar += memberPaid;
    expectedToDate += memberExpectedDue;

    const behindAmount = round2(Math.max(0, memberExpectedDue - memberPaid));
    return {
      memberId: member.id,
      firstName: member.firstName,
      monthlyAmount,
      paidAmount: memberPaid,
      expectedToDate: memberExpectedDue,
      behindAmount,
      paidMonths,
      dueMonths: dueMonthKeys.length,
    };
  });

  paidSoFar = round2(paidSoFar);
  expectedToDate = round2(expectedToDate);
  projectedRemaining = round2(projectedRemaining);

  const membersBehind = memberStandings.filter((m) => m.behindAmount > 0);
  const totalBehind = round2(
    membersBehind.reduce((sum, m) => sum + m.behindAmount, 0)
  );
  // Projected pot assumes current paid cash + expected arrears + future months still to come
  const projectedTotalPot = round2(paidSoFar + totalBehind + projectedRemaining);

  return {
    monthKeys,
    dueMonthKeys,
    futureMonthKeys,
    paidSoFar,
    expectedToDate,
    projectedRemaining,
    projectedTotalPot,
    totalBehind,
    membersBehind,
    memberStandings,
  };
}

export function toggleLedgerCell(
  ledger: StokvelLedgerEntry[],
  memberId: string,
  monthKey: string,
  defaultAmount: number,
  todayIso: string = new Date().toISOString().slice(0, 10)
): StokvelLedgerEntry[] {
  const existingIdx = ledger.findIndex(
    (e) => e.memberId === memberId && e.monthKey === monthKey
  );
  if (existingIdx === -1) {
    return [
      ...ledger,
      {
        id: `le-${memberId}-${monthKey}`,
        memberId,
        monthKey,
        amount: round2(Math.max(0, defaultAmount)),
        paidOn: todayIso,
      },
    ];
  }
  const existing = ledger[existingIdx];
  const next = [...ledger];
  if (existing.paidOn) {
    next[existingIdx] = {...existing, paidOn: undefined};
  } else {
    next[existingIdx] = {
      ...existing,
      amount: existing.amount > 0 ? existing.amount : round2(Math.max(0, defaultAmount)),
      paidOn: todayIso,
    };
  }
  return next;
}

export interface HamperLineMatch {
  line: StokvelHamperLine;
  totalQty: number;
  bestByStore: Partial<Record<ShopKey, IndexedProduct>>;
  unitCostByStore: Partial<Record<ShopKey, number>>;
  cheapestStore: ShopKey | null;
  cheapestProduct: IndexedProduct | null;
  cheapestLineCost: number;
  /** True if chosen product wins on per-100g/100ml bulk unit price (e.g. 5kg bag or Makro bulk pack). */
  usesBulkUnitPricing: boolean;
}

export interface HamperStoreTotal {
  store: ShopKey;
  label: string;
  total: number;
  matchedCount: number;
  totalLines: number;
  missingQueries: string[];
  perMemberShares: number[];
  perMemberEstimate: number;
}

export interface HamperCostAnalysis {
  hamperCount: number;
  memberCount: number;
  lineMatches: HamperLineMatch[];
  storeTotals: HamperStoreTotal[];
  cheapestSingleStore: HamperStoreTotal | null;
  splitMixGoodsTotal: number;
  splitSavingGoodsOnly: number;
  splitExtraTripCost: number;
  splitTrueTotal: number;
  splitWinsAfterTravel: boolean;
  splitSecondStore: ShopKey | null;
  splitSecondStoreLabel: string | null;
  splitPerMemberShares: number[];
  unmatchedQueries: string[];
  summarySentence: string;
}

function getBulkComparableMetric(
  product: IndexedProduct,
  ownedCards: LoyaltyCardKey[]
): number {
  const unitCost = getEffectiveUnitCost(product, ownedCards);
  return Number.isFinite(unitCost) && unitCost > 0 ? unitCost : Infinity;
}

/**
 * Picks the best product per store for a hamper line using bulk-aware unit pricing
 * (per 100g / 100ml when available) so 5kg bags and Makro bulk packs compete fairly.
 */
function pickBestBulkProductForStore(
  candidates: IndexedProduct[],
  ownedCards: LoyaltyCardKey[]
): IndexedProduct | null {
  if (candidates.length === 0) return null;
  const sorted = [...candidates].sort((a, b) => {
    const aHasUnit = Boolean(a.unitPrice && a.unitPrice.unitMetric !== 'item');
    const bHasUnit = Boolean(b.unitPrice && b.unitPrice.unitMetric !== 'item');
    if (aHasUnit && bHasUnit && a.unitPrice!.unitMetric === b.unitPrice!.unitMetric) {
      const diff = getBulkComparableMetric(a, ownedCards) - getBulkComparableMetric(b, ownedCards);
      if (Math.abs(diff) > 0.001) return diff;
    }
    const aPrice = computeProductCostForQty(a, 1, ownedCards).cost;
    const bPrice = computeProductCostForQty(b, 1, ownedCards).cost;
    return aPrice - bPrice;
  });
  return sorted[0] ?? null;
}

export function priceStokvelHamper(params: {
  stokvel: Stokvel;
  catalogue: IndexedProduct[];
  ownedCards?: LoyaltyCardKey[];
  fuel?: FuelPreferences;
  branchDistancesKm?: Partial<Record<ShopKey, number | null>>;
  fallbackExtraStopCost?: number;
}): HamperCostAnalysis {
  const {
    stokvel,
    catalogue,
    ownedCards = [],
    fuel = DEFAULT_FUEL_PREFERENCES,
    branchDistancesKm = {},
    fallbackExtraStopCost = 35,
  } = params;

  const lines = stokvel.hamperLines || [];
  const memberCount = Math.max(1, stokvel.members.length);
  const hamperCount = getEffectiveHamperCount(stokvel);
  const byId = new Map(catalogue.map((p) => [p.id, p]));

  const lineMatches: HamperLineMatch[] = lines.map((line) => {
    const totalQty = Math.max(1, line.qtyPerHamper * hamperCount);
    const baseParsed = parseSingleQuery(line.query);
    const parsed =
      stokvel.sharedBulkBuy && baseParsed.stapleRule
        ? {...baseParsed, stapleRule: null}
        : baseParsed;
    const rawScored = scoreCandidatesForQuery(parsed, catalogue, false, ownedCards);
    const scored =
      stokvel.sharedBulkBuy && baseParsed.stapleRule
        ? rawScored.filter((x) =>
            matchesStapleRule(x.c, baseParsed.stapleRule!, {ignoreSize: true})
          )
        : rawScored;

    const bestByStore: Partial<Record<ShopKey, IndexedProduct>> = {};
    const unitCostByStore: Partial<Record<ShopKey, number>> = {};

    const pinned = line.productId ? byId.get(line.productId) : undefined;
    if (pinned) {
      bestByStore[pinned.store] = pinned;
      unitCostByStore[pinned.store] = getEffectiveUnitCost(pinned, ownedCards);
    }

    for (const shop of SHOPS) {
      const storeCandidates = scored
        .filter((s) => s.c.store === shop.key)
        .map((s) => s.c);
      if (storeCandidates.length > 0 && !bestByStore[shop.key]) {
        const picked = pickBestBulkProductForStore(storeCandidates, ownedCards);
        if (picked) {
          bestByStore[shop.key] = picked;
          unitCostByStore[shop.key] = getEffectiveUnitCost(picked, ownedCards);
        }
      }
    }

    let cheapestStore: ShopKey | null = null;
    let cheapestProduct: IndexedProduct | null = null;
    let cheapestLineCost = Infinity;
    let bestUnitMetricScore = Infinity;
    let usesBulkUnitPricing = false;

    const entries = Object.entries(bestByStore) as Array<[ShopKey, IndexedProduct]>;
    const allMassOrVol =
      entries.length > 0 &&
      entries.every(([, p]) => p.unitPrice && p.unitPrice.unitMetric !== 'item');

    for (const [store, prod] of entries) {
      const lineCost = computeProductCostForQty(prod, totalQty, ownedCards).cost;
      const unitMetricScore = getBulkComparableMetric(prod, ownedCards);

      const betterByBulk =
        allMassOrVol &&
        prod.unitPrice &&
        unitMetricScore + 0.001 < bestUnitMetricScore;
      const betterByLine = !allMassOrVol && lineCost + 0.001 < cheapestLineCost;

      if (cheapestProduct === null || betterByBulk || betterByLine) {
        cheapestStore = store;
        cheapestProduct = prod;
        cheapestLineCost = lineCost;
        bestUnitMetricScore = unitMetricScore;
        usesBulkUnitPricing = Boolean(prod.unitPrice && prod.unitPrice.unitMetric !== 'item');
      }
    }

    return {
      line,
      totalQty,
      bestByStore,
      unitCostByStore,
      cheapestStore,
      cheapestProduct,
      cheapestLineCost: Number.isFinite(cheapestLineCost) ? round2(cheapestLineCost) : 0,
      usesBulkUnitPricing,
    };
  });

  const storeTotals: HamperStoreTotal[] = SHOPS.map((shop) => {
    let total = 0;
    let matchedCount = 0;
    const missingQueries: string[] = [];

    for (const lm of lineMatches) {
      const prod = lm.bestByStore[shop.key];
      if (!prod) {
        missingQueries.push(lm.line.query);
        continue;
      }
      matchedCount += 1;
      total += computeProductCostForQty(prod, lm.totalQty, ownedCards).cost;
    }

    total = round2(total);
    const perMemberShares = allocateExactCentShares(total, memberCount);
    return {
      store: shop.key,
      label: shop.label,
      total,
      matchedCount,
      totalLines: lines.length,
      missingQueries,
      perMemberShares,
      perMemberEstimate: perMemberShares[0] ?? 0,
    };
  })
    .filter((st) => st.matchedCount > 0)
    .sort((a, b) => {
      if (b.matchedCount !== a.matchedCount) return b.matchedCount - a.matchedCount;
      return a.total - b.total;
    });

  // Reuse splitBasketSaving.ts for 1-stop vs split comparison
  const splitItems = lineMatches.map((lm) => {
    const pricesByStore: Partial<Record<ShopKey, number>> = {};
    for (const shop of SHOPS) {
      const prod = lm.bestByStore[shop.key];
      if (prod) {
        pricesByStore[shop.key] = computeProductCostForQty(prod, lm.totalQty, ownedCards).cost;
      }
    }
    return {id: lm.line.id, pricesByStore};
  });

  const splitResult = computeSplitBasketSaving(
    splitItems,
    storeTotals.map((st) => ({
      store: st.store,
      label: st.label,
      total: st.total,
      matchedCount: st.matchedCount,
      totalNeeds: st.totalLines,
    }))
  );

  const cheapestSingleStore = storeTotals[0] ?? null;
  const splitMixGoodsTotal = splitResult.mixTotal;
  const splitSavingGoodsOnly = splitResult.splitSaving;

  let splitExtraTripCost = 0;
  if (splitResult.secondStore) {
    const dist = branchDistancesKm[splitResult.secondStore];
    splitExtraTripCost =
      dist !== null && dist !== undefined && dist > 0
        ? computeRoundTripFuelCost(dist, fuel)
        : round2(Math.max(0, fallbackExtraStopCost));
  }

  const splitTrueTotal = round2(splitMixGoodsTotal + splitExtraTripCost);
  const splitWinsAfterTravel =
    Boolean(cheapestSingleStore) &&
    splitSavingGoodsOnly > 0 &&
    splitTrueTotal < cheapestSingleStore!.total;

  const effectiveBestTotal = splitWinsAfterTravel
    ? splitTrueTotal
    : cheapestSingleStore?.total ?? 0;
  const splitPerMemberShares = allocateExactCentShares(effectiveBestTotal, memberCount);

  const unmatchedQueries = lineMatches
    .filter((lm) => lm.cheapestProduct === null)
    .map((lm) => lm.line.query);

  let summarySentence = 'Add hamper items to compare prices across SA retailers.';
  if (cheapestSingleStore) {
    if (splitWinsAfterTravel && splitResult.secondStoreLabel) {
      const net = round2(cheapestSingleStore.total - splitTrueTotal);
      summarySentence = `Splitting between ${cheapestSingleStore.label} and ${splitResult.secondStoreLabel} saves ${formatZar(net)} after ${formatZar(splitExtraTripCost)} extra travel cost.`;
    } else if (splitSavingGoodsOnly > 0 && splitResult.secondStoreLabel) {
      summarySentence = `One stop at ${cheapestSingleStore.label} (${formatZar(cheapestSingleStore.total)}) beats splitting after ${formatZar(splitExtraTripCost)} extra travel cost.`;
    } else {
      summarySentence = `${cheapestSingleStore.label} is cheapest for all ${hamperCount} hamper${hamperCount === 1 ? '' : 's'} at ${formatZar(cheapestSingleStore.total)} (${formatZar(cheapestSingleStore.perMemberEstimate)}/member).`;
    }
  }

  return {
    hamperCount,
    memberCount,
    lineMatches,
    storeTotals,
    cheapestSingleStore,
    splitMixGoodsTotal,
    splitSavingGoodsOnly,
    splitExtraTripCost,
    splitTrueTotal,
    splitWinsAfterTravel,
    splitSecondStore: splitResult.secondStore,
    splitSecondStoreLabel: splitResult.secondStoreLabel,
    splitPerMemberShares,
    unmatchedQueries,
    summarySentence,
  };
}

export interface AffordabilitySwapSuggestion {
  lineId: string;
  query: string;
  fromProductName: string;
  fromStore: ShopKey;
  fromCost: number;
  toProductId: string;
  toProductName: string;
  toStore: ShopKey;
  toCost: number;
  savingAmount: number;
  reason: string;
}

export interface AffordabilityResult {
  hamperTotal: number;
  paidPot: number;
  projectedPot: number;
  surplusOrShortfall: number;
  hasShortfall: boolean;
  shortfallAmount: number;
  swapSuggestions: AffordabilitySwapSuggestion[];
}

/**
 * Compares total hamper cost to the stokvel pot (paid + projected).
 * On shortfall, suggests cheaper-store / cheaper-brand alternatives WITHOUT ever dropping items silently.
 */
export function evaluateHamperAffordability(params: {
  stokvel: Stokvel;
  costAnalysis: HamperCostAnalysis;
  pot: StokvelPotProjection;
  catalogue: IndexedProduct[];
  ownedCards?: LoyaltyCardKey[];
}): AffordabilityResult {
  const {costAnalysis, pot, catalogue, ownedCards = []} = params;
  const hamperTotal = costAnalysis.splitWinsAfterTravel
    ? costAnalysis.splitTrueTotal
    : costAnalysis.cheapestSingleStore?.total ?? 0;

  const surplusOrShortfall = round2(pot.projectedTotalPot - hamperTotal);
  const hasShortfall = surplusOrShortfall < 0;
  const shortfallAmount = hasShortfall ? round2(Math.abs(surplusOrShortfall)) : 0;

  const swapSuggestions: AffordabilitySwapSuggestion[] = [];
  if (hasShortfall && costAnalysis.cheapestSingleStore) {
    const baseStore = costAnalysis.cheapestSingleStore.store;
    for (const lm of costAnalysis.lineMatches) {
      const current = lm.bestByStore[baseStore] ?? lm.cheapestProduct;
      if (!current) continue;
      const currentCost = computeProductCostForQty(current, lm.totalQty, ownedCards).cost;

      // Look for cheaper store or cheaper brand alternative for the same query — NEVER drop the line
      const parsed = parseSingleQuery(lm.line.query);
      const candidates = scoreCandidatesForQuery(parsed, catalogue, false, ownedCards)
        .map((s) => s.c)
        .filter((p) => p.id !== current.id);

      let bestAlt: {prod: IndexedProduct; cost: number; saving: number; reason: string} | null = null;
      for (const alt of candidates) {
        const altCost = computeProductCostForQty(alt, lm.totalQty, ownedCards).cost;
        const saving = round2(currentCost - altCost);
        if (saving < 1) continue;
        if (!bestAlt || saving > bestAlt.saving) {
          const reason =
            alt.store !== current.store ? 'Cheaper store' : 'Cheaper brand';
          bestAlt = {prod: alt, cost: altCost, saving, reason};
        }
      }

      if (bestAlt) {
        swapSuggestions.push({
          lineId: lm.line.id,
          query: lm.line.query,
          fromProductName: current.name,
          fromStore: current.store,
          fromCost: currentCost,
          toProductId: bestAlt.prod.id,
          toProductName: bestAlt.prod.name,
          toStore: bestAlt.prod.store,
          toCost: bestAlt.cost,
          savingAmount: bestAlt.saving,
          reason: bestAlt.reason,
        });
      }
    }
    swapSuggestions.sort((a, b) => b.savingAmount - a.savingAmount);
  }

  return {
    hamperTotal: round2(hamperTotal),
    paidPot: pot.paidSoFar,
    projectedPot: pot.projectedTotalPot,
    surplusOrShortfall,
    hasShortfall,
    shortfallAmount,
    swapSuggestions,
  };
}

/**
 * Escapes CSV cells against spreadsheet formula injection (`=`, `+`, `-`, `@`, `\t`, `\r`).
 */
export function escapeCsvCell(value: unknown): string {
  let text = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(text)) {
    text = `'${text}`;
  }
  if (/[",\r\n]/.test(text)) {
    text = `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export function buildStokvelLedgerCsv(
  stokvel: Stokvel,
  pot: StokvelPotProjection
): string {
  const header = [
    'Member (First Name)',
    ...pot.monthKeys.map((mk) => formatMonthKeyShort(mk)),
    'Paid Total (R)',
    'Expected To Date (R)',
    'Behind (R)',
  ];

  const ledgerMap = new Map<string, StokvelLedgerEntry>();
  for (const e of stokvel.ledger || []) {
    ledgerMap.set(`${e.memberId}|${e.monthKey}`, e);
  }

  const rows = pot.memberStandings.map((ms) => {
    const cells = pot.monthKeys.map((mk) => {
      const e = ledgerMap.get(`${ms.memberId}|${mk}`);
      if (e?.paidOn) {
        return `Paid R${e.amount.toFixed(2)} (${e.paidOn})`;
      }
      return 'Unpaid';
    });
    return [
      ms.firstName,
      ...cells,
      ms.paidAmount.toFixed(2),
      ms.expectedToDate.toFixed(2),
      ms.behindAmount.toFixed(2),
    ];
  });

  const totalsRow = [
    'GROUP TOTAL',
    ...pot.monthKeys.map(() => ''),
    pot.paidSoFar.toFixed(2),
    pot.expectedToDate.toFixed(2),
    pot.totalBehind.toFixed(2),
  ];

  return [header, ...rows, totalsRow]
    .map((line) => line.map(escapeCsvCell).join(','))
    .join('\r\n');
}

export function buildStokvelWhatsAppText(params: {
  stokvel: Stokvel;
  cost: HamperCostAnalysis;
  pot: StokvelPotProjection;
  includeWhoHasPaid: boolean;
}): string {
  const {stokvel, cost, pot, includeWhoHasPaid} = params;
  const bestStore = cost.splitWinsAfterTravel
    ? `${cost.cheapestSingleStore?.label ?? 'Cheapest store'} + ${cost.splitSecondStoreLabel ?? ''}`
    : cost.cheapestSingleStore?.label ?? 'TBC';
  const total = cost.splitWinsAfterTravel
    ? cost.splitTrueTotal
    : cost.cheapestSingleStore?.total ?? 0;
  const perMember = cost.splitPerMemberShares[0] ?? 0;

  const lines: string[] = [
    `*${stokvel.name}* — Stokvel plan`,
    stokvel.targetDate ? `Target date: ${stokvel.targetDate}` : '',
    `Where to buy: ${bestStore}`,
    `Total (${cost.hamperCount} ${cost.hamperCount === 1 ? 'hamper' : 'hampers'}): ${formatZar(total)}`,
    `Cost per member (${cost.memberCount}): ${formatZar(perMember)}`,
    '',
    'Hamper items:',
    ...(stokvel.hamperLines || []).slice(0, 20).map((hl) => `• ${hl.qtyPerHamper}x ${hl.query}`),
  ].filter((l) => l !== '');

  if (includeWhoHasPaid) {
    lines.push('');
    lines.push('Who has paid:');
    for (const ms of pot.memberStandings) {
      const status =
        ms.behindAmount <= 0
          ? 'Up to date'
          : `Behind by ${formatZar(ms.behindAmount)}`;
      lines.push(`• ${ms.firstName}: ${status}`);
    }
  }

  lines.push('');
  lines.push('Planned with Grocery Buddy ZA (planning only — no payments handled in app)');
  lines.push(buildShareFooterLine('list'));
  return lines.join('\n');
}

/**
 * Helper to create a ListNeed array from hamper lines for external modules if needed.
 */
export function hamperLinesToListNeeds(
  lines: StokvelHamperLine[],
  hamperCount: number
): ListNeed[] {
  return lines.map((line) => ({
    id: line.id,
    need: line.query,
    raw: line.query,
    qty: Math.max(1, line.qtyPerHamper * Math.max(1, hamperCount)),
    picks: {},
  }));
}
