import assert from 'node:assert/strict';
import test from 'node:test';
import {endsSoonDays, endsSoonLabel} from './endsSoon';

test('flags only dates from today to three days ahead', () => {
  assert.equal(endsSoonDays('2027-01-03', '2026-12-30'), null);
  assert.equal(endsSoonDays('2027-01-03', '2026-12-31'), 3);
  assert.equal(endsSoonDays('2027-01-03', '2027-01-03'), 0);
  assert.equal(endsSoonDays('2027-01-03', '2027-01-04'), null);
  assert.equal(endsSoonDays('', '2026-12-31'), null);
  assert.equal(endsSoonLabel(0), 'ends today');
  assert.equal(endsSoonLabel(1), 'ends tomorrow');
  assert.equal(endsSoonLabel(3), 'ends in 3 days');
});
