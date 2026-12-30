import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatMultiBuyLabel,
  inferCardFromPromoText,
  normalizeCataloguePromoItem,
} from './promoNormalizer';
import {
  compareOffersByValue,
  computeProductCostForQty,
  getEffectiveUnitCost,
  getSingleUnitPrice,
  indexCatalogue,
  indexSplitCatalogue,
  searchSingleItemComparison,
} from './matcher';
import {describePricingConditions} from './honestComparison';
import {buildDailyContentPack, getOfferPriceTruth} from './dailyContentPack';
import type {
  IndexedProduct,
  RawCatalogueItem,
  RawCataloguePayload,
  ShopKey,
  ShopMeta,
} from '../types/grocery';

const DU_TOITSKLOOF_RAW: RawCatalogueItem = {
  name: 'Du Toitskloof Sauvignon Blanc Bottle 750ml',
  price: 127.48,
  multiBuy: {
    qty: 2,
    bundlePrice: 127.48,
    singlePrice: 84.99,
    note: 'Buy 2 Du Toitskloof Wine Bottle 750ml And Save 25% (Xtra Savings Members)',
  },
  combo: {
    packQty: 2,
    singleEst: 169.98,
    note: 'Buy 2 Du Toitskloof Wine Bottle 750ml And Save 25% (Xtra Savings Members)',
  },
  image_url: 'https://example.com/dutoitskloof.jpg',
  validUntil: '2026-12-28',
};

const BABALAS_RAW: RawCatalogueItem = {
  name: 'Babalas Rescue+ Original Flavour 13.4g',
  price: 30,
  multiBuy: {
    qty: 2,
    bundlePrice: 30,
    singlePrice: 19.99,
    note: 'Buy 2 Babalas Rescue+ Original Flavour 13.4g For R30 (Xtra Savings Members)',
  },
  combo: {
    packQty: 2,
    singleEst: 39.98,
    note: 'Buy 2 Babalas Rescue+ Original Flavour 13.4g For R30 (Xtra Savings Members)',
  },
  image_url: 'https://example.com/babalas.jpg',
  validUntil: '2026-12-28',
};

function makePayload(
  overrides: Partial<RawCataloguePayload['shops']>
): RawCataloguePayload {
  const empty = {validFrom: '2026-12-10', validUntil: '2026-12-28', items: []};
  return {
    updated: '2026-12-18',
    shops: {
      checkers: overrides.checkers ?? empty,
      pnp: overrides.pnp ?? empty,
      shoprite: overrides.shoprite ?? empty,
      spar: overrides.spar ?? empty,
      woolworths: overrides.woolworths ?? empty,
      makro: overrides.makro ?? empty,
      dischem: overrides.dischem ?? empty,
      clicks: overrides.clicks ?? empty,
      takealot: overrides.takealot ?? empty,
    },
  };
}

function makeAllShopMetas(
  overrides: Partial<Record<ShopKey, ShopMeta>>
): Record<ShopKey, ShopMeta> {
  const empty: ShopMeta = {validFrom: '2026-12-10', validUntil: '2026-12-28', itemCount: 0};
  return {
    checkers: overrides.checkers ?? empty,
    pnp: overrides.pnp ?? empty,
    shoprite: overrides.shoprite ?? empty,
    spar: overrides.spar ?? empty,
    woolworths: overrides.woolworths ?? empty,
    makro: overrides.makro ?? empty,
    dischem: overrides.dischem ?? empty,
    clicks: overrides.clicks ?? empty,
    takealot: overrides.takealot ?? empty,
  };
}

test('Du Toitskloof Sauvignon Blanc 750ml is marked as Xtra Savings card deal and priced correctly', () => {
  const normalized = normalizeCataloguePromoItem(DU_TOITSKLOOF_RAW, 'checkers');
  assert.equal(normalized.card, 'xtra');
  assert.equal(normalized.price, 127.48);

  const {products} = indexCatalogue(
    makePayload({
      checkers: {
        validFrom: '2026-12-10',
        validUntil: '2026-12-28',
        items: [DU_TOITSKLOOF_RAW],
      },
      pnp: {
        validFrom: '2026-12-10',
        validUntil: '2026-12-28',
        items: [{name: 'Du Toitskloof Sauvignon Blanc 750ml', price: 79.99}],
      },
    }),
    'network'
  );
  const checkersWine = products.find((p) => p.store === 'checkers')!;
  const pnpWine = products.find((p) => p.store === 'pnp')!;

  assert.equal(checkersWine.card, 'xtra');

  // Display label everywhere
  assert.equal(
    formatMultiBuyLabel(checkersWine.multiBuy!, checkersWine.card, checkersWine.store),
    'Any 2 for R127.48 with Xtra Savings'
  );
  const pricingNoCard = describePricingConditions(checkersWine, []);
  assert.equal(pricingNoCard.multiBuyLabel, 'Any 2 for R127.48 with Xtra Savings');
  assert.equal(pricingNoCard.hasCardOffer, true);
  assert.equal(pricingNoCard.cardApplied, false);

  const pricingWithCard = describePricingConditions(checkersWine, ['xtra']);
  assert.equal(pricingWithCard.multiBuyLabel, 'Any 2 for R127.48 with Xtra Savings');
  assert.equal(pricingWithCard.cardApplied, true);

  // Quantity 1 ALWAYS charges single price (R84.99), even with Xtra Savings ticked
  assert.equal(getSingleUnitPrice(checkersWine, []), 84.99);
  assert.equal(getSingleUnitPrice(checkersWine, ['xtra']), 84.99);
  assert.deepEqual(computeProductCostForQty(checkersWine, 1, ['xtra']), {
    cost: 84.99,
    cardSaved: 0,
    potentialCardSaving: 0,
    multiBuyApplied: false,
  });

  // Quantity 2 uses member bundle (R127.48) ONLY when Xtra Savings is ticked
  assert.deepEqual(computeProductCostForQty(checkersWine, 2, ['xtra']), {
    cost: 127.48,
    cardSaved: 42.5,
    potentialCardSaving: 0,
    multiBuyApplied: true,
  });
  assert.deepEqual(computeProductCostForQty(checkersWine, 2, []), {
    cost: 169.98,
    cardSaved: 0,
    potentialCardSaving: 42.5,
    multiBuyApplied: false,
  });

  // "Cheapest" comparison uses member price only when card is ticked
  assert.ok(compareOffersByValue(checkersWine, pnpWine, ['xtra']) < 0);
  assert.ok(compareOffersByValue(checkersWine, pnpWine, []) > 0);
  assert.ok(
    getEffectiveUnitCost(checkersWine, ['xtra']) < getEffectiveUnitCost(checkersWine, [])
  );

  const cmpWithCard = searchSingleItemComparison('Du Toitskloof Sauvignon Blanc 750ml', products, ['xtra']);
  const cmpNoCard = searchSingleItemComparison('Du Toitskloof Sauvignon Blanc 750ml', products, []);
  assert.ok(cmpWithCard && cmpNoCard);
  assert.equal(cmpWithCard.perStore[0].store, 'checkers');
  assert.equal(cmpNoCard.perStore[0].store, 'pnp');

  // Daily post price truth
  const truth = getOfferPriceTruth(checkersWine, null);
  assert.equal(truth.displayPrice, 84.99);
  assert.equal(truth.isCardPrice, true);
  assert.equal(truth.priceLabel, 'Any 2 for R127.48 with Xtra Savings');
  assert.match(truth.multiBuyNote || '', /Any 2 for R127\.48 with Xtra Savings/);

  // Daily pack caption check using a qualifying pantry member multi-buy item
  const captionProduct: IndexedProduct = {
    ...checkersWine,
    id: 'checkers-mb-caption',
    name: 'Koo Baked Beans in Tomato Sauce 410g',
    lowerName: 'koo baked beans in tomato sauce 410g',
    normalizedKey: 'koo baked beans in tomato sauce 410g',
    category: 'pantry',
    price: 30,
    cardPrice: 30,
    card: 'xtra',
    wasPrice: 24.99,
    multiBuy: {
      qty: 2,
      bundlePrice: 30,
      singlePrice: 19.99,
      note: 'Buy 2 For R30 (Xtra Savings Members)',
    },
    combo: {
      ...checkersWine.combo,
      detailText: 'Was R24.99 each | Buy 2 For R30 (Xtra Savings Members)',
    },
  };
  const pack = buildDailyContentPack([captionProduct], null, {todayIso: '2026-12-18'});
  const readyCard = pack.find((c) => c.status === 'ready');
  assert.ok(readyCard, 'Expected ready daily pack card for member multi-buy pantry deal');
  for (const caption of Object.values(readyCard.captions)) {
    assert.match(caption, /Any 2 for R30\.00 with Xtra Savings/);
  }
});

test('Babalas Rescue+ 13.4g is marked as Xtra Savings card deal and priced correctly', () => {
  const normalized = normalizeCataloguePromoItem(BABALAS_RAW, 'checkers');
  assert.equal(normalized.card, 'xtra');
  assert.equal(normalized.price, 30);

  const {products} = indexCatalogue(
    makePayload({
      checkers: {
        validFrom: '2026-12-10',
        validUntil: '2026-12-28',
        items: [BABALAS_RAW],
      },
    }),
    'network'
  );
  const babalas = products[0];
  assert.equal(babalas.card, 'xtra');

  assert.equal(
    describePricingConditions(babalas, []).multiBuyLabel,
    'Any 2 for R30.00 with Xtra Savings'
  );

  // Quantity 1 = single price R19.99 both with and without card
  assert.equal(getSingleUnitPrice(babalas, []), 19.99);
  assert.equal(getSingleUnitPrice(babalas, ['xtra']), 19.99);
  assert.equal(computeProductCostForQty(babalas, 1, ['xtra']).cost, 19.99);
  assert.equal(computeProductCostForQty(babalas, 1, []).cost, 19.99);

  // Quantity 2 = R30 with Xtra Savings, R39.98 without
  assert.equal(computeProductCostForQty(babalas, 2, ['xtra']).cost, 30);
  assert.equal(computeProductCostForQty(babalas, 2, ['xtra']).multiBuyApplied, true);
  assert.equal(computeProductCostForQty(babalas, 2, []).cost, 39.98);
  assert.equal(computeProductCostForQty(babalas, 2, []).multiBuyApplied, false);

  // Quantity 3 = R30 + R19.99 with Xtra Savings, 3 * R19.99 without
  assert.equal(computeProductCostForQty(babalas, 3, ['xtra']).cost, 49.99);
  assert.equal(computeProductCostForQty(babalas, 3, []).cost, 59.97);

  // Daily post price truth
  const truth = getOfferPriceTruth(babalas, null);
  assert.equal(truth.displayPrice, 19.99);
  assert.equal(truth.isCardPrice, true);
  assert.equal(truth.priceLabel, 'Any 2 for R30.00 with Xtra Savings');

  // Split compact index preserves inferred card key
  const {products: splitProducts} = indexSplitCatalogue(
    {
      v: 13,
      updated: '2026-12-18',
      totalItems: 1,
      shops: makeAllShopMetas({
        checkers: {validFrom: '2026-12-10', validUntil: '2026-12-28', itemCount: 1},
      }),
      stores: ['checkers'],
      categories: ['health'],
      categoryCounts: {health: 1} as Record<import('../types/grocery').CategoryKey, number>,
      rows: [
        [
          0,
          0,
          0,
          BABALAS_RAW.name,
          30,
          {
            c: 'xtra',
            mb: {q: 2, bp: 30, sp: 19.99},
            vu: '2026-12-28',
          },
        ],
      ],
    },
    'network'
  );
  assert.equal(splitProducts[0].card, 'xtra');
  assert.equal(
    describePricingConditions(splitProducts[0], []).multiBuyLabel,
    'Any 2 for R30.00 with Xtra Savings'
  );
});

test('infers card deals for every shop (PnP Smart Price, Woolworths MyDifference, Dis-Chem members, Makro, Clicks)', () => {
  // PnP Smart Price
  const pnp = normalizeCataloguePromoItem(
    {
      name: 'Glenlivet 18yo Single Malt Scotch Whisky 750ml',
      price: 1999.99,
      combo: {packQty: 1, note: '1 For R1 799.99 (Smart Price)'},
    },
    'pnp'
  );
  assert.equal(pnp.card, 'smart_shopper');

  // Woolworths MyDifference multi-buy
  const ww = normalizeCataloguePromoItem(
    {
      name: 'Double Cream Plain Yoghurt 1 kg',
      price: 106,
      multiBuy: {
        qty: 2,
        bundlePrice: 106,
        singlePrice: 59.99,
        note: 'Buy 2 For R106 Double Cream Plain Yoghurt 1Kg | Mydifference: Buy 2 For R104 Double Cream Plain Yoghurt 1 Kg',
      },
    },
    'woolworths'
  );
  assert.equal(ww.card, 'wrewards');
  assert.equal(
    formatMultiBuyLabel(ww.multiBuy!, ww.card, 'woolworths'),
    'Any 2 for R106.00 with WRewards'
  );

  // Dis-Chem members note keeps price untouched while tagging Better Rewards
  const dischem = normalizeCataloguePromoItem(
    {
      name: 'La Roche Posay Anthelios Uvmune 400 Fluide Invisible Spf50+ 50ml',
      price: 302.39,
      combo: {packQty: 1, note: '20% Off for members | Save 10% or more at checkout'},
    },
    'dischem'
  );
  assert.equal(dischem.card, 'better_rewards');
  assert.equal(dischem.price, 302.39);
  assert.equal(dischem.multiBuy, undefined);

  // Makro / Clicks generic member inference
  assert.equal(inferCardFromPromoText('makro', 'Member price only'), 'mcard');
  assert.equal(inferCardFromPromoText('clicks', 'ClubCard members save'), 'clubcard');
  assert.equal(inferCardFromPromoText('shoprite', 'Buy 2 for R20 (Xtra Savings)'), 'xtra');
  assert.equal(inferCardFromPromoText('spar', 'Buy 2 for R20'), null);
});

test('Checkers single-unit Xtra Savings items charge non-cardholders the regular price', () => {
  const ribsRaw: RawCatalogueItem = {
    name: 'Ready To Braai Sweet & Sticky Asian-Style Pork Ribs 750g',
    price: 149.99,
    card: 'xtra',
    validUntil: '2027-02-14',
    combo: {
      packQty: 1,
      singleEst: 169.99,
      note: 'Now R149.99 (Xtra Savings Members)',
    },
  };
  const normalized = normalizeCataloguePromoItem(ribsRaw, 'checkers');
  assert.equal(normalized.price, 169.99);
  assert.equal(normalized.cardPrice, 149.99);
  assert.equal(normalized.card, 'xtra');

  // Idempotent on second pass
  const second = normalizeCataloguePromoItem(normalized, 'checkers');
  assert.equal(second.price, 169.99);
  assert.equal(second.cardPrice, 149.99);

  // End-to-end pricing: non-cardholder pays R169.99, cardholder pays R149.99
  const {products} = indexCatalogue(
    makePayload({
      checkers: {
        validFrom: '2026-11-23',
        validUntil: '2026-12-25',
        items: [ribsRaw],
      },
    }),
    'network'
  );
  const ribs = products[0]!;
  assert.equal(getSingleUnitPrice(ribs, []), 169.99);
  assert.equal(getSingleUnitPrice(ribs, ['xtra']), 149.99);
  assert.deepEqual(computeProductCostForQty(ribs, 1, []), {
    cost: 169.99,
    cardSaved: 0,
    multiBuyApplied: false,
    potentialCardSaving: 20,
  });
  assert.deepEqual(computeProductCostForQty(ribs, 1, ['xtra']), {
    cost: 149.99,
    cardSaved: 20,
    multiBuyApplied: false,
    potentialCardSaving: 0,
  });

  // Woolworths dual-tier ALL CUSTOMERS / MYDIFFERENCE multi-buy note is left untouched
  const wwGammon: RawCatalogueItem = {
    name: 'Sliced Beech Wood Smoked Gammon 250 g',
    price: 62.99,
    card: 'wrewards',
    combo: {
      packQty: 1,
      singleEst: 89.99,
      note: 'ALL CUSTOMERS: Buy any 2 Save 20% All Gammons & Festive Hampers | MYDIFFERENCE PLUS: Buy any 2 Save 30% All Gammons & Festive Hampers',
    },
  };
  const wwOut = normalizeCataloguePromoItem(wwGammon, 'woolworths');
  assert.equal(wwOut.price, 62.99);
  assert.equal(wwOut.cardPrice, undefined);
});

