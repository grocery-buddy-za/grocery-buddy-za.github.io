export const SOURCE_STORES: readonly string[];

export function makeSparMatchKey(rawName: string): string | null;

export interface SparImageMatch {
  sparKey: string;
  sparName: string;
  sourceStore: string;
  sourceName: string;
  url: string;
}

export interface LinkSparImagesResult {
  nextExact: Record<string, string>;
  linkedCount: number;
  alreadyLinked: number;
  byStore: Record<string, number>;
  matches: SparImageMatch[];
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
  }
): LinkSparImagesResult;
