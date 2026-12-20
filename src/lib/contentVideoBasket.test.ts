import assert from 'node:assert/strict';
import test from 'node:test';
import type {ContentSpecialItem} from './contentPost';
import {
  BASKET_STORY_CTA_SEC,
  BASKET_STORY_HOOK_SEC,
  BASKET_STORY_MAX_ITEMS,
  BASKET_STORY_MIN_ITEMS,
  BASKET_STORY_TOTAL_SEC,
  type BasketStyle,
  buildBasketStoryData,
  computeBasketSavings,
  computeBasketStoryFrameState,
  CONTENT_VIDEO_SPECS,
  getDominantColour,
  isBulkPackItem,
  makeVideoDownloadFilename,
  pickBasketPersonality,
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
  fontSizes: Set<number>;
  strokeTextCount: () => number;
} {
  const texts: string[] = [];
  const fontSizes = new Set<number>();
  let strokeTextCalls = 0;
  const makeGradient = () => ({addColorStop() {}});
  const mock: Record<string, unknown> = {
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
    arcTo() {},
    arc() {},
    rect() {},
    clip() {},
    fill() {},
    stroke() {},
    fillRect() {},
    setLineDash() {},
    drawImage() {},
    createLinearGradient: makeGradient,
    createRadialGradient: makeGradient,
    fillText(text: string) {
      texts.push(String(text));
      const m = /\b(\d+)px\b/.exec(String(mock.font));
      if (m) fontSizes.add(Number(m[1]));
    },
    strokeText(text: string) {
      strokeTextCalls += 1;
      texts.push(String(text));
    },
    measureText(text: string) {
      const m = /\b(\d+)px\b/.exec(String(mock.font));
      const px = m ? Number(m[1]) : 16;
      return {width: String(text).length * px * 0.56} as TextMetrics;
    },
  };
  const proxy = new Proxy(mock, {
    get(target, prop) {
      if (prop in target) return target[prop as string];
      return () => undefined;
    },
  });
  const ctx = proxy as unknown as CanvasRenderingContext2D;

  return {ctx, texts, fontSizes, strokeTextCount: () => strokeTextCalls};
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
  assert.equal(
    makeVideoDownloadFilename('basket-keynote', 'basket-story'),
    'grocery-buddy-basket-keynote-basket-story-1080x1920.mp4'
  );
  assert.equal(
    makeVideoDownloadFilename('basket-material', 'basket-story'),
    'grocery-buddy-basket-material-basket-story-1080x1920.mp4'
  );
  assert.equal(
    makeVideoDownloadFilename('basket-wrapped', 'basket-story'),
    'grocery-buddy-basket-wrapped-basket-story-1080x1920.mp4'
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

test('computeBasketStoryFrameState tracks prevTotal and displayRunning count-up across scenes', () => {
  const data = buildBasketStoryData(FIVE_ITEMS)!;
  const hookState = computeBasketStoryFrameState(data.entries, 1.0, 20);
  assert.equal(hookState.prevTotal, 0);
  assert.equal(hookState.displayRunning, 0);

  // Item 0: slot = [2.2, 4.8) (slot length = 2.6s), prevTotal = 0, runningTotal = 18.99
  const i0Start = computeBasketStoryFrameState(data.entries, 2.2, 20);
  assert.equal(i0Start.scene, 'item');
  assert.equal(i0Start.itemIndex, 0);
  assert.equal(i0Start.sceneProgress, 0);
  assert.equal(i0Start.prevTotal, 0);
  assert.equal(i0Start.displayRunning, 0);

  const i0Settled = computeBasketStoryFrameState(data.entries, 2.2 + 2.6 * 0.25 + 1e-6, 20);
  assert.equal(i0Settled.scene, 'item');
  assert.equal(i0Settled.itemIndex, 0);
  assert.ok(i0Settled.sceneProgress >= 0.25);
  assert.equal(i0Settled.displayRunning, i0Settled.runningTotal);

  // Item 1: slot = [4.8, 7.4), prevTotal = 18.99, runningTotal = 51.49
  const i1Start = computeBasketStoryFrameState(data.entries, 4.8, 20);
  assert.equal(i1Start.scene, 'item');
  assert.equal(i1Start.itemIndex, 1);
  assert.equal(i1Start.sceneProgress, 0);
  assert.equal(i1Start.prevTotal, 18.99);
  assert.equal(i1Start.displayRunning, i1Start.prevTotal);

  const i1Mid = computeBasketStoryFrameState(data.entries, 4.8 + 2.6 * 0.12, 20);
  assert.ok(i1Mid.displayRunning > i1Mid.prevTotal && i1Mid.displayRunning < i1Mid.runningTotal);

  const i1Settled = computeBasketStoryFrameState(data.entries, 4.8 + 2.6 * 0.3, 20);
  assert.equal(i1Settled.displayRunning, i1Settled.runningTotal);

  const totalScene = computeBasketStoryFrameState(data.entries, 16.0, 20);
  assert.equal(totalScene.displayRunning, data.total);

  const ctaScene = computeBasketStoryFrameState(data.entries, 19.0, 20);
  assert.equal(ctaScene.displayRunning, data.total);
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

test('renderBasketStoryFrame renders Keynote, Material, and Wrapped styles for 3/4/5 items across 0..600 without throwing', () => {
  const {ctx: emptyCtx, texts: emptyTexts} = createMockCanvasContext();
  renderBasketStoryFrame(emptyCtx, null, 0);
  assert.ok(emptyTexts.includes('Pick at least 3 products'));

  const {ctx: viaRouterEmpty, texts: routerEmptyTexts} = createMockCanvasContext();
  renderContentVideoFrame(viaRouterEmpty, 'basket-story', FIVE_ITEMS[0], 0, null, {
    items: FIVE_ITEMS.slice(0, 2),
  });
  assert.ok(routerEmptyTexts.includes('Pick at least 3 products'));

  const exactPriceItems: ContentSpecialItem[] = [
    makeItem('p180', 'Steakhouse Rump Pack', 180.45, {store: 'checkers', label: 'Checkers'}, {
      sizeLabel: '1kg',
      validUntilLabel: 'Valid until 28 Dec',
      hasPhoto: true,
    }),
    ...FIVE_ITEMS.slice(1),
  ];
  const exactData = buildBasketStoryData(exactPriceItems)!;
  const styles: BasketStyle[] = ['keynote', 'material', 'wrapped', 'receipt'];

  // Verify split-price bp() rendering for keynote & material vs single string for wrapped & receipt
  for (const style of styles) {
    const {ctx, texts} = createMockCanvasContext();
    // t = 3.5s is inside item 0 (when price has finished animating past 0.4s into slot)
    renderBasketStoryFrame(ctx, exactData, 3.5, new Map(), style);
    if (style === 'wrapped' || style === 'receipt') {
      assert.ok(
        texts.includes('R180.45'),
        `Expected ${style} style to draw 'R180.45', got ${JSON.stringify(texts)}`
      );
    } else {
      assert.ok(
        texts.includes('180'),
        `Expected ${style} style to draw '180', got ${JSON.stringify(texts)}`
      );
      assert.ok(
        texts.includes('.45'),
        `Expected ${style} style to draw '.45', got ${JSON.stringify(texts)}`
      );
    }
  }

  // Sweep frames 0..600 (step 2) across all 4 styles and 3, 4, 5 products, with empty map and null images
  for (const style of styles) {
    for (const count of [3, 4, 5]) {
      const subset = FIVE_ITEMS.slice(0, count);
      const data = buildBasketStoryData(subset)!;
      const emptyImages = new Map<string, HTMLImageElement | null>();
      const nullImages = new Map<string, HTMLImageElement | null>(
        subset.map((it) => [it.id, null])
      );
      const loadedMockImages = new Map<string, HTMLImageElement | null>(
        subset.map((it) => [
          it.id,
          {naturalWidth: 400, naturalHeight: 300, width: 400, height: 300} as HTMLImageElement,
        ])
      );

      for (let frame = 0; frame <= 600; frame += 2) {
        const tSec = frame / 30;
        const {ctx: ctxEmpty} = createMockCanvasContext();
        renderBasketStoryFrame(ctxEmpty, data, tSec, emptyImages, style);

        if (frame % 30 === 0) {
          const {ctx: ctxNull} = createMockCanvasContext();
          renderBasketStoryFrame(ctxNull, data, tSec, nullImages, style);

          const {ctx: ctxImg} = createMockCanvasContext();
          renderContentVideoFrame(ctxImg, 'basket-story', subset[0], tSec, null, {
            items: subset,
            images: loadedMockImages,
            style,
          });
        }
      }
    }
  }

  // Verify key scene copy across styles
  for (const style of styles) {
    const seen: string[] = [];
    for (const tSec of [1.5, 3.5, 16.5, 19.0]) {
      const {ctx, texts} = createMockCanvasContext();
      renderContentVideoFrame(ctx, 'basket-story', FIVE_ITEMS[0], tSec, null, {
        items: FIVE_ITEMS,
        images: new Map(),
        style,
      });
      seen.push(...texts);
    }
    if (style === 'receipt') {
      assert.ok(seen.includes('GROCERY BUDDY'));
      assert.ok(seen.includes('LOWEST PRICES TODAY'));
      assert.ok(seen.includes('YOUR BASKET'));
      assert.ok(seen.includes('TOTAL'));
    } else {
      assert.ok(seen.some((t) => t.toLowerCase().includes('basket total')));
    }
    assert.ok(seen.some((t) => t.includes('Compare your')));
    assert.ok(seen.some((t) => t.includes('free in the app')));
  }
});

test('computeBasketSavings only reports positive savings when comparing 2+ stores', () => {
  const single = computeBasketSavings({
    lowestPrice: 39.99,
    highestPrice: 59.99,
    stores: [
      {store: 'checkers', storeLabel: 'Checkers', price: 39.99, formattedPrice: 'R39.99', isCheapest: true, isTie: false},
    ],
  });
  assert.equal(single.storeCount, 1);
  assert.equal(single.savings, 0);

  const equal = computeBasketSavings({
    lowestPrice: 25,
    highestPrice: 25,
    stores: [
      {store: 'checkers', storeLabel: 'Checkers', price: 25, formattedPrice: 'R25.00', isCheapest: true, isTie: true},
      {store: 'pnp', storeLabel: 'Pick n Pay', price: 25, formattedPrice: 'R25.00', isCheapest: true, isTie: true},
    ],
  });
  assert.equal(equal.storeCount, 2);
  assert.equal(equal.savings, 0);

  const multi = computeBasketSavings({
    lowestPrice: 29.95,
    highestPrice: 44.5,
    stores: [
      {store: 'checkers', storeLabel: 'Checkers', price: 29.95, formattedPrice: 'R29.95', isCheapest: true, isTie: false},
      {store: 'pnp', storeLabel: 'Pick n Pay', price: 44.5, formattedPrice: 'R44.50', isCheapest: false, isTie: false},
    ],
  });
  assert.equal(multi.storeCount, 2);
  assert.equal(multi.highestPrice, 44.5);
  assert.equal(multi.savings, 14.55);
});

test('pickBasketPersonality classifies baskets deterministically across all labels', () => {
  assert.equal(
    pickBasketPersonality([
      {category: 'meat', shopLabel: 'Checkers'},
      {category: 'outdoor', shopLabel: 'Shoprite'},
      {category: 'drinks', shopLabel: 'Checkers'},
    ]),
    'The Braai Legend'
  );
  assert.equal(
    pickBasketPersonality([
      {category: 'pantry', shopLabel: 'Shoprite'},
      {category: 'pantry', shopLabel: 'Checkers'},
      {category: 'drinks', shopLabel: 'Pick n Pay'},
    ]),
    'The Pantry Planner'
  );
  assert.equal(
    pickBasketPersonality([
      {category: 'dairy', shopLabel: 'Checkers'},
      {category: 'bakery', shopLabel: 'Checkers'},
      {category: 'pantry', shopLabel: 'Pick n Pay'},
    ]),
    'The Breakfast Club'
  );
  assert.equal(
    pickBasketPersonality([
      {category: 'drinks', shopLabel: 'Checkers'},
      {category: 'snacks', shopLabel: 'Pick n Pay'},
      {category: 'frozen', shopLabel: 'Shoprite'},
    ]),
    'The Shop-Hopper'
  );
  assert.equal(
    pickBasketPersonality([
      {category: 'drinks', shopLabel: 'Checkers'},
      {category: 'snacks', shopLabel: 'Checkers'},
      {category: 'frozen', shopLabel: 'Checkers'},
    ]),
    'The One-Stop Shopper'
  );
  assert.equal(
    pickBasketPersonality([
      {category: 'drinks', shopLabel: 'Checkers'},
      {category: 'snacks', shopLabel: 'Pick n Pay'},
      {category: 'frozen', shopLabel: 'Checkers'},
    ]),
    'The All-Rounder'
  );
});

test('getDominantColour picks chromatic product hue and falls back to brand colour for white/transparent images', () => {
  // 2x2 all-white image -> brand fallback
  const white = new Uint8ClampedArray([
    255, 255, 255, 255,
    252, 252, 252, 255,
    248, 248, 248, 255,
    255, 255, 255, 0,
  ]);
  const fallback = getDominantColour({data: white, width: 2, height: 2});
  assert.equal(fallback.hex, '#B08426');

  // Mostly white background with 2 crisp emerald green pixels -> green hue wins
  const greenProduct = new Uint8ClampedArray([
    255, 255, 255, 255,
    255, 255, 255, 255,
    16, 163, 127, 255,
    16, 163, 127, 255,
    0, 0, 0, 255,
    0, 0, 0, 0,
  ]);
  const green = getDominantColour({data: greenProduct, width: 3, height: 2});
  assert.ok(green.h >= 150 && green.h <= 180, `Expected teal/green hue, got ${green.h}`);
  assert.ok(green.s <= 0.5, `Expected capped saturation <= 0.5, got ${green.s}`);
});

test('pickBasketStoryItems prefers cached items when isCached predicate is provided', () => {
  const pool = [
    makeItem('u1', 'Apple Juice', 20, {store: 'checkers', label: 'Checkers'}, {hasPhoto: true}),
    makeItem('u2', 'Bread Loaf', 18, {store: 'pnp', label: 'Pick n Pay'}, {hasPhoto: true}),
    makeItem('c1', 'Cheese Block', 65, {store: 'shoprite', label: 'Shoprite'}, {hasPhoto: true}),
    makeItem('u3', 'Detergent Pack', 89, {store: 'checkers', label: 'Checkers'}, {hasPhoto: true}),
    makeItem('c2', 'Eggs Tray', 42, {store: 'pnp', label: 'Pick n Pay'}, {hasPhoto: true}),
    makeItem('u4', 'Flour Bag', 30, {store: 'shoprite', label: 'Shoprite'}, {hasPhoto: true}),
  ];
  const cachedIds = new Set(['c1', 'c2']);
  const picked = pickBasketStoryItems(pool, 0, (item) => cachedIds.has(item.id));
  assert.equal(picked[0].id, 'c1');
  assert.equal(picked[1].id, 'c2');
});

test('WRAPPED redesign shows savings, personality, max 3 font sizes per scene, and no outlined numerals', () => {
  const multiItems: ContentSpecialItem[] = [
    {
      ...FIVE_ITEMS[0],
      stores: [
        {store: 'checkers', storeLabel: 'Checkers', price: 29.95, formattedPrice: 'R29.95', isCheapest: true, isTie: false},
        {store: 'pnp', storeLabel: 'Pick n Pay', price: 39.95, formattedPrice: 'R39.95', isCheapest: false, isTie: false},
      ],
      lowestPrice: 29.95,
      highestPrice: 39.95,
      priceDiff: 10,
    },
    ...FIVE_ITEMS.slice(1),
  ];
  const data = buildBasketStoryData(multiItems)!;
  assert.equal(data.totalSavings, 10);
  assert.ok(data.personality.startsWith('The '));

  const hook = createMockCanvasContext();
  renderBasketStoryFrame(hook.ctx, data, 1.8, new Map(), 'wrapped');
  assert.ok(hook.texts.some((t) => t.startsWith('Your R')));
  assert.ok(hook.texts.includes('Lowest prices we found today.'));
  assert.equal(hook.strokeTextCount(), 0);
  assert.ok(hook.fontSizes.size <= 3, `Hook used ${hook.fontSizes.size} font sizes: ${Array.from(hook.fontSizes)}`);

  const item = createMockCanvasContext();
  renderBasketStoryFrame(item.ctx, data, 3.6, new Map(), 'wrapped');
  assert.ok(item.texts.some((t) => t.startsWith('Lowest at ')));
  assert.ok(item.texts.some((t) => t.includes('Save R10.00 vs the dearest shop')));
  assert.ok(item.texts.includes('SO FAR'));
  assert.equal(item.strokeTextCount(), 0);
  assert.ok(item.fontSizes.size <= 3, `Item used ${item.fontSizes.size} font sizes: ${Array.from(item.fontSizes)}`);

  const total = createMockCanvasContext();
  renderBasketStoryFrame(total.ctx, data, 16.8, new Map(), 'wrapped');
  assert.ok(total.texts.includes('You save R10.00'));
  assert.ok(total.texts.includes('vs the dearest shop we compare'));
  assert.ok(total.texts.includes(data.personality));
  assert.equal(total.strokeTextCount(), 0);
  assert.ok(total.fontSizes.size <= 3, `Total used ${total.fontSizes.size} font sizes: ${Array.from(total.fontSizes)}`);

  const cta = createMockCanvasContext();
  renderBasketStoryFrame(cta.ctx, data, 19.2, new Map(), 'wrapped');
  assert.ok(cta.texts.includes('Compare your whole list'));
  assert.ok(cta.texts.includes('free in the app'));
  assert.equal(cta.strokeTextCount(), 0);
  assert.ok(cta.fontSizes.size <= 3, `CTA used ${cta.fontSizes.size} font sizes: ${Array.from(cta.fontSizes)}`);
});

test('isBulkPackItem and pickBasketStoryItems filter bulk packs while keeping pinned items first and fixed during shuffle', () => {
  const bulkCase = makeItem('bulk-case', 'Coke Case', 289.99, {store: 'makro', label: 'Makro'}, {
    sizeLabel: '24 x 330ml',
    hasPhoto: true,
  });
  const expensiveSingle = makeItem('exp', 'Wagyu Ribeye Slab', 449.99, {store: 'woolworths', label: 'Woolworths'}, {
    sizeLabel: '1.2kg',
    hasPhoto: true,
  });
  const smallMultipack = makeItem('small-mp', 'Roka Instant Noodles', 34.99, {store: 'checkers', label: 'Checkers'}, {
    sizeLabel: '5 x 85g',
    hasPhoto: true,
  });

  assert.equal(isBulkPackItem(bulkCase), true);
  assert.equal(isBulkPackItem(expensiveSingle), true);
  assert.equal(isBulkPackItem(smallMultipack), false);

  const pool: ContentSpecialItem[] = [
    bulkCase,
    expensiveSingle,
    smallMultipack,
    ...FIVE_ITEMS,
    makeItem('extra1', 'Oros Squash', 42.99, {store: 'clicks', label: 'Clicks'}, {hasPhoto: true}),
    makeItem('extra2', 'Nutella Jar', 79.99, {store: 'dischem', label: 'Dis-Chem'}, {hasPhoto: true}),
  ];

  // Default excludes bulk case & >R400 items
  const defaultPick = pickBasketStoryItems(pool, 0);
  assert.ok(!defaultPick.some((it) => it.id === 'bulk-case' || it.id === 'exp'));
  assert.ok(defaultPick.some((it) => it.id === 'small-mp'));

  // includeBulkPacks: true allows them back
  const withBulk = pickBasketStoryItems(pool, 0, undefined, [], {includeBulkPacks: true});
  assert.ok(withBulk.some((it) => it.id === 'bulk-case'));
  assert.ok(withBulk.some((it) => it.id === 'exp'));

  // Pinned items appear FIRST in click order, bypass bulk-pack filter, and stay put on shuffle
  const pinned = [bulkCase, FIVE_ITEMS[4]];
  const s0 = pickBasketStoryItems(pool, 0, undefined, pinned);
  const s1 = pickBasketStoryItems(pool, 1, undefined, pinned);
  assert.deepEqual(
    s0.slice(0, 2).map((it) => it.id),
    ['bulk-case', 'i5']
  );
  assert.deepEqual(
    s1.slice(0, 2).map((it) => it.id),
    ['bulk-case', 'i5']
  );
  assert.equal(s0.length, 5);
  assert.equal(s1.length, 5);
  assert.notDeepEqual(
    s0.slice(2).map((it) => it.id),
    s1.slice(2).map((it) => it.id)
  );
  assert.ok(!s0.slice(2).some((it) => it.id === 'bulk-case' || it.id === 'i5'));
});

test('RECEIPT style shows savings stamp only when multi-store savings > 0 and uses honest copy', () => {
  const multiItems: ContentSpecialItem[] = [
    {
      ...FIVE_ITEMS[0],
      stores: [
        {store: 'checkers', storeLabel: 'Checkers', price: 29.95, formattedPrice: 'R29.95', isCheapest: true, isTie: false},
        {store: 'pnp', storeLabel: 'Pick n Pay', price: 39.95, formattedPrice: 'R39.95', isCheapest: false, isTie: false},
      ],
      lowestPrice: 29.95,
      highestPrice: 39.95,
      priceDiff: 10,
    },
    ...FIVE_ITEMS.slice(1),
  ];
  const dataWithSavings = buildBasketStoryData(multiItems)!;
  const totalSaved = createMockCanvasContext();
  renderBasketStoryFrame(totalSaved.ctx, dataWithSavings, 17.2, new Map(), 'receipt');
  assert.ok(totalSaved.texts.includes('TOTAL'));
  assert.ok(totalSaved.texts.includes('YOU SAVED R10.00'));
  assert.ok(totalSaved.texts.includes('vs the dearest shop we compare'));
  assert.ok(totalSaved.texts.includes(dataWithSavings.personality.toUpperCase()));

  const dataNoSavings = buildBasketStoryData(FIVE_ITEMS)!;
  const totalZero = createMockCanvasContext();
  renderBasketStoryFrame(totalZero.ctx, dataNoSavings, 17.2, new Map(), 'receipt');
  assert.ok(!totalZero.texts.some((t) => t.startsWith('YOU SAVED')));
  assert.ok(!totalZero.texts.includes('vs the dearest shop we compare'));
});

