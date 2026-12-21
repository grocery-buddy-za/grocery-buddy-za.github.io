import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildConfirmationProductKey,
  getUtcDateKey,
  summarizePriceConfirmations,
} from './priceConfirmations';

const DAY_MS = 24 * 60 * 60 * 1000;

test('buildConfirmationProductKey produces rule-safe lowercase keys', () => {
  const key = buildConfirmationProductKey('checkers', 'CHK Milk 2L / Special!', 'Milk');
  assert.match(key, /^[a-z0-9_-]{3,120}$/);
  assert.ok(key.startsWith('checkers-'));
});

test('getUtcDateKey returns YYYY-MM-DD in UTC', () => {
  assert.equal(getUtcDateKey(Date.UTC(2026, 11, 21, 23, 55, 0)), '2026-12-21');
});

test('summarizePriceConfirmations requires at least 2 agreeing shoppers', () => {
  const now = Date.UTC(2026, 11, 21, 12, 0, 0);
  const single = summarizePriceConfirmations(
    [
      {
        id: '1',
        store: 'checkers',
        productKey: 'checkers-milk',
        price: 34.99,
        sameAsListed: true,
        timestampMs: now - DAY_MS,
      },
    ],
    34.99,
    now
  );
  assert.equal(single, null);

  const disagree = summarizePriceConfirmations(
    [
      {
        id: '1',
        store: 'checkers',
        productKey: 'checkers-milk',
        price: 34.99,
        sameAsListed: true,
        timestampMs: now - DAY_MS,
      },
      {
        id: '2',
        store: 'checkers',
        productKey: 'checkers-milk',
        price: 42.0,
        sameAsListed: false,
        timestampMs: now,
      },
    ],
    34.99,
    now
  );
  assert.equal(disagree, null);
});

test('summarizePriceConfirmations reports consensus age and whether it matches listed price', () => {
  const now = Date.UTC(2026, 11, 21, 12, 0, 0);
  const summary = summarizePriceConfirmations(
    [
      {
        id: '1',
        store: 'pnp',
        productKey: 'pnp-oil',
        price: 69.99,
        sameAsListed: false,
        timestampMs: now - 4 * DAY_MS,
      },
      {
        id: '2',
        store: 'pnp',
        productKey: 'pnp-oil',
        price: 70.0,
        sameAsListed: false,
        timestampMs: now - 2 * DAY_MS,
      },
    ],
    64.99,
    now
  );
  assert.ok(summary);
  assert.equal(summary.count, 2);
  assert.equal(summary.daysAgo, 2);
  assert.equal(summary.label, 'Confirmed by shoppers 2 days ago');
  assert.equal(summary.matchesListedPrice, false);
});
