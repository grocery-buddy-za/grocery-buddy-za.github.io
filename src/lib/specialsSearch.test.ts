import assert from 'node:assert/strict';
import test from 'node:test';
import {isVatZeroRatedItem} from './saShopper';
import {
  addRecentSearch,
  buildAutocompleteSuggestions,
  buildCompactSearchIndexFromRaw,
  dedupeRecentSearches,
  filterCompactSearchIndex,
  MAX_AUTOCOMPLETE_SUGGESTIONS,
  MAX_RECENT_SEARCHES,
  type CompactSearchRow,
  type RawSearchIndexInput,
  type WorkerSearchFilters,
} from './specialsSearch';

test('dedupeRecentSearches trims, deduplicates case-insensitively, and caps at 6', () => {
  const result = dedupeRecentSearches([
    '  Milk  ',
    'milk',
    'Eggs',
    'Bread',
    'Coffee',
    'Oil',
    'Sugar',
    'Rice',
    'Tea',
  ]);
  assert.equal(result.length, MAX_RECENT_SEARCHES);
  assert.deepEqual(result, ['Milk', 'Eggs', 'Bread', 'Coffee', 'Oil', 'Sugar']);
});

test('addRecentSearch moves existing query to the front without duplicating', () => {
  const next = addRecentSearch('coffee', ['Milk', 'Coffee', 'Bread']);
  assert.deepEqual(next, ['coffee', 'Milk', 'Bread']);
});

test('buildAutocompleteSuggestions returns at most 5 matches from brands and products', () => {
  const rows = [
    {name: 'Clover Full Cream Milk 2L', lowerName: 'clover full cream milk 2l'},
    {name: 'Clover Low Fat Milk 2L', lowerName: 'clover low fat milk 2l'},
    {name: 'Clover Classic Yoghurt 1kg', lowerName: 'clover classic yoghurt 1kg'},
    {name: 'Clover Krush Orange 1.5L', lowerName: 'clover krush orange 1.5l'},
    {name: 'Clover Tropika Peach 2L', lowerName: 'clover tropika peach 2l'},
    {name: 'Clover Butter 500g', lowerName: 'clover butter 500g'},
    {name: 'Clover Feta 400g', lowerName: 'clover feta 400g'},
  ];
  const suggestions = buildAutocompleteSuggestions('clo', rows);
  assert.ok(suggestions.length <= MAX_AUTOCOMPLETE_SUGGESTIONS);
  assert.equal(suggestions[0].kind, 'brand');
  assert.equal(suggestions[0].value, 'Clover');
});

test('filterCompactSearchIndex filters by store, flags, expiry date, and barcode EAN', () => {
  const rows: CompactSearchRow[] = [
    {
      id: 'p1',
      name: 'Clover Milk 2L',
      lowerName: 'clover milk 2l',
      store: 'checkers',
      category: 'dairy',
      aisleKey: 'dairy-milk',
      onSpecial: true,
      vatZero: true,
      isCombo: false,
      validUntil: '2026-12-31',
      eans: ['6001299012345'],
    },
    {
      id: 'p2',
      name: 'Expired Milk 2L',
      lowerName: 'expired milk 2l',
      store: 'checkers',
      category: 'dairy',
      aisleKey: 'dairy-milk',
      onSpecial: true,
      vatZero: true,
      isCombo: false,
      validUntil: '2026-11-01',
    },
    {
      id: 'p3',
      name: 'Shoprite Bread',
      lowerName: 'shoprite bread',
      store: 'shoprite',
      category: 'bakery',
      aisleKey: 'bakery-bread',
      onSpecial: false,
      vatZero: true,
      isCombo: false,
      validUntil: '2026-12-31',
    },
  ];
  const baseFilters: WorkerSearchFilters = {
    selectedShop: 'all',
    selectedCategory: 'all',
    selectedAisle: 'all',
    onSpecialOnly: false,
    vatZeroOnly: false,
    combosOnly: false,
    hideEnded: true,
    todayIso: '2026-12-21',
    shopValidUntil: {},
  };

  assert.deepEqual(filterCompactSearchIndex('milk', rows, baseFilters), ['p1']);
  assert.deepEqual(filterCompactSearchIndex('6001299012345', rows, baseFilters), ['p1']);
  assert.deepEqual(
    filterCompactSearchIndex('', rows, {...baseFilters, selectedShop: 'shoprite'}),
    ['p3']
  );
  assert.deepEqual(
    filterCompactSearchIndex('', rows, {...baseFilters, onSpecialOnly: true}),
    ['p1']
  );
});

test('filterCompactSearchIndex finds products in any aisle when searching inside another aisle', () => {
  const rows: CompactSearchRow[] = [
    {
      id: 'prod-1',
      name: 'Tru-Cape Apples (1kg)',
      lowerName: 'tru-cape apples (1kg)',
      store: 'spar',
      category: 'produce',
      aisleKey: 'produce-fruit',
      onSpecial: true,
      vatZero: true,
      isCombo: false,
      validUntil: '2026-12-31',
    },
    {
      id: 'dev-1',
      name: 'Marlin Orange Quotation folder',
      lowerName: 'marlin orange quotation folder',
      store: 'pnp',
      category: 'devices',
      aisleKey: 'devices-stationery',
      onSpecial: false,
      vatZero: false,
      isCombo: false,
      validUntil: '2026-12-31',
    },
    {
      id: 'dev-2',
      name: 'Elf Bar Mango Power Up In A Snap EW9000 Disposable Pod',
      lowerName: 'elf bar mango power up in a snap ew9000 disposable pod',
      store: 'pnp',
      category: 'devices',
      aisleKey: 'devices-tech',
      onSpecial: false,
      vatZero: false,
      isCombo: false,
      validUntil: '2026-12-31',
    },
  ];
  const produceFilters: WorkerSearchFilters = {
    selectedShop: 'all',
    selectedCategory: 'produce',
    selectedAisle: 'produce-fruit',
    onSpecialOnly: false,
    vatZeroOnly: false,
    combosOnly: false,
    hideEnded: true,
    todayIso: '2026-12-21',
    shopValidUntil: {},
  };

  assert.deepEqual(
    filterCompactSearchIndex('marlin orange quotation folder', rows, produceFilters),
    ['dev-1']
  );
  assert.deepEqual(
    filterCompactSearchIndex('elf bar', rows, produceFilters),
    ['dev-2']
  );
  // Still stays scoped to Fruit & Veg when Fruit & Veg has matches
  assert.deepEqual(
    filterCompactSearchIndex('apples', rows, produceFilters),
    ['prod-1']
  );
});

test('filterCompactSearchIndex always excludes expired shop catalogues even when hideEnded is false', () => {
  const rows: CompactSearchRow[] = [
    {
      id: 'exp-shop-item',
      name: 'Clover Milk 2L',
      lowerName: 'clover milk 2l',
      store: 'checkers',
      category: 'dairy',
      aisleKey: 'dairy-milk',
      onSpecial: true,
      vatZero: true,
      isCombo: false,
      validUntil: '',
    },
    {
      id: 'active-shop-item',
      name: 'Clover Milk 2L',
      lowerName: 'clover milk 2l',
      store: 'pnp',
      category: 'dairy',
      aisleKey: 'dairy-milk',
      onSpecial: true,
      vatZero: true,
      isCombo: false,
      validUntil: '',
    },
  ];
  const filters: WorkerSearchFilters = {
    selectedShop: 'all',
    selectedCategory: 'all',
    selectedAisle: 'all',
    onSpecialOnly: false,
    vatZeroOnly: false,
    combosOnly: false,
    hideEnded: false,
    todayIso: '2026-12-26',
    shopValidUntil: {
      checkers: '2026-12-25',
      pnp: '2027-03-01',
    },
  };
  assert.deepEqual(filterCompactSearchIndex('milk', rows, filters), ['active-shop-item']);
  assert.deepEqual(
    filterCompactSearchIndex('', rows, {...filters, selectedShop: 'checkers'}),
    []
  );
});

test('buildCompactSearchIndexFromRaw computes exact SA VAT zero-rating flags off the main thread', () => {
  const rawItems: RawSearchIndexInput[] = [
    {
      id: 'p1',
      name: 'Albany Superior Brown Bread 700g',
      lowerName: 'albany superior brown bread 700g',
      store: 'checkers',
      category: 'bakery',
      aisleKey: 'bakery-bread',
      onSpecial: true,
      isCombo: false,
      validUntil: '2026-12-30',
    },
    {
      id: 'p2',
      name: 'Cadbury Dairy Milk Chocolate 80g',
      lowerName: 'cadbury dairy milk chocolate 80g',
      store: 'pnp',
      category: 'snacks',
      aisleKey: 'snacks-chocolate-sweets',
      onSpecial: false,
      isCombo: false,
      validUntil: '',
      eans: ['6001234567890'],
    },
  ];
  const built = buildCompactSearchIndexFromRaw(rawItems, isVatZeroRatedItem);
  assert.equal(built.length, 2);
  assert.equal(built[0].vatZero, true);
  assert.equal(built[0].onSpecial, true);
  assert.equal(built[1].vatZero, false);
  assert.deepEqual(built[1].eans, ['6001234567890']);
});
