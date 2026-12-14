import {
  ArrowRight,
  Check,
  Download,
  Gamepad2,
  Laptop,
  Monitor,
  Refrigerator,
  Smartphone,
  Trash2,
  Tv,
  Users,
} from 'lucide-react';
import {useCallback, useEffect, useRef, useState, type FormEvent} from 'react';
import heroPhoto from '../assets/images/savetechcache_hero_1796733424216.jpg';
import {getApiJson} from '../lib/api';
import {
  TECH_WAITLIST_EMAIL_RE,
  TECH_WAITLIST_STORE_MAX_LEN,
  auth,
  getMyTechWaitlistEntry,
  listTechWaitlistEntries,
  removeTechWaitlistEntry,
  saveTechWaitlistEntry,
  type TechWaitlistCategoryKey,
  type TechWaitlistEntry,
} from '../lib/firebase';
import type {GoogleUser} from '../lib/google';

const DRAFT_STORAGE_KEY = 'gb_za_savetechcache_draft_v1';

interface WaitlistDraft {
  email: string;
  categories: TechWaitlistCategoryKey[];
  suggestedStore: string;
  pendingAutoSave?: boolean;
}

const PLANNED_SECTIONS = [
  {
    number: '01.',
    title: 'Home Appliances',
    summary: 'Fridges, washing machines, stoves, air fryers, microwaves and small kitchen gear.',
    icon: Refrigerator,
  },
  {
    number: '02.',
    title: 'Cellphones & Tablets',
    summary: 'Smartphones, tablets, smartwatches, wearables and everyday accessories.',
    icon: Smartphone,
  },
  {
    number: '03.',
    title: 'Laptops & Desktop PCs',
    summary: 'Work and student notebooks, gaming rigs, monitors, printers, drives and networking.',
    icon: Laptop,
  },
  {
    number: '04.',
    title: 'TV, Audio & Backup Power',
    summary: 'Smart TVs, soundbars, headphones, UPS units, inverters and home electronics.',
    icon: Tv,
  },
] as const;

const INTEREST_OPTIONS: ReadonlyArray<{
  key: TechWaitlistCategoryKey;
  label: string;
  icon: typeof Laptop;
}> = [
  {key: 'appliances', label: 'Appliances', icon: Refrigerator},
  {key: 'phones', label: 'Phones & tablets', icon: Smartphone},
  {key: 'laptops', label: 'Laptops', icon: Laptop},
  {key: 'pc', label: 'PC & monitors', icon: Monitor},
  {key: 'tv_audio', label: 'TV & audio', icon: Tv},
  {key: 'gaming', label: 'Gaming', icon: Gamepad2},
];

function readDraft(): WaitlistDraft | null {
  try {
    const raw = window.localStorage.getItem(DRAFT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<WaitlistDraft>;
    const allowed = new Set<string>(INTEREST_OPTIONS.map((o) => o.key));
    const categories = Array.isArray(parsed.categories)
      ? parsed.categories.filter(
          (c): c is TechWaitlistCategoryKey => typeof c === 'string' && allowed.has(c)
        )
      : [];
    return {
      email: typeof parsed.email === 'string' ? parsed.email.slice(0, 254) : '',
      categories,
      suggestedStore:
        typeof parsed.suggestedStore === 'string'
          ? parsed.suggestedStore.slice(0, TECH_WAITLIST_STORE_MAX_LEN)
          : '',
      pendingAutoSave: Boolean(parsed.pendingAutoSave),
    };
  } catch {
    return null;
  }
}

function writeDraft(draft: WaitlistDraft | null): void {
  try {
    if (!draft) {
      window.localStorage.removeItem(DRAFT_STORAGE_KEY);
      return;
    }
    window.localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));
  } catch {
    // Ignore storage quota / private browsing errors
  }
}

function isPermissionDeniedError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return /permission[_ -]?denied|missing or insufficient permissions/i.test(msg);
}

function isQuotaExceededError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return /quota exceeded|resource[_ -]?exhausted/i.test(msg);
}

function escapeCsvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}

interface SaveTechCacheViewProps {
  user: GoogleUser | null;
  authUid: string | null;
  existingTechItemCount: number;
  onBrowseSpecials: () => void;
  onRequestSignIn: () => void;
}

export function SaveTechCacheView({
  user,
  authUid,
  existingTechItemCount,
  onBrowseSpecials,
  onRequestSignIn,
}: SaveTechCacheViewProps) {
  const initialDraft = useRef<WaitlistDraft | null>(
    typeof window !== 'undefined' ? readDraft() : null
  );

  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [email, setEmail] = useState(
    () => initialDraft.current?.email || user?.email || ''
  );
  const [categories, setCategories] = useState<TechWaitlistCategoryKey[]>(
    () => initialDraft.current?.categories || []
  );
  const [suggestedStore, setSuggestedStore] = useState(
    () => initialDraft.current?.suggestedStore || ''
  );

  const [savedEntry, setSavedEntry] = useState<TechWaitlistEntry | null>(null);
  const [loadingEntry, setLoadingEntry] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [needsSignInPrompt, setNeedsSignInPrompt] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    tone: 'success' | 'info' | 'error';
    text: string;
  } | null>(null);

  // App-owner waitlist viewer (verified server-side; only loaded on explicit button click)
  const [isAdmin, setIsAdmin] = useState(false);
  const [adminRows, setAdminRows] = useState<TechWaitlistEntry[] | null>(null);
  const [adminLoading, setAdminLoading] = useState(false);
  const [adminError, setAdminError] = useState<string | null>(null);

  useEffect(() => {
    if (!authUid || !auth.currentUser) {
      setIsAdmin(false);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const idToken = await auth.currentUser?.getIdToken();
        if (!idToken || cancelled) return;
        const status = await getApiJson<{isAdmin: boolean}>('/api/admin/status', {
          Authorization: `Bearer ${idToken}`,
        });
        if (!cancelled) setIsAdmin(Boolean(status.isAdmin));
      } catch {
        if (!cancelled) setIsAdmin(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [authUid]);

  const emailInputRef = useRef<HTMLInputElement | null>(null);
  const storeInputRef = useRef<HTMLInputElement | null>(null);

  // Sync user email default when signing in
  useEffect(() => {
    if (user?.email && !email) {
      setEmail(user.email);
    }
  }, [user?.email, email]);

  // Load existing Firestore waitlist entry when signed in, or flush pending draft after sign-in
  useEffect(() => {
    if (!authUid) {
      setSavedEntry(null);
      setAdminRows(null);
      setAdminError(null);
      return;
    }

    let cancelled = false;
    setLoadingEntry(true);

    (async () => {
      const pendingDraft = readDraft();
      if (
        pendingDraft?.pendingAutoSave &&
        pendingDraft.email &&
        TECH_WAITLIST_EMAIL_RE.test(pendingDraft.email.trim())
      ) {
        try {
          const saved = await saveTechWaitlistEntry(authUid, {
            email: pendingDraft.email,
            categories: pendingDraft.categories,
            suggestedStore: pendingDraft.suggestedStore,
          });
          if (cancelled) return;
          writeDraft(null);
          setSavedEntry(saved);
          setEmail(saved.email);
          setCategories(saved.categories);
          setSuggestedStore(saved.suggestedStore || '');
          setNeedsSignInPrompt(false);
          setStatusMessage({
            tone: 'success',
            text: `You're on the SaveTechCache ZA waitlist (${saved.email}). We'll send one alert when it launches.`,
          });
          setLoadingEntry(false);
          return;
        } catch (err) {
          if (cancelled) return;
          if (isPermissionDeniedError(err)) {
            setStatusMessage({
              tone: 'info',
              text: 'Your draft is saved on this device. Cloud waitlist rules still need to be published in Firebase to store signups online.',
            });
          } else {
            setStatusMessage({
              tone: 'error',
              text: 'Could not save your draft automatically. Please tap Notify me at launch to try again.',
            });
          }
          setLoadingEntry(false);
          return;
        }
      }

      try {
        const entry = await getMyTechWaitlistEntry(authUid);
        if (cancelled) return;
        if (entry) {
          setSavedEntry(entry);
          setEmail(entry.email);
          setCategories(entry.categories);
          setSuggestedStore(entry.suggestedStore || '');
        }
      } catch (err) {
        if (cancelled) return;
        // Silently ignore permission-denied on passive initial fetch so users aren't greeted with an error banner
        if (!isPermissionDeniedError(err) && navigator.onLine !== false) {
          setStatusMessage({
            tone: 'info',
            text: 'Could not check your saved waitlist status right now.',
          });
        }
      } finally {
        if (!cancelled) setLoadingEntry(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [authUid]);

  const toggleCategory = useCallback((key: TechWaitlistCategoryKey) => {
    setCategories((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key]
    );
    setStatusMessage(null);
  }, []);

  const persistWaitlist = useCallback(
    async (overrideEvent?: FormEvent) => {
      overrideEvent?.preventDefault();
      setStatusMessage(null);

      const trimmedEmail = email.trim().toLowerCase();
      if (trimmedEmail.length < 5 || !TECH_WAITLIST_EMAIL_RE.test(trimmedEmail)) {
        setStatusMessage({
          tone: 'error',
          text: 'Enter a valid email address (for example, name@example.co.za).',
        });
        emailInputRef.current?.focus();
        return;
      }

      const trimmedStore = suggestedStore
        .trim()
        .slice(0, TECH_WAITLIST_STORE_MAX_LEN);

      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        writeDraft({
          email: trimmedEmail,
          categories,
          suggestedStore: trimmedStore,
          pendingAutoSave: true,
        });
        setStatusMessage({
          tone: 'info',
          text: 'You appear to be offline. Your details are kept on this device—submit again once you reconnect.',
        });
        return;
      }

      if (!authUid) {
        writeDraft({
          email: trimmedEmail,
          categories,
          suggestedStore: trimmedStore,
          pendingAutoSave: true,
        });
        setNeedsSignInPrompt(true);
        setStatusMessage({
          tone: 'info',
          text: 'Sign in with Google to save your launch alert to our waitlist and help prevent spam.',
        });
        return;
      }

      setSubmitting(true);
      try {
        const result = await saveTechWaitlistEntry(authUid, {
          email: trimmedEmail,
          categories,
          suggestedStore: trimmedStore,
        });
        writeDraft(null);
        setSavedEntry(result);
        setNeedsSignInPrompt(false);
        setStatusMessage({
          tone: 'success',
          text: savedEntry
            ? `Preferences updated for ${result.email}.`
            : `You're on the SaveTechCache ZA waitlist (${result.email}). We'll notify you once it launches.`,
        });
      } catch (err) {
        writeDraft({
          email: trimmedEmail,
          categories,
          suggestedStore: trimmedStore,
          pendingAutoSave: false,
        });
        if (isQuotaExceededError(err)) {
          setStatusMessage({
            tone: 'error',
            text: 'Daily database quota reached. Your details are saved on this device—please try again tomorrow.',
          });
        } else if (isPermissionDeniedError(err)) {
          setStatusMessage({
            tone: 'info',
            text: 'Saved on this device only. Cloud waitlist rules have not been published to Firebase yet.',
          });
        } else {
          setStatusMessage({
            tone: 'error',
            text: 'Could not save your alert right now. Your details are kept on this device—please try again.',
          });
        }
      } finally {
        setSubmitting(false);
      }
    },
    [authUid, categories, email, savedEntry, suggestedStore]
  );

  const handleRemoveSignup = useCallback(async () => {
    if (!authUid || !savedEntry) return;
    setRemoving(true);
    setStatusMessage(null);
    try {
      await removeTechWaitlistEntry(authUid);
      writeDraft(null);
      setSavedEntry(null);
      setStatusMessage({
        tone: 'info',
        text: 'Your launch alert has been removed from the waitlist.',
      });
    } catch {
      setStatusMessage({
        tone: 'error',
        text: 'Could not remove your alert right now. Please try again.',
      });
    } finally {
      setRemoving(false);
    }
  }, [authUid, savedEntry]);

  const handleLoadAdminWaitlist = useCallback(async () => {
    setAdminLoading(true);
    setAdminError(null);
    try {
      const rows = await listTechWaitlistEntries(200);
      setAdminRows(rows);
    } catch (err) {
      if (isPermissionDeniedError(err)) {
        setAdminError(
          'Permission denied reading techWaitlist. Publish the updated firestore.rules in Firebase Console first.'
        );
      } else {
        setAdminError('Could not load waitlist entries right now.');
      }
    } finally {
      setAdminLoading(false);
    }
  }, []);

  const handleDownloadCsv = useCallback(() => {
    if (!adminRows || adminRows.length === 0) return;
    const header = ['Email', 'Categories', 'Suggested Store', 'Updated'];
    const lines = [
      header.map(escapeCsvCell).join(','),
      ...adminRows.map((row) =>
        [
          row.email,
          row.categories.join('; '),
          row.suggestedStore || '',
          new Date(row.updatedAtMs).toISOString(),
        ]
          .map(escapeCsvCell)
          .join(',')
      ),
    ];
    const blob = new Blob([lines.join('\n')], {type: 'text/csv;charset=utf-8;'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'savetechcache-za-waitlist.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, [adminRows]);

  const hasUnsavedChanges =
    savedEntry !== null &&
    (email.trim().toLowerCase() !== savedEntry.email ||
      (suggestedStore.trim() || '') !== (savedEntry.suggestedStore || '') ||
      categories.length !== savedEntry.categories.length ||
      categories.some((c) => !savedEntry.categories.includes(c)));

  return (
    <div className="gb-fade-slide-in space-y-8 pb-6">
      {/* HERO SPLIT CARD */}
      <section
        aria-labelledby="savetechcache-heading"
        className="overflow-hidden rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900"
      >
        <div className="h-1 w-full gb-hero-stripe" aria-hidden="true" />
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          {/* Left column: proposition + launch alert form */}
          <div className="flex flex-col justify-center p-6 sm:p-8 lg:p-10 lg:col-span-6">
            <p className="text-xs sm:text-sm font-medium text-zinc-500 dark:text-zinc-400">
              <span>Coming soon</span>
              <span aria-hidden="true" className="mx-2">
                ·
              </span>
              <span>Companion app from Grocery Buddy ZA</span>
            </p>

            <h1
              id="savetechcache-heading"
              className="mt-3 font-display text-3xl sm:text-4xl lg:text-[2.65rem] font-bold tracking-tight leading-[1.12] text-zinc-900 dark:text-zinc-50"
            >
              SaveTechCache ZA
            </h1>

            <p className="mt-2 font-display text-lg sm:text-xl font-semibold tracking-tight text-zinc-800 dark:text-zinc-200">
              Compare appliances, phones, laptops and PCs in SA.
            </p>

            <p className="mt-3 max-w-xl text-[15px] leading-relaxed text-zinc-600 dark:text-zinc-300">
              We are building a dedicated companion app for big-ticket shopping—so
              you can compare South African prices on home appliances, cellphones,
              tablets, laptops, desktop PCs, and TVs with the same clear layout you
              already use for groceries.
            </p>

            {/* Minimalist launch alert form */}
            <form
              onSubmit={(e) => void persistWaitlist(e)}
              noValidate
              className="mt-6 space-y-3"
            >
              <label htmlFor="savetechcache-email" className="sr-only">
                Email address for SaveTechCache ZA launch alert
              </label>
              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  ref={emailInputRef}
                  id="savetechcache-email"
                  type="email"
                  autoComplete="email"
                  inputMode="email"
                  maxLength={254}
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (statusMessage?.tone === 'error') setStatusMessage(null);
                  }}
                  placeholder="Enter your email address"
                  className="min-h-[46px] flex-1 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-4 py-2.5 text-[15px] text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:border-orange-600 dark:focus:border-orange-400 focus:bg-white dark:focus:bg-zinc-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-600/25"
                />
                <button
                  type="submit"
                  disabled={submitting || loadingEntry}
                  className="min-h-[46px] shrink-0 whitespace-nowrap rounded-xl bg-orange-600 hover:bg-orange-700 active:scale-[0.99] disabled:opacity-60 px-5 py-2.5 text-sm font-semibold text-white transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-600 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-zinc-900"
                >
                  {submitting
                    ? 'Saving...'
                    : savedEntry
                      ? hasUnsavedChanges
                        ? 'Update alert'
                        : 'Alert saved'
                      : 'Notify me at launch'}
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                <span>
                  One launch email only
                  <span aria-hidden="true" className="mx-1.5">
                    ·
                  </span>
                  No spam
                  <span aria-hidden="true" className="mx-1.5">
                    ·
                  </span>
                  Free to use
                </span>

                {savedEntry && (
                  <button
                    type="button"
                    disabled={removing}
                    onClick={() => void handleRemoveSignup()}
                    className="inline-flex items-center gap-1 font-medium text-zinc-600 dark:text-zinc-300 hover:text-orange-700 dark:hover:text-orange-300 underline-offset-2 hover:underline cursor-pointer disabled:opacity-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    {removing ? 'Removing...' : 'Unsubscribe'}
                  </button>
                )}
              </div>
            </form>

            {statusMessage && (
              <div
                role={statusMessage.tone === 'error' ? 'alert' : 'status'}
                className={`mt-4 rounded-xl border px-4 py-3 text-sm leading-snug ${
                  statusMessage.tone === 'success'
                    ? 'border-emerald-200 dark:border-emerald-900/70 bg-emerald-50/70 dark:bg-emerald-950/35 text-emerald-900 dark:text-emerald-200'
                    : statusMessage.tone === 'error'
                      ? 'border-red-200 dark:border-red-900/70 bg-red-50/70 dark:bg-red-950/35 text-red-900 dark:text-red-200'
                      : 'border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800/60 text-zinc-800 dark:text-zinc-200'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <p className="flex items-start gap-2">
                    {statusMessage.tone === 'success' && (
                      <Check
                        className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-300"
                        aria-hidden="true"
                      />
                    )}
                    <span>{statusMessage.text}</span>
                  </p>
                  {needsSignInPrompt && !authUid && (
                    <button
                      type="button"
                      onClick={onRequestSignIn}
                      className="min-h-[44px] shrink-0 whitespace-nowrap rounded-lg border border-zinc-300 dark:border-zinc-600 bg-white dark:bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-zinc-900 dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                    >
                      Sign in with Google
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Right column: studio product photography with fallback */}
          <div className="relative min-h-[220px] sm:min-h-[280px] lg:min-h-0 lg:col-span-6 bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
            {!heroImgFailed ? (
              <img
                src={heroPhoto}
                alt="Minimalist arrangement of a silver laptop, matte black smartphone, stainless steel espresso machine, and desktop monitor on a stone countertop"
                width={800}
                height={600}
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                onError={() => setHeroImgFailed(true)}
                className="h-full w-full object-cover object-center lg:absolute lg:inset-0"
              />
            ) : (
              <div className="flex h-full min-h-[240px] w-full flex-col items-center justify-center gap-3 bg-gradient-to-br from-zinc-100 via-zinc-50 to-slate-200 dark:from-zinc-800 dark:via-zinc-900 dark:to-slate-900 p-8 text-center">
                <div className="flex items-center gap-4 text-zinc-500 dark:text-zinc-400">
                  <Refrigerator className="h-8 w-8" aria-hidden="true" />
                  <Smartphone className="h-7 w-7" aria-hidden="true" />
                  <Laptop className="h-8 w-8" aria-hidden="true" />
                  <Tv className="h-8 w-8" aria-hidden="true" />
                </div>
                <p className="font-display text-sm font-semibold text-zinc-700 dark:text-zinc-300">
                  SaveTechCache ZA
                </p>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* PLANNED CATEGORIES (4-COLUMN HAIRLINE STRIP) */}
      <section aria-labelledby="savetechcache-categories-heading" className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-1">
          <h2
            id="savetechcache-categories-heading"
            className="font-display text-xl sm:text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100"
          >
            What you will be able to compare
          </h2>
          <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400">
            In development · Live retailer prices added at launch
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:gap-px overflow-hidden rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-200 dark:bg-zinc-800">
          {PLANNED_SECTIONS.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.number}
                className="flex flex-col justify-between gap-3 bg-white dark:bg-zinc-900 p-5 sm:p-6"
              >
                <div className="space-y-2">
                  <p className="font-mono text-xs font-medium text-zinc-500 dark:text-zinc-400 tabular-nums">
                    {item.number}
                  </p>
                  <h3 className="font-display text-base font-bold text-zinc-900 dark:text-zinc-100">
                    {item.title}
                  </h3>
                  <p className="text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                    {item.summary}
                  </p>
                </div>
                <div className="pt-1 text-zinc-400 dark:text-zinc-500">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* INTERACTIVE CATEGORY VOTES + STORE SUGGESTION */}
      <section
        aria-labelledby="savetechcache-vote-heading"
        className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 sm:p-8"
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
          <div className="lg:col-span-7 space-y-3">
            <div>
              <h2
                id="savetechcache-vote-heading"
                className="font-display text-lg sm:text-xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100"
              >
                Help us choose what to launch first
              </h2>
              <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
                Select the categories you shop for most—saved together with your
                launch alert above.
              </p>
            </div>

            <div
              role="group"
              aria-label="Preferred SaveTechCache ZA categories"
              className="flex flex-wrap gap-2 pt-1"
            >
              {INTEREST_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const selected = categories.includes(opt.key);
                return (
                  <button
                    key={opt.key}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => toggleCategory(opt.key)}
                    className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-3.5 py-2 text-sm font-medium whitespace-nowrap transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-600 ${
                      selected
                        ? 'border-orange-600 dark:border-orange-400 bg-orange-50 dark:bg-orange-950/45 text-orange-800 dark:text-orange-200'
                        : 'border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                    }`}
                  >
                    {selected ? (
                      <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
                    ) : (
                      <Icon className="h-4 w-4 shrink-0 opacity-70" aria-hidden="true" />
                    )}
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-5 space-y-2.5 lg:border-l lg:border-zinc-200 lg:dark:border-zinc-800 lg:pl-8">
            <label
              htmlFor="savetechcache-store"
              className="block text-sm font-semibold text-zinc-900 dark:text-zinc-100"
            >
              Suggest a South African store (optional)
            </label>
            <input
              ref={storeInputRef}
              id="savetechcache-store"
              type="text"
              maxLength={TECH_WAITLIST_STORE_MAX_LEN}
              value={suggestedStore}
              onChange={(e) => setSuggestedStore(e.target.value)}
              placeholder="e.g. Takealot, Makro, Incredible, Game"
              className="min-h-[44px] w-full rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-3.5 py-2 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:border-orange-600 dark:focus:border-orange-400 focus:bg-white dark:focus:bg-zinc-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-600/25"
            />
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              {suggestedStore.length}/{TECH_WAITLIST_STORE_MAX_LEN} characters · Stores
              will only be listed using verified pricing sources.
            </p>
            {(hasUnsavedChanges || (!savedEntry && (categories.length > 0 || suggestedStore.trim().length > 0))) && (
              <button
                type="button"
                disabled={submitting}
                onClick={() => void persistWaitlist()}
                className="mt-1 inline-flex min-h-[44px] items-center justify-center rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 px-4 py-2 text-xs font-semibold text-zinc-900 dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-700 transition-colors cursor-pointer disabled:opacity-50"
              >
                {savedEntry ? 'Save updated preferences' : 'Save with launch alert'}
              </button>
            )}
          </div>
        </div>
      </section>

      {/* QUIET BRIDGE BACK TO GROCERY BUDDY ZA */}
      <section className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-t border-zinc-200 dark:border-zinc-800 pt-6">
        <div className="space-y-0.5 text-sm text-zinc-600 dark:text-zinc-400">
          <p className="font-semibold text-zinc-900 dark:text-zinc-100">
            Shopping for groceries today?
          </p>
          <p>
            Grocery Buddy ZA stays focused on supermarkets and pharmacies
            {existingTechItemCount > 0 ? (
              <>
                {' '}
                — plus{' '}
                <span className="font-mono tabular-nums font-medium text-zinc-800 dark:text-zinc-200">
                  {existingTechItemCount.toLocaleString('en-ZA')}
                </span>{' '}
                appliance &amp; device specials already in the current snapshot.
              </>
            ) : (
              '.'
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={onBrowseSpecials}
          className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2 text-sm font-semibold text-zinc-900 dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
        >
          <span>Browse current specials</span>
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </section>

      {/* OWNER-ONLY WAITLIST SUMMARY */}
      {isAdmin && (
        <section
          aria-label="Owner waitlist management"
          className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/70 p-5 sm:p-6 space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Users
                className="h-4 w-4 text-zinc-600 dark:text-zinc-400"
                aria-hidden="true"
              />
              <div>
                <h2 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                  Waitlist signups (owner only)
                </h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Visible only to {user?.email}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={adminLoading}
                onClick={() => void handleLoadAdminWaitlist()}
                className="min-h-[44px] rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-zinc-900 dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer disabled:opacity-50"
              >
                {adminLoading
                  ? 'Loading...'
                  : adminRows
                    ? 'Refresh list'
                    : 'Load signups'}
              </button>
              {adminRows && adminRows.length > 0 && (
                <button
                  type="button"
                  onClick={handleDownloadCsv}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-zinc-900 dark:bg-zinc-100 px-3.5 py-2 text-xs font-semibold text-white dark:text-zinc-900 hover:bg-zinc-800 dark:hover:bg-zinc-200 transition-colors cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Download CSV</span>
                </button>
              )}
            </div>
          </div>

          {adminError && (
            <p role="alert" className="text-xs text-red-700 dark:text-red-300">
              {adminError}
            </p>
          )}

          {adminRows && (
            <div className="space-y-2">
              <p className="text-xs text-zinc-600 dark:text-zinc-400 font-mono tabular-nums">
                {adminRows.length}{' '}
                {adminRows.length === 1 ? 'signup' : 'signups'} loaded (max 200)
              </p>
              {adminRows.length > 0 && (
                <div className="overflow-x-auto rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-zinc-200 dark:border-zinc-800 text-zinc-500 dark:text-zinc-400">
                      <tr>
                        <th className="px-3 py-2 font-semibold">Email</th>
                        <th className="px-3 py-2 font-semibold">Categories</th>
                        <th className="px-3 py-2 font-semibold">Store idea</th>
                        <th className="px-3 py-2 font-semibold">Updated</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80 text-zinc-800 dark:text-zinc-200">
                      {adminRows.map((row) => (
                        <tr key={row.uid}>
                          <td className="px-3 py-2 font-medium whitespace-nowrap">
                            {row.email}
                          </td>
                          <td className="px-3 py-2">
                            {row.categories.length > 0
                              ? row.categories.join(', ')
                              : '—'}
                          </td>
                          <td className="px-3 py-2">{row.suggestedStore || '—'}</td>
                          <td className="px-3 py-2 font-mono tabular-nums whitespace-nowrap text-zinc-500 dark:text-zinc-400">
                            {new Date(row.updatedAtMs).toLocaleDateString('en-ZA', {
                              day: '2-digit',
                              month: 'short',
                              year: 'numeric',
                            })}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
