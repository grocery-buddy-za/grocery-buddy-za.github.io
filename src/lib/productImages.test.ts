import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {afterEach, beforeEach, describe, it} from 'node:test';
import {
  findProductImageUrls,
  getBrandManifestBucket,
  getCanvasProxyImageUrl,
  getProxyImageUrl,
  getStoreManifestBucket,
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
      if (url === '/product-images-checkers.json' || url === '/product-images-checkers-c.json') {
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
      if (url === '/product-images-brand.json' || url === '/product-images-brand-s.json') {
        return new Response(
          JSON.stringify({
            brand: {
              'selati brown sugar 2kg': 'https://media.takealot.com/selati.jpg',
            },
          }),
          {status: 200, headers: {'Content-Type': 'application/json'}}
        );
      }
      if (url === '/product-images-spar.json') {
        return new Response(
          JSON.stringify({
            exact: {
              'spar:jungle oats (1kg)': 'https://catalog.sixty60.co.za/jungle-500.webp',
              'spar:spar full cream milk (2l)': 'https://catalog.sixty60.co.za/wrong-override.webp',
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

  it('replaces older cached non-own-brand SPAR pictures with manifest links while keeping SPAR own-brand pictures', async () => {
    const storeMap = new Map<string, string>();
    const expiresAt = Date.now() + 60_000;
    storeMap.set('gbza_hotlink_cache_v7', '{"old":true}');
    storeMap.set(
      'gbza_hotlink_cache_v8',
      JSON.stringify({
        'spar:jungle oats (1kg)': {
          url: 'https://pub-68ada4a1b5094bbe9709740628f15c68.r2.dev/old-180.webp',
          expiresAt,
        },
        'spar:spar full cream milk (2l)': {
          url: 'https://www.spar.co.za/own-milk.jpg',
          expiresAt,
        },
      })
    );
    (globalThis as {window?: unknown}).window = {
      localStorage: {
        getItem: (k: string) => storeMap.get(k) ?? null,
        setItem: (k: string, v: string) => {
          storeMap.set(k, v);
        },
        removeItem: (k: string) => {
          storeMap.delete(k);
        },
      },
    };

    await preloadStoreProductImagesManifest('spar');

    assert.equal(storeMap.has('gbza_hotlink_cache_v7'), false);
    assert.deepEqual(
      findProductImageUrls([{store: 'spar', name: 'Jungle Oats (1kg)'}]),
      ['https://catalog.sixty60.co.za/jungle-500.webp']
    );
    assert.deepEqual(
      findProductImageUrls([
        {store: 'spar', name: 'SPAR Full Cream Milk (2L)'},
      ]),
      ['https://www.spar.co.za/own-milk.jpg']
    );
  });

  it('getBrandManifestBucket maps names to alphabetical shard buckets or 0', () => {
    assert.equal(getBrandManifestBucket('Selati Brown Sugar 2kg'), 's');
    assert.equal(getBrandManifestBucket('Clover Milk 2L'), 'c');
    assert.equal(getBrandManifestBucket('5 Roses Tea 102s'), '0');
    assert.equal(getBrandManifestBucket('   '), '0');
  });

  it('preloadBrandProductImagesManifest(bucket) loads only the tiny shard and never monolithic brand JSON', async () => {
    await preloadBrandProductImagesManifest('Selati Brown Sugar 2kg');
    await preloadBrandProductImagesManifest('s');
    assert.deepEqual(fetchedUrls, ['/product-images-brand-s.json']);
    assert.equal(fetchedUrls.includes('/product-images-brand.json'), false);

    const urls = findProductImageUrls([
      {store: 'makro', name: 'Selati Brown Sugar 2kg'},
    ]);
    assert.deepEqual(urls, ['https://media.takealot.com/selati.jpg']);
  });

  it('split manifests and brand shards exist on disk under public/ for all 8 stores', () => {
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
    const shards = fs
      .readdirSync(publicDir)
      .filter((f) => /^product-images-brand-[a-z0-9]+\.json$/.test(f));
    assert.ok(shards.length >= 20, `Expected sharded brand manifests, got ${shards.length}`);
    assert.equal(
      fs.existsSync(path.join(publicDir, 'catalogue-top.json')),
      true,
      'Missing public/catalogue-top.json'
    );
    const top = JSON.parse(
      fs.readFileSync(path.join(publicDir, 'catalogue-top.json'), 'utf8')
    ) as {rows: Array<unknown[]>; embeddedImagesCount?: number};
    const rowsWithImage = top.rows.filter((r) => {
      const meta = (r[5] || {}) as {i?: string; iw?: string; iu?: string};
      return Boolean(meta.iw || meta.iu || meta.i);
    }).length;
    assert.ok(
      rowsWithImage >= Math.floor(top.rows.length * 0.8),
      `Expected >=80% embedded images in catalogue-top.json, got ${rowsWithImage}/${top.rows.length}`
    );
    for (const store of ['pnp', 'checkers', 'shoprite', 'spar', 'woolworths', 'makro', 'dischem', 'clicks']) {
      const re = new RegExp(`^product-images-${store}-[a-z0-9]+\\.json$`);
      const storeShards = fs.readdirSync(publicDir).filter((f) => re.test(f));
      assert.ok(storeShards.length >= 15, `Expected sharded manifests for ${store}, got ${storeShards.length}`);
    }
  });

  it('getStoreManifestBucket maps product names to alphabetical shard buckets or 0', () => {
    assert.equal(getStoreManifestBucket('Clove Milk 2L'), 'c');
    assert.equal(getStoreManifestBucket('  6 Pack Eggs'), '0');
    assert.equal(getStoreManifestBucket('   '), '0');
  });

  it('preloadStoreProductImagesManifest(store, name) loads only the tiny store shard and never the full store JSON', async () => {
    await preloadStoreProductImagesManifest('checkers', 'Clove Milk 2L');
    await preloadStoreProductImagesManifest('checkers', 'Clover Yoghurt');
    assert.deepEqual(fetchedUrls, ['/product-images-checkers-c.json']);
    assert.equal(fetchedUrls.includes('/product-images-checkers.json'), false);

    const urls = findProductImageUrls([
      {store: 'checkers', name: 'Clove Milk 2L'},
    ]);
    assert.deepEqual(urls, ['https://cdn.sixty60.co.za/milk.jpg']);
  });

  it('rejects size-mismatched Woolworths URLs returned by manifest', async () => {
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          exact: {
            'woolworths:long life full cream milk 250 ml':
              'https://assets.woolworthsstatic.co.za/Long-Life-Full-Cream-Milk-6-x-1-L-6009189123456.jpg',
          },
        }),
        {status: 200, headers: {'Content-Type': 'application/json'}}
      )) as typeof fetch;

    await preloadStoreProductImagesManifest('woolworths');
    const urls = findProductImageUrls([
      {store: 'woolworths', name: 'Long Life Full Cream Milk 250 ml'},
    ]);
    assert.deepEqual(urls, []);
  });

  it('public manifests do not map Woolworths Long Life Milk 250 ml / 1 L / 6 x 250 ml to 6 x 1 L photos', () => {
    const publicDir = path.resolve(process.cwd(), 'public');
    const wool = JSON.parse(
      fs.readFileSync(path.join(publicDir, 'product-images-woolworths.json'), 'utf8')
    ) as {exact: Record<string, string>};
    const brand = JSON.parse(
      fs.readFileSync(path.join(publicDir, 'product-images-brand.json'), 'utf8')
    ) as {brand: Record<string, string>};

    const sixPackHashes = [
      '40215f68160b082b.jpg',
      '5df797f087b93be1.jpg',
      '9d6ef2b0e9c12bb0.jpg',
    ];
    for (const variant of ['full cream', 'low fat', 'fat free']) {
      for (const wrongSize of ['250 ml', '1 l', '6 x 250 ml']) {
        const wUrl = wool.exact[`woolworths:long life ${variant} milk ${wrongSize}`] || '';
        assert.equal(
          sixPackHashes.some((h) => wUrl.includes(h)),
          false,
          `Unexpected 6x1L hash on woolworths:long life ${variant} milk ${wrongSize}`
        );
      }
      for (const wrongBrandSize of ['250ml', '1l', '6x250ml']) {
        const bUrl = brand.brand[`long life ${variant} milk ${wrongBrandSize}`] || '';
        assert.equal(
          sixPackHashes.some((h) => bUrl.includes(h)),
          false,
          `Unexpected 6x1L hash on brand long life ${variant} milk ${wrongBrandSize}`
        );
      }
    }
  });

  it('loads and proxies clicks.co.za URLs with ?context= query parameters intact', async () => {
    const clicksUrl =
      'https://clicks.co.za/medias/?context=bWFzdGVyfHByb2R1Y3QtaW1hZ2VzfDI1MjgyfGltYWdlL2pwZWd8';
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          exact: {
            'clicks:yardley stayfast pressed powder almond 09 15g': clicksUrl,
          },
        }),
        {status: 200, headers: {'Content-Type': 'application/json'}}
      )) as typeof fetch;

    await preloadStoreProductImagesManifest('clicks');
    assert.deepEqual(
      findProductImageUrls([
        {store: 'clicks', name: 'Yardley Stayfast Pressed Powder Almond 09 15g'},
      ]),
      [clicksUrl]
    );
    assert.equal(
      getProxyImageUrl(clicksUrl),
      `/api/image-proxy?url=${encodeURIComponent(clicksUrl)}`
    );
    assert.equal(
      getCanvasProxyImageUrl(clicksUrl),
      `/api/image-proxy?url=${encodeURIComponent(clicksUrl)}`
    );
  });
});
