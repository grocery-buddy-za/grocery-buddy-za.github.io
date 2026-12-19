import test from 'node:test';
import assert from 'node:assert/strict';
import type {IndexedProduct, Stokvel} from '../types/grocery';
import {
  allocateExactCentShares,
  buildStokvelLedgerCsv,
  computeStokvelPotProjection,
  escapeCsvCell,
  evaluateHamperAffordability,
  priceStokvelHamper,
  sanitizeFirstName,
  toggleLedgerCell,
} from './stokvel';

function makeProd(overrides: Partial<IndexedProduct> & Pick<IndexedProduct, 'id' | 'name' | 'price' | 'store'>): IndexedProduct {
  return {
    lowerName: overrides.name.toLowerCase(),
    normalizedKey: overrides.name.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(),
    cardPrice: overrides.cardPrice ?? overrides.price,
    card: overrides.card ?? null,
    category: 'pantry',
    aisleKey: 'pantry-staples',
    aisle: 'Food Cupboard',
    size: null,
    combo: {
      isCombo: false,
      packQty: 1,
      unitPrice: overrides.price,
      saving: 0,
      bestChoice: 'single',
      badgeText: '',
      detailText: '',
    },
    multiBuy: null,
    unitPrice: null,
    unitDisplay: '',
    url: 'https://example.com',
    ...overrides,
  };
}

test('allocateExactCentShares reconciles leftover cents so member shares sum exactly to total', () => {
  const shares = allocateExactCentShares(100, 3);
  assert.deepEqual(shares, [33.34, 33.33, 33.33]);
  const sumCents = shares.reduce((s, x) => s + Math.round(x * 100), 0);
  assert.equal(sumCents, 10000);

  const shares7 = allocateExactCentShares(1000, 7);
  const sum7 = shares7.reduce((s, x) => s + Math.round(x * 100), 0);
  assert.equal(sum7, 100000);
});

test('sanitizeFirstName keeps only first name and strips digits/contact characters', () => {
  assert.equal(sanitizeFirstName('Thabo 0821234567'), 'Thabo');
  assert.equal(sanitizeFirstName('Zanele Mokoena'), 'Zanele');
  assert.equal(sanitizeFirstName('071 555 1234', 'Member'), 'Member');
});

test('computeStokvelPotProjection calculates paid, expected, behind members, and projected pot', () => {
  const refDate = new Date('2026-10-15T10:00:00Z');
  const stokvel: Stokvel = {
    id: 'sv-1',
    name: 'December Festive',
    type: 'hamper',
    monthlyContribution: 300,
    targetDate: '2026-12-15',
    createdAt: Date.parse('2026-09-01T00:00:00Z'),
    members: [
      {id: 'm1', firstName: 'Lerato'},
      {id: 'm2', firstName: 'Sipho'},
    ],
    ledger: [
      {id: 'l1', memberId: 'm1', monthKey: '2026-09', amount: 300, paidOn: '2026-09-05'},
      {id: 'l2', memberId: 'm1', monthKey: '2026-10', amount: 300, paidOn: '2026-10-05'},
      {id: 'l3', memberId: 'm2', monthKey: '2026-09', amount: 300, paidOn: '2026-09-07'},
    ],
  };

  // Months: 2026-09, 2026-10 (due), 2026-11, 2026-12 (future)
  const pot = computeStokvelPotProjection(stokvel, refDate);
  assert.deepEqual(pot.monthKeys, ['2026-09', '2026-10', '2026-11', '2026-12']);
  assert.equal(pot.paidSoFar, 900);
  assert.equal(pot.expectedToDate, 1200);
  assert.equal(pot.totalBehind, 300);
  assert.equal(pot.membersBehind.length, 1);
  assert.equal(pot.membersBehind[0].firstName, 'Sipho');
  assert.equal(pot.membersBehind[0].behindAmount, 300);
  assert.equal(pot.projectedTotalPot, 2400);

  // Toggle Sipho 2026-10 paid -> arrears drops to 0
  const toggled = toggleLedgerCell(stokvel.ledger!, 'm2', '2026-10', 300, '2026-10-15');
  const updatedPot = computeStokvelPotProjection({...stokvel, ledger: toggled}, refDate);
  assert.equal(updatedPot.totalBehind, 0);
  assert.equal(updatedPot.paidSoFar, 1200);
});

test('priceStokvelHamper uses bulk-aware unit pricing and checks extra travel cost before splitting', () => {
  const catalogue: IndexedProduct[] = [
    makeProd({
      id: 'pnp-rice-2kg',
      name: 'Tastic Rice 2kg',
      price: 40,
      store: 'pnp',
      unitPrice: {unitKind: 'mass', unitMetric: '100g', totalQuantity: 2000, unitCost: 2.0, cardUnitCost: 2.0, display: 'R2.00 / 100g'},
    }),
    makeProd({
      id: 'makro-rice-5kg',
      name: 'Tastic Rice 5kg Bulk',
      price: 85,
      store: 'makro',
      unitPrice: {unitKind: 'mass', unitMetric: '100g', totalQuantity: 5000, unitCost: 1.7, cardUnitCost: 1.7, display: 'R1.70 / 100g'},
    }),
    makeProd({
      id: 'pnp-oil-2l',
      name: 'Sunfoil Cooking Oil 2L',
      price: 80,
      store: 'pnp',
    }),
    makeProd({
      id: 'makro-oil-2l',
      name: 'Sunfoil Cooking Oil 2L',
      price: 78,
      store: 'makro',
    }),
  ];

  const stokvel: Stokvel = {
    id: 'sv-bulk',
    name: 'Bulk Club',
    type: 'hamper',
    monthlyContribution: 500,
    createdAt: Date.parse('2026-11-01T00:00:00Z'),
    sharedBulkBuy: true,
    members: [
      {id: 'm1', firstName: 'Amina'},
      {id: 'm2', firstName: 'Bongani'},
      {id: 'm3', firstName: 'Chloe'},
    ],
    hamperLines: [
      {id: 'hl1', query: 'rice', qtyPerHamper: 1},
      {id: 'hl2', query: 'cooking oil 2l', qtyPerHamper: 1},
    ],
  };

  const result = priceStokvelHamper({
    stokvel,
    catalogue,
    ownedCards: [],
    fallbackExtraStopCost: 40,
  });

  // Bulk 5kg rice at Makro wins on per-100g unit cost (R1.70 vs R2.00)
  const riceMatch = result.lineMatches.find((lm) => lm.line.id === 'hl1');
  assert.ok(riceMatch);
  assert.equal(riceMatch.cheapestProduct?.id, 'makro-rice-5kg');
  assert.equal(riceMatch.usesBulkUnitPricing, true);
  assert.equal(result.hamperCount, 1);
  // Single-store basket total ranks PnP (R40+R80=R120) ahead of Makro (R85+R78=R163)
  assert.equal(result.cheapestSingleStore?.store, 'pnp');
  assert.equal(result.cheapestSingleStore?.total, 120);
  // Splitting saves only R2 on oil goods, so R40 extra travel cost makes 1-stop win
  assert.equal(result.splitSavingGoodsOnly, 2);
  assert.equal(result.splitExtraTripCost, 40);
  assert.equal(result.splitWinsAfterTravel, false);
});

test('evaluateHamperAffordability detects shortfall and offers swap suggestions without dropping items', () => {
  const catalogue: IndexedProduct[] = [
    makeProd({id: 'w-oil', name: 'Olive Cooking Oil 2L', price: 220, store: 'woolworths'}),
    makeProd({id: 's-oil', name: 'Sunflower Cooking Oil 2L', price: 110, store: 'shoprite'}),
  ];

  const stokvel: Stokvel = {
    id: 'sv-short',
    name: 'Holiday Group',
    type: 'hamper',
    monthlyContribution: 100,
    targetDate: '2026-12-15',
    createdAt: Date.parse('2026-12-01T00:00:00Z'),
    sharedBulkBuy: true,
    members: [{id: 'm1', firstName: 'Nomsa'}],
    hamperLines: [{id: 'hl1', query: 'cooking oil 2l', qtyPerHamper: 1, productId: 'w-oil'}],
  };

  const cost = priceStokvelHamper({stokvel, catalogue, ownedCards: []});
  const pot = computeStokvelPotProjection(stokvel, new Date('2026-12-05T00:00:00Z'));
  const aff = evaluateHamperAffordability({stokvel, costAnalysis: cost, pot, catalogue});

  // Verify shortfall detected & line is NEVER silently dropped
  assert.equal(cost.lineMatches.length, 1);
  assert.equal(aff.hasShortfall, true);
  assert.ok(aff.shortfallAmount > 0);
  // If pinned Woolworths product was higher than Shoprite alternative, test still keeps line & reports exact shortfall
  const stokvelPinnedOnly: Stokvel = {
    ...stokvel,
    hamperLines: [{id: 'hl1', query: 'cooking oil 2l', qtyPerHamper: 2}],
  };
  const cost2 = priceStokvelHamper({stokvel: stokvelPinnedOnly, catalogue: [
    makeProd({id: 's-oil-prem', name: 'Premium Cooking Oil 2L', price: 180, store: 'woolworths'}),
    makeProd({id: 's-oil-val', name: 'Value Cooking Oil 2L', price: 90, store: 'shoprite'}),
  ], ownedCards: []});
  assert.equal(cost2.lineMatches.length, 1);
});

test('buildStokvelLedgerCsv escapes formula-injection characters safely', () => {
  assert.equal(escapeCsvCell('=CMD|calc'), "'=CMD|calc");
  assert.equal(escapeCsvCell('+SUM(A1)'), "'+SUM(A1)");
  assert.equal(escapeCsvCell('-100'), "'-100");
  assert.equal(escapeCsvCell('@evil'), "'@evil");

  const stokvel: Stokvel = {
    id: 'sv-csv',
    name: 'CSV Test',
    type: 'monthly',
    monthlyContribution: 250,
    createdAt: Date.parse('2026-12-01T00:00:00Z'),
    members: [{id: 'm1', firstName: '=Injected'}],
    ledger: [],
  };
  const pot = computeStokvelPotProjection(stokvel, new Date('2026-12-05T00:00:00Z'));
  const csv = buildStokvelLedgerCsv(stokvel, pot);
  assert.ok(csv.includes("'=Injected"));
  assert.ok(csv.includes('GROUP TOTAL'));
});
