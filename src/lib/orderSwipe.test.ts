import assert from 'node:assert/strict';
import test from 'node:test';
import {
  clampOrderSwipeOffset,
  ORDER_SWIPE_THRESHOLD_PX,
  resolveOrderSwipeAction,
} from './orderSwipe';

test('resolveOrderSwipeAction removes on sufficient left swipe and toggles check on right swipe', () => {
  assert.equal(resolveOrderSwipeAction(-ORDER_SWIPE_THRESHOLD_PX, 4), 'remove');
  assert.equal(resolveOrderSwipeAction(-110, -18), 'remove');
  assert.equal(resolveOrderSwipeAction(ORDER_SWIPE_THRESHOLD_PX, 6), 'toggle-check');
  assert.equal(resolveOrderSwipeAction(96, 12), 'toggle-check');
  assert.equal(resolveOrderSwipeAction(-40, 2), 'none');
  assert.equal(resolveOrderSwipeAction(40, 2), 'none');
});

test('resolveOrderSwipeAction ignores vertical scroll gestures', () => {
  assert.equal(resolveOrderSwipeAction(-80, 90), 'none');
  assert.equal(resolveOrderSwipeAction(80, -80), 'none');
  assert.equal(resolveOrderSwipeAction(NaN, 0), 'none');
});

test('clampOrderSwipeOffset caps horizontal drag cleanly', () => {
  assert.equal(clampOrderSwipeOffset(-250), -128);
  assert.equal(clampOrderSwipeOffset(250), 128);
  assert.equal(clampOrderSwipeOffset(-48), -48);
  assert.equal(clampOrderSwipeOffset(NaN), 0);
});
