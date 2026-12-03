import {Mic, Minus, Plus, RotateCcw, Sparkles, Trash2, X} from 'lucide-react';
import {AnimatePresence, motion, useReducedMotion} from 'motion/react';
import {useEffect, useRef, useState} from 'react';
import {classifyProduct} from '../lib/matcher';
import {
  matchItemAgainstCatalogue,
  parseShoppingList,
  type ListItem,
} from '../lib/voiceListParser';
import type {IndexedProduct} from '../types/grocery';
import {ItemTile} from './ItemTile';

interface VoiceConfirmationDialogProps {
  open: boolean;
  items: ListItem[];
  catalogue: IndexedProduct[];
  isVoiceSupported?: boolean;
  voiceError: string | null;
  isListeningMore: boolean;
  liveTranscript: string;
  onUpdateItems: (next: ListItem[]) => void;
  onConfirmAdd: (confirmed: ListItem[]) => void;
  onTryAgain: () => void;
  onSpeakMore: () => void;
  onStopSpeakMore: () => void;
  onClose: () => void;
}

export function VoiceConfirmationDialog({
  open,
  items,
  catalogue,
  isVoiceSupported = true,
  voiceError,
  isListeningMore,
  liveTranscript,
  onUpdateItems,
  onConfirmAdd,
  onTryAgain,
  onSpeakMore,
  onStopSpeakMore,
  onClose,
}: VoiceConfirmationDialogProps) {
  const prefersReducedMotion = useReducedMotion();
  const [extraInput, setExtraInput] = useState('');
  const extraInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const customCount = items.filter((item) => item.isCustom).length;

  const handleRenameItem = (id: string, nextName: string) => {
    const trimmedForMatch = nextName.trim();
    const match = trimmedForMatch
      ? matchItemAgainstCatalogue(trimmedForMatch, catalogue)
      : {matchedProduct: null, matchScore: 0};

    onUpdateItems(
      items.map((item) =>
        item.id === id
          ? {
              ...item,
              name: nextName,
              normalizedQuery:
                item.quantity > 1
                  ? `${item.quantity}x ${trimmedForMatch || item.name}`
                  : trimmedForMatch || item.name,
              matchedProduct: match.matchedProduct,
              isCustom: match.matchedProduct === null,
              matchScore: match.matchScore,
            }
          : item
      )
    );
  };

  const handleChangeQty = (id: string, delta: number) => {
    onUpdateItems(
      items.map((item) => {
        if (item.id !== id) return item;
        const nextQty = Math.max(1, Math.min(99, item.quantity + delta));
        return {
          ...item,
          quantity: nextQty,
          normalizedQuery:
            nextQty > 1 ? `${nextQty}x ${item.name.trim()}` : item.name.trim(),
        };
      })
    );
  };

  const handleDeleteItem = (id: string) => {
    onUpdateItems(items.filter((item) => item.id !== id));
  };

  const handleAddExtra = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = extraInput.trim();
    if (!clean) return;
    const parsedExtra = parseShoppingList(clean, catalogue);
    const additions: ListItem[] =
      parsedExtra.length > 0
        ? parsedExtra
        : [
            {
              id: `voice-extra-${Date.now().toString(36)}`,
              raw: clean,
              name: clean,
              normalizedQuery: clean,
              quantity: 1,
              matchedProduct: null,
              isCustom: true,
              matchScore: 0,
            },
          ];

    const merged = [...items];
    for (const add of additions) {
      const idx = merged.findIndex(
        (existing) =>
          existing.name.trim().toLowerCase() === add.name.trim().toLowerCase() &&
          (existing.unit || '') === (add.unit || '')
      );
      if (idx >= 0) {
        const nextQty = Math.min(99, merged[idx].quantity + add.quantity);
        merged[idx] = {
          ...merged[idx],
          quantity: nextQty,
          normalizedQuery:
            nextQty > 1
              ? `${nextQty}x ${merged[idx].name}`
              : merged[idx].name,
        };
      } else {
        merged.push({
          ...add,
          id: `${add.id}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
        });
      }
    }

    onUpdateItems(merged);
    setExtraInput('');
    extraInputRef.current?.focus();
  };

  const validItems = items
    .map((item) => ({...item, name: item.name.trim()}))
    .filter((item) => item.name.length > 0);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-zinc-950/55 backdrop-blur-[2px] p-0 sm:p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="voice-confirm-title"
        className="w-full sm:max-w-lg max-h-[88dvh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-white dark:bg-zinc-900 shadow-2xl border border-zinc-200/70 dark:border-zinc-800 overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-5 pt-5 pb-3 border-b border-zinc-100 dark:border-zinc-800">
          <div className="min-w-0">
            <h2
              id="voice-confirm-title"
              className="font-display text-lg sm:text-xl font-bold tracking-tight text-zinc-900 dark:text-white"
            >
              Is this your list?
            </h2>
            <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
              {validItems.length}{' '}
              {validItems.length === 1 ? 'item' : 'items'} detected
              {customCount > 0
                ? ` · ${customCount} custom ${customCount === 1 ? 'item' : 'items'} not in specials`
                : ' · all matched to store specials'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close voice list confirmation"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-700"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Live "Speak again to add more" status inside modal */}
        {isListeningMore && (
          <div
            role="status"
            aria-live="polite"
            className="mx-5 mt-3 rounded-2xl bg-orange-50 dark:bg-orange-950/50 border border-orange-200/80 dark:border-orange-900/60 px-3.5 py-2.5 flex items-center justify-between gap-3"
          >
            <div className="min-w-0 flex items-center gap-2.5">
              <span className="relative flex h-2.5 w-2.5 shrink-0 items-center justify-center">
                {!prefersReducedMotion && (
                  <motion.span
                    className="absolute inline-flex h-full w-full rounded-full bg-orange-600"
                    initial={{scale: 1, opacity: 0.75}}
                    animate={{scale: 2, opacity: 0}}
                    transition={{repeat: Infinity, duration: 1.2, ease: 'easeOut'}}
                  />
                )}
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-orange-600" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-bold text-orange-800 dark:text-orange-200">
                  Listening...
                </p>
                <p className="truncate text-xs text-orange-700/90 dark:text-orange-300">
                  {liveTranscript || 'Speak extra items to add to this list'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onStopSpeakMore}
              className="shrink-0 rounded-lg bg-orange-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-orange-700"
            >
              Stop
            </button>
          </div>
        )}

        {voiceError && !isListeningMore && (
          <div
            role="alert"
            className="mx-5 mt-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-900/60 px-3.5 py-2.5 text-xs font-medium text-amber-900 dark:text-amber-200"
          >
            {voiceError}
          </div>
        )}

        {/* Scrollable parsed items */}
        <div className="flex-1 overflow-y-auto px-5 py-3 space-y-2.5">
          {items.length === 0 ? (
            <div className="rounded-2xl bg-zinc-50 dark:bg-zinc-950/60 p-5 text-center space-y-2">
              <p className="text-sm font-semibold text-zinc-700 dark:text-zinc-200">
                No items left in this preview
              </p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Add one below or tap &ldquo;Try again&rdquo; to speak your list.
              </p>
            </div>
          ) : (
            <ul aria-label="Detected voice shopping items" className="space-y-2">
              <AnimatePresence initial={false}>
                {items.map((item) => {
                  const category = classifyProduct(item.name || 'grocery');
                  return (
                    <motion.li
                      key={item.id}
                      layout={!prefersReducedMotion}
                      initial={prefersReducedMotion ? false : {opacity: 0, y: -12}}
                      animate={{opacity: 1, y: 0}}
                      exit={
                        prefersReducedMotion
                          ? {opacity: 0}
                          : {opacity: 0, y: -12, transition: {duration: 0.2, ease: 'easeIn'}}
                      }
                      transition={
                        prefersReducedMotion
                          ? {duration: 0}
                          : {duration: 0.25, ease: 'easeOut'}
                      }
                      className={`rounded-2xl p-3 border transition-colors ${
                        item.isCustom
                          ? 'bg-amber-50/65 dark:bg-amber-950/20 border-amber-200/80 dark:border-amber-900/50'
                          : 'bg-zinc-50/90 dark:bg-zinc-950/60 border-zinc-200/70 dark:border-zinc-800'
                      }`}
                    >
                    <div className="flex items-center gap-2.5">
                      <ItemTile
                        name={item.name || 'Item'}
                        category={category}
                        size="sm"
                        className="shrink-0 bg-white dark:bg-zinc-900"
                      />

                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={item.name}
                            onChange={(e) =>
                              handleRenameItem(item.id, e.target.value)
                            }
                            aria-label={`Edit item name for ${item.name || item.raw}`}
                            className="w-full min-w-0 rounded-lg bg-white dark:bg-zinc-900 px-2.5 py-1.5 text-sm font-semibold text-zinc-900 dark:text-zinc-100 ring-1 ring-zinc-200 dark:ring-zinc-700 focus:outline-none focus:ring-2 focus:ring-orange-600"
                          />
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            {item.isCustom ? (
                              <p className="inline-flex items-center gap-1 rounded-md bg-amber-100 dark:bg-amber-900/50 px-1.5 py-0.5 text-[11px] font-semibold text-amber-800 dark:text-amber-200">
                                <span>Unmatched · custom item</span>
                              </p>
                            ) : item.matchedProduct ? (
                              <p className="flex items-center gap-1 truncate text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                                <Sparkles
                                  className="h-3 w-3 shrink-0"
                                  aria-hidden="true"
                                />
                                <span className="truncate">
                                  {item.matchedProduct.name}
                                </span>
                              </p>
                            ) : null}
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <div
                              role="group"
                              aria-label={`Quantity for ${item.name || item.raw}`}
                              className="inline-flex items-center overflow-hidden rounded-xl bg-white dark:bg-zinc-900 ring-1 ring-zinc-200 dark:ring-zinc-700"
                            >
                              <button
                                type="button"
                                onClick={() => handleChangeQty(item.id, -1)}
                                disabled={item.quantity <= 1}
                                aria-label={`Decrease quantity of ${item.name || item.raw}`}
                                className="flex h-8 w-8 items-center justify-center text-zinc-600 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 disabled:opacity-40"
                              >
                                <Minus className="h-3 w-3" aria-hidden="true" />
                              </button>
                              <span className="min-w-[24px] text-center font-mono text-xs font-bold text-zinc-900 dark:text-zinc-100 tabular-nums">
                                {item.quantity}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleChangeQty(item.id, 1)}
                                aria-label={`Increase quantity of ${item.name || item.raw}`}
                                className="flex h-8 w-8 items-center justify-center text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800"
                              >
                                <Plus className="h-3 w-3" aria-hidden="true" />
                              </button>
                            </div>

                            <button
                              type="button"
                              onClick={() => handleDeleteItem(item.id)}
                              aria-label={`Delete ${item.name || item.raw}`}
                              className="flex h-8 w-8 items-center justify-center rounded-xl text-zinc-400 hover:bg-red-50 dark:hover:bg-red-950/40 hover:text-red-600 dark:hover:text-red-400"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                    </motion.li>
                  );
                })}
              </AnimatePresence>
            </ul>
          )}

          {/* Add another item inline */}
          <form onSubmit={handleAddExtra} className="flex items-center gap-2 pt-1">
            <input
              ref={extraInputRef}
              type="text"
              value={extraInput}
              onChange={(e) => setExtraInput(e.target.value)}
              placeholder="Add another item..."
              aria-label="Add another item to voice list"
              className="h-10 flex-1 min-w-0 rounded-xl bg-zinc-100 dark:bg-zinc-950 px-3 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-orange-600/50"
            />
            <button
              type="submit"
              disabled={!extraInput.trim()}
              className="inline-flex h-10 shrink-0 items-center gap-1 rounded-xl bg-zinc-900 dark:bg-zinc-100 px-3.5 text-xs font-semibold text-white dark:text-zinc-900 hover:bg-zinc-800 dark:hover:bg-zinc-200 disabled:opacity-45"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Add</span>
            </button>
          </form>
        </div>

        {/* Sticky Footer Actions */}
        <div className="border-t border-zinc-100 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/60 px-5 py-4 space-y-2.5">
          <button
            type="button"
            disabled={validItems.length === 0}
            onClick={() => onConfirmAdd(validItems)}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-orange-600 px-5 py-3 text-sm sm:text-base font-semibold text-white shadow-sm hover:bg-orange-700 disabled:opacity-45 active:scale-[0.99] transition-all"
          >
            <span>
              Add to my list ({validItems.length})
            </span>
          </button>

          {isVoiceSupported && (
            <div className="flex flex-col-reverse sm:flex-row gap-2">
              <button
                type="button"
                onClick={onTryAgain}
                className="flex min-h-[42px] sm:w-36 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-white dark:bg-zinc-900 ring-1 ring-zinc-200 dark:ring-zinc-700 px-3 text-xs font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Try again</span>
              </button>

              <button
                type="button"
                onClick={isListeningMore ? onStopSpeakMore : onSpeakMore}
                className={`flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-semibold transition-colors ${
                  isListeningMore
                    ? 'bg-orange-100 dark:bg-orange-950/60 text-orange-800 dark:text-orange-200 ring-1 ring-orange-400'
                    : 'bg-orange-50 dark:bg-orange-950/40 text-orange-800 dark:text-orange-200 hover:bg-orange-100 dark:hover:bg-orange-950/70'
                }`}
              >
                <Mic className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>
                  {isListeningMore ? 'Stop listening' : 'Speak again to add more'}
                </span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
