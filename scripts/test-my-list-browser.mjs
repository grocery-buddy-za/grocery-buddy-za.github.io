import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import zlib from 'node:zlib';

const DIST_DIR = path.resolve('dist');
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

function parseEvalResult(out) {
  const m = out.match(/### Result\s*\n([\s\S]*?)(?:\n### |$)/);
  if (!m) return out;
  const raw = m[1].trim();
  try {
    return JSON.parse(raw);
  } catch {
    return raw;
  }
}

function startStaticServer() {
  const server = http.createServer((req, res) => {
    const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
    if (urlPath === '/api/e' || urlPath === '/api/health') {
      res.writeHead(urlPath === '/api/health' ? 200 : 204, {
        'Content-Type': 'application/json',
      });
      res.end(urlPath === '/api/health' ? '{"ok":true}' : '');
      return;
    }
    if (urlPath === '/sw.js' || urlPath.startsWith('/workbox-')) {
      res.writeHead(404);
      res.end('Service worker blocked');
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
    if (compressible && /gzip/.test(req.headers['accept-encoding'] || '')) {
      const gz = zlib.gzipSync(body, {level: 6});
      headers['Content-Encoding'] = 'gzip';
      headers['Content-Length'] = gz.length;
      res.writeHead(200, headers);
      res.end(gz);
    } else {
      headers['Content-Length'] = body.length;
      res.writeHead(200, headers);
      res.end(body);
    }
  });

  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      resolve({
        server,
        url: `http://127.0.0.1:${server.address().port}/`,
      });
    });
  });
}

async function waitFor(predicateFn, timeoutMs = 15_000, label = 'condition') {
  const deadline = Date.now() + timeoutMs;
  let lastVal = null;
  while (Date.now() < deadline) {
    lastVal = await predicateFn();
    if (lastVal) return lastVal;
    await new Promise((r) => setTimeout(r, 350));
  }
  throw new Error(`Timed out waiting for ${label} (last: ${JSON.stringify(lastVal)})`);
}

async function evalJson(expr) {
  const out = await runCli(['eval', expr]);
  return parseEvalResult(out);
}

async function main() {
  assert.ok(fs.existsSync(path.join(DIST_DIR, 'index.html')), 'Run build before this browser test');
  fs.mkdirSync('.playwright-cli', {recursive: true});

  const {server, url} = await startStaticServer();
  try {
    await runCli(['close']).catch(() => {});
    await runCli(['open', '--browser=chromium', `${url}?view=order`]);
    await runCli(['resize', '390', '844']);

    // 1. Empty state + collapsed Spending & insights
    await waitFor(
      () => evalJson(`Boolean(document.querySelector('[data-testid="order-empty-state"]'))`),
      15_000,
      'empty My list state'
    );
    const emptyCheck = await evalJson(`(() => {
      const btn = document.querySelector('[data-testid="order-find-specials-btn"]');
      const insights = document.querySelector('[data-testid="spending-insights-toggle"]');
      const emptyBox = document.querySelector('[data-testid="order-empty-state"]');
      return {
        findSpecialsText: btn?.textContent?.trim() || '',
        insightsExpanded: insights?.getAttribute('aria-expanded') || '',
        emptyText: emptyBox?.innerText?.trim() || '',
      };
    })()`);
    assert.equal(emptyCheck.findSpecialsText, 'Find specials');
    assert.equal(emptyCheck.insightsExpanded, 'false');
    assert.ok(emptyCheck.emptyText.length > 0 && emptyCheck.emptyText.length < 180);
    console.log('[my-list] Empty state & collapsed Spending & insights verified');

    // 2. Click "Find specials", add the first special to the list
    await runCli(['click', '[data-testid="order-find-specials-btn"]']);
    await waitFor(
      () =>
        evalJson(`(() => {
          const btns = [...document.querySelectorAll('button')];
          return btns.some((b) => /add to list/i.test((b.textContent || '').trim()));
        })()`),
      20_000,
      'Add to list button on Specials'
    );
    const addedItem = await evalJson(`(() => {
      const btns = [...document.querySelectorAll('button')];
      const addBtn = btns.find((b) => /add to list/i.test((b.textContent || '').trim()));
      if (!addBtn) return null;
      addBtn.click();
      return {clicked: true, text: addBtn.textContent?.trim() || ''};
    })()`);
    assert.ok(addedItem?.clicked, 'Could not click Add to list button');
    console.log('[my-list] Added first special from Specials view');

    // 3. Navigate back to My list at top (no scroll)
    await new Promise((r) => setTimeout(r, 300));
    await evalJson(`(() => {
      const navBtns = [...document.querySelectorAll('nav button, header button')];
      const listBtn = navBtns.find((b) => /my list/i.test((b.textContent || '').trim()));
      if (listBtn) {
        listBtn.click();
        return true;
      }
      return false;
    })()`);

    await waitFor(
      () => evalJson(`Boolean(document.querySelector('[data-testid^="order-item-row-"]'))`),
      15_000,
      'added item in My list'
    );
    await evalJson(`window.scrollTo(0, 0)`);
    await new Promise((r) => setTimeout(r, 250));

    // 4. Verify 390px above-the-fold layout WITHOUT scrolling + order + compact buttons
    const layout = await evalJson(`(() => {
      const total = document.querySelector('[data-testid="order-running-total"]');
      const item = document.querySelector('[data-testid^="order-item-row-"]');
      const add = document.querySelector('[data-testid="order-add-item-section"]');
      const insights = document.querySelector('[data-testid="spending-insights-toggle"]');
      const share = document.querySelector('[data-testid="order-share-btn"]');
      const cheapest = document.querySelector('[data-testid="order-cheapest-store-btn"]');
      const more = document.querySelector('[data-testid="order-more-btn"]');
      const rect = (el) => {
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return {top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right), height: Math.round(r.height)};
      };
      const bottomNav = [...document.querySelectorAll('nav, [role="tablist"]')].find((el) => {
        const cs = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        return (
          (cs.position === 'fixed' || cs.position === 'sticky') &&
          r.height > 0 &&
          r.top > window.innerHeight / 2 &&
          r.bottom >= window.innerHeight - 8
        );
      });
      const bottomLimit = bottomNav ? Math.round(bottomNav.getBoundingClientRect().top) : window.innerHeight;
      return {
        scrollY: Math.round(window.scrollY),
        viewportW: window.innerWidth,
        viewportH: window.innerHeight,
        bottomLimit,
        total: rect(total),
        item: rect(item),
        add: rect(add),
        insights: rect(insights),
        insightsExpanded: insights?.getAttribute('aria-expanded'),
        shareVisible: Boolean(share && share.getBoundingClientRect().width > 0),
        cheapestVisible: Boolean(cheapest && cheapest.getBoundingClientRect().width > 0),
        moreVisible: Boolean(more && more.getBoundingClientRect().width > 0),
        hasClearAllOutsideMenu: [...document.querySelectorAll('button')].some((b) => (b.textContent || '').trim() === 'Clear all'),
      };
    })()`);
    console.log('[my-list] 390px layout metrics:', JSON.stringify(layout));

    assert.equal(layout.scrollY, 0, 'Must check without scrolling');
    assert.ok(layout.total && layout.item && layout.add && layout.insights, 'Missing required sections');
    assert.ok(layout.total.top >= 0 && layout.total.bottom <= layout.bottomLimit, 'Running total must be visible above fold');
    assert.ok(
      layout.item.top >= 0 && layout.item.bottom <= layout.bottomLimit,
      `Added item must be visible without scrolling (item ${layout.item.top}..${layout.item.bottom}, bottomLimit ${layout.bottomLimit})`
    );
    assert.ok(layout.total.top < layout.item.top, 'Running total must be above items');
    assert.ok(layout.item.top < layout.add.top, 'Items must be above Add item');
    assert.ok(layout.add.top < layout.insights.top, 'Add item must be above Spending & insights');
    assert.equal(layout.insightsExpanded, 'false', 'Spending & insights must start collapsed');
    assert.equal(layout.shareVisible, true, 'Share button must be visible');
    assert.equal(layout.cheapestVisible, true, 'Cheapest store button must be visible');
    assert.equal(layout.moreVisible, true, 'More button must be visible');
    assert.equal(layout.hasClearAllOutsideMenu, false, 'Clear all must be inside More menu');

    await runCli(['screenshot', '--filename=.playwright-cli/my-list-390px.png']);

    // 5. Open More menu -> verify options -> Clear all asks for confirmation
    await runCli(['click', '[data-testid="order-more-btn"]']);
    const menuText = await evalJson(`document.querySelector('[data-testid="order-more-menu"]')?.innerText || ''`);
    assert.match(menuText, /sort/i);
    assert.match(menuText, /unit prices/i);
    assert.match(menuText, /pdf/i);
    assert.match(menuText, /clear all/i);

    await runCli(['click', '[data-testid="order-clear-all-menu-btn"]']);
    const confirmVisible = await evalJson(`Boolean(document.querySelector('[data-testid="clear-all-confirm-dialog"]'))`);
    assert.equal(confirmVisible, true, 'Clear all must open confirmation dialog');

    // Cancel keeps the item
    await evalJson(`(() => {
      const dlg = document.querySelector('[data-testid="clear-all-confirm-dialog"]');
      const cancel = [...dlg.querySelectorAll('button')].find((b) => /cancel/i.test(b.textContent || ''));
      cancel?.click();
    })()`);
    const stillHasItem = await evalJson(`Boolean(document.querySelector('[data-testid^="order-item-row-"]'))`);
    assert.equal(stillHasItem, true, 'Cancelling Clear all must keep list items');

    // Confirm clears the list back to empty state
    await runCli(['click', '[data-testid="order-more-btn"]']);
    await runCli(['click', '[data-testid="order-clear-all-menu-btn"]']);
    await runCli(['click', '[data-testid="clear-all-confirm-btn"]']);
    await waitFor(
      () => evalJson(`Boolean(document.querySelector('[data-testid="order-empty-state"]'))`),
      5_000,
      'empty state after confirmed Clear all'
    );
    console.log('[my-list] More menu, Clear all confirmation & Cancel verified');
    console.log('ALL MY LIST 390PX BROWSER CHECKS PASSED');
  } finally {
    await runCli(['close']).catch(() => {});
    server.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
