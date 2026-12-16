import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeMonthlySavingsSummary,
  computeStorePriceBars,
  pickTopWeeklyDeals,
} from './priceBars';
import type {SingleItemStoreResult} from './matcher';
import type {IndexedProduct, SpendLogEntry} from '../types/grocery';

function makeProduct(overrides: Partial<IndexedProduct> & {id: string; name: string; store: IndexedProduct['store']; price: number}): IndexedProduct {
  return {
    lowerName: overrides.name.toLowerCase(),
    normalizedKey: overrides.name.toLowerCase(),
    cardPrice: overrides.cardPrice ?? overrides.price,
    card: overrides.card ?? null,
    category: 'dairy',
    aisleKey: 'dairy',
    aisle: 'Dairy',
    size: null,
    combo: overrides.combo ?? {
      isCombo: false,
      packQty: 1,
      unitPrice: overrides.price,
      saving: 0,
      bestChoice: 'single',
      badgeText: '',
      detailText: '',
    },
    multiBuy: overrides.multiBuy ?? null,
    unitPrice: null,
    unitDisplay: '',
    url: '',
    ...overrides,
  };
}

test('computeStorePriceBars sorts cheapest first and calculates savings percentage', () => {
  const pnpProd = makeProduct({id: 'p1', name: 'Milk 2L', store: 'pnp', price: 36});
  const checkersProd = makeProduct({
    id: 'c1',
    name: 'Milk 2L',
    store: 'checkers',
    price: 34,
    cardPrice: 28,
    card: 'xtra',
  });
  const wooliesProd = makeProduct({id: 'w1', name: 'Milk 2L', store: 'woolworths', price: 40});

  const rows: SingleItemStoreResult[] = [
    {
      store: 'woolworths',
      label: 'Woolworths',
      loyaltyProgram: 'WRewards',
      best: wooliesProd,
      alternatives: [],
      bestSaving: 0,
      vsDearestSaving: 0,
    },
    {
      store: 'pnp',
      label: 'Pick n Pay',
      loyaltyProgram: 'Smart Shopper',
      best: pnpProd,
      alternatives: [],
      bestSaving: 0,
      vsDearestSaving: 0,
    },
    {
      store: 'checkers',
      label: 'Checkers',
      loyaltyProgram: 'Xtra Savings',
      best: checkersProd,
      alternatives: [],
      bestSaving: 6,
      vsDearestSaving: 12,
    },
  ];

  const result = computeStorePriceBars(rows, ['xtra']);
  assert.equal(result.rows.length, 3);
  assert.equal(result.rows[0].store, 'checkers');
  assert.equal(result.rows[0].isCheapest, true);
  assert.equal(result.rows[0].price, 28);
  assert.equal(result.rows[2].store, 'woolworths');
  assert.equal(result.rows[2].barPct, 100);
  assert.equal(result.saveVsDearest, 12);
  assert.equal(result.savingsPct, 30);
});

test('pickTopWeeklyDeals returns highest saving items sorted descending', () => {
  const deals = pickTopWeeklyDeals(
    [
      makeProduct({
        id: 'd1',
        name: 'Coffee 200g',
        store: 'checkers',
        price: 99,
        combo: {
          isCombo: false,
          packQty: 1,
          unitPrice: 99,
          saving: 30,
          regularPrice: 129,
          bestChoice: 'single',
          badgeText: 'Save R30',
          detailText: '',
        },
      }),
      makeProduct({
        id: 'd2',
        name: 'Oil 2L',
        store: 'pnp',
        price: 75,
        card: 'smart_shopper',
        cardPrice: 62,
      }),
    ],
    ['xtra', 'smart_shopper'],
    null,
    4
  );

  assert.equal(deals.length, 2);
  assert.equal(deals[0].product.id, 'd1');
  assert.equal(deals[0].savingAmount, 30);
  assert.equal(deals[1].product.id, 'd2');
  assert.equal(deals[1].savingAmount, 13);
});

test('pickTopWeeklyDeals prioritizes everyday groceries under R450 over expensive non-grocery items', () => {
  const deals = pickTopWeeklyDeals(
    [
      makeProduct({
        id: 'expensive-cream',
        name: 'Luxury Skin Set',
        category: 'personal',
        store: 'makro',
        price: 1199,
        combo: {
          isCombo: false,
          packQty: 1,
          unitPrice: 1199,
          saving: 800,
          regularPrice: 1999,
          bestChoice: 'single',
          badgeText: 'Save R800',
          detailText: '',
        },
      }),
      makeProduct({
        id: 'braai-meat',
        name: 'Beef Boerewors 1kg',
        category: 'meat',
        store: 'checkers',
        price: 99,
        combo: {
          isCombo: false,
          packQty: 1,
          unitPrice: 99,
          saving: 30,
          regularPrice: 129,
          bestChoice: 'single',
          badgeText: 'Save R30',
          detailText: '',
        },
      }),
    ],
    ['xtra'],
    null,
    2
  );

  assert.equal(deals[0].product.id, 'braai-meat');
  assert.equal(deals[1].product.id, 'expensive-cream');
});

test('pickTopWeeklyDeals ranks everyday food ahead of liquor or hair care specials', () => {
  const deals = pickTopWeeklyDeals(
    [
      makeProduct({
        id: 'wine-1',
        name: 'Red Wine Bottle 750ml',
        category: 'liquor',
        store: 'checkers',
        price: 134.99,
        combo: {
          isCombo: false,
          packQty: 1,
          unitPrice: 134.99,
          saving: 120,
          regularPrice: 254.99,
          bestChoice: 'single',
          badgeText: 'Save R120',
          detailText: '',
        },
      }),
      makeProduct({
        id: 'curling-1',
        name: 'Coconut Curling Cream 340g',
        category: 'personal',
        store: 'woolworths',
        price: 229.99,
        combo: {
          isCombo: false,
          packQty: 1,
          unitPrice: 229.99,
          saving: 200,
          regularPrice: 429.99,
          bestChoice: 'single',
          badgeText: 'Save R200',
          detailText: '',
        },
      }),
      makeProduct({
        id: 'tea-1',
        name: 'Dilmah Ceylon Tea 100 Pack',
        category: 'hot',
        store: 'pnp',
        price: 69.99,
        combo: {
          isCombo: false,
          packQty: 1,
          unitPrice: 69.99,
          saving: 40,
          regularPrice: 109.99,
          bestChoice: 'single',
          badgeText: 'Save R40',
          detailText: '',
        },
      }),
    ],
    ['xtra'],
    null,
    2
  );

  assert.equal(deals[0].product.id, 'tea-1');
});

test('computeMonthlySavingsSummary totals current month entries cleanly', () => {
  const entries: SpendLogEntry[] = [
    {
      id: '1',
      date: '2026-12-03',
      monthKey: '2026-12',
      totalSpent: 420,
      estimatedSaved: 180,
      itemCount: 8,
      shopSummary: 'Checkers',
    },
    {
      id: '2',
      date: '2026-12-10',
      monthKey: '2026-12',
      totalSpent: 510,
      estimatedSaved: 232,
      itemCount: 11,
      shopSummary: 'Mix',
    },
    {
      id: '3',
      date: '2026-11-28',
      monthKey: '2026-11',
      totalSpent: 300,
      estimatedSaved: 95,
      itemCount: 6,
      shopSummary: 'Pick n Pay',
    },
  ];

  const summary = computeMonthlySavingsSummary(entries, '2026-12', 500);
  assert.equal(summary.savedThisMonth, 412);
  assert.equal(summary.remainingToGoal, 88);
  assert.equal(summary.progressPct, 82);
  assert.equal(summary.hasLoggedEntries, true);
});

test('pickTopWeeklyDeals skips deals whose saving equals their effective price', () => {
  const deals = pickTopWeeklyDeals(
    [
      makeProduct({
        id: 'bogo-1',
        name: 'Coffee Beans 1kg',
        category: 'hot',
        store: 'checkers',
        price: 417.99,
        combo: {
          isCombo: false,
          packQty: 1,
          unitPrice: 417.99,
          saving: 417.99,
          regularPrice: 835.98,
          bestChoice: 'single',
          badgeText: 'Save R417.99',
          detailText: '',
        },
      }),
      makeProduct({
        id: 'real-1',
        name: 'Olive Oil 750ml',
        category: 'pantry',
        store: 'checkers',
        price: 99.99,
        combo: {
          isCombo: false,
          packQty: 1,
          unitPrice: 99.99,
          saving: 30,
          regularPrice: 129.99,
          bestChoice: 'single',
          badgeText: 'Save R30',
          detailText: '',
        },
      }),
    ],
    ['xtra'],
    null,
    5
  );

  assert.equal(deals.length, 1);
  assert.equal(deals[0].product.id, 'real-1');
});

