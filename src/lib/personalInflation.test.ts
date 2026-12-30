import {describe, it} from 'node:test';
import assert from 'node:assert/strict';
import {
  buildStoredReceiptSlip,
  computePersonalInflation,
  hasLinePriceMismatch,
  matchReceiptLinesToCatalogue,
  MIN_REPEAT_PRODUCTS_FOR_INFLATION,
  normalizeParsedReceipt,
} from './personalInflation';
import {indexCatalogue} from './matcher';
import type {RawCataloguePayload, StoredReceiptSlip} from '../types/grocery';

function makeSlip(
  id: string,
  date: string,
  lines: Array<{name: string; qty: number; price: number; productId?: string}>
): StoredReceiptSlip {
  const mapped = lines.map((l, idx) => ({
    id: `${id}-${idx}`,
    name: l.name,
    normalisedName: l.name.toLowerCase(),
    qty: l.qty,
    unitPrice: l.price,
    lineTotal: Number((l.qty * l.price).toFixed(2)),
    ...(l.productId ? {productId: l.productId} : {}),
  }));
  const total = Number(mapped.reduce((s, l) => s + l.lineTotal, 0).toFixed(2));
  return {
    id,
    store: 'Checkers',
    date,
    monthKey: date.slice(0, 7),
    lines: mapped,
    total,
    createdAt: Date.parse(`${date}T12:00:00Z`),
  };
}

describe('personalInflation', () => {
  it('detects qty * unitPrice mismatch confidence flags and sanitizes parsed slips without image/branch leakage', () => {
    assert.equal(hasLinePriceMismatch(2, 19.99, 39.98), false);
    assert.equal(hasLinePriceMismatch(2, 19.99, 45.0), true);

    const parsed = normalizeParsedReceipt({
      store: 'Checkers',
      branch: 'Sandton City Private Branch 12',
      date: '2026-11-14',
      lines: [
        {name: 'Clover Milk 2L', qty: 2, unitPrice: 35.0, lineTotal: 70.0},
        {name: 'Albany Bread', qty: 2, unitPrice: 18.0, lineTotal: 42.0},
      ],
      total: 112.0,
    });

    assert.ok(parsed);
    assert.equal(parsed.lines[0].confidenceFlag, false);
    assert.equal(parsed.lines[1].confidenceFlag, true);

    const stored = buildStoredReceiptSlip(parsed, 1700000000000, 'slip-1');
    assert.equal('branch' in stored, false, 'Stored slip omits location-identifying branch PII');
    assert.equal(stored.monthKey, '2026-11');
    assert.equal(stored.total, 112);
  });

  it('requires at least 8 repeat products across >= 2 months before reporting an inflation rate', () => {
    const baseItems = [
      {name: 'Milk 2L', qty: 2, price: 30},
      {name: 'Bread 700g', qty: 2, price: 18},
      {name: 'Eggs 18s', qty: 1, price: 60},
      {name: 'Rice 2kg', qty: 1, price: 40},
      {name: 'Maize Meal 5kg', qty: 1, price: 65},
      {name: 'Sugar 2.5kg', qty: 1, price: 50},
      {name: 'Oil 2L', qty: 1, price: 75},
    ];

    const oct = makeSlip('s-oct', '2026-10-05', baseItems);
    const novUnder = makeSlip(
      's-nov',
      '2026-11-05',
      baseItems.map((i) => ({...i, price: Number((i.price * 1.1).toFixed(2))}))
    );

    const underResult = computePersonalInflation([oct, novUnder]);
    assert.equal(underResult.status, 'insufficient_data');
    assert.equal(underResult.repeatProductCount, 7);
    assert.equal(underResult.minimumRequired, MIN_REPEAT_PRODUCTS_FOR_INFLATION);
    assert.equal(underResult.weightedInflationPct, null);

    // Adding an 8th repeat product unlocks exact quantity-weighted inflation
    const oct8 = makeSlip('s-oct8', '2026-10-05', [
      ...baseItems,
      {name: 'Coffee 200g', qty: 1, price: 45},
    ]);
    const nov8 = makeSlip(
      's-nov8',
      '2026-11-05',
      [...baseItems, {name: 'Coffee 200g', qty: 1, price: 45}].map((i) => ({
        ...i,
        price: Number((i.price * 1.1).toFixed(2)),
      }))
    );

    const readyResult = computePersonalInflation([oct8, nov8]);
    assert.equal(readyResult.status, 'ready');
    assert.equal(readyResult.repeatProductCount, 8);
    assert.equal(readyResult.monthCount, 2);
    assert.equal(readyResult.weightedInflationPct, 10);
  });

  it('weights inflation by purchased quantity rather than unweighted item averages', () => {
    const first = makeSlip('f1', '2026-09-02', [
      {name: 'Milk 2L', qty: 10, price: 10}, // weight = 100, +20% -> 12
      {name: 'Rice 2kg', qty: 1, price: 10},
      {name: 'Eggs 18s', qty: 1, price: 10},
      {name: 'Bread 700g', qty: 1, price: 10},
      {name: 'Maize Meal 5kg', qty: 1, price: 10},
      {name: 'Sugar 2.5kg', qty: 1, price: 10},
      {name: 'Cooking Oil 2L', qty: 1, price: 10},
      {name: 'Tea Bags 100s', qty: 1, price: 10},
    ]);
    const second = makeSlip('f2', '2026-11-02', [
      {name: 'Milk 2L', qty: 10, price: 12}, // R120 vs R100
      {name: 'Rice 2kg', qty: 1, price: 10},
      {name: 'Eggs 18s', qty: 1, price: 10},
      {name: 'Bread 700g', qty: 1, price: 10},
      {name: 'Maize Meal 5kg', qty: 1, price: 10},
      {name: 'Sugar 2.5kg', qty: 1, price: 10},
      {name: 'Cooking Oil 2L', qty: 1, price: 10},
      {name: 'Tea Bags 100s', qty: 1, price: 10},
    ]);

    const res = computePersonalInflation([first, second]);
    assert.equal(res.status, 'ready');
    // Total baseline at latest qty = 170, latest spend = 190 -> +20 / 170 = 11.76%
    assert.equal(res.weightedInflationPct, 11.76);
  });

  it('matches slip lines to catalogue products when confident and keeps unmatched lines as free text', () => {
    const payload: RawCataloguePayload = {
      updated: '2026-12-16',
      shops: {
        checkers: {
          validFrom: '2026-12-10',
          validUntil: '2026-12-28',
          items: [{name: 'Clover Full Cream Milk 2L', price: 36.99}],
        },
        pnp: {validFrom: '2026-12-10', validUntil: '2026-12-28', items: []},
        shoprite: {validFrom: '2026-12-10', validUntil: '2026-12-28', items: []},
        spar: {validFrom: '2026-12-10', validUntil: '2026-12-28', items: []},
        woolworths: {validFrom: '2026-12-10', validUntil: '2026-12-28', items: []},
        makro: {validFrom: '2026-12-10', validUntil: '2026-12-28', items: []},
        dischem: {validFrom: '2026-12-10', validUntil: '2026-12-28', items: []},
        clicks: {validFrom: '2026-12-10', validUntil: '2026-12-28', items: []},
        takealot: {validFrom: '2026-12-10', validUntil: '2026-12-28', items: []},
      },
    };
    const {products: catalogue} = indexCatalogue(payload, 'seed');
    const parsed = normalizeParsedReceipt({
      store: 'Checkers',
      date: '2026-12-16',
      lines: [
        {name: 'Clover Full Cream Milk 2L', qty: 1, unitPrice: 36.99, lineTotal: 36.99},
        {name: 'Artisan Village Bakery Special X99', qty: 1, unitPrice: 25.0, lineTotal: 25.0},
      ],
      total: 61.99,
    })!;

    const matched = matchReceiptLinesToCatalogue(parsed.lines, catalogue);
    assert.ok(matched[0].productId);
    assert.equal(matched[1].productId, undefined);
  });
});
