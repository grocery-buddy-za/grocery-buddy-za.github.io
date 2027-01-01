import assert from 'node:assert/strict';
import test from 'node:test';
import {updateSeenPrices} from './priceDrops';

const at = (price: number, key = 'milk|') => [{id: 'w1', key, price}];

test('reports a drop only when the price fell since the last visit', () => {
  const first = updateSeenPrices({}, at(22), '2027-01-01');
  assert.equal(first.w1.was, undefined);
  const drop = updateSeenPrices(first, at(19), '2027-01-02');
  assert.deepEqual(drop.w1, {key: 'milk|', price: 19, was: 22, since: '2027-01-02'});
  // Still shown on a reload later that week, then retired.
  assert.equal(updateSeenPrices(drop, at(19), '2027-01-08').w1.was, 22);
  assert.equal(updateSeenPrices(drop, at(19), '2027-01-09').w1.was, undefined);
});

test('a rise, a changed watch or a missing special never counts as a drop', () => {
  const seen = updateSeenPrices({}, at(22), '2027-01-01');
  assert.equal(updateSeenPrices(seen, at(25), '2027-01-02').w1.was, undefined);
  assert.equal(updateSeenPrices(seen, at(5, 'oil|'), '2027-01-02').w1.was, undefined);
  const gap = updateSeenPrices(seen, [], '2027-01-02');
  assert.equal(updateSeenPrices(gap, at(20), '2027-01-03').w1.was, 22);
});
