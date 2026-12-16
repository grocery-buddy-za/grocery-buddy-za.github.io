import assert from 'node:assert/strict';
import test from 'node:test';
import type {ContentSpecialItem} from './contentPost';
import {
  BASKET_STORY_CTA_SEC,
  BASKET_STORY_HOOK_SEC,
  BASKET_STORY_MAX_ITEMS,
  BASKET_STORY_MIN_ITEMS,
  BASKET_STORY_TOTAL_SEC,
  buildBasketStoryData,
  computeBasketStoryFrameState,
  CONTENT_VIDEO_SPECS,
  makeVideoDownloadFilename,
  pickBasketStoryItems,
  renderBasketStoryFrame,
  renderContentVideoFrame,
} from './contentVideo';

function makeItem(
  id: string,
  productName: string,
  price: number,
  shop: {store: ContentSpecialItem['stores'][number]['store']; label: string},
  opts?: {
    sizeLabel?: string;
    isAlcohol?: boolean;
    validUntilLabel?: string;
    hasPhoto?: boolean;
  }
): ContentSpecialItem {
  const row = {
    store: shop.store,
    storeLabel: shop.label,
    price,
    formattedPrice: `R${price.toFixed(2)}`,
    isCheapest: true,
    isTie: false,
  };
  return {
    id,
    productName,
    sizeLabel: opts?.sizeLabel ?? '1kg',
    category: 'pantry',
    stores: [row],
    cheapestStores: [row],
    lowestPrice: price,
    highestPrice: price,
    priceDiff: 0,
    hasSingleWinner: true,
    isStaple: true,
    isBraai: false,
    isAlcohol: opts?.isAlcohol ?? false,
    isWeekendSpecial: true,
    validUntilLabel: opts?.validUntilLabel ?? '',
    imageCandidates: opts?.hasPhoto
      ? [
          {
            store: shop.store,
            rawName: productName,
            explicitImages: [`https://example.com/${id}.webp`],
          },
        ]
      : [],
  };
}

function createMockCanvasContext(): {
  ctx: CanvasRenderingContext2D;
  texts: string[];
} {
  const texts: string[] = [];
  const mock = {
    fillStyle: '#000000',
    strokeStyle: '#000000',
    lineWidth: 1,
    lineCap: 'butt' as CanvasLineCap,
    font: '400 16px sans-serif',
    textAlign: 'left' as CanvasTextAlign,
    textBaseline: 'alphabetic' as CanvasTextBaseline,
    globalAlpha: 1,
    shadowColor: 'transparent',
    shadowBlur: 0,
    shadowOffsetX: 0,
    shadowOffsetY: 0,
    imageSmoothingEnabled: true,
    imageSmoothingQuality: 'high' as ImageSmoothingQuality,
    save() {},
    restore() {},
    translate() {},
    scale() {},
    rotate() {},
    beginPath() {},
    closePath() {},
    moveTo() {},
    lineTo() {},
    quadraticCurveTo() {},
    arc() {},
    clip() {},
    fill() {},
    stroke() {},
    fillRect() {},
    setLineDash() {},
    drawImage() {},
    fillText(text: string) {
      texts.push(String(text));
    },
    measureText(text: string) {
      const m = /\b(\d+)px\b/.exec(mock.font);
      const px = m ? Number(m[1]) : 16;
      return {width: String(text).length * px * 0.56} as TextMetrics;
    },
  };
  const ctx = mock as unknown as CanvasRenderingContext2D;

  return {ctx, texts};
}

const FIVE_ITEMS: ContentSpecialItem[] = [
  makeItem('i1', 'Albany Bread White', 18.99, {store: 'checkers', label: 'Checkers'}, {
    sizeLabel: '700g',
    validUntilLabel: '',
    hasPhoto: true,
  }),
  makeItem('i2', 'Clover Full Cream Milk', 32.5, {store: 'pnp', label: 'Pick n Pay'}, {
    sizeLabel: '2L',
    validUntilLabel: 'Valid until 28 Dec',
    hasPhoto: true,
  }),
  makeItem('i3', 'Tastic Long Grain Rice', 39.99, {store: 'shoprite', label: 'Shoprite'}, {
    sizeLabel: '2kg',
    hasPhoto: true,
  }),
  makeItem('i4', 'Koo Baked Beans', 16.49, {store: 'woolworths', label: 'Woolworths'}, {
    sizeLabel: '410g',
    hasPhoto: true,
  }),
  makeItem('i5', 'Jacobs Kronung Coffee', 119.99, {store: 'makro', label: 'Makro'}, {
    sizeLabel: '200g',
    hasPhoto: true,
  }),
];

test('CONTENT_VIDEO_SPECS defines basket-story as 20s 1080x1920 30fps and filename helper uses basket slug', () => {
  const spec = CONTENT_VIDEO_SPECS['basket-story'];
  assert.equal(spec.format, 'basket-story');
  assert.equal(spec.title, 'Basket Story');
  assert.equal(spec.subtitle, '1080×1920 · 20s · Shorts / Reels / TikTok');
  assert.equal(spec.width, 1080);
  assert.equal(spec.height, 1920);
  assert.equal(spec.durationSec, 20);
  assert.equal(spec.fps, 30);

  assert.equal(BASKET_STORY_MIN_ITEMS, 3);
  assert.equal(BASKET_STORY_MAX_ITEMS, 5);
  assert.equal(BASKET_STORY_HOOK_SEC, 2.2);
  assert.equal(BASKET_STORY_TOTAL_SEC, 2.8);
  assert.equal(BASKET_STORY_CTA_SEC, 2.0);

  assert.equal(
    makeVideoDownloadFilename('basket', 'basket-story'),
    'grocery-buddy-basket-basket-story-1080x1920.mp4'
  );
});

test('buildBasketStoryData returns null for < 3 items and sums up to 5 items accurately', () => {
  assert.equal(buildBasketStoryData([]), null);
  assert.equal(buildBasketStoryData(FIVE_ITEMS.slice(0, 2)), null);

  const threeData = buildBasketStoryData(FIVE_ITEMS.slice(0, 3));
  assert.ok(threeData);
  assert.equal(threeData.entries.length, 3);
  assert.equal(threeData.total, 91.48);
  assert.equal(threeData.formattedTotal, 'R91.48');
  assert.equal(threeData.shopsLabel, 'Checkers · Pick n Pay · Shoprite');
  assert.equal(threeData.validUntilLabel, 'Valid until 28 Dec');

  const extraItems = [
    ...FIVE_ITEMS,
    makeItem('i6', 'Oros Orange Squash', 42.0, {store: 'clicks', label: 'Clicks'}, {hasPhoto: true}),
  ];
  const fiveData = buildBasketStoryData(extraItems);
  assert.ok(fiveData);
  assert.equal(fiveData.entries.length, 5);
  assert.equal(fiveData.total, 227.96);
  assert.equal(fiveData.formattedTotal, 'R227.96');
  assert.equal(fiveData.shopsLabel, 'Checkers · Pick n Pay · Shoprite +2');
  assert.equal(fiveData.entries[0].formattedPrice, 'R18.99');
  assert.equal(fiveData.entries[1].formattedPrice, 'R32.50');
  assert.equal(fiveData.entries[1].shopLabel, 'Pick n Pay');
});

test('computeBasketStoryFrameState resolves scene boundaries and running/count-up totals for 5 and 3 items', () => {
  const fiveData = buildBasketStoryData(FIVE_ITEMS)!;

  const hookMid = computeBasketStoryFrameState(fiveData.entries, 1.0, 20);
  assert.equal(hookMid.scene, 'hook');
  assert.equal(hookMid.itemIndex, -1);
  assert.equal(hookMid.runningTotal, 0);

  // 5 items: 13s / 5 = 2.6s per item -> [2.2, 4.8), [4.8, 7.4), ..., [12.6, 15.2)
  const item0 = computeBasketStoryFrameState(fiveData.entries, 2.25, 20);
  assert.equal(item0.scene, 'item');
  assert.equal(item0.itemIndex, 0);
  assert.equal(item0.runningTotal, 18.99);

  const item2 = computeBasketStoryFrameState(fiveData.entries, 8.0, 20);
  assert.equal(item2.scene, 'item');
  assert.equal(item2.itemIndex, 2);
  assert.equal(item2.runningTotal, 91.48);

  const item4 = computeBasketStoryFrameState(fiveData.entries, 15.1, 20);
  assert.equal(item4.scene, 'item');
  assert.equal(item4.itemIndex, 4);
  assert.equal(item4.runningTotal, fiveData.total);

  // Total scene: [15.2, 18.0) counts up over first 60% (1.68s => 16.88s)
  const totalStart = computeBasketStoryFrameState(fiveData.entries, 15.2, 20);
  assert.equal(totalStart.scene, 'total');
  assert.equal(totalStart.displayTotal, 0);

  const totalCounting = computeBasketStoryFrameState(fiveData.entries, 16.0, 20);
  assert.equal(totalCounting.scene, 'total');
  assert.ok(totalCounting.displayTotal > 0 && totalCounting.displayTotal < fiveData.total);

  const totalHeld = computeBasketStoryFrameState(fiveData.entries, 17.5, 20);
  assert.equal(totalHeld.scene, 'total');
  assert.equal(totalHeld.displayTotal, fiveData.total);

  const cta = computeBasketStoryFrameState(fiveData.entries, 18.5, 20);
  assert.equal(cta.scene, 'cta');
  assert.equal(cta.displayTotal, fiveData.total);

  // 3 items: 13s / 3 = 4.333s per item
  const threeData = buildBasketStoryData(FIVE_ITEMS.slice(0, 3))!;
  const t3Item0 = computeBasketStoryFrameState(threeData.entries, 2.5, 20);
  const t3Item1 = computeBasketStoryFrameState(threeData.entries, 6.6, 20);
  const t3Item2 = computeBasketStoryFrameState(threeData.entries, 11.2, 20);
  const t3Total = computeBasketStoryFrameState(threeData.entries, 15.25, 20);
  assert.equal(t3Item0.scene, 'item');
  assert.equal(t3Item0.itemIndex, 0);
  assert.equal(t3Item1.scene, 'item');
  assert.equal(t3Item1.itemIndex, 1);
  assert.equal(t3Item2.scene, 'item');
  assert.equal(t3Item2.itemIndex, 2);
  assert.equal(t3Total.scene, 'total');
});

test('pickBasketStoryItems excludes alcohol & < R5, dedupes first word, prefers photos when 5+ exist, and wraps shuffle', () => {
  const poolInput: ContentSpecialItem[] = [
    makeItem('alc', 'Castle Lager 6 Pack', 89.99, {store: 'pnp', label: 'Pick n Pay'}, {isAlcohol: true, hasPhoto: true}),
    makeItem('cheap', 'Chappies Bubblegum', 2.5, {store: 'shoprite', label: 'Shoprite'}, {hasPhoto: true}),
    makeItem('dup1', 'Albany Brown Bread', 16.99, {store: 'pnp', label: 'Pick n Pay'}, {hasPhoto: true}),
    makeItem('dup2', 'Albany White Bread', 17.99, {store: 'checkers', label: 'Checkers'}, {hasPhoto: true}),
    makeItem('no-photo', 'NoPhoto Sugar', 34.99, {store: 'checkers', label: 'Checkers'}, {hasPhoto: false}),
    makeItem('p2', 'Clover Cheese', 59.99, {store: 'pnp', label: 'Pick n Pay'}, {hasPhoto: true}),
    makeItem('p3', 'Tastic Rice', 39.99, {store: 'shoprite', label: 'Shoprite'}, {hasPhoto: true}),
    makeItem('p4', 'Koo Chakalaka', 21.99, {store: 'woolworths', label: 'Woolworths'}, {hasPhoto: true}),
    makeItem('p5', 'Jacobs Coffee', 119.99, {store: 'makro', label: 'Makro'}, {hasPhoto: true}),
    makeItem('p6', 'Oros Squash', 42.99, {store: 'clicks', label: 'Clicks'}, {hasPhoto: true}),
    makeItem('p7', 'Nutella Spread', 79.99, {store: 'dischem', label: 'Dis-Chem'}, {hasPhoto: true}),
  ];

  const batch0 = pickBasketStoryItems(poolInput, 0);
  assert.equal(batch0.length, 5);
  assert.deepEqual(
    batch0.map((x) => x.id),
    ['dup1', 'p2', 'p3', 'p4', 'p5']
  );
  assert.ok(!batch0.some((x) => x.id === 'alc' || x.id === 'cheap' || x.id === 'dup2' || x.id === 'no-photo'));

  // 7 photo-backed deduped items -> shuffle=1 starts at index 5 and wraps: [5, 6, 0, 1, 2]
  const batch1 = pickBasketStoryItems(poolInput, 1);
  assert.deepEqual(
    batch1.map((x) => x.id),
    ['p6', 'p7', 'dup1', 'p2', 'p3']
  );

  // When fewer than 5 items have photos, fallback includes photo-less items too
  const mixedFewPhotos = [
    makeItem('a', 'Apple Bag', 25, {store: 'checkers', label: 'Checkers'}, {hasPhoto: true}),
    makeItem('b', 'Banana Bunch', 18, {store: 'pnp', label: 'Pick n Pay'}, {hasPhoto: false}),
    makeItem('c', 'Cereal Box', 49, {store: 'shoprite', label: 'Shoprite'}, {hasPhoto: false}),
  ];
  const fallbackPick = pickBasketStoryItems(mixedFewPhotos, 0);
  assert.deepEqual(
    fallbackPick.map((x) => x.id),
    ['a', 'b', 'c']
  );
});

test('renderBasketStoryFrame and renderContentVideoFrame run all scenes (and empty fallback) without throwing', () => {
  const {ctx: emptyCtx, texts: emptyTexts} = createMockCanvasContext();
  renderBasketStoryFrame(emptyCtx, null, 0);
  assert.ok(emptyTexts.includes('Pick at least 3 products'));

  const {ctx: viaRouterEmpty, texts: routerEmptyTexts} = createMockCanvasContext();
  renderContentVideoFrame(viaRouterEmpty, 'basket-story', FIVE_ITEMS[0], 0, null, {
    items: FIVE_ITEMS.slice(0, 2),
  });
  assert.ok(routerEmptyTexts.includes('Pick at least 3 products'));

  const data = buildBasketStoryData(FIVE_ITEMS)!;
  const seenTexts: string[] = [];
  for (let frame = 0; frame <= 20 * 30; frame += 15) {
    const tSec = frame / 30;
    const {ctx, texts} = createMockCanvasContext();
    renderBasketStoryFrame(ctx, data, tSec);
    seenTexts.push(...texts);

    const {ctx: routedCtx} = createMockCanvasContext();
    renderContentVideoFrame(routedCtx, 'basket-story', FIVE_ITEMS[0], tSec, null, {
      items: FIVE_ITEMS,
    });
  }

  assert.ok(seenTexts.some((txt) => txt.includes('5 PRODUCTS · ONE BASKET')));
  assert.ok(seenTexts.some((txt) => txt.includes('BASKET TOTAL')));
  assert.ok(seenTexts.some((txt) => txt.includes('Compare your whole list')));
  assert.ok(seenTexts.some((txt) => txt.includes('free in the app')));
});
