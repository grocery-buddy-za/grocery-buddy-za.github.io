import {
  Bug,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  MessageSquarePlus,
  Send,
  X,
} from 'lucide-react';
import {useEffect, useState} from 'react';
import {postApiJson} from '../lib/api';
import {t} from '../lib/i18n';
import type {
  AppView,
  FeedbackCategory,
  FeedbackSubmission,
  LanguageCode,
} from '../types/grocery';
import type {LegalTab} from './LegalModal';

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
}

const GITHUB_ISSUES_URL =
  'https://github.com/grocery-buddy-za/grocery-buddy-za.github.io/issues/new';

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
  order: 'My Order',
  signin: 'Sign-In Flyer',
};

const LOCAL_HISTORY_KEY = 'gb_za_feedback_history';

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

function buildGithubIssueUrl(entry: FeedbackSubmission): string {
  const title = `[${entry.category}] ${entry.summary}`;
  const bodyLines = [
    `**Section:** ${VIEW_LABELS[entry.page] || entry.page}`,
    `**Category:** ${entry.category}`,
    entry.contact ? `**Contact:** ${entry.contact}` : '',
    '',
    entry.details || entry.summary,
  ].filter(Boolean);
  return `${GITHUB_ISSUES_URL}?title=${encodeURIComponent(title)}&body=${encodeURIComponent(
    bodyLines.join('\n')
  )}`;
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
}: FeedbackSectionProps) {
  const [category, setCategory] = useState<FeedbackCategory>('bug');
  const [page, setPage] = useState<AppView>(currentView);
  const [summary, setSummary] = useState('');
  const [details, setDetails] = useState('');
  const [contact, setContact] = useState(userEmail || '');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!summary.trim() && !details.trim()) {
      setError('Please describe the bug or missing item before sending.');
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const data = await postApiJson<{ok: boolean; entry: FeedbackSubmission}>(
        '/api/feedback',
        {
          category,
          page,
          summary: summary.trim(),
          details: details.trim(),
          contact: contact.trim(),
        }
      );

      persistLocalEntry(data.entry);
      setSummary('');
      setDetails('');
      onNotify('Feedback sent — thank you!');
    } catch {
      // Works seamlessly on GitHub Pages / offline: saves locally and provides 1-click GitHub Issue submission
      const localEntry: FeedbackSubmission = {
        id: `fb-${Date.now().toString(36)}`,
        category,
        page,
        summary: summary.trim() || details.trim().slice(0, 80),
        details: details.trim(),
        contact: contact.trim() || undefined,
        deliveredVia: 'github',
        createdAt: Date.now(),
      };
      persistLocalEntry(localEntry);
      setSummary('');
      setDetails('');
      onNotify('Feedback saved — click "Open on GitHub" to post directly.');
    } finally {
      setSubmitting(false);
    }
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
            <div className="mb-4 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between rounded-xl bg-emerald-50 dark:bg-emerald-950/35 p-3.5 text-xs text-emerald-900 dark:text-emerald-200">
              <div className="flex items-start gap-2.5">
                <CheckCircle2
                  className="h-4 w-4 mt-0.5 shrink-0"
                  aria-hidden="true"
                />
                <div>
                  <p className="font-semibold">
                    {lastSubmitted.deliveredVia === 'github'
                      ? `Feedback saved locally (${lastSubmitted.id}) — send via GitHub below`
                      : `Feedback received (${lastSubmitted.id})`}
                  </p>
                  <p className="mt-0.5">
                    Logged for {VIEW_LABELS[lastSubmitted.page]}: &ldquo;
                    {lastSubmitted.summary}&rdquo;
                  </p>
                </div>
              </div>
              <a
                href={buildGithubIssueUrl(lastSubmitted)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg bg-emerald-700 px-3 text-xs font-semibold text-white hover:bg-emerald-800 whitespace-nowrap shrink-0"
              >
                <span>Open on GitHub</span>
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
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
                    className={`min-h-[38px] rounded-xl px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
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
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                placeholder="Share steps to reproduce, the exact product name, or what you expected to see..."
                className="mt-1 w-full rounded-xl bg-zinc-100/90 dark:bg-zinc-950 p-3 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:ring-2 focus:ring-orange-600/40 focus:outline-none"
              />
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div className="flex-1 sm:max-w-xs">
                <label
                  htmlFor="feedback-contact"
                  className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300"
                >
                  Gmail (optional, for follow-up)
                </label>
                <input
                  id="feedback-contact"
                  type="email"
                  value={contact}
                  onChange={(e) => setContact(e.target.value)}
                  placeholder="you@gmail.com"
                  className="mt-1 min-h-[42px] w-full rounded-xl bg-zinc-100/90 dark:bg-zinc-950 px-3 text-sm text-zinc-900 dark:text-zinc-100 focus:ring-2 focus:ring-orange-600/40 focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-orange-700 px-5 text-xs font-semibold text-white hover:bg-orange-800 disabled:opacity-50 transition-colors whitespace-nowrap"
              >
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{submitting ? 'Sending...' : 'Send feedback'}</span>
              </button>
            </div>

            {onOpenLegal && (
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Reports are used only to fix bugs and update specials. View our{' '}
                <button
                  type="button"
                  onClick={() => onOpenLegal('privacy')}
                  className="font-medium text-zinc-700 dark:text-zinc-300 underline underline-offset-2 hover:text-orange-700 dark:hover:text-orange-300"
                >
                  Privacy Policy
                </button>{' '}
                and{' '}
                <button
                  type="button"
                  onClick={() => onOpenLegal('terms')}
                  className="font-medium text-zinc-700 dark:text-zinc-300 underline underline-offset-2 hover:text-orange-700 dark:hover:text-orange-300"
                >
                  Terms of Service
                </button>
                .
              </p>
            )}

            {error && (
              <p className="text-xs font-medium text-red-700 dark:text-red-400">
                {error}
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
                    <a
                      href={buildGithubIssueUrl(item)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-mono text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
                    >
                      {item.id} ↗
                    </a>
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
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200/80 dark:hover:bg-zinc-700 transition-colors"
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
