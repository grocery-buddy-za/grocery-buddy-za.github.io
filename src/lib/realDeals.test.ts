import assert from 'node:assert/strict';
import test from 'node:test';
import type {IndexedProduct, ShopKey} from '../types/grocery';
import {historyKey, type HistoryShard} from './priceHistory';
import {rankRealDeals} from './realDeals';

const TODAY = '2026-12-21';

function makeProduct(overrides: Partial<IndexedProduct> & {id: string; name: string; store: ShopKey; price: number}): IndexedProduct {
  return {
    lowerName: overrides.name.toLowerCase(),
    normalizedKey: overrides.name.toLowerCase(),
    cardPrice: overrides.price,
    card: null,
    category: 'groceries',
    aisleKey: 'groceries',
    aisle: 'Groceries',
    size: null,
    combo: {isCombo: false, count: 1},
    multiBuy: null,
    unitPrice: null,
    unitDisplay: '',
    url: 'https://example.com',
    validUntil: '2026-12-31',
    ...overrides,
  } as IndexedProduct;
}

function makeShard(
  store: ShopKey,
  days: string[],
  entries: Array<[string, number[]]>
): HistoryShard {
  const series: Record<string, number[]> = {};
  for (const [name, flat] of entries) {
    series[historyKey(name)] = flat;
  }
  return {v: 1, store, days, series};
}

test('rankRealDeals filters to active lowest/good deals tracked >= 14 days meeting saving threshold', () => {
  const days = ['2026-11-20', '2026-12-10', '2026-12-18'];
  const products = [
    // Valid lowest deal: R100 -> R75 (25% / R25 off, 31 days tracked)
    makeProduct({id: 'ok-lowest', name: 'Olive Oil 1L', store: 'checkers', price: 75}),
    // Too short track record (only 11 days)
    makeProduct({id: 'too-short', name: 'Short Bread 700g', store: 'checkers', price: 15}),
    // Expired deal
    makeProduct({id: 'expired', name: 'Expired Rice 2kg', store: 'checkers', price: 40, validUntil: '2026-12-20'}),
    // Inflated typical vs wasPrice (typical 100 > wasPrice 80 * 1.1 = 88)
    makeProduct({id: 'inflated-was', name: 'WasPrice Coffee 200g', store: 'checkers', price: 75, wasPrice: 80}),
    // Too small saving (< R5 and < 15%): 30 -> 27 (R3 / 10%)
    makeProduct({id: 'tiny-save', name: 'Small Milk 2L', store: 'checkers', price: 27}),
    // Small Rand saving but >= 15%: 20 -> 16.50 (R3.50 / 17.5%) -> MUST PASS
    makeProduct({id: 'pct-pass', name: 'Tinned Beans 410g', store: 'checkers', price: 16.5}),
    // Small % saving but >= R5: 100 -> 90 (R10 / 10%, verdict 'good') -> MUST PASS
    makeProduct({id: 'rand-pass', name: 'Bulk Oats 1kg', store: 'checkers', price: 90}),
    // Discontinuity jump (100 -> 40, ratio 2.5x >= 1.5x) -> verdict 'none'
    makeProduct({id: 'jump', name: 'Pack Jump Soap', store: 'checkers', price: 40}),
  ];

  const shard = makeShard('checkers', days, [
    ['Olive Oil 1L', [0, 100, 1, 75]],
    ['Short Bread 700g', [1, 20, 2, 15]],
    ['Expired Rice 2kg', [0, 55, 1, 40]],
    ['WasPrice Coffee 200g', [0, 100, 1, 75]],
    ['Small Milk 2L', [0, 30, 1, 27]],
    ['Tinned Beans 410g', [0, 20, 1, 16.5]],
    ['Bulk Oats 1kg', [0, 100, 1, 90]],
    ['Pack Jump Soap', [0, 100, 1, 40]],
  ]);

  const ranked = rankRealDeals(products, {checkers: shard}, TODAY);
  assert.deepEqual(
    ranked.map((d) => d.product.id),
    ['ok-lowest', 'pct-pass', 'rand-pass']
  );
  assert.equal(ranked[0].saving, 25);
  assert.equal(ranked[0].score, 25 + 5);
});

test('rankRealDeals caps at 3 per store and 12 total, sorted by score with +5 bonus for lowest', () => {
  const days = ['2026-11-20', '2026-12-01', '2026-12-10', '2026-12-15'];
  const stores: ShopKey[] = ['checkers', 'pnp', 'shoprite', 'spar', 'woolworths'];
  const products: IndexedProduct[] = [];
  const shards: Partial<Record<ShopKey, HistoryShard>> = {};

  for (let sIdx = 0; sIdx < stores.length; sIdx++) {
    const store = stores[sIdx];
    const entries: Array<[string, number[]]> = [];
    // 4 deals per store (cap of 3 per store -> 5*3 = 15 -> total cap 12)
    for (let i = 0; i < 4; i++) {
      const name = `${store} item ${i}`;
      const price = 72 + i + sIdx * 0.2;
      products.push(makeProduct({id: `${store}-${i}`, name, store, price}));
      entries.push([name, [0, 100, 2, price]]);
    }
    shards[store] = makeShard(store, days, entries);
  }

  // Add a 'good' (not lowest) deal with 21% off vs a 'lowest' deal with 18% off (18+5=23 > 21)
  products.push(makeProduct({id: 'good-higher-pct', name: 'Good Item', store: 'makro', price: 79}));
  products.push(makeProduct({id: 'lowest-bonus', name: 'Lowest Bonus', store: 'makro', price: 82}));
  shards.makro = makeShard('makro', days, [
    // dipped to 70 briefly on day 1, back to 100 on day 2, now 79 -> 'good' (21% off, score 21)
    ['Good Item', [0, 100, 1, 70, 2, 100, 3, 79]],
    // steady 100 -> 82 -> 'lowest' (18% off + 5 bonus = score 23)
    ['Lowest Bonus', [0, 100, 3, 82]],
  ]);

  const ranked = rankRealDeals(products, shards, TODAY);
  assert.equal(ranked.length, 12);

  const counts = new Map<ShopKey, number>();
  for (const deal of ranked) {
    counts.set(deal.product.store, (counts.get(deal.product.store) ?? 0) + 1);
  }
  for (const [, count] of counts) {
    assert.ok(count <= 3, `expected <= 3 per store, got ${count}`);
  }

  // Check ordering strictly descending by score
  for (let i = 1; i < ranked.length; i++) {
    assert.ok(ranked[i - 1].score >= ranked[i].score);
  }

  // Verify the +5 bonus actually puts lowest-bonus ahead of good-higher-pct
  const bonusRank = rankRealDeals(
    products.filter((p) => p.store === 'makro'),
    {makro: shards.makro},
    TODAY
  );
  assert.deepEqual(
    bonusRank.map((d) => d.product.id),
    ['lowest-bonus', 'good-higher-pct']
  );
});

test('rankRealDeals falls back to storeValidUntil when product.validUntil is omitted', () => {
  const days = ['2026-11-20', '2026-12-10'];
  const product = makeProduct({
    id: 'store-expiry',
    name: 'Store Dated Pasta 500g',
    store: 'pnp',
    price: 15,
    validUntil: undefined,
  });
  const shard = makeShard('pnp', days, [['Store Dated Pasta 500g', [0, 22, 1, 15]]]);

  assert.equal(
    rankRealDeals([product], {pnp: shard}, TODAY, {storeValidUntil: {pnp: '2026-12-20'}}).length,
    0
  );
  assert.equal(
    rankRealDeals([product], {pnp: shard}, TODAY, {storeValidUntil: {pnp: '2026-12-21'}}).length,
    1
  );
});
