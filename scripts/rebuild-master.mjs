// Rebuilds public/catalogue.json (the generated master) from the split files.
// EMERGENCY USE ONLY. The source of truth is data/catalogue/<shop>.json (merged by scripts/merge-catalogue.mjs).
// Never run split-catalogue from this rebuilt file: it renumbers product ids.
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUB = path.join(ROOT, 'public');
const outPath = process.argv.includes('--out')
  ? path.resolve(process.argv[process.argv.indexOf('--out') + 1])
  : path.join(PUB, 'catalogue.json');

const index = JSON.parse(await fs.readFile(path.join(PUB, 'catalogue-index.json'), 'utf8'));
const chunkFiles = (await fs.readdir(PUB)).filter((f) => /^catalogue-cat-.+\.json$/.test(f)).sort();

const byShop = {};
for (const f of chunkFiles) {
  const chunk = JSON.parse(await fs.readFile(path.join(PUB, f), 'utf8'));
  for (const e of chunk.items || []) {
    const dash = String(e.id).lastIndexOf('-');
    const pos = Number(String(e.id).slice(dash + 1));
    (byShop[e.store] ||= []).push({pos: Number.isFinite(pos) ? pos : 0, e});
  }
}

const shops = {};
let total = 0;
for (const [key, meta] of Object.entries(index.shops || {})) {
  const rows = (byShop[key] || []).sort((a, b) => a.pos - b.pos);
  const items = rows.map(({e}) => {
    const item = {name: e.name, price: e.price};
    if (e.cardPrice !== undefined) item.cardPrice = e.cardPrice;
    if (e.card) item.card = e.card;
    if (e.barcode) item.barcode = e.barcode;
    if (e.eans) item.eans = e.eans;
    if (e.image) item.image = e.image;
    if (e.image_web) item.image_web = e.image_web;
    if (e.image_url) item.image_url = e.image_url;
    if (e.fallbackImage) item.fallbackImage = e.fallbackImage;
    if (e.url) item.url = e.url;
    if (e.validUntil) item.validUntil = e.validUntil;
    if (e.promoName) item.promoName = e.promoName;
    if (e.multiBuy) item.multiBuy = e.multiBuy;
    if (e.regularPrice || e.comboNote) {
      item.combo = {packQty: 1};
      if (e.regularPrice) item.combo.singleEst = e.regularPrice;
      if (e.comboNote) item.combo.note = e.comboNote;
    }
    return item;
  });
  total += items.length;
  shops[key] = {validFrom: meta.validFrom || '', validUntil: meta.validUntil || '', items};
}

await fs.writeFile(outPath, JSON.stringify({updated: index.updated, shops}), 'utf8');
console.log(`Rebuilt master: ${Object.keys(shops).length} shops, ${total} items -> ${outPath}`);
for (const [k, s] of Object.entries(shops)) console.log(`  ${k.padEnd(11)} ${s.items.length}`);
