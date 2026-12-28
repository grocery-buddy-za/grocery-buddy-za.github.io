import assert from 'node:assert/strict';
import test from 'node:test';
import {DEFAULT_DELIVERY_RULES} from './deliveryRules';
import {formatZar} from './format';
import {
  computeResultsComparison,
  type ResultsComparisonPlan,
} from './resultsComparison';
import type {IndexedProduct, ListNeed, ShopKey} from '../types/grocery';

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function makeProduct(
  overrides: Partial<IndexedProduct> &
    Pick<IndexedProduct, 'id' | 'name' | 'price' | 'store'>
): IndexedProduct {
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

function buildSixItemBasket() {
  // Basket: bread, milk, eggs, sugar, rice, cooking oil
  // Hand-calculated goods totals (no loyalty cards):
  //   Checkers: 18 + 34 + 54 + 58 + 75 + 62 = R301.00
  //   Shoprite: 17 + 36 + 50 + 62 + 60 + 50 = R275.00 (best single)
  //   Pick n Pay: 20 + 28 + 56 + 60 + 72 + 45 = R281.00
  //
  // Best 2-store split (Shoprite + Pick n Pay):
  //   bread:       Shoprite R17
  //   milk:        Pick n Pay R28 (saves R8 vs Shoprite)
  //   eggs:        Shoprite R50
  //   sugar:       Pick n Pay R60 (saves R2 vs Shoprite)
  //   rice:        Shoprite R60
  //   cooking oil: Pick n Pay R45 (saves R5 vs Shoprite)
  //   Split goods total = (17 + 50 + 60) + (28 + 60 + 45) = 127 + 133 = R260.00
  //   Raw goods saving vs Shoprite (R275.00) = R15.00
  const products: IndexedProduct[] = [
    makeProduct({id: 'chk-bread', store: 'checkers', name: 'White Bread 700g', price: 18}),
    makeProduct({id: 'shp-bread', store: 'shoprite', name: 'White Bread 700g', price: 17}),
    makeProduct({id: 'pnp-bread', store: 'pnp', name: 'White Bread 700g', price: 20}),

    makeProduct({id: 'chk-milk', store: 'checkers', name: 'Full Cream Milk 2L', price: 34}),
    makeProduct({id: 'shp-milk', store: 'shoprite', name: 'Full Cream Milk 2L', price: 36}),
    makeProduct({id: 'pnp-milk', store: 'pnp', name: 'Full Cream Milk 2L', price: 28}),

    makeProduct({id: 'chk-eggs', store: 'checkers', name: 'Large Eggs 18 pack', price: 54}),
    makeProduct({id: 'shp-eggs', store: 'shoprite', name: 'Large Eggs 18 pack', price: 50}),
    makeProduct({id: 'pnp-eggs', store: 'pnp', name: 'Large Eggs 18 pack', price: 56}),

    makeProduct({id: 'chk-sugar', store: 'checkers', name: 'White Sugar 2.5kg', price: 58}),
    makeProduct({id: 'shp-sugar', store: 'shoprite', name: 'White Sugar 2.5kg', price: 62}),
    makeProduct({id: 'pnp-sugar', store: 'pnp', name: 'White Sugar 2.5kg', price: 60}),

    makeProduct({id: 'chk-rice', store: 'checkers', name: 'Parboiled Rice 2kg', price: 75}),
    makeProduct({id: 'shp-rice', store: 'shoprite', name: 'Parboiled Rice 2kg', price: 60}),
    makeProduct({id: 'pnp-rice', store: 'pnp', name: 'Parboiled Rice 2kg', price: 72}),

    makeProduct({id: 'chk-oil', store: 'checkers', name: 'Cooking Oil 2L', price: 62}),
    makeProduct({id: 'shp-oil', store: 'shoprite', name: 'Cooking Oil 2L', price: 50}),
    makeProduct({id: 'pnp-oil', store: 'pnp', name: 'Cooking Oil 2L', price: 45}),
  ];

  const byId = new Map<string, IndexedProduct>(products.map((p) => [p.id, p]));

  const needs: ListNeed[] = [
    {id: 'n-bread', need: 'bread', raw: 'bread', qty: 1, picks: {checkers: 'chk-bread', shoprite: 'shp-bread', pnp: 'pnp-bread'}},
    {id: 'n-milk', need: 'milk', raw: 'milk', qty: 1, picks: {checkers: 'chk-milk', shoprite: 'shp-milk', pnp: 'pnp-milk'}},
    {id: 'n-eggs', need: 'eggs', raw: 'eggs', qty: 1, picks: {checkers: 'chk-eggs', shoprite: 'shp-eggs', pnp: 'pnp-eggs'}},
    {id: 'n-sugar', need: 'sugar', raw: 'sugar', qty: 1, picks: {checkers: 'chk-sugar', shoprite: 'shp-sugar', pnp: 'pnp-sugar'}},
    {id: 'n-rice', need: 'rice', raw: 'rice', qty: 1, picks: {checkers: 'chk-rice', shoprite: 'shp-rice', pnp: 'pnp-rice'}},
    {id: 'n-oil', need: 'cooking oil', raw: 'cooking oil', qty: 1, picks: {checkers: 'chk-oil', shoprite: 'shp-oil', pnp: 'pnp-oil'}},
  ];

  return {products, byId, needs};
}

function assertPlanInvariants(plan: ResultsComparisonPlan) {
  for (const row of plan.storeRows) {
    const itemsSum = round2(row.items.reduce((s, l) => s + l.lineTotal, 0));
    assert.equal(row.goodsTotal, itemsSum, `${row.store} goodsTotal must equal sum of lines`);
    assert.equal(
      row.total,
      round2(row.goodsTotal + row.travelCost),
      `${row.store} total must equal goodsTotal + travelCost`
    );
    assert.equal(row.matchedCount, row.items.length);
  }

  if (plan.bestSingle) {
    assert.equal(plan.storeRows[0].store, plan.bestSingle.store);
    assert.equal(plan.bestSingle.diffVsBestSingle, 0);
  }

  if (plan.bestSingle && plan.bestSplit) {
    const s = plan.bestSplit;
    const allLinesSum = round2(s.allItems.reduce((sum, l) => sum + l.lineTotal, 0));
    assert.equal(s.goodsTotal, allLinesSum, 'split goodsTotal must equal sum of split lines');
    const [stA, stB] = s.stores;
    assert.equal(
      s.goodsTotal,
      round2((s.subtotalsByStore[stA] ?? 0) + (s.subtotalsByStore[stB] ?? 0)),
      'split goodsTotal must equal sum of store subtotals'
    );
    assert.equal(s.total, round2(s.goodsTotal + s.travelCost));
    assert.equal(s.rawGoodsSaving, round2(plan.bestSingle.goodsTotal - s.goodsTotal));
    assert.equal(s.extraTravelCost, round2(s.travelCost - plan.bestSingle.travelCost));
    assert.equal(s.netSaving, round2(plan.bestSingle.total - s.total));
    assert.equal(
      s.netSaving,
      round2(s.rawGoodsSaving - s.extraTravelCost),
      'netSaving must equal rawGoodsSaving - extraTravelCost'
    );
  }

  const recLinesSum = round2(plan.recommendedLines.reduce((s, l) => s + l.lineTotal, 0));
  assert.equal(plan.recommendedGoodsTotal, recLinesSum);
  assert.equal(
    plan.recommendedTotal,
    round2(plan.recommendedGoodsTotal + plan.recommendedTravelCost)
  );

  if (plan.recommendedStrategy === 'single' && plan.bestSingle) {
    assert.equal(plan.recommendedTotal, plan.bestSingle.total);
    assert.equal(plan.verdictHeadline, 'One store is best');
    assert.equal(plan.recommendedItemsFound, plan.bestSingle.matchedCount);
  } else if (plan.recommendedStrategy === 'split' && plan.bestSplit) {
    assert.equal(plan.recommendedTotal, plan.bestSplit.total);
    assert.equal(plan.recommendedItemsFound, plan.bestSplit.matchedCount);
    assert.ok(plan.bestSplit.recommended);
  }
}

test('6-item basket (bread, milk, eggs, sugar, rice, cooking oil): unknown distance never shows R0.00 fuel and updates when extra-stop cost changes', () => {
  const {products, byId, needs} = buildSixItemBasket();

  // At R40 extra-stop cost: raw goods saving R15 < R40 -> One store is best!
  const planAt40 = computeResultsComparison({
    needs,
    byId,
    catalogue: products,
    ownedCards: [],
    mode: 'in_person',
    costPerExtraStore: 40,
  });
  assertPlanInvariants(planAt40);

  assert.equal(planAt40.travelBasis, 'extra_stop');
  assert.equal(planAt40.hasKnownDistances, false);
  assert.equal(planAt40.bestSingle?.store, 'shoprite');
  assert.equal(planAt40.bestSingle?.goodsTotal, 275);
  assert.equal(planAt40.bestSingle?.travelCost, 0);
  assert.equal(planAt40.bestSingle?.travelIncluded, false);
  assert.equal(planAt40.bestSingle?.total, 275);
  assert.equal(planAt40.bestSingle?.matchedCount, 6);
  assert.match(planAt40.bestSingle?.travelLabel ?? '', /travel isn't included/i);
  assert.doesNotMatch(planAt40.bestSingle?.travelLabel ?? '', /R0\.00 fuel/i);

  for (const row of planAt40.storeRows) {
    assert.doesNotMatch(row.travelLabel, /R0\.00 fuel/i);
    assert.match(row.travelLabel, /travel isn't included/i);
  }

  assert.deepEqual(planAt40.bestSplit?.stores, ['shoprite', 'pnp']);
  assert.equal(planAt40.bestSplit?.goodsTotal, 260);
  assert.equal(planAt40.bestSplit?.travelCost, 40);
  assert.equal(planAt40.bestSplit?.total, 300);
  assert.equal(planAt40.bestSplit?.rawGoodsSaving, 15);
  assert.equal(planAt40.bestSplit?.extraTravelCost, 40);
  assert.equal(planAt40.bestSplit?.netSaving, -25);
  assert.equal(planAt40.bestSplit?.recommended, false);
  assert.equal(planAt40.recommendedStrategy, 'single');
  assert.equal(planAt40.recommendedTotal, 275);
  assert.equal(planAt40.verdictHeadline, 'One store is best');
  assert.equal(planAt40.savingVsDearest, 26); // Checkers R301 - Shoprite R275 = R26

  // At R10 extra-stop cost: raw goods saving R15 > R10 -> Split saves R5.00!
  const planAt10 = computeResultsComparison({
    needs,
    byId,
    catalogue: products,
    ownedCards: [],
    mode: 'in_person',
    costPerExtraStore: 10,
  });
  assertPlanInvariants(planAt10);

  assert.equal(planAt10.bestSplit?.travelCost, 10);
  assert.equal(planAt10.bestSplit?.total, 270);
  assert.equal(planAt10.bestSplit?.netSaving, 5);
  assert.equal(planAt10.bestSplit?.recommended, true);
  assert.equal(planAt10.recommendedStrategy, 'split');
  assert.equal(planAt10.recommendedTotal, 270);
  assert.equal(planAt10.verdictHeadline, `Split saves ${formatZar(5)} after extra-stop cost`);

  // At R15 extra-stop cost (break-even, netSaving = 0): One store is best!
  const planAt15 = computeResultsComparison({
    needs,
    byId,
    catalogue: products,
    ownedCards: [],
    mode: 'in_person',
    costPerExtraStore: 15,
  });
  assertPlanInvariants(planAt15);

  assert.equal(planAt15.bestSplit?.netSaving, 0);
  assert.equal(planAt15.recommendedStrategy, 'single');
  assert.equal(planAt15.verdictHeadline, 'One store is best');
  assert.equal(planAt15.recommendedTotal, 275);
});

test('6-item basket with known distances uses fuel cost everywhere and updates all figures on fuel change', () => {
  const {products, byId, needs} = buildSixItemBasket();
  const branchDistancesKm: Partial<Record<ShopKey, number>> = {
    checkers: 2,
    shoprite: 2.5,
    pnp: 2.5,
  };

  // Fuel: 10 L/100km @ R20/L => R2.00 per km => round trip is 4 * distanceKm
  // Checkers (2km): R8 fuel -> R301 + R8 = R309
  // Shoprite (2.5km): R10 fuel -> R275 + R10 = R285 (best single)
  // PnP (2.5km): R10 fuel -> R281 + R10 = R291
  // Split (Shoprite + PnP): goods R260 + fuel R20 = R280 -> saves R5 vs Shoprite!
  const cheapFuel = computeResultsComparison({
    needs,
    byId,
    catalogue: products,
    ownedCards: [],
    mode: 'in_person',
    fuel: {consumptionLPer100km: 10, pricePerLitre: 20},
    branchDistancesKm,
  });
  assertPlanInvariants(cheapFuel);

  assert.equal(cheapFuel.travelBasis, 'fuel');
  assert.equal(cheapFuel.allMatchedHaveDistances, true);
  assert.equal(cheapFuel.bestSingle?.store, 'shoprite');
  assert.equal(cheapFuel.bestSingle?.travelCost, 10);
  assert.equal(cheapFuel.bestSingle?.total, 285);
  assert.equal(cheapFuel.bestSplit?.travelCost, 20);
  assert.equal(cheapFuel.bestSplit?.total, 280);
  assert.equal(cheapFuel.bestSplit?.netSaving, 5);
  assert.equal(cheapFuel.recommendedStrategy, 'split');
  assert.equal(cheapFuel.recommendedTotal, 280);

  // Double fuel price to R40/L -> Shoprite fuel R20 (R295), Split fuel R40 (R300) -> One store is best!
  const expensiveFuel = computeResultsComparison({
    needs,
    byId,
    catalogue: products,
    ownedCards: [],
    mode: 'in_person',
    fuel: {consumptionLPer100km: 10, pricePerLitre: 40},
    branchDistancesKm,
  });
  assertPlanInvariants(expensiveFuel);

  assert.equal(expensiveFuel.bestSingle?.store, 'shoprite');
  assert.equal(expensiveFuel.bestSingle?.travelCost, 20);
  assert.equal(expensiveFuel.bestSingle?.total, 295);
  assert.equal(expensiveFuel.bestSplit?.travelCost, 40);
  assert.equal(expensiveFuel.bestSplit?.total, 300);
  assert.equal(expensiveFuel.bestSplit?.netSaving, -5);
  assert.equal(expensiveFuel.recommendedStrategy, 'single');
  assert.equal(expensiveFuel.verdictHeadline, 'One store is best');
  assert.equal(expensiveFuel.recommendedTotal, 295);
});

test('6-item basket in delivery mode includes delivery fees once across single and split plans', () => {
  const {products, byId, needs} = buildSixItemBasket();

  const plan = computeResultsComparison({
    needs,
    byId,
    catalogue: products,
    ownedCards: [],
    mode: 'delivery',
    deliveryRules: DEFAULT_DELIVERY_RULES,
  });
  assertPlanInvariants(plan);

  assert.equal(plan.travelBasis, 'delivery');
  // Shoprite: R275 + R35 = R310
  // PnP: R281 + R35 = R316
  // Checkers: R301 + R35 = R336
  // Split (Shoprite + PnP): R260 + R70 = R330 -> R20 worse than Shoprite alone
  assert.equal(plan.bestSingle?.store, 'shoprite');
  assert.equal(plan.bestSingle?.deliveryFee, 35);
  assert.equal(plan.bestSingle?.total, 310);
  assert.equal(plan.bestSplit?.travelCost, 70);
  assert.equal(plan.bestSplit?.total, 330);
  assert.equal(plan.bestSplit?.netSaving, -20);
  assert.equal(plan.recommendedStrategy, 'single');
  assert.equal(plan.verdictHeadline, 'One store is best');
  assert.equal(plan.recommendedTotal, 310);
});

test('6-item basket respects loyalty card ownership and ranks full coverage ahead of partial stores', () => {
  const {products, byId, needs} = buildSixItemBasket();

  // Add a Pick n Pay Smart Shopper deal on sugar (R60 -> R35, saves R25!)
  const pnpSugar = byId.get('pnp-sugar')!;
  byId.set('pnp-sugar', {
    ...pnpSugar,
    card: 'smart_shopper',
    cardPrice: 35,
  });

  // Without card: Shoprite R275 wins, split goods R260 (raw saving R15 < R40 -> One store is best)
  const noCard = computeResultsComparison({
    needs,
    byId,
    catalogue: products,
    ownedCards: [],
    mode: 'in_person',
    costPerExtraStore: 40,
  });
  assertPlanInvariants(noCard);
  assert.equal(noCard.bestSingle?.store, 'shoprite');
  assert.equal(noCard.bestSingle?.total, 275);
  assert.equal(noCard.recommendedStrategy, 'single');
  assert.equal(noCard.unownedCardSavings.find((c) => c.card === 'smart_shopper')?.potentialSaving, 25);

  // With Smart Shopper card: PnP drops from R281 -> R256 (beats Shoprite R275!),
  // and split (Shoprite + PnP) drops to R235 + R40 = R275 -> still R19 more than PnP alone (R256)!
  const withCard = computeResultsComparison({
    needs,
    byId,
    catalogue: products,
    ownedCards: ['smart_shopper'],
    mode: 'in_person',
    costPerExtraStore: 40,
  });
  assertPlanInvariants(withCard);
  assert.equal(withCard.bestSingle?.store, 'pnp');
  assert.equal(withCard.bestSingle?.goodsTotal, 256);
  assert.equal(withCard.bestSingle?.ownedCardSaving, 25);
  assert.equal(withCard.recommendedStrategy, 'single');
  assert.equal(withCard.recommendedTotal, 256);
  assert.equal(withCard.ownedCardSavings.find((c) => c.card === 'smart_shopper')?.potentialSaving, 25);

  // Partial store (missing 1 item) must NEVER outrank full-coverage store even if cheaper
  const partialNeeds: ListNeed[] = needs.map((n, idx) =>
    idx === 5 ? {...n, picks: {checkers: 'chk-oil', pnp: 'pnp-oil'}} : n
  );
  const partialPlan = computeResultsComparison({
    needs: partialNeeds,
    byId,
    catalogue: products,
    ownedCards: [],
    mode: 'in_person',
    costPerExtraStore: 40,
  });
  assertPlanInvariants(partialPlan);
  // Shoprite has 5/6 items (R225), PnP has 6/6 items (R281) -> PnP MUST be bestSingle!
  assert.equal(partialPlan.bestSingle?.store, 'pnp');
  assert.equal(partialPlan.bestSingle?.matchedCount, 6);
  const shopriteRow = partialPlan.storeRows.find((r) => r.store === 'shoprite');
  assert.equal(shopriteRow?.matchedCount, 5);
  assert.ok(partialPlan.storeRows.indexOf(shopriteRow!) > 0);
});
