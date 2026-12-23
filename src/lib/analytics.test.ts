import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_GOATCOUNTER_ENDPOINT,
  applyAnalyticsEventToDay,
  buildGoatCounterPayload,
  buildMetricsSummary,
  normalizeAnalyticsRef,
  normalizeGoatCounterEndpoint,
  parseCampaignFromSearch,
  resolveGoatCounterEndpoint,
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
  assert.equal(normalizeAnalyticsRef('fb'), 'facebook');
  assert.equal(normalizeAnalyticsRef('instagram'), 'instagram');
  assert.equal(normalizeAnalyticsRef('ig'), 'instagram');
  assert.equal(normalizeAnalyticsRef('play'), 'play');
  assert.equal(normalizeAnalyticsRef('random-blog'), 'other');
  assert.equal(normalizeAnalyticsRef(''), 'direct');

  for (const ev of [
    'daily_link_visit',
    'search_run',
    'basket_item_added',
    'item_shared',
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

test('applyAnalyticsEventToDay and buildMetricsSummary aggregate 30-day counts, tracked link visits, and D1/D7 return rates', () => {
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
  day1 = applyAnalyticsEventToDay(day1, {
    event: 'daily_link_visit',
    ref: 'facebook',
    postType: 'hero_deal',
    day: '2026-12-18',
  });
  day1 = applyAnalyticsEventToDay(day1, {
    event: 'search_run',
    ref: 'facebook',
    day: '2026-12-18',
  });
  day1 = applyAnalyticsEventToDay(day1, {
    event: 'basket_item_added',
    ref: 'facebook',
    day: '2026-12-18',
  });
  day1 = applyAnalyticsEventToDay(day1, {
    event: 'item_shared',
    ref: 'instagram',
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
  assert.equal(summary.totalEvents, 7);
  assert.equal(summary.totalUniqueUserDays, 2);
  assert.equal(summary.totalReturningUserDays, 1);
  assert.equal(summary.eventTotals.app_open, 2);
  assert.equal(summary.eventTotals.list_created, 1);
  assert.equal(summary.eventTotals.daily_link_visit, 1);
  assert.equal(summary.eventTotals.search_run, 1);
  assert.equal(summary.eventTotals.basket_item_added, 1);
  assert.equal(summary.eventTotals.item_shared, 1);
  assert.equal(summary.refTotals.whatsapp, 2);
  assert.equal(summary.refTotals.facebook, 3);
  assert.equal(summary.refTotals.instagram, 1);
  assert.equal(summary.refTotals.tiktok, 1);
  assert.equal(summary.campaignVisitTotals?.['facebook:hero_deal'], 1);
  assert.equal(summary.d1ReturnRatePct, 100);
  assert.equal(summary.d7ReturnRatePct, 0);
});

test('parseCampaignFromSearch and buildGoatCounterPayload keep only allowlisted non-PII tags', () => {
  const parsed = parseCampaignFromSearch(
    '?utm_source=tiktok&utm_medium=social&utm_campaign=daily_price_gap&ref=tiktok&email=secret@example.com'
  );
  assert.deepEqual(parsed, {
    ref: 'tiktok',
    postType: 'price_gap',
    hasTrackedCampaign: true,
  });

  const badCampaign = parseCampaignFromSearch('?utm_source=ig&utm_campaign=user_typed_text');
  assert.deepEqual(badCampaign, {
    ref: 'instagram',
    postType: null,
    hasTrackedCampaign: true,
  });

  const visitPayload = buildGoatCounterPayload('daily_link_visit', {
    ref: 'whatsapp',
    postType: 'family_basket',
  });
  assert.deepEqual(visitPayload, {
    p: '/e/daily_link_visit/whatsapp/family_basket',
    t: 'Daily link visit (whatsapp · family_basket)',
    e: true,
  });

  const searchPayload = buildGoatCounterPayload('search_run', {
    ref: 'direct',
    postType: null,
  });
  assert.equal(searchPayload.p, '/e/search_run');
  assert.equal(searchPayload.e, true);
  assert.ok(!searchPayload.p.includes('secret'));
});

test('normalizeGoatCounterEndpoint and resolveGoatCounterEndpoint wire the live endpoint cleanly on prod hosts only', () => {
  assert.equal(
    normalizeGoatCounterEndpoint('https://grocerybuddyza.goatcounter.com/count?p=manual-test&e=true'),
    DEFAULT_GOATCOUNTER_ENDPOINT
  );
  assert.equal(
    normalizeGoatCounterEndpoint('  https://grocerybuddyza.goatcounter.com/count/  '),
    DEFAULT_GOATCOUNTER_ENDPOINT
  );
  assert.equal(normalizeGoatCounterEndpoint('http://grocerybuddyza.goatcounter.com/count'), '');
  assert.equal(normalizeGoatCounterEndpoint('https://grocerybuddyza.goatcounter.com/other'), '');
  assert.equal(normalizeGoatCounterEndpoint('not-a-url'), '');

  assert.equal(
    resolveGoatCounterEndpoint('', 'www.grocerybuddyza.co.za'),
    DEFAULT_GOATCOUNTER_ENDPOINT
  );
  assert.equal(
    resolveGoatCounterEndpoint('', 'grocery-buddy-za.github.io'),
    DEFAULT_GOATCOUNTER_ENDPOINT
  );
  assert.equal(resolveGoatCounterEndpoint('', 'localhost'), '');
  assert.equal(
    resolveGoatCounterEndpoint('', 'ais-dev-example.run.app'),
    ''
  );
  assert.equal(
    resolveGoatCounterEndpoint('https://custom.goatcounter.com/count', 'localhost'),
    'https://custom.goatcounter.com/count'
  );
});
