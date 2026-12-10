import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildRepoFallbackUrl,
  clearSessionFailedImages,
  getPreferredImageSrc,
  hasImageFailed,
  markHotlinkFailed,
} from './productImages';

test('getPreferredImageSrc keeps direct HTTPS retailer URLs first without forcing proxy', () => {
  const direct =
    'https://assets.woolworthsstatic.co.za/White-Hamburger-Rolls.jpg';
  const result = getPreferredImageSrc(direct);
  assert.equal(result.src, direct);
  assert.equal(result.isProxied, false);
});

test('markHotlinkFailed stores failures in session memory only', () => {
  clearSessionFailedImages();
  const badUrl = 'https://promofomo.co.za/product_images/checkers/missing.webp';
  assert.equal(hasImageFailed(badUrl), false);
  markHotlinkFailed(badUrl);
  assert.equal(hasImageFailed(badUrl), true);
  clearSessionFailedImages();
  assert.equal(hasImageFailed(badUrl), false);
});

test('buildRepoFallbackUrl builds GitHub Pages Tier-2 fallback URLs for failed external CDNs', () => {
  assert.equal(
    buildRepoFallbackUrl(
      'woolworths',
      'https://assets.woolworthsstatic.co.za/clover-milk-2l.jpg?w=400'
    ),
    'https://shampollionn.github.io/grocery-buddy-za-product-images/public/img/woolies/clover-milk-2l.jpg'
  );
  assert.equal(
    buildRepoFallbackUrl(
      'shoprite',
      'https://shampollionn.github.io/grocery-buddy-za-product-images/public/img/shoprite/abc.webp'
    ),
    null
  );
});
