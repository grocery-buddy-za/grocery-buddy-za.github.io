import test from 'node:test';
import assert from 'node:assert/strict';
import type {IndexedProduct, ListNeed} from '../types/grocery';
import {
  DEFAULT_DELIVERY_RULES,
  isDeliveryRuleStale,
  sanitizeStoreDeliveryRule,
} from './deliveryRules';
import {calculateTrueCost, findUnlockFreeDeliveryHint} from './trueCost';

function makeProduct(overrides: Partial<IndexedProduct> & Pick<IndexedProduct, 'id' | 'name' | 'price' | 'store'>): IndexedProduct {
  return {
    lowerName: overrides.name.toLowerCase(),
    normalizedKey: overrides.name.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(),
    cardPrice: overrides.cardPrice ?? overrides.price,
    card: overrides.card ?? null,
    category: 'pantry',
    aisleKey: 'pantry-staples',
    aisle: 'Food Cupboard',
    size: null,
    combo: {
      isCombo: false,
      packQty: 1,
      unitPrice: overrides.price,
      saving: 0,
      bestChoice: 'single',
      badgeText: '',
      detailText: '',
    },
    multiBuy: null,
    unitPrice: null,
    unitDisplay: '',
    url: 'https://example.com',
    ...overrides,
  };
}

test('delivery threshold hint suggests cheapest items when net saving is positive and omits when net saving is negative', () => {
  const catalogue: IndexedProduct[] = [
    makeProduct({id: 'pnp-salt', name: 'Fine Salt 500g', price: 12, store: 'pnp'}),
    makeProduct({id: 'pnp-bread', name: 'White Bread 700g', price: 16, store: 'pnp'}),
    makeProduct({id: 'pnp-coffee', name: 'Coffee 200g', price: 65, store: 'pnp'}),
  ];

  // PnP threshold = R400, delivery fee = R35, basket = R388 -> R12 short.
  // Adding Fine Salt R12 costs R12 and waives R35 delivery => net saving R23 (> 0).
  const positiveHint = findUnlockFreeDeliveryHint({
    store: 'pnp',
    itemsTotal: 388,
    rule: {...DEFAULT_DELIVERY_RULES.pnp, fee: 35, freeThreshold: 400},
    catalogue,
  });

  assert.ok(positiveHint);
  assert.equal(positiveHint.shortfall, 12);
  assert.equal(positiveHint.addedItemsCost, 12);
  assert.equal(positiveHint.netSaving, 23);
  assert.equal(positiveHint.suggestedItems[0].productId, 'pnp-salt');

  // If delivery fee is R15 and cheapest item >= R25 shortfall is R30 -> net saving -R15 => omitted (null)
  const negativeHint = findUnlockFreeDeliveryHint({
    store: 'pnp',
    itemsTotal: 375,
    rule: {...DEFAULT_DELIVERY_RULES.pnp, fee: 15, freeThreshold: 400},
    catalogue: [makeProduct({id: 'pnp-rice', name: 'Rice 2kg', price: 30, store: 'pnp'})],
  });
  assert.equal(negativeHint, null);

  // Outside R50 window (R60 short) => omitted
  const farHint = findUnlockFreeDeliveryHint({
    store: 'pnp',
    itemsTotal: 340,
    rule: {...DEFAULT_DELIVERY_RULES.pnp, fee: 35, freeThreshold: 400},
    catalogue,
  });
  assert.equal(farHint, null);
});

test('split basket loses to 1-stop when extra trip cost exceeds shelf-price saving', () => {
  const cMilk = makeProduct({id: 'c-milk', name: 'Milk 2L', price: 35, store: 'checkers'});
  const cBread = makeProduct({id: 'c-bread', name: 'Bread', price: 20, store: 'checkers'});
  const pMilk = makeProduct({id: 'p-milk', name: 'Milk 2L', price: 30, store: 'pnp'}); // R5 cheaper at PnP
  const pBread = makeProduct({id: 'p-bread', name: 'Bread', price: 28, store: 'pnp'});

  const byId = new Map<string, IndexedProduct>([
    [cMilk.id, cMilk],
    [cBread.id, cBread],
    [pMilk.id, pMilk],
    [pBread.id, pBread],
  ]);

  const needs: ListNeed[] = [
    {id: 'n1', need: 'milk', raw: 'milk', qty: 1, picks: {checkers: 'c-milk', pnp: 'p-milk'}},
    {id: 'n2', need: 'bread', raw: 'bread', qty: 1, picks: {checkers: 'c-bread', pnp: 'p-bread'}},
  ];

  // Shelf totals: Checkers = R55, PnP = R58, Split = R50 (saves R5 on goods)
  // Checkers is 2 km away -> fuel (10L/100km @ R25/L => R10 return).
  // PnP is 5 km away -> extra trip cost is R25 return.
  // Split total = R50 + R10 + R25 = R85 vs Checkers 1-stop = R55 + R10 = R65 -> split loses!
  const result = calculateTrueCost({
    needs,
    byId,
    ownedCards: [],
    mode: 'in_person',
    fuel: {consumptionLPer100km: 10, pricePerLitre: 25},
    branchDistancesKm: {checkers: 2, pnp: 5},
  });

  assert.equal(result.winner?.store, 'checkers');
  assert.equal(result.winner?.tripCost, 10);
  assert.equal(result.winner?.trueCostTotal, 65);
  assert.equal(result.splitComparison.rawGoodsSaving, 5);
  assert.equal(result.splitComparison.extraTripCost, 25);
  assert.equal(result.splitComparison.splitWinsAfterTravel, false);
  assert.ok(result.splitComparison.netTrueCostSaving < 0);
  assert.match(result.splitComparison.summarySentence, /wins 1-stop/i);

  // Now test when split still wins after extra trip (PnP bread R55 vs Checkers R20 -> split R100 + R18 trip = R118 vs PnP R145)
  const cCoffee = makeProduct({id: 'c-coffee', name: 'Coffee', price: 140, store: 'checkers'});
  const pCoffee = makeProduct({id: 'p-coffee', name: 'Coffee', price: 80, store: 'pnp'});
  const pExpensiveBread = makeProduct({id: 'p-bread-2', name: 'Bread', price: 55, store: 'pnp'});
  byId.set(cCoffee.id, cCoffee);
  byId.set(pCoffee.id, pCoffee);
  byId.set(pExpensiveBread.id, pExpensiveBread);

  const bigSplitResult = calculateTrueCost({
    needs: [
      {id: 'n2', need: 'bread', raw: 'bread', qty: 1, picks: {checkers: 'c-bread', pnp: 'p-bread-2'}},
      {id: 'n3', need: 'coffee', raw: 'coffee', qty: 1, picks: {checkers: 'c-coffee', pnp: 'p-coffee'}},
    ],
    byId,
    ownedCards: [],
    mode: 'in_person',
    fuel: {consumptionLPer100km: 10, pricePerLitre: 20},
    branchDistancesKm: {checkers: 2, pnp: 2.5}, // Checkers fuel R8, PnP fuel R10
  });

  // Checkers 1-stop = 160 + 8 = 168; PnP 1-stop = 135 + 10 = 145
  // Split (Checkers Bread 20 + PnP Coffee 80) = 100 + 18 = 118 -> net saving R27
  assert.equal(bigSplitResult.splitComparison.splitWinsAfterTravel, true);
  assert.equal(bigSplitResult.splitComparison.netTrueCostSaving, 27);
});

test('owned vs unowned loyalty card savings stay strictly separated', () => {
  const cSteak = makeProduct({
    id: 'c-steak',
    name: 'Beef Steak',
    price: 120,
    cardPrice: 100,
    card: 'xtra',
    store: 'checkers',
  });
  const pNappies = makeProduct({
    id: 'p-nappies',
    name: 'Nappies Value Pack',
    price: 200,
    cardPrice: 150,
    card: 'smart_shopper',
    store: 'pnp',
  });

  const byId = new Map<string, IndexedProduct>([
    [cSteak.id, cSteak],
    [pNappies.id, pNappies],
  ]);

  const needs: ListNeed[] = [
    {id: 'n1', need: 'steak', raw: 'steak', qty: 1, picks: {checkers: 'c-steak', pnp: 'p-nappies'}},
  ];

  // User ONLY owns Xtra Savings (`xtra`), NOT Smart Shopper (`smart_shopper`)
  const result = calculateTrueCost({
    needs,
    byId,
    ownedCards: ['xtra'],
    mode: 'in_person',
    branchDistancesKm: {checkers: 2, pnp: 2},
  });

  const checkersRow = result.rankedRows.find((r) => r.store === 'checkers');
  const pnpRow = result.rankedRows.find((r) => r.store === 'pnp');

  assert.ok(checkersRow && pnpRow);
  // Checkers uses Xtra card -> itemsTotal R100, ownedCardSaving R20
  assert.equal(checkersRow.itemsTotal, 100);
  assert.equal(checkersRow.ownedCardSaving, 20);
  // PnP MUST NOT include Smart Shopper discount because user does not own it -> itemsTotal R200, ownedCardSaving R0
  assert.equal(pnpRow.itemsTotal, 200);
  assert.equal(pnpRow.ownedCardSaving, 0);

  // Card wallet cleanly separates owned vs unowned
  assert.equal(result.ownedCardSavings.length, 1);
  assert.equal(result.ownedCardSavings[0].card, 'xtra');
  assert.equal(result.ownedCardSavings[0].potentialSaving, 20);

  const smartEntry = result.unownedCardSavings.find((c) => c.card === 'smart_shopper');
  assert.ok(smartEntry);
  assert.equal(smartEntry.owned, false);
  assert.equal(smartEntry.potentialSaving, 50);
  assert.equal(smartEntry.message, "You'd save R50.00 with a Smart Shopper card");
});

test('stale-config warning triggers only when lastVerified is older than 60 days', () => {
  const refDate = new Date('2026-12-18T10:00:00Z');
  const freshRule = sanitizeStoreDeliveryRule('checkers', {lastVerified: '2026-10-20'}); // 59 days ago
  const boundaryRule = sanitizeStoreDeliveryRule('checkers', {lastVerified: '2026-10-19'}); // 60 days ago
  const staleRule = sanitizeStoreDeliveryRule('checkers', {lastVerified: '2026-10-18'}); // 61 days ago

  assert.equal(isDeliveryRuleStale(freshRule, refDate), false);
  assert.equal(isDeliveryRuleStale(boundaryRule, refDate), false);
  assert.equal(isDeliveryRuleStale(staleRule, refDate), true);

  const milk = makeProduct({id: 'c-milk', name: 'Milk', price: 30, store: 'checkers'});
  const byId = new Map([[milk.id, milk]]);
  const result = calculateTrueCost({
    needs: [{id: 'n1', need: 'milk', raw: 'milk', qty: 1, picks: {checkers: 'c-milk'}}],
    byId,
    ownedCards: [],
    mode: 'delivery',
    deliveryRules: {
      ...DEFAULT_DELIVERY_RULES,
      checkers: staleRule,
    },
    referenceDate: refDate,
  });

  assert.equal(result.anyRuleStale, true);
  assert.equal(result.winner?.isRuleStale, true);
});
