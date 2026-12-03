import test from 'node:test';
import assert from 'node:assert/strict';
import {parseShoppingList} from './voiceListParser';
import {buildProductTokenSet} from './matcher';
import type {IndexedProduct} from '../types/grocery';

function makeProduct(
  id: string,
  name: string,
  store: IndexedProduct['store'] = 'checkers',
  price = 29.99,
  category: IndexedProduct['category'] = 'pantry'
): IndexedProduct {
  return {
    id,
    name,
    lowerName: name.toLowerCase(),
    normalizedKey: name.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(),
    price,
    cardPrice: price,
    card: null,
    store,
    category,
    aisleKey: `${category}-general`,
    aisle: category,
    size: null,
    combo: {
      isCombo: false,
      packQty: 1,
      unitPrice: price,
      saving: 0,
      bestChoice: 'single',
      badgeText: '',
      detailText: '',
    },
    multiBuy: null,
    unitPrice: null,
    unitDisplay: '',
    searchTokenSet: buildProductTokenSet(name),
    url: 'https://example.com',
  };
}

const SAMPLE_CATALOGUE: IndexedProduct[] = [
  makeProduct('p-milk', 'Clover Full Cream Fresh Milk 2L', 'checkers', 36.99, 'dairy'),
  makeProduct('p-bread', 'Albany Superior White Bread 700g', 'pnp', 18.99, 'bakery'),
  makeProduct('p-eggs', 'Nulaid Large Eggs 6s', 'shoprite', 24.99, 'dairy'),
  makeProduct('p-maize', 'Iwisa No. 1 Super Maize Meal 5kg', 'shoprite', 59.99, 'pantry'),
  makeProduct('p-coke', 'Coca-Cola Original Taste 2L', 'checkers', 26.99, 'drinks'),
  makeProduct('p-pb', 'Black Cat Smooth Peanut Butter 400g', 'pnp', 39.99, 'pantry'),
  makeProduct('p-tp', 'Twinsaver 2 Ply Toilet Paper 18s', 'checkers', 119.99, 'household'),
  makeProduct('p-oil', 'Sunfoil Pure Sunflower Cooking Oil 2L', 'shoprite', 64.99, 'pantry'),
  makeProduct('p-tea', 'Freshpak Pure Rooibos Tea Bags 80s', 'pnp', 42.99, 'hot'),
  makeProduct('p-noodles', 'Maggi 2 Minute Noodles Chicken 5x73g', 'checkers', 32.99, 'pantry'),
  makeProduct('p-rusks', 'Ouma Buttermilk Rusks 500g', 'pnp', 49.99, 'bakery'),
  makeProduct('p-amasi', 'Clover Inkomazi Full Cream Amasi 2L', 'shoprite', 34.99, 'dairy'),
  makeProduct('p-sasko', 'Sasko Sam Brown Bread 700g', 'checkers', 17.99, 'bakery'),
];

test('Test 1: "milk, bread, eggs"', () => {
  const result = parseShoppingList('milk, bread, eggs', SAMPLE_CATALOGUE);
  assert.equal(result.length, 3);
  assert.deepEqual(
    result.map((x) => ({name: x.name, quantity: x.quantity})),
    [
      {name: 'milk', quantity: 1},
      {name: 'bread', quantity: 1},
      {name: 'eggs', quantity: 1},
    ]
  );
  assert.equal(result[0].matchedProduct?.id, 'p-milk');
  assert.ok(['p-bread', 'p-sasko'].includes(result[1].matchedProduct?.id ?? ''));
  assert.equal(result[2].matchedProduct?.id, 'p-eggs');
  assert.ok(result.every((x) => !x.isCustom));
});

test('Test 2: "I want two milks and a loaf of bread"', () => {
  const result = parseShoppingList(
    'I want two milks and a loaf of bread',
    SAMPLE_CATALOGUE
  );
  assert.equal(result.length, 2);
  assert.deepEqual(
    result.map((x) => ({name: x.name, quantity: x.quantity, unit: x.unit})),
    [
      {name: 'milk', quantity: 2, unit: undefined},
      {name: 'loaf of bread', quantity: 1, unit: 'loaf'},
    ]
  );
  assert.ok(['p-bread', 'p-sasko'].includes(result[1].matchedProduct?.id ?? ''));
});

test('Test 3: "uh please add 3 coke, some maize meal, and peanut butter"', () => {
  const result = parseShoppingList(
    'uh please add 3 coke, some maize meal, and peanut butter',
    SAMPLE_CATALOGUE
  );
  assert.equal(result.length, 3);
  assert.deepEqual(
    result.map((x) => ({name: x.name, quantity: x.quantity})),
    [
      {name: 'Coca-Cola', quantity: 3},
      {name: 'maize meal', quantity: 1},
      {name: 'peanut butter', quantity: 1},
    ]
  );
  assert.equal(result[0].matchedProduct?.id, 'p-coke');
  assert.equal(result[1].matchedProduct?.id, 'p-maize');
  assert.equal(result[2].matchedProduct?.id, 'p-pb');
});

test('Test 4: "milk milk bread" merges duplicates', () => {
  const result = parseShoppingList('milk milk bread', SAMPLE_CATALOGUE);
  assert.equal(result.length, 2);
  assert.deepEqual(
    result.map((x) => ({name: x.name, quantity: x.quantity})),
    [
      {name: 'milk', quantity: 2},
      {name: 'bread', quantity: 1},
    ]
  );
});

test('Test 5: "half a dozen eggs, 2 litres milk, maize meal"', () => {
  const result = parseShoppingList(
    'half a dozen eggs, 2 litres milk, maize meal',
    SAMPLE_CATALOGUE
  );
  assert.equal(result.length, 3);
  assert.deepEqual(
    result.map((x) => ({name: x.name, quantity: x.quantity, unit: x.unit})),
    [
      {name: 'eggs', quantity: 6, unit: undefined},
      {name: '2 litres milk', quantity: 1, unit: 'litres'},
      {name: 'maize meal', quantity: 1, unit: undefined},
    ]
  );
  assert.equal(result[1].matchedProduct?.id, 'p-milk');
});

test('Test 6: empty and chatter-only transcripts produce empty list', () => {
  assert.deepEqual(parseShoppingList('', SAMPLE_CATALOGUE), []);
  assert.deepEqual(parseShoppingList('   ', SAMPLE_CATALOGUE), []);
  assert.deepEqual(parseShoppingList('um hello', SAMPLE_CATALOGUE), []);
});

test('Test 7: "milk, xyzzy, bread" keeps unmatched custom item', () => {
  const result = parseShoppingList('milk, xyzzy, bread', SAMPLE_CATALOGUE);
  assert.equal(result.length, 3);
  assert.equal(result[0].name, 'milk');
  assert.equal(result[0].isCustom, false);
  assert.equal(result[1].name, 'xyzzy');
  assert.equal(result[1].quantity, 1);
  assert.equal(result[1].matchedProduct, null);
  assert.equal(result[1].isCustom, true);
  assert.equal(result[2].name, 'bread');
  assert.equal(result[2].isCustom, false);
});

test('Protects multi-word products and embedded numbers like "two minute noodles"', () => {
  const result = parseShoppingList(
    'please add two minute noodles, rooibos tea, cooking oil and toilet paper',
    SAMPLE_CATALOGUE
  );
  assert.equal(result.length, 4);
  assert.deepEqual(
    result.map((x) => ({name: x.name, quantity: x.quantity})),
    [
      {name: 'two minute noodles', quantity: 1},
      {name: 'rooibos tea', quantity: 1},
      {name: 'cooking oil', quantity: 1},
      {name: 'toilet paper', quantity: 1},
    ]
  );
  assert.equal(result[0].matchedProduct?.id, 'p-noodles');
  assert.equal(result[1].matchedProduct?.id, 'p-tea');
  assert.equal(result[2].matchedProduct?.id, 'p-oil');
  assert.equal(result[3].matchedProduct?.id, 'p-tp');
});

test('Supports x2 suffix, dozen, word numbers one..twelve, SA brands & fuzzy correction', () => {
  const result = parseShoppingList(
    'a dozen eggs, milk x2, mielie mele, fizzers, rusks, amasi and sasko',
    SAMPLE_CATALOGUE
  );
  assert.deepEqual(
    result.map((x) => ({name: x.name, quantity: x.quantity})),
    [
      {name: 'eggs', quantity: 12},
      {name: 'milk', quantity: 2},
      {name: 'maize meal', quantity: 1},
      {name: 'fizzy drink', quantity: 1},
      {name: 'rusks', quantity: 1},
      {name: 'amasi', quantity: 1},
      {name: 'sasko', quantity: 1},
    ]
  );
  assert.equal(result[2].matchedProduct?.id, 'p-maize');
  assert.equal(result[3].matchedProduct?.id, 'p-coke');
  assert.equal(result[4].matchedProduct?.id, 'p-rusks');
  assert.equal(result[5].matchedProduct?.id, 'p-amasi');
  assert.equal(result[6].matchedProduct?.id, 'p-sasko');
});

test('Deduplicates "mielie meal, two maize meal" and "2 loaves of bread, bread"', () => {
  const result = parseShoppingList(
    'mielie meal, two maize meal, two loaves of bread',
    SAMPLE_CATALOGUE
  );
  assert.equal(result.length, 2);
  assert.deepEqual(
    result.map((x) => ({name: x.name, quantity: x.quantity, unit: x.unit})),
    [
      {name: 'maize meal', quantity: 3, unit: undefined},
      {name: 'loaf of bread', quantity: 2, unit: 'loaf'},
    ]
  );
});
