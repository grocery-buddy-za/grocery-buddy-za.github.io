import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {test} from 'node:test';
import {
  REWARDS_AFFILIATION_NOTICE,
  filterRewardsForShop,
  getRewardCardAccent,
  getRewardSafeLink,
  isRewardsShop,
  parseRewardsPerks,
} from './rewardsPerks.ts';

test('getRewardSafeLink accepts http/https and rejects empty or unsafe URLs', () => {
  assert.equal(getRewardSafeLink(''), null);
  assert.equal(getRewardSafeLink('   '), null);
  assert.equal(getRewardSafeLink(null), null);
  assert.equal(getRewardSafeLink('javascript:alert(1)'), null);
  assert.equal(getRewardSafeLink('data:text/html,hi'), null);
  assert.equal(getRewardSafeLink('not-a-url'), null);
  assert.equal(
    getRewardSafeLink('https://www.checkers.co.za'),
    'https://www.checkers.co.za/',
  );
  assert.equal(
    getRewardSafeLink('  http://example.co.za/info  '),
    'http://example.co.za/info',
  );
});

test('parseRewardsPerks validates fields, trims strings, and preserves empty links', () => {
  const parsed = parseRewardsPerks([
    {
      title: '  Demo Perk  ',
      offer: ' Up to 10% back. ',
      stores: ['Checkers', ' SHOPRITE ', ''],
      note: '  Monthly cap. ',
      link: '',
      lastChecked: '2026-12-30',
    },
    {
      title: 'Bad Scheme',
      offer: 'Should strip link',
      stores: ['checkers'],
      note: '',
      link: 'javascript:alert(1)',
      lastChecked: '2026-12-30',
    },
    {title: 'Missing offer', stores: ['checkers'], lastChecked: '2026-12-30'},
    {title: 'No stores', offer: 'Free', stores: [], lastChecked: '2026-12-30'},
    null,
    'oops',
  ]);

  assert.equal(parsed.length, 2);
  assert.deepEqual(parsed[0], {
    title: 'Demo Perk',
    offer: 'Up to 10% back.',
    stores: ['checkers', 'shoprite'],
    note: 'Monthly cap.',
    link: '',
    lastChecked: '2026-12-30',
  });
  assert.equal(parsed[1].link, '');
});

test('parseRewardsPerks returns empty array for non-array input', () => {
  assert.deepEqual(parseRewardsPerks(null), []);
  assert.deepEqual(parseRewardsPerks({}), []);
  assert.deepEqual(parseRewardsPerks('invalid'), []);
});

test('filterRewardsForShop only returns perks for Checkers and Shoprite', () => {
  const perks = parseRewardsPerks([
    {
      title: 'Both',
      offer: 'Applies to both',
      stores: ['checkers', 'shoprite'],
      note: '',
      link: '',
      lastChecked: '2026-12-30',
    },
    {
      title: 'Checkers Only',
      offer: 'Applies to Checkers',
      stores: ['checkers'],
      note: '',
      link: '',
      lastChecked: '2026-12-30',
    },
  ]);

  assert.equal(isRewardsShop('checkers'), true);
  assert.equal(isRewardsShop('shoprite'), true);
  assert.equal(isRewardsShop('pnp'), false);
  assert.equal(isRewardsShop('all'), false);

  assert.deepEqual(
    filterRewardsForShop(perks, 'checkers').map((p) => p.title),
    ['Both', 'Checkers Only'],
  );
  assert.deepEqual(
    filterRewardsForShop(perks, 'shoprite').map((p) => p.title),
    ['Both'],
  );
  assert.deepEqual(filterRewardsForShop(perks, 'pnp'), []);
  assert.deepEqual(filterRewardsForShop(perks, 'all'), []);
  assert.deepEqual(filterRewardsForShop(perks, 'spar'), []);
});

test('public/rewards.json contains the 5 required perks with lastChecked 2026-12-30', () => {
  const raw = JSON.parse(
    readFileSync(resolve(process.cwd(), 'public/rewards.json'), 'utf8'),
  );
  const perks = parseRewardsPerks(raw);

  assert.equal(perks.length, 5);
  assert.deepEqual(
    perks.map((p) => p.title),
    [
      'Astron Energy',
      'Standard Bank',
      'Discovery Vitality',
      'Absa Rewards',
      'Xtra Savings Plus',
    ],
  );
  for (const perk of perks) {
    assert.equal(perk.lastChecked, '2026-12-30');
    assert.ok(perk.offer.length > 0);
    assert.ok(perk.stores.length > 0);
    if (perk.link) {
      assert.match(perk.link, /^https:\/\//);
    }
  }
  assert.equal(filterRewardsForShop(perks, 'checkers').length, 5);
  assert.equal(filterRewardsForShop(perks, 'shoprite').length, 3);
  assert.equal(
    REWARDS_AFFILIATION_NOTICE,
    'Grocery Buddy is not affiliated with these providers.',
  );
});

test('getRewardCardAccent returns distinct colour classes without throwing', () => {
  const astron = getRewardCardAccent('Astron Energy');
  const std = getRewardCardAccent('Standard Bank');
  const vitality = getRewardCardAccent('Discovery Vitality');
  const absa = getRewardCardAccent('Absa Rewards');
  const xtra = getRewardCardAccent('Xtra Savings Plus');
  const fallback = getRewardCardAccent('Other Provider');

  assert.notEqual(astron.barClass, std.barClass);
  assert.notEqual(std.barClass, vitality.barClass);
  assert.notEqual(vitality.barClass, absa.barClass);
  assert.notEqual(absa.barClass, xtra.barClass);
  assert.ok(fallback.barClass.length > 0);
});
