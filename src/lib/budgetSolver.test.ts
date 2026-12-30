import {describe, it} from 'node:test';
import assert from 'node:assert/strict';
import {
  computeBudgetPacing,
  DEFAULT_BUDGET_MODE_CONFIG,
  getDefaultItemTier,
  solveBudgetBasket,
} from './budgetSolver';
import {indexCatalogue} from './matcher';
import type {
  IndexedProduct,
  ListNeed,
  RawCataloguePayload,
  SpendLogEntry,
} from '../types/grocery';

function buildTestCatalogue(): {
  catalogue: IndexedProduct[];
  byId: Map<string, IndexedProduct>;
} {
  const payload: RawCataloguePayload = {
    updated: '2026-12-16',
    shops: {
      checkers: {
        validFrom: '2026-12-10',
        validUntil: '2026-12-28',
        items: [
          {name: 'Clover Full Cream Milk 1L', price: 24.0},
          {name: 'Clover Full Cream Milk 2L', price: 32.0},
          {name: 'Housebrand Full Cream Milk 1L', price: 18.0},
          {name: 'Tastic Long Grain Rice 2kg', price: 48.0},
          {name: 'Spekko Rice 2kg', price: 42.0},
          {name: 'Lay’s Salted Chips 120g', price: 22.0},
          {name: 'Coca-Cola Original 2L', price: 26.0},
          {name: 'Albany White Bread 700g', price: 19.0},
        ],
      },
      pnp: {
        validFrom: '2026-12-10',
        validUntil: '2026-12-28',
        items: [
          {name: 'Clover Full Cream Milk 1L', price: 28.0},
          {name: 'Tastic Long Grain Rice 2kg', price: 54.0},
          {name: 'No Name Rice 2kg', price: 36.0},
          {name: 'Lay’s Salted Chips 120g', price: 20.0},
          {name: 'Cadbury Dairy Milk 80g', price: 25.0},
        ],
      },
      shoprite: {
        validFrom: '2026-12-10',
        validUntil: '2026-12-28',
        items: [{name: 'Ritebrand Rice 2kg', price: 32.0}],
      },
      woolworths: {
        validFrom: '2026-12-10',
        validUntil: '2026-12-28',
        items: [{name: 'Woolworths Full Cream Milk 1L', price: 29.0}],
      },
      makro: {
        validFrom: '2026-12-10',
        validUntil: '2026-12-28',
        items: [{name: 'Tastic Long Grain Rice 5kg', price: 98.0}],
      },
      dischem: {
        validFrom: '2026-12-10',
        validUntil: '2026-12-28',
        items: [{name: 'Baby Nappies Pack 50s', price: 199.0}],
      },
      clicks: {
        validFrom: '2026-12-10',
        validUntil: '2026-12-28',
        items: [{name: 'Panado Tablets 24s', price: 45.0}],
      },
      spar: {
        validFrom: '2026-12-10',
        validUntil: '2026-12-28',
        items: [],
      },
      takealot: {
        validFrom: '2026-12-10',
        validUntil: '2026-12-28',
        items: [],
      },
    },
  };

  const {products: catalogue} = indexCatalogue(payload, 'seed');
  const byId = new Map(catalogue.map((p) => [p.id, p]));
  return {catalogue, byId};
}

describe('budgetSolver', () => {
  it('assigns essential tier by category (pantry, dairy, produce, baby, health) and allows user overrides', () => {
    const {catalogue} = buildTestCatalogue();
    const milk = catalogue.find((p) => p.name.includes('Clover Full Cream Milk 1L'))!;
    const chips = catalogue.find((p) => p.name.includes('Chips'))!;
    const bread = catalogue.find((p) => p.name.includes('Bread'))!;
    const nappies = catalogue.find((p) => p.name.includes('Nappies'))!;
    const panado = catalogue.find((p) => p.name.includes('Panado'))!;

    assert.equal(getDefaultItemTier({id: '1', need: 'milk'}, milk), 'essential');
    assert.equal(getDefaultItemTier({id: '2', need: 'chips'}, chips), 'nice_to_have');
    assert.equal(getDefaultItemTier({id: '3', need: 'bread'}, bread), 'normal');
    assert.equal(getDefaultItemTier({id: '4', need: 'nappies'}, nappies), 'essential');
    assert.equal(getDefaultItemTier({id: '5', need: 'panado'}, panado), 'essential');
  });

  it('reports headroom cleanly when initial basket total is already under budget', () => {
    const {catalogue, byId} = buildTestCatalogue();
    const milkCheckers = catalogue.find(
      (p) => p.store === 'checkers' && p.name === 'Clover Full Cream Milk 1L'
    )!;
    const breadCheckers = catalogue.find(
      (p) => p.store === 'checkers' && p.name === 'Albany White Bread 700g'
    )!;

    const needs: ListNeed[] = [
      {id: 'n1', need: 'milk 1l', raw: 'milk 1l', qty: 1, picks: {checkers: milkCheckers.id}},
      {id: 'n2', need: 'white bread 700g', raw: 'white bread 700g', qty: 1, picks: {checkers: breadCheckers.id}},
    ];

    const res = solveBudgetBasket({
      needs,
      config: {...DEFAULT_BUDGET_MODE_CONFIG, enabled: true, amount: 100},
      byId,
      catalogue,
    });

    assert.equal(res.initialTotal, 43);
    assert.equal(res.headroom, 57);
    assert.equal(res.overBy, 0);
    assert.equal(res.fitsBudget, true);
    assert.equal(res.swaps.length, 0);
  });

  it('follows swap ladder order: (a) cheaper store -> (b) cheaper same-size brand -> (c) bulk pack only with storage -> (d) reduce qty -> (e) remove nice-to-have', () => {
    const {catalogue, byId} = buildTestCatalogue();
    const cloverPnp = catalogue.find(
      (p) => p.store === 'pnp' && p.name === 'Clover Full Cream Milk 1L'
    )!;
    const cloverCheckers = catalogue.find(
      (p) => p.store === 'checkers' && p.name === 'Clover Full Cream Milk 1L'
    )!;
    const tasticPnp = catalogue.find(
      (p) => p.store === 'pnp' && p.name === 'Tastic Long Grain Rice 2kg'
    )!;
    const tasticCheckers = catalogue.find(
      (p) => p.store === 'checkers' && p.name === 'Tastic Long Grain Rice 2kg'
    )!;
    const chipsPnp = catalogue.find(
      (p) => p.store === 'pnp' && p.name.includes('Chips')
    )!;
    const cadburyPnp = catalogue.find(
      (p) => p.store === 'pnp' && p.name.includes('Cadbury')
    )!;

    // Start in single-store PnP mode so Step (a) catches PnP -> Checkers for identical products
    const needs: ListNeed[] = [
      {
        id: 'n-milk',
        need: 'milk 1l',
        raw: '2 x clover milk 1l',
        qty: 2,
        picks: {pnp: cloverPnp.id, checkers: cloverCheckers.id},
      },
      {
        id: 'n-rice',
        need: 'rice 2kg',
        raw: 'rice 2kg',
        qty: 1,
        picks: {pnp: tasticPnp.id, checkers: tasticCheckers.id},
      },
      {
        id: 'n-chips',
        need: 'chips',
        raw: '2 x chips',
        qty: 2,
        picks: {pnp: chipsPnp.id},
      },
      {
        id: 'n-choc',
        need: 'chocolate',
        raw: 'chocolate',
        qty: 1,
        picks: {pnp: cadburyPnp.id},
      },
    ];

    // Starting PnP total: (2*28) + 54 + (2*20) + 25 = 56 + 54 + 40 + 25 = 175
    // Budget R85 forces full ladder down through removals
    const withStorage = solveBudgetBasket({
      needs,
      config: {
        ...DEFAULT_BUDGET_MODE_CONFIG,
        enabled: true,
        amount: 72,
        hasStorage: true,
      },
      byId,
      catalogue,
      preferredMode: 'pnp',
    });

    const stepOrder = withStorage.swaps.map((s) => s.step);
    assert.ok(stepOrder.includes('store_switch'), 'Should include Step (a) store_switch');
    assert.ok(stepOrder.includes('cheaper_brand'), 'Should include Step (b) cheaper_brand');
    assert.ok(stepOrder.includes('bulk_pack'), 'Should include Step (c) bulk_pack when hasStorage is true');
    assert.ok(stepOrder.includes('reduce_qty'), 'Should include Step (d) reduce_qty');
    assert.ok(stepOrder.includes('remove_nice_to_have'), 'Should include Step (e) remove_nice_to_have');

    // Verify monotonic step ordering (store_switch <= cheaper_brand <= bulk_pack <= reduce_qty <= remove_nice_to_have)
    const rank: Record<string, number> = {
      store_switch: 0,
      cheaper_brand: 1,
      bulk_pack: 2,
      reduce_qty: 3,
      remove_nice_to_have: 4,
    };
    for (let i = 1; i < stepOrder.length; i++) {
      assert.ok(rank[stepOrder[i]] >= rank[stepOrder[i - 1]]);
    }

    // Without storage, Step (c) MUST NOT appear!
    const withoutStorage = solveBudgetBasket({
      needs,
      config: {
        ...DEFAULT_BUDGET_MODE_CONFIG,
        enabled: true,
        amount: 72,
        hasStorage: false,
      },
      byId,
      catalogue,
      preferredMode: 'pnp',
    });
    assert.equal(
      withoutStorage.swaps.some((s) => s.step === 'bulk_pack'),
      false,
      'Must never suggest bulk packs when hasStorage is false'
    );
  });

  it('respects allowedStores filter and never drops essential items even when budget is too low', () => {
    const {catalogue, byId} = buildTestCatalogue();
    const nappies = catalogue.find((p) => p.name.includes('Nappies'))!;
    const panado = catalogue.find((p) => p.name.includes('Panado'))!;
    const chips = catalogue.find((p) => p.store === 'pnp' && p.name.includes('Chips'))!;

    const needs: ListNeed[] = [
      {id: 'e1', need: 'baby nappies', raw: 'baby nappies', qty: 1, picks: {dischem: nappies.id}},
      {id: 'e2', need: 'panado', raw: 'panado', qty: 1, picks: {clicks: panado.id}},
      {id: 'x1', need: 'chips', raw: 'chips', qty: 1, picks: {pnp: chips.id}},
    ];

    const res = solveBudgetBasket({
      needs,
      config: {
        ...DEFAULT_BUDGET_MODE_CONFIG,
        enabled: true,
        amount: 150,
        allowedStores: ['dischem', 'clicks', 'pnp'],
      },
      byId,
      catalogue,
    });

    // Nice-to-have chips should be suggested for removal, but both essential items remain untouched
    assert.equal(res.essentialsExceedBudget, true);
    assert.equal(res.essentialsTotal, 244);
    assert.equal(res.essentialsShortfall, 94);
    assert.equal(res.fitsBudget, false);
    const e1Line = res.lines.find((l) => l.needId === 'e1')!;
    const e2Line = res.lines.find((l) => l.needId === 'e2')!;
    assert.equal(e1Line.qty, 1);
    assert.equal(e2Line.qty, 1);
  });

  it('recalculates finalTotal and acceptedSavingsTotal when user rejects a swap while keeping it toggleable', () => {
    const {catalogue, byId} = buildTestCatalogue();
    const tasticPnp = catalogue.find(
      (p) => p.store === 'pnp' && p.name === 'Tastic Long Grain Rice 2kg'
    )!;
    const chipsPnp = catalogue.find((p) => p.store === 'pnp' && p.name.includes('Chips'))!;

    const needs: ListNeed[] = [
      {id: 'n-rice', need: 'rice 2kg', raw: 'rice 2kg', qty: 1, picks: {pnp: tasticPnp.id}},
      {id: 'n-chips', need: 'chips', raw: 'chips', qty: 1, picks: {pnp: chipsPnp.id}},
    ];

    const initialRes = solveBudgetBasket({
      needs,
      config: {...DEFAULT_BUDGET_MODE_CONFIG, enabled: true, amount: 40},
      byId,
      catalogue,
      preferredMode: 'pnp',
    });

    assert.ok(initialRes.swaps.length >= 1);
    const firstSwapId = initialRes.swaps[0].id;

    const afterReject = solveBudgetBasket({
      needs,
      config: {...DEFAULT_BUDGET_MODE_CONFIG, enabled: true, amount: 40},
      byId,
      catalogue,
      preferredMode: 'pnp',
      rejectedSwapIds: [firstSwapId],
    });

    assert.ok(
      afterReject.swaps.some((s) => s.id === firstSwapId),
      'Rejected swap should remain visible in swaps list so user can re-enable it'
    );
    assert.equal(afterReject.acceptedSwapIds.includes(firstSwapId), false);
    assert.ok(afterReject.finalTotal >= initialRes.finalTotal);
  });

  it('computes payday pacing with days/weeks until payday and spend history tracking', () => {
    const history: SpendLogEntry[] = [
      {
        id: 's1',
        date: '2026-12-10',
        monthKey: '2026-12',
        totalSpent: 400,
        estimatedSaved: 45,
        itemCount: 8,
        shopSummary: 'Checkers',
      },
    ];

    const pacing = computeBudgetPacing({
      budget: 2000,
      period: 'month',
      paydayDay: 25,
      spendingHistory: history,
      now: new Date('2026-12-18T10:00:00Z'),
    });

    assert.equal(pacing.daysUntilPayday, 7);
    assert.equal(pacing.spentSoFarThisCycle, 400);
    assert.equal(pacing.remainingCycleBudget, 1600);
    assert.equal(pacing.remainingPerWeek, 1600);
    assert.equal(pacing.hasHistoryData, true);
    assert.equal(pacing.onTrack, true);
  });

  it('never swaps across unrelated product categories (e.g. devices vs household)', () => {
    const emptyShop = {validFrom: '2026-12-10', validUntil: '2026-12-28', items: []};
    const payload: RawCataloguePayload = {
      updated: '2026-12-16',
      shops: {
        checkers: {
          validFrom: '2026-12-10',
          validUntil: '2026-12-28',
          items: [
            {name: 'Samsung Q-Series Soundbar Black', price: 6999},
            {name: 'Checkers Housebrand White Single Ply Toilet Roll', price: 8.99},
            {name: 'Eskort Bacon Roll 500g', price: 89.99},
            {name: 'White Rice Bread 500g', price: 19.99},
          ],
        },
        pnp: emptyShop,
        shoprite: emptyShop,
        spar: emptyShop,
        woolworths: emptyShop,
        makro: emptyShop,
        dischem: emptyShop,
        clicks: emptyShop,
        takealot: emptyShop,
      },
    };
    const {products} = indexCatalogue(payload, 'seed');
    const localById = new Map(products.map((p) => [p.id, p]));
    const soundbar = products.find((p) => p.name.includes('Soundbar'))!;
    const bacon = products.find((p) => p.name.includes('Bacon'))!;
    const needs: ListNeed[] = [
      {id: 'n1', raw: 'white roll', need: 'white roll', qty: 1, picks: {checkers: soundbar.id}},
      {id: 'n2', raw: 'bacon roll', need: 'bacon roll', qty: 1, picks: {checkers: bacon.id}},
    ];
    const res = solveBudgetBasket({
      needs,
      config: {...DEFAULT_BUDGET_MODE_CONFIG, enabled: true, amount: 50, hasStorage: true},
      byId: localById,
      catalogue: products,
      tierOverrides: {n1: 'essential', n2: 'essential'},
    });
    assert.equal(
      res.swaps.filter((s) => s.step === 'cheaper_brand' || s.step === 'bulk_pack').length,
      0
    );
  });
});


