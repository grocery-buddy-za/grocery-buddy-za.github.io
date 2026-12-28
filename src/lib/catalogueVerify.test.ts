import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  computeDaysLeft,
  formatCatalogueReport,
  generateCatalogueMarkdownReport,
  getVerifyExitCode,
  historyKey as verifyHistoryKey,
  INTENTIONAL_LONG_PROMO_DATES,
  isIntentionalLongPromoDate,
  verifyCatalogueData,
} from '../../scripts/verify-catalogue.mjs';
import {historyKey as appHistoryKey} from './priceHistory';

const TODAY = '2026-12-19';

function makeMaster(overrides: {
  updated?: string;
  shops?: Record<string, {validFrom?: string; validUntil?: string; items?: unknown[]}>;
} = {}) {
  return {
    updated: overrides.updated ?? '2026-12-19',
    shops: overrides.shops ?? {
      checkers: {validFrom: '2026-12-10', validUntil: '2026-12-26', items: [{}, {}, {}]},
      pnp: {validFrom: '2026-12-10', validUntil: '2026-12-26', items: [{}, {}]},
    },
  };
}

function makeIndex(overrides: {
  updated?: string;
  shops?: Record<string, {validFrom?: string; validUntil?: string; itemCount?: number}>;
} = {}) {
  return {
    updated: overrides.updated ?? '2026-12-19',
    shops: overrides.shops ?? {
      checkers: {validFrom: '2026-12-10', validUntil: '2026-12-26', itemCount: 3},
      pnp: {validFrom: '2026-12-10', validUntil: '2026-12-26', itemCount: 2},
    },
  };
}

test('healthy in-sync catalogue reports 0 errors, 0 warnings, and exit code 0', () => {
  const report = verifyCatalogueData(makeMaster(), makeIndex(), {today: TODAY});
  assert.equal(report.ok, true);
  assert.equal(report.errors.length, 0);
  assert.equal(report.warnings.length, 0);
  assert.equal(getVerifyExitCode(report), 0);
  assert.equal(getVerifyExitCode(report, {strict: true}), 0);
  assert.deepEqual(
    report.rows.map((r) => ({shop: r.shop, items: r.items, daysLeft: r.daysLeft, status: r.status})),
    [
      {shop: 'checkers', items: 3, daysLeft: 7, status: 'ok'},
      {shop: 'pnp', items: 2, daysLeft: 7, status: 'ok'},
    ]
  );
  const text = formatCatalogueReport(report);
  assert.match(text, /checkers/);
  assert.match(text, /2026-12-26/);
  assert.match(text, /All shops are in sync/);
});

test('error: shop in index but missing from master exits 1', () => {
  const master = makeMaster({
    shops: {
      checkers: {validFrom: '2026-12-10', validUntil: '2026-12-26', items: [{}, {}, {}]},
    },
  });
  const index = makeIndex({
    shops: {
      checkers: {validFrom: '2026-12-10', validUntil: '2026-12-26', itemCount: 3},
      spar: {validFrom: '2026-12-18', validUntil: '2026-12-25', itemCount: 10},
    },
  });
  const report = verifyCatalogueData(master, index, {today: TODAY});
  assert.equal(report.ok, false);
  assert.equal(report.errors.length, 1);
  assert.match(report.errors[0], /spar.*missing from catalogue\.json/i);
  assert.equal(getVerifyExitCode(report), 1);
  assert.equal(getVerifyExitCode(report, {warnOnly: true}), 0);
  const sparRow = report.rows.find((r) => r.shop === 'spar');
  assert.equal(sparRow?.status, 'error');
  assert.equal(sparRow?.items, 10);
});

test('error: per-shop item count mismatch between master and index exits 1', () => {
  const master = makeMaster({
    shops: {
      checkers: {validFrom: '2026-12-10', validUntil: '2026-12-26', items: [{}, {}, {}]},
      pnp: {validFrom: '2026-12-10', validUntil: '2026-12-26', items: [{}]},
    },
  });
  const index = makeIndex();
  const report = verifyCatalogueData(master, index, {today: TODAY});
  assert.equal(report.ok, false);
  assert.equal(report.errors.length, 1);
  assert.match(report.errors[0], /pnp.*master has 1, index has 2/i);
  assert.equal(getVerifyExitCode(report), 1);
  assert.equal(report.rows.find((r) => r.shop === 'pnp')?.status, 'error');
});

test('error: master updated older than index updated exits 1', () => {
  const master = makeMaster({updated: '2026-12-16'});
  const index = makeIndex({updated: '2026-12-18'});
  const report = verifyCatalogueData(master, index, {today: TODAY});
  assert.equal(report.ok, false);
  assert.equal(report.errors.length, 1);
  assert.match(report.errors[0], /2026-12-16.*older than.*2026-12-18/i);
  assert.equal(getVerifyExitCode(report), 1);
});

test('warning: shop expiring within 3 days warns, exits 0 normally and 1 with --strict', () => {
  const master = makeMaster({
    shops: {
      checkers: {validFrom: '2026-12-10', validUntil: '2026-12-22', items: [{}, {}, {}]},
      pnp: {validFrom: '2026-12-10', validUntil: '2026-12-19', items: [{}, {}]},
    },
  });
  const index = makeIndex({
    shops: {
      checkers: {validFrom: '2026-12-10', validUntil: '2026-12-22', itemCount: 3},
      pnp: {validFrom: '2026-12-10', validUntil: '2026-12-19', itemCount: 2},
    },
  });
  const report = verifyCatalogueData(master, index, {today: TODAY});
  assert.equal(report.ok, true);
  assert.equal(report.errors.length, 0);
  assert.equal(report.warnings.length, 2);
  assert.match(report.warnings[0], /checkers.*expires in 3 days/i);
  assert.match(report.warnings[1], /pnp.*expires today/i);
  assert.equal(getVerifyExitCode(report), 0);
  assert.equal(getVerifyExitCode(report, {strict: true}), 1);
});

test('warning: already expired shop warns, exits 0 normally and 1 with --strict', () => {
  const master = makeMaster({
    shops: {
      checkers: {validFrom: '2026-12-01', validUntil: '2026-12-17', items: [{}, {}, {}]},
      pnp: {validFrom: '2026-12-10', validUntil: '2026-12-23', items: [{}, {}]},
    },
  });
  const index = makeIndex({
    shops: {
      checkers: {validFrom: '2026-12-01', validUntil: '2026-12-17', itemCount: 3},
      pnp: {validFrom: '2026-12-10', validUntil: '2026-12-23', itemCount: 2},
    },
  });
  const report = verifyCatalogueData(master, index, {today: TODAY});
  assert.equal(report.ok, true);
  assert.equal(report.errors.length, 0);
  assert.equal(report.warnings.length, 1);
  assert.match(report.warnings[0], /checkers.*expired 2 days ago/i);
  assert.equal(computeDaysLeft('2026-12-17', TODAY), -2);
  assert.equal(computeDaysLeft('2026-12-23', TODAY), 4);
  assert.equal(getVerifyExitCode(report), 0);
  assert.equal(getVerifyExitCode(report, {strict: true}), 1);
  const text = formatCatalogueReport(report);
  assert.match(text, /WARNINGS \(1\)/);
  assert.match(text, /-2 \(exp\)/);
});

test('CLI handles fixture files and exit codes for errors, warnings, --strict, and --warn-only', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gb-verify-test-'));
  try {
    const masterPath = path.join(tmpDir, 'catalogue.json');
    const indexPath = path.join(tmpDir, 'catalogue-index.json');
    fs.writeFileSync(
      masterPath,
      JSON.stringify(
        makeMaster({
          shops: {
            checkers: {validFrom: '2026-12-10', validUntil: '2026-12-21', items: [{}, {}, {}]},
            pnp: {validFrom: '2026-12-10', validUntil: '2026-12-26', items: [{}, {}]},
          },
        })
      )
    );
    fs.writeFileSync(
      indexPath,
      JSON.stringify(
        makeIndex({
          shops: {
            checkers: {validFrom: '2026-12-10', validUntil: '2026-12-21', itemCount: 3},
            pnp: {validFrom: '2026-12-10', validUntil: '2026-12-26', itemCount: 2},
          },
        })
      )
    );

    const script = path.resolve(process.cwd(), 'scripts/verify-catalogue.mjs');
    const warnRun = spawnSync(
      process.execPath,
      [script, '--master', masterPath, '--index', indexPath, '--today', TODAY],
      {encoding: 'utf8'}
    );
    assert.equal(warnRun.status, 0);
    assert.match(warnRun.stdout, /WARNINGS \(1\)/);

    const strictRun = spawnSync(
      process.execPath,
      [script, '--master', masterPath, '--index', indexPath, '--today', TODAY, '--strict'],
      {encoding: 'utf8'}
    );
    assert.equal(strictRun.status, 1);

    // Introduce an error (older master)
    fs.writeFileSync(
      masterPath,
      JSON.stringify(makeMaster({updated: '2026-12-15'}))
    );
    const errRun = spawnSync(
      process.execPath,
      [script, '--master', masterPath, '--index', indexPath, '--today', TODAY],
      {encoding: 'utf8'}
    );
    assert.equal(errRun.status, 1);
    assert.match(errRun.stdout, /ERRORS \(/);

    const warnOnlyRun = spawnSync(
      process.execPath,
      [script, '--master', masterPath, '--index', indexPath, '--today', TODAY, '--warn-only'],
      {encoding: 'utf8'}
    );
    assert.equal(warnOnlyRun.status, 0);
  } finally {
    fs.rmSync(tmpDir, {recursive: true, force: true});
  }
});

test('historyKey in verify-catalogue matches app priceHistory.ts', () => {
  const samples = [
    'White Star Super Maize Meal 10kg',
    'Coca-Cola Zero Sugar Soft Drink 1.5L',
    'La Roche Posay Anthelios Spf50+ 50ml',
  ];
  for (const name of samples) {
    assert.equal(verifyHistoryKey(name), appHistoryKey(name));
  }
});

test('quality checks flag all 6 categories without mutating prices, and only badPrice/emptyShop block --gate', () => {
  const master = {
    updated: '2026-12-19',
    shops: {
      alpha: {
        validFrom: '2026-11-01',
        validUntil: '2027-02-01', // 92 days (> 6 weeks)
        items: [
          // 1. Implausible item date
          {name: 'Milk 1L', price: 20, validUntil: '2027-03-15'},
          // 2. Multi-buy stored as single item price
          {
            name: 'Chips 120g',
            price: 40,
            multiBuy: {qty: 2, bundlePrice: 40, singlePrice: 25, note: 'Buy 2 for R40'},
          },
          // 3. Unlabelled member/card price
          {name: 'Diapers 96s', price: 200, combo: {note: '20% Off for members'}},
          // 4. Price swing > 60%
          {name: 'Olive Oil 500ml', price: 160},
          // 5a. Missing size
          {name: 'Face Cream', price: 80},
          // 5b. Duplicate product with two prices
          {name: 'Sugar 2kg', price: 45},
          {name: 'Sugar 2kg', price: 65},
          // 2b. Unstructured multi-buy in note
          {name: 'Soda 1L', price: 16, combo: {note: 'Any 3 for R60.00'}},
        ],
      },
      beta: {
        validFrom: '2026-12-15',
        validUntil: '2026-12-26',
        items: [
          {name: 'Zero Price Bread 700g', price: 0},
          {name: 'Bad Text Juice 1L', price: 'TBA'},
        ],
      },
      emptyshop: {
        validFrom: '2026-12-15',
        validUntil: '2026-12-26',
        items: [],
      },
    },
  };
  const index = {
    updated: '2026-12-19',
    shops: {
      alpha: {validFrom: '2026-11-01', validUntil: '2027-02-01', itemCount: 8},
      beta: {validFrom: '2026-12-15', validUntil: '2026-12-26', itemCount: 2},
      emptyshop: {validFrom: '2026-12-15', validUntil: '2026-12-26', itemCount: 0},
    },
  };

  // Warning-only subset (alpha only) must PASS --gate
  const alphaOnly = verifyCatalogueData(
    {updated: master.updated, shops: {alpha: master.shops.alpha}},
    {updated: index.updated, shops: {alpha: index.shops.alpha}},
    {
      today: TODAY,
      previousCounts: {alpha: 20}, // 60% drop (> 30%)
      previousPrices: {alpha: {[appHistoryKey('Olive Oil 500ml')]: 40}},
    }
  );
  assert.equal(alphaOnly.deployAllowed, true);
  assert.equal(alphaOnly.blockingErrors.length, 0);
  assert.equal(getVerifyExitCode(alphaOnly, {gate: true}), 0);
  assert.equal(getVerifyExitCode(alphaOnly), 0);
  assert.equal(alphaOnly.quality.alpha.countDropped, true);
  assert.equal(alphaOnly.quality.alpha.counts.badDate, 1);
  assert.equal(alphaOnly.quality.alpha.counts.multiBuyAsSingle, 2);
  assert.equal(alphaOnly.quality.alpha.counts.unlabelledMemberPrice, 1);
  assert.equal(alphaOnly.quality.alpha.counts.priceSwing, 1);
  assert.equal(alphaOnly.quality.alpha.counts.missingSize, 1);
  assert.equal(alphaOnly.quality.alpha.counts.duplicateWithDiffPrices, 1);
  assert.equal(alphaOnly.quality.alpha.counts.badPrice, 0);
  // Ensure no prices were mutated
  assert.equal(master.shops.alpha.items[1].price, 40);
  assert.equal(master.shops.alpha.items[3].price, 160);

  // Full report with zero/unreadable prices and empty shop MUST block --gate
  const full = verifyCatalogueData(master, index, {
    today: TODAY,
    previousCounts: {alpha: 20},
    previousPrices: {alpha: {[appHistoryKey('Olive Oil 500ml')]: 40}},
  });
  assert.equal(full.deployAllowed, false);
  assert.equal(full.blockingErrors.length, 2); // beta badPrice + emptyshop empty
  assert.equal(getVerifyExitCode(full, {gate: true}), 1);
  assert.equal(full.quality.beta.counts.badPrice, 2);
  assert.equal(full.quality.emptyshop.emptyShop, true);

  const md = generateCatalogueMarkdownReport(full);
  assert.match(md, /# Catalogue Quality Report/);
  assert.match(md, /Deploy gate:\*\* BLOCKED/);
  assert.match(md, /Zero Price Bread 700g/);
  assert.match(md, /Bad Text Juice 1L/);
  assert.match(md, /Olive Oil 500ml/);
  assert.match(md, /Dropped by 60%/);
});

test('worst items per shop are capped at 30 in catalogue-report.md', () => {
  const items = Array.from({length: 45}, (_, i) => ({
    name: `Unlabelled Item ${i}`, // missing size
    price: 10 + i,
  }));
  const report = verifyCatalogueData(
    {
      updated: '2026-12-19',
      shops: {shopA: {validFrom: '2026-12-10', validUntil: '2026-12-26', items}},
    },
    {
      updated: '2026-12-19',
      shops: {shopA: {validFrom: '2026-12-10', validUntil: '2026-12-26', itemCount: 45}},
    },
    {today: TODAY}
  );
  assert.equal(report.quality.shopA.counts.missingSize, 45);
  assert.equal(report.quality.shopA.worstItems.length, 30);
  const md = generateCatalogueMarkdownReport(report);
  assert.match(md, /Worst 30 flagged items \(max 30\)/);
});

test('CLI --gate exits 0 for warning-only quality issues and 1 for zero price, empty shop, or master/index mismatch', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gb-verify-gate-'));
  try {
    const masterPath = path.join(tmpDir, 'catalogue.json');
    const indexPath = path.join(tmpDir, 'catalogue-index.json');
    const reportPath = path.join(tmpDir, 'catalogue-report.md');
    const script = path.resolve(process.cwd(), 'scripts/verify-catalogue.mjs');

    // Warning-only (in-sync dates/counts, missing size + >6w span) passes --gate and writes report
    fs.writeFileSync(
      masterPath,
      JSON.stringify({
        updated: '2026-12-18',
        shops: {
          shopA: {validFrom: '2026-12-10', validUntil: '2027-02-20', items: [{name: 'Cream', price: 25}]},
        },
      })
    );
    fs.writeFileSync(
      indexPath,
      JSON.stringify({
        updated: '2026-12-18',
        shops: {
          shopA: {validFrom: '2026-12-10', validUntil: '2027-02-20', itemCount: 1},
        },
      })
    );

    const warnGate = spawnSync(
      process.execPath,
      [script, '--master', masterPath, '--index', indexPath, '--today', TODAY, '--gate', '--report', reportPath],
      {encoding: 'utf8'}
    );
    assert.equal(warnGate.status, 0);
    assert.equal(fs.existsSync(reportPath), true);
    assert.match(fs.readFileSync(reportPath, 'utf8'), /Deploy gate:\*\* PASS/);

    // Mismatched master/index updated date fails --gate
    fs.writeFileSync(
      masterPath,
      JSON.stringify({
        updated: '2026-12-19',
        shops: {
          shopA: {validFrom: '2026-12-10', validUntil: '2027-02-20', items: [{name: 'Cream 250ml', price: 25}]},
        },
      })
    );
    const updatedMismatchGate = spawnSync(
      process.execPath,
      [script, '--master', masterPath, '--index', indexPath, '--today', TODAY, '--gate', '--report', reportPath],
      {encoding: 'utf8'}
    );
    assert.equal(updatedMismatchGate.status, 1);
    assert.match(updatedMismatchGate.stdout, /BLOCKING.*Master updated/i);
    assert.match(fs.readFileSync(reportPath, 'utf8'), /Deploy gate:\*\* BLOCKED/);

    // Mismatched shop count fails --gate
    fs.writeFileSync(
      masterPath,
      JSON.stringify({
        updated: '2026-12-18',
        shops: {
          shopA: {
            validFrom: '2026-12-10',
            validUntil: '2027-02-20',
            items: [
              {name: 'Cream 250ml', price: 25},
              {name: 'Milk 1L', price: 20},
            ],
          },
        },
      })
    );
    const countMismatchGate = spawnSync(
      process.execPath,
      [script, '--master', masterPath, '--index', indexPath, '--today', TODAY, '--gate', '--report', reportPath],
      {encoding: 'utf8'}
    );
    assert.equal(countMismatchGate.status, 1);
    assert.match(countMismatchGate.stdout, /BLOCKING.*item count mismatch/i);

    // Mismatched shop validUntil fails --gate
    fs.writeFileSync(
      masterPath,
      JSON.stringify({
        updated: '2026-12-18',
        shops: {
          shopA: {validFrom: '2026-12-10', validUntil: '2026-12-29', items: [{name: 'Cream 250ml', price: 25}]},
        },
      })
    );
    const validUntilMismatchGate = spawnSync(
      process.execPath,
      [script, '--master', masterPath, '--index', indexPath, '--today', TODAY, '--gate', '--report', reportPath],
      {encoding: 'utf8'}
    );
    assert.equal(validUntilMismatchGate.status, 1);
    assert.match(validUntilMismatchGate.stdout, /BLOCKING.*validUntil mismatch/i);

    // Mismatched shop validFrom fails --gate
    fs.writeFileSync(
      masterPath,
      JSON.stringify({
        updated: '2026-12-18',
        shops: {
          shopA: {validFrom: '2026-12-12', validUntil: '2027-02-20', items: [{name: 'Cream 250ml', price: 25}]},
        },
      })
    );
    const validFromMismatchGate = spawnSync(
      process.execPath,
      [script, '--master', masterPath, '--index', indexPath, '--today', TODAY, '--gate', '--report', reportPath],
      {encoding: 'utf8'}
    );
    assert.equal(validFromMismatchGate.status, 1);
    assert.match(validFromMismatchGate.stdout, /BLOCKING.*validFrom mismatch/i);

    // Shop in master but missing from index fails --gate
    fs.writeFileSync(
      masterPath,
      JSON.stringify({
        updated: '2026-12-18',
        shops: {
          shopA: {validFrom: '2026-12-10', validUntil: '2027-02-20', items: [{name: 'Cream 250ml', price: 25}]},
          shopB: {validFrom: '2026-12-10', validUntil: '2026-12-26', items: [{name: 'Bread 700g', price: 18}]},
        },
      })
    );
    const missingInIndexGate = spawnSync(
      process.execPath,
      [script, '--master', masterPath, '--index', indexPath, '--today', TODAY, '--gate', '--report', reportPath],
      {encoding: 'utf8'}
    );
    assert.equal(missingInIndexGate.status, 1);
    assert.match(missingInIndexGate.stdout, /BLOCKING.*shopB.*missing from catalogue-index\.json/i);

    // Zero price fails --gate
    fs.writeFileSync(
      masterPath,
      JSON.stringify({
        updated: '2026-12-18',
        shops: {
          shopA: {validFrom: '2026-12-10', validUntil: '2026-12-26', items: [{name: 'Milk 1L', price: 0}]},
        },
      })
    );
    fs.writeFileSync(
      indexPath,
      JSON.stringify({
        updated: '2026-12-18',
        shops: {
          shopA: {validFrom: '2026-12-10', validUntil: '2026-12-26', itemCount: 1},
        },
      })
    );
    const badPriceGate = spawnSync(
      process.execPath,
      [script, '--master', masterPath, '--index', indexPath, '--today', TODAY, '--gate', '--report', reportPath],
      {encoding: 'utf8'}
    );
    assert.equal(badPriceGate.status, 1);
    assert.match(badPriceGate.stdout, /BLOCKING ERRORS/);
    assert.match(fs.readFileSync(reportPath, 'utf8'), /Deploy gate:\*\* BLOCKED/);
  } finally {
    fs.rmSync(tmpDir, {recursive: true, force: true});
  }
});

test('intentional Makro 2027-02-07 promo date skips span warning while other long dates still warn', () => {
  assert.deepEqual(INTENTIONAL_LONG_PROMO_DATES.makro, ['2027-02-07']);
  assert.equal(isIntentionalLongPromoDate('makro', '2027-02-07'), true);
  assert.equal(isIntentionalLongPromoDate('makro', '2027-03-15'), false);
  assert.equal(isIntentionalLongPromoDate('checkers', '2027-02-07'), false);

  const report = verifyCatalogueData(
    {
      updated: '2026-12-25',
      shops: {
        makro: {
          validFrom: '2026-12-09',
          validUntil: '2026-12-28',
          items: [
            {name: 'Back to School File A4 1 pack', price: 49.95, validUntil: '2027-02-07'}, // allowed
            {name: 'Unexpected Long Item 1L', price: 29.95, validUntil: '2027-03-15'}, // flagged
          ],
        },
        checkers: {
          validFrom: '2026-12-09',
          validUntil: '2026-12-27',
          items: [
            {name: 'Checkers Item 1L', price: 25.0, validUntil: '2027-02-07'}, // NOT allowlisted for checkers
          ],
        },
      },
    },
    {
      updated: '2026-12-25',
      shops: {
        makro: {validFrom: '2026-12-09', validUntil: '2026-12-28', itemCount: 2},
        checkers: {validFrom: '2026-12-09', validUntil: '2026-12-27', itemCount: 1},
      },
    },
    {today: '2026-12-25'}
  );

  assert.equal(report.quality.makro.counts.badDate, 1);
  assert.equal(report.quality.makro.worstItems.some((w) => w.name === 'Back to School File A4 1 pack'), false);
  assert.equal(report.quality.makro.worstItems.some((w) => w.name === 'Unexpected Long Item 1L'), true);
  assert.equal(report.quality.checkers.counts.badDate, 1);

  const md = generateCatalogueMarkdownReport(report);
  assert.match(md, /Approved extended promo date\(s\):.*2027-02-07/);
});
