import assert from 'node:assert/strict';
import test from 'node:test';
import {
  cleanHotlinkSearchTerm,
  hasCompetingStoreUrlHost,
  isGenericUnbrandedItemName,
  isImageUrlSizeCompatible,
  isSizeAndPackCompatible,
  isStrictHotlinkMatch,
  makeBrandCacheKey,
  parseProductSizeAndPack,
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

test('rejects mismatched sizes, units, and single-vs-multipack combinations', () => {
  assert.equal(isSizeAndPackCompatible('Long Life Full Cream Milk 250 ml', 'Long Life Full Cream Milk 1 L'), false);
  assert.equal(isSizeAndPackCompatible('Long Life Full Cream Milk 250 ml', 'Long Life Full Cream Milk 6 x 250 ml'), false);
  assert.equal(isSizeAndPackCompatible('Long Life Full Cream Milk 250 ml', 'Long Life Full Cream Milk 6 x 1 L'), false);
  assert.equal(isSizeAndPackCompatible('Long Life Full Cream Milk 1 L', 'Long Life Full Cream Milk 6 x 1 L'), false);
  assert.equal(isSizeAndPackCompatible('Long Life Full Cream Milk 6 x 250 ml', 'Long Life Full Cream Milk 1.5 L'), false);
  assert.equal(isSizeAndPackCompatible('Twinsaver Toilet Rolls 8 Pack', 'Twinsaver Toilet Rolls 18 Rolls'), false);
  assert.equal(isSizeAndPackCompatible('Spice Season Shisanyama 200g', 'Robertsons Shisanyama 200ml'), false);
  assert.equal(isSizeAndPackCompatible('Rainbow Slaw 300 g', 'Rainbow Slaw 350 g'), false);
  assert.equal(isSizeAndPackCompatible('Sugarlean Jellies 70 g', 'Amajoya Candy 75 g'), false);
  assert.equal(isSizeAndPackCompatible('Clover Full Cream Milk 6 x 1L', 'Clover UHT Milk 6x1000ml'), true);
});

test('validates Woolworths URL slugs without false positives on nappy weight ranges or formula stages', () => {
  assert.equal(
    isImageUrlSizeCompatible(
      'Long Life Full Cream Milk 250 ml',
      'https://assets.woolworthsstatic.co.za/Long-Life-Full-Cream-Milk-6-x-1-L-6009189123456.jpg'
    ),
    false
  );
  assert.equal(
    isImageUrlSizeCompatible(
      'Long Life Full Cream Milk 6 x 1 L',
      'https://assets.woolworthsstatic.co.za/Long-Life-Full-Cream-Milk-6-x-1-L-6009189123456.jpg'
    ),
    true
  );
  assert.equal(
    isImageUrlSizeCompatible(
      'Grapefruit 300 g',
      'https://assets.woolworthsstatic.co.za/Sparkling-Ruby-Grapefruit-Drink-Can-300-ml-6009233360428.jpg'
    ),
    false
  );
  assert.deepEqual(
    parseProductSizeAndPack('Pampers-Premium-Care-No-3-6-10-kg-Nappies-60-pk', {isSlug: true}),
    {pack: 60, hasExplicitPack: true, unitValue: null, unit: null, totalValue: null}
  );
  assert.equal(
    isImageUrlSizeCompatible(
      'Alula Gold 3 900 g',
      'https://assets.woolworthsstatic.co.za/Alula-Gold-3-900-g-6009123456789.jpg'
    ),
    true
  );
});

