import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {describe, it} from 'node:test';

describe('service worker image caching rules', () => {
  const viteConfig = fs.readFileSync(
    path.resolve(process.cwd(), 'vite.config.ts'),
    'utf8'
  );

  it('loads sw-cleanup.js and sw-push.js via workbox importScripts', () => {
    assert.match(viteConfig, /importScripts:\s*\[\s*'sw-cleanup\.js'\s*,\s*'sw-push\.js'\s*\]/);
    assert.ok(
      fs.existsSync(path.resolve(process.cwd(), 'public/sw-cleanup.js')),
      'public/sw-cleanup.js must exist'
    );
    assert.ok(
      fs.existsSync(path.resolve(process.cwd(), 'public/sw-push.js')),
      'public/sw-push.js must exist'
    );
  });

  it('does not include product-cdn-images-cache cross-origin rule', () => {
    assert.equal(
      viteConfig.includes('product-cdn-images-cache'),
      false,
      'product-cdn-images-cache must be removed from vite.config.ts'
    );
  });

  it('never caches status 0 for any image runtimeCaching rule', () => {
    const startIdx = viteConfig.indexOf('runtimeCaching:');
    assert.ok(startIdx !== -1, 'runtimeCaching must exist in vite.config.ts');
    const block = viteConfig.slice(startIdx, viteConfig.indexOf('devOptions:', startIdx));

    // Split into individual rule objects roughly by cacheName occurrence
    const rules = block.split(/\{\s*urlPattern:/).slice(1);
    assert.ok(rules.length > 0, 'expected runtimeCaching rules');

    for (const rule of rules) {
      const nameMatch = rule.match(/cacheName:\s*'([^']+)'/);
      const cacheName = nameMatch?.[1] || '';
      const isImageRule = /image|img/i.test(cacheName) && !/manifest/i.test(cacheName);
      if (cacheName === 'local-product-images-cache' || cacheName === 'image-proxy-cache') {
        assert.match(
          rule,
          /statuses:\s*\[\s*200\s*\]/,
          `${cacheName} must allow status [200] only`
        );
        assert.doesNotMatch(
          rule,
          /statuses:\s*\[[^\]]*\b0\b[^\]]*\]/,
          `${cacheName} must never include status 0`
        );
      } else if (isImageRule && /image/i.test(cacheName)) {
        assert.doesNotMatch(
          rule,
          /statuses:\s*\[[^\]]*\b0\b[^\]]*\]/,
          `${cacheName} must never include status 0`
        );
      }
    }
  });

  it('excludes heavy lazy chunks from first-visit precache and caches them on demand', () => {
    for (const pattern of [
      'firebase-*.js',
      'barcode-*.js',
      'orderPdf-*.js',
      'mealPlanPdf-*.js',
      'ContentStudioPage-*.js',
      'BuddyView-*.js',
    ]) {
      assert.ok(
        viteConfig.includes(pattern),
        `globIgnores must exclude ${pattern} from first-visit precache`
      );
    }
    assert.ok(
      viteConfig.includes("cacheName: 'lazy-js-chunks-cache'"),
      'runtimeCaching must cache lazy JS chunks on demand for offline use'
    );
    assert.ok(
      viteConfig.includes('-top|-today|-index|-shop-[a-z0-9-]+|-cat-[a-z0-9-]+'),
      'catalogue runtimeCaching must include catalogue-top.json, catalogue-today.json, catalogue-index.json, catalogue-shop-*.json, and catalogue-cat-*.json'
    );
    const catMatch = viteConfig.match(/urlPattern:\s*(\/\\\/catalogue[^\n]+?\/i)/);
    assert.ok(catMatch, 'catalogue-json-cache urlPattern regex must be present');
    const regexLiteral = catMatch[1];
    const lastSlash = regexLiteral.lastIndexOf('/');
    const catRe = new RegExp(
      regexLiteral.slice(1, lastSlash),
      regexLiteral.slice(lastSlash + 1)
    );
    for (const url of [
      '/catalogue.json',
      '/catalogue-top.json',
      '/catalogue-today.json',
      '/catalogue-index.json',
      '/catalogue-shop-checkers.json',
      '/catalogue-shop-clicks.json',
      '/catalogue-shop-dischem.json',
      '/catalogue-shop-makro.json',
      '/catalogue-shop-pnp.json',
      '/catalogue-shop-shoprite.json',
      '/catalogue-shop-spar.json',
      '/catalogue-shop-woolworths.json',
      '/catalogue-shop-pick-n-pay.json',
      '/catalogue-cat-dairy.json',
      '/catalogue-cat-top-20.json',
    ]) {
      assert.equal(catRe.test(url), true, `catalogue-json-cache must match ${url}`);
    }
    assert.equal(catRe.test('/catalogue-unknown.json'), false);
    assert.ok(
      viteConfig.includes('includeManifestIcons: false'),
      'includeManifestIcons must be false to exclude large 512px icons from first-visit precache'
    );
    assert.ok(
      viteConfig.includes('brand-[a-z0-9]+'),
      'product image manifest runtimeCaching must include sharded brand files'
    );
    assert.ok(
      viteConfig.includes('[a-z]+-[a-z0-9]+'),
      'product image manifest runtimeCaching must include sharded per-store files'
    );
  });
});
