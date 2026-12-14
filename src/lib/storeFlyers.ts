export interface StoreFlyerSlide {
  title: string;
  validLabel: string;
  image: string;
  url?: string;
  expiresOn?: string; // Inclusive YYYY-MM-DD in Africa/Johannesburg
}

export interface ScoredFlyerSlide extends StoreFlyerSlide {
  score?: number;
}

/**
 * Normalize my-catalogue.co.za thumbnail URLs to their crisp 600px version
 * and strip trailing query strings when deriving a deduplication fingerprint.
 */
export function upgradeFlyerImageUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (/^https:\/\/my-catalogue\.co\.za\/public\/gimg\//i.test(trimmed)) {
    return trimmed.replace(/-350-580(\.(?:jpg|jpeg|png|webp))$/i, '-600-100000$1');
  }
  return trimmed;
}

function getImageIdentityKey(url: string): string {
  const cleaned = url.trim().toLowerCase().split('?')[0];
  // my-catalogue.co.za includes a numeric image ID before the size suffix, e.g. --3212463-350-580.jpg
  const myCatId = cleaned.match(/--(\d+)-\d+-\d+\.[a-z]+$/);
  if (myCatId) return `mycat:${myCatId[1]}`;
  // guzzle.co.za includes a numeric catalogue ID in /catalogue-pages/<id>/
  const guzzleId = cleaned.match(/\/catalogue-pages\/(\d+)\//);
  if (guzzleId) return `guzzle:${guzzleId[1]}`;
  return cleaned;
}

function getSemanticTitleKey(title: string, expiresOn?: string): string {
  const norm = title
    .toLowerCase()
    .replace(/&amp;/g, '&')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\b(?:catalogue|catalog|leaflet|specials|promotion|promo|gauteng|western cape|eastern cape|kwazulu natal|northern cape|free state|national)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // Shoprite's main 30 Nov - 27 Dec 2026 gifting leaflet appears under both titles across aggregators
  if (
    expiresOn &&
    (/\bchristmas favourites\b/.test(norm) ||
      /\bchristmas guaranteed with our low price gifting\b/.test(norm))
  ) {
    return `christmas-gifting|${expiresOn}`;
  }

  // Exact same non-empty normalized title + expiry date represents the same flyer
  if (norm && expiresOn) {
    return `${norm}|${expiresOn}`;
  }
  return norm ? `${norm}|nodate` : '';
}

export function isFlyerSlideActive(
  slide: Pick<StoreFlyerSlide, 'image' | 'expiresOn'>,
  todayIso: string
): boolean {
  if (!slide.image || !slide.image.trim()) return false;
  if (!slide.expiresOn) return true;
  return todayIso <= slide.expiresOn;
}

/**
 * Filter out expired slides, sort by descending score (preserving relative order on ties),
 * upgrade thumbnail resolutions where supported, deduplicate identical image IDs or
 * identical semantic title+expiry combinations, and cap at maxSlides.
 */
export function dedupeAndOrderFlyerSlides(
  slides: ScoredFlyerSlide[],
  todayIso: string,
  maxSlides = 6
): StoreFlyerSlide[] {
  const active = slides
    .map((s, idx) => ({
      slide: {
        title: s.title.trim() || 'Current specials',
        validLabel: s.validLabel.trim() || 'Current specials',
        image: upgradeFlyerImageUrl(s.image || ''),
        ...(s.url ? {url: s.url} : {}),
        ...(s.expiresOn ? {expiresOn: s.expiresOn} : {}),
      },
      score: s.score ?? 0,
      idx,
    }))
    .filter(({slide}) => isFlyerSlideActive(slide, todayIso));

  active.sort((a, b) => b.score - a.score || a.idx - b.idx);

  const seenImages = new Set<string>();
  const seenSemantic = new Set<string>();
  const out: StoreFlyerSlide[] = [];

  for (const {slide} of active) {
    const imgKey = getImageIdentityKey(slide.image);
    if (seenImages.has(imgKey)) continue;

    const semKey = getSemanticTitleKey(slide.title, slide.expiresOn);
    if (semKey && seenSemantic.has(semKey)) continue;

    seenImages.add(imgKey);
    if (semKey) seenSemantic.add(semKey);
    out.push(slide);
    if (out.length >= maxSlides) break;
  }

  return out;
}

/**
 * Safely step a flyer carousel index forwards or backwards with wrap-around.
 */
export function stepFlyerIndex(
  current: number,
  delta: number,
  total: number
): number {
  if (total <= 1) return 0;
  const safeCurrent = Number.isFinite(current) ? Math.trunc(current) : 0;
  const safeDelta = Number.isFinite(delta) ? Math.trunc(delta) : 0;
  return (((safeCurrent + safeDelta) % total) + total) % total;
}

/**
 * Clamp an active slide index after slide lists shrink (e.g. a cover image fails to load).
 */
export function clampFlyerIndex(current: number, total: number): number {
  if (total <= 0) return 0;
  if (!Number.isFinite(current) || current < 0) return 0;
  return Math.trunc(current) % total;
}

export function shouldForceCatalogueRefresh(rawParam: unknown): boolean {
  if (typeof rawParam !== 'string') return false;
  const clean = rawParam.trim().toLowerCase();
  return clean === '1' || clean === 'true' || clean === 'yes';
}

export function formatFlyerCheckedAtLabel(isoTimestamp?: string): string {
  if (!isoTimestamp || typeof isoTimestamp !== 'string') return '';
  const ms = Date.parse(isoTimestamp);
  if (!Number.isFinite(ms)) return '';
  try {
    return new Intl.DateTimeFormat('en-ZA', {
      timeZone: 'Africa/Johannesburg',
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(new Date(ms));
  } catch {
    return '';
  }
}

