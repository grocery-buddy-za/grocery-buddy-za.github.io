import assert from 'node:assert/strict';
import test from 'node:test';
import {computeSplitBasketSaving} from './splitBasketSaving';

test('computes split saving when two shops beat the cheapest single shop', () => {
  const result = computeSplitBasketSaving(
    [
      {id: 'milk', pricesByStore: {checkers: 30, shoprite: 35}},
      {id: 'bread', pricesByStore: {checkers: 22, shoprite: 15}},
    ],
    [
      {store: 'checkers', label: 'Checkers', total: 52, matchedCount: 2, totalNeeds: 2},
      {store: 'shoprite', label: 'Shoprite', total: 50, matchedCount: 2, totalNeeds: 2},
    ]
  );

  assert.equal(result.cheapestShop?.store, 'shoprite');
  assert.equal(result.dearestTotal, 52);
  assert.equal(result.savingVsDearest, 2);
  assert.equal(result.hasMissingAnywhere, false);
  assert.equal(result.mixTotal, 45);
  assert.equal(result.splitSaving, 5);
  assert.equal(result.secondStore, 'checkers');
  assert.equal(result.secondStoreLabel, 'Checkers');
});

test('hides split saving when any item has no price at any shop', () => {
  const result = computeSplitBasketSaving(
    [
      {id: 'milk', pricesByStore: {checkers: 30, shoprite: 35}},
      {id: 'bread', pricesByStore: {checkers: 22, shoprite: 15}},
      {id: 'mystery', pricesByStore: {}},
    ],
    [
      {store: 'checkers', label: 'Checkers', total: 52, matchedCount: 2, totalNeeds: 3},
      {store: 'shoprite', label: 'Shoprite', total: 50, matchedCount: 2, totalNeeds: 3},
    ]
  );

  assert.equal(result.hasMissingAnywhere, true);
  assert.equal(result.splitSaving, 0);
  assert.equal(result.secondStore, null);
});

test('handles an item missing in one shop while stocked in another', () => {
  const result = computeSplitBasketSaving(
    [
      {id: 'milk', pricesByStore: {checkers: 30, shoprite: 35}},
      {id: 'specialty', pricesByStore: {checkers: 40}},
    ],
    [
      {store: 'checkers', label: 'Checkers', total: 70, matchedCount: 2, totalNeeds: 2},
      {store: 'shoprite', label: 'Shoprite', total: 35, matchedCount: 1, totalNeeds: 2},
    ]
  );

  assert.equal(result.hasMissingAnywhere, false);
  assert.equal(result.cheapestShop?.store, 'checkers');
  assert.equal(result.mixTotal, 70);
  assert.equal(result.splitSaving, 0);
});

test('handles a tie between two shops cleanly with no split saving', () => {
  const result = computeSplitBasketSaving(
    [
      {id: 'milk', pricesByStore: {checkers: 30, shoprite: 30}},
      {id: 'bread', pricesByStore: {checkers: 20, shoprite: 20}},
    ],
    [
      {store: 'checkers', label: 'Checkers', total: 50, matchedCount: 2, totalNeeds: 2},
      {store: 'shoprite', label: 'Shoprite', total: 50, matchedCount: 2, totalNeeds: 2},
    ]
  );

  assert.equal(result.savingVsDearest, 0);
  assert.equal(result.splitSaving, 0);
  assert.equal(result.mixTotal, 50);
});

test('returns zero split saving when only one shop has prices', () => {
  const result = computeSplitBasketSaving(
    [{id: 'milk', pricesByStore: {checkers: 30}}],
    [{store: 'checkers', label: 'Checkers', total: 30, matchedCount: 1, totalNeeds: 1}]
  );

  assert.equal(result.cheapestShop?.store, 'checkers');
  assert.equal(result.savingVsDearest, 0);
  assert.equal(result.splitSaving, 0);
});
