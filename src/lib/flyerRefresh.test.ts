import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeFlyerSchedule,
  FLYER_REFRESH_INTERVAL_MS,
  formatFlyerSyncAge,
  isCompleteLiveFlyerSnapshot,
  isFlyerSnapshotStale,
  isValidLiveFlyerSnapshot,
} from './flyerRefresh';

test('computeFlyerSchedule calculates deterministic refresh and expiry timestamps', () => {
  const base = Date.parse('2026-12-10T06:00:00.000Z');
  const schedule = computeFlyerSchedule(base, FLYER_REFRESH_INTERVAL_MS);
  assert.equal(schedule.refreshedAtIso, '2026-12-10T06:00:00.000Z');
  assert.equal(schedule.nextRefreshAtIso, '2026-12-10T12:00:00.000Z');
  assert.equal(schedule.expiresAtMs, base + FLYER_REFRESH_INTERVAL_MS);
});

test('isValidLiveFlyerSnapshot accepts fresh snapshots and rejects stale or malformed data', () => {
  const now = Date.parse('2026-12-10T12:00:00.000Z');
  const fresh = {
    refreshedAt: '2026-12-10T09:00:00.000Z',
    nextRefreshAt: '2026-12-10T15:00:00.000Z',
    catalogues: [
      {
        storeKey: 'pnp',
        store: 'Pick n Pay',
        title: 'Weekly specials',
        validLabel: 'Weekly',
        url: 'https://www.pnp.co.za',
        color: '#003876',
        source: 'live',
      },
    ],
  };
  assert.equal(isValidLiveFlyerSnapshot(fresh, now), true);
  assert.equal(isCompleteLiveFlyerSnapshot(fresh, now), false);

  const complete = {
    ...fresh,
    catalogues: [
      ...fresh.catalogues,
      {
        storeKey: 'spar',
        store: 'SPAR',
        title: 'Weekly Specials',
        validLabel: 'Weekly',
        url: 'https://www.spar.co.za',
        color: '#006837',
        source: 'live',
      },
    ],
  };
  assert.equal(isCompleteLiveFlyerSnapshot(complete, now), true);

  const expired = {
    ...fresh,
    refreshedAt: '2026-12-08T00:00:00.000Z',
  };
  assert.equal(isValidLiveFlyerSnapshot(expired, now), false);
  assert.equal(isValidLiveFlyerSnapshot({refreshedAt: fresh.refreshedAt, catalogues: []}, now), false);
  assert.equal(isValidLiveFlyerSnapshot(null, now), false);
});

test('formatFlyerSyncAge and isFlyerSnapshotStale format relative times cleanly', () => {
  const now = Date.parse('2026-12-10T12:00:00.000Z');
  assert.equal(formatFlyerSyncAge('2026-12-10T11:59:10.000Z', now), 'Just synced');
  assert.equal(formatFlyerSyncAge('2026-12-10T11:35:00.000Z', now), 'Synced 25m ago');
  assert.equal(formatFlyerSyncAge('2026-12-10T08:00:00.000Z', now), 'Synced 4h ago');
  assert.equal(formatFlyerSyncAge('2026-12-08T12:00:00.000Z', now), 'Synced 2d ago');
  assert.equal(formatFlyerSyncAge(undefined, now), '');

  assert.equal(isFlyerSnapshotStale('2026-12-10T08:00:00.000Z', now), false);
  assert.equal(isFlyerSnapshotStale('2026-12-10T04:00:00.000Z', now), true);
  assert.equal(isFlyerSnapshotStale(null, now), true);
});
