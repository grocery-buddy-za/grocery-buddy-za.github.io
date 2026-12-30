import assert from 'node:assert/strict';
import test from 'node:test';
import type {CatalogueMeta, IndexedProduct, ShopKey} from '../types/grocery';
import {
  DAILY_PACK_DISCLAIMER,
  DAILY_PACK_FOOTER_URL,
  DAILY_PACK_FORMATS,
  DAILY_PACK_THEMES,
  FAMILY_BASKET_MAX_TOTAL,
  buildDailyContentPack,
  buildDailyPostTrackingUrl,
  classifyFamilyBasketKind,
  countCaptionHashtags,
  countPackMediaTypes,
  findNextPostDueSlotId,
  findStrictPriceGapPairs,
  formatComparePriceLabel,
  formatPackDisplayDate,
  formatValidUntilText,
  getOfferPriceTruth,
  getOwnOfferValidUntilIso,
  hasMemberCardText,
  isCrockeryOrCookware,
  isDailyEssentialEligible,
  isEverydayStapleForSpotlight,
  isExplicitPrevPriceOrSavingNote,
  isSupplementOrTonic,
  nextLayoutVariant,
  nextThemeId,
  togglePostedSlot,
} from './dailyContentPack';
import {renderDailyPackCanvas} from './dailyContentCanvas';
import {computeDailyVideoTimeline, renderDailyPackVideoFrame} from './dailyPackVideo';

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
    combo: overrides.combo ?? {
      isCombo: false,
      packQty: 1,
      unitPrice: overrides.price,
      saving: 0,
      bestChoice: 'single',
      badgeText: '',
      detailText: '',
    },
    multiBuy: overrides.multiBuy ?? null,
    unitPrice: null,
    unitDisplay: overrides.unitDisplay ?? '',
    url: 'https://example.com',
    image_web: overrides.image_web ?? 'https://www.grocerybuddyza.co.za/img/test.jpg',
    validUntil: 'validUntil' in overrides ? overrides.validUntil : '2026-12-28',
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
    makeProduct({id: 'fb-3', name: 'Chicken Braai Pack 2kg', store: 'spar', price: 99, category: 'meat'}),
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

function createRecordingCanvasContext() {
  const drawnText: string[] = [];
  const ctx = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    font: '',
    textBaseline: 'top',
    textAlign: 'left',
    globalAlpha: 1,
    imageSmoothingEnabled: true,
    imageSmoothingQuality: 'high',
    save() {},
    restore() {},
    beginPath() {},
    closePath() {},
    moveTo() {},
    lineTo() {},
    arcTo() {},
    fill() {},
    stroke() {},
    clip() {},
    fillRect() {},
    translate() {},
    scale() {},
    drawImage() {},
    measureText(text: string) {
      return {width: text.length * 14};
    },
    fillText(text: string) {
      drawnText.push(String(text));
    },
  };
  return {ctx: ctx as unknown as CanvasRenderingContext2D, drawnText};
}

test('hero deal uses combo.regularPrice only with explicit previous rand price or exact rand saving, rejects % and "on selected", and labels member deals as non-member price', () => {
  assert.equal(isExplicitPrevPriceOrSavingNote('Was R99.99 | Special Offer'), true);
  assert.equal(isExplicitPrevPriceOrSavingNote('R25 (reg R32.99)'), true);
  assert.equal(isExplicitPrevPriceOrSavingNote('Save R20 = R79.99 (Xtra Savings Members)'), true);
  assert.equal(isExplicitPrevPriceOrSavingNote('R15 off'), true);
  assert.equal(isExplicitPrevPriceOrSavingNote('Save 15%'), false);
  assert.equal(isExplicitPrevPriceOrSavingNote('20% Off for members'), false);
  assert.equal(isExplicitPrevPriceOrSavingNote('Save 20% = R79.99 (Xtra Savings Members)'), false);
  assert.equal(isExplicitPrevPriceOrSavingNote('Save 20% on selected'), false);
  assert.equal(isExplicitPrevPriceOrSavingNote('Save R20 on selected'), false);
  assert.equal(isExplicitPrevPriceOrSavingNote('Was R99.99 on selected'), false);
  assert.equal(isExplicitPrevPriceOrSavingNote('Save 10% or more at checkout'), false);
  assert.equal(isExplicitPrevPriceOrSavingNote('Est. R99.99'), false);
  assert.equal(isExplicitPrevPriceOrSavingNote('Approx. was R80'), false);
  assert.equal(isExplicitPrevPriceOrSavingNote('Now R49.99 (Xtra Savings Members)'), false);
  assert.equal(isExplicitPrevPriceOrSavingNote('2 For R50'), false);
  assert.equal(isExplicitPrevPriceOrSavingNote('Buy any 2 Save 20%'), false);
  assert.equal(isExplicitPrevPriceOrSavingNote('Save up to R30'), false);
  assert.equal(isExplicitPrevPriceOrSavingNote(''), false);

  const validMemberHero = makeProduct({
    id: 'hero-reg-member',
    name: 'Nescafe Gold 200g',
    store: 'checkers',
    price: 79.99,
    cardPrice: 79.99,
    card: 'xtra',
    combo: {
      isCombo: false,
      packQty: 1,
      unitPrice: 79.99,
      saving: 20,
      regularPrice: 99.99,
      bestChoice: 'single',
      badgeText: 'Save R20',
      detailText: 'Save R20 = R79.99 (Xtra Savings Members)',
    },
  });

  const estimatedHero = makeProduct({
    id: 'hero-est',
    name: 'Tastic Rice 2kg',
    store: 'pnp',
    price: 39.99,
    combo: {
      isCombo: false,
      packQty: 1,
      unitPrice: 39.99,
      saving: 10,
      regularPrice: 49.99,
      bestChoice: 'single',
      badgeText: '',
      detailText: 'Est. R49.99 regular',
    },
  });

  const nowOnlyHero = makeProduct({
    id: 'hero-now-only',
    name: 'Clover Milk 2L',
    store: 'checkers',
    price: 34.99,
    combo: {
      isCombo: false,
      packQty: 1,
      unitPrice: 34.99,
      saving: 5,
      regularPrice: 39.99,
      bestChoice: 'single',
      badgeText: '',
      detailText: 'Now R34.99',
    },
  });

  assert.equal(getOfferPriceTruth(estimatedHero, null).wasPrice, null);
  assert.equal(getOfferPriceTruth(nowOnlyHero, null).wasPrice, null);

  const memberTruth = getOfferPriceTruth(validMemberHero, null);
  assert.equal(memberTruth.wasPrice, 99.99);
  assert.equal(memberTruth.isCardPrice, true);
  assert.equal(memberTruth.comparePriceLabel, 'non-member price');
  assert.equal(formatComparePriceLabel(memberTruth), 'non-member price');
  assert.equal(memberTruth.realSaving, 20);

  const pack = buildDailyContentPack([validMemberHero, estimatedHero, nowOnlyHero], null, {todayIso: TODAY});
  const hero = pack.find((c) => c.slotId === 'hero_deal')!;
  assert.equal(hero.status, 'ready');
  assert.equal(hero.primaryProduct?.id, 'hero-reg-member');
  for (const caption of Object.values(hero.captions)) {
    assert.match(caption, /non-member price R99\.99/i);
    assert.doesNotMatch(caption, /\bwas R99\.99/i);
    assert.match(caption, /Xtra Savings card/i);
  }

  const {ctx, drawnText} = createRecordingCanvasContext();
  const fakeCanvas = {width: 0, height: 0, getContext: () => ctx} as unknown as HTMLCanvasElement;
  renderDailyPackCanvas(fakeCanvas, hero, 'feed', {});
  assert.ok(drawnText.some((t) => /NON-MEMBER PRICE R99\.99/i.test(t)));
  assert.ok(!drawnText.some((t) => /\bWAS R99\.99/i.test(t)));
  assert.ok(drawnText.some((t) => /Xtra Savings card/i.test(t)));
});

test('labels member/card prices when price equals cardPrice in captions, pictures, and videos', () => {
  const memberEqual = makeProduct({
    id: 'member-eq-1',
    name: 'Sunlight Auto Liquid 1.5L',
    store: 'shoprite',
    category: 'household',
    price: 59.99,
    cardPrice: 59.99,
    card: 'xtra',
    eans: ['6001087009999'],
    combo: {
      isCombo: false,
      packQty: 1,
      unitPrice: 59.99,
      saving: 15,
      regularPrice: 74.99,
      bestChoice: 'single',
      badgeText: 'Xtra Savings',
      detailText: 'Xtra Savings: R59.99 (reg R74.99)',
    },
  });
  const nonMemberPeer = makeProduct({
    id: 'member-eq-2',
    name: 'Sunlight Auto Liquid 1.5L',
    store: 'pnp',
    category: 'household',
    price: 74.99,
    eans: ['6001087009999'],
  });

  assert.equal(hasMemberCardText(memberEqual), true);
  const truth = getOfferPriceTruth(memberEqual, null);
  assert.equal(truth.isCardPrice, true);
  assert.equal(truth.displayPrice, 59.99);
  assert.match(truth.priceLabel || '', /Xtra Savings card/i);

  const pack = buildDailyContentPack([memberEqual, nonMemberPeer], null, {todayIso: TODAY});
  const pg = pack.find((c) => c.slotId === 'price_gap')!;
  assert.equal(pg.status, 'ready');
  for (const caption of Object.values(pg.captions)) {
    assert.match(caption, /Xtra Savings card/i);
  }

  // Check picture rendering includes member label
  const pic = createRecordingCanvasContext();
  const fakeCanvas = {width: 0, height: 0, getContext: () => pic.ctx} as unknown as HTMLCanvasElement;
  renderDailyPackCanvas(fakeCanvas, pg, 'feed', {});
  assert.ok(pic.drawnText.some((t) => /Xtra Savings card/i.test(t)));

  // Check video frame rendering (during product beat) includes member label
  const vid = createRecordingCanvasContext();
  const timeline = computeDailyVideoTimeline(pg);
  renderDailyPackVideoFrame(vid.ctx, pg, timeline.beats[0].startSec + 1.0, {}, timeline);
  assert.ok(vid.drawnText.some((t) => /Xtra Savings card/i.test(t)));

  // Also check family_basket & deadline captions, pictures, and videos include member label when price === cardPrice
  const basketMember = makeProduct({
    id: 'member-eq-basket',
    name: 'Omo Auto Powder 2kg',
    store: 'shoprite',
    category: 'household',
    price: 89.99,
    cardPrice: 89.99,
    card: 'xtra',
    combo: {
      isCombo: false,
      packQty: 1,
      unitPrice: 89.99,
      saving: 0,
      bestChoice: 'single',
      badgeText: '',
      detailText: 'Now R89.99 (Xtra Savings Members)',
    },
  });
  const basketItems = [
    basketMember,
    makeProduct({id: 'mb-2', name: 'Ace Maize Meal 5kg', store: 'shoprite', price: 55, category: 'pantry'}),
    makeProduct({id: 'mb-3', name: 'Clover Milk 2L', store: 'shoprite', price: 32, category: 'dairy'}),
    makeProduct({id: 'mb-4', name: 'Koo Baked Beans 410g', store: 'shoprite', price: 16, category: 'pantry'}),
  ];
  const basketPack = buildDailyContentPack(basketItems, null, {todayIso: TODAY});
  const fb = basketPack.find((c) => c.slotId === 'family_basket')!;
  assert.equal(fb.status, 'ready');
  for (const caption of Object.values(fb.captions)) {
    assert.match(caption, /Xtra Savings card/i);
  }
  const fbPic = createRecordingCanvasContext();
  renderDailyPackCanvas({width: 0, height: 0, getContext: () => fbPic.ctx} as unknown as HTMLCanvasElement, fb, 'feed', {});
  assert.ok(fbPic.drawnText.some((t) => /Xtra Savings card/i.test(t)));
  const fbVid = createRecordingCanvasContext();
  const fbTimeline = computeDailyVideoTimeline(fb);
  const memberBeatIdx = fb.basketItems!.findIndex((item) => item.product.id === basketMember.id);
  assert.ok(memberBeatIdx >= 0);
  renderDailyPackVideoFrame(fbVid.ctx, fb, fbTimeline.beats[memberBeatIdx].startSec + 1.0, {}, fbTimeline);
  assert.ok(fbVid.drawnText.some((t) => /Xtra Savings card/i.test(t)));

  // Also check deadline picture & video include member label when price === cardPrice
  const deadlineMember = makeProduct({
    id: 'member-eq-deadline',
    name: 'Koo Baked Beans 410g',
    store: 'shoprite',
    category: 'pantry',
    price: 12.99,
    cardPrice: 12.99,
    card: 'xtra',
    combo: {
      isCombo: false,
      packQty: 1,
      unitPrice: 12.99,
      saving: 0,
      bestChoice: 'single',
      badgeText: '',
      detailText: 'Now R12.99 (Xtra Savings Members)',
    },
  });
  const deadlinePack = buildDailyContentPack([deadlineMember], null, {todayIso: TODAY});
  const dl = deadlinePack.find((c) => c.slotId === 'deadline')!;
  assert.equal(dl.status, 'ready');
  for (const caption of Object.values(dl.captions)) {
    assert.match(caption, /Xtra Savings card/i);
  }
  const dlPic = createRecordingCanvasContext();
  renderDailyPackCanvas({width: 0, height: 0, getContext: () => dlPic.ctx} as unknown as HTMLCanvasElement, dl, 'feed', {});
  assert.ok(dlPic.drawnText.some((t) => /Xtra Savings card/i.test(t)));
  const dlVid = createRecordingCanvasContext();
  const dlTimeline = computeDailyVideoTimeline(dl);
  renderDailyPackVideoFrame(dlVid.ctx, dl, dlTimeline.beats[0].startSec + 1.0, {}, dlTimeline);
  assert.ok(dlVid.drawnText.some((t) => /Xtra Savings card/i.test(t)));
});

test('price gap prioritizes food and household staples over bigger personal care gaps, falling back to personal care only when no food/household match exists', () => {
  const bigPersonalLow = makeProduct({
    id: 'pc-a',
    name: 'Yardley Perfume 50ml',
    store: 'dischem',
    category: 'personal',
    price: 199.99,
    eans: ['6009991110001'],
  });
  const bigPersonalHigh = makeProduct({
    id: 'pc-b',
    name: 'Yardley Perfume 50ml',
    store: 'clicks',
    category: 'personal',
    price: 299.99,
    eans: ['6009991110001'],
  });
  const smallFoodLow = makeProduct({
    id: 'food-a',
    name: 'Sunfoil Sunflower Oil 2L',
    store: 'checkers',
    category: 'pantry',
    price: 62.99,
    eans: ['6001234567890'],
  });
  const smallFoodHigh = makeProduct({
    id: 'food-b',
    name: 'Sunfoil Sunflower Oil 2L',
    store: 'pnp',
    category: 'pantry',
    price: 72.99,
    eans: ['6001234567890'],
  });

  // Food/household match exists -> must choose oil (R10 gap), NOT perfume (R100 gap)
  const prioritized = findStrictPriceGapPairs(
    [bigPersonalLow, bigPersonalHigh, smallFoodLow, smallFoodHigh],
    null,
    TODAY,
    () => true
  );
  assert.equal(prioritized.length, 1);
  assert.equal(prioritized[0].cheaper.id, 'food-a');
  assert.equal(prioritized[0].dearer.id, 'food-b');

  // No food/household match -> falls back to personal care
  const fallback = findStrictPriceGapPairs(
    [bigPersonalLow, bigPersonalHigh],
    null,
    TODAY,
    () => true
  );
  assert.equal(fallback.length, 1);
  assert.equal(fallback[0].cheaper.id, 'pc-a');
  assert.equal(fallback[0].dearer.id, 'pc-b');
});

test('Hero Deal, Family Basket, and Guess the Price allow only food, non-alcoholic drinks, and everyday household essentials (incl. nappies)', () => {
  assert.equal(isDailyEssentialEligible({name: 'Omo Auto Washing Powder 2kg', category: 'household'}), true);
  assert.equal(isDailyEssentialEligible({name: 'Twinsaver 2-Ply Toilet Paper 18pk', category: 'household'}), true);
  assert.equal(isDailyEssentialEligible({name: 'Pampers Size 4 Disposable Nappies 68pk', category: 'baby'}), true);
  assert.equal(isDailyEssentialEligible({name: 'Stoney Ginger Beer 1.5L', category: 'drinks'}), true);
  assert.equal(isDailyEssentialEligible({name: 'KWV Non-Alcoholic Sparkling 750ml', category: 'drinks'}), true);

  assert.equal(isDailyEssentialEligible({name: 'Oral-B Electric Toothbrush', category: 'personal'}), false);
  assert.equal(isDailyEssentialEligible({name: 'Platinum Comfort Steam Iron 2200W', category: 'household'}), false);
  assert.equal(isDailyEssentialEligible({name: 'Samsung 65" Smart TV 4K', category: 'appliances'}), false);
  assert.equal(isDailyEssentialEligible({name: 'Castle Lite Beer 6x330ml', category: 'liquor'}), false);
  assert.equal(isDailyEssentialEligible({name: 'Savanna Dry Cider 6pk', category: 'drinks'}), false);
  assert.equal(isDailyEssentialEligible({name: 'Eco Style Alcohol Free Styling Gel 236ml', category: 'drinks'}), false);
  assert.equal(isDailyEssentialEligible({name: 'Little Me Baby Stroller', category: 'baby'}), false);

  // Only disallowed items -> Hero Deal, Family Basket, and Guess the Price must stay EMPTY
  const disallowedOnly = [
    makeProduct({id: 'bad-1', name: 'Oral-B Power Toothbrush', store: 'dischem', category: 'personal', price: 799, wasPrice: 1299}),
    makeProduct({id: 'bad-2', name: 'Steam Iron 2200W', store: 'checkers', category: 'household', price: 179, wasPrice: 299}),
    makeProduct({id: 'bad-3', name: 'Savanna Dry Cider 6pk', store: 'checkers', category: 'drinks', price: 99, wasPrice: 129}),
    makeProduct({id: 'bad-4', name: 'Samsung Smart TV 55"', store: 'makro', category: 'appliances', price: 6999, wasPrice: 8999}),
  ];
  const emptyPack = buildDailyContentPack(disallowedOnly, null, {todayIso: TODAY});
  assert.equal(emptyPack.find((c) => c.slotId === 'hero_deal')?.status, 'empty');
  assert.equal(emptyPack.find((c) => c.slotId === 'family_basket')?.status, 'empty');
  assert.equal(emptyPack.find((c) => c.slotId === 'guess_the_price')?.status, 'empty');
});

test('Family Basket enforces 4 distinct staple kinds under R600 and never fabricates multi-buy bundle savings', () => {
  // Multi-buy where price is the 3-for-R99 bundle must NOT invent R63.01 saving
  const multiCard = makeProduct({
    id: 'mb-bundle-1',
    name: 'Weet-Bix 450g',
    store: 'shoprite',
    category: 'pantry',
    price: 99,
    cardPrice: 99,
    card: 'xtra',
    multiBuy: {qty: 3, bundlePrice: 99, singlePrice: 35.99, note: 'Xtra Savings: Buy 3 for R99.00'},
  });
  const mbTruth = getOfferPriceTruth(multiCard, null);
  assert.equal(mbTruth.displayPrice, 35.99);
  assert.equal(mbTruth.realSaving, 0);

  // Frozen green beans & Lindt milk chocolate must not misclassify as protein / bread_dairy
  assert.equal(classifyFamilyBasketKind({name: 'Harvestime Frozen Green Beans 250g', category: 'frozen'}), 'produce');
  assert.equal(classifyFamilyBasketKind({name: 'Lindt LINDOR Milk Chocolate Truffles 200g', category: 'snacks'}), 'pantry_other');

  // Basket over R600 stays EMPTY
  const pricey4 = [
    makeProduct({id: 'ex-1', name: 'Tastic Rice 10kg', store: 'spar', category: 'pantry', price: 200}),
    makeProduct({id: 'ex-2', name: 'Beef Fillet Steak 2kg', store: 'spar', category: 'meat', price: 250}),
    makeProduct({id: 'ex-3', name: 'Parmalat Cheese 1kg', store: 'spar', category: 'dairy', price: 150}),
    makeProduct({id: 'ex-4', name: 'OMO Auto 5kg', store: 'spar', category: 'household', price: 180}),
  ];
  const overPack = buildDailyContentPack(pricey4, null, {todayIso: TODAY});
  assert.equal(overPack.find((c) => c.slotId === 'family_basket')?.status, 'empty');

  // 4 items of the SAME kind stay EMPTY
  const sameKind4 = [
    makeProduct({id: 'sk-1', name: 'Ace Maize Meal 5kg', store: 'spar', category: 'pantry', price: 55}),
    makeProduct({id: 'sk-2', name: 'Tastic Rice 2kg', store: 'spar', category: 'pantry', price: 45}),
    makeProduct({id: 'sk-3', name: 'Jungle Oats 1kg', store: 'spar', category: 'pantry', price: 40}),
    makeProduct({id: 'sk-4', name: 'Sasko Cake Flour 2.5kg', store: 'spar', category: 'pantry', price: 38}),
  ];
  const sameKindPack = buildDailyContentPack(sameKind4, null, {todayIso: TODAY});
  assert.equal(sameKindPack.find((c) => c.slotId === 'family_basket')?.status, 'empty');

  // 4 distinct core staple kinds under R600 -> READY
  const good4 = [
    makeProduct({id: 'ok-1', name: 'Ace Maize Meal 5kg', store: 'spar', category: 'pantry', price: 59}),
    makeProduct({id: 'ok-2', name: 'Chicken Braai Pack 2kg', store: 'spar', category: 'meat', price: 99}),
    makeProduct({id: 'ok-3', name: 'Clover Full Cream Milk 2L', store: 'spar', category: 'dairy', price: 34}),
    makeProduct({id: 'ok-4', name: 'Twinsaver Toilet Paper 18pk', store: 'spar', category: 'household', price: 99}),
  ];
  const goodPack = buildDailyContentPack(good4, null, {todayIso: TODAY});
  const fb = goodPack.find((c) => c.slotId === 'family_basket')!;
  assert.equal(fb.status, 'ready');
  assert.ok((fb.basketTotal ?? 9999) < FAMILY_BASKET_MAX_TOTAL);
  assert.equal(new Set(fb.basketItems!.map((i) => classifyFamilyBasketKind(i.product))).size, 4);
});

test('Hero Deal and Guess the Price reject supplements/tonics and pick everyday staples only', () => {
  assert.equal(isSupplementOrTonic({name: 'True Organics Liquid Chlorophyll juice 3 x 500 ml', category: 'drinks'}), true);
  assert.equal(isSupplementOrTonic({name: 'Vital Collagen Powder 300g', category: 'pantry'}), true);
  assert.equal(isSupplementOrTonic({name: 'Superfood Detox Tonic 500ml', category: 'drinks'}), true);
  assert.equal(isSupplementOrTonic({name: 'Daily Multivitamin 60 Tablets', category: 'health'}), true);

  assert.equal(isEverydayStapleForSpotlight({name: 'True Organics Liquid Chlorophyll juice 3 x 500 ml', category: 'drinks'}), false);
  assert.equal(isEverydayStapleForSpotlight({name: 'Ace Maize Meal 5kg', category: 'pantry'}), true);
  assert.equal(isEverydayStapleForSpotlight({name: 'Clover Full Cream Milk 2L', category: 'dairy'}), true);
  assert.equal(isEverydayStapleForSpotlight({name: 'Twinsaver 2-Ply Toilet Paper 18pk', category: 'household'}), true);
  assert.equal(isEverydayStapleForSpotlight({name: 'Omo Auto Washing Powder 2kg', category: 'household'}), true);
  assert.equal(isEverydayStapleForSpotlight({name: 'Pampers Active Baby Nappies 68pk', category: 'baby'}), true);

  const supplementsOnly = [
    makeProduct({
      id: 'sup-1',
      name: 'True Organics Liquid Chlorophyll juice 3 x 500 ml',
      store: 'makro',
      category: 'drinks',
      price: 129,
      wasPrice: 199,
    }),
    makeProduct({
      id: 'sup-2',
      name: 'Glow Collagen Peptides Powder 300g',
      store: 'dischem',
      category: 'pantry',
      price: 189,
      wasPrice: 289,
    }),
    makeProduct({
      id: 'sup-3',
      name: 'Herbal Immune Booster Tonic 500ml',
      store: 'clicks',
      category: 'health',
      price: 79,
      wasPrice: 119,
    }),
  ];
  const pack = buildDailyContentPack(supplementsOnly, null, {todayIso: TODAY});
  assert.equal(pack.find((c) => c.slotId === 'hero_deal')?.status, 'empty');
  assert.equal(pack.find((c) => c.slotId === 'guess_the_price')?.status, 'empty');
});

test('Deadline shows at most one drink, mixes categories, and skips drink-only earlier dates when mixed date exists', () => {
  const mixedCatalogue = [
    // Sooner date with drinks only -> should be skipped in favour of 2026-12-23 which mixes categories
    makeProduct({id: 'dr-early-1', name: 'Coo-ee Sparkling Drink 2L', store: 'checkers', category: 'drinks', price: 15, validUntil: '2026-12-22'}),
    makeProduct({id: 'dr-early-2', name: 'Stoney Ginger Beer 1.5L', store: 'checkers', category: 'drinks', price: 19, validUntil: '2026-12-22'}),
    // Mixed-category date 2026-12-23 with multiple drinks + pantry + dairy + household
    makeProduct({id: 'dr-1', name: 'Coca-Cola Original 2L', store: 'shoprite', category: 'drinks', price: 22, wasPrice: 30, validUntil: '2026-12-23'}),
    makeProduct({id: 'dr-2', name: 'Fanta Orange 2L', store: 'shoprite', category: 'drinks', price: 21, wasPrice: 29, validUntil: '2026-12-23'}),
    makeProduct({id: 'dr-3', name: 'Rooibos Tea 80pk', store: 'shoprite', category: 'hot', price: 32, wasPrice: 44, validUntil: '2026-12-23'}),
    makeProduct({id: 'food-1', name: 'Koo Baked Beans 410g', store: 'shoprite', category: 'pantry', price: 14, wasPrice: 20, validUntil: '2026-12-23'}),
    makeProduct({id: 'dairy-1', name: 'Clover Full Cream Milk 2L', store: 'pnp', category: 'dairy', price: 31, wasPrice: 40, validUntil: '2026-12-23'}),
    makeProduct({id: 'produce-1', name: 'Crisp Apples 1.5kg', store: 'spar', category: 'produce', price: 24, wasPrice: 32, validUntil: '2026-12-23'}),
    makeProduct({id: 'hh-1', name: 'Sunlight Liquid 750ml', store: 'checkers', category: 'household', price: 29, wasPrice: 38, validUntil: '2026-12-23'}),
    makeProduct({id: 'hero-sep', name: 'Ace Maize Meal 5kg', store: 'checkers', category: 'pantry', price: 49, wasPrice: 89, validUntil: '2026-12-28'}),
  ];
  const pack = buildDailyContentPack(mixedCatalogue, null, {todayIso: TODAY});
  const dl = pack.find((c) => c.slotId === 'deadline')!;
  assert.equal(dl.status, 'ready');
  assert.equal(dl.validUntilIso, '2026-12-23');
  const items = dl.deadlineItems ?? [];
  assert.equal(items.length, 4);
  const drinkCount = items.filter((i) => i.product.category === 'drinks' || i.product.category === 'hot').length;
  assert.ok(drinkCount <= 1, `expected at most 1 drink in deadline, got ${drinkCount}`);
  const uniqueCategories = new Set(items.map((i) => i.product.category));
  assert.ok(uniqueCategories.size >= 3, `expected mixed categories in deadline, got ${[...uniqueCategories].join(', ')}`);
});

test('Today pack helpers count media types, format date, toggle posted slots, and advance next due', () => {
  const samplePack = buildDailyContentPack([], null, {todayIso: TODAY});
  const counts = countPackMediaTypes(samplePack);
  assert.deepEqual(counts, {videos: 3, pictures: 2});

  const formattedDate = formatPackDisplayDate('2026-12-22');
  assert.match(formattedDate, /22/);
  assert.match(formattedDate, /Dec/i);

  const cards = [
    {slotId: 'price_gap' as const, status: 'ready' as const},
    {slotId: 'hero_deal' as const, status: 'empty' as const},
    {slotId: 'family_basket' as const, status: 'ready' as const},
    {slotId: 'guess_the_price' as const, status: 'ready' as const},
    {slotId: 'deadline' as const, status: 'ready' as const},
  ];
  let posted = new Set<'price_gap' | 'hero_deal' | 'family_basket' | 'guess_the_price' | 'deadline'>();
  assert.equal(findNextPostDueSlotId(cards, posted), 'price_gap');

  posted = togglePostedSlot(posted, 'price_gap');
  assert.equal(posted.has('price_gap'), true);
  // Skips empty hero_deal and advances to family_basket
  assert.equal(findNextPostDueSlotId(cards, posted), 'family_basket');

  posted = togglePostedSlot(posted, 'price_gap');
  assert.equal(posted.has('price_gap'), false);
  assert.equal(findNextPostDueSlotId(cards, posted), 'price_gap');
});

test('excludes crockery, cookware, and utensils even when the name contains a food word', () => {
  const blocked = [
    {name: 'Ceramic Soup Bowl 16cm', category: 'pantry' as const},
    {name: 'Porcelain Rice Bowl 4-Pack', category: 'pantry' as const},
    {name: 'Coffee Cup & Saucer Set', category: 'hot' as const},
    {name: 'Bamboo Chopsticks 10pk', category: 'household' as const},
    {name: 'Non-Stick Frying Pan 28cm', category: 'household' as const},
    {name: 'Sylko Foil Roasting Pans 2 x 3440ml', category: 'household' as const},
    {name: 'Skip Hop Zoo Straw Cup', category: 'household' as const},
    {name: 'Glass Milk Jug 1L', category: 'dairy' as const},
    {name: 'Duck Lavender Stick-On Toilet Bowl Strips 3-Pack', category: 'meat' as const},
  ];
  for (const item of blocked) {
    assert.equal(isCrockeryOrCookware(item), true, `expected crockery/cookware blocked: ${item.name}`);
    assert.equal(isDailyEssentialEligible(item), false, `expected ineligible: ${item.name}`);
  }

  // Real SA food brands containing "Pot" or "Jug" remain eligible
  assert.equal(isDailyEssentialEligible({name: "Pot O' Gold Baked Beans In Tomato Sauce 410g", category: 'pantry'}), true);
  assert.equal(isDailyEssentialEligible({name: 'Bubble Jug Tropical Fruit Bubble Gum 55g', category: 'snacks'}), true);

  // Crockery/utensils never enter Family Basket even if disguised in food categories
  const crockeryOnly = [
    makeProduct({id: 'ck-1', name: 'Rice Bowl Ceramic', store: 'checkers', category: 'pantry', price: 45}),
    makeProduct({id: 'ck-2', name: 'Chicken Chopsticks Set', store: 'checkers', category: 'meat', price: 35}),
    makeProduct({id: 'ck-3', name: 'Milk Cup Glass', store: 'checkers', category: 'dairy', price: 25}),
    makeProduct({id: 'ck-4', name: 'Dishwashing Bowl Plastic', store: 'checkers', category: 'household', price: 55}),
  ];
  const pack = buildDailyContentPack(crockeryOnly, null, {todayIso: TODAY});
  assert.equal(pack.find((c) => c.slotId === 'family_basket')?.status, 'empty');
  assert.equal(pack.find((c) => c.slotId === 'guess_the_price')?.status, 'empty');
});

test('shows Valid until only for the product own special date, otherwise Check in store across captions, pictures, and videos', () => {
  const storeMeta = {
    updated: TODAY,
    lastSyncedAt: Date.now(),
    source: 'network',
    shops: {
      spar: {updated: TODAY, count: 10, validUntil: '2026-12-25'},
      checkers: {updated: TODAY, count: 10, validUntil: '2026-12-25'},
    } as unknown as CatalogueMeta['shops'],
  } as CatalogueMeta;

  const noOwnDateHero = makeProduct({
    id: 'nodate-hero',
    name: 'Ace Maize Meal 5kg',
    store: 'spar',
    category: 'pantry',
    price: 49.99,
    wasPrice: 69.99,
    validUntil: undefined,
  });
  const noOwnDatePeer = makeProduct({
    id: 'nodate-peer',
    name: 'Ace Maize Meal 5kg',
    store: 'checkers',
    category: 'pantry',
    price: 69.99,
    eans: ['6001234560001'],
    validUntil: undefined,
  });
  const noOwnDatePairA = {
    ...noOwnDateHero,
    id: 'nodate-pg-a',
    eans: ['6001234560001'],
  };

  assert.equal(getOwnOfferValidUntilIso(noOwnDateHero), null);
  assert.equal(formatValidUntilText(null), 'Check in store');
  assert.equal(formatValidUntilText('Check in store'), 'Check in store');
  assert.equal(formatValidUntilText('2026-12-25'), 'Valid until 25 Dec');

  const truthNoDate = getOfferPriceTruth(noOwnDateHero, storeMeta);
  assert.equal(truthNoDate.validUntilIso, null);
  assert.equal(truthNoDate.validUntilLabel, 'Check in store');

  const packNoDate = buildDailyContentPack([noOwnDateHero, noOwnDatePairA, noOwnDatePeer], storeMeta, {todayIso: TODAY});
  const hero = packNoDate.find((c) => c.slotId === 'hero_deal')!;
  assert.equal(hero.status, 'ready');
  assert.equal(hero.validUntilIso, null);
  for (const caption of Object.values(hero.captions)) {
    assert.match(caption, /Check in store/i);
    assert.doesNotMatch(caption, /Valid until/i);
  }
  const heroPic = createRecordingCanvasContext();
  renderDailyPackCanvas({width: 0, height: 0, getContext: () => heroPic.ctx} as unknown as HTMLCanvasElement, hero, 'feed', {});
  assert.ok(heroPic.drawnText.some((t) => /Check in store/i.test(t)));
  assert.ok(!heroPic.drawnText.some((t) => /Valid until/i.test(t)));

  const pg = packNoDate.find((c) => c.slotId === 'price_gap')!;
  assert.equal(pg.status, 'ready');
  for (const caption of Object.values(pg.captions)) {
    assert.match(caption, /Check in store/i);
    assert.doesNotMatch(caption, /Valid until/i);
  }
  const pgVid = createRecordingCanvasContext();
  const pgTl = computeDailyVideoTimeline(pg);
  renderDailyPackVideoFrame(pgVid.ctx, pg, pgTl.beats[0].startSec + 0.5, {}, pgTl);
  assert.ok(pgVid.drawnText.some((t) => /Check in store/i.test(t)));
  assert.ok(!pgVid.drawnText.some((t) => /Valid until/i.test(t)));

  // Deadline must NOT inherit storeMeta.shops.spar.validUntil when product has no own date
  assert.equal(packNoDate.find((c) => c.slotId === 'deadline')?.status, 'empty');

  // When a product DOES carry its own validUntil, Valid until <date> is shown
  const ownDateHero = makeProduct({
    id: 'owndate-hero',
    name: 'Tastic Rice 2kg',
    store: 'shoprite',
    category: 'pantry',
    price: 39.99,
    wasPrice: 59.99,
    validUntil: '2026-12-27',
  });
  const packOwnDate = buildDailyContentPack([ownDateHero], storeMeta, {todayIso: TODAY});
  const heroDated = packOwnDate.find((c) => c.slotId === 'hero_deal')!;
  assert.equal(heroDated.validUntilIso, '2026-12-27');
  for (const caption of Object.values(heroDated.captions)) {
    assert.match(caption, /Valid until 27 Dec/i);
  }
  const datedPic = createRecordingCanvasContext();
  renderDailyPackCanvas({width: 0, height: 0, getContext: () => datedPic.ctx} as unknown as HTMLCanvasElement, heroDated, 'feed', {});
  assert.ok(datedPic.drawnText.some((t) => /Valid until 27 Dec/i.test(t)));
});

test('every daily post caption includes its own tracked link per platform and post type', () => {
  const cat: IndexedProduct[] = [
    makeProduct({id: 'pg-a', name: 'Tastic Rice 2kg', store: 'shoprite', price: 39.99, eans: ['6001234567890'], validUntil: '2026-12-28'}),
    makeProduct({id: 'pg-b', name: 'Tastic Rice 2kg', store: 'pnp', price: 54.99, eans: ['6001234567890'], validUntil: '2026-12-28'}),
    makeProduct({id: 'h-1', name: 'Spekko Rice 2kg', store: 'pnp', price: 36.99, wasPrice: 52.99, validUntil: '2026-12-28'}),
    makeProduct({id: 'b-1', name: 'White Star Maize Meal 2.5kg', store: 'clicks', price: 39.99, category: 'pantry', validUntil: '2026-12-28'}),
    makeProduct({id: 'b-2', name: 'Koo Pilchards 400g', store: 'clicks', price: 24.99, category: 'pantry', validUntil: '2026-12-28'}),
    makeProduct({id: 'b-3', name: 'Clover Full Cream Milk 2L', store: 'clicks', price: 32.99, category: 'dairy', validUntil: '2026-12-28'}),
    makeProduct({id: 'b-4', name: 'Omo Washing Powder 2kg', store: 'clicks', price: 69.99, category: 'household', validUntil: '2026-12-28'}),
    makeProduct({id: 'g-1', name: 'Ricoffy 750g', store: 'shoprite', price: 129.99, category: 'hot', validUntil: '2026-12-28'}),
    makeProduct({id: 'd-1', name: 'Koo Baked Beans 410g', store: 'shoprite', price: 14.99, category: 'pantry', validUntil: '2026-12-22'}),
  ];
  const pack = buildDailyContentPack(cat, null, {todayIso: TODAY});
  const seenUrls = new Set<string>();
  const platforms = ['tiktok', 'facebook', 'instagram', 'whatsapp'] as const;

  for (const card of pack) {
    assert.equal(card.status, 'ready', `Expected ${card.slotId} to be ready`);
    for (const platform of platforms) {
      const expectedUrl = buildDailyPostTrackingUrl(platform, card.slotId);
      assert.ok(!seenUrls.has(expectedUrl), `Expected unique URL for ${platform}:${card.slotId}`);
      seenUrls.add(expectedUrl);
      assert.ok(
        card.captions[platform].includes(expectedUrl),
        `Missing tracked link in ${card.slotId} (${platform}): expected ${expectedUrl}`
      );
      const parsed = new URL(expectedUrl);
      assert.equal(parsed.searchParams.get('utm_source'), platform);
      assert.equal(parsed.searchParams.get('utm_campaign'), `daily_${card.slotId}`);
      assert.equal(parsed.searchParams.get('ref'), platform);
    }
  }
  assert.equal(seenUrls.size, 20);
});

test('daily pack skips expired shops and keeps working with remaining active shops', () => {
  const today = '2026-12-26';
  const meta: CatalogueMeta = {
    updated: '2026-12-23',
    lastSyncedAt: Date.now(),
    source: 'network',
    shops: {
      checkers: {validFrom: '2026-12-10', validUntil: '2026-12-25', itemCount: 100},
      spar: {validFrom: '2026-12-10', validUntil: '2026-12-25', itemCount: 100},
      woolworths: {validFrom: '2026-12-10', validUntil: '2026-12-25', itemCount: 100},
      makro: {validFrom: '2026-12-10', validUntil: '2026-12-25', itemCount: 100},
      dischem: {validFrom: '2026-12-10', validUntil: '2026-12-25', itemCount: 100},
      shoprite: {validFrom: '2026-12-20', validUntil: '2026-12-27', itemCount: 100},
      clicks: {validFrom: '2026-12-20', validUntil: '2026-12-28', itemCount: 100},
      pnp: {validFrom: '2026-12-20', validUntil: '2027-03-01', itemCount: 100},
      takealot: {validFrom: '2026-12-20', validUntil: '2026-12-28', itemCount: 0},
    },
  };
  const cat: IndexedProduct[] = [
    // Expired shop items with tempting prices — must NEVER be picked
    makeProduct({id: 'exp-chk', name: 'Tastic Rice 2kg', store: 'checkers', price: 19.99, wasPrice: 59.99, validUntil: undefined}),
    makeProduct({id: 'exp-spar', name: 'Clover Milk 2L', store: 'spar', price: 15.99, wasPrice: 39.99, validUntil: undefined}),
    // Active shop items
    makeProduct({id: 'act-hero', name: 'Spekko Rice 2kg', store: 'shoprite', price: 37.99, wasPrice: 52.99, validUntil: '2026-12-27'}),
    makeProduct({id: 'act-dead', name: 'Koo Baked Beans 410g', store: 'shoprite', price: 14.99, validUntil: '2026-12-27'}),
    makeProduct({id: 'act-pg-1', name: 'Albany Bread 700g', store: 'pnp', price: 15.99, eans: ['6009999999999'], validUntil: '2027-03-01'}),
    makeProduct({id: 'act-pg-2', name: 'Albany Bread 700g', store: 'shoprite', price: 21.99, eans: ['6009999999999'], validUntil: '2026-12-27'}),
    makeProduct({id: 'act-guess', name: 'Nescafe Classic 200g', store: 'pnp', price: 99.99, category: 'hot', validUntil: '2027-03-01'}),
  ];
  const pack = buildDailyContentPack(cat, meta, {todayIso: today});
  for (const card of pack) {
    assert.ok(!card.productIds.includes('exp-chk'), `expired checkers item leaked into ${card.slotId}`);
    assert.ok(!card.productIds.includes('exp-spar'), `expired spar item leaked into ${card.slotId}`);
  }
  assert.equal(pack.find((c) => c.slotId === 'hero_deal')?.status, 'ready');
  assert.equal(pack.find((c) => c.slotId === 'price_gap')?.status, 'ready');
  assert.equal(pack.find((c) => c.slotId === 'guess_the_price')?.status, 'ready');
  assert.equal(pack.find((c) => c.slotId === 'deadline')?.status, 'ready');
});


