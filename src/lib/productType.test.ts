import assert from 'node:assert/strict';
import test from 'node:test';
import type {IndexedProduct, ShopKey} from '../types/grocery';
import {matchShoppingList} from './matcher';
import {classifyProductType, inferQueryTypeSpec, isProductCompatibleWithQueryType} from './productType';

function makeProduct(
  id: string,
  name: string,
  category: IndexedProduct['category'],
  store: ShopKey = 'checkers',
  price = 25
): IndexedProduct {
  return {
    id,
    name,
    lowerName: name.toLowerCase(),
    normalizedKey: name.toLowerCase(),
    price,
    cardPrice: 0,
    card: null,
    store,
    category,
    aisleKey: '',
    aisle: '',
    size: null,
    packCount: null,
    searchTokenSet: new Set(name.toLowerCase().replace(/[^\w\s]/g, ' ').split(/\s+/).filter(Boolean)),
    combo: {isCombo: false, packQty: 1, saving: 0, unitPrice: price, bestChoice: 'single', badgeText: '', detailText: ''},
    multiBuy: null,
    unitPrice: null,
    unitDisplay: '',
    url: '',
  };
}

test('classifyProductType gives products a primary type before word scoring', () => {
  // Eggs traps
  assert.equal(classifyProductType('Nulaid Large Eggs 18 Pack', 'dairy'), 'eggs');
  assert.equal(classifyProductType('PnP Egg Mayo Sandwich', 'dairy'), 'ready_meal_deli');
  assert.equal(classifyProductType('Colgate Classic egg Conditioner 350 ml', 'personal'), 'beauty_personal');
  assert.equal(classifyProductType('Robertsons Food Colour Egg Yellow 100 ml', 'pantry'), 'sauce_condiment');
  assert.equal(classifyProductType('Beacon Easter Chocolate Eggs 120g', 'snacks'), 'snack_confectionery');

  // Chicken / meat traps
  assert.equal(classifyProductType('Rainbow Chicken Braai Pack 2kg', 'frozen'), 'meat_raw');
  assert.equal(classifyProductType('Whiskas Chicken Cat Food 85g', 'pet'), 'pet_care');
  assert.equal(classifyProductType('Made 4 Tots Instant Noodles Chicken', 'pantry'), 'pantry_grain_dry');
  assert.equal(classifyProductType('Chicken Mayo Tramezzini', 'meat'), 'ready_meal_deli');
  assert.equal(classifyProductType('Sensifemme Breast Self-Examination Glove', 'meat'), 'kitchen_hardware');
  assert.equal(classifyProductType('Knorr Cook-in-Bag Sticky Chicken Wings Sauce 10 x 35 g', 'pantry'), 'sauce_condiment');
  assert.equal(classifyProductType('Deli Champion Boerewors Roll', 'meat'), 'ready_meal_deli');
  assert.equal(classifyProductType('Miami Boerie Relish Garlic 450g', 'pantry'), 'sauce_condiment');

  // Tea / coffee / hot drink traps
  assert.equal(classifyProductType('Five Roses Ceylon Teabags 102s', 'hot'), 'beverage_hot');
  assert.equal(classifyProductType('Tea Tree Face Scrub 150ml', 'personal'), 'beauty_personal');
  assert.equal(classifyProductType('Oh So Heavenly Glycerine Soap Bar Rooibos Tea 150g', 'hot'), 'beauty_personal');
  assert.equal(classifyProductType('Nescafe Ricoffy Instant Coffee 750g', 'hot'), 'beverage_hot');
  assert.equal(classifyProductType('Ceramic Coffee Mug 350ml', 'household'), 'kitchen_hardware');
  assert.equal(classifyProductType('Ellis Brown Coffee Creamer 750g', 'hot'), 'creamer');
  assert.equal(classifyProductType('House of Coffees HUG in a MUG Hot Chocolate (500g)', 'hot'), 'beverage_hot');
  assert.equal(classifyProductType('Essence Long Lasting Eye Pencil Hot Chocolate 1.6g', 'hot'), 'stationery_tech');
  assert.equal(classifyProductType('Bleach London Hair Colour Cream Instant Coffee', 'household'), 'beauty_personal');

  // Household, wraps, bakery, oil, butter, produce traps
  assert.equal(classifyProductType('Sylko White Wax Wrap 10000mm x 300mm', 'bakery'), 'household_nonfood');
  assert.equal(classifyProductType('Sylko Wrap & Store Light Foil 300mm', 'bakery'), 'household_nonfood');
  assert.equal(classifyProductType('Traditions Christmas Wrap Dinner Knife Set 4 Piece', 'bakery'), 'kitchen_hardware');
  assert.equal(classifyProductType('Golden Cloud Brown Bread Wheat Flour 12.5 kg', 'bakery'), 'bakery_mix');
  assert.equal(classifyProductType('Berlinger Haus 6 Cup Muffin Pan', 'bakery'), 'kitchen_hardware');
  assert.equal(classifyProductType('The Perfect Hair Styling Mousse Marula Oil + Sunflower Oil 200ml', 'pantry'), 'beauty_personal');
  assert.equal(classifyProductType('African Pride Olive Miracle Growth Oil 250ml', 'pantry'), 'beauty_personal');
  assert.equal(classifyProductType('Dettol Hygiene Bath Soap Shea Butter 175 g', 'personal'), 'beauty_personal');
  assert.equal(classifyProductType('Yum Yum Butter Choc Dream Peanut 500 g', 'snacks'), 'jam_spread_sweet');
  assert.equal(classifyProductType('Cook N Bake Butter Flavoure Oil Spray 300 ml', 'pantry'), 'cooking_oil');
  assert.equal(classifyProductType('Memories Pear & Freesia Salt Scrub 240ml', 'pantry'), 'beauty_personal');
  assert.equal(classifyProductType('Flugon Adult Fizzy Orange 12s', 'health'), 'supplement_health');
  assert.equal(classifyProductType('Flutex Cough Mixture Orange 100ml', 'other'), 'supplement_health');
  assert.equal(classifyProductType('Moto-quip Car Shampoo 1L', 'personal'), 'household_nonfood');
  assert.equal(classifyProductType('Plush Supreme Carpet Shampoo 1L', 'personal'), 'household_nonfood');
  assert.equal(classifyProductType('Baby Soft Fresh White Toilet Tissue 42 Wipes per Pack', 'household'), 'household_nonfood');
  assert.equal(classifyProductType('Jolly Tots Disposable Nappy Bags 150-Pack', 'baby'), 'household_nonfood');
  assert.equal(classifyProductType('Home Coke Glass 415ml', 'drinks'), 'kitchen_hardware');
  assert.equal(classifyProductType('PnP Jam Tomatoes 1kg', 'pantry'), 'fresh_produce');
  assert.equal(classifyProductType('Blue Crane Chopped Tomatoes 400g', 'other'), 'pantry_canned');
  assert.equal(classifyProductType('Lucky Star Pilchards in Tomato Sauce 400g', 'pantry'), 'pantry_canned');
  assert.equal(classifyProductType('Koo Baked Beans in Tomato Sauce 410g', 'pantry'), 'pantry_canned');
  assert.equal(classifyProductType('Ideal Naturally Fermented White Spirit Vinegar Sauce 2 L', 'pantry'), 'pantry_grain_dry');
});

test('matchShoppingList prefers no match over a wrong product type', () => {
  const wrongOnlyCatalogue: IndexedProduct[] = [
    makeProduct('e1', 'PnP Egg Mayo Sandwich', 'dairy', 'pnp', 29),
    makeProduct('e2', 'Colgate Classic egg Conditioner 350 ml', 'personal', 'makro', 35),
    makeProduct('c1', 'Whiskas Chicken Cat Food 85g', 'pet', 'checkers', 12),
    makeProduct('c2', 'Made 4 Tots Instant Noodles Chicken', 'pantry', 'clicks', 8),
    makeProduct('t1', 'Tea Tree Face Scrub 150ml', 'personal', 'clicks', 49),
    makeProduct('t2', 'Oh So Heavenly Soap Bar Rooibos Tea 150g', 'hot', 'clicks', 19),
    makeProduct('f1', 'Ceramic Coffee Mug 350ml', 'household', 'makro', 45),
    makeProduct('f2', 'Ellis Brown Coffee Creamer 750g', 'hot', 'checkers', 55),
    makeProduct('o1', 'The Perfect Hair Styling Mousse Marula Oil + Sunflower Oil 200ml', 'pantry', 'clicks', 79),
    makeProduct('o2', 'Flugon Adult Fizzy Orange 12s', 'health', 'clicks', 69),
    makeProduct('w1', 'Sylko White Wax Wrap 10m', 'bakery', 'checkers', 25),
    makeProduct('w2', 'Traditions Christmas Wrap Dinner Knife Set 4 Piece', 'bakery', 'shoprite', 99),
    makeProduct('b1', 'Dettol Proskin Hygiene Bath Soap Shea Butter 175 g', 'personal', 'makro', 18),
    makeProduct('b2', 'Cook N Bake Arlic Butter Flavoure Oil Spray 300 ml', 'pantry', 'makro', 49),
    makeProduct('u1', 'Tuna Marine Natural Calamata Type Olives in Brine 180g', 'deli', 'spar', 39),
    makeProduct('u2', 'Kids Twisty Tuna Pasta 200 g', 'meat', 'woolworths', 45),
  ];

  const queries = [
    'eggs',
    'chicken',
    'tea',
    'coffee',
    'cooking oil 2l',
    'oranges',
    'wraps',
    'butter',
    'tuna',
  ];

  const res = matchShoppingList(queries.join(', '), wrongOnlyCatalogue, []);
  assert.equal(res.needs.length, 0, `Expected no wrong-type matches, got: ${JSON.stringify(res.needs)}`);
  assert.equal(res.missed.length, queries.length);
});

test('inferQueryTypeSpec preserves modifier words stripped as stop-words', () => {
  const oilSpec = inferQueryTypeSpec('cooking oil 2l', ['oil']);
  assert.ok(oilSpec);
  assert.equal(
    isProductCompatibleWithQueryType(
      makeProduct('1', 'The Perfect Hair Styling Mousse Sunflower Oil 200ml', 'pantry', 'clicks'),
      oilSpec
    ),
    false
  );
  assert.equal(
    isProductCompatibleWithQueryType(
      makeProduct('2', 'Sunfoil Pure Sunflower Oil 2L', 'pantry', 'checkers'),
      oilSpec
    ),
    true
  );

  // Toilet paper vs wipes, nappies vs nappy bags, chocolate vs granola
  const tpSpec = inferQueryTypeSpec('toilet paper', ['toilet', 'paper']);
  assert.ok(tpSpec);
  assert.equal(
    isProductCompatibleWithQueryType(
      makeProduct('3', 'Baby Soft Fresh White Toilet Tissue 42 Wipes per Pack', 'household', 'makro'),
      tpSpec
    ),
    false
  );
  assert.equal(
    isProductCompatibleWithQueryType(
      makeProduct('4', 'Twinsaver 2 Ply Toilet Paper 18s', 'household', 'checkers'),
      tpSpec
    ),
    true
  );

  const nappySpec = inferQueryTypeSpec('nappies', ['nappies']);
  assert.ok(nappySpec);
  assert.equal(
    isProductCompatibleWithQueryType(
      makeProduct('5', 'Jolly Tots Disposable Nappy Bags 150-Pack', 'baby', 'checkers'),
      nappySpec
    ),
    false
  );
  assert.equal(
    isProductCompatibleWithQueryType(
      makeProduct('6', 'Huggies Extra Care Nappies Size 3 66s', 'baby', 'pnp'),
      nappySpec
    ),
    true
  );
});
