import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  buildSitemapXml,
  computeUnitPriceLabel,
  getStoreNoticeForPage,
  hasWholeWord,
  isItemInDate,
  isSingleGenericWordTitle,
  itemMatchesStapleSpec,
  meetsMinResults,
  parseItemCount,
  pickCheapestMatches,
  pickStapleMatches,
  renderSeoPageHtml,
  SPAR2U_NOTICE,
  toSeoSlug,
} from '../../scripts/seo-helpers.mjs';
import {verifySeoBuild} from '../../scripts/verify-seo-pages.mjs';
import {computeUnitPrice, parseSize} from './matcher';

test('toSeoSlug normalizes case, punctuation, units, and ampersands', () => {
  assert.equal(toSeoSlug('Coca-Cola 2L'), 'coca-cola-2l');
  assert.equal(toSeoSlug('2.5kg white sugar'), '2-5kg-white-sugar');
  assert.equal(toSeoSlug('Fruit & Veg / Fresh!'), 'fruit-and-veg-fresh');
  assert.equal(toSeoSlug('  Albany  White  Bread  700g  '), 'albany-white-bread-700g');
});

test('meetsMinResults enforces the minimum 3 in-date matches rule', () => {
  assert.equal(meetsMinResults([]), false);
  assert.equal(meetsMinResults([{name: 'a'}]), false);
  assert.equal(meetsMinResults([{name: 'a'}, {name: 'b'}]), false);
  assert.equal(meetsMinResults([{name: 'a'}, {name: 'b'}, {name: 'c'}]), true);
  assert.equal(meetsMinResults([{name: 'a'}, {name: 'b'}, {name: 'c'}, {name: 'd'}]), true);
});

test('isItemInDate excludes expired promos and invalid prices', () => {
  const shopMeta = {
    checkers: {validUntil: '2026-12-25'},
    oldshop: {validUntil: '2026-12-10'},
  };
  const today = '2026-12-19';

  assert.equal(isItemInDate({store: 'checkers', price: 29.99}, shopMeta, today), true);
  assert.equal(isItemInDate({store: 'checkers', price: 29.99, validUntil: '2026-12-18'}, shopMeta, today), false);
  assert.equal(isItemInDate({store: 'checkers', price: 29.99, validUntil: '2026-12-19'}, shopMeta, today), true);
  assert.equal(isItemInDate({store: 'oldshop', price: 19.99}, shopMeta, today), false);
  assert.equal(isItemInDate({store: 'checkers', price: 0}, shopMeta, today), false);
  assert.equal(isItemInDate({store: 'checkers', price: -5}, shopMeta, today), false);
});

test('whole-word matching and exclusions reject "Hulley & Rice", Rice Krispies, and substrings like "price"', () => {
  const riceSpec = {
    slug: 'rice',
    title: 'Rice',
    mustHaveWords: ['rice'],
    mustNotHaveWords: ['hulley', 'spice', 'seasoning', 'flavoured', 'cake', 'krispies', 'cracker', 'crackers'],
    categories: ['pantry'],
  };

  assert.equal(hasWholeWord('Tastic Parboiled Rice 2kg', 'rice'), true);
  assert.equal(hasWholeWord('Best Price Specials 2kg', 'rice'), false);
  assert.equal(hasWholeWord('Allsorts Licorice 200g', 'rice'), false);

  assert.equal(itemMatchesStapleSpec({name: 'Tastic Long Grain Rice 2kg', category: 'pantry'}, riceSpec), true);
  assert.equal(itemMatchesStapleSpec({name: 'Hulley & Rice Cayenne Pepper Spice 100g', category: 'pantry'}, riceSpec), false);
  assert.equal(itemMatchesStapleSpec({name: 'Kelloggs Rice Krispies Bar 22g', category: 'pantry'}, riceSpec), false);
  assert.equal(itemMatchesStapleSpec({name: 'Lightly Salted Rice Cake 130g', category: 'pantry'}, riceSpec), false);
  assert.equal(itemMatchesStapleSpec({name: 'Rice Crackers 100g', category: 'pantry'}, riceSpec), false);
  assert.equal(itemMatchesStapleSpec({name: 'Basmati Rice 2kg', category: 'snacks'}, riceSpec), false);
});

test('parsed size matching rejects "2.5kg" for "5kg" and rejects multi-packs on single-size pages', () => {
  const rice5kgSpec = {
    slug: 'rice-5kg',
    title: 'Rice 5kg',
    mustHaveWords: ['rice'],
    mustNotHaveWords: ['hulley', 'spice', 'cake'],
    categories: ['pantry'],
    sizeGrams: 5000,
  };
  const sugar2500Spec = {
    slug: 'white-sugar-2-5kg',
    title: 'White Sugar 2.5kg',
    mustHaveWords: ['white', 'sugar'],
    mustNotHaveWords: ['brown'],
    categories: ['pantry'],
    sizeGrams: 2500,
  };
  const milk6x1lSpec = {
    slug: 'long-life-milk-6x1l',
    title: 'Long Life Milk 6 x 1L',
    mustHaveWords: ['milk'],
    mustNotHaveWords: ['powder'],
    categories: ['dairy'],
    sizeMl: 6000,
    count: 6,
  };

  // Free-text token check: "5kg" must never match "2.5kg"
  const freeMatches = pickCheapestMatches(
    [
      {id: 'a', name: 'Spekko Rice 2.5kg', store: 'checkers', price: 45},
      {id: 'b', name: 'Tastic Rice 5kg', store: 'pnp', price: 89},
      {id: 'c', name: 'Econo Rice 5000g', store: 'shoprite', price: 85},
    ],
    '5kg rice'
  );
  assert.deepEqual(
    freeMatches.map((m) => m.id),
    ['c', 'b']
  );

  assert.equal(itemMatchesStapleSpec({name: 'Tastic Rice 5kg', category: 'pantry'}, rice5kgSpec), true);
  assert.equal(itemMatchesStapleSpec({name: 'Tastic Rice 5000g', category: 'pantry'}, rice5kgSpec), true);
  assert.equal(itemMatchesStapleSpec({name: 'Spekko Rice 2.5kg', category: 'pantry'}, rice5kgSpec), false);
  assert.equal(itemMatchesStapleSpec({name: 'Rice 2 x 2.5kg', category: 'pantry'}, rice5kgSpec), false);

  assert.equal(itemMatchesStapleSpec({name: 'Huletts White Sugar 2.5kg', category: 'pantry'}, sugar2500Spec), true);
  assert.equal(itemMatchesStapleSpec({name: 'Selati White Sugar 2500g', category: 'pantry'}, sugar2500Spec), true);
  assert.equal(itemMatchesStapleSpec({name: 'Huletts White Sugar 8 x 2.5kg', category: 'pantry'}, sugar2500Spec), false);

  assert.equal(itemMatchesStapleSpec({name: 'Clover UHT Milk 6 x 1L', category: 'dairy'}, milk6x1lSpec), true);
  assert.equal(itemMatchesStapleSpec({name: 'Clover UHT Milk 6L', category: 'dairy'}, milk6x1lSpec), false);
});

test('pickStapleMatches ranks variable-size pages by unit price so a 10ml sachet loses to a 2L bottle', () => {
  const oilSpec = {
    slug: 'cooking-oil',
    title: 'Cooking Oil',
    mustHaveWords: ['oil'],
    mustNotHaveWords: ['olive', 'baby'],
    categories: ['pantry'],
  };
  const res = pickStapleMatches(
    [
      {id: 'sachet', name: 'Sunflower Cooking Oil Sachet 10ml', store: 'checkers', category: 'pantry', price: 2.0}, // R20.00 / 100ml
      {id: 'bottle2l', name: 'Excella Sunflower Oil 2L', store: 'pnp', category: 'pantry', price: 60.0}, // R3.00 / 100ml
      {id: 'bottle750', name: 'Sunfoil Cooking Oil 750ml', store: 'shoprite', category: 'pantry', price: 30.0}, // R4.00 / 100ml
    ],
    oilSpec
  );
  assert.equal(res.qualified, true);
  assert.equal(res.unitPriceFirst, true);
  assert.deepEqual(
    res.matches.map((m) => m.id),
    ['bottle2l', 'bottle750', 'sachet']
  );

  // Reject single-shop pools even with >= 3 items
  const oneShop = pickStapleMatches(
    [
      {id: '1', name: 'Oil A 2L', store: 'pnp', category: 'pantry', price: 50},
      {id: '2', name: 'Oil B 2L', store: 'pnp', category: 'pantry', price: 55},
      {id: '3', name: 'Oil C 2L', store: 'pnp', category: 'pantry', price: 60},
    ],
    oilSpec
  );
  assert.equal(oneShop.qualified, false);
  assert.match(oneShop.skipReason || '', /1 shop/i);
});

test('pickCheapestMatches handles compact size queries and sorts ascending by effective price', () => {
  const items = [
    {id: '1', name: 'Clover Milk 2 L', store: 'pnp', price: 38.99},
    {id: '2', name: 'Crystal Valley Full Cream Milk 2L', store: 'checkers', price: 32.99},
    {id: '3', name: 'Parmalat Milk 1L', store: 'shoprite', price: 19.99},
    {id: '4', name: 'SPAR Fresh Milk 2L', store: 'spar', price: 34.99, multiBuy: {qty: 2, bundlePrice: 66, singlePrice: 33}},
  ];
  const matches = pickCheapestMatches(items, '2l milk', {limit: 10});
  assert.equal(matches.length, 3);
  assert.equal(matches[0].id, '2');
  assert.equal(matches[1].id, '4');
  assert.equal(matches[2].id, '1');
});

test('isSingleGenericWordTitle rejects generic single-word titles and keeps real staple titles', () => {
  for (const bad of ['smart', 'nestl', 'bake', 'supreme', 'Cheapest Smart in South Africa']) {
    assert.equal(isSingleGenericWordTitle(bad), true, `Expected "${bad}" to be flagged`);
  }
  for (const good of ['Rice', 'Rice 2kg', 'Cooking Oil 2L', 'Cheapest Maize Meal 5kg in South Africa']) {
    assert.equal(isSingleGenericWordTitle(good), false, `Expected "${good}" to be allowed`);
  }
});

test('SPAR2U notice appears for SPAR page and mixed pages containing SPAR items', () => {
  assert.equal(getStoreNoticeForPage({shopKey: 'spar', items: []}), SPAR2U_NOTICE);
  assert.equal(getStoreNoticeForPage({shopKey: 'checkers', items: []}), '');
  assert.equal(getStoreNoticeForPage({items: [{store: 'checkers'}, {store: 'spar'}]}), SPAR2U_NOTICE);
  assert.equal(getStoreNoticeForPage({items: [{store: 'checkers'}, {store: 'pnp'}]}), '');
});

test('computeUnitPriceLabel derives honest unit prices and never invents missing sizes', () => {
  assert.equal(computeUnitPriceLabel('Full Cream Milk 2L', 34.0), 'R17.00 / L');
  assert.equal(computeUnitPriceLabel('White Sugar 2.5kg', 50.0), 'R20.00 / kg');
  assert.equal(computeUnitPriceLabel('Full Cream Milk 2L', 34.0, {normalized: true}), 'R1.70 / 100ml');
  assert.equal(computeUnitPriceLabel('Mystery Item', 10.0), '—');
});

test('renderSeoPageHtml supports unitPriceFirst, noindex, canonical, JSON-LD, and HTML escaping', () => {
  const html = renderSeoPageHtml({
    siteUrl: 'https://www.grocerybuddyza.co.za',
    canonicalPath: '/cheapest/cooking-oil/',
    title: 'Cheapest Cooking Oil | Grocery Buddy ZA',
    description: 'Compare cooking oil prices in SA.',
    h1: 'Cheapest Cooking Oil & <Script> Test',
    intro: 'Top in-date items.',
    ctaHref: '/?view=specials&q=cooking+oil',
    ctaLabel: 'Browse cooking oil specials',
    catalogueDate: '2026-12-18',
    shopNotice: SPAR2U_NOTICE,
    items: [
      {name: 'Excella <b>Oil</b> 2L', store: 'spar', price: 60.0, validUntil: '2026-12-25'},
    ],
    shopMetaMap: {spar: {validUntil: '2026-12-25'}},
    relatedLinks: [{href: '/specials/checkers/', label: 'Checkers Specials'}],
    breadcrumbs: [{href: '/', label: 'Home'}, {href: '/cheapest/cooking-oil/', label: 'Cooking Oil'}],
    unitPriceFirst: true,
    noindex: true,
  });

  assert.ok(html.includes('<meta name="robots" content="noindex,follow" />'));
  assert.ok(html.indexOf('<th>Unit price</th>') < html.indexOf('<th>Product</th>'));
  assert.ok(html.includes('R3.00 / 100ml'));
  assert.ok(html.includes('<link rel="canonical" href="https://www.grocerybuddyza.co.za/cheapest/cooking-oil/" />'));
  assert.ok(html.includes('"@type":"ItemList"'));
  assert.ok(html.includes(SPAR2U_NOTICE));
  assert.ok(html.includes('&lt;b&gt;Oil&lt;/b&gt;'));
  assert.ok(!html.includes('<Script> Test'));
  assert.ok(Buffer.byteLength(html, 'utf8') < 60 * 1024);

  const xml = buildSitemapXml([
    {loc: 'https://www.grocerybuddyza.co.za/specials/spar/', lastmod: '2026-12-18', changefreq: 'daily', priority: '0.8'},
  ]);
  assert.ok(xml.includes('<lastmod>2026-12-18</lastmod>'));
});

test('verifySeoBuild catches bad rows, size mismatches, <3 rows, un-noindexed discovery pages, and sitemap leaks', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gb-seo-verify-'));
  try {
    const staplesPath = path.join(tmpDir, 'staples.json');
    const distDir = path.join(tmpDir, 'dist');
    const specs = [
      {
        slug: 'rice-5kg',
        title: 'Rice 5kg',
        mustHaveWords: ['rice'],
        mustNotHaveWords: ['hulley', 'spice'],
        categories: ['pantry'],
        sizeGrams: 5000,
      },
    ];
    fs.writeFileSync(staplesPath, JSON.stringify(specs));
    fs.mkdirSync(path.join(distDir, 'cheapest', 'rice-5kg'), {recursive: true});
    fs.mkdirSync(path.join(distDir, 'cheapest', 'smart'), {recursive: true});

    const badRiceHtml = renderSeoPageHtml({
      siteUrl: 'https://www.grocerybuddyza.co.za',
      canonicalPath: '/cheapest/rice-5kg/',
      title: 'Cheapest Rice 5kg in SA',
      description: 'Test',
      h1: 'Cheapest Rice 5kg in South Africa',
      intro: 'Test',
      ctaHref: '/',
      ctaLabel: 'Open',
      catalogueDate: '2026-12-19',
      shopNotice: '',
      items: [
        {name: 'Spekko Rice 2.5kg', store: 'checkers', price: 40},
        {name: 'Hulley & Rice Spice 5kg', store: 'pnp', price: 50},
      ],
      shopMetaMap: {},
      relatedLinks: [],
      breadcrumbs: [],
    });
    fs.writeFileSync(path.join(distDir, 'cheapest', 'rice-5kg', 'index.html'), badRiceHtml);

    const leakedHtml = renderSeoPageHtml({
      siteUrl: 'https://www.grocerybuddyza.co.za',
      canonicalPath: '/cheapest/smart/',
      title: 'Cheapest Smart in SA',
      description: 'Test',
      h1: 'Cheapest Smart in South Africa',
      intro: 'Test',
      ctaHref: '/',
      ctaLabel: 'Open',
      catalogueDate: '2026-12-19',
      shopNotice: '',
      items: [{name: 'Smart Loaf', store: 'checkers', price: 10}],
      shopMetaMap: {},
      relatedLinks: [],
      breadcrumbs: [],
      noindex: false,
    });
    fs.writeFileSync(path.join(distDir, 'cheapest', 'smart', 'index.html'), leakedHtml);
    fs.writeFileSync(
      path.join(distDir, 'sitemap.xml'),
      buildSitemapXml([{loc: 'https://www.grocerybuddyza.co.za/cheapest/smart/'}])
    );

    const res = verifySeoBuild({distDir, staplesPath});
    assert.equal(res.ok, false);
    assert.ok(res.violations.some((v) => /2 rows/.test(v)));
    assert.ok(res.violations.some((v) => /size mismatch/i.test(v)));
    assert.ok(res.violations.some((v) => /hulley/i.test(v)));
    assert.ok(res.violations.some((v) => /noindex,follow/i.test(v)));
    assert.ok(res.violations.some((v) => /sitemap\.xml contains non-curated/i.test(v)));
  } finally {
    fs.rmSync(tmpDir, {recursive: true, force: true});
  }
});

test('seo-helpers unit pricing matches matcher.ts for count packs and ignores N Ply / Size N', () => {
  const cases = [
    {name: 'Moments 3 Ply Facial Pocket Tissues Single 10 Pack', price: 3.99, count: 10, label: 'R0.40 / item'},
    {name: 'Always Pads 8 Pack', price: 29.99, count: 8, label: 'R3.75 / item'},
    {name: 'Eggs Large 18s', price: 69.99, count: 18, label: 'R3.89 / item'},
    {name: 'Joko Tea Bags 100s', price: 39.99, count: 100, label: 'R0.40 / item'},
    {name: 'Pack of 12 Pencils', price: 24.0, count: 12, label: 'R2.00 / item'},
  ];

  for (const c of cases) {
    assert.equal(parseItemCount(c.name), c.count, c.name);
    const seoLabel = computeUnitPriceLabel(c.name, c.price);
    const seoNormalized = computeUnitPriceLabel(c.name, c.price, {normalized: true});
    const appInfo = computeUnitPrice(c.name, c.price, c.price, parseSize(c.name), null, null);
    assert.equal(seoLabel, c.label, c.name);
    assert.equal(seoNormalized, c.label, c.name);
    assert.equal(seoLabel, appInfo?.display, c.name);
  }

  assert.equal(parseItemCount('Pampers Nappies Size 3 30s'), 30);
  assert.equal(computeUnitPriceLabel('Soft Tissues 3 Ply', 12.0), '—');
  assert.equal(computeUnitPriceLabel('Nappies Size 4', 99.0), '—');
});

test('renderSeoPageHtml uses catalogueDate for Prices checked on, removes ended offers from JSON-LD, and live script hides ended rows', async () => {
  const vm = await import('node:vm');
  const {getJhbIsoDate} = await import('../../scripts/seo-helpers.mjs');

  // Verify SAST midnight boundary (UTC+2)
  assert.equal(getJhbIsoDate(new Date('2026-12-25T21:59:59Z')), '2026-12-25');
  assert.equal(getJhbIsoDate(new Date('2026-12-25T22:00:00Z')), '2026-12-26');

  const html = renderSeoPageHtml({
    siteUrl: 'https://www.grocerybuddyza.co.za',
    canonicalPath: '/cheapest/rice-2kg/',
    title: 'Cheapest Rice 2kg in SA — From R39.99 | Grocery Buddy ZA',
    description: 'Compare Rice 2kg prices. Prices checked on 2026-12-18.',
    h1: 'Cheapest Rice 2kg in South Africa',
    intro: 'Top in-date items.',
    ctaHref: '/?view=specials&q=rice+2kg',
    ctaLabel: 'Compare all Rice 2kg prices',
    catalogueDate: '2026-12-18',
    todayIso: '2026-12-26',
    shopNotice: '',
    showFromPrice: true,
    items: [
      {name: 'Checkers Rice 2kg', store: 'checkers', price: 39.99}, // shop validUntil 2026-12-25 -> ended on Dec 26
      {name: 'Shoprite Rice 2kg', store: 'shoprite', price: 42.50}, // shop validUntil 2026-12-27 -> live on Dec 26, ended on Dec 29
      {name: 'PnP Rice 2kg', store: 'pnp', price: 46.00, validUntil: '2026-12-28'}, // item overrides shop -> live on Dec 26, ended on Dec 29
    ],
    shopMetaMap: {
      checkers: {validUntil: '2026-12-25'},
      shoprite: {validUntil: '2026-12-27'},
      pnp: {validUntil: '2027-03-01'},
    },
    relatedLinks: [],
    breadcrumbs: [],
  });

  // Visible dates formatted as "18 Dec 2026" / "25 Dec 2026", not ISO or build date
  const bodyHtml = html.slice(html.indexOf('<body>'));
  assert.ok(bodyHtml.includes('Prices checked on 18 Dec 2026'));
  assert.ok(!bodyHtml.includes('Prices checked on 26 Dec 2026'));
  assert.ok(!bodyHtml.includes('Prices checked on 2026-12-18'));
  assert.ok(!bodyHtml.includes('Prices as of'));
  assert.ok(bodyHtml.includes('<td>25 Dec 2026</td>'));
  assert.ok(bodyHtml.includes('<td>27 Dec 2026</td>'));
  assert.ok(bodyHtml.includes('<td>28 Dec 2026</td>'));

  // Each row carries data-valid-until in ISO format and data-price
  assert.ok(bodyHtml.includes('data-price="39.99" data-valid-until="2026-12-25"'));
  assert.ok(bodyHtml.includes('data-price="42.50" data-valid-until="2026-12-27"'));
  assert.ok(bodyHtml.includes('data-price="46.00" data-valid-until="2026-12-28"'));

  // Structured data keeps ISO priceValidUntil and excludes ended Checkers offer at build time
  const jsonLdMatch = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  assert.ok(jsonLdMatch);
  const schema = JSON.parse(jsonLdMatch[1]);
  assert.equal(schema.numberOfItems, 2);
  assert.deepEqual(
    schema.itemListElement.map((el: {item: {name: string; offers: {priceValidUntil: string}}}) => [
      el.item.name,
      el.item.offers.priceValidUntil,
    ]),
    [
      ['Shoprite Rice 2kg', '2026-12-27'],
      ['PnP Rice 2kg', '2026-12-28'],
    ]
  );

  // Execute the actual embedded inline script against a lightweight DOM mock on Dec 24, Dec 26, and Dec 29
  const scriptMatch = html.match(/<script>([\s\S]*?)<\/script>/);
  assert.ok(scriptMatch);
  const runInlineAt = (utcIso: string) => {
    const trRows = [
      {hidden: false, style: {display: ''}, attrs: {'data-valid-until': '2026-12-25', 'data-price': '39.99'}},
      {hidden: false, style: {display: ''}, attrs: {'data-valid-until': '2026-12-27', 'data-price': '42.50'}},
      {hidden: false, style: {display: ''}, attrs: {'data-valid-until': '2026-12-28', 'data-price': '46.00'}},
    ].map((r) => ({...r, getAttribute: (k: string) => r.attrs[k as keyof typeof r.attrs] || ''}));
    const heading = {textContent: 'Top 3 cheapest in-date matches', getAttribute: () => ''};
    const table = {hidden: false};
    const empty = {hidden: true};
    const fromEl = {textContent: ' — From R39.99', hidden: false};
    const doc = {
      title: 'Cheapest Rice 2kg in SA — From R39.99 | Grocery Buddy ZA',
      querySelectorAll: (sel: string) => (sel === 'tbody tr' ? trRows : sel === '[data-from-price]' ? [fromEl] : []),
      querySelector: (sel: string) =>
        sel === '[data-match-heading]'
          ? heading
          : sel === '[data-price-table]'
            ? table
            : sel === '[data-empty-specials]'
              ? empty
              : null,
    };
    const FakeDate = class extends Date {
      constructor(...args: unknown[]) {
        if (args.length === 0) super(utcIso);
        else super(...(args as [string | number]));
      }
      static now() {
        return Date.parse(utcIso);
      }
    };
    vm.runInNewContext(scriptMatch[1], {document: doc, Date: FakeDate, Intl, parseFloat, isFinite});
    return {trRows, heading, table, empty, fromEl, title: doc.title};
  };

  // Dec 24 SAST: all 3 visible, From R39.99
  const dec24 = runInlineAt('2026-12-24T10:00:00Z');
  assert.deepEqual(dec24.trRows.map((r) => r.hidden), [false, false, false]);
  assert.equal(dec24.fromEl.textContent, ' — From R39.99');
  assert.equal(dec24.empty.hidden, true);
  assert.equal(dec24.table.hidden, false);

  // Dec 26 SAST (just after UTC 22:00 on Dec 25): Checkers row hidden, From R42.50
  const dec26 = runInlineAt('2026-12-25T22:05:00Z');
  assert.deepEqual(dec26.trRows.map((r) => r.hidden), [true, false, false]);
  assert.equal(dec26.heading.textContent, 'Top 2 cheapest in-date matches');
  assert.equal(dec26.fromEl.textContent, ' — From R42.50');
  assert.ok(dec26.title.includes('From R42.50'));
  assert.equal(dec26.empty.hidden, true);

  // Dec 29 SAST: all 3 rows ended -> table hidden, "New specials coming" shown, From R... cleared
  const dec29 = runInlineAt('2026-12-29T10:00:00Z');
  assert.deepEqual(dec29.trRows.map((r) => r.hidden), [true, true, true]);
  assert.equal(dec29.table.hidden, true);
  assert.equal(dec29.empty.hidden, false);
  assert.equal(dec29.heading.textContent, 'New specials coming');
  assert.equal(dec29.fromEl.textContent, '');
  assert.ok(!dec29.title.includes('From R'));
});

test('SEO helpers and HTML keep Makro 2027-02-07 items visible after shop 2026-12-28 end date', () => {
  const shopMeta = {makro: {validFrom: '2026-12-09', validUntil: '2026-12-28'}};
  const normalItem = {name: 'Makro Charcoal 5kg', store: 'makro', price: 59.99};
  const btsItem = {name: 'Bantex File A4', store: 'makro', price: 49.95, validUntil: '2027-02-07'};

  assert.equal(isItemInDate(normalItem, shopMeta, '2026-12-28'), true);
  assert.equal(isItemInDate(normalItem, shopMeta, '2026-12-29'), false);
  assert.equal(isItemInDate(btsItem, shopMeta, '2026-12-29'), true);
  assert.equal(isItemInDate(btsItem, shopMeta, '2027-02-07'), true);
  assert.equal(isItemInDate(btsItem, shopMeta, '2027-02-08'), false);

  const html = renderSeoPageHtml({
    siteUrl: 'https://www.grocerybuddyza.co.za',
    canonicalPath: '/specials/makro/',
    title: 'Makro Specials | Grocery Buddy ZA',
    description: 'Latest Makro specials.',
    h1: 'Makro Specials',
    intro: 'In-date Makro items.',
    ctaHref: '/?view=specials&shop=makro',
    ctaLabel: 'Browse Makro specials',
    catalogueDate: '2026-12-25',
    todayIso: '2026-12-29',
    shopNotice: '',
    items: [normalItem, btsItem],
    shopMetaMap: shopMeta,
    relatedLinks: [],
    breadcrumbs: [],
  });

  assert.ok(html.includes('data-price="59.99" data-valid-until="2026-12-28"'));
  assert.ok(html.includes('data-price="49.95" data-valid-until="2027-02-07"'));
  const jsonLdMatch = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  assert.ok(jsonLdMatch);
  const schema = JSON.parse(jsonLdMatch[1]);
  assert.equal(schema.numberOfItems, 1);
  assert.equal(schema.itemListElement[0].item.name, 'Bantex File A4');
  assert.equal(schema.itemListElement[0].item.offers.priceValidUntil, '2027-02-07');
});
