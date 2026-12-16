import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildPriceDropClipHtml,
  buildVideoComparisonData,
  computeBraaiTillCheckFrameState,
  computePriceDropFrameState,
  computePriceRaceFrameState,
  CONTENT_VIDEO_SPECS,
  makeVideoDownloadFilename,
  PRICE_RACE_LAYOUT,
} from './contentVideo';
import type {ContentSpecialItem} from './contentPost';

const SAMPLE_MULTI: ContentSpecialItem = {
  id: 'boerewors-500g',
  productName: 'Championship Braai Boerewors',
  sizeLabel: '500g',
  category: 'meat',
  stores: [
    {store: 'checkers', storeLabel: 'Checkers', price: 74.99, formattedPrice: 'R74.99', isCheapest: false, isTie: false},
    {store: 'pnp', storeLabel: 'Pick n Pay', price: 66.03, formattedPrice: 'R66.03', isCheapest: true, isTie: false},
    {store: 'shoprite', storeLabel: 'Shoprite', price: 79.99, formattedPrice: 'R79.99', isCheapest: false, isTie: false},
  ],
  cheapestStores: [
    {store: 'pnp', storeLabel: 'Pick n Pay', price: 66.03, formattedPrice: 'R66.03', isCheapest: true, isTie: false},
  ],
  lowestPrice: 66.03,
  highestPrice: 79.99,
  priceDiff: 13.96,
  hasSingleWinner: true,
  isStaple: true,
  isBraai: true,
  isAlcohol: false,
  isWeekendSpecial: true,
  validUntilLabel: 'Valid until 15 Dec',
  imageCandidates: [],
};

test('CONTENT_VIDEO_SPECS and PRICE_RACE_LAYOUT define exact dimensions, hero image box, and non-overlapping lane coordinates', () => {
  assert.equal(CONTENT_VIDEO_SPECS['price-race'].width, 1080);
  assert.equal(CONTENT_VIDEO_SPECS['price-race'].height, 1920);
  assert.equal(CONTENT_VIDEO_SPECS['price-race'].durationSec, 5.0);

  assert.deepEqual(PRICE_RACE_LAYOUT.imageBox, {
    x: 60,
    y: 300,
    width: 340,
    height: 357,
    radius: 28,
    ringWidth: 7,
  });
  assert.deepEqual(PRICE_RACE_LAYOUT.textCol, {
    x: 436,
    maxWidth: 584,
    nameY: 318,
    nameFontSize: 58,
    sizeChipY: 462,
    questionY: 546,
    questionFontSize: 34,
  });
  assert.equal(PRICE_RACE_LAYOUT.lanesStartY, 700);

  assert.equal(CONTENT_VIDEO_SPECS['braai-till-check'].width, 1080);
  assert.equal(CONTENT_VIDEO_SPECS['braai-till-check'].height, 1080);
  assert.equal(CONTENT_VIDEO_SPECS['braai-till-check'].durationSec, 5.0);

  assert.equal(CONTENT_VIDEO_SPECS['price-drop'].width, 1080);
  assert.equal(CONTENT_VIDEO_SPECS['price-drop'].height, 1350);
  assert.equal(CONTENT_VIDEO_SPECS['price-drop'].durationSec, 5.0);
});

test('Price Race timeline pops image at 0.1s..0.7s, stops cheapest lane first, dims losers, and slides CTA at 4.2s', () => {
  const data = buildVideoComparisonData(SAMPLE_MULTI, 5);
  assert.equal(data.lanes[0].storeLabel, 'Pick n Pay');
  assert.equal(data.savingRand, 13.96);
  assert.equal(data.savingPct, 17);
  assert.equal(data.lanes[1].formattedGap, '+R8.96');
  assert.equal(data.lanes[2].formattedGap, '+R13.96');

  // Before 0.1s: image pop hasn't started
  const tPre = computePriceRaceFrameState(data, 0.05);
  assert.equal(tPre.productImagePop.alpha, 0);
  assert.equal(tPre.productImagePop.scale, 0.5);

  // Mid-pop at 0.35s: bouncy pop scale > 0.5 and slight rotation active
  const tPop = computePriceRaceFrameState(data, 0.35);
  assert.ok(tPop.productImagePop.alpha > 0.8);
  assert.ok(tPop.productImagePop.scale > 0.85);
  assert.notEqual(tPop.productImagePop.rotationRad, 0);

  // At 0.72s: pop settled to exact scale=1, rotation=0; meters haven't started climbing yet
  const tIntro = computePriceRaceFrameState(data, 0.72);
  assert.ok(tIntro.introAlpha > 0.9);
  assert.ok(tIntro.questionAlpha > 0.9);
  assert.equal(tIntro.productImagePop.scale, 1);
  assert.equal(tIntro.productImagePop.rotationRad, 0);
  assert.equal(tIntro.lanes[0].shownPrice, 0);
  assert.equal(tIntro.savingVisible, false);
  assert.equal(tIntro.ctaVisible, false);

  // Mid-race right after cheapest stops (~2.68s) while Shoprite (R79.99) hasn't reached 3.0s
  const tMid = computePriceRaceFrameState(data, 2.75);
  assert.equal(tMid.lanes[0].turnedWinner, true);
  assert.ok(tMid.lanes[0].stampAlpha > 0.2);
  assert.equal(tMid.lanes[2].stopped, false);
  assert.equal(tMid.lanes[2].dimmed, false);

  // At 3.5s: losing lanes dimmed with +R gap, savings hero visible + confetti
  const tReveal = computePriceRaceFrameState(data, 3.5);
  assert.equal(tReveal.lanes[0].dimmed, false);
  assert.equal(tReveal.lanes[1].dimmed, true);
  assert.ok(tReveal.lanes[1].gapAlpha > 0.9);
  assert.equal(tReveal.savingVisible, true);
  assert.ok(tReveal.confettiAgeSec > 0.4);
  assert.equal(tReveal.ctaVisible, false);

  // At 4.8s: CTA visible
  const tEnd = computePriceRaceFrameState(data, 4.8);
  assert.equal(tEnd.ctaVisible, true);
  assert.ok(tEnd.ctaAlpha > 0.9);
});

test('Weekend Braai Till Check timeline pops words, slides rows expensive-to-cheapest, shakes & stamps, and counts total down', () => {
  const data = buildVideoComparisonData(SAMPLE_MULTI, 4);

  // 0.6s: logo & words popping, slip rising
  const tEarly = computeBraaiTillCheckFrameState(data, 0.6);
  assert.ok(tEarly.logoAlpha > 0.9);
  assert.ok(tEarly.titleWords[0].alpha > 0.9);
  assert.equal(tEarly.photoAlpha, 0);
  assert.equal(tEarly.rows[0].alpha, 0);

  // 2.25s: bottom (most expensive) row slides in BEFORE cheapest (top) row
  const tRows = computeBraaiTillCheckFrameState(data, 2.25);
  assert.ok(tRows.rows[2].alpha > 0.5, 'Most expensive bottom row should slide in first');
  assert.equal(tRows.rows[0].alpha, 0, 'Cheapest top row should slide in last');

  // 3.12s: stamp slams with active screen shake & confetti
  const tStamp = computeBraaiTillCheckFrameState(data, 3.12);
  assert.equal(tStamp.rows[0].isWinnerYellow, true);
  assert.equal(tStamp.rows[1].dimmed, true);
  assert.ok(Math.abs(tStamp.shakeX) > 0 || Math.abs(tStamp.shakeY) > 0);
  assert.ok(tStamp.confettiAgeSec > 0);

  // 4.0s -> 4.9s: total counts down from highestPrice (79.99) to lowestPrice (66.03) and footer slides up
  const tCountMid = computeBraaiTillCheckFrameState(data, 4.0);
  assert.ok(tCountMid.countdownPrice < 79.99 && tCountMid.countdownPrice > 66.03);
  const tEnd = computeBraaiTillCheckFrameState(data, 4.9);
  assert.equal(tEnd.countdownPrice, 66.03);
  assert.ok(tEnd.footerAlpha > 0.9);
  assert.equal(tEnd.footerSlideY, 0);
});

test('Price Drop 4:5 timeline drops dearest-to-cheapest every 0.45s, slams CHEAPEST stamp, reveals saving at 3s, and slides footer at 4.1s', () => {
  const data = buildVideoComparisonData(SAMPLE_MULTI, 5);
  const tDearest = computePriceDropFrameState(data, 1.05);
  assert.equal(tDearest.slots[0].storeLabel, 'Shoprite');
  assert.equal(tDearest.slots[2].storeLabel, 'Pick n Pay');
  assert.equal(tDearest.activeIndex, 0);
  assert.equal(tDearest.isFinalWinner, false);
  assert.equal(tDearest.savingAmount, 13.96);

  const tMidDrop = computePriceDropFrameState(data, 1.5);
  assert.equal(tMidDrop.activeIndex, 1);
  assert.equal(tMidDrop.slots[1].formattedDiff, '-R5.00');

  const tWin = computePriceDropFrameState(data, 2.0);
  assert.equal(tWin.activeIndex, 2);
  assert.equal(tWin.isFinalWinner, true);
  assert.ok(tWin.stampAlpha > 0.1);
  assert.ok(tWin.flashAlpha > 0);

  const tEnd = computePriceDropFrameState(data, 4.8);
  assert.ok(tEnd.savingAlpha > 0.95);
  assert.ok(tEnd.productLabelAlpha > 0.95);
  assert.ok(tEnd.footerAlpha > 0.95);
  assert.equal(tEnd.footerSlideY, 0);
});

test('makeVideoDownloadFilename and buildPriceDropClipHtml emit valid price-drop outputs', () => {
  assert.equal(
    makeVideoDownloadFilename('Jacobs Gold Coffee', 'price-race'),
    'grocery-buddy-jacobs-gold-coffee-price-race-1080x1920.mp4'
  );
  assert.equal(
    makeVideoDownloadFilename('Rump Beef Steak', 'braai-till-check'),
    'grocery-buddy-rump-beef-steak-braai-till-check-1080x1080.mp4'
  );
  assert.equal(
    makeVideoDownloadFilename('Koo Chakalaka', 'price-drop'),
    'grocery-buddy-koo-chakalaka-price-drop-1080x1350.mp4'
  );
  assert.equal(
    makeVideoDownloadFilename('Goldi Chicken Mixed Portions', 'keynote-reveal'),
    'grocery-buddy-goldi-chicken-mixed-portions-keynote-reveal-1080x1920.mp4'
  );
  assert.equal(
    makeVideoDownloadFilename('Goldi Chicken Mixed Portions', 'bento-grid'),
    'grocery-buddy-goldi-chicken-mixed-portions-bento-grid-1080x1080.mp4'
  );
  assert.equal(
    makeVideoDownloadFilename('Goldi Chicken Mixed Portions', 'spotlight-split'),
    'grocery-buddy-goldi-chicken-mixed-portions-spotlight-split-1920x1080.mp4'
  );
  assert.equal(CONTENT_VIDEO_SPECS['keynote-reveal'].width, 1080);
  assert.equal(CONTENT_VIDEO_SPECS['keynote-reveal'].height, 1920);
  assert.equal(CONTENT_VIDEO_SPECS['bento-grid'].width, 1080);
  assert.equal(CONTENT_VIDEO_SPECS['bento-grid'].height, 1080);
  assert.equal(CONTENT_VIDEO_SPECS['spotlight-split'].width, 1920);
  assert.equal(CONTENT_VIDEO_SPECS['spotlight-split'].height, 1080);

  const html = buildPriceDropClipHtml(SAMPLE_MULTI);
  assert.ok(html.includes('const PRODUCT ='));
  assert.ok(html.includes('Championship Braai Boerewors'));
  assert.ok(html.includes('PRICE DROP'));
  assert.ok(html.includes('border-radius:28px'));
  assert.ok(html.includes('Replay'));
});

test('buildPriceDropClipHtml escapes special characters in product names and avoids innerHTML', () => {
  const trickyItem = {
    ...SAMPLE_MULTI,
    productName: 'Eggs & Bacon </script><img src=x> "Large"',
  };
  const html = buildPriceDropClipHtml(trickyItem, 'https://example.com/a&b.png');
  assert.ok(!html.includes('</script><img'));
  assert.ok(html.includes('\\u003c/script\\u003e\\u003cimg'));
  assert.ok(html.includes('&amp; Bacon &lt;/script&gt;&lt;img'));
  assert.ok(!html.includes('.innerHTML'));
});
