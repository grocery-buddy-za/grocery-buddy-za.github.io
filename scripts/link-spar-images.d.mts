export const SOURCE_STORES: readonly string[];
export const MIN_IMAGE_DIMENSION: number;
export const SPAR_OWN_BRAND_RE: RegExp;
export const STRICT_MATCH_DROP_WORDS: ReadonlySet<string>;

export function isSparOwnBrandName(rawName: string): boolean;
export function makeSparMatchKey(rawName: string): string | null;
export function makeSparStrictSetMatchKey(rawName: string): string | null;

export interface ParsedImageDimensions {
  format: 'png' | 'gif' | 'webp' | 'jpeg';
  width: number;
  height: number;
}

export interface ImageDimCacheEntry {
  ok: boolean;
  width: number;
  height: number;
  format?: string;
  status?: number;
  error?: string;
  checkedAt?: string;
}

export function parseImageDimensions(buffer: Buffer): ParsedImageDimensions | null;
export function isAcceptableImageDim(
  dim: ImageDimCacheEntry | null | undefined,
  minPx?: number
): boolean;
export function imagePixelArea(dim: ImageDimCacheEntry | null | undefined): number;

export interface ImageCandidate {
  store: string;
  name: string;
  url: string;
}

export function selectBestImageCandidate(
  candidates: ImageCandidate[],
  currentUrl: string | null,
  dimCache: Record<string, ImageDimCacheEntry>,
  minPx?: number
): {
  action: 'link' | 'upgrade' | 'keep' | 'skip';
  chosen: ImageCandidate | null;
  dim: ImageDimCacheEntry | null;
  previousDim?: ImageDimCacheEntry | null;
};

export interface SparImageMatch {
  sparKey: string;
  sparName: string;
  sourceStore: string;
  sourceName: string;
  previousUrl: string | null;
  url: string;
  width?: number | null;
  height?: number | null;
  previousWidth?: number | null;
  previousHeight?: number | null;
  action: 'link' | 'upgrade';
  matchType?: 'exact' | 'strict-set';
}

export interface LinkSparImagesResult {
  nextExact: Record<string, string>;
  linkedCount: number;
  strictSetLinkedCount: number;
  upgradedCount: number;
  changedCount: number;
  keptCount: number;
  skippedOwnBrand: number;
  skippedSmallOrBroken: number;
  byStore: Record<string, number>;
  matches: SparImageMatch[];
  changes: SparImageMatch[];
  strictSetChanges: SparImageMatch[];
}

export function linkSparImages(
  catalogue: {
    shops?: Record<string, {items?: Array<{name?: string}>}>;
  },
  manifest: {
    exact?: Record<string, string>;
    brand?: Record<string, string>;
    updated?: string;
    v?: number;
  },
  options?: {
    dimCache?: Record<string, ImageDimCacheEntry> | null;
    minPx?: number;
  }
): LinkSparImagesResult;

export interface SparReviewCandidate {
  store: string;
  name: string;
  url: string;
  score: number;
  width: number | null;
  height: number | null;
}

export interface SparReviewItem {
  sparName: string;
  sizeKey: string;
  candidates: SparReviewCandidate[];
}

export function findLikelySparReviewMatches(
  catalogue: {
    shops?: Record<string, {items?: Array<{name?: string}>}>;
  },
  manifest: {
    exact?: Record<string, string>;
  },
  exactMap?: Record<string, string>,
  dimCache?: Record<string, ImageDimCacheEntry> | null,
  minPx?: number
): SparReviewItem[];

export function formatSparReviewMarkdown(
  reviewItems: SparReviewItem[],
  generatedDate: string
): string;
