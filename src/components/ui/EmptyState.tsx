import type {ReactNode} from 'react';
import {Button} from './Button';

export interface EmptyStateAction {
  label: string;
  onClick: () => void;
  icon?: ReactNode;
}

export interface EmptyStateProps {
  icon?: ReactNode;
  iconTone?: 'neutral' | 'brand' | 'warning';
  title: string;
  description?: string;
  primaryAction?: EmptyStateAction;
  secondaryAction?: EmptyStateAction;
  compact?: boolean;
  className?: string;
}

const ICON_TONE_CLASSES: Record<NonNullable<EmptyStateProps['iconTone']>, string> = {
  neutral: 'bg-[var(--gb-surface-alt)] text-[var(--gb-text-secondary)]',
  brand: 'bg-[var(--gb-brand-soft)] text-[var(--gb-brand-on-soft)]',
  warning: 'bg-[var(--gb-warning-bg)] text-[var(--gb-warning)]',
};

export function EmptyState({
  icon,
  iconTone = 'neutral',
  title,
  description,
  primaryAction,
  secondaryAction,
  compact = false,
  className = '',
}: EmptyStateProps) {
  return (
    <div
      className={`rounded-[var(--gb-radius-card)] bg-[var(--gb-surface)] shadow-[var(--gb-shadow-card)] text-center ${
        compact ? 'p-6 space-y-3' : 'p-8 sm:p-10 space-y-4'
      } ${className}`}
    >
      {icon && (
        <div
          className={`mx-auto flex h-14 w-14 items-center justify-center rounded-[var(--gb-radius-card)] ${ICON_TONE_CLASSES[iconTone]}`}
        >
          {icon}
        </div>
      )}
      <div className="space-y-1.5">
        <h2 className="font-display text-base sm:text-lg font-bold text-[var(--gb-text)]">
          {title}
        </h2>
        {description && (
          <p className="mx-auto max-w-md text-xs sm:text-sm leading-relaxed text-[var(--gb-text-secondary)]">
            {description}
          </p>
        )}
      </div>
      {(primaryAction || secondaryAction) && (
        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
          {primaryAction && (
            <Button
              variant="primary"
              size="md"
              icon={primaryAction.icon}
              onClick={primaryAction.onClick}
            >
              {primaryAction.label}
            </Button>
          )}
          {secondaryAction && (
            <Button
              variant="secondary"
              size="md"
              icon={secondaryAction.icon}
              onClick={secondaryAction.onClick}
            >
              {secondaryAction.label}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
