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
  indexSplitCatalogue,
  mergeCategoryChunk,
  parsePackCount,
  parseSingleQuery,
  parseSize,
  searchSingleItemComparison,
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
