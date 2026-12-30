import assert from 'node:assert/strict';
import test from 'node:test';
import {lookupBarcodeDetailed} from './barcode';
import {
  ALL_LOYALTY_CARDS,
  indexCatalogue,
  searchSingleItemComparison,
  suggestFuzzyTokenCorrections,
} from './matcher';
import type {RawCataloguePayload} from '../types/grocery';

function makeSampleCatalogue() {
  const payload: RawCataloguePayload = {
    updated: '2026-12-07',
    shops: {
      checkers: {
        validFrom: '2026-11-23',
        validUntil: '2027-01-31',
        items: [
          {
            name: 'Sunfoil Canola Oil 2L',
            price: 84.99,
            card: 'xtra',
            cardPrice: 69.99,
            url: 'https://www.checkers.co.za/sunfoil-canola-2l',
          },
          {
            name: 'Sunfoil Pure Sunflower Seed Oil 2L',
            price: 84.99,
            card: 'xtra',
            cardPrice: 74.99,
            url: 'https://www.checkers.co.za/sunfoil-sunflower-2l',
          },
          {
            name: 'Clover Full Cream Milk 2L',
            price: 36.99,
            url: 'https://www.checkers.co.za/clover-2l',
          },
          {
            name: 'Parmalat Full Cream Milk 2L',
            price: 37.99,
            url: 'https://www.checkers.co.za/parmalat-2l',
          },
          {
            name: 'First Choice Full Cream Milk 2L',
            price: 38.99,
            url: 'https://www.checkers.co.za/fc-2l',
          },
          {
            name: 'Housebrand Full Cream Milk 2L',
            price: 34.99,
            url: 'https://www.checkers.co.za/hb-2l',
          },
          {
            name: 'Douglasdale Full Cream Milk 2L',
            price: 39.99,
            url: 'https://www.checkers.co.za/dd-2l',
          },
          {
            name: 'Albany Superior White Bread 700g',
            price: 18.99,
            url: 'https://www.checkers.co.za/albany-white',
          },
          {
            name: 'Chicken Braai Pack 2kg',
            price: 89.99,
            url: 'https://www.checkers.co.za/chicken-2kg',
          },
        ],
      },
      shoprite: {
        validFrom: '2026-11-23',
        validUntil: '2027-01-15',
        items: [
          {
            name: 'Sunfoil Pure Sunflower Seed Oil 2L',
            price: 74.99,
            url: 'https://www.shoprite.co.za/sunfoil-2l',
          },
          {
            name: 'Sunfoil Pure Sunflower Seed Oil 750ml',
            price: 39.99,
            url: 'https://www.shoprite.co.za/sunfoil-750ml',
          },
        ],
      },
      makro: {
        validFrom: '2026-12-01',
        validUntil: '2027-01-15',
        items: [
          {
            name: 'Snowflake White Bread Wheat Flour 2.5 kg',
            price: 44.99,
            url: 'https://www.makro.co.za/snowflake-bread-flour',
          },
        ],
      },
      pnp: {
        validFrom: '2026-11-30',
        validUntil: '2027-01-15',
        items: [
          {
            name: 'Crown Cooking Oil 2L',
            price: 69.99,
            url: 'https://www.pnp.co.za/crown-oil',
          },
        ],
      },
      woolworths: {
        validFrom: '2026-11-23',
        validUntil: '2026-12-06',
        items: [],
      },
      dischem: {
        validFrom: '2026-12-06',
        validUntil: '2027-01-15',
        items: [],
      },
      clicks: {
        validFrom: '2026-12-06',
        validUntil: '2027-01-15',
        items: [],
      },
      spar: {
        validFrom: '2026-12-06',
        validUntil: '2027-01-15',
        items: [],
      },
      takealot: {
        validFrom: '2026-12-06',
        validUntil: '2027-01-15',
        items: [],
      },
    },
  };
  return indexCatalogue(payload, 'network').products;
}

test('lookupBarcodeDetailed handles invalid short/empty barcodes', async () => {
  const empty = await lookupBarcodeDetailed('');
  assert.equal(empty.status, 'invalid');
  const short = await lookupBarcodeDetailed('123');
  assert.equal(short.status, 'invalid');
});

test('lookupBarcodeDetailed matches direct catalogue EAN including UPC-A 0-prefix', async () => {
  const products = makeSampleCatalogue();
  products[0].eans = ['0012345678905'];
  const hit = await lookupBarcodeDetailed('012345678905', products);
  assert.equal(hit.status, 'found');
  assert.equal(hit.result.source, 'catalogue');
  assert.equal(hit.result.name, 'Sunfoil Canola Oil 2L');
});

test('lookupBarcodeDetailed matches offline SA staple directory', async () => {
  const products = makeSampleCatalogue();
  const hit = await lookupBarcodeDetailed('6001087358125', products, ALL_LOYALTY_CARDS, {
    isOnline: false,
  });
  assert.equal(hit.status, 'found');
  assert.equal(hit.result.source, 'sa-local');
  assert.match(hit.result.name, /Albany/i);
});

test('lookupBarcodeDetailed returns network-error when offline instead of not-found', async () => {
  const products = makeSampleCatalogue();
  const out = await lookupBarcodeDetailed('6009999999991', products, ALL_LOYALTY_CARDS, {
    isOnline: false,
  });
  assert.equal(out.status, 'network-error');
  assert.equal(out.offline, true);
});

test('lookupBarcodeDetailed distinguishes not-found (404 / status 0) from network-error (500 / throw)', async () => {
  const products = makeSampleCatalogue();

  const notFound = await lookupBarcodeDetailed('6009999999992', products, ALL_LOYALTY_CARDS, {
    isOnline: true,
    fetchImpl: (async () =>
      new Response(JSON.stringify({status: 0}), {
        status: 200,
        headers: {'content-type': 'application/json'},
      })) as typeof fetch,
  });
  assert.equal(notFound.status, 'not-found');
  assert.equal(notFound.catalogueHasEans, false);

  const serverErr = await lookupBarcodeDetailed('6009999999993', products, ALL_LOYALTY_CARDS, {
    isOnline: true,
    fetchImpl: (async () => new Response('err', {status: 503})) as typeof fetch,
  });
  assert.equal(serverErr.status, 'network-error');
  assert.equal(serverErr.offline, false);

  const threw = await lookupBarcodeDetailed('6009999999994', products, ALL_LOYALTY_CARDS, {
    isOnline: true,
    fetchImpl: (async () => {
      throw new TypeError('Failed to fetch');
    }) as typeof fetch,
  });
  assert.equal(threw.status, 'network-error');
});

test('lookupBarcodeDetailed falls back to Open Beauty Facts when OFF has 404', async () => {
  const products = makeSampleCatalogue();
  const seenHosts: string[] = [];
  const res = await lookupBarcodeDetailed('6001106111111', products, ALL_LOYALTY_CARDS, {
    isOnline: true,
    fetchImpl: (async (url: string | URL | Request) => {
      const s = String(url);
      seenHosts.push(new URL(s).host);
      if (s.includes('openfoodfacts')) {
        return new Response('', {status: 404});
      }
      return new Response(
        JSON.stringify({
          status: 1,
          product: {product_name: 'Nivea Roll-On', brands: 'Nivea', quantity: '50ml'},
        }),
        {status: 200, headers: {'content-type': 'application/json'}}
      );
    }) as typeof fetch,
  });
  assert.equal(res.status, 'found');
  assert.equal(res.result.source, 'openbeautyfacts');
  assert.deepEqual(seenHosts, ['world.openfoodfacts.org', 'world.openbeautyfacts.org']);
});

test('searchSingleItemComparison corrects typos safely and rejects nonsense', () => {
  const products = makeSampleCatalogue();

  const typoSunfoil = searchSingleItemComparison('sunfiol', products);
  assert.ok(typoSunfoil?.cheapestProduct);
  assert.equal(typoSunfoil?.fuzzyCorrectedQuery, 'sunfoil');
  assert.match(typoSunfoil!.cheapestProduct!.name, /Sunfoil/i);

  const typoMilk = suggestFuzzyTokenCorrections(['mlik'], products);
  assert.equal(typoMilk.changed, true);
  assert.deepEqual(typoMilk.correctedTokens, ['milk']);

  const typoChicken = suggestFuzzyTokenCorrections(['chiken'], products);
  assert.equal(typoChicken.changed, true);
  assert.deepEqual(typoChicken.correctedTokens, ['chicken']);

  const nonsense = searchSingleItemComparison('xyznonsense999', products);
  assert.equal(nonsense?.cheapestProduct ?? null, null);
});

test('plain bread search excludes wheat flour while explicit bread flour includes it', () => {
  const products = makeSampleCatalogue();

  const plainBread = searchSingleItemComparison('bread', products);
  const makroBread = plainBread?.perStore.find((r) => r.store === 'makro');
  assert.equal(makroBread?.best ?? null, null);
  const checkersBread = plainBread?.perStore.find((r) => r.store === 'checkers');
  assert.match(checkersBread?.best?.name || '', /Albany Superior White Bread/i);

  const breadFlour = searchSingleItemComparison('bread flour', products);
  const makroFlour = breadFlour?.perStore.find((r) => r.store === 'makro');
  assert.match(makroFlour?.best?.name || '', /Flour/i);
});

test('Sunfoil oil shows Checkers Xtra Savings R69.99 and keeps cardPrice when card is disabled', () => {
  const products = makeSampleCatalogue();
  const withCard = searchSingleItemComparison('Sunfoil oil', products, ALL_LOYALTY_CARDS);
  assert.equal(withCard?.cheapestProduct?.store, 'checkers');
  assert.equal(withCard?.cheapestProduct?.cardPrice, 69.99);

  const withoutCard = searchSingleItemComparison('Sunfoil oil', products, []);
  const checkersRow = withoutCard?.perStore.find((r) => r.store === 'checkers');
  assert.equal(checkersRow?.best?.price, 84.99);
  assert.equal(checkersRow?.best?.cardPrice, 69.99);
  assert.equal(withoutCard?.cheapestProduct?.store, 'shoprite');
});

test('perStore retains more than 4 matching variants per store', () => {
  const products = makeSampleCatalogue();
  const milk = searchSingleItemComparison('milk 2l', products);
  const checkers = milk?.perStore.find((r) => r.store === 'checkers');
  assert.ok(checkers?.best);
  assert.equal(checkers?.totalMatches, 5);
  assert.equal(checkers?.alternatives.length, 4);
});

test('lookupBarcodeDetailed normalizes hyphens, resolves expanded offline SA staples, and propagates OBF network errors', async () => {
  const products = makeSampleCatalogue();

  const hyphenated = await lookupBarcodeDetailed('6001-0873-5812-5', products, ALL_LOYALTY_CARDS, {
    isOnline: false,
  });
  assert.equal(hyphenated.status, 'found');
  assert.equal(hyphenated.result.source, 'sa-local');

  const weetbix = await lookupBarcodeDetailed('6001052000103', products, ALL_LOYALTY_CARDS, {
    isOnline: false,
  });
  assert.equal(weetbix.status, 'found');
  assert.equal(weetbix.result.source, 'sa-local');
  assert.match(weetbix.result.name, /Weet-Bix/i);

  const obfErr = await lookupBarcodeDetailed('6009999999995', products, ALL_LOYALTY_CARDS, {
    isOnline: true,
    fetchImpl: (async (url: string | URL | Request) => {
      if (String(url).includes('openfoodfacts')) {
        return new Response('', {status: 404});
      }
      return new Response('unavailable', {status: 503});
    }) as typeof fetch,
  });
  assert.equal(obfErr.status, 'network-error');
});

test('custom barcode memory saves, recalls offline, and removes user pack-size & personal notes', async () => {
  const mod = await import('./barcode');
  const backing = new Map<string, string>();
  const mockStorage: Pick<Storage, 'getItem' | 'setItem'> = {
    getItem: (k) => backing.get(k) ?? null,
    setItem: (k, v) => {
      backing.set(k, v);
    },
  };
  const products = makeSampleCatalogue();

  const saved = mod.saveCustomBarcodeMemory(
    {
      barcode: '6009888777666',
      name: 'Clover Full Cream Milk 2L',
      quantity: '2 x 2 L',
      storage: 'fridge',
      note: 'Top shelf bottle for coffee',
    },
    mockStorage
  );
  assert.ok(saved);
  assert.equal(saved.note, 'Top shelf bottle for coffee');

  const loaded = mod.readCustomBarcodeMemory(mockStorage);
  assert.equal(loaded['6009888777666']?.quantity, '2 x 2 L');

  const outcome = await mod.lookupBarcodeDetailed(
    '6009888777666',
    products,
    ALL_LOYALTY_CARDS,
    {
      isOnline: false,
      memoryStorage: mockStorage,
    }
  );
  assert.equal(outcome.status, 'found');
  assert.equal(outcome.result.name, 'Clover Full Cream Milk 2L');
  assert.equal(outcome.result.quantity, '2 x 2 L');
  assert.equal(outcome.result.storage, 'fridge');
  assert.equal(outcome.result.savedNote, 'Top shelf bottle for coffee');
  assert.equal(outcome.result.hasCustomMemory, true);
  assert.equal(outcome.result.matchedProduct?.store, 'checkers');

  assert.equal(mod.removeCustomBarcodeMemory('6009888777666', mockStorage), true);
  assert.equal(mod.readCustomBarcodeMemory(mockStorage)['6009888777666'], undefined);
});


