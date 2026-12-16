// Adds Checkers + Shoprite product images to public/product-images.json, using the Sixty60 product
// captures (the .txt files from shoprite_checkers_console_images.js). Each captured product already has
// its name and image URL, so no searching other shops is needed.
//
//   node scripts/add-sixty60-images.mjs "C:\Users\Simpra\Documents\captures"            dry run: shows what it would add
//   node scripts/add-sixty60-images.mjs "C:\Users\Simpra\Documents\captures" --write    saves into public/product-images.json
//
// options:  --size 400    rewrite the image URL to width=400&height=400 (default: URL exactly as captured, 600px)
//           --overwrite   also replace checkers:/shoprite: entries that already exist
//
// Run it AFTER update-shoprite-catalogue.ts (that script prunes stale shoprite images).
// Matching rules come straight from warm-product-images.mjs (loaded at run time), so both agree.

import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const args = process.argv.slice(2);
const WRITE = args.includes('--write');
const OVERWRITE = args.includes('--overwrite');
const sizeIdx = args.indexOf('--size');
const SIZE = sizeIdx >= 0 ? Number(args[sizeIdx + 1]) : 0;
const capturesDir = args.find((a, i) => !a.startsWith('--') && !(sizeIdx >= 0 && i === sizeIdx + 1));
const STORES = ['checkers', 'shoprite'];
const MIN_JACCARD = 0.5;

if (!capturesDir) {
  console.error('Usage: node scripts/add-sixty60-images.mjs "<path to captures folder>" [--write] [--size 400] [--overwrite]');
  process.exit(1);
}

// Pull the name-matching code out of warm-product-images.mjs (everything before the network queries).
async function loadMatcher() {
  const src = await fs.readFile(path.join(__dirname, 'warm-product-images.mjs'), 'utf8');
  const cut = src.indexOf('async function queryPnp');
  if (cut < 0) throw new Error('Could not find "async function queryPnp" in warm-product-images.mjs (was it renamed?)');
  const tmp = path.join(__dirname, `.matcher-${process.pid}.mjs`);
  await fs.writeFile(tmp, src.slice(0, cut) + '\nexport {tokenizeName, isStrictMatch};\n');
  try {
    return await import(pathToFileURL(tmp).href);
  } finally {
    await fs.rm(tmp, {force: true});
  }
}

// Every top-level {...} in a capture file (works for one-line pages and pretty-printed JSON alike).
function* topLevelObjects(text) {
  let depth = 0, start = -1, inStr = false, esc = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inStr) {
      if (esc) esc = false;
      else if (c === '\\') esc = true;
      else if (c === '"') inStr = false;
      continue;
    }
    if (depth > 0 && c === '"') { inStr = true; continue; }
    if (c === '{') { if (depth === 0) start = i; depth++; }
    else if (c === '}' && depth > 0) {
      depth--;
      if (depth === 0) yield text.slice(start, i + 1);
    }
  }
}

function collectProducts(node, out) {
  if (Array.isArray(node)) { for (const n of node) collectProducts(n, out); return; }
  if (!node || typeof node !== 'object') return;
  const name = node.displayName || node.name;
  const url = node.imageProductCardURL || node.imageURL || node.imagePDPURL;
  if (typeof name === 'string' && typeof url === 'string' && /^https:\/\//i.test(url)) {
    out.push({name, url});
    return;
  }
  for (const v of Object.values(node)) collectProducts(v, out);
}

const sized = (url) => (SIZE ? url.replace(/width=\d+&height=\d+/i, `width=${SIZE}&height=${SIZE}`) : url);
const keyOf = (it) => `${it.store}:${it.name.toLowerCase().trim()}`;

async function main() {
  const {tokenizeName, isStrictMatch} = await loadMatcher();

  // 1. Sixty60 products from the captures
  const pool = [];
  const seen = new Set();
  for (const store of STORES) {
    const dir = path.join(capturesDir, store);
    let files = [];
    try {
      files = (await fs.readdir(dir)).filter((f) => /\.(txt|json)$/i.test(f) && !/_deals\.txt$/i.test(f) && f !== 'images_index.json');
    } catch {
      console.log(`(no folder ${dir})`);
      continue;
    }
    let n = 0;
    for (const f of files) {
      const text = await fs.readFile(path.join(dir, f), 'utf8');
      for (const chunk of topLevelObjects(text)) {
        let data;
        try { data = JSON.parse(chunk); } catch { continue; }
        const found = [];
        collectProducts(data, found);
        for (const p of found) {
          const k = `${p.name}|${p.url}`;
          if (seen.has(k)) continue;
          seen.add(k);
          pool.push({name: p.name, url: sized(p.url), from: store, tokens: tokenizeName(p.name)});
          n++;
        }
      }
    }
    console.log(`${store}: ${n} captured products with images, from ${files.length} file(s)`);
  }
  if (!pool.length) { console.error('No products with image URLs found in the captures.'); process.exit(1); }

  const byKey = new Map();
  const inverted = new Map();
  pool.forEach((p, idx) => {
    const k = p.tokens.join(' ');
    if (k && !byKey.has(k)) byKey.set(k, idx);
    for (const t of new Set(p.tokens)) {
      if (!inverted.has(t)) inverted.set(t, []);
      inverted.get(t).push(idx);
    }
  });

  function fuzzy(item) {
    const q = tokenizeName(item.name);
    if (!q.length) return null;
    const qs = new Set(q);
    const votes = new Map();
    for (const t of qs) for (const idx of inverted.get(t) || []) votes.set(idx, (votes.get(idx) || 0) + 1);
    const cands = [...votes].sort((a, b) => b[1] - a[1]).slice(0, 30);
    let top = null;
    for (const [idx] of cands) {
      const c = pool[idx];
      if (!isStrictMatch(item.name, c.name, item.store, c.from)) continue;
      const cs = new Set(c.tokens);
      const inter = [...qs].filter((t) => cs.has(t)).length;
      const jac = inter / (qs.size + cs.size - inter);
      if (!top || jac > top.jac) top = {c, jac};
    }
    return top && top.jac >= MIN_JACCARD ? top : null;
  }

  // 2. Catalogue items + current image map
  const catalogue = JSON.parse(await fs.readFile(path.join(ROOT, 'public/catalogue-index.json'), 'utf8'));
  const allItems = Array.isArray(catalogue.items)
    ? catalogue.items
    : (catalogue.rows || []).map((r) => ({
        id: `${catalogue.stores[r[0]]}-${r[1]}`,
        store: catalogue.stores[r[0]],
        category: catalogue.categories[r[2]],
        name: r[3],
        price: r[4],
        ...(r[5]?.b ? {barcode: r[5].b} : {}),
        ...(r[5]?.e ? {eans: r[5].e} : {}),
      }));
  const items = allItems.filter((i) => STORES.includes(i.store));
  const mapPath = path.join(ROOT, 'public/product-images.json');
  const manifest = JSON.parse(await fs.readFile(mapPath, 'utf8'));
  const exact = manifest.exact || {};

  const stats = {};
  const fuzzyExamples = [];
  const unmatched = [];
  const additions = {};
  for (const it of items) {
    const s = (stats[it.store] = stats[it.store] || {items: 0, hadImage: 0, exactName: 0, fuzzy: 0, none: 0});
    s.items++;
    const k = keyOf(it);
    if (exact[k] && !OVERWRITE) { s.hadImage++; continue; }
    const q = tokenizeName(it.name).join(' ');
    const idx = byKey.get(q);
    if (idx !== undefined) { additions[k] = pool[idx].url; s.exactName++; continue; }
    const f = fuzzy(it);
    if (f) {
      additions[k] = f.c.url;
      s.fuzzy++;
      if (fuzzyExamples.length < 12) fuzzyExamples.push(`${it.name}   ==>   ${f.c.name}  (${f.jac.toFixed(2)})`);
    } else {
      s.none++;
      if (unmatched.length < 12) unmatched.push(`${it.store}: ${it.name}`);
    }
  }

  console.log('\nPer store:', stats);
  if (fuzzyExamples.length) console.log('\nSample fuzzy matches (check these look right):\n  ' + fuzzyExamples.join('\n  '));
  if (unmatched.length) console.log('\nSample items with no image found:\n  ' + unmatched.join('\n  '));

  const add = Object.keys(additions).length;
  if (!WRITE) { console.log(`\nDry run: would add ${add} entries. Re-run with --write to save.`); return; }
  Object.assign(exact, additions);
  const payload = {
    ...manifest,
    updated: new Date().toISOString().slice(0, 10),
    exactCount: Object.keys(exact).length,
    brandCount: Object.keys(manifest.brand || {}).length,
    exact,
  };
  await fs.writeFile(mapPath, JSON.stringify(payload));
  console.log(`\nSaved public/product-images.json: +${add} entries, ${payload.exactCount} exact in total.`);
}

main().catch((e) => { console.error(e); process.exit(1); });
