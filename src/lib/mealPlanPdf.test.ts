import assert from 'node:assert/strict';
import test from 'node:test';
import type {MealPlanResult} from '../types/grocery';
import {buildMealPlanPdfBlob, buildMealPlanPdfSummary} from './mealPlanPdf';

const SAMPLE_PLAN: MealPlanResult = {
  planTitle: 'Budget 2-Day Pantry Saver',
  summary: 'Stretches chicken, rice, and pantry tins across six comforting SA meals.',
  estimatedSavingsNote: 'Reuses 6 pantry staples (~R210 saved vs takeaways).',
  buddyReply: 'Cook the rice batch once on Day 1 for both nights.',
  generatedAt: 1797069600000,
  days: [
    {
      dayLabel: 'Day 1',
      meals: [
        {
          slot: 'Breakfast',
          title: 'Warm Oats & Honey',
          description: 'Quick morning oats cooked with milk.',
          prepMinutes: 8,
          pantryIngredientsUsed: ['Jungle Oats', 'Clover Milk'],
          missingIngredients: [],
          steps: ['Simmer oats and milk for 5 minutes.', 'Serve warm.'],
        },
        {
          slot: 'Dinner',
          title: 'One-Pot Chicken & Rice',
          description: 'Savory tomato rice with spiced chicken.',
          prepMinutes: 30,
          pantryIngredientsUsed: ['Tastic Rice', 'Chicken'],
          missingIngredients: ['Koo Chakalaka 410g'],
          steps: ['Brown chicken in pot.', 'Stir in chakalaka, rice, and water.'],
        },
      ],
    },
  ],
  consolidatedShoppingList: [
    {item: 'Koo Chakalaka 410g', reason: 'Needed for Day 1 dinner'},
  ],
};

test('buildMealPlanPdfSummary normalizes text, counts meals, and creates clean filename', () => {
  const summary = buildMealPlanPdfSummary(SAMPLE_PLAN, {
    now: new Date('2026-12-12T10:00:00Z'),
  });
  assert.equal(summary.title, 'Budget 2-Day Pantry Saver');
  assert.equal(summary.totalDays, 1);
  assert.equal(summary.totalMeals, 2);
  assert.equal(summary.topUpCount, 1);
  assert.match(summary.fileName, /^GroceryBuddy-MealPlan-2026-12-12\.pdf$/);
});

test('buildMealPlanPdfBlob outputs a valid non-empty PDF document', async () => {
  const blob = buildMealPlanPdfBlob(SAMPLE_PLAN, {
    now: new Date('2026-12-12T10:00:00Z'),
  });
  assert.ok(blob.size > 800, `Expected PDF size > 800 bytes, got ${blob.size}`);
  const header = await blob.slice(0, 5).text();
  assert.equal(header, '%PDF-');
});
