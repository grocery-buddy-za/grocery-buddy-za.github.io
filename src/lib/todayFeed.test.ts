import assert from 'node:assert/strict';
import test from 'node:test';
import type {ContentSpecialItem} from './contentPost';
import {
  buildTodayShelfOrder,
  buildTodayShelves,
  pickBestDealToday,
} from './todayFeed';

function makeItem(over: Partial<ContentSpecialItem> = {}): ContentSpecialItem {
  return {
    id: 'item-1',
    productName: 'Test Item 1kg',
    sizeLabel: '1kg',
    category: 'pantry',
    stores: [
      {
        store: 'checkers',
        storeLabel: 'Checkers',
        price: 20,
        formattedPrice: 'R20.00',
        isCheapest: true,
        isTie: false,
      },
      {
        store: 'shoprite',
        storeLabel: 'Shoprite',
        price: 30,
        formattedPrice: 'R30.00',
        isCheapest: false,
        isTie: false,
      },
    ],
    cheapestStores: [],
    lowestPrice: 20,
    highestPrice: 30,
    priceDiff: 10,
    hasSingleWinner: true,
    isStaple: true,
    isBraai: false,
    isAlcohol: false,
    isWeekendSpecial: false,
    validUntilLabel: '',
    imageCandidates: [],
    ...over,
  };
}

test('pickBestDealToday chooses the multi-shop product with the largest price gap', () => {
  const singleStore = makeItem({
    id: 'single',
    priceDiff: 50,
    stores: [makeItem().stores[0]],
  });
  const smallGap = makeItem({id: 'small', priceDiff: 5});
  const biggestGap = makeItem({id: 'big', priceDiff: 24.5});

  assert.equal(pickBestDealToday([singleStore, smallGap, biggestGap])?.id, 'big');
  assert.equal(pickBestDealToday([singleStore]), null);
  assert.equal(pickBestDealToday([]), null);
});

test('buildTodayShelfOrder puts biggest savings first midweek and braai first Fri/Sat', () => {
  // Wednesday in June 2026
  const wed = new Date(2026, 5, 10);
  assert.deepEqual(
    buildTodayShelfOrder(wed).map((s) => s.id),
    ['bigsave', 'braai', 'fresh', 'snacks', 'staples']
  );

  // Friday in June 2026
  const fri = new Date(2026, 5, 12);
  assert.deepEqual(
    buildTodayShelfOrder(fri).map((s) => s.id),
    ['braai', 'bigsave', 'fresh', 'snacks', 'staples']
  );

  // Saturday in June 2026
  const sat = new Date(2026, 5, 13);
  assert.equal(buildTodayShelfOrder(sat)[0].id, 'braai');
});

test('buildTodayShelfOrder prepends festive season in December', () => {
  const decTue = new Date(2026, 11, 15);
  assert.deepEqual(
    buildTodayShelfOrder(decTue).map((s) => s.id),
    ['festive', 'bigsave', 'braai', 'fresh', 'snacks', 'staples']
  );
});

test('buildTodayShelves hides shelves with fewer than 4 items and caps at 10', () => {
  const items = [
    ...Array.from({length: 12}, (_, i) =>
      makeItem({id: `staple-${i}`, isStaple: true, priceDiff: 2})
    ),
    ...Array.from({length: 3}, (_, i) =>
      makeItem({id: `braai-${i}`, isBraai: true, isStaple: false, priceDiff: 1})
    ),
  ];

  const shelves = buildTodayShelves(items, new Date(2026, 5, 10));
  assert.equal(shelves.some((s) => s.id === 'braai'), false);
  const staples = shelves.find((s) => s.id === 'staples');
  assert.ok(staples);
  assert.equal(staples.items.length, 10);
});
