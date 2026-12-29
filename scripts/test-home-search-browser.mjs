import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import zlib from 'node:zlib';

const DIST_DIR = path.resolve('dist');
const KNOWN_SHOPS = [
  'Checkers',
  'Shoprite',
  'Pick n Pay',
  'SPAR',
  'Woolworths',
  'Makro',
  'Dis-Chem',
  'Clicks',
];
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json',
};

function runCli(args) {
  return new Promise((resolve, reject) => {
    const p = spawn('playwright-cli', args, {stdio: ['ignore', 'pipe', 'pipe']});
    let out = '';
    let err = '';
    p.stdout.on('data', (d) => (out += d));
    p.stderr.on('data', (d) => (err += d));
    p.on('close', (code) => {
      if (code === 0) resolve(out);
      else reject(new Error(`playwright-cli ${args.join(' ')} failed (${code}): ${err || out}`));
    });
  });
}

function parseEvalString(out) {
  const m = out.match(/### Result\s*\n([\s\S]*?)(?:\n### |$)/);
  if (!m) return out;
  const raw = m[1].trim();
  try {
    return JSON.parse(raw);
  } catch {
    return raw;
  }
}

function countDistinctShopsInText(text) {
  const found = [];
  for (const label of KNOWN_SHOPS) {
    const re = new RegExp(`\\b${label}\\b`, 'i');
    if (re.test(text)) found.push(label);
  }
  return found;
}

function startStaticServer(opts = {}) {
  const state = {
    blockSw: Boolean(opts.blockSw),
    failFullCatalogue: Boolean(opts.failFullCatalogue),
    fullCatalogueDelayMs: Number(opts.fullCatalogueDelayMs) || 0,
    reqs: [],
    fullCatalogueFinishedAt: null,
  };

  const server = http.createServer((req, res) => {
    const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
    const isFullCat = urlPath === '/catalogue-index.json' || urlPath === '/catalogue.json';
    if (urlPath === '/api/e' || urlPath === '/api/health') {
      res.writeHead(urlPath === '/api/health' ? 200 : 204, {
        'Content-Type': 'application/json',
      });
      res.end(urlPath === '/api/health' ? '{"ok":true}' : '');
      return;
    }
    if (state.blockSw && (urlPath === '/sw.js' || urlPath.startsWith('/workbox-'))) {
      res.writeHead(404);
      res.end('Service worker blocked');
      state.reqs.push({url: urlPath, status: 404, gz: 0, finishedAt: Date.now()});
      return;
    }
    if (state.failFullCatalogue && isFullCat) {
      res.writeHead(500, {'Content-Type': 'application/json'});
      res.end('{"error":"simulated failure"}');
      state.reqs.push({url: urlPath, status: 500, gz: 0, finishedAt: Date.now()});
      return;
    }

    let filePath = path.join(DIST_DIR, urlPath === '/' ? 'index.html' : urlPath);
    if (
      !filePath.startsWith(DIST_DIR) ||
      !fs.existsSync(filePath) ||
      fs.statSync(filePath).isDirectory()
    ) {
      filePath = path.join(DIST_DIR, 'index.html');
    }
    const ext = path.extname(filePath).toLowerCase();
    const body = fs.readFileSync(filePath);
    const compressible = ['.html', '.js', '.css', '.json', '.svg', '.webmanifest'].includes(ext);
    const headers = {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
    };
    const sendResponse = () => {
      if (res.writableEnded || res.destroyed) return;
      let wireBytes = body.length;
      if (compressible && /gzip/.test(req.headers['accept-encoding'] || '')) {
        const gz = zlib.gzipSync(body, {level: 6});
        wireBytes = gz.length;
        headers['Content-Encoding'] = 'gzip';
        headers['Content-Length'] = gz.length;
        res.writeHead(200, headers);
        res.end(gz);
      } else {
        headers['Content-Length'] = body.length;
        res.writeHead(200, headers);
        res.end(body);
      }
      const finishedAt = Date.now();
      state.reqs.push({url: urlPath, status: 200, gz: wireBytes, finishedAt});
      if (urlPath === '/catalogue-index.json' && state.fullCatalogueFinishedAt === null) {
        state.fullCatalogueFinishedAt = finishedAt;
      }
    };

    if (isFullCat && state.fullCatalogueDelayMs > 0) {
      setTimeout(sendResponse, state.fullCatalogueDelayMs);
    } else {
      sendResponse();
    }
  });

  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      resolve({
        server,
        state,
        url: `http://127.0.0.1:${server.address().port}/`,
      });
    });
  });
}

async function readFirstScreenState() {
  const out = await runCli([
    'eval',
    `(() => {
      const input = document.querySelector('[data-testid="home-search-input"]');
      const headline = document.querySelector('#compare-welcome-title');
      const rect = input?.getBoundingClientRect();
      const paints = performance.getEntriesByType('paint');
      const fcp = paints.find((p) => p.name === 'first-contentful-paint');
      const topEntry = performance.getEntriesByType('resource').find((r) => /\\/catalogue-top\\.json$/.test(r.name));
      const fullEntry = performance.getEntriesByType('resource').find((r) => /\\/catalogue-index\\.json$/.test(r.name));
      return {
        hasInput: Boolean(input && rect && rect.width > 0 && rect.height > 0),
        headlineText: headline?.innerText?.trim() || '',
        fcpMs: fcp ? Math.round(fcp.startTime) : null,
        topEndMs: topEntry ? Math.round(topEntry.responseEnd) : null,
        fullStartMs: fullEntry ? Math.round(fullEntry.startTime) : null,
        fullEndMs: fullEntry ? Math.round(fullEntry.responseEnd) : null,
      };
    })()`,
  ]);
  return parseEvalString(out);
}

async function waitForFirstScreen(timeoutMs = 15_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const data = await readFirstScreenState().catch(() => null);
    if (data && typeof data === 'object' && data.hasInput && data.headlineText) {
      return data;
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error('Timed out waiting for home first screen to render');
}

async function readSearchState() {
  const out = await runCli([
    'eval',
    `(() => {
      const card = document.querySelector('[data-testid="preview-price-bars-card"]') || document.querySelector('[data-testid="home-quick-compare-card"]');
      const rows = [...document.querySelectorAll('[data-testid^="home-compare-row-"]')];
      const stores = [...new Set(rows.map((el) => el.getAttribute('data-testid').replace('home-compare-row-', '')))];
      const rowLabels = rows.map((el) => el.querySelector('button[aria-label]')?.getAttribute('aria-label') || '').filter(Boolean);
      return {
        loading: Boolean(document.querySelector('[data-testid="home-search-loading"]')),
        error: Boolean(document.querySelector('[data-testid="home-search-error"]')),
        stores,
        rowLabels,
        cardText: card?.innerText || '',
      };
    })()`,
  ]);
  return parseEvalString(out);
}

async function waitForCompareCard(timeoutMs = 15_000, predicate = null) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const data = await readSearchState();
    if (data && typeof data === 'object' && !data.loading) {
      const ready = predicate ? predicate(data) : Boolean(data.stores?.length || data.cardText || data.error);
      if (ready) return data;
    }
    await new Promise((r) => setTimeout(r, 400));
  }
  throw new Error('Timed out waiting for home search loader to settle');
}

async function runSearchScenario({label, blockSw, checkFirstVisitBudget}) {
  // Measure real browser Performance paint timing against /catalogue-index.json
  // responseEnd (with no artificial CLI-skewed wall-clock race).
  const {server, state, url} = await startStaticServer({
    blockSw,
    fullCatalogueDelayMs: 1500,
  });
  try {
    await runCli(['close']).catch(() => {});
    await runCli(['open', '--browser=chromium', url]);
    await runCli(['resize', '390', '844']);

    const firstScreen = await waitForFirstScreen();
    assert.equal(firstScreen.hasInput, true, `[${label}] Home search input must render on first screen`);
    assert.ok(
      firstScreen.fcpMs !== null,
      `[${label}] Expected browser first-contentful-paint metric`
    );
    assert.ok(
      firstScreen.fullEndMs === null || firstScreen.fcpMs < firstScreen.fullEndMs,
      `[${label}] First screen paint (${firstScreen.fcpMs} ms) must happen before /catalogue-index.json finishes (${firstScreen.fullEndMs} ms)`
    );
    console.log(
      `[${label}] FCP ${firstScreen.fcpMs} ms vs /catalogue-index.json start=${firstScreen.fullStartMs ?? 'pending'} ms end=${firstScreen.fullEndMs ?? 'pending'} ms (catalogue-top end=${firstScreen.topEndMs ?? 'n/a'} ms, headline: "${firstScreen.headlineText}")`
    );

    if (checkFirstVisitBudget) {
      await new Promise((r) => setTimeout(r, 25_000));
      const fullCatReqs = state.reqs.filter((r) => r.url === '/catalogue-index.json');
      const totalGz = state.reqs.reduce((s, r) => s + r.gz, 0);
      const firstScreenGz = state.reqs
        .filter((r) => r.url !== '/catalogue-index.json')
        .reduce((s, r) => s + r.gz, 0);
      console.log(
        `[${label}] First-visit 25s untouched: ${(firstScreenGz / 1024).toFixed(1)} KB gz excl. background index (${(totalGz / 1024).toFixed(1)} KB gz total, /catalogue-index.json requests: ${fullCatReqs.length})`
      );
      const byUrl = new Map();
      for (const r of state.reqs) {
        if (r.url === '/catalogue-index.json') continue;
        byUrl.set(r.url, (byUrl.get(r.url) || 0) + r.gz);
      }
      const topReqs = [...byUrl.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 12)
        .map(([u, gz]) => `${u} (${(gz / 1024).toFixed(1)} KB)`)
        .join(', ');
      assert.ok(
        firstScreenGz < 1024 * 1024,
        `First-visit 25s non-index payload must be < 1024 KB gz, got ${(firstScreenGz / 1024).toFixed(1)} KB. Top: ${topReqs}`
      );
      assert.equal(
        state.reqs.some((r) => /^\/product-images-[a-z]+\.json$/.test(r.url)),
        false,
        'Full per-store product image manifests must not load on home screen'
      );
      assert.equal(
        state.reqs.some((r) => r.url.startsWith('/price-history/')),
        false,
        'price-history shards must not load on home screen'
      );
      assert.equal(
        state.reqs.some((r) => r.url.includes('BuddyView')),
        false,
        'BuddyView chunk must not load on home screen'
      );
    } else {
      await new Promise((r) => setTimeout(r, 1500));
    }

    await runCli(['click', '[data-testid="home-search-input"]']);
    await runCli(['type', 'maize meal']);

    const settled = await waitForCompareCard(
      25_000,
      (data) =>
        data.error ||
        (state.reqs.some((r) => r.url === '/catalogue-index.json' && r.status === 200) &&
          data.stores.length >= 2)
    );
    assert.ok(
      state.reqs.some((r) => r.url === '/catalogue-index.json' && r.status === 200),
      `[${label}] Expected 200 /catalogue-index.json before search results settled`
    );
    assert.equal(settled.loading, false, `[${label}] Loader must disappear once loaded`);
    assert.equal(settled.error, false, `[${label}] Unexpected error state on valid load`);

    const shops = settled.stores.length ? settled.stores : countDistinctShopsInText(settled.cardText || '');
    console.log(`[${label}] maize meal matched shops (${shops.length}): ${shops.join(', ')}`);
    assert.ok(
      shops.length >= 2,
      `[${label}] Expected maize meal results from >= 2 shops, got ${shops.length}: ${settled.cardText}`
    );

    const consoleOut = await runCli(['console']).catch(() => '');
    if (!blockSw) {
      assert.doesNotMatch(consoleOut, /Errors:\s*[1-9]/, `[${label}] Unexpected console errors: ${consoleOut}`);
    }
  } finally {
    await runCli(['close']).catch(() => {});
    server.close();
  }
}

async function runErrorAndRetryScenario() {
  const {server, state, url} = await startStaticServer({
    blockSw: true,
    failFullCatalogue: true,
  });
  try {
    await runCli(['close']).catch(() => {});
    await runCli(['open', '--browser=chromium', url]);
    await runCli(['resize', '390', '844']);
    await new Promise((r) => setTimeout(r, 1500));

    await runCli(['click', '[data-testid="home-search-input"]']);
    await runCli(['type', 'maize meal']);

    const failed = await waitForCompareCard(15_000, (data) => data.error);
    assert.equal(failed.loading, false, '[error-retry] Loader must stop after failure');
    assert.equal(failed.error, true, '[error-retry] Expected error UI with Retry button');
    console.log('[error-retry] Verified error message and Retry button appear on 500 failure');

    // Restore server and click Retry
    const beforeRetryIdx = state.reqs.length;
    state.failFullCatalogue = false;
    await runCli(['click', '[data-testid="home-search-retry"]']);

    const recovered = await waitForCompareCard(
      20_000,
      (data) =>
        !data.error &&
        state.reqs.slice(beforeRetryIdx).some((r) => r.url === '/catalogue-index.json' && r.status === 200) &&
        data.stores.length >= 2
    );
    assert.ok(recovered, '[error-retry] Retry button did not load maize meal results');
    const shops = recovered.stores.length ? recovered.stores : countDistinctShopsInText(recovered.cardText);
    console.log(`[error-retry] Retry recovered maize meal results from ${shops.length} shops: ${shops.join(', ')}`);
    assert.ok(shops.length >= 2, `[error-retry] Expected >= 2 shops after Retry, got ${shops.length}`);
  } finally {
    await runCli(['close']).catch(() => {});
    server.close();
  }
}

async function main() {
  assert.ok(fs.existsSync(path.join(DIST_DIR, 'index.html')), 'Run npm run build before this browser test');
  await runSearchScenario({label: 'sw-blocked', blockSw: true, checkFirstVisitBudget: false});
  await runSearchScenario({label: 'sw-enabled', blockSw: false, checkFirstVisitBudget: true});
  await runErrorAndRetryScenario();
  console.log('ALL HOME SEARCH BROWSER CHECKS PASSED');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
