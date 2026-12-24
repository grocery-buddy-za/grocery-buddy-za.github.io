import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildOrderPdfBlob,
  buildOrderPdfSummary,
  buildOrderShareText,
  generateOrderPdfDocument,
  sanitizePdfText,
} from './orderPdf';
import {computeOrderLineSaving} from './matcher';
import type {CustomListItem, IndexedProduct} from '../types/grocery';

function makeProduct(overrides: Partial<IndexedProduct>): IndexedProduct {
  const name = overrides.name || 'Clover Full Cream Milk 2L';
  return {
    id: overrides.id || 'pnp:milk-2l',
    name,
    lowerName: name.toLowerCase(),
    normalizedKey: name.toLowerCase(),
    price: 38.99,
    cardPrice: 34.99,
    card: 'smart_shopper',
    store: 'pnp',
    category: 'dairy',
    aisleKey: 'dairy',
    aisle: 'Dairy & Eggs',
    size: {base: 2000, vol: true},
    combo: {
      isCombo: false,
      packQty: 1,
      unitPrice: 34.99,
      saving: 0,
      bestChoice: 'single',
      badgeText: '',
      detailText: '',
    },
    multiBuy: null,
    unitPrice: {
      unitKind: 'volume',
      unitMetric: '100ml',
      totalQuantity: 2000,
      unitCost: 1.95,
      cardUnitCost: 1.75,
      display: 'R1.75/100ml',
    },
    unitDisplay: 'R1.75/100ml',
    url: 'https://www.pnp.co.za',
    ...overrides,
  };
}

test('sanitizePdfText normalizes unicode punctuation and strips unsupported glyphs', () => {
  assert.equal(
    sanitizePdfText('Milk · 2L — “Fresh” \u00A0 🥛'),
    'Milk - 2L - "Fresh"'
  );
  assert.equal(sanitizePdfText('2 × 500g → R45.00'), '2 x 500g -> R45.00');
});

test('computeOrderLineSaving never invents fake 10% savings on regular-priced items', () => {
  const regularItem = makeProduct({
    id: 'pnp:tea',
    name: 'Five Roses Tagless Teabags 102s',
    price: 49.99,
    cardPrice: 49.99,
    card: null,
  });
  assert.equal(computeOrderLineSaving(regularItem, 1), 0);
  assert.equal(computeOrderLineSaving(regularItem, 3), 0);

  // Loyalty card saving: R38.99 - R34.99 = R4.00 per unit
  const cardItem = makeProduct({
    id: 'pnp:milk',
    price: 38.99,
    cardPrice: 34.99,
    card: 'smart_shopper',
  });
  assert.equal(computeOrderLineSaving(cardItem, 2, ['smart_shopper']), 8);
  assert.equal(computeOrderLineSaving(cardItem, 2, []), 0);

  // Multi-buy without card: 2 for R32 vs 2 * R18.99 = R37.98 -> R5.98 saved
  const multiItem = makeProduct({
    id: 'checkers:bread',
    store: 'checkers',
    price: 18.99,
    cardPrice: 32,
    card: null,
    multiBuy: {qty: 2, bundlePrice: 32, singlePrice: 18.99},
  });
  assert.equal(computeOrderLineSaving(multiItem, 1), 0);
  assert.equal(computeOrderLineSaving(multiItem, 2), 5.98);
});

test('buildOrderPdfSummary groups by store, sorts by aisle, and calculates totals and honest savings', () => {
  const milk = makeProduct({
    id: 'pnp:milk',
    name: 'Clover Full Cream Milk 2L',
    store: 'pnp',
    aisle: 'Dairy & Eggs',
    price: 38.99,
    cardPrice: 34.99,
    card: 'smart_shopper',
  });
  const bread = makeProduct({
    id: 'checkers:bread',
    name: 'Albany Superior White Bread 700g',
    store: 'checkers',
    aisle: 'Bakery',
    price: 18.99,
    cardPrice: 32,
    card: null,
    multiBuy: {qty: 2, bundlePrice: 32, singlePrice: 18.99},
    unitPrice: null,
    unitDisplay: '',
  });
  const tea = makeProduct({
    id: 'pnp:tea',
    name: 'Five Roses Tagless Teabags 102s',
    store: 'pnp',
    aisle: 'Beverages',
    price: 49.99,
    cardPrice: 49.99,
    card: null,
  });

  const byId = new Map<string, IndexedProduct>([
    [milk.id, milk],
    [bread.id, bread],
    [tea.id, tea],
  ]);

  const customItems: CustomListItem[] = [
    {id: 'c1', name: 'Fresh coriander', qty: 2, estimatedPrice: 15, checked: false},
  ];

  const summary = buildOrderPdfSummary({
    order: {
      [milk.id]: 1,
      [bread.id]: 2,
      [tea.id]: 1,
    },
    byId,
    checkedIds: [tea.id],
    customItems,
    budget: 500,
    ownedCards: ['smart_shopper'],
    catalogueUpdated: '2026-12-04',
    sortByAisle: true,
    includeChecked: true,
    now: new Date('2026-12-04T22:30:00Z'), // 00:30 SAST on 2026-12-05
  });

  assert.equal(summary.dateIso, '2026-12-05');
  assert.equal(summary.fileName, 'grocery-buddy-za-order-2026-12-05.pdf');
  assert.equal(summary.stores.length, 2);
  assert.equal(summary.stores[0].store, 'checkers');
  assert.equal(summary.stores[0].subtotal, 32);
  assert.equal(summary.stores[0].savedSubtotal, 5.98);
  assert.equal(summary.stores[1].store, 'pnp');
  // Sorted by aisle: Beverages before Dairy & Eggs
  assert.equal(summary.stores[1].items[0].id, tea.id);
  assert.equal(summary.stores[1].items[0].lineSaved, 0);
  assert.equal(summary.stores[1].items[0].checked, true);
  assert.equal(summary.stores[1].items[1].id, milk.id);
  assert.equal(summary.stores[1].items[1].lineSaved, 4);
  assert.equal(summary.customSubtotal, 30);
  assert.equal(summary.totalItems, 4);
  assert.equal(summary.totalUnits, 6);
  assert.equal(summary.checkedItemsCount, 1);
  assert.equal(summary.totalCost, 146.98);
  assert.equal(summary.estimatedSaved, 9.98);
  assert.equal(summary.remainingBudget, 353.02);
});

test('buildOrderPdfSummary excludes checked items when includeChecked is false', () => {
  const milk = makeProduct({id: 'pnp:milk', price: 30, cardPrice: 30, card: null});
  const bread = makeProduct({
    id: 'checkers:bread',
    name: 'Albany Bread',
    store: 'checkers',
    price: 20,
    cardPrice: 20,
    card: null,
  });
  const byId = new Map<string, IndexedProduct>([
    [milk.id, milk],
    [bread.id, bread],
  ]);
  const customItems: CustomListItem[] = [
    {id: 'c1', name: 'Garlic', qty: 1, estimatedPrice: 12, checked: true},
    {id: 'c2', name: 'Ginger', qty: 1, estimatedPrice: 18, checked: false},
  ];

  const summary = buildOrderPdfSummary({
    order: {[milk.id]: 1, [bread.id]: 1},
    byId,
    checkedIds: [milk.id],
    customItems,
    includeChecked: false,
  });

  assert.equal(summary.stores.length, 1);
  assert.equal(summary.stores[0].store, 'checkers');
  assert.equal(summary.customItems.length, 1);
  assert.equal(summary.customItems[0].name, 'Ginger');
  assert.equal(summary.totalItems, 2);
  assert.equal(summary.totalCost, 38);
});

test('generateOrderPdfDocument creates valid multi-page PDF output for large orders', async () => {
  const byId = new Map<string, IndexedProduct>();
  const order: Record<string, number> = {};
  for (let i = 1; i <= 35; i++) {
    const id = `pnp:item-${i}`;
    byId.set(
      id,
      makeProduct({
        id,
        name: `Sample Pantry Product Number ${i} 500g`,
        aisle: i % 2 === 0 ? 'Pantry' : 'Dairy & Eggs',
        price: 25 + i,
        cardPrice: 22 + i,
      })
    );
    order[id] = 1;
  }

  const summary = buildOrderPdfSummary({order, byId, budget: 2000});
  const doc = generateOrderPdfDocument(summary, {includePrices: true});
  assert.ok(doc.getNumberOfPages() >= 2, 'Expected large order to paginate');

  const blob = buildOrderPdfBlob(summary, {includePrices: false});
  const textHeader = await blob.slice(0, 8).text();
  assert.equal(textHeader.startsWith('%PDF-'), true);
  assert.ok(blob.size > 1500);
});

test('buildOrderShareText formats multi-store order, omits zero savings, and appends store/province disclaimer', () => {
  const milk = makeProduct({
    id: 'pnp:milk',
    name: 'Clover Milk 2L',
    store: 'pnp',
    price: 38.99,
    cardPrice: 34.99,
    card: 'smart_shopper',
  });
  const bread = makeProduct({
    id: 'checkers:bread',
    name: 'Albany Bread 700g',
    store: 'checkers',
    price: 18.99,
    cardPrice: 18.99,
    card: null,
  });
  const byId = new Map<string, IndexedProduct>([
    [milk.id, milk],
    [bread.id, bread],
  ]);

  const shareWithSavings = buildOrderShareText({
    order: {[milk.id]: 1, [bread.id]: 2},
    byId,
    customItems: [{id: 'c1', name: 'Bananas', qty: 1, estimatedPrice: 20, checked: false}],
    ownedCards: ['smart_shopper'],
  });
  assert.match(shareWithSavings, /Checkers:\n- 2x Albany Bread 700g \(R37\.98\)/);
  assert.match(shareWithSavings, /Pick n Pay:\n- 1x Clover Milk 2L \(R34\.99\)/);
  assert.match(shareWithSavings, /Other items:\n- 1x Bananas \(R20\.00\)/);
  assert.match(shareWithSavings, /Estimated total: R92\.97/);
  assert.match(shareWithSavings, /Estimated savings: R4\.00/);
  assert.match(shareWithSavings, /Prices vary by store and province/);

  const noSavingsShare = buildOrderShareText({
    order: {[bread.id]: 1},
    byId,
    customItems: [],
    ownedCards: [],
  });
  assert.equal(/Estimated savings:/i.test(noSavingsShare), false);

  const emptySummary = buildOrderPdfSummary({order: {}, byId});
  assert.equal(emptySummary.totalItems, 0);
  assert.equal(emptySummary.totalCost, 0);
  assert.equal(emptySummary.estimatedSaved, 0);

  const customOnlyShare = buildOrderShareText({
    order: {},
    byId,
    customItems: [{id: 'c2', name: 'Ice Cream 2L', qty: 2, estimatedPrice: 45, checked: false}],
    ownedCards: [],
  });
  assert.match(customOnlyShare, /Other items:\n- 2x Ice Cream 2L \(R90\.00\)/);
  assert.match(customOnlyShare, /Estimated total: R90\.00/);
  assert.match(customOnlyShare, /Prices vary by store and province/);
  assert.equal(/Estimated savings:/i.test(customOnlyShare), false);
});


