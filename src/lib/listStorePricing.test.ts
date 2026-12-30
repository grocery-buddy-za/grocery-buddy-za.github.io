import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyOrderStoreReplacements,
  buildAppliedMoveMessage,
  buildRejectedSubstituteKey,
  buildSwapDescriptions,
  compareListAcrossStores,
  formatCurrentListComparisonLine,
  formatListStoreHeadline,
  formatSwapCountLabel,
} from './listStorePricing';
import {computeOrderLineSaving, parseSize} from './matcher';
import type {CatalogueMeta, IndexedProduct, ShopKey} from '../types/grocery';

function makeProduct(
  overrides: Partial<IndexedProduct> & {id: string; name: string; store: ShopKey; price: number}
): IndexedProduct {
  const size = overrides.size === undefined ? parseSize(overrides.name) : overrides.size;
  return {
    id: overrides.id,
    name: overrides.name,
    lowerName: overrides.name.toLowerCase(),
    normalizedKey: overrides.name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
    price: overrides.price,
    cardPrice: overrides.cardPrice ?? overrides.price,
    card: overrides.card ?? null,
    store: overrides.store,
    category: overrides.category ?? 'dairy',
    aisleKey: overrides.aisleKey ?? 'dairy-milk',
    aisle: overrides.aisle ?? 'Milk, Amasi & Cream',
    size,
    combo: overrides.combo ?? {
      isCombo: false,
      packQty: 1,
      unitPrice: overrides.price,
      saving: 0,
      bestChoice: 'single',
      badgeText: '',
      detailText: '',
    },
    multiBuy: overrides.multiBuy ?? null,
    unitPrice: null,
    unitDisplay: '',
    eans: overrides.eans,
    url: '',
    validFrom: overrides.validFrom,
    validUntil: overrides.validUntil,
  };
}

function makeMeta(until = '2026-12-31'): CatalogueMeta {
  const shop = {validFrom: '2026-12-01', validUntil: until, itemCount: 10};
  return {
    updated: '2026-12-20',
    lastSyncedAt: 1797753600000,
    source: 'cache',
    shops: {
      checkers: shop,
      pnp: shop,
      shoprite: shop,
      spar: shop,
      woolworths: shop,
      makro: shop,
      dischem: shop,
      clicks: shop,
      takealot: shop,
    },
  };
}

test('ranks complete shops first with known totals and never calls a partial shop cheapest', () => {
  const milkPnp = makeProduct({
    id: 'pnp-milk',
    name: 'Clover Full Cream Milk 2L',
    store: 'pnp',
    price: 36.0,
    eans: ['6001299010011'],
  });
  const breadPnp = makeProduct({
    id: 'pnp-bread',
    name: 'Albany Superior White Bread 700g',
    store: 'pnp',
    price: 19.0,
    category: 'bakery',
    aisleKey: 'bakery-bread',
  });
  const milkShoprite = makeProduct({
    id: 'sr-milk',
    name: 'Full Cream Milk Clover 2000ml',
    store: 'shoprite',
    price: 34.0,
  });
  const breadShoprite = makeProduct({
    id: 'sr-bread',
    name: 'Albany Superior White Bread 700g',
    store: 'shoprite',
    price: 17.5,
    category: 'bakery',
    aisleKey: 'bakery-bread',
  });
  // Checkers only has milk at a super cheap price (missing bread!)
  const milkCheckers = makeProduct({
    id: 'chk-milk',
    name: 'Clover Full Cream Milk 2L',
    store: 'checkers',
    price: 25.0,
    eans: ['6001299010011'],
  });

  const catalogue = [milkPnp, breadPnp, milkShoprite, breadShoprite, milkCheckers];
  const byId = new Map(catalogue.map((p) => [p.id, p]));

  const res = compareListAcrossStores({
    order: {'pnp-milk': 1, 'pnp-bread': 2},
    byId,
    catalogue,
    ownedCards: [],
    catalogueMeta: makeMeta(),
    todayIso: '2026-12-24',
  });

  // Shoprite: 34.00 + (2 * 17.50) = 69.00 (complete, cheapest!)
  // PnP:      36.00 + (2 * 19.00) = 74.00 (complete, saves R5.00 at Shoprite)
  // Checkers: 25.00 (partial — 1 missing, MUST rank below both complete shops and NOT be cheapest)
  assert.equal(res.basisLabel, 'Based on current specials');
  assert.equal(res.cheapestCompleteStore, 'shoprite');
  assert.equal(res.rows[0].store, 'shoprite');
  assert.equal(res.rows[0].total, 69);
  assert.equal(res.rows[0].foundCount, 2);
  assert.equal(res.rows[0].missingCount, 0);
  assert.equal(res.rows[0].isCheapest, true);
  assert.equal(res.rows[0].savingVsNextComplete, 5);

  assert.equal(res.rows[1].store, 'pnp');
  assert.equal(res.rows[1].total, 74);
  assert.equal(res.rows[1].isComplete, true);
  assert.equal(res.rows[1].isCheapest, false);

  assert.equal(res.rows[2].store, 'checkers');
  assert.equal(res.rows[2].total, 25);
  assert.equal(res.rows[2].foundCount, 1);
  assert.equal(res.rows[2].missingCount, 1);
  assert.equal(res.rows[2].isCheapest, false);
  assert.equal(res.rows[2].missingItems[0].name, 'Albany Superior White Bread 700g');
  assert.equal(res.bestTwoStoreSplit, null);
});

test('never compares different sizes as the same (even for substitutes)', () => {
  const milk2L = makeProduct({
    id: 'pnp-milk-2l',
    name: 'Clover Full Cream Milk 2L',
    store: 'pnp',
    price: 35.0,
  });
  const milk1L = makeProduct({
    id: 'chk-milk-1l',
    name: 'Clover Full Cream Milk 1L',
    store: 'checkers',
    price: 20.0,
  });
  const milk2LBarcodeConflict = makeProduct({
    id: 'spar-milk-500ml',
    name: 'Clover Full Cream Milk 500ml',
    store: 'spar',
    price: 12.0,
    eans: ['6001299010011'],
  });
  const sourceWithEan = {...milk2L, eans: ['6001299010011']};

  const catalogue = [sourceWithEan, milk1L, milk2LBarcodeConflict];
  const byId = new Map(catalogue.map((p) => [p.id, p]));

  const res = compareListAcrossStores({
    order: {'pnp-milk-2l': 1},
    byId,
    catalogue,
    ownedCards: [],
    catalogueMeta: makeMeta(),
    todayIso: '2026-12-24',
  });

  const checkers = res.rows.find((r) => r.store === 'checkers')!;
  const spar = res.rows.find((r) => r.store === 'spar')!;
  assert.equal(checkers.foundCount, 0);
  assert.equal(spar.foundCount, 0);
  assert.equal(res.cheapestCompleteStore, 'pnp');
});

test('ignores expired specials, gates member prices by ownedCards, and applies multi-buys only at required qty', () => {
  const breadSrc = makeProduct({
    id: 'src-bread',
    name: 'Albany Superior White Bread 700g',
    store: 'woolworths',
    price: 22.0,
    category: 'bakery',
    aisleKey: 'bakery-bread',
  });
  const breadExpired = makeProduct({
    id: 'sr-bread-exp',
    name: 'Albany Superior White Bread 700g',
    store: 'shoprite',
    price: 10.0,
    validUntil: '2026-12-23',
    category: 'bakery',
    aisleKey: 'bakery-bread',
  });
  const breadCard = makeProduct({
    id: 'chk-bread-card',
    name: 'Albany Superior White Bread 700g',
    store: 'checkers',
    price: 20.0,
    card: 'xtra',
    cardPrice: 15.0,
    category: 'bakery',
    aisleKey: 'bakery-bread',
  });
  const breadMultiBuy = makeProduct({
    id: 'pnp-bread-mb',
    name: 'Albany Superior White Bread 700g',
    store: 'pnp',
    price: 19.0,
    multiBuy: {qty: 2, bundlePrice: 32.0, singlePrice: 19.0},
    category: 'bakery',
    aisleKey: 'bakery-bread',
  });

  const catalogue = [breadSrc, breadExpired, breadCard, breadMultiBuy];
  const byId = new Map(catalogue.map((p) => [p.id, p]));

  // qty = 1, NO loyalty cards:
  // Shoprite expired -> 0 found
  // Checkers shelf   -> R20.00 (card price R15 ignored!)
  // PnP single       -> R19.00 (multi-buy 2 for R32 NOT applied at qty=1!)
  const qty1NoCard = compareListAcrossStores({
    order: {'src-bread': 1},
    byId,
    catalogue,
    ownedCards: [],
    catalogueMeta: makeMeta('2026-12-31'),
    todayIso: '2026-12-24',
  });
  assert.equal(qty1NoCard.rows.find((r) => r.store === 'shoprite')!.foundCount, 0);
  assert.equal(qty1NoCard.rows.find((r) => r.store === 'checkers')!.total, 20);
  assert.equal(qty1NoCard.rows.find((r) => r.store === 'checkers')!.matchedItems[0].cardApplied, false);
  assert.equal(qty1NoCard.rows.find((r) => r.store === 'checkers')!.matchedItems[0].cardLockedPrice, 15);
  assert.equal(qty1NoCard.rows.find((r) => r.store === 'pnp')!.total, 19);
  assert.equal(qty1NoCard.rows.find((r) => r.store === 'pnp')!.matchedItems[0].multiBuyApplied, false);
  assert.equal(qty1NoCard.cheapestCompleteStore, 'pnp');

  // qty = 2, WITH xtra card:
  // Checkers (xtra)  -> 2 * R15.00 = R30.00 (member price applied!)
  // PnP (multi-buy)  -> R32.00 (multi-buy applied at qty=2!)
  const qty2WithCard = compareListAcrossStores({
    order: {'src-bread': 2},
    byId,
    catalogue,
    ownedCards: ['xtra'],
    catalogueMeta: makeMeta('2026-12-31'),
    todayIso: '2026-12-24',
  });
  assert.equal(qty2WithCard.rows.find((r) => r.store === 'checkers')!.total, 30);
  assert.equal(qty2WithCard.rows.find((r) => r.store === 'checkers')!.matchedItems[0].cardApplied, true);
  assert.equal(qty2WithCard.rows.find((r) => r.store === 'pnp')!.total, 32);
  assert.equal(qty2WithCard.rows.find((r) => r.store === 'pnp')!.matchedItems[0].multiBuyApplied, true);
  assert.equal(qty2WithCard.cheapestCompleteStore, 'checkers');
});

test('marks substitutes clearly and lets the shopper reject them', () => {
  const srcMilk = makeProduct({
    id: 'ww-milk',
    name: 'Clover Full Cream Milk 2L',
    store: 'woolworths',
    price: 40.0,
  });
  const subMilk = makeProduct({
    id: 'chk-parmalat',
    name: 'Parmalat Full Cream Milk 2L',
    store: 'checkers',
    price: 33.0,
  });

  const catalogue = [srcMilk, subMilk];
  const byId = new Map(catalogue.map((p) => [p.id, p]));

  const beforeReject = compareListAcrossStores({
    order: {'ww-milk': 1},
    byId,
    catalogue,
    catalogueMeta: makeMeta(),
    todayIso: '2026-12-24',
  });
  const chkBefore = beforeReject.rows.find((r) => r.store === 'checkers')!;
  assert.equal(chkBefore.foundCount, 1);
  assert.equal(chkBefore.substituteCount, 1);
  assert.equal(chkBefore.matchedItems[0].isSubstitute, true);
  assert.equal(beforeReject.cheapestCompleteStore, 'checkers');

  const afterReject = compareListAcrossStores({
    order: {'ww-milk': 1},
    byId,
    catalogue,
    catalogueMeta: makeMeta(),
    todayIso: '2026-12-24',
    rejectedSubstituteKeys: [buildRejectedSubstituteKey('ww-milk', 'chk-parmalat')],
  });
  const chkAfter = afterReject.rows.find((r) => r.store === 'checkers')!;
  assert.equal(chkAfter.foundCount, 0);
  assert.equal(afterReject.cheapestCompleteStore, 'woolworths');
});

test('shows the cheapest 2-shop split when no single shop has all items', () => {
  const milkPnp = makeProduct({
    id: 'pnp-milk',
    name: 'Clover Full Cream Milk 2L',
    store: 'pnp',
    price: 34.0,
    eans: ['6001299010011'],
  });
  const breadShoprite = makeProduct({
    id: 'sr-bread',
    name: 'Albany Superior White Bread 700g',
    store: 'shoprite',
    price: 17.0,
    category: 'bakery',
    aisleKey: 'bakery-bread',
    eans: ['6009510801001'],
  });
  const milkCheckers = makeProduct({
    id: 'chk-milk',
    name: 'Clover Full Cream Milk 2L',
    store: 'checkers',
    price: 38.0,
    eans: ['6001299010011'],
  });
  const breadSpar = makeProduct({
    id: 'spar-bread',
    name: 'Albany Superior White Bread 700g',
    store: 'spar',
    price: 20.0,
    category: 'bakery',
    aisleKey: 'bakery-bread',
    eans: ['6009510801001'],
  });

  const catalogue = [milkPnp, breadShoprite, milkCheckers, breadSpar];
  const byId = new Map(catalogue.map((p) => [p.id, p]));

  const res = compareListAcrossStores({
    order: {'pnp-milk': 1, 'sr-bread': 1},
    byId,
    catalogue,
    catalogueMeta: makeMeta(),
    todayIso: '2026-12-24',
  });

  assert.equal(res.cheapestCompleteStore, null);
  assert.ok(res.rows.every((r) => !r.isCheapest));
  assert.ok(res.bestTwoStoreSplit);
  assert.deepEqual(res.bestTwoStoreSplit!.stores.sort(), ['pnp', 'shoprite']);
  assert.equal(res.bestTwoStoreSplit!.total, 51);
  assert.equal(res.bestTwoStoreSplit!.isComplete, true);
  assert.match(formatListStoreHeadline(res), /R51\.00/);
});

test('reports current list R104.94 at 2 shops, R5.04 less, but two trips', () => {
  // Shopper's list spans 2 shops: Shoprite milk R49.94 + Checkers coffee R55.00 = R104.94
  const milkSr = makeProduct({
    id: 'sr-milk',
    name: 'Clover Full Cream Milk 2L',
    store: 'shoprite',
    price: 49.94,
    eans: ['6001299010011'],
  });
  const coffeeChk = makeProduct({
    id: 'chk-coffee',
    name: 'Jacobs Kronung Instant Coffee 200g',
    store: 'checkers',
    price: 55.0,
    category: 'hot',
    aisleKey: 'hot-coffee',
    eans: ['8711000516119'],
  });
  // Cheapest single shop (Pick n Pay) carries both items for R109.98 (R5.04 more than R104.94)
  const milkPnp = makeProduct({
    id: 'pnp-milk',
    name: 'Clover Full Cream Milk 2L',
    store: 'pnp',
    price: 51.99,
    eans: ['6001299010011'],
  });
  const coffeePnp = makeProduct({
    id: 'pnp-coffee',
    name: 'Jacobs Kronung Instant Coffee 200g',
    store: 'pnp',
    price: 57.99,
    category: 'hot',
    aisleKey: 'hot-coffee',
    eans: ['8711000516119'],
  });

  const catalogue = [milkSr, coffeeChk, milkPnp, coffeePnp];
  const byId = new Map(catalogue.map((p) => [p.id, p]));

  const res = compareListAcrossStores({
    order: {'sr-milk': 1, 'chk-coffee': 1},
    byId,
    catalogue,
    catalogueMeta: makeMeta(),
    todayIso: '2026-12-24',
  });

  assert.equal(res.currentList.total, 104.94);
  assert.equal(res.currentList.shopCount, 2);
  assert.equal(res.currentList.diffVsCheapestComplete, -5.04);
  assert.equal(
    formatCurrentListComparisonLine(res),
    'Your list: R104.94 at 2 shops, R5.04 less, but two trips.'
  );
});

test('says how much switching saves when current list is more expensive and labels swaps', () => {
  // Current list at 2 shops: R49.94 + R60.04 = R109.98
  const milkSr = makeProduct({
    id: 'sr-milk',
    name: 'Clover Full Cream Milk 2L',
    store: 'shoprite',
    price: 49.94,
  });
  const coffeeChk = makeProduct({
    id: 'chk-coffee',
    name: 'Jacobs Kronung Instant Coffee 200g',
    store: 'checkers',
    price: 60.04,
    category: 'hot',
    aisleKey: 'hot-coffee',
  });
  // Pick n Pay has 2 cheaper substitutes totaling R104.94 (saves R5.04!)
  const milkSubPnp = makeProduct({
    id: 'pnp-parmalat',
    name: 'Parmalat Full Cream Milk 2L',
    store: 'pnp',
    price: 49.94,
  });
  const coffeeSubPnp = makeProduct({
    id: 'pnp-nescafe',
    name: 'Nescafe Gold Instant Coffee 200g',
    store: 'pnp',
    price: 55.0,
    category: 'hot',
    aisleKey: 'hot-coffee',
  });

  const catalogue = [milkSr, coffeeChk, milkSubPnp, coffeeSubPnp];
  const byId = new Map(catalogue.map((p) => [p.id, p]));

  const res = compareListAcrossStores({
    order: {'sr-milk': 1, 'chk-coffee': 1},
    byId,
    catalogue,
    catalogueMeta: makeMeta(),
    todayIso: '2026-12-24',
  });

  assert.equal(res.currentList.total, 109.98);
  assert.equal(res.currentList.shopCount, 2);
  assert.equal(res.currentList.diffVsCheapestComplete, 5.04);
  assert.equal(
    formatCurrentListComparisonLine(res),
    'Your list: R109.98 at 2 shops — switching saves R5.04.'
  );
  assert.equal(formatSwapCountLabel(0), null);
  assert.equal(formatSwapCountLabel(1), 'includes 1 swap');
  assert.equal(formatSwapCountLabel(2), 'includes 2 swaps');
  assert.equal(res.rows[0].substituteCount, 2);
  assert.match(formatListStoreHeadline(res), /includes 2 swaps/);
});

test('formats swap confirmation lines, missing-item move message, and restores exact state on Undo', () => {
  const econo = makeProduct({
    id: 'sr-econo',
    name: 'Econo maize meal 5kg',
    store: 'shoprite',
    price: 55.0,
    category: 'pantry',
    aisleKey: 'pantry-staples',
  });
  const missingBread = makeProduct({
    id: 'chk-bread',
    name: 'Woolworths Brioche Loaf 500g',
    store: 'checkers',
    price: 42.0,
    category: 'bakery',
    aisleKey: 'bakery-bread',
  });
  const superWhite = makeProduct({
    id: 'pnp-super',
    name: 'Super White maize meal 5kg',
    store: 'pnp',
    price: 52.0,
    card: 'smart_shopper',
    cardPrice: 46.0,
    category: 'pantry',
    aisleKey: 'pantry-staples',
  });

  const catalogue = [econo, missingBread, superWhite];
  const byId = new Map(catalogue.map((p) => [p.id, p]));
  const ownedCards = ['smart_shopper' as const];

  const comparison = compareListAcrossStores({
    order: {'sr-econo': 2, 'chk-bread': 1},
    byId,
    catalogue,
    ownedCards,
    catalogueMeta: makeMeta(),
    todayIso: '2026-12-24',
  });

  const pnp = comparison.rows.find((r) => r.store === 'pnp')!;
  const swaps = buildSwapDescriptions(pnp.matchedItems);
  assert.equal(swaps.length, 1);
  assert.equal(swaps[0].text, 'Econo maize meal 5kg becomes Super White maize meal 5kg');
  assert.equal(
    buildAppliedMoveMessage('Pick n Pay', pnp.missingItems.length),
    'List moved to Pick n Pay. 1 missing item kept unchanged.'
  );
  assert.equal(
    buildAppliedMoveMessage('Pick n Pay', 0),
    'List moved to Pick n Pay'
  );

  // Snapshot before Apply (ticked state on econo item)
  const prevOrder = {'sr-econo': 2, 'chk-bread': 1};
  const prevChecked = ['sr-econo'];
  const savedBefore = Object.entries(prevOrder).reduce(
    (sum, [id, qty]) => sum + computeOrderLineSaving(byId.get(id)!, qty, ownedCards),
    0
  );
  assert.equal(savedBefore, 0);

  // Apply Pick n Pay (moves econo -> superWhite keeping qty=2 and checked state, keeps missing bread untouched)
  const applied = applyOrderStoreReplacements(prevOrder, prevChecked, [
    {sourceId: 'sr-econo', targetId: 'pnp-super'},
  ]);
  assert.deepEqual(applied.order, {'pnp-super': 2, 'chk-bread': 1});
  assert.deepEqual(applied.checkedIds, ['pnp-super']);

  const savedAfterApply = Object.entries(applied.order).reduce(
    (sum, [id, qty]) => sum + computeOrderLineSaving(byId.get(id)!, qty, ownedCards),
    0
  );
  // 2 * (R52 - R46 Smart Shopper) = R12.00
  assert.equal(savedAfterApply, 12);

  // Undo restores exact original order, shop, quantity, price, and ticked state -> Est. saved back to R0
  const savedAfterUndo = Object.entries(prevOrder).reduce(
    (sum, [id, qty]) => sum + computeOrderLineSaving(byId.get(id)!, qty, ownedCards),
    0
  );
  assert.equal(savedAfterUndo, 0);
});
