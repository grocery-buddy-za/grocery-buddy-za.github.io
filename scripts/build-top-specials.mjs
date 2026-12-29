import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const TARGET_TOTAL = 200;
const PER_STORE_TARGET = 28;

const STAPLE_RE =
  /\b(milk|bread|egg|eggs|oil|sunflower|rice|maize|pap|sugar|flour|butter|margarine|cheese|yoghurt|yogurt|chicken|beef|mince|boerewors|polony|sausage|bacon|tuna|pilchards|beans|potato|potatoes|onion|onions|tomato|tomatoes|banana|bananas|apple|apples|orange|oranges|coffee|tea|rooibos|juice|water|coke|cola|pasta|spaghetti|macaroni|oats|cereal|detergent|washing|dish|soap|toilet\s*paper|toothpaste|nappies|diapers)\b/i;

function getJhbTodayIso(nowMs = Date.now()) {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Africa/Johannesburg',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date(nowMs));
  } catch {
    return new Date(nowMs).toISOString().slice(0, 10);
  }
}

function isShopExpired(validUntil, todayIso) {
  if (!validUntil || typeof validUntil !== 'string') return false;
  const iso = validUntil.trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
  return iso < todayIso;
}

function makeSimpleBrandKey(raw) {
  return String(raw || '')
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[^\w\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 68);
}

function isUsableImageUrl(url) {
  if (!url || typeof url !== 'string') return false;
  const t = url.trim();
  if (!t) return false;
  if (/^https?:\/\//i.test(t) || t.startsWith('/')) return true;
  return /\.(?:webp|png|jpe?g|gif|avif|svg)(?:[?#].*)?$/i.test(t);
}

function resolveEmbeddedImage(row, storeKey, imageLookup) {
  const meta = row[5];
  if (meta?.iw && isUsableImageUrl(meta.iw)) return meta.iw;
  if (meta?.iu && isUsableImageUrl(meta.iu)) return meta.iu;
  if (meta?.i && isUsableImageUrl(meta.i)) return meta.i;
  if (!imageLookup) return null;

  const exactKey = `${storeKey}:${String(row[3] || '').toLowerCase().trim()}`;
  const exactUrl = imageLookup.exactByStore?.[storeKey]?.[exactKey];
  if (exactUrl && isUsableImageUrl(exactUrl)) return exactUrl;

  const brandKey = makeSimpleBrandKey(row[3]);
  const brandUrl = brandKey ? imageLookup.brand?.[brandKey] : null;
  if (brandUrl && isUsableImageUrl(brandUrl)) return brandUrl;

  return null;
}

function scoreRow(row, todayIso, resolvedImage) {
  const [, , , name, price, meta] = row;
  if (!name || !Number.isFinite(price) || price <= 0) return -1;
  if (meta?.vu && isShopExpired(meta.vu, todayIso)) return -1;
  let score = 0;
  const rp = Number(meta?.rp) || 0;
  if (rp > price) {
    const pct = (rp - price) / rp;
    score += 30 + Math.min(35, Math.round(pct * 60));
  }
  if (typeof meta?.cp === 'number' && meta.cp > 0 && meta.cp < price) {
    score += 22;
  }
  if (meta?.cn) score += 10;
  if (meta?.m) score += 12;
  if (resolvedImage || meta?.i || meta?.iw || meta?.iu) score += 28;
  if (STAPLE_RE.test(name)) score += 28;
  // Prefer everyday affordable specials over R15,000 TVs on the home screen
  if (price >= 10 && price <= 250) score += 12;
  else if (price > 800) score -= 20;
  return score;
}

export function buildTopSpecialsPayload(indexPayload, nowMs = Date.now(), imageLookup = null) {
  const todayIso = getJhbTodayIso(nowMs);
  const stores = indexPayload.stores || [];
  const categories = indexPayload.categories || [];
  const shops = indexPayload.shops || {};
  const rows = Array.isArray(indexPayload.rows) ? indexPayload.rows : [];

  const buckets = new Map();
  for (let sIdx = 0; sIdx < stores.length; sIdx++) {
    buckets.set(sIdx, []);
  }

  for (const row of rows) {
    if (!Array.isArray(row) || row.length < 5) continue;
    const sIdx = row[0];
    const bucket = buckets.get(sIdx);
    if (!bucket) continue;
    const storeKey = stores[sIdx];
    const shopMeta = shops[storeKey];
    const effectiveValidUntil = row[5]?.vu || shopMeta?.validUntil;
    if (effectiveValidUntil && isShopExpired(effectiveValidUntil, todayIso)) continue;
    const resolvedImage = resolveEmbeddedImage(row, storeKey, imageLookup);
    const score = scoreRow(row, todayIso, resolvedImage);
    if (score < 0) continue;
    bucket.push({row, score, resolvedImage});
  }

  const selected = [];
  const seenKeys = new Set();

  for (const [, bucket] of buckets) {
    bucket.sort((a, b) => b.score - a.score || a.row[4] - b.row[4]);
    let picked = 0;
    const usedNames = new Set();
    for (const entry of bucket) {
      if (picked >= PER_STORE_TARGET) break;
      const nameKey = String(entry.row[3] || '').toLowerCase().trim();
      const dedupeKey = `${entry.row[0]}:${nameKey}`;
      if (!nameKey || usedNames.has(nameKey) || seenKeys.has(dedupeKey)) continue;
      usedNames.add(nameKey);
      seenKeys.add(dedupeKey);
      selected.push(entry);
      picked += 1;
    }
  }

  selected.sort((a, b) => b.score - a.score);
  let embeddedImagesCount = 0;
  const finalRows = selected.slice(0, TARGET_TOTAL).map((entry) => {
    const row = entry.row.slice();
    const meta = row[5] && typeof row[5] === 'object' ? {...row[5]} : {};
    if (entry.resolvedImage) {
      if (!meta.iw && !meta.iu) {
        meta.iw = entry.resolvedImage;
      }
      embeddedImagesCount += 1;
    }
    row[5] = meta;
    return row;
  });

  // Re-index categoryCounts for the partial payload while keeping full shop itemCount intact
  const categoryCounts = {};
  for (const row of finalRows) {
    const cat = categories[row[2]] || 'other';
    categoryCounts[cat] = (categoryCounts[cat] || 0) + 1;
  }

  return {
    v: indexPayload.v || 13,
    updated: indexPayload.updated || todayIso,
    totalItems: indexPayload.totalItems || rows.length,
    isPartial: true,
    embeddedImagesCount,
    shops,
    categoryCounts,
    stores,
    categories,
    ...(Array.isArray(indexPayload.aisles) ? {aisles: indexPayload.aisles} : {}),
    rows: finalRows,
  };
}

async function loadImageLookup(publicDir, stores) {
  const exactByStore = {};
  for (const storeKey of stores) {
    try {
      const raw = await fs.readFile(path.join(publicDir, `product-images-${storeKey}.json`), 'utf8');
      const parsed = JSON.parse(raw);
      if (parsed?.exact && typeof parsed.exact === 'object') {
        exactByStore[storeKey] = parsed.exact;
      }
    } catch {
      // Optional manifest
    }
  }
  let brand = {};
  try {
    const raw = await fs.readFile(path.join(publicDir, 'product-images-brand.json'), 'utf8');
    const parsed = JSON.parse(raw);
    if (parsed?.brand && typeof parsed.brand === 'object') {
      brand = parsed.brand;
    }
  } catch {
    // Optional brand manifest
  }
  return {exactByStore, brand};
}

async function main() {
  const publicDir = path.join(ROOT, 'public');
  const indexPath = path.join(publicDir, 'catalogue-index.json');
  const outPath = path.join(publicDir, 'catalogue-top.json');
  const raw = await fs.readFile(indexPath, 'utf8');
  const indexPayload = JSON.parse(raw);
  const imageLookup = await loadImageLookup(publicDir, indexPayload.stores || []);
  const topPayload = buildTopSpecialsPayload(indexPayload, Date.now(), imageLookup);
  const json = JSON.stringify(topPayload);
  await fs.writeFile(outPath, json);
  console.log(
    `Built public/catalogue-top.json (${topPayload.rows.length} specials of ${topPayload.totalItems} total, ${topPayload.embeddedImagesCount} embedded photos, ${(Buffer.byteLength(json) / 1024).toFixed(1)} KB raw)`
  );
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
