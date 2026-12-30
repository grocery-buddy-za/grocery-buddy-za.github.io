import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {describe, it} from 'node:test';
import {SHOPS} from '../data/categories';
import {getShopInfo, getStoreLoyaltyProgram} from './format';
import {computeComboInfo, indexCatalogue} from './matcher';
import {buildOrderShareText} from './orderShareText';
import {normalizeCataloguePromoItem} from './promoNormalizer';
import {computeResultsComparison} from './resultsComparison';
import {mergeShopCatalogueProducts, resolveSpecialsDisplayState} from './specialsLoading';
import {buildWhereToBuyRankings} from './whereToBuy';
import type {
  CatalogueMeta,
  IndexedProduct,
  ListNeed,
  RawCataloguePayload,
} from '../types/grocery';

function makeEmptyShops() {
  const empty = {validFrom: '2026-12-30', validUntil: '2027-01-03', items: []};
  return {
    checkers: {...empty},
    pnp: {...empty},
    shoprite: {...empty},
    spar: {...empty},
    woolworths: {...empty},
    makro: {...empty},
    dischem: {...empty},
    clicks: {...empty},
    takealot: {...empty},
  };
}

describe('Takealot shop integration', () => {
  it('registers Takealot as an online-only deferred shop with no loyalty card', () => {
    const info = getShopInfo('takealot');
    assert.equal(info.key, 'takealot');
    assert.equal(info.label, 'Takealot');
    assert.equal(info.color, '#0B79BF');
    assert.equal(info.logo, '/store-takealot.svg');
    assert.equal(info.onlineOnly, true);
    assert.equal(info.deferred, true);
    assert.ok(SHOPS.some((s) => s.key === 'takealot'));

    const loyalty = getStoreLoyaltyProgram('takealot');
    assert.equal(loyalty.name, 'No loyalty card');
    assert.equal(loyalty.cardKey, undefined);
    assert.match(loyalty.shortBenefit, /excludes delivery/i);
  });

  it('keeps "Deal: ..." combo notes as labels without applying discounts or treating them as multi-buy/card offers', () => {
    const raw = normalizeCataloguePromoItem(
      {
        name: 'Comfort Professional Uplifting Concentrated Laundry Fabric Softener 3L',
        price: 175.0,
        combo: {packQty: 1, note: 'Deal: R175.00 (62% off)'},
      },
      'takealot'
    );
    assert.equal(raw.price, 175.0);
    assert.equal(raw.card, undefined);
    assert.equal(raw.cardPrice, undefined);
    assert.equal(raw.multiBuy, undefined);
    assert.deepEqual(raw.combo, {packQty: 1, note: 'Deal: R175.00 (62% off)'});

    const comboInfo = computeComboInfo(raw);
    assert.equal(comboInfo.isCombo, false);
    assert.equal(comboInfo.packQty, 1);
    assert.equal(comboInfo.unitPrice, 175.0);
    assert.equal(comboInfo.saving, 0);
    assert.equal(comboInfo.detailText, 'Deal: R175.00 (62% off)');

    const payload: RawCataloguePayload = {
      updated: '2026-12-30',
      shops: {
        ...makeEmptyShops(),
        takealot: {
          validFrom: '2026-12-30',
          validUntil: '2027-01-03',
          items: [
            {
              name: 'Comfort Professional Uplifting Concentrated Laundry Fabric Softener 3L',
              price: 175.0,
              combo: {packQty: 1, note: 'Deal: R175.00 (62% off)'},
            },
            {
              name: 'Takealot Generic Multi-Pack Item',
              price: 200.0,
              combo: {packQty: 2, note: 'Deal: R200.00 (30% off)'},
            },
          ],
        },
      },
    };
    const indexed = indexCatalogue(payload, 'network', Date.now());
    const dealItem = indexed.products[0];
    assert.equal(dealItem.store, 'takealot');
    assert.equal(dealItem.price, 175.0);
    assert.equal(dealItem.cardPrice, 175.0);
    assert.equal(dealItem.card, null);
    assert.equal(dealItem.multiBuy, null);
    assert.equal(dealItem.combo.isCombo, false);
    assert.equal(dealItem.combo.saving, 0);
    assert.equal(dealItem.combo.detailText, 'Deal: R175.00 (62% off)');
    const packItem = indexed.products[1];
    assert.equal(packItem.price, 200.0);
    assert.equal(packItem.card, null);
    assert.equal(packItem.multiBuy, null);
  });

  it('excludes Takealot from physical nearby-store rankings and labels totals "excludes delivery"', () => {
    const payload: RawCataloguePayload = {
      updated: '2026-12-30',
      shops: {
        ...makeEmptyShops(),
        checkers: {
          validFrom: '2026-12-30',
          validUntil: '2027-01-03',
          items: [{name: 'Sta-Soft Spring Fresh Fabric Softener 3x500ml', price: 95.0}],
        },
        takealot: {
          validFrom: '2026-12-30',
          validUntil: '2027-01-03',
          items: [
            {
              name: 'Sta-Soft Spring Fresh Fabric Softener 3x500ml',
              price: 79.0,
              combo: {packQty: 1, note: 'Deal: R79.00'},
            },
          ],
        },
      },
    };
    const {products, meta} = indexCatalogue(payload, 'network', Date.now());
    const byId = new Map<string, IndexedProduct>(products.map((p) => [p.id, p]));
    const talItem = products.find((p) => p.store === 'takealot')!;
    const chkItem = products.find((p) => p.store === 'checkers')!;

    const needs: ListNeed[] = [
      {
        id: 'n1',
        need: 'sta-soft',
        raw: 'sta-soft',
        qty: 1,
        picks: {takealot: talItem.id, checkers: chkItem.id},
      },
    ];

    const plan = computeResultsComparison({
      needs,
      byId,
      ownedCards: [],
      mode: 'drive',
      costPerExtraStore: 25,
    });
    const talRow = plan.storeRows.find((r) => r.store === 'takealot');
    assert.ok(talRow, 'Takealot should appear in store comparison rows');
    assert.match(talRow.travelLabel, /online only/i);
    assert.match(talRow.travelLabel, /excludes delivery/i);

    const wtb = buildWhereToBuyRankings({
      comparisonRows: plan.storeRows.map((r) => ({
        store: r.store,
        label: r.label,
        total: r.goodsTotal,
        totalWithSubstitutes: r.goodsTotal,
        matchedCount: r.matchedCount,
        totalNeeds: r.totalNeeds,
        missing: r.missingItems,
        substitutes: [],
        items: [],
        loyaltyProgram: r.store === 'takealot' ? 'No loyalty card' : 'Xtra Savings',
        requiredCard: null,
        loyaltySaved: 0,
        potentialCardSavings: 0,
        comboWins: 0,
      })),
      branches: [],
      travelPrefs: {mode: 'car', costPerKm: 4, taxiTripCost: 25},
    });
    assert.equal(
      wtb.rows.some((r) => r.store === 'takealot'),
      false,
      'Takealot must never appear as a physical store in WhereToBuyRankings'
    );

    const shareText = buildOrderShareText({
      order: {[talItem.id]: 1},
      byId,
      ownedCards: [],
      catalogueMeta: meta as CatalogueMeta,
      catalogueUpdated: '2026-12-30',
      todayOverride: '2026-12-30',
    });
    assert.match(shareText, /Takealot \(excludes delivery\):/i);
    assert.match(shareText, /Estimated total: R79\.00 \(excludes delivery\)/i);
  });

  it('loads Takealot lazily without blocking core 8 shops or falsely showing empty', () => {
    assert.equal(
      resolveSpecialsDisplayState({
        catalogueStatus: 'ready',
        catalogueLength: 121229,
        fullCatalogueLoaded: true,
        isLoadingFullCatalogue: false,
        fullCatalogueError: null,
        selectedShop: 'takealot',
        selectedShopLoaded: false,
        isLoadingSelectedShop: true,
        selectedShopError: null,
        filteredCount: 0,
      }),
      'skeleton'
    );

    assert.equal(
      resolveSpecialsDisplayState({
        catalogueStatus: 'ready',
        catalogueLength: 121229,
        fullCatalogueLoaded: true,
        isLoadingFullCatalogue: false,
        fullCatalogueError: null,
        selectedShop: 'takealot',
        selectedShopLoaded: false,
        isLoadingSelectedShop: false,
        selectedShopError: 'Failed to fetch',
        filteredCount: 0,
      }),
      'error'
    );

    const basePayload = indexCatalogue(
      {
        updated: '2026-12-30',
        shops: {
          ...makeEmptyShops(),
          checkers: {
            validFrom: '2026-12-30',
            validUntil: '2027-01-03',
            items: [{name: 'Milk 2L', price: 32.99}],
          },
        },
      },
      'network',
      Date.now()
    );
    const talPayload = indexCatalogue(
      {
        updated: '2026-12-30',
        shops: {
          ...makeEmptyShops(),
          takealot: {
            validFrom: '2026-12-30',
            validUntil: '2027-01-03',
            items: [{name: 'Skip 3L', price: 171.0}],
          },
        },
      },
      'network',
      Date.now()
    );
    const merged = mergeShopCatalogueProducts(
      basePayload.products,
      talPayload.products,
      'takealot'
    );
    assert.ok(merged.some((p) => p.store === 'checkers'));
    assert.ok(merged.some((p) => p.store === 'takealot'));
  });

  it('ships valid catalogue-shop-takealot.json and media.takealot.com image shards', () => {
    const publicDir = path.resolve(process.cwd(), 'public');
    const talPath = path.join(publicDir, 'catalogue-shop-takealot.json');
    assert.ok(fs.existsSync(talPath), 'public/catalogue-shop-takealot.json must exist');
    const tal = JSON.parse(fs.readFileSync(talPath, 'utf8')) as {
      isPartial?: boolean;
      deferred?: boolean;
      onlineOnly?: boolean;
      shop?: string;
      rows?: Array<[number, number, number, string, number, Record<string, unknown>?]>;
    };
    assert.equal(tal.shop, 'takealot');
    assert.equal(tal.isPartial, true);
    assert.equal(tal.deferred, true);
    assert.equal(tal.onlineOnly, true);
    assert.ok(Array.isArray(tal.rows) && tal.rows.length > 0);
    assert.equal(
      tal.rows.some((r) => Boolean(r[5]?.c || r[5]?.cp || r[5]?.mb)),
      false,
      'Takealot rows must not carry loyalty card or multi-buy metadata'
    );

    const shardFiles = fs
      .readdirSync(publicDir)
      .filter((f) => /^product-images-takealot-[a-z0-9]+\.json$/.test(f));
    assert.ok(shardFiles.length > 0, 'Takealot product image shards must exist');
  });
});
