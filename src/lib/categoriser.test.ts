import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyCategory,
  classifyProductDetailed,
  clearCategoriserCache,
  type CategoryOverrideRule,
} from './categoriser';
import {isStrictFreshProduceMainItem} from './mainItemRules';
import {
  extractSourceCategory,
  findShopsWithoutSourceCategory,
  mapSourceCategory,
} from './sourceCategory';
import type {CategoryKey} from '../types/grocery';

/**
 * Tricky cross-category product names tested against PURE rules
 * (empty overrides) so rules + negative guards work on their own.
 */
const TRICKY_CASES: Array<[string, CategoryKey]> = [
  // User-reported appliance/snack collisions
  ['Snaky Fingers butter flavored microwave popcorn 100g', 'snacks'],
  ['Kettle crunchy popcorn chips 120g', 'snacks'],

  // More food containing appliance/hardware/tech/outdoor words
  ['Tastic Microwave Basmati Rice 250g', 'pantry'],
  ['Pop-Tarts Frosted Toaster Pastries 384g', 'bakery'],
  ['Knorr Slow-Cooker Beef Casserole Sauce 48g', 'pantry'],
  ['Weber Braai Grill Seasoning 200g', 'pantry'],
  ['Robertsons Air Fryer Chicken Seasoning 100g', 'pantry'],
  ['McCain Frozen Crispy Oven Chips 1kg', 'frozen'],
  ['Spar-letta Iron Brew 2L', 'drinks'],
  ['Schweppes Tonic Water Mixer 1L', 'drinks'],
  ['Galaxy Smooth Milk Chocolate 110g', 'snacks'],
  ['Cadbury Dairy Milk Chocolate Slab 150g', 'snacks'],
  ['Wafer Fan Biscuits 200g', 'snacks'],
  ['Sponge Cake Vanilla 450g', 'bakery'],
  ['Eskort Black Label Back Bacon 200g', 'deli'],
  ['Roasting Chicken Whole 1.5kg', 'meat'],
  ['Jaba Powdered Beef Stock 15g', 'pantry'],
  ['Jaba Chicken Powdered Stock 10 x 15g', 'pantry'],
  ['Jaba Mild Powdered Curry Stock 15g', 'pantry'],
  ['Indomie Chicken Flavour 2 Minute Noodles 5x70g', 'pantry'],
  ['Clover High Protein Full Cream Milk 1L', 'dairy'],
  ['Nulaid Omega 3 Large Eggs 18s', 'dairy'],
  ['Danone Probiotic Double Cream Yoghurt 1kg', 'dairy'],
  ['Castle Free 0.0% Non-Alcoholic Lager 6x330ml', 'drinks'],
  ['Lipton Peach Ice Tea 1.5L', 'drinks'],
  ['Jacobs Espresso Coffee Capsules 10s', 'hot'],
  ['Savanna Dry Apple Cider 6x330ml', 'liquor'],

  // Health & personal care containing hardware/tech/outdoor/food words
  ['Solgar Gentle Iron 25mg 90 Capsules', 'health'],
  ['Panado Paracetamol 500mg Tablet', 'health'],
  ['Colgate Activated Charcoal Toothpaste 75ml', 'personal'],
  ['Bio-Oil Skincare Tissue Oil 125ml', 'personal'],
  ['Barbie Berry Kids Toothpaste 75ml', 'personal'],
  ['Garnier Vitamin C Face Serum 30ml', 'personal'],
  ['Everysun SPF 50 Sunscreen Lotion 200ml', 'health'],

  // Baby, pet, household, toys, devices, outdoor & REAL appliances still match
  ['Philips Avent Baby Feeding Bottle 260ml', 'baby'],
  ['Whiskas Adult Ocean Fish Dry Cat Food 1kg', 'pet'],
  ['Finish Powerball Dishwasher Tablets 40s', 'household'],
  ['Baby Soft 2-Ply Toilet Rolls 18s', 'household'],
  ['Sunlight Lemon Dishwashing Liquid 750ml', 'household'],
  ['Glad Air Fryer Parchment Liners 50s', 'household'],
  ['Philips Essential Air Fryer 4.1L', 'appliances'],
  ['Defy 20L Microwave Oven', 'appliances'],
  ['Russell Hobbs 1.7L Stainless Steel Kettle', 'appliances'],
  ['Goldair 2200W Steam Iron', 'appliances'],
  ['Wine Glasses 6 Pack', 'appliances'],
  ['Samsung Galaxy Tab A9 Tablet 64GB', 'devices'],
  ['Lego Classic Creative Bricks Playset', 'toys'],
  ['Weber Charcoal Briquettes 4kg', 'outdoor'],

  // User-reported Fruits & Veg misclassifications (must stay out of produce)
  ['BIC Orange Ball Pen, Blue (2pk)', 'devices'],
  ['BIC Orange Fine Ball Pen, Red (2pk)', 'devices'],
  ['BIC Orange Fine Ball Point Pen, Black (2pk)', 'devices'],
  ['Vuse Blueberry Raspberry 3% Pro Pen', 'devices'],
  ['SPAR Cordial, Raspberry (1L)', 'drinks'],
  ['Mazoe Raspberry Cordial 2L', 'drinks'],
  ['Liqui Fruit Clear Apple 1 L', 'drinks'],
  ['Kiwi Leather Shoe Polish (50ml)', 'household'],
  ['Finish Quantum Lemon Auto Dishwasher Tablets 70-Pack', 'household'],
  ['Handy Andy Multipurpose Cleaning Cream, Lemon (750ml)', 'household'],
  ['Robertsons Parsley (14g)', 'pantry'],
  ['Hinds Spices Parsley (12g)', 'pantry'],
  ['PnP Parsley Bottle 16g', 'pantry'],
  ['Robertsons Garlic Flakes (70g)', 'pantry'],
  ['Cape Herb & Spice Black Pepper Grinder 50g', 'pantry'],
  ['Bestnut Dried Mango (100g)', 'snacks'],
  ['Sun-Maid Raisins 250g', 'snacks'],
  ['Mentos Chewy Dragees, Strawberry (3pk)', 'snacks'],
  ['Orange River Cellars Red Muskadel (750ml)', 'liquor'],
  ['Lovers Plus Liquid Lube, Strawberry (100ml)', 'health'],
  ['SPAR petcare Hamster Food, Fruit & Vegetables (850g)', 'pet'],
  ['MYSPAR Apple Danish (1s)', 'bakery'],

  // Audited dry-run non-produce leaks
  ['Lucozade Orange 500ml', 'drinks'],
  ['Jive Raspberry 2L', 'drinks'],
  ['100% Pulpy Orange Mandarin 1.5 L', 'drinks'],
  ['Hooch Howler Blueberry 750ml', 'liquor'],
  ['Haribo Peaches 150g', 'snacks'],
  ['Bebeto Sour Sticks Apple 35g', 'snacks'],
  ['Haagen-Dazs Mango & Raspberry 460ml', 'frozen'],
  ['Sea Harvest Crisp & Chunky Garlic & Herb 500g', 'frozen'],
  ['Imbo Split Peas 500g', 'pantry'],
  ['Vegland Green Asparagus Spears 330g', 'pantry'],
  ['Nutritech Nuke Atomic Apple 240g', 'health'],
  ['Replace Diabetic Strawberry 400g', 'health'],
  ['Cheesy Garlic & Thyme Stuffed Mushrooms 4 pk', 'deli'],

  // Real approved fresh produce (including sold in bags/boxes/socks)
  ['Qualifresh Crushed Garlic (250g)', 'produce'],
  ['Onion Sock', 'produce'],
  ['Pickle Onions 1kg', 'produce'],
  ['Jalapeño Chillies 150g', 'produce'],
  ['Tru-Cape Apples (1kg)', 'produce'],
  ['MYSPAR Queen Pineapples, Large (1s)', 'produce'],
  ['PnP Bananas Box 1.2kg', 'produce'],
  ['MYSPAR White Grape Box (1s)', 'produce'],
  ['Golden Kiwi Fruit Karri Bag', 'produce'],
  ['Ripen at Home Nectarines Box 1.2 kg', 'produce'],
  ['PnP Oranges Bag 2.5kg', 'produce'],

  // Guard against side-effects of new rules
  ['Smash Instant Mash Potato Original 104g', 'pantry'],
  ['BIC Firelighters Pre-Cut Cubes 48 Pack', 'outdoor'],
  ['BIC Flex3 Comfort Razors 4 Razors', 'personal'],
  ['Addis Magic Eraser Sponge', 'household'],
  ['Steri Stumpie Toffee Caramel Flavoured Low Fat Milk 350ml', 'dairy'],
];

test('pure rules + negative guards classify tricky products across all categories', () => {
  for (const [name, expected] of TRICKY_CASES) {
    const actual = classifyCategory(name, []);
    assert.equal(
      actual,
      expected,
      `Expected "${name}" -> "${expected}", got "${actual}"`
    );
  }
});

test('explicitly reported non-produce products NEVER enter Fruit & Veg and land in true aisles', () => {
  const exclusions: Array<[string, CategoryKey]> = [
    ['Marlin Orange Quotation folder', 'devices'],
    ['Big Apple Travel Set 4-in-1 Dispenser', 'personal'],
    ['Big Apple Decanter Travel Set 6 Piece', 'personal'],
    ['Big Apple Toiletry Bag Travel Set 5 Piece', 'personal'],
    ['Big Apple Mens Toiletry Bag With Handle', 'personal'],
    ["Big Apple Men's Denim & Leather Toiletry Clutch Bag", 'personal'],
    ['Big Apple 7 Day Medium Pillbox 1 Piece', 'personal'],
    ['Big Apple 1x/2x Hand Mirror', 'personal'],
    ['Big Apple Storage Bamboo Standing Mirror 1x & 5x', 'personal'],
    ['Big Apple AM/PM Pill Box', 'personal'],
    ['Big Apple Rubber Handle Nail Scissors', 'personal'],
    ['Big Apple Body Bath Glove', 'personal'],
    ['Elf Bar Mango Power Up In A Snap EW9000 Disposable Pod', 'devices'],
    ['Elfbar EW18000 Lychee Raspberry Prefilled Pod', 'devices'],
    ['Elfbar EW18000 Berry Grape Prefilled Pod', 'devices'],
    ['PVM Energy Bar Strawberry Bitesize 200g', 'health'],
    ['PVM Energy Bar Blueberry 45g', 'health'],
    ['PVM Energy Bar Real Apple 45g', 'health'],
    ['PVM Energy Bar Pineapple 45g', 'health'],
    ['PVM Strawberry Energy Bar 45g', 'health'],
    ['PVM Blueberry Bitesize Energy Bar 200g', 'health'],
    ['Rush Flik Flax Bar Strawberry & Cacao 25g', 'snacks'],
    ['Rush Flik Flax Bar Apple & Cinnamon 25g', 'snacks'],
    ['Rush Apple Nutriballs 48g', 'snacks'],
    ['Racefood Salted Apricots Energy Bar 30g', 'health'],
    ['Natural Gourmay Apple Green Gel 50ml', 'pantry'],
    ['Natural Gourmay Orange Colouring 50ml', 'pantry'],
    ['Natural Gourmay Vanilla Strawberry Extract 50ml', 'pantry'],
    ['Natural Gourmay Lemon Paste 50ml', 'pantry'],
    ['Mmmore Green Apple Glow Cables 125g', 'snacks'],
    ['PnP Orange Printed Shopper Bag', 'household'],
    ['PnP Carrot Carry Bag', 'household'],
    ['Lemon and Flower Design Medium Easy Fold Reusable Shopper Bag', 'household'],
  ];

  for (const [name, expected] of exclusions) {
    assert.equal(
      isStrictFreshProduceMainItem(name).isProduce,
      false,
      `Expected "${name}" to fail strict fresh produce check`
    );
    const detailed = classifyProductDetailed(name, {customOverrides: []});
    assert.notEqual(detailed.category, 'produce', `"${name}" must NOT be in produce`);
    assert.equal(
      detailed.category,
      expected,
      `Expected "${name}" -> "${expected}", got "${detailed.category}" (${detailed.reason})`
    );
  }

  // Generic single-word colour/brand/flavour traps must also fail strict produce check
  for (const trap of ['Orange folder', 'Big Apple bag', 'green apple gel']) {
    assert.equal(
      isStrictFreshProduceMainItem(trap).isProduce,
      false,
      `Trap "${trap}" must fail strict fresh produce check`
    );
  }
});

test('approved-produce list gates new produce items to other with low confidence for review', () => {
  const freshNewName = 'Exotic Dragon Fruit 500g';
  assert.equal(isStrictFreshProduceMainItem(freshNewName).isProduce, true);
  assert.equal(isStrictFreshProduceMainItem('Fresh Garlic Bulbs 200g').isProduce, true);

  const unapproved = classifyProductDetailed(freshNewName, {customOverrides: []});
  assert.equal(unapproved.category, 'other');
  assert.equal(unapproved.confidence, 'low');
  assert.match(unapproved.reason, /^unapproved-produce-candidate:/);

  const approved = classifyProductDetailed(freshNewName, {
    customOverrides: [],
    approvedProduceSet: new Set([freshNewName.toLowerCase()]),
  });
  assert.equal(approved.category, 'produce');
  assert.equal(approved.confidence, 'high');
  assert.match(approved.reason, /^approved-produce:/);
});

test('sourceCategory extracts, maps right-to-left, and wins unconditionally over product name', () => {
  assert.equal(extractSourceCategory({category: 'Food > Fresh Produce > Fruit'}), 'Food > Fresh Produce > Fruit');
  assert.equal(extractSourceCategory({name: 'Apples'}), undefined);
  assert.equal(mapSourceCategory('Food > Groceries > Fresh Fruit & Veg'), 'produce');
  assert.equal(mapSourceCategory('Beverages > Liquor > Wine'), 'liquor');
  assert.equal(mapSourceCategory('Home > Stationery > Office Supplies'), 'devices');

  // sourceCategory wins even when product name looks like another aisle
  clearCategoriserCache();
  const detailed = classifyProductDetailed('Mystery Orange Item 100g', {
    sourceCategory: 'Office > Stationery',
    customOverrides: [],
  });
  assert.equal(detailed.category, 'devices');
  assert.equal(detailed.confidence, 'high');
  assert.match(detailed.reason, /^sourceCategory:/);

  // Shops missing sourceCategory are reported accurately
  const missing = findShopsWithoutSourceCategory({
    alpha: {items: [{name: 'Milk'}]},
    beta: {items: [{name: 'Apple', sourceCategory: 'Fresh Produce'}]},
  });
  assert.deepEqual(missing, ['alpha']);
});

test('default JSON overrides take precedence over regex rules', () => {
  clearCategoriserCache();
  assert.equal(
    classifyCategory('Snaky Fingers butter flavored microwave popcorn'),
    'snacks'
  );
  assert.equal(classifyCategory('Kettle crunchy popcorn chips'), 'snacks');
  assert.equal(classifyCategory('Christmas Crackers 6 Pack'), 'appliances');
  assert.equal(classifyCategory('Beauty Blender Pro Sponge'), 'personal');
  assert.equal(classifyCategory('Pigs in Blankets 300g'), 'meat');
});

test('custom overrides support exact, contains, and regex matchers safely', () => {
  const custom: CategoryOverrideRule[] = [
    {exact: 'Mystery Box Special', category: 'snacks'},
    {contains: 'keto mug mix', category: 'bakery'},
    {regex: '^acme\\s+turbo\\b', category: 'appliances'},
    {regex: '[unclosed', category: 'other'},
  ];
  assert.equal(classifyCategory('mystery box special', custom), 'snacks');
  assert.equal(classifyCategory('Brand X Keto Mug Mix 90g', custom), 'bakery');
  assert.equal(classifyCategory('Acme Turbo Whisk', custom), 'appliances');
});
