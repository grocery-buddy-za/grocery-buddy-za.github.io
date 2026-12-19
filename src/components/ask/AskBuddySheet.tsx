import {
  ArrowRight,
  ExternalLink,
  Loader2,
  MessageSquare,
  Plus,
  Search,
  Send,
  ThumbsDown,
  ThumbsUp,
  X,
} from 'lucide-react';
import {useCallback, useEffect, useRef, useState} from 'react';
import {postAiJson, postApiJson} from '../../lib/api';
import {formatShortDate, formatZar} from '../../lib/format';
import {useDataSaverImages} from '../../lib/productImages';
import type {CategoryKey, LanguageCode, ShopKey} from '../../types/grocery';
import {ItemTile} from '../ItemTile';

const CONSENT_STORAGE_KEY = 'gb_ask_buddy_consent_v1';

const STARTERS = [
  'Cheapest braai pack for 6',
  'R800 for the week, family of 4',
  'Which shop has the cheapest 2l milk?',
];

export interface AskBuddyCard {
  id: string;
  name: string;
  category: CategoryKey;
  store: ShopKey;
  storeLabel: string;
  price: number;
  cardPrice: number;
  wasPrice?: number;
  unitPrice?: string;
  validUntil?: string;
  image?: string;
  imageWeb?: string;
  imageUrl?: string;
  fallbackImage?: string | null;
  sparNotice?: string;
}

interface AskBuddyApiReply {
  text: string;
  cards: AskBuddyCard[];
  followUps: string[];
  catalogueDate: string;
  guardFallback?: boolean;
  cached?: boolean;
  offTopic?: boolean;
  remainingToday?: number;
}

interface ChatTurn {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  cards?: AskBuddyCard[];
  followUps?: string[];
  error?: boolean;
  rated?: 'up' | 'down';
}

interface AskBuddySheetProps {
  open: boolean;
  language: LanguageCode;
  budget?: number;
  catalogueDate?: string;
  onClose: () => void;
  onAddToList: (query: string) => void;
  onOpenProduct: (productId: string) => void;
  onOpenSpecials: (query?: string) => void;
  onNotify: (msg: string) => void;
}

function readConsent(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(CONSENT_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function writeConsent(): void {
  try {
    window.localStorage.setItem(CONSENT_STORAGE_KEY, '1');
  } catch {
    // ignore quota errors
  }
}

export function AskBuddySheet({
  open,
  language,
  budget,
  catalogueDate,
  onClose,
  onAddToList,
  onOpenProduct,
  onOpenSpecials,
  onNotify,
}: AskBuddySheetProps) {
  const dataSaverImages = useDataSaverImages();
  const [hasConsent, setHasConsent] = useState<boolean>(() => readConsent());
  const [input, setInput] = useState('');
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [loading, setLoading] = useState(false);
  const [lastCatalogueDate, setLastCatalogueDate] = useState(catalogueDate || '');
  const [unavailableMsg, setUnavailableMsg] = useState<string | null>(null);
  const [pendingQuery, setPendingQuery] = useState<string | null>(null);
  const listEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (catalogueDate && !lastCatalogueDate) {
      setLastCatalogueDate(catalogueDate);
    }
  }, [catalogueDate, lastCatalogueDate]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (open) {
      listEndRef.current?.scrollIntoView({behavior: 'smooth'});
    }
  }, [open, turns, loading]);

  const sendQuestion = useCallback(
    async (rawText: string) => {
      const message = rawText.trim().slice(0, 300);
      if (!message || loading) return;

      if (!hasConsent) {
        setPendingQuery(message);
        return;
      }

      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        setUnavailableMsg(
          'You are offline right now. Ask Buddy needs a connection, or browse cached Deals.'
        );
        return;
      }

      setUnavailableMsg(null);
      setInput('');
      const userTurn: ChatTurn = {
        id: `u_${Date.now().toString(36)}`,
        role: 'user',
        text: message,
      };
      const nextHistory = turns
        .filter((t) => !t.error)
        .slice(-4)
        .map((t) => ({role: t.role, text: t.text}));

      setTurns((prev) => [...prev, userTurn]);
      setLoading(true);

      try {
        const reply = await postAiJson<AskBuddyApiReply>('/api/ask-buddy', {
          message,
          history: nextHistory,
          language,
          ...(budget && budget > 0 ? {budget} : {}),
        });
        if (reply.catalogueDate) setLastCatalogueDate(reply.catalogueDate);
        setTurns((prev) => [
          ...prev,
          {
            id: `a_${Date.now().toString(36)}`,
            role: 'assistant',
            text: reply.text,
            cards: Array.isArray(reply.cards) ? reply.cards : [],
            followUps: Array.isArray(reply.followUps) ? reply.followUps : [],
          },
        ]);
      } catch (err) {
        const msg =
          err instanceof Error && err.message
            ? err.message
            : 'Ask Buddy is unavailable right now. Try searching Deals instead.';
        setUnavailableMsg(msg);
        setTurns((prev) => [
          ...prev,
          {
            id: `e_${Date.now().toString(36)}`,
            role: 'assistant',
            text: msg,
            error: true,
          },
        ]);
      } finally {
        setLoading(false);
      }
    },
    [budget, hasConsent, language, loading, turns]
  );

  const acceptConsent = useCallback(() => {
    writeConsent();
    setHasConsent(true);
    if (pendingQuery) {
      const q = pendingQuery;
      setPendingQuery(null);
      window.setTimeout(() => {
        void sendQuestion(q);
      }, 0);
    } else {
      inputRef.current?.focus();
    }
  }, [pendingQuery, sendQuestion]);

  const sendRating = useCallback(
    async (turn: ChatTurn, rating: 'up' | 'down') => {
      if (turn.rated) return;
      setTurns((prev) =>
        prev.map((t) => (t.id === turn.id ? {...t, rated: rating} : t))
      );
      try {
        await postApiJson('/api/feedback', {
          category: 'suggestion',
          page: 'buddy',
          summary: `Ask Buddy rating: ${rating === 'up' ? 'helpful' : 'needs work'}`,
          details: `Answer length: ${turn.text.length} chars; cards: ${turn.cards?.length ?? 0}`,
        });
        onNotify(
          rating === 'up'
            ? 'Thanks for the feedback!'
            : 'Feedback noted — thanks for helping us improve.'
        );
      } catch {
        onNotify('Could not send feedback right now.');
      }
    },
    [onNotify]
  );

  if (!open) return null;

  const formattedDate = lastCatalogueDate
    ? formatShortDate(lastCatalogueDate) || lastCatalogueDate
    : 'today';

  return (
    <div
      className="fixed inset-0 z-[65] flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Ask Buddy"
      data-testid="ask-buddy-sheet"
    >
      <div
        className="w-full sm:max-w-lg h-[86dvh] sm:h-[640px] max-h-[92dvh] flex flex-col rounded-t-2xl sm:rounded-2xl bg-[var(--gb-surface)] border border-[var(--gb-border)] shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="shrink-0 flex items-center justify-between px-4 py-3 border-b border-[var(--gb-border)] bg-[var(--gb-surface)]">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--gb-brand)] text-[var(--gb-on-brand)]">
              <MessageSquare className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-[var(--gb-text)] leading-tight truncate">
                Ask Buddy
              </h2>
              <p className="text-xs text-[var(--gb-text-muted)] truncate">
                Prices &amp; deals from our SA catalogue
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Ask Buddy"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[var(--gb-text-muted)] hover:bg-[var(--gb-surface-alt)] hover:text-[var(--gb-text)] transition-colors"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3 bg-[var(--gb-canvas)]">
          {!hasConsent && (
            <div
              className="rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface)] p-3.5 space-y-2.5"
              data-testid="ask-buddy-consent"
            >
              <p className="text-xs text-[var(--gb-text)] leading-relaxed">
                Before your first question: your question is processed by Google Gemini against our
                catalogue to answer and is not stored. Your email and account details are never sent.
              </p>
              <button
                type="button"
                onClick={acceptConsent}
                className="min-h-[44px] w-full rounded-xl bg-[var(--gb-brand)] px-4 py-2 text-sm font-semibold text-[var(--gb-on-brand)] hover:opacity-95 transition-opacity"
                data-testid="ask-buddy-consent-btn"
              >
                Continue to Ask Buddy
              </button>
            </div>
          )}

          {turns.length === 0 && (
            <div className="space-y-3 pt-1">
              <p className="text-sm text-[var(--gb-text-muted)]">
                Ask about current supermarket prices, cheapest baskets, or how to use Grocery Buddy.
              </p>
              <div className="flex flex-col gap-2">
                {STARTERS.map((starter) => (
                  <button
                    key={starter}
                    type="button"
                    onClick={() => void sendQuestion(starter)}
                    className="min-h-[44px] flex items-center justify-between gap-2 rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface)] px-3.5 py-2.5 text-left text-sm font-medium text-[var(--gb-text)] hover:border-[var(--gb-brand)] transition-colors"
                    data-testid="ask-buddy-starter"
                  >
                    <span>{starter}</span>
                    <ArrowRight className="h-4 w-4 shrink-0 text-[var(--gb-text-muted)]" aria-hidden="true" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {turns.map((turn) => (
            <div
              key={turn.id}
              className={`space-y-2 ${turn.role === 'user' ? 'flex justify-end' : ''}`}
            >
              <div
                className={
                  turn.role === 'user'
                    ? 'max-w-[85%] rounded-2xl rounded-tr-sm bg-[var(--gb-brand)] px-3.5 py-2.5 text-sm text-[var(--gb-on-brand)]'
                    : 'rounded-2xl rounded-tl-sm border border-[var(--gb-border)] bg-[var(--gb-surface)] px-3.5 py-2.5 text-sm text-[var(--gb-text)] space-y-2.5'
                }
              >
                <p className="whitespace-pre-line leading-relaxed">{turn.text}</p>

                {turn.error && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenSpecials();
                    }}
                    className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface-alt)] px-3 py-2 text-xs font-semibold text-[var(--gb-text)]"
                  >
                    <Search className="h-4 w-4" aria-hidden="true" />
                    Search Deals instead
                  </button>
                )}

                {turn.cards && turn.cards.length > 0 && (
                  <div className="space-y-2 pt-1">
                    {turn.cards.map((card) => (
                      <div
                        key={card.id}
                        className="rounded-xl border border-[var(--gb-border)] bg-[var(--gb-canvas)] p-2.5 flex flex-col gap-2"
                      >
                        <div className="flex items-start gap-2.5">
                          {!dataSaverImages && (
                            <ItemTile
                              id={card.id}
                              name={card.name}
                              category={card.category}
                              store={card.store}
                              image={card.image}
                              imageWeb={card.imageWeb}
                              imageUrl={card.imageUrl}
                              fallbackImage={card.fallbackImage}
                              size="sm"
                            />
                          )}
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-semibold text-[var(--gb-text)] leading-snug line-clamp-2">
                              {card.name}
                            </p>
                            <p className="text-xs text-[var(--gb-text-muted)] mt-0.5">
                              {card.storeLabel}
                              {card.unitPrice ? ` · ${card.unitPrice}` : ''}
                            </p>
                            <div className="flex items-baseline gap-2 mt-1">
                              <span className="text-sm font-bold text-[var(--gb-brand)]">
                                {formatZar(card.cardPrice)}
                              </span>
                              {card.wasPrice && card.wasPrice > card.cardPrice && (
                                <span className="text-xs text-[var(--gb-text-muted)] line-through">
                                  {formatZar(card.wasPrice)}
                                </span>
                              )}
                            </div>
                            {card.sparNotice && (
                              <p className="text-xs text-[var(--gb-text-muted)] mt-0.5">
                                {card.sparNotice}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => onAddToList(card.name)}
                            className="min-h-[44px] flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[var(--gb-brand)] px-3 py-2 text-xs font-semibold text-[var(--gb-on-brand)] hover:opacity-95 transition-opacity"
                          >
                            <Plus className="h-4 w-4" aria-hidden="true" />
                            Add to my list
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onOpenProduct(card.id);
                            }}
                            className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface)] px-3 py-2 text-xs font-semibold text-[var(--gb-text)] hover:bg-[var(--gb-surface-alt)] transition-colors"
                          >
                            <ExternalLink className="h-4 w-4" aria-hidden="true" />
                            Open product
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {turn.role === 'assistant' && !turn.error && (
                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-[var(--gb-border)]">
                    <span className="text-xs text-[var(--gb-text-muted)]">Helpful?</span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => void sendRating(turn, 'up')}
                        disabled={Boolean(turn.rated)}
                        aria-label="Thumbs up"
                        className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl transition-colors ${
                          turn.rated === 'up'
                            ? 'text-[var(--gb-brand)] bg-[var(--gb-surface-alt)]'
                            : 'text-[var(--gb-text-muted)] hover:bg-[var(--gb-surface-alt)]'
                        }`}
                      >
                        <ThumbsUp className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void sendRating(turn, 'down')}
                        disabled={Boolean(turn.rated)}
                        aria-label="Thumbs down"
                        className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl transition-colors ${
                          turn.rated === 'down'
                            ? 'text-[var(--gb-brand)] bg-[var(--gb-surface-alt)]'
                            : 'text-[var(--gb-text-muted)] hover:bg-[var(--gb-surface-alt)]'
                        }`}
                      >
                        <ThumbsDown className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {turn.followUps && turn.followUps.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {turn.followUps.map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => void sendQuestion(f)}
                      className="min-h-[44px] rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface)] px-3 py-1.5 text-xs font-medium text-[var(--gb-text)] hover:border-[var(--gb-brand)] transition-colors"
                    >
                      {f}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))}

          {loading && (
            <div className="flex items-center gap-2 rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)] px-3.5 py-3 text-sm text-[var(--gb-text-muted)]">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              Checking catalogue prices...
            </div>
          )}

          {unavailableMsg && turns.length === 0 && (
            <div className="rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface)] p-3 space-y-2">
              <p className="text-xs text-[var(--gb-text)]">{unavailableMsg}</p>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenSpecials();
                }}
                className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-[var(--gb-surface-alt)] px-3 py-2 text-xs font-semibold text-[var(--gb-text)]"
              >
                <Search className="h-4 w-4" aria-hidden="true" />
                Open Specials search
              </button>
            </div>
          )}
          <div ref={listEndRef} />
        </div>

        {/* Input & footer */}
        <div className="shrink-0 border-t border-[var(--gb-border)] bg-[var(--gb-surface)] px-3 py-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] space-y-2">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendQuestion(input);
            }}
            className="flex items-center gap-2"
          >
            <input
              ref={inputRef}
              type="text"
              value={input}
              maxLength={300}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about a price, basket or deal..."
              className="min-h-[44px] flex-1 rounded-xl border border-[var(--gb-border)] bg-[var(--gb-canvas)] px-3 text-sm text-[var(--gb-text)] placeholder:text-[var(--gb-text-muted)] focus:outline-none focus:border-[var(--gb-brand)]"
              data-testid="ask-buddy-input"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              aria-label="Send question"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-[var(--gb-brand)] text-[var(--gb-on-brand)] hover:bg-[var(--gb-brand-hover)] disabled:opacity-45 transition-opacity"
              data-testid="ask-buddy-send"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
            </button>
          </form>
          <p className="text-xs text-[var(--gb-text-muted)] leading-snug">
            Prices from our catalogue, last updated {formattedDate}. SPAR prices are from the SPAR2U
            app.
          </p>
        </div>
      </div>
    </div>
  );
}
