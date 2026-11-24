import {classifyProduct} from '../lib/matcher';
import type {CategoryKey} from '../types/grocery';
import {CATEGORY_FALLBACK_TILES} from './tileFallbacks';
import type {TileDefinition} from './tileTypes';
import {FOOD_TILES} from './tilesFood';
import {HOUSEHOLD_AND_TECH_TILES} from './tilesHousehold';

export {CATEGORY_FALLBACK_TILES} from './tileFallbacks';
export type {TileDefinition, TilePalette} from './tileTypes';

export const SPECIFIC_ITEM_TILES: TileDefinition[] = [
  ...FOOD_TILES,
  ...HOUSEHOLD_AND_TECH_TILES,
];

export const ALL_ILLUSTRATED_TILES: TileDefinition[] = [
  ...SPECIFIC_ITEM_TILES,
  ...Object.values(CATEGORY_FALLBACK_TILES).filter(
    (tile, idx, arr) => arr.findIndex((t) => t.id === tile.id) === idx
  ),
];

export interface TileMatchResult {
  tile: TileDefinition;
  matchedBy: 'item' | 'category';
  resolvedCategory: CategoryKey;
}

export function matchItemTile(
  name: string,
  explicitCategory?: CategoryKey
): TileMatchResult {
  const clean = name.trim();
  const resolvedCategory: CategoryKey =
    explicitCategory && explicitCategory !== 'all'
      ? explicitCategory
      : classifyProduct(clean);

  if (clean) {
    let best: TileDefinition | null = null;
    let bestScore = 0;

    for (const tile of SPECIFIC_ITEM_TILES) {
      let score = 0;
      for (const re of tile.keywords) {
        if (re.test(clean)) {
          score += 2;
        }
      }
      if (score > 0 && tile.category === resolvedCategory) {
        score += 1;
      }
      if (score > bestScore) {
        bestScore = score;
        best = tile;
      }
    }

    if (best) {
      return {
        tile: best,
        matchedBy: 'item',
        resolvedCategory,
      };
    }
  }

  return {
    tile: CATEGORY_FALLBACK_TILES[resolvedCategory] || CATEGORY_FALLBACK_TILES.other,
    matchedBy: 'category',
    resolvedCategory,
  };
}
