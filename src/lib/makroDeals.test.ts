import test from 'node:test';
import assert from 'node:assert/strict';
import {
  convertMakroRow,
  extractMakroPromoName,
  isMakroBackToSchoolPromo,
  MAKRO_BACK_TO_SCHOOL_VALID_UNTIL,
  MAKRO_DEFAULT_VALID_UNTIL,
  mergeMissingMakroItems,
  normalizeMakroNameKey,
  parseMakroSalePrice,
  resolveMakroItemValidUntil,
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

test('Makro promo constants and promoName helpers capture explicit promo metadata only', () => {
  assert.equal(MAKRO_DEFAULT_VALID_UNTIL, '2026-12-28');
  assert.equal(MAKRO_BACK_TO_SCHOOL_VALID_UNTIL, '2027-02-07');

  assert.equal(
    extractMakroPromoName({promo_name: '  Back  to   School 2027  '}),
    'Back to School 2027'
  );
  assert.equal(extractMakroPromoName({campaign: 'Back-to-School Essentials'}), 'Back-to-School Essentials');
  assert.equal(extractMakroPromoName({product_name: 'Back to School Backpack'}), '');

  assert.equal(isMakroBackToSchoolPromo('Back to School'), true);
  assert.equal(isMakroBackToSchoolPromo('Makro Back-to-School 2027'), true);
  assert.equal(isMakroBackToSchoolPromo('Summer Deals'), false);
  assert.equal(isMakroBackToSchoolPromo(''), false);
  assert.equal(isMakroBackToSchoolPromo(undefined), false);
});

test('resolveMakroItemValidUntil and convertMakroRow never guess back-to-school from product names', () => {
  // Product name mentions "School Backpack" but no promo name -> no item validUntil
  const guessed = convertMakroRow({
    store: 'Makro',
    product_name: 'Back to School Backpack 25L',
    regular_price: 299.0,
  });
  assert.equal(guessed?.promoName, undefined);
  assert.equal(guessed?.validUntil, undefined);

  // Other promo name -> saves promoName, leaves validUntil unset (falls back to shop 2026-12-28)
  const otherPromo = convertMakroRow({
    store: 'Makro',
    product_name: 'School Shoes Black Size 6',
    regular_price: 349.0,
    promo_name: 'Festive Clearance',
  });
  assert.equal(otherPromo?.promoName, 'Festive Clearance');
  assert.equal(otherPromo?.validUntil, undefined);

  // Explicit back-to-school promo -> saves promoName and assigns 2027-02-07
  const bts = convertMakroRow({
    store: 'Makro',
    product_name: 'Bantex Lever Arch File A4',
    regular_price: 49.95,
    promotion: 'Back-to-School Promo',
  });
  assert.equal(bts?.promoName, 'Back-to-School Promo');
  assert.equal(bts?.validUntil, '2027-02-07');

  // Explicit validUntil overrides promo default, while invalid date falls back to promo rule
  assert.equal(
    resolveMakroItemValidUntil({
      promo_name: 'Back to School',
      valid_until: '2027-01-31',
    }),
    '2027-01-31'
  );
  assert.equal(
    resolveMakroItemValidUntil({
      promo_name: 'Back to School',
      validUntil: 'not-a-date',
    }),
    '2027-02-07'
  );
});
