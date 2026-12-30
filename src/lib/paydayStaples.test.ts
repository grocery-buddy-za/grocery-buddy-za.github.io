import assert from 'node:assert/strict';
import test from 'node:test';
import type {CatalogueMeta, IndexedProduct, ShopKey} from '../types/grocery';
import {getJhbTodayIso} from './format';
import {
  PAYDAY_MIN_ITEMS,
  PAYDAY_STAPLES,
  SEASONAL_THEMES,
  buildCardBasket,
  buildPaydayBasket,
  buildPaydayWhatsAppText,
  buildSeasonalBasket,
  getActiveCardTheme,
  getActiveSeasonalTheme,
  getSeasonalThemeById,
  isPaydayWindow,
  matchesSeasonalStaple,
  paydayBasketTotal,
} from './paydayStaples';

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

function makeProduct(
  overrides: Partial<IndexedProduct> & {id: string; name: string; store: ShopKey; price: number}
): IndexedProduct {
  return {
    lowerName: overrides.name.toLowerCase(),
    normalizedKey: overrides.name.toLowerCase(),
    cardPrice: overrides.cardPrice ?? overrides.price,
    card: overrides.card ?? null,
    category: 'pantry',
    aisleKey: 'pantry-staples',
    aisle: 'Food Cupboard',
    size: inferFixtureSize(overrides.name),
    combo: {isCombo: false, count: 1},
    multiBuy: null,
    unitPrice: null,
    unitDisplay: '',
    url: 'https://example.com',
    ...overrides,
  } as IndexedProduct;
}

test('PAYDAY_STAPLES contains all 12 requested staple queries', () => {
  assert.deepEqual(
    PAYDAY_STAPLES.map((s) => s.query),
    [
      'maize meal 5kg',
      'rice 2kg',
      'cake flour 2.5kg',
      'white sugar 2.5kg',
      'sunflower oil 2l',
      'large eggs 18',
      'long life milk 1l',
      'rooibos tea bags 80',
      'baked beans 410g',
      'pilchards 400g',
      'washing powder 2kg',
      'toothpaste 100ml',
    ]
  );
});

test('SEASONAL_THEMES config lists all 5 requested themes with expected items', () => {
  assert.deepEqual(
    SEASONAL_THEMES.map((t) => [t.title, `${t.startMonth}/${t.startDay}-${t.endMonth}/${t.endDay}`, t.items.map((i) => i.query)]),
    [
      ['Back to school', '1/1-1/31', ['bread', 'peanut butter', 'cheese', 'polony', 'juice', 'yoghurt', 'apples']],
      ['Easter', '3/1-4/4', ['fish', 'hot cross buns', 'eggs', 'butter']],
      ['Winter warmers', '6/1-7/31', ['soup', 'samp', 'beans', 'oats', 'tea', 'hot chocolate']],
      ['Heritage Day braai', '9/10-9/24', ['boerewors', 'chicken', 'braai wood', 'charcoal', 'rolls']],
      ['Festive season', '12/1-12/24', ['chicken', 'gammon', 'rice', 'cooldrink', 'custard']],
    ]
  );
});

test('getActiveSeasonalTheme matches exact inclusive boundaries for all 5 themes', () => {
  // Back to school: 1 to 31 January
  assert.equal(getActiveSeasonalTheme('2026-12-31'), null);
  assert.equal(getActiveSeasonalTheme('2026-01-01')?.id, 'back-to-school');
  assert.equal(getActiveSeasonalTheme('2026-01-15')?.id, 'back-to-school');
  assert.equal(getActiveSeasonalTheme('2026-01-31')?.id, 'back-to-school');
  assert.equal(getActiveSeasonalTheme('2026-02-01'), null);

  // Easter: 1 March to 4 April
  assert.equal(getActiveSeasonalTheme('2026-02-28'), null);
  assert.equal(getActiveSeasonalTheme('2024-02-29'), null);
  assert.equal(getActiveSeasonalTheme('2026-03-01')?.id, 'easter');
  assert.equal(getActiveSeasonalTheme('2026-03-14')?.id, 'easter');
  assert.equal(getActiveSeasonalTheme('2026-04-04')?.id, 'easter');
  assert.equal(getActiveSeasonalTheme('2026-04-05'), null);

  // Winter warmers: 1 June to 31 July
  assert.equal(getActiveSeasonalTheme('2026-05-31'), null);
  assert.equal(getActiveSeasonalTheme('2026-06-01')?.id, 'winter-warmers');
  assert.equal(getActiveSeasonalTheme('2026-07-10')?.id, 'winter-warmers');
  assert.equal(getActiveSeasonalTheme('2026-07-31')?.id, 'winter-warmers');
  assert.equal(getActiveSeasonalTheme('2026-08-01'), null);

  // Heritage Day braai: 10 to 24 September
  assert.equal(getActiveSeasonalTheme('2026-09-09'), null);
  assert.equal(getActiveSeasonalTheme('2026-09-10')?.id, 'heritage-day-braai');
  assert.equal(getActiveSeasonalTheme('2026-09-17')?.id, 'heritage-day-braai');
  assert.equal(getActiveSeasonalTheme('2026-09-24')?.id, 'heritage-day-braai');
  assert.equal(getActiveSeasonalTheme('2026-09-25'), null);

  // Festive season: 1 to 24 December
  assert.equal(getActiveSeasonalTheme('2026-11-30'), null);
  assert.equal(getActiveSeasonalTheme('2026-12-01')?.id, 'festive-season');
  assert.equal(getActiveSeasonalTheme('2026-12-12')?.id, 'festive-season');
  assert.equal(getActiveSeasonalTheme('2026-12-24')?.id, 'festive-season');
  assert.equal(getActiveSeasonalTheme('2026-12-25'), null);

  // Invalid date returns null
  assert.equal(getActiveSeasonalTheme('not-a-date'), null);
});

test('getActiveCardTheme shows seasonal themes outside payday and falls back to Payday stock-up', () => {
  // Mid-January is outside default payday (25 -> 23..30), but Back to school still shows
  assert.equal(isPaydayWindow('2026-01-12', 25), false);
  assert.equal(getActiveCardTheme('2026-01-12', 25)?.title, 'Back to school');

  // 25 Dec is outside Festive season (1..24 Dec), so falls back to Payday stock-up
  assert.equal(getActiveCardTheme('2026-12-25', 25)?.title, 'Payday stock-up');
  assert.equal(getActiveCardTheme('2026-12-25', 25)?.seasonal, null);

  // 15 August is outside all seasonal ranges and outside payday -> hidden
  assert.equal(getActiveCardTheme('2026-08-15', 25), null);

  // 25 August is outside seasonal ranges and inside payday -> Payday stock-up
  assert.equal(getActiveCardTheme('2026-08-25', 25)?.title, 'Payday stock-up');

  // Heritage Day braai (10..24 Sep) overrides payday even when payday is set to 15
  assert.equal(getActiveCardTheme('2026-09-15', 15)?.title, 'Heritage Day braai');

  // Minimum card item threshold stays 4
  assert.equal(PAYDAY_MIN_ITEMS, 4);
});

test('seasonal theme selection uses South African time (UTC+2)', () => {
  // 2026-12-31 21:59 UTC is 2026-12-31 23:59 SAST (still Payday, not Back to school)
  const beforeMidnightSast = getJhbTodayIso(Date.UTC(2026, 11, 31, 21, 59));
  assert.equal(beforeMidnightSast, '2026-12-31');
  assert.equal(getActiveSeasonalTheme(beforeMidnightSast), null);

  // 2026-12-31 22:00 UTC is 2027-01-01 00:00 SAST (Back to school!)
  const afterMidnightSast = getJhbTodayIso(Date.UTC(2026, 11, 31, 22, 0));
  assert.equal(afterMidnightSast, '2027-01-01');
  assert.equal(getActiveSeasonalTheme(afterMidnightSast)?.id, 'back-to-school');

  // 2026-04-04 21:59 UTC is still 2026-04-04 SAST (Easter)
  assert.equal(getActiveSeasonalTheme(getJhbTodayIso(Date.UTC(2026, 3, 4, 21, 59)))?.id, 'easter');
  // 2026-04-04 22:00 UTC is 2026-04-05 SAST (Easter ended)
  assert.equal(getActiveSeasonalTheme(getJhbTodayIso(Date.UTC(2026, 3, 4, 22, 0))), null);
});

test('isPaydayWindow handles standard range, month-end clamping, and year rollover', () => {
  // Standard payday 25: [23..30]
  assert.equal(isPaydayWindow('2026-06-22', 25, 2, 5), false);
  assert.equal(isPaydayWindow('2026-06-23', 25, 2, 5), true);
  assert.equal(isPaydayWindow('2026-06-25', 25, 2, 5), true);
  assert.equal(isPaydayWindow('2026-06-30', 25, 2, 5), true);
  assert.equal(isPaydayWindow('2026-07-01', 25, 2, 5), false);

  // Month-end clamping: payday 31 in Feb 2026 (non-leap -> Feb 28)
  assert.equal(isPaydayWindow('2026-02-26', 31, 2, 5), true);
  assert.equal(isPaydayWindow('2026-02-28', 31, 2, 5), true);
  assert.equal(isPaydayWindow('2026-03-05', 31, 2, 5), true);
  assert.equal(isPaydayWindow('2026-03-06', 31, 2, 5), false);

  // Leap year Feb 2024 (clamps to Feb 29)
  assert.equal(isPaydayWindow('2024-02-27', 31, 2, 5), true);
  assert.equal(isPaydayWindow('2024-03-05', 31, 2, 5), true);
  assert.equal(isPaydayWindow('2024-03-06', 31, 2, 5), false);

  // Year rollover: payday 1 checked on Dec 30
  assert.equal(isPaydayWindow('2026-12-29', 1, 2, 5), false);
  assert.equal(isPaydayWindow('2026-12-30', 1, 2, 5), true);
  assert.equal(isPaydayWindow('2027-01-06', 1, 2, 5), true);
  assert.equal(isPaydayWindow('2027-01-07', 1, 2, 5), false);

  // Year rollover: payday 31 checked in early Jan
  assert.equal(isPaydayWindow('2027-01-05', 31, 2, 5), true);
  assert.equal(isPaydayWindow('2027-01-06', 31, 2, 5), false);

  // Invalid date returns false
  assert.equal(isPaydayWindow('not-a-date', 25, 2, 5), false);
});

test('seasonal product matching rejects false positives like apple juice, pet items, and snacks', () => {
  const bts = getSeasonalThemeById('back-to-school')!;
  const apples = bts.items.find((i) => i.query === 'apples')!;
  const cheese = bts.items.find((i) => i.query === 'cheese')!;
  const bread = bts.items.find((i) => i.query === 'bread')!;
  const peanutButter = bts.items.find((i) => i.query === 'peanut butter')!;

  assert.equal(matchesSeasonalStaple({name: 'Golden Delicious Apples 1.5kg', category: 'produce', price: 34.99}, apples), true);
  assert.equal(matchesSeasonalStaple({name: 'Ceres 100% Apple Juice 1L', category: 'drinks', price: 24.99}, apples), false);
  assert.equal(matchesSeasonalStaple({name: 'Fresh Apple Juice 1L', category: 'produce', price: 24.99}, apples), false);
  assert.equal(matchesSeasonalStaple({name: 'Daro Frootz Apple Bird Treats 100g', category: 'produce', price: 19.99}, apples), false);
  assert.equal(matchesSeasonalStaple({name: 'Pineapple 1s', category: 'produce', price: 19.99}, apples), false);

  assert.equal(matchesSeasonalStaple({name: 'Gouda Cheese 400g', category: 'dairy', price: 59.99}, cheese), true);
  assert.equal(matchesSeasonalStaple({name: 'Daro Mouse Cheese Cat Collar', category: 'dairy', price: 159.99}, cheese), false);
  assert.equal(matchesSeasonalStaple({name: 'Truda Cheese & Chives Puffed Corn 20g', category: 'dairy', price: 1.99}, cheese), false);

  assert.equal(matchesSeasonalStaple({name: 'Albany White Bread 700g', category: 'bakery', price: 18.99}, bread), true);
  assert.equal(matchesSeasonalStaple({name: 'MYSPAR Plain Bread Rolls 1s', category: 'bakery', price: 2}, bread), false);
  assert.equal(matchesSeasonalStaple({name: 'Banana Bread Oats 93g', category: 'bakery', price: 42.99}, bread), false);

  assert.equal(matchesSeasonalStaple({name: 'Black Cat Peanut Butter 400g', category: 'pantry', price: 39.99}, peanutButter), true);
  assert.equal(matchesSeasonalStaple({name: 'Montego Peanut Butter Dog Treats 120g', category: 'pantry', price: 99}, peanutButter), false);

  const braai = getSeasonalThemeById('heritage-day-braai')!;
  const charcoal = braai.items.find((i) => i.query === 'charcoal')!;
  const boerewors = braai.items.find((i) => i.query === 'boerewors')!;
  const chicken = braai.items.find((i) => i.query === 'chicken')!;
  const rolls = braai.items.find((i) => i.query === 'rolls')!;

  assert.equal(matchesSeasonalStaple({name: 'Briquettes Charcoal 4kg', category: 'outdoor', price: 49.99}, charcoal), true);
  assert.equal(matchesSeasonalStaple({name: 'Joie Charcoal High Chair', category: 'outdoor', price: 1799}, charcoal), false);
  assert.equal(matchesSeasonalStaple({name: 'Clicks Bone China Mug Charcoal 340ml', category: 'other', price: 32}, charcoal), false);
  assert.equal(matchesSeasonalStaple({name: 'Grabouw Boerewors 500g', category: 'meat', price: 69.99}, boerewors), true);
  assert.equal(matchesSeasonalStaple({name: 'PnP Boerewors Rolls 4s', category: 'meat', price: 29.99}, boerewors), false);
  assert.equal(matchesSeasonalStaple({name: 'Boerewors Relish 400g', category: 'meat', price: 27.99}, boerewors), false);
  assert.equal(matchesSeasonalStaple({name: 'Whole Chicken 1.5kg', category: 'meat', price: 69.99}, chicken), true);
  assert.equal(matchesSeasonalStaple({name: 'Cheetos Chicken Puffcorn 100g', category: 'meat', price: 15.95}, chicken), false);
  assert.equal(matchesSeasonalStaple({name: 'Dinu Household Towel Roll 2-Pack', category: 'bakery', price: 59.99}, rolls), false);

  const easter = getSeasonalThemeById('easter')!;
  const fish = easter.items.find((i) => i.query === 'fish')!;
  const eggs = easter.items.find((i) => i.query === 'eggs')!;
  const butter = easter.items.find((i) => i.query === 'butter')!;
  assert.equal(matchesSeasonalStaple({name: 'Lucky Star Pilchards 400g', category: 'pantry', price: 26.99}, fish), true);
  assert.equal(matchesSeasonalStaple({name: 'Truda Fish-Shaped Pretzels 40g', category: 'pantry', price: 5.99}, fish), false);
  assert.equal(matchesSeasonalStaple({name: 'Shogun Koi Fish Feed 1.5kg', category: 'meat', price: 159}, fish), false);
  assert.equal(matchesSeasonalStaple({name: "Moir's Egg Yellow Food Colouring 40ml", category: 'pantry', price: 14.99}, eggs), false);
  assert.equal(matchesSeasonalStaple({name: 'Hercules Beauty Butter 20ml', category: 'dairy', price: 13.99}, butter), false);
  assert.equal(matchesSeasonalStaple({name: 'Clover Salted Butter 500g', category: 'dairy', price: 69.99}, butter), true);
});

test('buildSeasonalBasket filters expired specials, respects ownedCards, and uses theme title in WhatsApp text', () => {
  const bts = getSeasonalThemeById('back-to-school')!;
  const catalogue: IndexedProduct[] = [
    makeProduct({
      id: 'apple-expired',
      name: 'Golden Delicious Apples 1.5kg',
      store: 'shoprite',
      category: 'produce',
      price: 19.99,
      validUntil: '2026-01-09',
    }),
    makeProduct({
      id: 'apple-live',
      name: 'Top Red Apples 1.5kg',
      store: 'checkers',
      category: 'produce',
      price: 39.99,
      cardPrice: 32.99,
      card: 'xtra',
      validUntil: '2026-01-20',
    }),
    makeProduct({
      id: 'apple-juice',
      name: 'Ceres Apple Juice 1L',
      store: 'pnp',
      category: 'drinks',
      price: 15.99,
    }),
    makeProduct({
      id: 'bread-spar',
      name: 'Albany White Bread 700g',
      store: 'spar',
      category: 'bakery',
      price: 18.5,
    }),
  ];

  const meta: CatalogueMeta = {
    source: 'network',
    lastSyncedAt: Date.UTC(2026, 0, 10),
    updated: '2026-01-10',
    shops: {
      checkers: {validFrom: '2026-01-01', validUntil: '2026-01-31', itemCount: 1},
      shoprite: {validFrom: '2026-01-01', validUntil: '2026-01-31', itemCount: 1},
      pnp: {validFrom: '2026-01-01', validUntil: '2026-01-31', itemCount: 1},
      spar: {validFrom: '2026-01-01', validUntil: '2026-01-31', itemCount: 1},
      woolworths: {validFrom: '2026-01-01', validUntil: '2026-01-31', itemCount: 0},
      makro: {validFrom: '2026-01-01', validUntil: '2026-01-31', itemCount: 0},
      dischem: {validFrom: '2026-01-01', validUntil: '2026-01-31', itemCount: 0},
      clicks: {validFrom: '2026-01-01', validUntil: '2026-01-31', itemCount: 0},
      takealot: {validFrom: '2026-01-01', validUntil: '2026-01-31', itemCount: 0},
    },
  };

  const withCard = buildSeasonalBasket(bts.items, catalogue, ['xtra'], meta, '2026-01-10');
  const appleHit = withCard.find((i) => i.query === 'apples');
  assert.equal(appleHit?.product.id, 'apple-live');
  assert.equal(appleHit?.price, 32.99);

  const theme = getActiveCardTheme('2026-01-10', 25)!;
  const builtViaCard = buildCardBasket(theme, catalogue, [], meta, '2026-01-10');
  assert.equal(builtViaCard.find((i) => i.query === 'apples')?.price, 39.99);
  assert.equal(builtViaCard.find((i) => i.query === 'juice')?.product.id, 'apple-juice');

  const wa = buildPaydayWhatsAppText(withCard, theme.title);
  assert.match(wa, /^Back to school — Grocery Buddy ZA/m);
  assert.match(wa, /Top Red Apples 1\.5kg \(Checkers\) — R32\.99/);
  assert.match(wa, /Albany White Bread 700g \(SPAR\) — R18\.50/);
});

test('buildPaydayBasket uses cheapestProduct with getSingleUnitPrice and respects ownedCards', () => {
  const catalogue: IndexedProduct[] = [
    makeProduct({
      id: 'rice-checkers',
      name: 'Tastic Rice 2kg',
      store: 'checkers',
      price: 49.99,
      cardPrice: 39.99,
      card: 'xtra',
    }),
    makeProduct({
      id: 'rice-shoprite',
      name: 'Tastic Rice 2kg',
      store: 'shoprite',
      price: 44.99,
    }),
    makeProduct({
      id: 'beans-pnp',
      name: 'Koo Baked Beans 410g',
      store: 'pnp',
      price: 16.5,
    }),
  ];

  const withCard = buildPaydayBasket(catalogue, ['xtra']);
  const riceWithCard = withCard.find((i) => i.query === 'rice 2kg');
  assert.equal(riceWithCard?.product.id, 'rice-checkers');
  assert.equal(riceWithCard?.price, 39.99);

  const withoutCard = buildPaydayBasket(catalogue, []);
  const riceWithoutCard = withoutCard.find((i) => i.query === 'rice 2kg');
  assert.equal(riceWithoutCard?.product.id, 'rice-shoprite');
  assert.equal(riceWithoutCard?.price, 44.99);

  // Unmatched staples are skipped
  assert.equal(withoutCard.length, 2);

  // Total rounds cleanly to cents
  assert.equal(paydayBasketTotal(withCard), 56.49);

  // WhatsApp share text includes item names, store labels, prices, and total
  const text = buildPaydayWhatsAppText(withCard);
  assert.match(text, /Payday stock-up/);
  assert.match(text, /Tastic Rice 2kg \(Checkers\)/);
  assert.match(text, /R39\.99/);
  assert.match(text, /Koo Baked Beans 410g \(Pick n Pay\)/);
  assert.match(text, /Total: R56\.49/);
});
