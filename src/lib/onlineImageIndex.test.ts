import assert from 'node:assert/strict';
import {afterEach, beforeEach, describe, it} from 'node:test';
import {
  getImage,
  loadShopImageIndex,
  markOnlineImageFailed,
  norm,
  normalizeShopIndexKey,
  observeShownShopProduct,
  ONLINE_IMAGE_INDEX_BASE,
  PLACEHOLDER_PNG_URL,
  resetOnlineImageIndexStateForTest,
  resolveOnlineProductImageSrc,
  toUrl,
} from './onlineImageIndex';

const origFetch = globalThis.fetch;
const origConsoleLog = console.log;

describe('onlineImageIndex', () => {
  const fetchedUrls: string[] = [];
  const loggedLines: string[] = [];

  beforeEach(() => {
    fetchedUrls.length = 0;
    loggedLines.length = 0;
    resetOnlineImageIndexStateForTest();
    console.log = (...args: unknown[]) => {
      loggedLines.push(args.map((a) => String(a)).join(' '));
    };
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : String(input);
      fetchedUrls.push(url);
      if (url === `${ONLINE_IMAGE_INDEX_BASE}shoprite.json`) {
        return new Response(
          JSON.stringify({
            store: 'shoprite',
            count: 3,
            byId: {
              'shoprite-id-1': '6a5a91581c9cd2b4cf58f2f2',
            },
            byBarcode: {
              '6001001234567': 'https://cdn.example.com/barcode-beans.jpg',
            },
            byName: {
              'clover full cream milk 2l': '6a658a25efb21343fff56e8b',
              'cafe creme 250g': 'https://cdn.example.com/cafe.jpg',
            },
          }),
          {status: 200, headers: {'Content-Type': 'application/json'}}
        );
      }
      if (url === `${ONLINE_IMAGE_INDEX_BASE}pnp.json`) {
        return new Response('Not Found', {status: 404});
      }
      throw new Error('network down');
    }) as typeof fetch;
  });

  afterEach(() => {
    resetOnlineImageIndexStateForTest();
    globalThis.fetch = origFetch;
    console.log = origConsoleLog;
  });

  it('norm matches exact NFKD normalisation rules', () => {
    assert.equal(norm('  Café Crème 250g! '), 'cafe cre me 250g');
    assert.equal(norm('Koo Baked Beans (410g)'), 'koo baked beans 410g');
    assert.equal(norm(''), '');
    assert.equal(norm(undefined), '');
  });

  it('toUrl converts 24-char lowercase hex ids to Sixty60 URLs and passes full URLs through', () => {
    assert.equal(
      toUrl('6a5a91581c9cd2b4cf58f2f2'),
      'https://catalog.sixty60.co.za/v2/files/6a5a91581c9cd2b4cf58f2f2?width=200&height=200'
    );
    assert.equal(
      toUrl('https://cdn.example.com/item.webp'),
      'https://cdn.example.com/item.webp'
    );
  });

  it('normalizeShopIndexKey maps store display names and keys consistently', () => {
    assert.equal(normalizeShopIndexKey('PnP'), 'pnp');
    assert.equal(normalizeShopIndexKey('Pick n Pay'), 'pnp');
    assert.equal(normalizeShopIndexKey('Dis-Chem'), 'dischem');
    assert.equal(normalizeShopIndexKey('Shoprite'), 'shoprite');
    assert.equal(normalizeShopIndexKey('Woolworths'), 'woolworths');
    assert.equal(normalizeShopIndexKey('woolies'), 'woolworths');
  });

  it('lazily fetches a shop index once, caches it, and follows explicit product.image > byId > byBarcode > byName > null', async () => {
    const pId = {id: 'shoprite-id-1', store: 'shoprite', name: 'Ignored'};
    const pBarcode = {
      id: 'shoprite-2',
      store: 'shoprite',
      eans: ['6001001234567'],
      name: 'Beans',
    };
    const pName = {
      id: 'shoprite-3',
      store: 'shoprite',
      name: 'Clover Full Cream Milk 2L',
    };
    const pExplicit = {
      id: 'shoprite-id-1',
      store: 'shoprite',
      name: 'Clover Full Cream Milk 2L',
      image: 'https://cdn.example.com/direct.jpg',
    };
    const pMissing = {
      id: 'shoprite-5',
      store: 'shoprite',
      name: 'Missing Item',
    };

    for (const p of [pId, pBarcode, pName, pExplicit, pMissing]) {
      observeShownShopProduct(p);
    }

    await Promise.all([
      loadShopImageIndex('Shoprite'),
      loadShopImageIndex('shoprite'),
    ]);

    assert.deepEqual(fetchedUrls, [`${ONLINE_IMAGE_INDEX_BASE}shoprite.json`]);
    assert.equal(getImage(pId), '6a5a91581c9cd2b4cf58f2f2');
    assert.equal(
      resolveOnlineProductImageSrc(pId),
      'https://catalog.sixty60.co.za/v2/files/6a5a91581c9cd2b4cf58f2f2?width=200&height=200'
    );
    assert.equal(
      getImage(pBarcode),
      'https://cdn.example.com/barcode-beans.jpg'
    );
    assert.equal(getImage(pName), '6a658a25efb21343fff56e8b');
    assert.equal(getImage(pExplicit), 'https://cdn.example.com/direct.jpg');
    assert.equal(getImage(pMissing), null);
    assert.equal(resolveOnlineProductImageSrc(pMissing), PLACEHOLDER_PNG_URL);

    // If explicit URL fails, fall back to the repo index
    markOnlineImageFailed('https://cdn.example.com/direct.jpg');
    assert.equal(getImage(pExplicit), '6a5a91581c9cd2b4cf58f2f2');

    // Triggering another load or observation does not refetch or log a second time
    observeShownShopProduct({id: 'shoprite-6', store: 'shoprite', name: 'Café Crème 250g'});
    await loadShopImageIndex('shoprite');
    assert.deepEqual(fetchedUrls, [`${ONLINE_IMAGE_INDEX_BASE}shoprite.json`]);
    assert.deepEqual(loggedLines, ['shoprite: matched 4 of 5']);
  });

  it('never crashes when a shop index fails (404 or network error) and falls back to /placeholder.png', async () => {
    const pnpItem = {id: 'pnp-1', store: 'PnP', name: 'Milk'};
    const checkersItem = {id: 'checkers-1', store: 'checkers', name: 'Bread'};

    observeShownShopProduct(pnpItem);
    observeShownShopProduct(checkersItem);

    await loadShopImageIndex('PnP');
    await loadShopImageIndex('checkers');

    assert.equal(getImage(pnpItem), null);
    assert.equal(resolveOnlineProductImageSrc(pnpItem), PLACEHOLDER_PNG_URL);
    assert.equal(getImage(checkersItem), null);
    assert.equal(resolveOnlineProductImageSrc(checkersItem), PLACEHOLDER_PNG_URL);
    assert.deepEqual(loggedLines, [
      'pnp: matched 0 of 1',
      'checkers: matched 0 of 1',
    ]);
  });

  it('falls back to /placeholder.png when an image URL is marked as failed', async () => {
    const item = {
      id: 'shoprite-3',
      store: 'shoprite',
      name: 'Clover Full Cream Milk 2L',
    };
    observeShownShopProduct(item);
    await loadShopImageIndex('shoprite');
    const url = resolveOnlineProductImageSrc(item);
    assert.ok(url.startsWith('https://catalog.sixty60.co.za/'));
    markOnlineImageFailed(url);
    assert.equal(resolveOnlineProductImageSrc(item), PLACEHOLDER_PNG_URL);
  });

  it('supports pausing and resuming lookups without losing listener subscriptions', async () => {
    const {
      isOnlineImageLookupPaused,
      setOnlineImageLookupPaused,
      subscribeOnlineImageIndexes,
    } = await import('./onlineImageIndex');
    let notifications = 0;
    const unsub = subscribeOnlineImageIndexes(() => {
      notifications += 1;
    });
    assert.equal(isOnlineImageLookupPaused(), false);
    setOnlineImageLookupPaused(true);
    assert.equal(isOnlineImageLookupPaused(), true);
    assert.equal(notifications, 0);
    setOnlineImageLookupPaused(false);
    assert.equal(isOnlineImageLookupPaused(), false);
    assert.equal(notifications, 1);
    unsub();
  });

  it('rewrites R2 /unknown/ paths to /{shopKey}/ on images.grocerybuddyza.co.za', async () => {
    const prevFetch = globalThis.fetch;
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          store: 'unknown',
          count: 1,
          byId: {'1': 'https://pub-68ada4a1b5094bbe9709740628f15c68.r2.dev/unknown/1ca9b814b8d6387d.webp'},
          byBarcode: {},
          byName: {
            '32gi chews 50g':
              'https://pub-68ada4a1b5094bbe9709740628f15c68.r2.dev/unknown/1ca9b814b8d6387d.webp',
          },
        }),
        {status: 200, headers: {'content-type': 'application/json'}}
      )) as typeof fetch;
    try {
      await loadShopImageIndex('dischem');
      assert.equal(
        resolveOnlineProductImageSrc({
          store: 'dischem',
          name: '32Gi Chews 50g',
        }),
        'https://images.grocerybuddyza.co.za/dischem/1ca9b814b8d6387d.webp'
      );
    } finally {
      globalThis.fetch = prevFetch;
    }
  });

  it('keeps images.grocerybuddyza.co.za URLs directly and rewrites legacy r2.dev URLs to it', async () => {
    const prevFetch = globalThis.fetch;
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          store: 'spar',
          count: 2,
          byId: {},
          byBarcode: {},
          byName: {
            'parmalat white cheddar cheese 850g':
              'https://images.grocerybuddyza.co.za/spar/parmalat-parmalat-white-cheddar-cheese-850g-1271c757.webp',
            'legacy r2 item 500g':
              'https://pub-68ada4a1b5094bbe9709740628f15c68.r2.dev/spar/legacy-item-500g.webp',
          },
        }),
        {status: 200, headers: {'content-type': 'application/json'}}
      )) as typeof fetch;
    try {
      await loadShopImageIndex('spar');
      assert.equal(
        resolveOnlineProductImageSrc({
          store: 'spar',
          name: 'Parmalat White Cheddar Cheese 850g',
        }),
        'https://images.grocerybuddyza.co.za/spar/parmalat-parmalat-white-cheddar-cheese-850g-1271c757.webp'
      );
      assert.equal(
        resolveOnlineProductImageSrc({
          store: 'spar',
          name: 'Legacy R2 Item 500g',
        }),
        'https://images.grocerybuddyza.co.za/spar/legacy-item-500g.webp'
      );
    } finally {
      globalThis.fetch = prevFetch;
    }
  });

  it('rejects size-mismatched Woolworths URLs and falls back to placeholder', async () => {
    const prevFetch = globalThis.fetch;
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          store: 'woolworths',
          count: 1,
          byId: {},
          byBarcode: {},
          byName: {
            'long life full cream milk 250 ml':
              'https://assets.woolworthsstatic.co.za/Long-Life-Full-Cream-Milk-6-x-1-L-6009189123456.jpg',
          },
        }),
        {status: 200, headers: {'content-type': 'application/json'}}
      )) as typeof fetch;
    try {
      await loadShopImageIndex('woolworths');
      const item = {
        store: 'woolworths',
        name: 'Long Life Full Cream Milk 250 ml',
      };
      assert.equal(getImage(item), null);
      assert.equal(resolveOnlineProductImageSrc(item), PLACEHOLDER_PNG_URL);
    } finally {
      globalThis.fetch = prevFetch;
    }
  });
});
