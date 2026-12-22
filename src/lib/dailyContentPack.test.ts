import assert from 'node:assert/strict';
import test from 'node:test';
import type {CatalogueMeta, IndexedProduct, ShopKey} from '../types/grocery';
import {
  DAILY_PACK_DISCLAIMER,
  DAILY_PACK_FOOTER_URL,
  DAILY_PACK_FORMATS,
  DAILY_PACK_THEMES,
  buildDailyContentPack,
  countCaptionHashtags,
  findStrictPriceGapPairs,
  getOfferPriceTruth,
  nextLayoutVariant,
  nextThemeId,
} from './dailyContentPack';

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
    unitDisplay: overrides.unitDisplay ?? '',
    url: 'https://example.com',
    image_web: overrides.image_web ?? 'https://www.grocerybuddyza.co.za/img/test.jpg',
    validUntil: overrides.validUntil ?? '2026-12-28',
    ...overrides,
  } as IndexedProduct;
}

test('skips expired specials and never invents a wasPrice', () => {
  const expired = makeProduct({
    id: 'exp-1',
    name: 'Tastic Rice 2kg',
    store: 'checkers',
    price: 39.99,
    wasPrice: 54.99,
    validUntil: '2026-12-20',
  });
  const noWas = makeProduct({
    id: 'nowas-1',
    name: 'Clover Milk 2L',
    store: 'pnp',
    price: 32.99,
    wasPrice: undefined,
  });

  const activeDeadline = makeProduct({
    id: 'dead-ok-1',
    name: 'Koo Baked Beans 410g',
    store: 'shoprite',
    price: 14.99,
    validUntil: '2026-12-22',
  });

  const truthNoWas = getOfferPriceTruth(noWas, null);
  assert.equal(truthNoWas.wasPrice, null);
  assert.equal(truthNoWas.realSaving, 0);

  const pack = buildDailyContentPack([expired, noWas, activeDeadline], null, {todayIso: TODAY});
  const hero = pack.find((c) => c.slotId === 'hero_deal')!;
  assert.equal(hero.status, 'empty');
  assert.match(hero.emptyReason || '', /verified catalogue "was" price/i);

  // Expired item must never appear in any slot
  for (const slot of pack) {
    assert.ok(!slot.productIds.includes('exp-1'), `expired item leaked into ${slot.slotId}`);
  }
  const deadline = pack.find((c) => c.slotId === 'deadline')!;
  assert.equal(deadline.status, 'ready');
});

test('labels card/member prices clearly and never presents a 2-for bundle price as a single price', () => {
  const cardItem = makeProduct({
    id: 'card-1',
    name: 'Nescafe Gold 200g',
    store: 'checkers',
    price: 129.99,
    cardPrice: 99.99,
    card: 'xtra',
  });
  const cardTruth = getOfferPriceTruth(cardItem, null);
  assert.equal(cardTruth.isCardPrice, true);
  assert.equal(cardTruth.displayPrice, 99.99);
  assert.equal(cardTruth.realSaving, 30);
  assert.match(cardTruth.priceLabel || '', /Xtra Savings/i);

  const multiItem = makeProduct({
    id: 'mb-1',
    name: 'Koo Baked Beans 410g',
    store: 'shoprite',
    price: 19.99,
    multiBuy: {qty: 2, bundlePrice: 32, singlePrice: 0},
  });
  const mbTruth = getOfferPriceTruth(multiItem, null);
  assert.equal(mbTruth.isMultiBuy, true);
  assert.equal(mbTruth.displayPrice, 19.99); // NOT R32!
  assert.match(mbTruth.multiBuyNote || '', /2 for R32/i);
});

test('strict price gap compares only matching barcodes or exact brand/product/size, and skips missing photos', () => {
  const products = [
    makeProduct({
      id: 'ean-a',
      name: 'Clover Full Cream Milk 2L',
      store: 'checkers',
      price: 34.99,
      eans: ['6001299000111'],
    }),
    makeProduct({
      id: 'ean-b',
      name: 'Clover FC Milk 2 L',
      store: 'pnp',
      price: 42.99,
      eans: ['6001299000111'],
    }),
    // Different sizes, no barcode -> MUST NOT pair
    makeProduct({
      id: 'size-a',
      name: 'Tastic Rice 2kg',
      store: 'spar',
      price: 45,
      eans: [],
    }),
    makeProduct({
      id: 'size-b',
      name: 'Tastic Rice 5kg',
      store: 'makro',
      price: 99,
      eans: [],
    }),
    // Missing photo -> MUST BE SKIPPED
    makeProduct({
      id: 'nophoto-a',
      name: 'Sunfoil Oil 2L',
      store: 'checkers',
      price: 59,
      image_web: '',
      eans: ['6009999000222'],
    }),
    makeProduct({
      id: 'nophoto-b',
      name: 'Sunfoil Oil 2L',
      store: 'pnp',
      price: 75,
      image_web: '',
      eans: ['6009999000222'],
    }),
  ];

  const pairs = findStrictPriceGapPairs(products, null, TODAY, (p) => Boolean(p.image_web));
  assert.equal(pairs.length, 1);
  assert.equal(pairs[0].matchBasis, 'barcode');
  assert.equal(pairs[0].cheaper.id, 'ean-a');
  assert.equal(pairs[0].dearer.id, 'ean-b');
  assert.equal(pairs[0].diff, 8);
});

test('builds 5 daily slots with 4 distinct platform captions, max 4 hashtags, disclaimer, and no 7-day repeats', () => {
  const cat: IndexedProduct[] = [
    makeProduct({id: 'pg-a', name: 'Omo Auto Powder 2kg', store: 'checkers', price: 89, eans: ['6001087001111']}),
    makeProduct({id: 'pg-b', name: 'Omo Auto Powder 2kg', store: 'pnp', price: 109, eans: ['6001087001111']}),
    makeProduct({id: 'hero-1', name: 'Nescafe Classic 200g', store: 'shoprite', price: 69.99, wasPrice: 99.99}),
    makeProduct({id: 'fb-1', name: 'Ace Maize Meal 5kg', store: 'spar', price: 59, category: 'pantry'}),
    makeProduct({id: 'fb-2', name: 'Parmalat Milk 1L', store: 'spar', price: 19, category: 'dairy'}),
    makeProduct({id: 'fb-3', name: 'Albany Bread 700g', store: 'spar', price: 17, category: 'bakery'}),
    makeProduct({id: 'fb-4', name: 'Sunlight Liquid 750ml', store: 'spar', price: 32, category: 'household'}),
    makeProduct({id: 'guess-1', name: 'All Gold Tomato Sauce 700ml', store: 'pnp', price: 39.99, validUntil: '2026-12-23'}),
    makeProduct({id: 'dead-1', name: 'Koo Baked Beans 410g', store: 'checkers', price: 15.99, validUntil: '2026-12-22'}),
  ];
  const meta = {
    updated: TODAY,
    lastSyncedAt: Date.now(),
    source: 'network',
    shops: {} as CatalogueMeta['shops'],
  } as CatalogueMeta;

  const pack = buildDailyContentPack(cat, meta, {todayIso: TODAY});
  assert.equal(pack.length, 5);
  assert.deepEqual(
    pack.map((c) => c.time),
    ['07:00', '10:00', '13:00', '16:00', '19:00']
  );

  for (const card of pack) {
    assert.equal(card.status, 'ready', `slot ${card.slotId} should be ready`);
    const texts = Object.values(card.captions);
    assert.equal(new Set(texts).size, 4, `${card.slotId} should have 4 distinct platform captions`);
    for (const caption of texts) {
      assert.ok(countCaptionHashtags(caption) <= 4, `${card.slotId} exceeded 4 hashtags`);
      assert.ok(caption.includes(DAILY_PACK_FOOTER_URL));
      assert.ok(caption.includes(DAILY_PACK_DISCLAIMER));
    }
  }

  // Excluding yesterday's hero product prevents repeating it
  const nextDayPack = buildDailyContentPack(cat, meta, {
    todayIso: TODAY,
    excludeProductIds: new Set(['hero-1']),
  });
  assert.equal(nextDayPack.find((c) => c.slotId === 'hero_deal')?.status, 'empty');
});

test('approved themes, formats, TikTok safe zones, and shuffle helpers stay inside fixed rules', () => {
  assert.equal(DAILY_PACK_THEMES.length, 4);
  assert.equal(DAILY_PACK_FORMATS.feed.width, 1080);
  assert.equal(DAILY_PACK_FORMATS.feed.height, 1350);
  assert.equal(DAILY_PACK_FORMATS.tiktok.width, 1080);
  assert.equal(DAILY_PACK_FORMATS.tiktok.height, 1920);
  assert.ok(DAILY_PACK_FORMATS.tiktok.safeTop >= 150);
  assert.ok(DAILY_PACK_FORMATS.tiktok.safeBottom >= 300);
  assert.ok(DAILY_PACK_FORMATS.tiktok.safeRight >= 150);

  const nextT = nextThemeId('deep_green_lime');
  assert.ok(DAILY_PACK_THEMES.some((t) => t.id === nextT));
  assert.notEqual(nextT, 'deep_green_lime');
  assert.equal(nextLayoutVariant('hero_center'), 'editorial_split');
  assert.equal(nextLayoutVariant('editorial_split'), 'hero_center');
});
