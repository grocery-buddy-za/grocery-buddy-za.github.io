import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildThreeStoreSpecialsFromOffers,
  CANVAS_DIMENSIONS,
  enforceMaxHashtags,
  extractHashtags,
  formatPlatformCopyText,
  isContentAdminPath,
  makePostDownloadFilename,
  pickCheapestOfTheWeek,
  sanitizeGeneratedCaptions,
  wrapCanvasTextLines,
} from './contentPost';
import type {SpecialOfferInput} from './tillSlipPicker';

const TODAY = '2026-12-01';
const VALID_TO = '2026-12-07';

test('isContentAdminPath detects /content and /content/ cleanly', () => {
  assert.equal(isContentAdminPath('/content'), true);
  assert.equal(isContentAdminPath('/content/'), true);
  assert.equal(isContentAdminPath('/CONTENT'), true);
  assert.equal(isContentAdminPath('/'), false);
  assert.equal(isContentAdminPath('/content/extra'), false);
});

test('builds 3-store Checkers, Pick n Pay & Shoprite comparisons with exact prices and never mixes sizes', () => {
  const offers: SpecialOfferInput[] = [
    {
      id: 'c-maize',
      name: 'White Star Super Maize Meal 5kg',
      price: 74.99,
      store: 'checkers',
      category: 'pantry',
      validTo: VALID_TO,
    },
    {
      id: 'p-maize',
      name: 'White Star Super Maize Meal 5kg',
      price: 59.99,
      store: 'pnp',
      category: 'pantry',
      validTo: VALID_TO,
    },
    {
      id: 's-maize',
      name: 'White Star Super Maize Meal 5kg',
      price: 79.99,
      store: 'shoprite',
      category: 'pantry',
      validTo: VALID_TO,
    },
    // Different size should NOT merge into 5kg
    {
      id: 'c-maize-2kg',
      name: 'White Star Super Maize Meal 2.5kg',
      price: 34.99,
      store: 'checkers',
      category: 'pantry',
      validTo: VALID_TO,
    },
    // Two-store only item should NOT appear in 3-store list
    {
      id: 'c-milk',
      name: 'Clover Milk 1L',
      price: 19.99,
      store: 'checkers',
      category: 'dairy',
      validTo: VALID_TO,
    },
    {
      id: 'p-milk',
      name: 'Clover Milk 1L',
      price: 18.99,
      store: 'pnp',
      category: 'dairy',
      validTo: VALID_TO,
    },
  ];

  const items = buildThreeStoreSpecialsFromOffers(offers, {todayIso: TODAY});
  assert.equal(items.length, 1);

  const maize = items[0];
  assert.match(maize.productName, /White Star Super Maize Meal/i);
  assert.equal(maize.sizeLabel, '5kg');
  assert.equal(maize.stores.length, 3);
  assert.deepEqual(
    maize.stores.map((s) => [s.store, s.price, s.isCheapest]),
    [
      ['checkers', 74.99, false],
      ['pnp', 59.99, true],
      ['shoprite', 79.99, false],
    ]
  );
  assert.equal(maize.lowestPrice, 59.99);
  assert.equal(maize.highestPrice, 79.99);
  assert.equal(maize.priceDiff, 20);
  assert.equal(maize.hasSingleWinner, true);
  assert.equal(maize.validUntilLabel, 'Valid until 7 Dec');
});

test('pickCheapestOfTheWeek prefers staples with a clear single cheapest winner and biggest spread', () => {
  const offers: SpecialOfferInput[] = [
    // Tied item (all same price)
    {id: 'c1', name: 'Mrs Balls Original Chutney 470g', price: 32.99, store: 'checkers', category: 'pantry', validTo: VALID_TO},
    {id: 'p1', name: 'Mrs Balls Original Chutney 470g', price: 32.99, store: 'pnp', category: 'pantry', validTo: VALID_TO},
    {id: 's1', name: 'Mrs Balls Original Chutney 470g', price: 32.99, store: 'shoprite', category: 'pantry', validTo: VALID_TO},
    // Single winner staple with real spread
    {id: 'c2', name: 'Ouma Chunky Muesli Rusks 500g', price: 64.99, store: 'checkers', category: 'bakery', validTo: VALID_TO},
    {id: 'p2', name: 'Ouma Chunky Muesli Rusks 500g', price: 65.99, store: 'pnp', category: 'bakery', validTo: VALID_TO},
    {id: 's2', name: 'Ouma Chunky Muesli Rusks 500g', price: 54.99, store: 'shoprite', category: 'bakery', validTo: VALID_TO},
  ];

  const items = buildThreeStoreSpecialsFromOffers(offers, {todayIso: TODAY});
  const top = pickCheapestOfTheWeek(items);
  assert.ok(top);
  assert.match(top.productName, /Ouma/i);
  assert.equal(top.cheapestStores[0].store, 'shoprite');
});

test('matches jar/bottle packaging variants across stores cleanly', () => {
  const offers: SpecialOfferInput[] = [
    {id: 'c1', name: 'Nola Original Mayonnaise Jar 750g', price: 39.99, store: 'checkers', category: 'pantry', validTo: VALID_TO},
    {id: 'p1', name: 'Nola Original Mayonnaise 750g', price: 41.99, store: 'pnp', category: 'pantry', validTo: VALID_TO},
    {id: 's1', name: 'Nola Original Mayonnaise Bottle 750g', price: 37.99, store: 'shoprite', category: 'pantry', validTo: VALID_TO},
  ];

  const items = buildThreeStoreSpecialsFromOffers(offers, {todayIso: TODAY});
  assert.equal(items.length, 1);
  assert.equal(items[0].productName, 'Nola Original Mayonnaise');
  assert.equal(items[0].cheapestStores[0].storeLabel, 'Shoprite');
});

test('canvas dimensions and download filename match requested Instagram/TikTok specs', () => {
  assert.equal(CANVAS_DIMENSIONS.square.width, 1080);
  assert.equal(CANVAS_DIMENSIONS.square.height, 1080);
  assert.equal(CANVAS_DIMENSIONS.story.width, 1080);
  assert.equal(CANVAS_DIMENSIONS.story.height, 1920);
  assert.equal(
    makePostDownloadFilename('White Star Super Maize Meal', 'square'),
    'grocery-buddy-white-star-super-maize-meal-1080x1080.png'
  );
  assert.equal(
    makePostDownloadFilename('KOO Baked Beans', 'story'),
    'grocery-buddy-koo-baked-beans-1080x1920.png'
  );
});

test('enforceMaxHashtags and sanitizeGeneratedCaptions cap hashtags at 4 per platform', () => {
  const noisy =
    'Check www.grocerybuddyza.co.za before shopping! #GroceryBuddyZA #SaveMoney #Mzansi #Checkers #PicknPay #Shoprite';
  const cleaned = enforceMaxHashtags(noisy, 4);
  assert.equal(extractHashtags(cleaned).length, 4);
  assert.ok(!cleaned.includes('#PicknPay'));

  const sanitized = sanitizeGeneratedCaptions({
    facebook: {
      hook: 'Stop checking three flyers #GroceryBuddyZA',
      caption: 'White Star 5kg: PnP R59.99, Checkers R74.99, Shoprite R79.99. #MZansi #Specials #Groceries #ExtraTag1 #ExtraTag2',
    },
    instagram: {
      hook: 'Same bag, different till.',
      caption: 'Save time at www.grocerybuddyza.co.za #SA #FoodPrices #Checkers #PicknPay #Shoprite',
    },
    tiktok: {
      hook: 'Wait before you checkout!',
      caption: 'Compare in seconds at www.grocerybuddyza.co.za #MzansiTok #BudgetSA',
    },
  });

  for (const key of ['facebook', 'instagram', 'tiktok'] as const) {
    const combined = formatPlatformCopyText(sanitized[key]);
    assert.ok(extractHashtags(combined).length <= 4, `${key} exceeded 4 hashtags`);
  }
});

test('wrapCanvasTextLines wraps long product titles cleanly without exceeding maxLines', () => {
  const measure = (txt: string) => txt.length * 10;
  const lines = wrapCanvasTextLines(
    measure,
    'NIVEA Radiant & Beauty Even Glow Body Lotion Special Edition',
    180,
    2
  );
  assert.equal(lines.length, 2);
  assert.ok(lines[0].length * 10 <= 180);
  assert.ok(lines[1].endsWith('…'));
});
