import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {
  getStapleSpecViolation,
  isSingleGenericWordTitle,
} from './seo-helpers.mjs';

const __filename = fileURLToPath(import.meta.url);
const ROOT = process.cwd();
const DEFAULT_DIST = path.join(ROOT, 'dist');
const DEFAULT_STAPLES = path.join(ROOT, 'src', 'data', 'seoStaples.json');

function decodeHtml(raw) {
  return String(raw || '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

export function extractTableRowsFromHtml(html) {
  const theadMatch = String(html || '').match(/<thead>([\s\S]*?)<\/thead>/i);
  const tbodyMatch = String(html || '').match(/<tbody>([\s\S]*?)<\/tbody>/i);
  if (!theadMatch || !tbodyMatch) return {headers: [], rows: []};

  const headers = [...theadMatch[1].matchAll(/<th[^>]*>([\s\S]*?)<\/th>/gi)].map((m) =>
    decodeHtml(m[1].replace(/<[^>]+>/g, '')).trim().toLowerCase()
  );
  const productIdx = headers.indexOf('product');
  const shopIdx = headers.indexOf('shop');

  const rows = [];
  for (const tr of tbodyMatch[1].matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)) {
    const cells = [...tr[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((m) =>
      decodeHtml(m[1].replace(/<[^>]+>/g, '')).trim()
    );
    if (cells.length === 0) continue;
    rows.push({
      name: productIdx >= 0 ? (cells[productIdx] || '') : '',
      shop: shopIdx >= 0 ? (cells[shopIdx] || '').replace(/\s*\*$/, '') : '',
    });
  }
  return {headers, rows};
}

function extractTagText(html, tagName) {
  const m = String(html || '').match(new RegExp(`<${tagName}[^>]*>([\\s\\S]*?)<\\/${tagName}>`, 'i'));
  return m ? decodeHtml(m[1].replace(/<[^>]+>/g, '')).trim() : '';
}

function hasNoIndexFollow(html) {
  return /<meta\s+name=["']robots["']\s+content=["'][^"']*noindex[^"']*follow[^"']*["']/i.test(
    String(html || '')
  );
}

export function verifySeoBuild({
  distDir = DEFAULT_DIST,
  staplesPath = DEFAULT_STAPLES,
  minRows = 3,
} = {}) {
  const violations = [];
  const curatedSpecs = JSON.parse(fs.readFileSync(staplesPath, 'utf8'));
  const specBySlug = new Map(curatedSpecs.map((s) => [s.slug, s]));
  const cheapestDir = path.join(distDir, 'cheapest');

  let checkedCurated = 0;
  let checkedNonCurated = 0;

  if (fs.existsSync(cheapestDir)) {
    const entries = fs.readdirSync(cheapestDir, {withFileTypes: true});
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const slug = entry.name;
      const htmlPath = path.join(cheapestDir, slug, 'index.html');
      if (!fs.existsSync(htmlPath)) continue;

      const html = fs.readFileSync(htmlPath, 'utf8');
      const spec = specBySlug.get(slug);
      const title = extractTagText(html, 'title');
      const h1 = extractTagText(html, 'h1');

      if (!spec) {
        checkedNonCurated++;
        if (!hasNoIndexFollow(html)) {
          violations.push(`/cheapest/${slug}/ is not in seoStaples.json and is missing <meta name="robots" content="noindex,follow">`);
        }
        continue;
      }

      checkedCurated++;
      if (hasNoIndexFollow(html)) {
        violations.push(`/cheapest/${slug}/ is in seoStaples.json but unexpectedly has noindex`);
      }

      if (isSingleGenericWordTitle(spec.title) || isSingleGenericWordTitle(h1) || isSingleGenericWordTitle(title)) {
        violations.push(`/cheapest/${slug}/ has a single generic word title ("${h1 || title}")`);
      }

      const {rows} = extractTableRowsFromHtml(html);
      if (rows.length < minRows) {
        violations.push(`/cheapest/${slug}/ has ${rows.length} rows (minimum ${minRows})`);
      }

      for (const row of rows) {
        const err = getStapleSpecViolation({name: row.name}, spec);
        if (err) {
          violations.push(`/cheapest/${slug}/ row "${row.name}" violated spec: ${err}`);
        }
      }
    }
  }

  const sitemapPath = path.join(distDir, 'sitemap.xml');
  if (fs.existsSync(sitemapPath)) {
    const xml = fs.readFileSync(sitemapPath, 'utf8');
    const locMatches = [...xml.matchAll(/<loc>([^<]+)<\/loc>/gi)];
    for (const m of locMatches) {
      const loc = decodeHtml(m[1]);
      const match = loc.match(/\/cheapest\/([^/?#]+)\/?$/i);
      if (match && !specBySlug.has(match[1])) {
        violations.push(`sitemap.xml contains non-curated /cheapest/${match[1]}/ URL`);
      }
    }
  }

  return {
    ok: violations.length === 0,
    checkedCurated,
    checkedNonCurated,
    violations,
  };
}

function runCli() {
  const result = verifySeoBuild();
  if (!result.ok) {
    console.error(`[verify-seo] FAILED with ${result.violations.length} violation(s):`);
    for (const v of result.violations) {
      console.error(`  - ${v}`);
    }
    process.exitCode = 1;
    return;
  }
  console.log(
    `[verify-seo] PASSED (${result.checkedCurated} curated /cheapest/ pages verified, ${result.checkedNonCurated} non-curated pages confirmed noindex & excluded from sitemap).`
  );
}

const isMain =
  typeof process.argv[1] === 'string' &&
  path.basename(process.argv[1]) === 'verify-seo-pages.mjs' &&
  path.resolve(process.argv[1]) === __filename;

if (isMain) {
  runCli();
}
