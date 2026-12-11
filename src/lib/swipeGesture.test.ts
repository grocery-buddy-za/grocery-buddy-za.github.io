import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampSwipeOffset,
  detectSwipeDirectionLock,
  isInteractiveSwipeElement,
  resolveSwipeOutcome,
  SWIPE_CHECK_THRESHOLD_PX,
  SWIPE_MAX_OFFSET_PX,
  SWIPE_REMOVE_THRESHOLD_PX,
} from './swipeGesture';

test('detectSwipeDirectionLock separates horizontal row swipes from vertical page scrolling', () => {
  assert.equal(detectSwipeDirectionLock(4, 2), 'pending');
  assert.equal(detectSwipeDirectionLock(28, 8), 'horizontal');
  assert.equal(detectSwipeDirectionLock(-32, 10), 'horizontal');
  assert.equal(detectSwipeDirectionLock(8, 22), 'vertical');
  assert.equal(detectSwipeDirectionLock(18, 20), 'vertical');
});

test('clampSwipeOffset smoothly caps drag distance within max bounds', () => {
  assert.equal(clampSwipeOffset(0), 0);
  assert.equal(clampSwipeOffset(40), 40);
  assert.equal(clampSwipeOffset(-40), -40);
  assert.ok(clampSwipeOffset(300) <= SWIPE_MAX_OFFSET_PX);
  assert.ok(clampSwipeOffset(-300) >= -SWIPE_MAX_OFFSET_PX);
});

test('resolveSwipeOutcome triggers check on right swipe and remove on left swipe', () => {
  assert.equal(resolveSwipeOutcome(20), 'none');
  assert.equal(resolveSwipeOutcome(-20), 'none');
  assert.equal(resolveSwipeOutcome(SWIPE_CHECK_THRESHOLD_PX), 'check');
  assert.equal(resolveSwipeOutcome(95), 'check');
  assert.equal(resolveSwipeOutcome(-SWIPE_REMOVE_THRESHOLD_PX), 'remove');
  assert.equal(resolveSwipeOutcome(-110), 'remove');
  assert.equal(resolveSwipeOutcome(-90, {allowLeft: false}), 'none');
});

test('isInteractiveSwipeElement ignores drags started on inner buttons or inputs', () => {
  assert.equal(
    isInteractiveSwipeElement({tagName: 'BUTTON', parentElement: null}),
    true
  );
  assert.equal(
    isInteractiveSwipeElement({
      tagName: 'SVG',
      parentElement: {tagName: 'BUTTON', parentElement: null},
    }),
    true
  );
  assert.equal(
    isInteractiveSwipeElement({
      tagName: 'DIV',
      getAttribute: (name: string) => (name === 'data-no-swipe' ? 'true' : null),
      parentElement: null,
    }),
    true
  );
  assert.equal(
    isInteractiveSwipeElement({
      tagName: 'SPAN',
      parentElement: {tagName: 'DIV', parentElement: null},
    }),
    false
  );
});
