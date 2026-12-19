import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildListPhotoItems,
  isNonGroceryLine,
  normalizeListPhotoLine,
  validateListPhotoResponse,
} from './listPhotoParse';
import type {IndexedProduct} from '../types/grocery';

function makeProduct(id: string, name: string, store: IndexedProduct['store'], price: number): IndexedProduct {
  return {
    id,
    name,
    lowerName: name.toLowerCase(),
    normalizedKey: name.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(),
    store,
    category: 'dairy',
    aisleKey: 'milk',
    aisle: 'Milk',
    size: null,
    price,
    cardPrice: price,
    card: null,
    multiBuy: null,
    unitPrice: null,
    unitDisplay: '',
    url: '',
    combo: {
      isCombo: false,
      packQty: 1,
      unitPrice: price,
      saving: 0,
      bestChoice: 'single',
      badgeText: '',
      detailText: '',
    },
  };
}

const SAMPLE_CATALOGUE: IndexedProduct[] = [
  makeProduct('p1', 'Clover Full Cream Milk 2L', 'checkers', 34.99),
  makeProduct('p2', 'Albany Superior Brown Bread 700g', 'pnp', 18.99),
  makeProduct('p3', 'White Star Super Maize Meal 5kg', 'shoprite', 59.99),
];

test('validateListPhotoResponse accepts valid schema and rejects malformed payloads', () => {
  const ok = validateListPhotoResponse({
    items: [
      {text: '2x 2l milk', qty: 2, unit: '2l'},
      {text: 'bread (brown)'},
      {text: 'eggs', qty: 18},
    ],
  });
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.equal(ok.items.length, 3);
    assert.equal(ok.items[0].text, '2x 2l milk');
    assert.equal(ok.items[0].qty, 2);
  }

  assert.equal(validateListPhotoResponse(null).ok, false);
  assert.equal(validateListPhotoResponse([]).ok, false);
  assert.equal(validateListPhotoResponse({}).ok, false);
  assert.equal(validateListPhotoResponse({items: 'milk'}).ok, false);
  assert.equal(validateListPhotoResponse({items: [{qty: 2}]}).ok, false);
  assert.equal(validateListPhotoResponse({items: [{text: 'milk', qty: -1}]}).ok, false);
  assert.equal(validateListPhotoResponse({items: [{text: 'milk', qty: 'two'}]}).ok, false);
  assert.equal(validateListPhotoResponse({items: [{text: 'milk', unit: 123}]}).ok, false);
  assert.equal(validateListPhotoResponse({items: [{text: 'a'.repeat(200)}]}).ok, false);
});

test('normalizeListPhotoLine handles quantities, parenthetical descriptors, and rejects non-grocery lines', () => {
  assert.equal(normalizeListPhotoLine({text: '2x 2l milk'}), '2x 2l milk');
  assert.equal(normalizeListPhotoLine({text: '2 x 2l milk', qty: 2, unit: '2l'}), '2x 2l milk');
  assert.equal(normalizeListPhotoLine({text: 'milk', qty: 2, unit: '2l'}), '2x 2l milk');
  assert.equal(normalizeListPhotoLine({text: 'bread (brown)'}), 'brown bread');
  assert.equal(normalizeListPhotoLine({text: 'milk (full cream, 2l)'}), 'full cream 2l milk');
  assert.equal(normalizeListPhotoLine({text: 'r5 airtime'}), null);
  assert.equal(normalizeListPhotoLine({text: 'R50 prepaid electricity'}), null);
  assert.equal(normalizeListPhotoLine({text: 'Vodacom data bundle'}), null);
  assert.equal(normalizeListPhotoLine({text: 'Lotto ticket'}), null);
  assert.equal(isNonGroceryLine('r5 airtime'), true);
  assert.equal(isNonGroceryLine('2l milk'), false);
});

test('buildListPhotoItems parses groceries through parseShoppingList and tracks skipped non-grocery lines', () => {
  const result = buildListPhotoItems(
    [
      {text: '2x 2l milk'},
      {text: 'bread (brown)'},
      {text: 'r5 airtime'},
      {text: 'maize meal 5kg'},
    ],
    SAMPLE_CATALOGUE
  );

  assert.deepEqual(result.skipped, ['r5 airtime']);
  assert.equal(result.listItems.length, 3);
  assert.equal(result.listItems[0].quantity, 2);
  assert.equal(result.listItems[0].matchedProduct?.id, 'p1');
  assert.equal(result.listItems[1].matchedProduct?.id, 'p2');
  assert.equal(result.listItems[2].matchedProduct?.id, 'p3');
});
