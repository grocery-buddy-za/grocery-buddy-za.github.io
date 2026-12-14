import type {LegalTab} from '../LegalModal';
import type {GoogleUser} from '../../lib/google';
import {t} from '../../lib/i18n';
import type {CatalogueMeta, LanguageCode} from '../../types/grocery';

export interface AppFooterProps {
  language: LanguageCode;
  catalogueCount: number;
  catalogueMeta: CatalogueMeta | null;
  user: GoogleUser | null;
  onOpenLegal: (tab: LegalTab) => void;
  onOpenFeedback: () => void;
}

export function AppFooter({
  language,
  catalogueCount,
  catalogueMeta,
  user,
  onOpenLegal,
  onOpenFeedback,
}: AppFooterProps) {
  return (
    <footer className="mt-4 w-full max-w-full border-t border-[var(--gb-border)] bg-[var(--gb-surface)] pt-6 pb-nav-safe transition-colors">
      <div className="mx-auto w-full max-w-[960px] px-3 sm:px-4 space-y-5">
        <section aria-labelledby="footer-connect-heading">
          <h2
            id="footer-connect-heading"
            className="font-display text-lg font-bold tracking-tight text-[var(--gb-text)]"
          >
            Connect with Us
          </h2>

          <nav
            aria-label="Social media channels"
            className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-2 rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface-alt)] p-2 sm:p-2.5"
          >
            <a
              href="https://www.facebook.com/share/1NZUmTZ9mL/"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Grocery Buddy ZA on Facebook"
              className="flex min-h-[68px] flex-col items-center justify-center gap-1.5 rounded-xl px-2 py-2.5 text-xs sm:text-sm font-medium text-[var(--gb-text)] hover:bg-[var(--gb-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--gb-brand)] transition-colors"
            >
              <svg
                className="h-6 w-6 shrink-0 text-blue-600 dark:text-blue-400"
                viewBox="0 0 24 24"
                fill="currentColor"
                aria-hidden="true"
              >
                <path d="M22 12c0-5.523-4.477-10-10-10S2 6.477 2 12c0 4.991 3.657 9.128 8.438 9.878v-6.987h-2.54V12h2.54V9.797c0-2.506 1.492-3.89 3.777-3.89 1.094 0 2.238.195 2.238.195v2.46h-1.26c-1.243 0-1.63.771-1.63 1.562V12h2.773l-.443 2.89h-2.33v6.988C18.343 21.128 22 16.991 22 12z" />
              </svg>
              <span>Facebook</span>
            </a>

            <a
              href="https://www.instagram.com/grocerybuddyza/"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Grocery Buddy ZA on Instagram"
              className="flex min-h-[68px] flex-col items-center justify-center gap-1.5 rounded-xl px-2 py-2.5 text-xs sm:text-sm font-medium text-[var(--gb-text)] hover:bg-[var(--gb-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--gb-brand)] transition-colors"
            >
              <svg
                className="h-6 w-6 shrink-0 text-rose-600 dark:text-rose-400"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
                <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
                <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
              </svg>
              <span>Instagram</span>
            </a>

            <a
              href="https://www.tiktok.com/@grocerybuddyza"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Grocery Buddy ZA on TikTok"
              className="flex min-h-[68px] flex-col items-center justify-center gap-1.5 rounded-xl px-2 py-2.5 text-xs sm:text-sm font-medium text-[var(--gb-text)] hover:bg-[var(--gb-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--gb-brand)] transition-colors"
            >
              <svg
                className="h-6 w-6 shrink-0 text-[var(--gb-text)]"
                viewBox="0 0 24 24"
                fill="currentColor"
                aria-hidden="true"
              >
                <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64 2.93 2.93 0 0 1 .88.13V9.4a6.84 6.84 0 0 0-1-.05A6.33 6.33 0 0 0 5 20.1a6.34 6.34 0 0 0 10.86-4.43v-7a8.16 8.16 0 0 0 4.77 1.52v-3.4a4.85 4.85 0 0 1-1-.1z" />
              </svg>
              <span>TikTok</span>
            </a>

            <a
              href="https://whatsapp.com/channel/0029Vb8vU1DCMY0NL8eqyw0Y"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Grocery Buddy ZA WhatsApp Channel"
              className="flex min-h-[68px] flex-col items-center justify-center gap-1.5 rounded-xl px-2 py-2.5 text-xs sm:text-sm font-medium text-[var(--gb-text)] hover:bg-[var(--gb-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--gb-brand)] transition-colors"
            >
              <svg
                className="h-6 w-6 shrink-0 text-[var(--gb-whatsapp)]"
                viewBox="0 0 24 24"
                fill="currentColor"
                aria-hidden="true"
              >
                <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91C21.95 6.45 17.5 2 12.04 2zm5.79 14.01c-.24.68-1.41 1.3-1.95 1.38-.5.07-1.13.1-1.82-.11-.42-.13-.96-.31-1.65-.61-2.9-1.25-4.79-4.18-4.94-4.37-.15-.19-1.18-1.57-1.18-2.99 0-1.42.74-2.12 1.01-2.41.27-.29.58-.36.77-.36.19 0 .39 0 .56.01.18.01.42-.07.66.5.24.58.82 2 .89 2.15.07.15.12.32.02.51-.1.19-.15.32-.29.49-.15.17-.31.38-.44.51-.15.15-.3.31-.13.61.17.29.76 1.25 1.63 2.02 1.12 1 2.06 1.31 2.35 1.46.29.15.46.12.63-.07.17-.19.73-.85.92-1.14.19-.29.39-.24.66-.15.27.1 1.71.81 2 .95.29.15.49.22.56.34.07.12.07.7-.17 1.38z" />
              </svg>
              <span>WhatsApp</span>
            </a>
          </nav>
        </section>

        <div className="pt-2 border-t border-[var(--gb-border)] flex flex-col items-center gap-2 text-center">
          <nav
            aria-label="Legal and support"
            className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs"
          >
            <button
              type="button"
              onClick={() => onOpenLegal('privacy')}
              className="inline-flex min-h-[44px] items-center px-1.5 font-semibold text-[var(--gb-text-secondary)] hover:text-[var(--gb-brand)] underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--gb-brand)] rounded-lg"
            >
              Privacy Policy (POPIA)
            </button>
            <button
              type="button"
              onClick={() => onOpenLegal('terms')}
              className="inline-flex min-h-[44px] items-center px-1.5 font-semibold text-[var(--gb-text-secondary)] hover:text-[var(--gb-brand)] underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--gb-brand)] rounded-lg"
            >
              Terms of Service
            </button>
            <button
              type="button"
              onClick={() => onOpenLegal('disclaimers')}
              className="inline-flex min-h-[44px] items-center px-1.5 font-semibold text-[var(--gb-text-secondary)] hover:text-[var(--gb-brand)] underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--gb-brand)] rounded-lg"
            >
              Price Disclaimers
            </button>
            <button
              type="button"
              onClick={onOpenFeedback}
              className="inline-flex min-h-[44px] items-center px-1.5 font-semibold text-[var(--gb-brand)] hover:underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--gb-brand)] rounded-lg"
            >
              Send Feedback
            </button>
          </nav>

          <p className="text-xs text-[var(--gb-text-muted)] tabular-nums">
            Grocery Buddy ZA · {catalogueCount.toLocaleString('en-ZA')}{' '}
            items · Prices vary by store &amp; province
            {catalogueMeta?.updated ? ` · Updated ${catalogueMeta.updated}` : ''} ·{' '}
            {user
              ? `${t(language, 'signed_in_as')} ${user.name || user.email}`
              : t(language, 'guest_mode')}
          </p>
          <p className="max-w-xl text-xs leading-relaxed text-[var(--gb-text-muted)]">
            Independent South African grocery comparison tool. Store names and marks remain property of their respective retailers.
          </p>
        </div>
      </div>
    </footer>
  );
}
