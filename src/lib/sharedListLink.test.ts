import assert from 'node:assert/strict';
import test from 'node:test';
import {
  decodeSharedListLink,
  encodeSharedListLink,
  MAX_SHARED_LIST_URL_CHARS,
} from './sharedListLink';

test('encodeSharedListLink and decodeSharedListLink round-trip plain and compressed lists', async () => {
  const sample = [
    {name: '2l full cream milk', qty: 2},
    {name: 'Albany brown bread 700g', qty: 1},
    {name: 'White Star maize meal 5kg', qty: 1},
    {name: 'Large eggs 30', qty: 1},
  ];

  const plain = await encodeSharedListLink(sample, {
    baseUrl: 'https://www.grocerybuddyza.co.za/',
    forcePlain: true,
  });
  assert.equal(plain.oversized, false);
  assert.equal(plain.compressed, false);
  assert.ok(plain.url.startsWith('https://www.grocerybuddyza.co.za/?list='));
  assert.ok(plain.url.length <= MAX_SHARED_LIST_URL_CHARS);

  const decodedPlain = await decodeSharedListLink(plain.url);
  assert.deepEqual(decodedPlain, sample);

  const auto = await encodeSharedListLink(sample, {
    baseUrl: 'https://www.grocerybuddyza.co.za/',
  });
  assert.equal(auto.oversized, false);
  const decodedAuto = await decodeSharedListLink(auto.url);
  assert.deepEqual(decodedAuto, sample);
});

test('encodeSharedListLink handles oversize lists by capping URL length and reporting dropped items', async () => {
  const big = Array.from({length: 80}, (_, idx) => {
    const code = ((idx * 2654435761) >>> 0).toString(36);
    const code2 = (((idx + 7) * 1597334677) >>> 0).toString(36);
    const code3 = (((idx + 13) * 2246822519) >>> 0).toString(36);
    return {
      name: `Item-${code}-${code2}-${code3}-${idx + 1}pack-${(idx * 17) % 99}g`,
      qty: (idx % 3) + 1,
    };
  });

  const encoded = await encodeSharedListLink(big, {
    baseUrl: 'https://www.grocerybuddyza.co.za/',
    maxUrlChars: MAX_SHARED_LIST_URL_CHARS,
  });

  assert.equal(encoded.oversized, true);
  assert.ok(encoded.url.length <= MAX_SHARED_LIST_URL_CHARS);
  assert.ok(encoded.includedCount > 0);
  assert.ok(encoded.droppedCount > 0);
  assert.equal(encoded.includedCount + encoded.droppedCount, big.length);

  const decoded = await decodeSharedListLink(encoded.url);
  assert.ok(decoded && decoded.length === encoded.includedCount);
});

test('decodeSharedListLink rejects corrupt payloads and ignores legacy z2_ tokens', async () => {
  assert.equal(await decodeSharedListLink('https://www.grocerybuddyza.co.za/?list=not-valid!!!'), null);
  assert.equal(await decodeSharedListLink('https://www.grocerybuddyza.co.za/?list=z2_abc123'), null);
  assert.equal(await decodeSharedListLink(''), null);
});
