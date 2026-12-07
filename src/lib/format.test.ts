import assert from 'node:assert/strict';
import test from 'node:test';
import {
  formatShortDate,
  formatZar,
  formatZarWhole,
  getShopFreshness,
  getShopInfo,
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
  assert.equal(formatZarWhole(1499.6), 'R1 500');
});

test('getShopFreshness returns clear Prices valid until dates for today, tomorrow, future, and ended', () => {
  const missing = getShopFreshness(undefined);
  assert.equal(missing.label, 'Weekly specials');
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
