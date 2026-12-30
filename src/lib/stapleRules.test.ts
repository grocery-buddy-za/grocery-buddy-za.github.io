import assert from 'node:assert/strict';
import test from 'node:test';
import {buildDraftMatchMapFromLabels} from './basketEstimate';
import {computeTierSnapshot, makeCatalogueProductKey} from './basketIndex';
import {
  indexCatalogue,
  matchShoppingList,
  searchSingleItemComparison,
} from './matcher';
import {
  getStapleRuleForBasketIndexId,
  isCompoundTrapForStaple,
  isSafeStapleSubstitute,
  STAPLE_RULES,
} from './stapleRules';
import type {
  IndexedProduct,
  RawCatalogueItem,
  RawCataloguePayload,
  ShopKey,
} from '../types/grocery';

function makeIndexed(items: Array<RawCatalogueItem & {store: ShopKey}>) {
  const shops = {
    checkers: {validFrom: '2026-12-01', validUntil: '2026-12-31', items: [] as RawCatalogueItem[]},
    pnp: {validFrom: '2026-12-01', validUntil: '2026-12-31', items: [] as RawCatalogueItem[]},
    shoprite: {validFrom: '2026-12-01', validUntil: '2026-12-31', items: [] as RawCatalogueItem[]},
    spar: {validFrom: '2026-12-01', validUntil: '2026-12-31', items: [] as RawCatalogueItem[]},
    woolworths: {validFrom: '2026-12-01', validUntil: '2026-12-31', items: [] as RawCatalogueItem[]},
    makro: {validFrom: '2026-12-01', validUntil: '2026-12-31', items: [] as RawCatalogueItem[]},
    dischem: {validFrom: '2026-12-01', validUntil: '2026-12-31', items: [] as RawCatalogueItem[]},
    clicks: {validFrom: '2026-12-01', validUntil: '2026-12-31', items: [] as RawCatalogueItem[]},
    takealot: {validFrom: '2026-12-01', validUntil: '2026-12-31', items: [] as RawCatalogueItem[]},
  };
  for (const {store, ...raw} of items) {
    shops[store].items.push(raw);
  }
  const payload: RawCataloguePayload = {updated: '2026-12-25', shops};
  return indexCatalogue(payload, 'cache');
}

function makeRaw(
  name: string,
  store: ShopKey,
  price: number,
  sourceCategory = ''
): RawCatalogueItem & {store: ShopKey} {
  return {
    name,
    store,
    price,
    sourceCategory,
    url: `https://example.com/${store}/${encodeURIComponent(name)}`,
  };
}

function byName(products: IndexedProduct[], name: string): IndexedProduct {
  const found = products.find((p) => p.name === name);
  assert.ok(found, `Expected indexed product named "${name}"`);
  return found;
}

test('eggs rejects boiled egg, egg mayo sandwich, candy, conditioner, toy, and vibrator', () => {
  const {products} = makeIndexed([
    makeRaw('Boiled Egg Single', 'checkers', 9.99, 'Food to Go'),
    makeRaw('PnP Egg Mayo Sandwich', 'pnp', 29.99, 'Deli'),
    makeRaw('MYSPAR Toasted Bacon & Egg Sandwich (1s)', 'spar', 34.99, 'Deli'),
    makeRaw('FANTASTICAL™ Multi Coloured Eggs 50 g', 'woolworths', 24.99, 'Sweets'),
    makeRaw('Colgate Classic egg Conditioner 350 ml', 'makro', 39.99, 'Haircare'),
    makeRaw('Kayleys Super Surprise Egg', 'dischem', 19.99, 'Toys'),
    makeRaw('Clicks Vibrating Eggs', 'clicks', 475, 'Wellness'),
    makeRaw('Eggbert Large Eggs 6 Pack', 'checkers', 24.99, 'Dairy & Eggs'),
    makeRaw('Eggbert Large Eggs 18 Pack', 'checkers', 59.99, 'Dairy & Eggs'),
    makeRaw('Eggs for Africa Medium Eggs 18 Pack', 'pnp', 49.99, 'Dairy & Eggs'),
  ]);

  const chk18 = byName(products, 'Eggbert Large Eggs 18 Pack');
  const pnp18 = byName(products, 'Eggs for Africa Medium Eggs 18 Pack');

  const list = matchShoppingList('eggs', products, []);
  assert.equal(list.missed.length, 0);
  assert.equal(list.needs[0].picks.checkers, chk18.id);
  assert.equal(list.needs[0].picks.pnp, pnp18.id);
  // Shops with only non-egg traps are missing, never filled
  assert.equal(list.needs[0].picks.spar, undefined);
  assert.equal(list.needs[0].picks.woolworths, undefined);
  assert.equal(list.needs[0].picks.makro, undefined);
  assert.equal(list.needs[0].picks.dischem, undefined);
  assert.equal(list.needs[0].picks.clicks, undefined);

  const single = searchSingleItemComparison('eggs', products, []);
  assert.ok(single);
  assert.equal(single.cheapestProduct?.id, pnp18.id);
  for (const store of single.perStore) {
    if (store.store === 'checkers') assert.equal(store.best?.id, chk18.id);
    else if (store.store === 'pnp') assert.equal(store.best?.id, pnp18.id);
    else assert.equal(store.best, null);
  }
});

test('sugar rejects sugar-free breath mints and blood sugar support supplements', () => {
  const {products} = makeIndexed([
    makeRaw("Dentalmate Papermints Microbreath Refreshers Sugar-free 24's", 'dischem', 19.99, 'Oral Care'),
    makeRaw('Manna Blood Sugar Support 60 Caplets', 'clicks', 189, 'Vitamins'),
    makeRaw('Huletts Icing Sugar 500g', 'checkers', 24.99, 'Baking'),
    makeRaw('Ritebrand White Sugar 500g', 'checkers', 15.99, 'Pantry'),
    makeRaw('Sugarfields Brown Sugar 2kg', 'checkers', 52.99, 'Pantry'),
    makeRaw('Huletts White Sugar 2kg', 'pnp', 54.99, 'Pantry'),
    makeRaw('Ritebrand White Sugar 2.5kg', 'shoprite', 58.99, 'Pantry'),
  ]);

  const chkBrown2 = byName(products, 'Sugarfields Brown Sugar 2kg');
  const pnpWhite2 = byName(products, 'Huletts White Sugar 2kg');

  const list = matchShoppingList('sugar', products, []);
  assert.equal(list.missed.length, 0);
  assert.equal(list.needs[0].picks.checkers, chkBrown2.id);
  assert.equal(list.needs[0].picks.pnp, pnpWhite2.id);
  // Shoprite only has 2.5kg while target comparison size is 2kg -> missing
  assert.equal(list.needs[0].picks.shoprite, undefined);
  assert.equal(list.needs[0].picks.dischem, undefined);
  assert.equal(list.needs[0].picks.clicks, undefined);

  const single = searchSingleItemComparison('sugar', products, []);
  assert.ok(single);
  assert.equal(single.cheapestProduct?.id, chkBrown2.id);
});

test('cooking oil rejects reduced oil mayo, salad dressing, solid vegetable oil, and bath oil', () => {
  const {products} = makeIndexed([
    makeRaw('B-well Reduced Oil Canola Mayonnaise 750g', 'checkers', 36.99, 'Condiments'),
    makeRaw('Nola Lite Reduced Oil Dressing 780g', 'pnp', 32.99, 'Dressings'),
    makeRaw('Nola Sweet & Creamy Reduced Oil Mayonnaise Jar 780g', 'shoprite', 31.99, 'Condiments'),
    makeRaw('Holsum Solid Vegetable Oil 125 g', 'makro', 12.95, 'Baking'),
    makeRaw('Clicks Soluble Bath Oil 500ml', 'clicks', 44.99, 'Bath'),
    makeRaw('Sunfoil Sunflower Oil 750ml', 'checkers', 32.99, 'Cooking Oils'),
    makeRaw('Checkers Housebrand Sunflower Seed Oil 2L', 'checkers', 79.99, 'Cooking Oils'),
    makeRaw('Pantry Pride Blended Cooking Oil 2L', 'pnp', 68.99, 'Cooking Oils'),
    makeRaw('Pan Cooking Oil 750ml', 'shoprite', 29.99, 'Cooking Oils'),
  ]);

  const chkOil2 = byName(products, 'Checkers Housebrand Sunflower Seed Oil 2L');
  const pnpOil2 = byName(products, 'Pantry Pride Blended Cooking Oil 2L');

  const list = matchShoppingList('cooking oil', products, []);
  assert.equal(list.missed.length, 0);
  assert.equal(list.needs[0].picks.checkers, chkOil2.id);
  assert.equal(list.needs[0].picks.pnp, pnpOil2.id);
  // Shoprite only has 750ml while comparison target is 2L -> missing (never fills different size)
  assert.equal(list.needs[0].picks.shoprite, undefined);
  assert.equal(list.needs[0].picks.makro, undefined);
  assert.equal(list.needs[0].picks.clicks, undefined);

  const single = searchSingleItemComparison('cooking oil', products, []);
  assert.ok(single);
  assert.equal(single.cheapestProduct?.id, pnpOil2.id);
});

test('compound traps never count for bread, milk, sugar, cooking oil, eggs, rice, or maize meal', () => {
  assert.equal(isCompoundTrapForStaple('Sugar-free Breath Mints 24s', STAPLE_RULES.sugar), true);
  assert.equal(isCompoundTrapForStaple('B-well Reduced Oil Mayo 750g', STAPLE_RULES.cooking_oil), true);
  assert.equal(isCompoundTrapForStaple('Bread-in-a-Mug Chocolate Cake 100g', STAPLE_RULES.bread), true);
  assert.equal(isCompoundTrapForStaple('Scottish Shortbread 200g', STAPLE_RULES.bread), true);
  assert.equal(isCompoundTrapForStaple('Boiled Egg Single', STAPLE_RULES.eggs), true);
  assert.equal(isCompoundTrapForStaple('Full Cream Milk 2L', STAPLE_RULES.milk), false);
  assert.equal(isCompoundTrapForStaple('Albany Superior Brown Bread 700g', STAPLE_RULES.bread), false);
  assert.equal(isCompoundTrapForStaple('Ginseng & Rice Clarifying Polishing Mask 15ml', STAPLE_RULES.rice), true);
  assert.equal(isCompoundTrapForStaple('Polenta Maize Meal 1kg', STAPLE_RULES.maize_meal), true);
});

test('same-size comparison leaves shops missing when they only carry a different size', () => {
  const {products} = makeIndexed([
    makeRaw('Clover Full Cream Milk 2L', 'checkers', 29.99, 'Milk'),
    makeRaw('Clover Full Cream Milk 6 x 1 L', 'makro', 99.95, 'Milk'),
    makeRaw('Fresh Milk 1L', 'dischem', 18.99, 'Dairy'),
    makeRaw('White Star Super Maize Meal 5kg', 'checkers', 54.99, 'Maize Meal'),
    makeRaw('White Star Super Maize Meal 10kg', 'pnp', 99.99, 'Maize Meal'),
  ]);

  const chkMilk = byName(products, 'Clover Full Cream Milk 2L');
  const chkMaize = byName(products, 'White Star Super Maize Meal 5kg');

  const milk = matchShoppingList('milk', products, []);
  assert.equal(milk.needs[0].picks.checkers, chkMilk.id);
  assert.equal(milk.needs[0].picks.makro, undefined);
  assert.equal(milk.needs[0].picks.dischem, undefined);

  const maize = matchShoppingList('maize meal', products, []);
  assert.equal(maize.needs[0].picks.checkers, chkMaize.id);
  assert.equal(maize.needs[0].picks.pnp, undefined);
});

test('isSafeStapleSubstitute blocks compound traps in Cheapest Store', () => {
  const {products} = makeIndexed([
    makeRaw('Sunflower Oil 2L', 'checkers', 69.99, 'Cooking Oils'),
    makeRaw('Reduced Oil Mayonnaise 750g', 'pnp', 31.99, 'Condiments'),
    makeRaw('Cooking Oil 2L', 'pnp', 71.99, 'Cooking Oils'),
    makeRaw('White Sugar 2kg', 'checkers', 49.99, 'Pantry'),
    makeRaw('Sugar-free Mints 24s', 'pnp', 12.99, 'Confectionery'),
    makeRaw('Albany White Bread 700g', 'checkers', 16.99, 'Bakery'),
    makeRaw('Chocolate Bread-in-a-Mug 100g', 'pnp', 14.99, 'Baking'),
  ]);

  assert.equal(
    isSafeStapleSubstitute(byName(products, 'Sunflower Oil 2L'), byName(products, 'Reduced Oil Mayonnaise 750g')),
    false
  );
  assert.equal(
    isSafeStapleSubstitute(byName(products, 'Sunflower Oil 2L'), byName(products, 'Cooking Oil 2L')),
    true
  );
  assert.equal(
    isSafeStapleSubstitute(byName(products, 'White Sugar 2kg'), byName(products, 'Sugar-free Mints 24s')),
    false
  );
  assert.equal(
    isSafeStapleSubstitute(byName(products, 'Albany White Bread 700g'), byName(products, 'Chocolate Bread-in-a-Mug 100g')),
    false
  );
});

test('Basket Index rule lookup maps all 7 core staples and computeTierSnapshot rejects compound traps', () => {
  assert.equal(getStapleRuleForBasketIndexId('white-bread-700g')?.id, 'bread');
  assert.equal(getStapleRuleForBasketIndexId('full-cream-milk-2l')?.id, 'milk');
  assert.equal(getStapleRuleForBasketIndexId('eggs-18s')?.id, 'eggs');
  assert.equal(getStapleRuleForBasketIndexId('white-sugar-2-5kg')?.id, 'sugar');
  assert.equal(getStapleRuleForBasketIndexId('rice-2kg')?.id, 'rice');
  assert.equal(getStapleRuleForBasketIndexId('cooking-oil-2l')?.id, 'cooking_oil');
  assert.equal(getStapleRuleForBasketIndexId('maize-meal-5kg')?.id, 'maize_meal');

  const badName = 'Reduced Oil Mayo 2L';
  const badKey = makeCatalogueProductKey('checkers', badName);
  const {errors, snapshot} = computeTierSnapshot({
    tier: 'branded',
    definition: {
      version: 1,
      description: 'test',
      items: [
        {
          id: 'cooking-oil-2l',
          label: 'Cooking oil 2L',
          packSize: 2,
          unit: 'l',
          specText: '2L',
          category: 'pantry',
          keywords: ['oil'],
        },
      ],
    },
    mapping: {
      version: 1,
      updatedAt: '2026-12-25',
      tiers: {
        branded: {
          'cooking-oil-2l': {checkers: badKey},
        },
        storeBrand: {},
      },
    },
    catalogueByShop: {
      checkers: [{store: 'checkers', name: badName, price: 29.99, cardPrice: 29.99}],
    },
    shopLabels: {
      checkers: 'Checkers',
      pnp: 'Pick n Pay',
      shoprite: 'Shoprite',
      spar: 'SPAR',
      woolworths: 'Woolworths',
      makro: 'Makro',
      dischem: 'Dis-Chem',
      clicks: 'Clicks',
      takealot: 'Takealot',
    },
    currentDate: '2026-12-25',
  });

  assert.ok(errors.some((e) => e.itemId === 'cooking-oil-2l' && /staple rule/i.test(e.reason)));
  assert.ok(snapshot.shops.checkers.missingItemIds.includes('cooking-oil-2l'));
});

test('buildDraftMatchMapFromLabels returns chosen products, alternatives, and honors pinnedOverrides', () => {
  const {products} = makeIndexed([
    makeRaw('Albany Superior Brown Bread 700g', 'checkers', 15.99, 'Bakery'),
    makeRaw('Sasko Premium Sliced Brown Bread 700g', 'pnp', 14.99, 'Bakery'),
    makeRaw('Thick Slice Brown Bread 700g', 'woolworths', 20.99, 'Bakery'),
  ]);

  const pnpBread = byName(products, 'Sasko Premium Sliced Brown Bread 700g');
  const wwBread = byName(products, 'Thick Slice Brown Bread 700g');

  const autoMap = buildDraftMatchMapFromLabels(['bread'], products, [], true);
  const auto = autoMap.get('bread');
  assert.ok(auto);
  assert.equal(auto.product.id, pnpBread.id);
  assert.equal(auto.isPinned, false);
  assert.equal(auto.alternatives.length, 3);

  const pinnedMap = buildDraftMatchMapFromLabels(['bread'], products, [], true, {
    bread: wwBread.id,
  });
  const pinned = pinnedMap.get('bread');
  assert.ok(pinned);
  assert.equal(pinned.product.id, wwBread.id);
  assert.equal(pinned.isPinned, true);
  assert.equal(pinned.unitPrice, 20.99);

  // matchShoppingList also honors the exact same override
  const list = matchShoppingList('bread', products, [], {bread: wwBread.id});
  assert.equal(list.needs[0].picks.woolworths, wwBread.id);
});
