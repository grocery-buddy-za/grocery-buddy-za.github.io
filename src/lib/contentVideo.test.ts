import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildVideoComparisonData,
  computeBraaiTillCheckFrameState,
  computePriceRaceFrameState,
  CONTENT_VIDEO_SPECS,
  makeVideoDownloadFilename,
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

test('CONTENT_VIDEO_SPECS defines exact dimensions and 5s duration for both MP4 formats', () => {
  assert.equal(CONTENT_VIDEO_SPECS['price-race'].width, 1080);
  assert.equal(CONTENT_VIDEO_SPECS['price-race'].height, 1920);
  assert.equal(CONTENT_VIDEO_SPECS['price-race'].durationSec, 5.0);

  assert.equal(CONTENT_VIDEO_SPECS['braai-till-check'].width, 1080);
  assert.equal(CONTENT_VIDEO_SPECS['braai-till-check'].height, 1080);
  assert.equal(CONTENT_VIDEO_SPECS['braai-till-check'].durationSec, 5.0);
});

test('Price Race timeline stops cheapest lane first, dims losers with +R gaps, slams saving, and slides CTA at 4.2s', () => {
  const data = buildVideoComparisonData(SAMPLE_MULTI, 5);
  assert.equal(data.lanes[0].storeLabel, 'Pick n Pay');
  assert.equal(data.savingRand, 13.96);
  assert.equal(data.savingPct, 17);
  assert.equal(data.lanes[1].formattedGap, '+R8.96');
  assert.equal(data.lanes[2].formattedGap, '+R13.96');

  // At 0.6s: intro visible, meters haven't started climbing
  const tIntro = computePriceRaceFrameState(data, 0.6);
  assert.ok(tIntro.introAlpha > 0.9);
  assert.ok(tIntro.questionAlpha > 0.9);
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

test('makeVideoDownloadFilename emits clean .mp4 filenames for both formats', () => {
  assert.equal(
    makeVideoDownloadFilename('Jacobs Gold Coffee', 'price-race'),
    'grocery-buddy-jacobs-gold-coffee-price-race-1080x1920.mp4'
  );
  assert.equal(
    makeVideoDownloadFilename('Rump Beef Steak', 'braai-till-check'),
    'grocery-buddy-rump-beef-steak-braai-till-check-1080x1080.mp4'
  );
});
