import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildCanvasImageAttemptUrls,
  buildContentSpecialsFromOffers,
  buildSuggestedHashtags,
  buildThreeStoreSpecialsFromOffers,
  CANVAS_DIMENSIONS,
  computeContainDrawRect,
  countStoresInContentItems,
  enforceMaxHashtags,
  extractHashtags,
  filterAndSortContentItems,
  formatPlatformCopyText,
  isBackToSchoolProduct,
  isContentAdminPath,
  makePostDownloadFilename,
  pickCheapestOfTheWeek,
  sanitizeGeneratedCaptions,
  selectDisplayStoresForSlip,
  wrapCanvasTextLines,
} from './contentPost';
import type {SpecialOfferInput} from './tillSlipPicker';

const TODAY = '2026-12-01';
const VALID_TO = '2026-12-07';

test('isContentAdminPath detects /content and /content/ cleanly', () => {
  assert.equal(isContentAdminPath('/content'), true);
  assert.equal(isContentAdminPath('/content/'), true);
  assert.equal(isContentAdminPath('/CONTENT'), true);
  assert.equal(isContentAdminPath('/'), false);
  assert.equal(isContentAdminPath('/content/extra'), false);
});

test('builds 3-store Checkers, Pick n Pay & Shoprite comparisons with exact prices and never mixes sizes', () => {
  const offers: SpecialOfferInput[] = [
    {
      id: 'c-maize',
      name: 'White Star Super Maize Meal 5kg',
      price: 74.99,
      store: 'checkers',
      category: 'pantry',
      validTo: VALID_TO,
    },
    {
      id: 'p-maize',
      name: 'White Star Super Maize Meal 5kg',
      price: 59.99,
      store: 'pnp',
      category: 'pantry',
      validTo: VALID_TO,
    },
    {
      id: 's-maize',
      name: 'White Star Super Maize Meal 5kg',
      price: 79.99,
      store: 'shoprite',
      category: 'pantry',
      validTo: VALID_TO,
    },
    // Different size should NOT merge into 5kg
    {
      id: 'c-maize-2kg',
      name: 'White Star Super Maize Meal 2.5kg',
      price: 34.99,
      store: 'checkers',
      category: 'pantry',
      validTo: VALID_TO,
    },
    // Two-store only item should NOT appear in 3-store list
    {
      id: 'c-milk',
      name: 'Clover Milk 1L',
      price: 19.99,
      store: 'checkers',
      category: 'dairy',
      validTo: VALID_TO,
    },
    {
      id: 'p-milk',
      name: 'Clover Milk 1L',
      price: 18.99,
      store: 'pnp',
      category: 'dairy',
      validTo: VALID_TO,
    },
  ];

  const items = buildThreeStoreSpecialsFromOffers(offers, {todayIso: TODAY});
  assert.equal(items.length, 1);

  const maize = items[0];
  assert.match(maize.productName, /White Star Super Maize Meal/i);
  assert.equal(maize.sizeLabel, '5kg');
  assert.equal(maize.stores.length, 3);
  assert.deepEqual(
    maize.stores.map((s) => [s.store, s.price, s.isCheapest]),
    [
      ['checkers', 74.99, false],
      ['pnp', 59.99, true],
      ['shoprite', 79.99, false],
    ]
  );
  assert.equal(maize.lowestPrice, 59.99);
  assert.equal(maize.highestPrice, 79.99);
  assert.equal(maize.priceDiff, 20);
  assert.equal(maize.hasSingleWinner, true);
  assert.equal(maize.validUntilLabel, 'Valid until 7 Dec');
});

test('pickCheapestOfTheWeek prefers staples with a clear single cheapest winner and biggest spread', () => {
  const offers: SpecialOfferInput[] = [
    // Tied item (all same price)
    {id: 'c1', name: 'Mrs Balls Original Chutney 470g', price: 32.99, store: 'checkers', category: 'pantry', validTo: VALID_TO},
    {id: 'p1', name: 'Mrs Balls Original Chutney 470g', price: 32.99, store: 'pnp', category: 'pantry', validTo: VALID_TO},
    {id: 's1', name: 'Mrs Balls Original Chutney 470g', price: 32.99, store: 'shoprite', category: 'pantry', validTo: VALID_TO},
    // Single winner staple with real spread
    {id: 'c2', name: 'Ouma Chunky Muesli Rusks 500g', price: 64.99, store: 'checkers', category: 'bakery', validTo: VALID_TO},
    {id: 'p2', name: 'Ouma Chunky Muesli Rusks 500g', price: 65.99, store: 'pnp', category: 'bakery', validTo: VALID_TO},
    {id: 's2', name: 'Ouma Chunky Muesli Rusks 500g', price: 54.99, store: 'shoprite', category: 'bakery', validTo: VALID_TO},
  ];

  const items = buildThreeStoreSpecialsFromOffers(offers, {todayIso: TODAY});
  const top = pickCheapestOfTheWeek(items);
  assert.ok(top);
  assert.match(top.productName, /Ouma/i);
  assert.equal(top.cheapestStores[0].store, 'shoprite');
});

test('matches jar/bottle packaging variants across stores cleanly', () => {
  const offers: SpecialOfferInput[] = [
    {id: 'c1', name: 'Nola Original Mayonnaise Jar 750g', price: 39.99, store: 'checkers', category: 'pantry', validTo: VALID_TO},
    {id: 'p1', name: 'Nola Original Mayonnaise 750g', price: 41.99, store: 'pnp', category: 'pantry', validTo: VALID_TO},
    {id: 's1', name: 'Nola Original Mayonnaise Bottle 750g', price: 37.99, store: 'shoprite', category: 'pantry', validTo: VALID_TO},
  ];

  const items = buildThreeStoreSpecialsFromOffers(offers, {todayIso: TODAY});
  assert.equal(items.length, 1);
  assert.equal(items[0].productName, 'Nola Original Mayonnaise');
  assert.equal(items[0].cheapestStores[0].storeLabel, 'Shoprite');
});

test('buildContentSpecialsFromOffers includes all 8 retailers, alcohol, and braai specials', () => {
  const offers: SpecialOfferInput[] = [
    // 2-store alcohol across Checkers & Makro with NRB / Pack of 6 variations + multiBuy singlePrice
    {
      id: 'c-sav',
      name: 'Savanna Dry Cider NRB 6 x 330ml',
      price: 195,
      multiBuy: {qty: 2, bundlePrice: 195, singlePrice: 124.99, note: '2 for R195'},
      store: 'checkers',
      category: 'liquor',
      validTo: VALID_TO,
    },
    {
      id: 'm-sav',
      name: 'Savanna Dry Cider Pack of 6 x 330 ml',
      price: 119,
      store: 'makro',
      category: 'liquor',
      validTo: VALID_TO,
    },
    // Per KG braai meat deal across Woolworths & Checkers
    {
      id: 'c-wors',
      name: 'Championship Beef & Pork Thick Boerewors Per KG',
      price: 114.99,
      store: 'checkers',
      category: 'meat',
      validTo: VALID_TO,
    },
    {
      id: 'w-wors',
      name: 'Championship Beef & Pork Thick Boerewors p/kg',
      price: 129.99,
      store: 'woolworths',
      category: 'meat',
      validTo: VALID_TO,
    },
    // Outdoor braai charcoal across PnP & Shoprite
    {
      id: 'p-charcoal',
      name: 'Namchar Hardwood Charcoal 4kg',
      price: 69.99,
      store: 'pnp',
      category: 'outdoor',
      validTo: VALID_TO,
    },
    {
      id: 's-charcoal',
      name: 'Namchar Hardwood Charcoal 4kg',
      price: 59.99,
      store: 'shoprite',
      category: 'outdoor',
      validTo: VALID_TO,
    },
    {
      id: 'sp-charcoal',
      name: 'Namchar Hardwood Charcoal 4kg',
      price: 64.99,
      store: 'spar',
      category: 'outdoor',
      validTo: VALID_TO,
    },
    // Health/Personal care across Dis-Chem & Clicks
    {
      id: 'd-tooth',
      name: 'Colgate Charcoal Deep Clean Toothpaste 75ml',
      price: 29.99,
      store: 'dischem',
      category: 'personal',
      validTo: VALID_TO,
    },
    {
      id: 'cl-tooth',
      name: 'Colgate Charcoal Deep Clean Toothpaste 75ml',
      price: 34.99,
      store: 'clicks',
      category: 'personal',
      validTo: VALID_TO,
    },
    // Wine gums snack should NOT become alcohol
    {
      id: 'c-gums',
      name: 'Maynards Wine Gums 125g',
      price: 22.99,
      store: 'checkers',
      category: 'snacks',
      validTo: VALID_TO,
    },
    {
      id: 'w-gums',
      name: 'Maynards Wine Gums 125g',
      price: 29.99,
      store: 'woolworths',
      category: 'snacks',
      validTo: VALID_TO,
    },
  ];

  const items = buildContentSpecialsFromOffers(offers, {todayIso: TODAY});
  assert.equal(items.length, 5);

  const counts = countStoresInContentItems(items);
  assert.ok(counts.checkers >= 1);
  assert.ok(counts.pnp >= 1);
  assert.ok(counts.shoprite >= 1);
  assert.ok(counts.spar >= 1);
  assert.ok(counts.woolworths >= 1);
  assert.ok(counts.makro >= 1);
  assert.ok(counts.dischem >= 1);
  assert.ok(counts.clicks >= 1);

  const alcohol = filterAndSortContentItems(items, 'alcohol');
  assert.equal(alcohol.length, 1);
  assert.match(alcohol[0].productName, /Savanna Dry Cider/i);
  assert.equal(alcohol[0].sizeLabel, '6 x 330ml');
  assert.equal(alcohol[0].cheapestStores[0].store, 'makro');
  assert.equal(alcohol[0].cheapestStores[0].price, 119);
  assert.equal(alcohol[0].stores.find((s) => s.store === 'checkers')?.price, 124.99);

  const braai = filterAndSortContentItems(items, 'braai');
  assert.equal(braai.length, 2);
  assert.ok(braai.some((b) => /Boerewors/i.test(b.productName) && b.sizeLabel === 'per kg'));
  assert.ok(braai.some((b) => /Charcoal/i.test(b.productName)));
  assert.ok(!braai.some((b) => /Toothpaste/i.test(b.productName)), 'Charcoal toothpaste must not appear under Braai');
});

test('minStores=1 surfaces single-store weekend spotlights including unsized deals without falsely merging them', () => {
  const offers: SpecialOfferInput[] = [
    {
      id: 'w-ribs',
      name: 'Woolworths Marinated Pork Belly Ribs',
      price: 149.99,
      store: 'woolworths',
      category: 'meat',
      validTo: VALID_TO,
    },
    {
      id: 'm-wine',
      name: 'Nederburg Baronne Red Wine 750ml',
      price: 89.99,
      store: 'makro',
      category: 'liquor',
      validTo: VALID_TO,
    },
  ];

  const items = buildContentSpecialsFromOffers(offers, {
    todayIso: TODAY,
    minStores: 1,
  });
  assert.equal(items.length, 2);
  assert.ok(items.every((i) => i.stores.length === 1));
  assert.equal(filterAndSortContentItems(items, 'alcohol').length, 1);
  assert.equal(filterAndSortContentItems(items, 'braai').length, 1);
});

test('selectDisplayStoresForSlip caps display rows at 4 while always retaining cheapest and highest prices', () => {
  const stores = [
    {store: 'checkers' as const, storeLabel: 'Checkers', price: 119.99, formattedPrice: 'R119.99', isCheapest: false, isTie: false},
    {store: 'pnp' as const, storeLabel: 'Pick n Pay', price: 109.99, formattedPrice: 'R109.99', isCheapest: true, isTie: false},
    {store: 'shoprite' as const, storeLabel: 'Shoprite', price: 114.99, formattedPrice: 'R114.99', isCheapest: false, isTie: false},
    {store: 'woolworths' as const, storeLabel: 'Woolworths', price: 149.99, formattedPrice: 'R149.99', isCheapest: false, isTie: false},
    {store: 'makro' as const, storeLabel: 'Makro', price: 124.99, formattedPrice: 'R124.99', isCheapest: false, isTie: false},
  ];
  const picked = selectDisplayStoresForSlip(stores, 4);
  assert.equal(picked.length, 4);
  assert.equal(picked[0].store, 'pnp');
  assert.equal(picked[picked.length - 1].store, 'woolworths');
});

test('canvas dimensions and download filename match requested Instagram/TikTok specs', () => {
  assert.equal(CANVAS_DIMENSIONS.square.width, 1080);
  assert.equal(CANVAS_DIMENSIONS.square.height, 1080);
  assert.equal(CANVAS_DIMENSIONS.story.width, 1080);
  assert.equal(CANVAS_DIMENSIONS.story.height, 1920);
  assert.equal(
    makePostDownloadFilename('White Star Super Maize Meal', 'square'),
    'grocery-buddy-white-star-super-maize-meal-1080x1080.png'
  );
  assert.equal(
    makePostDownloadFilename('KOO Baked Beans', 'story'),
    'grocery-buddy-koo-baked-beans-1080x1920.png'
  );
});

test('enforceMaxHashtags and sanitizeGeneratedCaptions cap hashtags at 4 per platform', () => {
  const noisy =
    'Check www.grocerybuddyza.co.za before shopping! #GroceryBuddyZA #SaveMoney #Mzansi #Checkers #PicknPay #Shoprite';
  const cleaned = enforceMaxHashtags(noisy, 4);
  assert.equal(extractHashtags(cleaned).length, 4);
  assert.ok(!cleaned.includes('#PicknPay'));

  const sanitized = sanitizeGeneratedCaptions({
    facebook: {
      hook: 'Stop checking three flyers #GroceryBuddyZA',
      caption: 'White Star 5kg: PnP R59.99, Checkers R74.99, Shoprite R79.99. #MZansi #Specials #Groceries #ExtraTag1 #ExtraTag2',
    },
    instagram: {
      hook: 'Same bag, different till.',
      caption: 'Save time at www.grocerybuddyza.co.za #SA #FoodPrices #Checkers #PicknPay #Shoprite',
    },
    tiktok: {
      hook: 'Wait before you checkout!',
      caption: 'Compare in seconds at www.grocerybuddyza.co.za #MzansiTok #BudgetSA',
    },
  });

  for (const key of ['facebook', 'instagram', 'tiktok'] as const) {
    const combined = formatPlatformCopyText(sanitized[key]);
    assert.ok(extractHashtags(combined).length <= 4, `${key} exceeded 4 hashtags`);
  }
});

test('buildSuggestedHashtags includes brand, shop, food/category, and GroceryBuddyZA capped at 4', () => {
  const maize = buildSuggestedHashtags({
    productName: 'White Star Super Maize Meal 5kg',
    category: 'pantry',
    storeLabels: ['Pick n Pay', 'Checkers', 'Shoprite'],
  });
  assert.deepEqual(maize, [
    '#WhiteStar',
    '#PicknPay',
    '#SouthAfricanFood',
    '#GroceryBuddyZA',
  ]);

  const braai = buildSuggestedHashtags({
    productName: 'Koo Baked Beans 410g',
    category: 'pantry',
    storeLabels: ['Checkers'],
    isBraai: true,
  });
  assert.deepEqual(braai, ['#Koo', '#Checkers', '#BraaiSA', '#GroceryBuddyZA']);

  const clicks = buildSuggestedHashtags({
    productName: 'Nivea Body Lotion 400ml',
    category: 'personal',
    storeLabels: ['Clicks'],
  });
  assert.deepEqual(clicks, ['#Nivea', '#Clicks', '#BeautySA', '#GroceryBuddyZA']);
});

test('wrapCanvasTextLines wraps long product titles cleanly without exceeding maxLines', () => {
  const measure = (txt: string) => txt.length * 10;
  const lines = wrapCanvasTextLines(
    measure,
    'NIVEA Radiant & Beauty Even Glow Body Lotion Special Edition',
    180,
    2
  );
  assert.equal(lines.length, 2);
  assert.ok(lines[0].length * 10 <= 180);
  assert.ok(lines[1].endsWith('…'));
});

test('buildContentSpecialsFromOffers preserves deduplicated imageCandidates preferring explicit images and cheapest stores', () => {
  const offers: SpecialOfferInput[] = [
    {
      id: 'c1',
      name: 'Savanna Dry Cider 6 x 330ml',
      price: 129.99,
      store: 'checkers',
      category: 'liquor',
      validTo: VALID_TO,
    },
    {
      id: 'p1',
      name: 'Savanna Dry Cider NRB 6 x 330ml',
      price: 119.99,
      store: 'pnp',
      category: 'liquor',
      imageWeb: 'https://cdn-prd-02.pnp.co.za/savanna.jpg',
      validTo: VALID_TO,
    },
  ];
  const items = buildContentSpecialsFromOffers(offers, {todayIso: TODAY});
  assert.equal(items.length, 1);
  assert.equal(items[0].imageCandidates.length, 2);
  assert.equal(items[0].imageCandidates[0].store, 'pnp');
  assert.deepEqual(items[0].imageCandidates[0].explicitImages, [
    'https://cdn-prd-02.pnp.co.za/savanna.jpg',
  ]);
});

test('computeContainDrawRect preserves aspect ratio inside padded square boxes without distortion', () => {
  // Tall wine bottle (100x300) inside 140x140 box with 10px padding -> avail 120x120
  const tall = computeContainDrawRect(100, 300, 10, 20, 140, 140, 10);
  assert.equal(tall.height, 120);
  assert.equal(tall.width, 40);
  assert.equal(tall.x, 10 + (140 - 40) / 2);
  assert.equal(tall.y, 20 + 10);

  // Wide charcoal bag (400x200) inside 240x240 box with 20px padding -> avail 200x200
  const wide = computeContainDrawRect(400, 200, 0, 0, 240, 240, 20);
  assert.equal(wide.width, 200);
  assert.equal(wide.height, 100);
  assert.equal(wide.x, 20);
  assert.equal(wide.y, 70);
});

test('buildCanvasImageAttemptUrls proxies third-party CDNs and keeps GitHub Pages CORS-safe', () => {
  const fakeProxy = (url: string) => `/api/image-proxy?url=${encodeURIComponent(url)}`;
  const attempts = buildCanvasImageAttemptUrls(
    [
      'https://cdn-prd-02.pnp.co.za/item.jpg',
      'https://shampollionn.github.io/grocery-buddy-za-product-images/public/img/pnp/item.jpg',
      '/assets/aistudio/local.png',
    ],
    fakeProxy,
    'localhost'
  );

  // External CDN is only loaded via same-origin proxy (never direct, avoiding canvas taint)
  assert.equal(attempts[0].src, '/api/image-proxy?url=https%3A%2F%2Fcdn-prd-02.pnp.co.za%2Fitem.jpg');
  assert.equal(attempts[0].crossOrigin, 'anonymous');

  // GitHub Pages direct CORS + proxy fallback
  assert.equal(
    attempts[1].src,
    'https://shampollionn.github.io/grocery-buddy-za-product-images/public/img/pnp/item.jpg'
  );
  assert.equal(attempts[1].crossOrigin, 'anonymous');
  assert.ok(attempts[2].src.startsWith('/api/image-proxy?url='));

  // Relative same-origin path needs no crossOrigin attribute
  assert.deepEqual(attempts[3], {src: '/assets/aistudio/local.png'});

  const clicksUrl =
    'https://clicks.co.za/medias/?context=bWFzdGVyfHByb2R1Y3QtaW1hZ2VzfDI1MjgyfGltYWdlL2pwZWd8';
  const clicksAttempts = buildCanvasImageAttemptUrls([clicksUrl], fakeProxy, 'localhost');
  assert.deepEqual(clicksAttempts, [
    {src: `/api/image-proxy?url=${encodeURIComponent(clicksUrl)}`, crossOrigin: 'anonymous'},
  ]);

  const r2Url = 'https://images.grocerybuddyza.co.za/clicks/66268f73a1545eb8.webp';
  const r2Attempts = buildCanvasImageAttemptUrls([r2Url], fakeProxy, 'www.grocerybuddyza.co.za');
  assert.equal(r2Attempts[0].src, r2Url);
  assert.equal(r2Attempts[0].crossOrigin, 'anonymous');
  assert.equal(r2Attempts[1].src, `/api/image-proxy?url=${encodeURIComponent(r2Url)}`);
  assert.equal(r2Attempts[1].crossOrigin, 'anonymous');
});

test('buildContentSpecialsFromOffers includes appliances, devices, toys, cosmetics, combos, and splits outlier spreads when minStores=1', () => {
  const offers: SpecialOfferInput[] = [
    {
      id: 'm-airfryer',
      name: 'Hisense Digital Air Fryer 8L',
      price: 1299,
      store: 'makro',
      category: 'appliances',
      validTo: VALID_TO,
    },
    {
      id: 'm-tv',
      name: 'Samsung UHD Smart TV',
      price: 6999,
      store: 'makro',
      category: 'devices',
      validTo: VALID_TO,
    },
    {
      id: 'c-lego',
      name: 'LEGO Classic Creative Box',
      price: 399,
      store: 'checkers',
      category: 'toys',
      validTo: VALID_TO,
    },
    {
      id: 'd-oil',
      name: 'Bio-Oil Skincare Oil 200ml',
      price: 249.99,
      store: 'dischem',
      category: 'personal',
      validTo: VALID_TO,
    },
    {
      id: 'p-hamper',
      name: 'Braai Starter Combo Pack',
      price: 199.99,
      store: 'pnp',
      category: 'meat',
      validTo: VALID_TO,
    },
    // Outlier spread (>60%) across 2 stores should split into 2 single-store spotlights instead of disappearing
    {
      id: 'c-outlier',
      name: 'Olive Oil Bottle 500ml',
      price: 199.99,
      store: 'checkers',
      category: 'pantry',
      validTo: VALID_TO,
    },
    {
      id: 'm-outlier',
      name: 'Olive Oil Bottle 500ml',
      price: 39.99,
      store: 'makro',
      category: 'pantry',
      validTo: VALID_TO,
    },
  ];

  const items = buildContentSpecialsFromOffers(offers, {
    todayIso: TODAY,
    minStores: 1,
    includeAllCategories: true,
  });

  assert.equal(items.length, 7);
  assert.ok(items.some((i) => i.category === 'appliances'));
  assert.ok(items.some((i) => i.category === 'devices'));
  assert.ok(items.some((i) => i.category === 'toys'));
  assert.ok(items.some((i) => /Bio-Oil/i.test(i.productName) && !i.isStaple));
  assert.ok(items.some((i) => /Braai Starter Combo/i.test(i.productName)));
  assert.equal(items.filter((i) => /Olive Oil/i.test(i.productName)).length, 2);
});

test('backtoschool content category includes books, stationery, gear, and easy meals while excluding traps', () => {
  assert.equal(isBackToSchoolProduct('Scholar A4 Hardcover Counter Book 192 Page', 'other'), true);
  assert.equal(isBackToSchoolProduct('Staedtler Graphite HB Pencils 10-Pack', 'devices'), true);
  assert.equal(isBackToSchoolProduct('BIC Clic Blue Ballpoint Pens 2-Pack', 'devices'), true);
  assert.equal(isBackToSchoolProduct('Pritt Glue Stick 43g', 'devices'), true);
  assert.equal(isBackToSchoolProduct('Skip Hop Mini Backpack', 'household'), true);
  assert.equal(isBackToSchoolProduct('Barbie Compartment Lunch Box', 'toys'), true);
  assert.equal(isBackToSchoolProduct('Cripps Red Apples 1.5kg', 'produce'), true);
  assert.equal(isBackToSchoolProduct('Yum Yum Smooth Peanut Butter 400g', 'pantry'), true);
  assert.equal(isBackToSchoolProduct('Black Cat Smooth Peanut Butter 400g', 'pantry'), true);
  assert.equal(isBackToSchoolProduct('Maggi 2 Minute Noodles 5 Pack', 'pantry'), true);

  // False positives must stay out
  assert.equal(isBackToSchoolProduct('HP Intel N100 Notebook 256GB SSD 8GB RAM', 'devices'), false);
  assert.equal(isBackToSchoolProduct('Long-Lasting Eye Pencil', 'personal'), false);
  assert.equal(isBackToSchoolProduct('Carling Black Label Beer Cans 24 x 500ml', 'liquor'), false);
  assert.equal(isBackToSchoolProduct('Cobra Floor Polish 350ml', 'household'), false);
  assert.equal(isBackToSchoolProduct('Montego Peanut Butter Dog Treats 120g', 'pet'), false);
  assert.equal(isBackToSchoolProduct('Ceres Apple Juice 1L', 'produce'), false);
  assert.equal(isBackToSchoolProduct('Shogun Kitchen Knife & Sharpener Set 5 Piece', 'appliances'), false);

  const items = buildContentSpecialsFromOffers(
    [
      {id: '1', name: 'Staedtler HB Pencils 10-Pack', price: 39.99, store: 'checkers', category: 'devices', validTo: VALID_TO},
      {id: '2', name: 'Scholar A4 Counter Book 192 Page', price: 24.99, store: 'pnp', category: 'other', validTo: VALID_TO},
      {id: '3', name: 'Yum Yum Peanut Butter 400g', price: 42.99, store: 'shoprite', category: 'pantry', validTo: VALID_TO},
      {id: '4', name: 'Carling Black Label 6 x 330ml', price: 99.99, store: 'makro', category: 'liquor', validTo: VALID_TO},
      {id: '5', name: 'Barbie Lunch Box', price: 79.99, store: 'checkers', category: 'toys', validTo: VALID_TO},
    ],
    {todayIso: TODAY, minStores: 1, includeAllCategories: true}
  );
  const bts = filterAndSortContentItems(items, 'backtoschool');
  assert.equal(bts.length, 4);
  assert.equal(bts.some((i) => /Carling/i.test(i.productName)), false);
  // Stationery & books sort before gear, which sorts before easy meals
  assert.ok(/Peanut Butter/i.test(bts[bts.length - 1].productName));
});


