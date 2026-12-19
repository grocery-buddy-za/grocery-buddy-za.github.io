import {
  Bug,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Mail,
  MessageSquarePlus,
  Send,
  X,
} from 'lucide-react';
import {useEffect, useState} from 'react';
import {postApiJson} from '../lib/api';
import {auth, saveFeedbackToCloud} from '../lib/firebase';
import {t} from '../lib/i18n';
import {
  buildFeedbackMailtoUrl,
  checkClientFeedbackRateLimit,
  collectSafeDeviceInfo,
  FEEDBACK_SUPPORT_EMAIL,
  formatFeedbackEmailBody,
  isValidOptionalEmail,
} from '../lib/security';
import type {
  AppView,
  FeedbackCategory,
  FeedbackSubmission,
  LanguageCode,
} from '../types/grocery';
import type {LegalTab} from './LegalModal';

declare const __APP_VERSION__: string | undefined;

export interface FeedbackPrefill {
  key: number;
  category?: FeedbackCategory;
  page?: AppView;
  summary?: string;
  details?: string;
}

interface FeedbackSectionProps {
  currentView: AppView;
  language: LanguageCode;
  userEmail?: string;
  isExpanded: boolean;
  onToggleExpand: (open: boolean) => void;
  onOpenLegal?: (tab: LegalTab) => void;
  onNotify: (msg: string) => void;
  asModal?: boolean;
  onCloseModal?: () => void;
  prefill?: FeedbackPrefill | null;
}

const CATEGORY_OPTIONS: Array<{
  key: FeedbackCategory;
  label: string;
  placeholder: string;
}> = [
  {
    key: 'bug',
    label: 'Bug / Broken feature',
    placeholder: 'e.g. Budget total did not update after removing an item',
  },
  {
    key: 'missing_item',
    label: 'Missing item / special',
    placeholder: 'e.g. Missing SPAR milk or Shoprite bread special',
  },
  {
    key: 'tile_issue',
    label: 'Missing or wrong tile',
    placeholder: 'e.g. "Sasko Oats 1kg" showed a category fallback instead of oats',
  },
  {
    key: 'meal_plan',
    label: 'AI Meal Plan',
    placeholder: 'e.g. Suggested a dish using an ingredient not in my pantry',
  },
  {
    key: 'suggestion',
    label: 'Feature idea',
    placeholder: 'e.g. Add Checkers Sixty60 delivery fee estimate',
  },
];

const VIEW_LABELS: Record<AppView, string> = {
  buddy: 'List Buddy',
  pantry: 'Pantry & AI',
  specials: 'Specials',
  stokvel: 'Stokvel Mode',
  order: 'My Order',
  tech: 'SaveTechCache ZA',
  signin: 'Sign-In Flyer',
};

const LOCAL_HISTORY_KEY = 'gb_za_feedback_history';
const RATE_LIMIT_KEY = 'gb_za_feedback_rate_v1';

function readLocalHistory(): FeedbackSubmission[] {
  try {
    const raw = localStorage.getItem(LOCAL_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function readRateLimitTimestamps(): number[] {
  try {
    const raw = localStorage.getItem(RATE_LIMIT_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveRateLimitTimestamps(timestamps: number[]) {
  try {
    localStorage.setItem(RATE_LIMIT_KEY, JSON.stringify(timestamps));
  } catch {
    // ignore storage errors
  }
}

function getAppVersion(): string {
  try {
    if (typeof __APP_VERSION__ === 'string' && __APP_VERSION__.trim()) {
      return __APP_VERSION__.trim();
    }
  } catch {
    // fallback below
  }
  return '1.0.0';
}

function launchMailtoHref(mailtoUrl: string): boolean {
  try {
    const anchor = document.createElement('a');
    anchor.href = mailtoUrl;
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    return true;
  } catch {
    return false;
  }
}

export function FeedbackSection({
  currentView,
  language,
  userEmail,
  isExpanded,
  onToggleExpand,
  onOpenLegal,
  onNotify,
  asModal = false,
  onCloseModal,
  prefill,
}: FeedbackSectionProps) {
  const [category, setCategory] = useState<FeedbackCategory>('bug');
  const [page, setPage] = useState<AppView>(currentView);
  const [summary, setSummary] = useState('');
  const [details, setDetails] = useState('');
  const [contact, setContact] = useState(userEmail || '');
  const [website, setWebsite] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [guidance, setGuidance] = useState<string | null>(null);
  const [copiedFeedback, setCopiedFeedback] = useState(false);
  const [preparedMailtoUrl, setPreparedMailtoUrl] = useState<string | null>(null);
  const [preparedBodyText, setPreparedBodyText] = useState<string | null>(null);
  const [manualCopyVisible, setManualCopyVisible] = useState(false);
  const [lastSubmitted, setLastSubmitted] = useState<FeedbackSubmission | null>(
    null
  );
  const [history, setHistory] = useState<FeedbackSubmission[]>(() =>
    readLocalHistory()
  );

  useEffect(() => {
    setPage(currentView);
  }, [currentView]);

  useEffect(() => {
    if (!prefill) return;
    if (prefill.category) setCategory(prefill.category);
    if (prefill.page) setPage(prefill.page);
    if (typeof prefill.summary === 'string') setSummary(prefill.summary);
    if (typeof prefill.details === 'string') setDetails(prefill.details);
    setGuidance(null);
    setLastSubmitted(null);
    setPreparedMailtoUrl(null);
    setPreparedBodyText(null);
    setManualCopyVisible(false);
  }, [prefill]);

  useEffect(() => {
    if (userEmail && !contact) {
      setContact(userEmail);
    }
  }, [userEmail, contact]);

  const activeCategoryMeta =
    CATEGORY_OPTIONS.find((c) => c.key === category) || CATEGORY_OPTIONS[0];

  const persistLocalEntry = (entry: FeedbackSubmission) => {
    setLastSubmitted(entry);
    const nextHistory = [entry, ...history].slice(0, 10);
    setHistory(nextHistory);
    try {
      localStorage.setItem(LOCAL_HISTORY_KEY, JSON.stringify(nextHistory));
    } catch {
      // ignore storage errors
    }
  };

  const buildDraftArtifacts = () => {
    const cleanSummary = summary.trim();
    const cleanDetails = details.trim();
    const cleanContact = contact.trim();
    const payloadInput = {
      categoryLabel: activeCategoryMeta.label,
      sectionLabel: VIEW_LABELS[page] || page,
      summary: cleanSummary,
      details: cleanDetails,
      contact: cleanContact || undefined,
      appVersion: getAppVersion(),
      deviceInfo: collectSafeDeviceInfo(),
    };
    return {
      bodyText: formatFeedbackEmailBody(payloadInput),
      mailtoUrl: buildFeedbackMailtoUrl(payloadInput),
      cleanSummary,
      cleanDetails,
      cleanContact,
    };
  };

  const copyFeedbackText = async (overrideText?: string) => {
    const cleanSummary = summary.trim();
    const cleanDetails = details.trim();

    if (!overrideText && !cleanSummary && !cleanDetails) {
      setGuidance(
        'Pop in a short summary or a few details first so there is feedback ready to copy.'
      );
      return;
    }

    const textToCopy =
      overrideText || preparedBodyText || buildDraftArtifacts().bodyText;
    setPreparedBodyText(textToCopy);
    if (!preparedMailtoUrl && !overrideText) {
      setPreparedMailtoUrl(buildDraftArtifacts().mailtoUrl);
    }

    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(textToCopy);
        setCopiedFeedback(true);
        setManualCopyVisible(false);
        setGuidance(null);
        onNotify(
          `Feedback copied — paste it into any email to ${FEEDBACK_SUPPORT_EMAIL}.`
        );
        window.setTimeout(() => setCopiedFeedback(false), 3000);
        return;
      }
    } catch {
      // Clipboard blocked or unavailable; fall back smoothly below
    }

    setManualCopyVisible(true);
    setGuidance(
      `Tap and copy your feedback message below, then email it to ${FEEDBACK_SUPPORT_EMAIL}.`
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanSummary = summary.trim();
    const cleanDetails = details.trim();
    const cleanContact = contact.trim();

    if (!cleanSummary && !cleanDetails) {
      setGuidance(
        'Pop in a quick summary or a few details first so we know how to help.'
      );
      return;
    }

    if (cleanContact && !isValidOptionalEmail(cleanContact)) {
      setGuidance(
        'That email looks a little off — please fix it or leave the email box blank.'
      );
      return;
    }

    // Spam protection: silent friendly acceptance if honeypot was filled by a bot
    if (website.trim().length > 0) {
      setGuidance(null);
      setSummary('');
      setDetails('');
      onNotify('Thanks! Feedback prepared.');
      return;
    }

    const {bodyText, mailtoUrl} = buildDraftArtifacts();
    setPreparedBodyText(bodyText);
    setPreparedMailtoUrl(mailtoUrl);

    const rateCheck = checkClientFeedbackRateLimit(
      readRateLimitTimestamps(),
      Date.now()
    );
    if (!rateCheck.allowed) {
      setGuidance(
        `Thanks for sharing so much feedback! You can wait ${rateCheck.waitSeconds}s or tap "Copy feedback" below to email ${FEEDBACK_SUPPORT_EMAIL} directly.`
      );
      return;
    }
    saveRateLimitTimestamps(rateCheck.pruned);

    setSubmitting(true);
    setGuidance(null);
    setManualCopyVisible(false);

    // Open user's email client with pre-filled mailto: link
    const openedMailApp = launchMailtoHref(mailtoUrl);

    const savedEntry: FeedbackSubmission = {
      id: `fb-${Date.now().toString(36)}`,
      category,
      page,
      summary: cleanSummary || cleanDetails.slice(0, 80),
      details: cleanDetails,
      contact: cleanContact || undefined,
      createdAt: Date.now(),
      deliveredVia: 'mailto',
    };

    // Optional best-effort server & cloud logging (never surfaces an error or blocks user)
    try {
      const data = await postApiJson<{ok: boolean; entry: FeedbackSubmission}>(
        '/api/feedback',
        {
          category,
          page,
          summary: cleanSummary,
          details: cleanDetails,
          contact: cleanContact,
          website,
        }
      );
      if (data?.entry) {
        savedEntry.id = data.entry.id;
      }
    } catch {
      // Friendly degradation: email draft & copy fallback still succeed offline or if backend is unavailable
    }

    const signedInUid = auth?.currentUser?.uid;
    if (signedInUid) {
      try {
        await saveFeedbackToCloud(signedInUid, {
          id: savedEntry.id,
          category,
          page,
          summary: savedEntry.summary,
          details: cleanDetails,
          contact: cleanContact || undefined,
        });
      } catch {
        // Non-fatal
      }
    }

    persistLocalEntry(savedEntry);
    setSummary('');
    setDetails('');
    onNotify(
      openedMailApp
        ? 'Email app opened — tap "Copy feedback" below if it did not launch.'
        : 'Feedback ready! Use "Open email app" or "Copy feedback" below.'
    );
    setSubmitting(false);
  };

  useEffect(() => {
    if (!asModal || !isExpanded) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCloseModal?.();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [asModal, isExpanded, onCloseModal]);

  if (asModal && !isExpanded) {
    return null;
  }

  const formContent = (
    <div className={asModal ? 'space-y-4' : 'mt-5 pt-2'}>
      {lastSubmitted && (
        <div className="mb-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/35 p-3.5 text-xs text-emerald-950 dark:text-emerald-100 space-y-2.5">
          <div className="flex items-start gap-2.5">
            <CheckCircle2
              className="h-4 w-4 mt-0.5 shrink-0 text-emerald-700 dark:text-emerald-300"
              aria-hidden="true"
            />
            <div className="min-w-0 flex-1">
              <p className="font-semibold">
                Your feedback is ready ({lastSubmitted.id})
              </p>
              <p className="mt-0.5 text-emerald-900/90 dark:text-emerald-200/90">
                Your email app should open for{' '}
                <span className="font-semibold">{FEEDBACK_SUPPORT_EMAIL}</span>.
                If it didn&rsquo;t open automatically, use either button below:
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {preparedMailtoUrl && (
              <a
                href={preparedMailtoUrl}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-emerald-700 px-4 text-xs font-semibold text-white hover:bg-emerald-800 transition-colors whitespace-nowrap"
              >
                <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Open email app</span>
              </a>
            )}
            {preparedBodyText && (
              <button
                type="button"
                onClick={() => void copyFeedbackText(preparedBodyText)}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-white dark:bg-zinc-900 px-4 text-xs font-semibold text-zinc-900 dark:text-zinc-100 border border-emerald-200 dark:border-emerald-800 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors whitespace-nowrap"
              >
                {copiedFeedback ? (
                  <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                ) : (
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>{copiedFeedback ? 'Copied feedback' : 'Copy feedback'}</span>
              </button>
            )}
          </div>
        </div>
      )}

      {manualCopyVisible && preparedBodyText && (
        <div className="rounded-xl bg-zinc-100 dark:bg-zinc-950 p-3 space-y-2 border border-zinc-200 dark:border-zinc-800">
          <p className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
            Feedback text (to {FEEDBACK_SUPPORT_EMAIL})
          </p>
          <textarea
            readOnly
            rows={4}
            value={preparedBodyText}
            onFocus={(e) => e.currentTarget.select()}
            aria-label="Copyable feedback message"
            className="w-full rounded-lg bg-white dark:bg-zinc-900 p-2.5 text-xs text-zinc-800 dark:text-zinc-200 border border-zinc-200 dark:border-zinc-800"
          />
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <span className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
            What kind of feedback is this?
          </span>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {CATEGORY_OPTIONS.map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setCategory(opt.key)}
                className={`min-h-[48px] rounded-xl px-3.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  category === opt.key
                    ? 'bg-orange-700 text-white'
                    : 'bg-zinc-100 dark:bg-zinc-800/80 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200/70 dark:hover:bg-zinc-800'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <label
              htmlFor="feedback-summary"
              className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300"
            >
              Short summary
            </label>
            <input
              id="feedback-summary"
              type="text"
              maxLength={140}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder={activeCategoryMeta.placeholder}
              className="mt-1 min-h-[44px] w-full rounded-xl bg-zinc-100/90 dark:bg-zinc-950 px-3.5 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:ring-2 focus:ring-orange-600/40 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="feedback-page"
              className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300"
            >
              Section
            </label>
            <select
              id="feedback-page"
              value={page}
              onChange={(e) => setPage(e.target.value as AppView)}
              className="mt-1 min-h-[44px] w-full rounded-xl bg-zinc-100/90 dark:bg-zinc-950 px-3 text-sm text-zinc-900 dark:text-zinc-100 focus:ring-2 focus:ring-orange-600/40 focus:outline-none"
            >
              {(Object.keys(VIEW_LABELS) as AppView[]).map((k) => (
                <option key={k} value={k}>
                  {VIEW_LABELS[k]}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label
            htmlFor="feedback-details"
            className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300"
          >
            Details (what happened, or what item/store is missing)
          </label>
          <textarea
            id="feedback-details"
            rows={3}
            maxLength={2000}
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            placeholder="Share steps to reproduce, the exact product name, or what you expected to see..."
            className="mt-1 w-full rounded-xl bg-zinc-100/90 dark:bg-zinc-950 p-3 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:ring-2 focus:ring-orange-600/40 focus:outline-none"
          />
        </div>

        <div className="sr-only" aria-hidden="true">
          <label htmlFor="feedback-website">Leave this blank</label>
          <input
            id="feedback-website"
            name="website"
            type="text"
            tabIndex={-1}
            autoComplete="off"
            value={website}
            onChange={(e) => setWebsite(e.target.value)}
          />
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex-1 sm:max-w-xs">
            <label
              htmlFor="feedback-contact"
              className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300"
            >
              Email (optional, for follow-up)
            </label>
            <input
              id="feedback-contact"
              type="email"
              maxLength={140}
              value={contact}
              onChange={(e) => setContact(e.target.value)}
              placeholder="you@example.com"
              className="mt-1 min-h-[48px] w-full rounded-xl bg-zinc-100/90 dark:bg-zinc-950 px-3 text-sm text-zinc-900 dark:text-zinc-100 focus:ring-2 focus:ring-orange-600/40 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void copyFeedbackText()}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 px-4 text-xs font-semibold text-zinc-800 dark:text-zinc-100 hover:bg-zinc-200/80 dark:hover:bg-zinc-700 transition-colors whitespace-nowrap"
            >
              {copiedFeedback ? (
                <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
              ) : (
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{copiedFeedback ? 'Copied' : 'Copy feedback'}</span>
            </button>

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-orange-700 px-5 text-xs font-semibold text-white hover:bg-orange-800 disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{submitting ? 'Opening email...' : 'Send feedback'}</span>
            </button>
          </div>
        </div>

        <p className="text-xs text-zinc-500 dark:text-zinc-400">
          Opens your email app addressed to{' '}
          <span className="font-medium text-zinc-700 dark:text-zinc-300">
            {FEEDBACK_SUPPORT_EMAIL}
          </span>{' '}
          with your app version &amp; device info, or tap Copy feedback.
        </p>

        {onOpenLegal && (
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Reports are used only to fix bugs and update specials. View our{' '}
            <button
              type="button"
              onClick={() => onOpenLegal('privacy')}
              className="inline-flex min-h-[44px] items-center px-1 font-medium text-zinc-700 dark:text-zinc-300 underline underline-offset-2 hover:text-orange-700 dark:hover:text-orange-300"
            >
              Privacy Policy
            </button>{' '}
            and{' '}
            <button
              type="button"
              onClick={() => onOpenLegal('terms')}
              className="inline-flex min-h-[44px] items-center px-1 font-medium text-zinc-700 dark:text-zinc-300 underline underline-offset-2 hover:text-orange-700 dark:hover:text-orange-300"
            >
              Terms of Service
            </button>
            .
          </p>
        )}

        {guidance && (
          <p className="rounded-xl bg-amber-50 dark:bg-amber-950/35 px-3 py-2 text-xs font-medium text-amber-900 dark:text-amber-200">
            {guidance}
          </p>
        )}
      </form>

      {history.length > 0 && (
        <div className="mt-6 pt-2">
          <h3 className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">
            Your recent reports ({history.length})
          </h3>
          <div className="mt-2 space-y-1.5">
            {history.slice(0, 4).map((item) => (
              <div
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-zinc-50 dark:bg-zinc-950/60 px-3 py-2 text-xs"
              >
                <div className="min-w-0 flex-1">
                  <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                    {item.summary}
                  </span>
                  <span className="ml-2 text-zinc-500 dark:text-zinc-400">
                    {VIEW_LABELS[item.page] || item.page} ·{' '}
                    {new Date(item.createdAt).toLocaleDateString('en-ZA', {
                      day: 'numeric',
                      month: 'short',
                    })}
                  </span>
                </div>
                <span className="font-mono text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                  {item.id}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );

  if (asModal) {
    return (
      <div
        className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-xs p-0 sm:p-4"
        onClick={onCloseModal}
        role="presentation"
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="feedback-heading"
          onClick={(e) => e.stopPropagation()}
          className="w-full sm:max-w-xl max-h-[90vh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-white dark:bg-zinc-900 shadow-2xl overflow-hidden"
        >
          <div className="sm:hidden pt-2.5 pb-1 flex justify-center shrink-0">
            <span
              aria-hidden="true"
              className="h-1.5 w-10 rounded-full bg-zinc-300 dark:bg-zinc-700"
            />
          </div>
          <div className="flex items-center justify-between gap-3 px-5 pt-3 sm:pt-5 pb-3 shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-orange-50 dark:bg-orange-950/40 text-orange-700 dark:text-orange-300">
                <Bug className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h2
                  id="feedback-heading"
                  className="text-base sm:text-lg font-bold text-zinc-900 dark:text-zinc-100 truncate"
                >
                  {t(language, 'feedback_title')}
                </h2>
                <p className="text-xs text-zinc-600 dark:text-zinc-400 truncate">
                  {t(language, 'feedback_sub')}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onCloseModal}
              aria-label="Close report bug dialog"
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200/80 dark:hover:bg-zinc-700 transition-colors"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto px-5 pb-6 pt-1">
            {formContent}
          </div>
        </div>
      </div>
    );
  }

  return (
    <section
      id="feedback-section"
      aria-labelledby="feedback-heading"
      className="mt-8 rounded-2xl bg-white dark:bg-zinc-900 p-5 sm:p-6 shadow-[0_2px_10px_rgba(15,23,42,0.05)] dark:shadow-none"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-orange-50 dark:bg-orange-950/40 text-orange-700 dark:text-orange-300">
            <Bug className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2
              id="feedback-heading"
              className="text-base font-bold text-zinc-900 dark:text-zinc-100"
            >
              {t(language, 'feedback_title')}
            </h2>
            <p className="mt-0.5 text-xs text-zinc-600 dark:text-zinc-400">
              {t(language, 'feedback_sub')}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onToggleExpand(!isExpanded)}
          aria-expanded={isExpanded}
          className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 px-4 text-xs font-semibold text-zinc-800 dark:text-zinc-100 hover:bg-zinc-200/80 dark:hover:bg-zinc-700 transition-colors whitespace-nowrap shrink-0"
        >
          <MessageSquarePlus
            className="h-4 w-4 text-orange-700 dark:text-orange-300"
            aria-hidden="true"
          />
          <span>
            {isExpanded
              ? t(language, 'hide_feedback')
              : t(language, 'report_btn')}
          </span>
          {isExpanded ? (
            <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
          )}
        </button>
      </div>

      {isExpanded && formContent}
    </section>
  );
}
