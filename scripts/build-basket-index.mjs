#!/usr/bin/env node
/**
 * Builds public/index/basket-index.json from public/catalogue.json,
 * src/data/basketIndexDefinition.json, and owner-approved src/data/basketIndexMapping.json.
 *
 * Rules:
 * - Every non-null mapping key MUST exist in the current catalogue and match the strict pack size spec.
 *   Otherwise exits non-zero (fails the build) with a clear error list.
 * - Null mappings are treated as missing (never estimated or interpolated).
 * - A shop's basket total is ONLY published when coverage is 100% for that tier.
 * - Appends one entry per catalogue date (idempotent: replaces same date).
 * - Trends are gated until >= 4 real weekly archived points exist.
 *
 * Usage: npx tsx scripts/build-basket-index.mjs
 */

import fs from 'node:fs';
import path from 'node:path';
import {
  appendSnapshotIdempotent,
  areTrendsReady,
  BASKET_INDEX_CONTACT_EMAIL,
  BASKET_INDEX_DISCLAIMER,
  BASKET_INDEX_MIN_WEEKS_FOR_TRENDS,
  BASKET_INDEX_SHOPS,
  BASKET_INDEX_SPAR_NOTICE,
  computeTierSnapshot,
  computeWeeksSpan,
} from '../src/lib/basketIndex';

const ROOT = process.cwd();
const CATALOGUE_PATH = path.join(ROOT, 'public', 'catalogue.json');
const DEF_PATH = path.join(ROOT, 'src', 'data', 'basketIndexDefinition.json');
const MAPPING_PATH = path.join(ROOT, 'src', 'data', 'basketIndexMapping.json');
const OUT_DIR = path.join(ROOT, 'public', 'index');
const OUT_PATH = path.join(OUT_DIR, 'basket-index.json');
const PRICE_HISTORY_PATH = path.join(ROOT, 'public', 'price-history.json');

const SHOP_LABELS = {
  checkers: 'Checkers',
  pnp: 'Pick n Pay',
  shoprite: 'Shoprite',
  spar: 'SPAR',
  woolworths: 'Woolworths',
  makro: 'Makro',
  dischem: 'Dis-Chem',
  clicks: 'Clicks',
};

function main() {
  if (!fs.existsSync(CATALOGUE_PATH)) {
    console.error(`[basket-index] Missing catalogue at ${CATALOGUE_PATH}`);
    process.exit(1);
  }
  const catalogue = JSON.parse(fs.readFileSync(CATALOGUE_PATH, 'utf8'));
  const definition = JSON.parse(fs.readFileSync(DEF_PATH, 'utf8'));
  const mapping = JSON.parse(fs.readFileSync(MAPPING_PATH, 'utf8'));

  const catalogueDate =
    typeof catalogue.updated === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(catalogue.updated.trim())
      ? catalogue.updated.trim()
      : new Date().toISOString().slice(0, 10);

  const catalogueByShop = {};
  for (const store of BASKET_INDEX_SHOPS) {
    const rawItems = catalogue.shops?.[store]?.items || [];
    const shopValidUntil = catalogue.shops?.[store]?.validUntil || null;
    catalogueByShop[store] = rawItems
      .filter((it) => it && typeof it.name === 'string' && Number(it.price) > 0)
      .map((it) => ({
        store,
        name: it.name,
        price: Number(it.price),
        ...(typeof it.cardPrice === 'number' ? {cardPrice: it.cardPrice} : {}),
        ...(typeof it.barcode === 'string' ? {barcode: it.barcode} : {}),
        ...(Array.isArray(it.eans) ? {eans: it.eans} : {}),
        validUntil: it.validUntil || shopValidUntil || undefined,
      }));
  }

  let existingArchive = {snapshots: []};
  if (fs.existsSync(OUT_PATH)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(OUT_PATH, 'utf8'));
      if (Array.isArray(parsed.snapshots)) {
        existingArchive = parsed;
      }
    } catch {
      existingArchive = {snapshots: []};
    }
  }

  // Merge strictly real prior snapshots from public/index/basket-index.json (never invent history)
  const priorSnapshots = (existingArchive.snapshots || []).filter(
    (s) => s && typeof s.date === 'string' && s.date !== catalogueDate
  );

  if (fs.existsSync(PRICE_HISTORY_PATH)) {
    console.log('[basket-index] Detected price-history.json archive (using recorded entries only).');
  }

  const brandedRes = computeTierSnapshot({
    tier: 'branded',
    definition,
    mapping,
    catalogueByShop,
    shopLabels: SHOP_LABELS,
    priorSnapshots,
    currentDate: catalogueDate,
  });

  const storeBrandRes = computeTierSnapshot({
    tier: 'storeBrand',
    definition,
    mapping,
    catalogueByShop,
    shopLabels: SHOP_LABELS,
    priorSnapshots,
    currentDate: catalogueDate,
  });

  const allErrors = [...brandedRes.errors, ...storeBrandRes.errors];
  if (allErrors.length > 0) {
    console.error(
      `\n[basket-index] FAILED: ${allErrors.length} invalid or size-mismatched mapping(s) detected:\n`
    );
    for (const err of allErrors) {
      console.error(
        `  - [${err.tier}] ${err.itemId} @ ${err.store} (${err.mappingKey}): ${err.reason}`
      );
    }
    console.error(
      '\nUpdate src/data/basketIndexMapping.json (review basket-match-review.md) and rebuild.'
    );
    process.exit(1);
  }

  const nextSnapshot = {
    date: catalogueDate,
    totalItems: definition.items.length,
    tiers: {
      branded: brandedRes.snapshot,
      storeBrand: storeBrandRes.snapshot,
    },
  };

  const mergedSnapshots = appendSnapshotIdempotent(priorSnapshots, nextSnapshot);
  const trendsReady = areTrendsReady(mergedSnapshots);
  const weeksArchived = computeWeeksSpan(mergedSnapshots);

  const archive = {
    version: 1,
    methodologyVersion: '2026.1',
    disclaimer: BASKET_INDEX_DISCLAIMER,
    contactEmail: BASKET_INDEX_CONTACT_EMAIL,
    sparNotice: BASKET_INDEX_SPAR_NOTICE,
    lastUpdated: catalogueDate,
    itemCount: definition.items.length,
    items: definition.items.map((it) => ({
      id: it.id,
      label: it.label,
      specText: it.specText,
      category: it.category,
    })),
    trendsReady,
    weeksArchived,
    minWeeksForTrends: BASKET_INDEX_MIN_WEEKS_FOR_TRENDS,
    snapshots: mergedSnapshots,
  };

  fs.mkdirSync(OUT_DIR, {recursive: true});
  fs.writeFileSync(OUT_PATH, JSON.stringify(archive, null, 2), 'utf8');

  const completeBranded = Object.values(brandedRes.snapshot.shops).filter((s) => s.complete).length;
  const completeStore = Object.values(storeBrandRes.snapshot.shops).filter((s) => s.complete).length;
  console.log(
    `[basket-index] Built public/index/basket-index.json (${catalogueDate}, ${definition.items.length} staples, ${completeBranded}/${BASKET_INDEX_SHOPS.length} branded complete, ${completeStore}/${BASKET_INDEX_SHOPS.length} store-brand complete, ${mergedSnapshots.length} snapshot(s), trendsReady=${trendsReady}).`
  );
}

main();
