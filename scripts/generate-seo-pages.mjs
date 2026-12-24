import fs from 'node:fs';
import path from 'node:path';
import {
  buildSitemapXml,
  CATEGORY_LABELS,
  DEFAULT_SITE_URL,
  getEffectivePrice,
  getJhbIsoDate,
  getStapleSpecViolation,
  getStoreNoticeForPage,
  hasWholeWord,
  isItemInDate,
  isSingleGenericWordTitle,
  LEGAL_SITEMAP_PAGES,
  LIVE_SHOPS,
  meetsMinResults,
  pickCheapestMatches,
  pickStapleMatches,
  renderSeoPageHtml,
  SHOP_LABEL_MAP,
  SPAR2U_NOTICE,
  toSeoSlug,
} from './seo-helpers.mjs';

const ROOT = process.cwd();
const PUBLIC_DIR = path.join(ROOT, 'public');
const DIST_DIR = path.join(ROOT, 'dist');
const INDEX_PATH = path.join(PUBLIC_DIR, 'catalogue-index.json');
const STAPLES_PATH = path.join(ROOT, 'src', 'data', 'seoStaples.json');

const MAX_TOTAL_PAGES = 2000;
const MAX_PAGE_BYTES = 60 * 1024;
const MIN_MATCHES = 3;
const MIN_SHOPS = 2;
const MIN_BRAND_PRODUCTS = 12;
const MIN_BRAND_SHOPS = 2;

const KNOWN_SA_BRANDS = [
  'Koo', 'Tastic', 'Spekko', 'Iwisa', 'White Star', 'Ace', 'Huletts', 'Selati',
  'Albany', 'Sasko', 'Blue Ribbon', 'Clover', 'Parmalat', 'Danone', 'Rama',
  'Flora', 'Stork', 'Coca-Cola', 'Pepsi', 'Oros', 'Knorr', 'Knorrox', 'Robertsons',
  'Rajah', 'All Gold', 'Rhodes', 'Lucky Star', 'Nola', 'Crosse & Blackwell',
  'Black Cat', 'Jungle', 'Bokomo', "Kellogg's", 'Weet-Bix', 'Bakers', 'Simba',
  "Lay's", 'Doritos', 'Cadbury', 'Beacon', 'Nescafe', 'Ricoffy', 'Jacobs',
  'Five Roses', 'Joko', 'Freshpak', 'Sunlight', 'Omo', 'Skip', 'Surf', 'Handy Andy',
  'Domestos', 'Dettol', 'Colgate', 'Dove', 'Nivea', 'Pampers', 'Huggies',
];

function titleCase(str) {
  return String(str || '')
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join(' ');
}

function writePage(relPath, html) {
  const bytes = Buffer.byteLength(html, 'utf8');
  if (bytes > MAX_PAGE_BYTES) {
    console.warn(`[seo] Skipping ${relPath}: ${bytes} bytes exceeds ${MAX_PAGE_BYTES} byte limit`);
    return false;
  }
  const targetDir = path.join(DIST_DIR, relPath);
  const resolved = path.resolve(targetDir);
  if (!resolved.startsWith(path.resolve(DIST_DIR) + path.sep)) {
    throw new Error(`Refusing to write outside dist/: ${relPath}`);
  }
  fs.mkdirSync(resolved, { recursive: true });
  fs.writeFileSync(path.join(resolved, 'index.html'), html, 'utf8');
  return true;
}

function loadInDateItems(indexData, todayIso) {
  const shopMetaMap = indexData.shops || {};
  const categories = Array.isArray(indexData.categories) ? indexData.categories : [];
  const allItems = [];
  const seenIds = new Set();

  for (const catKey of categories) {
    const chunkPath = path.join(PUBLIC_DIR, `catalogue-cat-${catKey}.json`);
    if (!fs.existsSync(chunkPath)) continue;
    const chunk = JSON.parse(fs.readFileSync(chunkPath, 'utf8'));
    const rawItems = Array.isArray(chunk.items) ? chunk.items : [];
    for (const raw of rawItems) {
      if (!raw || typeof raw.name !== 'string' || !raw.store) continue;
      if (raw.id && seenIds.has(raw.id)) continue;
      if (!isItemInDate(raw, shopMetaMap, todayIso)) continue;
      if (raw.id) seenIds.add(raw.id);
      const lowerName = raw.name.toLowerCase();
      allItems.push({
        id: raw.id || '',
        name: raw.name.trim(),
        store: raw.store,
        category: raw.category || catKey,
        price: Number(raw.price),
        multiBuy: raw.multiBuy || null,
        validFrom: raw.validFrom || '',
        validUntil: raw.validUntil || '',
        _lowerName: lowerName,
      });
    }
  }

  return allItems;
}

/**
 * Legacy auto-discovery kept strictly behind SEO_DISCOVERY=1 (default OFF).
 * Any pages emitted from discovery are marked noindex,follow and excluded from sitemap.xml.
 */
function discoverExtraStapleQueries(items, existingSlugs, maxExtra) {
  const freq = new Map();
  const stop = new Set([
    'with', 'and', 'for', 'the', 'pack', 'each', 'per', 'from', 'assorted', 'selected',
    'original', 'classic', 'regular', 'flavoured', 'flavour', 'flavor', 'sugar', 'free',
    'full', 'cream', 'low', 'fat', 'value', 'size', 'box', 'bag', 'tin', 'can', 'bottle',
    'jar', 'tub', 'pouch', 'sachet', 'refill', 'roll', 'rolls', 'mini', 'large', 'small',
    'medium', 'fresh', 'frozen', 'instant', 'pure', 'natural', 'style', 'new', 'sale',
    'save', 'deal', 'special', 'offer', 'price', 'housebrand', 'brand', 'type', 'may', 'vary',
    'white', 'black', 'blue', 'green', 'pink', 'gold', 'silver', 'dark', 'light', 'clear',
    'whole', 'well', 'wild', 'zero', 'plus', 'extra', 'super', 'ultra', 'mega', 'multi',
    'total', 'daily', 'mild', 'sweet', 'soft', 'deep', 'high', 'rich', 'real', 'best',
    'good', 'easy', 'fast', 'long', 'cool', 'warm', 'cold', 'smooth', 'crisp', 'crunchy',
    'women', 'woman', 'mens', 'kids', 'baby', 'adult', 'family', 'home', 'care', 'skin',
    'body', 'face', 'hair', 'hand', 'wash', 'vera', 'colour', 'color', 'scent', 'scented',
    'unscented', 'sensitive', 'active', 'power', 'boost', 'max', 'pro', 'lite', 'lean',
    'organic', 'premium', 'quality', 'choice', 'select', 'grade', 'bulk', 'twin', 'single',
    'double', 'triple', 'combo', 'bundle', 'made', 'baked', 'fried', 'roast', 'roasted',
    'smoked', 'salted', 'unsalted', 'spicy', 'spiced', 'plain', 'mixed', 'sliced', 'diced',
    'grated', 'ground', 'dried', 'canned', 'tinned', 'bottled', 'liquid', 'solid', 'foam',
  ]);
  const liquorSkip = /\b(whisky|whiskey|brandy|vodka|gin|rum|tequila|wine|beer|lager|cider|liqueur|champagne|prosecco|spirit|cooler)\b/i;

  for (const item of items) {
    if (item.category === 'liquor' || liquorSkip.test(item.name)) continue;
    const words = item._lowerName
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 4 && !stop.has(w) && /^[a-z]+$/.test(w));
    const uniqueWords = new Set(words);
    for (const w of uniqueWords) {
      freq.set(w, (freq.get(w) || 0) + 1);
    }
    for (let i = 0; i < words.length - 1; i++) {
      const bi = `${words[i]} ${words[i + 1]}`;
      if (words[i] !== words[i + 1]) {
        freq.set(bi, (freq.get(bi) || 0) + 1);
      }
    }
  }

  const ranked = [...freq.entries()]
    .filter(([, count]) => count >= 25)
    .sort((a, b) => b[1] - a[1]);

  const discovered = [];
  for (const [term] of ranked) {
    if (discovered.length >= maxExtra) break;
    const slug = toSeoSlug(term);
    if (!slug || slug.length < 4 || existingSlugs.has(slug)) continue;
    existingSlugs.add(slug);
    discovered.push({ query: term, label: titleCase(term), slug });
  }
  return discovered;
}

function main() {
  if (!fs.existsSync(DIST_DIR)) {
    throw new Error('dist/ not found. Run vite build before generate-seo-pages.mjs.');
  }
  if (!fs.existsSync(INDEX_PATH)) {
    console.warn('[seo] public/catalogue-index.json missing; skipping static SEO page generation.');
    return;
  }

  const siteUrl = (process.env.APP_URL || DEFAULT_SITE_URL).replace(/\/+$/, '');
  const discoveryEnabled = process.env.SEO_DISCOVERY === '1';
  const brandsEnabled = process.env.SEO_BRANDS === '1';
  const indexData = JSON.parse(fs.readFileSync(INDEX_PATH, 'utf8'));
  const catalogueDate = /^\d{4}-\d{2}-\d{2}$/.test(String(indexData.updated || ''))
    ? String(indexData.updated)
    : getJhbIsoDate();
  const envToday = String(process.env.SEO_TODAY || '').trim();
  const todayIso = /^\d{4}-\d{2}-\d{2}$/.test(envToday) ? envToday : getJhbIsoDate();
  const shopMetaMap = indexData.shops || {};

  const inDateItems = loadInDateItems(indexData, todayIso);
  console.log(
    `[seo] Loaded ${inDateItems.length} in-date items (catalogue date ${catalogueDate}, today ${todayIso}, discovery=${discoveryEnabled ? 'on' : 'off'}, brands=${brandsEnabled ? 'on' : 'off'})`
  );

  // Clear stale generated SEO folders so ended shop/staple pages cannot linger across rebuilds
  for (const sub of ['specials', 'category', 'cheapest', 'brand', 'index']) {
    const dir = path.join(DIST_DIR, sub);
    if (fs.existsSync(dir)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }

  // Group items by shop & category
  const byShop = new Map();
  const byCat = new Map();
  for (const item of inDateItems) {
    if (!byShop.has(item.store)) byShop.set(item.store, []);
    byShop.get(item.store).push(item);
    if (!byCat.has(item.category)) byCat.set(item.category, []);
    byCat.get(item.category).push(item);
  }

  for (const pool of byShop.values()) {
    pool.sort((a, b) => getEffectivePrice(a) - getEffectivePrice(b) || a.name.localeCompare(b.name));
  }
  for (const pool of byCat.values()) {
    pool.sort((a, b) => getEffectivePrice(a) - getEffectivePrice(b) || a.name.localeCompare(b.name));
  }

  const generatedUrls = [];
  const skippedPages = [];
  const generatedCheapestSlugs = [];
  const noindexCheapestSlugs = [];
  let shopPages = 0;
  let categoryPages = 0;
  let cheapestPages = 0;
  let brandPages = 0;

  const shopLinks = LIVE_SHOPS.filter((s) => meetsMinResults(byShop.get(s.key) || [], MIN_MATCHES)).map(
    (s) => ({ href: `/specials/${s.key}/`, label: `${s.label} Specials` })
  );

  const catKeys = (Array.isArray(indexData.categories) ? indexData.categories : []).filter((k) =>
    meetsMinResults(byCat.get(k) || [], MIN_MATCHES)
  );
  const catLinks = catKeys.map((k) => ({
    href: `/category/${k}/`,
    label: CATEGORY_LABELS[k] || titleCase(k),
  }));

  // 1. /specials/<shop>/ (8 live shops)
  for (const shop of LIVE_SHOPS) {
    const pool = byShop.get(shop.key) || [];
    if (!meetsMinResults(pool, MIN_MATCHES)) continue;
    const top10 = pool.slice(0, 10);
    const canonicalPath = `/specials/${shop.key}/`;
    const isSpar = shop.key === 'spar';
    const shopNotice = isSpar ? SPAR2U_NOTICE : '';
    const html = renderSeoPageHtml({
      siteUrl,
      canonicalPath,
      title: `${shop.label} Specials & Cheapest Prices Today | Grocery Buddy ZA`,
      description: `Compare ${pool.length.toLocaleString('en-ZA')} in-date ${shop.label} grocery prices and weekly specials in South Africa.${isSpar ? ` ${SPAR2U_NOTICE}.` : ''} Prices checked on ${catalogueDate}.`,
      h1: `${shop.label} Specials & Cheapest Deals`,
      intro: `Showing the 10 cheapest in-date items from ${pool.length.toLocaleString('en-ZA')} tracked ${shop.label} products in South Africa.`,
      ctaHref: `/?view=specials&shop=${encodeURIComponent(shop.key)}`,
      ctaLabel: `Browse all ${shop.label} specials`,
      catalogueDate,
      todayIso,
      shopNotice,
      items: top10,
      shopMetaMap,
      relatedLinks: [
        ...shopLinks.filter((l) => l.href !== canonicalPath),
        ...catLinks.slice(0, 5),
      ],
      breadcrumbs: [
        { href: '/', label: 'Home' },
        { href: '/?view=specials', label: 'Specials' },
        { href: canonicalPath, label: shop.label },
      ],
    });
    if (writePage(path.join('specials', shop.key), html)) {
      generatedUrls.push({ loc: `${siteUrl}${canonicalPath}`, lastmod: catalogueDate, changefreq: 'daily', priority: '0.8' });
      shopPages++;
    }
  }

  // 2. /category/<category>/
  for (const catKey of catKeys) {
    if (generatedUrls.length >= MAX_TOTAL_PAGES) break;
    const pool = byCat.get(catKey) || [];
    if (!meetsMinResults(pool, MIN_MATCHES)) continue;
    const top10 = pool.slice(0, 10);
    const label = CATEGORY_LABELS[catKey] || titleCase(catKey);
    const canonicalPath = `/category/${catKey}/`;
    const shopNotice = getStoreNoticeForPage({ items: top10 });
    const html = renderSeoPageHtml({
      siteUrl,
      canonicalPath,
      title: `Cheapest ${label} Specials in SA | Grocery Buddy ZA`,
      description: `Compare the cheapest ${label.toLowerCase()} prices across Checkers, Pick n Pay, Shoprite, SPAR, Woolworths, Makro, Dis-Chem and Clicks. Prices checked on ${catalogueDate}.`,
      h1: `Cheapest ${label} Prices in South Africa`,
      intro: `Top 10 lowest in-date prices from ${pool.length.toLocaleString('en-ZA')} ${label.toLowerCase()} items across South Africa's live grocery chains.`,
      ctaHref: `/?view=specials&category=${encodeURIComponent(catKey)}`,
      ctaLabel: `Open ${label} in Grocery Buddy`,
      catalogueDate,
      todayIso,
      shopNotice,
      items: top10,
      shopMetaMap,
      relatedLinks: [
        ...catLinks.filter((l) => l.href !== canonicalPath).slice(0, 8),
        ...shopLinks.slice(0, 4),
      ],
      breadcrumbs: [
        { href: '/', label: 'Home' },
        { href: '/?view=specials', label: 'Specials' },
        { href: canonicalPath, label },
      ],
    });
    if (writePage(path.join('category', catKey), html)) {
      generatedUrls.push({ loc: `${siteUrl}${canonicalPath}`, lastmod: catalogueDate, changefreq: 'daily', priority: '0.8' });
      categoryPages++;
    }
  }

  // 3. /cheapest/<slug>/ (curated list in src/data/seoStaples.json ONLY by default)
  const curatedSpecs = fs.existsSync(STAPLES_PATH)
    ? JSON.parse(fs.readFileSync(STAPLES_PATH, 'utf8'))
    : [];
  const curatedSlugs = new Set();

  for (const spec of curatedSpecs) {
    if (generatedUrls.length >= MAX_TOTAL_PAGES) break;
    if (!spec || !spec.slug || !spec.title) continue;
    curatedSlugs.add(spec.slug);

    if (isSingleGenericWordTitle(spec.title)) {
      skippedPages.push({ slug: spec.slug, title: spec.title, reason: 'Single generic word title' });
      continue;
    }

    const result = pickStapleMatches(inDateItems, spec, {
      limit: 10,
      minMatches: MIN_MATCHES,
      minShops: MIN_SHOPS,
    });
    if (!result.qualified) {
      skippedPages.push({
        slug: spec.slug,
        title: spec.title,
        reason: result.skipReason,
        matchedCount: result.totalMatched,
        shopCount: result.distinctShops,
      });
      continue;
    }

    const rowViolation = result.matches
      .map((row) => getStapleSpecViolation(row, spec))
      .find(Boolean);
    if (rowViolation) {
      skippedPages.push({
        slug: spec.slug,
        title: spec.title,
        reason: `Row failed spec validation: ${rowViolation}`,
        matchedCount: result.totalMatched,
        shopCount: result.distinctShops,
      });
      continue;
    }

    const top10 = result.matches;
    const canonicalPath = `/cheapest/${spec.slug}/`;
    const lowest = top10[0];
    const lowestShop = SHOP_LABEL_MAP[lowest.store] || lowest.store;
    const shopNotice = getStoreNoticeForPage({ items: top10 });
    const rankNote = result.unitPriceFirst
      ? 'ranked by unit price'
      : 'exact pack size compared by shelf price';
    const title = `Cheapest ${spec.title} in SA — From R${getEffectivePrice(lowest).toFixed(2)} | Grocery Buddy ZA`;
    const description = `Compare ${spec.title} prices across ${result.distinctShops} SA supermarkets (${rankNote}). Lowest in-date price is R${getEffectivePrice(lowest).toFixed(2)} at ${lowestShop}. Prices checked on ${catalogueDate}.`;

    const relatedLinks = [
      ...shopLinks.slice(0, 4),
      ...catLinks.slice(0, 4),
    ];

    const html = renderSeoPageHtml({
      siteUrl,
      canonicalPath,
      title,
      description,
      h1: `Cheapest ${spec.title} in South Africa`,
      intro: `Comparing the ${top10.length} lowest in-date ${spec.title} matches across ${result.distinctShops} South African retailers (${rankNote}).`,
      ctaHref: `/?view=specials&q=${encodeURIComponent(spec.title)}`,
      ctaLabel: `Compare all ${spec.title} prices`,
      catalogueDate,
      todayIso,
      shopNotice,
      items: top10,
      shopMetaMap,
      relatedLinks,
      showFromPrice: true,
      breadcrumbs: [
        { href: '/', label: 'Home' },
        { href: '/?view=specials', label: 'Specials' },
        { href: canonicalPath, label: spec.title },
      ],
      unitPriceFirst: result.unitPriceFirst,
      noindex: false,
    });

    if (writePage(path.join('cheapest', spec.slug), html)) {
      generatedUrls.push({
        loc: `${siteUrl}${canonicalPath}`,
        lastmod: catalogueDate,
        changefreq: 'daily',
        priority: '0.75',
      });
      generatedCheapestSlugs.push(spec.slug);
      cheapestPages++;
    }
  }

  // Optional legacy discovery ONLY when SEO_DISCOVERY=1 (always noindex,follow and excluded from sitemap.xml)
  if (discoveryEnabled) {
    const remainingBudget = Math.max(0, MAX_TOTAL_PAGES - generatedUrls.length);
    const seenSlugs = new Set(curatedSlugs);
    const extraQueries = discoverExtraStapleQueries(
      inDateItems,
      seenSlugs,
      Math.min(remainingBudget, 200)
    );
    for (const entry of extraQueries) {
      const top10 = pickCheapestMatches(inDateItems, entry.query, { limit: 10 });
      const distinctShops = new Set(top10.map((i) => i.store)).size;
      if (!meetsMinResults(top10, MIN_MATCHES) || distinctShops < MIN_SHOPS) continue;
      const canonicalPath = `/cheapest/${entry.slug}/`;
      const html = renderSeoPageHtml({
        siteUrl,
        canonicalPath,
        title: `Cheapest ${entry.label} in SA | Grocery Buddy ZA`,
        description: `Compare ${entry.label.toLowerCase()} prices across SA supermarkets. Prices checked on ${catalogueDate}.`,
        h1: `Cheapest ${entry.label} in South Africa`,
        intro: `Comparing in-date matches for “${entry.query}” across South African retailers.`,
        ctaHref: `/?view=specials&q=${encodeURIComponent(entry.query)}`,
        ctaLabel: `Compare all “${entry.query}” prices`,
        catalogueDate,
        todayIso,
        shopNotice: getStoreNoticeForPage({ items: top10 }),
        items: top10,
        shopMetaMap,
        relatedLinks: [...shopLinks.slice(0, 4), ...catLinks.slice(0, 4)],
        breadcrumbs: [
          { href: '/', label: 'Home' },
          { href: '/?view=specials', label: 'Specials' },
          { href: canonicalPath, label: entry.label },
        ],
        noindex: true,
      });
      if (writePage(path.join('cheapest', entry.slug), html)) {
        noindexCheapestSlugs.push(entry.slug);
      }
    }
  }

  // 3a. Optional /brand/<slug>/ pages (OFF by default; enable with SEO_BRANDS=1)
  if (brandsEnabled) {
    for (const brand of KNOWN_SA_BRANDS) {
      if (generatedUrls.length >= MAX_TOTAL_PAGES) break;
      const pool = inDateItems.filter((it) => hasWholeWord(it.name, brand));
      const shopCount = new Set(pool.map((it) => it.store)).size;
      if (pool.length < MIN_BRAND_PRODUCTS || shopCount < MIN_BRAND_SHOPS) {
        skippedPages.push({
          slug: `brand/${toSeoSlug(brand)}`,
          title: brand,
          reason: `Brand has ${pool.length} in-date items across ${shopCount} shops (need >= ${MIN_BRAND_PRODUCTS} items and >= ${MIN_BRAND_SHOPS} shops)`,
        });
        continue;
      }
      const slug = toSeoSlug(brand);
      const top10 = [...pool]
        .sort((a, b) => getEffectivePrice(a) - getEffectivePrice(b) || a.name.localeCompare(b.name))
        .slice(0, 10);
      const canonicalPath = `/brand/${slug}/`;
      const pageTitle = `${brand} prices and specials in South Africa`;
      const html = renderSeoPageHtml({
        siteUrl,
        canonicalPath,
        title: pageTitle,
        description: `Compare ${pool.length} in-date ${brand} products across ${shopCount} South African supermarkets. Prices checked on ${catalogueDate}.`,
        h1: pageTitle,
        intro: `Showing the 10 lowest-priced in-date ${brand} products from ${pool.length} tracked items across ${shopCount} retailers.`,
        ctaHref: `/?view=specials&q=${encodeURIComponent(brand)}`,
        ctaLabel: `Browse all ${brand} specials`,
        catalogueDate,
        todayIso,
        shopNotice: getStoreNoticeForPage({ items: top10 }),
        items: top10,
        shopMetaMap,
        relatedLinks: [...shopLinks.slice(0, 4), ...catLinks.slice(0, 4)],
        breadcrumbs: [
          { href: '/', label: 'Home' },
          { href: '/?view=specials', label: 'Specials' },
          { href: canonicalPath, label: brand },
        ],
      });
      if (writePage(path.join('brand', slug), html)) {
        generatedUrls.push({
          loc: `${siteUrl}${canonicalPath}`,
          lastmod: catalogueDate,
          changefreq: 'daily',
          priority: '0.65',
        });
        brandPages++;
      }
    }
  }

  // 3b. Generate static SEO page for /index/ (Grocery Buddy Basket Index)
  let basketIndexGenerated = false;
  const basketIndexJsonPath = path.join(PUBLIC_DIR, 'index', 'basket-index.json');
  if (fs.existsSync(basketIndexJsonPath)) {
    const esc = (s) =>
      String(s ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    const archive = JSON.parse(fs.readFileSync(basketIndexJsonPath, 'utf8'));
    const latest = Array.isArray(archive.snapshots)
      ? archive.snapshots[archive.snapshots.length - 1]
      : null;
    const branded = latest?.tiers?.branded;
    const shopOrder = ['checkers', 'pnp', 'shoprite', 'spar', 'woolworths', 'makro', 'dischem', 'clicks'];
    const shopRowsHtml = shopOrder
      .map((key) => {
        const s = branded?.shops?.[key];
        if (!s) return '';
        return `<tr><td>${esc(s.label)}</td><td>${s.coveredCount} / ${s.totalItems}</td><td>${esc(s.statusText)}</td></tr>`;
      })
      .join('');
    const jsonLd = JSON.stringify({
      '@context': 'https://schema.org',
      '@type': 'Dataset',
      name: 'Grocery Buddy Basket Index',
      description: archive.disclaimer || 'Independent tracked basket of 30 fixed-size packaged staples in South Africa. Not an official inflation measure.',
      url: `${siteUrl}/index/`,
      dateModified: archive.lastUpdated || catalogueDate,
      creator: {
        '@type': 'Organization',
        name: 'Grocery Buddy ZA',
        url: siteUrl,
      },
      spatialCoverage: 'ZA',
      isAccessibleForFree: true,
    });
    const biHtml = `<!doctype html>
<html lang="en-ZA">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>Grocery Buddy Basket Index — 30 SA Staples Compared</title>
<meta name="description" content="Transparent weekly tracker of 30 fixed-size packaged staples across South African supermarkets. Independent price tracker, not an official inflation measure." />
<link rel="canonical" href="${esc(siteUrl)}/index/" />
<meta property="og:title" content="Grocery Buddy Basket Index" />
<meta property="og:description" content="Independent tracker of 30 fixed-size packaged staples across SA shops. Not an official inflation measure." />
<meta property="og:url" content="${esc(siteUrl)}/index/" />
<meta property="og:type" content="website" />
<script type="application/ld+json">${jsonLd.replace(/</g, '\\u003c')}</script>
<style>
body{margin:0;font-family:system-ui,-apple-system,sans-serif;background:#f8fafc;color:#0f172a;line-height:1.55}
.wrap{max-width:860px;margin:0 auto;padding:24px 16px 48px}
.card{background:#fff;border:1px solid #e2e8f0;border-radius:16px;padding:20px;margin-top:16px}
.badge{display:inline-block;background:#fef3c7;color:#92400e;border:1px solid #fcd34d;border-radius:8px;padding:4px 10px;font-size:12px;font-weight:700}
h1{margin:10px 0 8px;font-size:28px}
table{width:100%;border-collapse:collapse;margin-top:12px;font-size:14px}
th,td{padding:10px 8px;border-bottom:1px solid #e2e8f0;text-align:left}
th{background:#f1f5f9}
.cta{display:inline-block;margin-top:14px;background:#0f766e;color:#fff;text-decoration:none;font-weight:700;padding:12px 18px;border-radius:12px}
a.link{color:#0f766e}
</style>
</head>
<body>
<div class="wrap">
<a class="link" href="/">&larr; Grocery Buddy ZA</a>
<div class="card">
<span class="badge">Not an official inflation measure</span>
<h1>Grocery Buddy Basket Index</h1>
<p>${esc(archive.disclaimer || 'Independent tracker of 30 fixed-size packaged staples across South African supermarkets.')}</p>
<p><strong>Prices checked on:</strong> ${esc(archive.lastUpdated || catalogueDate)}</p>
<a class="cta" href="/">Open full Grocery Buddy app</a>
</div>
<div class="card">
<h2>Branded Basket Coverage (${archive.itemCount || 30} Staples)</h2>
<p>Totals are published only when a shop reaches 100% owner-approved coverage. Missing items are never estimated or filled in.</p>
<table>
<thead><tr><th>Shop</th><th>Covered</th><th>Basket Status / Total</th></tr></thead>
<tbody>${shopRowsHtml}</tbody>
</table>
</div>
<div class="card">
<h2>Methodology &amp; Disclosures</h2>
<ul>
<li>30 fixed-size packaged staples only (no variable-weight meat or fresh produce).</li>
<li>Two tiers: branded staples and store-brand equivalents.</li>
<li>${esc(archive.sparNotice || SPAR2U_NOTICE)}</li>
<li>Not an official statistic or CPI.</li>
<li>Contact: <a class="link" href="mailto:${esc(archive.contactEmail || 'simphiwe@grocerybuddyza.co.za')}">${esc(archive.contactEmail || 'simphiwe@grocerybuddyza.co.za')}</a></li>
</ul>
</div>
</div>
</body>
</html>`;
    if (writePage('index', biHtml)) {
      generatedUrls.push({
        loc: `${siteUrl}/index/`,
        lastmod: archive.lastUpdated || catalogueDate,
        changefreq: 'weekly',
        priority: '0.85',
      });
      basketIndexGenerated = true;
    }
  }

  // 4. Write sitemap.xml (core SPA views + legal pages + curated/indexed SEO pages only)
  const coreEntries = [
    { loc: `${siteUrl}/`, lastmod: catalogueDate, changefreq: 'daily', priority: '1.0' },
    { loc: `${siteUrl}/?view=buddy`, lastmod: catalogueDate, changefreq: 'daily', priority: '0.9' },
    { loc: `${siteUrl}/?view=specials`, lastmod: catalogueDate, changefreq: 'daily', priority: '0.9' },
    { loc: `${siteUrl}/?view=pantry`, lastmod: catalogueDate, changefreq: 'weekly', priority: '0.8' },
    { loc: `${siteUrl}/?view=order`, lastmod: catalogueDate, changefreq: 'weekly', priority: '0.7' },
    ...LEGAL_SITEMAP_PAGES.map((p) => ({
      loc: `${siteUrl}${p.path}`,
      lastmod: catalogueDate,
      changefreq: p.changefreq,
      priority: p.priority,
    })),
  ];

  const sitemapXml = buildSitemapXml([...coreEntries, ...generatedUrls]);
  fs.writeFileSync(path.join(DIST_DIR, 'sitemap.xml'), sitemapXml, 'utf8');

  const report = {
    catalogueDate,
    todayIso,
    discoveryEnabled,
    brandsEnabled,
    counts: {
      shops: shopPages,
      categories: categoryPages,
      cheapestCurated: cheapestPages,
      cheapestNoindex: noindexCheapestSlugs.length,
      brands: brandPages,
      basketIndex: basketIndexGenerated ? 1 : 0,
      skipped: skippedPages.length,
      sitemapUrls: coreEntries.length + generatedUrls.length,
    },
    generatedCheapestSlugs,
    noindexCheapestSlugs,
    skippedPages,
  };
  fs.writeFileSync(path.join(DIST_DIR, 'seo-report.json'), JSON.stringify(report, null, 2), 'utf8');

  console.log(
    `[seo] Generated ${generatedUrls.length} indexed pages (${shopPages} shops, ${categoryPages} categories, ${cheapestPages} curated staples${brandPages ? `, ${brandPages} brands` : ''}${basketIndexGenerated ? ', 1 basket index' : ''}), ${noindexCheapestSlugs.length} noindex discovery pages, ${skippedPages.length} skipped -> sitemap.xml (${coreEntries.length + generatedUrls.length} URLs)`
  );
  if (skippedPages.length > 0) {
    for (const s of skippedPages) {
      console.log(`[seo] Skipped ${s.slug}: ${s.reason}`);
    }
  }
}

main();
