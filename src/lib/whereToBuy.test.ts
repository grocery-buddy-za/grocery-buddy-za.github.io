import assert from 'node:assert/strict';
import test from 'node:test';
import type {IndexedProduct, ListNeed, ShopComparisonRow} from '../types/grocery';
import {
  buildTwoDecimalAreaCacheKey,
  buildWhereToBuyRankings,
  computeExtraTravelCost,
  formatQuickCheapestNearYou,
  sortWhereToBuyRows,
  type StoreBranchResult,
} from './whereToBuy';

function makeProduct(
  id: string,
  store: IndexedProduct['store'],
  name: string,
  price: number
): IndexedProduct {
  return {
    id,
    name,
    lowerName: name.toLowerCase(),
    normalizedKey: name.toLowerCase().replace(/\s+/g, '-'),
    price,
    cardPrice: price,
    card: null,
    store,
    category: 'pantry',
    aisleKey: 'pantry',
    aisle: 'Pantry',
    size: null,
    combo: {
      isCombo: false,
      packQty: 1,
      unitPrice: price,
      saving: 0,
      bestChoice: 'single',
      badgeText: '',
      detailText: '',
    },
    multiBuy: null,
    unitPrice: null,
    unitDisplay: '',
    url: `https://example.com/${id}`,
  };
}

function makeBranch(
  store: StoreBranchResult['store'],
  storeLabel: string,
  distanceKm: number,
  lat: number,
  lng: number,
  extra?: Partial<StoreBranchResult>
): StoreBranchResult {
  return {
    store,
    storeLabel,
    color: '#000000',
    placeId: `place-${store}`,
    name: `${storeLabel} Branch`,
    address: '1 Main Rd, Johannesburg',
    lat,
    lng,
    distanceKm,
    googleMapsUri: `https://maps.google.com/?q=${lat},${lng}`,
    isOpenNow: true,
    statusLabel: 'Open · Closes 20:00',
    ...extra,
  };
}

function makeComparisonRow(
  store: ShopComparisonRow['store'],
  label: string,
  total: number,
  missing: string[] = [],
  totalNeeds = 4
): ShopComparisonRow {
  return {
    store,
    label,
    loyaltyProgram: 'Xtra Savings',
    requiredCard: null,
    loyaltySaved: 0,
    potentialCardSavings: 0,
    total,
    totalWithSubstitutes: total,
    missing,
    substitutes: [],
    comboWins: [],
    matchedCount: totalNeeds - missing.length,
    totalNeeds,
  };
}

test('computeExtraTravelCost computes car, taxi, and walking correctly', () => {
  assert.equal(
    computeExtraTravelCost({
      branchKm: 1.4,
      nearestKm: 0.8,
      mode: 'car',
      costPerKm: 4.0,
      taxiTripCost: 25,
    }),
    4.8
  );

  assert.equal(
    computeExtraTravelCost({
      branchKm: 6.8,
      nearestKm: 0.8,
      mode: 'car',
      costPerKm: 4.0,
      taxiTripCost: 25,
    }),
    48.0
  );

  assert.equal(
    computeExtraTravelCost({
      branchKm: 3.5,
      nearestKm: 0.8,
      mode: 'taxi',
      costPerKm: 4.0,
      taxiTripCost: 30,
    }),
    30
  );

  assert.equal(
    computeExtraTravelCost({
      branchKm: 0.8,
      nearestKm: 0.8,
      mode: 'taxi',
      costPerKm: 4.0,
      taxiTripCost: 30,
    }),
    0
  );

  assert.equal(
    computeExtraTravelCost({
      branchKm: 4.0,
      nearestKm: 0.5,
      mode: 'walking',
      costPerKm: 4.0,
      taxiTripCost: 30,
    }),
    0
  );
});

test('net saving and "not worth the trip" sentences match expected maths', () => {
  const rows: ShopComparisonRow[] = [
    makeComparisonRow('checkers', 'Checkers', 220.0),
    makeComparisonRow('shoprite', 'Shoprite', 197.1),
    makeComparisonRow('makro', 'Makro', 180.9),
  ];

  const branches: StoreBranchResult[] = [
    makeBranch('checkers', 'Checkers', 0.8, -26.1, 28.05),
    makeBranch('shoprite', 'Shoprite', 1.4, -26.11, 28.05),
    makeBranch('makro', 'Makro', 6.8, -26.16, 28.05),
  ];

  const result = buildWhereToBuyRankings({
    comparisonRows: rows,
    branches,
    travelPrefs: {mode: 'car', costPerKm: 4.0, taxiTripCost: 25},
  });

  const shoprite = result.rows.find((r) => r.store === 'shoprite')!;
  const makro = result.rows.find((r) => r.store === 'makro')!;

  assert.equal(shoprite.extraTravelCost, 4.8);
  assert.equal(shoprite.netSaving, 18.1);
  assert.equal(shoprite.worthTheTrip, true);
  assert.equal(shoprite.summarySentence, 'Save R18.10 after R4.80 extra travel');

  assert.equal(makro.extraTravelCost, 48.0);
  assert.equal(makro.netSaving, -8.9);
  assert.equal(makro.worthTheTrip, false);
  assert.equal(
    makro.summarySentence,
    'Saves R39.10 but costs R48.00 more to drive. Not worth the trip.'
  );

  const bestValueOrder = sortWhereToBuyRows(result.rows, 'best_value').map(
    (r) => r.store
  );
  assert.deepEqual(bestValueOrder, ['shoprite', 'checkers', 'makro']);

  const cheapestOrder = sortWhereToBuyRows(result.rows, 'cheapest').map(
    (r) => r.store
  );
  assert.deepEqual(cheapestOrder, ['makro', 'shoprite', 'checkers']);

  const nearestOrder = sortWhereToBuyRows(result.rows, 'nearest').map(
    (r) => r.store
  );
  assert.deepEqual(nearestOrder, ['checkers', 'shoprite', 'makro']);
});

test('missing-item chain is flagged clearly and does not win Best value or Cheapest over complete stores', () => {
  const rows: ShopComparisonRow[] = [
    makeComparisonRow('clicks', 'Clicks', 45.0, ['bread', 'chicken', 'maize meal'], 4),
    makeComparisonRow('checkers', 'Checkers', 210.0, [], 4),
    makeComparisonRow('pnp', 'Pick n Pay', 195.0, [], 4),
  ];

  const branches: StoreBranchResult[] = [
    makeBranch('clicks', 'Clicks', 0.3, -26.1, 28.05),
    makeBranch('checkers', 'Checkers', 0.9, -26.105, 28.05),
    makeBranch('pnp', 'Pick n Pay', 1.2, -26.108, 28.05),
  ];

  const result = buildWhereToBuyRankings({
    comparisonRows: rows,
    branches,
    travelPrefs: {mode: 'car', costPerKm: 4.0, taxiTripCost: 25},
  });

  const clicks = result.rows.find((r) => r.store === 'clicks')!;
  assert.equal(clicks.missingCount, 3);
  assert.equal(clicks.unmatchedCount, 3);
  assert.match(clicks.summarySentence, /Missing 3 items/i);

  // Checkers (nearest complete store at 0.9 km) serves as baseline rather than partial Clicks
  assert.equal(result.nearestBaselineStore, 'checkers');

  const bestValueOrder = sortWhereToBuyRows(result.rows, 'best_value').map(
    (r) => r.store
  );
  assert.equal(bestValueOrder[0], 'pnp');
  assert.equal(bestValueOrder[bestValueOrder.length - 1], 'clicks');

  // Nearest tab still keeps Clicks first by distance
  const nearestOrder = sortWhereToBuyRows(result.rows, 'nearest').map(
    (r) => r.store
  );
  assert.equal(nearestOrder[0], 'clicks');
});

test('"Split the shop?" triggers when second-store savings exceed extra travel, and suppresses when travel exceeds savings', () => {
  const byId = new Map<string, IndexedProduct>();
  const products = [
    makeProduct('chk-oil', 'checkers', 'Sunfoil Oil 2L', 90),
    makeProduct('pnp-oil', 'pnp', 'Sunfoil Oil 2L', 65),
    makeProduct('chk-rice', 'checkers', 'Tastic Rice 2kg', 32),
    makeProduct('pnp-rice', 'pnp', 'Tastic Rice 2kg', 56),
  ];
  for (const p of products) byId.set(p.id, p);

  const needs: ListNeed[] = [
    {
      id: 'n1',
      need: 'cooking oil 2l',
      raw: 'cooking oil 2l',
      qty: 1,
      picks: {checkers: 'chk-oil', pnp: 'pnp-oil'},
    },
    {
      id: 'n2',
      need: 'rice 2kg',
      raw: 'rice 2kg',
      qty: 1,
      picks: {checkers: 'chk-rice', pnp: 'pnp-rice'},
    },
  ];

  // Checkers total = 90 + 32 = 122; PnP total = 65 + 56 = 121; 2-store split = 65 + 32 = 97 (R24 saved)
  const rows: ShopComparisonRow[] = [
    makeComparisonRow('checkers', 'Checkers', 122, [], 2),
    makeComparisonRow('pnp', 'Pick n Pay', 121, [], 2),
  ];

  // Case A: Branches are in the same centre (~110 m apart, same 1.0 km distance from user) -> tiny extra travel -> split recommended
  const closeBranches: StoreBranchResult[] = [
    makeBranch('checkers', 'Checkers', 1.0, -26.107, 28.056),
    makeBranch('pnp', 'Pick n Pay', 1.0, -26.108, 28.056),
  ];
  const closeResult = buildWhereToBuyRankings({
    comparisonRows: rows,
    branches: closeBranches,
    travelPrefs: {mode: 'car', costPerKm: 4.0, taxiTripCost: 25},
    needs,
    byId,
  });

  assert.ok(closeResult.splitSuggestion);
  assert.equal(closeResult.splitSuggestion.splitGoodsTotal, 97);
  assert.equal(closeResult.splitSuggestion.goodsSaving, 24);
  assert.ok(closeResult.splitSuggestion.netSaving > 20);
  assert.match(closeResult.splitSuggestion.summarySentence, /Split between/);

  // Case B: Pick n Pay is 9 km away on opposite side (~10 km hop) -> car travel (~R72) wipes out R24 saving -> no split suggested
  const farBranches: StoreBranchResult[] = [
    makeBranch('checkers', 'Checkers', 1.0, -26.10, 28.05),
    makeBranch('pnp', 'Pick n Pay', 9.0, -26.19, 28.05),
  ];
  const farResult = buildWhereToBuyRankings({
    comparisonRows: rows,
    branches: farBranches,
    travelPrefs: {mode: 'car', costPerKm: 4.0, taxiTripCost: 25},
    needs,
    byId,
  });

  assert.equal(farResult.splitSuggestion, null);
});

test('single-item quick check formats "Cheapest near you" and privacy cache rounds to 2 decimals', () => {
  const chkMilk = makeProduct('chk-milk', 'checkers', 'Clover 2L Milk', 34.99);
  const sprMilk = makeProduct('spr-milk', 'shoprite', 'Clover 2L Milk', 32.99);

  const branches: StoreBranchResult[] = [
    makeBranch('checkers', 'Checkers', 0.9, -26.1, 28.05),
    makeBranch('shoprite', 'Shoprite', 1.6, -26.11, 28.06),
  ];

  const nearInfo = formatQuickCheapestNearYou({
    result: {
      perStore: [
        {store: 'checkers', label: 'Checkers', best: chkMilk},
        {store: 'shoprite', label: 'Shoprite', best: sprMilk},
        {store: 'pnp', label: 'Pick n Pay', best: null},
        {store: 'woolworths', label: 'Woolworths', best: null},
        {store: 'makro', label: 'Makro', best: null},
        {store: 'dischem', label: 'Dis-Chem', best: null},
        {store: 'clicks', label: 'Clicks', best: null},
      ],
    },
    branches,
  });

  assert.ok(nearInfo);
  assert.equal(nearInfo.text, 'Cheapest near you: Shoprite, 1.6 km, R32.99');

  const key = buildTwoDecimalAreaCacheKey({
    coords: {lat: -26.107567, lng: 28.056789},
    stores: ['shoprite', 'checkers'],
  });
  assert.equal(key, 'grid:-26.11,28.06|checkers,shoprite');
  assert.ok(!key.includes('26.107567'));
});
