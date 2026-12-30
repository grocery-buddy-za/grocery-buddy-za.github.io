import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {isIntentionalLongPromoDate} from './verify-catalogue.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

export const CATALOGUE_SHOPS = [
  'checkers',
  'pnp',
  'shoprite',
  'spar',
  'woolworths',
  'makro',
  'dischem',
  'clicks',
  'takealot',
];

export const DEFAULT_SHOPS_DIR = path.join(ROOT, 'data', 'catalogue');
export const DEFAULT_OUT_PATH = path.join(ROOT, 'public', 'catalogue.json');
export const EIGHT_WEEKS_DAYS = 56;

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

function parseStrictIsoDateMs(value) {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  const match = trimmed.match(ISO_DATE_RE);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const ms = Date.UTC(year, month - 1, day);
  const check = new Date(ms);
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  return Number.isFinite(ms) ? ms : null;
}

function parseItemPrice(rawPrice) {
  if (typeof rawPrice === 'number') {
    return Number.isFinite(rawPrice) ? rawPrice : NaN;
  }
  if (typeof rawPrice === 'string') {
    const cleaned = rawPrice.trim();
    if (!cleaned) return NaN;
    const normalized = cleaned.replace(/^R\s*/i, '').replace(/,/g, '').trim();
    if (!/^-?\d+(?:\.\d+)?$/.test(normalized)) return NaN;
    const parsed = Number(normalized);
    return Number.isFinite(parsed) ? parsed : NaN;
  }
  return NaN;
}

function spanDays(fromIso, toIso) {
  const fromMs = parseStrictIsoDateMs(fromIso);
  const toMs = parseStrictIsoDateMs(toIso);
  if (fromMs === null || toMs === null) return null;
  return Math.round((toMs - fromMs) / 86_400_000);
}

/**
 * Validates a parsed per-shop catalogue object ({ validFrom, validUntil, items }).
 * Never mutates prices, dates, or item fields.
 * Blocking errors always name the shop. Dates beyond 8 weeks (56 days) emit
 * warnings unless allowlisted by isIntentionalLongPromoDate.
 */
export function validateShopCatalogueObject(shop, parsed, options = {}) {
  const maxSpanDays =
    typeof options.maxSpanDays === 'number' ? options.maxSpanDays : EIGHT_WEEKS_DAYS;
  const errors = [];
  const warnings = [];

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    errors.push(`Shop "${shop}": file must contain a JSON object with validFrom, validUntil, and items.`);
    return {ok: false, errors, warnings, data: null};
  }

  const validFromRaw = parsed.validFrom;
  const validUntilRaw = parsed.validUntil;
  const validFrom = typeof validFromRaw === 'string' ? validFromRaw.trim() : '';
  const validUntil = typeof validUntilRaw === 'string' ? validUntilRaw.trim() : '';
  const fromMs = parseStrictIsoDateMs(validFrom);
  const untilMs = parseStrictIsoDateMs(validUntil);

  if (fromMs === null) {
    errors.push(`Shop "${shop}": missing or invalid validFrom date (${JSON.stringify(validFromRaw)}). Expected YYYY-MM-DD.`);
  }
  if (untilMs === null) {
    errors.push(`Shop "${shop}": missing or invalid validUntil date (${JSON.stringify(validUntilRaw)}). Expected YYYY-MM-DD.`);
  }
  if (fromMs !== null && untilMs !== null) {
    const days = Math.round((untilMs - fromMs) / 86_400_000);
    if (days < 0) {
      errors.push(`Shop "${shop}": validUntil (${validUntil}) is before validFrom (${validFrom}).`);
    } else if (days > maxSpanDays && !isIntentionalLongPromoDate(shop, validUntil)) {
      warnings.push(
        `Shop "${shop}": specials run ${days} days (${validFrom} to ${validUntil}, over ${maxSpanDays}d / 8 weeks).`
      );
    }
  }

  if (!Array.isArray(parsed.items)) {
    errors.push(`Shop "${shop}": "items" must be an array.`);
    return {ok: false, errors, warnings, data: null};
  }
  if (parsed.items.length === 0) {
    errors.push(`Shop "${shop}": file is empty (0 items).`);
    return {ok: false, errors, warnings, data: null};
  }

  const maxListedBadItems = 10;
  let badPriceCount = 0;
  const badPriceSamples = [];
  let badItemDateCount = 0;
  const badItemDateSamples = [];
  let longItemDateCount = 0;
  const longItemDates = new Set();

  for (let i = 0; i < parsed.items.length; i++) {
    const item = parsed.items[i];
    let rawPrice;
    let itemName = `#${i}`;
    let itemValidUntil = '';

    if (Array.isArray(item)) {
      itemName = String(item[0] ?? '').trim() || `#${i}`;
      rawPrice = item[1];
    } else if (item && typeof item === 'object') {
      itemName = String(item.name ?? '').trim() || `#${i}`;
      rawPrice = item.price;
      if (typeof item.validUntil === 'string' && item.validUntil.trim()) {
        itemValidUntil = item.validUntil.trim();
      } else if (item.validUntil !== undefined && item.validUntil !== null && item.validUntil !== '') {
        badItemDateCount++;
        if (badItemDateSamples.length < maxListedBadItems) {
          badItemDateSamples.push(`${itemName} (${JSON.stringify(item.validUntil)})`);
        }
      }
    } else {
      badPriceCount++;
      if (badPriceSamples.length < maxListedBadItems) {
        badPriceSamples.push(`#${i} (unreadable entry)`);
      }
      continue;
    }

    const price = parseItemPrice(rawPrice);
    if (!Number.isFinite(price) || price <= 0) {
      badPriceCount++;
      if (badPriceSamples.length < maxListedBadItems) {
        const display =
          rawPrice === undefined || rawPrice === null || String(rawPrice).trim() === ''
            ? 'missing'
            : String(rawPrice);
        badPriceSamples.push(`${itemName} (${display})`);
      }
    }

    if (itemValidUntil) {
      const ivuMs = parseStrictIsoDateMs(itemValidUntil);
      if (ivuMs === null) {
        badItemDateCount++;
        if (badItemDateSamples.length < maxListedBadItems) {
          badItemDateSamples.push(`${itemName} (invalid ${itemValidUntil})`);
        }
      } else if (fromMs !== null) {
        const itemSpan = spanDays(validFrom, itemValidUntil);
        if (itemSpan !== null && itemSpan < 0) {
          badItemDateCount++;
          if (badItemDateSamples.length < maxListedBadItems) {
            badItemDateSamples.push(`${itemName} (${itemValidUntil} before ${validFrom})`);
          }
        } else if (itemSpan !== null && itemSpan > maxSpanDays && !isIntentionalLongPromoDate(shop, itemValidUntil)) {
          longItemDateCount++;
          longItemDates.add(itemValidUntil);
        }
      }
    }
  }

  if (badPriceCount > 0) {
    errors.push(
      `Shop "${shop}": has ${badPriceCount} item${badPriceCount === 1 ? '' : 's'} with zero, negative, missing, or unreadable price (${badPriceSamples.join(', ')}${badPriceCount > badPriceSamples.length ? ', ...' : ''}).`
    );
  }

  if (badItemDateCount > 0) {
    errors.push(
      `Shop "${shop}": has ${badItemDateCount} item${badItemDateCount === 1 ? '' : 's'} with invalid validUntil or end date before validFrom (${badItemDateSamples.join(', ')}${badItemDateCount > badItemDateSamples.length ? ', ...' : ''}).`
    );
  }

  if (longItemDateCount > 0) {
    const sampleDates = [...longItemDates].sort().slice(0, 5).join(', ');
    warnings.push(
      `Shop "${shop}": ${longItemDateCount} item${longItemDateCount === 1 ? '' : 's'} run over ${maxSpanDays}d / 8 weeks (${sampleDates}${longItemDates.size > 5 ? ', ...' : ''}).`
    );
  }

  if (errors.length > 0) {
    return {ok: false, errors, warnings, data: null};
  }

  return {
    ok: true,
    errors: [],
    warnings,
    data: {
      validFrom,
      validUntil,
      items: parsed.items,
    },
  };
}

/**
 * Parses and validates raw JSON text for a single shop catalogue file.
 */
export function validateShopCatalogueFile(shop, rawText, options = {}) {
  let parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      errors: [`Shop "${shop}": broken JSON (${detail}).`],
      warnings: [],
      data: null,
    };
  }
  return validateShopCatalogueObject(shop, parsed, options);
}

function readExistingMaster(filePath) {
  try {
    if (!filePath || !fs.existsSync(filePath)) return null;
    const existing = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    return existing && typeof existing === 'object' ? existing : null;
  } catch {
    // Ignore unreadable existing master file.
    return null;
  }
}

/**
 * Validates and merges all per-shop catalogue files in `dir` into `outPath`.
 * Missing per-shop files fall back to existing data in `existingMasterPath || outPath` with a warning.
 * Existing files that are invalid always fail and stop the deploy.
 * Never mutates prices, dates, or item fields. Preserves every shop and item key.
 */
export function mergeCatalogueDir(options = {}) {
  const dir = options.dir ? path.resolve(options.dir) : DEFAULT_SHOPS_DIR;
  const outPath = options.outPath ? path.resolve(options.outPath) : DEFAULT_OUT_PATH;
  const existingMasterPath = options.existingMasterPath ? path.resolve(options.existingMasterPath) : outPath;
  const existingMaster = readExistingMaster(existingMasterPath);
  const masterLabel = path.relative(ROOT, existingMasterPath) || existingMasterPath;
  const shopsList = Array.isArray(options.shops) && options.shops.length > 0 ? options.shops : CATALOGUE_SHOPS;
  const checkOnly = Boolean(options.checkOnly);
  const maxSpanDays =
    typeof options.maxSpanDays === 'number' ? options.maxSpanDays : EIGHT_WEEKS_DAYS;

  const errors = [];
  const warnings = [];
  const shops = {};
  const counts = {};
  let totalItems = 0;
  let latestValidFrom = '';

  for (const shop of shopsList) {
    const filePath = path.join(dir, `${shop}.json`);
    if (!fs.existsSync(filePath)) {
      const relPath = path.relative(ROOT, filePath) || filePath;
      const fallbackShop = existingMaster?.shops?.[shop];
      if (fallbackShop && typeof fallbackShop === 'object' && Array.isArray(fallbackShop.items)) {
        warnings.push(
          `Shop "${shop}": missing file ${relPath}; keeping existing data from ${masterLabel} (${fallbackShop.items.length} items).`
        );
        shops[shop] = fallbackShop;
        counts[shop] = fallbackShop.items.length;
        totalItems += fallbackShop.items.length;
        if (typeof fallbackShop.validFrom === 'string' && fallbackShop.validFrom.trim() > latestValidFrom) {
          latestValidFrom = fallbackShop.validFrom.trim();
        }
        continue;
      }
      errors.push(`Shop "${shop}": missing file ${relPath} and no existing data found in ${masterLabel}.`);
      continue;
    }

    let rawText;
    try {
      rawText = fs.readFileSync(filePath, 'utf8');
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err);
      errors.push(`Shop "${shop}": could not read file (${detail}).`);
      continue;
    }

    const result = validateShopCatalogueFile(shop, rawText, {maxSpanDays});
    warnings.push(...result.warnings);
    if (!result.ok) {
      errors.push(...result.errors);
      continue;
    }

    // Preserve extra top-level shop keys if any exist while guaranteeing validFrom, validUntil, items.
    // Strip item-level "image" fields from public/catalogue.json (images are synced into product-images*.json).
    const parsedShop = JSON.parse(rawText);
    const cleanedItems = parsedShop.items.map((item) => {
      if (Array.isArray(item)) {
        return item.length > 4 ? item.slice(0, 4) : item;
      }
      if (item && typeof item === 'object' && 'image' in item) {
        const copy = {...item};
        delete copy.image;
        return copy;
      }
      return item;
    });
    shops[shop] = {...parsedShop, items: cleanedItems};
    counts[shop] = cleanedItems.length;
    totalItems += cleanedItems.length;
    if (result.data.validFrom > latestValidFrom) {
      latestValidFrom = result.data.validFrom;
    }
  }

  if (errors.length > 0) {
    return {
      ok: false,
      errors,
      warnings,
      updated: '',
      totalItems: 0,
      counts,
      outPath,
    };
  }

  const explicitUpdated =
    typeof options.updated === 'string' && parseStrictIsoDateMs(options.updated.trim()) !== null
      ? options.updated.trim()
      : '';
  const existingUpdated =
    typeof existingMaster?.updated === 'string' && parseStrictIsoDateMs(existingMaster.updated.trim()) !== null
      ? existingMaster.updated.trim()
      : '';
  const updated = explicitUpdated || existingUpdated || latestValidFrom;

  const merged = {
    updated,
    shops,
  };

  if (!checkOnly) {
    fs.mkdirSync(path.dirname(outPath), {recursive: true});
    const tmpPath = `${outPath}.tmp-${process.pid}`;
    fs.writeFileSync(tmpPath, JSON.stringify(merged), 'utf8');
    fs.renameSync(tmpPath, outPath);
  }

  return {
    ok: true,
    errors: [],
    warnings,
    updated,
    totalItems,
    counts,
    outPath,
    merged,
  };
}

function parseCliArgs(argv) {
  let dir = DEFAULT_SHOPS_DIR;
  let outPath = DEFAULT_OUT_PATH;
  let checkOnly = false;
  let updated;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--check') checkOnly = true;
    else if (arg === '--dir' && argv[i + 1]) dir = argv[++i];
    else if (arg === '--out' && argv[i + 1]) outPath = argv[++i];
    else if (arg === '--updated' && argv[i + 1]) updated = argv[++i];
  }
  return {dir, outPath, checkOnly, updated};
}

function runCli() {
  const args = parseCliArgs(process.argv.slice(2));
  const result = mergeCatalogueDir({
    dir: args.dir,
    outPath: args.outPath,
    checkOnly: args.checkOnly,
    updated: args.updated,
  });

  if (result.warnings.length > 0) {
    for (const warn of result.warnings) {
      console.warn(`WARN: ${warn}`);
    }
  }

  if (!result.ok) {
    console.error(`Catalogue merge FAILED (${result.errors.length} error${result.errors.length === 1 ? '' : 's'}) — deploy stopped:`);
    for (const err of result.errors) {
      console.error(`  - ${err}`);
    }
    process.exitCode = 1;
    return;
  }

  const action = args.checkOnly ? 'Validated' : 'Merged';
  console.log(
    `${action} ${Object.keys(result.counts).length} shops (${result.totalItems.toLocaleString('en-US')} items, updated ${result.updated})${args.checkOnly ? '' : ` -> ${path.relative(ROOT, result.outPath) || result.outPath}`}`
  );
  for (const [shop, count] of Object.entries(result.counts)) {
    console.log(`  ${shop.padEnd(11)} ${String(count).padStart(7)}`);
  }
}

const isMain =
  typeof process.argv[1] === 'string' &&
  path.basename(process.argv[1]) === 'merge-catalogue.mjs' &&
  path.resolve(process.argv[1]) === __filename;

if (isMain) {
  runCli();
}
