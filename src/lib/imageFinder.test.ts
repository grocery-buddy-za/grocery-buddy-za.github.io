import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildFoundExportPayload,
  buildMissingExportPayload,
  calculateRetryDelayMs,
  extractBarcode,
  extractBrandAndSize,
  extractMetaImageCandidates,
  hasDirectImageExtension,
  isAllowedRetailerHost,
  isBlockedHostname,
  isImageFinderAdminPath,
  isPrivateOrReservedIp,
  isRejectedImageUrl,
  parseGeminiImageJson,
  parseImageDimensions,
  runWithConcurrency,
} from './imageFinder';

test('isImageFinderAdminPath matches /image-finder cleanly', () => {
  assert.equal(isImageFinderAdminPath('/image-finder'), true);
  assert.equal(isImageFinderAdminPath('/image-finder/'), true);
  assert.equal(isImageFinderAdminPath('/IMAGE-FINDER'), true);
  assert.equal(isImageFinderAdminPath('/'), false);
  assert.equal(isImageFinderAdminPath('/content'), false);
  assert.equal(isImageFinderAdminPath('/image-finder/sub'), false);
});

test('extractBrandAndSize and extractBarcode parse SA product details cleanly', () => {
  assert.deepEqual(
    extractBrandAndSize('Clover Full Cream UHT Milk 6 x 1L'),
    {brand: 'Clover Full', size: '6 x 1L'}
  );
  assert.deepEqual(
    extractBrandAndSize('Fresh KOO Baked Beans in Tomato Sauce 410g'),
    {brand: 'KOO Baked', size: '410g'}
  );
  assert.equal(
    extractBarcode({eans: ['6009189404924'], name: 'Penne Pasta 500g'}),
    '6009189404924'
  );
  assert.equal(
    extractBarcode({
      pageUrl: 'https://www.woolworths.co.za/prod/Penne-Pasta-500-g/_/A-6009189404924',
    }),
    '6009189404924'
  );
});

test('isRejectedImageUrl blocks logos, placeholders, SVGs, schemes, and GitHub Pages repo URLs', () => {
  assert.equal(
    isRejectedImageUrl('https://cdn.example.com/products/clover-milk-1l.webp').rejected,
    false
  );
  assert.equal(
    isRejectedImageUrl(
      'https://shampollionn.github.io/grocery-buddy-za-product-images/public/img/checkers/abc.webp'
    ).rejected,
    true
  );
  assert.equal(
    isRejectedImageUrl(
      'https://images.grocerybuddyza.co.za/checkers/5d87652f8decc33e.webp'
    ).rejected,
    true
  );
  assert.equal(
    isRejectedImageUrl('https://www.pnp.co.za/assets/image-coming-soon.jpg').rejected,
    true
  );
  assert.equal(
    isRejectedImageUrl('https://www.makro.co.za/static/store-logo.png').rejected,
    true
  );
  assert.equal(
    isRejectedImageUrl('https://www.clicks.co.za/img/placeholder.webp').rejected,
    true
  );
  assert.equal(
    isRejectedImageUrl('https://cdn.example.com/icon.svg').rejected,
    true
  );
  assert.equal(
    isRejectedImageUrl('https://cdn.example.com/product.html').rejected,
    true
  );
  assert.equal(isRejectedImageUrl('javascript:alert(1)').rejected, true);
  assert.equal(hasDirectImageExtension('https://cdn.example.com/a/b.jpg?w=600'), true);
  assert.equal(hasDirectImageExtension('https://cdn.example.com/a/b?format=webp'), true);
  assert.equal(hasDirectImageExtension('https://cdn.example.com/product/milk'), false);
});

test('parseImageDimensions reads PNG, JPEG, and WebP headers and rejects HTML', () => {
  // Minimal PNG signature + IHDR for 320x240
  const png = new Uint8Array(24);
  png.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  png[18] = 0x01;
  png[19] = 0x40; // 320
  png[22] = 0x00;
  png[23] = 0xf0; // 240
  assert.deepEqual(parseImageDimensions(png), {
    width: 320,
    height: 240,
    mimeType: 'image/png',
  });

  // Minimal JPEG with SOF0 for 400x300
  const jpg = new Uint8Array([
    0xff, 0xd8,
    0xff, 0xc0, 0x00, 0x0b, 0x08,
    0x01, 0x2c, // height 300
    0x01, 0x90, // width 400
    0x03, 0x01,
  ]);
  assert.deepEqual(parseImageDimensions(jpg), {
    width: 400,
    height: 300,
    mimeType: 'image/jpeg',
  });

  // Minimal WebP VP8X for 512x512 (stored as value - 1 = 511 = 0x01ff)
  const webp = new Uint8Array(30);
  webp.set([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]);
  webp.set([0x56, 0x50, 0x38, 0x58], 12);
  webp[24] = 0xff;
  webp[25] = 0x01;
  webp[27] = 0xff;
  webp[28] = 0x01;
  assert.deepEqual(parseImageDimensions(webp), {
    width: 512,
    height: 512,
    mimeType: 'image/webp',
  });

  // Disguised HTML page fails magic bytes check
  const html = new TextEncoder().encode('<!doctype html><html><body>Not an image</body></html>');
  assert.equal(parseImageDimensions(html), null);
});

test('extractMetaImageCandidates pulls og:image, twitter:image, meta image, and JSON-LD while filtering logos', () => {
  const html = `
    <html><head>
      <meta property="og:image" content="/assets/site-logo.png" />
      <meta property="og:image:secure_url" content="https://cdn-prd-02.pnp.co.za/milk_600.jpg?v=1&amp;q=80" />
      <meta name="twitter:image" content="https://cdn-prd-02.pnp.co.za/milk_tw.webp" />
      <script type="application/ld+json">
        {"@type":"Product","name":"Milk","image":["https://cdn-prd-02.pnp.co.za/milk_ld.png"]}
      </script>
    </head></html>
  `;
  assert.deepEqual(
    extractMetaImageCandidates(html, 'https://www.pnp.co.za/p/milk'),
    [
      'https://cdn-prd-02.pnp.co.za/milk_600.jpg?v=1&q=80',
      'https://cdn-prd-02.pnp.co.za/milk_ld.png',
      'https://cdn-prd-02.pnp.co.za/milk_tw.webp',
    ]
  );
});

test('parseGeminiImageJson parses raw and fenced JSON safely', () => {
  assert.deepEqual(
    parseGeminiImageJson(
      '```json\n{"imageUrl":"https://cdn.example.com/a.jpg","sourcePage":"https://www.checkers.co.za/p/1","confidence":"HIGH"}\n```'
    ),
    {
      imageUrl: 'https://cdn.example.com/a.jpg',
      sourcePage: 'https://www.checkers.co.za/p/1',
      confidence: 'high',
    }
  );
  assert.equal(parseGeminiImageJson('{"imageUrl":"javascript:alert(1)"}'), null);
});

test('SSRF host/IP checks block loopback, private, link-local, metadata, and non-retailer hosts', () => {
  assert.equal(isPrivateOrReservedIp('127.0.0.1'), true);
  assert.equal(isPrivateOrReservedIp('10.0.0.5'), true);
  assert.equal(isPrivateOrReservedIp('172.16.4.1'), true);
  assert.equal(isPrivateOrReservedIp('192.168.1.10'), true);
  assert.equal(isPrivateOrReservedIp('169.254.169.254'), true);
  assert.equal(isPrivateOrReservedIp('::1'), true);
  assert.equal(isPrivateOrReservedIp('::ffff:127.0.0.1'), true);
  assert.equal(isPrivateOrReservedIp('8.8.8.8'), false);
  assert.equal(isBlockedHostname('localhost'), true);
  assert.equal(isBlockedHostname('metadata.google.internal'), true);
  assert.equal(isAllowedRetailerHost('www.checkers.co.za'), true);
  assert.equal(isAllowedRetailerHost('cdn-prd-02.pnp.co.za'), true);
  assert.equal(isAllowedRetailerHost('evil-checkers.co.za'), false);
  assert.equal(isAllowedRetailerHost('169.254.169.254'), false);
});

test('calculateRetryDelayMs, export builders, and runWithConcurrency behave predictably', async () => {
  assert.equal(calculateRetryDelayMs(0, '12'), 12000);
  assert.equal(calculateRetryDelayMs(1, null, 5000), 10000);

  const found = buildFoundExportPayload({
    b: {
      imageUrl: 'https://cdn.example.com/b.jpg',
      source: 'open-food-facts',
      confidence: 'high',
      foundAt: '2026-12-07T00:00:00.000Z',
    },
    a: {
      imageUrl: 'https://cdn.example.com/a.webp',
      source: 'gemini-search',
      confidence: 'medium',
      foundAt: '2026-12-07T00:00:00.000Z',
    },
  });
  assert.deepEqual(Object.keys(found), ['a', 'b']);

  const missing = buildMissingExportPayload({
    m2: {
      productId: 'm2',
      store: 'pnp',
      name: 'Zebra Bar',
      reason: 'Not found',
      attempts: ['2a', '2c'],
      checkedAt: '2026-12-07T00:00:00.000Z',
    },
    m1: {
      productId: 'm1',
      store: 'checkers',
      name: 'Apple Juice',
      reason: 'Broken',
      attempts: ['2a'],
      checkedAt: '2026-12-07T00:00:00.000Z',
    },
  });
  assert.deepEqual(
    missing.map((m) => m.productId),
    ['m1', 'm2']
  );

  let active = 0;
  let peak = 0;
  await runWithConcurrency([1, 2, 3, 4, 5, 6], 3, async () => {
    active++;
    peak = Math.max(peak, active);
    await new Promise((r) => setTimeout(r, 5));
    active--;
  });
  assert.ok(peak <= 3 && peak >= 1);
});
