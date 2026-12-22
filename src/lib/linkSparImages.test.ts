import assert from 'node:assert/strict';
import {describe, it} from 'node:test';
import {
  linkSparImages,
  makeSparMatchKey,
  SOURCE_STORES,
} from '../../scripts/link-spar-images.mjs';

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

describe('linkSparImages', () => {
  it('uses exact priority order pnp > checkers > shoprite > woolworths > makro > dischem > clicks', () => {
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

  it('preserves existing spar: entries instead of overwriting them', () => {
    const result = linkSparImages(
      {
        shops: {
          spar: {items: [{name: 'Jungle Oats (1kg)'}]},
          pnp: {items: [{name: 'Jungle Oats 1kg'}]},
        },
      },
      {
        exact: {
          'spar:jungle oats (1kg)': 'https://www.spar.co.za/native-jungle.jpg',
          'pnp:jungle oats 1kg': 'https://cdn-prd-02.pnp.co.za/jungle.jpg',
        },
      }
    );

    assert.equal(result.linkedCount, 0);
    assert.equal(result.alreadyLinked, 1);
    assert.equal(
      result.nextExact['spar:jungle oats (1kg)'],
      'https://www.spar.co.za/native-jungle.jpg'
    );
  });

  it('does not match partial names or different sizes', () => {
    const result = linkSparImages(
      {
        shops: {
          spar: {items: [{name: 'Omo Auto Washing Powder (2kg)'}]},
          pnp: {
            items: [
              {name: 'Omo Auto Washing Powder 3kg'},
              {name: 'Omo Auto Liquid Washing Powder 2kg'},
              {name: 'Omo Auto Washing Powder'},
            ],
          },
        },
      },
      {
        exact: {
          'pnp:omo auto washing powder 3kg': 'https://cdn.example/3kg.jpg',
          'pnp:omo auto liquid washing powder 2kg': 'https://cdn.example/liq.jpg',
          'pnp:omo auto washing powder': 'https://cdn.example/nosize.jpg',
        },
      }
    );

    assert.equal(result.linkedCount, 0);
    assert.equal(
      result.nextExact['spar:omo auto washing powder (2kg)'],
      undefined
    );
  });
});
