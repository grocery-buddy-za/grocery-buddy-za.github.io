import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {describe, it} from 'node:test';
import {
  canShowExpiredShopNotice,
  getShopCatalogueStatus,
  mergeShopCatalogueProducts,
  resolveSpecialsDisplayState,
} from './specialsLoading';
import type {CatalogueSplitIndexPayload, IndexedProduct, ShopKey} from '../types/grocery';

const SHOP_KEYS: ShopKey[] = [
  'checkers',
  'pnp',
  'shoprite',
  'spar',
  'woolworths',
  'makro',
  'dischem',
  'clicks',
];

function makeProduct(overrides: Partial<IndexedProduct> & {id: string; store: ShopKey; name: string}): IndexedProduct {
  return {
    price: 25,
    cardPrice: 25,
    lowerName: overrides.name.toLowerCase(),
    normalizedKey: overrides.name.toLowerCase(),
    card: null,
    category: 'pantry',
    aisleKey: 'pantry',
    aisle: 'Pantry',
    size: null,
    combo: {
      isCombo: false,
      packQty: 1,
      unitPrice: 25,
      saving: 0,
      bestChoice: 'single',
      badgeText: '',
      detailText: '',
    },
    multiBuy: null,
    unitPrice: null,
    unitDisplay: '',
    url: '',
    ...overrides,
  };
}

describe('specials loading, shop metadata status, and retry state', () => {
  it('derives shop status strictly from validUntil and itemCount', () => {
    const active = getShopCatalogueStatus(
      {validFrom: '2026-12-20', validUntil: '2026-12-30', itemCount: 420},
      '2026-12-29'
    );
    assert.equal(active.status, 'active');
    assert.equal(active.ended, false);
    assert.equal(active.hasNoCurrent, false);
    assert.equal(active.itemCount, 420);

    const ended = getShopCatalogueStatus(
      {validFrom: '2026-12-10', validUntil: '2026-12-28', itemCount: 420},
      '2026-12-29'
    );
    assert.equal(ended.status, 'ended');
    assert.equal(ended.ended, true);
    assert.equal(ended.hasNoCurrent, true);
    assert.equal(ended.itemCount, 420);

    const empty = getShopCatalogueStatus(
      {validFrom: '2026-12-20', validUntil: '2026-12-30', itemCount: 0},
      '2026-12-29'
    );
    assert.equal(empty.status, 'empty');
    assert.equal(empty.hasNoCurrent, true);

    const unknown = getShopCatalogueStatus(undefined, '2026-12-29');
    assert.equal(unknown.status, 'unknown');
    assert.equal(unknown.hasNoCurrent, false);
  });

  it('never shows expired notice before full catalogue is loaded', () => {
    const expiredMeta = {validFrom: '2026-12-01', validUntil: '2026-12-10', itemCount: 100};
    assert.equal(canShowExpiredShopNotice(false, expiredMeta, '2026-12-29'), false);
    assert.equal(canShowExpiredShopNotice(true, expiredMeta, '2026-12-29'), true);
    assert.equal(
      canShowExpiredShopNotice(
        true,
        {validFrom: '2026-12-20', validUntil: '2026-12-31', itemCount: 100},
        '2026-12-29'
      ),
      false
    );
  });

  it('shows skeleton while loading and Retry on error instead of empty state', () => {
    assert.equal(
      resolveSpecialsDisplayState({
        catalogueStatus: 'loading',
        catalogueLength: 10,
        fullCatalogueLoaded: false,
        isLoadingFullCatalogue: false,
        fullCatalogueError: null,
        selectedShop: 'all',
        selectedShopLoaded: false,
        isLoadingSelectedShop: false,
        selectedShopError: null,
        filteredCount: 0,
      }),
      'skeleton'
    );

    assert.equal(
      resolveSpecialsDisplayState({
        catalogueStatus: 'ready',
        catalogueLength: 196,
        fullCatalogueLoaded: false,
        isLoadingFullCatalogue: false,
        fullCatalogueError: null,
        selectedShop: 'shoprite',
        selectedShopLoaded: false,
        isLoadingSelectedShop: true,
        selectedShopError: null,
        filteredCount: 0,
      }),
      'skeleton'
    );

    assert.equal(
      resolveSpecialsDisplayState({
        catalogueStatus: 'ready',
        catalogueLength: 196,
        fullCatalogueLoaded: false,
        isLoadingFullCatalogue: false,
        fullCatalogueError: null,
        selectedShop: 'shoprite',
        selectedShopLoaded: false,
        isLoadingSelectedShop: false,
        selectedShopError: 'Network error',
        filteredCount: 0,
      }),
      'error'
    );

    assert.equal(
      resolveSpecialsDisplayState({
        catalogueStatus: 'ready',
        catalogueLength: 196,
        fullCatalogueLoaded: false,
        isLoadingFullCatalogue: false,
        fullCatalogueError: 'Offline',
        selectedShop: 'all',
        selectedShopLoaded: false,
        isLoadingSelectedShop: false,
        selectedShopError: null,
        filteredCount: 0,
      }),
      'error'
    );

    assert.equal(
      resolveSpecialsDisplayState({
        catalogueStatus: 'ready',
        catalogueLength: 5000,
        fullCatalogueLoaded: true,
        isLoadingFullCatalogue: false,
        fullCatalogueError: null,
        selectedShop: 'shoprite',
        selectedShopLoaded: true,
        isLoadingSelectedShop: false,
        selectedShopError: null,
        filteredCount: 0,
      }),
      'empty'
    );

    assert.equal(
      resolveSpecialsDisplayState({
        catalogueStatus: 'ready',
        catalogueLength: 196,
        fullCatalogueLoaded: false,
        isLoadingFullCatalogue: true,
        fullCatalogueError: null,
        selectedShop: 'all',
        selectedShopLoaded: false,
        isLoadingSelectedShop: false,
        selectedShopError: null,
        filteredCount: 24,
      }),
      'results'
    );
  });

  it('merges per-shop products without dropping other shops or embedded top-specials photos', () => {
    const existing = [
      makeProduct({id: 'checkers-1', store: 'checkers', name: 'Milk', image_web: 'https://img/milk.webp'}),
      makeProduct({id: 'pnp-5', store: 'pnp', name: 'Bread'}),
    ];
    const incoming = [
      makeProduct({id: 'checkers-1', store: 'checkers', name: 'Milk'}),
      makeProduct({id: 'checkers-2', store: 'checkers', name: 'Eggs'}),
    ];
    const merged = mergeShopCatalogueProducts(existing, incoming, 'checkers');
    assert.deepEqual(
      merged.map((p) => p.id),
      ['pnp-5', 'checkers-1', 'checkers-2']
    );
    assert.equal(merged.find((p) => p.id === 'checkers-1')?.image_web, 'https://img/milk.webp');
  });

  it('shows skeleton while an aisle chunk loads and error with Retry on failure without requiring full index', () => {
    assert.equal(
      resolveSpecialsDisplayState({
        catalogueStatus: 'ready',
        catalogueLength: 196,
        fullCatalogueLoaded: false,
        isLoadingFullCatalogue: false,
        fullCatalogueError: null,
        selectedShop: 'all',
        selectedShopLoaded: false,
        isLoadingSelectedShop: false,
        selectedShopError: null,
        selectedCategory: 'dairy',
        selectedCategoryLoaded: false,
        isLoadingSelectedCategory: true,
        selectedCategoryError: null,
        filteredCount: 4,
      }),
      'skeleton'
    );

    assert.equal(
      resolveSpecialsDisplayState({
        catalogueStatus: 'ready',
        catalogueLength: 196,
        fullCatalogueLoaded: false,
        isLoadingFullCatalogue: false,
        fullCatalogueError: null,
        selectedShop: 'all',
        selectedShopLoaded: false,
        isLoadingSelectedShop: false,
        selectedShopError: null,
        selectedCategory: 'dairy',
        selectedCategoryLoaded: false,
        isLoadingSelectedCategory: false,
        selectedCategoryError: 'Connection lost',
        filteredCount: 4,
      }),
      'error'
    );

    assert.equal(
      resolveSpecialsDisplayState({
        catalogueStatus: 'ready',
        catalogueLength: 6000,
        fullCatalogueLoaded: false,
        isLoadingFullCatalogue: false,
        fullCatalogueError: null,
        selectedShop: 'all',
        selectedShopLoaded: false,
        isLoadingSelectedShop: false,
        selectedShopError: null,
        selectedCategory: 'dairy',
        selectedCategoryLoaded: true,
        isLoadingSelectedCategory: false,
        selectedCategoryError: null,
        filteredCount: 120,
      }),
      'results'
    );

    assert.equal(
      resolveSpecialsDisplayState({
        catalogueStatus: 'ready',
        catalogueLength: 6000,
        fullCatalogueLoaded: false,
        isLoadingFullCatalogue: false,
        fullCatalogueError: null,
        selectedShop: 'all',
        selectedShopLoaded: false,
        isLoadingSelectedShop: false,
        selectedShopError: null,
        selectedCategory: 'dairy',
        selectedCategoryLoaded: true,
        isLoadingSelectedCategory: false,
        selectedCategoryError: null,
        filteredCount: 0,
      }),
      'empty'
    );
  });
});

describe('per-shop catalogue index files and workflow', () => {
  const root = process.cwd();

  it('generates catalogue-shop-<shop>.json for all shops (core 8 match catalogue-index.json; deferred shops are standalone)', () => {
    const indexPath = path.join(root, 'public/catalogue-index.json');
    const full = JSON.parse(fs.readFileSync(indexPath, 'utf8')) as CatalogueSplitIndexPayload;
    const fullStores = full.stores || [];
    const fullIdsByShop = new Map<string, string[]>();
    for (const row of full.rows || []) {
      const store = fullStores[row[0]];
      const id = `${store}-${row[1]}`;
      const list = fullIdsByShop.get(store) || [];
      list.push(id);
      fullIdsByShop.set(store, list);
    }

    let combinedCoreCount = 0;
    for (const shop of SHOP_KEYS) {
      const shopPath = path.join(root, `public/catalogue-shop-${shop}.json`);
      assert.ok(fs.existsSync(shopPath), `Missing ${shopPath}`);
      const payload = JSON.parse(fs.readFileSync(shopPath, 'utf8')) as CatalogueSplitIndexPayload;
      assert.equal(payload.isPartial, true, `${shop} index must set isPartial: true`);
      assert.equal(payload.shop, shop, `${shop} index must set shop: '${shop}'`);
      assert.deepEqual(payload.stores, full.stores, `${shop} stores table must match full index`);
      const shopStores = payload.stores || [];
      const shopIds = (payload.rows || []).map((row) => `${shopStores[row[0]]}-${row[1]}`);
      assert.deepEqual(
        shopIds,
        fullIdsByShop.get(shop) || [],
        `${shop} product IDs must match catalogue-index.json verbatim`
      );
      combinedCoreCount += shopIds.length;
    }
    assert.equal(combinedCoreCount, (full.rows || []).length);

    // Deferred shop (Takealot) lives in its own lazy-loaded shard and is excluded from catalogue-index.json
    const takealotPath = path.join(root, 'public/catalogue-shop-takealot.json');
    assert.ok(fs.existsSync(takealotPath), `Missing ${takealotPath}`);
    const takealotPayload = JSON.parse(
      fs.readFileSync(takealotPath, 'utf8')
    ) as CatalogueSplitIndexPayload;
    assert.equal(takealotPayload.isPartial, true, 'takealot index must set isPartial: true');
    assert.equal(takealotPayload.shop, 'takealot', "takealot index must set shop: 'takealot'");
    assert.equal(
      fullIdsByShop.get('takealot')?.length ?? 0,
      0,
      'deferred takealot rows must not bloat catalogue-index.json'
    );
    assert.equal(
      (takealotPayload.rows || []).length,
      full.shops?.takealot?.itemCount,
      'takealot shard count must match shopMetas.takealot.itemCount'
    );
  });

  it('catalogue-update workflow builds top specials and commits top and shop index files', () => {
    const wf = fs.readFileSync(
      path.join(root, '.github/workflows/catalogue-update.yml'),
      'utf8'
    );
    const splitPos = wf.indexOf('npm run split-catalogue -- --force');
    const topPos = wf.indexOf('node scripts/build-top-specials.mjs');
    assert.ok(splitPos !== -1, 'split-catalogue step must exist');
    assert.ok(topPos > splitPos, 'build-top-specials.mjs must run after split-catalogue');
    const statusLine = wf.match(/git status --porcelain -- [^\n]+/)?.[0] || '';
    const addLine = wf.match(/git add [^\n]+/)?.[0] || '';
    assert.ok(statusLine.includes('public/catalogue-top.json'), 'git status must check catalogue-top.json');
    assert.ok(addLine.includes('public/catalogue-top.json'), 'git add must include catalogue-top.json');
    assert.ok(statusLine.includes('public/catalogue-shop-*.json'), 'git status must check catalogue-shop-*.json');
    assert.ok(addLine.includes('public/catalogue-shop-*.json'), 'git add must include catalogue-shop-*.json');
  });

  it('precomputes category and aisle matching classifyProduct across catalogue-index.json', async () => {
    const {classifyProduct, indexSplitCatalogue} = await import('./matcher');
    const full = JSON.parse(
      fs.readFileSync(path.join(root, 'public/catalogue-index.json'), 'utf8')
    );
    assert.ok(Array.isArray(full.aisles) && full.aisles.length > 0, 'aisles lookup table must be present');
    const {products} = indexSplitCatalogue(full, 'cache');
    assert.ok(products.length > 0 && products.length <= full.rows.length);
    // Sample every 25th item across the full catalogue (~4,800 items) for fast parity verification
    let checked = 0;
    for (let i = 0; i < products.length; i += 25) {
      const p = products[i];
      const expected = classifyProduct(p.name, {
        includeAisle: true,
        sourceCategory: p.sourceCategory,
      });
      assert.equal(p.category, expected.category, `Category mismatch on ${p.id}: ${p.name}`);
      assert.equal(p.aisleKey, expected.aisleKey, `aisleKey mismatch on ${p.id}: ${p.name}`);
      assert.equal(p.aisle, expected.aisle, `aisle mismatch on ${p.id}: ${p.name}`);
      checked += 1;
    }
    assert.ok(checked > 1000, `Expected to check >1000 items, checked ${checked}`);
  });
});
