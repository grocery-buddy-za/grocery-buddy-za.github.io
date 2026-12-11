import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildCanonicalProductKey,
  buildTillSlipHeadline,
  EXAMPLE_TILL_SLIPS,
  extractCanonicalSize,
  getExampleTillSlipForDay,
  selectDailyTillSlip,
  selectTillSlipPool,
  selectTillSlipSpecial,
  shouldAutoRotateTillSlip,
  TILL_SLIP_HEADLINE_TEMPLATES,
  TILL_SLIP_ROTATE_INTERVAL_MS,
  wrapSlipPoolIndex,
  type SpecialOfferInput,
} from './tillSlipPicker';

const TODAY = '2026-12-01';
const VALID_TO = '2026-12-06';

test('never compares mismatched sizes (1L vs 2L vs 6x1L), while normalizing 1000g == 1kg', () => {
  const size1L = extractCanonicalSize('Clover Full Cream Milk 1L');
  const size2L = extractCanonicalSize('Clover Full Cream Milk 2L');
  const size2000ml = extractCanonicalSize('Clover Full Cream Milk 2000ml');
  const size6x1L = extractCanonicalSize('Clover UHT Full Cream Milk 6 x 1L');
  const size1kg = extractCanonicalSize('Tastic Long Grain Rice 1kg');
  const size1000g = extractCanonicalSize('Tastic Long Grain Rice 1000g');

  assert.ok(size1L && size2L && size2000ml && size6x1L && size1kg && size1000g);
  assert.notEqual(size1L.key, size2L.key);
  assert.notEqual(size6x1L.key, size1L.key);
  assert.equal(size2L.key, size2000ml.key);
  assert.equal(size1kg.key, size1000g.key);

  const keyA = buildCanonicalProductKey('Tastic Long Grain Rice 1kg', size1kg);
  const keyB = buildCanonicalProductKey('Tastic Long Grain Rice 1000g', size1000g);
  assert.equal(keyA, keyB);

  // Only mismatched sizes exist across stores -> should NOT invent cross-store comparison
  const offers: SpecialOfferInput[] = [
    {
      id: 'c-1',
      name: 'Clover Full Cream Milk 1L',
      price: 19.99,
      store: 'checkers',
      category: 'dairy',
      validTo: VALID_TO,
    },
    {
      id: 'p-1',
      name: 'Clover Full Cream Milk 2L',
      price: 36.99,
      store: 'pnp',
      category: 'dairy',
      validTo: VALID_TO,
    },
  ];
  const pick = selectTillSlipSpecial(offers, {todayIso: TODAY});
  assert.equal(pick.kind, 'single_store');
  assert.equal(pick.savingRand, 0);
});

test('ranks staples ahead of obscure items and orders by Rand saving, then %, then relevance', () => {
  const offers: SpecialOfferInput[] = [
    // Non-grocery / obscure bath oil with huge saving must NOT beat staple cooking oil
    {
      id: 'bath-c',
      name: 'Luxury Bath Oil 200ml',
      price: 120,
      store: 'checkers',
      category: 'personal',
      validTo: VALID_TO,
    },
    {
      id: 'bath-p',
      name: 'Luxury Bath Oil 200ml',
      price: 60,
      store: 'pnp',
      category: 'personal',
      validTo: VALID_TO,
    },
    // Staple oil with R20 saving
    {
      id: 'oil-c',
      name: 'Sunfoil Pure Sunflower Oil 2L',
      price: 74.99,
      store: 'checkers',
      category: 'pantry',
      validTo: VALID_TO,
    },
    {
      id: 'oil-s',
      name: 'Sunfoil Pure Sunflower Oil 2L',
      price: 54.99,
      store: 'shoprite',
      category: 'pantry',
      validTo: VALID_TO,
    },
    {
      id: 'oil-p',
      name: 'Sunfoil Pure Sunflower Oil 2L',
      price: 64.99,
      store: 'pnp',
      category: 'pantry',
      validTo: VALID_TO,
    },
  ];

  const pick = selectTillSlipSpecial(offers, {todayIso: TODAY});
  assert.equal(pick.kind, 'multi_store');
  assert.match(pick.productName, /Sunfoil Pure Sunflower Oil/i);
  assert.equal(pick.sizeLabel, '2L');
  assert.equal(pick.stores[0].store, 'shoprite');
  assert.equal(pick.stores[0].isCheapest, true);
  assert.equal(pick.stores[2].store, 'checkers');
  assert.equal(pick.savingRand, 20);
  assert.equal(pick.validUntilLabel, 'Valid until 6 Dec');
  assert.match(
    pick.screenReaderSummary,
    /Shoprite R54\.99, cheapest.*You save R20\.00/i
  );
});

test('excludes out-of-stock, age-restricted (alcohol/tobacco), expired, zero, and >60% suspicious prices', () => {
  const offers: SpecialOfferInput[] = [
    // Alcohol -> excluded
    {
      id: 'alc-1',
      name: 'Savanna Dry Cider 6 x 330ml',
      price: 119.99,
      store: 'checkers',
      category: 'liquor',
      validTo: VALID_TO,
    },
    {
      id: 'alc-2',
      name: 'Savanna Dry Cider 6 x 330ml',
      price: 89.99,
      store: 'pnp',
      category: 'liquor',
      validTo: VALID_TO,
    },
    // Tobacco -> excluded
    {
      id: 'tob-1',
      name: 'Peter Stuyvesant Blue 20-pack',
      price: 55,
      store: 'checkers',
      category: 'other',
      validTo: VALID_TO,
    },
    {
      id: 'tob-2',
      name: 'Peter Stuyvesant Blue 20-pack',
      price: 45,
      store: 'shoprite',
      category: 'other',
      validTo: VALID_TO,
    },
    // Out of stock -> excluded
    {
      id: 'oos-1',
      name: 'Ace Maize Meal 5kg',
      price: 79.99,
      store: 'checkers',
      category: 'pantry',
      inStock: false,
      validTo: VALID_TO,
    },
    {
      id: 'oos-2',
      name: 'Ace Maize Meal 5kg',
      price: 69.99,
      store: 'pnp',
      category: 'pantry',
      validTo: VALID_TO,
    },
    // Expired -> excluded
    {
      id: 'exp-1',
      name: 'Albany Superior White Bread 700g',
      price: 16.99,
      store: 'checkers',
      category: 'bakery',
      validTo: '2026-11-29',
    },
    {
      id: 'exp-2',
      name: 'Albany Superior White Bread 700g',
      price: 19.99,
      store: 'shoprite',
      category: 'bakery',
      validTo: '2026-11-29',
    },
    // Suspicious >60% cross-store saving -> excluded
    {
      id: 'sus-1',
      name: 'Tastic Rice 2kg',
      price: 10,
      store: 'checkers',
      category: 'pantry',
      validTo: VALID_TO,
    },
    {
      id: 'sus-2',
      name: 'Tastic Rice 2kg',
      price: 49.99,
      store: 'pnp',
      category: 'pantry',
      validTo: VALID_TO,
    },
    // Suspicious >60% wasPrice discount -> excluded
    {
      id: 'was-1',
      name: 'Koo Baked Beans 400g',
      price: 5,
      wasPrice: 20,
      store: 'checkers',
      category: 'pantry',
      validTo: VALID_TO,
    },
    {
      id: 'was-2',
      name: 'Koo Baked Beans 400g',
      price: 16.99,
      store: 'shoprite',
      category: 'pantry',
      validTo: VALID_TO,
    },
    // Valid staple leftover
    {
      id: 'valid-1',
      name: 'Clover Full Cream Milk 2L',
      price: 36.99,
      store: 'pnp',
      category: 'dairy',
      validTo: VALID_TO,
    },
    {
      id: 'valid-2',
      name: 'Clover Full Cream Milk 2L',
      price: 32.99,
      store: 'checkers',
      category: 'dairy',
      validTo: VALID_TO,
    },
  ];

  const pick = selectTillSlipSpecial(offers, {todayIso: TODAY});
  assert.equal(pick.kind, 'multi_store');
  assert.match(pick.productName, /Clover Full Cream Milk/i);
  assert.equal(pick.savingRand, 4);
});

test('uses single-unit price from multiBuy offers rather than bundle totals', () => {
  const offers: SpecialOfferInput[] = [
    {
      id: 'koo-s',
      name: 'KOO Baked Beans in Tomato Sauce 400g',
      price: 58,
      multiBuy: {qty: 4, bundlePrice: 58, singlePrice: 15.99},
      store: 'shoprite',
      category: 'pantry',
      validTo: VALID_TO,
    },
    {
      id: 'koo-p',
      name: 'KOO Baked Beans in Tomato Sauce 400g',
      price: 18.99,
      store: 'pnp',
      category: 'pantry',
      validTo: VALID_TO,
    },
  ];

  const pick = selectTillSlipSpecial(offers, {todayIso: TODAY});
  assert.equal(pick.kind, 'multi_store');
  assert.equal(pick.lowestPrice, 15.99);
  assert.equal(pick.highestPrice, 18.99);
  assert.equal(pick.savingRand, 3);
});

test('handles cheapest ties cleanly without breaking stamp or summary', () => {
  const offers: SpecialOfferInput[] = [
    {
      id: 'm1',
      name: 'Parmalat Full Cream Milk 2L',
      price: 34.99,
      store: 'checkers',
      category: 'dairy',
      validTo: VALID_TO,
    },
    {
      id: 'm2',
      name: 'Parmalat Full Cream Milk 2L',
      price: 34.99,
      store: 'shoprite',
      category: 'dairy',
      validTo: VALID_TO,
    },
    {
      id: 'm3',
      name: 'Parmalat Full Cream Milk 2L',
      price: 34.99,
      store: 'pnp',
      category: 'dairy',
      validTo: VALID_TO,
    },
  ];

  const pick = selectTillSlipSpecial(offers, {todayIso: TODAY});
  assert.equal(pick.kind, 'multi_store');
  assert.equal(pick.isTieForCheapest, true);
  assert.equal(pick.savingRand, 0);
  assert.ok(pick.stores.every((row) => row.isSamePriceTie && row.isCheapest));
  assert.match(pick.screenReaderSummary, /same price at R34\.99/i);
});

test('prioritizes signed-out device preferences (watched items or last-viewed category)', () => {
  const offers: SpecialOfferInput[] = [
    {
      id: 'oil-1',
      name: 'Sunfoil Sunflower Oil 2L',
      price: 79.99,
      store: 'pnp',
      category: 'pantry',
      validTo: VALID_TO,
    },
    {
      id: 'oil-2',
      name: 'Sunfoil Sunflower Oil 2L',
      price: 59.99,
      store: 'shoprite',
      category: 'pantry',
      validTo: VALID_TO,
    },
    {
      id: 'eggs-1',
      name: 'Nulaid Large Eggs 18-pack',
      price: 64.99,
      store: 'checkers',
      category: 'dairy',
      validTo: VALID_TO,
    },
    {
      id: 'eggs-2',
      name: 'Nulaid Large Eggs 18-pack',
      price: 52.99,
      store: 'shoprite',
      category: 'dairy',
      validTo: VALID_TO,
    },
  ];

  const pick = selectTillSlipSpecial(offers, {
    todayIso: TODAY,
    preferences: {favoriteQueries: ['eggs']},
  });

  assert.equal(pick.matchedPreference, true);
  assert.match(pick.productName, /Nulaid Large Eggs/i);
  assert.equal(pick.sizeLabel, '18 eggs');
});

test('rotates among top 5 across different days and caps headline length under 2 lines', () => {
  const offers: SpecialOfferInput[] = [
    'Milk 2L',
    'Sunflower Oil 2L',
    'Maize Meal 5kg',
    'White Sugar 2.5kg',
    'Long Grain Rice 2kg',
    'Brown Bread 700g',
  ].flatMap((label, idx) => [
    {
      id: `a-${idx}`,
      name: `Brand ${label}`,
      price: 50 + idx,
      store: 'checkers' as const,
      category: 'pantry' as const,
      validTo: VALID_TO,
    },
    {
      id: `b-${idx}`,
      name: `Brand ${label}`,
      price: 40 + idx,
      store: 'shoprite' as const,
      category: 'pantry' as const,
      validTo: VALID_TO,
    },
  ]);

  const seenItems = new Set<string>();
  for (let day = 1; day <= 12; day += 1) {
    const dayIso = `2026-12-${String(day).padStart(2, '0')}`;
    const pick = selectTillSlipSpecial(offers, {todayIso: dayIso});
    seenItems.add(pick.itemId);
    assert.ok(
      pick.headline.text.length <= 48,
      `Headline too long: ${pick.headline.text}`
    );
  }
  assert.ok(seenItems.size >= 3, 'Expected daily rotation across top pool');
});

test('returns clean empty state when no valid specials exist', () => {
  const pick = selectTillSlipSpecial([], {todayIso: TODAY});
  assert.equal(pick.kind, 'empty');
  assert.equal(pick.stores.length, 0);
  assert.equal(pick.savingRand, 0);
});

test('includes Woolworths & Makro while showing at most 3 stores with honest savings', () => {
  const offers: SpecialOfferInput[] = [
    {
      id: 'c1',
      name: 'Clover Full Cream Milk 2L',
      price: 34.99,
      store: 'checkers',
      category: 'dairy',
      validTo: VALID_TO,
    },
    {
      id: 's1',
      name: 'Clover Full Cream Milk 2L',
      price: 31.99,
      store: 'shoprite',
      category: 'dairy',
      validTo: VALID_TO,
    },
    {
      id: 'p1',
      name: 'Clover Full Cream Milk 2L',
      price: 38.99,
      store: 'pnp',
      category: 'dairy',
      validTo: VALID_TO,
    },
    {
      id: 'w1',
      name: 'Clover Full Cream Milk 2L',
      price: 41.99,
      store: 'woolworths',
      category: 'dairy',
      validTo: VALID_TO,
    },
    {
      id: 'm1',
      name: 'Clover Full Cream Milk 2L',
      price: 33.99,
      store: 'makro',
      category: 'dairy',
      validTo: VALID_TO,
    },
  ];

  const pick = selectTillSlipSpecial(offers, {todayIso: TODAY});
  assert.equal(pick.kind, 'multi_store');
  assert.equal(pick.stores.length, 3);
  assert.equal(pick.stores[0].store, 'shoprite');
  assert.equal(pick.stores[1].store, 'makro');
  assert.equal(pick.stores[2].store, 'woolworths');
  assert.equal(pick.savingRand, 10);
});

test('selectTillSlipPool returns up to maxItems verified specials for fast continuous refresh', () => {
  const offers: SpecialOfferInput[] = [
    'Milk 2L',
    'Sunflower Oil 2L',
    'Maize Meal 5kg',
    'Long Grain Rice 2kg',
  ].flatMap((label, idx) => [
    {
      id: `a-${idx}`,
      name: `Clover ${label}`,
      price: 60 + idx,
      store: 'woolworths' as const,
      category: 'pantry' as const,
      validTo: VALID_TO,
    },
    {
      id: `b-${idx}`,
      name: `Clover ${label}`,
      price: 45 + idx,
      store: 'makro' as const,
      category: 'pantry' as const,
      validTo: VALID_TO,
    },
  ]);

  const pool = selectTillSlipPool(offers, {todayIso: TODAY}, 6);
  assert.equal(pool.length, 4);
  const uniqueIds = new Set(pool.map((p) => p.itemId));
  assert.equal(uniqueIds.size, 4);
});

test('deterministic daily pick across top 30 candidates never repeats within 14 days and matches all visitors same day', () => {
  const offers: SpecialOfferInput[] = Array.from({length: 36}, (_, idx) => {
    const product = `Brand${idx} Maize Meal ${idx + 1}kg`;
    return [
      {
        id: `c-${idx}`,
        name: product,
        price: 120 + idx,
        store: 'checkers' as const,
        category: 'pantry' as const,
        validTo: '2027-01-31',
        updated: '2026-12-09',
      },
      {
        id: `s-${idx}`,
        name: product,
        price: 85 + idx,
        store: 'shoprite' as const,
        category: 'pantry' as const,
        validTo: '2027-01-31',
        updated: '2026-12-09',
      },
    ];
  }).flat();

  const dailyPicks: string[] = [];
  for (let day = 1; day <= 30; day += 1) {
    const dateIso = `2026-12-${String(day).padStart(2, '0')}`;
    const pickA = selectTillSlipSpecial(offers, {todayIso: dateIso});
    const pickB = selectTillSlipSpecial(offers, {todayIso: dateIso});
    assert.equal(pickA.itemId, pickB.itemId, 'Every visitor on same day must see identical slip');
    assert.equal(pickA.headline.text, pickB.headline.text);
    dailyPicks.push(pickA.itemId);
  }

  for (let start = 0; start <= dailyPicks.length - 14; start += 1) {
    const window14 = new Set(dailyPicks.slice(start, start + 14));
    assert.equal(
      window14.size,
      14,
      `Detected repeat inside 14-day window starting at day ${start + 1}`
    );
  }
});

test('headline templates have 10 contextual templates matching coffee, milk, and braai products', () => {
  assert.equal(TILL_SLIP_HEADLINE_TEMPLATES.length, 10);
  const coffee0 = buildTillSlipHeadline('Jacobs Krönung Coffee 200g', 0, {savingRand: 38});
  const milk0 = buildTillSlipHeadline('Clover Full Cream Milk 2L', 0, {savingRand: 12});
  const braai1 = buildTillSlipHeadline('Eskort Boerewors Braai Pack 1kg', 1, {savingRand: 25});
  assert.equal(coffee0.text, 'Same coffee, different tills.');
  assert.equal(milk0.text, 'Same milk, different tills.');
  assert.equal(braai1.text, 'Braai week, different tills.');
});

test('uses Prices as of <date> when validUntil is missing and never invents dates when both are unknown', () => {
  const noValidOffers: SpecialOfferInput[] = [
    {
      id: 'u-1',
      name: 'Jacobs Gold Coffee 200g',
      price: 159.99,
      store: 'pnp',
      category: 'hot',
      updated: '2026-12-09',
    },
    {
      id: 'u-2',
      name: 'Jacobs Gold Coffee 200g',
      price: 189.99,
      store: 'checkers',
      category: 'hot',
      updated: '2026-12-09',
    },
  ];
  const withUpdated = selectTillSlipSpecial(noValidOffers, {
    todayIso: '2026-12-10',
    catalogueUpdated: '2026-12-09',
  });
  assert.equal(withUpdated.validUntilLabel, 'Prices as of 9 Dec');

  const noDateOffers: SpecialOfferInput[] = [
    {
      id: 'nd-1',
      name: 'Jacobs Gold Coffee 200g',
      price: 159.99,
      store: 'pnp',
      category: 'hot',
    },
    {
      id: 'nd-2',
      name: 'Jacobs Gold Coffee 200g',
      price: 189.99,
      store: 'checkers',
      category: 'hot',
    },
  ];
  const withoutAnyDate = selectTillSlipSpecial(noDateOffers, {
    todayIso: '2026-12-10',
  });
  assert.ok(!/Valid until/i.test(withoutAnyDate.validUntilLabel));
  assert.equal(withoutAnyDate.validUntilLabel, 'Weekly catalogue');
});

test('provides 7 weekday-rotating Example slips when catalogue is unavailable or has no good match', () => {
  assert.equal(EXAMPLE_TILL_SLIPS.length, 7);
  const seenWeekdays = new Set<string>();
  for (let day = 6; day <= 12; day += 1) {
    const dateIso = `2026-12-${String(day).padStart(2, '0')}`; // Sun 6 .. Sat 12
    const ex = getExampleTillSlipForDay(dateIso);
    assert.equal(ex.isExample, true);
    assert.equal(ex.validUntilLabel, 'Example');
    assert.ok(ex.savingRand > 0);
    seenWeekdays.add(ex.itemId);
  }
  assert.equal(seenWeekdays.size, 7);

  const fallback = selectDailyTillSlip([], null, '2026-12-10');
  assert.equal(fallback.isExample, true);
  assert.equal(fallback.validUntilLabel, 'Example');

  const chipsHeadline = buildTillSlipHeadline(
    "Lay's Nashville Hot Chicken Flavoured Potato Chips 120g",
    0,
    {savingRand: 9.52}
  );
  assert.equal(chipsHeadline.text, 'Same chips, different tills.');

  const bodyCreamHeadline = buildTillSlipHeadline(
    'NIVEA Cocoa Butter Body Cream 400ml',
    7,
    {savingRand: 16}
  );
  assert.equal(bodyCreamHeadline.text, "Today's till check: body cream.");
  assert.ok(!/\bbutter\b/i.test(bodyCreamHeadline.text));

  const peanutButterHeadline = buildTillSlipHeadline(
    'Black Cat Smooth Peanut Butter 400g',
    0,
    {savingRand: 10}
  );
  assert.equal(peanutButterHeadline.text, 'Same peanut butter, different tills.');

  const petFoodHeadline = buildTillSlipHeadline(
    'Whiskas Chicken in Jelly Cat Food 12 x 85g',
    0,
    {savingRand: 18}
  );
  assert.equal(petFoodHeadline.text, 'Same pet food, different tills.');

  // Ensure food staple Sunflower Oil still beats NIVEA Cocoa Butter Body Cream
  const skinVsStaple: SpecialOfferInput[] = [
    {
      id: 'skin-c',
      name: 'NIVEA Cocoa Butter Body Cream 400ml',
      price: 69.99,
      store: 'checkers',
      category: 'personal',
      validTo: VALID_TO,
    },
    {
      id: 'skin-p',
      name: 'NIVEA Cocoa Butter Body Cream 400ml',
      price: 49.99,
      store: 'pnp',
      category: 'personal',
      validTo: VALID_TO,
    },
    {
      id: 'food-c',
      name: 'Clover Full Cream Milk 2L',
      price: 39.99,
      store: 'checkers',
      category: 'dairy',
      validTo: VALID_TO,
    },
    {
      id: 'food-s',
      name: 'Clover Full Cream Milk 2L',
      price: 31.99,
      store: 'shoprite',
      category: 'dairy',
      validTo: VALID_TO,
    },
  ];
  const foodPick = selectTillSlipSpecial(skinVsStaple, {todayIso: TODAY});
  assert.match(foodPick.productName, /Clover Full Cream Milk/i);
});

test('wrapSlipPoolIndex and shouldAutoRotateTillSlip handle pool bounds and pause states', () => {
  assert.equal(TILL_SLIP_ROTATE_INTERVAL_MS, 4500);
  assert.equal(wrapSlipPoolIndex(0, 0), 0);
  assert.equal(wrapSlipPoolIndex(-1, 5), 4);
  assert.equal(wrapSlipPoolIndex(7, 5), 2);

  assert.equal(
    shouldAutoRotateTillSlip({
      poolLength: 10,
      prefersReducedMotion: false,
      isPaused: false,
      isPageVisible: true,
    }),
    true
  );
  assert.equal(
    shouldAutoRotateTillSlip({
      poolLength: 1,
      prefersReducedMotion: false,
      isPaused: false,
      isPageVisible: true,
    }),
    false
  );
  assert.equal(
    shouldAutoRotateTillSlip({
      poolLength: 10,
      prefersReducedMotion: true,
      isPaused: false,
      isPageVisible: true,
    }),
    false
  );
  assert.equal(
    shouldAutoRotateTillSlip({
      poolLength: 10,
      prefersReducedMotion: false,
      isPaused: true,
      isPageVisible: true,
    }),
    false
  );
  assert.equal(
    shouldAutoRotateTillSlip({
      poolLength: 10,
      prefersReducedMotion: false,
      isPaused: false,
      isPageVisible: false,
    }),
    false
  );
});



