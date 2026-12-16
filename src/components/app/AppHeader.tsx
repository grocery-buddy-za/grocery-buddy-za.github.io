import {useEffect, useState} from 'react';
import {CircleUserRound, HelpCircle} from 'lucide-react';
import {getUserInitial} from '../GoogleSignIn';
import type {GoogleUser} from '../../lib/google';
import {t} from '../../lib/i18n';
import {swapToPlaceholderImage} from '../../lib/productImages';
import type {AppView, LanguageCode} from '../../types/grocery';

export interface AppHeaderProps {
  language: LanguageCode;
  view: AppView;
  orderCount: number;
  user: GoogleUser | null;
  onGoHome: () => void;
  onNavigate: (nextView: AppView) => void;
  onOpenHowItWorks: () => void;
  onOpenProfile: () => void;
}

export function AppHeader({
  language,
  view,
  orderCount,
  user,
  onGoHome,
  onNavigate,
  onOpenHowItWorks,
  onOpenProfile,
}: AppHeaderProps) {
  const [avatarFailed, setAvatarFailed] = useState(false);

  useEffect(() => {
    setAvatarFailed(false);
  }, [user?.picture]);

  const navItems: Array<{key: AppView; label: string}> = [
    {key: 'buddy', label: t(language, 'nav_buddy')},
    {key: 'pantry', label: t(language, 'nav_pantry')},
    {key: 'specials', label: t(language, 'nav_specials')},
    {key: 'order', label: `${t(language, 'nav_order')} (${orderCount})`},
  ];

  return (
    <header className="gb-header shrink-0 w-full max-w-full border-b border-[var(--gb-border)] z-20">
      <div className="flex h-15 w-full items-center justify-between gap-2 sm:gap-4 px-3 sm:px-4 min-w-0">
        <button
          type="button"
          onClick={onGoHome}
          aria-label="Grocery Buddy ZA home"
          className="flex shrink-0 items-center gap-1.5 sm:gap-2 rounded-[12px] px-1.5 sm:px-2 py-1.5 -ml-1.5 sm:-ml-2 min-h-[44px] font-display text-[15px] sm:text-[20px] font-bold tracking-tight text-[var(--gb-text)] hover:bg-[var(--gb-surface-alt)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--gb-brand)] transition-colors cursor-pointer whitespace-nowrap"
        >
          <img
            src="/favicon.svg"
            alt=""
            width={36}
            height={36}
            onError={(e) => swapToPlaceholderImage(e.currentTarget)}
            className="h-8 w-8 sm:h-9 sm:w-9 shrink-0 rounded-[10px] object-contain shadow-xs"
          />
          <span>Grocery Buddy ZA</span>
        </button>

        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-1.5 xl:gap-2.5"
        >
          {navItems.map((item) => {
            const active = view === item.key;
            return (
              <button
                key={item.key}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => onNavigate(item.key)}
                className={`relative min-h-[44px] rounded-[12px] px-3.5 lg:px-4 py-2 text-[15px] font-semibold whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--gb-brand)] cursor-pointer ${
                  active
                    ? 'bg-[var(--gb-brand-soft)] text-[var(--gb-brand-on-soft)]'
                    : 'text-[var(--gb-text-secondary)] hover:bg-[var(--gb-surface-alt)] hover:text-[var(--gb-text)]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onOpenHowItWorks}
            aria-label={t(language, 'home_how_it_works')}
            title={t(language, 'home_how_it_works')}
            className="flex h-11 w-11 items-center justify-center rounded-full bg-[var(--gb-surface-alt)] text-[var(--gb-text-secondary)] hover:text-[var(--gb-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--gb-brand)] transition-colors cursor-pointer shrink-0"
          >
            <HelpCircle className="h-5 w-5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onOpenProfile}
            aria-label={
              user
                ? `Open profile for ${user.name || user.email || 'your account'}`
                : 'Open profile, language and settings menu'
            }
            className="flex h-11 w-11 sm:h-auto sm:w-auto sm:min-h-[44px] items-center justify-center sm:justify-start gap-2 rounded-full bg-[var(--gb-surface-alt)] p-0 sm:pl-1.5 sm:pr-3.5 text-sm font-semibold text-[var(--gb-text)] hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--gb-brand)] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {user?.picture && !avatarFailed ? (
              <img
                src={user.picture}
                alt=""
                width={32}
                height={32}
                referrerPolicy="no-referrer"
                onError={() => setAvatarFailed(true)}
                className="h-8 w-8 rounded-full object-cover shrink-0"
              />
            ) : user ? (
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--gb-brand)] text-xs font-bold text-[var(--gb-on-brand)]">
                {getUserInitial(user)}
              </span>
            ) : (
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[var(--gb-brand)]">
                <CircleUserRound className="h-6 w-6" strokeWidth={1.9} aria-hidden="true" />
              </span>
            )}
            <span className="hidden sm:inline truncate max-w-[140px]">
              {user ? (user.name || user.email || 'Profile').split(/\s+/)[0] : 'Profile'}
            </span>
          </button>
        </div>
      </div>
    </header>
  );
}
