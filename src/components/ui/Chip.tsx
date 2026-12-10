import type {ButtonHTMLAttributes, ReactNode} from 'react';

export interface ChipProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  selected?: boolean;
  tone?: 'brand' | 'neutral' | 'savings';
  size?: 'sm' | 'md';
  leadingIcon?: ReactNode;
  count?: number;
}

export function Chip({
  selected = false,
  tone = 'brand',
  size = 'md',
  leadingIcon,
  count,
  type = 'button',
  className = '',
  children,
  ...rest
}: ChipProps) {
  const heightClass = size === 'sm' ? 'min-h-[36px] px-2.5 text-xs' : 'min-h-[44px] px-3.5 text-xs';

  const toneClass = selected
    ? tone === 'savings'
      ? 'bg-[#047857] text-white font-semibold'
      : tone === 'neutral'
        ? 'bg-[var(--gb-text)] text-[var(--gb-surface)] font-semibold'
        : 'bg-[var(--gb-brand)] text-[var(--gb-on-brand)] font-semibold'
    : 'bg-[var(--gb-surface)] text-[var(--gb-text-secondary)] shadow-[var(--gb-shadow-card)] hover:bg-[var(--gb-surface-alt)] font-medium';

  return (
    <button
      type={type}
      aria-pressed={selected}
      className={`inline-flex items-center justify-center gap-1.5 rounded-[var(--gb-radius-control)] leading-tight transition-colors duration-150 motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--gb-brand)] ${heightClass} ${toneClass} ${className}`}
      {...rest}
    >
      {leadingIcon && <span className="shrink-0 inline-flex">{leadingIcon}</span>}
      <span>{children}</span>
      {typeof count === 'number' && (
        <span className="gb-price text-[11px] opacity-85">({count})</span>
      )}
    </button>
  );
}
