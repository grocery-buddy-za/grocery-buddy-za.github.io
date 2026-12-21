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
});
