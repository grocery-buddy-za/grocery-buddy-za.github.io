import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  CATALOGUE_SHOPS,
  mergeCatalogueDir,
  validateShopCatalogueFile,
} from '../../scripts/merge-catalogue.mjs';

function makeValidShopPayload(overrides: Record<string, unknown> = {}) {
  return {
    validFrom: '2026-12-10',
    validUntil: '2026-12-27',
    items: [
      {
        name: 'Full Cream Milk 2L',
        price: 39.99,
        cardPrice: 34.99,
        card: 'xtrasavings',
        eans: ['6001234567890'],
        multiBuy: {qty: 2, bundlePrice: 65, singlePrice: 39.99, note: '2 for R65'},
        combo: {packQty: 1, singleEst: 44.99, note: 'Save R5'},
        customExtra: 'preserved-verbatim',
      },
    ],
    ...overrides,
  };
}

function writeAllShops(dir: string, overrides: Record<string, string | Record<string, unknown> | null> = {}) {
  fs.mkdirSync(dir, {recursive: true});
  for (const shop of CATALOGUE_SHOPS) {
    if (overrides[shop] === null) continue;
    const filePath = path.join(dir, `${shop}.json`);
    const content =
      typeof overrides[shop] === 'string'
        ? (overrides[shop] as string)
        : JSON.stringify(overrides[shop] ?? makeValidShopPayload());
    fs.writeFileSync(filePath, content, 'utf8');
  }
}

test('valid merge preserves every shop, date, updated field, and item field verbatim', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gb-merge-ok-'));
  try {
    const shopsDir = path.join(tmpDir, 'data', 'catalogue');
    const outPath = path.join(tmpDir, 'public', 'catalogue.json');
    fs.mkdirSync(path.dirname(outPath), {recursive: true});
    fs.writeFileSync(outPath, JSON.stringify({updated: '2026-12-26', shops: {}}), 'utf8');

    const makroPayload = makeValidShopPayload({
      validFrom: '2026-12-09',
      validUntil: '2026-12-28',
      items: [
        {
          name: 'A4 Hardcover Book 192 Page 1 pack',
          price: 29.95,
          promoName: 'Back to School',
          validUntil: '2027-02-07',
        },
      ],
    });
    writeAllShops(shopsDir, {makro: makroPayload});

    const result = mergeCatalogueDir({dir: shopsDir, outPath});
    assert.equal(result.ok, true);
    assert.equal(result.errors.length, 0);
    assert.equal(result.warnings.length, 0); // Makro 2027-02-07 is allowlisted
    assert.equal(result.updated, '2026-12-26');
    assert.equal(result.totalItems, 8);

    const written = JSON.parse(fs.readFileSync(outPath, 'utf8'));
    assert.equal(written.updated, '2026-12-26');
    assert.deepEqual(Object.keys(written.shops), CATALOGUE_SHOPS);
    assert.deepEqual(written.shops.checkers, makeValidShopPayload());
    assert.deepEqual(written.shops.makro, makroPayload);
  } finally {
    fs.rmSync(tmpDir, {recursive: true, force: true});
  }
});

test('validation rejects broken JSON, empty shop, bad prices, and end date before start, naming the shop', () => {
  const broken = validateShopCatalogueFile('spar', '{not valid json');
  assert.equal(broken.ok, false);
  assert.match(broken.errors[0], /spar/i);
  assert.match(broken.errors[0], /broken json/i);

  const empty = validateShopCatalogueFile(
    'clicks',
    JSON.stringify({validFrom: '2026-12-10', validUntil: '2026-12-27', items: []})
  );
  assert.equal(empty.ok, false);
  assert.match(empty.errors[0], /clicks/i);
  assert.match(empty.errors[0], /empty/i);

  for (const badPrice of [0, -10, 'TBA', '', null]) {
    const res = validateShopCatalogueFile(
      'dischem',
      JSON.stringify({
        validFrom: '2026-12-10',
        validUntil: '2026-12-27',
        items: [{name: 'Shampoo 400ml', price: badPrice}],
      })
    );
    assert.equal(res.ok, false, `expected bad price ${String(badPrice)} to fail`);
    assert.match(res.errors[0], /dischem/i);
    assert.match(res.errors[0], /price/i);
  }

  const badTuple = validateShopCatalogueFile(
    'shoprite',
    JSON.stringify({
      validFrom: '2026-12-10',
      validUntil: '2026-12-27',
      items: [['Bread 700g', 0]],
    })
  );
  assert.equal(badTuple.ok, false);
  assert.match(badTuple.errors[0], /shoprite/i);

  const reversedDates = validateShopCatalogueFile(
    'woolworths',
    JSON.stringify({
      validFrom: '2026-12-20',
      validUntil: '2026-12-10',
      items: [{name: 'Butter 500g', price: 79.99}],
    })
  );
  assert.equal(reversedDates.ok, false);
  assert.match(reversedDates.errors[0], /woolworths/i);
  assert.match(reversedDates.errors[0], /before validFrom/i);

  const invalidDate = validateShopCatalogueFile(
    'pnp',
    JSON.stringify({
      validFrom: '2026-02-30',
      validUntil: '2026-03-10',
      items: [{name: 'Cheese 400g', price: 59.99}],
    })
  );
  assert.equal(invalidDate.ok, false);
  assert.match(invalidDate.errors[0], /pnp/i);

  const itemBeforeStart = validateShopCatalogueFile(
    'checkers',
    JSON.stringify({
      validFrom: '2026-12-10',
      validUntil: '2026-12-27',
      items: [{name: 'Coffee 200g', price: 99.99, validUntil: '2026-12-01'}],
    })
  );
  assert.equal(itemBeforeStart.ok, false);
  assert.match(itemBeforeStart.errors[0], /checkers/i);
  assert.match(itemBeforeStart.errors[0], /before validFrom/i);
});

test('mergeCatalogueDir fails on invalid existing files and missing shops with no fallback, never overwriting output', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gb-merge-fail-'));
  try {
    const shopsDir = path.join(tmpDir, 'data', 'catalogue');
    const outPath = path.join(tmpDir, 'public', 'catalogue.json');
    fs.mkdirSync(path.dirname(outPath), {recursive: true});
    const sentinel = JSON.stringify({updated: '2026-12-20', shops: {ok: true}});
    fs.writeFileSync(outPath, sentinel, 'utf8');

    writeAllShops(shopsDir, {
      spar: null, // missing with no fallback in sentinel
      clicks: '{broken', // broken JSON
      dischem: {validFrom: '2026-12-10', validUntil: '2026-12-27', items: [{name: 'Soap 100g', price: 0}]},
    });

    const result = mergeCatalogueDir({dir: shopsDir, outPath});
    assert.equal(result.ok, false);
    const joined = result.errors.join('\n');
    assert.match(joined, /spar/i);
    assert.match(joined, /clicks/i);
    assert.match(joined, /dischem/i);
    assert.equal(fs.readFileSync(outPath, 'utf8'), sentinel);
  } finally {
    fs.rmSync(tmpDir, {recursive: true, force: true});
  }
});

test('missing shop file keeps existing data from public/catalogue.json with a warning, and still works when whole folder is absent', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gb-merge-fallback-'));
  try {
    const shopsDir = path.join(tmpDir, 'data', 'catalogue');
    const outPath = path.join(tmpDir, 'public', 'catalogue.json');
    fs.mkdirSync(path.dirname(outPath), {recursive: true});

    const existingShops: Record<string, ReturnType<typeof makeValidShopPayload>> = {};
    for (const shop of CATALOGUE_SHOPS) {
      existingShops[shop] = makeValidShopPayload({
        items: [{name: `Existing ${shop} Milk 1L`, price: 21.5}],
      });
    }
    fs.writeFileSync(outPath, JSON.stringify({updated: '2026-12-26', shops: existingShops}), 'utf8');

    // Case 1: entire data/catalogue folder is absent
    const allMissing = mergeCatalogueDir({dir: shopsDir, outPath});
    assert.equal(allMissing.ok, true, allMissing.errors.join('; '));
    assert.equal(allMissing.warnings.length, CATALOGUE_SHOPS.length);
    for (const shop of CATALOGUE_SHOPS) {
      assert.ok(allMissing.warnings.some((w: string) => w.includes(`"${shop}"`) && /keeping existing/i.test(w)));
    }
    const mergedAll = JSON.parse(fs.readFileSync(outPath, 'utf8'));
    assert.equal(mergedAll.updated, '2026-12-26');
    assert.deepEqual(mergedAll.shops, existingShops);

    // Case 2: one shop missing (falls back), one shop updated (used), all valid
    const updatedCheckers = makeValidShopPayload({
      items: [{name: 'New Checkers Bread 700g', price: 18.99}],
    });
    writeAllShops(shopsDir, {
      spar: null,
      checkers: updatedCheckers,
    });
    const partial = mergeCatalogueDir({dir: shopsDir, outPath});
    assert.equal(partial.ok, true, partial.errors.join('; '));
    assert.equal(partial.warnings.filter((w: string) => /"spar".*keeping existing/i.test(w)).length, 1);
    const mergedPartial = JSON.parse(fs.readFileSync(outPath, 'utf8'));
    assert.deepEqual(mergedPartial.shops.spar, existingShops.spar);
    assert.deepEqual(mergedPartial.shops.checkers, updatedCheckers);

    // Case 3: missing shop with fallback does NOT mask an invalid existing file
    fs.writeFileSync(path.join(shopsDir, 'clicks.json'), '{broken', 'utf8');
    const mixedFail = mergeCatalogueDir({dir: shopsDir, outPath});
    assert.equal(mixedFail.ok, false);
    assert.match(mixedFail.errors.join('\n'), /clicks/i);
    assert.ok(mixedFail.warnings.some((w: string) => /"spar".*keeping existing/i.test(w)));
  } finally {
    fs.rmSync(tmpDir, {recursive: true, force: true});
  }
});

test('8-week date check warns on non-allowlisted spans over 56 days and allows Makro 2027-02-07', () => {
  const longShop = validateShopCatalogueFile(
    'pnp',
    JSON.stringify({
      validFrom: '2026-11-30',
      validUntil: '2027-03-01',
      items: [{name: 'Juice 1L', price: 29.99}],
    })
  );
  assert.equal(longShop.ok, true);
  assert.equal(longShop.warnings.length, 1);
  assert.match(longShop.warnings[0], /pnp.*8 weeks/i);

  const longMakroAllowed = validateShopCatalogueFile(
    'makro',
    JSON.stringify({
      validFrom: '2026-12-09',
      validUntil: '2026-12-28',
      items: [{name: 'School Bag 1 pack', price: 199, validUntil: '2027-02-07'}],
    })
  );
  assert.equal(longMakroAllowed.ok, true);
  assert.equal(longMakroAllowed.warnings.length, 0);

  const longMakroOther = validateShopCatalogueFile(
    'makro',
    JSON.stringify({
      validFrom: '2026-12-09',
      validUntil: '2026-12-28',
      items: [{name: 'Desk Lamp 1 pack', price: 299, validUntil: '2027-04-01'}],
    })
  );
  assert.equal(longMakroOther.ok, true);
  assert.equal(longMakroOther.warnings.length, 1);
  assert.match(longMakroOther.warnings[0], /makro.*8 weeks/i);
});

test('CLI exits 0 for valid files and 1 naming the shop for invalid files', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gb-merge-cli-'));
  try {
    const shopsDir = path.join(tmpDir, 'shops');
    const outPath = path.join(tmpDir, 'catalogue.json');
    const script = path.resolve(process.cwd(), 'scripts/merge-catalogue.mjs');

    writeAllShops(shopsDir);
    const okRun = spawnSync(
      process.execPath,
      [script, '--dir', shopsDir, '--out', outPath, '--updated', '2026-12-26'],
      {encoding: 'utf8'}
    );
    assert.equal(okRun.status, 0);
    assert.match(okRun.stdout, /Merged 8 shops/);

    fs.writeFileSync(
      path.join(shopsDir, 'makro.json'),
      JSON.stringify({validFrom: '2026-12-10', validUntil: '2026-12-28', items: []}),
      'utf8'
    );
    const failRun = spawnSync(
      process.execPath,
      [script, '--dir', shopsDir, '--out', outPath, '--check'],
      {encoding: 'utf8'}
    );
    assert.equal(failRun.status, 1);
    assert.match(failRun.stderr, /makro/i);
    assert.match(failRun.stderr, /empty/i);
  } finally {
    fs.rmSync(tmpDir, {recursive: true, force: true});
  }
});

test('real data/catalogue/*.json files validate cleanly and match public/catalogue.json', () => {
  const res = mergeCatalogueDir({checkOnly: true});
  assert.equal(res.ok, true, res.errors.join('; '));
  assert.ok(res.merged, 'expected merged catalogue object');
  const counts = res.counts as Record<string, number>;
  const mergedShops = res.merged.shops as Record<string, {validFrom: string; validUntil: string; items: unknown[]}>;
  assert.deepEqual(Object.keys(counts), CATALOGUE_SHOPS);

  const master = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'public/catalogue.json'), 'utf8'));
  assert.deepEqual(Object.keys(master.shops), CATALOGUE_SHOPS);
  for (const shop of CATALOGUE_SHOPS) {
    assert.equal(counts[shop], master.shops[shop].items.length, `${shop} item count mismatch`);
    assert.equal(mergedShops[shop].validFrom, master.shops[shop].validFrom, `${shop} validFrom mismatch`);
    assert.equal(mergedShops[shop].validUntil, master.shops[shop].validUntil, `${shop} validUntil mismatch`);
  }
});
