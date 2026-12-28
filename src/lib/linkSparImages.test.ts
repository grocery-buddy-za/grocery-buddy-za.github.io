import assert from 'node:assert/strict';
import {describe, it} from 'node:test';
import {
  findLikelySparReviewMatches,
  isSparOwnBrandName,
  linkSparImages,
  makeSparMatchKey,
  makeSparStrictSetMatchKey,
  parseImageDimensions,
  selectBestImageCandidate,
  SOURCE_STORES,
} from '../../scripts/link-spar-images.mjs';

function makePngHeader(width: number, height: number): Buffer {
  const buf = Buffer.alloc(24);
  buf[0] = 0x89;
  buf[1] = 0x50;
  buf[2] = 0x4e;
  buf[3] = 0x47;
  buf[4] = 0x0d;
  buf[5] = 0x0a;
  buf[6] = 0x1a;
  buf[7] = 0x0a;
  buf.writeUInt32BE(width, 16);
  buf.writeUInt32BE(height, 20);
  return buf;
}

function makeGifHeader(width: number, height: number): Buffer {
  const buf = Buffer.alloc(10);
  buf.write('GIF89a', 0, 'ascii');
  buf.writeUInt16LE(width, 6);
  buf.writeUInt16LE(height, 8);
  return buf;
}

function makeJpegHeader(width: number, height: number): Buffer {
  const buf = Buffer.from([
    0xff, 0xd8, // SOI
    0xff, 0xc0, // SOF0
    0x00, 0x0b, // length
    0x08, // precision
    (height >> 8) & 0xff,
    height & 0xff,
    (width >> 8) & 0xff,
    width & 0xff,
    0x03, // components
    0x01,
    0x02,
  ]);
  return buf;
}

function makeWebpVp8xHeader(width: number, height: number): Buffer {
  const buf = Buffer.alloc(30);
  buf.write('RIFF', 0, 'ascii');
  buf.write('WEBP', 8, 'ascii');
  buf.write('VP8X', 12, 'ascii');
  buf.writeUIntLE(width - 1, 24, 3);
  buf.writeUIntLE(height - 1, 27, 3);
  return buf;
}

describe('isSparOwnBrandName', () => {
  it('detects SPAR, MYSPAR, SAVEMOR, SUPERSPAR, KWIKSPAR and by-SPAR private labels', () => {
    assert.equal(isSparOwnBrandName('SPAR Full Cream Milk (2L)'), true);
    assert.equal(isSparOwnBrandName('MYSPAR Scone (1s)'), true);
    assert.equal(isSparOwnBrandName('SAVEMOR Marie Biscuits (150g)'), true);
    assert.equal(isSparOwnBrandName('Save Mor Brown Sugar (2kg)'), true);
    assert.equal(isSparOwnBrandName('SUPERSPAR Pork Sausages (500g)'), true);
    assert.equal(isSparOwnBrandName('KWIKSPAR White Bread (700g)'), true);
    assert.equal(isSparOwnBrandName('CARE BY SPAR Body Wash (500ml)'), true);
    assert.equal(isSparOwnBrandName('HOMECARE BY SPAR Dishwashing Liquid (750ml)'), true);
    assert.equal(isSparOwnBrandName('Your Butcher By SPAR Pork Braai Chops (500g)'), true);
  });

  it('does not flag national brands that merely contain the substring spar', () => {
    assert.equal(isSparOwnBrandName('Sparletta Creme Soda (2L)'), false);
    assert.equal(isSparOwnBrandName('Bosparadys Honey (500g)'), false);
    assert.equal(isSparOwnBrandName('Clover Full Cream Milk (2L)'), false);
  });
});

describe('makeSparMatchKey', () => {
  it('ignores case, punctuation, word order, and space before a unit', () => {
    const a = makeSparMatchKey('NIVEA Body Cream, Intensive Moisturising (400ml)');
    const b = makeSparMatchKey('nivea intensive moisturising body cream 400 ml');
    assert.ok(a);
    assert.equal(a, b);
  });

  it('normalizes decimal commas, Unicode litre signs, and multipack spacing', () => {
    assert.equal(
      makeSparMatchKey('Clover UHT Process Full Cream Milk (6 x 1 L)'),
      makeSparMatchKey('clover full cream uht process milk 6x1ℓ')
    );
    assert.equal(
      makeSparMatchKey('Lipton Ice Tea Peach (1,5 L)'),
      makeSparMatchKey('Lipton Peach Ice Tea 1.5L')
    );
    assert.notEqual(
      makeSparMatchKey('Lipton Ice Tea Peach 1.5L'),
      makeSparMatchKey('Lipton Ice Tea Peach 15L')
    );
  });

  it('skips product names without a size unit', () => {
    assert.equal(makeSparMatchKey('Lion Firelighters'), null);
    assert.equal(makeSparMatchKey('Dove Beauty Bar'), null);
    assert.equal(makeSparMatchKey(''), null);
  });

  it('keeps duplicate words and rejects different word sets (no fuzzy matching)', () => {
    assert.notEqual(
      makeSparMatchKey('Koo Baked Beans 410g'),
      makeSparMatchKey('Koo Baked Beans Tomato Sauce 410g')
    );
    assert.notEqual(
      makeSparMatchKey('Big Big Chocolate 100g'),
      makeSparMatchKey('Big Chocolate 100g')
    );
  });
});

describe('parseImageDimensions', () => {
  it('parses PNG, GIF, JPEG, and WebP VP8X headers', () => {
    assert.deepEqual(parseImageDimensions(makePngHeader(800, 600)), {
      format: 'png',
      width: 800,
      height: 600,
    });
    assert.deepEqual(parseImageDimensions(makeGifHeader(500, 500)), {
      format: 'gif',
      width: 500,
      height: 500,
    });
    assert.deepEqual(parseImageDimensions(makeJpegHeader(1161, 1161)), {
      format: 'jpeg',
      width: 1161,
      height: 1161,
    });
    assert.deepEqual(parseImageDimensions(makeWebpVp8xHeader(500, 750)), {
      format: 'webp',
      width: 500,
      height: 750,
    });
  });
});

describe('selectBestImageCandidate', () => {
  it('picks the highest pixel-size valid image >=500px across all shops, skipping broken and small ones', () => {
    const candidates = [
      {store: 'pnp', name: 'Item 1kg', url: 'https://cdn/pnp-400.jpg'},
      {store: 'checkers', name: 'Item 1kg', url: 'https://cdn/chk-500.webp'},
      {store: 'shoprite', name: 'Item 1kg', url: 'https://cdn/sr-broken.jpg'},
      {store: 'woolworths', name: 'Item 1kg', url: 'https://cdn/ww-1161.jpg'},
    ];
    const dimCache = {
      'https://cdn/pnp-400.jpg': {ok: true, width: 400, height: 400},
      'https://cdn/chk-500.webp': {ok: true, width: 500, height: 500},
      'https://cdn/sr-broken.jpg': {ok: false, width: 0, height: 0, status: 404},
      'https://cdn/ww-1161.jpg': {ok: true, width: 1161, height: 1161},
    };

    const res = selectBestImageCandidate(candidates, null, dimCache, 500);
    assert.equal(res.action, 'link');
    assert.equal(res.chosen?.url, 'https://cdn/ww-1161.jpg');
  });

  it('keeps the current picture when nothing is better or all candidates are <500px/broken', () => {
    const candidates = [
      {store: 'pnp', name: 'Item 1kg', url: 'https://cdn/pnp-400.jpg'},
      {store: 'checkers', name: 'Item 1kg', url: 'https://cdn/chk-broken.jpg'},
    ];
    const dimCache = {
      'https://cdn/current-400.jpg': {ok: true, width: 400, height: 400},
      'https://cdn/pnp-400.jpg': {ok: true, width: 400, height: 400},
      'https://cdn/chk-broken.jpg': {ok: false, width: 0, height: 0},
    };

    const res = selectBestImageCandidate(
      candidates,
      'https://cdn/current-400.jpg',
      dimCache,
      500
    );
    assert.equal(res.action, 'keep');
    assert.equal(res.chosen, null);
  });

  it('upgrades a 400px or broken current picture when a >=500px candidate exists', () => {
    const candidates = [
      {store: 'checkers', name: 'Item 1kg', url: 'https://cdn/chk-500.webp'},
    ];
    const dimCache = {
      'https://cdn/old-400.jpg': {ok: true, width: 400, height: 400},
      'https://cdn/chk-500.webp': {ok: true, width: 500, height: 500},
    };

    const res = selectBestImageCandidate(
      candidates,
      'https://cdn/old-400.jpg',
      dimCache,
      500
    );
    assert.equal(res.action, 'upgrade');
    assert.equal(res.chosen?.url, 'https://cdn/chk-500.webp');
  });
});

describe('linkSparImages', () => {
  it('uses exact priority order when no dimCache is supplied', () => {
    assert.deepEqual(SOURCE_STORES, [
      'pnp',
      'checkers',
      'shoprite',
      'woolworths',
      'makro',
      'dischem',
      'clicks',
    ]);

    const catalogue = {
      shops: {
        spar: {
          items: [
            {name: 'Jungle Oats (1kg)'},
            {name: 'Clover Cream (250ml)'},
            {name: 'Unmatched Item'},
            {name: 'Mystery Drink (500ml)'},
          ],
        },
        pnp: {items: [{name: 'Jungle Oats 1 kg'}]},
        checkers: {
          items: [
            {name: 'Jungle Oats 1kg'},
            {name: 'Clover Cream 250 ml'},
          ],
        },
        clicks: {
          items: [
            {name: 'Clover Cream 250ml'},
            {name: 'Mystery Drink 500 ml'},
            {name: 'Unmatched Item'},
          ],
        },
      },
    };

    const manifest = {
      exact: {
        'pnp:jungle oats 1 kg': 'https://cdn-prd-02.pnp.co.za/jungle.jpg',
        'checkers:jungle oats 1kg': 'https://catalog.sixty60.co.za/jungle.jpg',
        'checkers:clover cream 250 ml': 'https://catalog.sixty60.co.za/clover.jpg',
        'clicks:clover cream 250ml': 'https://clicks.co.za/clover.jpg',
        'clicks:mystery drink 500 ml': 'https://clicks.co.za/mystery.jpg',
        'clicks:unmatched item': 'https://clicks.co.za/unmatched.jpg',
      },
    };

    const result = linkSparImages(catalogue, manifest);
    assert.equal(result.linkedCount, 3);
    assert.equal(
      result.nextExact['spar:jungle oats (1kg)'],
      'https://cdn-prd-02.pnp.co.za/jungle.jpg'
    );
    assert.equal(
      result.nextExact['spar:clover cream (250ml)'],
      'https://catalog.sixty60.co.za/clover.jpg'
    );
    assert.equal(
      result.nextExact['spar:mystery drink (500ml)'],
      'https://clicks.co.za/mystery.jpg'
    );
    assert.equal(result.nextExact['spar:unmatched item'], undefined);
  });

  it('never modifies or overwrites SPAR own-brand products (SPAR, MYSPAR, SAVEMOR)', () => {
    const dimCache = {
      'https://cdn/better-1000.jpg': {ok: true, width: 1000, height: 1000},
      'https://cdn/spar-old-300.jpg': {ok: true, width: 300, height: 300},
    };
    const result = linkSparImages(
      {
        shops: {
          spar: {
            items: [
              {name: 'SPAR Full Cream Milk (2L)'},
              {name: 'MYSPAR Scone (1s)'},
              {name: 'SAVEMOR Marie Biscuits (150g)'},
              {name: 'CARE BY SPAR Body Wash (500ml)'},
              {name: 'Sparletta Creme Soda (2L)'},
            ],
          },
          pnp: {
            items: [
              {name: 'SPAR Full Cream Milk 2L'},
              {name: 'MYSPAR Scone 1s'},
              {name: 'SAVEMOR Marie Biscuits 150g'},
              {name: 'CARE BY SPAR Body Wash 500ml'},
              {name: 'Sparletta Creme Soda 2L'},
            ],
          },
        },
      },
      {
        exact: {
          'spar:spar full cream milk (2l)': 'https://cdn/spar-old-300.jpg',
          'spar:myspar scone (1s)': 'https://cdn/spar-old-300.jpg',
          'pnp:spar full cream milk 2l': 'https://cdn/better-1000.jpg',
          'pnp:myspar scone 1s': 'https://cdn/better-1000.jpg',
          'pnp:savemor marie biscuits 150g': 'https://cdn/better-1000.jpg',
          'pnp:care by spar body wash 500ml': 'https://cdn/better-1000.jpg',
          'pnp:sparletta creme soda 2l': 'https://cdn/better-1000.jpg',
        },
      },
      {dimCache, minPx: 500}
    );

    assert.equal(result.skippedOwnBrand, 4);
    assert.equal(result.linkedCount, 1);
    assert.equal(
      result.nextExact['spar:spar full cream milk (2l)'],
      'https://cdn/spar-old-300.jpg'
    );
    assert.equal(
      result.nextExact['spar:myspar scone (1s)'],
      'https://cdn/spar-old-300.jpg'
    );
    assert.equal(result.nextExact['spar:savemor marie biscuits (150g)'], undefined);
    assert.equal(result.nextExact['spar:care by spar body wash (500ml)'], undefined);
    assert.equal(
      result.nextExact['spar:sparletta creme soda (2l)'],
      'https://cdn/better-1000.jpg'
    );
  });

  it('upgrades existing non-own-brand SPAR link when another shop has higher pixel size', () => {
    const result = linkSparImages(
      {
        shops: {
          spar: {items: [{name: 'Jungle Oats (1kg)'}]},
          pnp: {items: [{name: 'Jungle Oats 1kg'}]},
          checkers: {items: [{name: 'Jungle Oats 1 kg'}]},
        },
      },
      {
        exact: {
          'spar:jungle oats (1kg)': 'https://cdn/pnp-400.jpg',
          'pnp:jungle oats 1kg': 'https://cdn/pnp-400.jpg',
          'checkers:jungle oats 1 kg': 'https://cdn/chk-500.webp',
        },
      },
      {
        dimCache: {
          'https://cdn/pnp-400.jpg': {ok: true, width: 400, height: 400},
          'https://cdn/chk-500.webp': {ok: true, width: 500, height: 500},
        },
        minPx: 500,
      }
    );

    assert.equal(result.upgradedCount, 1);
    assert.equal(result.linkedCount, 0);
    assert.equal(
      result.nextExact['spar:jungle oats (1kg)'],
      'https://cdn/chk-500.webp'
    );
  });
});

describe('findLikelySparReviewMatches', () => {
  it('lists same-brand, same-size, non-conflicting variants without mutating exactMap', () => {
    const exactMap: Record<string, string> = {
      'pnp:nivea rich nourishing body lotion 400ml': 'https://cdn/nivea-nourish.jpg',
      'pnp:nivea cocoa butter body lotion 400ml': 'https://cdn/nivea-cocoa.jpg',
      'pnp:nivea rich nourishing body lotion 200ml': 'https://cdn/nivea-200.jpg',
      'checkers:koo baked beans tomato sauce 410g': 'https://cdn/koo-410.jpg',
    };
    const manifest = {exact: {...exactMap}};
    const catalogue = {
      shops: {
        spar: {
          items: [
            {name: 'NIVEA Rich Nourishing Moisturising Body Lotion (400ml)'},
            {name: 'SPAR Baked Beans in Tomato Sauce (410g)'},
          ],
        },
        pnp: {
          items: [
            {name: 'NIVEA Rich Nourishing Body Lotion 400ml'},
            {name: 'NIVEA Cocoa Butter Body Lotion 400ml'},
            {name: 'NIVEA Rich Nourishing Body Lotion 200ml'},
          ],
        },
        checkers: {
          items: [{name: 'Koo Baked Beans Tomato Sauce 410g'}],
        },
      },
    };

    const review = findLikelySparReviewMatches(catalogue, manifest, exactMap);
    assert.equal(review.length, 1);
    assert.equal(
      review[0].sparName,
      'NIVEA Rich Nourishing Moisturising Body Lotion (400ml)'
    );
    assert.equal(review[0].candidates.length, 1);
    assert.equal(
      review[0].candidates[0].name,
      'NIVEA Rich Nourishing Body Lotion 400ml'
    );
    assert.equal(
      exactMap['spar:nivea rich nourishing moisturising body lotion (400ml)'],
      undefined
    );
  });
});

describe('makeSparStrictSetMatchKey and Pass 2 strict-set matching', () => {
  it('normalises case, spaces in sizes, pk/pack, accents like crème, punctuation, and only the allowed filler words', () => {
    assert.equal(
      makeSparStrictSetMatchKey('Sparletta Crème Soda (300 ml)'),
      makeSparStrictSetMatchKey('Sparletta Creme Soda 300ml')
    );
    assert.equal(
      makeSparStrictSetMatchKey('Kotex Ultra Thin Sanitary Pads with Wings, Super (8pk)'),
      makeSparStrictSetMatchKey('Kotex Ultra Thin Sanitary Pads Wings Super 8 pack')
    );
    assert.equal(
      makeSparStrictSetMatchKey('The Clover Flavoured Milk of Chocolate and Vanilla with Calcium 500 ml'),
      makeSparStrictSetMatchKey('Clover Milk Chocolate Vanilla Flavored Calcium 500ml')
    );
    // Words NOT on the drop list (e.g. "sugar", "zero", "in", "mini") must remain significant.
    assert.notEqual(
      makeSparStrictSetMatchKey('Coke Zero Sugar 300ml'),
      makeSparStrictSetMatchKey('Coke Sugar 300ml')
    );
    assert.notEqual(
      makeSparStrictSetMatchKey('Koo Baked Beans in Tomato Sauce 410g'),
      makeSparStrictSetMatchKey('Koo Baked Beans Tomato Sauce 410g')
    );
  });

  it('matches Cadbury Dairy Milk Whole Nut 150g despite duplicate Milk word, and rejects different variants or sizes', () => {
    const catalogue = {
      shops: {
        spar: {
          items: [
            {name: 'Cadbury Dairy Milk Milk Chocolate Slab, Whole Nut (150g)'},
            {name: 'Vaseline Fresh Lotion (400ml)'},
            {name: 'Clover Plain Yoghurt (1kg)'},
            {name: 'SPAR Dairy Milk Milk Chocolate Slab, Whole Nut (150g)'},
          ],
        },
        shoprite: {
          items: [
            {name: 'Cadbury Dairy Milk Whole Nut Chocolate Slab 150g'},
            {name: 'Vaseline Original Lotion 400ml'},
            {name: 'Clover Strawberry Yoghurt 1kg'},
          ],
        },
      },
    };
    const manifest = {
      exact: {
        'shoprite:cadbury dairy milk whole nut chocolate slab 150g': 'https://cdn/cadbury-wholenut-800.jpg',
        'shoprite:vaseline original lotion 400ml': 'https://cdn/vaseline-orig-800.jpg',
        'shoprite:clover strawberry yoghurt 1kg': 'https://cdn/clover-strawb-800.jpg',
      },
    };
    const dimCache = {
      'https://cdn/cadbury-wholenut-800.jpg': {ok: true, width: 800, height: 800},
      'https://cdn/vaseline-orig-800.jpg': {ok: true, width: 800, height: 800},
      'https://cdn/clover-strawb-800.jpg': {ok: true, width: 800, height: 800},
    };

    const result = linkSparImages(catalogue, manifest, {dimCache, minPx: 500});
    assert.equal(result.strictSetLinkedCount, 1);
    assert.equal(result.linkedCount, 1);
    assert.equal(
      result.nextExact['spar:cadbury dairy milk milk chocolate slab, whole nut (150g)'],
      'https://cdn/cadbury-wholenut-800.jpg'
    );
    assert.equal(result.nextExact['spar:vaseline fresh lotion (400ml)'], undefined);
    assert.equal(result.nextExact['spar:clover plain yoghurt (1kg)'], undefined);
    assert.equal(
      result.nextExact['spar:spar dairy milk milk chocolate slab, whole nut (150g)'],
      undefined
    );
  });

  it('still rejects <500px and broken images during Pass 2', () => {
    const catalogue = {
      shops: {
        spar: {
          items: [
            {name: 'Cadbury Dairy Milk Milk Chocolate Slab, Whole Nut (150g)'},
          ],
        },
        pnp: {
          items: [
            {name: 'Cadbury Dairy Milk Whole Nut Chocolate Slab 150g'},
          ],
        },
        checkers: {
          items: [
            {name: 'Cadbury Dairy Milk Whole Nut Chocolate Slab 150g'},
          ],
        },
      },
    };
    const manifest = {
      exact: {
        'pnp:cadbury dairy milk whole nut chocolate slab 150g': 'https://cdn/small-400.jpg',
        'checkers:cadbury dairy milk whole nut chocolate slab 150g': 'https://cdn/broken.jpg',
      },
    };
    const dimCache = {
      'https://cdn/small-400.jpg': {ok: true, width: 400, height: 400},
      'https://cdn/broken.jpg': {ok: false, width: 0, height: 0, status: 404},
    };

    const result = linkSparImages(catalogue, manifest, {dimCache, minPx: 500});
    assert.equal(result.strictSetLinkedCount, 0);
    assert.equal(result.skippedSmallOrBroken, 1);
    assert.equal(
      result.nextExact['spar:cadbury dairy milk milk chocolate slab, whole nut (150g)'],
      undefined
    );
  });
});

