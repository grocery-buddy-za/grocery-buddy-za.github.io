import {Search, X} from 'lucide-react';
import type {
  FormEvent,
  InputHTMLAttributes,
  ReactNode,
  RefObject,
} from 'react';

export interface SearchBarProps {
  value: string;
  onChange: (next: string) => void;
  onSubmit?: (value: string) => void;
  onClear?: () => void;
  placeholder?: string;
  ariaLabel: string;
  clearAriaLabel?: string;
  inputRef?: RefObject<HTMLInputElement | null>;
  rightSlot?: ReactNode;
  className?: string;
  inputProps?: Omit<
    InputHTMLAttributes<HTMLInputElement>,
    'value' | 'onChange' | 'placeholder' | 'aria-label'
  >;
}

export function SearchBar({
  value,
  onChange,
  onSubmit,
  onClear,
  placeholder = 'Search...',
  ariaLabel,
  clearAriaLabel = 'Clear search',
  inputRef,
  rightSlot,
  className = '',
  inputProps,
}: SearchBarProps) {
  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    onSubmit?.(value);
  };

  return (
    <form
      onSubmit={handleSubmit}
      className={`flex flex-1 min-w-0 items-center gap-1 rounded-[var(--gb-radius-control)] bg-[var(--gb-surface-alt)] px-3 min-h-[48px] border border-transparent focus-within:border-[var(--gb-brand)] focus-within:ring-2 focus-within:ring-[var(--gb-brand)]/25 focus-within:bg-[var(--gb-surface)] transition-colors duration-150 motion-reduce:transition-none ${className}`}
    >
      <Search
        className="pointer-events-none h-4 w-4 shrink-0 text-[var(--gb-text-muted)]"
        aria-hidden="true"
      />
      <input
        ref={inputRef}
        type="search"
        enterKeyHint="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={ariaLabel}
        className="min-h-[44px] min-w-0 flex-1 bg-transparent px-1.5 text-base sm:text-sm text-[var(--gb-text)] placeholder:text-[var(--gb-text-muted)] focus:outline-none"
        {...inputProps}
      />
      {value.length > 0 && (
        <button
          type="button"
          onClick={() => {
            onChange('');
            onClear?.();
            inputRef?.current?.focus();
          }}
          aria-label={clearAriaLabel}
          className="flex h-11 w-11 -mr-1 shrink-0 items-center justify-center rounded-[var(--gb-radius-control)] text-[var(--gb-text-muted)] hover:bg-[var(--gb-surface)] hover:text-[var(--gb-text)] transition-colors duration-150 motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--gb-brand)]"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      )}
      {rightSlot}
    </form>
  );
}
