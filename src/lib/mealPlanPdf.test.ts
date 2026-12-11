import test from 'node:test';
import assert from 'node:assert/strict';
import {indexCatalogue} from './matcher';
import {
  buildMealPlanPdfSummary,
  generateMealPlanPdfDocument,
} from './mealPlanPdf';
import type {MealPlanResult, RawCataloguePayload} from '../types/grocery';

test('buildMealPlanPdfSummary matches top-up shopping items to live catalogue specials', () => {
  const catalogue = indexCatalogue(
    {
      updated: '2026-12-10',
      shops: {
        checkers: {
          validFrom: '2026-12-01',
          validUntil: '2026-12-20',
          items: [{name: 'Clover Full Cream Milk 2L', price: 32.99}],
        },
        pnp: {
          validFrom: '2026-12-01',
          validUntil: '2026-12-20',
          items: [{name: 'Clover Full Cream Milk 2L', price: 34.99}],
        },
      } as RawCataloguePayload['shops'],
    },
    'network',
    Date.now()
  ).products;

  const plan: MealPlanResult = {
    planTitle: '3-Day Family Budget Plan',
    summary: 'Uses pantry staples with minimal top-ups.',
    estimatedSavingsNote: 'Estimated savings around R60 this week.',
    generatedAt: Date.now(),
    source: 'offline',
    days: [
      {
        dayLabel: 'Day 1',
        meals: [
          {
            slot: 'Breakfast',
            title: 'Oats & Milk',
            prepMinutes: 10,
            description: 'Quick warm breakfast.',
            pantryIngredientsUsed: ['Jungle Oats 1kg'],
            missingIngredients: ['Clover Full Cream Milk 2L'],
            steps: ['Boil milk and oats.', 'Serve warm.'],
          },
          {
            slot: 'Dinner',
            title: 'Chicken & Rice',
            prepMinutes: 25,
            description: 'One-pot family dinner.',
            pantryIngredientsUsed: ['Chicken 1kg', 'Tastic Rice 2kg'],
            missingIngredients: ['Fresh Coriander'],
            steps: ['Sear chicken.', 'Simmer with rice.'],
          },
        ],
      },
    ],
    consolidatedShoppingList: [
      {item: 'Clover Full Cream Milk 2L', reason: 'Used in Day 1 Breakfast'},
      {item: 'Fresh Coriander', reason: 'Garnish for Day 1 Dinner'},
    ],
  };

  const summary = buildMealPlanPdfSummary(plan, {
    catalogue,
    now: new Date('2026-12-10T10:00:00.000Z'),
  });

  assert.equal(summary.totalDays, 1);
  assert.equal(summary.totalMeals, 2);
  assert.equal(summary.shoppingList.length, 2);
  assert.equal(summary.shoppingList[0].matchedStoreLabel, 'Checkers');
  assert.equal(summary.shoppingList[0].matchedPrice, 32.99);
  assert.equal(summary.estimatedTopUpTotal, 32.99);
  assert.equal(summary.fileName, 'grocery-buddy-za-meal-plan-2026-12-10.pdf');

  const doc = generateMealPlanPdfDocument(summary);
  const bytes = doc.output('arraybuffer');
  const header = new TextDecoder().decode(new Uint8Array(bytes).slice(0, 5));
  assert.equal(header, '%PDF-');
  assert.ok(doc.getNumberOfPages() >= 1);
});
