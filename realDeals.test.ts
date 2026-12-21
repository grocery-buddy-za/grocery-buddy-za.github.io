import assert from 'node:assert/strict';
import test from 'node:test';
import {historyKey, type HistoryShard} from './priceHistory';
import {rankRealDeals} from './realDeals';
import type {IndexedProduct} from '../types/grocery';

const prod = (id: string, name: string, store: string, price: number): IndexedProduct =>
  ({id, name, lowerName: name.toLowerCase(), store, price} as unknown as IndexedProduct);

const shardFor = (store: string, series: Record<string, number[]>): HistoryShard => ({
  v: 1,
  store,
  days: ['2026-11-24', '2026-12-05', '2026-12-15'],
  series,
});

test('ranks only genuinely good, tracked specials and caps per store', () => {
  const a = prod('1', 'Great Milk 2L', 'pnp', 28); // usual 40 -> 30% off, lowest
  const b = prod('2', 'Okay Rice 2kg', 'pnp', 36); // usual 40 -> 10% -> good but under thresholds
  const c = prod('3', 'Untracked Item', 'pnp', 5); // no history
  const d = prod('4', 'Pricey Oil 5L', 'checkers', 150); // usual 100, now higher -> not a deal
  const e = prod('5', 'Cheap Flour 1kg', 'checkers', 90); // usual 120 -> 25% off, lowest 90
  const shards = {
    pnp: shardFor('pnp', {
      [historyKey(a.name)]: [0, 40, 2, 28],
      [historyKey(b.name)]: [0, 40, 2, 36],
    }),
    checkers: shardFor('checkers', {
      [historyKey(d.name)]: [0, 100, 2, 150],
      [historyKey(e.name)]: [0, 120, 2, 90],
    }),
  };
  const deals = rankRealDeals([a, b, c, d, e], shards, '2026-12-20');
  assert.deepEqual(deals.map((x) => x.product.id), ['1', '5']);
  assert.equal(deals[0].insight.verdict, 'lowest');
  assert.ok(deals[0].saving > 0);

  const capped = rankRealDeals([a, e], shards, '2026-12-20', {perStoreCap: 1, limit: 5});
  assert.equal(capped.length, 2);
});

test('needs a longer track record than the minimum verdict', () => {
  const a = prod('1', 'Great Milk 2L', 'pnp', 28);
  const shards = {pnp: shardFor('pnp', {[historyKey(a.name)]: [1, 40, 2, 28]})};
  assert.equal(rankRealDeals([a], shards, '2026-12-14').length, 0); // only 9 days tracked
  assert.equal(rankRealDeals([a], shards, '2026-12-14', {minTrackedDays: 7}).length, 1);
});

test('skips ended specials and missing shards', () => {
  const a = prod('1', 'Great Milk 2L', 'pnp', 28);
  const shards = {pnp: shardFor('pnp', {[historyKey(a.name)]: [0, 40, 2, 28]})};
  assert.equal(rankRealDeals([a], shards, '2026-12-20', {isActive: () => false}).length, 0);
  assert.equal(rankRealDeals([a], {}, '2026-12-20').length, 0);
});

test("won't call a deal when our usual price is far above the store's own was-price", () => {
  const a = {...prod('1', 'Great Milk 2L', 'pnp', 28), wasPrice: 30} as IndexedProduct;
  const shards = {pnp: shardFor('pnp', {[historyKey(a.name)]: [0, 40, 2, 28]})};
  assert.equal(rankRealDeals([a], shards, '2026-12-20').length, 0);
  const b = {...a, wasPrice: 40} as IndexedProduct;
  assert.equal(rankRealDeals([b], shards, '2026-12-20').length, 1);
});
