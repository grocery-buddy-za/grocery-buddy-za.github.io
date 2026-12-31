import {PRODUCT_IMAGES_HOST} from './imgUrl';
import type {ShopKey} from '../types/grocery';

export type ImageFinderConfidence = 'high' | 'medium' | 'low';

export type ImageFinderSource =
  | 'original-no-referrer'
  | 'store-og-image'
  | 'gemini-search'
  | 'open-food-facts'
  | 'sa-retailer-search';

export interface ImageFinderProduct {
  id: string;
  store: ShopKey;
  name: string;
  brand: string;
  size: string;
  barcode: string;
  eans: string[];
  category: string;
  originalUrl: string;
  pageUrl: string;
}

export interface ImageFinderFoundEntry {
  imageUrl: string;
  source: ImageFinderSource;
  confidence: ImageFinderConfidence;
  sourcePage?: string;
  width?: number;
  height?: number;
  mimeType?: string;
  foundAt: string;
}

export interface ImageFinderMissingEntry {
  productId: string;
  store: ShopKey;
  name: string;
  brand?: string;
  size?: string;
  barcode?: string;
  originalUrl?: string;
  pageUrl?: string;
  reason: string;
  attempts: string[];
  checkedAt: string;
}

export interface ImageFinderScanEntry {
  status: 'ok' | 'no-url' | 'broken';
  url?: string;
  width?: number;
  height?: number;
  reason?: string;
  scannedAt: string;
}

export interface ImageFinderPersistedState {
  version: 1;
  updatedAt: string;
  found: Record<string, ImageFinderFoundEntry>;
  missing: Record<string, ImageFinderMissingEntry>;
  scan: Record<string, ImageFinderScanEntry>;
}

export interface GeminiImageCandidate {
  imageUrl: string;
  sourcePage: string;
  confidence: ImageFinderConfidence;
}

export interface ParsedImageDimensions {
  width: number;
  height: number;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
}

export const MIN_IMAGE_DIMENSION = 150;
export const DETECT_CONCURRENCY = 10;
export const DEFAULT_BATCH_SIZE = 5;
export const DEFAULT_BATCH_DELAY_MS = 1500;

export const ALLOWED_RETAILER_DOMAINS: readonly string[] = [
  'checkers.co.za',
  'sixty60.co.za',
  'pnp.co.za',
  'makro.co.za',
  'woolworths.co.za',
  'woolworthsstatic.co.za',
  'shoprite.co.za',
  'dischem.co.za',
  'clicks.co.za',
  'takealot.com',
  'game.co.za',
  'spar.co.za',
  'boxer.co.za',
  'openfoodfacts.org',
  'openbeautyfacts.org',
];

const DIRECT_IMAGE_EXT_RE = /\.(jpe?g|png|webp)(?:$|[?#&/])/i;
const DISALLOWED_EXT_RE =
  /\.(svg|svgz|gif|ico|bmp|tiff?|avif|html?|php|aspx?|jsp|xml|json|pdf|mp4|webm|js|css)(?:$|[?#])/i;

const REJECTED_URL_PATTERNS: readonly RegExp[] = [
  new RegExp(PRODUCT_IMAGES_HOST.replace(/\./g, '\\.'), 'i'),
  /shampollionn\.github\.io\/grocery-buddy-za-product-images/i,
  /raw\.githubusercontent\.com\/.*grocery-buddy-za/i,
  /(?:^|[/_.-])(placeholder|coming[-_ ]?soon|image[-_ ]?coming|no[-_ ]?img|no[-_ ]?image|not[-_ ]?found|not[-_ ]?available|missing[-_ ]?image|default[-_ ]?product|default[-_ ]?image|fallback|img[-_ ]?unavailable)(?:$|[/_.-])/i,
  /(?:^|[/_.-])(logo|brand[-_ ]?logo|site[-_ ]?logo|store[-_ ]?logo|favicon|apple-touch-icon|sprite|spacer|blank|pixel|1x1|watermark|badge|icon[-_ ]?only|loader|spinner)(?:$|[/_.-])/i,
  /\/media\/gmd\/footer\//i,
  /\/static\/images\/(logo|placeholder|icons?)\b/i,
  /og[-_]?default/i,
  /social[-_]?share[-_]?default/i,
];

const SIZE_PATTERN_RE =
  /\b(\d+\s*[x×]\s*\d+(?:[.,]\d+)?\s*(?:ml|l|lt|ltr|g|kg|mg|cl|pack|pk|s|ea|caps|tabs|wipes)?|\d+(?:[.,]\d+)?\s*(?:ml|l|lt|ltr|g|kg|mg|cl|oz)\b(?:\s*[x×]\s*\d+)?|\d+\s*(?:pack|pk|piece|pcs|pce|sachets?|bags?|rolls?|sheets?|wipes?|nappies|diapers|pads|caps(?:ules)?|tabs(?:lets)?|eggs?|bottles?|cans?|tins?|bars?))\b/i;

const LEADING_NOISE_WORDS = new Set([
  'fresh',
  'organic',
  'new',
  'save',
  'combo',
  'bundle',
  'special',
  'value',
  'bulk',
  'buy',
  'assorted',
  'selected',
  'the',
  'a',
  'an',
  'original',
  'classic',
  'pure',
]);

export function isImageFinderAdminPath(pathname: string): boolean {
  return /^\/image-finder\/?$/i.test(String(pathname || '').trim());
}

export function isValidBarcode(raw?: string | null): boolean {
  if (!raw) return false;
  const digits = String(raw).replace(/\D/g, '');
  return digits.length >= 8 && digits.length <= 14;
}

export function extractBarcode(input: {
  eans?: string[];
  name?: string;
  pageUrl?: string;
  originalUrl?: string;
}): string {
  if (Array.isArray(input.eans)) {
    for (const candidate of input.eans) {
      const digits = String(candidate || '').replace(/\D/g, '');
      if (digits.length === 13 || digits.length === 8 || digits.length === 12 || digits.length === 14) {
        return digits;
      }
    }
  }
  const sources = [input.pageUrl, input.originalUrl, input.name];
  for (const src of sources) {
    if (!src) continue;
    // South African EAN-13 commonly starts with 600, also allow standard 13/12/8 digit product codes separated by non-digits
    const match = String(src).match(/(?:^|[^0-9])(600\d{10}|\d{13}|\d{12})(?:[^0-9]|$)/);
    if (match?.[1]) {
      return match[1];
    }
  }
  return '';
}

export function extractBrandAndSize(name: string): {brand: string; size: string} {
  const clean = String(name || '').replace(/\s+/g, ' ').trim();
  if (!clean) return {brand: '', size: ''};

  const sizeMatch = clean.match(SIZE_PATTERN_RE);
  const size = sizeMatch ? sizeMatch[0].replace(/\s+/g, ' ').trim() : '';

  const withoutSize = size ? clean.replace(size, ' ').trim() : clean;
  const words = withoutSize
    .split(/[\s,/|–—-]+/)
    .map((w) => w.replace(/^[^a-zA-Z0-9'&]+|[^a-zA-Z0-9'&]+$/g, ''))
    .filter(Boolean);

  const brandParts: string[] = [];
  for (const word of words) {
    const lower = word.toLowerCase();
    if (brandParts.length === 0 && (LEADING_NOISE_WORDS.has(lower) || /^\d+$/.test(word))) {
      continue;
    }
    if (/^\d+(?:g|kg|ml|l|pk)$/i.test(word)) break;
    brandParts.push(word);
    if (brandParts.length >= 2) break;
  }

  return {
    brand: brandParts.join(' '),
    size,
  };
}

export function isHttpOrHttpsUrl(raw?: string | null): boolean {
  if (!raw || typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed || /^javascript:|^data:|^blob:|^file:/i.test(trimmed)) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function isRejectedImageUrl(raw?: string | null): {
  rejected: boolean;
  reason?: string;
} {
  if (!raw || typeof raw !== 'string') {
    return {rejected: true, reason: 'Empty URL'};
  }
  const trimmed = raw.trim();
  if (!isHttpOrHttpsUrl(trimmed)) {
    return {rejected: true, reason: 'Invalid URL scheme'};
  }
  if (DISALLOWED_EXT_RE.test(trimmed)) {
    return {rejected: true, reason: 'Non-supported file extension (not jpg/png/webp)'};
  }
  for (const pattern of REJECTED_URL_PATTERNS) {
    if (pattern.test(trimmed)) {
      return {rejected: true, reason: 'Rejected logo, placeholder, or excluded host'};
    }
  }
  return {rejected: false};
}

export function hasDirectImageExtension(url: string): boolean {
  try {
    const parsed = new URL(url.trim());
    if (DIRECT_IMAGE_EXT_RE.test(parsed.pathname)) return true;
    const fmt = (
      parsed.searchParams.get('format') ||
      parsed.searchParams.get('fm') ||
      parsed.searchParams.get('ext') ||
      ''
    ).toLowerCase();
    return fmt === 'jpg' || fmt === 'jpeg' || fmt === 'png' || fmt === 'webp';
  } catch {
    return false;
  }
}

export function isAllowedImageMimeType(
  contentType?: string | null
): 'image/jpeg' | 'image/png' | 'image/webp' | null {
  if (!contentType) return null;
  const mime = contentType.split(';', 1)[0].trim().toLowerCase();
  if (mime === 'image/jpeg' || mime === 'image/jpg') return 'image/jpeg';
  if (mime === 'image/png') return 'image/png';
  if (mime === 'image/webp') return 'image/webp';
  return null;
}

/**
 * Pure binary header parser for JPEG, PNG, and WebP.
 * Verifies real image magic bytes (rejecting HTML/SVG/JSON disguised with .jpg)
 * and extracts pixel dimensions without native dependencies.
 */
export function parseImageDimensions(
  bytes: Uint8Array
): ParsedImageDimensions | null {
  if (!bytes || bytes.length < 12) return null;

  // PNG: 89 50 4E 47 0D 0A 1A 0A, IHDR width@16, height@20 (big-endian uint32)
  if (
    bytes.length >= 24 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    const width =
      ((bytes[16] << 24) | (bytes[17] << 16) | (bytes[18] << 8) | bytes[19]) >>> 0;
    const height =
      ((bytes[20] << 24) | (bytes[21] << 16) | (bytes[22] << 8) | bytes[23]) >>> 0;
    if (width > 0 && height > 0) {
      return {width, height, mimeType: 'image/png'};
    }
    return null;
  }

  // WebP: "RIFF" <4 bytes> "WEBP" <4-byte chunk>
  if (
    bytes.length >= 30 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    const chunk = String.fromCharCode(bytes[12], bytes[13], bytes[14], bytes[15]);
    if (chunk === 'VP8X') {
      const width = 1 + (bytes[24] | (bytes[25] << 8) | (bytes[26] << 16));
      const height = 1 + (bytes[27] | (bytes[28] << 8) | (bytes[29] << 16));
      if (width > 0 && height > 0) {
        return {width, height, mimeType: 'image/webp'};
      }
    } else if (chunk === 'VP8 ' && bytes[23] === 0x9d && bytes[24] === 0x01 && bytes[25] === 0x2a) {
      const width = (bytes[26] | (bytes[27] << 8)) & 0x3fff;
      const height = (bytes[28] | (bytes[29] << 8)) & 0x3fff;
      if (width > 0 && height > 0) {
        return {width, height, mimeType: 'image/webp'};
      }
    } else if (chunk === 'VP8L' && bytes[20] === 0x2f) {
      const b0 = bytes[21];
      const b1 = bytes[22];
      const b2 = bytes[23];
      const b3 = bytes[24];
      const width = 1 + (((b1 & 0x3f) << 8) | b0);
      const height = 1 + (((b3 & 0x0f) << 10) | (b2 << 2) | ((b1 & 0xc0) >> 6));
      if (width > 0 && height > 0) {
        return {width, height, mimeType: 'image/webp'};
      }
    }
    return null;
  }

  // JPEG: FF D8 FF ... scan for SOF0..SOF3, SOF5..SOF7, SOF9..SOF11, SOF13..SOF15
  if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    let offset = 2;
    while (offset + 4 < bytes.length) {
      while (offset < bytes.length && bytes[offset] !== 0xff) offset++;
      while (offset < bytes.length && bytes[offset] === 0xff) offset++;
      if (offset >= bytes.length) break;
      const marker = bytes[offset++];
      // Standalone markers without length
      if (marker === 0xd8 || marker === 0xd9 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
        continue;
      }
      if (marker === 0xda) break; // SOS: image data starts
      if (offset + 2 > bytes.length) break;
      const segLen = (bytes[offset] << 8) | bytes[offset + 1];
      if (segLen < 2) break;
      const isSof =
        (marker >= 0xc0 && marker <= 0xc3) ||
        (marker >= 0xc5 && marker <= 0xc7) ||
        (marker >= 0xc9 && marker <= 0xcb) ||
        (marker >= 0xcd && marker <= 0xcf);
      if (isSof && offset + 7 <= bytes.length) {
        const height = (bytes[offset + 3] << 8) | bytes[offset + 4];
        const width = (bytes[offset + 5] << 8) | bytes[offset + 6];
        if (width > 0 && height > 0) {
          return {width, height, mimeType: 'image/jpeg'};
        }
        return null;
      }
      offset += segLen;
    }
  }

  return null;
}

function decodeHtmlAttr(val: string): string {
  return val
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .trim();
}

function resolveCandidateUrl(raw: string, baseUrl: string): string | null {
  const decoded = decodeHtmlAttr(raw);
  if (!decoded || /^data:|^javascript:/i.test(decoded)) return null;
  try {
    const resolved = new URL(decoded, baseUrl).toString();
    const check = isRejectedImageUrl(resolved);
    return check.rejected ? null : resolved;
  } catch {
    return null;
  }
}

function extractAttr(tag: string, attrName: string): string | null {
  const re = new RegExp(
    `\\b${attrName}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'=<>` + '`' + `]+))`,
    'i'
  );
  const m = tag.match(re);
  if (!m) return null;
  return m[1] ?? m[2] ?? m[3] ?? null;
}

/**
 * Extracts og:image, twitter:image, meta[name="image"], link[rel="image_src"],
 * and JSON-LD Product.image URLs from HTML, ordered by priority and deduplicated.
 */
export function extractMetaImageCandidates(html: string, baseUrl: string): string[] {
  if (!html) return [];
  const ordered: string[] = [];
  const seen = new Set<string>();
  const add = (raw?: string | null) => {
    if (!raw || typeof raw !== 'string') return;
    const resolved = resolveCandidateUrl(raw, baseUrl);
    if (resolved && !seen.has(resolved)) {
      seen.add(resolved);
      ordered.push(resolved);
    }
  };

  const priorityBuckets: Record<string, string[]> = {
    ogSecure: [],
    og: [],
    metaImage: [],
    twitter: [],
    link: [],
    jsonLd: [],
  };

  const metaTags = html.match(/<meta\b[^>]*>/gi) || [];
  for (const tag of metaTags) {
    const prop = (extractAttr(tag, 'property') || '').toLowerCase().trim();
    const name = (extractAttr(tag, 'name') || '').toLowerCase().trim();
    const itemProp = (extractAttr(tag, 'itemprop') || '').toLowerCase().trim();
    const content = extractAttr(tag, 'content');
    if (!content) continue;

    if (prop === 'og:image:secure_url') {
      priorityBuckets.ogSecure.push(content);
    } else if (prop === 'og:image' || prop === 'og:image:url') {
      priorityBuckets.og.push(content);
    } else if (name === 'image' || itemProp === 'image') {
      priorityBuckets.metaImage.push(content);
    } else if (name === 'twitter:image' || name === 'twitter:image:src' || prop === 'twitter:image') {
      priorityBuckets.twitter.push(content);
    }
  }

  const linkTags = html.match(/<link\b[^>]*>/gi) || [];
  for (const tag of linkTags) {
    const rel = (extractAttr(tag, 'rel') || '').toLowerCase().trim();
    if (rel === 'image_src') {
      const href = extractAttr(tag, 'href');
      if (href) priorityBuckets.link.push(href);
    }
  }

  const ldRegex =
    /<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let ldMatch: RegExpExecArray | null;
  while ((ldMatch = ldRegex.exec(html)) !== null) {
    const rawJson = ldMatch[1]?.trim();
    if (!rawJson || rawJson.length > 200_000) continue;
    try {
      const parsed = JSON.parse(rawJson) as unknown;
      const nodes: unknown[] = Array.isArray(parsed)
        ? parsed
        : parsed && typeof parsed === 'object' && '@graph' in parsed && Array.isArray((parsed as {'@graph': unknown[]})['@graph'])
          ? (parsed as {'@graph': unknown[]})['@graph']
          : [parsed];
      for (const node of nodes) {
        if (!node || typeof node !== 'object') continue;
        const rec = node as Record<string, unknown>;
        const nodeType = String(rec['@type'] || '').toLowerCase();
        if (!nodeType.includes('product') && !rec.image) continue;
        const img = rec.image;
        if (typeof img === 'string') {
          priorityBuckets.jsonLd.push(img);
        } else if (Array.isArray(img)) {
          for (const entry of img) {
            if (typeof entry === 'string') priorityBuckets.jsonLd.push(entry);
            else if (entry && typeof entry === 'object' && typeof (entry as {url?: unknown}).url === 'string') {
              priorityBuckets.jsonLd.push((entry as {url: string}).url);
            }
          }
        } else if (img && typeof img === 'object' && typeof (img as {url?: unknown}).url === 'string') {
          priorityBuckets.jsonLd.push((img as {url: string}).url);
        }
      }
    } catch {
      // ignore malformed JSON-LD blocks
    }
  }

  for (const key of ['ogSecure', 'og', 'jsonLd', 'metaImage', 'twitter', 'link'] as const) {
    for (const url of priorityBuckets[key]) add(url);
  }

  return ordered;
}

export function parseGeminiImageJson(rawText: string): GeminiImageCandidate | null {
  if (!rawText || typeof rawText !== 'string') return null;
  const trimmed = rawText.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidateBlock = fenced?.[1]?.trim() || trimmed;

  const firstBrace = candidateBlock.indexOf('{');
  const lastBrace = candidateBlock.lastIndexOf('}');
  if (firstBrace < 0 || lastBrace <= firstBrace) return null;

  try {
    const parsed = JSON.parse(candidateBlock.slice(firstBrace, lastBrace + 1)) as Record<
      string,
      unknown
    >;
    const rawImage = typeof parsed.imageUrl === 'string' ? parsed.imageUrl.trim() : '';
    const rawPage = typeof parsed.sourcePage === 'string' ? parsed.sourcePage.trim() : '';
    const rawConf = typeof parsed.confidence === 'string' ? parsed.confidence.toLowerCase().trim() : 'low';
    const confidence: ImageFinderConfidence =
      rawConf === 'high' || rawConf === 'medium' || rawConf === 'low' ? rawConf : 'low';

    const imageUrl = isHttpOrHttpsUrl(rawImage) ? rawImage : '';
    const sourcePage = isHttpOrHttpsUrl(rawPage) ? rawPage : '';
    if (!imageUrl && !sourcePage) return null;
    return {imageUrl, sourcePage, confidence};
  } catch {
    return null;
  }
}

export function isPrivateOrReservedIp(ip: string): boolean {
  const clean = String(ip || '').trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!clean) return true;

  // IPv4-mapped IPv6 e.g. ::ffff:127.0.0.1
  if (clean.startsWith('::ffff:')) {
    return isPrivateOrReservedIp(clean.slice(7));
  }

  // IPv6 checks
  if (clean.includes(':')) {
    if (clean === '::' || clean === '::1') return true;
    const firstHextet = parseInt(clean.split(':')[0] || '0', 16);
    if (Number.isNaN(firstHextet)) return true;
    // fc00::/7 unique local, fe80::/10 link-local, ff00::/8 multicast
    if ((firstHextet & 0xfe00) === 0xfc00) return true;
    if ((firstHextet & 0xffc0) === 0xfe80) return true;
    if ((firstHextet & 0xff00) === 0xff00) return true;
    return false;
  }

  // IPv4 checks
  const parts = clean.split('.');
  if (parts.length !== 4) return true;
  const octets = parts.map((p) => (/^\d{1,3}$/.test(p) ? Number(p) : -1));
  if (octets.some((o) => o < 0 || o > 255)) return true;
  const [a, b] = octets;

  if (a === 0) return true; // 0.0.0.0/8 unspecified
  if (a === 10) return true; // 10.0.0.0/8 private
  if (a === 127) return true; // 127.0.0.0/8 loopback
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local & cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12 private
  if (a === 192 && b === 168) return true; // 192.168.0.0/16 private
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
  if (a === 198 && (b === 18 || b === 19)) return true; // benchmark
  if (a >= 224) return true; // multicast & reserved
  return false;
}

export function isBlockedHostname(hostname: string): boolean {
  const host = String(hostname || '').trim().toLowerCase().replace(/\.$/, '');
  if (!host) return true;
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === 'metadata.google.internal' ||
    host === 'metadata'
  ) {
    return true;
  }
  if (/^[\d.]+$/.test(host) || host.includes(':')) {
    return isPrivateOrReservedIp(host);
  }
  return !host.includes('.');
}

export function isAllowedRetailerHost(hostname: string): boolean {
  const host = String(hostname || '').trim().toLowerCase().replace(/\.$/, '');
  if (!host || isBlockedHostname(host)) return false;
  return ALLOWED_RETAILER_DOMAINS.some(
    (domain) => host === domain || host.endsWith(`.${domain}`)
  );
}

export function calculateRetryDelayMs(
  attempt: number,
  retryAfterHeader?: string | null,
  baseMs = 5000,
  maxMs = 120_000
): number {
  if (retryAfterHeader) {
    const trimmed = retryAfterHeader.trim();
    const numeric = Number(trimmed);
    if (Number.isFinite(numeric) && numeric > 0) {
      return Math.min(maxMs, Math.max(1000, Math.round(numeric * 1000)));
    }
    const parsedDate = Date.parse(trimmed);
    if (Number.isFinite(parsedDate)) {
      const diff = parsedDate - Date.now();
      if (diff > 0) return Math.min(maxMs, Math.max(1000, diff));
    }
  }
  const exp = baseMs * Math.pow(2, Math.max(0, Math.min(attempt, 6)));
  return Math.min(maxMs, Math.round(exp));
}

export function buildFoundExportPayload(
  found: Record<string, ImageFinderFoundEntry>
): Record<
  string,
  {
    imageUrl: string;
    source: ImageFinderSource;
    confidence: ImageFinderConfidence;
    sourcePage?: string;
    width?: number;
    height?: number;
    foundAt: string;
  }
> {
  const out: Record<
    string,
    {
      imageUrl: string;
      source: ImageFinderSource;
      confidence: ImageFinderConfidence;
      sourcePage?: string;
      width?: number;
      height?: number;
      foundAt: string;
    }
  > = {};
  for (const key of Object.keys(found).sort()) {
    const entry = found[key];
    if (!entry?.imageUrl) continue;
    out[key] = {
      imageUrl: entry.imageUrl,
      source: entry.source,
      confidence: entry.confidence,
      ...(entry.sourcePage ? {sourcePage: entry.sourcePage} : {}),
      ...(entry.width ? {width: entry.width} : {}),
      ...(entry.height ? {height: entry.height} : {}),
      foundAt: entry.foundAt,
    };
  }
  return out;
}

export function buildMissingExportPayload(
  missing: Record<string, ImageFinderMissingEntry>
): ImageFinderMissingEntry[] {
  return Object.values(missing).sort((a, b) =>
    a.store === b.store ? a.name.localeCompare(b.name) : a.store.localeCompare(b.store)
  );
}

/**
 * Browser-side image load tester using `new Image()`.
 * Verifies the URL loads cleanly and meets the minimum 150x150 pixel threshold.
 */
export function testImageInBrowser(
  url: string,
  options: {noReferrer?: boolean; timeoutMs?: number; signal?: AbortSignal} = {}
): Promise<{ok: boolean; width: number; height: number; reason?: string}> {
  const {noReferrer = false, timeoutMs = 6500, signal} = options;
  if (typeof window === 'undefined' || typeof Image === 'undefined') {
    return Promise.resolve({ok: false, width: 0, height: 0, reason: 'No browser Image API'});
  }
  const rejectCheck = isRejectedImageUrl(url);
  if (rejectCheck.rejected) {
    return Promise.resolve({ok: false, width: 0, height: 0, reason: rejectCheck.reason});
  }

  return new Promise((resolve) => {
    if (signal?.aborted) {
      resolve({ok: false, width: 0, height: 0, reason: 'Cancelled'});
      return;
    }
    const img = new Image();
    let settled = false;

    const finish = (res: {ok: boolean; width: number; height: number; reason?: string}) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
      img.onload = null;
      img.onerror = null;
      resolve(res);
    };

    const onAbort = () => {
      img.src = '';
      finish({ok: false, width: 0, height: 0, reason: 'Cancelled'});
    };

    signal?.addEventListener('abort', onAbort, {once: true});

    const timer = window.setTimeout(() => {
      img.src = '';
      finish({ok: false, width: 0, height: 0, reason: 'Timed out loading image'});
    }, timeoutMs);

    if (noReferrer) {
      img.referrerPolicy = 'no-referrer';
    }
    img.decoding = 'async';
    img.onload = () => {
      const w = img.naturalWidth || 0;
      const h = img.naturalHeight || 0;
      if (w < MIN_IMAGE_DIMENSION || h < MIN_IMAGE_DIMENSION) {
        finish({
          ok: false,
          width: w,
          height: h,
          reason: `Too small (${w}x${h}, need >= ${MIN_IMAGE_DIMENSION}x${MIN_IMAGE_DIMENSION})`,
        });
        return;
      }
      finish({ok: true, width: w, height: h});
    };
    img.onerror = () => {
      finish({ok: false, width: 0, height: 0, reason: 'Failed to load image'});
    };
    img.src = url;
  });
}

export async function runWithConcurrency<T>(
  items: readonly T[],
  limit: number,
  worker: (item: T, index: number) => Promise<void>,
  signal?: AbortSignal
): Promise<void> {
  const safeLimit = Math.max(1, Math.min(limit, items.length || 1));
  let cursor = 0;

  const runners = Array.from({length: safeLimit}, async () => {
    while (cursor < items.length) {
      if (signal?.aborted) return;
      const idx = cursor++;
      await worker(items[idx], idx);
    }
  });

  await Promise.all(runners);
}
