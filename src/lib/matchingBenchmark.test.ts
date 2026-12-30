import assert from 'node:assert/strict';
import test from 'node:test';
import type {IndexedProduct} from '../types/grocery';
import {matchShoppingList} from './matcher';
import {
  evaluateBenchmarkMatch,
  getBenchmarkAllowedProductTypes,
  SA_MATCHING_BENCHMARK,
} from './matchingBenchmark';
import {classifyProductType} from './productType';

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
    const allowedTypes = getBenchmarkAllowedProductTypes(item);
    assert.ok(allowedTypes.length > 0, `positive product type required for "${item.query}"`);
    assert.equal(allowedTypes.includes('other'), false, `must not allow "other" for "${item.query}"`);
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

test('benchmark and matcher reject reported real-catalogue wrong matches', () => {
  const byQuery = (q: string) => SA_MATCHING_BENCHMARK.find((x) => x.query === q)!;

  // Reported false positives from live catalogue
  const eggsCases: Array<[string, IndexedProduct['category']]> = [
    ['Clicks Vibrating Eggs', 'dairy'],
    ['Kitchen Inspire Egg Yolk Separator', 'dairy'],
    ['Kayleys Super Surprise Egg', 'dairy'],
    ['Boiled Egg Single', 'dairy'],
  ];
  for (const [name, category] of eggsCases) {
    assert.equal(
      evaluateBenchmarkMatch(byQuery('eggs'), mockProduct(name, category)).status,
      'wrong',
      `benchmark must reject "${name}" for "eggs"`
    );
  }

  const sugarCases: Array<[string, IndexedProduct['category']]> = [
    ['Dentalmate Papermints Mini Tins Microbreath Refreshers Sugar', 'pantry'],
    ['Relove By Revolution Colour Play Contour Trio Palette Sugar', 'pantry'],
  ];
  for (const [name, category] of sugarCases) {
    assert.equal(
      evaluateBenchmarkMatch(byQuery('sugar'), mockProduct(name, category)).status,
      'wrong',
      `benchmark must reject "${name}" for "sugar"`
    );
  }

  const chickenCases: Array<[string, IndexedProduct['category']]> = [
    ['Chicken Mini Puffs', 'meat'],
    ['SPAR Mini Puffs, Chicken (800g)', 'meat'],
  ];
  for (const [name, category] of chickenCases) {
    assert.equal(
      evaluateBenchmarkMatch(byQuery('chicken'), mockProduct(name, category)).status,
      'wrong',
      `benchmark must reject "${name}" for "chicken"`
    );
  }

  // Unknown product type must never be judged correct even if category & regex match
  assert.equal(classifyProductType('Mystery Brand Egg Special', 'dairy'), 'other');
  const unknownRes = evaluateBenchmarkMatch(
    byQuery('eggs'),
    mockProduct('Mystery Brand Egg Special', 'dairy')
  );
  assert.equal(unknownRes.status, 'wrong', 'unknown product type must not be judged correct');
  assert.match(unknownRes.reason || '', /unknown product type/i);

  // Matcher itself must never pick any of these (no match > wrong match)
  const trapProducts = [
    ...eggsCases.map(([n, c], i) => ({...mockProduct(n, c), id: `egg-${i}`})),
    ...sugarCases.map(([n, c], i) => ({...mockProduct(n, c), id: `sug-${i}`})),
    ...chickenCases.map(([n, c], i) => ({...mockProduct(n, c), id: `chk-${i}`})),
  ].map((p) => ({
    ...p,
    searchTokenSet: new Set(p.lowerName.split(/[^a-z0-9]+/).filter(Boolean)),
  }));

  const eggRes = matchShoppingList('eggs', trapProducts, []);
  assert.equal(eggRes.needs.length, 0, 'matcher must not pick any egg trap product');

  const sugarRes = matchShoppingList('sugar', trapProducts, []);
  assert.equal(sugarRes.needs.length, 0, 'matcher must not pick any sugar trap product');

  const chickenRes = matchShoppingList('chicken', trapProducts, []);
  assert.equal(chickenRes.needs.length, 0, 'matcher must not pick any chicken trap product');
});
