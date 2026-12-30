import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import test from 'node:test';
import {selectRelevantFoodSpecials} from './aiHelpers';
import {
  BASKET_INDEX_SHOPS,
  type BasketIndexSnapshot,
  type BasketShopTierResult,
  filterExpiredBasketIndexSnapshot,
} from './basketIndex';
import {buildContentSpecialsFromCatalogue} from './contentPost';
import {isOfferActive} from './dailyContentPack';
import {
  countCurrentSpecials,
  ENDED_ITEM_NOTICE,
  EXPIRED_SHOP_NOTICE,
  filterCurrentSpecials,
  getCurrentShopItemCounts,
  getEffectiveValidUntil,
  getJhbTodayIso,
  isSpecialCurrent,
  isSpecialExpired,
} from './format';
import {findWatchlistMatches} from './insights';
import {buildListPhotoItems} from './listPhotoParse';
import {buildOrderFromMode, compareShopsForNeeds, matchShoppingList} from './matcher';
import {buildOrderPdfSummary, buildOrderShareText} from './orderShareText';
import {buildPaydayBasket} from './paydayStaples';
import {pickTopWeeklyDeals} from './priceBars';
import {historyKey, type HistoryShard} from './priceHistory';
import {rankRealDeals} from './realDeals';
import {filterCompactSearchIndex} from './specialsSearch';
import {parseShoppingList} from './voiceListParser';
import type {CatalogueMeta, IndexedProduct, ShopKey} from '../types/grocery';

function inferFixtureSize(name: string): IndexedProduct['size'] {
  const m = name.match(/\b(\d+(?:[.,]\d+)?)\s*(kg|g|ml|l)\b/i);
  if (!m) return null;
  const val = Number(m[1].replace(',', '.'));
  const unit = m[2].toLowerCase();
  if (unit === 'kg') return {base: Math.round(val * 1000), vol: false};
  if (unit === 'g') return {base: Math.round(val), vol: false};
  if (unit === 'l') return {base: Math.round(val * 1000), vol: true};
  return {base: Math.round(val), vol: true};
}

function makeProduct(overrides: Partial<IndexedProduct> & {id: string; store: ShopKey; name: string; price: number}): IndexedProduct {
  const lowerName = overrides.name.toLowerCase();
  return {
    category: 'pantry',
    aisle: 'Pantry',
    aisleKey: 'pantry-staples',
    cardPrice: overrides.price,
    card: null,
    multiBuy: null,
    unitPrice: null,
    combo: {
      isCombo: false,
      packQty: 1,
      unitPrice: overrides.price,
      saving: 0,
      regularPrice: undefined,
      bestChoice: 'single',
      badgeText: '',
      detailText: '',
    },
    size: inferFixtureSize(overrides.name),
    unitDisplay: '',
    url: '',
    lowerName,
    normalizedKey: lowerName,
    ...overrides,
  };
}

// Mirrors the real store expiry schedule in public/catalogue.json
const DEC_META: CatalogueMeta = {
  updated: '2026-12-22',
  lastSyncedAt: Date.parse('2026-12-22T08:00:00Z'),
  source: 'network',
  shops: {
    checkers: {validFrom: '2026-12-10', validUntil: '2026-12-25', itemCount: 100},
    spar: {validFrom: '2026-12-10', validUntil: '2026-12-25', itemCount: 80},
    woolworths: {validFrom: '2026-12-10', validUntil: '2026-12-25', itemCount: 60},
    makro: {validFrom: '2026-12-10', validUntil: '2026-12-25', itemCount: 40},
    dischem: {validFrom: '2026-12-10', validUntil: '2026-12-25', itemCount: 50},
    shoprite: {validFrom: '2026-12-10', validUntil: '2026-12-27', itemCount: 70},
    clicks: {validFrom: '2026-12-10', validUntil: '2026-12-28', itemCount: 90},
    pnp: {validFrom: '2026-12-10', validUntil: '2027-03-01', itemCount: 120},
    takealot: {validFrom: '2026-12-10', validUntil: '2026-12-28', itemCount: 0},
  },
};

const SAMPLE_CATALOGUE: IndexedProduct[] = [
  makeProduct({
    id: 'chk-1',
    store: 'checkers',
    name: 'Tastic Rice 2kg',
    price: 39.99,
    combo: {isCombo: true, packQty: 1, unitPrice: 39.99, saving: 15, regularPrice: 54.99, bestChoice: 'combo', badgeText: 'Save R15', detailText: 'Was R54.99'},
  }),
  makeProduct({id: 'chk-ext', store: 'checkers', name: 'Koo Baked Beans 410g', price: 14.99, validUntil: '2026-12-30'}),
  makeProduct({id: 'spr-1', store: 'spar', name: 'Clover Milk 2L', price: 34.99}),
  makeProduct({id: 'ww-1', store: 'woolworths', name: 'Woolworths Olive Oil 500ml', price: 99.99}),
  makeProduct({id: 'mkr-1', store: 'makro', name: 'Ace Maize Meal 5kg', price: 59.99}),
  makeProduct({id: 'dis-1', store: 'dischem', name: 'Colgate Toothpaste 100ml', price: 19.99}),
  makeProduct({
    id: 'shr-1',
    store: 'shoprite',
    name: 'Sunfoil Sunflower Oil 2L',
    price: 69.99,
    combo: {isCombo: true, packQty: 1, unitPrice: 69.99, saving: 20, regularPrice: 89.99, bestChoice: 'combo', badgeText: 'Save R20', detailText: 'Was R89.99'},
  }),
  makeProduct({id: 'clk-1', store: 'clicks', name: 'Clicks Toothpaste 100ml', price: 17.99}),
  makeProduct({
    id: 'pnp-1',
    store: 'pnp',
    name: 'Tastic Rice 2kg',
    price: 44.99,
    combo: {isCombo: true, packQty: 1, unitPrice: 44.99, saving: 10, regularPrice: 54.99, bestChoice: 'combo', badgeText: 'Save R10', detailText: 'Was R54.99'},
  }),
  makeProduct({id: 'pnp-early', store: 'pnp', name: 'Selati Sugar 2.5kg', price: 49.99, validUntil: '2026-12-25'}),
  makeProduct({id: 'pnp-future', store: 'pnp', name: 'Future Deal Tea 80s', price: 29.99, validFrom: '2026-12-28', validUntil: '2027-01-10'}),
];

test('shared SA date rule treats validUntil inclusively in Africa/Johannesburg time', () => {
  // 2026-12-25 23:59:59 SAST (UTC+2) -> still 2026-12-25
  const beforeMidnight = getJhbTodayIso(Date.parse('2026-12-25T21:59:59Z'));
  assert.equal(beforeMidnight, '2026-12-25');
  assert.equal(isSpecialExpired({validUntil: '2026-12-25'}, null, beforeMidnight), false);
  assert.equal(isSpecialCurrent({validUntil: '2026-12-25'}, null, beforeMidnight), true);

  // 2026-12-26 00:00:00 SAST (UTC+2) -> rolled over to 2026-12-26
  const afterMidnight = getJhbTodayIso(Date.parse('2026-12-25T22:00:00Z'));
  assert.equal(afterMidnight, '2026-12-26');
  assert.equal(isSpecialExpired({validUntil: '2026-12-25'}, null, afterMidnight), true);
  assert.equal(isSpecialCurrent({validUntil: '2026-12-25'}, null, afterMidnight), false);
});

test('item validUntil always overrides shop validUntil and trims invalid strings', () => {
  const shop = {validFrom: '2026-12-10', validUntil: '2026-12-25', itemCount: 10};
  assert.equal(getEffectiveValidUntil({validUntil: ' 2026-12-30 '}, shop), '2026-12-30');
  assert.equal(getEffectiveValidUntil({validUntil: 'not-a-date'}, shop), '2026-12-25');
  assert.equal(isSpecialCurrent({validUntil: '2026-12-30'}, shop, '2026-12-26'), true);
  assert.equal(isSpecialCurrent({validUntil: '2026-12-24'}, shop, '2026-12-26'), false);
  assert.equal(isSpecialCurrent({validFrom: '2026-12-28', validUntil: '2027-01-10'}, shop, '2026-12-26'), false);
  assert.equal(isSpecialCurrent({validFrom: '2026-12-28', validUntil: '2027-01-10'}, shop, '2026-12-29'), true);
});

test('24, 26, and 29 December filtering across catalogue, counts, and shop availability', () => {
  // Dec 24: all 8 shops live; only future item (starts Dec 28) is hidden
  const dec24 = filterCurrentSpecials(SAMPLE_CATALOGUE, DEC_META.shops, '2026-12-24').map((p) => p.id);
  assert.equal(dec24.includes('chk-1'), true);
  assert.equal(dec24.includes('shr-1'), true);
  assert.equal(dec24.includes('clk-1'), true);
  assert.equal(dec24.includes('pnp-1'), true);
  assert.equal(dec24.includes('pnp-early'), true);
  assert.equal(dec24.includes('pnp-future'), false);

  // Partial catalogue count on Dec 24: sum of all 8 shops minus 1 confirmed future item in pnp
  assert.equal(countCurrentSpecials(SAMPLE_CATALOGUE, DEC_META.shops, '2026-12-24'), 609);

  // Dec 26: checkers/spar/woolworths/makro/dischem ended; chk-ext (item validUntil 2026-12-30) survives; pnp-early ended
  const dec26 = filterCurrentSpecials(SAMPLE_CATALOGUE, DEC_META.shops, '2026-12-26').map((p) => p.id);
  assert.deepEqual(dec26.sort(), ['chk-ext', 'clk-1', 'pnp-1', 'shr-1']);
  const countsDec26 = getCurrentShopItemCounts(SAMPLE_CATALOGUE, DEC_META.shops, '2026-12-26');
  assert.equal(countsDec26.checkers, 1); // only chk-ext survives
  assert.equal(countsDec26.spar, 0);
  assert.equal(countsDec26.woolworths, 0);
  assert.equal(countsDec26.makro, 0);
  assert.equal(countsDec26.dischem, 0);
  assert.equal(countsDec26.shoprite, 70);
  assert.equal(countsDec26.clicks, 90);
  assert.equal(countsDec26.pnp, 118); // 120 minus pnp-early and pnp-future
  assert.equal(countCurrentSpecials(SAMPLE_CATALOGUE, DEC_META.shops, '2026-12-26'), 279);

  // Dec 29: shoprite and clicks also ended; pnp-future has now started
  const dec29 = filterCurrentSpecials(SAMPLE_CATALOGUE, DEC_META.shops, '2026-12-29').map((p) => p.id);
  assert.deepEqual(dec29.sort(), ['chk-ext', 'pnp-1', 'pnp-future']);
  assert.equal(countCurrentSpecials(SAMPLE_CATALOGUE, DEC_META.shops, '2026-12-29'), 120); // pnp 119 + chk-ext 1
});

test('home, search, deals, daily posts, and AI helpers never return expired items on Dec 26 or Dec 29', () => {
  // Payday stock-up
  const paydayDec24 = buildPaydayBasket(SAMPLE_CATALOGUE, [], DEC_META, '2026-12-24');
  const paydayDec26 = buildPaydayBasket(SAMPLE_CATALOGUE, [], DEC_META, '2026-12-26');
  const paydayDec29 = buildPaydayBasket(SAMPLE_CATALOGUE, [], DEC_META, '2026-12-29');
  assert.equal(paydayDec24.find((i) => i.query === 'rice 2kg')?.product.id, 'chk-1');
  assert.equal(paydayDec26.find((i) => i.query === 'rice 2kg')?.product.id, 'pnp-1');
  assert.equal(paydayDec26.some((i) => i.product.id === 'mkr-1'), false);
  assert.equal(paydayDec29.some((i) => i.product.id === 'shr-1' || i.product.id === 'clk-1'), false);

  // Best weekly deals
  const weeklyDec24 = pickTopWeeklyDeals(SAMPLE_CATALOGUE, [], DEC_META, 8, '2026-12-24');
  const weeklyDec26 = pickTopWeeklyDeals(SAMPLE_CATALOGUE, [], DEC_META, 8, '2026-12-26');
  const weeklyDec29 = pickTopWeeklyDeals(SAMPLE_CATALOGUE, [], DEC_META, 8, '2026-12-29');
  assert.equal(weeklyDec24.some((d) => d.product.id === 'chk-1'), true);
  assert.equal(weeklyDec26.some((d) => d.product.id === 'chk-1'), false);
  assert.equal(weeklyDec26.some((d) => d.product.id === 'shr-1'), true);
  assert.equal(weeklyDec29.some((d) => d.product.id === 'shr-1'), false);
  assert.deepEqual(weeklyDec29.map((d) => d.product.id), ['pnp-1']);

  // Verified deals (rankRealDeals)
  const makeShard = (store: ShopKey, names: string[]): HistoryShard => ({
    v: 1,
    store,
    days: ['2026-11-01', '2026-11-10', '2026-11-20', '2026-12-01'],
    series: Object.fromEntries(names.map((n) => [historyKey(n), [0, 54.99, 1, 54.99, 2, 54.99, 3, 54.99]])),
  });
  const storeValidUntil = Object.fromEntries(
    Object.entries(DEC_META.shops).map(([k, v]) => [k, v.validUntil])
  ) as Partial<Record<ShopKey, string>>;
  const shards: Partial<Record<ShopKey, HistoryShard | null>> = {
    checkers: makeShard('checkers', ['Tastic Rice 2kg']),
    pnp: makeShard('pnp', ['Tastic Rice 2kg']),
  };
  assert.equal(rankRealDeals(SAMPLE_CATALOGUE, shards, '2026-12-24', {storeValidUntil, minSavingZar: 1, minSavingPct: 0.05}).some((d) => d.product.id === 'chk-1'), true);
  assert.equal(rankRealDeals(SAMPLE_CATALOGUE, shards, '2026-12-26', {storeValidUntil, minSavingZar: 1, minSavingPct: 0.05}).some((d) => d.product.id === 'chk-1'), false);
  assert.equal(rankRealDeals(SAMPLE_CATALOGUE, shards, '2026-12-29', {storeValidUntil, minSavingZar: 1, minSavingPct: 0.05}).every((d) => d.product.store === 'pnp'), true);

  // Content posts
  const postsDec26 = buildContentSpecialsFromCatalogue(SAMPLE_CATALOGUE, DEC_META, {minStores: 1, todayIso: '2026-12-26'});
  assert.equal(postsDec26.some((item) => item.stores.some((s) => s.store === 'spar' || s.store === 'woolworths')), false);
  assert.equal(postsDec26.some((item) => item.stores.some((s) => s.store === 'checkers')), true); // chk-ext still valid

  // dailyContentPack isOfferActive
  assert.equal(isOfferActive(SAMPLE_CATALOGUE[0], DEC_META, '2026-12-24'), true);
  assert.equal(isOfferActive(SAMPLE_CATALOGUE[0], DEC_META, '2026-12-26'), false);
  assert.equal(isOfferActive(SAMPLE_CATALOGUE[1], DEC_META, '2026-12-26'), true); // chk-ext
  assert.equal(isOfferActive(SAMPLE_CATALOGUE[10], DEC_META, '2026-12-26'), false); // pnp-future

  // AI meal buddy specials selector never appends expired items as fallback
  const aiDec26 = selectRelevantFoodSpecials(SAMPLE_CATALOGUE, [], 18, DEC_META.shops, '2026-12-26');
  assert.equal(aiDec26.some((line) => line.includes('Clover Milk')), false);
  assert.equal(aiDec26.some((line) => line.includes('Selati Sugar')), false);
  assert.equal(aiDec26.some((line) => line.includes('Koo Baked Beans')), true);

  // Specials compact search index honors item validUntil over expired shop
  const rows = SAMPLE_CATALOGUE.map((p) => ({
    id: p.id,
    name: p.name,
    lowerName: p.lowerName,
    store: p.store,
    category: p.category,
    aisleKey: p.aisleKey,
    onSpecial: true,
    vatZero: false,
    isCombo: false,
    validUntil: p.validUntil || '',
  }));
  const searchIdsDec26 = filterCompactSearchIndex('', rows, {
    selectedShop: 'checkers',
    selectedCategory: 'all',
    selectedAisle: 'all',
    onSpecialOnly: false,
    vatZeroOnly: false,
    combosOnly: false,
    hideEnded: false,
    todayIso: '2026-12-26',
    shopValidUntil: storeValidUntil,
  });
  assert.deepEqual(searchIdsDec26, ['chk-ext']);

  // Watchlist matches drop expired deals completely
  const watch = [{id: 'w1', query: 'rice 2kg', targetPrice: 50, createdAt: 1}];
  assert.equal(findWatchlistMatches(watch, SAMPLE_CATALOGUE, [], DEC_META, '2026-12-24')[0]?.bestProduct.id, 'chk-1');
  assert.equal(findWatchlistMatches(watch, SAMPLE_CATALOGUE, [], DEC_META, '2026-12-26')[0]?.bestProduct.id, 'pnp-1');
});

test('saved lists keep expired items, mark Ended check in store, and leave them out of totals and share text', () => {
  const byId = new Map(SAMPLE_CATALOGUE.map((p) => [p.id, p]));
  const order = {'chk-1': 1, 'pnp-1': 1, 'shr-1': 1};

  const sumDec24 = buildOrderPdfSummary({order, byId, catalogueMeta: DEC_META, todayOverride: '2026-12-24'});
  assert.equal(sumDec24.totalItems, 3);
  assert.equal(sumDec24.totalCost, 154.97);
  assert.equal(sumDec24.estimatedSaved, 45);

  const sumDec26 = buildOrderPdfSummary({order, byId, catalogueMeta: DEC_META, todayOverride: '2026-12-26'});
  assert.equal(sumDec26.totalItems, 3); // kept!
  assert.equal(sumDec26.totalCost, 114.98); // chk-1 excluded
  assert.equal(sumDec26.estimatedSaved, 30); // chk-1 saving excluded
  const chkLine = sumDec26.stores.find((s) => s.store === 'checkers')?.items[0];
  assert.equal(chkLine?.expired, true);
  assert.equal(chkLine?.promoNote, ENDED_ITEM_NOTICE);

  const shareDec29 = buildOrderShareText({order, byId, catalogueMeta: DEC_META, todayOverride: '2026-12-29'});
  assert.equal(shareDec29.includes(`Tastic Rice 2kg (${ENDED_ITEM_NOTICE})`), true);
  assert.equal(shareDec29.includes(`Sunfoil Sunflower Oil 2L (${ENDED_ITEM_NOTICE})`), true);
  assert.equal(shareDec29.includes('Estimated total: R44.99'), true);
});

test('Basket Index re-checks expiry on-device on Dec 24, 26, and 29', () => {
  const makeShop = (store: ShopKey, label: string, price: number, validUntil: string): BasketShopTierResult => ({
    store,
    label,
    coveredCount: 1,
    totalItems: 1,
    missingItemIds: [],
    complete: true,
    basketTotal: price,
    cheapestItem: {itemId: 'rice', label: 'Rice', price},
    dearestItem: {itemId: 'rice', label: 'Rice', price},
    statusText: `R${price.toFixed(2)}`,
    wowChangePct: null,
    momChangePct: null,
    items: [
      {
        itemId: 'rice',
        label: 'Rice',
        specText: '2kg',
        mappingKey: null,
        productName: 'Tastic Rice 2kg',
        price,
        cardPrice: price,
        effectivePrice: price,
        validUntil,
        missing: false,
      },
    ],
  });

  const shops = {} as Record<ShopKey, BasketShopTierResult>;
  for (const store of BASKET_INDEX_SHOPS) {
    if (store === 'checkers') shops[store] = makeShop('checkers', 'Checkers', 39.99, '2026-12-25');
    else if (store === 'shoprite') shops[store] = makeShop('shoprite', 'Shoprite', 41.99, '2026-12-27');
    else if (store === 'pnp') shops[store] = makeShop('pnp', 'Pick n Pay', 44.99, '2027-03-01');
    else shops[store] = makeShop(store, store, 50, '2026-12-25');
  }

  const snap: BasketIndexSnapshot = {
    date: '2026-12-22',
    totalItems: 1,
    tiers: {
      branded: {
        tier: 'branded',
        shops,
        cheapestCompleteShop: {store: 'checkers', label: 'Checkers', total: 39.99},
        dearestCompleteShop: {store: 'pnp', label: 'Pick n Pay', total: 44.99},
        gapRand: 5,
      },
      storeBrand: {
        tier: 'storeBrand',
        shops,
        cheapestCompleteShop: {store: 'checkers', label: 'Checkers', total: 39.99},
        dearestCompleteShop: {store: 'pnp', label: 'Pick n Pay', total: 44.99},
        gapRand: 5,
      },
    },
  };

  const dec24 = filterExpiredBasketIndexSnapshot(snap, '2026-12-24');
  assert.equal(dec24.tiers.branded.cheapestCompleteShop?.store, 'checkers');

  const dec26 = filterExpiredBasketIndexSnapshot(snap, '2026-12-26');
  assert.equal(dec26.tiers.branded.shops.checkers.complete, false);
  assert.equal(dec26.tiers.branded.shops.checkers.basketTotal, null);
  assert.equal(dec26.tiers.branded.shops.checkers.statusText, EXPIRED_SHOP_NOTICE);
  assert.equal(dec26.tiers.branded.shops.checkers.items[0].expired, true);
  assert.equal(dec26.tiers.branded.cheapestCompleteShop?.store, 'shoprite');
  assert.equal(dec26.tiers.branded.gapRand, 3);

  const dec29 = filterExpiredBasketIndexSnapshot(snap, '2026-12-29');
  assert.equal(dec29.tiers.branded.shops.shoprite.complete, false);
  assert.equal(dec29.tiers.branded.shops.shoprite.basketTotal, null);
  assert.equal(dec29.tiers.branded.cheapestCompleteShop?.store, 'pnp');
  assert.equal(dec29.tiers.branded.dearestCompleteShop, null);
  assert.equal(dec29.tiers.branded.gapRand, null);
});

test('Makro dual end dates keep 2027-02-07 items live after shop 2026-12-28 across search, deals, lists, posts, and counts', () => {
  const makroMeta: CatalogueMeta = {
    updated: '2026-12-25',
    lastSyncedAt: Date.parse('2026-12-25T08:00:00Z'),
    source: 'network',
    shops: {
      ...DEC_META.shops,
      makro: {validFrom: '2026-12-09', validUntil: '2026-12-28', itemCount: 2},
    },
  };
  const makroNormal = makeProduct({
    id: 'mkr-norm',
    store: 'makro',
    name: 'Makro Braai Charcoal 5kg',
    price: 59.99,
    combo: {isCombo: true, packQty: 1, unitPrice: 59.99, saving: 20, regularPrice: 79.99, bestChoice: 'combo', badgeText: 'Save R20', detailText: 'Was R79.99'},
  });
  const makroBts = makeProduct({
    id: 'mkr-bts',
    store: 'makro',
    name: 'Bantex Lever Arch File A4',
    price: 49.95,
    validUntil: '2027-02-07',
    combo: {isCombo: true, packQty: 1, unitPrice: 49.95, saving: 15, regularPrice: 64.95, bestChoice: 'combo', badgeText: 'Save R15', detailText: 'Was R64.95'},
  });
  const items = [makroNormal, makroBts];
  const byId = new Map(items.map((p) => [p.id, p]));
  const storeValidUntil = Object.fromEntries(
    Object.entries(makroMeta.shops).map(([k, v]) => [k, v.validUntil])
  ) as Partial<Record<ShopKey, string>>;

  // Shop counts: 2 on Dec 28, 1 on Dec 29 & Feb 7, 0 on Feb 8
  assert.equal(getCurrentShopItemCounts(items, makroMeta.shops, '2026-12-28').makro, 2);
  assert.equal(getCurrentShopItemCounts(items, makroMeta.shops, '2026-12-29').makro, 1);
  assert.equal(getCurrentShopItemCounts(items, makroMeta.shops, '2027-02-07').makro, 1);
  assert.equal(getCurrentShopItemCounts(items, makroMeta.shops, '2027-02-08').makro, 0);

  // Search compact index
  const rows = items.map((p) => ({
    id: p.id,
    name: p.name,
    lowerName: p.lowerName,
    store: p.store,
    category: p.category,
    aisleKey: p.aisleKey,
    onSpecial: true,
    vatZero: false,
    isCombo: false,
    validUntil: p.validUntil || '',
  }));
  const searchOpts = {
    selectedShop: 'makro' as const,
    selectedCategory: 'all' as const,
    selectedAisle: 'all',
    onSpecialOnly: false,
    vatZeroOnly: false,
    combosOnly: false,
    hideEnded: false,
    shopValidUntil: storeValidUntil,
  };
  assert.deepEqual(filterCompactSearchIndex('', rows, {...searchOpts, todayIso: '2026-12-28'}).sort(), ['mkr-bts', 'mkr-norm']);
  assert.deepEqual(filterCompactSearchIndex('', rows, {...searchOpts, todayIso: '2026-12-29'}), ['mkr-bts']);
  assert.deepEqual(filterCompactSearchIndex('', rows, {...searchOpts, todayIso: '2027-02-07'}), ['mkr-bts']);
  assert.deepEqual(filterCompactSearchIndex('', rows, {...searchOpts, todayIso: '2027-02-08'}), []);

  // Deals (pickTopWeeklyDeals & rankRealDeals)
  assert.deepEqual(
    pickTopWeeklyDeals(items, [], makroMeta, 8, '2026-12-29').map((d) => d.product.id),
    ['mkr-bts']
  );
  assert.equal(pickTopWeeklyDeals(items, [], makroMeta, 8, '2027-02-08').length, 0);

  const makroShard: HistoryShard = {
    v: 1,
    store: 'makro',
    days: ['2026-11-01', '2026-11-10', '2026-11-20', '2026-12-01'],
    series: {
      [historyKey(makroNormal.name)]: [0, 79.99, 1, 79.99, 2, 79.99, 3, 79.99],
      [historyKey(makroBts.name)]: [0, 64.95, 1, 64.95, 2, 64.95, 3, 64.95],
    },
  };
  assert.deepEqual(
    rankRealDeals(items, {makro: makroShard}, '2026-12-29', {
      storeValidUntil,
      minSavingZar: 1,
      minSavingPct: 0.05,
    }).map((d) => d.product.id),
    ['mkr-bts']
  );
  assert.equal(
    rankRealDeals(items, {makro: makroShard}, '2027-02-08', {
      storeValidUntil,
      minSavingZar: 1,
      minSavingPct: 0.05,
    }).length,
    0
  );

  // Saved lists & share text
  const order = {'mkr-norm': 1, 'mkr-bts': 1};
  const sumDec29 = buildOrderPdfSummary({order, byId, catalogueMeta: makroMeta, todayOverride: '2026-12-29'});
  assert.equal(sumDec29.totalItems, 2);
  assert.equal(sumDec29.totalCost, 49.95);
  assert.equal(sumDec29.estimatedSaved, 15);
  const storeItems = sumDec29.stores.find((s) => s.store === 'makro')?.items ?? [];
  assert.equal(storeItems.find((i) => i.id === 'mkr-norm')?.expired, true);
  assert.equal(storeItems.find((i) => i.id === 'mkr-bts')?.expired, false);
  const shareDec29 = buildOrderShareText({order, byId, catalogueMeta: makroMeta, todayOverride: '2026-12-29'});
  assert.equal(shareDec29.includes(`Makro Braai Charcoal 5kg (${ENDED_ITEM_NOTICE})`), true);
  assert.equal(shareDec29.includes(`Bantex Lever Arch File A4 (${ENDED_ITEM_NOTICE})`), false);
  assert.equal(shareDec29.includes('Estimated total: R49.95'), true);

  // Posts (buildContentSpecialsFromCatalogue & isOfferActive)
  const postsDec29 = buildContentSpecialsFromCatalogue(items, makroMeta, {minStores: 1, todayIso: '2026-12-29'});
  assert.deepEqual(postsDec29.map((p) => p.productName), ['Bantex Lever Arch File A4']);
  assert.match(postsDec29[0].validUntilLabel, /7 Feb/i);
  assert.equal(isOfferActive(makroNormal, makroMeta, '2026-12-29'), false);
  assert.equal(isOfferActive(makroBts, makroMeta, '2026-12-29'), true);
  assert.equal(isOfferActive(makroBts, makroMeta, '2027-02-07'), true);
  assert.equal(isOfferActive(makroBts, makroMeta, '2027-02-08'), false);
});

test('list matching, voice/photo parsing, comparison, and callers exclude expired specials', () => {
  // Dec 26: chk-1 (Tastic Rice 2kg R39.99) expired with Checkers on Dec 25;
  // pnp-1 (Tastic Rice 2kg R44.99) is still live.
  // spr-1 (Clover Milk 2L R27.99) expired with SPAR on Dec 25; no current milk exists.
  const activeDec26 = filterCurrentSpecials(SAMPLE_CATALOGUE, DEC_META.shops, '2026-12-26');
  const activeByIdDec26 = new Map(activeDec26.map((p) => [p.id, p]));

  const matched = matchShoppingList('rice 2kg, milk 2l', activeDec26, []);
  assert.equal(matched.needs.length, 1);
  assert.equal(matched.needs[0]?.picks.checkers, undefined);
  assert.equal(matched.needs[0]?.picks.pnp, 'pnp-1');
  assert.deepEqual(matched.missed, ['milk 2l']);

  // Stale saved need pointing at an expired special must not count in compareShopsForNeeds or buildOrderFromMode
  const staleNeeds = [
    {
      id: 'stale-rice',
      need: 'rice 2kg',
      raw: 'rice 2kg',
      qty: 1,
      picks: {checkers: 'chk-1', pnp: 'pnp-1'},
    },
  ];
  const staleComp = compareShopsForNeeds(staleNeeds, activeByIdDec26, activeDec26, []);
  assert.equal(staleComp.mixTotal, 44.99);
  assert.equal(staleComp.rows.find((r) => r.store === 'checkers')?.matchedCount, 0);
  assert.deepEqual(buildOrderFromMode(staleNeeds, 'mix', activeByIdDec26, []), {'pnp-1': 1});

  // Voice and photo list parsers using current specials never attach expired products
  const voiceItems = parseShoppingList('rice 2kg, milk 2l', activeDec26);
  const voiceRice = voiceItems.find((i) => i.name.toLowerCase().includes('rice'));
  const voiceMilk = voiceItems.find((i) => i.name.toLowerCase().includes('milk'));
  assert.equal(voiceRice?.matchedProduct?.id, 'pnp-1');
  assert.equal(voiceMilk?.matchedProduct ?? null, null);

  const photoResult = buildListPhotoItems(
    [{text: 'Tastic Rice 2kg'}, {text: 'Clover Milk 2L'}],
    activeDec26
  );
  assert.equal(
    photoResult.listItems.some((i) => i.matchedProduct?.id === 'chk-1' || i.matchedProduct?.id === 'spr-1'),
    false
  );
  assert.equal(
    photoResult.listItems.some((i) => i.matchedProduct?.id === 'pnp-1'),
    true
  );

  // Guard every app-level caller so unfiltered catalogue cannot sneak back in
  const shopperSrc = readFileSync(resolve('src/hooks/useShopperAccount.ts'), 'utf8');
  assert.match(
    shopperSrc,
    /const handleSearchList = useCallback\([\s\S]*?matchShoppingList\(\s*rawText,\s*activeCatalogue,/
  );
  assert.match(
    shopperSrc,
    /const handleAddMissingToShoppingList = useCallback\([\s\S]*?matchShoppingList\(\s*items\.join\(', '\),\s*activeCatalogue,/
  );
  assert.match(
    shopperSrc,
    /compareShopsForNeeds\(appState\.needs,\s*activeById,\s*activeCatalogue,/
  );
  assert.doesNotMatch(shopperSrc, /matchShoppingList\([^)]*\bcatalogue\b/);

  const mainViewsSrc = readFileSync(resolve('src/components/app/MainAppViews.tsx'), 'utf8');
  assert.match(mainViewsSrc, /<BuddyView[\s\S]*?byId=\{activeById\}[\s\S]*?catalogue=\{activeCatalogue\}/);
  assert.match(mainViewsSrc, /<PantryMealBuddyView[\s\S]*?catalogue=\{activeCatalogue\}/);
  assert.match(mainViewsSrc, /smartFillUnderBudget\([\s\S]*?activeById,[\s\S]*?activeCatalogue,/);

  const sharedBannerSrc = readFileSync(resolve('src/components/buddy/SharedListBanner.tsx'), 'utf8');
  assert.match(sharedBannerSrc, /matchShoppingList\(rawText,\s*activeCatalogue,/);
});
