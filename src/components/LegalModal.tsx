import {FileText, Mail, Scale, ShieldCheck, X} from 'lucide-react';
import {useEffect} from 'react';

export type LegalTab = 'terms' | 'privacy' | 'disclaimers';

interface LegalModalProps {
  open: boolean;
  activeTab: LegalTab;
  onTabChange: (tab: LegalTab) => void;
  onClose: () => void;
  onOpenFeedback: () => void;
  catalogueCount: number;
  lastUpdated?: string;
}

const TABS: Array<{
  key: LegalTab;
  label: string;
  icon: typeof FileText;
}> = [
  {key: 'terms', label: 'Terms of Service', icon: Scale},
  {key: 'privacy', label: 'Privacy Policy', icon: ShieldCheck},
  {key: 'disclaimers', label: 'Disclaimers', icon: FileText},
];

export function LegalModal({
  open,
  activeTab,
  onTabChange,
  onClose,
  onOpenFeedback,
  catalogueCount,
  lastUpdated,
}: LegalModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs p-0 sm:p-4"
      onClick={onClose}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="legal-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-2xl max-h-[88vh] flex flex-col rounded-t-3xl sm:rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-xl overflow-hidden"
      >
        {/* Mobile grab handle */}
        <div className="sm:hidden pt-2.5 pb-1 flex justify-center">
          <span
            aria-hidden="true"
            className="h-1.5 w-10 rounded-full bg-zinc-300 dark:bg-zinc-700"
          />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 pt-3 sm:pt-5 pb-3 border-b border-zinc-200 dark:border-zinc-800">
          <div className="min-w-0">
            <h2
              id="legal-modal-title"
              className="text-base sm:text-lg font-bold text-zinc-900 dark:text-zinc-100 truncate"
            >
              Terms, Privacy &amp; Disclaimers
            </h2>
            <p className="text-xs text-zinc-600 dark:text-zinc-400">
              Grocery Buddy ZA · South Africa (POPIA) · Effective November 2026
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close legal and privacy details"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-700 transition-colors"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Segmented Tab Bar */}
        <div className="px-5 py-3 border-b border-zinc-100 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/40">
          <div
            role="tablist"
            aria-label="Legal sections"
            className="grid grid-cols-3 gap-1.5 rounded-xl bg-zinc-200/70 dark:bg-zinc-800 p-1"
          >
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const selected = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => onTabChange(tab.key)}
                  className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                    selected
                      ? 'bg-white dark:bg-zinc-900 text-orange-700 dark:text-orange-300 shadow-xs'
                      : 'text-zinc-700 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-100'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5 text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">
          {activeTab === 'terms' && (
            <>
              <section className="space-y-1.5">
                <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                  1. Using Grocery Buddy ZA
                </h3>
                <p>
                  Grocery Buddy ZA is a free household grocery planning and
                  price-comparison tool designed for South African shoppers. By
                  browsing specials, building shopping lists, or using the
                  pantry and meal planner features, you agree to use the service
                  for personal, non-commercial household planning.
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                  2. Independent Price Comparison Service
                </h3>
                <p>
                  Grocery Buddy ZA is an independent tool and is not owned by,
                  affiliated with, or endorsed by Checkers, Shoprite, Medirite,
                  Pick n Pay, Woolworths, or Boxer. Prices, combo offers, and
                  store flyer links are compiled to help you estimate basket
                  totals across{' '}
                  {catalogueCount.toLocaleString('en-ZA')} indexed items
                  {lastUpdated ? ` (catalogue updated ${lastUpdated})` : ''}.
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                  3. Store Prices, Loyalty Cards &amp; Stock Availability
                </h3>
                <p>
                  Promotional prices often depend on active store loyalty cards
                  (such as Checkers &amp; Shoprite Xtra Savings, Pick n Pay
                  Smart Shopper, or Woolworths WRewards), regional store
                  participation, multi-buy quantities, and in-store stock
                  limits. Always verify final shelf and till prices at the
                  retailer before purchasing.
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                  4. Age-Restricted Items (18+)
                </h3>
                <p>
                  Seasonal shortcuts or specials referencing beer, cider, wine,
                  or liquor products are strictly for persons aged 18 years or
                  older in South Africa. Alcohol is not for sale to persons
                  under 18. Enjoy responsibly.
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                  5. AI Meal Plan Buddy &amp; Service Availability
                </h3>
                <p>
                  AI-generated meal plans are intended for practical cooking
                  ideas only. Please verify ingredients against food allergies,
                  dietary conditions, and expiry dates. The app is provided
                  &ldquo;as is&rdquo; without warranties of uninterrupted
                  availability or real-time store stock guarantees.
                </p>
              </section>
            </>
          )}

          {activeTab === 'privacy' && (
            <>
              <section className="space-y-1.5">
                <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                  1. Local-First Data Storage
                </h3>
                <p>
                  Your shopping lists, budget target, pantry inventory, price
                  watchlist, spending history, and theme/language settings are
                  stored primarily on your own device (using browser IndexedDB
                  and localStorage) so the app works quickly and offline.
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                  2. Optional Google Sign-In &amp; Cloud Sync
                </h3>
                <p>
                  You can use Grocery Buddy ZA in Guest mode without creating an
                  account. If you choose to sign in with Google, only your
                  account identifier, display name, email address, and profile
                  picture are used to authenticate your session and sync your
                  saved lists across your devices.
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                  3. Shared Family Lists
                </h3>
                <p>
                  When you generate a Family List code or share link, your list
                  items, budget, and shop selection are synced so anyone with
                  that code or link can view or load the list. Do not include
                  private personal or payment details in custom item names.
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                  4. Camera, Location &amp; AI Requests
                </h3>
                <p>
                  Location permission (for nearby supermarkets on Google Maps)
                  and camera access (for barcode scanning in Pantry) are only
                  requested when you explicitly tap those tools. When you
                  generate an AI meal plan, your current pantry item names and
                  meal preferences are sent to generate the recipe plan.
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                  5. Your Rights Under POPIA &amp; Data Control
                </h3>
                <p>
                  In line with South Africa&rsquo;s Protection of Personal
                  Information Act (POPIA), we collect only the minimum data
                  needed for the features you turn on. You can clear local data
                  at any time via your browser site storage or app clear buttons,
                  and sign out of Google whenever you wish. Optional feedback
                  messages and contact emails are stored solely to investigate
                  reported bugs or missing specials.
                </p>
              </section>
            </>
          )}

          {activeTab === 'disclaimers' && (
            <>
              <section className="space-y-1.5">
                <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                  1. Trademarks &amp; Store Branding
                </h3>
                <p>
                  All supermarket names, loyalty marks (including Xtra Savings,
                  Smart Shopper, WRewards, and Boxer Specials), product names,
                  and flyer covers belong to their respective owners and are
                  displayed strictly for consumer price comparison and store
                  identification.
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                  2. Live Catalogue Covers &amp; Auto-Expiry
                </h3>
                <p>
                  Store specials flyer previews are fetched automatically from
                  publicly accessible retailer and catalogue feeds and are
                  automatically hidden after each brochure&rsquo;s end date in
                  South African Standard Time (Africa/Johannesburg). Clicking
                  &ldquo;Browse website&rdquo; opens the external retailer site,
                  which is governed by that retailer&rsquo;s own terms and
                  privacy policy.
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                  3. Estimates Only
                </h3>
                <p>
                  Basket comparisons, savings estimates, and monthly spend logs
                  are household budgeting aids and do not constitute financial,
                  tax, medical, or nutritional advice.
                </p>
              </section>

              <section className="space-y-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/60 p-4">
                <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                  Questions, Takedowns or Data Requests
                </h3>
                <p className="text-xs text-zinc-600 dark:text-zinc-400">
                  Spot an expired special, incorrect price, or want to reach out
                  regarding privacy or catalogue content?
                </p>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenFeedback();
                  }}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-orange-700 px-4 py-2 text-xs font-semibold text-white hover:bg-orange-800 transition-colors"
                >
                  <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Open feedback &amp; support form</span>
                </button>
              </section>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/50">
          <span className="text-xs text-zinc-500 dark:text-zinc-400">
            Grocery Buddy ZA
          </span>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[42px] rounded-xl bg-zinc-900 dark:bg-zinc-100 px-5 text-xs font-semibold text-white dark:text-zinc-900 hover:bg-zinc-800 dark:hover:bg-zinc-200 transition-colors"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
