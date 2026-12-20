import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyHashtagPlan,
  buildBasketHashtagPlan,
  buildCaptionsTargetKey,
  buildHashtagPlan,
  MAX_TAGS,
  seasonalTags,
  stripHashtags,
} from './contentHashtags';
import {
  extractHashtags,
  filterAndSortContentItems,
  matchesContentTheme,
  type ContentSpecialItem,
} from './contentPost';

function makeItem(over: Partial<ContentSpecialItem> = {}): ContentSpecialItem {
  return {
    id: 'x',
    productName: 'Clover Full Cream Milk 2L',
    sizeLabel: '2L',
    category: 'dairy',
    stores: [
      {store: 'checkers', storeLabel: 'Checkers', price: 39.99, formattedPrice: 'R39.99', isCheapest: true, isTie: false},
      {store: 'pnp', storeLabel: 'Pick n Pay', price: 44.99, formattedPrice: 'R44.99', isCheapest: false, isTie: false},
    ],
    cheapestStores: [],
    lowestPrice: 39.99,
    highestPrice: 44.99,
    priceDiff: 5,
    hasSingleWinner: true,
    isStaple: false,
    isBraai: false,
    isAlcohol: false,
    isWeekendSpecial: false,
    validUntilLabel: '',
    imageCandidates: [],
    ...over,
  };
}

const DEC = new Date(2026, 11, 15);

test('hashtag plan: at most 4 tags per platform, no duplicates, product tag first', () => {
  const plan = buildHashtagPlan(makeItem(), DEC);
  for (const platform of ['facebook', 'instagram', 'tiktok'] as const) {
    const tags = plan.platforms[platform];
    assert.ok(tags.length > 0 && tags.length <= MAX_TAGS, `${platform} has ${tags.length}`);
    assert.equal(new Set(tags.map((t) => t.toLowerCase())).size, tags.length);
    assert.equal(tags[0], '#Clover');
    assert.ok(tags.includes('#GroceryBuddyZA'), `${platform} is missing the app tag`);
    assert.ok(tags.every((t) => /^#[A-Za-z0-9]+$/.test(t)), `${platform}: ${tags.join(' ')}`);
  }
  assert.ok(plan.bank.length > MAX_TAGS && plan.bank.length <= 15);
  assert.ok(plan.bank.includes('#GroceryBuddyZA') && plan.bank.includes('#SouthAfrica'));
  assert.ok(plan.groups.retailers.includes('#Checkers') && plan.groups.retailers.includes('#PicknPay'));
});

test('hashtag plan: seasonal tag leads the niche slot in December', () => {
  assert.ok(seasonalTags(DEC).includes('#FestiveSeason'));
  const plan = buildHashtagPlan(makeItem(), DEC);
  assert.ok(plan.platforms.instagram.includes('#FestiveSeason'));
});

test('hashtag plan: braai and alcohol items get matching tags', () => {
  const braai = buildHashtagPlan(
    makeItem({productName: 'Eskort Boerewors 1kg', category: 'meat', isBraai: true}),
    new Date(2026, 5, 10)
  );
  assert.ok(braai.groups.product.includes('#Boerewors'));
  assert.ok(braai.bank.includes('#Braai'));
  const wine = buildHashtagPlan(
    makeItem({productName: 'Fat Bastard Merlot 750ml', category: 'liquor', isAlcohol: true}),
    new Date(2026, 5, 10)
  );
  for (const platform of ['facebook', 'instagram', 'tiktok'] as const) {
    assert.ok(wine.platforms[platform].includes('#DrinkResponsibly'), platform);
  }
});

test('hashtag plan: generic first words are not used as a brand tag', () => {
  const plan = buildHashtagPlan(makeItem({productName: 'Fresh Apples 1kg', category: 'produce'}), new Date(2026, 5, 10));
  assert.ok(!plan.groups.product.includes('#Fresh'));
  assert.ok(plan.platforms.facebook.length > 0);
});

test('applyHashtagPlan replaces model hashtags with the plan and never exceeds 4', () => {
  const plan = buildHashtagPlan(makeItem(), DEC);
  const noisy = {
    facebook: {hook: 'Milk deal #Wow #Cheap', caption: 'Save at Checkers #a #b #c #d #e'},
    instagram: {hook: 'Hook', caption: '#x #y'},
    tiktok: {hook: 'Hook #z', caption: 'Caption'},
  };
  const out = applyHashtagPlan(noisy, plan);
  for (const platform of ['facebook', 'instagram', 'tiktok'] as const) {
    const all = `${out[platform].hook}\n${out[platform].caption}`;
    const tags = extractHashtags(all);
    assert.deepEqual(tags, plan.platforms[platform]);
    assert.equal(extractHashtags(out[platform].hook).length, 0);
  }
  assert.equal(stripHashtags('Hello #one world #two'), 'Hello world');
});

test('new content themes: fresh, snacks, home and biggest savings', () => {
  const milk = makeItem();
  const crisps = makeItem({id: 'c', category: 'snacks', priceDiff: 2, productName: 'Simba Chips 120g'});
  const cleaner = makeItem({id: 'h', category: 'household', priceDiff: 12, productName: 'Handy Andy 750ml'});
  const items = [milk, crisps, cleaner];
  assert.ok(matchesContentTheme(milk, 'fresh'));
  assert.ok(matchesContentTheme(crisps, 'snacks'));
  assert.ok(matchesContentTheme(cleaner, 'home'));
  assert.ok(!matchesContentTheme(crisps, 'bigsave'));
  const big = filterAndSortContentItems(items, 'bigsave');
  assert.deepEqual(big.map((i) => i.id), ['h', 'x']);
  const single = makeItem({id: 's', stores: [milk.stores[0]], priceDiff: 20});
  assert.ok(!matchesContentTheme(single, 'bigsave'));
});

test('buildBasketHashtagPlan covers basket niches, shops, braai/alcohol rules, and caps at 4 per platform', () => {
  const empty = buildBasketHashtagPlan([], DEC);
  assert.ok(empty.platforms.facebook.includes('#GroceryBuddyZA'));
  assert.ok(empty.platforms.facebook.length <= MAX_TAGS);

  const basket = [
    makeItem({
      id: 'b1',
      productName: 'Eskort Boerewors 1kg',
      category: 'meat',
      isBraai: true,
      cheapestStores: [
        {store: 'checkers', storeLabel: 'Checkers', price: 89.99, formattedPrice: 'R89.99', isCheapest: true, isTie: false},
      ],
    }),
    makeItem({
      id: 'b2',
      productName: 'Braai Briquettes 4kg',
      category: 'outdoor',
      isBraai: true,
      cheapestStores: [
        {store: 'makro', storeLabel: 'Makro', price: 79.99, formattedPrice: 'R79.99', isCheapest: true, isTie: false},
      ],
    }),
    makeItem({
      id: 'b3',
      productName: 'Simba Chips 120g',
      category: 'snacks',
      cheapestStores: [
        {store: 'checkers', storeLabel: 'Checkers', price: 19.99, formattedPrice: 'R19.99', isCheapest: true, isTie: false},
      ],
    }),
  ];

  const plan = buildBasketHashtagPlan(basket, DEC);
  for (const platform of ['facebook', 'instagram', 'tiktok'] as const) {
    const tags = plan.platforms[platform];
    assert.ok(tags.length > 0 && tags.length <= MAX_TAGS, `${platform} has ${tags.length}`);
    assert.equal(new Set(tags.map((t) => t.toLowerCase())).size, tags.length);
    assert.ok(tags.includes('#GroceryBuddyZA'), `${platform} missing app tag`);
    assert.ok(tags.includes('#Braai'), `${platform} missing braai tag`);
  }
  assert.ok(plan.groups.retailers.includes('#Checkers'));
  assert.ok(plan.groups.retailers.includes('#Makro'));
  assert.ok(plan.bank.length <= 15);

  const withAlcohol = buildBasketHashtagPlan(
    [
      ...basket,
      makeItem({
        id: 'b4',
        productName: 'Savanna Dry 6 Pack',
        category: 'liquor',
        isAlcohol: true,
      }),
    ],
    DEC
  );
  for (const platform of ['facebook', 'instagram', 'tiktok'] as const) {
    assert.ok(
      withAlcohol.platforms[platform].includes('#DrinkResponsibly'),
      `${platform} missing responsible drinking tag`
    );
  }
});

test('buildCaptionsTargetKey flips when switching modes, pinning, or shuffling basket', () => {
  const a = {id: 'a'};
  const b = {id: 'b'};
  const c = {id: 'c'};
  assert.equal(buildCaptionsTargetKey(false, null, [a, b, c]), '');
  assert.equal(buildCaptionsTargetKey(false, a, [a, b, c]), 'item:a');
  assert.notEqual(
    buildCaptionsTargetKey(false, a, [a, b, c]),
    buildCaptionsTargetKey(false, b, [a, b, c])
  );
  assert.equal(buildCaptionsTargetKey(true, a, []), '');
  const k1 = buildCaptionsTargetKey(true, null, [a, b, c]);
  const k2 = buildCaptionsTargetKey(true, null, [a, c, b]);
  const k3 = buildCaptionsTargetKey(true, null, [a, b]);
  assert.equal(k1, 'basket:a,b,c');
  assert.notEqual(k1, k2);
  assert.notEqual(k1, k3);
  assert.notEqual(k1, buildCaptionsTargetKey(false, a, [a, b, c]));
});

