import {
  Bug,
  ChevronRight,
  Globe,
  HelpCircle,
  ImageOff,
  Info,
  Moon,
  ShieldCheck,
  Sun,
  Users,
  X,
} from 'lucide-react';
import {useEffect} from 'react';
import type {GoogleUser} from '../lib/google';
import {LANGUAGE_OPTIONS, t} from '../lib/i18n';
import type {LanguageCode} from '../types/grocery';
import {GoogleSignIn} from './GoogleSignIn';
import type {LegalTab} from './LegalModal';
import {DeliveryFuelSettings} from './profile/DeliveryFuelSettings';
import {PWAInstallButton} from './PWAInstallButton';

interface ProfileModalProps {
  open: boolean;
  onClose: () => void;
  user: GoogleUser | null;
  onSignIn: (user: GoogleUser) => void;
  onSignOut: () => void;
  onRequestSignOut?: () => void;
  onAuthError: (msg?: string) => void;
  language: LanguageCode;
  onLanguageChange: (lang: LanguageCode) => void;
  theme: 'light' | 'dark';
  onThemeChange: (theme: 'light' | 'dark') => void;
  largeText: boolean;
  onToggleLargeText: () => void;
  dataSaverImages: boolean;
  onToggleDataSaverImages: () => void;
  onOpenReportBug: () => void;
  onOpenFamilySync: () => void;
  onOpenWelcome: () => void;
  onOpenLegal: (tab: LegalTab) => void;
  onOpenSignInScreen?: () => void;
  onInstalled: () => void;
}

export function ProfileModal({
  open,
  onClose,
  user,
  onSignIn,
  onSignOut,
  onRequestSignOut,
  onAuthError,
  language,
  onLanguageChange,
  theme,
  onThemeChange,
  largeText,
  onToggleLargeText,
  dataSaverImages,
  onToggleDataSaverImages,
  onOpenReportBug,
  onOpenFamilySync,
  onOpenWelcome,
  onOpenLegal,
  onOpenSignInScreen,
  onInstalled,
}: ProfileModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-xs p-0 sm:p-4"
      onClick={onClose}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="profile-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-md max-h-[90vh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-white dark:bg-zinc-900 shadow-2xl overflow-hidden"
      >
        {/* Mobile grab handle */}
        <div className="sm:hidden pt-2.5 pb-1 flex justify-center shrink-0">
          <span
            aria-hidden="true"
            className="h-1.5 w-10 rounded-full bg-zinc-300 dark:bg-zinc-700"
          />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 pt-3 sm:pt-5 pb-3 shrink-0">
          <div className="min-w-0">
            <h2
              id="profile-modal-title"
              className="text-lg font-bold tracking-tight text-zinc-900 dark:text-zinc-100"
            >
              Profile &amp; Settings
            </h2>
            <p className="text-xs text-zinc-600 dark:text-zinc-400">
              Account sync, language, theme &amp; support
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close profile menu"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200/80 dark:hover:bg-zinc-700 transition-colors"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 pb-6 pt-1 space-y-5">
          {/* Account */}
          <section aria-label="Account" className="space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Account
            </h3>
            <GoogleSignIn
              variant="card"
              user={user}
              onSignIn={onSignIn}
              onSignOut={onSignOut}
              onRequestSignOut={onRequestSignOut}
              onError={onAuthError}
            />
            {!user && onOpenSignInScreen && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenSignInScreen();
                }}
                className="flex min-h-[44px] w-full items-center justify-between rounded-xl px-3 text-xs font-semibold text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
              >
                <span>Open Sign-In flyer screen</span>
                <ChevronRight className="h-3.5 w-3.5 text-zinc-400" aria-hidden="true" />
              </button>
            )}
          </section>

          {/* Language & Appearance */}
          <section aria-label="Preferences" className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Preferences
            </h3>

            <div className="rounded-2xl bg-zinc-100/90 dark:bg-zinc-800/70 p-3.5 space-y-3">
              {/* Language */}
              <div>
                <label
                  htmlFor="profile-language-select"
                  className="flex items-center justify-between gap-2 text-xs font-semibold text-zinc-800 dark:text-zinc-200"
                >
                  <span className="inline-flex items-center gap-2">
                    <Globe className="h-3.5 w-3.5 text-orange-700 dark:text-orange-300" aria-hidden="true" />
                    <span>Language (11 SA languages)</span>
                  </span>
                  {LANGUAGE_OPTIONS.find((o) => o.code === language)?.beta && (
                    <span className="inline-flex items-center rounded-md bg-amber-100 dark:bg-amber-950/60 px-2 py-0.5 text-xs font-semibold text-amber-800 dark:text-amber-300">
                      {t(language, 'language_beta')}
                    </span>
                  )}
                </label>
                <select
                  id="profile-language-select"
                  value={language}
                  onChange={(e) =>
                    onLanguageChange(e.target.value as LanguageCode)
                  }
                  className="mt-1.5 min-h-[44px] w-full rounded-xl bg-white dark:bg-zinc-900 px-3 text-sm font-medium text-zinc-900 dark:text-zinc-100 focus:ring-2 focus:ring-orange-600/40 focus:outline-none"
                >
                  {LANGUAGE_OPTIONS.map((opt) => (
                    <option key={opt.code} value={opt.code}>
                      {opt.shortLabel} · {opt.label}
                      {opt.beta ? ` (${t(opt.code, 'language_beta')})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              {/* Theme */}
              <div>
                <span className="block text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                  Appearance
                </span>
                <div className="mt-1.5 grid grid-cols-2 gap-1.5 rounded-xl bg-zinc-200/70 dark:bg-zinc-900/90 p-1">
                  <button
                    type="button"
                    aria-pressed={theme === 'light'}
                    onClick={() => onThemeChange('light')}
                    className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition-colors ${
                      theme === 'light'
                        ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 shadow-xs'
                        : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                    }`}
                  >
                    <Sun className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Light</span>
                  </button>
                  <button
                    type="button"
                    aria-pressed={theme === 'dark'}
                    onClick={() => onThemeChange('dark')}
                    className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition-colors ${
                      theme === 'dark'
                        ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 shadow-xs'
                        : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                    }`}
                  >
                    <Moon className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Dark</span>
                  </button>
                </div>
              </div>

              {/* Accessibility Text Size */}
              <div>
                <span className="block text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                  Text size
                </span>
                <div className="mt-1.5 grid grid-cols-2 gap-1.5 rounded-xl bg-zinc-200/70 dark:bg-zinc-900/90 p-1">
                  <button
                    type="button"
                    aria-pressed={!largeText}
                    onClick={() => {
                      if (largeText) onToggleLargeText();
                    }}
                    className={`flex min-h-[44px] items-center justify-center rounded-lg text-xs font-semibold transition-colors ${
                      !largeText
                        ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 shadow-xs'
                        : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                    }`}
                  >
                    Standard
                  </button>
                  <button
                    type="button"
                    aria-pressed={largeText}
                    onClick={() => {
                      if (!largeText) onToggleLargeText();
                    }}
                    className={`flex min-h-[44px] items-center justify-center rounded-lg text-sm font-semibold transition-colors ${
                      largeText
                        ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 shadow-xs'
                        : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                    }`}
                  >
                    Large (Aa)
                  </button>
                </div>
              </div>

              {/* Data Saver & Offline */}
              <div className="pt-1 border-t border-zinc-200/70 dark:border-zinc-700/50">
                <button
                  type="button"
                  role="switch"
                  aria-checked={dataSaverImages}
                  onClick={onToggleDataSaverImages}
                  className="flex min-h-[44px] w-full items-center justify-between gap-3 rounded-xl px-1 py-1.5 text-left"
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200">
                      <ImageOff className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                        Data saver (hide item photos)
                      </span>
                      <span className="block text-xs text-zinc-600 dark:text-zinc-400">
                        Hides photos to save data. Specials, lists &amp; pantry stay cached offline during load-shedding.
                      </span>
                    </span>
                  </span>
                  <span
                    aria-hidden="true"
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                      dataSaverImages
                        ? 'bg-orange-700 dark:bg-orange-500'
                        : 'bg-zinc-300 dark:bg-zinc-700'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                        dataSaverImages ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </span>
                </button>
              </div>
            </div>

            <DeliveryFuelSettings />
          </section>

          {/* Settings & Info */}
          <section aria-label="Settings and info" className="space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Settings &amp; Info
            </h3>

            <PWAInstallButton fullWidth language={language} onInstalled={onInstalled} />

            <div className="overflow-hidden rounded-2xl bg-zinc-100/90 dark:bg-zinc-800/70 divide-y divide-zinc-200/70 dark:divide-zinc-700/50">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenReportBug();
                }}
                className="flex min-h-[52px] w-full items-center justify-between gap-3 px-4 py-2.5 text-left hover:bg-zinc-200/60 dark:hover:bg-zinc-700/50 transition-colors"
              >
                <span className="flex items-center gap-3 min-w-0">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-orange-100 dark:bg-orange-950/60 text-orange-700 dark:text-orange-300">
                    <Bug className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                      {t(language, 'report_btn')}
                    </span>
                    <span className="block text-xs text-zinc-600 dark:text-zinc-400">
                      Flag broken features, missing specials, or wrong tiles
                    </span>
                  </span>
                </span>
                <ChevronRight
                  className="h-4 w-4 shrink-0 text-zinc-400"
                  aria-hidden="true"
                />
              </button>

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenFamilySync();
                }}
                className="flex min-h-[52px] w-full items-center justify-between gap-3 px-4 py-2.5 text-left hover:bg-zinc-200/60 dark:hover:bg-zinc-700/50 transition-colors"
              >
                <span className="flex items-center gap-3 min-w-0">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200">
                    <Users className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                      {t(language, 'family_share_btn')}
                    </span>
                    <span className="block text-xs text-zinc-600 dark:text-zinc-400">
                      Share list code or sync across phones
                    </span>
                  </span>
                </span>
                <ChevronRight
                  className="h-4 w-4 shrink-0 text-zinc-400"
                  aria-hidden="true"
                />
              </button>

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenWelcome();
                }}
                className="flex min-h-[52px] w-full items-center justify-between gap-3 px-4 py-2.5 text-left hover:bg-zinc-200/60 dark:hover:bg-zinc-700/50 transition-colors"
              >
                <span className="flex items-center gap-3 min-w-0">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200">
                    <HelpCircle className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                      How Grocery Buddy ZA works
                    </span>
                    <span className="block text-xs text-zinc-600 dark:text-zinc-400">
                      Quick guide to savings &amp; basket splitting
                    </span>
                  </span>
                </span>
                <ChevronRight
                  className="h-4 w-4 shrink-0 text-zinc-400"
                  aria-hidden="true"
                />
              </button>

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenLegal('about');
                }}
                className="flex min-h-[52px] w-full items-center justify-between gap-3 px-4 py-2.5 text-left hover:bg-zinc-200/60 dark:hover:bg-zinc-700/50 transition-colors"
              >
                <span className="flex items-center gap-3 min-w-0">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200">
                    <Info className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                      About, data sources &amp; contact
                    </span>
                    <span className="block text-xs text-zinc-600 dark:text-zinc-400">
                      Store catalogues, coverage &amp; team details
                    </span>
                  </span>
                </span>
                <ChevronRight
                  className="h-4 w-4 shrink-0 text-zinc-400"
                  aria-hidden="true"
                />
              </button>

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenLegal('privacy');
                }}
                className="flex min-h-[52px] w-full items-center justify-between gap-3 px-4 py-2.5 text-left hover:bg-zinc-200/60 dark:hover:bg-zinc-700/50 transition-colors"
              >
                <span className="flex items-center gap-3 min-w-0">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200">
                    <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                      Privacy, Terms &amp; Account Data
                    </span>
                    <span className="block text-xs text-zinc-600 dark:text-zinc-400">
                      POPIA policy, disclaimers &amp; account deletion
                    </span>
                  </span>
                </span>
                <ChevronRight
                  className="h-4 w-4 shrink-0 text-zinc-400"
                  aria-hidden="true"
                />
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
