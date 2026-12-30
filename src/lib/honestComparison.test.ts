import assert from 'node:assert/strict';
import {describe, it} from 'node:test';
import {
  buildWrongPriceReportPrefill,
  countStoresWithOffers,
  describePricingConditions,
  formatCheapestQualifier,
  formatCurrentSpecialsCount,
  formatPackUnitPrice,
  getMatchPrecisionBadge,
  getSingleStoreMessage,
  hasDifferingPackSizes,
  sortComparisonProducts,
} from './honestComparison';
import {computeUnitPrice, parseSize} from './matcher';
import type {CatalogueMeta, IndexedProduct} from '../types/grocery';

function makeProduct(overrides: Partial<IndexedProduct> = {}): IndexedProduct {
  const name = overrides.name ?? 'Selati Brown Sugar 2kg';
  const price = overrides.price ?? 44.99;
  const cardPrice = overrides.cardPrice ?? price;
  const size = overrides.size ?? parseSize(name);
  const multiBuy = overrides.multiBuy ?? null;
  const unitPrice =
    overrides.unitPrice ??
    computeUnitPrice(name, price, cardPrice, size, multiBuy, overrides.packCount ?? null);

  return {
    id: overrides.id ?? `${overrides.store ?? 'checkers'}:${name}`,
    name,
    lowerName: name.toLowerCase(),
    normalizedKey: name.toLowerCase(),
    price,
    cardPrice,
    card: overrides.card ?? null,
    store: overrides.store ?? 'checkers',
    category: overrides.category ?? 'pantry',
    aisleKey: 'pantry-baking-spreads',
    aisle: 'Baking, Sugar & Spreads',
    size,
    combo: overrides.combo ?? {
      isCombo: false,
      packQty: 1,
      unitPrice: price,
      saving: 0,
      bestChoice: 'single',
      badgeText: '',
      detailText: '',
    },
    multiBuy,
    unitPrice,
    unitDisplay: unitPrice?.display ?? '',
    packCount: overrides.packCount ?? size?.packCount ?? null,
    url: 'https://www.checkers.co.za',
    validUntil: overrides.validUntil,
  };
}

describe('honestComparison rules', () => {
  it('qualifies Cheapest with "among current specials" and store validUntil date', () => {
    const meta: CatalogueMeta = {
      updated: '2026-12-13',
      lastSyncedAt: Date.now(),
      source: 'network',
      shops: {
        checkers: {validFrom: '2026-12-01', validUntil: '2026-12-20', itemCount: 100},
        pnp: {validFrom: '2026-12-01', validUntil: '2026-12-21', itemCount: 100},
        shoprite: {validFrom: '2026-12-01', validUntil: '2026-12-20', itemCount: 100},
        spar: {validFrom: '2026-12-01', validUntil: '2026-12-20', itemCount: 100},
        woolworths: {validFrom: '2026-12-01', validUntil: '2026-12-20', itemCount: 100},
        makro: {validFrom: '2026-12-01', validUntil: '2026-12-20', itemCount: 100},
        dischem: {validFrom: '2026-12-01', validUntil: '2026-12-20', itemCount: 100},
        clicks: {validFrom: '2026-12-01', validUntil: '2026-12-20', itemCount: 100},
        takealot: {validFrom: '2026-12-01', validUntil: '2026-12-20', itemCount: 0},
      },
    };
    const info = formatCheapestQualifier(makeProduct({store: 'checkers'}), meta);
    assert.equal(info.label, 'Cheapest');
    assert.equal(info.qualifier, 'among current specials');
    assert.equal(info.validToLabel, 'Valid to 20 Dec');
    assert.equal(info.summary, 'Cheapest among current specials · Valid to 20 Dec');
  });

  it('labels non-exact size/name matches as Similar item with size shown', () => {
    const exact = getMatchPrecisionBadge(
      'Selati Brown Sugar 2kg',
      makeProduct({name: 'Selati Brown Sugar 2kg'})
    );
    assert.equal(exact.kind, 'exact');
    assert.equal(exact.label, 'Exact match');

    const diffSize = getMatchPrecisionBadge(
      'Selati Brown Sugar 2kg',
      makeProduct({name: 'Selati Brown Sugar 1kg'})
    );
    assert.equal(diffSize.kind, 'similar');
    assert.equal(diffSize.label, 'Similar item · 1kg');

    const diffBrand = getMatchPrecisionBadge(
      'Selati Brown Sugar 2kg',
      makeProduct({name: 'Huletts Golden Brown Sugar Caramelised 2kg'})
    );
    assert.equal(diffBrand.kind, 'similar');
    assert.match(diffBrand.label, /^Similar item/);
  });

  it('reports single-store specials without claiming a winner over competitors', () => {
    const count = countStoresWithOffers({
      woolworths: [makeProduct({store: 'woolworths'})],
      checkers: [],
    });
    assert.equal(count, 1);
    assert.equal(
      getSingleStoreMessage('woolworths'),
      'Only Woolworths has this on special right now'
    );
  });

  it('compares unit prices accurately and sorts by unit price when pack sizes differ', () => {
    const small = makeProduct({
      id: 'pnp:500g',
      store: 'pnp',
      name: 'Koo Baked Beans 400g',
      price: 16.0,
    });
    const large = makeProduct({
      id: 'makro:800g',
      store: 'makro',
      name: 'Koo Baked Beans 800g',
      price: 24.0,
    });

    assert.equal(hasDifferingPackSizes([small, large]), true);
    assert.equal(formatPackUnitPrice(small, []).label, 'R4.00 per 100g');
    assert.equal(formatPackUnitPrice(large, []).label, 'R3.00 per 100g');

    const byShelf = sortComparisonProducts([small, large], [], 'price');
    assert.equal(byShelf[0].id, small.id);

    const byUnit = sortComparisonProducts([small, large], [], 'unitPrice');
    assert.equal(byUnit[0].id, large.id);
  });

  it('separates loyalty card price and multi-buy price cleanly from plain shelf price', () => {
    const item = makeProduct({
      store: 'checkers',
      name: 'Koo Baked Beans 410g',
      price: 19.99,
      cardPrice: 15.99,
      card: 'xtra',
      multiBuy: {
        qty: 2,
        bundlePrice: 40,
        singlePrice: 22.99,
      },
    });

    const withoutCard = describePricingConditions(item, []);
    assert.equal(withoutCard.shelfPriceText, 'R19.99');
    assert.equal(withoutCard.hasCardOffer, true);
    assert.equal(withoutCard.cardPriceLabel, 'Xtra Savings card price');
    assert.equal(withoutCard.cardPriceText, 'R15.99');
    assert.equal(withoutCard.cardApplied, false);
    assert.equal(withoutCard.effectiveDisplayPriceText, 'R19.99');
    assert.equal(withoutCard.multiBuyLabel, 'Any 2 for R40.00 with Xtra Savings');

    const withCard = describePricingConditions(item, ['xtra']);
    assert.equal(withCard.cardApplied, true);
    assert.equal(withCard.effectiveDisplayPriceText, 'R15.99');
  });

  it('formats current specials copy without saying weekly specials', () => {
    assert.equal(formatCurrentSpecialsCount(36589), '36 589 current specials');
  });

  it('builds a prefilled FeedbackPrefill for Report wrong price', () => {
    const item = makeProduct({
      store: 'pnp',
      name: 'Clover Full Cream Milk 2L',
      price: 34.99,
      validUntil: '2026-12-22',
    });
    const prefill = buildWrongPriceReportPrefill(item, 'buddy', 'Shelf tag says R37.99');
    assert.equal(prefill.category, 'bug');
    assert.equal(prefill.page, 'buddy');
    assert.match(prefill.summary || '', /Wrong price: Clover Full Cream Milk 2L/);
    assert.match(prefill.details || '', /Pick n Pay/);
    assert.match(prefill.details || '', /R34\.99/);
    assert.match(prefill.details || '', /2026-12-22/);
  });
});
