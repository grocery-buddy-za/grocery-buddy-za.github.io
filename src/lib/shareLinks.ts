export const SHARE_BASE_URL = 'https://www.grocerybuddyza.co.za';

export function buildShareTrackedUrl(
  medium = 'list',
  baseUrl = SHARE_BASE_URL
): string {
  const url = new URL(baseUrl);
  url.searchParams.set('utm_source', 'share');
  url.searchParams.set('utm_medium', medium);
  return url.toString();
}

export const SHARED_LIST_TRACKED_URL = buildShareTrackedUrl('list');

export function buildShareFooterLine(medium = 'list'): string {
  return `Compare your own list free: ${buildShareTrackedUrl(medium)}`;
}
