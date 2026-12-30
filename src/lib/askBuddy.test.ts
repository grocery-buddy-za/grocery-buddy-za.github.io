import assert from 'node:assert/strict';
import {describe, it} from 'node:test';
import {
  ASK_BUDDY_DAILY_LIMIT,
  buildCatalogueSnapshotFromRaw,
  DailyAskLimiter,
  executeCheapestBasket,
  executeCompareUnitPrice,
  executeExplainFeature,
  executeGetSpecials,
  executeSearchProducts,
  extractRandAmounts,
  guardAskBuddyResponse,
  type ToolExecutionContext,
} from '../../server/askBuddy';
import type {RawCataloguePayload} from '../types/grocery';

function makeFixtureCtx(): ToolExecutionContext {
  const raw: RawCataloguePayload = {
    updated: '2026-12-18',
    shops: {
      checkers: {
        validFrom: '2026-12-01',
        validUntil: '2099-12-31',
        items: [
          {
            name: 'Clover Full Cream Milk 2L',
            price: 39.99,
            cardPrice: 34.99,
            card: 'xtra',
          },
          {
            name: 'Albany Superior White Bread 700g',
            price: 18.99,
          },
          {
            name: 'Expired Promo Milk 2L',
            price: 12.99,
            validUntil: '2020-01-01',
          },
        ],
      },
      pnp: {
        validFrom: '2026-12-01',
        validUntil: '2099-12-31',
        items: [
          {
            name: 'Clover Full Cream Milk 2L',
            price: 37.99,
            cardPrice: 35.99,
            card: 'smart_shopper',
          },
          {
            name: 'Albany Superior White Bread 700g',
            price: 17.5,
          },
          {
            name: 'Clover Full Cream Milk 1L',
            price: 21.99,
          },
        ],
      },
      spar: {
        validFrom: '2026-12-01',
        validUntil: '2099-12-31',
        items: [
          {
            name: 'SPAR Full Cream Milk 2L',
            price: 33.99,
          },
        ],
      },
      shoprite: {validFrom: '2026-12-01', validUntil: '2099-12-31', items: []},
      woolworths: {validFrom: '2026-12-01', validUntil: '2099-12-31', items: []},
      makro: {validFrom: '2026-12-01', validUntil: '2099-12-31', items: []},
      dischem: {validFrom: '2026-12-01', validUntil: '2099-12-31', items: []},
      clicks: {validFrom: '2026-12-01', validUntil: '2099-12-31', items: []},
      takealot: {validFrom: '2026-12-01', validUntil: '2099-12-31', items: []},
    },
  };

  const snapshot = buildCatalogueSnapshotFromRaw(raw, 123456);
  return {
    snapshot,
    seenProducts: new Map(),
    allowedAmounts: new Set(),
  };
}

describe('Ask Buddy tool executors', () => {
  it('search_products returns in-date matches only and adds SPAR notice', () => {
    const ctx = makeFixtureCtx();
    const res = executeSearchProducts(ctx, {query: 'milk 2l', limit: 8});
    assert.ok(res.items.length >= 2);
    assert.equal(
      res.items.some((i) => i.name.includes('Expired Promo')),
      false
    );
    const sparItem = res.items.find((i) => i.storeKey === 'spar');
    assert.ok(sparItem);
    assert.match(String(sparItem.note || ''), /SPAR2U/i);
    assert.ok(ctx.allowedAmounts.has(33.99));
  });

  it('search_products respects shop and maxPrice filters', () => {
    const ctx = makeFixtureCtx();
    const res = executeSearchProducts(ctx, {
      query: 'milk',
      shop: 'checkers',
      maxPrice: 36,
    });
    assert.equal(res.items.length, 1);
    assert.equal(res.items[0].storeKey, 'checkers');
    assert.equal(res.items[0].cardPrice, 34.99);
  });

  it('cheapest_basket computes per-shop totals and split saving', () => {
    const ctx = makeFixtureCtx();
    const res = executeCheapestBasket(ctx, {
      items: [
        {text: 'clover full cream milk 2l', qty: 1},
        {text: 'albany superior white bread 700g', qty: 1},
      ],
    });
    assert.ok('cheapestShop' in res && res.cheapestShop);
    if (!('cheapestShop' in res) || !res.cheapestShop) {
      throw new Error('Expected cheapestShop result');
    }
    // PnP: 35.99 + 17.50 = 53.49; Checkers: 34.99 + 18.99 = 53.98; Mix: 33.99 (SPAR) + 17.50 (PnP) = 51.49
    assert.equal(res.cheapestShop.storeKey, 'pnp');
    assert.equal(res.mixTotal, 51.49);
    assert.equal(res.splitSaving, 2);
    assert.ok(ctx.allowedAmounts.has(51.49));
  });

  it('get_specials prioritises loyalty savings and excludes expired items', () => {
    const ctx = makeFixtureCtx();
    const res = executeGetSpecials(ctx, {limit: 5});
    assert.ok(res.items.length > 0);
    assert.equal(
      res.items.some((i) => i.name.includes('Expired Promo')),
      false
    );
    // Biggest saving is Checkers Clover Milk (39.99 -> 34.99 = R5.00 saving)
    assert.equal(res.items[0].storeKey, 'checkers');
    assert.equal(res.items[0].saving, 5);
  });

  it('compare_unit_price sorts cheapest per unit first', () => {
    const ctx = makeFixtureCtx();
    const search = executeSearchProducts(ctx, {query: 'clover full cream milk', limit: 8});
    const ids = search.items.map((i) => i.productId);
    const compared = executeCompareUnitPrice(ctx, {productIds: ids});
    assert.ok(compared.items.length >= 2);
    assert.ok(compared.bestValueProductId);
    const first = compared.items[0];
    const last = compared.items[compared.items.length - 1];
    assert.ok((first.unitCost ?? Infinity) <= (last.unitCost ?? Infinity));
  });

  it('explain_feature returns static FAQ guidance', () => {
    const found = executeExplainFeature({topic: 'stokvel'});
    assert.equal(found.found, true);
    assert.match(String(found.entry?.summary || ''), /never handles money/i);

    const missing = executeExplainFeature({topic: 'teleportation'});
    assert.equal(missing.found, false);
    assert.ok(missing.availableTopics.length >= 5);
  });
});

describe('Ask Buddy Rand-amount and cardId guard', () => {
  it('extractRandAmounts parses varied Rand formats', () => {
    assert.deepEqual(
      extractRandAmounts('Costs R12, R 12.50, R1 234.56, R1,234.50, 45 rand, 19.99 rands.'),
      [12, 12.5, 1234.56, 1234.5, 45, 19.99]
    );
  });

  it('keeps valid grounded reply and drops unknown cardIds', () => {
    const ctx = makeFixtureCtx();
    const search = executeSearchProducts(ctx, {query: 'clover milk 2l', limit: 2});
    const validId = search.items[0].productId;
    const price = search.items[0].cardPrice;

    const guarded = guardAskBuddyResponse({
      rawText: `Clover Full Cream Milk 2L is R${price.toFixed(2)} at ${search.items[0].shop}.`,
      rawCardIds: [validId, 'invented-product-id-999'],
      rawFollowUps: ['Compare unit price'],
      seenProducts: ctx.seenProducts,
      allowedAmounts: ctx.allowedAmounts,
      applyFallbackIfInvalid: true,
    });

    assert.equal(guarded.valid, true);
    assert.equal(guarded.usedFallback, false);
    assert.equal(guarded.cards.length, 1);
    assert.equal(guarded.cards[0].id, validId);
    assert.deepEqual(guarded.droppedCardIds, ['invented-product-id-999']);
  });

  it('flags invented Rand amounts and falls back safely', () => {
    const ctx = makeFixtureCtx();
    const search = executeSearchProducts(ctx, {query: 'clover milk 2l', limit: 2});
    const validId = search.items[0].productId;

    const firstCheck = guardAskBuddyResponse({
      rawText: 'You can grab it for R9.99 today!',
      rawCardIds: [validId],
      rawFollowUps: [],
      seenProducts: ctx.seenProducts,
      allowedAmounts: ctx.allowedAmounts,
      applyFallbackIfInvalid: false,
    });
    assert.equal(firstCheck.valid, false);
    assert.deepEqual(firstCheck.invalidAmounts, [9.99]);

    const fallbackCheck = guardAskBuddyResponse({
      rawText: 'Still R9.99!',
      rawCardIds: [validId],
      rawFollowUps: [],
      seenProducts: ctx.seenProducts,
      allowedAmounts: ctx.allowedAmounts,
      applyFallbackIfInvalid: true,
    });
    assert.equal(fallbackCheck.valid, false);
    assert.equal(fallbackCheck.usedFallback, true);
    assert.equal(fallbackCheck.text, "Here's what I found:");
    assert.equal(fallbackCheck.cards.length, 1);
  });
});

describe('DailyAskLimiter', () => {
  it('enforces 20 questions per client per day and resets next day', () => {
    let day = '2026-12-19';
    const limiter = new DailyAskLimiter({
      maxPerDay: ASK_BUDDY_DAILY_LIMIT,
      getDayKey: () => day,
    });

    for (let i = 1; i <= ASK_BUDDY_DAILY_LIMIT; i++) {
      const res = limiter.consume('client-a');
      assert.equal(res.allowed, true);
      assert.equal(res.remaining, ASK_BUDDY_DAILY_LIMIT - i);
    }

    const blocked = limiter.consume('client-a');
    assert.equal(blocked.allowed, false);
    assert.equal(blocked.remaining, 0);

    // Another client still has full quota
    assert.equal(limiter.consume('client-b').allowed, true);

    // Next day resets
    day = '2026-12-20';
    const reset = limiter.consume('client-a');
    assert.equal(reset.allowed, true);
    assert.equal(reset.remaining, ASK_BUDDY_DAILY_LIMIT - 1);
  });
});
