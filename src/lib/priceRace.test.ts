import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildPriceRaceConfigFromSpecial,
  buildPriceRaceHtml,
  computePriceRaceAnalysis,
  ensureSelfContainedImageDataUrl,
  makeFallbackProductSvgDataUrl,
  makePriceRaceFilename,
} from './priceRace';
import type {ContentSpecialItem} from './contentPost';

test('computePriceRaceAnalysis calculates sorting, min/max, savings, percentage, gaps, and uniform stop times', () => {
  const analysis = computePriceRaceAnalysis({
    shops: [
      ['Shoprite', 79.99],
      ['Pick n Pay', 59.99],
      ['Checkers', 74.99],
    ],
  });

  assert.equal(analysis.shopCount, 3);
  assert.equal(analysis.minPrice, 59.99);
  assert.equal(analysis.maxPrice, 79.99);
  assert.equal(analysis.savingRand, 20);
  assert.equal(analysis.savingPct, 25);
  assert.equal(analysis.allSamePrice, false);
  assert.deepEqual(
    analysis.lanes.map((l) => l.shop),
    ['Pick n Pay', 'Checkers', 'Shoprite']
  );
  assert.equal(analysis.lanes[0].isCheapest, true);
  assert.equal(analysis.lanes[0].gapRand, 0);
  assert.equal(analysis.lanes[1].gapRand, 15);
  assert.equal(analysis.lanes[1].formattedGap, '+R15.00');
  assert.equal(analysis.lanes[2].gapRand, 20);
  assert.equal(analysis.lanes[2].formattedGap, '+R20.00');

  // Cheapest stops first, dearest stops at 3.0s
  assert.ok(analysis.lanes[0].stopTimeSec < analysis.lanes[1].stopTimeSec);
  assert.ok(analysis.lanes[1].stopTimeSec < analysis.lanes[2].stopTimeSec);
  assert.equal(analysis.lanes[2].stopTimeSec, 3);
});

test('computePriceRaceAnalysis handles 2 to 5 shops including ties cleanly', () => {
  const fiveShops = computePriceRaceAnalysis({
    shops: [
      ['Makro', 129.99],
      ['Checkers', 119.99],
      ['Shoprite', 119.99],
      ['Pick n Pay', 139.99],
      ['Woolworths', 159.99],
    ],
  });

  assert.equal(fiveShops.shopCount, 5);
  assert.equal(fiveShops.winnerCount, 2);
  assert.equal(fiveShops.lanes[0].isTie, true);
  assert.equal(fiveShops.lanes[1].isTie, true);
  assert.equal(fiveShops.savingRand, 40);
  assert.equal(fiveShops.savingPct, 25);
});

test('buildPriceRaceConfigFromSpecial selects at most 5 stores and strips external image URLs', () => {
  const sampleItem: ContentSpecialItem = {
    id: 'test-coffee',
    productName: 'Jacobs Kronung Coffee',
    sizeLabel: '200g',
    category: 'hot',
    stores: [
      {store: 'checkers', storeLabel: 'Checkers', price: 149.99, formattedPrice: 'R149.99', isCheapest: false, isTie: false},
      {store: 'pnp', storeLabel: 'Pick n Pay', price: 119.99, formattedPrice: 'R119.99', isCheapest: true, isTie: false},
      {store: 'shoprite', storeLabel: 'Shoprite', price: 139.99, formattedPrice: 'R139.99', isCheapest: false, isTie: false},
      {store: 'woolworths', storeLabel: 'Woolworths', price: 169.99, formattedPrice: 'R169.99', isCheapest: false, isTie: false},
      {store: 'makro', storeLabel: 'Makro', price: 129.99, formattedPrice: 'R129.99', isCheapest: false, isTie: false},
      {store: 'dischem', storeLabel: 'Dis-Chem', price: 144.99, formattedPrice: 'R144.99', isCheapest: false, isTie: false},
    ],
    cheapestStores: [{store: 'pnp', storeLabel: 'Pick n Pay', price: 119.99, formattedPrice: 'R119.99', isCheapest: true, isTie: false}],
    lowestPrice: 119.99,
    highestPrice: 169.99,
    priceDiff: 50,
    hasSingleWinner: true,
    isStaple: true,
    isBraai: false,
    isAlcohol: false,
    isWeekendSpecial: false,
    validUntilLabel: 'Valid until 15 Dec',
    imageCandidates: [],
  };

  // Even if an external URL is accidentally passed, config guarantees self-contained SVG data URI
  const cfg = buildPriceRaceConfigFromSpecial(sampleItem, 'https://example.com/coffee.jpg');
  assert.equal(cfg.shops.length, 5);
  assert.ok(cfg.img.startsWith('data:image/svg+xml'));
  assert.equal(cfg.shops[0][0], 'Pick n Pay');
  assert.equal(cfg.shops[cfg.shops.length - 1][0], 'Woolworths');
});

test('buildPriceRaceHtml outputs self-contained 1080x1920 and 1080x1080 clips with PRODUCT config, safe zones, Replay, and no external images', () => {
  const svgImg = makeFallbackProductSvgDataUrl('Koo Baked Beans', 'pantry');
  const htmlStory = buildPriceRaceHtml(
    {
      name: 'Koo Baked Beans in Tomato Sauce',
      size: '410g',
      img: svgImg,
      shops: [
        ['Checkers', 19.99],
        ['Pick n Pay', 14.99],
        ['Shoprite', 17.99],
      ],
    },
    'story'
  );

  assert.match(htmlStory, /const PRODUCT = \{/);
  assert.match(htmlStory, /--stage-w: 1080px;/);
  assert.match(htmlStory, /--stage-h: 1920px;/);
  assert.match(htmlStory, /--safe-top: 230px;/);
  assert.match(htmlStory, /--safe-bottom: 320px;/);
  assert.match(htmlStory, /Who's cheapest this week\?/);
  assert.match(htmlStory, /www\.grocerybuddyza\.co\.za/);
  assert.match(htmlStory, /id="replayBtn"/);
  assert.match(htmlStory, /id="progressFill"/);
  assert.match(htmlStory, /Outfit/);
  assert.match(htmlStory, /JetBrains Mono/);
  // Must have zero external image links anywhere
  assert.equal(/<img[^>]+src="https?:\/\//i.test(htmlStory), false);

  const htmlSquare = buildPriceRaceHtml(
    {
      name: 'Koo Baked Beans in Tomato Sauce',
      size: '410g',
      img: ensureSelfContainedImageDataUrl(null, 'Koo Baked Beans', 'pantry'),
      shops: [
        ['Checkers', 19.99],
        ['Pick n Pay', 14.99],
      ],
    },
    'square'
  );
  assert.match(htmlSquare, /--stage-w: 1080px;/);
  assert.match(htmlSquare, /--stage-h: 1080px;/);
});

test('makePriceRaceFilename creates clear filenames for square and vertical story clips', () => {
  assert.equal(
    makePriceRaceFilename('Koo Baked Beans', 'story'),
    'grocery-buddy-koo-baked-beans-price-race-1080x1920.html'
  );
  assert.equal(
    makePriceRaceFilename('White Star Maize Meal', 'square'),
    'grocery-buddy-white-star-maize-meal-price-race-1080x1080.html'
  );
});
