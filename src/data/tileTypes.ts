import type {ReactNode} from 'react';
import type {CategoryKey} from '../types/grocery';

export interface TilePalette {
  bg: string;
  darkBg: string;
  ring: string;
}

export interface TileDefinition {
  id: string;
  label: string;
  category: CategoryKey;
  palette: TilePalette;
  keywords: RegExp[];
  examples: string[];
  renderArt: () => ReactNode;
}

export const TILE_PALETTES: Record<string, TilePalette> = {
  amber: {
    bg: '#FEF3C7',
    darkBg: '#422006',
    ring: 'rgba(217, 119, 6, 0.25)',
  },
  orange: {
    bg: '#FFEDD5',
    darkBg: '#431407',
    ring: 'rgba(234, 88, 12, 0.25)',
  },
  rose: {
    bg: '#FFE4E6',
    darkBg: '#4C0519',
    ring: 'rgba(225, 29, 72, 0.24)',
  },
  emerald: {
    bg: '#D1FAE5',
    darkBg: '#064E3B',
    ring: 'rgba(5, 150, 105, 0.24)',
  },
  sky: {
    bg: '#E0F2FE',
    darkBg: '#0C4A6E',
    ring: 'rgba(2, 132, 199, 0.24)',
  },
  indigo: {
    bg: '#E0E7FF',
    darkBg: '#1E1B4B',
    ring: 'rgba(79, 70, 229, 0.24)',
  },
  violet: {
    bg: '#EDE9FE',
    darkBg: '#2E1065',
    ring: 'rgba(124, 58, 237, 0.24)',
  },
  teal: {
    bg: '#CCFBF1',
    darkBg: '#134E4A',
    ring: 'rgba(13, 148, 136, 0.24)',
  },
  lime: {
    bg: '#ECFCCB',
    darkBg: '#1A2E05',
    ring: 'rgba(101, 163, 13, 0.24)',
  },
  yellow: {
    bg: '#FEF9C3',
    darkBg: '#3F2E05',
    ring: 'rgba(202, 138, 4, 0.24)',
  },
  pink: {
    bg: '#FCE7F3',
    darkBg: '#500724',
    ring: 'rgba(219, 39, 119, 0.24)',
  },
  stone: {
    bg: '#F4F4F5',
    darkBg: '#27272A',
    ring: 'rgba(113, 113, 122, 0.24)',
  },
};
