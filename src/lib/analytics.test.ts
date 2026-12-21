import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyAnalyticsEventToDay,
  buildMetricsSummary,
  normalizeAnalyticsRef,
  validateAnalyticsIngestPayload,
} from './analyticsCore';

test('validateAnalyticsIngestPayload accepts allowed events and rejects unknown ones', () => {
  const ok = validateAnalyticsIngestPayload(
    {
      event: 'compare_run',
      ref: 'whatsapp',
      day: '2026-12-19',
      isNewToday: true,
      isReturning: true,
      isD1: true,
      d1Eligible: true,
    },
    '2026-12-19'
  );
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.equal(ok.payload.event, 'compare_run');
    assert.equal(ok.payload.ref, 'whatsapp');
    assert.equal(ok.payload.isD1, true);
  }

  assert.equal(validateAnalyticsIngestPayload({event: 'evil_event', day: '2026-12-19'}).ok, false);
  assert.equal(validateAnalyticsIngestPayload(null).ok, false);
  assert.equal(normalizeAnalyticsRef('wa'), 'whatsapp');
  assert.equal(normalizeAnalyticsRef('TikTok'), 'tiktok');
  assert.equal(normalizeAnalyticsRef('play'), 'play');
  assert.equal(normalizeAnalyticsRef('random-blog'), 'other');
  assert.equal(normalizeAnalyticsRef(''), 'direct');

  for (const ev of [
    'pwa_installed',
    'install_card_shown',
    'install_clicked',
    'install_accepted',
    'install_dismissed',
  ]) {
    const res = validateAnalyticsIngestPayload(
      {event: ev, ref: 'direct', day: '2026-12-20'},
      '2026-12-20'
    );
    assert.equal(res.ok, true, `Expected analytics event ${ev} to be allowed`);
  }
});

test('applyAnalyticsEventToDay and buildMetricsSummary aggregate 30-day counts and D1/D7 return rates', () => {
  let day1 = applyAnalyticsEventToDay(undefined, {
    event: 'app_open',
    ref: 'whatsapp',
    day: '2026-12-18',
    isNewToday: true,
  });
  day1 = applyAnalyticsEventToDay(day1, {
    event: 'list_created',
    ref: 'whatsapp',
    day: '2026-12-18',
  });
  const day2 = applyAnalyticsEventToDay(undefined, {
    event: 'app_open',
    ref: 'tiktok',
    day: '2026-12-19',
    isNewToday: true,
    isReturning: true,
    d1Eligible: true,
    isD1: true,
    d7Eligible: true,
    isD7: false,
  });

  const summary = buildMetricsSummary(
    {'2026-12-18': day1, '2026-12-19': day2},
    30,
    '2026-12-19'
  );

  assert.equal(summary.days.length, 30);
  assert.equal(summary.totalEvents, 3);
  assert.equal(summary.totalUniqueUserDays, 2);
  assert.equal(summary.totalReturningUserDays, 1);
  assert.equal(summary.eventTotals.app_open, 2);
  assert.equal(summary.eventTotals.list_created, 1);
  assert.equal(summary.refTotals.whatsapp, 2);
  assert.equal(summary.refTotals.tiktok, 1);
  assert.equal(summary.d1ReturnRatePct, 100);
  assert.equal(summary.d7ReturnRatePct, 0);
});
