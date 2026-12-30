import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import test from 'node:test';
import {
  getRawCatalogueSignature,
  getSplitCatalogueSignature,
  isPartialSplitCataloguePayload,
  shouldFetchFullCatalogue,
  shouldSkipCatalogueReindex,
} from './catalogueRefresh';
import type {
  CatalogueSplitIndexPayload,
  RawCataloguePayload,
} from '../types/grocery';

function makeSplitPayload(
  overrides: Partial<CatalogueSplitIndexPayload> = {}
): CatalogueSplitIndexPayload {
  return {
    v: 11,
    updated: '2026-12-30T06:00:00Z',
    totalItems: 2,
    shops: {
      checkers: {validFrom: '2026-12-20', validUntil: '2026-12-31', itemCount: 1},
      pnp: {validFrom: '2026-12-20', validUntil: '2026-12-31', itemCount: 1},
    } as CatalogueSplitIndexPayload['shops'],
    categoryCounts: {pantry: 1, dairy: 1} as CatalogueSplitIndexPayload['categoryCounts'],
    stores: ['checkers', 'pnp'],
    categories: ['pantry', 'dairy'],
    rows: [
      ['Tastic Rice 2kg', 0, 39.99, 0],
      ['Clover Milk 2L', 1, 27.99, 1],
    ] as unknown as CatalogueSplitIndexPayload['rows'],
    ...overrides,
  };
}

function makeRawPayload(
  overrides: Partial<RawCataloguePayload> = {}
): RawCataloguePayload {
  return {
    updated: '2026-12-30T06:00:00Z',
    shops: {
      checkers: {
        validFrom: '2026-12-20',
        validUntil: '2026-12-31',
        items: [{name: 'Tastic Rice 2kg', price: 39.99}],
      },
      pnp: {
        validFrom: '2026-12-20',
        validUntil: '2026-12-31',
        items: [{name: 'Clover Milk 2L', price: 27.99}],
      },
    } as unknown as RawCataloguePayload['shops'],
    ...overrides,
  };
}

test('shouldFetchFullCatalogue always fetches on background refresh while skipping duplicate ensure calls', () => {
  assert.equal(shouldFetchFullCatalogue(false, false), true);
  assert.equal(shouldFetchFullCatalogue(true, false), false);
  // Background update check after cache load must still fetch from network
  assert.equal(shouldFetchFullCatalogue(true, true), true);
});

test('shouldSkipCatalogueReindex skips only when full catalogue is already indexed with matching signature', () => {
  assert.equal(shouldSkipCatalogueReindex('sig-a', 'sig-a', true, false), true);
  assert.equal(shouldSkipCatalogueReindex('sig-a', 'sig-b', true, false), false);
  assert.equal(shouldSkipCatalogueReindex('sig-a', 'sig-a', false, false), false);
  assert.equal(shouldSkipCatalogueReindex('', 'sig-a', true, false), false);
  assert.equal(shouldSkipCatalogueReindex('sig-a', '', true, false), false);
  assert.equal(shouldSkipCatalogueReindex('sig-a', 'sig-a', true, true), false);
});

test('getSplitCatalogueSignature is key-order stable and detects updates, shop meta, count, and row edits', () => {
  const base = makeSplitPayload();
  const reordered = makeSplitPayload({
    shops: {
      pnp: {validFrom: '2026-12-20', validUntil: '2026-12-31', itemCount: 1},
      checkers: {validFrom: '2026-12-20', validUntil: '2026-12-31', itemCount: 1},
    } as CatalogueSplitIndexPayload['shops'],
    categoryCounts: {dairy: 1, pantry: 1} as CatalogueSplitIndexPayload['categoryCounts'],
  });
  assert.equal(getSplitCatalogueSignature(base), getSplitCatalogueSignature(reordered));

  const updatedTime = makeSplitPayload({updated: '2026-12-30T07:00:00Z'});
  assert.notEqual(getSplitCatalogueSignature(base), getSplitCatalogueSignature(updatedTime));

  const changedShopDate = makeSplitPayload({
    shops: {
      checkers: {validFrom: '2026-12-20', validUntil: '2027-01-02', itemCount: 1},
      pnp: {validFrom: '2026-12-20', validUntil: '2026-12-31', itemCount: 1},
    } as CatalogueSplitIndexPayload['shops'],
  });
  assert.notEqual(getSplitCatalogueSignature(base), getSplitCatalogueSignature(changedShopDate));

  const changedPriceSameTimestamp = makeSplitPayload({
    rows: [
      ['Tastic Rice 2kg', 0, 34.99, 0],
      ['Clover Milk 2L', 1, 27.99, 1],
    ] as unknown as CatalogueSplitIndexPayload['rows'],
  });
  assert.notEqual(
    getSplitCatalogueSignature(base),
    getSplitCatalogueSignature(changedPriceSameTimestamp)
  );

  assert.equal(isPartialSplitCataloguePayload(base), false);
  assert.equal(isPartialSplitCataloguePayload(makeSplitPayload({isPartial: true})), true);
});

test('getRawCatalogueSignature is key-order stable and detects updates, dates, and price edits', () => {
  const base = makeRawPayload();
  const reordered = makeRawPayload({
    shops: {
      pnp: {
        validFrom: '2026-12-20',
        validUntil: '2026-12-31',
        items: [{name: 'Clover Milk 2L', price: 27.99}],
      },
      checkers: {
        validFrom: '2026-12-20',
        validUntil: '2026-12-31',
        items: [{name: 'Tastic Rice 2kg', price: 39.99}],
      },
    } as unknown as RawCataloguePayload['shops'],
  });
  assert.equal(getRawCatalogueSignature(base), getRawCatalogueSignature(reordered));

  const changedPrice = makeRawPayload({
    shops: {
      checkers: {
        validFrom: '2026-12-20',
        validUntil: '2026-12-31',
        items: [{name: 'Tastic Rice 2kg', price: 36.99}],
      },
      pnp: {
        validFrom: '2026-12-20',
        validUntil: '2026-12-31',
        items: [{name: 'Clover Milk 2L', price: 27.99}],
      },
    } as unknown as RawCataloguePayload['shops'],
  });
  assert.notEqual(getRawCatalogueSignature(base), getRawCatalogueSignature(changedPrice));
});

test('cache-then-network lifecycle fetches to check updates but only re-indexes when data changes', () => {
  const runLifecycle = (
    cached: CatalogueSplitIndexPayload,
    network: CatalogueSplitIndexPayload
  ) => {
    let fetchCount = 0;
    let indexCount = 0;
    let hasFullLoaded = false;
    let cachedSig = '';

    // 1. Index full cached payload
    indexCount += 1;
    hasFullLoaded = !isPartialSplitCataloguePayload(cached);
    if (hasFullLoaded) cachedSig = getSplitCatalogueSignature(cached);

    // 2. Background refresh with forceFetch=true, forceReindex=false
    if (shouldFetchFullCatalogue(hasFullLoaded, true)) {
      fetchCount += 1;
      const netSig = getSplitCatalogueSignature(network);
      if (!shouldSkipCatalogueReindex(cachedSig, netSig, hasFullLoaded, false)) {
        indexCount += 1;
        cachedSig = netSig;
      }
    }
    return {fetchCount, indexCount, cachedSig};
  };

  const cached = makeSplitPayload();
  const sameNetwork = makeSplitPayload();
  const unchanged = runLifecycle(cached, sameNetwork);
  assert.equal(unchanged.fetchCount, 1);
  assert.equal(unchanged.indexCount, 1);

  const updatedNetwork = makeSplitPayload({updated: '2026-12-30T08:00:00Z'});
  const changed = runLifecycle(cached, updatedNetwork);
  assert.equal(changed.fetchCount, 1);
  assert.equal(changed.indexCount, 2);
  assert.equal(changed.cachedSig, getSplitCatalogueSignature(updatedNetwork));
});

test('useAppCatalogue keeps fetching after cache load and skips re-indexing unchanged split and raw payloads', () => {
  const src = readFileSync(resolve('src/hooks/useAppCatalogue.ts'), 'utf8');
  assert.match(
    src,
    /if \(appliedFullCachedData\)\s*\{\s*const loaded = await fetchAndApplyFullCatalogue\(isActive,\s*true,\s*false\);/
  );
  assert.match(src, /shouldSkipCatalogueReindex\(\s*cachedSplitSigRef\.current,/);
  assert.match(src, /shouldSkipCatalogueReindex\(\s*cachedRawSigRef\.current,/);
  assert.doesNotMatch(src, /!force\s*&&\s*cachedSplitSigRef\.current/);
  // Signature must only be recorded after indexing actually succeeds
  assert.doesNotMatch(src, /cachedSplitSigRef\.current = splitSignature\(/);
});
