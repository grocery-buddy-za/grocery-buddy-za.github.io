import assert from 'node:assert/strict';
import test from 'node:test';
import {classifyDealTiming, getShopFreshness} from './format';
import {indexCatalogue} from './matcher';
import {
  buildCrossStoreIndex,
  findCheaperStoreAlternative,
  getProductDiscountInfo,
  isProductMatchingWatchedList,
  matchesTimingFilter,
  sortSpecialsProducts,
} from './specialsDeals';
import type {RawCataloguePayload} from '../types/grocery';

const SAMPLE_PAYLOAD: RawCataloguePayload = {
  updated: '2026-12-05',
  shops: {
    shoprite: {
      validFrom: '2026-11-23',
      validUntil: '2026-12-06',
      items: [
        {
          name: 'Philips 4.1L Airfryer',
          price: 1299.99,
          cardPrice: 899.99,
          card: 'xtra',
          validUntil: '2026-12-27',
        },
        {
          name: 'Clover Full Cream Milk 2L',
          price: 39.99,
          cardPrice: 34.99,
          card: 'xtra',
        },
        {
          name: 'Weet-Bix Wheat Biscuits 450g',
          price: 99,
          card: 'xtra',
          multiBuy: {
            qty: 3,
            bundlePrice: 99,
            singlePrice: 39.99,
          },
          combo: {
            packQty: 3,
            singleEst: 119.97,
          },
        },
      ],
    },
    checkers: {
      validFrom: '2026-11-23',
      validUntil: '2026-12-06',
      items: [
        {
          name: 'Clover Full Cream Milk 2L',
          price: 29.99,
        },
        {
          name: 'Clover Low Fat Milk 2L',
          price: 24.99,
        },
      ],
    },
    pnp: {
      validFrom: '2026-11-30',
      validUntil: '2026-12-13',
      items: [
        {
          name: 'Koo Baked Beans In Tomato Sauce 410g',
          price: 14.99,
          combo: {packQty: 1, singleEst: 19.99},
        },
      ],
    },
    woolworths: {
      validFrom: '2026-11-23',
      validUntil: '2026-12-06',
      items: [],
    },
    makro: {
      validFrom: '2026-12-01',
      validUntil: '2026-12-15',
      items: [],
    },
  },
};

test('getProductDiscountInfo calculates card, wasPrice, and multiBuy discounts', () => {
  const {products} = indexCatalogue(SAMPLE_PAYLOAD, 'seed');
  const airfryer = products.find((p) => p.name.includes('Airfryer'))!;
  const beans = products.find((p) => p.name.includes('Baked Beans'))!;
  const weetbix = products.find((p) => p.name.includes('Weet-Bix'))!;

  const airfryerDisc = getProductDiscountInfo(airfryer, ['xtra']);
  assert.equal(airfryerDisc.hasDiscount, true);
  assert.equal(airfryerDisc.savingAmount, 400);
  assert.equal(airfryerDisc.pctOff, 31);
  assert.equal(airfryerDisc.wasPrice, 1299.99);

  // Without Xtra card, card-only discount does not apply
  const airfryerNoCard = getProductDiscountInfo(airfryer, []);
  assert.equal(airfryerNoCard.hasDiscount, false);

  const beansDisc = getProductDiscountInfo(beans, []);
  assert.equal(beansDisc.hasDiscount, true);
  assert.equal(beansDisc.savingAmount, 5);
  assert.equal(beansDisc.pctOff, 25);

  const weetbixDisc = getProductDiscountInfo(weetbix, ['xtra']);
  assert.equal(weetbixDisc.hasDiscount, true);
  assert.equal(weetbixDisc.savingAmount, 20.97);
  assert.equal(weetbixDisc.pctOff, 17);
  assert.equal(weetbixDisc.isMultiBuy, true);
});

test('sortSpecialsProducts orders by biggest Rand savings and biggest % off', () => {
  const {products} = indexCatalogue(SAMPLE_PAYLOAD, 'seed');

  const bySaving = sortSpecialsProducts(products, 'v', ['xtra', 'smart_shopper']);
  assert.equal(bySaving[0].name, 'Philips 4.1L Airfryer');
  assert.equal(bySaving[1].name, 'Weet-Bix Wheat Biscuits 450g');

  const byPct = sortSpecialsProducts(products, 'd-pct', ['xtra', 'smart_shopper']);
  assert.equal(byPct[0].name, 'Philips 4.1L Airfryer');
  assert.equal(byPct[1].name, 'Koo Baked Beans In Tomato Sauce 410g');
});

test('per-item validUntil overrides shopMeta validUntil and classifies deal timing', () => {
  const {products, meta} = indexCatalogue(SAMPLE_PAYLOAD, 'seed');
  const airfryer = products.find((p) => p.name.includes('Airfryer'))!;
  const milk = products.find(
    (p) => p.store === 'shoprite' && p.name.includes('Clover Full Cream Milk')
  )!;

  const airfryerFresh = getShopFreshness(
    meta.shops.shoprite,
    airfryer,
    '2026-12-05'
  );
  assert.equal(airfryerFresh.validUntil, '2026-12-27');
  assert.equal(airfryerFresh.expiringSoon, false);
  assert.equal(airfryerFresh.daysLeft, 22);
  assert.equal(classifyDealTiming(airfryerFresh), 'extended');

  const milkFresh = getShopFreshness(meta.shops.shoprite, milk, '2026-12-05');
  assert.equal(milkFresh.validUntil, '2026-12-06');
  assert.equal(milkFresh.expiringSoon, true);
  assert.equal(milkFresh.daysLeft, 1);
  assert.equal(classifyDealTiming(milkFresh), 'ending_soon');

  assert.equal(
    matchesTimingFilter(airfryer, 'extended', meta, '2026-12-05'),
    true
  );
  assert.equal(
    matchesTimingFilter(airfryer, 'ending_soon', meta, '2026-12-05'),
    false
  );
  assert.equal(
    matchesTimingFilter(milk, 'ending_soon', meta, '2026-12-05'),
    true
  );
});

test('buildCrossStoreIndex and findCheaperStoreAlternative match strictly without variant false positives', () => {
  const {products, meta} = indexCatalogue(SAMPLE_PAYLOAD, 'seed');
  const index = buildCrossStoreIndex(products, ['xtra'], meta, '2026-12-05');

  const shopriteMilk = products.find(
    (p) => p.store === 'shoprite' && p.name === 'Clover Full Cream Milk 2L'
  )!;
  const alt = findCheaperStoreAlternative(shopriteMilk, index, ['xtra']);
  assert.ok(alt);
  assert.equal(alt.store, 'checkers');
  // Checkers Full Cream Milk is R29.99 vs Shoprite R34.99 (must NOT pick Low Fat R24.99!)
  assert.equal(alt.product.name, 'Clover Full Cream Milk 2L');
  assert.equal(alt.targetUnitPrice, 29.99);
  assert.equal(alt.savingPerUnit, 5);
});

test('isProductMatchingWatchedList filters specials to watched queries', () => {
  const {products} = indexCatalogue(SAMPLE_PAYLOAD, 'seed');
  const watched = [
    {id: 'w1', query: 'clover full cream', createdAt: 1},
    {id: 'w2', query: 'airfryer', createdAt: 2},
  ];
  const matched = products.filter((p) => isProductMatchingWatchedList(p, watched));
  assert.equal(matched.length, 3);
  assert.ok(matched.every((m) => m.lowerName.includes('milk') || m.lowerName.includes('airfryer')));
});
