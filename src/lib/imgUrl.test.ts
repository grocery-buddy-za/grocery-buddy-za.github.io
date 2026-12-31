import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildRepoFallbackUrl,
  extractImageFilename,
  hideBrokenImage,
  imgUrl,
  isHostedProductImageUrl,
  PLACEHOLDER_IMAGE_URL,
  PRODUCT_IMAGES_BASE_URL,
  PRODUCT_IMAGES_HOST,
  resolveFallbackImageSrc,
  resolveProductImageSrc,
  rewriteLegacyProductImageUrl,
  SHOP_FOLDERS,
} from './imgUrl';

test('PRODUCT_IMAGES_BASE_URL uses the R2 custom domain and SHOP_FOLDERS keeps existing folder names', () => {
  assert.equal(PRODUCT_IMAGES_BASE_URL, 'https://images.grocerybuddyza.co.za/');
  assert.equal(PRODUCT_IMAGES_HOST, 'images.grocerybuddyza.co.za');
  assert.deepEqual(SHOP_FOLDERS, {
    checkers: 'checkers',
    pnp: 'pnp',
    makro: 'makro',
    shoprite: 'shoprite',
    spar: 'spar',
    woolworths: 'woolies',
    woolies: 'woolies',
    dischem: 'dischem',
    clicks: 'clicks',
  });
});

test('imgUrl builds encoded R2 URLs and strips full paths to filename', () => {
  assert.equal(
    imgUrl('checkers', 'f58cca934b3e3eb6.webp'),
    `${PRODUCT_IMAGES_BASE_URL}checkers/f58cca934b3e3eb6.webp`
  );
  assert.equal(
    imgUrl('Checkers', '/img/checkers/f58cca934b3e3eb6.webp'),
    `${PRODUCT_IMAGES_BASE_URL}checkers/f58cca934b3e3eb6.webp`
  );
  assert.equal(
    imgUrl('pnp', 'public/img/pnp/clover milk (2L) + bonus.jpg?v=3'),
    `${PRODUCT_IMAGES_BASE_URL}pnp/clover%20milk%20(2L)%20%2B%20bonus.jpg`
  );
  assert.equal(
    imgUrl('pnp', 'public/img/pnp/clover milk 2L.jpg'),
    `${PRODUCT_IMAGES_BASE_URL}pnp/clover%20milk%202L.jpg`
  );
  // Avoids double-encoding already percent-encoded filenames
  assert.equal(
    imgUrl('makro', 'img\\makro\\sugar%20free%20bar.png'),
    `${PRODUCT_IMAGES_BASE_URL}makro/sugar%20free%20bar.png`
  );
  assert.equal(
    imgUrl('shoprite', '/img/shoprite/006aa25d4b55c627.webp'),
    `${PRODUCT_IMAGES_BASE_URL}shoprite/006aa25d4b55c627.webp`
  );
  assert.equal(
    imgUrl('woolworths', '000d8d6c3eb706fd.jpg'),
    `${PRODUCT_IMAGES_BASE_URL}woolies/000d8d6c3eb706fd.jpg`
  );
  assert.equal(
    imgUrl('woolies', '/img/woolies/091bd284bca12702.jpg'),
    `${PRODUCT_IMAGES_BASE_URL}woolies/091bd284bca12702.jpg`
  );
  assert.equal(
    imgUrl('dischem', 'abc.webp'),
    `${PRODUCT_IMAGES_BASE_URL}dischem/abc.webp`
  );
  assert.equal(
    imgUrl('clicks', 'abc.webp'),
    `${PRODUCT_IMAGES_BASE_URL}clicks/abc.webp`
  );
  assert.equal(
    imgUrl('spar', 'abc.webp'),
    `${PRODUCT_IMAGES_BASE_URL}spar/abc.webp`
  );
  assert.equal(imgUrl('unknownshop', 'abc.webp'), '');
  assert.equal(imgUrl('checkers', ''), '');
  assert.equal(imgUrl('checkers', '/img/checkers/..'), '');
});

test('extractImageFilename handles bare filenames, Unix/Windows paths, and URLs', () => {
  assert.equal(extractImageFilename('abc.webp'), 'abc.webp');
  assert.equal(extractImageFilename('images/abc.webp'), 'abc.webp');
  assert.equal(extractImageFilename('/img/pnp/abc.jpg?w=400#top'), 'abc.jpg');
  assert.equal(extractImageFilename('C:\\imgs\\makro\\item 1.png'), 'item 1.png');
  assert.equal(
    extractImageFilename(
      'https://raw.githubusercontent.com/org/repo/main/public/img/checkers/a1b2.webp'
    ),
    'a1b2.webp'
  );
});

test('resolveProductImageSrc rewrites local/repo paths via imgUrl and drops unmapped local shops', () => {
  const expectedCheckers = `${PRODUCT_IMAGES_BASE_URL}checkers/f58cca934b3e3eb6.webp`;
  assert.equal(
    resolveProductImageSrc('/img/checkers/f58cca934b3e3eb6.webp'),
    expectedCheckers
  );
  assert.equal(
    resolveProductImageSrc('public/img/checkers/f58cca934b3e3eb6.webp'),
    expectedCheckers
  );
  assert.equal(
    resolveProductImageSrc(
      'https://raw.githubusercontent.com/grocery-buddy-za/grocery-buddy-za.github.io/main/public/img/checkers/f58cca934b3e3eb6.webp'
    ),
    expectedCheckers
  );
  assert.equal(
    resolveProductImageSrc('images/f58cca934b3e3eb6.webp', 'checkers'),
    expectedCheckers
  );
  assert.equal(
    resolveProductImageSrc('item photo.jpg', 'pnp'),
    `${PRODUCT_IMAGES_BASE_URL}pnp/item%20photo.jpg`
  );
  assert.equal(
    resolveProductImageSrc('/img/woolies/091bd284bca12702.jpg'),
    `${PRODUCT_IMAGES_BASE_URL}woolies/091bd284bca12702.jpg`
  );
  assert.equal(
    resolveProductImageSrc('/img/shoprite/006aa25d4b55c627.webp'),
    `${PRODUCT_IMAGES_BASE_URL}shoprite/006aa25d4b55c627.webp`
  );
  assert.equal(
    resolveProductImageSrc('/img/shoprite/images/018a7bbf8cb14d9c.webp'),
    `${PRODUCT_IMAGES_BASE_URL}shoprite/images/018a7bbf8cb14d9c.webp`
  );
  assert.equal(
    resolveProductImageSrc('/img/pnp/images/74db4a07595c8b76.png'),
    `${PRODUCT_IMAGES_BASE_URL}pnp/images/74db4a07595c8b76.png`
  );
  assert.equal(
    resolveProductImageSrc(
      `${PRODUCT_IMAGES_BASE_URL}pnp/images/74db4a07595c8b76.png`
    ),
    `${PRODUCT_IMAGES_BASE_URL}pnp/images/74db4a07595c8b76.png`
  );
  assert.equal(
    resolveProductImageSrc('images/74db4a07595c8b76.png', 'pnp'),
    `${PRODUCT_IMAGES_BASE_URL}pnp/images/74db4a07595c8b76.png`
  );
  assert.equal(
    resolveProductImageSrc('/img/dischem/091bd284bca12702.jpg', 'dischem'),
    `${PRODUCT_IMAGES_BASE_URL}dischem/091bd284bca12702.jpg`
  );
  // Unmapped local shop path returns null even if a different shop context is passed
  assert.equal(
    resolveProductImageSrc('/img/unknown/091bd284bca12702.jpg', 'checkers'),
    null
  );
  // Tier-2 repo fallback derives hosted URL from failed retailer CDN URL
  assert.equal(
    buildRepoFallbackUrl(
      'checkers',
      'https://promofomo.co.za/product_images/checkers/10151456PK1.webp'
    ),
    `${PRODUCT_IMAGES_BASE_URL}checkers/10151456PK1.webp`
  );
  assert.equal(
    buildRepoFallbackUrl(
      'checkers',
      `${PRODUCT_IMAGES_BASE_URL}checkers/10151456PK1.webp`
    ),
    null
  );
  // External third-party CDN URLs are preserved
  const pnpCdn = 'https://cdn-prd-02.pnp.co.za/sys-master/images/abc_400Wx400H';
  assert.equal(resolveProductImageSrc(pnpCdn, 'pnp'), pnpCdn);
  const clicksContextUrl =
    'https://clicks.co.za/medias/?context=bWFzdGVyfHByb2R1Y3QtaW1hZ2VzfDI1MjgyfGltYWdlL2pwZWd8';
  assert.equal(resolveProductImageSrc(clicksContextUrl, 'clicks'), clicksContextUrl);
  assert.equal(buildRepoFallbackUrl('clicks', clicksContextUrl), null);
  assert.equal(isHostedProductImageUrl(expectedCheckers), true);
  assert.equal(isHostedProductImageUrl(pnpCdn), false);
  assert.ok(PLACEHOLDER_IMAGE_URL.startsWith('data:image/svg+xml'));
});

test('resolveFallbackImageSrc resolves cross-shop fallbacks cleanly and returns null when absent', () => {
  assert.equal(resolveFallbackImageSrc(undefined), null);
  assert.equal(resolveFallbackImageSrc(null), null);
  assert.equal(resolveFallbackImageSrc(''), null);
  assert.equal(
    resolveFallbackImageSrc('/img/checkers/clover-2l.webp'),
    `${PRODUCT_IMAGES_BASE_URL}checkers/clover-2l.webp`
  );
  assert.equal(
    resolveFallbackImageSrc('public/assets/fallback-item.png'),
    '/assets/fallback-item.png'
  );
  assert.equal(
    resolveFallbackImageSrc('https://cdn-prd-02.pnp.co.za/sys-master/images/milk.jpg'),
    'https://cdn-prd-02.pnp.co.za/sys-master/images/milk.jpg'
  );
  // Legacy R2 dev domain and GitHub Pages product image URLs rewrite to R2 keeping exact folder/filename
  assert.equal(
    rewriteLegacyProductImageUrl(
      'https://pub-68ada4a1b5094bbe9709740628f15c68.r2.dev/woolworths/27e2452295d40c31.webp'
    ),
    'https://images.grocerybuddyza.co.za/woolworths/27e2452295d40c31.webp'
  );
  assert.equal(
    resolveProductImageSrc(
      'https://pub-68ada4a1b5094bbe9709740628f15c68.r2.dev/clicks/66268f73a1545eb8.webp',
      'clicks'
    ),
    'https://images.grocerybuddyza.co.za/clicks/66268f73a1545eb8.webp'
  );
  assert.equal(
    rewriteLegacyProductImageUrl(
      'https://shampollionn.github.io/grocery-buddy-za-product-images/public/img/pnp/images/74db4a07595c8b76.png'
    ),
    'https://images.grocerybuddyza.co.za/pnp/images/74db4a07595c8b76.png'
  );
  // External retailer URLs pass through rewriteLegacyProductImageUrl unchanged
  const pnpCdnUrl = 'https://cdn-prd-02.pnp.co.za/sys-master/images/abc_400Wx400H';
  assert.equal(rewriteLegacyProductImageUrl(pnpCdnUrl), pnpCdnUrl);
  // Reject unsafe path traversals and unknown /img/ shops
  assert.equal(resolveFallbackImageSrc('/assets/../secret.png'), null);
  assert.equal(resolveFallbackImageSrc('/img/unknown/foo.png'), null);
  assert.equal(resolveFallbackImageSrc('bare_filename_no_shop.jpg'), null);
});

test('hideBrokenImage clears src and hides element with no broken icon', () => {
  let removedAttr: string | null = null;
  const fakeImg = {
    onerror: () => {},
    style: {visibility: 'visible', display: 'block'},
    removeAttribute(name: string) {
      removedAttr = name;
    },
  } as unknown as HTMLImageElement;
  hideBrokenImage(fakeImg);
  assert.equal(fakeImg.onerror, null);
  assert.equal(removedAttr, 'src');
  assert.equal(fakeImg.style.visibility, 'hidden');
  assert.equal(fakeImg.style.display, 'none');
});
