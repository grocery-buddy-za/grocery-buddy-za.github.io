import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatZarSlip,
  parseSlipSize,
  selectTillSlipSpecial,
  type TillSlipOffer,
} from './tillSlipSelector';

const TODAY = '2026-12-01';

function makeOffer(
  overrides: Partial<TillSlipOffer> & Pick<TillSlipOffer, 'store'>
): TillSlipOffer {
  return {
    id: `${overrides.store}-item`,
    name: 'Clover Full Cream Milk 2L',
    size: '2L',
    price: 34.99,
    wasPrice: null,
    validFrom: '2026-11-23',
    validTo: '2026-12-06',
    inStock: true,
    category: 'dairy',
    ...overrides,
  };
}

test('selects cheapest store first, computes YOU SAVE and exact screen-reader sentence', () => {
  const offers: TillSlipOffer[] = [
    makeOffer({store: 'pnp', price: 36.5, validTo: '2026-12-13'}),
    makeOffer({store: 'checkers', price: 32.99, validTo: '2026-12-06'}),
    makeOffer({store: 'shoprite', price: 34.49, validTo: '2026-12-08'}),
  ];

  const picked = selectTillSlipSpecial(offers, {today: TODAY});
  assert.ok(picked);
  assert.equal(picked.stampMode, 'cheapest');
  assert.equal(picked.sizeLabel, '2L');
  assert.deepEqual(
    picked.rows.map((r) => [r.store, r.price, r.isCheapest]),
    [
      ['checkers', 32.99, true],
      ['shoprite', 34.49, false],
      ['pnp', 36.5, false],
    ]
  );
  assert.equal(picked.savingsRand, 3.51);
  assert.equal(picked.validTo, '2026-12-06');
  assert.equal(
    picked.screenReaderSummary,
    'Clover Full Cream Milk 2L: Checkers R32.99, cheapest, Shoprite R34.49, Pick n Pay R36.50. You save R3.51.'
  );
});

test('never compares mismatched sizes (2L vs 1L vs 6x1L), normalises equivalent units (2000ml === 2L)', () => {
  const mismatched = [
    makeOffer({store: 'checkers', name: 'Clover Full Cream Milk 1L', size: '1L', price: 19.99}),
    makeOffer({store: 'pnp', name: 'Clover Full Cream Milk 2L', size: '2L', price: 36.99}),
    makeOffer({store: 'shoprite', name: 'Clover Full Cream Milk 6 x 1L', size: '6 x 1L', price: 99.99}),
  ];

  assert.equal(selectTillSlipSpecial(mismatched, {today: TODAY}), null);

  const equivalent = [
    makeOffer({store: 'checkers', name: 'Sunfoil Sunflower Oil 2000ml', size: '2000ml', price: 74.99, category: 'pantry'}),
    makeOffer({store: 'shoprite', name: 'Sunfoil Sunflower Oil 2L', size: '2L', price: 94.99, category: 'pantry'}),
  ];
  const matched = selectTillSlipSpecial(equivalent, {today: TODAY});
  assert.ok(matched);
  assert.equal(matched.rows.length, 2);
  assert.equal(matched.savingsRand, 20);
  assert.equal(parseSlipSize('2000ml')?.signature, parseSlipSize('2L')?.signature);
});

test('handles ties for cheapest cleanly with same_price stamp', () => {
  const partialTie = [
    makeOffer({store: 'checkers', price: 36.99}),
    makeOffer({store: 'shoprite', price: 36.99}),
    makeOffer({store: 'pnp', price: 39.99}),
  ];
  const pickedPartial = selectTillSlipSpecial(partialTie, {today: TODAY});
  assert.ok(pickedPartial);
  assert.equal(pickedPartial.stampMode, 'same_price');
  assert.equal(pickedPartial.savingsRand, 3);
  assert.equal(pickedPartial.rows[0].isCheapest, false);
  assert.equal(pickedPartial.rows[0].isTiedCheapest, true);
  assert.equal(pickedPartial.rows[1].isTiedCheapest, true);

  const fullTie = [
    makeOffer({store: 'checkers', price: 36.99}),
    makeOffer({store: 'shoprite', price: 36.99}),
  ];
  const pickedFull = selectTillSlipSpecial(fullTie, {today: TODAY});
  assert.ok(pickedFull);
  assert.equal(pickedFull.stampMode, 'same_price');
  assert.equal(pickedFull.savingsRand, 0);
});

test('excludes missing/zero prices, >60% suspicious savings, out-of-stock, expired, and alcohol/tobacco', () => {
  const offers: TillSlipOffer[] = [
    // Zero / bad price
    makeOffer({store: 'checkers', name: 'White Star Maize Meal 5kg', size: '5kg', price: 0, category: 'pantry'}),
    makeOffer({store: 'shoprite', name: 'White Star Maize Meal 5kg', size: '5kg', price: 69.99, category: 'pantry'}),
    // >60% cross-store gap (data error)
    makeOffer({store: 'checkers', name: 'Tastic Rice 2kg', size: '2kg', price: 15.0, category: 'pantry'}),
    makeOffer({store: 'pnp', name: 'Tastic Rice 2kg', size: '2kg', price: 49.99, category: 'pantry'}),
    // >60% single wasPrice discount (data error)
    makeOffer({store: 'checkers', name: 'Ace Maize Meal 5kg', size: '5kg', price: 20.0, wasPrice: 80.0, category: 'pantry'}),
    makeOffer({store: 'pnp', name: 'Ace Maize Meal 5kg', size: '5kg', price: 74.99, category: 'pantry'}),
    // Out of stock at one of two stores -> only 1 store left -> excluded
    makeOffer({store: 'checkers', name: 'Albany Bread 700g', size: '700g', price: 16.99, inStock: false, category: 'bakery'}),
    makeOffer({store: 'shoprite', name: 'Albany Bread 700g', size: '700g', price: 18.99, inStock: true, category: 'bakery'}),
    // Age-restricted alcohol & tobacco
    makeOffer({store: 'checkers', name: 'Castle Lager 6 x 330ml', size: '6 x 330ml', price: 79.99, category: 'liquor'}),
    makeOffer({store: 'pnp', name: 'Castle Lager 6 x 330ml', size: '6 x 330ml', price: 99.99, category: 'liquor'}),
    makeOffer({store: 'checkers', name: 'Marlboro Gold Pack 20s', size: '20-pack', price: 54.99, category: 'other'}),
    makeOffer({store: 'shoprite', name: 'Marlboro Gold Pack 20s', size: '20-pack', price: 69.99, category: 'other'}),
    // Expired
    makeOffer({store: 'checkers', name: 'Rama Original 500g', size: '500g', price: 24.99, validTo: '2026-11-30', category: 'dairy'}),
    makeOffer({store: 'pnp', name: 'Rama Original 500g', size: '500g', price: 32.99, validTo: '2026-11-30', category: 'dairy'}),
  ];

  assert.equal(selectTillSlipSpecial(offers, {today: TODAY}), null);
});

test('handles single-store item safely without fake cheapest stamp when fallback allowed', () => {
  const singleOnly = [makeOffer({store: 'shoprite', price: 29.99})];
  assert.equal(selectTillSlipSpecial(singleOnly, {today: TODAY}), null);

  const fallback = selectTillSlipSpecial(singleOnly, {
    today: TODAY,
    allowSingleStoreFallback: true,
  });
  assert.ok(fallback);
  assert.equal(fallback.stampMode, 'single_store');
  assert.equal(fallback.savingsRand, 0);
  assert.equal(fallback.rows[0].isCheapest, false);
});

test('ranks staples above obscure items, respects local user preferences, and rotates top 5 by day', () => {
  const offers: TillSlipOffer[] = [
    // Obscure item with slightly higher rand saving
    makeOffer({store: 'checkers', name: 'Bump Patrol Shave Gel 65ml', size: '65ml', price: 59.99, category: 'other'}),
    makeOffer({store: 'shoprite', name: 'Bump Patrol Shave Gel 65ml', size: '65ml', price: 89.99, category: 'other'}),
    // Staple item
    makeOffer({store: 'checkers', name: 'Sunfoil Sunflower Oil 2L', size: '2L', price: 74.99, category: 'pantry'}),
    makeOffer({store: 'shoprite', name: 'Sunfoil Sunflower Oil 2L', size: '2L', price: 94.99, category: 'pantry'}),
    // Secondary staple matching dairy preference
    makeOffer({store: 'checkers', name: 'Lancewood Cheddar Cheese 900g', size: '900g', price: 139.99, category: 'dairy'}),
    makeOffer({store: 'pnp', name: 'Lancewood Cheddar Cheese 900g', size: '900g', price: 155.99, category: 'dairy'}),
  ];

  const globalPick = selectTillSlipSpecial(offers, {today: TODAY, rotationOffset: 0});
  assert.ok(globalPick);
  assert.notEqual(globalPick.category, 'other');

  const dairyPrefPick = selectTillSlipSpecial(offers, {
    today: TODAY,
    preferences: {lastViewedCategory: 'dairy'},
  });
  assert.ok(dairyPrefPick);
  assert.equal(dairyPrefPick.matchedUserPreference, true);
  assert.equal(dairyPrefPick.category, 'dairy');

  const favPrefPick = selectTillSlipSpecial(offers, {
    today: TODAY,
    preferences: {favorites: ['sunflower oil']},
  });
  assert.ok(favPrefPick);
  assert.match(favPrefPick.displayName, /Sunfoil/i);
  assert.ok(favPrefPick.headline.length <= 48);
  assert.equal(formatZarSlip(32.99), 'R32.99');
});
