import {getApiJson} from './api';
import type {StoreCataloguesApiResponse} from './flyerRefresh';

function hasHttpsFlyerImage(data: StoreCataloguesApiResponse | null | undefined): boolean {
  if (!Array.isArray(data?.catalogues)) return false;
  return data.catalogues.some(
    (entry) =>
      Array.isArray(entry?.flyers) &&
      entry.flyers.some(
        (flyer) => typeof flyer?.image === 'string' && flyer.image.startsWith('https://')
      )
  );
}

export async function loadStoreCatalogues(
  path = '/api/store-catalogues'
): Promise<StoreCataloguesApiResponse> {
  try {
    const apiData = await getApiJson<StoreCataloguesApiResponse>(path);
    if (hasHttpsFlyerImage(apiData)) {
      return apiData;
    }
  } catch {
    // Fall back to static store-catalogues.json
  }

  const res = await fetch('/store-catalogues.json', {cache: 'no-cache'});
  if (!res.ok) {
    throw new Error(`Failed to load /store-catalogues.json (${res.status})`);
  }
  return (await res.json()) as StoreCataloguesApiResponse;
}
