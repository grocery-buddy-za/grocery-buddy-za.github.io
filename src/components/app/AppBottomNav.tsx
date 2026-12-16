import {CircleUserRound, Home, ShoppingCart, Tag} from 'lucide-react';
import {t} from '../../lib/i18n';
import type {AppView, LanguageCode} from '../../types/grocery';

export interface AppBottomNavProps {
  language: LanguageCode;
  view: AppView;
  orderCount: number;
  profileOpen?: boolean;
  onNavigate: (nextView: AppView) => void;
  onOpenScanner: () => void;
  onOpenProfile?: () => void;
}

export function AppBottomNav({
  language,
  view,
  orderCount,
  profileOpen = false,
  onNavigate,
  onOpenProfile,
}: AppBottomNavProps) {
  const isTodayActive = !profileOpen && (view === 'buddy' || view === 'pantry');
  const isDealsActive = !profileOpen && view === 'specials';
  const isListActive = !profileOpen && view === 'order';
  const isMeActive = profileOpen || view === 'signin';

  const tabs: Array<{
    key: 'today' | 'deals' | 'list' | 'me';
    label: string;
    active: boolean;
    badgeCount?: number;
    icon: typeof Home;
    onClick: () => void;
  }> = [
    {
      key: 'today',
      label: t(language, 'tab_today'),
      active: isTodayActive,
      icon: Home,
      onClick: () => onNavigate('buddy'),
    },
    {
      key: 'deals',
      label: t(language, 'tab_deals'),
      active: isDealsActive,
      icon: Tag,
      onClick: () => onNavigate('specials'),
    },
    {
      key: 'list',
      label: t(language, 'tab_my_list'),
      active: isListActive,
      badgeCount: orderCount,
      icon: ShoppingCart,
      onClick: () => onNavigate('order'),
    },
    {
      key: 'me',
      label: t(language, 'tab_me'),
      active: isMeActive,
      icon: CircleUserRound,
      onClick: () => {
        if (onOpenProfile) onOpenProfile();
        else onNavigate('signin');
      },
    },
  ];

  return (
    <nav
      id="bottom-tabs"
      aria-label="Mobile navigation"
      data-testid="mobile-nav-bar"
      className="md:hidden border-t border-[var(--gb-border)] bg-[var(--gb-surface)] px-2 pt-1 pb-[max(0.5rem,env(safe-area-inset-bottom,0px))]"
    >
      {tabs.map((tab) => {
        const Icon = tab.icon;
        const badgeCount = tab.badgeCount || 0;
        return (
          <button
            key={tab.key}
            type="button"
            data-testid={`mobile-nav-${tab.key}`}
            aria-current={tab.active ? 'page' : undefined}
            aria-label={badgeCount > 0 ? `${tab.label} (${badgeCount})` : tab.label}
            onClick={tab.onClick}
            className={`flex min-h-[48px] min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-xl px-2 text-xs font-medium transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--gb-brand)] ${
              tab.active
                ? 'text-[var(--gb-brand)]'
                : 'text-[var(--gb-text-muted)] hover:text-[var(--gb-text)]'
            }`}
          >
            <span className="relative inline-flex items-center justify-center">
              <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
              {badgeCount > 0 && (
                <span
                  aria-hidden="true"
                  className="absolute -top-1.5 -right-2.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[var(--gb-brand)] px-1 text-xs font-bold leading-none text-[var(--gb-on-brand)] tabular-nums"
                >
                  {badgeCount > 99 ? '99+' : badgeCount}
                </span>
              )}
            </span>
            <span className="max-w-full truncate">{tab.label}</span>
          </button>
        );
      })}
    </nav>
  );
}
