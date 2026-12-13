import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildStoreCarouselRotation,
  buildStoreComparisonRows,
  extractTopBrands,
  getNextSpecialsLimit,
  isItemOnSpecial,
  isSearchShortcutEvent,
  isVatZeroRatedItem,
  itemMatchesBrand,
  parseSavedScrollY,
  shouldAdvanceSpecialsCarousel,
  shouldRestoreSpecialsScroll,
  shouldShowBackToTop,
  stepCarouselIndex,
  TRAVEL_DELIVERY_PRESETS,
} from './saShopper';
import {ALL_LOYALTY_CARDS} from './matcher';
import type {IndexedProduct, ShopKey, ShopMeta} from '../types/grocery';

function makeProduct(overrides: Partial<IndexedProduct>): IndexedProduct {
  const name = overrides.name || 'Clover Full Cream Milk 2L';
  const price = overrides.price ?? 39.99;
  return {
    id: overrides.id || `${overrides.store || 'checkers'}-${name.toLowerCase().replace(/\s+/g, '-')}`,
    name,
    lowerName: name.toLowerCase(),
    normalizedKey: name.toLowerCase(),
    price,
    cardPrice: overrides.cardPrice ?? price,
    card: overrides.card ?? null,
    store: overrides.store || 'checkers',
    category: overrides.category || 'dairy',
    aisleKey: overrides.aisleKey || 'milk',
    aisle: overrides.aisle || 'Milk & Cream',
    size: overrides.size ?? {base: 2000, vol: true},
    combo: overrides.combo || {
      isCombo: false,
      packQty: 1,
      unitPrice: price,
      saving: 0,
      bestChoice: 'single',
      badgeText: '',
      detailText: '',
    },
    multiBuy: overrides.multiBuy ?? null,
    unitPrice: overrides.unitPrice ?? {
      unitKind: 'volume',
      unitMetric: '100ml',
      totalQuantity: 20,
      unitCost: price / 20,
      cardUnitCost: (overrides.cardPrice ?? price) / 20,
      display: `R${(price / 20).toFixed(2)}/100ml`,
    },
    unitDisplay: overrides.unitDisplay ?? `R${(price / 20).toFixed(2)}/100ml`,
    eans: overrides.eans,
    url: overrides.url || 'https://example.com',
  };
}

test('isItemOnSpecial detects card promos, multi-buys, combos, savings, and was-prices', () => {
  const plain = makeProduct({price: 39.99});
  assert.equal(isItemOnSpecial(plain), false);

  const cardDeal = makeProduct({price: 44.99, cardPrice: 34.99, card: 'xtra'});
  assert.equal(isItemOnSpecial(cardDeal), true);

  const multiBuyDeal = makeProduct({
    price: 32,
    multiBuy: {qty: 2, bundlePrice: 55, singlePrice: 32},
  });
  assert.equal(isItemOnSpecial(multiBuyDeal), true);

  const wasNowDeal = makeProduct({
    price: 69.99,
    combo: {
      isCombo: false,
      packQty: 1,
      unitPrice: 69.99,
      saving: 0,
      regularPrice: 89.99,
      bestChoice: 'single',
      badgeText: '',
      detailText: '',
    },
  });
  assert.equal(isItemOnSpecial(wasNowDeal), true);

  const comboDeal = makeProduct({
    price: 99,
    combo: {
      isCombo: true,
      packQty: 2,
      unitPrice: 49.5,
      saving: 15,
      bestChoice: 'combo',
      badgeText: 'Combo deal',
      detailText: 'Save R15',
    },
  });
  assert.equal(isItemOnSpecial(comboDeal), true);
});

test('extractTopBrands returns only curated SA brands and filters accurately', () => {
  const items = [
    makeProduct({id: '1', name: 'Fresh Large Free Range Clover Full Cream Milk 2L'}),
    makeProduct({id: '2', name: 'Clover Low Fat Milk 2L'}),
    makeProduct({id: '3', name: 'Clover Tropika Orange 2L'}),
    makeProduct({id: '4', name: 'Parmalat Full Cream Milk 2L'}),
    makeProduct({id: '5', name: 'Parmalat Gouda Cheese 400g'}),
    makeProduct({id: '6', name: 'Sunfoil Sunflower Oil 2L'}),
    makeProduct({id: '7', name: 'Buy Any Fresh Large Value Bread'}),
  ];

  const brands = extractTopBrands(items, 10, 2);
  assert.equal(brands[0].label, 'Clover');
  assert.equal(brands[0].count, 3);
  assert.equal(brands.some((b) => b.label === 'Fresh' || b.label === 'Large' || b.label === 'Buy'), false);

  assert.equal(itemMatchesBrand(items[0], 'clover'), true);
  assert.equal(itemMatchesBrand(items[3], 'clover'), false);
  assert.equal(itemMatchesBrand(items[5], 'sunfoil'), true);
  assert.equal(itemMatchesBrand(items[6], 'all'), true);
});

test('buildStoreComparisonRows ranks stores cheapest first, honours EAN matches, and calculates savings + staleness', () => {
  const checkers = makeProduct({
    id: 'chk-1',
    store: 'checkers',
    name: 'Clover Full Cream UHT Milk 1L',
    size: {base: 1000, vol: true},
    price: 24.99,
    cardPrice: 19.99,
    card: 'xtra',
    eans: ['6001299001122'],
  });
  const woolies = makeProduct({
    id: 'ww-1',
    store: 'woolworths',
    name: 'Clover Full Cream Long Life Milk 1L',
    size: {base: 1000, vol: true},
    price: 25.0,
    eans: ['6001299001122'],
  });
  const pnp = makeProduct({
    id: 'pnp-1',
    store: 'pnp',
    name: 'Clover Full Cream UHT Milk 1L',
    size: {base: 1000, vol: true},
    price: 22.99,
  });

  const metas: Partial<Record<ShopKey, ShopMeta>> = {
    checkers: {validFrom: '2026-11-23', validUntil: '2026-12-06', itemCount: 100},
    pnp: {validFrom: '2026-11-30', validUntil: '2026-12-06', itemCount: 100},
    woolworths: {validFrom: '2026-12-08', validUntil: '2026-12-20', itemCount: 100},
  };

  const result = buildStoreComparisonRows(
    woolies,
    [checkers, woolies, pnp],
    ALL_LOYALTY_CARDS,
    metas,
    '2026-12-08'
  );

  assert.equal(result.rows.length, 3);
  assert.equal(result.rows[0].store, 'checkers');
  assert.equal(result.rows[0].isCheapest, true);
  assert.equal(result.rows[0].exactBarcodeMatch, true);
  assert.equal(result.rows[0].effectivePrice, 19.99);
  assert.equal(result.rows[0].isStale, true);

  assert.equal(result.rows[1].store, 'pnp');
  assert.equal(result.rows[1].diffRand, 3);
  assert.equal(result.rows[1].isStale, true);

  assert.equal(result.rows[2].store, 'woolworths');
  assert.equal(result.rows[2].isCurrent, true);
  assert.equal(result.rows[2].isStale, false);
  assert.equal(result.maxSavingRand, 5.01);
  assert.equal(result.maxSavingPct, 20);
});

test('TRAVEL_DELIVERY_PRESETS includes key SA delivery and travel options', () => {
  const amounts = TRAVEL_DELIVERY_PRESETS.map((p) => p.amount);
  assert.deepEqual(amounts, [0, 25, 35, 45, 60]);
});

test('isVatZeroRatedItem flags official SA 0%-VAT staples without false positives', () => {
  // Zero-rated staples
  assert.equal(isVatZeroRatedItem('Albany Superior Brown Bread 700g', 'bakery'), true);
  assert.equal(isVatZeroRatedItem('Ace Super Maize Meal 5kg', 'pantry'), true);
  assert.equal(isVatZeroRatedItem('Tastic Long Grain Parboiled Rice 2kg', 'pantry'), true);
  assert.equal(isVatZeroRatedItem('Clover Full Cream Milk 2L', 'dairy'), true);
  assert.equal(isVatZeroRatedItem('Parmalat Everfresh Long Life Milk 6 x 1L', 'dairy'), true);
  assert.equal(isVatZeroRatedItem('Woolworths Free Range Large Eggs 18-Pack', 'dairy'), true);
  assert.equal(isVatZeroRatedItem('Sunfoil Sunflower Oil 2L', 'pantry'), true);
  assert.equal(isVatZeroRatedItem('Lucky Star Pilchards in Tomato Sauce 400g', 'pantry'), true);
  assert.equal(isVatZeroRatedItem('Snowflake Cake Wheat Flour 2.5kg', 'pantry'), true);
  assert.equal(isVatZeroRatedItem('PnP All Purpose Potatoes 2kg', 'produce'), true);
  assert.equal(isVatZeroRatedItem('Stayfree Maxi Pads 10s', 'personal'), true);

  // Standard 15% VAT items (must remain false)
  assert.equal(isVatZeroRatedItem('Albany White Bread 700g', 'bakery'), false);
  assert.equal(isVatZeroRatedItem('Cadbury Dairy Milk Chocolate 80g', 'snacks'), false);
  assert.equal(isVatZeroRatedItem('Woolworths Olive Oil 750ml', 'pantry'), false);
  assert.equal(isVatZeroRatedItem('Vichy Hydrating Milk SPF50+ 200ml', 'health'), false);
  assert.equal(isVatZeroRatedItem('Koo Baked Beans in Tomato Sauce 410g', 'pantry'), false);
  assert.equal(isVatZeroRatedItem('Beacon Easter Chocolate Eggs 120g', 'snacks'), false);
  assert.equal(isVatZeroRatedItem('Blue Diamond Almond Milk 1L', 'dairy'), false);
  assert.equal(isVatZeroRatedItem('Bio-Oil Skincare Oil 200ml', 'personal'), false);
  assert.equal(
    isVatZeroRatedItem({name: 'Essentials Orange Duster Cloth 35 x 35cm', category: 'produce'}),
    false
  );
  assert.equal(
    isVatZeroRatedItem({name: 'Big Apple Body Sponge 3-Pack', category: 'produce'}),
    false
  );
  assert.equal(
    isVatZeroRatedItem({name: 'Kiwi Black Shoe Polish 50ml', category: 'produce'}),
    false
  );
  assert.equal(
    isVatZeroRatedItem({name: 'Jolly Tots Milk Powder Container 0 Months +', category: 'baby'}),
    false
  );
  assert.equal(
    isVatZeroRatedItem({name: 'Pasta Regalo Hand Rolled Egg Linguini 350g Bag', category: 'dairy'}),
    false
  );
  assert.equal(
    isVatZeroRatedItem({name: 'Robertsons Black Pepper 50g', category: 'produce'}),
    false
  );
  assert.equal(
    isVatZeroRatedItem({name: 'Fresh Cut Watermelon 320g', category: 'produce'}),
    true
  );
  assert.equal(
    isVatZeroRatedItem({name: "Robertson's Crushed Chillies 1 x 7 g", category: 'pantry'}),
    false
  );
  assert.equal(
    isVatZeroRatedItem({name: 'Victoria Gardens Milk & Honey Ginger Biscuits 41g', category: 'snacks'}),
    false
  );
  assert.equal(
    isVatZeroRatedItem({name: 'Royco Chilli Beef & Green Pepper 45 g', category: 'pantry'}),
    false
  );
  assert.equal(
    isVatZeroRatedItem({name: 'Fresh Deli Cabbage & Pap', category: 'deli'}),
    false
  );
  assert.equal(
    isVatZeroRatedItem({name: 'PnP Pineapple Jelly 80g', category: 'pantry'}),
    false
  );
  assert.equal(
    isVatZeroRatedItem({name: 'Mini Spinach & South African Feta Puff', category: 'bakery'}),
    false
  );
  assert.equal(
    isVatZeroRatedItem({name: 'Reboost Watermelon Splash Energy Drink 500ml', category: 'drinks'}),
    false
  );
});

test('getNextSpecialsLimit increments by pageSize and clamps safely to totalCount', () => {
  assert.equal(getNextSpecialsLimit(48, 48, 120), 96);
  assert.equal(getNextSpecialsLimit(96, 48, 120), 120);
  assert.equal(getNextSpecialsLimit(120, 48, 120), 120);
  assert.equal(getNextSpecialsLimit(48, 48, 0), 0);
  assert.equal(getNextSpecialsLimit(48, 0, 75), 49);
});

test('parseSavedScrollY and shouldRestoreSpecialsScroll prevent premature seed-catalogue restore', () => {
  assert.equal(parseSavedScrollY(null), 0);
  assert.equal(parseSavedScrollY('-15'), 0);
  assert.equal(parseSavedScrollY('not-a-number'), 0);
  assert.equal(parseSavedScrollY('1420.6'), 1421);

  assert.equal(
    shouldRestoreSpecialsScroll({
      savedY: 0,
      alreadyRestored: false,
      catalogueLength: 500,
      catalogueStatus: 'ready',
    }),
    false
  );
  assert.equal(
    shouldRestoreSpecialsScroll({
      savedY: 900,
      alreadyRestored: false,
      catalogueLength: 35,
      catalogueStatus: 'loading',
    }),
    false
  );
  assert.equal(
    shouldRestoreSpecialsScroll({
      savedY: 900,
      alreadyRestored: true,
      catalogueLength: 36000,
      catalogueStatus: 'ready',
    }),
    false
  );
  assert.equal(
    shouldRestoreSpecialsScroll({
      savedY: 900,
      alreadyRestored: false,
      catalogueLength: 36000,
      catalogueStatus: 'ready',
    }),
    true
  );
});

test('isSearchShortcutEvent and shouldShowBackToTop enforce safe keyboard and scroll thresholds', () => {
  assert.equal(
    isSearchShortcutEvent({
      key: '/',
      ctrlKey: false,
      metaKey: false,
      altKey: false,
      targetTagName: 'BODY',
      isContentEditable: false,
      isComposing: false,
    }),
    true
  );
  assert.equal(
    isSearchShortcutEvent({
      key: 'k',
      ctrlKey: true,
      metaKey: false,
      altKey: false,
      targetTagName: 'INPUT',
      isContentEditable: false,
      isComposing: false,
    }),
    true
  );
  assert.equal(
    isSearchShortcutEvent({
      key: '/',
      ctrlKey: false,
      metaKey: false,
      altKey: false,
      targetTagName: 'INPUT',
      isContentEditable: false,
      isComposing: false,
    }),
    false
  );
  assert.equal(
    isSearchShortcutEvent({
      key: '/',
      ctrlKey: false,
      metaKey: false,
      altKey: false,
      targetTagName: 'DIV',
      isContentEditable: true,
      isComposing: false,
    }),
    false
  );

  assert.equal(shouldShowBackToTop(400, 48), false);
  assert.equal(shouldShowBackToTop(950, 48), true);
  assert.equal(shouldShowBackToTop(100, 144), true);
});

test('stepCarouselIndex crosses over cleanly in both directions and handles empty totals', () => {
  assert.equal(stepCarouselIndex(0, 1, 5), 1);
  assert.equal(stepCarouselIndex(4, 1, 5), 0);
  assert.equal(stepCarouselIndex(0, -1, 5), 4);
  assert.equal(stepCarouselIndex(3, 5, 5), 3);
  assert.equal(stepCarouselIndex(2, 1, 0), 0);
});

test('shouldAdvanceSpecialsCarousel stops cleanly when paused, hidden, reduced motion, or single card', () => {
  assert.equal(
    shouldAdvanceSpecialsCarousel({
      totalSlides: 6,
      userStopped: false,
      pointerPaused: false,
      tabVisible: true,
      reducedMotion: false,
    }),
    true
  );
  assert.equal(
    shouldAdvanceSpecialsCarousel({
      totalSlides: 6,
      userStopped: true,
      pointerPaused: false,
      tabVisible: true,
      reducedMotion: false,
    }),
    false
  );
  assert.equal(
    shouldAdvanceSpecialsCarousel({
      totalSlides: 6,
      userStopped: false,
      pointerPaused: true,
      tabVisible: true,
      reducedMotion: false,
    }),
    false
  );
  assert.equal(
    shouldAdvanceSpecialsCarousel({
      totalSlides: 6,
      userStopped: false,
      pointerPaused: false,
      tabVisible: false,
      reducedMotion: false,
    }),
    false
  );
  assert.equal(
    shouldAdvanceSpecialsCarousel({
      totalSlides: 6,
      userStopped: false,
      pointerPaused: false,
      tabVisible: true,
      reducedMotion: true,
    }),
    false
  );
  assert.equal(
    shouldAdvanceSpecialsCarousel({
      totalSlides: 1,
      userStopped: false,
      pointerPaused: false,
      tabVisible: true,
      reducedMotion: false,
    }),
    false
  );
});

test('buildStoreCarouselRotation rotates initial highlighted store across consecutive carousel cards', () => {
  const offersMilk = [
    makeProduct({id: 'c-milk', store: 'checkers', name: 'Milk 2L', price: 29}),
    makeProduct({id: 'p-milk', store: 'pnp', name: 'Milk 2L', price: 30}),
    makeProduct({id: 's-milk', store: 'shoprite', name: 'Milk 2L', price: 31}),
  ];
  const offersBread = [
    makeProduct({id: 'c-bread', store: 'checkers', name: 'Bread 700g', price: 16}),
    makeProduct({id: 'p-bread', store: 'pnp', name: 'Bread 700g', price: 17}),
    makeProduct({id: 'w-bread', store: 'woolworths', name: 'Bread 700g', price: 19}),
  ];
  const rotated = buildStoreCarouselRotation([
    {key: 'milk', offers: offersMilk},
    {key: 'bread', offers: offersBread},
  ]);

  assert.equal(rotated.length, 2);
  assert.equal(rotated[0].offers[0]?.store, 'checkers');
  assert.notEqual(rotated[1].offers[0]?.store, rotated[0].offers[0]?.store);
  assert.equal(rotated[1].offers.length, 3);
});



