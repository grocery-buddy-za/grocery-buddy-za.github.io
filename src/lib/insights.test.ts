import assert from 'node:assert/strict';
import test from 'node:test';
import type {IndexedProduct, ListNeed, RawCataloguePayload} from '../types/grocery';
import {
  computeBasketSplit,
  getProductPriceHistory,
  recordCatalogueSnapshot,
} from './insights';
import {
  ALL_LOYALTY_CARDS,
  buildOrderFromMode,
  compareShopsForNeeds,
  indexCatalogue,
  matchShoppingList,
} from './matcher';

function buildFixture() {
  const payload = {
    updated: '2026-12-08',
    shops: {
      checkers: {
        validFrom: '2026-12-01',
        validUntil: '2026-12-20',
        items: [
          {
            name: 'Clover Full Cream UHT Milk 6 x 1L',
            price: 94.99,
            cardPrice: 84.99,
            card: 'xtra' as const,
          },
          {name: 'Albany Superior Brown Bread 700g', price: 18.99},
          {name: 'Nulaid Large Eggs 18 Pack', price: 79.99},
        ],
      },
      pnp: {
        validFrom: '2026-12-01',
        validUntil: '2026-12-20',
        items: [
          {name: 'Clover Full Cream UHT Milk 6 x 1L', price: 109.99},
          {
            name: 'Albany Superior Brown Bread 700g',
            price: 17.99,
            cardPrice: 15.99,
            card: 'smart_shopper' as const,
          },
          {
            name: 'Nulaid Large Eggs 18 Pack',
            price: 54.99,
            cardPrice: 49.99,
            card: 'smart_shopper' as const,
          },
        ],
      },
      shoprite: {
        validFrom: '2026-12-01',
        validUntil: '2026-12-20',
        items: [
          {name: 'Clover Full Cream UHT Milk 6 x 1L', price: 96.99},
          {name: 'Albany Superior Brown Bread 700g', price: 17.49},
        ],
      },
    },
  } as unknown as RawCataloguePayload;

  const {products, meta} = indexCatalogue(payload, 'network', Date.now());
  const byId = new Map<string, IndexedProduct>(
    products.map((p) => [p.id, p])
  );

  return {payload, products, byId, meta};
}

test('computeBasketSplit recommends multi-store split only when net savings beat travel penalty', () => {
  const {products, byId} = buildFixture();
  const milkC = products.find(
    (p) => p.store === 'checkers' && p.lowerName.includes('milk')
  )!;
  const breadC = products.find(
    (p) => p.store === 'checkers' && p.lowerName.includes('bread')
  )!;
  const eggsC = products.find(
    (p) => p.store === 'checkers' && p.lowerName.includes('eggs')
  )!;
  const milkP = products.find(
    (p) => p.store === 'pnp' && p.lowerName.includes('milk')
  )!;
  const breadP = products.find(
    (p) => p.store === 'pnp' && p.lowerName.includes('bread')
  )!;
  const eggsP = products.find(
    (p) => p.store === 'pnp' && p.lowerName.includes('eggs')
  )!;

  // Buy 2 x milk (saves R50 at Checkers) + eggs/bread cheaper at PnP -> beats R20 penalty
  const needs: ListNeed[] = [
    {
      id: 'n1',
      need: 'milk 6x1l',
      raw: '2 x milk 6x1l',
      qty: 2,
      picks: {checkers: milkC.id, pnp: milkP.id},
    },
    {
      id: 'n2',
      need: 'bread 700g',
      raw: 'bread 700g',
      qty: 1,
      picks: {checkers: breadC.id, pnp: breadP.id},
    },
    {
      id: 'n3',
      need: 'eggs 18 pack',
      raw: 'eggs 18 pack',
      qty: 1,
      picks: {checkers: eggsC.id, pnp: eggsP.id},
    },
  ];

  // Best single store (Checkers with Xtra Savings): 2*84.99 + 18.99 + 79.99 = R268.96
  // Split (Checkers milk 169.98 + PnP bread+eggs 65.98 = 235.96): saves R33.00 gross, R13.00 net
  const lowPenalty = computeBasketSplit(needs, byId, ALL_LOYALTY_CARDS, 20);
  assert.equal(lowPenalty.recommendedIsSplit, true);
  assert.equal(lowPenalty.storeCountUsed, 2);
  assert.equal(lowPenalty.splitTotal, 235.96);
  assert.equal(lowPenalty.bestSingleTotal, 268.96);
  assert.equal(lowPenalty.netSavingVsBestSingle, 13);

  // High travel penalty (R80 per extra shop) suppresses split recommendation
  const highPenalty = computeBasketSplit(needs, byId, ALL_LOYALTY_CARDS, 80);
  assert.equal(highPenalty.recommendedIsSplit, false);
  assert.equal(highPenalty.storeCountUsed, 1);
  assert.equal(highPenalty.netSavingVsBestSingle, 0);
});

test('computeBasketSplit respects card ownership and handles empty or partial coverage', () => {
  const {products, byId} = buildFixture();
  const emptyPlan = computeBasketSplit([], byId, ALL_LOYALTY_CARDS, 40);
  assert.equal(emptyPlan.buckets.length, 0);
  assert.equal(emptyPlan.splitTotal, 0);
  assert.equal(emptyPlan.recommendedIsSplit, false);

  const eggsP = products.find(
    (p) => p.store === 'pnp' && p.lowerName.includes('eggs')
  )!;
  const milkS = products.find(
    (p) => p.store === 'shoprite' && p.lowerName.includes('milk')
  )!;

  // Missing item across single stores forces 2 stores to achieve full coverage
  const partialNeeds: ListNeed[] = [
    {id: 'a', need: 'milk', raw: 'milk', qty: 1, picks: {shoprite: milkS.id}},
    {id: 'b', need: 'eggs', raw: 'eggs', qty: 1, picks: {pnp: eggsP.id}},
  ];

  const withCards = computeBasketSplit(partialNeeds, byId, ALL_LOYALTY_CARDS, 35);
  assert.equal(withCards.storeCountUsed, 2);
  assert.equal(withCards.splitTotal, 146.98);

  const withoutCards = computeBasketSplit(partialNeeds, byId, [], 35);
  assert.equal(withoutCards.splitTotal, 151.98);
});

test('shopping list match -> compareShopsForNeeds -> buildOrderFromMode -> snapshot insights workflow', () => {
  const {payload, products, byId} = buildFixture();
  const matched = matchShoppingList(
    '2 x Clover Milk 6 x 1L\nAlbany Brown Bread\nUnicorn Truffle Butter',
    products,
    ALL_LOYALTY_CARDS
  );

  assert.equal(matched.needs.length, 2);
  assert.deepEqual(matched.missed, ['Unicorn Truffle Butter']);

  const mixOrder = buildOrderFromMode(
    matched.needs,
    'mix',
    byId,
    ALL_LOYALTY_CARDS
  );
  const checkersOrder = buildOrderFromMode(
    matched.needs,
    'checkers',
    byId,
    ALL_LOYALTY_CARDS
  );
  assert.ok(Object.keys(mixOrder).length >= 1);
  assert.ok(Object.keys(checkersOrder).length >= 1);

  const comparison = compareShopsForNeeds(
    matched.needs,
    byId,
    products,
    ALL_LOYALTY_CARDS
  );
  assert.ok(comparison.rows.length > 0);
  const completeSingleRows = comparison.rows.filter((r) => r.missing.length === 0);
  assert.ok(completeSingleRows.length > 0);
  const minSingleTotal = Math.min(...completeSingleRows.map((r) => r.total));
  assert.ok(comparison.mixTotal <= minSingleTotal);

  const snaps = recordCatalogueSnapshot(payload, []);
  assert.equal(snaps.length, 1);
  const history = getProductPriceHistory(products[0], snaps, products);
  assert.ok(history.points.length >= 2);
  assert.ok(history.minPrice <= products[0].price);
});

test('getJhbTodayIso and getJhbMonthKey use Africa/Johannesburg time at UTC midnight boundary', async () => {
  const {getJhbMonthKey, getJhbTodayIso} = await import('./format');
  const {summarizeMonthlySpending} = await import('./insights');
  // 2026-12-31T22:30:00Z is 2027-01-01T00:30:00+02:00 in South Africa
  const nyeLateUtc = new Date('2026-12-31T22:30:00Z');
  assert.equal(getJhbTodayIso(nyeLateUtc.getTime()), '2027-01-01');
  assert.equal(getJhbMonthKey(nyeLateUtc), '2027-01');

  const summary = summarizeMonthlySpending(
    [
      {
        id: 's1',
        date: '2027-01-01',
        monthKey: '2027-01',
        totalSpent: 150,
        estimatedSaved: 12.5,
        itemCount: 4,
        shopSummary: 'Checkers',
      },
    ],
    getJhbMonthKey(nyeLateUtc)
  );
  assert.equal(summary.tripCount, 1);
  assert.equal(summary.monthSpent, 150);
  assert.equal(summary.monthSaved, 12.5);
});

test('computeBudgetProgress clamps percentage and detects over-budget safely', async () => {
  const {computeBudgetProgress} = await import('./insights');
  assert.deepEqual(computeBudgetProgress(500, 2000), {
    pct: 25,
    remaining: 1500,
    overBudget: false,
  });
  assert.deepEqual(computeBudgetProgress(2500, 2000), {
    pct: 100,
    remaining: -500,
    overBudget: true,
  });
  assert.deepEqual(computeBudgetProgress(Number.NaN, 0), {
    pct: 0,
    remaining: 0,
    overBudget: false,
  });
});


