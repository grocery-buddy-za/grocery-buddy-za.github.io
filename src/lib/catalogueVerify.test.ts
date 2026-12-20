import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  computeDaysLeft,
  formatCatalogueReport,
  getVerifyExitCode,
  verifyCatalogueData,
} from '../../scripts/verify-catalogue.mjs';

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
