import assert from 'node:assert/strict';
import test from 'node:test';
import {validateContentCaptionsBasket} from './contentCaptionsValidation';

test('validateContentCaptionsBasket accepts 1-5 items and recomputes total and totalSavings safely', () => {
  const result = validateContentCaptionsBasket({
    basket: [
      {
        productName: 'Albany White Bread',
        sizeLabel: '700g',
        lowestPrice: 18.99,
        cheapestStoreLabel: 'Checkers',
        savings: 4.5,
        category: 'bakery',
      },
      {
        productName: 'Clover Full Cream Milk',
        sizeLabel: '2L',
        lowestPrice: 32.5,
        cheapestStoreLabel: 'Pick n Pay',
        savings: -10,
        category: 'dairy',
      },
    ],
    total: 9999,
    totalSavings: 5000,
    personality: 'The Breakfast Club\nInjected',
    validUntilLabel: 'Valid until 28 Dec',
  });

  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.value.items.length, 2);
  assert.equal(result.value.total, 51.49);
  assert.equal(result.value.totalSavings, 4.5);
  assert.equal(result.value.personality, 'The Breakfast Club Injected');
  assert.equal(result.value.validUntilLabel, 'Valid until 28 Dec');
  assert.equal(result.value.hasAlcohol, false);
  assert.equal(result.value.hasBraai, false);
});

test('validateContentCaptionsBasket rejects missing/non-array/invalid payloads', () => {
  assert.equal(validateContentCaptionsBasket(null).ok, false);
  assert.equal(validateContentCaptionsBasket({}).ok, false);
  assert.equal(validateContentCaptionsBasket({basket: []}).ok, false);
  assert.equal(
    validateContentCaptionsBasket({
      basket: [
        {productName: 'Free item', cheapestStoreLabel: 'Checkers', lowestPrice: 0},
        {productName: '', cheapestStoreLabel: 'Checkers', lowestPrice: 20},
        {productName: 'No shop', cheapestStoreLabel: '   ', lowestPrice: 20},
        {productName: 'Bad price', cheapestStoreLabel: 'Makro', lowestPrice: -5},
      ],
    }).ok,
    false
  );
});

test('validateContentCaptionsBasket caps basket at 5 items and flags alcohol & braai', () => {
  const many = Array.from({length: 7}, (_, idx) => ({
    productName: `Item ${idx + 1}`,
    sizeLabel: '1kg',
    lowestPrice: 20,
    cheapestStoreLabel: 'Shoprite',
    savings: 2,
    category: idx === 0 ? 'meat' : idx === 1 ? 'liquor' : 'pantry',
  }));
  const result = validateContentCaptionsBasket({basket: many});
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.value.items.length, 5);
  assert.equal(result.value.total, 100);
  assert.equal(result.value.totalSavings, 10);
  assert.equal(result.value.hasBraai, true);
  assert.equal(result.value.hasAlcohol, true);
  assert.equal(result.value.personality, 'The All-Rounder');
});
