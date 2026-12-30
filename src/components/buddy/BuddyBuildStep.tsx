import {
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  ListChecks,
  Loader2,
  Mic,
  Minus,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import {type ChangeEvent, useState, type RefObject} from 'react';
import type {QUICK_PRESETS} from '../../data/categories';
import {
  type DraftItem,
  type DraftItemMatch,
  formatDraftItemDisplay,
  getDraftItemUnitPrice,
  normalizeDraftPriceKey,
  type PendingDraftDuplicate,
} from '../../lib/basketEstimate';
import {DraftMatchPickerSheet} from './DraftMatchPickerSheet';
import type {DuplicateResolution} from '../../hooks/useBuddyDraft';
import {formatZar} from '../../lib/format';
import {t} from '../../lib/i18n';
import type {
  IndexedProduct,
  LanguageCode,
  SavedList,
} from '../../types/grocery';
import {ItemTile} from '../ItemTile';

const QUICK_STAPLE_CHIPS = [
  'Albany white bread 700g',
  '2l milk',
  '18 eggs',
  '5kg maize meal',
  'cooking oil 2l',
  '2kg rice',
  'baked beans',
  'chicken portions',
] as const;

interface BuddyBuildStepProps {
  language: LanguageCode;
  needsCount: number;
  savedLists: SavedList[];
  activeListId: string;
  familyCode: string | null;
  orderedPresets: typeof QUICK_PRESETS;
  activePresetId: string | null;
  itemInput: string;
  onItemInputChange: (next: string) => void;
  showSuggestions: boolean;
  onShowSuggestionsChange: (open: boolean) => void;
  itemSuggestions: string[];
  draftItems: DraftItem[];
  draftMatchMap?: Map<string, DraftItemMatch>;
  draftPriceMap: Map<string, number>;
  draftEstimate: {matchedCount: number; totalUnits: number; total: number};
  onChangeDraftMatch?: (label: string, productId: string | null) => void;
  fullCatalogueLoaded?: boolean;
  isLoadingFullCatalogue?: boolean;
  fullCatalogueError?: string | null;
  onRetryFullCatalogue?: () => void;
  pendingDuplicate?: PendingDraftDuplicate | null;
  onResolvePendingDuplicate?: (action: DuplicateResolution) => void;
  isVoiceSupported: boolean;
  isVoiceListening: boolean;
  voiceConfirmOpen: boolean;
  voiceLiveTranscript: string;
  voiceError: string | null;
  buildInputRef: RefObject<HTMLInputElement | null>;
  onBackToWelcome: () => void;
  onBackToResults: () => void;
  onSelectSavedList: (id: string) => void;
  onCreateSavedList: (name: string) => void;
  onRenameSavedList: (id: string, name: string) => void;
  onDeleteSavedList: (id: string) => void;
  onOpenFamilySync: () => void;
  onSelectPreset: (presetId: string) => void;
  onAddItemsToDraft: (rawText: string) => void;
  onUpdateDraftQty: (id: string, delta: number) => void;
  onRemoveDraftItem: (id: string) => void;
  onToggleVoiceListening: () => void;
  onStopVoice: () => void;
  onDismissVoiceError: () => void;
  onClearEverything: () => void;
  onFindBestPrices: () => void;
  onOpenBudgetSetup?: () => void;
  budgetModeEnabled?: boolean;
  photoFileInputRef?: RefObject<HTMLInputElement | null>;
  isPhotoParsing?: boolean;
  photoError?: string | null;
  photoConsentPromptOpen?: boolean;
  onSnapListClick?: () => void;
  onConfirmPhotoConsent?: () => void;
  onDismissPhotoConsent?: () => void;
  onDismissPhotoError?: () => void;
  onPhotoFileChange?: (e: ChangeEvent<HTMLInputElement>) => void;
}

export function BuddyBuildStep({
  language,
  needsCount,
  savedLists,
  activeListId,
  familyCode,
  orderedPresets,
  activePresetId,
  itemInput,
  onItemInputChange,
  showSuggestions,
  onShowSuggestionsChange,
  itemSuggestions,
  draftItems,
  draftMatchMap,
  draftPriceMap,
  draftEstimate,
  onChangeDraftMatch,
  fullCatalogueLoaded = true,
  isLoadingFullCatalogue = false,
  fullCatalogueError = null,
  onRetryFullCatalogue,
  pendingDuplicate = null,
  onResolvePendingDuplicate,
  isVoiceSupported,
  isVoiceListening,
  voiceConfirmOpen,
  voiceLiveTranscript,
  voiceError,
  buildInputRef,
  onBackToWelcome,
  onBackToResults,
  onSelectSavedList,
  onCreateSavedList,
  onRenameSavedList,
  onDeleteSavedList,
  onOpenFamilySync,
  onSelectPreset,
  onAddItemsToDraft,
  onUpdateDraftQty,
  onRemoveDraftItem,
  onToggleVoiceListening,
  onStopVoice,
  onDismissVoiceError,
  onClearEverything,
  onFindBestPrices,
  onOpenBudgetSetup,
  budgetModeEnabled = false,
  photoFileInputRef,
  isPhotoParsing = false,
  photoError = null,
  photoConsentPromptOpen = false,
  onSnapListClick,
  onConfirmPhotoConsent,
  onDismissPhotoConsent,
  onDismissPhotoError,
  onPhotoFileChange,
}: BuddyBuildStepProps) {
  const [showSavedLists, setShowSavedLists] = useState(false);
  const [showNewListForm, setShowNewListForm] = useState(false);
  const [newListName, setNewListName] = useState('');
  const [editingListId, setEditingListId] = useState<string | null>(null);
  const [editingListName, setEditingListName] = useState('');
  const [pickerLabel, setPickerLabel] = useState<string | null>(null);

  return (
    <div className="w-full max-w-full min-w-0 box-border space-y-4">
      <section
        aria-labelledby="build-list-heading"
        className="rounded-3xl border border-[var(--gb-border)] bg-[var(--gb-surface)] p-5 sm:p-7 shadow-[var(--gb-shadow-card)] space-y-6"
      >
        {/* Step header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            {needsCount === 0 ? (
              <button
                type="button"
                onClick={onBackToWelcome}
                aria-label="Back to welcome"
                className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--gb-surface-alt)] text-[var(--gb-text)] hover:opacity-90"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onBackToResults}
                className="inline-flex min-h-[44px] items-center gap-1 rounded-xl bg-[var(--gb-surface-alt)] px-3 text-xs font-semibold text-[var(--gb-text)] hover:opacity-90"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Results</span>
              </button>
            )}
            <div>
              <h1
                id="build-list-heading"
                className="font-display text-lg sm:text-2xl font-bold tracking-tight text-[var(--gb-text)]"
              >
                {t(language, 'build_list_title')}
              </h1>
              <p className="text-xs sm:text-sm text-[var(--gb-text-muted)]">
                Review &amp; edit before you shop
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {onOpenBudgetSetup && (
              <button
                type="button"
                onClick={onOpenBudgetSetup}
                data-testid="buddy-build-budget-btn"
                className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 text-xs font-semibold hover:opacity-90 whitespace-nowrap ${
                  budgetModeEnabled
                    ? 'bg-[var(--gb-brand-soft)] text-[var(--gb-brand-on-soft)]'
                    : 'bg-[var(--gb-surface-alt)] text-[var(--gb-text)]'
                }`}
              >
                <Wallet className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">{t(language, 'budget_mode_title')}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowSavedLists((v) => !v)}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[var(--gb-surface-alt)] px-3 text-xs font-semibold text-[var(--gb-text)] hover:opacity-90 whitespace-nowrap"
            >
              <ListChecks className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Saved ({savedLists.length})</span>
            </button>
            <button
              type="button"
              onClick={onOpenFamilySync}
              aria-label={t(language, 'family_share_btn')}
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-xl bg-[var(--gb-surface-alt)] px-3 text-xs font-semibold text-[var(--gb-text)] hover:opacity-90 whitespace-nowrap"
            >
              <Users
                className="h-3.5 w-3.5 text-[var(--gb-brand-on-soft)]"
                aria-hidden="true"
              />
              <span className="hidden sm:inline">
                {familyCode ? familyCode : 'Family'}
              </span>
            </button>
          </div>
        </div>

        {/* Saved Lists Switcher */}
        {showSavedLists && (
          <div className="rounded-xl bg-[var(--gb-surface-alt)] p-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[var(--gb-text)]">
                Saved lists ({savedLists.length})
              </span>
              <button
                type="button"
                onClick={() => setShowNewListForm((v) => !v)}
                className="inline-flex min-h-[44px] items-center gap-1 rounded-xl bg-[var(--gb-surface)] px-3 text-xs font-semibold text-[var(--gb-brand-on-soft)]"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>New list</span>
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {savedLists.map((lst) => {
                const active = lst.id === activeListId;
                const isEditing = editingListId === lst.id;
                if (isEditing) {
                  return (
                    <form
                      key={lst.id}
                      onSubmit={(e) => {
                        e.preventDefault();
                        const clean = editingListName.trim();
                        if (clean) onRenameSavedList(lst.id, clean);
                        setEditingListId(null);
                      }}
                      className="inline-flex items-center gap-1"
                    >
                      <input
                        type="text"
                        value={editingListName}
                        onChange={(e) => setEditingListName(e.target.value)}
                        autoFocus
                        aria-label="Rename list"
                        className="h-11 w-36 rounded-lg bg-[var(--gb-surface)] px-2.5 text-xs text-[var(--gb-text)] ring-2 ring-[var(--gb-brand)] focus:outline-none"
                      />
                      <button
                        type="submit"
                        aria-label="Save list name"
                        className="flex h-11 w-11 items-center justify-center rounded-lg bg-[var(--gb-brand)] text-white"
                      >
                        <Check className="h-3.5 w-3.5" />
                      </button>
                    </form>
                  );
                }
                return (
                  <div
                    key={lst.id}
                    className={`inline-flex min-h-[44px] items-center rounded-lg text-xs ${
                      active
                        ? 'bg-[var(--gb-brand-soft)] text-[var(--gb-brand-on-soft)] font-semibold'
                        : 'bg-[var(--gb-surface)] text-[var(--gb-text)]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectSavedList(lst.id)}
                      className="min-h-[44px] px-3 py-1.5 text-left truncate max-w-[160px]"
                    >
                      {lst.name}
                    </button>
                    {active && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingListId(lst.id);
                            setEditingListName(lst.name);
                          }}
                          aria-label={`Rename ${lst.name}`}
                          className="inline-flex h-11 w-9 items-center justify-center text-[var(--gb-text-muted)] hover:text-[var(--gb-brand-on-soft)]"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        {savedLists.length > 1 && (
                          <button
                            type="button"
                            onClick={() => onDeleteSavedList(lst.id)}
                            aria-label={`Delete ${lst.name}`}
                            className="inline-flex h-11 w-9 items-center justify-center text-[var(--gb-text-muted)] hover:text-[var(--gb-danger)]"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </>
                    )}
                  </div>
                );
              })}
            </div>
            {showNewListForm && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const clean = newListName.trim();
                  if (!clean) return;
                  onCreateSavedList(clean);
                  setNewListName('');
                  setShowNewListForm(false);
                }}
                className="flex items-center gap-2 pt-1"
              >
                <input
                  type="text"
                  value={newListName}
                  onChange={(e) => setNewListName(e.target.value)}
                  placeholder="List name (e.g. Monthly Bulk)"
                  aria-label="New saved list name"
                  className="min-h-[44px] flex-1 rounded-lg bg-[var(--gb-surface)] px-3 text-xs text-[var(--gb-text)] focus:ring-2 focus:ring-[var(--gb-brand)] focus:outline-none"
                />
                <button
                  type="submit"
                  className="min-h-[44px] rounded-lg bg-[var(--gb-brand)] px-4 text-xs font-semibold text-white hover:bg-[var(--gb-brand-hover)]"
                >
                  Create
                </button>
              </form>
            )}
          </div>
        )}

        {/* Starter Packs */}
        <div className="space-y-2">
          <p className="text-xs font-semibold text-[var(--gb-text-secondary)]">
            Starter lists
          </p>
          <div className="flex flex-wrap gap-2">
            {orderedPresets.map((preset) => {
              const isSelected = activePresetId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onSelectPreset(preset.id)}
                  aria-pressed={isSelected}
                  className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                    isSelected
                      ? 'bg-[var(--gb-brand)] text-white shadow-xs'
                      : 'bg-[var(--gb-surface-alt)] text-[var(--gb-text)] hover:opacity-90'
                  }`}
                >
                  {isSelected && (
                    <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  )}
                  <span>{preset.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Item Input + Voice Mic + Autocomplete (no duplicate barcode icon inside input bar) */}
        <div className="relative space-y-2">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!itemInput.trim()) return;
              onAddItemsToDraft(itemInput);
              onItemInputChange('');
              onShowSuggestionsChange(false);
            }}
            className="flex items-center gap-2"
          >
            <div className="relative flex-1 min-w-0">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--gb-text-muted)]"
                aria-hidden="true"
              />
              <input
                ref={buildInputRef}
                type="text"
                value={itemInput}
                onChange={(e) => {
                  onItemInputChange(e.target.value);
                  onShowSuggestionsChange(true);
                }}
                onFocus={() => onShowSuggestionsChange(true)}
                onBlur={() => {
                  window.setTimeout(() => onShowSuggestionsChange(false), 160);
                }}
                placeholder="Add item (milk, bread)"
                aria-label="Add grocery items"
                className="min-h-[48px] w-full rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface-alt)] pl-10 pr-3 text-base sm:text-sm text-[var(--gb-text)] placeholder:text-[var(--gb-text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--gb-brand)] focus:bg-[var(--gb-surface)]"
              />
            </div>

            {itemInput.trim().length > 0 && (
              <button
                type="submit"
                className="inline-flex min-h-[48px] shrink-0 items-center gap-1 rounded-xl bg-[var(--gb-text)] px-3.5 text-xs font-semibold text-[var(--gb-surface)] whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Add</span>
              </button>
            )}

            {isVoiceSupported && (
              <button
                type="button"
                onClick={onToggleVoiceListening}
                aria-label={
                  isVoiceListening && !voiceConfirmOpen
                    ? 'Stop listening'
                    : 'Speak shopping list'
                }
                aria-pressed={isVoiceListening && !voiceConfirmOpen}
                className={`inline-flex min-h-[48px] shrink-0 items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-semibold transition-all whitespace-nowrap ${
                  isVoiceListening && !voiceConfirmOpen
                    ? 'bg-[var(--gb-brand)] text-white ring-4 ring-[var(--gb-brand)]/20 shadow-sm'
                    : 'bg-[var(--gb-surface-alt)] text-[var(--gb-text)] hover:bg-[var(--gb-brand-soft)] hover:text-[var(--gb-brand-on-soft)]'
                }`}
              >
                <Mic className="h-4 w-4 shrink-0" aria-hidden="true" />
                {isVoiceListening && !voiceConfirmOpen ? (
                  <span>Listening...</span>
                ) : (
                  <span className="hidden md:inline">Voice</span>
                )}
              </button>
            )}

            {onSnapListClick && (
              <>
                <input
                  ref={photoFileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={onPhotoFileChange}
                  className="hidden"
                  aria-label="Choose a photo or screenshot of your shopping list"
                />
                <button
                  type="button"
                  onClick={onSnapListClick}
                  disabled={isPhotoParsing}
                  aria-label="Snap your list"
                  data-testid="snap-list-btn"
                  className="inline-flex min-h-[48px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[var(--gb-surface-alt)] px-3 text-xs font-semibold text-[var(--gb-text)] hover:bg-[var(--gb-brand-soft)] hover:text-[var(--gb-brand-on-soft)] transition-all whitespace-nowrap disabled:opacity-60"
                >
                  {isPhotoParsing ? (
                    <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden="true" />
                  ) : (
                    <Camera className="h-4 w-4 shrink-0" aria-hidden="true" />
                  )}
                  <span className="hidden sm:inline">
                    {isPhotoParsing ? 'Reading…' : 'Snap your list'}
                  </span>
                </button>
              </>
            )}
          </form>

          {pendingDuplicate && onResolvePendingDuplicate && (
            <div
              role="region"
              aria-label="Possible duplicate item"
              data-testid="quick-list-duplicate-prompt"
              className="rounded-2xl border border-[var(--gb-brand)]/40 bg-[var(--gb-brand-soft)] px-3.5 py-3 space-y-2.5"
            >
              <p className="text-xs sm:text-sm font-semibold text-[var(--gb-brand-on-soft)] leading-snug">
                &ldquo;{pendingDuplicate.existingLabel}&rdquo; is already on your list. Update it to &ldquo;{pendingDuplicate.incoming.label}&rdquo;, add more, or keep both?
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  data-testid="duplicate-update-btn"
                  onClick={() => onResolvePendingDuplicate('update')}
                  className="min-h-[44px] rounded-xl bg-[var(--gb-brand)] px-3.5 text-xs font-semibold text-white hover:bg-[var(--gb-brand-hover)]"
                >
                  Update to &ldquo;{pendingDuplicate.incoming.label}&rdquo;
                </button>
                <button
                  type="button"
                  data-testid="duplicate-increment-btn"
                  onClick={() => onResolvePendingDuplicate('increment')}
                  className="min-h-[44px] rounded-xl bg-[var(--gb-surface)] px-3.5 text-xs font-semibold text-[var(--gb-text)] border border-[var(--gb-border)] hover:bg-[var(--gb-surface-alt)]"
                >
                  Add +{pendingDuplicate.incoming.qty} qty
                </button>
                <button
                  type="button"
                  data-testid="duplicate-separate-btn"
                  onClick={() => onResolvePendingDuplicate('separate')}
                  className="min-h-[44px] rounded-xl bg-[var(--gb-surface)] px-3.5 text-xs font-semibold text-[var(--gb-text)] border border-[var(--gb-border)] hover:bg-[var(--gb-surface-alt)]"
                >
                  Add separately
                </button>
                <button
                  type="button"
                  data-testid="duplicate-cancel-btn"
                  onClick={() => onResolvePendingDuplicate('cancel')}
                  className="min-h-[44px] rounded-xl px-2.5 text-xs font-semibold text-[var(--gb-text-muted)] hover:text-[var(--gb-text)]"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {photoConsentPromptOpen && (
            <div
              role="region"
              aria-label="List photo privacy notice"
              data-testid="snap-list-consent"
              className="rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-brand-soft)] px-3.5 py-3 flex flex-wrap items-center justify-between gap-2.5"
            >
              <p className="text-xs font-medium text-[var(--gb-brand-on-soft)] leading-relaxed">
                Your list photo is sent securely to extract items, never saved or logged.
              </p>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={onDismissPhotoConsent}
                  className="min-h-[44px] rounded-xl bg-[var(--gb-surface)] px-3 text-xs font-semibold text-[var(--gb-text)] hover:opacity-90"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={onConfirmPhotoConsent}
                  data-testid="snap-list-consent-continue"
                  className="min-h-[44px] rounded-xl bg-[var(--gb-brand)] px-3.5 text-xs font-semibold text-[var(--gb-on-brand)] hover:bg-[var(--gb-brand-hover)]"
                >
                  Continue
                </button>
              </div>
            </div>
          )}

          {photoError && (
            <div
              role="alert"
              data-testid="snap-list-error"
              className="rounded-2xl bg-[var(--gb-warning-bg)] border border-[var(--gb-border)] px-3.5 py-2.5 flex items-start justify-between gap-3"
            >
              <p className="text-xs font-medium text-[var(--gb-warning)] leading-relaxed">
                {photoError}
              </p>
              <button
                type="button"
                onClick={onDismissPhotoError}
                aria-label="Dismiss photo message"
                className="flex h-11 w-11 -mr-2 -mt-2 shrink-0 items-center justify-center rounded-xl text-[var(--gb-warning)]"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          )}

          {isVoiceListening && !voiceConfirmOpen && (
            <div
              role="status"
              aria-live="polite"
              className="rounded-2xl bg-[var(--gb-brand-soft)] border border-[var(--gb-brand)]/30 px-3.5 py-2.5 flex items-center justify-between gap-3"
            >
              <div className="min-w-0 flex items-center gap-2.5">
                <span className="inline-flex h-2.5 w-2.5 shrink-0 rounded-full bg-[var(--gb-brand)]" />
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[var(--gb-brand-on-soft)]">
                    Listening...
                  </p>
                  <p className="truncate text-xs text-[var(--gb-text)]">
                    {voiceLiveTranscript ||
                      'Speak your items, e.g. "milk, bread, maize meal, Coke"'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onStopVoice}
                className="min-h-[44px] shrink-0 rounded-xl bg-[var(--gb-brand)] px-3.5 text-xs font-semibold text-white hover:bg-[var(--gb-brand-hover)]"
              >
                Done
              </button>
            </div>
          )}

          {voiceError && !voiceConfirmOpen && (
            <div
              role="alert"
              className="rounded-2xl bg-[var(--gb-warning-bg)] border border-[var(--gb-border)] px-3.5 py-2.5 flex items-start justify-between gap-3"
            >
              <p className="text-xs font-medium text-[var(--gb-warning)] leading-relaxed">
                {voiceError}
              </p>
              <button
                type="button"
                onClick={onDismissVoiceError}
                aria-label="Dismiss voice message"
                className="flex h-11 w-11 -mr-2 -mt-2 shrink-0 items-center justify-center rounded-xl text-[var(--gb-warning)]"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          )}

          {showSuggestions && itemSuggestions.length > 0 && (
            <div className="rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface-alt)] p-1.5 shadow-md space-y-0.5">
              {itemSuggestions.map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    onAddItemsToDraft(suggestion);
                    onItemInputChange('');
                    onShowSuggestionsChange(false);
                  }}
                  className="flex min-h-[44px] w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium text-[var(--gb-text)] hover:bg-[var(--gb-surface)]"
                >
                  <span className="truncate">{suggestion}</span>
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--gb-brand-on-soft)] shrink-0">
                    <Plus className="h-3 w-3" aria-hidden="true" />
                    <span>Add</span>
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* 1-Tap Quick-Add Staple Chips */}
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-[var(--gb-text-muted)]">
            Quick-add staples
          </p>
          <div className="flex items-center gap-1.5 overflow-x-auto sm:flex-wrap sm:overflow-visible scrollbar-none pb-0.5 pr-4">
            {QUICK_STAPLE_CHIPS.map((staple) => (
              <button
                key={staple}
                type="button"
                onClick={() => onAddItemsToDraft(staple)}
                className="inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-xl bg-[var(--gb-surface-alt)] px-3 py-1.5 text-xs font-medium text-[var(--gb-text)] hover:bg-[var(--gb-brand-soft)] hover:text-[var(--gb-brand-on-soft)] transition-colors whitespace-nowrap"
              >
                <Plus className="h-3 w-3 text-[var(--gb-brand-on-soft)]" aria-hidden="true" />
                <span>{staple}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Draft Items Checklist */}
        {draftItems.length > 0 && (
          <div className="pt-1 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-bold text-[var(--gb-text)] tabular-nums">
                  Your items ({draftItems.length})
                </h2>
                <button
                  type="button"
                  onClick={onClearEverything}
                  className="inline-flex min-h-[44px] items-center gap-1 rounded-xl px-2.5 text-xs font-semibold text-[var(--gb-text-muted)] hover:text-[var(--gb-danger)] transition-colors"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t(language, 'clear_list')}</span>
                </button>
              </div>
              <button
                type="button"
                onClick={onFindBestPrices}
                className="inline-flex sm:hidden min-h-[44px] items-center gap-1.5 rounded-xl bg-[var(--gb-brand)] px-3.5 text-xs font-semibold text-white hover:bg-[var(--gb-brand-hover)] active:scale-[0.98] transition-all whitespace-nowrap"
              >
                <span>Compare prices</span>
                <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              </button>
            </div>

            <ul
              aria-label="Your grocery items"
              className="divide-y divide-[var(--gb-border)]"
            >
              {draftItems.map((item) => {
                const display = formatDraftItemDisplay(item.label);
                const unitEst = getDraftItemUnitPrice(item.label, draftPriceMap);
                const match = draftMatchMap?.get(normalizeDraftPriceKey(item.label)) ?? null;
                return (
                  <li
                    key={item.id}
                    data-testid="draft-item-row"
                    className="gb-fade-slide-in py-3.5 sm:py-4"
                  >
                    <div className="flex items-center justify-between gap-3 sm:gap-4">
                      <div className="flex min-w-0 flex-1 items-center gap-3.5 sm:gap-4">
                        <ItemTile
                          name={display.title}
                          category={display.category}
                          size="md"
                          className="bg-[var(--gb-surface-alt)]"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 min-w-0">
                            <p className="line-clamp-2 leading-snug text-sm sm:text-base font-bold text-[var(--gb-text)]">
                              {display.title}
                            </p>
                            {item.isCustom && (
                              <span className="shrink-0 rounded-md bg-[var(--gb-warning-bg)] px-2 py-0.5 text-xs font-semibold text-[var(--gb-warning)]">
                                Custom
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 truncate text-xs font-medium text-[var(--gb-text-muted)] tabular-nums">
                            {display.subLabel}
                            {!draftMatchMap && fullCatalogueLoaded && unitEst !== null && (
                              <span className="font-semibold text-[var(--gb-savings)]">
                                {' '}· From {formatZar(unitEst)}
                              </span>
                            )}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
                        <div
                          role="group"
                          aria-label={`Quantity for ${display.title}`}
                          className="inline-flex items-center overflow-hidden rounded-xl bg-[var(--gb-surface)] ring-1 ring-[var(--gb-border)]"
                        >
                          <button
                            type="button"
                            onClick={() => onUpdateDraftQty(item.id, -1)}
                            aria-label={`Decrease quantity of ${display.title}`}
                            className="flex h-11 w-11 items-center justify-center text-[var(--gb-text)] hover:bg-[var(--gb-surface-alt)] transition-colors"
                          >
                            <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <span className="min-w-[28px] px-1 text-center gb-price text-xs sm:text-sm font-bold text-[var(--gb-text)] tabular-nums select-none">
                            {item.qty}
                          </span>
                          <button
                            type="button"
                            onClick={() => onUpdateDraftQty(item.id, 1)}
                            aria-label={`Increase quantity of ${display.title}`}
                            className="flex h-11 w-11 items-center justify-center text-[var(--gb-text)] hover:bg-[var(--gb-surface-alt)] transition-colors"
                          >
                            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => onRemoveDraftItem(item.id)}
                          aria-label={`Remove ${display.title}`}
                          className="flex h-11 w-11 items-center justify-center rounded-xl text-[var(--gb-text-muted)] hover:bg-[var(--gb-danger-bg)] hover:text-[var(--gb-danger)] transition-colors"
                        >
                          <X className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    {fullCatalogueLoaded && draftMatchMap && (
                      match ? (
                        <div
                          data-testid="draft-chosen-product"
                          className="mt-2.5 flex items-center justify-between gap-2.5 rounded-xl bg-[var(--gb-surface-alt)]/80 px-3 py-2 text-xs"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="font-semibold text-[var(--gb-text)] leading-snug line-clamp-1">
                              {match.product.name}
                            </p>
                            <p className="mt-0.5 text-[var(--gb-text-muted)] tabular-nums">
                              {match.shopLabel} ·{' '}
                              <span className="font-semibold text-[var(--gb-savings)]">
                                {formatZar(match.unitPrice)}
                              </span>
                              {match.isPinned ? ' · Selected' : ''}
                            </p>
                          </div>
                          {onChangeDraftMatch && (
                            <button
                              type="button"
                              data-testid="draft-change-btn"
                              onClick={() => setPickerLabel(item.label)}
                              aria-label={`Change matched product for ${display.title}`}
                              className="inline-flex min-h-[44px] shrink-0 items-center rounded-lg border border-[var(--gb-border)] bg-[var(--gb-surface)] px-3 text-xs font-semibold text-[var(--gb-brand-on-soft)] hover:bg-[var(--gb-brand-soft)] transition-colors"
                            >
                              Change
                            </button>
                          )}
                        </div>
                      ) : (
                        <p
                          data-testid="draft-missing-product"
                          className="mt-2.5 rounded-xl bg-[var(--gb-surface-alt)]/50 px-3 py-2 text-xs font-medium text-[var(--gb-text-muted)]"
                        >
                          No matching product found
                        </p>
                      )
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        )}
        {/* Empty state hint */}
        {draftItems.length === 0 && (
          <p
            data-testid="quick-list-empty-hint"
            className="rounded-2xl bg-[var(--gb-surface-alt)]/60 px-4 py-3 text-xs sm:text-sm text-[var(--gb-text-muted)] text-center"
          >
            Your list is empty. Type items above (like &ldquo;milk, bread, eggs&rdquo;) or tap{' '}
            <strong className="text-[var(--gb-text)]">SA Weekly Basics</strong> to start with staples.
          </p>
        )}
      </section>

      {/* Primary Action Bar */}
      <div className="rounded-2xl bg-[var(--gb-surface)] border border-[var(--gb-border)] p-3 sm:p-2.5 shadow-[var(--gb-shadow-card)] space-y-2">
        {!fullCatalogueLoaded && fullCatalogueError && !isLoadingFullCatalogue ? (
          <div
            role="alert"
            data-testid="quick-list-load-error"
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[var(--gb-warning-bg)] px-3 py-2 text-xs text-[var(--gb-warning)]"
          >
            <span>{fullCatalogueError}</span>
            {onRetryFullCatalogue && (
              <button
                type="button"
                data-testid="quick-list-retry-btn"
                onClick={onRetryFullCatalogue}
                className="min-h-[44px] rounded-xl bg-[var(--gb-surface)] px-3.5 text-xs font-semibold text-[var(--gb-text)] hover:opacity-90 cursor-pointer"
              >
                Retry
              </button>
            )}
          </div>
        ) : !fullCatalogueLoaded ? (
          <div
            role="status"
            aria-live="polite"
            data-testid="quick-list-checking-prices"
            className="flex items-center justify-between gap-2 px-1 text-xs font-semibold text-[var(--gb-text-muted)]"
          >
            <span>
              {draftItems.length > 0
                ? `${draftEstimate.totalUnits} ${draftEstimate.totalUnits === 1 ? 'item' : 'items'} in list`
                : 'Quick list'}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" aria-hidden="true" />
              <span>Checking prices...</span>
            </span>
          </div>
        ) : (
          draftItems.length > 0 &&
          draftEstimate.matchedCount > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 px-1 text-xs font-semibold text-[var(--gb-text-secondary)] tabular-nums">
              <span>
                {draftEstimate.totalUnits}{' '}
                {draftEstimate.totalUnits === 1 ? 'item' : 'items'} in list
              </span>
              <span>
                Est. running total from{' '}
                <strong className="gb-price text-[var(--gb-text)]">
                  {formatZar(draftEstimate.total)}
                </strong>
              </span>
            </div>
          )
        )}
        <button
          type="button"
          onClick={onFindBestPrices}
          className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-[var(--gb-brand)] px-6 py-3 text-base font-semibold text-white shadow-sm hover:bg-[var(--gb-brand-hover)] active:scale-[0.99] transition-all"
        >
          <span>{t(language, 'find_best_prices')}</span>
          <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
        </button>
      </div>

      <DraftMatchPickerSheet
        open={Boolean(pickerLabel)}
        label={pickerLabel ?? ''}
        match={
          pickerLabel
            ? draftMatchMap?.get(normalizeDraftPriceKey(pickerLabel)) ?? null
            : null
        }
        onSelect={(productId) => {
          if (pickerLabel && onChangeDraftMatch) {
            onChangeDraftMatch(pickerLabel, productId);
          }
        }}
        onClose={() => setPickerLabel(null)}
      />
    </div>
  );
}
