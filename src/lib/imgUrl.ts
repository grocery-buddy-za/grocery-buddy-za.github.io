export const PRODUCT_IMAGES_BASE_URL =
  'https://shampollionn.github.io/grocery-buddy-za-product-images/public/img/';

/** Maps lowercase shop name to its subfolder in the hosted product-images repo. */
export const SHOP_FOLDERS: Record<string, string> = {
  checkers: 'checkers',
  pnp: 'pnp',
  makro: 'makro',
  shoprite: 'shoprite',
  spar: 'spar',
  woolworths: 'woolies',
  woolies: 'woolies',
  dischem: 'dischem',
  clicks: 'clicks',
  takealot: 'takealot',
};

/** Inline SVG placeholder swapped in if any <img> fails to load. */
export const PLACEHOLDER_IMAGE_URL =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64' fill='none'%3E%3Crect width='64' height='64' rx='12' fill='%23F4F4F5'/%3E%3Crect x='16' y='20' width='32' height='24' rx='4' stroke='%23A1A1AA' stroke-width='2.5'/%3E%3Ccircle cx='25' cy='28' r='2.5' fill='%23A1A1AA'/%3E%3Cpath d='M18 41l9-9 6 6 5-4 8 7' stroke='%23A1A1AA' stroke-width='2.5' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E";

const REPO_OR_LOCAL_IMG_PATH_RE =
  /^(?:https?:\/\/(?:shampollionn\.github\.io\/grocery-buddy-za-product-images|raw\.githubusercontent\.com\/[^/]+\/[^/]+\/[^/]+)\/)?(?:\.?\/)?(?:public\/)?img\/([^/]+)\/(.+)$/i;

/** Returns only the decoded filename segment from a bare filename, path, or URL. */
export function extractImageFilename(file: string): string {
  const trimmed = String(file || '').trim();
  if (!trimmed) return '';
  const withoutQuery = trimmed.split(/[?#]/, 1)[0];
  const normalized = withoutQuery.replace(/\\/g, '/').replace(/\/+$/, '');
  if (!normalized) return '';
  const slashIdx = normalized.lastIndexOf('/');
  const rawName = slashIdx >= 0 ? normalized.slice(slashIdx + 1) : normalized;
  if (!rawName || rawName === '.' || rawName === '..') return '';
  try {
    return decodeURIComponent(rawName);
  } catch {
    return rawName;
  }
}

/**
 * Builds the hosted GitHub Pages product image URL:
 * `{BASE}/{shopFolder}/{encodeURIComponent(filename)}`
 * Takes only the filename when passed a full path. Returns `''` if `shop` is not
 * in `SHOP_FOLDERS` or `file` has no valid filename.
 */
export function imgUrl(shop: string, file: string): string {
  const folder = SHOP_FOLDERS[String(shop || '').trim().toLowerCase()];
  if (!folder) return '';
  const filename = extractImageFilename(file);
  if (!filename) return '';
  return `${PRODUCT_IMAGES_BASE_URL}${folder}/${encodeURIComponent(filename)}`;
}

export function isHostedProductImageUrl(url?: string | null): boolean {
  if (!url) return false;
  return url.trim().startsWith(PRODUCT_IMAGES_BASE_URL);
}

/**
 * Builds the Tier-2 hosted GitHub Pages fallback URL when a Tier-1 retailer CDN
 * image fails. Returns `null` if already hosted on the GitHub Pages repo, or if
 * the URL has no extractable image filename or valid shop folder.
 */
export function buildRepoFallbackUrl(
  shop?: string | null,
  rawUrlOrFile?: string | null
): string | null {
  if (!shop || !rawUrlOrFile) return null;
  const trimmed = rawUrlOrFile.trim();
  if (!trimmed || /^data:/i.test(trimmed)) return null;
  if (isHostedProductImageUrl(trimmed)) return null;
  if (/^https?:\/\//i.test(trimmed)) {
    const filename = extractImageFilename(trimmed);
    if (!filename || !/\.(?:webp|png|jpe?g|gif|avif|svg)$/i.test(filename)) {
      return null;
    }
  }
  const built = imgUrl(shop, trimmed);
  return built || null;
}

const SUBFOLDER_SHOPS = new Set(['pnp', 'shoprite']);

/**
 * Normalizes any product image reference into a loadable URL:
 * - Local `/img/<shop>/<file>`, `public/img/<shop>/<file>`, old GitHub raw, or
 *   already-hosted GitHub Pages URLs -> built via `imgUrl(shop, file)` (preserving
 *   `images/` subfolder for `pnp` and `shoprite` hosted repo paths)
 * - Bare filenames or relative paths (e.g. `abc.webp`, `images/abc.webp`) -> built via `imgUrl(shop, file)`
 * - External third-party `https://` CDN URLs or `data:image/` URLs -> preserved as-is
 * - Unmapped local paths -> `null`
 */
export function resolveProductImageSrc(
  raw?: string | null,
  shop?: string | null
): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const normalizedSlashes = trimmed.replace(/\\/g, '/');
  const repoMatch = normalizedSlashes.match(REPO_OR_LOCAL_IMG_PATH_RE);
  if (repoMatch) {
    const folder = SHOP_FOLDERS[String(repoMatch[1] || '').trim().toLowerCase()];
    if (!folder) return null;
    const rawSubpath = repoMatch[2].split(/[?#]/, 1)[0];
    if (SUBFOLDER_SHOPS.has(folder) && /^images\//i.test(rawSubpath)) {
      const filename = extractImageFilename(rawSubpath);
      return filename
        ? `${PRODUCT_IMAGES_BASE_URL}${folder}/images/${encodeURIComponent(filename)}`
        : null;
    }
    const built = imgUrl(folder, repoMatch[2]);
    return built || null;
  }

  if (/^https?:\/\//i.test(trimmed) || /^data:image\//i.test(trimmed)) {
    return trimmed;
  }

  if (!shop) return null;
  const folder = SHOP_FOLDERS[String(shop).trim().toLowerCase()];
  if (!folder) return null;
  const bareNoQuery = normalizedSlashes.split(/[?#]/, 1)[0].replace(/^\.\//, '');
  if (SUBFOLDER_SHOPS.has(folder) && /^images\//i.test(bareNoQuery)) {
    const filename = extractImageFilename(bareNoQuery);
    return filename
      ? `${PRODUCT_IMAGES_BASE_URL}${folder}/images/${encodeURIComponent(filename)}`
      : null;
  }
  const built = imgUrl(folder, trimmed);
  return built || null;
}

/**
 * Resolves a pre-computed `fallbackImage` reference without cross-contaminating
 * bare filenames into the target item's store folder:
 * - `/img/<shop>/...` or `public/img/<shop>/...` -> resolved cleanly via source shop
 * - Other `public/<dir>/...` or `/<dir>/...` (excluding `/img/unknown/...`) -> clean `/...` local URL
 * - `https://` or `http://` external URLs -> preserved as-is
 */
export function resolveFallbackImageSrc(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const normalizedSlashes = trimmed.replace(/\\/g, '/');
  if (
    /^https?:\/\//i.test(trimmed) ||
    REPO_OR_LOCAL_IMG_PATH_RE.test(normalizedSlashes)
  ) {
    return resolveProductImageSrc(trimmed, undefined);
  }

  const cleanRel = normalizedSlashes
    .split(/[?#]/, 1)[0]
    .replace(/^\.\//, '')
    .replace(/^public\//i, '/');
  if (/^\/img\//i.test(cleanRel)) {
    return null;
  }
  if (cleanRel.startsWith('/') && !cleanRel.includes('..')) {
    return normalizedSlashes.startsWith('public/')
      ? '/' + normalizedSlashes.slice('public/'.length)
      : normalizedSlashes.startsWith('./public/')
        ? '/' + normalizedSlashes.slice('./public/'.length)
        : normalizedSlashes;
  }
  return null;
}

/** Safe `onError` handler that swaps a broken <img> to `PLACEHOLDER_IMAGE_URL` once. */
export function swapToPlaceholderImage(
  img: HTMLImageElement | null | undefined
): void {
  if (!img) return;
  img.onerror = null;
  if (img.src !== PLACEHOLDER_IMAGE_URL) {
    img.src = PLACEHOLDER_IMAGE_URL;
  }
}
