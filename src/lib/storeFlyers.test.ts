import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampFlyerIndex,
  dedupeAndOrderFlyerSlides,
  isFlyerSlideActive,
  stepFlyerIndex,
  upgradeFlyerImageUrl,
} from './storeFlyers';

test('upgradeFlyerImageUrl upgrades my-catalogue 350x580 thumbnails to 600px', () => {
  assert.equal(
    upgradeFlyerImageUrl(
      'https://my-catalogue.co.za/public/gimg/3/1/8/6/3/8/4/shoprite-catalogue-23-11-2026-13-12-2026--3186384-350-580.jpg'
    ),
    'https://my-catalogue.co.za/public/gimg/3/1/8/6/3/8/4/shoprite-catalogue-23-11-2026-13-12-2026--3186384-600-100000.jpg'
  );
  assert.equal(
    upgradeFlyerImageUrl('https://media.guzzle.co.za/thumbnails/catalogue-pages/106092/page-01.webp'),
    'https://media.guzzle.co.za/thumbnails/catalogue-pages/106092/page-01.webp'
  );
});

test('isFlyerSlideActive respects inclusive expiresOn ISO dates', () => {
  assert.equal(isFlyerSlideActive({image: '/a.jpg', expiresOn: '2026-12-06'}, '2026-12-07'), false);
  assert.equal(isFlyerSlideActive({image: '/a.jpg', expiresOn: '2026-12-07'}, '2026-12-07'), true);
  assert.equal(isFlyerSlideActive({image: '/a.jpg', expiresOn: '2026-12-27'}, '2026-12-07'), true);
  assert.equal(isFlyerSlideActive({image: '/a.jpg'}, '2026-12-07'), true);
  assert.equal(isFlyerSlideActive({image: '', expiresOn: '2026-12-27'}, '2026-12-07'), false);
});

test('dedupeAndOrderFlyerSlides removes expired, duplicate image IDs, and cross-aggregator Christmas duplicates', () => {
  const result = dedupeAndOrderFlyerSlides(
    [
      {
        title: 'Expired Weekend Deal',
        validLabel: '4 – 6 Dec 2026',
        image: 'https://media.guzzle.co.za/thumbnails/catalogue-pages/106168/page-01.webp',
        expiresOn: '2026-12-06',
        score: 99,
      },
      {
        title: 'Christmas Favourites',
        validLabel: '30 Nov – 27 Dec 2026',
        image: 'https://my-catalogue.co.za/public/gimg/3/2/1/2/4/6/3/shoprite--3212463-350-580.jpg',
        expiresOn: '2026-12-27',
        score: 40,
      },
      {
        title: 'Christmas Guaranteed With Our Low Price Gifting',
        validLabel: '30 Nov – 27 Dec 2026',
        image: 'https://media.guzzle.co.za/thumbnails/catalogue-pages/106092/page-01.webp',
        expiresOn: '2026-12-27',
        score: 55,
      },
      {
        title: 'LiquorShop Festive Savings',
        validLabel: '23 Nov – 13 Dec 2026',
        image: 'https://my-catalogue.co.za/public/gimg/3/1/8/6/3/8/4/shoprite--3186384-600-100000.jpg',
        expiresOn: '2026-12-13',
        score: 30,
      },
      {
        title: 'LiquorShop Festive Savings',
        validLabel: '23 Nov – 13 Dec 2026',
        image: 'https://my-catalogue.co.za/public/gimg/3/1/8/6/3/8/4/shoprite--3186384-350-580.jpg',
        expiresOn: '2026-12-13',
        score: 25,
      },
      {
        title: 'Stokvel Promotion',
        validLabel: '30 Nov – 20 Dec 2026',
        image: 'https://media.guzzle.co.za/thumbnails/catalogue-pages/106111/page-01.webp',
        expiresOn: '2026-12-20',
        score: 35,
      },
    ],
    '2026-12-07',
    6
  );

  assert.equal(result.length, 3);
  assert.equal(result[0].title, 'Christmas Guaranteed With Our Low Price Gifting');
  assert.equal(result[1].title, 'Stokvel Promotion');
  assert.equal(result[2].title, 'LiquorShop Festive Savings');
  assert.ok(result[2].image.includes('-600-100000.jpg'));
});

test('dedupeAndOrderFlyerSlides respects maxSlides cap', () => {
  const slides = Array.from({length: 10}, (_, i) => ({
    title: `Leaflet ${i + 1}`,
    validLabel: '7 – 20 Dec 2026',
    image: `/catalogue-shoprite-${i + 1}.jpg`,
    expiresOn: '2026-12-20',
    score: 10 - i,
  }));
  const res = dedupeAndOrderFlyerSlides(slides, '2026-12-07', 4);
  assert.equal(res.length, 4);
  assert.equal(res[0].title, 'Leaflet 1');
  assert.equal(res[3].title, 'Leaflet 4');
});

test('stepFlyerIndex wraps forwards and backwards safely', () => {
  assert.equal(stepFlyerIndex(0, 1, 5), 1);
  assert.equal(stepFlyerIndex(4, 1, 5), 0);
  assert.equal(stepFlyerIndex(0, -1, 5), 4);
  assert.equal(stepFlyerIndex(2, -5, 5), 2);
  assert.equal(stepFlyerIndex(0, 1, 1), 0);
  assert.equal(stepFlyerIndex(0, 1, 0), 0);
});

test('clampFlyerIndex keeps index inside valid slide bounds', () => {
  assert.equal(clampFlyerIndex(5, 3), 2);
  assert.equal(clampFlyerIndex(-1, 3), 0);
  assert.equal(clampFlyerIndex(2, 0), 0);
  assert.equal(clampFlyerIndex(1, 4), 1);
});

test('shouldForceCatalogueRefresh only triggers on explicit refresh query flags', async () => {
  const mod = await import('./storeFlyers');
  assert.equal(mod.shouldForceCatalogueRefresh('1'), true);
  assert.equal(mod.shouldForceCatalogueRefresh('true'), true);
  assert.equal(mod.shouldForceCatalogueRefresh(' TRUE '), true);
  assert.equal(mod.shouldForceCatalogueRefresh('0'), false);
  assert.equal(mod.shouldForceCatalogueRefresh(undefined), false);
});

test('formatFlyerCheckedAtLabel returns honest empty string for invalid timestamps and readable SAST label for valid ISO', async () => {
  const mod = await import('./storeFlyers');
  assert.equal(mod.formatFlyerCheckedAtLabel(undefined), '');
  assert.equal(mod.formatFlyerCheckedAtLabel('not-a-date'), '');
  const label = mod.formatFlyerCheckedAtLabel('2026-12-12T10:30:00.000Z');
  assert.match(label, /\d{2}:\d{2}/);
});

test('SPAR flyer slide stays active with valid image and expiry', () => {
  const slides = dedupeAndOrderFlyerSlides(
    [
      {
        title: 'Weekly Specials',
        validLabel: '18 – 25 Dec 2026',
        image: '/catalogue-spar.svg',
        expiresOn: '2026-12-25',
        score: 50,
      },
    ],
    '2026-12-18',
    6
  );
  assert.equal(slides.length, 1);
  assert.equal(slides[0].image, '/catalogue-spar.svg');
});
