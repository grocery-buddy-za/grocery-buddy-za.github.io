import assert from 'node:assert/strict';
import test from 'node:test';
import {
  cleanHotlinkSearchTerm,
  hasCompetingStoreUrlHost,
  isGenericUnbrandedItemName,
  isStrictHotlinkMatch,
  makeBrandCacheKey,
} from './imageMatching';

test('normalizes apostrophes and spaced units when searching and building brand keys', () => {
  assert.equal(
    cleanHotlinkSearchTerm("Kara Nichha's Peanuts 40g"),
    'Kara Nichha Peanuts 40g'
  );
  assert.equal(
    cleanHotlinkSearchTerm('JOHNSON’S Baby Oil 200 ml'),
    'JOHNSON Baby Oil 200ml'
  );
  assert.equal(
    makeBrandCacheKey('Checkers Jacobs Kronung Instant Coffee 200 g'),
    makeBrandCacheKey('Pick n Pay Jacobs Kronung Instant Coffee 200g')
  );
});

test('matches plural/descriptor variants like Sugarlean jellies and Plush neutral shampoo', () => {
  assert.equal(
    isStrictHotlinkMatch(
      'Sugarlean Snake Worms Fruit Jelly Sweets 70 g',
      'Sugarlean Sugar Free Snake Worms Jellies 70g',
      'makro',
      'pnp'
    ),
    true
  );
  assert.equal(
    isStrictHotlinkMatch(
      'Plush Neutral Shoe Shampoo 200ml',
      'Plush Shoe Shampoo 200ml',
      'checkers',
      'pnp'
    ),
    true
  );
  assert.equal(
    isStrictHotlinkMatch(
      'Yardley English Blazer Gold Deodorant Spray - For Men 125 ml',
      'Yardley English Blazer Gold Deodorant 125ml',
      'makro',
      'pnp'
    ),
    true
  );
});

test('blocks sauces/seasonings from matching meat cuts or staples', () => {
  assert.equal(
    isStrictHotlinkMatch(
      'Lamb Braai Chops Per kg',
      'Jan Braai Potjie Sauce Classic Lamb 400g',
      'checkers',
      'takealot'
    ),
    false
  );
});

test('rejects competing private-label images across stores while allowing same-store match', () => {
  assert.equal(
    isStrictHotlinkMatch(
      'No Name Frozen Chicken Braaipack 5kg',
      'No Name Frozen Chicken Braaipack 5kg',
      'pnp',
      'pnp'
    ),
    true
  );
  assert.equal(
    isStrictHotlinkMatch(
      'Checkers Housebrand White Single Ply Toilet Roll',
      'No Name 1 Ply Single Toilet Tissue',
      'checkers',
      'pnp'
    ),
    false
  );
});

test('blocks generic unbranded bakery/fresh/butchery items across stores and detects competing store CDN hosts', () => {
  assert.equal(isGenericUnbrandedItemName('Brown Hamburger Roll'), true);
  assert.equal(isGenericUnbrandedItemName('White Hamburger Rolls 6-Pack'), true);
  assert.equal(isGenericUnbrandedItemName('Baked Beans in Tomato Sauce 400g'), true);
  assert.equal(isGenericUnbrandedItemName('Sasko Premium Sliced Brown Bread 700g'), false);

  assert.equal(
    isStrictHotlinkMatch(
      'Brown Hamburger Roll',
      'White Hamburger Rolls 6 pk',
      'shoprite',
      'woolworths'
    ),
    false
  );
  assert.equal(
    hasCompetingStoreUrlHost(
      'https://assets.woolworthsstatic.co.za/White-Hamburger-Rolls.jpg',
      'shoprite'
    ),
    true
  );
  assert.equal(
    hasCompetingStoreUrlHost(
      'https://assets.woolworthsstatic.co.za/White-Hamburger-Rolls.jpg',
      'woolworths'
    ),
    false
  );
});
