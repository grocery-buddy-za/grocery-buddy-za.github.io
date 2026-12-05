import test from 'node:test';
import assert from 'node:assert/strict';
import {
  convertCheckersDealRow,
  mergeCheckersCatalogueItems,
} from './checkersDeals';

test('convertCheckersDealRow parses plain, Now R, Save R with comma, and Save %', () => {
  assert.deepEqual(
    convertCheckersDealRow({
      product_name: 'Forage And Feast Pistachio Mascarpone Wreath 250g',
      regular_price: 99.99,
    }),
    {
      name: 'Forage And Feast Pistachio Mascarpone Wreath 250g',
      price: 99.99,
    }
  );

  const nowRow = convertCheckersDealRow({
    product_name: 'Forage And Feast Plain Full Fat Cream Cheese 250g',
    regular_price: 99.99,
    combo_sales_bonus:
      'Now R89.99 (Xtra Savings Members) [valid 2026-11-09 to 2027-02-14]; Now R89.99 (Xtra Savings Members) [valid 2026-11-30 to 2026-12-27]',
  });
  assert.equal(nowRow?.price, 99.99);
  assert.equal(nowRow?.cardPrice, 89.99);
  assert.equal(nowRow?.card, 'xtra');

  const commaSaveRow = convertCheckersDealRow({
    product_name: 'DStv Black Explora Ultra Decoder',
    regular_price: 3999.99,
    combo_sales_bonus: 'Save R1,000 = R2999.99 (Xtra Savings Members)',
  });
  assert.equal(commaSaveRow?.price, 3999.99);
  assert.equal(commaSaveRow?.cardPrice, 2999.99);
  assert.equal(commaSaveRow?.card, 'xtra');

  const pctSaveRow = convertCheckersDealRow({
    product_name: 'Clover Gouda 800g',
    regular_price: 100,
    combo_sales_bonus: 'Save 20% = R80.00 (Xtra Savings Members)',
  });
  assert.equal(pctSaveRow?.price, 100);
  assert.equal(pctSaveRow?.cardPrice, 80);
});

test('convertCheckersDealRow parses multi-buy deals and avoids multiBuy for cross-item combos', () => {
  const buy3 = convertCheckersDealRow({
    product_name: 'Steri Stumpie Chocolate Flavoured Milk 350ml',
    regular_price: 18.99,
    combo_sales_bonus:
      'Buy3 Steri Stumpie Low Fat Milk 350ml For R40 (Xtra Savings Members)',
  });
  assert.equal(buy3?.price, 40);
  assert.equal(buy3?.multiBuy?.qty, 3);
  assert.equal(buy3?.multiBuy?.bundlePrice, 40);
  assert.equal(buy3?.multiBuy?.singlePrice, 18.99);

  const cheapestFree = convertCheckersDealRow({
    product_name: 'Fisher-Price Rattle',
    regular_price: 100,
    combo_sales_bonus:
      'Buy Any 3 Fisher-Price And Get The cheapest Free (Xtra Savings Members)',
  });
  assert.equal(cheapestFree?.multiBuy?.qty, 3);
  assert.equal(cheapestFree?.multiBuy?.bundlePrice, 200);

  const crossCombo = convertCheckersDealRow({
    product_name: 'Forage And Feast Limited Edition Cheese Pops 275g',
    regular_price: 89.99,
    combo_sales_bonus:
      'Buy All 3 Forage And Feast Limited Edition Cheese Pops 275g, Pineapple Topper And Dip For R199 (Xtra Savings Members)',
  });
  assert.equal(crossCombo?.price, 89.99);
  assert.equal(crossCombo?.multiBuy, undefined);
  assert.equal(crossCombo?.combo?.packQty, 1);
});

test('mergeCheckersCatalogueItems preserves existing non-deal items, updates changed items, and appends missing items', () => {
  const existing = [
    {name: 'Weet-Bix 900g', price: 64.99},
    {
      name: 'Magnum Mini Almond Ice Cream 5s',
      price: 121.99,
      cardPrice: 89.99,
      card: 'xtra' as const,
    },
  ];
  const deals = [
    {
      product_name: 'Magnum Mini Almond Ice Cream 5s',
      regular_price: 119.99,
      combo_sales_bonus: 'Now R89.99 (Xtra Savings Members)',
    },
    {
      product_name: 'Forage And Feast Pistachio Mascarpone Wreath 250g',
      regular_price: 99.99,
    },
  ];
  const res = mergeCheckersCatalogueItems(existing, deals);
  assert.equal(res.preservedCount, 1);
  assert.equal(res.updatedCount, 1);
  assert.equal(res.addedCount, 1);
  assert.equal(res.items.length, 3);
  assert.equal(res.items[0].name, 'Weet-Bix 900g');
  assert.equal(res.items[1].price, 119.99);
  assert.equal(res.items[1].cardPrice, 89.99);
  assert.equal(
    res.items[2].name,
    'Forage And Feast Pistachio Mascarpone Wreath 250g'
  );
});
