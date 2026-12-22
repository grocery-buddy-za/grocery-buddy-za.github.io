import assert from 'node:assert/strict';
import test from 'node:test';
import type {IndexedProduct, ShopKey} from '../types/grocery';
import {
  PAYDAY_STAPLES,
  buildPaydayBasket,
  buildPaydayWhatsAppText,
  isPaydayWindow,
  paydayBasketTotal,
} from './paydayStaples';

function makeProduct(
  overrides: Partial<IndexedProduct> & {id: string; name: string; store: ShopKey; price: number}
): IndexedProduct {
  return {
    lowerName: overrides.name.toLowerCase(),
    normalizedKey: overrides.name.toLowerCase(),
    cardPrice: overrides.cardPrice ?? overrides.price,
    card: overrides.card ?? null,
    category: 'groceries',
    aisleKey: 'groceries',
    aisle: 'Groceries',
    size: null,
    combo: {isCombo: false, count: 1},
    multiBuy: null,
    unitPrice: null,
    unitDisplay: '',
    url: 'https://example.com',
    ...overrides,
  } as IndexedProduct;
}

test('PAYDAY_STAPLES contains all 12 requested staple queries', () => {
  assert.deepEqual(
    PAYDAY_STAPLES.map((s) => s.query),
    [
      'maize meal 5kg',
      'rice 2kg',
      'cake flour 2.5kg',
      'white sugar 2.5kg',
      'sunflower oil 2l',
      'large eggs 18',
      'long life milk 1l',
      'rooibos tea bags 80',
      'baked beans 410g',
      'pilchards 400g',
      'washing powder 2kg',
      'toothpaste 100ml',
    ]
  );
});

test('isPaydayWindow handles standard range, month-end clamping, and year rollover', () => {
  // Standard payday 25: [23..30]
  assert.equal(isPaydayWindow('2026-06-22', 25, 2, 5), false);
  assert.equal(isPaydayWindow('2026-06-23', 25, 2, 5), true);
  assert.equal(isPaydayWindow('2026-06-25', 25, 2, 5), true);
  assert.equal(isPaydayWindow('2026-06-30', 25, 2, 5), true);
  assert.equal(isPaydayWindow('2026-07-01', 25, 2, 5), false);

  // Month-end clamping: payday 31 in Feb 2026 (non-leap -> Feb 28)
  assert.equal(isPaydayWindow('2026-02-26', 31, 2, 5), true);
  assert.equal(isPaydayWindow('2026-02-28', 31, 2, 5), true);
  assert.equal(isPaydayWindow('2026-03-05', 31, 2, 5), true);
  assert.equal(isPaydayWindow('2026-03-06', 31, 2, 5), false);

  // Leap year Feb 2024 (clamps to Feb 29)
  assert.equal(isPaydayWindow('2024-02-27', 31, 2, 5), true);
  assert.equal(isPaydayWindow('2024-03-05', 31, 2, 5), true);
  assert.equal(isPaydayWindow('2024-03-06', 31, 2, 5), false);

  // Year rollover: payday 1 checked on Dec 30
  assert.equal(isPaydayWindow('2026-12-29', 1, 2, 5), false);
  assert.equal(isPaydayWindow('2026-12-30', 1, 2, 5), true);
  assert.equal(isPaydayWindow('2027-01-06', 1, 2, 5), true);
  assert.equal(isPaydayWindow('2027-01-07', 1, 2, 5), false);

  // Year rollover: payday 31 checked in early Jan
  assert.equal(isPaydayWindow('2027-01-05', 31, 2, 5), true);
  assert.equal(isPaydayWindow('2027-01-06', 31, 2, 5), false);

  // Invalid date returns false
  assert.equal(isPaydayWindow('not-a-date', 25, 2, 5), false);
});

test('buildPaydayBasket uses cheapestProduct with getSingleUnitPrice and respects ownedCards', () => {
  const catalogue: IndexedProduct[] = [
    makeProduct({
      id: 'rice-checkers',
      name: 'Tastic Rice 2kg',
      store: 'checkers',
      price: 49.99,
      cardPrice: 39.99,
      card: 'xtra',
    }),
    makeProduct({
      id: 'rice-shoprite',
      name: 'Tastic Rice 2kg',
      store: 'shoprite',
      price: 44.99,
    }),
    makeProduct({
      id: 'beans-pnp',
      name: 'Koo Baked Beans 410g',
      store: 'pnp',
      price: 16.5,
    }),
  ];

  const withCard = buildPaydayBasket(catalogue, ['xtra']);
  const riceWithCard = withCard.find((i) => i.query === 'rice 2kg');
  assert.equal(riceWithCard?.product.id, 'rice-checkers');
  assert.equal(riceWithCard?.price, 39.99);

  const withoutCard = buildPaydayBasket(catalogue, []);
  const riceWithoutCard = withoutCard.find((i) => i.query === 'rice 2kg');
  assert.equal(riceWithoutCard?.product.id, 'rice-shoprite');
  assert.equal(riceWithoutCard?.price, 44.99);

  // Unmatched staples are skipped
  assert.equal(withoutCard.length, 2);

  // Total rounds cleanly to cents
  assert.equal(paydayBasketTotal(withCard), 56.49);

  // WhatsApp share text includes item names, store labels, prices, and total
  const text = buildPaydayWhatsAppText(withCard);
  assert.match(text, /Payday stock-up/);
  assert.match(text, /Tastic Rice 2kg \(Checkers\)/);
  assert.match(text, /R39\.99/);
  assert.match(text, /Koo Baked Beans 410g \(Pick n Pay\)/);
  assert.match(text, /Total: R56\.49/);
});
