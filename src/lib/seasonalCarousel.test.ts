import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSeasonalCarouselSlides,
  clampCarouselIndex,
  getActiveRows,
  getSectionBoundaries,
  resolveRowStartSlideIndex,
  resolveStoreOfferIndex,
  SEASONAL_ROWS,
  stepCarouselIndex,
} from './seasonalCarousel';

test('weekend braai includes Mrs Balls and alternates with another seasonal row even on Thursday afternoon', () => {
  const weekendBraai = SEASONAL_ROWS.find((r) => r.id === 'weekend-braai');
  assert.ok(weekendBraai, 'weekend-braai row should exist');
  assert.ok(
    weekendBraai.cards.some(
      (c) => /mrs\s*ball/i.test(c.title) && /mrs\s*ball/i.test(c.query)
    ),
    'weekend-braai should include Mrs Balls item'
  );

  // Thursday 13:00 SAST (11:00 UTC) outside festive/payday should still pair Weekend braai with Midweek basics
  const thursdayAfternoon = new Date('2026-04-16T11:00:00Z');
  const rows = getActiveRows(thursdayAfternoon);
  assert.equal(rows[0]?.id, 'weekend-braai');
  assert.ok(
    rows.length >= 2,
    'Weekend braai should alternate with at least one following title'
  );
  assert.equal(rows[1]?.id, 'midweek-basics');

  // Sunday evening in December (after 18:00 SAST) should pair Festive season with Midweek basics
  const sundayEveningDec = new Date('2026-12-13T17:00:00Z');
  const decEveningRows = getActiveRows(sundayEveningDec);
  assert.deepEqual(
    decEveningRows.map((r) => r.heading),
    ['Festive season', 'Midweek basics']
  );
});

test('December weekend alternates across Weekend braai, Weekend drinks, and Festive season titles', () => {
  // Saturday 13 Dec 2026 12:00 SAST (10:00 UTC)
  const decSaturday = new Date('2026-12-13T10:00:00Z');
  const rows = getActiveRows(decSaturday);
  assert.deepEqual(
    rows.map((r) => r.heading),
    ['Weekend braai', 'Weekend drinks', 'Festive season']
  );

  // Locked 18+ collapses drinks to 1 age-gate slide while keeping all braai + festive slides
  const lockedSlides = buildSeasonalCarouselSlides(rows, false);
  assert.equal(
    lockedSlides.filter((s) => s.rowId === 'weekend-drinks').length,
    1
  );
  assert.equal(
    lockedSlides.find((s) => s.rowId === 'weekend-drinks')?.slideType,
    'age-gate'
  );
  assert.equal(lockedSlides[0]?.rowHeading, 'Weekend braai');
  assert.equal(
    lockedSlides[lockedSlides.length - 1]?.rowHeading,
    'Festive season'
  );

  // Confirmed 18+ expands weekend drinks into full drink slides
  const unlockedSlides = buildSeasonalCarouselSlides(rows, true);
  assert.equal(
    unlockedSlides.filter((s) => s.rowId === 'weekend-drinks').length,
    4
  );
});

test('stepCarouselIndex wraps cleanly forwards and backwards and clampCarouselIndex bounds shrinking lists', () => {
  assert.equal(stepCarouselIndex(0, 1, 10), 1);
  assert.equal(stepCarouselIndex(9, 1, 10), 0);
  assert.equal(stepCarouselIndex(0, -1, 10), 9);
  assert.equal(stepCarouselIndex(0, 1, 1), 0);
  assert.equal(clampCarouselIndex(12, 5), 2);
  assert.equal(clampCarouselIndex(-2, 5), 0);
  assert.equal(clampCarouselIndex(0, 0), 0);
});

test('resolveStoreOfferIndex cycles across all matched retailers (up to 7 stores) for each carousel card', () => {
  const seen = new Set<number>();
  for (let tick = 0; tick < 7; tick++) {
    seen.add(resolveStoreOfferIndex(7, tick, 1));
  }
  assert.equal(seen.size, 7);
  assert.equal(resolveStoreOfferIndex(0, 3, 2), 0);
  assert.equal(resolveStoreOfferIndex(1, 5, 2), 0);
});

test('getSectionBoundaries and resolveRowStartSlideIndex jump directly to alternating seasonal headings', () => {
  const decSaturday = new Date('2026-12-13T10:00:00Z');
  const slides = buildSeasonalCarouselSlides(getActiveRows(decSaturday), false);
  const boundaries = getSectionBoundaries(slides);

  assert.equal(boundaries.length, 3);
  assert.equal(boundaries[0]?.rowHeading, 'Weekend braai');
  assert.equal(boundaries[0]?.startIndex, 0);
  assert.equal(boundaries[1]?.rowHeading, 'Weekend drinks');
  assert.equal(boundaries[2]?.rowHeading, 'Festive season');

  const festiveIdx = resolveRowStartSlideIndex(slides, 'festive-season');
  assert.equal(slides[festiveIdx]?.rowHeading, 'Festive season');
});
