import test from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULT_APP_STATE, normalizeAppState} from './offlineDb';
import {
  computeProductCostForQty,
  getSingleUnitPrice,
  indexCatalogue,
  searchSingleItemComparison,
} from './matcher';
import {describePricingConditions} from './honestComparison';
import {getMemberCardPromptForProduct} from './cardPrompt';
import type {RawCataloguePayload} from '../types/grocery';

function makePayload(): RawCataloguePayload {
  const empty = {validFrom: '2026-12-10', validUntil: '2026-12-28', items: []};
  return {
    updated: '2026-12-18',
    shops: {
      checkers: {
        validFrom: '2026-12-10',
        validUntil: '2026-12-28',
        items: [
          {
            name: 'Nescafe Classic Coffee 200g',
            price: 129.99,
            cardPrice: 99.99,
            card: 'xtra',
          },
          {
            name: 'Du Toitskloof Sauvignon Blanc Bottle 750ml',
            price: 127.48,
            multiBuy: {
              qty: 2,
              bundlePrice: 127.48,
              singlePrice: 84.99,
              note: 'Buy 2 Du Toitskloof Wine Bottle 750ml And Save 25% (Xtra Savings Members)',
            },
          },
          {
            name: 'Plain Shelf Milk 2L',
            price: 34.99,
          },
        ],
      },
      pnp: {
        validFrom: '2026-12-10',
        validUntil: '2026-12-28',
        items: [{name: 'Nescafe Classic Coffee 200g', price: 114.99}],
      },
      shoprite: empty,
      spar: empty,
      woolworths: empty,
      makro: empty,
      dischem: {
        validFrom: '2026-12-10',
        validUntil: '2026-12-28',
        items: [
          {
            name: 'La Roche Posay Fluid 50ml',
            price: 302.39,
            combo: {packQty: 1, note: '20% Off for members'},
          },
        ],
      },
      clicks: empty,
      takealot: empty,
    },
  };
}

test('new shoppers start with no loyalty cards selected in offlineDb defaults', () => {
  assert.deepEqual(DEFAULT_APP_STATE.ownedCards, []);
  assert.deepEqual(DEFAULT_APP_STATE.promptedCards, []);

  // Legacy/empty payload without ownedCards defaults to []
  assert.deepEqual(normalizeAppState({}).ownedCards, []);
  assert.deepEqual(normalizeAppState(null).ownedCards, []);
  assert.deepEqual(normalizeAppState({ownedCards: undefined}).ownedCards, []);
});

test('normalizeAppState preserves existing users saved card selections and removals', () => {
  const custom = normalizeAppState({ownedCards: ['xtra', 'wrewards']});
  assert.deepEqual(custom.ownedCards, ['xtra', 'wrewards']);

  const allSelected = normalizeAppState({
    ownedCards: ['xtra', 'smart_shopper', 'wrewards', 'mcard', 'better_rewards', 'clubcard'],
  });
  assert.equal(allSelected.ownedCards?.length, 6);

  const explicitlyCleared = normalizeAppState({ownedCards: []});
  assert.deepEqual(explicitlyCleared.ownedCards, []);

  const withPrompted = normalizeAppState({promptedCards: ['xtra']});
  assert.deepEqual(withPrompted.promptedCards, ['xtra']);
});

test('default empty ownedCards shows member labels but excludes member prices from totals and cheapest', () => {
  const {products} = indexCatalogue(makePayload(), 'network');
  const coffee = products.find(
    (p) => p.store === 'checkers' && p.name === 'Nescafe Classic Coffee 200g'
  )!;
  const wine = products.find(
    (p) => p.store === 'checkers' && p.name.includes('Du Toitskloof')
  )!;

  // Omitting ownedCards MUST behave identically to []
  assert.equal(getSingleUnitPrice(coffee), 129.99);
  assert.equal(computeProductCostForQty(coffee, 1).cost, 129.99);
  assert.equal(computeProductCostForQty(wine, 2).cost, 169.98);

  // Member labels remain visible even before tapping "I have this card"
  const coffeePricing = describePricingConditions(coffee, []);
  assert.equal(coffeePricing.hasCardOffer, true);
  assert.equal(coffeePricing.cardApplied, false);
  assert.equal(coffeePricing.cardPriceText, 'R99.99');
  assert.equal(coffeePricing.effectiveDisplayPriceText, 'R129.99');

  const winePricing = describePricingConditions(wine, []);
  assert.equal(winePricing.multiBuyLabel, 'Any 2 for R127.48 with Xtra Savings');
  assert.equal(winePricing.hasCardOffer, true);
  assert.equal(winePricing.cardApplied, false);

  // "Cheapest" comparison defaults to shelf prices (PnP R114.99 beats Checkers shelf R129.99)
  const cmpDefault = searchSingleItemComparison('Nescafe Classic Coffee 200g', products);
  assert.ok(cmpDefault);
  assert.equal(cmpDefault.perStore[0].store, 'pnp');

  // After shopper taps "I have this card" ('xtra'), Checkers R99.99 wins cheapest and counts in totals
  const cmpWithCard = searchSingleItemComparison('Nescafe Classic Coffee 200g', products, ['xtra']);
  assert.ok(cmpWithCard);
  assert.equal(cmpWithCard.perStore[0].store, 'checkers');
  assert.equal(computeProductCostForQty(coffee, 1, ['xtra']).cost, 99.99);
  assert.equal(computeProductCostForQty(wine, 2, ['xtra']).cost, 127.48);
});

test('gently asks once when first adding an actionable member deal', () => {
  const {products} = indexCatalogue(makePayload(), 'network');
  const coffee = products.find(
    (p) => p.store === 'checkers' && p.name === 'Nescafe Classic Coffee 200g'
  )!;
  const wine = products.find(
    (p) => p.store === 'checkers' && p.name.includes('Du Toitskloof')
  )!;
  const plainMilk = products.find((p) => p.name === 'Plain Shelf Milk 2L')!;
  const dischemNoPriceDiff = products.find((p) => p.store === 'dischem')!;

  // First add of Xtra Savings single-item deal -> asks gently
  const p1 = getMemberCardPromptForProduct(coffee, [], []);
  assert.deepEqual(p1, {
    card: 'xtra',
    cardName: 'Xtra Savings',
    question: 'Do you have Xtra Savings?',
    actionLabel: 'I have this card',
  });

  // First add of Xtra Savings multi-buy -> asks gently
  const p2 = getMemberCardPromptForProduct(wine, [], []);
  assert.equal(p2?.question, 'Do you have Xtra Savings?');

  // Once prompted (even if dismissed), never ask again for that card
  assert.equal(getMemberCardPromptForProduct(coffee, [], ['xtra']), null);
  assert.equal(getMemberCardPromptForProduct(wine, [], ['xtra']), null);

  // If shopper already owns the card, never prompt
  assert.equal(getMemberCardPromptForProduct(coffee, ['xtra'], []), null);

  // Plain shelf item or note-only card tag without actionable discount -> never prompt
  assert.equal(getMemberCardPromptForProduct(plainMilk, [], []), null);
  assert.equal(getMemberCardPromptForProduct(dischemNoPriceDiff, [], []), null);
});
