import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {afterEach, beforeEach, describe, it} from 'node:test';
import {
  findProductImageUrls,
  prefetchProductImages,
  preloadBrandProductImagesManifest,
  preloadProductImagesManifest,
  preloadStoreProductImagesManifest,
  resetProductImageManifestStateForTest,
} from './productImages';

const origWindow = (globalThis as {window?: unknown}).window;
const origFetch = globalThis.fetch;

describe('productImages split manifest loading', () => {
  const fetchedUrls: string[] = [];

  beforeEach(() => {
    fetchedUrls.length = 0;
    resetProductImageManifestStateForTest();
    (globalThis as {window?: unknown}).window = {};
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : String(input);
      fetchedUrls.push(url);
      if (url === '/product-images-checkers.json') {
        return new Response(
          JSON.stringify({
            exact: {
              'checkers:clove milk 2l': 'https://cdn.sixty60.co.za/milk.jpg',
            },
          }),
          {status: 200, headers: {'Content-Type': 'application/json'}}
        );
      }
      if (url === '/product-images-pnp.json') {
        return new Response(
          JSON.stringify({
            exact: {
              'pnp:koo baked beans 410g': 'https://cdn-prd-02.pnp.co.za/koo.jpg',
            },
          }),
          {status: 200, headers: {'Content-Type': 'application/json'}}
        );
      }
      if (url === '/product-images-brand.json') {
        return new Response(
          JSON.stringify({
            brand: {
              'selati brown sugar 2kg': 'https://media.takealot.com/selati.jpg',
            },
          }),
          {status: 200, headers: {'Content-Type': 'application/json'}}
        );
      }
      return new Response('{}', {status: 404});
    }) as typeof fetch;
  });

  afterEach(() => {
    resetProductImageManifestStateForTest();
    (globalThis as {window?: unknown}).window = origWindow;
    globalThis.fetch = origFetch;
  });

  it('fetches only the requested per-store JSON once and never fetches monolithic product-images.json', async () => {
    await preloadStoreProductImagesManifest('checkers');
    await preloadStoreProductImagesManifest('checkers');

    assert.deepEqual(fetchedUrls, ['/product-images-checkers.json']);
    assert.equal(fetchedUrls.includes('/product-images.json'), false);

    const urls = findProductImageUrls([
      {store: 'checkers', name: 'Clove Milk 2L'},
    ]);
    assert.deepEqual(urls, ['https://cdn.sixty60.co.za/milk.jpg']);
  });

  it('preloadProductImagesManifest(store) delegates to per-store manifest', async () => {
    await preloadProductImagesManifest('pnp');
    assert.deepEqual(fetchedUrls, ['/product-images-pnp.json']);

    const urls = findProductImageUrls([
      {store: 'pnp', name: 'Koo Baked Beans 410g'},
    ]);
    assert.deepEqual(urls, ['https://cdn-prd-02.pnp.co.za/koo.jpg']);
  });

  it('prefetchProductImages loads only manifests for unique stores present in items', async () => {
    prefetchProductImages([
      {store: 'checkers', name: 'Item A'},
      {store: 'checkers', name: 'Item B'},
      {store: 'pnp', name: 'Item C'},
    ]);
    await new Promise((r) => setTimeout(r, 10));

    assert.deepEqual(
      [...fetchedUrls].sort(),
      ['/product-images-checkers.json', '/product-images-pnp.json']
    );
  });

  it('preloadBrandProductImagesManifest loads shared brand cache lazily on demand', async () => {
    await preloadBrandProductImagesManifest();
    assert.deepEqual(fetchedUrls, ['/product-images-brand.json']);

    const urls = findProductImageUrls([
      {store: 'makro', name: 'Selati Brown Sugar 2kg'},
    ]);
    assert.deepEqual(urls, ['https://media.takealot.com/selati.jpg']);
  });

  it('split manifests exist on disk under public/ for all 8 stores plus brand', () => {
    const publicDir = path.resolve(process.cwd(), 'public');
    for (const suffix of [
      'pnp',
      'checkers',
      'shoprite',
      'spar',
      'woolworths',
      'makro',
      'dischem',
      'clicks',
      'brand',
    ]) {
      const filePath = path.join(publicDir, `product-images-${suffix}.json`);
      assert.equal(fs.existsSync(filePath), true, `Missing ${filePath}`);
    }
  });
});
