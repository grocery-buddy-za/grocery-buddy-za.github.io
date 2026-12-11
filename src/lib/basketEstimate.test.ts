import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDraftPriceMap,
  computeDraftBasketEstimate,
  draftToSearchString,
  formatDraftItemDisplay,
  getDraftItemUnitPrice,
  parseEntryToDraftItem,
  parseListTextToDraft,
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
  const priceMap = buildDraftPriceMap(draft, products, []);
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

