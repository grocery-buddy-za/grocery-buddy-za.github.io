import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

export const EXPIRY_WARNING_DAYS = 3;

export function getJhbTodayIso(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Johannesburg',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const year = parts.find((p) => p.type === 'year')?.value ?? '1970';
  const month = parts.find((p) => p.type === 'month')?.value ?? '01';
  const day = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${year}-${month}-${day}`;
}

function parseIsoDayMs(isoDate) {
  if (typeof isoDate !== 'string') return null;
  const match = isoDate.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return null;
  const ms = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return Number.isFinite(ms) ? ms : null;
}

export function computeDaysLeft(validUntil, todayIso = getJhbTodayIso()) {
  const targetMs = parseIsoDayMs(validUntil);
  const todayMs = parseIsoDayMs(todayIso);
  if (targetMs === null || todayMs === null) return null;
  return Math.round((targetMs - todayMs) / 86_400_000);
}

function parseComparableTimestamp(value) {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  const dateOnly = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (dateOnly) {
    return Date.UTC(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3]));
  }
  const ms = Date.parse(trimmed);
  return Number.isFinite(ms) ? ms : null;
}

export function verifyCatalogueData(master, index, options = {}) {
  const today = options.today || getJhbTodayIso();
  const expiryWarningDays =
    typeof options.expiryWarningDays === 'number'
      ? options.expiryWarningDays
      : EXPIRY_WARNING_DAYS;

  const masterShops = master?.shops && typeof master.shops === 'object' ? master.shops : {};
  const indexShops = index?.shops && typeof index.shops === 'object' ? index.shops : {};

  const masterUpdated = typeof master?.updated === 'string' ? master.updated.trim() : '';
  const indexUpdated = typeof index?.updated === 'string' ? index.updated.trim() : '';

  const errors = [];
  const warnings = [];
  const rows = [];

  const masterUpdatedMs = parseComparableTimestamp(masterUpdated);
  const indexUpdatedMs = parseComparableTimestamp(indexUpdated);
  if (masterUpdatedMs !== null && indexUpdatedMs !== null && masterUpdatedMs < indexUpdatedMs) {
    errors.push(
      `Master updated (${masterUpdated}) is older than index updated (${indexUpdated}).`
    );
  }

  const indexKeys = Object.keys(indexShops);
  const masterKeys = Object.keys(masterShops);
  const allShopKeys = [...indexKeys, ...masterKeys.filter((k) => !(k in indexShops))];

  for (const shop of allShopKeys) {
    const inIndex = Object.prototype.hasOwnProperty.call(indexShops, shop);
    const inMaster = Object.prototype.hasOwnProperty.call(masterShops, shop);
    const indexMeta = inIndex ? indexShops[shop] : null;
    const masterMeta = inMaster ? masterShops[shop] : null;

    const indexItems =
      inIndex && typeof indexMeta?.itemCount === 'number' ? indexMeta.itemCount : inIndex ? 0 : null;
    const masterItems =
      inMaster && Array.isArray(masterMeta?.items) ? masterMeta.items.length : inMaster ? 0 : null;

    const validFrom =
      (typeof indexMeta?.validFrom === 'string' && indexMeta.validFrom.trim()) ||
      (typeof masterMeta?.validFrom === 'string' && masterMeta.validFrom.trim()) ||
      '';
    const validUntil =
      (typeof indexMeta?.validUntil === 'string' && indexMeta.validUntil.trim()) ||
      (typeof masterMeta?.validUntil === 'string' && masterMeta.validUntil.trim()) ||
      '';

    const daysLeft = computeDaysLeft(validUntil, today);
    let status = 'ok';

    if (inIndex && !inMaster) {
      status = 'error';
      errors.push(`Shop "${shop}" is in catalogue-index.json but missing from catalogue.json.`);
    } else if (inIndex && inMaster && masterItems !== indexItems) {
      status = 'error';
      errors.push(
        `Shop "${shop}" item count mismatch: master has ${masterItems}, index has ${indexItems}.`
      );
    }

    if (daysLeft === null) {
      if (status === 'ok') status = 'warning';
      warnings.push(`Shop "${shop}" is missing a valid YYYY-MM-DD validUntil date.`);
    } else if (daysLeft < 0) {
      if (status === 'ok') status = 'warning';
      warnings.push(
        `Shop "${shop}" expired ${Math.abs(daysLeft)} day${Math.abs(daysLeft) === 1 ? '' : 's'} ago (${validUntil}).`
      );
    } else if (daysLeft <= expiryWarningDays) {
      if (status === 'ok') status = 'warning';
      warnings.push(
        daysLeft === 0
          ? `Shop "${shop}" expires today (${validUntil}).`
          : `Shop "${shop}" expires in ${daysLeft} day${daysLeft === 1 ? '' : 's'} (${validUntil}).`
      );
    }

    rows.push({
      shop,
      items: indexItems !== null ? indexItems : (masterItems ?? 0),
      masterItems,
      indexItems,
      validFrom,
      validUntil,
      daysLeft,
      status,
    });
  }

  return {
    today,
    masterUpdated,
    indexUpdated,
    expiryWarningDays,
    rows,
    errors,
    warnings,
    ok: errors.length === 0,
  };
}

export function getVerifyExitCode(report, options = {}) {
  if (options.warnOnly) return 0;
  if (report.errors.length > 0) return 1;
  if (options.strict && report.warnings.length > 0) return 1;
  return 0;
}

export function formatCatalogueReport(report) {
  const lines = [];
  lines.push(
    `Catalogue sync check (today ${report.today} JHB) | master: ${report.masterUpdated || 'unknown'} | index: ${report.indexUpdated || 'unknown'}`
  );
  lines.push(
    `${'Shop'.padEnd(13)} ${'Items'.padStart(7)}  ${'validFrom'.padEnd(10)}  ${'validUntil'.padEnd(10)}  ${'Days left'.padStart(9)}  Status`
  );
  lines.push('-'.repeat(72));

  for (const row of report.rows) {
    const daysText =
      row.daysLeft === null
        ? 'unknown'
        : row.daysLeft < 0
          ? `${row.daysLeft} (exp)`
          : String(row.daysLeft);
    const statusText =
      row.status === 'error'
        ? 'ERROR'
        : row.status === 'warning'
          ? 'WARN'
          : 'OK';
    lines.push(
      `${row.shop.padEnd(13)} ${String(row.items).padStart(7)}  ${(row.validFrom || '—').padEnd(10)}  ${(row.validUntil || '—').padEnd(10)}  ${daysText.padStart(9)}  ${statusText}`
    );
  }

  if (report.errors.length > 0) {
    lines.push('');
    lines.push(`ERRORS (${report.errors.length}):`);
    for (const err of report.errors) {
      lines.push(`  - ${err}`);
    }
  }

  if (report.warnings.length > 0) {
    lines.push('');
    lines.push(`WARNINGS (${report.warnings.length}):`);
    for (const warn of report.warnings) {
      lines.push(`  - ${warn}`);
    }
  }

  if (report.errors.length === 0 && report.warnings.length === 0) {
    lines.push('');
    lines.push('All shops are in sync and not expiring soon.');
  }

  return lines.join('\n');
}

export function verifyCatalogueFiles(options = {}) {
  const masterPath = options.masterPath || path.join(ROOT, 'public/catalogue.json');
  const indexPath = options.indexPath || path.join(ROOT, 'public/catalogue-index.json');
  const master = JSON.parse(fs.readFileSync(masterPath, 'utf8'));
  const index = JSON.parse(fs.readFileSync(indexPath, 'utf8'));
  return verifyCatalogueData(master, index, {
    today: options.today,
    expiryWarningDays: options.expiryWarningDays,
  });
}

function parseCliArgs(argv) {
  let strict = false;
  let warnOnly = false;
  let masterPath;
  let indexPath;
  let today;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--strict') strict = true;
    else if (arg === '--warn-only') warnOnly = true;
    else if (arg === '--master' && argv[i + 1]) masterPath = argv[++i];
    else if (arg === '--index' && argv[i + 1]) indexPath = argv[++i];
    else if (arg === '--today' && argv[i + 1]) today = argv[++i];
  }
  return {strict, warnOnly, masterPath, indexPath, today};
}

function runCli() {
  const args = parseCliArgs(process.argv.slice(2));
  try {
    const report = verifyCatalogueFiles({
      masterPath: args.masterPath,
      indexPath: args.indexPath,
      today: args.today,
    });
    console.log(formatCatalogueReport(report));
    const code = getVerifyExitCode(report, {
      strict: args.strict,
      warnOnly: args.warnOnly,
    });
    if (code !== 0) {
      process.exitCode = code;
    }
  } catch (err) {
    console.error(
      `Catalogue verification failed: ${err instanceof Error ? err.message : String(err)}`
    );
    if (!args.warnOnly) {
      process.exitCode = 1;
    }
  }
}

const isMain =
  typeof process.argv[1] === 'string' &&
  path.basename(process.argv[1]) === 'verify-catalogue.mjs' &&
  path.resolve(process.argv[1]) === __filename;

if (isMain) {
  runCli();
}
