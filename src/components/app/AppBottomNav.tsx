import {
  CircleUserRound,
  Cpu,
  Home,
  MoreHorizontal,
  Settings,
  ShoppingCart,
  Tag,
  Users,
  Utensils,
  X,
} from 'lucide-react';
import {useState} from 'react';
import {t} from '../../lib/i18n';
import type {AppView, LanguageCode} from '../../types/grocery';
import {InstallAppMenuItem} from '../InstallAppMenuItem';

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
  const [moreOpen, setMoreOpen] = useState(false);

  const isTodayActive = !profileOpen && !moreOpen && (view === 'buddy' || view === 'pantry');
  const isDealsActive = !profileOpen && !moreOpen && view === 'specials';
  const isListActive = !profileOpen && !moreOpen && view === 'order';
  const isMeActive = !moreOpen && (profileOpen || view === 'signin');
  const isMoreActive = moreOpen || view === 'stokvel' || view === 'tech';

  const closeAndNavigate = (target: AppView) => {
    setMoreOpen(false);
    onNavigate(target);
  };

  const tabs: Array<{
    key: 'today' | 'deals' | 'list' | 'me' | 'more';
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
      onClick: () => closeAndNavigate('buddy'),
    },
    {
      key: 'deals',
      label: t(language, 'tab_deals'),
      active: isDealsActive,
      icon: Tag,
      onClick: () => closeAndNavigate('specials'),
    },
    {
      key: 'list',
      label: t(language, 'tab_my_list'),
      active: isListActive,
      badgeCount: orderCount,
      icon: ShoppingCart,
      onClick: () => closeAndNavigate('order'),
    },
    {
      key: 'me',
      label: t(language, 'tab_me'),
      active: isMeActive,
      icon: CircleUserRound,
      onClick: () => {
        setMoreOpen(false);
        if (onOpenProfile) onOpenProfile();
        else onNavigate('signin');
      },
    },
    {
      key: 'more',
      label: t(language, 'tab_more'),
      active: isMoreActive,
      icon: MoreHorizontal,
      onClick: () => setMoreOpen((v) => !v),
    },
  ];

  return (
    <div className="md:hidden relative shrink-0">
      {moreOpen && (
        <>
          <button
            type="button"
            aria-label="Close more menu"
            onClick={() => setMoreOpen(false)}
            className="fixed inset-0 z-30 bg-black/35"
          />
          <div
            role="dialog"
            aria-label="More features"
            data-testid="mobile-more-sheet"
            className="fixed left-3 right-3 bottom-[calc(4.5rem+env(safe-area-inset-bottom,0px))] z-40 rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)] p-3 shadow-xl space-y-1.5"
          >
            <div className="flex items-center justify-between px-2 pb-1">
              <span className="text-xs font-bold uppercase tracking-wide text-[var(--gb-text-muted)]">
                More tools
              </span>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setMoreOpen(false)}
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-[var(--gb-text-muted)] hover:bg-[var(--gb-surface-alt)]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <button
              type="button"
              data-testid="mobile-more-stokvel"
              onClick={() => closeAndNavigate('stokvel')}
              className="flex min-h-[48px] w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-semibold text-[var(--gb-text)] hover:bg-[var(--gb-surface-alt)]"
            >
              <Users className="h-5 w-5 text-[var(--gb-brand)] shrink-0" aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="block">{t(language, 'stokvel_mode_title')}</span>
                <span className="block text-xs font-normal text-[var(--gb-text-muted)]">
                  {t(language, 'stokvel_mode_subtitle')}
                </span>
              </span>
            </button>
            <button
              type="button"
              onClick={() => closeAndNavigate('pantry')}
              className="flex min-h-[48px] w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-semibold text-[var(--gb-text)] hover:bg-[var(--gb-surface-alt)]"
            >
              <Utensils className="h-5 w-5 text-[var(--gb-brand)] shrink-0" aria-hidden="true" />
              <span>{t(language, 'nav_pantry')}</span>
            </button>
            <button
              type="button"
              onClick={() => closeAndNavigate('tech')}
              className="flex min-h-[48px] w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-semibold text-[var(--gb-text)] hover:bg-[var(--gb-surface-alt)]"
            >
              <Cpu className="h-5 w-5 text-[var(--gb-brand)] shrink-0" aria-hidden="true" />
              <span>SaveTechCache ZA</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMoreOpen(false);
                if (onOpenProfile) onOpenProfile();
                else onNavigate('signin');
              }}
              className="flex min-h-[48px] w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-semibold text-[var(--gb-text)] hover:bg-[var(--gb-surface-alt)]"
            >
              <Settings className="h-5 w-5 text-[var(--gb-text-muted)] shrink-0" aria-hidden="true" />
              <span>Settings &amp; Profile</span>
            </button>
            <InstallAppMenuItem
              language={language}
              variant="menu-row"
              onAfterTrigger={() => setMoreOpen(false)}
            />
          </div>
        </>
      )}

      <nav
        id="bottom-tabs"
        aria-label="Mobile navigation"
        data-testid="mobile-nav-bar"
        className="flex items-stretch border-t border-[var(--gb-border)] bg-[var(--gb-surface)] px-1.5 pt-1 pb-[max(0.5rem,env(safe-area-inset-bottom,0px))]"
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
              aria-expanded={tab.key === 'more' ? moreOpen : undefined}
              aria-label={badgeCount > 0 ? `${tab.label} (${badgeCount})` : tab.label}
              onClick={tab.onClick}
              className={`flex min-h-[48px] min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-xl px-1 text-xs font-medium transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--gb-brand)] ${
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
    </div>
  );
}
