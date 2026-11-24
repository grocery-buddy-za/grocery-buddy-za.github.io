import {ShoppingBag} from 'lucide-react';
import type {CategoryKey} from '../types/grocery';
import {TILE_PALETTES, type TileDefinition} from './tileTypes';

function makeFallback(
  category: CategoryKey,
  label: string,
  palette: (typeof TILE_PALETTES)[string],
  renderArt: TileDefinition['renderArt']
): TileDefinition {
  return {
    id: `cat_${category}`,
    label,
    category,
    palette,
    keywords: [],
    examples: [label],
    renderArt,
  };
}

export const CATEGORY_FALLBACK_TILES: Record<CategoryKey, TileDefinition> = {
  all: makeFallback('other', 'Grocery Basket', TILE_PALETTES.orange, () => (
    <g>
      <path d="M14 28h36l-4 20H18l-4-20z" fill="#EA580C" />
      <path
        d="M22 28l10-12 10 12"
        stroke="#9A3412"
        strokeWidth="3"
        fill="none"
      />
    </g>
  )),
  bakery: makeFallback('bakery', 'Bakery Basket', TILE_PALETTES.amber, () => (
    <g>
      <ellipse cx="32" cy="36" rx="18" ry="12" fill="#F59E0B" />
      <path
        d="M22 30l4 5m6-6l4 5m6-4l3 4"
        stroke="#B45309"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
    </g>
  )),
  dairy: makeFallback('dairy', 'Dairy & Chilled', TILE_PALETTES.sky, () => (
    <g>
      <rect
        x="21"
        y="17"
        width="22"
        height="33"
        rx="4"
        fill="#FFFFFF"
        stroke="#0284C7"
        strokeWidth="2.5"
      />
      <circle cx="32" cy="34" r="6" fill="#38BDF8" />
    </g>
  )),
  meat: makeFallback('meat', 'Butchery & Deli', TILE_PALETTES.rose, () => (
    <g>
      <ellipse cx="32" cy="34" rx="18" ry="13" fill="#E11D48" />
      <circle cx="37" cy="30" r="4" fill="#FECDD3" />
    </g>
  )),
  pantry: makeFallback('pantry', 'Pantry & Produce', TILE_PALETTES.emerald, () => (
    <g>
      <rect x="18" y="18" width="28" height="32" rx="5" fill="#059669" />
      <circle cx="32" cy="34" r="7" fill="#D1FAE5" />
    </g>
  )),
  hot: makeFallback('hot', 'Hot Drinks', TILE_PALETTES.amber, () => (
    <g>
      <path
        d="M18 26h24v15a8 8 0 01-8 8h-8a8 8 0 01-8-8V26z"
        fill="#B45309"
      />
      <path
        d="M42 29h4a4 4 0 010 8h-4"
        stroke="#B45309"
        strokeWidth="3"
        fill="none"
      />
    </g>
  )),
  drinks: makeFallback('drinks', 'Cold Drinks', TILE_PALETTES.sky, () => (
    <g>
      <rect x="23" y="18" width="18" height="33" rx="4" fill="#0EA5E9" />
      <rect x="27" y="12" width="10" height="6" rx="1.5" fill="#0369A1" />
    </g>
  )),
  liquor: makeFallback('liquor', 'Liquor & Cellar', TILE_PALETTES.violet, () => (
    <g>
      <path d="M27 14h10v10l4 8v18H23V32l4-8V14z" fill="#6D28D9" />
      <rect x="26" y="34" width="12" height="10" rx="1" fill="#FDE68A" />
    </g>
  )),
  snacks: makeFallback('snacks', 'Snacks & Treats', TILE_PALETTES.yellow, () => (
    <g>
      <rect x="18" y="17" width="28" height="33" rx="5" fill="#F59E0B" />
      <circle cx="32" cy="33" r="7" fill="#FFFFFF" />
    </g>
  )),
  household: makeFallback('household', 'Household & Care', TILE_PALETTES.teal, () => (
    <g>
      <rect x="21" y="18" width="22" height="32" rx="5" fill="#0D9488" />
      <circle cx="32" cy="34" r="6" fill="#CCFBF1" />
    </g>
  )),
  devices: makeFallback('devices', 'Home & Tech', TILE_PALETTES.indigo, () => (
    <g>
      <rect x="13" y="18" width="38" height="26" rx="4" fill="#312E81" />
      <rect x="17" y="22" width="30" height="18" rx="2" fill="#818CF8" />
    </g>
  )),
  other: makeFallback('other', 'General Grocery', TILE_PALETTES.orange, () => (
    <g>
      <ShoppingBag x="16" y="16" width="32" height="32" color="#EA580C" />
    </g>
  )),
};
