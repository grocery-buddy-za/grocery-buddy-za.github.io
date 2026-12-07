import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildCompactRefinePlan,
  createTtlCache,
  selectRelevantFoodSpecials,
} from './aiHelpers';
import {indexCatalogue} from './matcher';
import type {RawCataloguePayload} from '../types/grocery';

function makeProducts(shops: Partial<RawCataloguePayload['shops']>) {
  return indexCatalogue(
    {updated: '2026-12-07', shops: shops as RawCataloguePayload['shops']},
    'network',
    Date.now()
  );
}

test('selectRelevantFoodSpecials excludes non-food items, prefers active & pantry-relevant deals', () => {
  const {products, meta} = makeProducts({
    checkers: {
      validFrom: '2026-12-01',
      validUntil: '2027-01-15',
      items: [
        {name: 'Pedigree Dog Food 8kg', price: 299},
        {name: 'Colgate Toothpaste 100ml', price: 24.99},
        {name: 'Defy Electric Kettle 1.7L', price: 349},
        {name: 'Koo Tomato Paste 100g', price: 12.99, card: 'xtra', cardPrice: 9.99},
        {name: 'Rainbow Chicken Thighs 1kg', price: 69.99},
      ],
    },
    pnp: {
      validFrom: '2026-12-01',
      validUntil: '2027-01-15',
      items: [
        {name: 'Fresh Red Onions 1kg', price: 19.99},
        {name: 'Spekko Parboiled Rice 2kg', price: 39.99},
        {name: 'Clover Full Cream Milk 2L', price: 34.99},
        {name: 'Albany Superior White Bread 700g', price: 18.99},
        {name: 'Cheddar Cheese 400g', price: 59.99},
      ],
    },
    shoprite: {
      validFrom: '2026-11-23',
      validUntil: '2026-12-06', // ended
      items: [{name: 'Expired Chicken Drumsticks 1kg', price: 49.99}],
    },
  });

  const sample = selectRelevantFoodSpecials(
    products,
    [{name: 'Chicken breast'}, {name: 'Tomatoes'}],
    6,
    meta.shops,
    '2026-12-07'
  );

  assert.equal(sample.length, 6);
  const joined = sample.join('\n').toLowerCase();
  assert.ok(!joined.includes('dog food'));
  assert.ok(!joined.includes('toothpaste'));
  assert.ok(!joined.includes('kettle'));
  assert.ok(!joined.includes('expired chicken'));
  // Uses effective card price R9.99 for Koo Tomato Paste
  assert.ok(sample.some((line) => line.includes('Koo Tomato Paste') && line.includes('R9.99')));
  // Pantry-relevant chicken is included
  assert.ok(sample.some((line) => line.includes('Rainbow Chicken Thighs')));
});

test('buildCompactRefinePlan strips verbose steps/descriptions while keeping meal structure', () => {
  const verbose = {
    planTitle: '3-Day Family Plan',
    summary: 'Very long summary text...',
    estimatedSavingsNote: 'Saves lots...',
    buddyReply: 'Enjoy!',
    generatedAt: 1700000000000,
    days: [
      {
        dayLabel: 'Day 1 · Monday',
        meals: [
          {
            slot: 'Dinner',
            title: 'Pap & Chakalaka Boerewors',
            prepMinutes: 35,
            description: 'A really long appetizing description...',
            pantryIngredientsUsed: ['maize meal', 'onions'],
            missingIngredients: ['boerewors'],
            steps: [
              'Step 1 very long cooking instruction...',
              'Step 2 very long cooking instruction...',
              'Step 3 very long cooking instruction...',
            ],
          },
        ],
      },
    ],
    consolidatedShoppingList: [
      {item: 'boerewors', reason: 'Day 1 Dinner'},
      {item: 'garlic', reason: 'Day 2 Lunch'},
    ],
  };

  const compact = buildCompactRefinePlan(verbose);
  assert.equal(compact.planTitle, '3-Day Family Plan');
  assert.equal(compact.days.length, 1);
  assert.deepEqual(compact.days[0].meals[0], {
    slot: 'Dinner',
    title: 'Pap & Chakalaka Boerewors',
    pantryUsed: ['maize meal', 'onions'],
    missing: ['boerewors'],
  });
  assert.deepEqual(compact.shoppingList, ['boerewors', 'garlic']);
  assert.ok(JSON.stringify(compact).length < JSON.stringify(verbose).length * 0.5);
});

test('createTtlCache handles hits, TTL expiration, and LRU max-entry eviction', () => {
  const cache = createTtlCache<string>({ttlMs: 1000, maxEntries: 2});
  cache.set('a', 'one', 100);
  cache.set('b', 'two', 100);
  assert.equal(cache.get('a', 500), 'one'); // refreshes 'a', so 'b' is oldest
  cache.set('c', 'three', 500);
  assert.equal(cache.size, 2);
  assert.equal(cache.get('b', 500), undefined);
  assert.equal(cache.get('a', 500), 'one');
  assert.equal(cache.get('c', 500), 'three');
  // Expired after TTL
  assert.equal(cache.get('a', 1100), undefined);
  assert.equal(cache.get('c', 1499), 'three');
  assert.equal(cache.get('c', 1500), undefined);
});
