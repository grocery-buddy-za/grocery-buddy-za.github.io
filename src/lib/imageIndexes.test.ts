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
  toLocalImgPath,
} from './imageIndexes';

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
    '/img/woolies/71419f53195a1de9.jpg'
  );
  assert.equal(
    toLocalImgPath('checkers', 'images/f58cca934b3e3eb6.webp'),
    '/img/checkers/f58cca934b3e3eb6.webp'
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

  // Prefers w=310 resized local image on exact slug match
  assert.equal(
    matchWooliesItemInIndex('Baked Beans in Tomato Sauce 400 g', entries)?.localPath,
    '/img/woolies/091bd284bca12702.jpg'
  );

  // Resolves known catalogue size typo when non-size product tokens match uniquely
  assert.equal(
    matchWooliesItemInIndex("L'Oréal Elvive Extraordinary Oil Conditioner 4300 ml", entries)
      ?.localPath,
    '/img/woolies/1111222233334444.jpg'
  );

  // Does NOT mis-match Chicken Steaks for Beef Short Rib
  assert.equal(
    matchWooliesItemInIndex('Shisanyama Style Beef Short Rib Avg 600 g', entries),
    null
  );
});

test('maps live Woolworths and Checkers Sixty60 URLs to local /img assets when indexed', () => {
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
    }
  );

  assert.equal(
    mapUrlToLocalIndexAsset(
      'https://assets.woolworthsstatic.co.za/Penne-Pasta-500-g-6009189404924.jpg?V=other',
      lookup
    ),
    '/img/woolies/71419f53195a1de9.jpg'
  );
  assert.equal(
    mapUrlToLocalIndexAsset(
      'https://catalog.sixty60.co.za/files/6b098c0c228f79505dee7e6b',
      lookup
    ),
    '/img/checkers/f58cca934b3e3eb6.webp'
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
});
