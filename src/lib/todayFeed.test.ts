import assert from 'node:assert/strict';
import test from 'node:test';
import type {ContentSpecialItem} from './contentPost';
import {
  BEST_DEAL_HOUR_MS,
  BEST_DEAL_ROTATION_POOL_SIZE,
  buildTodayShelfOrder,
  buildTodayShelves,
  filterTodayFeedCandidates,
  getBestDealHourSlot,
  getTodayFeedProductId,
  pickBestDealToday,
  selectTodayFeedCandidates,
  type TodayFeedPayload,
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
        price: 50,
        formattedPrice: 'R50.00',
        isCheapest: true,
        isTie: false,
      },
      {
        store: 'shoprite',
        storeLabel: 'Shoprite',
        price: 70,
        formattedPrice: 'R70.00',
        isCheapest: false,
        isTie: false,
      },
    ],
    cheapestStores: [],
    lowestPrice: 50,
    highestPrice: 70,
    priceDiff: 20,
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

test('pickBestDealToday picks believable deals by ratio, preferring explicit images, and rotates hourly', () => {
  const singleStore = makeItem({
    id: 'single',
    lowestPrice: 50,
    highestPrice: 100,
    priceDiff: 50,
    stores: [makeItem().stores[0]],
  });
  const alcohol = makeItem({
    id: 'wine',
    category: 'liquor',
    isAlcohol: true,
    lowestPrice: 100,
    highestPrice: 180,
    priceDiff: 80,
  });
  const shampoo = makeItem({
    id: 'shampoo',
    category: 'personal',
    lowestPrice: 60,
    highestPrice: 100,
    priceDiff: 40,
  });
  const mismatchedPack = makeItem({
    id: 'mismatch',
    lowestPrice: 25,
    highestPrice: 100,
    priceDiff: 75, // 75% > 60%
  });
  const smallRatio = makeItem({
    id: 'small-ratio',
    lowestPrice: 100,
    highestPrice: 120,
    priceDiff: 20, // 16.7%
  });
  const bestNoImg = makeItem({
    id: 'best-no-img',
    lowestPrice: 40,
    highestPrice: 100,
    priceDiff: 60, // 60%
  });
  const bestWithImg = makeItem({
    id: 'best-with-img',
    lowestPrice: 50,
    highestPrice: 100,
    priceDiff: 50, // 50%
    imageCandidates: [
      {
        store: 'checkers',
        rawName: 'Best With Img',
        explicitImages: ['https://example.com/item.webp'],
      },
    ],
  });
  const secondWithImg = makeItem({
    id: 'second-with-img',
    lowestPrice: 60,
    highestPrice: 100,
    priceDiff: 40, // 40%
    imageCandidates: [
      {
        store: 'shoprite',
        rawName: 'Second With Img',
        explicitImages: ['https://example.com/item2.webp'],
      },
    ],
  });

  const hour0 = new Date(0);
  const hour1 = new Date(BEST_DEAL_HOUR_MS);
  const hour2 = new Date(BEST_DEAL_HOUR_MS * 2);

  // Prefers explicit image among valid candidates and ranks by ratio on hour 0
  assert.equal(
    pickBestDealToday(
      [singleStore, alcohol, shampoo, mismatchedPack, smallRatio, bestNoImg, bestWithImg, secondWithImg],
      hour0
    )?.id,
    'best-with-img'
  );
  // Advances to the next top deal on the following hour and wraps cleanly
  assert.equal(
    pickBestDealToday(
      [singleStore, alcohol, shampoo, mismatchedPack, smallRatio, bestNoImg, bestWithImg, secondWithImg],
      hour1
    )?.id,
    'second-with-img'
  );
  assert.equal(
    pickBestDealToday(
      [singleStore, alcohol, shampoo, mismatchedPack, smallRatio, bestNoImg, bestWithImg, secondWithImg],
      hour2
    )?.id,
    'best-with-img'
  );
  // Without explicit images, picks largest priceDiff / highestPrice <= 0.6 on hour 0 and rotates on hour 1
  assert.equal(
    pickBestDealToday([singleStore, alcohol, shampoo, mismatchedPack, smallRatio, bestNoImg], hour0)?.id,
    'best-no-img'
  );
  assert.equal(
    pickBestDealToday([singleStore, alcohol, shampoo, mismatchedPack, smallRatio, bestNoImg], hour1)?.id,
    'small-ratio'
  );
  // Caps rotation pool at BEST_DEAL_ROTATION_POOL_SIZE top deals
  const manyDeals = Array.from({length: BEST_DEAL_ROTATION_POOL_SIZE + 5}, (_, i) =>
    makeItem({
      id: `deal-${String(i).padStart(2, '0')}`,
      lowestPrice: 50 + i,
      highestPrice: 120,
      priceDiff: 70 - i,
      imageCandidates: [
        {
          store: 'checkers',
          rawName: `Deal ${i}`,
          explicitImages: [`https://example.com/${i}.webp`],
        },
      ],
    })
  );
  assert.equal(
    pickBestDealToday(manyDeals, new Date(BEST_DEAL_HOUR_MS * BEST_DEAL_ROTATION_POOL_SIZE))?.id,
    'deal-00'
  );
  assert.equal(getBestDealHourSlot(new Date(BEST_DEAL_HOUR_MS * 5 + 12345)), 5);
  // Returns null if none qualify
  assert.equal(pickBestDealToday([singleStore, alcohol, shampoo, mismatchedPack], hour0), null);
  assert.equal(pickBestDealToday([], hour0), null);
});

test('buildTodayShelfOrder puts biggest savings first midweek and braai first Fri/Sat', () => {
  const wed = new Date(2026, 5, 10);
  assert.deepEqual(
    buildTodayShelfOrder(wed).map((s) => s.id),
    ['bigsave', 'braai', 'fresh', 'snacks', 'staples']
  );

  const fri = new Date(2026, 5, 12);
  assert.deepEqual(
    buildTodayShelfOrder(fri).map((s) => s.id),
    ['braai', 'bigsave', 'fresh', 'snacks', 'staples']
  );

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

test('buildTodayShelves excludes alcohol, mismatched packs, expensive staples, and non-food staples', () => {
  const items: ContentSpecialItem[] = [
    ...Array.from({length: 5}, (_, i) =>
      makeItem({
        id: `staple-${i}`,
        productName: `Maize Meal ${i}`,
        isStaple: true,
        category: 'pantry',
        lowestPrice: 50,
        highestPrice: 70,
        priceDiff: 20,
      })
    ),
    makeItem({
      id: 'expensive-staple',
      productName: 'Bulk Rice Pallet',
      isStaple: true,
      category: 'pantry',
      lowestPrice: 1073.95,
      highestPrice: 1200,
      priceDiff: 126.05,
    }),
    makeItem({
      id: 'shampoo-staple',
      productName: 'Everyday Shampoo 500ml',
      isStaple: true,
      category: 'personal',
      lowestPrice: 45,
      highestPrice: 60,
      priceDiff: 15,
    }),
    makeItem({
      id: 'alcohol-item',
      productName: 'Red Wine 750ml',
      isAlcohol: true,
      isStaple: true,
      isWeekendSpecial: true,
      category: 'liquor',
      lowestPrice: 80,
      highestPrice: 120,
      priceDiff: 40,
    }),
    makeItem({
      id: 'mismatch-bigsave',
      productName: 'Rice 2kg vs 10kg',
      isStaple: false,
      category: 'pantry',
      lowestPrice: 30,
      highestPrice: 150,
      priceDiff: 120, // 80% > 60%
    }),
  ];

  const shelves = buildTodayShelves(items, new Date(2026, 5, 10));
  for (const shelf of shelves) {
    assert.equal(shelf.items.some((i) => i.isAlcohol), false);
  }
  const staples = shelves.find((s) => s.id === 'staples');
  assert.ok(staples);
  assert.equal(staples.items.some((i) => i.id === 'expensive-staple'), false);
  assert.equal(staples.items.some((i) => i.id === 'shampoo-staple'), false);

  const bigsave = shelves.find((s) => s.id === 'bigsave');
  assert.ok(bigsave);
  assert.equal(bigsave.items.some((i) => i.id === 'mismatch-bigsave'), false);
});

test('buildTodayShelves hides shelves with fewer than 4 items and caps at 10', () => {
  const items = [
    ...Array.from({length: 12}, (_, i) =>
      makeItem({id: `staple-${i}`, isStaple: true, priceDiff: 2, lowestPrice: 50, highestPrice: 52})
    ),
    ...Array.from({length: 3}, (_, i) =>
      makeItem({id: `braai-${i}`, isBraai: true, isStaple: false, priceDiff: 1, lowestPrice: 50, highestPrice: 51})
    ),
  ];

  const shelves = buildTodayShelves(items, new Date(2026, 5, 10));
  assert.equal(shelves.some((s) => s.id === 'braai'), false);
  const staples = shelves.find((s) => s.id === 'staples');
  assert.ok(staples);
  assert.equal(staples.items.length, 10);
});

test('Festive season shelf picks festive food first and excludes alcohol/household', () => {
  const items: ContentSpecialItem[] = [
    makeItem({id: 'f1', productName: 'Smoked Gammon 2kg', category: 'meat', isAlcohol: false}),
    makeItem({id: 'f2', productName: 'Mince Pies 6 Pack', category: 'bakery', isAlcohol: false}),
    makeItem({id: 'f3', productName: 'Nougat Bar 100g', category: 'snacks', isAlcohol: false}),
    makeItem({id: 'f4', productName: 'Fresh Cream 250ml', category: 'dairy', isAlcohol: false}),
    makeItem({id: 'f-alc', productName: 'Christmas Wine 750ml', category: 'liquor', isAlcohol: true}),
    makeItem({id: 'f-hh', productName: 'Festive Cleaner 500ml', category: 'household', isAlcohol: false}),
  ];

  const shelves = buildTodayShelves(items, new Date(2026, 11, 15));
  const festive = shelves.find((s) => s.id === 'festive');
  assert.ok(festive);
  assert.equal(festive.items.length, 4);
  assert.equal(festive.items.some((i) => i.id === 'f-alc'), false);
  assert.equal(festive.items.some((i) => i.id === 'f-hh'), false);
});

test('filterTodayFeedCandidates enforces SA date expiry and recalculates winner/diff', () => {
  const payload: TodayFeedPayload = {
    v: 1,
    updated: '2026-12-20',
    builtForDate: '2026-12-20',
    shops: {
      checkers: {validFrom: '2026-12-10', validUntil: '2026-12-25', itemCount: 100},
      shoprite: {validFrom: '2026-12-10', validUntil: '2026-12-30', itemCount: 100},
    },
    items: [
      {
        ...makeItem({id: 'multi', lowestPrice: 50, highestPrice: 70, priceDiff: 20}),
        stores: [
          {
            store: 'checkers',
            storeLabel: 'Checkers',
            price: 50,
            formattedPrice: 'R50.00',
            isCheapest: true,
            isTie: false,
            productId: 'checkers-1',
          },
          {
            store: 'shoprite',
            storeLabel: 'Shoprite',
            price: 70,
            formattedPrice: 'R70.00',
            isCheapest: false,
            isTie: false,
            productId: 'shoprite-2',
          },
        ],
        cheapestStores: [],
      },
      {
        ...makeItem({id: 'item-override'}),
        stores: [
          {
            store: 'shoprite',
            storeLabel: 'Shoprite',
            price: 40,
            formattedPrice: 'R40.00',
            isCheapest: true,
            isTie: false,
            validUntil: '2026-12-24',
            productId: 'shoprite-9',
          },
        ],
        cheapestStores: [],
      },
    ],
  };

  // On 2026-12-25 both shops are valid (inclusive validUntil)
  const activeOn25 = filterTodayFeedCandidates(payload, '2026-12-25');
  assert.equal(activeOn25.length, 1);
  assert.equal(activeOn25[0].stores.length, 2);
  assert.equal(getTodayFeedProductId(activeOn25[0]), 'checkers-1');

  // On 2026-12-26 checkers is expired, shoprite survives as sole store with recalculated priceDiff = 0
  const activeOn26 = filterTodayFeedCandidates(payload, '2026-12-26');
  assert.equal(activeOn26.length, 1);
  assert.equal(activeOn26[0].stores.length, 1);
  assert.equal(activeOn26[0].stores[0].store, 'shoprite');
  assert.equal(activeOn26[0].lowestPrice, 70);
  assert.equal(activeOn26[0].priceDiff, 0);
  assert.equal(activeOn26[0].stores[0].isCheapest, true);
  assert.equal(getTodayFeedProductId(activeOn26[0]), 'shoprite-2');
  // Hero excludes single-store item after checkers expires
  assert.equal(pickBestDealToday(activeOn26, new Date(0)), null);
});

test('selectTodayFeedCandidates preserves exact hero rotation and shelf outputs', () => {
  const items: ContentSpecialItem[] = Array.from({length: 40}, (_, i) =>
    makeItem({
      id: `deal-${String(i).padStart(2, '0')}`,
      productName: `Maize Meal ${i} 2.5kg`,
      isStaple: true,
      lowestPrice: 40 + i,
      highestPrice: 100 + i,
      priceDiff: 60,
      imageCandidates:
        i < 30
          ? [{store: 'checkers', rawName: `Maize Meal ${i}`, explicitImages: [`https://example.com/${i}.webp`]}]
          : [],
    })
  );
  const selected = selectTodayFeedCandidates(items);
  assert.ok(selected.length > 0 && selected.length <= items.length);

  for (let h = 0; h < 6; h++) {
    const slotDate = new Date(BEST_DEAL_HOUR_MS * h);
    assert.equal(
      pickBestDealToday(selected, slotDate)?.id,
      pickBestDealToday(items, slotDate)?.id
    );
  }
  const decDate = new Date(2026, 11, 15);
  assert.deepEqual(
    buildTodayShelves(selected, decDate).map((s) => s.items.map((x) => x.id)),
    buildTodayShelves(items, decDate).map((s) => s.items.map((x) => x.id))
  );
});
