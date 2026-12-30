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

const dryRun = process.argv.includes('--dry-run');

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

function decodeShopRow(row, storeKey) {
  const [, localIdx, , name, price, meta = {}] = row;
  const e = {id: `${storeKey}-${localIdx}`, store: storeKey, name, price};
  if (meta.cp !== undefined) e.cardPrice = meta.cp;
  if (meta.c !== undefined) e.card = meta.c;
  if (meta.b !== undefined) e.barcode = meta.b;
  if (meta.e !== undefined) e.eans = meta.e;
  if (meta.iw !== undefined) e.image_web = meta.iw;
  if (meta.iu !== undefined) e.image_url = meta.iu;
  if (meta.fi !== undefined) e.fallbackImage = meta.fi;
  if (meta.vu !== undefined) e.validUntil = meta.vu;
  if (meta.rp !== undefined) e.regularPrice = meta.rp;
  if (meta.cn !== undefined) e.comboNote = meta.cn;
  if (meta.mb !== undefined) {
    e.multiBuy = {
      qty: meta.mb.q,
      bundlePrice: meta.mb.bp,
      singlePrice: meta.mb.sp,
    };
  }
  return {pos: Number(localIdx) || 0, e};
}

const shops = {};
let total = 0;
for (const [key, meta] of Object.entries(index.shops || {})) {
  if ((meta?.deferred || !byShop[key]?.length) && key) {
    const shopFile = path.join(PUB, `catalogue-shop-${key}.json`);
    try {
      const shopPayload = JSON.parse(await fs.readFile(shopFile, 'utf8'));
      if (Array.isArray(shopPayload.rows) && shopPayload.rows.length > 0) {
        byShop[key] = shopPayload.rows.map((row) => decodeShopRow(row, key));
      }
    } catch {
      // keep existing empty array if shop shard does not exist
    }
  }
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

if (!dryRun) {
  await fs.writeFile(outPath, JSON.stringify({updated: index.updated, shops}), 'utf8');
}
console.log(`${dryRun ? '[dry-run] Would rebuild' : 'Rebuilt'} master: ${Object.keys(shops).length} shops, ${total} items -> ${outPath}`);
for (const [k, s] of Object.entries(shops)) console.log(`  ${k.padEnd(11)} ${s.items.length}`);
