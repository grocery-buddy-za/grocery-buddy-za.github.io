import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createBoundedTtlSet,
  shouldRunCompactFallbackQuery,
} from './imageCache';

test('createBoundedTtlSet tracks TTL expiry, LRU eviction, and serialization', () => {
  const store = createBoundedTtlSet({maxEntries: 2, defaultTtlMs: 1000});
  store.add('https://example.com/a.webp', 100);
  store.add('https://example.com/b.webp', 200);
  assert.equal(store.has('https://example.com/a.webp', 500), true);
  assert.equal(store.has('https://example.com/a.webp', 1100), false); // expired

  store.add('https://example.com/c.webp', 1200);
  store.add('https://example.com/d.webp', 1300);
  // maxEntries = 2, so b should be evicted
  assert.equal(store.size(), 2);
  assert.equal(store.has('https://example.com/b.webp', 1150), false);
  assert.equal(store.has('https://example.com/c.webp', 1300), true);
  assert.equal(store.has('https://example.com/d.webp', 1300), true);

  const dumped = store.serialize(1300);
  const restored = createBoundedTtlSet({maxEntries: 2, defaultTtlMs: 1000});
  const count = restored.hydrate(
    {...dumped, 'https://example.com/stale.webp': 900, bad: 'nope'},
    1300
  );
  assert.equal(count, 2);
  assert.equal(restored.has('https://example.com/c.webp', 1300), true);
  assert.equal(restored.has('https://example.com/stale.webp', 1300), false);
});

test('shouldRunCompactFallbackQuery skips identical or too-short retry terms', () => {
  assert.equal(shouldRunCompactFallbackQuery('Clover Milk', 'Clover Milk'), false);
  assert.equal(shouldRunCompactFallbackQuery('Clover Milk', 'clover milk '), false);
  assert.equal(shouldRunCompactFallbackQuery('Clover Milk 2L', 'ab'), false);
  assert.equal(
    shouldRunCompactFallbackQuery('Clover Full Cream Fresh Milk 2L', 'Clover Full Cream Milk'),
    true
  );
});
