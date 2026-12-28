import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDraftPriceMap,
  computeDraftBasketEstimate,
  draftToSearchString,
  findMatchingDraftItem,
  formatDraftItemDisplay,
  getDraftItemUnitPrice,
  parseEntryToDraftItem,
  parseListTextToDraft,
  type DraftItem,
} from './basketEstimate';
import {indexCatalogue} from './matcher';
import type {RawCataloguePayload} from '../types/grocery';

test('parseListTextToDraft and draftToSearchString round-trip quantities and labels', () => {
  const single = parseEntryToDraftItem('2x Full Cream Milk 2L', 0);
  assert.ok(single);
  assert.equal(single.qty, 2);
  assert.equal(single.label, 'Full Cream Milk 2L');

  const items = parseListTextToDraft('2x milk, bread x 3; eggs');
  assert.equal(items.length, 3);
  assert.equal(draftToSearchString(items), '2x milk, 3x bread, eggs');
});

test('formatDraftItemDisplay splits size cleanly and normalizes SA brand casing', () => {
  const bread = formatDraftItemDisplay('albany white bread 700g');
  assert.equal(bread.title, 'Albany White Bread');
  assert.equal(bread.subLabel, '700g');

  const milk = formatDraftItemDisplay('6x1l milk');
  assert.equal(milk.title, 'Milk');
  assert.equal(milk.subLabel, '6 × 1L');
});

test('buildDraftPriceMap and computeDraftBasketEstimate scale O(N) across quantity changes', () => {
  const {products} = indexCatalogue(
    {
      updated: '2026-12-10',
      shops: {
        checkers: {
          validFrom: '2026-12-01',
          validUntil: '2026-12-20',
          items: [
            {name: 'Clover Fresh Full Cream Milk 2L', price: 31.99},
            {name: 'Albany Superior White Bread 700g', price: 17.99},
          ],
        },
      } as RawCataloguePayload['shops'],
    },
    'network',
    Date.now()
  );

  const draft = [
    {id: 'd1', label: '2l milk', qty: 1},
    {id: 'd2', label: 'white bread', qty: 2},
    {id: 'd3', label: 'xyzzyunmatched', qty: 1},
  ];
  // Never compute From prices or running totals before full catalogue loads
  const unloadedMap = buildDraftPriceMap(draft, products, [], false);
  const unloadedEst = computeDraftBasketEstimate(draft, unloadedMap);
  assert.equal(unloadedMap.size, 0);
  assert.equal(unloadedEst.matchedCount, 0);
  assert.equal(unloadedEst.total, 0);
  assert.equal(getDraftItemUnitPrice('2l milk', unloadedMap), null);

  const priceMap = buildDraftPriceMap(draft, products, [], true);
  const est = computeDraftBasketEstimate(draft, priceMap);

  assert.equal(est.matchedCount, 2);
  assert.equal(est.unmatchedCount, 1);
  assert.equal(est.totalUnits, 4);
  assert.equal(est.total, 67.97);
  assert.equal(getDraftItemUnitPrice(' 2L Milk ', priceMap), 31.99);
  assert.equal(getDraftItemUnitPrice('xyzzyunmatched', priceMap), null);

  // Adjusting qty updates total immediately using existing priceMap
  const updated = computeDraftBasketEstimate(
    [{...draft[0], qty: 3}, draft[1], draft[2]],
    priceMap
  );
  assert.equal(updated.total, 131.95);
  assert.equal(updated.totalUnits, 6);
  assert.equal(updated.unmatchedCount, 1);
});

test('typing "bread, milk, eggs, sugar, rice, cooking oil" into a new list produces 6 distinct items', () => {
  const parsed = parseListTextToDraft('bread, milk, eggs, sugar, rice, cooking oil');
  const list: DraftItem[] = [];
  for (const incoming of parsed) {
    const match = findMatchingDraftItem(list, incoming.label);
    assert.equal(match, null, `Unexpected duplicate match for "${incoming.label}"`);
    list.push(incoming);
  }
  assert.equal(list.length, 6);
  assert.deepEqual(
    list.map((i) => i.label),
    ['bread', 'milk', 'eggs', 'sugar', 'rice', 'cooking oil']
  );
});

test('findMatchingDraftItem flags exact and similar matches while keeping different products separate', () => {
  const base: DraftItem[] = [
    {id: '1', label: 'milk', qty: 1},
    {id: '2', label: 'bread', qty: 1},
    {id: '3', label: 'eggs', qty: 1},
    {id: '4', label: 'maize meal', qty: 1},
    {id: '5', label: 'butter', qty: 1},
    {id: '6', label: 'tomato', qty: 1},
    {id: '7', label: 'potato', qty: 1},
    {id: '8', label: 'olive oil', qty: 1},
    {id: '9', label: 'white bread', qty: 1},
  ];

  // Exact matches (case, size spacing, SA synonym)
  assert.equal(findMatchingDraftItem(base, 'Milk')?.matchType, 'exact');
  assert.equal(findMatchingDraftItem(base, 'mielie meal')?.matchType, 'exact');
  assert.equal(
    findMatchingDraftItem([{id: 'a', label: '2l milk', qty: 1}], '2 l milk')?.matchType,
    'exact'
  );

  // Similar matches that should prompt to update/merge instead of duplicating
  assert.equal(findMatchingDraftItem(base, '2l milk')?.matchType, 'similar');
  assert.equal(findMatchingDraftItem(base, 'Albany white bread')?.matchType, 'similar');
  assert.equal(findMatchingDraftItem(base, 'Albany white bread 700g')?.matchType, 'similar');
  assert.equal(findMatchingDraftItem(base, '18 eggs')?.matchType, 'similar');
  assert.equal(findMatchingDraftItem([{id: 'a', label: '2l milk', qty: 1}], 'milk')?.matchType, 'similar');

  // Distinct products MUST stay separate
  assert.equal(findMatchingDraftItem(base, 'almond milk'), null);
  assert.equal(findMatchingDraftItem(base, 'soy milk'), null);
  assert.equal(findMatchingDraftItem(base, 'condensed milk'), null);
  assert.equal(findMatchingDraftItem(base, 'peanut butter'), null);
  assert.equal(findMatchingDraftItem(base, 'tomato sauce'), null);
  assert.equal(findMatchingDraftItem(base, 'sweet potato'), null);
  assert.equal(findMatchingDraftItem(base, 'garlic bread'), null);
  assert.equal(findMatchingDraftItem(base, 'breadcrumbs'), null);
  assert.equal(findMatchingDraftItem(base, 'sunflower oil'), null);
  assert.equal(findMatchingDraftItem(base, 'cooking oil'), null);
  assert.equal(findMatchingDraftItem([{id: 'a', label: 'white bread', qty: 1}], 'brown bread'), null);
});


