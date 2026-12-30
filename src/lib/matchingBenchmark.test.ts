import assert from 'node:assert/strict';
import test from 'node:test';
import type {IndexedProduct} from '../types/grocery';
import {evaluateBenchmarkMatch, SA_MATCHING_BENCHMARK} from './matchingBenchmark';

function mockProduct(name: string, category: IndexedProduct['category']): IndexedProduct {
  return {
    id: 'mock-1',
    name,
    lowerName: name.toLowerCase(),
    normalizedKey: name.toLowerCase(),
    price: 25,
    cardPrice: 0,
    card: null,
    store: 'checkers',
    category,
    aisleKey: '',
    aisle: '',
    size: null,
    packCount: null,
    searchTokenSet: new Set(),
    combo: {isCombo: false, packQty: 1, saving: 0, unitPrice: 25, bestChoice: 'single', badgeText: '', detailText: ''},
    multiBuy: null,
    unitPrice: null,
    unitDisplay: '',
    url: '',
  };
}

test('SA_MATCHING_BENCHMARK has exactly 100 unique common shopping-list items', () => {
  assert.equal(SA_MATCHING_BENCHMARK.length, 100);
  const ids = new Set(SA_MATCHING_BENCHMARK.map((x) => x.id));
  const queries = new Set(SA_MATCHING_BENCHMARK.map((x) => x.query.toLowerCase().trim()));
  assert.equal(ids.size, 100, 'IDs must be unique');
  assert.equal(queries.size, 100, 'Queries must be unique');
  for (const item of SA_MATCHING_BENCHMARK) {
    assert.ok(item.expectedType.trim().length > 0);
    assert.ok(item.allowedCategories.length > 0);
    assert.ok(item.rejectPatterns.length > 0);
  }
});

test('benchmark rules reject classic wrong-type traps and accept true staples', () => {
  const byQuery = (q: string) => SA_MATCHING_BENCHMARK.find((x) => x.query === q)!;

  // Eggs
  assert.equal(evaluateBenchmarkMatch(byQuery('eggs'), mockProduct('Nulaid Large Eggs 18 Pack', 'dairy')).status, 'correct');
  assert.equal(evaluateBenchmarkMatch(byQuery('eggs'), mockProduct('Egg & Mayo Sandwich', 'deli')).status, 'wrong');
  assert.equal(evaluateBenchmarkMatch(byQuery('eggs'), mockProduct('Egg & Honey Hair Conditioner 400ml', 'personal')).status, 'wrong');
  assert.equal(evaluateBenchmarkMatch(byQuery('eggs'), mockProduct('Beacon Easter Chocolate Eggs 120g', 'snacks')).status, 'wrong');

  // Chicken
  assert.equal(evaluateBenchmarkMatch(byQuery('chicken'), mockProduct('Rainbow Frozen Chicken Braai Pack 2kg', 'frozen')).status, 'correct');
  assert.equal(evaluateBenchmarkMatch(byQuery('chicken'), mockProduct('Whiskas Chicken Cat Food 85g', 'pet')).status, 'wrong');
  assert.equal(evaluateBenchmarkMatch(byQuery('chicken'), mockProduct('Knorr Chicken Stock Cubes 12s', 'pantry')).status, 'wrong');

  // Tea
  assert.equal(evaluateBenchmarkMatch(byQuery('tea'), mockProduct('Five Roses Ceylon Tagless Teabags 102s', 'hot')).status, 'correct');
  assert.equal(evaluateBenchmarkMatch(byQuery('tea'), mockProduct('Tea Tree Face Scrub 150ml', 'personal')).status, 'wrong');

  // Coffee
  assert.equal(evaluateBenchmarkMatch(byQuery('coffee'), mockProduct('Nescafe Ricoffy Instant Coffee 750g', 'hot')).status, 'correct');
  assert.equal(evaluateBenchmarkMatch(byQuery('coffee'), mockProduct('Ceramic Coffee Mug 350ml', 'household')).status, 'wrong');

  // Apples, butter, honey, chutney
  assert.equal(evaluateBenchmarkMatch(byQuery('apples'), mockProduct('Golden Delicious Apples 1.5kg Bag', 'produce')).status, 'correct');
  assert.equal(evaluateBenchmarkMatch(byQuery('apples'), mockProduct('Liqui Fruit Apple Juice 1L', 'drinks')).status, 'wrong');
  assert.equal(evaluateBenchmarkMatch(byQuery('butter'), mockProduct('Clover Salted Butter 500g', 'dairy')).status, 'correct');
  assert.equal(evaluateBenchmarkMatch(byQuery('butter'), mockProduct('Black Cat Smooth Peanut Butter 400g', 'pantry')).status, 'wrong');
  assert.equal(evaluateBenchmarkMatch(byQuery('chutney'), mockProduct("Mrs Ball's Original Chutney 470g", 'pantry')).status, 'correct');
  assert.equal(evaluateBenchmarkMatch(byQuery('chutney'), mockProduct('Simba Mrs Ball’s Chutney Chips 120g', 'snacks')).status, 'wrong');
  assert.equal(evaluateBenchmarkMatch(byQuery('wraps'), mockProduct('Glad Cling Wrap 30m', 'household')).status, 'wrong');
  assert.equal(evaluateBenchmarkMatch(byQuery('salt'), mockProduct('Cerebos Iodated Table Salt 500g', 'pantry')).status, 'correct');
  assert.equal(evaluateBenchmarkMatch(byQuery('salt'), mockProduct('Epsom Bath Salts 1kg', 'personal')).status, 'wrong');
});
