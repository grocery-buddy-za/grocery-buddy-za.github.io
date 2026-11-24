import {useMemo} from 'react';
import {matchItemTile, type TileDefinition} from '../data/tileLibrary';
import type {CategoryKey} from '../types/grocery';

interface ItemTileProps {
  name: string;
  category?: CategoryKey;
  tileOverride?: TileDefinition;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_MAP = {
  xs: 'h-9 w-9 rounded-lg p-1',
  sm: 'h-11 w-11 rounded-xl p-1.5',
  md: 'h-14 w-14 rounded-2xl p-2',
  lg: 'h-16 w-16 rounded-2xl p-2',
  xl: 'h-20 w-20 rounded-2xl p-2.5',
} as const;

export function ItemTile({
  name,
  category,
  tileOverride,
  size = 'md',
  className = '',
}: ItemTileProps) {
  const {tile} = useMemo(() => {
    if (tileOverride) return {tile: tileOverride};
    return matchItemTile(name, category);
  }, [name, category, tileOverride]);

  return (
    <div
      title={tile.label}
      aria-label={`${name || tile.label} — ${tile.label} illustrated tile`}
      style={
        {
          '--tile-bg': tile.palette.bg,
          '--tile-dark-bg': tile.palette.darkBg,
          '--tile-ring': tile.palette.ring,
        } as React.CSSProperties
      }
      className={`shrink-0 inline-flex items-center justify-center bg-[var(--tile-bg)] dark:bg-[var(--tile-dark-bg)] ring-1 ring-inset ring-[var(--tile-ring)] dark:ring-white/10 transition-transform duration-150 ${SIZE_MAP[size]} ${className}`}
    >
      <svg
        viewBox="0 0 64 64"
        className="h-full w-full overflow-visible"
        aria-hidden="true"
      >
        {tile.renderArt()}
      </svg>
    </div>
  );
}
