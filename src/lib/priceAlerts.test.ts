import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ALERT_COOLDOWN_MS,
  evaluatePriceDropAlerts,
  formatPriceAlertNotification,
} from './priceAlertCore';

const SAMPLE_CATALOGUE = [
  {id: 'a1', name: 'Clover Full Cream Milk 2L', store: 'checkers', price: 32.99},
  {id: 'a2', name: 'Clover Full Cream Milk 2L', store: 'shoprite', price: 29.99},
  {id: 'b1', name: 'Albany Brown Bread 700g', store: 'pnp', price: 16.5},
];

test('evaluatePriceDropAlerts fires when target price is hit', () => {
  const alerts = evaluatePriceDropAlerts({
    watchedItems: [{id: 'w1', query: 'clover milk', targetPrice: 30}],
    catalogue: SAMPLE_CATALOGUE,
    nowMs: 1_000_000_000,
  });
  assert.equal(alerts.length, 1);
  assert.equal(alerts[0].product.id, 'a2');
  assert.equal(alerts[0].reason, 'target_price');
});

test('evaluatePriceDropAlerts fires when lowest tracked price is matched without a target', () => {
  const alerts = evaluatePriceDropAlerts({
    watchedItems: [{id: 'w2', query: 'albany brown bread'}],
    catalogue: SAMPLE_CATALOGUE,
    lowestTrackedByKey: {b1: 16.5},
    nowMs: 1_000_000_000,
  });
  assert.equal(alerts.length, 1);
  assert.equal(alerts[0].reason, 'lowest_tracked');
  const payload = formatPriceAlertNotification(alerts[0]);
  assert.ok(payload.title.includes('R16.50'));
  assert.equal(payload.tag, 'gb-watch-w2');
});

test('evaluatePriceDropAlerts enforces 3-day cooldown per watched item', () => {
  const now = Date.now();
  const suppressed = evaluatePriceDropAlerts({
    watchedItems: [{id: 'w1', query: 'clover milk', targetPrice: 35}],
    catalogue: SAMPLE_CATALOGUE,
    lastNotifiedByWatchId: {w1: now - (ALERT_COOLDOWN_MS - 60_000)},
    nowMs: now,
  });
  assert.equal(suppressed.length, 0);

  const allowed = evaluatePriceDropAlerts({
    watchedItems: [{id: 'w1', query: 'clover milk', targetPrice: 35}],
    catalogue: SAMPLE_CATALOGUE,
    lastNotifiedByWatchId: {w1: now - (ALERT_COOLDOWN_MS + 1000)},
    nowMs: now,
  });
  assert.equal(allowed.length, 1);
});
