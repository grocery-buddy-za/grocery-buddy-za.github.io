import assert from 'node:assert/strict';
import test from 'node:test';
import type {IndexedProduct, ShopKey} from '../types/grocery';
import {
  buildDailyContentPack,
  isDailyPackVideoSlot,
  type DailyPackCardData,
} from './dailyContentPack';
import {
  DAILY_VIDEO_END_SEC,
  DAILY_VIDEO_HEIGHT,
  DAILY_VIDEO_HOOK_SEC,
  DAILY_VIDEO_MAX_SEC,
  DAILY_VIDEO_MIN_SEC,
  DAILY_VIDEO_WIDTH,
  computeDailyVideoFrameState,
  computeDailyVideoTimeline,
} from './dailyPackVideo';

const TODAY = '2026-12-21';

function makeProduct(
  overrides: Partial<IndexedProduct> & {id: string; name: string; store: ShopKey; price: number}
): IndexedProduct {
  return {
    lowerName: overrides.name.toLowerCase(),
    normalizedKey: overrides.name.toLowerCase(),
    cardPrice: overrides.cardPrice ?? overrides.price,
    card: overrides.card ?? null,
    category: overrides.category ?? 'pantry',
    aisleKey: 'pantry',
    aisle: 'Pantry',
    size: null,
    combo: {isCombo: false, count: 1},
    multiBuy: overrides.multiBuy ?? null,
    unitPrice: null,
    unitDisplay: '',
    url: 'https://example.com',
    image_web: 'https://www.grocerybuddyza.co.za/img/test.jpg',
    validUntil: overrides.validUntil ?? '2026-12-28',
    ...overrides,
  } as IndexedProduct;
}

function makeRichCatalogue(): IndexedProduct[] {
  return [
    // 3 verified same-barcode price gap pairs
    makeProduct({id: 'p1-a', name: 'Omo Auto Powder 2kg', store: 'checkers', price: 89, eans: ['6001087001111']}),
    makeProduct({id: 'p1-b', name: 'Omo Auto Powder 2kg', store: 'pnp', price: 109, eans: ['6001087001111']}),
    makeProduct({id: 'p2-a', name: 'Tastic Rice 2kg', store: 'shoprite', price: 39, eans: ['6001087002222']}),
    makeProduct({id: 'p2-b', name: 'Tastic Rice 2kg', store: 'spar', price: 52, eans: ['6001087002222']}),
    makeProduct({id: 'p3-a', name: 'Sunfoil Oil 2L', store: 'checkers', price: 62, eans: ['6001087003333']}),
    makeProduct({id: 'p3-b', name: 'Sunfoil Oil 2L', store: 'pnp', price: 78, eans: ['6001087003333']}),
    // Hero deal with real wasPrice
    makeProduct({id: 'hero-1', name: 'Nescafe Classic 200g', store: 'shoprite', price: 69.99, wasPrice: 99.99}),
    // 4 family basket staples at one shop (with real verified saving)
    makeProduct({id: 'fb-1', name: 'Ace Maize Meal 5kg', store: 'spar', price: 59, wasPrice: 74, category: 'pantry'}),
    makeProduct({id: 'fb-2', name: 'Parmalat Milk 1L', store: 'spar', price: 19, category: 'dairy'}),
    makeProduct({id: 'fb-3', name: 'Chicken Braai Pack 2kg', store: 'spar', price: 99, category: 'meat'}),
    makeProduct({id: 'fb-4', name: 'Sunlight Liquid 750ml', store: 'spar', price: 32, category: 'household'}),
    // Guess the price
    makeProduct({id: 'guess-1', name: 'All Gold Tomato Sauce 700ml', store: 'pnp', price: 39.99, validUntil: '2026-12-23'}),
    // 4 deadline specials ending soonest (2026-12-22)
    makeProduct({id: 'd-1', name: 'Koo Baked Beans 410g', store: 'checkers', price: 15.99, validUntil: '2026-12-22'}),
    makeProduct({id: 'd-2', name: 'Clover Butter 500g', store: 'checkers', price: 59.99, validUntil: '2026-12-22'}),
    makeProduct({id: 'd-3', name: 'Five Roses Tea 102s', store: 'checkers', price: 49.99, validUntil: '2026-12-22'}),
    makeProduct({id: 'd-4', name: 'Crosse & Blackwell Mayo 750g', store: 'checkers', price: 34.99, validUntil: '2026-12-22'}),
  ];
}

test('video vs picture slot assignment matches brief', () => {
  assert.equal(isDailyPackVideoSlot('price_gap'), true);
  assert.equal(isDailyPackVideoSlot('family_basket'), true);
  assert.equal(isDailyPackVideoSlot('deadline'), true);
  assert.equal(isDailyPackVideoSlot('hero_deal'), false);
  assert.equal(isDailyPackVideoSlot('guess_the_price'), false);
});

test('all video timelines are 1080x1920 and strictly 10 to 15 seconds with 1.5s hook and 2s end card', () => {
  const pack = buildDailyContentPack(makeRichCatalogue(), null, {todayIso: TODAY});
  for (const slotId of ['price_gap', 'family_basket', 'deadline'] as const) {
    const card = pack.find((c) => c.slotId === slotId)!;
    assert.equal(card.status, 'ready', `${slotId} should be ready`);
    const tl = computeDailyVideoTimeline(card);
    assert.equal(tl.width, DAILY_VIDEO_WIDTH);
    assert.equal(tl.height, DAILY_VIDEO_HEIGHT);
    assert.equal(tl.hookEndSec, DAILY_VIDEO_HOOK_SEC);
    assert.equal(tl.endEndSec - tl.endStartSec, DAILY_VIDEO_END_SEC);
    assert.ok(
      tl.totalDurationSec >= DAILY_VIDEO_MIN_SEC && tl.totalDurationSec <= DAILY_VIDEO_MAX_SEC,
      `${slotId} duration ${tl.totalDurationSec}s must be between 10 and 15 seconds`
    );
  }

  // Price gap picks 3 distinct pairs when available
  const pg = pack.find((c) => c.slotId === 'price_gap')!;
  assert.equal(pg.pairs?.length, 3);

  // Deadline picks 4 soonest-ending items when available
  const dl = pack.find((c) => c.slotId === 'deadline')!;
  assert.equal(dl.deadlineItems?.length, 4);
});

test('even single-pair or single-item video stays inside 10–15 seconds', () => {
  const minimal: IndexedProduct[] = [
    makeProduct({id: 'solo-a', name: 'Omo Auto Powder 2kg', store: 'checkers', price: 89, eans: ['6001087001111']}),
    makeProduct({id: 'solo-b', name: 'Omo Auto Powder 2kg', store: 'pnp', price: 109, eans: ['6001087001111']}),
    makeProduct({id: 'solo-d', name: 'Koo Baked Beans 410g', store: 'shoprite', price: 14.99, validUntil: '2026-12-22'}),
  ];
  const pack = buildDailyContentPack(minimal, null, {todayIso: TODAY});
  const pgTl = computeDailyVideoTimeline(pack.find((c) => c.slotId === 'price_gap')!);
  const dlTl = computeDailyVideoTimeline(pack.find((c) => c.slotId === 'deadline')!);
  assert.ok(pgTl.totalDurationSec >= DAILY_VIDEO_MIN_SEC && pgTl.totalDurationSec <= DAILY_VIDEO_MAX_SEC);
  assert.ok(dlTl.totalDurationSec >= DAILY_VIDEO_MIN_SEC && dlTl.totalDurationSec <= DAILY_VIDEO_MAX_SEC);
});

test('price_gap reveals saving last, photo slides in before price pops, and never spins', () => {
  const pack = buildDailyContentPack(makeRichCatalogue(), null, {todayIso: TODAY});
  const pg = pack.find((c) => c.slotId === 'price_gap')!;
  const tl = computeDailyVideoTimeline(pg);

  const hookState = computeDailyVideoFrameState(pg, 0, tl);
  assert.equal(hookState.scene, 'hook');
  assert.equal(hookState.photoAlpha, 1); // product already on screen at frame 0
  assert.equal(hookState.rotationDeg, 0);

  const beat0 = tl.beats[0];
  const beatStart = computeDailyVideoFrameState(pg, beat0.startSec + 0.05, tl);
  const beatMid = computeDailyVideoFrameState(pg, beat0.startSec + 0.85, tl);
  const beatLate = computeDailyVideoFrameState(pg, beat0.endSec - 0.25, tl);

  assert.equal(beatStart.scene, 'item');
  assert.ok(beatStart.photoSlideX > beatMid.photoSlideX, 'photo should slide in');
  assert.ok(beatStart.priceAlpha < beatMid.priceAlpha, 'price should pop in after photo');
  assert.equal(beatStart.savingAlpha, 0, 'saving must stay hidden at start of beat');
  assert.ok(beatLate.savingAlpha > 0.8, 'saving should be revealed last');
  assert.ok(beatLate.photoZoom > beatStart.photoZoom, 'gentle slow zoom should advance');

  // No rotation anywhere in timeline
  for (let t = 0; t <= tl.totalDurationSec; t += 0.25) {
    assert.equal(computeDailyVideoFrameState(pg, t, tl).rotationDeg, 0);
  }
});

test('family_basket running total increases monotonically and never invents savings', () => {
  const pack = buildDailyContentPack(makeRichCatalogue(), null, {todayIso: TODAY});
  const fb = pack.find((c) => c.slotId === 'family_basket')!;
  const tl = computeDailyVideoTimeline(fb);
  assert.equal(tl.hasRealSaving, true);

  let prev = 0;
  for (let t = 0; t <= tl.totalDurationSec; t += 0.1) {
    const s = computeDailyVideoFrameState(fb, t, tl);
    assert.ok(s.runningTotal + 0.001 >= prev, `running total dropped at t=${t}: ${prev} -> ${s.runningTotal}`);
    prev = s.runningTotal;
  }
  assert.equal(prev, fb.basketTotal);

  // Without real savings, summary saving beat must NOT be added
  const noSaveCard: DailyPackCardData = {
    ...fb,
    basketRealSaving: 0,
  };
  const noSaveTl = computeDailyVideoTimeline(noSaveCard);
  assert.equal(noSaveTl.hasRealSaving, false);
  assert.equal(noSaveTl.summaryStartSec, null);
  assert.ok(noSaveTl.totalDurationSec >= DAILY_VIDEO_MIN_SEC && noSaveTl.totalDurationSec <= DAILY_VIDEO_MAX_SEC);
});
