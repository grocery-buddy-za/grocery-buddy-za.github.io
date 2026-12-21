import assert from 'node:assert/strict';
import test from 'node:test';
import {
  analysePriceHistory,
  describeVerdict,
  historyKey,
  seriesToPoints,
  type HistoryShard,
} from './priceHistory';

const pts = (...pairs: Array<[string, number]>) => pairs.map(([date, price]) => ({date, price}));

test('historyKey ignores case, punctuation and spacing but separates different products', () => {
  assert.equal(historyKey("Sunfoil Cooking Oil 2L"), historyKey('  sunfoil   COOKING oil, 2l '));
  assert.notEqual(historyKey('Sunfoil Cooking Oil 2L'), historyKey('Sunfoil Cooking Oil 5L'));
  assert.ok(historyKey('Milk').length >= 8);
});

test('seriesToPoints decodes flat [dayIdx, price] pairs and tolerates bad input', () => {
  const shard: HistoryShard = {
    v: 1,
    store: 'pnp',
    days: ['2026-12-01', '2026-12-10'],
    series: {a: [0, 20, 1, 15.5], b: [0], c: [5, 9]},
  };
  assert.deepEqual(seriesToPoints(shard, 'a'), pts(['2026-12-01', 20], ['2026-12-10', 15.5]));
  assert.deepEqual(seriesToPoints(shard, 'b'), []);
  assert.deepEqual(seriesToPoints(shard, 'c'), []); // unknown day index
  assert.deepEqual(seriesToPoints(shard, 'missing'), []);
});

test('says nothing when the record is too short or too thin', () => {
  assert.equal(analysePriceHistory([], 10, '2026-12-19').verdict, 'none');
  assert.equal(analysePriceHistory(pts(['2026-12-18', 10]), 10, '2026-12-19').verdict, 'none');
  // two observations but only 4 days tracked
  assert.equal(
    analysePriceHistory(pts(['2026-12-15', 12], ['2026-12-17', 10]), 10, '2026-12-19').verdict,
    'none'
  );
});

test('flags the lowest tracked price', () => {
  const r = analysePriceHistory(pts(['2026-11-24', 50], ['2026-12-10', 40]), 40, '2026-12-19');
  assert.equal(r.verdict, 'lowest');
  assert.equal(r.lowest, 40);
  assert.equal(r.highest, 50);
  assert.equal(r.trackedDays, 25);
  assert.match(describeVerdict(r) || '', /Lowest price in 25 days/);
});

test('flags a price above its usual level, and uses today when the price changed after the last record', () => {
  const r = analysePriceHistory(pts(['2026-11-24', 20], ['2026-12-05', 20.5]), 28, '2026-12-19');
  assert.equal(r.verdict, 'high');
  assert.equal(r.points[r.points.length - 1].price, 28);
  assert.ok(r.savingVsTypical < -0.1);
});

test('is "good" when clearly below the usual price but not the all-time low', () => {
  const r = analysePriceHistory(
    pts(['2026-11-24', 100], ['2026-12-02', 70], ['2026-12-06', 100], ['2026-12-12', 85]),
    85,
    '2026-12-19'
  );
  assert.equal(r.typical, 100);
  assert.equal(r.verdict, 'good');
  assert.match(describeVerdict(r) || '', /15% below its usual price/);
});

test('stays "usual" for small movements and never claims more than the data supports', () => {
  const r = analysePriceHistory(pts(['2026-11-24', 80], ['2026-12-10', 79.99]), 79.99, '2026-12-19');
  assert.equal(r.verdict, 'usual');
  assert.equal(describeVerdict(r), 'Around its usual price');
  assert.equal(describeVerdict(analysePriceHistory([], 5, '2026-12-19')), null);
});

test('describeVerdict localizes lowest, good, and high verdicts when a language is passed', () => {
  const lowest = analysePriceHistory(pts(['2026-11-24', 50], ['2026-12-10', 40]), 40, '2026-12-19');
  assert.equal(describeVerdict(lowest, 'en'), 'Lowest in 25 days');
  assert.equal(describeVerdict(lowest, 'af'), 'Laagste in 25 dae');
  assert.equal(describeVerdict(lowest, 'zu'), 'Elingaphansi kakhulu ezinsukwini ezi-25');

  const good = analysePriceHistory(
    pts(['2026-11-24', 100], ['2026-12-02', 70], ['2026-12-06', 100], ['2026-12-12', 85]),
    85,
    '2026-12-19'
  );
  assert.equal(describeVerdict(good, 'en'), '15% below usual');
  assert.equal(describeVerdict(good, 'af'), '15% onder gewoonlik');

  const high = analysePriceHistory(pts(['2026-11-24', 20], ['2026-12-05', 20.5]), 28, '2026-12-19');
  assert.match(describeVerdict(high, 'en') || '', /^\d+% above usual$/);
  assert.match(describeVerdict(high, 'af') || '', /^\d+% bo gewoonlik$/);
});
