import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildLocalIndexLookup,
  buildNationalBrandReferences,
  buildWooliesSlugEntries,
  findCrossStoreNationalBrandImage,
  mapUrlToLocalIndexAsset,
  matchWooliesItemInIndex,
  parseWooliesSlugFromUrl,
  shouldRedirectImageProxyToAsset,
  toLocalImgPath,
} from './imageIndexes';
import {PRODUCT_IMAGES_BASE_URL} from './imgUrl';

test('parses Woolworths CDN URLs and converts index entries to /img paths', () => {
  const parsed = parseWooliesSlugFromUrl(
    'https://assets.woolworthsstatic.co.za/Penne-Pasta-500-g-6009189404924.jpg?V=3DA$&o=abc&&w=310&q=85'
  );
  assert.deepEqual(parsed, {
    slugName: 'Penne Pasta 500 g',
    barcode: '6009189404924',
    prefersResized: true,
  });

  assert.equal(
    toLocalImgPath('woolies', 'images/71419f53195a1de9.jpg'),
    `${PRODUCT_IMAGES_BASE_URL}woolies/71419f53195a1de9.jpg`
  );
  assert.equal(
    toLocalImgPath('checkers', 'images/f58cca934b3e3eb6.webp'),
    `${PRODUCT_IMAGES_BASE_URL}checkers/f58cca934b3e3eb6.webp`
  );
  assert.equal(
    toLocalImgPath('pnp', 'images/74db4a07595c8b76.png'),
    `${PRODUCT_IMAGES_BASE_URL}pnp/images/74db4a07595c8b76.png`
  );
});

test('matches Woolworths items by exact slug, size-typo fallback, and blocks wrong meats', () => {
  const indexMap = {
    'https://assets.woolworthsstatic.co.za/Baked-Beans-in-Tomato-Sauce-400-g-20002480.jpg?V=siRZ&&w=310&q=85':
      'images/091bd284bca12702.jpg',
    'https://assets.woolworthsstatic.co.za/Baked-Beans-in-Tomato-Sauce-400-g-20002480.jpg?V=siRZ&':
      'images/8f42cb041bf73faf.jpg',
    'https://assets.woolworthsstatic.co.za/L-Oreal-Elvive-Extraordinary-Oil-Conditioner-300-ml-3600522713418.jpg?V=fKwC&&w=310&q=85':
      'images/1111222233334444.jpg',
    'https://assets.woolworthsstatic.co.za/Shisanyama-Style-Free-Range-Chicken-Steaks-Avg-700-g-2561000000001.jpg?V=abc&&w=310&q=85':
      'images/aaaa2222bbbb4444.jpg',
    'https://assets.woolworthsstatic.co.za/Christmas-Brandy-Fruit-Mince-Pies-6-pk-6009245432380.jpg?V=DjvI&&w=310&q=85':
      'images/32e9973be27a47ed.jpg',
  };

  const entries = buildWooliesSlugEntries(indexMap);

  assert.equal(entries.length, 5);
  assert.equal(
    matchWooliesItemInIndex('Baked Beans in Tomato Sauce 400 g', entries)
      ?.localPath,
    `${PRODUCT_IMAGES_BASE_URL}woolies/091bd284bca12702.jpg`
  );
  assert.equal(
    matchWooliesItemInIndex('Shisanyama Style Beef Steaks 700 g', entries),
    null
  );
});

test('Woolworths index matcher never maps single 250 ml or 1 L milk to a 6 x 1 L pack photo', () => {
  const entries = buildWooliesSlugEntries({
    'https://assets.woolworthsstatic.co.za/Long-Life-Full-Cream-Milk-6-x-1-L-6009100000001.jpg?V=abc&&w=310&q=85':
      'images/40215f68160b082b.jpg',
  });

  assert.equal(
    matchWooliesItemInIndex('Long Life Full Cream Milk 250 ml', entries),
    null
  );
  assert.equal(
    matchWooliesItemInIndex('Long Life Full Cream Milk 1 L', entries),
    null
  );
  assert.equal(
    matchWooliesItemInIndex('Long Life Full Cream Milk 6 x 250 ml', entries),
    null
  );
  assert.equal(
    matchWooliesItemInIndex('Long Life Full Cream Milk 6 x 1 L', entries)?.localPath,
    `${PRODUCT_IMAGES_BASE_URL}woolies/40215f68160b082b.jpg`
  );
});

test('maps live Woolworths, Checkers Sixty60, and PnP URLs to hosted assets when indexed', () => {
  const lookup = buildLocalIndexLookup(
    {
      'https://assets.woolworthsstatic.co.za/Penne-Pasta-500-g-6009189404924.jpg?V=3DA$&&w=310&q=85':
        'images/71419f53195a1de9.jpg',
    },
    {
      'https://catalog.sixty60.co.za/files/6b098c0c228f79505dee7e6b':
        'images/f58cca934b3e3eb6.webp',
      'https://catalog.sixty60.co.za/v2/files/6932847e34ec1b4cf11ed529?width=110&height=110':
        'images/292b7fa58ca7e759.webp',
    },
    undefined,
    {
      'https://cdn-prd-02.pnp.co.za/sys-master/images/known_400Wx400H':
        'images/74db4a07595c8b76.png',
    }
  );

  assert.equal(
    mapUrlToLocalIndexAsset(
      'https://assets.woolworthsstatic.co.za/Penne-Pasta-500-g-6009189404924.jpg?V=other',
      lookup
    ),
    `${PRODUCT_IMAGES_BASE_URL}woolies/71419f53195a1de9.jpg`
  );
  assert.equal(
    mapUrlToLocalIndexAsset(
      'https://catalog.sixty60.co.za/files/6b098c0c228f79505dee7e6b',
      lookup
    ),
    `${PRODUCT_IMAGES_BASE_URL}checkers/f58cca934b3e3eb6.webp`
  );
  assert.equal(
    mapUrlToLocalIndexAsset(
      'https://cdn-prd-02.pnp.co.za/sys-master/images/known_400Wx400H?v=1',
      lookup
    ),
    `${PRODUCT_IMAGES_BASE_URL}pnp/images/74db4a07595c8b76.png`
  );
  assert.equal(
    mapUrlToLocalIndexAsset(
      'https://cdn-prd-02.pnp.co.za/sys-master/images/abc_400Wx400H',
      lookup
    ),
    null
  );
});

test('cross-store national brand matcher shares PnP/Woolworths photos without leaking private brands', () => {
  const refs = buildNationalBrandReferences([
    {
      store: 'pnp',
      name: 'Clover Full Cream UHT Milk 6 x 1L',
      url: 'https://cdn-prd-02.pnp.co.za/clover-6x1l.jpg',
    },
    {
      store: 'pnp',
      name: 'PnP No Name Full Cream Milk 1L',
      url: 'https://cdn-prd-02.pnp.co.za/noname-1l.jpg',
    },
  ]);

  assert.equal(
    findCrossStoreNationalBrandImage(
      'Clover UHT Process Full Cream Milk 6 x 1L',
      'checkers',
      refs
    ),
    'https://cdn-prd-02.pnp.co.za/clover-6x1l.jpg'
  );

  // Private store brand is never matched to Checkers
  assert.equal(
    findCrossStoreNationalBrandImage(
      'Checkers Housebrand Full Cream Milk 1L',
      'checkers',
      refs
    ),
    null
  );

  // Single 1L or 250ml never matches a 6 x 1L multipack photo
  assert.equal(
    findCrossStoreNationalBrandImage(
      'Clover Full Cream UHT Milk 1L',
      'checkers',
      refs
    ),
    null
  );
  assert.equal(
    findCrossStoreNationalBrandImage(
      'Clover Full Cream UHT Milk 250ml',
      'checkers',
      refs
    ),
    null
  );
});

test('image proxy only 302-redirects to CORS-safe hosts and never redirects to legacy GitHub or R2', () => {
  assert.equal(
    shouldRedirectImageProxyToAsset(
      'https://shampollionn.github.io/grocery-buddy-za-product-images/public/img/pnp/item.webp'
    ),
    false
  );
  assert.equal(
    shouldRedirectImageProxyToAsset(
      'https://images.openfoodfacts.org/images/products/123.jpg'
    ),
    true
  );
  assert.equal(shouldRedirectImageProxyToAsset('/img/pnp/item.webp'), true);
  assert.equal(
    shouldRedirectImageProxyToAsset(
      'https://pub-68ada4a1b5094bbe9709740628f15c68.r2.dev/checkers/caae137e5c56d640.webp'
    ),
    false
  );
  assert.equal(
    shouldRedirectImageProxyToAsset('https://cdn-prd-02.pnp.co.za/item.jpg'),
    false
  );
  assert.equal(shouldRedirectImageProxyToAsset(null), false);
});
