import assert from 'node:assert/strict';
import test from 'node:test';
import {DEFAULT_DELIVERY_RULES, DEFAULT_FUEL_PREFERENCES} from './deliveryRules';
import {buildTopSplitWhatsAppText, computeTopSplitPlan} from './topSplitPlan';
import type {IndexedProduct, ListNeed, ShopKey} from '../types/grocery';

function makeProduct(id: string, store: ShopKey, name: string, price: number): IndexedProduct {
  return {
    id,
    name,
    lowerName: name.toLowerCase(),
    store,
    category: 'pantry',
    aisleKey: 'pantry-staples',
    price,
    unitLabel: '',
    size: null,
    unitPrice: null,
    combo: {isCombo: false, minQty: 1, label: ''},
    promo: null,
  } as unknown as IndexedProduct;
}

test('computeTopSplitPlan finds best 2-store pair net of delivery fees', () => {
  const byId = new Map<string, IndexedProduct>([
    ['chk-oil', makeProduct('chk-oil', 'checkers', 'Cooking Oil 2L', 120)],
    ['shp-oil', makeProduct('shp-oil', 'shoprite', 'Cooking Oil 2L', 65)],
    ['pnp-oil', makeProduct('pnp-oil', 'pnp', 'Cooking Oil 2L', 110)],
    ['chk-rice', makeProduct('chk-rice', 'checkers', 'Rice 5kg', 70)],
    ['shp-rice', makeProduct('shp-rice', 'shoprite', 'Rice 5kg', 130)],
    ['pnp-rice', makeProduct('pnp-rice', 'pnp', 'Rice 5kg', 120)],
  ]);
  const needs: ListNeed[] = [
    {
      id: 'n1',
      need: 'oil',
      raw: 'oil',
      qty: 1,
      picks: {checkers: 'chk-oil', shoprite: 'shp-oil', pnp: 'pnp-oil'},
    },
    {
      id: 'n2',
      need: 'rice',
      raw: 'rice',
      qty: 1,
      picks: {checkers: 'chk-rice', shoprite: 'shp-rice', pnp: 'pnp-rice'},
    },
  ];

  const plan = computeTopSplitPlan({
    needs,
    byId,
    ownedCards: [],
    mode: 'delivery',
    deliveryRules: DEFAULT_DELIVERY_RULES,
    fuel: DEFAULT_FUEL_PREFERENCES,
  });

  assert.ok(plan.cheapestSingle);
  assert.equal(plan.cheapestSingle.store, 'checkers');
  assert.equal(plan.cheapestSingle.goodsTotal, 190);
  assert.equal(plan.cheapestSingle.tripOrDeliveryCost, 35);
  assert.equal(plan.cheapestSingle.trueCostTotal, 225);

  assert.ok(plan.bestTwoStoreSplit);
  assert.deepEqual(plan.bestTwoStoreSplit.stores, ['checkers', 'shoprite']);
  assert.equal(plan.bestTwoStoreSplit.goodsTotal, 135);
  assert.equal(plan.bestTwoStoreSplit.tripOrDeliveryCost, 70);
  assert.equal(plan.bestTwoStoreSplit.trueCostTotal, 205);
  assert.equal(plan.bestTwoStoreSplit.netSaving, 20);

  const msg = buildTopSplitWhatsAppText(plan, 'Weekly');
  assert.ok(msg.includes('Cheapest single store: Checkers, R225.00'));
  assert.ok(msg.includes('saves R20.00 after delivery'));
});

test('computeTopSplitPlan accounts for free-delivery threshold and fuel distance', () => {
  const byId = new Map<string, IndexedProduct>([
    ['chk-1', makeProduct('chk-1', 'checkers', 'Bulk Maize 10kg', 250)],
    ['shp-1', makeProduct('shp-1', 'shoprite', 'Bulk Maize 10kg', 280)],
    ['chk-2', makeProduct('chk-2', 'checkers', 'Bulk Flour 10kg', 320)],
    ['shp-2', makeProduct('shp-2', 'shoprite', 'Bulk Flour 10kg', 260)],
  ]);
  const needs: ListNeed[] = [
    {id: 'n1', need: 'maize', raw: 'maize', qty: 1, picks: {checkers: 'chk-1', shoprite: 'shp-1'}},
    {id: 'n2', need: 'flour', raw: 'flour', qty: 1, picks: {checkers: 'chk-2', shoprite: 'shp-2'}},
  ];

  const deliveryPlan = computeTopSplitPlan({
    needs,
    byId,
    ownedCards: [],
    mode: 'delivery',
    deliveryRules: DEFAULT_DELIVERY_RULES,
    fuel: DEFAULT_FUEL_PREFERENCES,
  });
  // Shoprite single is R540 (>= R500 free delivery) -> R0 delivery!
  assert.equal(deliveryPlan.cheapestSingle?.store, 'shoprite');
  assert.equal(deliveryPlan.cheapestSingle?.tripOrDeliveryCost, 0);
  assert.equal(deliveryPlan.cheapestSingle?.trueCostTotal, 540);
  // Split is R250+R35 + R260+R35 = R580 -> worse off by R40 after delivery
  assert.equal(deliveryPlan.bestTwoStoreSplit?.netSaving, -40);

  const fuelPlan = computeTopSplitPlan({
    needs,
    byId,
    ownedCards: [],
    mode: 'in_person',
    fuel: DEFAULT_FUEL_PREFERENCES,
    branchDistancesKm: {checkers: 2, shoprite: 2},
  });
  assert.ok(fuelPlan.bestTwoStoreSplit);
  assert.ok(fuelPlan.bestTwoStoreSplit.netSaving > 0);
});

test('computeTopSplitPlan excludes non-comparable sizes and scales packs needed with multi-buys', () => {
  const byId = new Map<string, IndexedProduct>([
    [
      'chk-oil-2l',
      {
        ...makeProduct('chk-oil-2l', 'checkers', 'Cooking Oil 2L', 80),
        size: {base: 2000, vol: true},
      } as IndexedProduct,
    ],
    [
      'shp-oil-750',
      {
        ...makeProduct('shp-oil-750', 'shoprite', 'Cooking Oil 750ml', 35),
        size: {base: 750, vol: true},
      } as IndexedProduct,
    ],
    [
      'chk-rice-5k',
      {
        ...makeProduct('chk-rice-5k', 'checkers', 'Rice 5kg', 110),
        size: {base: 5000, vol: false},
      } as IndexedProduct,
    ],
    [
      'shp-rice-5k',
      {
        ...makeProduct('shp-rice-5k', 'shoprite', 'Rice 5kg', 105),
        size: {base: 5000, vol: false},
      } as IndexedProduct,
    ],
  ]);
  const needs: ListNeed[] = [
    {
      id: 'n-oil',
      need: 'cooking oil 2l',
      raw: 'cooking oil 2l',
      qty: 1,
      picks: {checkers: 'chk-oil-2l', shoprite: 'shp-oil-750'},
    },
    {
      id: 'n-rice',
      need: 'rice 5kg',
      raw: 'rice 5kg',
      qty: 1,
      picks: {checkers: 'chk-rice-5k', shoprite: 'shp-rice-5k'},
    },
  ];

  const plan = computeTopSplitPlan({
    needs,
    byId,
    ownedCards: [],
    mode: 'delivery',
    deliveryRules: DEFAULT_DELIVERY_RULES,
    fuel: DEFAULT_FUEL_PREFERENCES,
  });

  // Checkers covers both comparable items; Shoprite's 750ml oil is NOT comparable to 2L
  assert.equal(plan.cheapestSingle?.store, 'checkers');
  assert.equal(plan.cheapestSingle?.matchedCount, 2);
  assert.equal(plan.cheapestSingle?.goodsTotal, 190);
  // Split can safely pick Checkers 2L oil (R80) + Shoprite 5kg rice (R105), NEVER Shoprite 750ml oil!
  assert.equal(plan.bestTwoStoreSplit?.goodsTotal, 185);
  assert.deepEqual(
    plan.bestTwoStoreSplit?.itemsByStore.checkers.map((i) => i.productId),
    ['chk-oil-2l']
  );

  // Now verify exact packs needed with multi-buy bundle:
  const milkById = new Map<string, IndexedProduct>([
    [
      'chk-milk-2l',
      {
        ...makeProduct('chk-milk-2l', 'checkers', 'Milk 2L', 40),
        size: {base: 2000, vol: true},
      } as IndexedProduct,
    ],
    [
      'pnp-milk-1l',
      {
        ...makeProduct('pnp-milk-1l', 'pnp', 'Milk 1L', 36),
        size: {base: 1000, vol: true},
        multiBuy: {qty: 2, bundlePrice: 36, singlePrice: 20},
        combo: {isCombo: true, packQty: 2, unitPrice: 18, saving: 4, bestChoice: 'combo', badgeText: '', detailText: ''},
      } as IndexedProduct,
    ],
    [
      'chk-bread',
      {
        ...makeProduct('chk-bread', 'checkers', 'Bread 700g', 18),
        size: {base: 700, vol: false},
      } as IndexedProduct,
    ],
    [
      'pnp-bread',
      {
        ...makeProduct('pnp-bread', 'pnp', 'Bread 700g', 20),
        size: {base: 700, vol: false},
      } as IndexedProduct,
    ],
  ]);
  const milkNeeds: ListNeed[] = [
    {id: 'm1', need: 'milk 2l', raw: 'milk 2l', qty: 1, picks: {checkers: 'chk-milk-2l', pnp: 'pnp-milk-1l'}},
    {id: 'm2', need: 'bread 700g', raw: 'bread 700g', qty: 1, picks: {checkers: 'chk-bread', pnp: 'pnp-bread'}},
  ];
  const milkPlan = computeTopSplitPlan({
    needs: milkNeeds,
    byId: milkById,
    ownedCards: [],
    mode: 'in_person',
    fuel: DEFAULT_FUEL_PREFERENCES,
  });

  // PnP scales to 2 packs of 1L = R36 (multi-buy bundle), not 1 pack = R20!
  assert.equal(milkPlan.bestTwoStoreSplit?.itemsByStore.pnp[0].qty, 2);
  assert.equal(milkPlan.bestTwoStoreSplit?.itemsByStore.pnp[0].lineTotal, 36);
  assert.equal(milkPlan.bestTwoStoreSplit?.goodsTotal, 54);
});

