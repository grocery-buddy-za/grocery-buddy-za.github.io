import {Loader2} from 'lucide-react';
import {forwardRef, type ButtonHTMLAttributes, type ReactNode} from 'react';

export type ButtonVariant =
  | 'primary'
  | 'secondary'
  | 'ghost'
  | 'savings'
  | 'danger'
  | 'ink';

export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
  loading?: boolean;
  icon?: ReactNode;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-[var(--gb-brand)] text-[var(--gb-on-brand)] hover:bg-[var(--gb-brand-hover)] active:scale-[0.99]',
  secondary:
    'bg-[var(--gb-surface-alt)] text-[var(--gb-text)] hover:opacity-90 active:scale-[0.99]',
  ghost:
    'bg-transparent text-[var(--gb-text-secondary)] hover:bg-[var(--gb-surface-alt)] active:scale-[0.99]',
  savings:
    'bg-[var(--gb-savings)] text-white hover:bg-[var(--gb-savings-hover)] active:scale-[0.99]',
  danger:
    'bg-[var(--gb-danger-bg)] text-[var(--gb-danger)] hover:opacity-90 active:scale-[0.99]',
  ink: 'bg-[var(--gb-text)] text-[var(--gb-surface)] hover:opacity-90 active:scale-[0.99]',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'min-h-[44px] px-3 text-xs gap-1.5',
  md: 'min-h-[48px] px-4 text-sm gap-2',
  lg: 'min-h-[52px] px-5 text-base gap-2',
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    variant = 'primary',
    size = 'md',
    fullWidth = false,
    loading = false,
    icon,
    disabled,
    type = 'button',
    className = '',
    children,
    ...rest
  },
  ref
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center rounded-[var(--gb-radius-control)] font-semibold leading-tight transition-all duration-150 motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--gb-brand)] disabled:pointer-events-none disabled:opacity-50 ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${
        fullWidth ? 'w-full' : ''
      } ${className}`}
      {...rest}
    >
      {loading ? (
        <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden="true" />
      ) : (
        icon && <span className="shrink-0 inline-flex">{icon}</span>
      )}
      {children}
    </button>
  );
});
