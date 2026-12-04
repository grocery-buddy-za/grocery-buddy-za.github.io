import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildPnpCatalogueItems,
  convertPnpDealRow,
  extractPnpDealDateRange,
} from './pnpDeals';

test('convertPnpDealRow handles Smart Shopper card, multiBuy, Sale, and Combo formats', () => {
  const singleCard = convertPnpDealRow({
    product_name: 'AIM 9L Digital Air Fryer',
    regular_price: 999,
    combo_sales_bonus:
      'R899.00 (Smart Shopper card) [valid 2026-11-30 to 2026-12-13]',
  });
  assert.deepEqual(singleCard, {
    name: 'AIM 9L Digital Air Fryer',
    price: 999,
    cardPrice: 899,
    card: 'smart_shopper',
    combo: {
      packQty: 1,
      singleEst: 999,
      note: 'Smart Shopper: R899.00 (reg R999.00)',
    },
  });

  const multiBuy = convertPnpDealRow({
    product_name: "Mama's Pepper Steak Pies 6 Pack",
    regular_price: 149.99,
    combo_sales_bonus:
      '3 For R300.00 (Smart Shopper card) [valid 2026-12-03 to 2026-12-06]',
  });
  assert.deepEqual(multiBuy, {
    name: "Mama's Pepper Steak Pies 6 Pack",
    price: 300,
    card: 'smart_shopper',
    multiBuy: {
      qty: 3,
      bundlePrice: 300,
      singlePrice: 149.99,
      note: 'Smart Shopper: 3 For R300.00 (R149.99 each)',
    },
    combo: {
      packQty: 3,
      singleEst: 449.97,
      note: 'Smart Shopper: 3 For R300.00 (R149.99 each)',
    },
  });

  const saleAndCard = convertPnpDealRow({
    product_name: 'Lancewood Gouda Cheese 600g',
    regular_price: 136.99,
    combo_sales_bonus:
      'Sale: R99.99; R84.99 (Smart Shopper card) [valid 2026-11-30 to 2026-12-06]',
  });
  assert.equal(saleAndCard?.price, 99.99);
  assert.equal(saleAndCard?.cardPrice, 84.99);
  assert.equal(saleAndCard?.card, 'smart_shopper');

  const multiItemComboOnly = convertPnpDealRow({
    product_name: 'PnP White Burger Bun 4 Pack',
    regular_price: 19.99,
    combo_sales_bonus:
      'Combo For R90.00 (Smart Shopper card) [valid 2026-12-04 to 2026-12-04]',
  });
  assert.deepEqual(multiItemComboOnly, {
    name: 'PnP White Burger Bun 4 Pack',
    price: 19.99,
  });

  const spacedPrice = convertPnpDealRow({
    product_name: 'Glenlivet 15yo Single Malt 750ml',
    regular_price: 1149.99,
    combo_sales_bonus:
      'Collectaboks: Buy 1 For R1 145.99 (Smart Shopper card, Collectaboks) [valid 2026-10-27 to 2026-12-06]',
  });
  assert.equal(spacedPrice?.cardPrice, 1145.99);
});

test('buildPnpCatalogueItems deduplicates duplicate product names keeping best unit price', () => {
  const items = buildPnpCatalogueItems([
    {
      product_name: 'Sunlight Original Dishwashing Liquid 750ml',
      regular_price: 29.99,
    },
    {
      product_name: 'Sunlight Original Dishwashing Liquid 750ml',
      regular_price: 36.99,
      combo_sales_bonus: 'R31.99 (Smart Shopper card) [valid 2026-11-30 to 2026-12-13]',
    },
  ]);
  assert.equal(items.length, 1);
  assert.equal(items[0].price, 29.99);
});

test('extractPnpDealDateRange parses valid date range cleanly', () => {
  assert.deepEqual(
    extractPnpDealDateRange(
      'R59.99 (Smart Shopper card) [valid 2026-11-30 to 2026-12-13]'
    ),
    {validFrom: '2026-11-30', validUntil: '2026-12-13'}
  );
  assert.equal(extractPnpDealDateRange('Sale: R31.99'), null);
});
