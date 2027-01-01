import assert from 'node:assert/strict';
import test from 'node:test';
import {isMobileData} from './shopDemand';

test('holds the large shop back only on mobile data or slow links', () => {
  assert.equal(isMobileData(undefined), false);
  assert.equal(isMobileData({type: 'wifi', effectiveType: '4g'}), false);
  assert.equal(isMobileData({effectiveType: '4g'}), false);
  assert.equal(isMobileData({type: 'cellular', effectiveType: '4g'}), true);
  assert.equal(isMobileData({effectiveType: 'slow-2g'}), true);
  assert.equal(isMobileData({effectiveType: '3g'}), true);
});
