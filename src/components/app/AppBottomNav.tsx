import {ChefHat, ListChecks, ScanBarcode, ShoppingCart, Tag} from 'lucide-react';
import {t} from '../../lib/i18n';
import type {AppView, LanguageCode} from '../../types/grocery';

export interface AppBottomNavProps {
  language: LanguageCode;
  view: AppView;
  orderCount: number;
  onNavigate: (nextView: AppView) => void;
  onOpenScanner: () => void;
}

export function AppBottomNav({
  language,
  view,
  orderCount,
  onNavigate,
  onOpenScanner,
}: AppBottomNavProps) {
  return (
    <nav
      aria-label="Mobile navigation"
      data-testid="mobile-nav-bar"
      className="fixed bottom-0 left-0 right-0 z-30 w-full max-w-full lg:hidden border-t border-[var(--gb-border)] bg-[var(--gb-surface)]/95 backdrop-blur-md pb-safe"
    >
      <div className="mx-auto flex w-full max-w-[960px] items-end justify-around gap-1 px-2 pt-1.5">
      {[
        {key: 'buddy' as const, label: t(language, 'nav_buddy_short'), icon: ListChecks},
        {key: 'pantry' as const, label: t(language, 'nav_pantry_short'), icon: ChefHat},
      ].map((item) => {
        const Icon = item.icon;
        const active = view === item.key;
        return (
          <button
            key={item.key}
            type="button"
            aria-current={active ? 'page' : undefined}
            onClick={() => onNavigate(item.key)}
            aria-label={item.label}
            className={`flex min-h-[52px] min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-xl px-1 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--gb-brand)] ${
              active
                ? 'text-[var(--gb-brand)]'
                : 'text-[var(--gb-text-secondary)] hover:bg-[var(--gb-surface-alt)]'
            }`}
          >
            <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span className="max-w-full truncate">{item.label}</span>
          </button>
        );
      })}

      {/* Centre round crimson Scan button */}
      <div className="flex min-w-0 flex-1 flex-col items-center justify-center pb-0.5">
        <button
          type="button"
          data-testid="mobile-nav-center-scan"
          onClick={onOpenScanner}
          aria-label="Scan barcode"
          className="gb-scan-subtle -mt-4 flex h-13 w-13 items-center justify-center rounded-full bg-[var(--gb-brand)] text-[var(--gb-on-brand)] shadow-md hover:bg-[var(--gb-brand-hover)] active:scale-[0.97] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--gb-brand)]"
        >
          <ScanBarcode className="h-6 w-6 shrink-0" aria-hidden="true" />
        </button>
        <span className="mt-0.5 text-xs font-semibold text-[var(--gb-brand)]">
          Scan
        </span>
      </div>

      {[
        {key: 'specials' as const, label: t(language, 'nav_specials_short'), icon: Tag},
        {key: 'order' as const, label: t(language, 'nav_order_short'), icon: ShoppingCart},
      ].map((item) => {
        const Icon = item.icon;
        const active = view === item.key;
        const badgeCount = item.key === 'order' ? orderCount : 0;
        return (
          <button
            key={item.key}
            type="button"
            aria-current={active ? 'page' : undefined}
            onClick={() => onNavigate(item.key)}
            aria-label={badgeCount > 0 ? `${item.label} (${badgeCount})` : item.label}
            className={`flex min-h-[52px] min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-xl px-1 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--gb-brand)] ${
              active
                ? 'text-[var(--gb-brand)]'
                : 'text-[var(--gb-text-secondary)] hover:bg-[var(--gb-surface-alt)]'
            }`}
          >
            <span className="relative inline-flex items-center justify-center">
              <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
              {badgeCount > 0 && (
                <span
                  aria-hidden="true"
                  className="absolute -top-2 -right-3 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[var(--gb-brand)] px-1 text-xs font-bold leading-none text-[var(--gb-on-brand)] tabular-nums shadow-xs"
                >
                  {badgeCount > 99 ? '99+' : badgeCount}
                </span>
              )}
            </span>
            <span className="max-w-full truncate">{item.label}</span>
          </button>
        );
      })}
      </div>
    </nav>
  );
}
