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
  all: makeFallback('other', 'All Aisles', TILE_PALETTES.orange, () => (
    <g>
      <path d="M13 28h38l-4 20a3 3 0 01-3 2.5H20a3 3 0 01-3-2.5L13 28z" fill="#EA580C" />
      <rect x="11" y="25" width="42" height="5" rx="2.5" fill="#C2410C" />
      <path d="M22 25l8-11m12 11l-8-11" stroke="#9A3412" strokeWidth="3" strokeLinecap="round" />
      <circle cx="23" cy="21" r="4" fill="#16A34A" />
      <rect x="33" y="16" width="8" height="9" rx="2" fill="#38BDF8" />
      <path d="M25 35v9m7-9v9m7-9v9" stroke="#FED7AA" strokeWidth="2.2" strokeLinecap="round" />
    </g>
  )),
  bakery: makeFallback('bakery', 'Bakery Basket', TILE_PALETTES.amber, () => (
    <g>
      <ellipse cx="32" cy="39" rx="20" ry="12" fill="#D97706" />
      <ellipse cx="32" cy="36" rx="19" ry="10.5" fill="#FBBF24" />
      <path
        d="M20 33l4 5m8-7l4 6m7-5l3 5"
        stroke="#B45309"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      <ellipse cx="44" cy="22" rx="8" ry="5" transform="rotate(-18 44 22)" fill="#F59E0B" />
      <path d="M40 20l2 3m5-4l1 3" stroke="#92400E" strokeWidth="1.8" strokeLinecap="round" />
    </g>
  )),
  dairy: makeFallback('dairy', 'Dairy & Chilled', TILE_PALETTES.sky, () => (
    <g>
      <path d="M16 24h18v27H16z" fill="#FFFFFF" stroke="#0284C7" strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M16 24l9-9 9 9" fill="#BAE6FD" stroke="#0284C7" strokeWidth="2.5" strokeLinejoin="round" />
      <rect x="20" y="31" width="10" height="9" rx="2" fill="#38BDF8" />
      <path d="M36 39l15-5v14H36z" fill="#FBBF24" stroke="#D97706" strokeWidth="1.8" strokeLinejoin="round" />
      <circle cx="43" cy="43" r="1.8" fill="#FEF3C7" />
      <circle cx="48" cy="40" r="1.4" fill="#FEF3C7" />
    </g>
  )),
  meat: makeFallback('meat', 'Butchery & Deli', TILE_PALETTES.rose, () => (
    <g>
      <path
        d="M14 35c0-10 9-17 22-17 9 0 15 5 15 12 0 10-8 17-20 17-10 0-17-5-17-12z"
        fill="#E11D48"
      />
      <path
        d="M19 35c0-6.5 6.5-12 16-12 6.5 0 11 3.5 11 8 0 6.5-5.5 11-15 11-7 0-12-3-12-7z"
        fill="#FB7185"
      />
      <circle cx="40" cy="30" r="4.5" fill="#FFF1F2" />
      <path d="M23 33c3-2 7-2 10 0" stroke="#FFE4E6" strokeWidth="2" strokeLinecap="round" />
    </g>
  )),
  pantry: makeFallback('pantry', 'Pantry & Produce', TILE_PALETTES.emerald, () => (
    <g>
      <rect x="13" y="21" width="22" height="29" rx="4" fill="#059669" />
      <rect x="13" y="29" width="22" height="12" fill="#D1FAE5" />
      <circle cx="24" cy="35" r="4" fill="#EF4444" />
      <circle cx="43" cy="40" r="10" fill="#EF4444" />
      <path d="M43 29c-2-4-5-5-7-4 2 2 4 3 7 4zm0 0c2-4 5-5 7-4-2 2-4 3-7 4z" fill="#16A34A" />
    </g>
  )),
  hot: makeFallback('hot', 'Hot Drinks', TILE_PALETTES.amber, () => (
    <g>
      <path
        d="M15 27h26v14a10 10 0 01-10 10h-6a10 10 0 01-10-10V27z"
        fill="#B45309"
      />
      <path
        d="M41 30h5a5 5 0 010 10h-5"
        stroke="#B45309"
        strokeWidth="3.2"
        fill="none"
      />
      <path d="M22 20c0-3 3-4 2-7M29 20c0-3 3-4 2-7M36 20c0-3 3-4 2-7" stroke="#F59E0B" strokeWidth="2.2" strokeLinecap="round" />
      <ellipse cx="28" cy="27" rx="13" ry="2.8" fill="#FDE68A" />
    </g>
  )),
  drinks: makeFallback('drinks', 'Cold Drinks', TILE_PALETTES.sky, () => (
    <g>
      <rect x="17" y="21" width="16" height="30" rx="4" fill="#0EA5E9" />
      <rect x="21" y="13" width="8" height="7" rx="1.5" fill="#0369A1" />
      <rect x="17" y="30" width="16" height="9" fill="#E0F2FE" />
      <rect x="36" y="26" width="13" height="25" rx="3" fill="#F97316" />
      <path d="M44 26l4-10" stroke="#FACC15" strokeWidth="2.5" strokeLinecap="round" />
    </g>
  )),
  liquor: makeFallback('liquor', 'Liquor & Cellar', TILE_PALETTES.violet, () => (
    <g>
      <path d="M20 13h8v10l4 7v21H16V30l4-7V13z" fill="#6D28D9" />
      <rect x="19" y="33" width="10" height="10" rx="1" fill="#FDE68A" />
      <path d="M36 27h14v5a7 7 0 01-14 0v-5z" fill="#A78BFA" stroke="#5B21B6" strokeWidth="2" />
      <path d="M43 39v12m-5 0h10" stroke="#5B21B6" strokeWidth="2.5" strokeLinecap="round" />
    </g>
  )),
  snacks: makeFallback('snacks', 'Snacks & Treats', TILE_PALETTES.yellow, () => (
    <g>
      <rect x="14" y="16" width="24" height="33" rx="4" fill="#F59E0B" />
      <path d="M14 20l4-4h16l4 4" fill="#D97706" />
      <circle cx="26" cy="32" r="7.5" fill="#FEF3C7" />
      <circle cx="26" cy="32" r="4" fill="#EA580C" />
      <rect x="33" y="27" width="17" height="24" rx="3" fill="#78350F" />
      <rect x="35" y="29" width="6" height="6" rx="1" fill="#92400E" />
      <rect x="42" y="29" width="6" height="6" rx="1" fill="#92400E" />
      <rect x="35" y="36" width="6" height="6" rx="1" fill="#92400E" />
      <rect x="42" y="36" width="6" height="6" rx="1" fill="#92400E" />
    </g>
  )),
  household: makeFallback('household', 'Household & Care', TILE_PALETTES.teal, () => (
    <g>
      <path d="M18 24h14l3 8v19H15V32l3-8z" fill="#0D9488" />
      <path d="M21 15h11v6H21z" fill="#14B8A6" />
      <path d="M27 17h9l2 4" stroke="#0F766E" strokeWidth="2.5" strokeLinecap="round" fill="none" />
      <rect x="19" y="33" width="12" height="9" rx="2" fill="#CCFBF1" />
      <ellipse cx="44" cy="33" rx="8" ry="4" fill="#FFFFFF" stroke="#0D9488" strokeWidth="2" />
      <path d="M36 33v16a8 4 0 0016 0V33" fill="#F0FDFA" stroke="#0D9488" strokeWidth="2" />
      <ellipse cx="44" cy="33" rx="3" ry="1.4" fill="#99F6E4" />
    </g>
  )),
  devices: makeFallback('devices', 'Home & Tech', TILE_PALETTES.indigo, () => (
    <g>
      <rect x="12" y="16" width="40" height="26" rx="4" fill="#312E81" />
      <rect x="16" y="20" width="32" height="18" rx="2" fill="#818CF8" />
      <path d="M26 42l-3 7h18l-3-7" fill="#4338CA" />
      <circle cx="48" cy="38" r="7" fill="#EA580C" />
      <path d="M45 38h6m-3-3v6" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" />
    </g>
  )),
  other: makeFallback('other', 'General Grocery', TILE_PALETTES.orange, () => (
    <g>
      <ShoppingBag x="16" y="16" width="32" height="32" color="#EA580C" />
    </g>
  )),
};
