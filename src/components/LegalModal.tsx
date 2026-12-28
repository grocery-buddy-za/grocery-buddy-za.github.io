import {
  FileText,
  Info,
  Loader2,
  Mail,
  Scale,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import {useEffect, useState} from 'react';
import {SHOPS} from '../data/categories';
import {getShopFreshness} from '../lib/format';
import type {GoogleUser} from '../lib/google';
import type {ShopKey, ShopMeta} from '../types/grocery';
import {ShopLogo} from './ShopLogo';

export type LegalTab = 'about' | 'terms' | 'privacy' | 'disclaimers';

interface LegalModalProps {
  open: boolean;
  activeTab: LegalTab;
  onTabChange: (tab: LegalTab) => void;
  onClose: () => void;
  onOpenFeedback: () => void;
  catalogueCount: number;
  lastUpdated?: string;
  shopsMeta?: Partial<Record<ShopKey, ShopMeta>>;
  user?: GoogleUser | null;
  onDeleteAccount?: () => Promise<void>;
}

const TABS: Array<{
  key: LegalTab;
  label: string;
  shortLabel: string;
  icon: typeof FileText;
}> = [
  {key: 'about', label: 'About & Sources', shortLabel: 'About', icon: Info},
  {key: 'terms', label: 'Terms of Service', shortLabel: 'Terms', icon: Scale},
  {key: 'privacy', label: 'Privacy (POPIA)', shortLabel: 'Privacy', icon: ShieldCheck},
  {key: 'disclaimers', label: 'Disclaimers', shortLabel: 'Notes', icon: FileText},
];

export function LegalModal({
  open,
  activeTab,
  onTabChange,
  onClose,
  onOpenFeedback,
  catalogueCount,
  lastUpdated,
  shopsMeta,
  user,
  onDeleteAccount,
}: LegalModalProps) {
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setConfirmDeleteOpen(false);
      setDeleteError(null);
      return;
    }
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
        className="w-full sm:max-w-2xl max-h-[88vh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-white dark:bg-zinc-900 shadow-2xl overflow-hidden"
      >
        {/* Mobile grab handle */}
        <div className="sm:hidden pt-2.5 pb-1 flex justify-center">
          <span
            aria-hidden="true"
            className="h-1.5 w-10 rounded-full bg-zinc-300 dark:bg-zinc-700"
          />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-4 sm:px-5 pt-3 sm:pt-5 pb-3">
          <div className="min-w-0">
            <h2
              id="legal-modal-title"
              className="text-base sm:text-lg font-bold text-zinc-900 dark:text-zinc-100 truncate"
            >
              About, Sources &amp; Privacy
            </h2>
            <p className="text-xs text-zinc-600 dark:text-zinc-400">
              Grocery Buddy ZA · South Africa (POPIA) · Effective Nov 2026
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close about, legal and privacy details"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200/80 dark:hover:bg-zinc-700 transition-colors"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Segmented Tab Bar */}
        <div className="px-4 sm:px-5 py-2.5 bg-zinc-50/80 dark:bg-zinc-950/40">
          <div
            role="tablist"
            aria-label="Trust and legal sections"
            className="grid grid-cols-4 gap-1 rounded-xl bg-zinc-200/70 dark:bg-zinc-800 p-1"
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
                  className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg px-1.5 sm:px-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                    selected
                      ? 'bg-white dark:bg-zinc-900 text-orange-700 dark:text-orange-300 shadow-xs'
                      : 'text-zinc-700 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-100'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0 hidden sm:inline" aria-hidden="true" />
                  <span className="truncate sm:hidden">{tab.shortLabel}</span>
                  <span className="truncate hidden sm:inline">{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-5 space-y-5 text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">
          {activeTab === 'about' && (
            <>
              <section className="space-y-1.5">
                <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                  How Grocery Buddy ZA Works
                </h3>
                <p>
                  Grocery Buddy ZA helps South African households stretch their
                  monthly grocery budget without paging through seven separate
                  store flyers. Build a basket or search an item across{' '}
                  <strong className="font-semibold text-zinc-900 dark:text-zinc-100">
                    {catalogueCount.toLocaleString('en-ZA')} indexed items
                  </strong>
                  {lastUpdated ? ` (latest catalogue sync ${lastUpdated})` : ''},
                  compare unit prices per 100g/100ml, factor in your loyalty
                  cards, and check whether 1-stop shopping or splitting stores
                  after petrol/delivery fees saves more.
                </p>
                <p className="text-xs text-zinc-600 dark:text-zinc-400">
                  Built to stay fast on slow mobile data and during load-shedding:
                  lists, pantry stock, and loaded specials are cached locally on
                  your device so you can keep ticking off items offline.
                </p>
              </section>

              <section className="space-y-2.5">
                <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                  Retailer Data Sources &amp; Price Validity
                </h3>
                <p className="text-xs text-zinc-600 dark:text-zinc-400">
                  Prices come from published South African retailer catalogues,
                  weekly promotional flyers, and barcode indexes, with each
                  store&rsquo;s current valid-until date shown below.
                </p>
                <div className="divide-y divide-zinc-200/80 dark:divide-zinc-800 rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/50">
                  {SHOPS.map((shop) => {
                    const meta = shopsMeta?.[shop.key];
                    const fresh = getShopFreshness(meta);
                    return (
                      <div
                        key={shop.key}
                        className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <ShopLogo store={shop.key} size="sm" />
                          <span className="font-mono text-zinc-600 dark:text-zinc-400 tabular-nums">
                            {typeof meta?.itemCount === 'number'
                              ? `${meta.itemCount.toLocaleString('en-ZA')} items`
                              : 'Indexed'}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`rounded-md px-2 py-0.5 font-semibold ${
                              fresh.ended
                                ? 'bg-red-100 dark:bg-red-950/60 text-red-800 dark:text-red-300'
                                : 'bg-zinc-200/70 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200'
                            }`}
                          >
                            {fresh.label}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
                <p className="text-xs text-zinc-600 dark:text-zinc-400">
                  Community &amp; map helpers: Open Food Facts (barcode lookups)
                  and Google Maps / OpenStreetMap Nominatim (nearby store
                  branches &amp; trading hours).
                </p>
              </section>

              <section className="space-y-2 rounded-xl bg-zinc-50 dark:bg-zinc-950/60 p-4">
                <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                  Contact, Feedback &amp; Corrections
                </h3>
                <p className="text-xs text-zinc-600 dark:text-zinc-400">
                  Spotted an outdated flyer, wrong barcode, or missing local
                  store? Reach out directly by email or via the in-app report
                  form — no account needed.
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenFeedback();
                    }}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-orange-700 px-4 text-xs font-semibold text-white hover:bg-orange-800 transition-colors"
                  >
                    <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Open feedback &amp; support form</span>
                  </button>
                  <a
                    href="mailto:simphiwe@grocerybuddyza.co.za"
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-zinc-200/80 dark:bg-zinc-800 px-4 text-xs font-semibold text-zinc-900 dark:text-zinc-100 hover:bg-zinc-300/80 dark:hover:bg-zinc-700 transition-colors"
                  >
                    <span>simphiwe@grocerybuddyza.co.za</span>
                  </a>
                </div>
              </section>
            </>
          )}

          {activeTab === 'terms' && (
            <>
              <section className="space-y-1.5">
                <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                  1. Using Grocery Buddy ZA
                </h3>
                <p>
                  Grocery Buddy ZA (available at{' '}
                  <strong className="font-semibold text-zinc-900 dark:text-zinc-100">
                    www.grocerybuddyza.co.za
                  </strong>
                  ) is a free household grocery planning and price-comparison
                  tool designed for South African shoppers. By browsing specials,
                  building shopping lists, or using the pantry and meal planner
                  features, you agree to use the service for personal,
                  non-commercial household planning.
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                  2. Independent Price Comparison &amp; Retailer Attribution
                </h3>
                <p>
                  Grocery Buddy ZA is an independent tool and is not owned by,
                  affiliated with, or endorsed by Checkers, Shoprite, Medirite,
                  Pick n Pay, Woolworths, Makro, Dis-Chem, or Clicks. Retailer
                  names and marks are used strictly to identify whose price or
                  special is shown. Comparisons span{' '}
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
                  Smart Shopper, Woolworths WRewards, Makro mCard, Dis-Chem
                  Better Rewards, Clicks ClubCard, or linked Discovery Vitality
                  HealthyCare / HealthyFood benefits), regional store
                  participation, multi-buy bundle quantities, and in-store stock
                  limits. Prices may differ in store — always verify final shelf
                  and till prices at the retailer before purchasing.
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                  4. Objective Ranking &amp; Sponsored Placement Policy
                </h3>
                <p>
                  Store totals and product rankings are calculated strictly from
                  listed shelf prices, ticked loyalty-card prices, multi-buy
                  rules, and unit costs. If Grocery Buddy ZA ever displays
                  sponsored or affiliate offers, they will be clearly labeled as
                  &ldquo;Sponsored&rdquo; and will never quietly alter price
                  rankings or cheapest-store verdicts.
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                  5. Age-Restricted Items (18+) &amp; Meal Planner
                </h3>
                <p>
                  Specials referencing beer, cider, wine, or liquor products are
                  strictly for persons aged 18 years or older in South Africa.
                  Meal plans are practical cooking guides only; please verify
                  allergens, dietary requirements, and expiry dates.
                </p>
              </section>
            </>
          )}

          {activeTab === 'privacy' && (
            <>
              <section className="space-y-1.5">
                <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                  1. Responsible Party &amp; Website
                </h3>
                <p>
                  This Privacy Policy explains how{' '}
                  <strong className="font-semibold text-zinc-900 dark:text-zinc-100">
                    www.grocerybuddyza.co.za
                  </strong>{' '}
                  (&ldquo;Grocery Buddy ZA&rdquo;) handles personal information
                  in accordance with South Africa&rsquo;s Protection of Personal
                  Information Act (POPIA). Your shopping lists, budget target,
                  loyalty-card selections, pantry inventory, watchlist, and
                  theme/language preferences are stored locally first (IndexedDB
                  and localStorage) so the app works quickly and offline.
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                  2. Google Sign-In (Firebase Auth) &amp; Cloud Firestore Sync
                </h3>
                <p>
                  You can use Grocery Buddy ZA in Guest mode without signing in.
                  If you choose to sign in with Google, authentication is
                  handled by Google Firebase Authentication, and we receive only
                  your Firebase User ID, display name, email address, and
                  profile photo URL. We store that profile metadata alongside
                  your saved shopping lists, pantry items, price watchlist, and
                  spend log in Google Cloud Firestore strictly to sync your data
                  across your devices.
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                  3. Shared Family Lists &amp; Portable Sync Codes
                </h3>
                <p>
                  When signed-in users create a Family List code, that list is
                  stored in Cloud Firestore under the short code so anyone with
                  the code or link can view or load the shared items. Guest
                  users can share portable encoded links without storing data in
                  the cloud. Avoid putting sensitive personal or payment details
                  inside item names.
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                  4. Analytics, Cookies, Location &amp; Camera
                </h3>
                <p>
                  Grocery Buddy ZA does not run third-party advertising
                  trackers, cross-site behavioral analytics, or profiling
                  cookies. We use cookieless, aggregate-only counters (via our
                  own server counter and, when enabled, GoatCounter — a
                  cookie-free, privacy-friendly analytics service) to count
                  visits from tracked daily post links (platform tag such as
                  tiktok, facebook, instagram, whatsapp, or play plus post type
                  only), how many searches are run (never what you searched),
                  how many items are added to a basket (never product names),
                  shares (deals, posts, and lists), app opens, list compares,
                  and app install prompt interactions (shown, clicked, accepted,
                  dismissed, and installed). No cookies are set, no IP addresses
                  are stored, no personal details are collected, and nothing is
                  linked to your Google account. A random per-install ID and
                  local visit/dismiss counters stay strictly in your
                  device&rsquo;s localStorage and sessionStorage to measure
                  returning visits and avoid repeating prompts, and are never
                  sent to our server or to GoatCounter. When you tap &ldquo;Use
                  my location&rdquo; or enter a suburb, coordinates or the suburb
                  name are sent to Google Maps / OpenStreetMap Nominatim to find
                  nearby store branches and opening hours. Camera access for
                  barcode scanning stays on-device except when looking up
                  unmatched barcodes in Open Food Facts. When using the AI
                  Pantry Meal Planner, only your pantry ingredients, servings,
                  and dietary preferences are sent via our server to Google
                  Gemini AI (never your account email or credentials). When
                  using Ask Buddy (after one-time consent), your grocery
                  question is processed via our server by Google Gemini AI
                  against our own catalogue and is not stored. When using the
                  Till Slip Scanner or Snap Your List, you must explicitly
                  consent first: your photo is resized locally, sent over HTTPS
                  strictly in server memory to extract text, and immediately
                  discarded (never saved, cached, or logged). Store branch
                  locations are never stored; only structured item text and
                  prices stay on-device or optionally sync to your Cloud
                  Firestore account if you opt in. You can erase all saved slips
                  and revoke consent at any time via &ldquo;Delete all my slip
                  data&rdquo;. Any feedback or price/photo correction reports
                  you submit are stored solely to fix catalogue inaccuracies. In
                  Stokvel Mode (planning and record-keeping only, no money or
                  payments handled), store only first names and amounts you are
                  comfortable saving — never phone numbers or ID numbers.
                  Stokvel data stays local on your device and, when signed in,
                  in your owner-only cloud storage, and can be deleted
                  permanently inside the app at any time.
                </p>
              </section>

              <section className="space-y-2.5">
                <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                  5. Your Rights Under POPIA &amp; Account Deletion
                </h3>
                <p>
                  Under POPIA, you have the right to access, correct, or request
                  deletion of personal information we hold. You can clear local
                  browser data or sign out of Google at any time, delete saved
                  lists directly in the app, or permanently delete your Google
                  Sign-In account and synced cloud data below.
                </p>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <a
                    href="/privacy.html"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[44px] items-center rounded-xl bg-zinc-100 dark:bg-zinc-800 px-3.5 text-xs font-semibold text-orange-700 dark:text-orange-300 hover:bg-zinc-200/80 dark:hover:bg-zinc-700 transition-colors"
                  >
                    Privacy Policy page
                  </a>
                  <a
                    href="/delete-account.html"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[44px] items-center rounded-xl bg-zinc-100 dark:bg-zinc-800 px-3.5 text-xs font-semibold text-orange-700 dark:text-orange-300 hover:bg-zinc-200/80 dark:hover:bg-zinc-700 transition-colors"
                  >
                    Account Deletion page
                  </a>
                  <a
                    href="mailto:simphiwe@grocerybuddyza.co.za"
                    className="inline-flex min-h-[44px] items-center rounded-xl bg-zinc-100 dark:bg-zinc-800 px-3.5 text-xs font-semibold text-orange-700 dark:text-orange-300 hover:bg-zinc-200/80 dark:hover:bg-zinc-700 transition-colors"
                  >
                    simphiwe@grocerybuddyza.co.za
                  </a>
                </div>

                {user && onDeleteAccount ? (
                  <div className="rounded-xl bg-red-50/70 dark:bg-red-950/30 p-3.5 space-y-2.5">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-red-900 dark:text-red-200">
                          Signed in as {user.email || user.name || 'Google account'}
                        </p>
                        <p className="text-xs text-red-800/85 dark:text-red-300/85">
                          Permanently deletes your Firebase Auth user and all synced Firestore lists, pantry, and history.
                        </p>
                      </div>
                      {!confirmDeleteOpen && (
                        <button
                          type="button"
                          onClick={() => {
                            setDeleteError(null);
                            setConfirmDeleteOpen(true);
                          }}
                          className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-red-700 px-3.5 text-xs font-semibold text-white hover:bg-red-800 transition-colors whitespace-nowrap"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Delete account &amp; data</span>
                        </button>
                      )}
                    </div>

                    {confirmDeleteOpen && (
                      <div className="space-y-2 pt-1 border-t border-red-200/70 dark:border-red-900/60">
                        <p className="text-xs font-semibold text-red-900 dark:text-red-200">
                          This permanently deletes your cloud profile and saved lists. This cannot be undone.
                        </p>
                        {deleteError && (
                          <p className="text-xs font-medium text-red-700 dark:text-red-300">
                            {deleteError}
                          </p>
                        )}
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            disabled={deletingAccount}
                            onClick={async () => {
                              setDeletingAccount(true);
                              setDeleteError(null);
                              try {
                                await onDeleteAccount();
                                setConfirmDeleteOpen(false);
                              } catch (err) {
                                setDeleteError(
                                  err instanceof Error
                                    ? err.message
                                    : 'Could not delete account. Please sign in again and retry.'
                                );
                              } finally {
                                setDeletingAccount(false);
                              }
                            }}
                            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-red-700 px-3.5 text-xs font-semibold text-white hover:bg-red-800 disabled:opacity-60"
                          >
                            {deletingAccount ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                            ) : (
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                            <span>
                              {deletingAccount ? 'Deleting…' : 'Confirm permanent deletion'}
                            </span>
                          </button>
                          <button
                            type="button"
                            disabled={deletingAccount}
                            onClick={() => {
                              setConfirmDeleteOpen(false);
                              setDeleteError(null);
                            }}
                            className="min-h-[44px] rounded-xl bg-white dark:bg-zinc-800 px-3.5 text-xs font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-700"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Sign in with Google under Profile in the top bar if you want to manage or permanently delete synced cloud data from this device.
                  </p>
                )}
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
                  Smart Shopper, WRewards, Makro mCard, Dis-Chem Better Rewards,
                  Clicks ClubCard, and Discovery Vitality), product names,
                  and flyer covers belong to their respective owners and are
                  displayed strictly to identify whose price is shown. Grocery
                  Buddy ZA never uses retailer logos as its own branding.
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                  2. Price Accuracy &amp; Validity Windows
                </h3>
                <p>
                  Every store price shows its catalogue valid-until date where
                  available and may differ in store depending on branch stock,
                  regional promos, or expiry windows. A store is labeled
                  &ldquo;Cheapest&rdquo; only when indexed basket data covers all
                  requested items at a lower verified total than competing
                  chains.
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                  3. Store Opening Hours &amp; Estimates
                </h3>
                <p>
                  Store opening and closing times are sourced live from Google
                  Maps or OpenStreetMap community data when available and may
                  omit public-holiday changes. Basket totals, unit prices,
                  delivery fees, fuel trip costs, and monthly spend logs are
                  user-editable planning aids only. Stokvel Mode is strictly for
                  group planning and record-keeping and never handles money or
                  payments.
                </p>
              </section>

              <section className="space-y-2 rounded-xl bg-zinc-50 dark:bg-zinc-950/60 p-4">
                <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                  Questions, Takedowns or Data Requests
                </h3>
                <p className="text-xs text-zinc-600 dark:text-zinc-400">
                  Spot an expired special, incorrect price, or want to reach out
                  regarding privacy or catalogue content?
                </p>
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenFeedback();
                    }}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-orange-700 px-4 py-2 text-xs font-semibold text-white hover:bg-orange-800 transition-colors"
                  >
                    <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Open feedback &amp; support form</span>
                  </button>
                  <a
                    href="https://www.facebook.com/share/1NZUmTZ9mL/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-zinc-200/80 dark:bg-zinc-800 px-4 py-2 text-xs font-semibold text-zinc-900 dark:text-zinc-100 hover:bg-zinc-300/80 dark:hover:bg-zinc-700 transition-colors"
                  >
                    <svg
                      className="h-3.5 w-3.5 shrink-0"
                      viewBox="0 0 24 24"
                      fill="currentColor"
                      aria-hidden="true"
                    >
                      <path d="M22 12c0-5.523-4.477-10-10-10S2 6.477 2 12c0 4.991 3.657 9.128 8.438 9.878v-6.987h-2.54V12h2.54V9.797c0-2.506 1.492-3.89 3.777-3.89 1.094 0 2.238.195 2.238.195v2.46h-1.26c-1.243 0-1.63.771-1.63 1.562V12h2.773l-.443 2.89h-2.33v6.988C18.343 21.128 22 16.991 22 12z" />
                    </svg>
                    <span>Facebook page</span>
                  </a>
                  <a
                    href="https://www.instagram.com/grocerybuddyza/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-zinc-200/80 dark:bg-zinc-800 px-4 py-2 text-xs font-semibold text-zinc-900 dark:text-zinc-100 hover:bg-zinc-300/80 dark:hover:bg-zinc-700 transition-colors"
                  >
                    <svg
                      className="h-3.5 w-3.5 shrink-0"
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
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-zinc-200/80 dark:bg-zinc-800 px-4 py-2 text-xs font-semibold text-zinc-900 dark:text-zinc-100 hover:bg-zinc-300/80 dark:hover:bg-zinc-700 transition-colors"
                  >
                    <svg
                      className="h-3.5 w-3.5 shrink-0"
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
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-zinc-200/80 dark:bg-zinc-800 px-4 py-2 text-xs font-semibold text-zinc-900 dark:text-zinc-100 hover:bg-zinc-300/80 dark:hover:bg-zinc-700 transition-colors"
                  >
                    <svg
                      className="h-3.5 w-3.5 shrink-0"
                      viewBox="0 0 24 24"
                      fill="currentColor"
                      aria-hidden="true"
                    >
                      <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91C21.95 6.45 17.5 2 12.04 2zm5.79 14.01c-.24.68-1.41 1.3-1.95 1.38-.5.07-1.13.1-1.82-.11-.42-.13-.96-.31-1.65-.61-2.9-1.25-4.79-4.18-4.94-4.37-.15-.19-1.18-1.57-1.18-2.99 0-1.42.74-2.12 1.01-2.41.27-.29.58-.36.77-.36.19 0 .39 0 .56.01.18.01.42-.07.66.5.24.58.82 2 .89 2.15.07.15.12.32.02.51-.1.19-.15.32-.29.49-.15.17-.31.38-.44.51-.15.15-.3.31-.13.61.17.29.76 1.25 1.63 2.02 1.12 1 2.06 1.31 2.35 1.46.29.15.46.12.63-.07.17-.19.73-.85.92-1.14.19-.29.39-.24.66-.15.27.1 1.71.81 2 .95.29.15.49.22.56.34.07.12.07.7-.17 1.38z" />
                    </svg>
                    <span>WhatsApp Channel</span>
                  </a>
                </div>
              </section>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5 bg-zinc-50 dark:bg-zinc-950/50">
          <span className="text-xs text-zinc-500 dark:text-zinc-400">
            Grocery Buddy ZA
          </span>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] rounded-xl bg-zinc-900 dark:bg-zinc-100 px-5 text-xs font-semibold text-white dark:text-zinc-900 hover:bg-zinc-800 dark:hover:bg-zinc-200 transition-colors"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
