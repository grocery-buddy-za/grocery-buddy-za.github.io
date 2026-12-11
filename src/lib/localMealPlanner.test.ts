import test from 'node:test';
import assert from 'node:assert/strict';
import type {PantryItem} from '../types/grocery';
import {
  filterAndCountPantryItems,
  generateLocalMealPlan,
  refineLocalMealPlan,
} from './localMealPlanner';

function makePantry(names: string[]): PantryItem[] {
  return names.map((name, i) => ({
    id: `p-${i}`,
    name,
    quantity: 'On hand',
    storage: 'pantry',
    category: 'pantry',
    addedAt: 1700000000000,
  }));
}

test('generateLocalMealPlan recognizes generic pantry staples without duplicating branded top-ups', () => {
  const pantryItems = makePantry([
    'Baked Beans',
    'Brown Bread',
    'Full Cream Milk',
    'Eggs',
    'Maize Meal',
    'White Rice',
    'Onions',
    'Tomatoes',
  ]);

  const plan = generateLocalMealPlan({
    pantryItems,
    days: 2,
    servings: 2,
    dietaryFocus: 'Family & Budget-friendly',
  });

  const topUpText = plan.consolidatedShoppingList
    .map((x) => x.item.toLowerCase())
    .join(' | ');

  assert.equal(
    /beans|bread|milk|egg|maize|rice/i.test(topUpText),
    false,
    `Expected no redundant staple top-ups when staples are already in pantry, got: ${topUpText}`
  );
  assert.equal(plan.days.length, 2);
});

test('generateLocalMealPlan checks ingredient stems when pantry lacks brand prefix like Full, Tastic, or Koo', () => {
  const pantryItems = makePantry(['Milk', 'Rice', 'Baked Beans']);
  const plan = generateLocalMealPlan({
    pantryItems,
    days: 1,
    servings: 2,
    dietaryFocus: 'Family & Budget-friendly',
  });

  const topUps = plan.consolidatedShoppingList.map((x) => x.item.toLowerCase());
  assert.equal(
    topUps.some((x) => x.includes('milk') || x.includes('rice') || x.includes('beans')),
    false,
    `Expected Milk/Rice/Baked Beans not to be re-requested as branded top-ups, got: ${topUps.join(', ')}`
  );
});

test('refineLocalMealPlan honours vegetarian and load-shedding instructions', () => {
  const pantryItems = makePantry(['Eggs', 'Bread', 'Cheese', 'Tomatoes', 'Baked Beans']);
  const basePlan = generateLocalMealPlan({
    pantryItems,
    days: 3,
    servings: 4,
    dietaryFocus: 'Family & Budget-friendly',
  });

  const vegPlan = refineLocalMealPlan({
    currentPlan: basePlan,
    pantryItems,
    instruction: 'Make it vegetarian and load-shedding no oven friendly',
  });

  assert.equal(vegPlan.days.length, 3);
  const allTitles = vegPlan.days
    .flatMap((d) => d.meals.map((m) => m.title.toLowerCase()))
    .join(' ');
  assert.equal(/chicken|beef|mince|pilchard/.test(allTitles), false);
});

test('filterAndCountPantryItems computes storage counts and filters safely', () => {
  const items: PantryItem[] = [
    {id: '1', name: 'Clover Milk 2L', quantity: '1', storage: 'fridge', category: 'dairy', addedAt: 1},
    {id: '2', name: 'Chicken Breast 1kg', quantity: '1', storage: 'freezer', category: 'meat', addedAt: 2},
    {id: '3', name: 'Albany Bread 700g', quantity: '1', storage: 'pantry', category: 'bakery', addedAt: 3},
  ];
  const allMilk = filterAndCountPantryItems(items, 'all', 'milk');
  assert.deepEqual(allMilk.counts, {all: 3, pantry: 1, fridge: 1, freezer: 1});
  assert.equal(allMilk.filtered.length, 1);
  assert.equal(allMilk.filtered[0].id, '1');

  const freezerOnly = filterAndCountPantryItems(items, 'freezer', '');
  assert.equal(freezerOnly.filtered.length, 1);
  assert.equal(freezerOnly.filtered[0].id, '2');
});

