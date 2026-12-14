import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildShopriteCatalogueItems,
  convertShopriteDealRow,
  extractShopriteDealDateRange,
  getShopriteEffectiveUnitPrice,
  pickBestShopriteRange,
} from './shopriteDeals';

test('convertShopriteDealRow handles Xtra Savings Now, All Members, Save R/%, and comma prices', () => {
  const xtraNow = convertShopriteDealRow({
    store: 'Sixty60 (store ...9c3b)',
    product_name: 'Clover Full Cream Milk 1L',
    regular_price: 22.99,
    combo_sales_bonus:
      'Now R16.99 (Xtra Savings Members) [valid 2026-11-23 to 2026-12-06]',
  });
  assert.deepEqual(xtraNow, {
    name: 'Clover Full Cream Milk 1L',
    price: 22.99,
    cardPrice: 16.99,
    card: 'xtra',
    validUntil: '2026-12-06',
    combo: {
      packQty: 1,
      singleEst: 22.99,
      note: 'Xtra Savings: R16.99 (reg R22.99)',
    },
  });

  const allMembers = convertShopriteDealRow({
    store: 'Sixty60 (store ...9c3b)',
    product_name: 'Ritebrand Long Life Fat Free Milk 6 x 1L',
    regular_price: 104.99,
    combo_sales_bonus:
      'Now R99.99 (All Members) [valid 2026-10-19 to 2026-12-31]',
  });
  assert.deepEqual(allMembers, {
    name: 'Ritebrand Long Life Fat Free Milk 6 x 1L',
    price: 99.99,
    validUntil: '2026-12-31',
    combo: {
      packQty: 1,
      singleEst: 104.99,
      note: 'R99.99 (reg R104.99)',
    },
  });

  const saveAmt = convertShopriteDealRow({
    product_name: 'Johnnie Walker Red Label 750ml',
    regular_price: 299.99,
    combo_sales_bonus:
      'Save R30 = R269.99 (Xtra Savings Members) [valid 2026-11-23 to 2026-12-13]',
  });
  assert.equal(saveAmt?.cardPrice, 269.99);
  assert.equal(saveAmt?.card, 'xtra');

  const savePct = convertShopriteDealRow({
    product_name: 'Robertson Winery Sauvignon Blanc 750ml',
    regular_price: 69.99,
    combo_sales_bonus:
      'Save 10% = R62.99 (Xtra Savings Members) [valid 2026-11-23 to 2026-12-13]',
  });
  assert.equal(savePct?.cardPrice, 62.99);
  assert.equal(savePct?.card, 'xtra');

  const commaNow = convertShopriteDealRow({
    product_name: 'Premium Whisky 750ml',
    regular_price: 2999.99,
    combo_sales_bonus:
      'Now R2,599.99 (Xtra Savings Members) [valid 2026-11-23 to 2026-12-13]',
  });
  assert.equal(commaNow?.cardPrice, 2599.99);
});

test('convertShopriteDealRow handles Buy N For R..., Each, Add Free, and And Save R/%', () => {
  const multi = convertShopriteDealRow({
    product_name: 'Weet-Bix Wholegrain Wheat Biscuits 450g',
    regular_price: 35.99,
    combo_sales_bonus:
      'Buy Any 3 Selected Items For R99 (Xtra Savings Members) [valid 2026-11-23 to 2026-12-06]',
  });
  assert.deepEqual(multi, {
    name: 'Weet-Bix Wholegrain Wheat Biscuits 450g',
    price: 99,
    card: 'xtra',
    validUntil: '2026-12-06',
    multiBuy: {
      qty: 3,
      bundlePrice: 99,
      singlePrice: 35.99,
      note: 'Xtra Savings: Buy 3 for R99.00 (R33.00 each vs R35.99 single)',
    },
    combo: {
      packQty: 3,
      singleEst: 107.97,
      note: 'Xtra Savings: Buy 3 for R99.00 (R33.00 each vs R35.99 single)',
    },
  });

  const eachDeal = convertShopriteDealRow({
    product_name: 'Pampers Size 4 9-14kg Disposable Nappies 50 Pack',
    regular_price: 199.99,
    combo_sales_bonus:
      'Buy 2 Pampers Disposable Nappies or Nappy Pants For R169.99 Each (Xtra Savings Members) [valid 2026-11-23 to 2026-12-06]',
  });
  assert.equal(eachDeal?.price, 339.98);
  assert.equal(eachDeal?.multiBuy?.qty, 2);
  assert.equal(eachDeal?.multiBuy?.bundlePrice, 339.98);

  const addOneFree = convertShopriteDealRow({
    product_name: 'Drink-O-Pop Raspberry Concentrated Cordial 200ml',
    regular_price: 19.99,
    combo_sales_bonus:
      'Buy 2 Drink-O-Pop Concentrated Drink 200ml And Add 1 Free (Xtra Savings Members) [valid 2026-09-28 to 2026-12-28]',
  });
  assert.equal(addOneFree?.multiBuy?.qty, 3);
  assert.equal(addOneFree?.multiBuy?.bundlePrice, 39.98);

  const secondFree = convertShopriteDealRow({
    product_name: 'Oral-B 40 Medium Toothbrush',
    regular_price: 25.99,
    combo_sales_bonus:
      'Buy Any Selected Oral-B Toothbrush Pack And Add A 2nd For Free (Xtra Savings Members) [valid 2026-11-09 to 2027-02-14]',
  });
  assert.equal(secondFree?.multiBuy?.qty, 2);
  assert.equal(secondFree?.multiBuy?.bundlePrice, 25.99);

  const cheapestFree = convertShopriteDealRow({
    product_name: 'Himalaya Mint Fresh Herbal Toothpaste 75ml',
    regular_price: 34.99,
    combo_sales_bonus:
      'Buy Any 2 Selected Himalaya Toothpaste And Add The Cheapest Free (Xtra Savings Members) [valid 2026-11-23 to 2026-12-06]',
  });
  assert.equal(cheapestFree?.multiBuy?.qty, 2);
  assert.equal(cheapestFree?.multiBuy?.bundlePrice, 34.99);

  const saveAmt = convertShopriteDealRow({
    product_name: 'Ritebrand Wire Pot Scourers 3 Pack',
    regular_price: 21.99,
    combo_sales_bonus:
      'Buy 2 Ritebrand Wire Pot Scourers 3 Pack And Save R8 (Xtra Savings Members) [valid 2026-11-09 to 2027-02-14]',
  });
  assert.equal(saveAmt?.multiBuy?.qty, 2);
  assert.equal(saveAmt?.multiBuy?.bundlePrice, 35.98);

  const savePct = convertShopriteDealRow({
    product_name: 'Ritebrand Disposable Party Cups 10 Pack',
    regular_price: 19.99,
    combo_sales_bonus:
      'Buy 2 Ritebrand Wax Paper Refill 10m or Ritebrand White Paper Plates 50 Pack or Ritebrand Disposable Party Cups 10 Pack And Save 15% (Xtra Savings Members) [valid 2026-09-28 to 2027-02-11]',
  });
  assert.equal(savePct?.multiBuy?.qty, 2);
  assert.equal(savePct?.multiBuy?.bundlePrice, 33.98);
});

test('convertShopriteDealRow excludes multi-item combos, rejects inflated promos, and picks best clause', () => {
  const comboOnly = convertShopriteDealRow({
    product_name: 'Yum Yum Peanut Spread 390g',
    regular_price: 39.99,
    combo_sales_bonus:
      'Buy Sunbake Brown Bread 700g/Sunbake Farmstyle Brown Bread 700g And Yum Yum Peanut Spread 390g For R45 (Xtra Savings Members) [valid 2026-09-14 to 2026-12-13]',
  });
  assert.deepEqual(comboOnly, {name: 'Yum Yum Peanut Spread 390g', price: 39.99});

  const buyAllOnly = convertShopriteDealRow({
    product_name: 'White Star Super Maize Meal 5kg',
    regular_price: 79.99,
    combo_sales_bonus:
      'Buy All 3 Tastic/ Spekko Long Grain Parboiled White Rice 5kg, Sunfoil Pure/ Excella Sunflower Seed Oil 2L And White Star/ Super White Super Maize Meal 5kg For R189 (Xtra Savings Members) [valid 2026-11-23 to 2026-12-06]',
  });
  assert.deepEqual(buyAllOnly, {
    name: 'White Star Super Maize Meal 5kg',
    price: 79.99,
  });

  const inflatedNow = convertShopriteDealRow({
    product_name: 'Colgate Dr. Rabbit Bubble Fruit Flavour Toothpaste 50ml',
    regular_price: 34.99,
    combo_sales_bonus:
      'Now R55 (Xtra Savings Members) [valid 2026-11-09 to 2027-02-14]',
  });
  assert.deepEqual(inflatedNow, {
    name: 'Colgate Dr. Rabbit Bubble Fruit Flavour Toothpaste 50ml',
    price: 34.99,
  });

  const inflatedMulti = convertShopriteDealRow({
    product_name: "Kara Nichha's Peanuts 40g",
    regular_price: 4.99,
    combo_sales_bonus:
      "Buy Any 5 Kara Nichha's Snack For R40 (Xtra Savings Members) [valid 2026-11-11 to 2027-01-31]",
  });
  assert.deepEqual(inflatedMulti, {
    name: "Kara Nichha's Peanuts 40g",
    price: 4.99,
  });

  const multiClause = convertShopriteDealRow({
    product_name: 'Ritebrand Corned Meat 300g',
    regular_price: 33.99,
    combo_sales_bonus:
      'Buy 3 Ritebrand Corned Meat 300g For R85 (Xtra Savings Members) [valid 2026-08-24 to 2027-05-02]; Now R29.99 (Xtra Savings Members) [valid 2026-11-02 to 2027-01-31]',
  });
  assert.equal(multiClause?.multiBuy?.qty, 3);
  assert.equal(multiClause?.multiBuy?.bundlePrice, 85);
  assert.equal(multiClause?.validUntil, '2027-05-02');
  assert.equal(getShopriteEffectiveUnitPrice(multiClause!), 28.33);
});

test('buildShopriteCatalogueItems deduplicates and pickBestShopriteRange finds dominant range', () => {
  const items = buildShopriteCatalogueItems([
    {
      product_name: 'Parmalat Assorted Smooth Low Fat Dairy Snack 6 x 100g',
      regular_price: 26.99,
      combo_sales_bonus:
        'Buy 2 Parmalat Dairy Snack 6 x 100g For R35 (Xtra Savings Members) [valid 2026-11-23 to 2026-12-06]',
    },
    {
      product_name: 'Parmalat Assorted Smooth Low Fat Dairy Snack 6 x 100g',
      regular_price: 26.99,
    },
  ]);
  assert.equal(items.length, 1);
  assert.equal(items[0].multiBuy?.bundlePrice, 35);

  assert.deepEqual(
    extractShopriteDealDateRange(
      'Now R44.99 (Xtra Savings Members) [valid 2026-11-23 to 2026-12-13]'
    ),
    {validFrom: '2026-11-23', validUntil: '2026-12-13'}
  );

  assert.deepEqual(
    pickBestShopriteRange([
      {
        combo_sales_bonus:
          'Now R16.99 (Xtra Savings Members) [valid 2026-11-23 to 2026-12-06]',
      },
      {
        combo_sales_bonus:
          'Now R19.99 (Xtra Savings Members) [valid 2026-11-23 to 2026-12-06]',
      },
      {
        combo_sales_bonus:
          'Now R44.99 (Xtra Savings Members) [valid 2026-11-23 to 2026-12-13]',
      },
    ]),
    {validFrom: '2026-11-23', validUntil: '2026-12-06'}
  );
});

test('convertShopriteDealRow preserves valid barcode as eans', () => {
  const withBarcode = convertShopriteDealRow({
    store: 'Sixty60 (store ...038b)',
    product_name: 'Koo Baked Beans in Tomato Sauce 410g',
    barcode: '6001001234567',
    regular_price: 16.99,
  });
  assert.deepEqual(withBarcode, {
    name: 'Koo Baked Beans in Tomato Sauce 410g',
    price: 16.99,
    eans: ['6001001234567'],
  });

  const withoutBarcode = convertShopriteDealRow({
    store: 'Sixty60 (store ...038b)',
    product_name: 'TABASCO Pepper Sauce 60ml',
    regular_price: 69.99,
  });
  assert.deepEqual(withoutBarcode, {
    name: 'TABASCO Pepper Sauce 60ml',
    price: 69.99,
  });
});
