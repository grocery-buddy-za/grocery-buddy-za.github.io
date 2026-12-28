import assert from 'node:assert/strict';
import test from 'node:test';
import {
  EXPIRED_SHOP_NOTICE,
  formatShortDate,
  formatZar,
  formatZarWhole,
  getJhbMonthKey,
  getShopFreshness,
  getShopInfo,
  getShopUpdateAge,
  isShopCatalogueExpired,
} from './format';

function jhbIsoOffsetDays(offsetDays: number): string {
  const d = new Date(Date.now() + offsetDays * 86_400_000);
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Johannesburg',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d);
}

test('formatZar and formatZarWhole format South African Rands cleanly', () => {
  assert.equal(formatZar(0), 'R0.00');
  assert.equal(formatZar(49.9), 'R49.90');
  assert.equal(formatZar(1250.5), 'R1 250.50');
  assert.equal(formatZar(-35.25), '-R35.25');
  assert.equal(formatZar(Number.NaN), 'R0.00');
  assert.equal(formatZar(Number.POSITIVE_INFINITY), 'R0.00');
  assert.equal(formatZarWhole(1499.6), 'R1 500');
  assert.equal(formatShortDate(''), '');
  assert.equal(formatShortDate('2026-12-15'), '15 Dec');
  assert.equal(getJhbMonthKey(Date.UTC(2026, 10, 30, 22, 30)), '2026-12');
});

test('getShopFreshness returns clear Prices valid until dates for today, tomorrow, future, and ended', () => {
  const missing = getShopFreshness(undefined);
  assert.equal(missing.label, 'Current specials');
  assert.equal(missing.ended, false);

  const todayIso = jhbIsoOffsetDays(0);
  const todayFresh = getShopFreshness({
    validFrom: todayIso,
    validUntil: todayIso,
    itemCount: 10,
  });
  assert.equal(todayFresh.ended, false);
  assert.equal(todayFresh.expiringSoon, true);
  assert.match(todayFresh.label, /^Prices valid until today \(/);

  const tomorrowIso = jhbIsoOffsetDays(1);
  const tomorrowFresh = getShopFreshness({
    validFrom: todayIso,
    validUntil: tomorrowIso,
    itemCount: 10,
  });
  assert.equal(tomorrowFresh.ended, false);
  assert.equal(tomorrowFresh.expiringSoon, true);
  assert.match(tomorrowFresh.label, /^Prices valid until tomorrow \(/);

  const futureIso = jhbIsoOffsetDays(5);
  const futureFresh = getShopFreshness({
    validFrom: todayIso,
    validUntil: futureIso,
    itemCount: 10,
  });
  assert.equal(futureFresh.ended, false);
  assert.equal(futureFresh.expiringSoon, false);
  assert.equal(
    futureFresh.label,
    `Prices valid until ${formatShortDate(futureIso)}`
  );

  const endedIso = jhbIsoOffsetDays(-2);
  const endedFresh = getShopFreshness({
    validFrom: endedIso,
    validUntil: endedIso,
    itemCount: 10,
  });
  assert.equal(endedFresh.ended, true);
  assert.match(endedFresh.label, /^Prices ended /);
});

test('getShopInfo resolves major SA retailers cleanly', () => {
  assert.equal(getShopInfo('checkers').label, 'Checkers');
  assert.equal(getShopInfo('pnp').label, 'Pick n Pay');
  assert.equal(getShopInfo('shoprite').label, 'Shoprite');
});

test('getShopFreshness prefers valid per-item validUntil over shopMeta validUntil', () => {
  const endedShop = {
    validFrom: '2026-11-23',
    validUntil: '2026-12-06',
    itemCount: 50,
  };
  const extendedItem = getShopFreshness(
    endedShop,
    {validUntil: '2026-12-27'},
    '2026-12-07'
  );
  assert.equal(extendedItem.ended, false);
  assert.equal(extendedItem.validUntil, '2026-12-27');
  assert.equal(extendedItem.daysLeft, 20);

  const fallbackItem = getShopFreshness(
    endedShop,
    {validUntil: 'not-a-date'},
    '2026-12-07'
  );
  assert.equal(fallbackItem.ended, true);
  assert.equal(fallbackItem.validUntil, '2026-12-06');
});

test('getShopUpdateAge flags data older than 7 days as stale and treats 7 days as fresh', () => {
  const missing = getShopUpdateAge(undefined, '2026-12-08');
  assert.equal(missing.isStale, false);
  assert.equal(missing.daysAgo, null);
  assert.equal(missing.shortLabel, '');

  const today = getShopUpdateAge(
    {validFrom: '2026-12-08', validUntil: '2026-12-20', itemCount: 100},
    '2026-12-08'
  );
  assert.equal(today.daysAgo, 0);
  assert.equal(today.isStale, false);
  assert.equal(today.shortLabel, 'Updated today');
  assert.equal(today.compactCardLabel, 'Upd today');

  const sevenDays = getShopUpdateAge(
    {validFrom: '2026-12-01', validUntil: '2026-12-14', itemCount: 100},
    '2026-12-08'
  );
  assert.equal(sevenDays.daysAgo, 7);
  assert.equal(sevenDays.isStale, false);

  const eightDays = getShopUpdateAge(
    {validFrom: '2026-11-30', validUntil: '2026-12-06', itemCount: 100},
    '2026-12-08'
  );
  assert.equal(eightDays.daysAgo, 8);
  assert.equal(eightDays.isStale, true);
  assert.match(eightDays.compactCardLabel, /\(8d ago\)$/);

  const fifteenDays = getShopUpdateAge(
    {validFrom: '2026-11-23', validUntil: '2026-12-06', itemCount: 100},
    '2026-12-08'
  );
  assert.equal(fifteenDays.daysAgo, 15);
  assert.equal(fifteenDays.isStale, true);

  const overrideLastUpdated = getShopUpdateAge(
    {
      validFrom: '2026-11-23',
      validUntil: '2026-12-20',
      lastUpdated: '2026-12-07',
      itemCount: 100,
    },
    '2026-12-08'
  );
  assert.equal(overrideLastUpdated.daysAgo, 1);
  assert.equal(overrideLastUpdated.isStale, false);
  assert.equal(overrideLastUpdated.shortLabel, 'Updated yesterday');
});

test('isItemPromoUnavailable hides expired and not-yet-started items accurately', async () => {
  const {isItemPromoUnavailable} = await import('./format');
  const shop = {validFrom: '2026-12-01', validUntil: '2026-12-20', itemCount: 25};

  assert.deepEqual(
    isItemPromoUnavailable(shop, {validUntil: '2026-12-10'}, '2026-12-13'),
    {hidden: true, reason: 'expired'}
  );
  assert.deepEqual(
    isItemPromoUnavailable(
      shop,
      {validFrom: '2026-12-16', validUntil: '2026-12-27'},
      '2026-12-13'
    ),
    {hidden: true, reason: 'upcoming'}
  );
  assert.deepEqual(
    isItemPromoUnavailable(
      shop,
      {validFrom: '2026-12-08', validUntil: '2026-12-20'},
      '2026-12-13'
    ),
    {hidden: false, reason: null}
  );
});

test('formatShortDate caches repeated inputs and handles empty or invalid dates', () => {
  assert.equal(formatShortDate(''), '');
  assert.equal(formatShortDate(undefined), '');
  assert.equal(formatShortDate('not-a-date'), 'not-a-date');
  assert.equal(formatShortDate('not-a-date'), 'not-a-date');
  assert.equal(formatShortDate('2026-12-15'), '15 Dec');
  assert.equal(formatShortDate('2026-12-15'), '15 Dec');

  // Exercise cache clearing past 500 entries while keeping output identical
  const baseMs = Date.UTC(2025, 0, 1);
  for (let i = 0; i <= 510; i++) {
    const iso = new Date(baseMs + i * 86_400_000).toISOString().slice(0, 10);
    formatShortDate(iso);
  }
  assert.equal(formatShortDate('2026-12-15'), '15 Dec');
});

test('isShopCatalogueExpired detects strictly past shop validUntil dates and exposes EXPIRED_SHOP_NOTICE', () => {
  assert.equal(EXPIRED_SHOP_NOTICE, 'New specials coming');
  assert.equal(isShopCatalogueExpired(undefined, '2026-12-26'), false);
  assert.equal(
    isShopCatalogueExpired({validFrom: '2026-12-10', validUntil: '2026-12-25', itemCount: 10}, '2026-12-26'),
    true
  );
  assert.equal(
    isShopCatalogueExpired({validFrom: '2026-12-10', validUntil: '2026-12-26', itemCount: 10}, '2026-12-26'),
    false
  );
  assert.equal(
    isShopCatalogueExpired({validFrom: '2026-12-10', validUntil: '2027-03-01', itemCount: 10}, '2026-12-26'),
    false
  );
});


