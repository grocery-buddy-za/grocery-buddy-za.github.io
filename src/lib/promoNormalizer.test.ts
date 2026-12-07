import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createEmptyPromoStats,
  normalizeCataloguePromoItem,
} from './promoNormalizer';
import type {RawCatalogueItem} from '../types/grocery';

test('normalizes screenshot Shoprite Jaba Mild divided multi-buy & deduplicates note', () => {
  const stats = createEmptyPromoStats();
  const raw: RawCatalogueItem = {
    name: 'Jaba Mild Powdered Curry Stock 15g',
    price: 1,
    combo: {
      packQty: 1,
      singleEst: 1.99,
      note: 'Buy 5 For R5: Buy 5 Jaba Stock Powder 15g For R5 | Buy 5 Jaba Stock Powder 15g For R5',
    },
  };
  const out = normalizeCataloguePromoItem(raw, 'shoprite', stats);
  assert.equal(out.price, 5);
  assert.deepEqual(out.multiBuy, {
    qty: 5,
    bundlePrice: 5,
    singlePrice: 1.99,
    note: 'Buy 5 Jaba Stock Powder 15g For R5',
  });
  assert.equal(out.combo?.packQty, 5);
  assert.equal(out.combo?.singleEst, 9.95);
  assert.equal(out.combo?.note, 'Buy 5 Jaba Stock Powder 15g For R5');
  assert.equal(stats.multiBuyFixed, 1);
  assert.equal(stats.notesDeduplicated, 1);

  // Idempotent on second pass
  const again = normalizeCataloguePromoItem(out, 'shoprite');
  assert.deepEqual(again, out);
});

test('uses intermediate Now R<singlePromo> price on dual Shoprite Buy N For R + Now R deals', () => {
  const raw: RawCatalogueItem = {
    name: 'KOO Baked Beans in Tomato Sauce 400g',
    price: 14.5,
    combo: {
      packQty: 1,
      singleEst: 16.99,
      note: 'Buy 4 For R58: Buy 4 KOO Baked Beans in Tomato Sauce 400g For R58 | Now R15.99 | Buy 4 KOO Baked Beans in Tomato Sauce 400g For R58',
    },
  };
  const out = normalizeCataloguePromoItem(raw, 'shoprite');
  assert.equal(out.price, 58);
  assert.equal(out.multiBuy?.qty, 4);
  assert.equal(out.multiBuy?.bundlePrice, 58);
  assert.equal(out.multiBuy?.singlePrice, 15.99);
});

test('picks cheapest valid multi-buy when item has dual Buy N For R clauses', () => {
  const raw: RawCatalogueItem = {
    name: 'Top Class Coatings 200g',
    price: 14.5,
    combo: {
      packQty: 1,
      singleEst: 19.99,
      note: 'Buy 2 For R32: Buy 2 Top Class Coatings 200g For R32 | Buy 2 For R29: Buy 2 Top Class Coatings 200g For R29',
    },
  };
  const out = normalizeCataloguePromoItem(raw, 'shoprite');
  assert.equal(out.price, 29);
  assert.equal(out.multiBuy?.qty, 2);
  assert.equal(out.multiBuy?.bundlePrice, 29);
  assert.equal(out.multiBuy?.singlePrice, 19.99);
});

test('rejects inflated Buy N For R note when single price is cheaper', () => {
  const stats = createEmptyPromoStats();
  const peanuts: RawCatalogueItem = {
    name: "Kara Nichha's Peanuts 40g",
    price: 4.99,
    combo: {
      packQty: 1,
      singleEst: 4.99,
      note: 'Buy 5 For R40: Buy 5 For R40',
    },
  };
  const out1 = normalizeCataloguePromoItem(peanuts, 'shoprite', stats);
  assert.equal(out1.price, 4.99);
  assert.equal(out1.multiBuy, undefined);
  assert.equal(out1.combo, undefined);
  assert.equal(stats.inflatedMultiBuyDropped, 1);

  const smoothies: RawCatalogueItem = {
    name: 'Smoothies Supa 50 x 5g',
    price: 21.99,
    combo: {
      packQty: 1,
      singleEst: 34.99,
      note: 'Buy 2 For R65: Buy 2 Smoothies For R65 | Now R21.99',
    },
  };
  const out2 = normalizeCataloguePromoItem(smoothies, 'shoprite', stats);
  assert.equal(out2.price, 21.99);
  assert.equal(out2.multiBuy, undefined);
  assert.equal(out2.combo?.singleEst, 34.99);
  assert.equal(out2.combo?.note, 'Now R21.99');
});

test('converts Shoprite Buy 3 For 2 and Buy N & Save R notes to multiBuy', () => {
  const cordial: RawCatalogueItem = {
    name: 'Drink-O-Pop Raspberry Concentrated Cordial 200ml',
    price: 19.99,
    combo: {
      packQty: 1,
      singleEst: 19.99,
      note: 'Buy 3 For 2: Buy 2 Drink-O-Pop Concentrated Drink 200ml And Add 1 Free | Buy 2 Drink-O-Pop Concentrated Drink 200ml And Add 1 Free',
    },
  };
  const out1 = normalizeCataloguePromoItem(cordial, 'shoprite');
  assert.equal(out1.price, 39.98);
  assert.equal(out1.multiBuy?.qty, 3);
  assert.equal(out1.multiBuy?.bundlePrice, 39.98);
  assert.equal(out1.multiBuy?.singlePrice, 19.99);

  const spice: RawCatalogueItem = {
    name: 'Robertsons Chicken Spice Refill 168g',
    price: 34.99,
    combo: {
      packQty: 1,
      singleEst: 34.99,
      note: 'Buy 2 & Save R10: Buy Any 2 Robertsons Spice Refill And Save R10 | Buy Any 2 Robertsons Spice Refill And Save R10',
    },
  };
  const out2 = normalizeCataloguePromoItem(spice, 'shoprite');
  assert.equal(out2.price, 59.98);
  assert.equal(out2.multiBuy?.qty, 2);
  assert.equal(out2.multiBuy?.bundlePrice, 59.98);
  assert.equal(out2.multiBuy?.singlePrice, 34.99);
});

test('ignores mixed Bundle Deal clauses while still extracting same-item Buy N For R', () => {
  const sauce: RawCatalogueItem = {
    name: 'ALL GOLD Tomato Sauce Bottle 700ml',
    price: 34.99,
    combo: {
      packQty: 1,
      singleEst: 39.99,
      note: 'Bundle Deal: Buy Any 3 Selected Grocery Items For R99 | Now R34.99 | Buy Any 3 Selected Grocery Items For R99',
    },
  };
  const out1 = normalizeCataloguePromoItem(sauce, 'shoprite');
  assert.equal(out1.price, 34.99);
  assert.equal(out1.multiBuy, undefined);
  assert.equal(
    out1.combo?.note,
    'Bundle Deal: Buy Any 3 Selected Grocery Items For R99 | Now R34.99'
  );

  const maggi: RawCatalogueItem = {
    name: 'Maggi Beef Flavoured 2 Minute Noodles 5 x 68g',
    price: 27,
    combo: {
      packQty: 1,
      singleEst: 41.99,
      note: 'Bundle Deal: Buy Any 3 Selected Grocery Items For R99 | Buy 2 For R54: Buy 2 Maggi 2 Minute Noodles 5 x 68g For R54 | Buy Any 3 Selected Grocery Items For R99 | Buy 2 Maggi 2 Minute Noodles 5 x 68g For R54',
    },
  };
  const out2 = normalizeCataloguePromoItem(maggi, 'shoprite');
  assert.equal(out2.price, 54);
  assert.equal(out2.multiBuy?.qty, 2);
  assert.equal(out2.multiBuy?.bundlePrice, 54);
  assert.equal(out2.multiBuy?.singlePrice, 41.99);
});

test('strips bogus higher Now R notes and clamps stale singleEst < price', () => {
  const stats = createEmptyPromoStats();
  const colgate: RawCatalogueItem = {
    name: 'Colgate Kids 50ml',
    price: 34.99,
    combo: {packQty: 1, singleEst: 34.99, note: 'Now R55'},
  };
  const out1 = normalizeCataloguePromoItem(colgate, 'shoprite', stats);
  assert.equal(out1.price, 34.99);
  assert.equal(out1.combo, undefined);
  assert.equal(stats.bogusNowStripped, 1);

  const wors: RawCatalogueItem = {
    name: 'Championship Boerewors Per KG',
    price: 124.99,
    combo: {packQty: 1, singleEst: 109.99},
  };
  const out2 = normalizeCataloguePromoItem(wors, 'shoprite', stats);
  assert.equal(out2.combo?.singleEst, 124.99);
  assert.equal(stats.singleEstClamped, 1);
});

test('normalizes Pick n Pay N For R, Smart Price, Buy N Save %, and Buy N Pay For P', () => {
  const pizza = normalizeCataloguePromoItem(
    {
      name: 'PnP Hawaiian Pizza 450g',
      price: 62.5,
      combo: {packQty: 1, singleEst: 84.99, note: '2 For R125.00'},
    },
    'pnp'
  );
  assert.equal(pizza.price, 125);
  assert.deepEqual(pizza.multiBuy, {
    qty: 2,
    bundlePrice: 125,
    singlePrice: 84.99,
    note: '2 For R125.00',
  });
  assert.equal(pizza.card, undefined);

  const whiskas = normalizeCataloguePromoItem(
    {
      name: 'Whiskas Multipack Fish In Jelly 12x85g',
      price: 130,
      combo: {
        packQty: 1,
        singleEst: 179.99,
        note: '2 For R260.00 (Smart Price)',
      },
    },
    'pnp'
  );
  assert.equal(whiskas.price, 260);
  assert.equal(whiskas.card, 'smart_shopper');
  assert.equal(whiskas.multiBuy?.singlePrice, 179.99);

  const litter = normalizeCataloguePromoItem(
    {
      name: 'Bob Martin Traditional Cat Litter 5kg',
      price: 64.99,
      combo: {
        packQty: 1,
        singleEst: 69.99,
        note: '1 For R64.99 (Smart Price)',
      },
    },
    'pnp'
  );
  assert.equal(litter.price, 69.99);
  assert.equal(litter.cardPrice, 64.99);
  assert.equal(litter.card, 'smart_shopper');
  assert.equal(litter.multiBuy, undefined);

  const popcorn = normalizeCataloguePromoItem(
    {
      name: 'PnP Handmade Popcorn Jewels 190g',
      price: 99.99,
      combo: {packQty: 1, singleEst: 99.99, note: 'Buy 2 Save 10%'},
    },
    'pnp'
  );
  assert.equal(popcorn.price, 179.98);
  assert.equal(popcorn.multiBuy?.qty, 2);
  assert.equal(popcorn.multiBuy?.singlePrice, 99.99);

  const pay2 = normalizeCataloguePromoItem(
    {
      name: 'PnP Bar Soap 175g',
      price: 15,
      combo: {
        packQty: 1,
        singleEst: 15,
        note: 'Buy 3, Pay For 2 (Smart Price)',
      },
    },
    'pnp'
  );
  assert.equal(pay2.price, 30);
  assert.equal(pay2.card, 'smart_shopper');
  assert.equal(pay2.multiBuy?.qty, 3);
  assert.equal(pay2.multiBuy?.singlePrice, 15);
});

test('leaves pharmacy stores (Clicks/Dis-Chem) and existing valid multiBuy rows untouched', () => {
  const clicks = normalizeCataloguePromoItem(
    {
      name: 'Clicks Cotton Pads 80s',
      price: 29.99,
      combo: {packQty: 1, singleEst: 29.99, note: '3 for 2 on selected'},
    },
    'clicks'
  );
  assert.equal(clicks.price, 29.99);
  assert.equal(clicks.multiBuy, undefined);

  const woolies: RawCatalogueItem = {
    name: 'WW Pasta 500g',
    price: 110,
    cardPrice: 105,
    card: 'wrewards',
    multiBuy: {qty: 2, bundlePrice: 110, singlePrice: 64.99},
  };
  assert.deepEqual(normalizeCataloguePromoItem(woolies, 'woolworths'), woolies);
});
