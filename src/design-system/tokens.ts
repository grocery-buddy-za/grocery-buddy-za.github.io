export const GB_SPACING = {
  1: '4px',
  2: '8px',
  3: '12px',
  4: '16px',
  6: '24px',
  8: '32px',
} as const;

export const GB_RADII = {
  control: '12px',
  card: '16px',
} as const;

export const GB_SHADOWS = {
  card: 'var(--gb-shadow-card)',
  float: 'var(--gb-shadow-float)',
} as const;

export const GB_TYPE_SCALE = {
  xs: {size: '0.75rem', lineHeight: '1rem'},
  sm: {size: '0.875rem', lineHeight: '1.25rem'},
  base: {size: '1rem', lineHeight: '1.5rem'},
  lg: {size: '1.125rem', lineHeight: '1.625rem'},
  xl: {size: '1.375rem', lineHeight: '1.75rem'},
  '2xl': {size: '1.75rem', lineHeight: '2.125rem'},
} as const;

export const GB_THEME_TOKENS = {
  light: {
    bg: '#F7F7F8',
    surface: '#FFFFFF',
    surfaceAlt: '#EFEFF2',
    border: '#E4E4E9',
    text: '#18181B',
    textSecondary: '#4B4B55',
    textMuted: '#5A5A65',
    brand: '#9E0B38',
    brandHover: '#87092F',
    brandBright: '#D61F56',
    brandSoft: '#FFF1F4',
    brandOnSoft: '#87092F',
    onBrand: '#FFFFFF',
    savings: '#047857',
    savingsBg: '#ECFDF5',
    savingsOnSoft: '#065F46',
    info: '#005AA9',
    infoBg: '#EEF5FC',
    infoOnSoft: '#004B8D',
    warning: '#92400E',
    warningBg: '#FFFBEB',
    danger: '#B91C1C',
    dangerBg: '#FEF2F2',
  },
  dark: {
    bg: '#0D1117',
    surface: '#161920',
    surfaceAlt: '#222630',
    border: '#2E3442',
    text: '#F4F4F5',
    textSecondary: '#D4D4D8',
    textMuted: '#A1A1AA',
    brand: '#B81446',
    brandHover: '#D61F56',
    brandBright: '#D61F56',
    brandSoft: '#351320',
    brandOnSoft: '#FDA4AF',
    onBrand: '#FFFFFF',
    savings: '#34D399',
    savingsBg: '#0E2E24',
    savingsOnSoft: '#6EE7B7',
    info: '#7DD3FC',
    infoBg: '#0F2537',
    infoOnSoft: '#BAE6FD',
    warning: '#FCD34D',
    warningBg: '#33240B',
    danger: '#FCA5A5',
    dangerBg: '#341418',
  },
} as const;

function hexToLinearChannel(hexChannel: string): number {
  const c = parseInt(hexChannel, 16) / 255;
  return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

export function getRelativeLuminance(hex: string): number {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((ch) => ch + ch)
          .join('')
      : clean;
  const r = hexToLinearChannel(full.slice(0, 2));
  const g = hexToLinearChannel(full.slice(2, 4));
  const b = hexToLinearChannel(full.slice(4, 6));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export const GB_MAP_COLORS = {
  pinOrange: '#C2410C',
  pinBorder: '#FFFFFF',
  pinGlyph: '#FFFFFF',
} as const;

export function getContrastRatio(hexA: string, hexB: string): number {
  const lumA = getRelativeLuminance(hexA);
  const lumB = getRelativeLuminance(hexB);
  const bright = Math.max(lumA, lumB);
  const dark = Math.min(lumA, lumB);
  return (bright + 0.05) / (dark + 0.05);
}
