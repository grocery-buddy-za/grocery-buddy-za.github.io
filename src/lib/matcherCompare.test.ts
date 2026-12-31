import test from 'node:test';
import assert from 'node:assert/strict';
import {
  compareOffersByValue,
  compareShopsForNeeds,
  computeComboInfo,
  computeProductCostForQty,
  computeUnitPrice,
  getMultiBuyNudge,
  getProductSavingAmount,
  indexCatalogue,
  indexCatalogueAsync,
  indexSplitCatalogue,
  indexSplitCatalogueAsync,
  matchShoppingList,
  mergeCategoryChunk,
  parsePackCount,
  parseSingleQuery,
  parseSize,
  searchSingleItemComparison,
  smartFillUnderBudget,
  sortSingleItemOffersByMode,
} from './matcher';
import type {ListNeed, RawCataloguePayload} from '../types/grocery';

function makeCatalogue(shops: Partial<RawCataloguePayload['shops']>) {
  return indexCatalogue(
    {updated: '2026-12-07', shops: shops as RawCataloguePayload['shops']},
    'network',
    Date.now()
  ).products;
}

test('parseSingleQuery preserves multipack sizes (6 x 1L, 1L x 6) instead of stripping as qty', () => {
  const q1 = parseSingleQuery('6 x 1L milk');
  assert.equal(q1.qty, 1);
  assert.deepEqual(q1.wantSize, {base: 6000, vol: true, packCount: 6});
  assert.deepEqual(q1.tokens, ['milk']);

  const q2 = parseSingleQuery('milk 1L x 6');
  assert.equal(q2.qty, 1);
  assert.deepEqual(q2.wantSize, {base: 6000, vol: true, packCount: 6});
  assert.deepEqual(q2.tokens, ['milk']);

  const q3 = parseSingleQuery('2 x 6 x 1L milk');
  assert.equal(q3.qty, 2);
  assert.deepEqual(q3.wantSize, {base: 6000, vol: true, packCount: 6});
  assert.deepEqual(q3.tokens, ['milk']);

  const q4 = parseSingleQuery('3 x albany bread');
  assert.equal(q4.qty, 3);
  assert.equal(q4.wantSize, null);
  assert.deepEqual(q4.tokens, ['albany', 'bread']);

  const q5 = parseSingleQuery('6x330ml savanna');
  assert.equal(q5.qty, 1);
  assert.deepEqual(q5.wantSize, {base: 1980, vol: true, packCount: 6});
  assert.deepEqual(q5.tokens, ['savanna']);
});

test('computeUnitPrice scales multi-buy bundles on multipacks without double-counting echoed shrink-packs', () => {
  // Explicit multi-buy on a 6-pack: Buy 2 × (6 × 300ml) = 3600ml for R108 -> R3.00 / 100ml
  const name = 'Coca-Cola 6 x 300ml (Buy 2)';
  const size = parseSize(name);
  const up = computeUnitPrice(
    name,
    108,
    108,
    size,
    {qty: 2, bundlePrice: 108, singlePrice: 60},
    null
  );
  assert.equal(up?.totalQuantity, 3600);
  assert.equal(up?.unitCost, 3);

  // Echoed single shrink-pack (no "buy 6" wording): 6 x 1L = 6000ml for R96 -> R1.60 / 100ml
  const milkName = 'Clover UHT Milk 6 x 1L';
  const milkSize = parseSize(milkName);
  const milkUp = computeUnitPrice(
    milkName,
    96,
    96,
    milkSize,
    {qty: 6, bundlePrice: 96, singlePrice: 20},
    null
  );
  assert.equal(milkUp?.totalQuantity, 6000);
  assert.equal(milkUp?.unitCost, 1.6);

  // Count-based multi-buy multipack: Buy 2 × 9-pack rolls = 18 rolls for R144 -> R8.00 / item
  const tpName = 'Baby Soft Toilet Paper 9 Pack (Buy 2)';
  const tpUp = computeUnitPrice(
    tpName,
    144,
    144,
    null,
    {qty: 2, bundlePrice: 144, singlePrice: 80},
    parsePackCount(tpName)
  );
  assert.equal(tpUp?.totalQuantity, 18);
  assert.equal(tpUp?.unitCost, 8);
});

test('searchSingleItemComparison matches 6 x 1L pack ahead of 1L single or 6L bulk bottle', () => {
  const products = makeCatalogue({
    checkers: {
      validFrom: '2026-12-01',
      validUntil: '2026-12-27',
      items: [
        {name: 'Clover Full Cream UHT Milk 1L', price: 22.99},
        {name: 'Clover Full Cream UHT Milk 6 x 1L', price: 99.99},
      ],
    },
    pnp: {
      validFrom: '2026-12-01',
      validUntil: '2026-12-27',
      items: [
        {name: 'Clover Full Cream UHT Milk 6L', price: 104.99},
        {name: 'Clover Full Cream UHT Milk 6 x 1L', price: 94.99},
      ],
    },
  });

  const res = searchSingleItemComparison('6 x 1L clover milk', products);
  assert.ok(res);
  assert.equal(res.cheapestProduct?.store, 'pnp');
  assert.equal(res.cheapestProduct?.name, 'Clover Full Cream UHT Milk 6 x 1L');
  const checkersRow = res.perStore.find((r) => r.store === 'checkers');
  assert.equal(checkersRow?.best?.name, 'Clover Full Cream UHT Milk 6 x 1L');
});

test('compareOffersByValue never compares R/100ml against R/item or unsized raw price', () => {
  const products = makeCatalogue({
    checkers: {
      validFrom: '2026-12-01',
      validUntil: '2026-12-27',
      items: [{name: 'Brand Honey Liquid 500ml', price: 50}], // R10 / 100ml
    },
    pnp: {
      validFrom: '2026-12-01',
      validUntil: '2026-12-27',
      items: [{name: 'Brand Honey Liquid 500ml', price: 45}], // R9 / 100ml
    },
    shoprite: {
      validFrom: '2026-12-01',
      validUntil: '2026-12-27',
      items: [{name: 'Brand Honey Liquid 12 Pack', price: 60}], // R5 / item (smaller number, different metric!)
    },
  });

  const [checkers, pnp, shoprite] = products;
  // With preferredKind='volume', volume offers beat incompatible 'count' metric even though 5 < 9
  assert.ok(compareOffersByValue(pnp, shoprite, undefined, 'volume') < 0);
  // Without preferredKind, incompatible metrics fall back to single-unit price (R45 < R60)
  assert.ok(compareOffersByValue(pnp, shoprite) < 0);
  // Same metric compares unit cost (R9/100ml < R10/100ml)
  assert.ok(compareOffersByValue(pnp, checkers, undefined, 'volume') < 0);

  const res = searchSingleItemComparison('Brand Honey Liquid', products);
  assert.equal(res?.cheapestProduct?.store, 'pnp');
});

test('computeComboInfo and deriveMultiBuy never fabricate 18% savings or mark pack-of-N cartons as combos', () => {
  // Missing singleEst on combo with packQty > 1
  const missingEst = computeComboInfo({
    name: 'Simba Chips 120g Buy 2',
    price: 40,
    combo: {packQty: 2, note: 'Buy 2 for R40'},
  });
  assert.equal(missingEst.isCombo, true);
  assert.equal(missingEst.saving, 0);
  assert.equal(missingEst.regularPrice, undefined);
  assert.equal(missingEst.badgeText, 'Combo (2x)');

  // Ordinary "Pack of 6" carton is NOT a combo
  const carton = computeComboInfo({name: 'Free Range Eggs Pack of 6', price: 29.99});
  assert.equal(carton.isCombo, false);
  assert.equal(carton.saving, 0);

  // "Buy 2" in name without singleEst produces saving === 0 and plain singlePrice = price / qty
  const products = makeCatalogue({
    checkers: {
      validFrom: '2026-12-01',
      validUntil: '2026-12-27',
      items: [{name: 'Buy 2 Albany Brown Bread 700g', price: 32}],
    },
  });
  const bread = products[0];
  assert.equal(bread.combo.saving, 0);
  assert.equal(bread.combo.badgeText, 'Multi-buy (2x)');
  assert.equal(bread.multiBuy?.singlePrice, 16);
});

test('computeProductCostForQty guards single-unit cardPrice on multi-buys and zeroes cardSaved on non-card deals', () => {
  const products = makeCatalogue({
    checkers: {
      validFrom: '2026-12-01',
      validUntil: '2026-12-27',
      items: [
        // Scraped per-each cardPrice (25) <= singlePrice (30) must NOT replace bundlePrice (50)
        {
          name: 'Simba Chips 120g (2 for R50)',
          price: 50,
          card: 'xtra',
          cardPrice: 25,
          multiBuy: {qty: 2, bundlePrice: 50, singlePrice: 30},
        },
        // Genuine bundle cardPrice (44) > singlePrice (30) SHOULD replace bundlePrice (50)
        {
          name: 'Lays Chips 120g (2 for R50, Card R44)',
          price: 50,
          card: 'xtra',
          cardPrice: 44,
          multiBuy: {qty: 2, bundlePrice: 50, singlePrice: 30},
        },
        // Non-card open multi-buy: cardSaved MUST be 0
        {
          name: 'Doritos 145g (2 for R50)',
          price: 50,
          multiBuy: {qty: 2, bundlePrice: 50, singlePrice: 30},
        },
      ],
    },
  });
  const [perEachCard, bundleCard, openMulti] = products;

  const r1 = computeProductCostForQty(perEachCard, 2, ['xtra']);
  assert.equal(r1.cost, 50);
  assert.equal(r1.cardSaved, 10);
  const nudge1 = getMultiBuyNudge(perEachCard, 1, ['xtra']);
  assert.equal(nudge1?.bundlePrice, 50);
  assert.equal(nudge1?.savingVsSingles, 10);

  const r2With = computeProductCostForQty(bundleCard, 2, ['xtra']);
  assert.equal(r2With.cost, 44);
  assert.equal(r2With.cardSaved, 16);
  const r2NoCard = computeProductCostForQty(bundleCard, 2, []);
  assert.equal(r2NoCard.cost, 60);
  assert.equal(r2NoCard.cardSaved, 0);
  assert.equal(r2NoCard.potentialCardSaving, 16);

  const r3 = computeProductCostForQty(openMulti, 2, ['xtra']);
  assert.equal(r3.cost, 50);
  assert.equal(r3.cardSaved, 0);
  assert.equal(r3.multiBuyApplied, true);
});

test('getProductSavingAmount respects ownedCards and counts verified Dis-Chem singleEst promos', () => {
  const products = makeCatalogue({
    checkers: {
      validFrom: '2026-12-01',
      validUntil: '2026-12-27',
      items: [
        {name: 'Jacobs Coffee 200g', price: 149.99, card: 'xtra', cardPrice: 109.99},
        {
          name: 'Oros 2L',
          price: 80,
          card: 'xtra',
          multiBuy: {qty: 2, bundlePrice: 80, singlePrice: 48},
        },
      ],
    },
    dischem: {
      validFrom: '2026-12-01',
      validUntil: '2026-12-27',
      items: [
        {
          name: 'Nivea Body Lotion 400ml',
          price: 59.95,
          combo: {packQty: 1, singleEst: 89.95, note: 'Save R30'},
        },
      ],
    },
  });
  const [coffee, oros, lotion] = products;

  assert.equal(getProductSavingAmount(coffee, ['xtra']), 40);
  assert.equal(getProductSavingAmount(coffee, []), 0);
  assert.equal(getProductSavingAmount(oros, ['xtra']), 16);
  assert.equal(getProductSavingAmount(oros, []), 0);
  assert.equal(getProductSavingAmount(lotion, []), 30);
});

test('compareShopsForNeeds and searchSingleItemComparison keep loyalty savings free of vsDearest and unreached multi-buys', () => {
  const products = makeCatalogue({
    checkers: {
      validFrom: '2026-12-01',
      validUntil: '2026-12-27',
      items: [
        // Cheaper than PnP (R20 vs R35) with NO loyalty card — vsDearest must NOT inflate loyaltySaved or xtraSavingsAmount
        {name: 'Tastic Rice 1kg', price: 20},
        // Xtra multi-buy: qty = 1 should NOT earn bundle saving
        {
          name: 'Koo Baked Beans 410g',
          price: 30,
          card: 'xtra',
          multiBuy: {qty: 2, bundlePrice: 30, singlePrice: 18},
          combo: {packQty: 2, singleEst: 36, note: '2 for R30'},
        },
      ],
    },
    pnp: {
      validFrom: '2026-12-01',
      validUntil: '2026-12-27',
      items: [
        {name: 'Tastic Rice 1kg', price: 35},
        {name: 'Koo Baked Beans 410g', price: 19, card: 'smart_shopper', cardPrice: 15},
      ],
    },
    dischem: {
      validFrom: '2026-12-01',
      validUntil: '2026-12-27',
      items: [
        {
          name: 'Tastic Rice 1kg',
          price: 24,
          combo: {packQty: 1, singleEst: 30, note: 'Save R6'},
        },
      ],
    },
  });

  const byId = new Map(products.map((p) => [p.id, p]));
  const [cRice, cBeans, pRice, pBeans, dRice] = products;
  const needs: ListNeed[] = [
    {
      id: 'n1',
      need: 'Tastic Rice 1kg',
      raw: 'Tastic Rice 1kg',
      qty: 1,
      picks: {checkers: cRice.id, pnp: pRice.id, dischem: dRice.id},
    },
    {
      id: 'n2',
      need: 'Koo Baked Beans 410g',
      raw: 'Koo Baked Beans 410g',
      qty: 1,
      picks: {checkers: cBeans.id, pnp: pBeans.id},
    },
  ];

  const cmp = compareShopsForNeeds(needs, byId, products, ['xtra', 'smart_shopper']);
  const cRow = cmp.rows.find((r) => r.store === 'checkers');
  const pRow = cmp.rows.find((r) => r.store === 'pnp');
  const dRow = cmp.rows.find((r) => r.store === 'dischem');
  assert.equal(cRow?.loyaltySaved, 0);
  assert.deepEqual(cRow?.comboWins, []);
  assert.equal(pRow?.loyaltySaved, 4);
  assert.equal(dRow?.loyaltySaved, 6);

  // Single-item search: Checkers is cheaper than PnP by R15 (vsDearest), not via Xtra Savings card
  const riceSearch = searchSingleItemComparison('Tastic Rice 1kg', products, ['xtra', 'smart_shopper']);
  assert.equal(riceSearch?.saveVsDearest, 15);
  assert.equal(riceSearch?.xtraSavingsAmount, 0);
  assert.equal(riceSearch?.smartShopperAmount, 0);

  // Single-item search with real card discounts
  const beansSearch = searchSingleItemComparison('Koo Baked Beans 410g', products, ['xtra', 'smart_shopper']);
  assert.equal(beansSearch?.xtraSavingsAmount, 6);
  assert.equal(beansSearch?.smartShopperAmount, 4);
});

test('per-item validUntil is preserved across indexCatalogue, indexSplitCatalogue, and mergeCategoryChunk', () => {
  const fromRaw = makeCatalogue({
    shoprite: {
      validFrom: '2026-11-23',
      validUntil: '2026-12-06',
      items: [
        {name: 'Extended Air Fryer 5L', price: 899, validUntil: '2026-12-27'},
        {name: 'Bad Date Bread 700g', price: 18, validUntil: 'invalid'},
      ],
    },
  });
  assert.equal(fromRaw[0].validUntil, '2026-12-27');
  assert.equal(fromRaw[1].validUntil, undefined);

  const split = indexSplitCatalogue(
    {
      v: 3,
      updated: '2026-12-07',
      totalItems: 1,
      shops: {
        shoprite: {validFrom: '2026-11-23', validUntil: '2026-12-06', itemCount: 1},
      } as unknown as Record<import('../types/grocery').ShopKey, import('../types/grocery').ShopMeta>,
      categoryCounts: {} as Record<import('../types/grocery').CategoryKey, number>,
      items: [
        {
          id: 'shoprite-0',
          name: 'Extended Air Fryer 5L',
          price: 899,
          store: 'shoprite',
          category: 'appliances',
          validUntil: '2026-12-27',
        },
      ],
    },
    'network'
  );
  assert.equal(split.products[0].validUntil, '2026-12-27');

  const merged = mergeCategoryChunk(split.products, {
    v: 3,
    updated: '2026-12-07',
    category: 'appliances',
    items: [
      {
        id: 'shoprite-0',
        name: 'Extended Air Fryer 5L',
        price: 899,
        store: 'shoprite',
        category: 'appliances',
        image: '/img/airfryer.webp',
      },
    ],
  });
  assert.equal(merged[0].validUntil, '2026-12-27');
  assert.equal(merged[0].image, '/img/airfryer.webp');
});

test('computeProductCostForQty handles multi-buy bundle thresholds across quantities 1 to 4', () => {
  const [beans] = makeCatalogue({
    checkers: {
      validFrom: '2026-12-01',
      validUntil: '2026-12-20',
      items: [
        {
          name: 'Koo Baked Beans 410g',
          price: 17.5,
          multiBuy: {qty: 2, bundlePrice: 35, singlePrice: 20},
        },
      ],
    },
  });

  // qty 1 -> 1 x R20 singlePrice (bundle not reached)
  assert.deepEqual(computeProductCostForQty(beans, 1, []), {
    cost: 20,
    cardSaved: 0,
    potentialCardSaving: 0,
    multiBuyApplied: false,
  });
  // qty 2 -> 1 bundle at R35
  assert.deepEqual(computeProductCostForQty(beans, 2, []), {
    cost: 35,
    cardSaved: 0,
    potentialCardSaving: 0,
    multiBuyApplied: true,
  });
  // qty 3 -> 1 bundle (R35) + 1 single (R20) = R55
  assert.equal(computeProductCostForQty(beans, 3, []).cost, 55);
  // qty 4 -> 2 bundles (R70)
  assert.equal(computeProductCostForQty(beans, 4, []).cost, 70);
});

test('smartFillUnderBudget trims quantities and swaps to smaller packs before dropping core staples', () => {
  const products = makeCatalogue({
    checkers: {
      validFrom: '2026-12-01',
      validUntil: '2026-12-20',
      items: [
        {name: 'Selati White Sugar 2.5kg', price: 65},
        {name: 'Selati White Sugar 1kg', price: 32},
        {name: 'Albany White Bread 700g', price: 19},
        {name: 'Lays Salted Chips 120g', price: 24},
      ],
    },
  });
  const byId = new Map(products.map((p) => [p.id, p]));
  const [sugar25, _sugar1, bread, chips] = products;

  const needs: ListNeed[] = [
    {
      id: 'n-bread',
      need: 'Albany White Bread 700g',
      raw: 'Albany White Bread 700g',
      qty: 1,
      picks: {checkers: bread.id},
    },
    {
      id: 'n-sugar',
      need: 'white sugar 2.5kg',
      raw: 'white sugar 2.5kg',
      qty: 1,
      picks: {checkers: sugar25.id},
    },
    {
      id: 'n-chips',
      need: 'lays chips 120g',
      raw: 'lays chips 120g',
      qty: 2,
      picks: {checkers: chips.id},
    },
  ];

  // Initial cost: 19 + 65 + 48 = R132. Budget R85 should reduce qty of chips (48 -> 24 => R108)
  // and downsize sugar 2.5kg (65) -> 1kg (32) => R75, keeping core staples intact!
  const filled = smartFillUnderBudget(needs, 85, byId, [], products, 0);
  assert.ok(filled.total <= 85, `Expected total <= 85, got ${filled.total}`);
  assert.equal(filled.order[bread.id], 1);
  assert.ok(filled.downsizedCount >= 1 || filled.swappedCount >= 1);
});

test('matchShoppingList and searchSingleItemComparison preserve strict matching and fuzzy fallback', () => {
  const products = makeCatalogue({
    checkers: {
      validFrom: '2026-12-01',
      validUntil: '2026-12-20',
      items: [
        {name: 'Clover Full Cream Milk 2L', price: 32},
        {name: 'Nivea Body Milk 400ml', price: 59},
        {name: 'Albany Superior White Bread 700g', price: 18},
      ],
    },
    pnp: {
      validFrom: '2026-12-01',
      validUntil: '2026-12-20',
      items: [
        {name: 'Clover Full Cream Milk 2L', price: 34},
        {name: 'Albany Superior Brown Bread 700g', price: 17},
      ],
    },
  });

  const single = searchSingleItemComparison('2l mlik', products, []);
  assert.ok(single);
  assert.equal(single.fuzzyCorrectedQuery, 'milk 2L');
  assert.equal(single.cheapestProduct?.store, 'checkers');

  const {needs, missed} = matchShoppingList('white bread, xyzzy999', products, []);
  assert.equal(needs.length, 1);
  assert.equal(needs[0].picks.checkers, products[2].id);
  assert.deepEqual(missed, ['xyzzy999']);
});

test('indexSplitCatalogueAsync and indexCatalogueAsync match sync indexing and honour cancellation', async () => {
  const splitPayload = {
    v: 1,
    updated: '2026-12-10',
    totalItems: 2,
    shops: {
      checkers: {validFrom: '2026-12-01', validUntil: '2026-12-20', itemCount: 1},
      pnp: {validFrom: '2026-12-01', validUntil: '2026-12-20', itemCount: 1},
    },
    categoryCounts: {dairy: 1, bakery: 1},
    items: [
      {
        id: 'chk-1',
        name: 'Clover Full Cream Milk 2L',
        price: 34.99,
        store: 'checkers' as const,
        category: 'dairy' as const,
      },
      {
        id: 'pnp-1',
        name: 'Albany White Bread 700g',
        price: 18.99,
        store: 'pnp' as const,
        category: 'bakery' as const,
      },
    ],
  } as unknown as Parameters<typeof indexSplitCatalogue>[0];

  const syncSplit = indexSplitCatalogue(splitPayload, 'network', 1700000000000);
  const asyncSplit = await indexSplitCatalogueAsync(
    splitPayload,
    'network',
    1700000000000,
    () => true,
    1
  );
  assert.ok(asyncSplit);
  assert.equal(asyncSplit.products.length, syncSplit.products.length);
  assert.equal(asyncSplit.products[0].id, syncSplit.products[0].id);
  assert.equal(asyncSplit.meta.updated, '2026-12-10');

  const cancelledSplit = await indexSplitCatalogueAsync(
    splitPayload,
    'network',
    1700000000000,
    () => false
  );
  assert.equal(cancelledSplit, null);

  const rawPayload = {
    updated: '2026-12-10',
    shops: {
      checkers: {
        validFrom: '2026-12-01',
        validUntil: '2026-12-20',
        items: [{name: 'Clover Full Cream Milk 2L', price: 34.99}],
      },
    } as RawCataloguePayload['shops'],
  };
  const syncFull = indexCatalogue(rawPayload, 'network', 1700000000000);
  const asyncFull = await indexCatalogueAsync(
    rawPayload,
    'network',
    1700000000000,
    () => true,
    1
  );
  assert.ok(asyncFull);
  assert.equal(asyncFull.products.length, syncFull.products.length);
  assert.equal(asyncFull.products[0].price, 34.99);

  const compactPayload = {
    v: 11,
    updated: '2026-12-16',
    totalItems: 2,
    shops: {
      checkers: {validFrom: '2026-12-01', validUntil: '2026-12-20', itemCount: 1},
      pnp: {validFrom: '2026-12-01', validUntil: '2026-12-20', itemCount: 1},
    },
    categoryCounts: {dairy: 1, pantry: 1},
    stores: ['checkers', 'pnp'],
    categories: ['dairy', 'pantry'],
    rows: [
      [0, 5, 0, 'Clover Full Cream Milk 2L', 34.99],
      [1, 12, 1, 'Koo Baked Beans 410g', 16.99, {cp: 14.99, c: 'smartshopper', vu: '2026-12-20'}],
    ],
  } as unknown as Parameters<typeof indexSplitCatalogue>[0];

  const compactSync = indexSplitCatalogue(compactPayload, 'network', 1700000000000);
  const compactAsync = await indexSplitCatalogueAsync(compactPayload, 'network', 1700000000000);
  assert.ok(compactAsync);
  assert.equal(compactSync.products.length, 2);
  assert.equal(compactAsync.products.length, 2);
  assert.equal(compactSync.products[0].id, 'checkers-5');
  assert.equal(compactSync.products[0].store, 'checkers');
  assert.equal(compactSync.products[1].id, 'pnp-12');
  assert.equal(compactSync.products[1].cardPrice, 14.99);
  assert.equal(compactSync.products[1].validUntil, '2026-12-20');
});

test('sortSingleItemOffersByMode ranks unit price lowest per 100g/100ml ahead of smaller nominal pack', () => {
  const products = makeCatalogue({
    checkers: {
      validFrom: '2026-12-01',
      validUntil: '2026-12-27',
      items: [
        // Smaller total price R30, worse unit cost R3.00/100ml
        {name: 'Clover Milk 1L', price: 30},
        // Bulk 2L at R44 -> R2.20/100ml
        {name: 'Clover Milk 2L', price: 44},
      ],
    },
    pnp: {
      validFrom: '2026-12-01',
      validUntil: '2026-12-27',
      items: [
        // R38 for 1.5L -> R2.53/100ml
        {name: 'Clover Milk 1.5L', price: 38},
      ],
    },
    shoprite: {
      validFrom: '2026-12-01',
      validUntil: '2026-12-27',
      items: [
        // Unsized fallback item R25
        {name: 'Clover Milk Bottle', price: 25},
      ],
    },
  });

  const base = searchSingleItemComparison('clover milk', products, []);
  assert.ok(base);
  // Default 'price' mode has Shoprite unsized R25 (or Checkers R30) first
  const byPrice = sortSingleItemOffersByMode(base, 'price', []);
  assert.equal(byPrice, base);

  // 'unit' mode prefers Checkers (2L = R2.20/100ml), then PnP (1.5L = R2.53/100ml), and keeps unsized after sized
  const byUnit = sortSingleItemOffersByMode(base, 'unit', []);
  assert.equal(byUnit.cheapestProduct?.store, 'checkers');
  assert.equal(byUnit.cheapestProduct?.name, 'Clover Milk 2L');
  const activeStores = byUnit.perStore.filter((r) => Boolean(r.best)).map((r) => r.store);
  assert.deepEqual(activeStores, ['checkers', 'pnp', 'shoprite']);
});

test('indexCatalogue preserves optional fallbackImage without modifying prices or own images', () => {
  const products = makeCatalogue({
    checkers: {
      validFrom: '2026-12-01',
      validUntil: '2026-12-27',
      items: [
        {
          name: 'Clover Milk 2L',
          price: 39.99,
          fallbackImage: 'https://cdn-prd-02.pnp.co.za/milk-2l.jpg',
        },
        {
          name: 'Albany Brown Bread 700g',
          price: 18.99,
          image: '/img/checkers/bread.webp',
          fallbackImage: null,
        },
      ],
    },
  });

  assert.equal(products[0].fallbackImage, 'https://cdn-prd-02.pnp.co.za/milk-2l.jpg');
  assert.equal(products[0].price, 39.99);
  assert.equal(products[1].image, '/img/checkers/bread.webp');
  assert.equal(products[1].fallbackImage, undefined);
});

test('parsePackCount and computeUnitPrice handle N Pack, Pack of N, Ns, and ignore N Ply / Size N', () => {
  const cases: Array<{
    name: string;
    price: number;
    expectedCount: number;
    expectedDisplay: string;
  }> = [
    {
      name: 'Moments 3 Ply Facial Pocket Tissues Single 10 Pack',
      price: 3.99,
      expectedCount: 10,
      expectedDisplay: 'R0.40 / item',
    },
    {
      name: 'Always Pads 8 Pack',
      price: 29.99,
      expectedCount: 8,
      expectedDisplay: 'R3.75 / item',
    },
    {
      name: 'Eggs Large 18s',
      price: 69.99,
      expectedCount: 18,
      expectedDisplay: 'R3.89 / item',
    },
    {
      name: 'Joko Tea Bags 100s',
      price: 39.99,
      expectedCount: 100,
      expectedDisplay: 'R0.40 / item',
    },
    {
      name: 'Pack of 12 Pencils',
      price: 24.0,
      expectedCount: 12,
      expectedDisplay: 'R2.00 / item',
    },
  ];

  for (const c of cases) {
    assert.equal(parsePackCount(c.name), c.expectedCount, c.name);
    const up = computeUnitPrice(c.name, c.price, c.price, parseSize(c.name), null, null);
    assert.ok(up, `Expected unit price for ${c.name}`);
    assert.equal(up.unitKind, 'count', c.name);
    assert.equal(up.totalQuantity, c.expectedCount, c.name);
    assert.equal(up.display, c.expectedDisplay, c.name);
  }

  // Size 3 ignored, 30s parsed as count 30
  assert.equal(parsePackCount('Pampers Nappies Size 3 30s'), 30);
  // N's apostrophe variant
  assert.equal(parsePackCount("Eggs Large 18's"), 18);
  // Standalone N Ply and Size N must NOT be treated as pack counts
  assert.equal(parsePackCount('Soft Tissues 3 Ply'), null);
  assert.equal(parsePackCount('Nappies Size 4'), null);
  // Weight/volume continues to win over pack count
  const milkName = 'Clover Full Cream Milk 2L';
  const milkUp = computeUnitPrice(milkName, 34.0, 34.0, parseSize(milkName), null, null);
  assert.equal(milkUp?.unitKind, 'volume');
  assert.equal(milkUp?.unitMetric, '100ml');
  assert.equal(milkUp?.totalQuantity, 2000);
});

test('indexCatalogue and indexSplitCatalogue skip bare promo placeholders like "Any 2" without a photo', () => {
  const rawProducts = makeCatalogue({
    spar: {
      validFrom: '2026-12-18',
      validUntil: '2026-12-25',
      items: [
        {name: 'Any 2', price: 2},
        {name: 'PnP Matches', price: 1.2},
        {name: 'Any 2 Coca-Cola 2L', price: 44},
        {name: 'Any 2', price: 5, image: '/img/real-promo.webp'},
      ],
    },
  });
  assert.deepEqual(
    rawProducts.map((p) => p.name),
    ['PnP Matches', 'Any 2 Coca-Cola 2L', 'Any 2']
  );

  const split = indexSplitCatalogue(
    {
      v: 1,
      updated: '2026-12-18',
      totalItems: 2,
      shops: {
        spar: {validFrom: '2026-12-18', validUntil: '2026-12-25', itemCount: 2},
      } as unknown as Record<import('../types/grocery').ShopKey, import('../types/grocery').ShopMeta>,
      categoryCounts: {other: 2} as Record<import('../types/grocery').CategoryKey, number>,
      items: [
        {id: 'spar-2063', name: 'Any 2', price: 2, store: 'spar', category: 'other'},
        {id: 'pnp-1', name: 'PnP Matches', price: 1.2, store: 'pnp', category: 'other'},
      ],
    },
    'network'
  );
  assert.deepEqual(
    split.products.map((p) => p.name),
    ['PnP Matches']
  );
});

test('compareShopsForNeeds compares exact required quantity using packs needed and multi-buys', () => {
  const products = makeCatalogue({
    checkers: {
      validFrom: '2026-12-01',
      validUntil: '2026-12-31',
      items: [
        {name: 'Clover Full Cream Milk 2L', price: 39},
        {name: 'Nulaid Large Eggs 18 Pack', price: 62},
      ],
    },
    pnp: {
      validFrom: '2026-12-01',
      validUntil: '2026-12-31',
      items: [
        {
          name: 'Clover Full Cream Milk 1L',
          price: 36,
          multiBuy: {qty: 2, bundlePrice: 36, singlePrice: 20},
        },
        {
          name: 'Nulaid Large Eggs 6 Pack',
          price: 22,
        },
      ],
    },
    spar: {
      validFrom: '2026-12-01',
      validUntil: '2026-12-31',
      items: [
        {name: 'Clover Full Cream Milk 1L', price: 21},
        {
          name: 'Nulaid Large Eggs 6 Pack',
          price: 54,
          multiBuy: {qty: 3, bundlePrice: 54, singlePrice: 22},
        },
      ],
    },
  });

  const byId = new Map(products.map((p) => [p.id, p]));
  const [cMilk, cEggs, pMilk, pEggs, sMilk, sEggs] = products;
  const needs: ListNeed[] = [
    {
      id: 'n-milk',
      need: 'milk 2l',
      raw: 'milk 2l',
      qty: 1,
      picks: {checkers: cMilk.id, pnp: pMilk.id, spar: sMilk.id},
    },
    {
      id: 'n-eggs',
      need: 'eggs 18',
      raw: 'eggs 18',
      qty: 1,
      picks: {checkers: cEggs.id, pnp: pEggs.id, spar: sEggs.id},
    },
  ];

  const cmp = compareShopsForNeeds(needs, byId, products, []);
  const byStore = new Map(cmp.rows.map((r) => [r.store, r]));

  // Checkers: 1×2L (R39) + 1×18s (R62) = R101
  assert.equal(byStore.get('checkers')?.total, 101);
  // PnP: 2×1L multi-buy (R36) + 3×6s (R66) = R102
  assert.equal(byStore.get('pnp')?.total, 102);
  // Spar: 2×1L (R42) + 3×6s multi-buy (R54) = R96
  assert.equal(byStore.get('spar')?.total, 96);
  // Mix total: min(39,36,42) + min(62,66,54) = 36 + 54 = 90
  assert.equal(cmp.mixTotal, 90);
  // Spar wins fairly with all 2 comparable items
  assert.equal(cmp.rows[0].store, 'spar');
});

test('compareShopsForNeeds excludes non-comparable sizes from totals and stops incomplete shops from winning', () => {
  const products = makeCatalogue({
    checkers: {
      validFrom: '2026-12-01',
      validUntil: '2026-12-31',
      items: [
        {name: 'Tastic Rice 2kg', price: 48},
        {name: 'Albany White Bread 700g', price: 18},
      ],
    },
    pnp: {
      validFrom: '2026-12-01',
      validUntil: '2026-12-31',
      items: [
        {name: 'Tastic Rice 2kg', price: 50},
        {name: 'Albany White Bread 700g', price: 19},
      ],
    },
    shoprite: {
      validFrom: '2026-12-01',
      validUntil: '2026-12-31',
      items: [
        // 1.5kg is not a multiple of 2kg -> non-comparable, must NOT be added to total
        {name: 'Tastic Rice 1.5kg', price: 32},
        {name: 'Albany White Bread 700g', price: 15},
      ],
    },
    spar: {
      validFrom: '2026-12-01',
      validUntil: '2026-12-31',
      items: [
        // Unsized item vs 2kg anchor -> non-comparable, must NOT be added to total
        {name: 'Tastic Rice Bag', price: 20},
        {name: 'Albany White Bread 700g', price: 16},
      ],
    },
    woolworths: {
      validFrom: '2026-12-01',
      validUntil: '2026-12-31',
      items: [
        // Missing bread completely, cheaper rice only
        {name: 'Tastic Rice 2kg', price: 40},
      ],
    },
  });

  const byId = new Map(products.map((p) => [p.id, p]));
  const [cRice, cBread, pRice, pBread, shRice, shBread, spRice, spBread, wRice] = products;
  const needs: ListNeed[] = [
    {
      id: 'n-rice',
      need: 'rice 2kg',
      raw: 'rice 2kg',
      qty: 1,
      picks: {
        checkers: cRice.id,
        pnp: pRice.id,
        shoprite: shRice.id,
        spar: spRice.id,
        woolworths: wRice.id,
      },
    },
    {
      id: 'n-bread',
      need: 'bread 700g',
      raw: 'bread 700g',
      qty: 1,
      picks: {
        checkers: cBread.id,
        pnp: pBread.id,
        shoprite: shBread.id,
        spar: spBread.id,
      },
    },
  ];

  const cmp = compareShopsForNeeds(needs, byId, products, []);
  const byStore = new Map(cmp.rows.map((r) => [r.store, r]));

  // Shoprite & Spar exclude non-comparable rice from like-for-like total
  assert.equal(byStore.get('shoprite')?.total, 15);
  assert.equal(byStore.get('shoprite')?.sizeMismatchCount, 1);
  assert.deepEqual(byStore.get('shoprite')?.needsChoice, ['rice 2kg']);
  assert.equal(byStore.get('shoprite')?.matchedCount, 1);

  assert.equal(byStore.get('spar')?.total, 16);
  assert.equal(byStore.get('spar')?.sizeMismatchCount, 1);
  assert.deepEqual(byStore.get('spar')?.needsChoice, ['rice 2kg']);
  assert.equal(byStore.get('spar')?.matchedCount, 1);

  // Woolworths missing bread -> cannot beat complete Checkers / PnP
  assert.equal(byStore.get('woolworths')?.total, 40);
  assert.deepEqual(byStore.get('woolworths')?.missing, ['bread 700g']);

  // Ranking: complete stores (Checkers R66, PnP R69) MUST rank ahead of Shoprite (R15), Spar (R16), Woolworths (R40)
  assert.equal(cmp.rows[0].store, 'checkers');
  assert.equal(cmp.rows[1].store, 'pnp');
  // Mix total uses only comparable offers: min(48,50,40) + min(18,19,15,16) = 40 + 15 = 55
  assert.equal(cmp.mixTotal, 55);
});

test('mergeCategoryChunk adds unseen valid items from an aisle chunk while enriching existing ones', () => {
  const existing = makeCatalogue({
    checkers: {
      validFrom: '2026-12-01',
      validUntil: '2026-12-27',
      items: [{name: 'Clover Fresh Full Cream Milk 2L', price: 39.99}],
    },
  });
  const existingId = existing[0].id;

  const merged = mergeCategoryChunk(existing, {
    v: 3,
    updated: '2026-12-07',
    category: 'dairy',
    items: [
      {
        id: existingId,
        name: 'Clover Fresh Full Cream Milk 2L',
        price: 39.99,
        store: 'checkers',
        category: 'dairy',
        image: '/img/clover-milk-2l.webp',
        sourceCategory: 'Dairy > Fresh Milk',
      },
      {
        id: 'pnp-42',
        name: 'Darling Fresh Full Cream Milk Bottle 2L',
        price: 38.99,
        store: 'pnp',
        category: 'dairy',
        image: '/img/darling-milk-2l.webp',
      },
      {
        id: 'spar-2063',
        name: 'Any 2',
        price: 2,
        store: 'spar',
        category: 'dairy',
      },
    ],
  });

  assert.equal(merged.length, 2, 'Expected existing item plus 1 unseen valid item (invalid placeholder skipped)');
  assert.equal(merged[0].id, existingId);
  assert.equal(merged[0].image, '/img/clover-milk-2l.webp');
  assert.equal(merged[0].sourceCategory, 'Dairy > Fresh Milk');
  assert.equal(merged[1].id, 'pnp-42');
  assert.equal(merged[1].name, 'Darling Fresh Full Cream Milk Bottle 2L');
  assert.equal(merged[1].image, '/img/darling-milk-2l.webp');
  assert.equal(merged[1].category, 'dairy');
});





