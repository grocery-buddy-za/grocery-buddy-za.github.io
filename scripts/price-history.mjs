#!/usr/bin/env node
/**
 * Updates rolling tracked lowest prices from the split catalogue files:
 *   Reads:  public/catalogue-index.json and public/catalogue-cat-*.json
 *   Writes: price-history-state/state.json (rolling state)
 *           public/price-history/latest.json (lowest prices used by price-drop alerts)
 *           public/price-history/index.json (summary metadata)
 */
import fs from 'fs/promises';
import path from 'path';

const ROOT = process.cwd();
const PUBLIC_DIR = path.join(ROOT, 'public');
const STATE_DIR = path.join(ROOT, 'price-history-state');
const STATE_PATH = path.join(STATE_DIR, 'state.json');
const OUT_DIR = path.join(PUBLIC_DIR, 'price-history');
const LATEST_PATH = path.join(OUT_DIR, 'latest.json');
const INDEX_PATH = path.join(OUT_DIR, 'index.json');
const MAX_SNAPSHOTS = 12;

function normalizeKey(raw) {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function round2(n) {
  return Math.round(n * 100) / 100;
}

async function readJsonSafe(filePath, fallback) {
  try {
    const raw = await fs.readFile(filePath, 'utf8');
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

async function main() {
  const indexData = await readJsonSafe(path.join(PUBLIC_DIR, 'catalogue-index.json'), null);
  const entries = await fs.readdir(PUBLIC_DIR);
  const chunkFiles = entries.filter((f) => /^catalogue-cat-[a-z]+\.json$/i.test(f)).sort();

  if (chunkFiles.length === 0) {
    console.error('[price-history] No catalogue-cat-*.json files found in public/.');
    process.exit(1);
  }

  const todayIso =
    (typeof indexData?.updatedAt === 'string' && indexData.updatedAt.slice(0, 10)) ||
    new Date().toISOString().slice(0, 10);

  const prevState = await readJsonSafe(STATE_PATH, {version: 1, updatedAt: null, items: {}});
  const items =
    prevState && typeof prevState.items === 'object' && prevState.items !== null
      ? prevState.items
      : {};

  let seenCount = 0;
  let newLowCount = 0;

  for (const file of chunkFiles) {
    const data = await readJsonSafe(path.join(PUBLIC_DIR, file), {items: []});
    const list = Array.isArray(data?.items) ? data.items : [];
    for (const raw of list) {
      const id = typeof raw?.id === 'string' ? raw.id.trim() : '';
      const name = typeof raw?.name === 'string' ? raw.name.trim() : '';
      const store = typeof raw?.store === 'string' ? raw.store.trim() : '';
      const price = Number(raw?.price);
      if (!id || !name || !Number.isFinite(price) || price <= 0) continue;

      seenCount += 1;
      const roundedPrice = round2(price);
      const existing = items[id];

      if (!existing || typeof existing !== 'object') {
        items[id] = {
          name,
          store,
          lowest: roundedPrice,
          latest: roundedPrice,
          lastSeen: todayIso,
          snapshots: [{d: todayIso, p: roundedPrice}],
        };
      } else {
        const prevLow = Number(existing.lowest);
        const isNewLow = !Number.isFinite(prevLow) || roundedPrice < prevLow;
        if (isNewLow) newLowCount += 1;
        const lowest = Number.isFinite(prevLow) ? Math.min(prevLow, roundedPrice) : roundedPrice;
        const snaps = Array.isArray(existing.snapshots) ? existing.snapshots.slice() : [];
        const lastSnap = snaps[snaps.length - 1];
        if (!lastSnap || lastSnap.d !== todayIso || lastSnap.p !== roundedPrice) {
          if (lastSnap && lastSnap.d === todayIso) {
            snaps[snaps.length - 1] = {d: todayIso, p: roundedPrice};
          } else {
            snaps.push({d: todayIso, p: roundedPrice});
          }
        }
        items[id] = {
          name,
          store,
          lowest: round2(lowest),
          latest: roundedPrice,
          lastSeen: todayIso,
          snapshots: snaps.slice(-MAX_SNAPSHOTS),
        };
      }
    }
  }

  const lowestByKey = {};
  for (const [id, entry] of Object.entries(items)) {
    const low = Number(entry?.lowest);
    if (!Number.isFinite(low) || low <= 0) continue;
    lowestByKey[normalizeKey(id)] = round2(low);
    const nameKey = normalizeKey(entry?.name);
    if (nameKey) {
      const prev = lowestByKey[nameKey];
      lowestByKey[nameKey] = prev !== undefined ? Math.min(prev, round2(low)) : round2(low);
    }
  }

  const nextState = {
    version: 1,
    updatedAt: todayIso,
    itemCount: Object.keys(items).length,
    items,
  };
  const latestPayload = {
    version: 1,
    updatedAt: todayIso,
    itemCount: Object.keys(items).length,
    lowestByKey,
  };
  const indexPayload = {
    version: 1,
    updatedAt: todayIso,
    trackedItems: Object.keys(items).length,
    chunksProcessed: chunkFiles.length,
    itemsSeenInRun: seenCount,
    newLowsInRun: newLowCount,
  };

  await fs.mkdir(STATE_DIR, {recursive: true});
  await fs.mkdir(OUT_DIR, {recursive: true});
  await fs.writeFile(STATE_PATH, JSON.stringify(nextState), 'utf8');
  await fs.writeFile(LATEST_PATH, JSON.stringify(latestPayload), 'utf8');
  await fs.writeFile(INDEX_PATH, JSON.stringify(indexPayload, null, 2), 'utf8');

  console.log(
    `[price-history] Tracked ${indexPayload.trackedItems} items (${seenCount} seen, ${newLowCount} new lows) for ${todayIso}.`
  );
}

main().catch((err) => {
  console.error('[price-history] Failed:', err);
  process.exit(1);
});
