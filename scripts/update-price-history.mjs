/**
 * Append a catalogue snapshot to the price history.
 *
 *   npx tsx scripts/split-catalogue.mjs          # as usual, after updating public/catalogue.json
 *   npx tsx scripts/update-price-history.mjs     # then record today's prices
 *
 * Options: --index <path to catalogue-index.json>  --date YYYY-MM-DD  (defaults: public index, its "updated")
 *
 * State (all items, not served to users):  price-history-state/<store>.json
 * Shipped (only items whose price changed): public/price-history/<store>.json
 * Safe to re-run for the same date: observations for an existing day are replaced, not duplicated.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {historyKey} from '../src/lib/priceHistory.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const arg = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};

const indexPath = path.resolve(ROOT, arg('--index') || 'public/catalogue-index.json');
const stateDir = path.join(ROOT, 'price-history-state');
const outDir = path.join(ROOT, 'public/price-history');

const idx = JSON.parse(await fs.readFile(indexPath, 'utf8'));
const date = arg('--date') || idx.updated;
if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '')) throw new Error(`Bad date: ${date}`);

await fs.mkdir(stateDir, {recursive: true});
await fs.mkdir(outDir, {recursive: true});

// rows: [storeIdx, catIdx, ?, name, price, meta]
const byStore = new Map();
for (const row of idx.rows) {
  const store = idx.stores[row[0]];
  const name = row[3];
  const price = Number(row[4]);
  if (!store || !name || !(price > 0)) continue;
  if (!byStore.has(store)) byStore.set(store, []);
  byStore.get(store).push([historyKey(name), Math.round(price * 100) / 100]);
}

async function readJson(file, fallback) {
  try {
    return JSON.parse(await fs.readFile(file, 'utf8'));
  } catch {
    return fallback;
  }
}

let summary = [];
for (const [store, items] of byStore) {
  const stateFile = path.join(stateDir, `${store}.json`);
  const state = await readJson(stateFile, {v: 1, store, days: [], series: {}});

  let dayIdx = state.days.indexOf(date);
  if (dayIdx === -1) {
    if (state.days.length && date < state.days[state.days.length - 1]) {
      throw new Error(`${store}: ${date} is older than the latest recorded day ${state.days[state.days.length - 1]}`);
    }
    state.days.push(date);
    dayIdx = state.days.length - 1;
  } else {
    // Re-run for the same day: drop that day's points first.
    for (const key of Object.keys(state.series)) {
      const s = state.series[key];
      if (s.length >= 2 && s[s.length - 2] === dayIdx) s.splice(s.length - 2, 2);
      if (s.length === 0) delete state.series[key];
    }
  }

  let changed = 0;
  let added = 0;
  for (const [key, price] of items) {
    const s = state.series[key];
    if (!s) {
      state.series[key] = [dayIdx, price];
      added++;
    } else if (Math.abs(s[s.length - 1] - price) > 0.005) {
      s.push(dayIdx, price);
      changed++;
    }
  }

  await fs.writeFile(stateFile, JSON.stringify(state));

  const shipped = {v: 1, store, days: state.days, series: {}};
  for (const [key, s] of Object.entries(state.series)) {
    if (s.length >= 4) shipped.series[key] = s; // at least one price change
  }
  await fs.writeFile(path.join(outDir, `${store}.json`), JSON.stringify(shipped));
  summary.push(`${store}: ${items.length} items, +${added} new, ${changed} price changes, ${Object.keys(shipped.series).length} shipped`);
}
console.log(`Price history updated for ${date}\n` + summary.join('\n'));
