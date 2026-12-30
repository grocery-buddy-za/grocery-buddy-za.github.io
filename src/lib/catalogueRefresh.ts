import type {
  CatalogueSplitIndexPayload,
  RawCataloguePayload,
} from '../types/grocery';

function stableRecordString(record: Record<string, unknown> | undefined): string {
  if (!record || typeof record !== 'object') return '{}';
  const sorted: Record<string, unknown> = {};
  for (const key of Object.keys(record).sort()) {
    sorted[key] = record[key];
  }
  return JSON.stringify(sorted);
}

export function getSplitCatalogueCount(
  payload: CatalogueSplitIndexPayload | undefined
): number {
  return payload
    ? (payload.rows?.length ?? payload.items?.length ?? payload.totalItems ?? 0)
    : 0;
}

export function isPartialSplitCataloguePayload(
  payload: CatalogueSplitIndexPayload | undefined
): boolean {
  if (!payload) return false;
  return Boolean(payload.isPartial);
}

/**
 * Cheap deterministic signature for a full split catalogue index payload.
 * Used to skip re-indexing when a network update check returns the same data
 * that was already indexed from cache.
 */
export function getSplitCatalogueSignature(
  payload: CatalogueSplitIndexPayload | undefined
): string {
  if (!payload) return '';
  const list = payload.rows ?? payload.items;
  const count = getSplitCatalogueCount(payload);
  const firstEntry =
    Array.isArray(list) && list.length > 0 ? JSON.stringify(list[0]) : '';
  const lastEntry =
    Array.isArray(list) && list.length > 1
      ? JSON.stringify(list[list.length - 1])
      : '';
  return [
    payload.v ?? '',
    payload.updated ?? '',
    count,
    stableRecordString(payload.shops as Record<string, unknown> | undefined),
    stableRecordString(
      payload.categoryCounts as Record<string, unknown> | undefined
    ),
    firstEntry,
    lastEntry,
  ].join('|');
}

/**
 * Cheap deterministic signature for a monolithic /catalogue.json payload.
 */
export function getRawCatalogueSignature(
  payload: RawCataloguePayload | undefined
): string {
  if (!payload?.shops || typeof payload.shops !== 'object') return '';
  const shopSummary: Record<string, unknown> = {};
  for (const key of Object.keys(payload.shops).sort()) {
    const shop = payload.shops[key as keyof typeof payload.shops];
    if (!shop) continue;
    const items = Array.isArray(shop.items) ? shop.items : [];
    const firstItem = items[0] ? JSON.stringify(items[0]) : '';
    const lastItem = items.length > 1 ? JSON.stringify(items[items.length - 1]) : '';
    shopSummary[key] = {
      vf: shop.validFrom ?? '',
      vu: shop.validUntil ?? '',
      n: items.length,
      f: firstItem,
      l: lastItem,
    };
  }
  return [
    (payload as {v?: number}).v ?? '',
    payload.updated ?? '',
    JSON.stringify(shopSummary),
  ].join('|');
}

/**
 * Whether a network check should run.
 * Background refresh after loading from cache passes forceFetch=true so the app
 * always checks the network for updates.
 */
export function shouldFetchFullCatalogue(
  hasFullLoaded: boolean,
  forceFetch: boolean
): boolean {
  return forceFetch || !hasFullLoaded;
}

/**
 * Whether indexing can be skipped because the network payload matches what is
 * already indexed in memory.
 */
export function shouldSkipCatalogueReindex(
  indexedSig: string,
  networkSig: string,
  hasFullIndexedCatalogue: boolean,
  forceReindex = false
): boolean {
  if (forceReindex || !hasFullIndexedCatalogue) return false;
  if (!indexedSig || !networkSig) return false;
  return indexedSig === networkSig;
}
