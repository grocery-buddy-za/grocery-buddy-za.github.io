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

async function waitFor(predicateFn, timeoutMs = 20_000, label = 'condition') {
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
    await runCli(['open', '--browser=chromium', `${url}?view=specials`]);
    await runCli(['resize', '390', '844']);

    // 1. Wait for Specials cards and add two distinct items
    await waitFor(
      () =>
        evalJson(`(() => {
          const btns = [...document.querySelectorAll('button')].filter((b) =>
            /add to list/i.test((b.textContent || '').trim())
          );
          return btns.length >= 2;
        })()`),
      20_000,
      'two Add to list buttons on Specials'
    );

    const added = await evalJson(`(() => {
      const btns = [...document.querySelectorAll('button')].filter((b) =>
        /add to list/i.test((b.textContent || '').trim())
      );
      btns[0].click();
      btns[1].click();
      return {clickedCount: 2};
    })()`);
    assert.equal(added.clickedCount, 2, 'Expected to add two items');
    await new Promise((r) => setTimeout(r, 350));
    console.log('[cheapest-store] Added two items from Specials');

    // 2. Navigate to My list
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
      () =>
        evalJson(
          `document.querySelectorAll('[data-testid^="order-item-row-"]').length >= 2`
        ),
      15_000,
      'two added items in My list'
    );
    const listBefore = await evalJson(
      `[...document.querySelectorAll('[data-testid^="order-item-row-"]')].map((el) => el.getAttribute('data-testid'))`
    );
    console.log('[cheapest-store] My list has items:', listBefore.length);

    // 3. Tap Cheapest store -> expect sheet ON My list with shop totals
    await runCli(['click', '[data-testid="order-cheapest-store-btn"]']);
    await waitFor(
      () => evalJson(`Boolean(document.querySelector('[data-testid="cheapest-store-sheet"]'))`),
      10_000,
      'Cheapest store sheet to open'
    );
    await new Promise((r) => setTimeout(r, 500));

    const sheetCheck = await evalJson(`(() => {
      const sheet = document.querySelector('[data-testid="cheapest-store-sheet"]');
      const rows = [...document.querySelectorAll('[data-testid^="cheapest-shop-row-"]')];
      const rowsWithTotals = rows.filter((r) => /R\\d+\\.\\d{2}/.test(r.innerText || ''));
      const dialog = sheet?.closest('[role="dialog"]');
      return {
        stillOnMyList: Boolean(document.querySelector('[data-testid="order-running-total"]')),
        hasSingleShopHeadline: /cheapest single shop/i.test(dialog?.innerText || ''),
        currentListText: document.querySelector('[data-testid="cheapest-current-list-line"]')?.textContent?.trim() || '',
        hasCurrentListLine: /your list:\\s*R\\d+\\.\\d{2}\\s+at\\s+\\d+\\s+shop/i.test(
          document.querySelector('[data-testid="cheapest-current-list-line"]')?.textContent || ''
        ),
        hasSwapLabel: /includes \\d+ swaps?/i.test(sheet?.innerText || ''),
        hasBasisText: /based on current specials/i.test(dialog?.innerText || ''),
        rowCount: rows.length,
        rowsWithTotalsCount: rowsWithTotals.length,
        hasItemCountText: /of 2 items found/i.test(sheet?.innerText || ''),
        hasApplyButton: /apply /i.test(sheet?.innerText || '') || /use this split/i.test(sheet?.innerText || ''),
      };
    })()`);
    console.log('[cheapest-store] Sheet metrics:', JSON.stringify(sheetCheck));

    assert.equal(sheetCheck.stillOnMyList, true, 'Must stay on My list (not navigate to Today)');
    assert.equal(sheetCheck.hasSingleShopHeadline, true, 'Headline must be "Cheapest single shop"');
    assert.equal(sheetCheck.hasCurrentListLine, true, 'Must show current list total and shop count');
    assert.equal(sheetCheck.hasBasisText, true, 'Must say "Based on current specials"');
    assert.ok(sheetCheck.rowCount >= 2, 'Expected multiple shop rows');
    assert.ok(sheetCheck.rowsWithTotalsCount >= 1, 'Expected at least one shop total in ZAR');
    assert.equal(sheetCheck.hasItemCountText, true, 'Expected "of 2 items found" text');
    assert.equal(sheetCheck.hasApplyButton, true, 'Expected an Apply button');

    await runCli(['screenshot', '--filename=.playwright-cli/cheapest-store-sheet-390px.png']);

    // 4. Close sheet without applying -> list must remain unchanged
    await evalJson(`document.querySelector('[aria-label="Close cheapest store comparison"]')?.click()`);
    await waitFor(
      () => evalJson(`!document.querySelector('[data-testid="cheapest-store-sheet"]')`),
      5_000,
      'sheet to close'
    );
    const listAfterClose = await evalJson(
      `[...document.querySelectorAll('[data-testid^="order-item-row-"]')].map((el) => el.getAttribute('data-testid'))`
    );
    assert.deepEqual(listAfterClose, listBefore, 'List must not change unless shopper taps Apply');

    // 5. Tick the first item so Undo must restore ticked state too, then capture full snapshot
    await evalJson(`(() => {
      const row = document.querySelector('[data-testid^="order-item-row-"]');
      const checkBtn = row?.querySelector('button[aria-label*="in trolley"]');
      checkBtn?.click();
      return Boolean(checkBtn);
    })()`);
    await new Promise((r) => setTimeout(r, 200));

    const snapBefore = await evalJson(`(() => {
      const rows = [...document.querySelectorAll('[data-testid^="order-item-row-"]')];
      return {
        itemIds: rows.map((el) => el.getAttribute('data-testid')).sort(),
        totalText: document.querySelector('[data-testid="order-running-total"] p.font-mono')?.textContent?.trim() || '',
        estSavedText: document.querySelector('[data-testid="order-est-saved"]')?.textContent?.trim() || '',
        checkedCount: rows.filter((el) => Boolean(el.querySelector('button[aria-label*="unchecked"]'))).length,
      };
    })()`);
    assert.equal(snapBefore.checkedCount, 1, 'Expected first item to be ticked before Apply');
    console.log('[cheapest-store] Snapshot before Apply:', JSON.stringify(snapBefore));

    // 6. Re-open Cheapest store sheet and tap Apply on the top-ranked shop
    await runCli(['click', '[data-testid="order-cheapest-store-btn"]']);
    await waitFor(
      () => evalJson(`Boolean(document.querySelector('[data-testid="cheapest-store-sheet"]'))`),
      10_000,
      'Cheapest store sheet to reopen'
    );
    await new Promise((r) => setTimeout(r, 350));

    const applyInfo = await evalJson(`(() => {
      const btn = document.querySelector('[data-testid^="cheapest-apply-shop-"]');
      if (!btn) return null;
      const testId = btn.getAttribute('data-testid') || '';
      const label = (btn.textContent || '').replace(/^Apply\\s+/i, '').trim();
      btn.click();
      return {testId, label};
    })()`);
    assert.ok(applyInfo?.testId, 'Expected an Apply <shop> button');
    console.log('[cheapest-store] Tapped Apply for:', applyInfo.label);

    // 7. If swaps exist, confirm dialog MUST appear listing "becomes"
    await new Promise((r) => setTimeout(r, 250));
    const confirmVisible = await evalJson(
      `Boolean(document.querySelector('[data-testid="cheapest-swap-confirm-dialog"]'))`
    );
    if (confirmVisible) {
      const confirmCheck = await evalJson(`(() => {
        const dlg = document.querySelector('[data-testid="cheapest-swap-confirm-dialog"]');
        const text = dlg?.innerText || '';
        return {
          hasBecomes: /\\bbecomes\\b/i.test(text),
          swapCount: dlg?.querySelectorAll('[data-testid^="cheapest-confirm-swap-"]').length || 0,
        };
      })()`);
      assert.equal(confirmCheck.hasBecomes, true, 'Swap confirm dialog must list "<A> becomes <B>"');
      assert.ok(confirmCheck.swapCount >= 1, 'Expected at least 1 swap line in confirm dialog');
      await runCli(['screenshot', '--filename=.playwright-cli/cheapest-swap-confirm-390px.png']);
      await runCli(['click', '[data-testid="cheapest-confirm-apply-btn"]']);
      console.log('[cheapest-store] Confirmed swaps:', confirmCheck.swapCount);
    }

    // 8. Verify "List moved to <shop>" + Undo button banner
    await waitFor(
      () => evalJson(`Boolean(document.querySelector('[data-testid="order-move-undo-toast"]'))`),
      5_000,
      'List moved undo toast'
    );
    const toastInfo = await evalJson(`(() => {
      const el = document.querySelector('[data-testid="order-move-undo-toast"]');
      return {
        text: el?.innerText?.trim() || '',
        hasUndoBtn: Boolean(document.querySelector('[data-testid="order-move-undo-btn"]')),
      };
    })()`);
    assert.match(toastInfo.text, /List moved to /i);
    assert.equal(toastInfo.hasUndoBtn, true, 'Expected Undo button in move toast');
    await runCli(['screenshot', '--filename=.playwright-cli/order-move-undo-390px.png']);
    console.log('[cheapest-store] Move toast:', toastInfo.text);

    // Confirm banner persists beyond 2 seconds (actual duration is 12s)
    await new Promise((r) => setTimeout(r, 2000));
    const stillVisible = await evalJson(
      `Boolean(document.querySelector('[data-testid="order-move-undo-btn"]'))`
    );
    assert.equal(stillVisible, true, 'Undo banner must remain visible (at least 10s)');

    // 9. Tap Undo and assert EXACT restoration of items, total, Est. saved, and ticked state
    await runCli(['click', '[data-testid="order-move-undo-btn"]']);
    await waitFor(
      () => evalJson(`!document.querySelector('[data-testid="order-move-undo-toast"]')`),
      5_000,
      'Undo toast to dismiss after clicking Undo'
    );
    await new Promise((r) => setTimeout(r, 250));

    const snapAfterUndo = await evalJson(`(() => {
      const rows = [...document.querySelectorAll('[data-testid^="order-item-row-"]')];
      return {
        itemIds: rows.map((el) => el.getAttribute('data-testid')).sort(),
        totalText: document.querySelector('[data-testid="order-running-total"] p.font-mono')?.textContent?.trim() || '',
        estSavedText: document.querySelector('[data-testid="order-est-saved"]')?.textContent?.trim() || '',
        checkedCount: rows.filter((el) => Boolean(el.querySelector('button[aria-label*="unchecked"]'))).length,
      };
    })()`);
    console.log('[cheapest-store] Snapshot after Undo:', JSON.stringify(snapAfterUndo));
    assert.deepEqual(snapAfterUndo, snapBefore, 'Undo must restore exact previous list state');
    console.log('ALL CHEAPEST STORE SHEET BROWSER CHECKS PASSED');
  } finally {
    await runCli(['close']).catch(() => {});
    server.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
