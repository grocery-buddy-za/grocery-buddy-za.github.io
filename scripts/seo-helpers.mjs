/**
 * Pure helpers for static SEO landing page generation.
 * Shared by scripts/generate-seo-pages.mjs and src/lib/seoPages.test.ts.
 */

export const SPAR2U_NOTICE = 'SPAR2U app prices, in-store may differ';

export const DEFAULT_SITE_URL = 'https://www.grocerybuddyza.co.za';

export const LIVE_SHOPS = [
  { key: 'checkers', label: 'Checkers', color: '#007B7F', url: 'https://www.checkers.co.za' },
  { key: 'pnp', label: 'Pick n Pay', color: '#003876', url: 'https://www.pnp.co.za' },
  { key: 'shoprite', label: 'Shoprite', color: '#D9261C', url: 'https://www.shoprite.co.za' },
  { key: 'spar', label: 'SPAR', color: '#00843D', url: 'https://www.spar.co.za' },
  { key: 'woolworths', label: 'Woolworths', color: '#18181B', url: 'https://www.woolworths.co.za' },
  { key: 'makro', label: 'Makro', color: '#004B93', url: 'https://www.makro.co.za' },
  { key: 'dischem', label: 'Dis-Chem', color: '#007A33', url: 'https://www.dischem.co.za' },
  { key: 'clicks', label: 'Clicks', color: '#11468F', url: 'https://clicks.co.za' },
];

export const SHOP_LABEL_MAP = Object.fromEntries(LIVE_SHOPS.map((s) => [s.key, s.label]));

export const CATEGORY_LABELS = {
  produce: 'Fresh Fruit & Vegetables',
  pantry: 'Food Cupboard',
  snacks: 'Chocolates, Chips & Snacks',
  meat: 'Meat, Poultry & Seafood',
  deli: 'Deli & Party',
  bakery: 'Bakery',
  dairy: 'Milk, Dairy & Eggs',
  frozen: 'Frozen Food',
  drinks: 'Beverages',
  hot: 'Coffee, Tea & Hot Drinks',
  liquor: 'Liquor Store',
  baby: 'Baby',
  health: 'Health & Wellness',
  personal: 'Personal Care & Beauty',
  household: 'Household & Cleaning',
  pet: 'Pet Care',
  appliances: 'Appliances & Kitchenware',
  devices: 'Tech, Audio & Office',
  outdoor: 'Outdoor, Braai & DIY',
  toys: 'Toys & Games',
  other: 'Everyday Essentials',
};

export const SEASONAL_STAPLES = [
  // Braai
  { query: 'braai', group: 'braai', label: 'Braai Essentials' },
  { query: 'boerewors', group: 'braai', label: 'Boerewors' },
  { query: 'charcoal', group: 'braai', label: 'Charcoal' },
  { query: 'briquettes', group: 'braai', label: 'Braai Briquettes' },
  { query: 'braai spice', group: 'braai', label: 'Braai Spice' },
  { query: 'lamb chops', group: 'braai', label: 'Lamb Chops' },
  { query: 'beef steak', group: 'braai', label: 'Beef Steak' },
  { query: 'chicken wings', group: 'braai', label: 'Chicken Wings' },
  { query: 'chakalaka', group: 'braai', label: 'Chakalaka' },
  { query: 'firelighters', group: 'braai', label: 'Firelighters' },
  { query: 'sosaties', group: 'braai', label: 'Sosaties' },
  { query: 'braai sauce', group: 'braai', label: 'Braai Sauce' },
  // Festive
  { query: 'festive', group: 'festive', label: 'Festive Deals' },
  { query: 'gammon', group: 'festive', label: 'Gammon' },
  { query: 'christmas hamper', group: 'festive', label: 'Christmas Hampers' },
  { query: 'custard', group: 'festive', label: 'Custard' },
  { query: 'fruit cake', group: 'festive', label: 'Fruit Cake' },
  { query: 'ginger beer', group: 'festive', label: 'Ginger Beer' },
  { query: 'shortbread', group: 'festive', label: 'Shortbread' },
  { query: 'mince pies', group: 'festive', label: 'Mince Pies' },
  { query: 'trifle', group: 'festive', label: 'Trifle' },
  { query: 'biscuits', group: 'festive', label: 'Biscuits' },
  { query: 'sparkling juice', group: 'festive', label: 'Sparkling Juice' },
  // Back to school
  { query: 'back to school', group: 'back-to-school', label: 'Back to School' },
  { query: 'lunchbox', group: 'back-to-school', label: 'Lunchbox Snacks' },
  { query: 'juice box', group: 'back-to-school', label: 'Juice Boxes' },
  { query: 'exercise book', group: 'back-to-school', label: 'Exercise Books' },
  { query: 'stationery', group: 'back-to-school', label: 'Stationery' },
  { query: 'crayons', group: 'back-to-school', label: 'Crayons' },
  { query: 'pencils', group: 'back-to-school', label: 'Pencils' },
  { query: 'glue stick', group: 'back-to-school', label: 'Glue Sticks' },
  { query: 'water bottle', group: 'back-to-school', label: 'Water Bottles' },
  { query: 'backpack', group: 'back-to-school', label: 'School Backpacks' },
  { query: 'rusks', group: 'back-to-school', label: 'Rusks' },
  { query: 'yoghurt', group: 'back-to-school', label: 'Yoghurt' },
];

export const LEGAL_SITEMAP_PAGES = [
  { path: '/privacy.html', changefreq: 'monthly', priority: '0.4' },
  { path: '/terms.html', changefreq: 'monthly', priority: '0.4' },
  { path: '/legal.html', changefreq: 'monthly', priority: '0.4' },
  { path: '/delete-account.html', changefreq: 'monthly', priority: '0.3' },
];

/**
 * Convert any label/query into a clean URL slug.
 * e.g. "Coca-Cola 2L" -> "coca-cola-2l", "2.5kg white sugar" -> "2-5kg-white-sugar"
 */
export function toSeoSlug(raw) {
  return String(raw ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function escapeJsonForScript(obj) {
  return JSON.stringify(obj)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026');
}

export function formatZar(value) {
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) return '—';
  return `R${num.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')}`;
}

/**
 * Returns the Johannesburg ISO date string (YYYY-MM-DD) for a given Date.
 */
export function getJhbIsoDate(date = new Date()) {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Africa/Johannesburg',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(date);
    const y = parts.find((p) => p.type === 'year')?.value;
    const m = parts.find((p) => p.type === 'month')?.value;
    const d = parts.find((p) => p.type === 'day')?.value;
    if (y && m && d) return `${y}-${m}-${d}`;
  } catch {
    // fallback below
  }
  return date.toISOString().slice(0, 10);
}

/**
 * Determines whether a catalogue item is in-date as of todayIso.
 * Excludes items whose effective validUntil is strictly before todayIso.
 * Also excludes zero/negative/non-finite prices.
 */
export function isItemInDate(item, shopMetaMap, todayIso) {
  if (!item || typeof item.price !== 'number' || !Number.isFinite(item.price) || item.price <= 0) {
    return false;
  }
  const effectiveUntil = String(
    item.validUntil || shopMetaMap?.[item.store]?.validUntil || ''
  ).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(effectiveUntil) && effectiveUntil < todayIso) {
    return false;
  }
  return true;
}

/**
 * Computes effective single-unit price when a product has a multi-buy bundle.
 */
export function getEffectivePrice(item) {
  const mb = item?.multiBuy;
  if (mb && Number.isFinite(mb.singlePrice) && mb.singlePrice > 0) {
    return mb.singlePrice;
  }
  return item.price;
}

/**
 * Extracts a human-readable unit price string from a product name and price.
 * Never invents sizes; returns '—' when no unit size is present.
 */
export function computeUnitPriceLabel(name, price) {
  const text = String(name || '');
  const p = Number(price);
  if (!Number.isFinite(p) || p <= 0) return '—';

  // Multi-pack like "6 x 1L" or "12 x 400g"
  const multi = text.match(/\b(\d{1,3})\s*[x×]\s*(\d+(?:[.,]\d+)?)\s*(kg|g|l|ml)\b/i);
  if (multi) {
    const count = Number(multi[1]);
    const qty = Number(multi[2].replace(',', '.'));
    const unit = multi[3].toLowerCase();
    if (count > 0 && qty > 0) {
      const total = count * qty;
      return formatUnitPrice(p, total, unit);
    }
  }

  // Single weight/volume like "2L", "500g", "2.5kg", "750ml"
  const single = text.match(/\b(\d+(?:[.,]\d+)?)\s*(kg|g|l|ml)\b/i);
  if (single) {
    const qty = Number(single[1].replace(',', '.'));
    const unit = single[2].toLowerCase();
    if (qty > 0) return formatUnitPrice(p, qty, unit);
  }

  // Pack counts like "18 eggs", "18s", "18 pack", "18 rolls"
  const pack = text.match(/\b(\d{1,3})\s*(?:s\b|pack\b|rolls?\b|eggs?\b|bags?\b|teabags?\b)/i);
  if (pack) {
    const count = Number(pack[1]);
    if (count >= 2 && count <= 500) {
      return `R${(p / count).toFixed(2)} / ea`;
    }
  }

  return '—';
}

function formatUnitPrice(price, amount, unit) {
  if (unit === 'kg') return `R${(price / amount).toFixed(2)} / kg`;
  if (unit === 'g') {
    const per100g = (price / amount) * 100;
    return amount >= 1000
      ? `R${(price / (amount / 1000)).toFixed(2)} / kg`
      : `R${per100g.toFixed(2)} / 100g`;
  }
  if (unit === 'l') return `R${(price / amount).toFixed(2)} / L`;
  if (unit === 'ml') {
    return amount >= 1000
      ? `R${(price / (amount / 1000)).toFixed(2)} / L`
      : `R${((price / amount) * 100).toFixed(2)} / 100ml`;
  }
  return '—';
}

/**
 * Normalizes a staple query into matching tokens.
 * Handles size tokens like "2l" vs "2 l" safely.
 */
export function tokenizeSearchQuery(query) {
  const clean = String(query || '')
    .toLowerCase()
    .replace(/[^a-z0-9.\s]/g, ' ')
    .trim();
  if (!clean) return [];
  return clean.split(/\s+/).filter(Boolean);
}

/**
 * Matches a single product name against a list of query tokens.
 * Supports compact sizes like "2l" matching "2 l" or "2l".
 */
export function productMatchesTokens(lowerName, compactName, tokens) {
  if (tokens.length === 0) return false;
  for (const tk of tokens) {
    if (/^\d+(?:\.\d+)?(?:kg|g|l|ml)$/.test(tk)) {
      const compactTk = tk;
      if (!compactName.includes(compactTk)) return false;
    } else if (!lowerName.includes(tk)) {
      return false;
    }
  }
  return true;
}

/**
 * Filters and sorts matches for a query, returning the top N cheapest in-date items.
 */
export function pickCheapestMatches(items, query, { limit = 10 } = {}) {
  const tokens = tokenizeSearchQuery(query);
  if (tokens.length === 0) return [];
  const matches = [];
  for (const item of items) {
    const lowerName = item._lowerName ?? String(item.name || '').toLowerCase();
    const compactName = item._compactName ?? lowerName.replace(/\s+/g, '');
    if (productMatchesTokens(lowerName, compactName, tokens)) {
      matches.push(item);
    }
  }
  matches.sort((a, b) => getEffectivePrice(a) - getEffectivePrice(b) || a.name.localeCompare(b.name));
  return matches.slice(0, limit);
}

/**
 * Filters a pool strictly by the minimum results threshold for generating a page.
 */
export function meetsMinResults(items, minResults = 3) {
  return Array.isArray(items) && items.length >= minResults;
}

/**
 * Returns a SPAR notice string if any item or shop matches 'spar', else ''.
 * @param {{ shopKey?: string | null, items?: Array<{ store?: string }> }} [opts]
 */
export function getStoreNoticeForPage({ shopKey = null, items = [] } = {}) {
  if (shopKey === 'spar') return SPAR2U_NOTICE;
  if (Array.isArray(items) && items.some((it) => it.store === 'spar')) {
    return SPAR2U_NOTICE;
  }
  return '';
}

/**
 * Truncates text cleanly to a max length on a word boundary.
 */
export function truncateMeta(text, maxLen = 158) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  const sliced = clean.slice(0, maxLen - 1);
  const lastSpace = sliced.lastIndexOf(' ');
  return `${(lastSpace > 80 ? sliced.slice(0, lastSpace) : sliced).trim()}…`;
}

/**
 * Renders a compact, accessible, self-contained static HTML SEO landing page (< 60 KB).
 */
export function renderSeoPageHtml({
  siteUrl,
  canonicalPath,
  title,
  description,
  h1,
  intro,
  ctaHref,
  ctaLabel,
  catalogueDate,
  shopNotice,
  items,
  shopMetaMap,
  relatedLinks,
  breadcrumbs,
}) {
  const canonicalUrl = `${siteUrl.replace(/\/+$/, '')}${canonicalPath}`;
  const safeTitle = escapeHtml(title);
  const safeDesc = escapeHtml(truncateMeta(description, 158));
  const safeH1 = escapeHtml(h1);
  const safeIntro = escapeHtml(intro);
  const safeCtaHref = escapeHtml(ctaHref);
  const safeCtaLabel = escapeHtml(ctaLabel);
  const safeDate = escapeHtml(catalogueDate);

  const itemListSchema = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: h1,
    description: truncateMeta(description, 158),
    url: canonicalUrl,
    numberOfItems: items.length,
    itemListElement: items.map((item, idx) => {
      const price = getEffectivePrice(item);
      const until = item.validUntil || shopMetaMap?.[item.store]?.validUntil || '';
      const offer = {
        '@type': 'Offer',
        price: price.toFixed(2),
        priceCurrency: 'ZAR',
        seller: {
          '@type': 'Organization',
          name: SHOP_LABEL_MAP[item.store] || item.store,
        },
        ...(until ? { priceValidUntil: until } : {}),
      };
      return {
        '@type': 'ListItem',
        position: idx + 1,
        item: {
          '@type': 'Product',
          name: item.name,
          offers: offer,
        },
      };
    }),
  };

  const rowsHtml = items
    .map((item) => {
      const effPrice = getEffectivePrice(item);
      const shopLabel = SHOP_LABEL_MAP[item.store] || item.store;
      const unitPrice = computeUnitPriceLabel(item.name, effPrice);
      const until = item.validUntil || shopMetaMap?.[item.store]?.validUntil || 'Check store';
      const dealNote = item.store === 'spar' ? ' *' : '';
      return `<tr>
  <td class="col-name">${escapeHtml(item.name)}</td>
  <td>${escapeHtml(shopLabel)}${dealNote}</td>
  <td class="col-price">${escapeHtml(formatZar(effPrice))}</td>
  <td>${escapeHtml(unitPrice)}</td>
  <td>${escapeHtml(until)}</td>
  <td>Prices as of ${safeDate}</td>
</tr>`;
    })
    .join('\n');

  const relatedHtml = relatedLinks.length
    ? `<nav class="related" aria-label="Related price comparisons">
  <h2>Related comparisons</h2>
  <ul>
    ${relatedLinks
      .slice(0, 12)
      .map((l) => `<li><a href="${escapeHtml(l.href)}">${escapeHtml(l.label)}</a></li>`)
      .join('\n    ')}
  </ul>
</nav>`
    : '';

  const breadcrumbHtml = breadcrumbs.length
    ? `<nav class="crumbs" aria-label="Breadcrumb">${breadcrumbs
        .map((b, idx) =>
          idx < breadcrumbs.length - 1
            ? `<a href="${escapeHtml(b.href)}">${escapeHtml(b.label)}</a> <span aria-hidden="true">/</span> `
            : `<span>${escapeHtml(b.label)}</span>`
        )
        .join('')}</nav>`
    : '';

  const noticeHtml = shopNotice
    ? `<p class="notice" role="note">${escapeHtml(shopNotice)}</p>`
    : '';

  return `<!doctype html>
<html lang="en-ZA">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle}</title>
  <meta name="description" content="${safeDesc}" />
  <link rel="canonical" href="${escapeHtml(canonicalUrl)}" />
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="Grocery Buddy ZA" />
  <meta property="og:title" content="${safeTitle}" />
  <meta property="og:description" content="${safeDesc}" />
  <meta property="og:url" content="${escapeHtml(canonicalUrl)}" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${safeTitle}" />
  <meta name="twitter:description" content="${safeDesc}" />
  <script type="application/ld+json">${escapeJsonForScript(itemListSchema)}</script>
  <style>
    :root{--bg:#f8f9fa;--card:#ffffff;--ink:#111827;--muted:#4b5563;--line:#e5e7eb;--brand:#a10035;--brand-hover:#82002b;--soft:#fdf2f5}
    *{box-sizing:border-box}
    body{margin:0;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:var(--bg);color:var(--ink);line-height:1.5}
    .wrap{max-width:960px;margin:0 auto;padding:16px}
    header{background:var(--card);border-bottom:1px solid var(--line);padding:12px 16px}
    .brand{display:inline-flex;align-items:center;gap:8px;text-decoration:none;color:var(--ink);font-weight:800;font-size:18px}
    .crumbs{font-size:13px;color:var(--muted);margin:12px 0}
    .crumbs a{color:var(--muted);text-decoration:none}
    .crumbs a:hover{color:var(--brand)}
    .hero{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:20px;margin-bottom:16px}
    h1{font-size:clamp(24px,4vw,34px);line-height:1.2;margin:0 0 8px}
    .intro{margin:0 0 16px;color:var(--muted);font-size:15px}
    .cta{display:inline-block;background:var(--brand);color:#fff;text-decoration:none;font-weight:700;padding:12px 20px;border-radius:12px;font-size:15px}
    .cta:hover{background:var(--brand-hover)}
    .notice{margin:12px 0 0;padding:10px 12px;background:var(--soft);color:var(--brand);border-radius:10px;font-size:13px;font-weight:600}
    .card{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:16px;margin-bottom:16px;overflow-x:auto}
    h2{font-size:18px;margin:0 0 12px}
    table{width:100%;border-collapse:collapse;font-size:14px;min-width:600px}
    th,td{text-align:left;padding:10px 8px;border-bottom:1px solid var(--line);vertical-align:top}
    th{font-size:12px;text-transform:uppercase;letter-spacing:.03em;color:var(--muted)}
    .col-name{font-weight:600}
    .col-price{font-weight:800;white-space:nowrap;font-variant-numeric:tabular-nums}
    .related ul{list-style:none;padding:0;margin:0;display:flex;flex-wrap:wrap;gap:8px}
    .related a{display:inline-block;padding:8px 12px;background:var(--card);border:1px solid var(--line);border-radius:10px;text-decoration:none;color:var(--ink);font-size:13px;font-weight:600}
    .related a:hover{border-color:var(--brand);color:var(--brand)}
    footer{font-size:12px;color:var(--muted);padding:16px 0 32px;display:flex;flex-wrap:wrap;gap:12px;justify-content:space-between}
    footer a{color:var(--muted)}
  </style>
</head>
<body>
  <header>
    <div class="wrap" style="padding:0;display:flex;align-items:center;justify-content:space-between;gap:12px">
      <a class="brand" href="/">Grocery Buddy ZA</a>
      <a class="cta" style="padding:8px 14px;font-size:13px" href="/?view=buddy">Compare a full list</a>
    </div>
  </header>
  <main class="wrap">
    ${breadcrumbHtml}
    <section class="hero">
      <h1>${safeH1}</h1>
      <p class="intro">${safeIntro}</p>
      <a class="cta" href="${safeCtaHref}">${safeCtaLabel}</a>
      ${noticeHtml}
    </section>
    <section class="card">
      <h2>Top ${items.length} cheapest in-date matches</h2>
      <table>
        <thead>
          <tr>
            <th>Product</th>
            <th>Shop</th>
            <th>Price</th>
            <th>Unit price</th>
            <th>Deal ends</th>
            <th>Snapshot</th>
          </tr>
        </thead>
        <tbody>
          ${rowsHtml}
        </tbody>
      </table>
      <p style="font-size:12px;color:var(--muted);margin:12px 0 0">Prices as of ${safeDate}. Availability and prices vary by store and province.${shopNotice ? ` * ${escapeHtml(shopNotice)}.` : ''}</p>
    </section>
    ${relatedHtml}
    <footer>
      <span>Grocery Buddy ZA · Independent SA grocery price comparison</span>
      <span>
        <a href="/privacy.html">Privacy</a> ·
        <a href="/terms.html">Terms</a> ·
        <a href="/legal.html">Disclaimers</a>
      </span>
    </footer>
  </main>
</body>
</html>
`;
}

/**
 * Generates sitemap.xml XML text from a list of URL entries.
 */
export function buildSitemapXml(entries) {
  const rows = entries
    .map((e) => {
      const lastmod = e.lastmod ? `\n    <lastmod>${escapeHtml(e.lastmod)}</lastmod>` : '';
      const changefreq = e.changefreq ? `\n    <changefreq>${escapeHtml(e.changefreq)}</changefreq>` : '';
      const priority = e.priority ? `\n    <priority>${escapeHtml(e.priority)}</priority>` : '';
      return `  <url>\n    <loc>${escapeHtml(e.loc)}</loc>${lastmod}${changefreq}${priority}\n  </url>`;
    })
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${rows}\n</urlset>\n`;
}

/**
 * Extracts string entries from COMMON_SA_SUGGESTIONS in src/lib/saSuggestions.ts.
 */
export function extractSaSuggestionsFromSource(tsSource) {
  const match = String(tsSource || '').match(/COMMON_SA_SUGGESTIONS[^=]*=\s*\[([\s\S]*?)\];/);
  if (!match) return [];
  const entries = [];
  const strRe = /'([^']+)'|"([^"]+)"/g;
  let m;
  while ((m = strRe.exec(match[1])) !== null) {
    const val = (m[1] || m[2] || '').trim();
    if (val) entries.push(val);
  }
  return entries;
}
