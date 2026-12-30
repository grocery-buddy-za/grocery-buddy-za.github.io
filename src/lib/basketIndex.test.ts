import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {describe, it} from 'node:test';
import {
  appendSnapshotIdempotent,
  areTrendsReady,
  BASKET_INDEX_SHOPS,
  buildBasketIndexCsv,
  buildBasketIndexShareText,
  computeTierSnapshot,
  computeWeeksSpan,
  doesPackSizeMatchSpec,
  isBasketIndexPath,
  parseBasketPackSize,
  type BasketIndexDefinition,
  type BasketIndexMapping,
  type BasketIndexSnapshot,
  type CatalogueLookupItem,
} from './basketIndex';
import type {ShopKey} from '../types/grocery';

const SHOP_LABELS: Record<ShopKey, string> = {
  checkers: 'Checkers',
  pnp: 'Pick n Pay',
  shoprite: 'Shoprite',
  spar: 'SPAR',
  woolworths: 'Woolworths',
  makro: 'Makro',
  dischem: 'Dis-Chem',
  clicks: 'Clicks',
  takealot: 'Takealot',
};

const SAMPLE_DEF: BasketIndexDefinition = {
  version: 1,
  description: 'Test basket',
  items: [
    {
      id: 'milk-2l',
      label: 'Full-cream milk',
      packSize: 2,
      unit: 'l',
      specText: '2L',
      category: 'dairy',
      keywords: ['milk'],
    },
    {
      id: 'bread-700g',
      label: 'White bread, sliced',
      packSize: 700,
      unit: 'g',
      specText: '700g',
      category: 'bakery',
      keywords: ['bread'],
    },
  ],
};

function makeEmptyMapping(): BasketIndexMapping {
  const tier: Record<string, Partial<Record<ShopKey, string | null>>> = {};
  for (const item of SAMPLE_DEF.items) {
    tier[item.id] = {};
    for (const shop of BASKET_INDEX_SHOPS) tier[item.id][shop] = null;
  }
  return {
    version: 1,
    updatedAt: '2026-12-19',
    tiers: {branded: structuredClone(tier), storeBrand: structuredClone(tier)},
  };
}

describe('Basket Index pack size parsing & strict spec validation', () => {
  it('parses metric weights, volumes, counts, and detects multipacks', () => {
    assert.deepEqual(parseBasketPackSize('Clover Full Cream Milk 2L'), {
      value: 2,
      unit: 'l',
      raw: '2l',
    });
    assert.deepEqual(parseBasketPackSize('Albany White Bread 700g'), {
      value: 700,
      unit: 'g',
      raw: '700g',
    });
    assert.deepEqual(parseBasketPackSize('Twinpack Toilet Paper 9 Rolls'), {
      value: 9,
      unit: 'pack',
      raw: '9 rolls',
    });
    assert.deepEqual(parseBasketPackSize('Milk UHT 6 x 1L'), {
      value: 6,
      unit: 'pack',
      raw: '6 x 1l',
    });
  });

  it('rejects wrong pack sizes and multipacks against single-unit spec', () => {
    assert.equal(doesPackSizeMatchSpec('Milk 2L', SAMPLE_DEF.items[0]).ok, true);
    assert.equal(doesPackSizeMatchSpec('Milk 1L', SAMPLE_DEF.items[0]).ok, false);
    assert.equal(doesPackSizeMatchSpec('Milk 6 x 1L', SAMPLE_DEF.items[0]).ok, false);
    assert.equal(doesPackSizeMatchSpec('Mystery Milk', SAMPLE_DEF.items[0]).ok, false);
  });

  it('allows 400g vs 410g tolerance specifically for tinned tomatoes', () => {
    const spec = {id: 'tinned-tomatoes-400g', packSize: 400, unit: 'g' as const};
    assert.equal(doesPackSizeMatchSpec('Chopped Tomatoes 410g', spec).ok, true);
    assert.equal(doesPackSizeMatchSpec('Chopped Tomatoes 400g', spec).ok, true);
    assert.equal(doesPackSizeMatchSpec('Chopped Tomatoes 200g', spec).ok, false);
  });
});

describe('Basket Index totals, 100% coverage rule & mapping failure checks', () => {
  it('computes totals only at 100% coverage and marks partial shops incomplete', () => {
    const mapping = makeEmptyMapping();
    mapping.tiers.branded['milk-2l'].checkers = 'ean:6001234567890';
    mapping.tiers.branded['bread-700g'].checkers = 'key:checkers:albany white bread 700g';
    mapping.tiers.branded['milk-2l'].pnp = 'ean:6001234567890';
    // pnp bread intentionally null (1 of 2 covered)
    mapping.tiers.branded['milk-2l'].shoprite = 'ean:6001234567890';
    mapping.tiers.branded['bread-700g'].shoprite = 'key:shoprite:sasko white bread 700g';

    const catalogueByShop: Partial<Record<ShopKey, CatalogueLookupItem[]>> = {
      checkers: [
        {store: 'checkers', name: 'Clover Full Cream Milk 2L', price: 39.99, cardPrice: 36.99, barcode: '6001234567890'},
        {store: 'checkers', name: 'Albany White Bread 700g', price: 18.99},
      ],
      pnp: [
        {store: 'pnp', name: 'Clover Full Cream Milk 2L', price: 34.0, barcode: '6001234567890'},
      ],
      shoprite: [
        {store: 'shoprite', name: 'Clover Full Cream Milk 2L', price: 37.99, barcode: '6001234567890'},
        {store: 'shoprite', name: 'Sasko White Bread 700g', price: 16.99},
      ],
    };

    const {snapshot, errors} = computeTierSnapshot({
      tier: 'branded',
      definition: SAMPLE_DEF,
      mapping,
      catalogueByShop,
      shopLabels: SHOP_LABELS,
      currentDate: '2026-12-19',
    });

    assert.equal(errors.length, 0);
    // Checkers uses lower of shelf (39.99) and card (36.99) + 18.99 = 55.98
    assert.equal(snapshot.shops.checkers.complete, true);
    assert.equal(snapshot.shops.checkers.basketTotal, 55.98);
    // Shoprite = 37.99 + 16.99 = 54.98
    assert.equal(snapshot.shops.shoprite.complete, true);
    assert.equal(snapshot.shops.shoprite.basketTotal, 54.98);
    // PnP incomplete (1 of 2) -> total MUST be null
    assert.equal(snapshot.shops.pnp.complete, false);
    assert.equal(snapshot.shops.pnp.basketTotal, null);
    assert.equal(snapshot.shops.pnp.statusText, 'incomplete (1 of 2)');

    assert.equal(snapshot.cheapestCompleteShop?.store, 'shoprite');
    assert.equal(snapshot.dearestCompleteShop?.store, 'checkers');
    assert.equal(snapshot.gapRand, 1.0);
  });

  it('reports validation errors when a mapped item is missing or its pack size changed', () => {
    const mapping = makeEmptyMapping();
    mapping.tiers.branded['milk-2l'].checkers = 'ean:6009999999999'; // missing
    mapping.tiers.branded['bread-700g'].checkers = 'key:checkers:albany white bread 600g'; // wrong size

    const {snapshot, errors} = computeTierSnapshot({
      tier: 'branded',
      definition: SAMPLE_DEF,
      mapping,
      catalogueByShop: {
        checkers: [
          {store: 'checkers', name: 'Albany White Bread 600g', price: 15.99},
        ],
      },
      shopLabels: SHOP_LABELS,
      currentDate: '2026-12-19',
    });

    assert.equal(errors.length, 2);
    assert.match(errors[0].reason, /not found/i);
    assert.match(errors[1].reason, /Pack size changed/i);
    assert.equal(snapshot.shops.checkers.complete, false);
    assert.equal(snapshot.shops.checkers.basketTotal, null);
  });
});

describe('Basket Index history, trend gating, CSV & share text', () => {
  function makeDummySnap(date: string): BasketIndexSnapshot {
    const {snapshot} = computeTierSnapshot({
      tier: 'branded',
      definition: SAMPLE_DEF,
      mapping: makeEmptyMapping(),
      catalogueByShop: {},
      shopLabels: SHOP_LABELS,
      currentDate: date,
    });
    return {
      date,
      totalItems: SAMPLE_DEF.items.length,
      tiers: {branded: snapshot, storeBrand: snapshot},
    };
  }

  it('appends snapshots idempotently per catalogue date in ascending order', () => {
    const s1 = makeDummySnap('2026-12-05');
    const s2 = makeDummySnap('2026-12-19');
    const s1Updated = makeDummySnap('2026-12-05');
    let list = appendSnapshotIdempotent([], s2);
    list = appendSnapshotIdempotent(list, s1);
    list = appendSnapshotIdempotent(list, s1Updated);
    assert.deepEqual(list.map((s) => s.date), ['2026-12-05', '2026-12-19']);
  });

  it('gates trends strictly until >= 4 real snapshots spanning >= 21 days', () => {
    assert.equal(areTrendsReady([{date: '2026-12-01'}]), false);
    assert.equal(areTrendsReady([{date: '2026-12-01'}, {date: '2026-12-08'}, {date: '2026-12-15'}]), false);
    // 4 dates crammed inside 4 days must NOT unlock trends
    assert.equal(
      areTrendsReady([
        {date: '2026-12-01'},
        {date: '2026-12-02'},
        {date: '2026-12-03'},
        {date: '2026-12-04'},
      ]),
      false
    );
    // 4 weekly points spanning 21 days unlocks trends
    const weekly = [
      {date: '2026-11-28'},
      {date: '2026-12-05'},
      {date: '2026-12-12'},
      {date: '2026-12-19'},
    ];
    assert.equal(areTrendsReady(weekly), true);
    assert.equal(computeWeeksSpan(weekly), 4);
  });

  it('builds escaped CSV with blank cells for missing items and incomplete totals', () => {
    const mapping = makeEmptyMapping();
    mapping.tiers.branded['milk-2l'].checkers = 'ean:6001234567890';
    const {snapshot} = computeTierSnapshot({
      tier: 'branded',
      definition: SAMPLE_DEF,
      mapping,
      catalogueByShop: {
        checkers: [{store: 'checkers', name: 'Clover Full Cream Milk 2L', price: 39.99, barcode: '6001234567890'}],
      },
      shopLabels: SHOP_LABELS,
      currentDate: '2026-12-19',
    });
    const fullSnap: BasketIndexSnapshot = {
      date: '2026-12-19',
      totalItems: 2,
      tiers: {branded: snapshot, storeBrand: snapshot},
    };
    const csv = buildBasketIndexCsv(fullSnap, 'branded');
    const lines = csv.split('\n');
    assert.match(lines[0], /^date,tier,item_id,item_label,spec,checkers_price_zar,/);
    // "White bread, sliced" must be RFC-4180 quoted
    assert.match(lines[2], /"White bread, sliced"/);
    // Total row leaves incomplete Checkers blank
    assert.match(lines[3], /,TOTAL,Basket Total \(100% coverage only\),2 items,,,,,,,,$/);
    // Coverage row shows 1/2 for Checkers
    assert.match(lines[4], /,COVERAGE,Items Covered,2 items,1\/2,/);
  });

  it('formats share text honestly for complete and incomplete snapshots', () => {
    const mapping = makeEmptyMapping();
    const {snapshot: emptyTier} = computeTierSnapshot({
      tier: 'branded',
      definition: SAMPLE_DEF,
      mapping,
      catalogueByShop: {},
      shopLabels: SHOP_LABELS,
      currentDate: '2026-12-19',
    });
    const emptySnap: BasketIndexSnapshot = {
      date: '2026-12-19',
      totalItems: 2,
      tiers: {branded: emptyTier, storeBrand: emptyTier},
    };
    assert.match(buildBasketIndexShareText(emptySnap, 'branded'), /100%-verified coverage/);

    mapping.tiers.branded['milk-2l'].checkers = 'ean:6001000000001';
    mapping.tiers.branded['bread-700g'].checkers = 'ean:6001000000002';
    mapping.tiers.branded['milk-2l'].shoprite = 'ean:6001000000001';
    mapping.tiers.branded['bread-700g'].shoprite = 'ean:6001000000002';
    const {snapshot: readyTier} = computeTierSnapshot({
      tier: 'branded',
      definition: SAMPLE_DEF,
      mapping,
      catalogueByShop: {
        checkers: [
          {store: 'checkers', name: 'Milk 2L', price: 40, barcode: '6001000000001'},
          {store: 'checkers', name: 'Bread 700g', price: 20, barcode: '6001000000002'},
        ],
        shoprite: [
          {store: 'shoprite', name: 'Milk 2L', price: 35, barcode: '6001000000001'},
          {store: 'shoprite', name: 'Bread 700g', price: 18, barcode: '6001000000002'},
        ],
      },
      shopLabels: SHOP_LABELS,
      currentDate: '2026-12-19',
    });
    const readySnap: BasketIndexSnapshot = {
      date: '2026-12-19',
      totalItems: 2,
      tiers: {branded: readyTier, storeBrand: readyTier},
    };
    const text = buildBasketIndexShareText(readySnap, 'branded');
    assert.match(text, /Cheapest branded basket this week: Shoprite R53\.00 vs Checkers R60\.00/);
    assert.match(text, /not an official inflation measure/i);
  });

  it('matches /index and /index/ routes without matching /index.html', () => {
    assert.equal(isBasketIndexPath('/index'), true);
    assert.equal(isBasketIndexPath('/index/'), true);
    assert.equal(isBasketIndexPath('/INDEX/'), true);
    assert.equal(isBasketIndexPath('/index.html'), false);
    assert.equal(isBasketIndexPath('/'), false);
    assert.equal(isBasketIndexPath('/specials'), false);
  });

  it('loads the real 30-staple definition with unique IDs and fixed specs', () => {
    const defPath = path.join(process.cwd(), 'src', 'data', 'basketIndexDefinition.json');
    const def = JSON.parse(fs.readFileSync(defPath, 'utf8')) as BasketIndexDefinition;
    assert.ok(def.items.length >= 25 && def.items.length <= 35);
    const ids = new Set(def.items.map((i) => i.id));
    assert.equal(ids.size, def.items.length);
  });
});
