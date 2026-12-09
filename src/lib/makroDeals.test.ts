import test from 'node:test';
import assert from 'node:assert/strict';
import {
  convertMakroRow,
  mergeMissingMakroItems,
  normalizeMakroNameKey,
  parseMakroSalePrice,
} from './makroDeals';
import type {RawCatalogueItem} from '../types/grocery';

test('normalizeMakroNameKey absorbs hyphens, apostrophes, and unit spacing', () => {
  assert.equal(
    normalizeMakroNameKey('Bakers Choc O Break Cream Sandwich Biscuit 125 g'),
    normalizeMakroNameKey('Bakers Choc-O-Break Cream Sandwich Biscuit 125g')
  );
  assert.equal(
    normalizeMakroNameKey("Mrs Ball's Chutney 470 g"),
    normalizeMakroNameKey('MRS BALL’S Chutney 470 g')
  );
});

test('parseMakroSalePrice returns valid sale price only when strictly lower than regular_price', () => {
  assert.equal(parseMakroSalePrice('Sale: R31.95', 41.95), 31.95);
  assert.equal(parseMakroSalePrice('sale: r 169.95', 181.95), 169.95);
  assert.equal(parseMakroSalePrice('Sale: R41.95', 41.95), null);
  assert.equal(parseMakroSalePrice('Sale: R50.00', 41.95), null);
  assert.equal(parseMakroSalePrice('Sale: R0.00', 41.95), null);
  assert.equal(parseMakroSalePrice(undefined, 41.95), null);
});

test('convertMakroRow matches Makro catalogue schema for regular and sale rows', () => {
  assert.deepEqual(
    convertMakroRow({
      store: 'Makro',
      product_name: 'CEREBOS Table Iodized Salt 500 g',
      regular_price: 12.95,
    }),
    {
      name: 'CEREBOS Table Iodized Salt 500 g',
      price: 12.95,
      combo: {packQty: 1, singleEst: 12.95, note: ''},
    }
  );

  assert.deepEqual(
    convertMakroRow({
      store: 'Makro',
      product_name: 'Rajah Flavourful and Mild Curry Powder 200 g',
      regular_price: 41.95,
      combo_sales_bonus: 'Sale: R31.95',
    }),
    {
      name: 'Rajah Flavourful and Mild Curry Powder 200 g',
      price: 31.95,
      combo: {packQty: 1, singleEst: 41.95, note: ''},
    }
  );
});

test('mergeMissingMakroItems leaves existing items untouched and inserts only missing items', () => {
  const existingItem: RawCatalogueItem = {
    name: 'Bakers Choc O Break Cream Sandwich Biscuit 125 g',
    price: 21.95,
    combo: {packQty: 1, singleEst: 24.95, note: ''},
  };
  const existingSnapshot = structuredClone(existingItem);
  const existing: RawCatalogueItem[] = [existingItem];

  const result = mergeMissingMakroItems(existing, [
    // Exact or punctuation-equivalent existing item — must be ignored
    {
      store: 'Makro',
      product_name: 'Bakers Choc-O-Break Cream Sandwich Biscuit 125 g',
      regular_price: 99.95,
      combo_sales_bonus: 'Sale: R15.00',
    },
    // Missing item duplicated with higher and lower prices — keep lowest
    {
      store: 'Makro',
      product_name: 'CEREBOS Table Iodized Salt 500 g',
      regular_price: 33.95,
    },
    {
      store: 'Makro',
      product_name: 'CEREBOS Table Iodized Salt 500 g',
      regular_price: 12.95,
    },
    // Missing sale item
    {
      store: 'Makro',
      product_name: 'Rajah Hot Curry Powder 200 g',
      regular_price: 41.95,
      combo_sales_bonus: 'Sale: R31.95',
    },
    // Invalid row (price <= 0)
    {
      store: 'Makro',
      product_name: 'Broken Price Item',
      regular_price: 0,
    },
  ]);

  assert.equal(result.items.length, 3);
  assert.deepEqual(result.items[0], existingSnapshot);
  assert.equal(result.addedItems.length, 2);
  assert.equal(result.addedItems[0].name, 'CEREBOS Table Iodized Salt 500 g');
  assert.equal(result.addedItems[0].price, 12.95);
  assert.equal(result.addedItems[1].name, 'Rajah Hot Curry Powder 200 g');
  assert.equal(result.addedItems[1].price, 31.95);
  assert.equal(result.addedItems[1].combo.singleEst, 41.95);
  assert.deepEqual(result.stats, {
    existingCount: 1,
    rawRowCount: 5,
    skippedInvalid: 1,
    skippedExisting: 1,
    dedupedIncoming: 1,
    addedCount: 2,
    addedWithSale: 1,
  });
});
