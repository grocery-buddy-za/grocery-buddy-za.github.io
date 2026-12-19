import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildSitemapXml,
  computeUnitPriceLabel,
  getStoreNoticeForPage,
  isItemInDate,
  meetsMinResults,
  pickCheapestMatches,
  renderSeoPageHtml,
  SPAR2U_NOTICE,
  toSeoSlug,
} from '../../scripts/seo-helpers.mjs';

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

test('SPAR2U notice appears for SPAR page and mixed pages containing SPAR items', () => {
  assert.equal(getStoreNoticeForPage({shopKey: 'spar', items: []}), SPAR2U_NOTICE);
  assert.equal(getStoreNoticeForPage({shopKey: 'checkers', items: []}), '');
  assert.equal(getStoreNoticeForPage({items: [{store: 'checkers'}, {store: 'spar'}]}), SPAR2U_NOTICE);
  assert.equal(getStoreNoticeForPage({items: [{store: 'checkers'}, {store: 'pnp'}]}), '');
});

test('computeUnitPriceLabel derives honest unit prices and never invents missing sizes', () => {
  assert.equal(computeUnitPriceLabel('Full Cream Milk 2L', 34.0), 'R17.00 / L');
  assert.equal(computeUnitPriceLabel('White Sugar 2.5kg', 50.0), 'R20.00 / kg');
  assert.equal(computeUnitPriceLabel('Mystery Item', 10.0), '—');
});

test('renderSeoPageHtml escapes untrusted strings, includes canonical, JSON-LD ItemList, and stays under 60KB', () => {
  const html = renderSeoPageHtml({
    siteUrl: 'https://www.grocerybuddyza.co.za',
    canonicalPath: '/specials/spar/',
    title: 'SPAR Specials | Grocery Buddy ZA',
    description: 'Compare SPAR prices in SA.',
    h1: 'SPAR Specials & <Script> Test',
    intro: 'Top in-date items.',
    ctaHref: '/?view=specials&shop=spar',
    ctaLabel: 'Browse SPAR specials',
    catalogueDate: '2026-12-18',
    shopNotice: SPAR2U_NOTICE,
    items: [
      {name: 'Milk <b>2L</b>', store: 'spar', price: 32.99, validUntil: '2026-12-25'},
    ],
    shopMetaMap: {spar: {validUntil: '2026-12-25'}},
    relatedLinks: [{href: '/specials/checkers/', label: 'Checkers Specials'}],
    breadcrumbs: [{href: '/', label: 'Home'}, {href: '/specials/spar/', label: 'SPAR'}],
  });

  assert.ok(html.includes('<link rel="canonical" href="https://www.grocerybuddyza.co.za/specials/spar/" />'));
  assert.ok(html.includes('"@type":"ItemList"'));
  assert.ok(html.includes(SPAR2U_NOTICE));
  assert.ok(html.includes('Prices as of 2026-12-18'));
  assert.ok(html.includes('&lt;b&gt;2L&lt;/b&gt;'));
  assert.ok(!html.includes('<Script> Test'));
  assert.ok(Buffer.byteLength(html, 'utf8') < 60 * 1024);

  const xml = buildSitemapXml([
    {loc: 'https://www.grocerybuddyza.co.za/specials/spar/', lastmod: '2026-12-18', changefreq: 'daily', priority: '0.8'},
  ]);
  assert.ok(xml.includes('<lastmod>2026-12-18</lastmod>'));
});
