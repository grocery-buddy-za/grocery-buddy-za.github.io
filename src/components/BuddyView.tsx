import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  BellRing,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  ExternalLink,
  Link2,
  ListChecks,
  MapPin,
  Mic,
  Minus,
  Pencil,
  Plus,
  RotateCcw,
  ScanBarcode,
  Search,
  ShoppingCart,
  SlidersHorizontal,
  Sparkles,
  Split,
  Store,
  Trash2,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {QUICK_PRESETS} from '../data/categories';
import {
  formatZar,
  formatZarWhole,
  getShopFreshness,
  getShopInfo,
  getStoreLoyaltyProgram,
} from '../lib/format';
import {t} from '../lib/i18n';
import {computeBasketSplit, findWatchlistMatches} from '../lib/insights';
import {
  buildDraftPriceMapFromLabels,
  computeDraftBasketEstimate,
  type DraftItem,
  draftToSearchString,
  formatDraftItemDisplay,
  getDraftItemUnitPrice,
  makeDraftId,
  needsToDraft,
  parseListTextToDraft,
} from '../lib/basketEstimate';
import {
  computeProductCostForQty,
  formatEffectiveUnitPrice,
  getEffectivePrice,
  getMultiBuyNudge,
  getNeedSizeMismatches,
  getSingleUnitPrice,
  searchSingleItemComparison,
  sortSingleComparisonResult,
  type SingleComparisonSortMode,
} from '../lib/matcher';
import {buildCompressedListShareUrl} from '../lib/offlineDb';
import {TRAVEL_DELIVERY_PRESETS} from '../lib/saShopper';
import {parseShoppingList, type ListItem} from '../lib/voiceListParser';
import {
  getSpeechRecognitionCtor,
  VoiceRecognitionController,
} from '../lib/voiceRecognition';
import {InfoTooltip} from './InfoTooltip';
import type {
  AppView,
  CatalogueMeta,
  CustomListItem,
  IndexedProduct,
  LanguageCode,
  ListNeed,
  LoyaltyCardKey,
  SavedList,
  ShopComparisonRow,
  ShopKey,
  ShopMode,
  SubstituteSuggestion,
  WatchedItem,
} from '../types/grocery';
import {ItemTile} from './ItemTile';
import {NearbyStoresCard} from './NearbyStoresCard';
import {ShopLogo} from './ShopLogo';
import {CompareRowSkeleton} from './ViewSkeleton';
import {VoiceConfirmationDialog} from './VoiceConfirmationDialog';

interface BuddyViewProps {
  language: LanguageCode;
  budget: number;
  onBudgetChange: (next: number) => void;
  spent: number;
  needs: ListNeed[];
  mode: ShopMode;
  order: Record<string, number>;
  customItems: CustomListItem[];
  ownedCards: LoyaltyCardKey[];
  onToggleCard: (card: LoyaltyCardKey) => void;
  costPerExtraStore: number;
  onCostPerExtraStoreChange: (next: number) => void;
  savedLists: SavedList[];
  activeListId: string;
  onSelectSavedList: (id: string) => void;
  onCreateSavedList: (name: string) => void;
  onRenameSavedList: (id: string, name: string) => void;
  onDeleteSavedList: (id: string) => void;
  onApplySubstitute: (needId: string, substituteProduct: IndexedProduct) => void;
  onApplyStoreWithSubstitutes: (
    store: ShopKey,
    substitutes: SubstituteSuggestion[]
  ) => void;
  onUpdateNeedQty: (needId: string, delta: number) => void;
  onOpenBarcodeScanner: () => void;
  mapsApiKey: string;
  mapsQuotaExceeded: boolean;
  onSelectMode: (mode: ShopMode) => void;
  comparison: {mixTotal: number; rows: ShopComparisonRow[]};
  byId: Map<string, IndexedProduct>;
  catalogue: IndexedProduct[];
  orderCount: number;
  catalogueMeta: CatalogueMeta | null;
  watchedItems: WatchedItem[];
  familyCode: string | null;
  onAddWatchQuery: (query: string, targetPrice?: number) => void;
  onRemoveWatchId: (id: string) => void;
  onOpenFamilySync: () => void;
  onSearchList: (rawText: string, append: boolean) => {
    matched: number;
    missed: string[];
  };
  onQuickAddProduct: (prod: IndexedProduct) => void;
  onSyncOrderFromNeeds: () => void;
  onSmartFill: () => {
    total: number;
    dropped: number;
    downsized?: number;
    swapped?: number;
  };
  onClearList: () => void;
  onNavigate: (view: AppView) => void;
  onOpenProduct: (id: string) => void;
  onOpenHowItWorks?: () => void;
  onNotify: (msg: string) => void;
  singleQuery: string;
  onSingleQueryChange: (next: string) => void;
  quickSearchNonce: number;
  catalogueStatus?: 'loading' | 'ready' | 'error';
  catalogueWarning?: string | null;
  onRetryLoad?: () => void;
}

type BuddyStep = 'welcome' | 'build' | 'results';

const LOYALTY_CARDS: Array<{
  key: LoyaltyCardKey;
  label: string;
  storeHint: string;
  activeClass: string;
}> = [
  {
    key: 'xtra',
    label: 'Xtra Savings',
    storeHint: 'Checkers & Shoprite',
    activeClass:
      'bg-teal-100/80 dark:bg-teal-950/50 text-teal-800 dark:text-teal-300',
  },
  {
    key: 'smart_shopper',
    label: 'Smart Shopper',
    storeHint: 'Pick n Pay',
    activeClass:
      'bg-blue-100/80 dark:bg-blue-950/50 text-blue-800 dark:text-blue-300',
  },
  {
    key: 'wrewards',
    label: 'WRewards',
    storeHint: 'Woolworths',
    activeClass:
      'bg-zinc-200/90 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100',
  },
  {
    key: 'mcard',
    label: 'Makro mCard',
    storeHint: 'Makro',
    activeClass:
      'bg-sky-100/80 dark:bg-sky-950/50 text-sky-800 dark:text-sky-300',
  },
  {
    key: 'better_rewards',
    label: 'Better Rewards',
    storeHint: 'Dis-Chem',
    activeClass:
      'bg-emerald-100/80 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300',
  },
  {
    key: 'clubcard',
    label: 'ClubCard',
    storeHint: 'Clicks',
    activeClass:
      'bg-indigo-100/80 dark:bg-indigo-950/50 text-indigo-800 dark:text-indigo-300',
  },
];

const BUDGET_TIERS = [
  {amount: 500, tag: 'Tight', label: formatZarWhole(500)},
  {amount: 1000, tag: 'Mid', label: formatZarWhole(1000)},
  {amount: 1500, tag: 'Family', label: formatZarWhole(1500)},
  {amount: 2500, tag: 'Stock-up', label: formatZarWhole(2500)},
] as const;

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

const COMMON_SA_SUGGESTIONS = [
  'Albany white bread 700g',
  'Albany brown bread 700g',
  '2l full cream milk',
  '6x1l long life milk',
  '18 large eggs',
  '30 eggs',
  '5kg maize meal',
  '2kg rice',
  'cooking oil 2l',
  'Koo baked beans',
  'butter 500g',
  'Rama margarine 500g',
  'cheddar cheese',
  'chicken portions',
  'beef mince',
  'boerewors',
  'peanut butter',
  '2.5kg white sugar',
  'tea bags',
  'instant coffee',
  '2kg washing powder',
  'Sunlight dishwashing liquid',
  '18 toilet rolls',
  'toothpaste',
  'potatoes',
  'onions',
  'tomatoes',
  'bananas',
  'apples',
  'Coca-Cola 2L',
];

const SINGLE_ITEM_EXAMPLES = [
  '2l milk',
  'bread',
  '30 eggs',
  'cooking oil',
];

const DEFAULT_STARTER_PRESET_ID = 'weekly-basics';
const BUDDY_DRAFT_STORAGE_KEY = 'gb_za_buddy_draft_v2';

export function BuddyView({
  language,
  budget,
  onBudgetChange,
  spent,
  needs,
  mode,
  order,
  customItems,
  ownedCards,
  onToggleCard,
  costPerExtraStore,
  onCostPerExtraStoreChange,
  savedLists,
  activeListId,
  onSelectSavedList,
  onCreateSavedList,
  onRenameSavedList,
  onDeleteSavedList,
  onApplySubstitute,
  onApplyStoreWithSubstitutes,
  onUpdateNeedQty,
  onOpenBarcodeScanner,
  mapsApiKey,
  mapsQuotaExceeded,
  onSelectMode,
  comparison,
  byId,
  catalogue,
  orderCount,
  catalogueMeta,
  watchedItems,
  familyCode,
  onAddWatchQuery,
  onRemoveWatchId,
  onOpenFamilySync,
  onSearchList,
  onQuickAddProduct,
  onSyncOrderFromNeeds,
  onSmartFill,
  onClearList,
  onNavigate,
  onOpenProduct,
  onOpenHowItWorks,
  onNotify,
  singleQuery,
  onSingleQueryChange,
  quickSearchNonce,
  catalogueStatus = 'ready',
  catalogueWarning = null,
  onRetryLoad,
}: BuddyViewProps) {
  const [step, setStep] = useState<BuddyStep>(() =>
    needs.length > 0 ? 'results' : 'welcome'
  );
  const [draftItems, setDraftItems] = useState<DraftItem[]>(() => {
    if (needs.length > 0) return needsToDraft(needs);
    try {
      const raw = window.sessionStorage.getItem(BUDDY_DRAFT_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as DraftItem[];
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore storage errors
    }
    return [];
  });
  const [activePresetId, setActivePresetId] = useState<string | null>(null);
  const [itemInput, setItemInput] = useState('');
  const [showSuggestions, setShowSuggestions] = useState(false);

  // Progressive disclosure drawers on Results
  const [showSplitDetails, setShowSplitDetails] = useState(false);
  const [showPreferences, setShowPreferences] = useState(false);
  const [showSavedLists, setShowSavedLists] = useState(false);
  const [showQuickCheck, setShowQuickCheck] = useState(() =>
    Boolean(singleQuery.trim())
  );
  const [showMoreTools, setShowMoreTools] = useState(false);
  const [expandedStores, setExpandedStores] = useState<Record<string, boolean>>({});
  const [singleSortBy, setSingleSortBy] =
    useState<SingleComparisonSortMode>('price');

  useEffect(() => {
    setExpandedStores({});
  }, [singleQuery]);

  const [watchQuery, setWatchQuery] = useState('');
  const [watchTarget, setWatchTarget] = useState('');
  const [showNewListForm, setShowNewListForm] = useState(false);
  const [newListName, setNewListName] = useState('');
  const [editingListId, setEditingListId] = useState<string | null>(null);
  const [editingListName, setEditingListName] = useState('');
  const [shareUrl, setShareUrl] = useState('');
  const [copiedShareLink, setCopiedShareLink] = useState(false);
  const [lastSummary, setLastSummary] = useState<{
    matched: number;
    missed: string[];
    note?: string;
  } | null>(null);

  const [isVoiceListening, setIsVoiceListening] = useState(false);
  const [voiceLiveTranscript, setVoiceLiveTranscript] = useState('');
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [voiceConfirmOpen, setVoiceConfirmOpen] = useState(false);
  const [voiceConfirmItems, setVoiceConfirmItems] = useState<ListItem[]>([]);
  const [isVoiceSupported] = useState<boolean>(() =>
    Boolean(getSpeechRecognitionCtor())
  );

  const buildInputRef = useRef<HTMLInputElement | null>(null);
  const quickItemRef = useRef<HTMLElement | null>(null);
  const prevNeedsCountRef = useRef(needs.length);
  const voiceControllerRef = useRef<VoiceRecognitionController | null>(null);
  const voiceModeRef = useRef<'fresh' | 'append'>('fresh');
  const catalogueRef = useRef(catalogue);
  catalogueRef.current = catalogue;

  // Release voice recognizer cleanly on unmount or when leaving the build screen
  useEffect(() => {
    return () => {
      voiceControllerRef.current?.release();
      voiceControllerRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (step !== 'build' && voiceControllerRef.current?.active) {
      voiceControllerRef.current.stop();
    }
  }, [step]);

  // Sync step automatically if needs arrive externally (family sync / shared link / meal plan)
  useEffect(() => {
    const prev = prevNeedsCountRef.current;
    prevNeedsCountRef.current = needs.length;
    if (prev === 0 && needs.length > 0 && step === 'welcome') {
      setDraftItems(needsToDraft(needs));
      setStep('results');
    }
  }, [needs, step]);

  // Persist draft items cleanly in session storage
  useEffect(() => {
    try {
      window.sessionStorage.setItem(
        BUDDY_DRAFT_STORAGE_KEY,
        JSON.stringify(draftItems)
      );
    } catch {
      // ignore storage errors
    }
  }, [draftItems]);

  // Open quick 1-item check when triggered via barcode/pantry shortcut
  useEffect(() => {
    if (quickSearchNonce <= 0) return;
    setShowQuickCheck(true);
    requestAnimationFrame(() => {
      quickItemRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });
    });
  }, [quickSearchNonce]);

  const activeListName = useMemo(
    () => savedLists.find((l) => l.id === activeListId)?.name || 'My List',
    [savedLists, activeListId]
  );

  // Ordered starter presets putting SA Weekly Basics first
  const orderedPresets = useMemo(() => {
    const weekly = QUICK_PRESETS.find((p) => p.id === DEFAULT_STARTER_PRESET_ID);
    const rest = QUICK_PRESETS.filter((p) => p.id !== DEFAULT_STARTER_PRESET_ID);
    return weekly ? [weekly, ...rest] : QUICK_PRESETS;
  }, []);

  // Autocomplete suggestions for mobile-friendly item entry
  const itemSuggestions = useMemo(() => {
    const q = itemInput.trim().toLowerCase();
    if (q.length < 2) return [];
    const existing = new Set(draftItems.map((d) => d.label.toLowerCase()));
    const results: string[] = [];
    const seen = new Set<string>();

    for (const staple of COMMON_SA_SUGGESTIONS) {
      const low = staple.toLowerCase();
      if (low.includes(q) && !existing.has(low) && !seen.has(low)) {
        seen.add(low);
        results.push(staple);
        if (results.length >= 4) break;
      }
    }

    if (results.length < 6) {
      for (const prod of catalogue) {
        if (prod.lowerName.includes(q)) {
          const clean = prod.name.trim();
          const low = clean.toLowerCase();
          if (!existing.has(low) && !seen.has(low)) {
            seen.add(low);
            results.push(clean);
            if (results.length >= 6) break;
          }
        }
      }
    }
    return results;
  }, [itemInput, draftItems, catalogue]);

  const hasShareableItems =
    needs.length > 0 || customItems.length > 0 || draftItems.length > 0;

  useEffect(() => {
    let cancelled = false;
    if (!hasShareableItems) {
      setShareUrl('');
      return;
    }
    const rawDraft =
      needs.length === 0 ? draftToSearchString(draftItems) : undefined;
    void buildCompressedListShareUrl({
      listName: activeListName,
      budget,
      mode,
      needs,
      order,
      customItems,
      rawText: rawDraft,
    }).then((url) => {
      if (!cancelled) setShareUrl(url);
    });
    return () => {
      cancelled = true;
    };
  }, [
    activeListName,
    budget,
    customItems,
    draftItems,
    hasShareableItems,
    mode,
    needs,
    order,
  ]);

  const handleCopyShareableLink = useCallback(async () => {
    if (!hasShareableItems) {
      onNotify('Add at least one item to your grocery list first.');
      return;
    }
    try {
      const rawDraft =
        needs.length === 0 ? draftToSearchString(draftItems) : undefined;
      const url =
        shareUrl ||
        (await buildCompressedListShareUrl({
          listName: activeListName,
          budget,
          mode,
          needs,
          order,
          customItems,
          rawText: rawDraft,
        }));
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
      } else {
        const el = document.createElement('textarea');
        el.value = url;
        el.setAttribute('readonly', '');
        el.style.position = 'fixed';
        el.style.opacity = '0';
        document.body.appendChild(el);
        el.select();
        document.execCommand('copy');
        document.body.removeChild(el);
      }
      setShareUrl(url);
      setCopiedShareLink(true);
      onNotify('Shareable link copied — paste it into WhatsApp!');
      window.setTimeout(() => setCopiedShareLink(false), 2400);
    } catch {
      onNotify('Could not copy link automatically. Please try again.');
    }
  }, [
    activeListName,
    budget,
    customItems,
    draftItems,
    hasShareableItems,
    mode,
    needs,
    onNotify,
    order,
    shareUrl,
  ]);

  const whatsappShareHref = useMemo(() => {
    if (!shareUrl) return '#';
    const itemCount = needs.length + customItems.length;
    const summaryLabel =
      itemCount > 0
        ? `${activeListName} (${itemCount} item${itemCount === 1 ? '' : 's'}${spent > 0 ? ` · est. ${formatZar(spent)}` : ''})`
        : activeListName;
    const text = `Check out my Grocery Buddy ZA list — ${summaryLabel}:\n${shareUrl}`;
    return `https://wa.me/?text=${encodeURIComponent(text)}`;
  }, [activeListName, customItems.length, needs.length, shareUrl, spent]);

  const remaining = budget - spent;
  const pct =
    budget > 0 ? Math.min(100, Math.round((spent / budget) * 100)) : 0;
  const overBudget = remaining < 0;

  const rawSingleResult = useMemo(
    () => searchSingleItemComparison(singleQuery, catalogue, ownedCards),
    [singleQuery, catalogue, ownedCards]
  );

  const singleResult = useMemo(
    () => sortSingleComparisonResult(rawSingleResult, singleSortBy, ownedCards),
    [rawSingleResult, singleSortBy, ownedCards]
  );

  const draftLabelSignature = useMemo(() => {
    const seen = new Set<string>();
    for (const item of draftItems) {
      const k = item.label.trim().toLowerCase();
      if (k) seen.add(k);
    }
    return [...seen].sort().join('\n');
  }, [draftItems]);

  const draftPriceMap = useMemo(() => {
    const labels = draftLabelSignature ? draftLabelSignature.split('\n') : [];
    return buildDraftPriceMapFromLabels(labels, catalogue, ownedCards);
  }, [draftLabelSignature, catalogue, ownedCards]);

  const draftEstimate = useMemo(
    () => computeDraftBasketEstimate(draftItems, draftPriceMap),
    [draftItems, draftPriceMap]
  );

  const bestSingleShop = useMemo(() => {
    return comparison.rows.find((r) => r.missing.length === 0) || null;
  }, [comparison.rows]);

  const bestOneStopWithSubs = useMemo(() => {
    const candidates = comparison.rows.filter(
      (r) => r.totalNeeds > 0 && r.substitutes.length >= r.missing.length
    );
    if (!candidates.length) return null;
    return [...candidates].sort(
      (a, b) => a.totalWithSubstitutes - b.totalWithSubstitutes
    )[0];
  }, [comparison.rows]);

  const primaryOneStop = bestSingleShop || bestOneStopWithSubs;

  const basketSplit = useMemo(
    () => computeBasketSplit(needs, byId, ownedCards, costPerExtraStore),
    [needs, byId, ownedCards, costPerExtraStore]
  );

  const watchlistMatches = useMemo(
    () =>
      findWatchlistMatches(watchedItems, catalogue, ownedCards, catalogueMeta),
    [watchedItems, catalogue, ownedCards, catalogueMeta]
  );

  // Draft item helpers for Step 2
  const addItemsToDraft = useCallback((rawText: string) => {
    const parsed = parseListTextToDraft(rawText);
    if (!parsed.length) return;
    setDraftItems((prev) => {
      const next = [...prev];
      for (const incoming of parsed) {
        const idx = next.findIndex(
          (x) => x.label.toLowerCase() === incoming.label.toLowerCase()
        );
        if (idx >= 0) {
          next[idx] = {
            ...next[idx],
            qty: Math.min(99, next[idx].qty + incoming.qty),
          };
        } else {
          next.push(incoming);
        }
      }
      return next;
    });
    setActivePresetId(null);
  }, []);

  const updateDraftQty = useCallback((id: string, delta: number) => {
    setDraftItems((prev) =>
      prev
        .map((item) =>
          item.id === id ? {...item, qty: item.qty + delta} : item
        )
        .filter((item) => item.qty > 0)
    );
    setActivePresetId(null);
  }, []);

  const removeDraftItem = useCallback((id: string) => {
    setDraftItems((prev) => prev.filter((item) => item.id !== id));
    setActivePresetId(null);
  }, []);

  const ensureVoiceController = useCallback(() => {
    if (!voiceControllerRef.current) {
      voiceControllerRef.current = new VoiceRecognitionController({
        onStart: () => {
          setIsVoiceListening(true);
          setVoiceError(null);
          setVoiceLiveTranscript('');
        },
        onPartialResult: (partial) => {
          setVoiceLiveTranscript(partial);
        },
        onFinalTranscript: (transcript) => {
          const parsed = parseShoppingList(transcript, catalogueRef.current);
          if (parsed.length === 0) {
            setVoiceError(
              `Didn't catch any grocery items in "${transcript}". Please try again or type your items.`
            );
            return;
          }

          setVoiceError(null);
          if (voiceModeRef.current === 'append') {
            setVoiceConfirmItems((prev) => {
              const merged = [...prev];
              for (const add of parsed) {
                const idx = merged.findIndex(
                  (existing) =>
                    existing.name.trim().toLowerCase() ===
                      add.name.trim().toLowerCase() &&
                    (existing.unit || '') === (add.unit || '')
                );
                if (idx >= 0) {
                  const nextQty = Math.min(
                    99,
                    merged[idx].quantity + add.quantity
                  );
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
              return merged;
            });
          } else {
            setVoiceConfirmItems(parsed);
          }
          setVoiceConfirmOpen(true);
        },
        onError: (_code, friendlyMessage) => {
          setIsVoiceListening(false);
          setVoiceLiveTranscript('');
          setVoiceError(friendlyMessage);
        },
        onEnd: () => {
          setIsVoiceListening(false);
          setVoiceLiveTranscript('');
        },
      });
    }
    return voiceControllerRef.current;
  }, []);

  const handleToggleVoiceListening = useCallback(() => {
    const controller = ensureVoiceController();
    if (controller.active || isVoiceListening) {
      controller.stop();
      return;
    }
    voiceModeRef.current = 'fresh';
    setVoiceError(null);
    controller.start();
  }, [ensureVoiceController, isVoiceListening]);

  const handleVoiceTryAgain = useCallback(() => {
    const controller = ensureVoiceController();
    if (controller.active) {
      controller.stop();
    }
    setVoiceConfirmOpen(false);
    setVoiceConfirmItems([]);
    setVoiceError(null);
    voiceModeRef.current = 'fresh';
    controller.start();
  }, [ensureVoiceController]);

  const handleVoiceSpeakMore = useCallback(() => {
    const controller = ensureVoiceController();
    if (controller.active) {
      controller.stop();
      return;
    }
    setVoiceError(null);
    voiceModeRef.current = 'append';
    controller.start();
  }, [ensureVoiceController]);

  const handleStopVoice = useCallback(() => {
    voiceControllerRef.current?.stop();
  }, []);

  const handleConfirmVoiceItems = useCallback(
    (confirmed: ListItem[]) => {
      if (confirmed.length === 0) return;
      setDraftItems((prev) => {
        const next = [...prev];
        confirmed.forEach((incoming, i) => {
          const cleanLabel = incoming.name.trim();
          if (!cleanLabel) return;
          const idx = next.findIndex(
            (x) => x.label.toLowerCase() === cleanLabel.toLowerCase()
          );
          if (idx >= 0) {
            next[idx] = {
              ...next[idx],
              qty: Math.min(99, next[idx].qty + incoming.quantity),
              isCustom: next[idx].isCustom ?? incoming.isCustom,
            };
          } else {
            next.push({
              id: makeDraftId(`v${i}`),
              label: cleanLabel,
              qty: Math.max(1, Math.min(99, incoming.quantity)),
              isCustom: incoming.isCustom,
            });
          }
        });
        return next;
      });
      setActivePresetId(null);
      setVoiceConfirmOpen(false);
      setVoiceConfirmItems([]);
      setVoiceError(null);
      onNotify(
        `Added ${confirmed.length} voice ${confirmed.length === 1 ? 'item' : 'items'} to your list`
      );
    },
    [onNotify]
  );

  const selectStarterPreset = useCallback(
    (presetId: string) => {
      const preset = QUICK_PRESETS.find((p) => p.id === presetId);
      if (!preset) return;
      setActivePresetId(preset.id);
      setDraftItems(parseListTextToDraft(preset.text));
      if (preset.id === 'r500-month' && budget > 500) {
        onBudgetChange(500);
      }
    },
    [budget, onBudgetChange]
  );

  const handleStartWithQuickList = () => {
    const defaultPreset =
      QUICK_PRESETS.find((p) => p.id === DEFAULT_STARTER_PRESET_ID) ||
      QUICK_PRESETS[0];
    if (defaultPreset) {
      setActivePresetId(defaultPreset.id);
      setDraftItems(parseListTextToDraft(defaultPreset.text));
    }
    setStep('build');
  };

  const handleStartBlankList = () => {
    setActivePresetId(null);
    setDraftItems([]);
    setStep('build');
    requestAnimationFrame(() => {
      buildInputRef.current?.focus();
    });
  };

  const handleStartWithVoice = () => {
    setActivePresetId(null);
    setStep('build');
    voiceModeRef.current = 'fresh';
    setVoiceError(null);
    ensureVoiceController().start();
  };

  const handleResultsVoiceStart = () => {
    setDraftItems(needsToDraft(needs));
    setStep('build');
    voiceModeRef.current = 'fresh';
    setVoiceError(null);
    ensureVoiceController().start();
  };

  const handleFindBestPrices = () => {
    let workingDraft = draftItems;
    const leftover = itemInput.trim();
    if (leftover) {
      const extra = parseListTextToDraft(leftover);
      if (extra.length > 0) {
        workingDraft = [...draftItems, ...extra];
        setDraftItems(workingDraft);
        setItemInput('');
        setShowSuggestions(false);
      }
    }

    if (workingDraft.length === 0) {
      if (needs.length > 0) {
        onSyncOrderFromNeeds();
        setStep('results');
        return;
      }
      onNotify('Add at least one item or pick a starter list first.');
      buildInputRef.current?.focus();
      return;
    }

    const queryText = draftToSearchString(workingDraft);
    const result = onSearchList(queryText, false);
    setLastSummary({
      matched: result.matched,
      missed: result.missed,
    });
    if (result.matched > 0) {
      setShowSplitDetails(false);
      setStep('results');
      window.scrollTo({top: 0, behavior: 'smooth'});
    } else {
      onNotify('No matches found — try simpler names like milk, bread, eggs.');
    }
  };

  const handleUseRecommendedPlan = () => {
    if (basketSplit.recommendedIsSplit && basketSplit.hasSplitBenefit) {
      onSelectMode('mix');
      onNotify(
        `Applied ${basketSplit.storeCountUsed}-store split to My Order`
      );
      onNavigate('order');
      return;
    }
    if (primaryOneStop) {
      if (primaryOneStop.substitutes.length > 0) {
        onApplyStoreWithSubstitutes(
          primaryOneStop.store,
          primaryOneStop.substitutes
        );
      } else {
        onSelectMode(primaryOneStop.store);
      }
      onNotify(`Loaded ${primaryOneStop.label} plan into My Order`);
      onNavigate('order');
      return;
    }
    onSelectMode('mix');
    onNavigate('order');
  };

  const handleSmartFillClick = () => {
    if (!needs.length) {
      onNotify('Build a shopping list first.');
      return;
    }
    if (budget <= 0) {
      onNotify('Set a budget above R0 first.');
      return;
    }
    const res = onSmartFill();
    const left = budget - res.total;
    const tweaks: string[] = [];
    if (res.downsized && res.downsized > 0) {
      tweaks.push(`${res.downsized} downsized`);
    }
    if (res.swapped && res.swapped > 0) {
      tweaks.push(`${res.swapped} swapped`);
    }
    if (res.dropped > 0) {
      tweaks.push(`${res.dropped} removed`);
    }
    const tweakSuffix = tweaks.length ? ` (${tweaks.join(', ')})` : '';
    setLastSummary({
      matched: Math.max(0, needs.length - res.dropped),
      missed: [],
      note:
        left >= 0
          ? `Fit ${needs.length - res.dropped} items within budget (${formatZar(left)} left)${tweakSuffix}.`
          : `Lowest compatible prices total ${formatZar(res.total)}${tweakSuffix}.`,
    });
  };

  const handleClearEverything = () => {
    onClearList();
    setDraftItems([]);
    setActivePresetId(null);
    setItemInput('');
    setLastSummary(null);
    setShowSplitDetails(false);
    setShowPreferences(false);
    try {
      window.sessionStorage.removeItem(BUDDY_DRAFT_STORAGE_KEY);
    } catch {
      // ignore
    }
    setStep('build');
  };

  return (
    <div className="space-y-5 min-w-0 max-w-full">
      {/* ============================================================
          STEP 1: FIRST-TIME WELCOME (Instant Compare + Basket Builder)
      ============================================================ */}
      {step === 'welcome' && (
        <section
          aria-labelledby="compare-welcome-title"
          className="rounded-3xl bg-white dark:bg-zinc-900 px-5 py-7 sm:px-10 sm:py-10 shadow-[0_2px_16px_rgba(15,23,42,0.05)] dark:shadow-none"
        >
          <div className="mx-auto max-w-xl text-center space-y-5">
            <div className="space-y-2.5">
              <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                Checkers · Pick n Pay · Shoprite · Woolworths · Makro · Dis-Chem · Clicks
              </p>
              <h1
                id="compare-welcome-title"
                className="font-display text-2xl sm:text-4xl font-bold tracking-tight text-balance text-zinc-900 dark:text-white"
              >
                Find the cheapest basket in seconds
              </h1>
              <p className="mx-auto max-w-md text-sm sm:text-base text-zinc-600 dark:text-zinc-300 leading-relaxed">
                Compare {catalogue.length.toLocaleString('en-ZA')} weekly
                specials across SA supermarkets — works offline during load-shedding.
              </p>
            </div>

            <div className="space-y-3 pt-1">
              <button
                type="button"
                onClick={handleStartWithQuickList}
                className="inline-flex min-h-[52px] w-full sm:w-auto sm:min-w-[280px] items-center justify-center gap-2 rounded-2xl bg-orange-600 px-7 py-3.5 text-sm sm:text-base font-semibold text-white shadow-sm hover:bg-orange-700 active:scale-[0.99] transition-all"
              >
                <span>Start with a quick list</span>
                <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
              </button>

              <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 pt-1 text-xs sm:text-sm">
                {isVoiceSupported && (
                  <button
                    type="button"
                    onClick={handleStartWithVoice}
                    className="inline-flex min-h-[48px] items-center gap-1.5 font-semibold text-orange-700 dark:text-orange-300 hover:text-orange-800 dark:hover:text-orange-200 underline-offset-4 hover:underline"
                  >
                    <Mic className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Speak your list</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleStartBlankList}
                  className="min-h-[48px] font-medium text-zinc-600 dark:text-zinc-300 hover:text-orange-700 dark:hover:text-orange-300 underline-offset-4 hover:underline"
                >
                  Build my own list
                </button>
                {onOpenHowItWorks && (
                  <button
                    type="button"
                    onClick={onOpenHowItWorks}
                    className="min-h-[48px] font-medium text-zinc-600 dark:text-zinc-300 hover:text-orange-700 dark:hover:text-orange-300 underline-offset-4 hover:underline"
                  >
                    How it works
                  </button>
                )}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* ============================================================
          STEP 2: BUILD YOUR GROCERY LIST (Focused, Low Friction)
      ============================================================ */}
      {step === 'build' && (
        <div className="mx-auto max-w-3xl space-y-4">
          <section
            aria-labelledby="build-list-heading"
            className="rounded-3xl bg-white dark:bg-zinc-900 p-5 sm:p-7 shadow-[0_2px_16px_rgba(15,23,42,0.05)] dark:shadow-none space-y-6"
          >
            {/* Step header */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                {needs.length === 0 ? (
                  <button
                    type="button"
                    onClick={() => setStep('welcome')}
                    aria-label="Back to welcome"
                    className="flex h-11 w-11 items-center justify-center rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200/80 dark:hover:bg-zinc-700"
                  >
                    <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setStep('results')}
                    className="inline-flex min-h-[44px] items-center gap-1 rounded-xl bg-zinc-100 dark:bg-zinc-800 px-3 text-xs font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200/80 dark:hover:bg-zinc-700"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Results</span>
                  </button>
                )}
                <div>
                  <h1
                    id="build-list-heading"
                    className="font-display text-lg sm:text-2xl font-bold tracking-tight text-zinc-900 dark:text-white"
                  >
                    Build your grocery list
                  </h1>
                  <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400">
                    Review &amp; edit before you shop
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowSavedLists((v) => !v)}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 px-3 text-xs font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200/80 dark:hover:bg-zinc-700 whitespace-nowrap"
                >
                  <ListChecks className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Saved ({savedLists.length})</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenFamilySync}
                  aria-label={t(language, 'family_share_btn')}
                  className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 px-3 text-xs font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200/80 dark:hover:bg-zinc-700 whitespace-nowrap"
                >
                  <Users
                    className="h-3.5 w-3.5 text-orange-700 dark:text-orange-300"
                    aria-hidden="true"
                  />
                  <span className="hidden sm:inline">
                    {familyCode ? familyCode : 'Family'}
                  </span>
                </button>
              </div>
            </div>

            {/* Optional Saved Lists Switcher (tucked cleanly when closed) */}
            {showSavedLists && (
              <div className="rounded-xl bg-zinc-50 dark:bg-zinc-950/60 p-3 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    Saved lists ({savedLists.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowNewListForm((v) => !v)}
                    className="inline-flex min-h-[44px] items-center gap-1 rounded-xl bg-white dark:bg-zinc-900 px-3 text-xs font-semibold text-orange-700 dark:text-orange-300 shadow-[0_1px_2px_rgba(15,23,42,0.05)]"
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
                            className="h-8 w-32 rounded-lg bg-white dark:bg-zinc-900 px-2 text-xs text-zinc-900 dark:text-zinc-100 ring-2 ring-orange-500 focus:outline-none"
                          />
                          <button
                            type="submit"
                            aria-label="Save list name"
                            className="flex h-8 w-8 items-center justify-center rounded-lg bg-orange-700 text-white"
                          >
                            <Check className="h-3.5 w-3.5" />
                          </button>
                        </form>
                      );
                    }
                    return (
                      <div
                        key={lst.id}
                        className={`inline-flex items-center rounded-lg text-xs ${
                          active
                            ? 'bg-orange-100 dark:bg-orange-950/50 text-orange-800 dark:text-orange-200 font-semibold'
                            : 'bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 shadow-[0_1px_2px_rgba(15,23,42,0.05)]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            onSelectSavedList(lst.id);
                            setDraftItems(needsToDraft(lst.needs));
                            setActivePresetId(null);
                          }}
                          className="px-2.5 py-1.5 text-left truncate max-w-[140px]"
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
                              className="pr-1.5 text-zinc-500 hover:text-orange-700"
                            >
                              <Pencil className="h-3 w-3" />
                            </button>
                            {savedLists.length > 1 && (
                              <button
                                type="button"
                                onClick={() => onDeleteSavedList(lst.id)}
                                aria-label={`Delete ${lst.name}`}
                                className="pr-2 text-zinc-400 hover:text-red-600"
                              >
                                <X className="h-3 w-3" />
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
                      setDraftItems([]);
                      setActivePresetId(null);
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
                      className="h-9 flex-1 rounded-lg bg-white dark:bg-zinc-900 px-3 text-xs text-zinc-900 dark:text-zinc-100 focus:ring-2 focus:ring-orange-600 focus:outline-none"
                    />
                    <button
                      type="submit"
                      className="h-9 rounded-lg bg-orange-700 px-3.5 text-xs font-semibold text-white hover:bg-orange-800"
                    >
                      Create
                    </button>
                  </form>
                )}
              </div>
            )}

            {/* Single Unified Starter Packs */}
            <div className="space-y-2">
              <p className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                Starter lists
              </p>
              <div className="flex flex-wrap gap-2">
                {orderedPresets.map((preset) => {
                  const isSelected = activePresetId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => selectStarterPreset(preset.id)}
                      aria-pressed={isSelected}
                      className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                        isSelected
                          ? 'bg-orange-700 text-white shadow-xs'
                          : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 hover:bg-zinc-200/80 dark:hover:bg-zinc-700'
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

            {/* Interactive Item Input + Inline Voice Mic + Autocomplete + Barcode */}
            <div className="relative space-y-2">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!itemInput.trim()) return;
                  addItemsToDraft(itemInput);
                  setItemInput('');
                  setShowSuggestions(false);
                }}
                className="flex items-center gap-2"
              >
                <div className="relative flex-1 min-w-0">
                  <Search
                    className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400"
                    aria-hidden="true"
                  />
                  <input
                    ref={buildInputRef}
                    type="text"
                    value={itemInput}
                    onChange={(e) => {
                      setItemInput(e.target.value);
                      setShowSuggestions(true);
                    }}
                    onFocus={() => setShowSuggestions(true)}
                    onBlur={() => {
                      window.setTimeout(() => setShowSuggestions(false), 160);
                    }}
                    placeholder="Add item (milk, bread)"
                    aria-label="Add grocery items"
                    className="min-h-[46px] w-full rounded-xl bg-zinc-100/90 dark:bg-zinc-950 pl-10 pr-3 text-base sm:text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-orange-600/50 focus:bg-white dark:focus:bg-zinc-900"
                  />
                </div>

                {itemInput.trim().length > 0 && (
                  <button
                    type="submit"
                    className="inline-flex min-h-[46px] shrink-0 items-center gap-1 rounded-xl bg-zinc-900 dark:bg-zinc-100 px-3.5 text-xs font-semibold text-white dark:text-zinc-900 hover:bg-zinc-800 dark:hover:bg-zinc-200 whitespace-nowrap"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Add</span>
                  </button>
                )}

                {isVoiceSupported && (
                  <button
                    type="button"
                    onClick={handleToggleVoiceListening}
                    aria-label={
                      isVoiceListening && !voiceConfirmOpen
                        ? 'Stop listening'
                        : 'Speak shopping list'
                    }
                    aria-pressed={isVoiceListening && !voiceConfirmOpen}
                    className={`inline-flex min-h-[46px] shrink-0 items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-semibold transition-all whitespace-nowrap ${
                      isVoiceListening && !voiceConfirmOpen
                        ? 'bg-orange-600 text-white ring-4 ring-orange-600/20 shadow-sm'
                        : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 hover:bg-orange-50 dark:hover:bg-orange-950/45 hover:text-orange-800 dark:hover:text-orange-200'
                    }`}
                  >
                    <span
                      className={`inline-flex items-center justify-center ${
                        isVoiceListening && !voiceConfirmOpen
                          ? 'animate-pulse motion-reduce:animate-none'
                          : ''
                      }`}
                    >
                      <Mic className="h-4 w-4 shrink-0" aria-hidden="true" />
                    </span>
                    {isVoiceListening && !voiceConfirmOpen ? (
                      <span>Listening...</span>
                    ) : (
                      <span className="hidden md:inline">Voice</span>
                    )}
                  </button>
                )}

                <button
                  type="button"
                  onClick={onOpenBarcodeScanner}
                  aria-label="Scan barcode for 7-store price check"
                  className="inline-flex min-h-[48px] min-w-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-orange-50 dark:bg-orange-950/45 px-3 text-xs font-semibold text-orange-800 dark:text-orange-200 hover:bg-orange-100 dark:hover:bg-orange-950/70 whitespace-nowrap"
                >
                  <ScanBarcode className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="hidden md:inline">Scan</span>
                </button>
              </form>

              {/* Live Voice Listening Status + Partial Text */}
              {isVoiceListening && !voiceConfirmOpen && (
                <div
                  role="status"
                  aria-live="polite"
                  className="rounded-2xl bg-orange-50 dark:bg-orange-950/45 border border-orange-200/80 dark:border-orange-900/60 px-3.5 py-2.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex items-center gap-2.5">
                    <span className="relative flex h-2.5 w-2.5 shrink-0 items-center justify-center">
                      <span className="animate-ping motion-reduce:hidden absolute inline-flex h-full w-full rounded-full bg-orange-600 opacity-75" />
                      <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-orange-600" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-orange-800 dark:text-orange-200">
                        Listening...
                      </p>
                      <p className="truncate text-xs text-zinc-700 dark:text-zinc-200">
                        {voiceLiveTranscript ||
                          'Speak your items, e.g. "milk, bread, maize meal, Coke"'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleStopVoice}
                    className="min-h-[44px] shrink-0 rounded-xl bg-orange-600 px-3.5 text-xs font-semibold text-white hover:bg-orange-700"
                  >
                    Done
                  </button>
                </div>
              )}

              {/* Friendly Voice Error Banner */}
              {voiceError && !voiceConfirmOpen && (
                <div
                  role="alert"
                  className="rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-900/60 px-3.5 py-2.5 flex items-start justify-between gap-3"
                >
                  <p className="text-xs font-medium text-amber-900 dark:text-amber-200 leading-relaxed">
                    {voiceError}
                  </p>
                  <button
                    type="button"
                    onClick={() => setVoiceError(null)}
                    aria-label="Dismiss voice message"
                    className="flex h-11 w-11 -mr-2 -mt-2 shrink-0 items-center justify-center rounded-xl text-amber-700 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/50"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              )}

              {/* Live Autocomplete Suggestions */}
              {showSuggestions && itemSuggestions.length > 0 && (
                <div className="rounded-xl bg-zinc-50 dark:bg-zinc-950 p-1.5 shadow-md space-y-0.5">
                  {itemSuggestions.map((suggestion) => (
                    <button
                      key={suggestion}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        addItemsToDraft(suggestion);
                        setItemInput('');
                        setShowSuggestions(false);
                      }}
                      className="flex min-h-[40px] w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium text-zinc-800 dark:text-zinc-200 hover:bg-white dark:hover:bg-zinc-900"
                    >
                      <span className="truncate">{suggestion}</span>
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-orange-700 dark:text-orange-300 shrink-0">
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
              <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                Quick-add staples
              </p>
              <div className="flex items-center gap-1.5 overflow-x-auto sm:flex-wrap sm:overflow-visible scrollbar-none pb-0.5 pr-4">
                {QUICK_STAPLE_CHIPS.map((staple) => (
                  <button
                    key={staple}
                    type="button"
                    onClick={() => addItemsToDraft(staple)}
                    className="inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-xl bg-zinc-100/90 dark:bg-zinc-800/80 px-3 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-orange-50 dark:hover:bg-orange-950/40 hover:text-orange-800 dark:hover:text-orange-200 transition-colors whitespace-nowrap"
                  >
                    <Plus className="h-3 w-3 text-orange-700 dark:text-orange-300" aria-hidden="true" />
                    <span>{staple}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Spacious Airy Draft Items Checklist */}
            {draftItems.length > 0 && (
              <div className="pt-1 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
                  <div className="flex items-center gap-2">
                    <h2 className="text-sm font-bold text-zinc-900 dark:text-zinc-100 tabular-nums">
                      Your items ({draftItems.length})
                    </h2>
                    <button
                      type="button"
                      onClick={handleClearEverything}
                      className="inline-flex min-h-[44px] items-center gap-1 rounded-xl px-2.5 text-xs font-semibold text-zinc-500 hover:text-red-600 dark:text-zinc-400 dark:hover:text-red-400 transition-colors"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Clear</span>
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={handleFindBestPrices}
                    className="inline-flex sm:hidden min-h-[44px] items-center gap-1.5 rounded-xl bg-orange-600 px-3.5 text-xs font-semibold text-white hover:bg-orange-700 active:scale-[0.98] transition-all whitespace-nowrap"
                  >
                    <span>Compare prices</span>
                    <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  </button>
                </div>

                <ul
                  aria-label="Your grocery items"
                  className="divide-y divide-zinc-100 dark:divide-zinc-800/75"
                >
                  {draftItems.map((item) => {
                    const display = formatDraftItemDisplay(item.label);
                    const unitEst = getDraftItemUnitPrice(item.label, draftPriceMap);
                    return (
                      <li
                        key={item.id}
                        className="gb-fade-slide-in flex items-center justify-between gap-3 sm:gap-4 py-3.5 sm:py-4"
                      >
                        <div className="flex min-w-0 flex-1 items-center gap-3.5 sm:gap-4">
                          <ItemTile
                            name={display.title}
                            category={display.category}
                            size="md"
                            className="bg-zinc-100/85 dark:bg-zinc-800/75"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2 min-w-0">
                              <p className="line-clamp-2 leading-snug text-[15px] sm:text-base font-bold text-zinc-900 dark:text-zinc-100">
                                {display.title}
                              </p>
                              {item.isCustom && (
                                <span className="shrink-0 rounded-md bg-amber-100 dark:bg-amber-900/50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 dark:text-amber-200">
                                  Custom
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 truncate text-xs sm:text-[13px] font-medium text-zinc-500 dark:text-zinc-400 tabular-nums">
                              {display.subLabel}
                              {unitEst !== null && (
                                <span className="font-semibold text-emerald-700 dark:text-emerald-400">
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
                            className="inline-flex items-center overflow-hidden rounded-xl bg-white dark:bg-zinc-900 ring-1 ring-zinc-200 dark:ring-zinc-700 shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
                          >
                            <button
                              type="button"
                              onClick={() => updateDraftQty(item.id, -1)}
                              aria-label={`Decrease quantity of ${display.title}`}
                              className="flex h-11 w-11 items-center justify-center text-zinc-600 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 active:bg-zinc-100 transition-colors"
                            >
                              <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                            <span className="min-w-[28px] px-1 text-center font-mono text-xs sm:text-sm font-bold text-zinc-900 dark:text-zinc-100 tabular-nums select-none">
                              {item.qty}
                            </span>
                            <button
                              type="button"
                              onClick={() => updateDraftQty(item.id, 1)}
                              aria-label={`Increase quantity of ${display.title}`}
                              className="flex h-11 w-11 items-center justify-center text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 active:bg-zinc-100 transition-colors"
                            >
                              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </div>

                          <button
                            type="button"
                            onClick={() => removeDraftItem(item.id)}
                            aria-label={`Remove ${display.title}`}
                            className="flex h-11 w-11 items-center justify-center rounded-xl text-zinc-400 dark:text-zinc-500 hover:bg-red-50 dark:hover:bg-red-950/40 hover:text-red-600 dark:hover:text-red-400 transition-colors"
                          >
                            <X className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </section>

          {/* Primary Action Bar with Running Total (inline on mobile to keep sticky chrome <15%, sticky on sm+) */}
          <div className="sm:sticky sm:bottom-[74px] lg:bottom-4 z-20 rounded-2xl bg-white/95 dark:bg-zinc-900/95 backdrop-blur-md border border-zinc-200/80 dark:border-zinc-800/80 p-3 sm:p-2.5 shadow-[0_2px_14px_rgba(15,23,42,0.06)] sm:shadow-[0_-4px_20px_rgba(15,23,42,0.08)] dark:shadow-none space-y-2">
            {draftItems.length > 0 && draftEstimate.matchedCount > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 px-1 text-xs font-semibold text-zinc-600 dark:text-zinc-300 tabular-nums">
                <span>
                  {draftEstimate.totalUnits}{' '}
                  {draftEstimate.totalUnits === 1 ? 'item' : 'items'} in list
                </span>
                <span>
                  Est. running total from{' '}
                  <strong className="font-mono text-zinc-900 dark:text-white">
                    {formatZar(draftEstimate.total)}
                  </strong>
                </span>
              </div>
            )}
            <button
              type="button"
              onClick={handleFindBestPrices}
              className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-orange-600 px-6 py-3 text-base font-semibold text-white shadow-[0_8px_24px_rgba(158,11,56,0.28)] hover:bg-orange-700 active:scale-[0.99] transition-all"
            >
              <span>Find Best Prices</span>
              <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {/* ============================================================
          STEP 3: RESULTS (Clear Winner + Progressive Disclosure)
      ============================================================ */}
      {step === 'results' && (
        <>
          {/* Focal Winner Card */}
          <section
            aria-labelledby="results-winner-heading"
            className="rounded-3xl bg-white dark:bg-zinc-900 p-5 sm:p-7 shadow-[0_2px_16px_rgba(15,23,42,0.05)] dark:shadow-none space-y-5"
          >
            {/* Header metadata + Edit list */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs sm:text-sm font-medium text-zinc-500 dark:text-zinc-400 tabular-nums">
                Your list: <span className="font-semibold text-zinc-800 dark:text-zinc-200">{activeListName}</span> · {needs.length}{' '}
                {needs.length === 1 ? 'item' : 'items'}
              </p>
              <div className="flex items-center gap-2">
                {isVoiceSupported && (
                  <button
                    type="button"
                    onClick={handleResultsVoiceStart}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-orange-50 dark:bg-orange-950/45 px-3 text-xs font-semibold text-orange-800 dark:text-orange-200 hover:bg-orange-100 dark:hover:bg-orange-950/70 whitespace-nowrap"
                  >
                    <Mic className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Speak list</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setDraftItems(needsToDraft(needs));
                    setStep('build');
                  }}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 px-3.5 text-xs font-semibold text-zinc-800 dark:text-zinc-200 hover:bg-zinc-200/80 dark:hover:bg-zinc-700 whitespace-nowrap"
                >
                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Edit list</span>
                </button>
              </div>
            </div>

            {needs.length === 0 ? (
              <div className="rounded-2xl bg-zinc-50 dark:bg-zinc-950/50 p-6 text-center space-y-3">
                <p className="text-sm font-semibold text-zinc-800 dark:text-zinc-200">
                  Your grocery list is empty right now
                </p>
                <button
                  type="button"
                  onClick={handleStartWithQuickList}
                  className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-orange-600 px-5 text-sm font-semibold text-white hover:bg-orange-700"
                >
                  <span>Start with a quick list</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            ) : catalogueStatus === 'loading' && catalogue.length <= 30 ? (
              <CompareRowSkeleton />
            ) : (
              <>
                {/* Main Reconciled Answer: Cheapest Store + Running Total */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                  <div className="sm:col-span-7 rounded-2xl bg-emerald-50/85 dark:bg-emerald-950/35 border border-emerald-200/70 dark:border-emerald-900/50 p-4 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center rounded-md bg-emerald-700 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                        Cheapest store for whole basket
                      </span>
                      {primaryOneStop && (
                        <span className="text-[11px] font-medium text-emerald-800 dark:text-emerald-300">
                          {getShopFreshness(catalogueMeta?.shops[primaryOneStop.store]).label}
                        </span>
                      )}
                    </div>
                    {primaryOneStop ? (
                      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 pt-1">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <ShopLogo store={primaryOneStop.store} size="md" />
                          <div className="min-w-0">
                            <h1
                              id="results-winner-heading"
                              className="font-display text-lg sm:text-2xl font-bold tracking-tight text-zinc-900 dark:text-white leading-tight"
                            >
                              {primaryOneStop.label}
                            </h1>
                            <p className="text-xs font-medium text-zinc-600 dark:text-zinc-300">
                              {bestSingleShop
                                ? `All ${bestSingleShop.totalNeeds} items stocked`
                                : `Includes ${primaryOneStop.substitutes.length} auto-substitute${primaryOneStop.substitutes.length === 1 ? '' : 's'}`}
                            </p>
                          </div>
                        </div>
                        <p className="font-mono text-2xl font-bold text-zinc-900 dark:text-white tabular-nums shrink-0 ml-auto">
                          {formatZar(
                            bestSingleShop
                              ? bestSingleShop.total
                              : primaryOneStop.totalWithSubstitutes
                          )}
                        </p>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between gap-3 pt-1">
                        <div>
                          <h1
                            id="results-winner-heading"
                            className="font-display text-xl sm:text-2xl font-bold tracking-tight text-zinc-900 dark:text-white"
                          >
                            Split across {basketSplit.storeCountUsed} stores
                          </h1>
                          <p className="text-xs text-zinc-600 dark:text-zinc-300">
                            Best combined total across stores
                          </p>
                        </div>
                        <p className="font-mono text-2xl font-bold text-zinc-900 dark:text-white tabular-nums shrink-0">
                          {formatZar(basketSplit.splitTotal)}
                        </p>
                      </div>
                    )}
                  </div>

                  <div className="sm:col-span-5 rounded-2xl bg-zinc-50 dark:bg-zinc-950/60 border border-zinc-200/70 dark:border-zinc-800 p-4 flex flex-col justify-between">
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                        Running total ({needs.length}{' '}
                        {needs.length === 1 ? 'item' : 'items'})
                      </p>
                      <p className="mt-1 font-mono text-2xl sm:text-3xl font-bold text-zinc-900 dark:text-white tabular-nums">
                        {formatZar(spent)}
                      </p>
                    </div>
                    <div className="space-y-1 mt-1.5">
                      <p
                        className={`text-xs font-semibold tabular-nums ${
                          overBudget && budget > 0
                            ? 'text-amber-700 dark:text-amber-300'
                            : 'text-emerald-700 dark:text-emerald-400'
                        }`}
                      >
                        {budget > 0
                          ? overBudget
                            ? `${formatZar(Math.abs(remaining))} over R${budget} budget`
                            : `${formatZar(remaining)} left in budget`
                          : 'Live basket estimate'}
                      </p>
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                        Prices may vary by store or province
                      </p>
                    </div>
                  </div>
                </div>

                {/* Clear split comparison explanation */}
                <div className="space-y-2">
                  {needs.length > 1 && basketSplit.rawSavedVsBestSingle > 0 && (
                    <div className="space-y-2">
                      <p className="text-sm text-zinc-600 dark:text-zinc-300 tabular-nums">
                        {basketSplit.recommendedIsSplit ? (
                          <>
                            You could save{' '}
                            <strong className="font-semibold text-emerald-700 dark:text-emerald-400">
                              {formatZar(basketSplit.savedVsBestSingle)}
                            </strong>{' '}
                            by splitting across {basketSplit.storeCountUsed} stores (
                            {formatZar(basketSplit.splitTotal)} goods · net{' '}
                            <strong className="font-semibold text-emerald-700 dark:text-emerald-400">
                              {formatZar(basketSplit.netSavingVsBestSingle)}
                            </strong>{' '}
                            after {formatZarWhole(costPerExtraStore)}/extra stop)
                          </>
                        ) : (
                          <>
                            Staying at {basketSplit.bestSingleLabel} beats
                            splitting once you allow{' '}
                            {formatZarWhole(costPerExtraStore)} for an extra stop
                            (raw saving {formatZar(basketSplit.rawSavedVsBestSingle)}).
                          </>
                        )}
                      </p>
                      <div
                        className="flex flex-wrap items-center gap-1.5"
                        role="group"
                        aria-label="Extra store travel or delivery fee presets"
                      >
                        <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400 mr-0.5">
                          Extra stop fee:
                        </span>
                        {TRAVEL_DELIVERY_PRESETS.map((preset) => {
                          const active = costPerExtraStore === preset.amount;
                          return (
                            <button
                              key={preset.amount}
                              type="button"
                              aria-pressed={active}
                              title={`${preset.label} (${preset.hint} per extra store)`}
                              onClick={() =>
                                onCostPerExtraStoreChange(preset.amount)
                              }
                              className={`min-h-[44px] rounded-xl px-3 text-xs font-semibold transition-colors whitespace-nowrap tabular-nums ${
                                active
                                  ? 'bg-orange-600 text-white shadow-2xs'
                                  : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200 dark:hover:bg-zinc-700'
                              }`}
                            >
                              {preset.shortLabel}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {lastSummary?.note && (
                    <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                      {lastSummary.note}
                    </p>
                  )}

                  {lastSummary && lastSummary.missed.length > 0 && (
                    <p className="text-xs text-amber-800 dark:text-amber-300">
                      Not on special right now: {lastSummary.missed.join(', ')} (you
                      can add them manually in My Order).
                    </p>
                  )}

                  {overBudget && budget > 0 && (
                    <p className="text-xs font-medium text-amber-800 dark:text-amber-300 tabular-nums">
                      Cart estimate ({formatZar(spent)}) is{' '}
                      {formatZar(Math.abs(remaining))} over your{' '}
                      {formatZarWhole(budget)} budget — tap{' '}
                      <button
                        type="button"
                        onClick={() => setShowPreferences(true)}
                        className="font-semibold underline underline-offset-2"
                      >
                        Change budget or loyalty cards
                      </button>{' '}
                      to fit under limit.
                    </p>
                  )}
                </div>

                {/* Primary + Secondary CTAs */}
                <div className="flex flex-col gap-2.5 sm:flex-row">
                  <button
                    type="button"
                    onClick={handleUseRecommendedPlan}
                    className="flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded-2xl bg-orange-600 px-5 py-3 text-sm sm:text-base font-semibold text-white shadow-xs hover:bg-orange-700 active:scale-[0.99] transition-all whitespace-nowrap"
                  >
                    <ShoppingCart className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Use this plan</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowSplitDetails((v) => !v)}
                    aria-expanded={showSplitDetails}
                    className="flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded-2xl bg-zinc-100 dark:bg-zinc-800 px-5 py-3 text-sm font-semibold text-zinc-900 dark:text-zinc-100 hover:bg-zinc-200/80 dark:hover:bg-zinc-700 transition-colors whitespace-nowrap"
                  >
                    <span>
                      {showSplitDetails
                        ? 'Hide store breakdown'
                        : 'See split options'}
                    </span>
                    {showSplitDetails ? (
                      <ChevronUp className="h-4 w-4 shrink-0" aria-hidden="true" />
                    ) : (
                      <ChevronDown className="h-4 w-4 shrink-0" aria-hidden="true" />
                    )}
                  </button>
                </div>

                {/* Quiet Progressive-Disclosure Actions */}
                <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 pt-1 text-xs">
                  <button
                    type="button"
                    onClick={() => setShowPreferences((v) => !v)}
                    aria-expanded={showPreferences}
                    className="inline-flex min-h-[38px] items-center gap-1.5 font-semibold text-zinc-600 dark:text-zinc-300 hover:text-orange-700 dark:hover:text-orange-300"
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {showPreferences
                        ? 'Hide budget & loyalty cards'
                        : 'Change budget or loyalty cards'}
                    </span>
                  </button>

                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => void handleCopyShareableLink()}
                      className="inline-flex min-h-[36px] items-center gap-1 font-medium text-zinc-600 dark:text-zinc-300 hover:text-orange-700 dark:hover:text-orange-300"
                    >
                      {copiedShareLink ? (
                        <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                      ) : (
                        <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      <span>{copiedShareLink ? 'Copied!' : 'Copy link'}</span>
                    </button>

                    <a
                      href={whatsappShareHref}
                      target={shareUrl ? '_blank' : undefined}
                      rel={shareUrl ? 'noopener noreferrer' : undefined}
                      onClick={(e) => {
                        if (!shareUrl) {
                          e.preventDefault();
                          onNotify('Add at least one item first.');
                        }
                      }}
                      className="inline-flex min-h-[36px] items-center gap-1 font-medium text-emerald-700 dark:text-emerald-400 hover:underline"
                    >
                      <span>WhatsApp</span>
                    </a>
                  </div>
                </div>
              </>
            )}
          </section>

          {/* ============================================================
              PROGRESSIVE DISCLOSURE DRAWER 1: BUDGET, LOYALTY & STOP COST
          ============================================================ */}
          {showPreferences && (
            <section
              aria-label="Budget, loyalty cards and store stop preferences"
              className="rounded-2xl bg-white dark:bg-zinc-900 p-4 sm:p-6 shadow-[0_2px_12px_rgba(15,23,42,0.05)] dark:shadow-none space-y-5"
            >
              {/* Stacked Budget Box (Zero right-edge truncation!) */}
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="hero-budget-input"
                    className="flex items-center gap-1.5 text-sm font-bold text-zinc-900 dark:text-zinc-100"
                  >
                    <Wallet
                      className="h-4 w-4 text-orange-700 dark:text-orange-300"
                      aria-hidden="true"
                    />
                    <span>{t(language, 'budget_title')}</span>
                  </label>
                  <button
                    type="button"
                    onClick={handleSmartFillClick}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-orange-50 dark:bg-orange-950/45 px-3 text-xs font-semibold text-orange-800 dark:text-orange-200 hover:bg-orange-100 dark:hover:bg-orange-950/70 whitespace-nowrap"
                  >
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{t(language, 'fit_budget')}</span>
                  </button>
                </div>

                <div className="rounded-xl bg-zinc-50 dark:bg-zinc-950/60 p-3.5 sm:p-4 space-y-3">
                  <div className="inline-flex items-center gap-1.5 rounded-xl bg-white dark:bg-zinc-900 px-3 py-1.5 shadow-[0_1px_4px_rgba(15,23,42,0.06)] dark:shadow-none focus-within:ring-2 focus-within:ring-orange-600">
                    <span className="font-mono text-2xl font-bold select-none text-orange-600 dark:text-orange-400">
                      R
                    </span>
                    <input
                      id="hero-budget-input"
                      type="number"
                      inputMode="numeric"
                      min={0}
                      step={50}
                      aria-label="Grocery budget in Rand"
                      value={budget || ''}
                      onChange={(e) =>
                        onBudgetChange(Math.max(0, Number(e.target.value) || 0))
                      }
                      className="w-28 sm:w-36 border-0 bg-transparent p-0 font-mono text-2xl font-bold focus:outline-none focus:ring-0 tabular-nums [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none text-zinc-900 dark:text-white"
                    />
                  </div>

                  {/* Clean stacked status below input so nothing ever clips */}
                  <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs tabular-nums">
                    <span className="text-zinc-600 dark:text-zinc-300">
                      Current order total:{' '}
                      <strong className="font-mono font-semibold text-zinc-900 dark:text-white">
                        {formatZar(spent)}
                      </strong>{' '}
                      ({pct}% {t(language, 'allocated')})
                    </span>
                    <span
                      className={`font-semibold ${
                        overBudget
                          ? 'text-amber-700 dark:text-amber-400'
                          : 'text-emerald-700 dark:text-emerald-400'
                      }`}
                    >
                      {overBudget
                        ? `${formatZar(Math.abs(remaining))} ${t(language, 'over_budget')}`
                        : `${formatZar(remaining)} ${t(language, 'remaining')}`}
                    </span>
                  </div>

                  <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        overBudget ? 'bg-amber-500' : 'bg-emerald-500'
                      }`}
                      style={{width: `${pct}%`}}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {BUDGET_TIERS.map((tier) => {
                    const active = budget === tier.amount;
                    return (
                      <button
                        key={tier.amount}
                        type="button"
                        onClick={() => onBudgetChange(tier.amount)}
                        className={`min-h-[42px] rounded-xl px-2.5 py-2 text-xs font-semibold tabular-nums transition-colors whitespace-nowrap text-center ${
                          active
                            ? 'bg-orange-700 text-white shadow-xs'
                            : 'bg-zinc-100 dark:bg-zinc-800/80 text-zinc-800 dark:text-zinc-200 hover:bg-zinc-200/80 dark:hover:bg-zinc-700'
                        }`}
                      >
                        {tier.tag} · {tier.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Loyalty Cards */}
              <div className="space-y-2.5">
                <div>
                  <p className="text-xs font-bold text-zinc-800 dark:text-zinc-200">
                    Your loyalty cards (basket uses prices you qualify for)
                  </p>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    Free store cards across all 7 SA shops
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {LOYALTY_CARDS.map((card) => {
                    const checked = ownedCards.includes(card.key);
                    return (
                      <button
                        key={card.key}
                        type="button"
                        role="checkbox"
                        aria-checked={checked}
                        onClick={() => onToggleCard(card.key)}
                        className={`flex min-h-[46px] items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-semibold transition-colors ${
                          checked
                            ? card.activeClass
                            : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400'
                        }`}
                      >
                        <span
                          className={`flex h-4 w-4 shrink-0 items-center justify-center rounded ${
                            checked
                              ? 'bg-current/15'
                              : 'bg-zinc-200/80 dark:bg-zinc-700'
                          }`}
                        >
                          {checked && <Check className="h-3 w-3" aria-hidden="true" />}
                        </span>
                        <span className="min-w-0 leading-tight">
                          <span className="block truncate">{card.label}</span>
                          <span className="block truncate text-[10px] font-medium opacity-75">
                            {card.storeHint}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Discovery Vitality partner rewards toggle */}
                {(() => {
                  const hasVitality = ownedCards.includes('vitality');
                  const missingCareCard =
                    hasVitality &&
                    !ownedCards.includes('clubcard') &&
                    !ownedCards.includes('better_rewards');
                  return (
                    <div className="space-y-1.5">
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={hasVitality}
                        onClick={() => onToggleCard('vitality')}
                        className={`flex w-full min-h-[48px] items-start gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-colors ${
                          hasVitality
                            ? 'bg-rose-50/90 dark:bg-rose-950/35 border-rose-200 dark:border-rose-900/60 text-rose-900 dark:text-rose-200'
                            : 'bg-zinc-50 dark:bg-zinc-800/60 border-zinc-200/80 dark:border-zinc-700/70 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100/80 dark:hover:bg-zinc-800'
                        }`}
                      >
                        <span
                          className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded ${
                            hasVitality
                              ? 'bg-rose-600 text-white'
                              : 'bg-zinc-200/90 dark:bg-zinc-700'
                          }`}
                        >
                          {hasVitality && <Check className="h-3 w-3" aria-hidden="true" />}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-bold">
                            <span>Discovery Vitality</span>
                            <span className="text-[10px] font-semibold opacity-80">
                              Discovery Miles cashback partner
                            </span>
                          </span>
                          <span className="mt-0.5 block text-[11px] font-normal leading-snug opacity-85">
                            <strong>HealthyCare:</strong> Clicks &amp; Dis-Chem (up to 25% back, up to 50% w/ Discovery Bank) ·{' '}
                            <strong>HealthyFood:</strong> Checkers &amp; Woolworths (up to 25% back, up to 75% w/ Discovery Bank). Not deducted from till totals.
                          </span>
                        </span>
                      </button>

                      {missingCareCard && (
                        <p className="px-1 text-[11px] font-medium text-amber-800 dark:text-amber-300">
                          Tip: Enable Clicks ClubCard or Dis-Chem Better Rewards above — Vitality HealthyCare requires a linked store card.
                        </p>
                      )}

                      <details className="rounded-xl bg-zinc-50 dark:bg-zinc-800/40 px-3 py-2 text-[11px] text-zinc-600 dark:text-zinc-400">
                        <summary className="cursor-pointer select-none font-semibold text-zinc-700 dark:text-zinc-300">
                          How Clicks, Dis-Chem &amp; Vitality rewards work
                        </summary>
                        <ul className="mt-2 space-y-1.5 leading-snug">
                          <li>
                            <strong className="text-indigo-700 dark:text-indigo-300">Clicks ClubCard:</strong>{' '}
                            Free card. Earn 2% cashback on qualifying spend plus instant 10% ClubCard deals on selected health &amp; beauty, BabyClub extras, and double cashback Wednesdays for Seniors (60+).
                          </li>
                          <li>
                            <strong className="text-emerald-700 dark:text-emerald-300">Dis-Chem Better Rewards:</strong>{' '}
                            Free instant-discount card (replaced Benefit points). Get 10% off 10 000+ items across 140+ brands at the till, +5% extra for 30 days after a dispensary/script purchase, and extra stackable savings with Capitec.
                          </li>
                          <li>
                            <strong className="text-rose-700 dark:text-rose-300">Discovery Vitality HealthyCare:</strong>{' '}
                            Applies at <strong>both Clicks &amp; Dis-Chem</strong> on marked &ldquo;V&rdquo; items (toiletries, oral care, sunscreen, baby care &amp; select OTC). Choose one primary partner in the Discovery app for up to 25% back in Discovery Miles (10% base/secondary; up to 50% w/ Discovery Bank).
                          </li>
                          <li>
                            <strong className="text-rose-700 dark:text-rose-300">Discovery Vitality HealthyFood:</strong>{' '}
                            Applies at <strong>Checkers</strong> (incl. Sixty60) &amp; <strong>Woolworths</strong> (in-store &amp; Dash). Pick n Pay is no longer a Vitality partner.
                          </li>
                        </ul>
                      </details>
                    </div>
                  );
                })()}
              </div>

              {/* Plain-Language Extra Store Stop Allowance */}
              <div className="space-y-2.5">
                <div>
                  <label
                    htmlFor="extra-store-cost-input"
                    className="text-xs font-bold text-zinc-800 dark:text-zinc-200"
                  >
                    Extra store stop preference
                  </label>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Only recommend splitting across multiple stores when savings
                    beat your travel or delivery fee per extra store
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {[
                    ...TRAVEL_DELIVERY_PRESETS,
                    {
                      amount: 200,
                      label: '1 store only',
                      shortLabel: '1 store',
                      hint: 'Avoid extra stops',
                    },
                  ].map((opt) => {
                    const active = costPerExtraStore === opt.amount;
                    return (
                      <button
                        key={opt.amount}
                        type="button"
                        aria-pressed={active}
                        onClick={() => onCostPerExtraStoreChange(opt.amount)}
                        className={`flex min-h-[48px] flex-col items-start justify-center rounded-xl px-3 py-2 text-left transition-colors ${
                          active
                            ? 'bg-orange-100 dark:bg-orange-950/50 text-orange-900 dark:text-orange-200 ring-1 ring-orange-400/60 dark:ring-orange-700'
                            : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200/80 dark:hover:bg-zinc-700'
                        }`}
                      >
                        <span className="text-xs font-semibold leading-tight">
                          {opt.label}
                        </span>
                        <span className="text-xs opacity-80 tabular-nums">
                          {opt.hint}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-600 dark:text-zinc-400">
                  <span>Or custom petrol / delivery fee:</span>
                  <div className="inline-flex min-h-[44px] items-center rounded-xl bg-zinc-100 dark:bg-zinc-800 px-3 focus-within:ring-2 focus-within:ring-orange-600">
                    <span className="font-mono text-xs text-zinc-500 mr-1">
                      R
                    </span>
                    <input
                      id="extra-store-cost-input"
                      type="number"
                      min={0}
                      max={500}
                      step={5}
                      value={costPerExtraStore}
                      onChange={(e) =>
                        onCostPerExtraStoreChange(
                          Math.max(
                            0,
                            Math.min(500, Math.round(Number(e.target.value) || 0))
                          )
                        )
                      }
                      aria-label="Custom extra store stop cost in Rand"
                      className="w-16 bg-transparent font-mono text-xs font-semibold text-zinc-900 dark:text-zinc-100 focus:outline-none tabular-nums"
                    />
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* ============================================================
              PROGRESSIVE DISCLOSURE DRAWER 2: FULL SPLIT & STORE BREAKDOWN
          ============================================================ */}
          {showSplitDetails && needs.length > 0 && (
            <div className="space-y-5">
              {/* Detailed 5-Store & Split Comparison */}
              <section
                id="where-to-shop-section"
                className="rounded-2xl bg-white dark:bg-zinc-900 p-4 sm:p-6 shadow-[0_2px_10px_rgba(15,23,42,0.05)] dark:shadow-none space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base sm:text-lg font-bold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
                      <Store
                        className="h-5 w-5 text-orange-700 dark:text-orange-300"
                        aria-hidden="true"
                      />
                      <span>{t(language, 'where_to_shop')}</span>
                    </h2>
                    <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                      {t(language, 'where_to_shop_hint')}
                    </p>
                  </div>
                  {orderCount > 0 && (
                    <button
                      type="button"
                      onClick={() => onNavigate('order')}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-zinc-900 dark:bg-zinc-100 px-3.5 text-xs font-semibold text-white dark:text-zinc-900 hover:bg-zinc-800 dark:hover:bg-zinc-200 whitespace-nowrap"
                    >
                      <span>
                        {t(language, 'open_order')} ({orderCount})
                      </span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>

                {/* Exact Basket Optimiser Across Store Combinations */}
                <div className="rounded-xl bg-orange-50/80 dark:bg-orange-950/25 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <Split
                        className="h-4 w-4 text-orange-700 dark:text-orange-300"
                        aria-hidden="true"
                      />
                      <span className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                        {t(language, 'split_breakdown_title')}
                      </span>
                      <InfoTooltip
                        mode="guide"
                        ariaLabel="How South African grocery prices and loyalty cards work"
                        className="-my-2"
                      />
                    </div>
                    <span className="font-mono text-base font-bold text-orange-800 dark:text-orange-300 tabular-nums">
                      {formatZar(basketSplit.splitTotal)}
                    </span>
                  </div>

                  <p className="text-xs text-zinc-700 dark:text-zinc-300 tabular-nums">
                    {basketSplit.recommendedIsSplit
                      ? `Split saves ${formatZar(basketSplit.savedVsBestSingle)} vs ${basketSplit.bestSingleLabel} (${formatZar(basketSplit.bestSingleTotal)}) — net saving ${formatZar(basketSplit.netSavingVsBestSingle)} after ${formatZarWhole(costPerExtraStore)} extra-stop allowance.`
                      : basketSplit.rawSavedVsBestSingle > 0 && needs.length > 1
                        ? `1-stop at ${basketSplit.bestSingleLabel} wins: multi-store raw saving is only ${formatZar(basketSplit.rawSavedVsBestSingle)}, below your ${formatZarWhole(costPerExtraStore)} extra store stop cost.`
                        : `Best total across ${basketSplit.storeCountUsed} ${basketSplit.storeCountUsed === 1 ? 'store' : 'stores'}.`}
                  </p>

                  {/* One-tap delivery & travel fee presets right next to basket split */}
                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                    <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 mr-0.5">
                      Travel / delivery:
                    </span>
                    {TRAVEL_DELIVERY_PRESETS.map((preset) => {
                      const active = costPerExtraStore === preset.amount;
                      return (
                        <button
                          key={preset.amount}
                          type="button"
                          aria-pressed={active}
                          title={`${preset.label} (${preset.hint} per extra store)`}
                          onClick={() =>
                            onCostPerExtraStoreChange(preset.amount)
                          }
                          className={`min-h-[44px] rounded-xl px-3 text-xs font-semibold transition-colors whitespace-nowrap tabular-nums ${
                            active
                              ? 'bg-orange-600 text-white shadow-2xs'
                              : 'bg-white/90 dark:bg-zinc-900/90 text-zinc-700 dark:text-zinc-200 hover:bg-white dark:hover:bg-zinc-800'
                          }`}
                        >
                          {preset.shortLabel}
                        </button>
                      );
                    })}
                    <div className="inline-flex min-h-[44px] items-center rounded-xl bg-white/90 dark:bg-zinc-900/90 px-2.5 focus-within:ring-2 focus-within:ring-orange-600">
                      <span className="font-mono text-xs text-zinc-500 mr-0.5">
                        R
                      </span>
                      <input
                        type="number"
                        min={0}
                        max={500}
                        step={5}
                        value={costPerExtraStore}
                        onChange={(e) =>
                          onCostPerExtraStoreChange(
                            Math.max(
                              0,
                              Math.min(
                                500,
                                Math.round(Number(e.target.value) || 0)
                              )
                            )
                          )
                        }
                        aria-label="Custom travel or delivery cost per extra store in Rand"
                        className="w-12 bg-transparent font-mono text-xs font-semibold text-zinc-900 dark:text-zinc-100 focus:outline-none tabular-nums"
                      />
                    </div>
                  </div>

                  {bestOneStopWithSubs && (
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {(() => {
                        const splitWithTravel =
                          basketSplit.splitTotal + basketSplit.penaltyCost;
                        const oneStopWins =
                          bestOneStopWithSubs.totalWithSubstitutes <=
                          splitWithTravel + 0.01;
                        return (
                          <>
                            <div
                              className={`flex flex-col justify-between gap-2 rounded-xl p-3 ${
                                oneStopWins
                                  ? 'bg-emerald-50/95 dark:bg-emerald-950/35'
                                  : 'bg-white dark:bg-zinc-900 shadow-[0_1px_4px_rgba(15,23,42,0.05)] dark:shadow-none'
                              }`}
                            >
                              <div>
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-[11px] font-bold text-zinc-800 dark:text-zinc-200">
                                    1-Stop · {bestOneStopWithSubs.label}
                                  </span>
                                  {oneStopWins && (
                                    <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-400">
                                      Best net
                                    </span>
                                  )}
                                </div>
                                <p className="mt-0.5 font-mono text-sm font-bold text-zinc-900 dark:text-zinc-100 tabular-nums">
                                  {formatZar(
                                    bestOneStopWithSubs.totalWithSubstitutes
                                  )}
                                </p>
                                <p className="mt-0.5 text-[11px] text-zinc-600 dark:text-zinc-400">
                                  {bestOneStopWithSubs.substitutes.length > 0
                                    ? `Includes ${bestOneStopWithSubs.substitutes.length} auto-substitute${bestOneStopWithSubs.substitutes.length === 1 ? '' : 's'} · R0 extra travel`
                                    : 'All items stocked · R0 extra travel'}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  onApplyStoreWithSubstitutes(
                                    bestOneStopWithSubs.store,
                                    bestOneStopWithSubs.substitutes
                                  );
                                  onNavigate('order');
                                }}
                                className="min-h-[38px] rounded-lg bg-zinc-900 dark:bg-zinc-100 px-3 text-xs font-semibold text-white dark:text-zinc-900 hover:bg-zinc-800 dark:hover:bg-zinc-200 whitespace-nowrap"
                              >
                                Shop 1-stop at {bestOneStopWithSubs.label}
                              </button>
                            </div>

                            <div
                              className={`flex flex-col justify-between gap-2 rounded-xl p-3 ${
                                !oneStopWins
                                  ? 'bg-emerald-50/95 dark:bg-emerald-950/35'
                                  : 'bg-white dark:bg-zinc-900 shadow-[0_1px_4px_rgba(15,23,42,0.05)] dark:shadow-none'
                              }`}
                            >
                              <div>
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-[11px] font-bold text-zinc-800 dark:text-zinc-200">
                                    Split · {basketSplit.storeCountUsed}{' '}
                                    {basketSplit.storeCountUsed === 1
                                      ? 'store'
                                      : 'stores'}
                                  </span>
                                  {!oneStopWins && (
                                    <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-400">
                                      Best net
                                    </span>
                                  )}
                                </div>
                                <p className="mt-0.5 font-mono text-sm font-bold text-zinc-900 dark:text-zinc-100 tabular-nums">
                                  {formatZar(splitWithTravel)}
                                </p>
                                <p className="mt-0.5 text-[11px] text-zinc-600 dark:text-zinc-400 tabular-nums">
                                  {formatZar(basketSplit.splitTotal)} goods +{' '}
                                  {formatZar(basketSplit.penaltyCost)} travel
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  onSelectMode('mix');
                                  onNotify('Split basket applied to My Order!');
                                  onNavigate('order');
                                }}
                                className="min-h-[38px] rounded-lg bg-orange-700 px-3 text-xs font-semibold text-white hover:bg-orange-800 whitespace-nowrap"
                              >
                                {t(language, 'apply_split')}
                              </button>
                            </div>
                          </>
                        );
                      })()}
                    </div>
                  )}

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
                    {basketSplit.buckets.map((b) => (
                      <div
                        key={b.store}
                        className="rounded-xl bg-white dark:bg-zinc-900 p-3 shadow-[0_1px_4px_rgba(15,23,42,0.05)] dark:shadow-none"
                      >
                        <div className="flex items-center justify-between gap-1">
                          <ShopLogo store={b.store} size="sm" />
                          <span className="font-mono text-xs font-bold text-zinc-900 dark:text-zinc-100 tabular-nums">
                            {formatZar(b.subtotal)}
                          </span>
                        </div>
                        <p className="mt-1.5 text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
                          {b.items.length}{' '}
                          {b.items.length === 1 ? 'item' : 'items'}:{' '}
                          {b.items
                            .slice(0, 3)
                            .map((x) => x.need)
                            .join(', ')}
                          {b.items.length > 3 ? ` +${b.items.length - 3}` : ''}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Mix & Match Option */}
                <button
                  type="button"
                  onClick={() => {
                    onSelectMode('mix');
                    onNotify('Cheapest mix-and-match basket loaded in My Order');
                    onNavigate('order');
                  }}
                  className={`flex w-full items-start gap-3.5 rounded-xl p-4 text-left transition-colors ${
                    mode === 'mix'
                      ? 'bg-emerald-50/90 dark:bg-emerald-950/35'
                      : 'bg-zinc-50 dark:bg-zinc-950/50 hover:bg-zinc-100/90 dark:hover:bg-zinc-800/60'
                  }`}
                >
                  <div className="mt-0.5 shrink-0">
                    {mode === 'mix' ? (
                      <CheckCircle2 className="h-5 w-5 text-emerald-700 dark:text-emerald-400" />
                    ) : (
                      <Circle className="h-5 w-5 text-zinc-400 dark:text-zinc-600" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-3">
                      <span className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                        {t(language, 'mix_match')}
                      </span>
                      <span className="shrink-0 font-mono text-base font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
                        {formatZar(comparison.mixTotal)}
                      </span>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs text-zinc-600 dark:text-zinc-400">
                        {t(language, 'mix_match_hint')}
                      </p>
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-orange-700 dark:text-orange-300 whitespace-nowrap">
                        <span>Open order</span>
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </span>
                    </div>
                  </div>
                </button>

                {/* Single Store Options */}
                {comparison.rows.map((row) => {
                  const selected = mode === row.store;
                  const isBestSingle =
                    bestSingleShop && bestSingleShop.store === row.store;
                  const info = getShopInfo(row.store);
                  const fresh = getShopFreshness(catalogueMeta?.shops[row.store]);
                  const handleSelectStoreOrder = () => {
                    onSelectMode(row.store);
                    onNotify(`Loaded ${row.label} items in My Order`);
                    onNavigate('order');
                  };

                  return (
                    <article
                      key={row.store}
                      className={`rounded-xl p-4 transition-colors ${
                        selected
                          ? 'bg-emerald-50/90 dark:bg-emerald-950/35'
                          : 'bg-zinc-50 dark:bg-zinc-950/50 hover:bg-zinc-100/90 dark:hover:bg-zinc-800/60'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={handleSelectStoreOrder}
                        className="flex w-full items-start gap-3.5 text-left cursor-pointer"
                      >
                        <div className="mt-0.5 shrink-0" aria-hidden="true">
                          {selected ? (
                            <CheckCircle2 className="h-5 w-5 text-emerald-700 dark:text-emerald-400" />
                          ) : (
                            <Circle className="h-5 w-5 text-zinc-400 dark:text-zinc-600" />
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex min-w-0 flex-wrap items-center gap-2">
                              <ShopLogo store={row.store} size="md" />
                              <span className="text-sm font-bold text-zinc-900 dark:text-zinc-100 truncate">
                                Only {row.label}
                              </span>
                              {info.limitedSelection && (
                                <span className="text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                                  · Limited items
                                </span>
                              )}
                            </div>
                            <span className="shrink-0 font-mono text-base font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
                              {formatZar(row.total)}
                            </span>
                          </div>

                          {isBestSingle && (
                            <p className="mt-1 inline-flex items-center gap-1 text-xs font-bold text-emerald-700 dark:text-emerald-400">
                              <Sparkles
                                className="h-3.5 w-3.5 shrink-0"
                                aria-hidden="true"
                              />
                              <span>Lowest 1-stop total</span>
                            </p>
                          )}

                          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                            <span
                              className={
                                row.missing.length > 0
                                  ? 'text-amber-800 dark:text-amber-400'
                                  : 'text-zinc-600 dark:text-zinc-400'
                              }
                            >
                              {row.missing.length > 0
                                ? `Missing ${row.missing.length}: ${row.missing.join(', ')}`
                                : `Has all ${row.totalNeeds} items on your list`}
                            </span>
                            <span
                              aria-hidden="true"
                              className="text-zinc-300 dark:text-zinc-700"
                            >
                              ·
                            </span>
                            <span
                              className={
                                fresh.ended
                                  ? 'font-semibold text-red-700 dark:text-red-400'
                                  : fresh.expiringSoon
                                    ? 'font-semibold text-amber-700 dark:text-amber-300'
                                    : 'text-zinc-500 dark:text-zinc-400'
                              }
                            >
                              {fresh.label}
                            </span>
                            {(row.sizeMismatchCount ?? 0) > 0 && (
                              <>
                                <span
                                  aria-hidden="true"
                                  className="text-zinc-300 dark:text-zinc-700"
                                >
                                  ·
                                </span>
                                <span
                                  className="font-semibold text-amber-700 dark:text-amber-300"
                                  title="No exact pack size found — closest size is shown; compare unit price"
                                >
                                  {row.sizeMismatchCount} diff pack size
                                </span>
                              </>
                            )}
                          </div>

                          {row.loyaltySaved > 0 && (
                            <p
                              className={`mt-1 text-xs font-semibold tabular-nums ${
                                getStoreLoyaltyProgram(row.store).textClass
                              }`}
                            >
                              {row.requiredCard &&
                              row.store !== 'dischem' &&
                              row.store !== 'clicks'
                                ? `${row.loyaltyProgram} saves you `
                                : 'Specials save you '}
                              {formatZar(row.loyaltySaved)}
                            </p>
                          )}

                          {ownedCards.includes('vitality') &&
                            getStoreLoyaltyProgram(row.store).vitality && (
                              <p className="mt-1 text-[11px] font-medium text-rose-700 dark:text-rose-300">
                                Vitality{' '}
                                {getStoreLoyaltyProgram(row.store).vitality!.program}{' '}
                                partner ·{' '}
                                {getStoreLoyaltyProgram(row.store).vitality!.headline}{' '}
                                on qualifying items
                              </p>
                            )}

                          {row.potentialCardSavings > 0 && row.requiredCard && (
                            <p className="mt-1 text-xs font-medium text-amber-800 dark:text-amber-300 tabular-nums">
                              Enable {row.loyaltyProgram} in preferences to save{' '}
                              {formatZar(row.potentialCardSavings)}
                            </p>
                          )}

                          {row.comboWins.length > 0 && (
                            <p className="mt-1 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                              Multi-buy deals on: {row.comboWins.slice(0, 3).join(', ')}
                            </p>
                          )}
                        </div>
                      </button>

                      <div className="pl-8.5">
                        {row.substitutes.length > 0 && (
                          <div className="mt-2.5 rounded-xl bg-amber-50/80 dark:bg-amber-950/25 p-2.5 space-y-1.5">
                            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-amber-900 dark:text-amber-300">
                              <span>
                                Suggested unit-price substitutes at {row.label}:
                              </span>
                              <span className="font-mono tabular-nums">
                                Est. with substitutes:{' '}
                                {formatZar(row.totalWithSubstitutes)}
                              </span>
                            </div>
                            {row.substitutes.slice(0, 3).map((sub) => (
                              <div
                                key={`${row.store}-${sub.needId}-${sub.product.id}`}
                                className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-700 dark:text-zinc-300"
                              >
                                <span className="min-w-0 flex-1 truncate">
                                  <span className="text-zinc-500 dark:text-zinc-400">
                                    {sub.needName}:
                                  </span>{' '}
                                  <strong className="font-medium text-zinc-900 dark:text-zinc-100">
                                    {sub.product.name}
                                  </strong>{' '}
                                  {sub.unitDisplay && (
                                    <span className="text-[11px] text-zinc-500">
                                      ({sub.unitDisplay})
                                    </span>
                                  )}
                                </span>
                                <div className="flex items-center gap-2 shrink-0">
                                  <span className="font-mono text-xs font-semibold tabular-nums">
                                    {formatZar(sub.costForQty)}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => onApplySubstitute(sub.needId, sub.product)}
                                    className="min-h-[36px] rounded-lg bg-orange-700 px-2.5 text-[11px] font-semibold text-white hover:bg-orange-800"
                                  >
                                    Use substitute
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}

                        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                          <a
                            href={info.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex min-h-[44px] items-center gap-1 text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:text-orange-700 dark:hover:text-orange-300 underline-offset-4 hover:underline"
                          >
                            <span>Visit {row.label} specials</span>
                            <ExternalLink
                              className="h-3 w-3"
                              aria-hidden="true"
                            />
                          </a>
                          <button
                            type="button"
                            onClick={handleSelectStoreOrder}
                            className="inline-flex min-h-[44px] items-center gap-1 text-xs font-semibold text-orange-700 dark:text-orange-300 hover:underline underline-offset-4 whitespace-nowrap"
                          >
                            <span>Open {row.label} order</span>
                            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}

                <p className="pt-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                  More stores soon: Spar · Boxer · Prices may differ in store.
                </p>
              </section>

              {/* Matched Items Preview */}
              <section className="rounded-2xl bg-white dark:bg-zinc-900 p-4 sm:p-6 shadow-[0_2px_10px_rgba(15,23,42,0.05)] dark:shadow-none">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-base font-bold text-zinc-900 dark:text-zinc-100">
                    Matched specials ({needs.length})
                  </h3>
                  <span className="text-xs text-zinc-500 dark:text-zinc-400">
                    Tap an item for price history &amp; alternatives
                  </span>
                </div>

                <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {needs.map((n) => {
                    const qty = n.qty || 1;
                    const chosenId =
                      mode === 'mix'
                        ? Object.values(n.picks)
                            .map((id) => (id ? byId.get(id) : undefined))
                            .filter((p): p is IndexedProduct => Boolean(p))
                            .sort(
                              (a, b) =>
                                computeProductCostForQty(a, qty, ownedCards).cost -
                                computeProductCostForQty(b, qty, ownedCards).cost
                            )[0]?.id
                        : n.picks[mode];
                    const item = chosenId ? byId.get(chosenId) : undefined;
                    if (!item) {
                      return (
                        <div
                          key={n.id}
                          className="flex items-center justify-between rounded-xl bg-zinc-50 dark:bg-zinc-950/50 px-3 py-2.5 text-xs text-zinc-500 dark:text-zinc-400"
                        >
                          <span>
                            {qty > 1 ? `${qty} × ` : ''}
                            {n.need}
                          </span>
                          <span>Not stocked in selected shop</span>
                        </div>
                      );
                    }

                    const calc = computeProductCostForQty(item, qty, ownedCards);
                    const effUnit = getSingleUnitPrice(item, ownedCards);
                    const hasCardDeal = Boolean(
                      item.card && item.cardPrice < item.price
                    );
                    const sizeMismatch = getNeedSizeMismatches(n, byId)[
                      item.store
                    ];
                    const nudge = getMultiBuyNudge(item, qty, ownedCards);

                    return (
                      <div
                        key={n.id}
                        className="flex min-h-[64px] w-full flex-col justify-between gap-2 rounded-xl bg-zinc-50/80 dark:bg-zinc-950/50 px-3 py-2.5 text-left hover:bg-zinc-100 dark:hover:bg-zinc-800/70 transition-colors"
                      >
                        <button
                          type="button"
                          onClick={() => onOpenProduct(item.id)}
                          className="flex w-full items-center justify-between gap-3 text-left"
                        >
                          <div className="flex min-w-0 flex-1 items-center gap-3">
                            <ItemTile
                              name={item.name}
                              category={item.category}
                              store={item.store}
                              image={item.image}
                              imageWeb={item.image_web}
                              imageUrl={item.image_url}
                              size="sm"
                            />
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-xs sm:text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                                {qty > 1 ? `${qty} × ` : ''}
                                {item.name}
                              </p>
                              <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                                <ShopLogo store={item.store} size="sm" />
                                <span>for &ldquo;{n.need}&rdquo;</span>
                                <span aria-hidden="true">·</span>
                                <span className="font-medium text-orange-700 dark:text-orange-300">
                                  {item.aisle}
                                </span>
                                {item.unitDisplay && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="tabular-nums">
                                      {item.unitDisplay}
                                    </span>
                                  </>
                                )}
                                {item.multiBuy ? (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="font-medium text-emerald-700 dark:text-emerald-400 tabular-nums">
                                      {item.multiBuy.qty} for{' '}
                                      {formatZar(item.multiBuy.bundlePrice)}
                                    </span>
                                  </>
                                ) : (
                                  item.combo.saving > 0 && (
                                    <>
                                      <span aria-hidden="true">·</span>
                                      <span
                                        title={item.combo.detailText || undefined}
                                        className="font-medium text-emerald-700 dark:text-emerald-400"
                                      >
                                        {item.combo.badgeText}
                                      </span>
                                    </>
                                  )
                                )}
                                {hasCardDeal && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="font-medium text-teal-700 dark:text-teal-400">
                                      {ownedCards.includes(item.card!)
                                        ? 'Card price'
                                        : 'Card promo available'}
                                    </span>
                                  </>
                                )}
                              </div>
                            </div>
                          </div>
                          <div className="text-right shrink-0 tabular-nums">
                            <p className="font-mono text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                              {formatZar(calc.cost)}
                            </p>
                            {qty > 1 && (
                              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                                {formatZar(effUnit)} each
                              </p>
                            )}
                          </div>
                        </button>
                        {(sizeMismatch || nudge) && (
                          <div className="flex flex-wrap items-center gap-1.5 pl-12">
                            {sizeMismatch && (
                              <span className="text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                                {sizeMismatch}
                              </span>
                            )}
                            {nudge && (
                              <button
                                type="button"
                                onClick={() => onUpdateNeedQty(n.id, nudge.addQty)}
                                className="inline-flex min-h-[44px] items-center gap-1 rounded-xl bg-emerald-100/90 dark:bg-emerald-950/50 px-3 py-1 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-200/80 dark:hover:bg-emerald-900/60 transition-colors tabular-nums"
                              >
                                <span>{nudge.label}</span>
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            </div>
          )}

          {/* Compact Secondary Tool Triggers (so Results stays uncluttered) */}
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => setShowQuickCheck((v) => !v)}
              aria-expanded={showQuickCheck}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-white dark:bg-zinc-900 px-3.5 text-xs font-semibold text-zinc-700 dark:text-zinc-200 shadow-[0_1px_4px_rgba(15,23,42,0.05)] dark:shadow-none hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              <Search className="h-3.5 w-3.5 text-orange-700 dark:text-orange-300" aria-hidden="true" />
              <span>{t(language, 'quick_item_title')}</span>
            </button>
            <button
              type="button"
              onClick={() => setShowMoreTools((v) => !v)}
              aria-expanded={showMoreTools}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-white dark:bg-zinc-900 px-3.5 text-xs font-semibold text-zinc-700 dark:text-zinc-200 shadow-[0_1px_4px_rgba(15,23,42,0.05)] dark:shadow-none hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              <MapPin className="h-3.5 w-3.5 text-orange-700 dark:text-orange-300" aria-hidden="true" />
              <span>Price alerts &amp; nearest shops</span>
            </button>
          </div>
        </>
      )}

      {/* ============================================================
          QUICK 1-ITEM PRICE CHECKER (Always surfaced on Welcome or On-Demand)
      ============================================================ */}
      {(step === 'welcome' || showQuickCheck) && (
        <section
          ref={quickItemRef}
          className="rounded-2xl bg-white dark:bg-zinc-900 p-4 sm:p-5 shadow-[0_2px_10px_rgba(15,23,42,0.05)] dark:shadow-none scroll-mt-20 border border-zinc-200/70 dark:border-zinc-800/80"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-bold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
                <Search
                  className="h-4 w-4 text-orange-700 dark:text-orange-300"
                  aria-hidden="true"
                />
                <span>{t(language, 'quick_item_title')}</span>
              </h2>
              <p className="mt-0.5 text-xs text-zinc-600 dark:text-zinc-400">
                Type 1 item to see all 7 SA stores side by side — cheapest highlighted.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {SINGLE_ITEM_EXAMPLES.map((example) => (
                <button
                  key={example}
                  type="button"
                  onClick={() => onSingleQueryChange(example)}
                  className={`min-h-[44px] rounded-xl px-3.5 text-xs font-semibold transition-colors ${
                    singleQuery.toLowerCase() === example.toLowerCase()
                      ? 'bg-orange-600 text-white'
                      : 'bg-zinc-100 dark:bg-zinc-800/80 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200/80 dark:hover:bg-zinc-700'
                  }`}
                >
                  {example}
                </button>
              ))}
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
            }}
            className="mt-3 relative flex items-center gap-2"
          >
            <div className="relative flex-1 min-w-0">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400"
                aria-hidden="true"
              />
              <input
                type="text"
                value={singleQuery}
                onChange={(e) => onSingleQueryChange(e.target.value)}
                placeholder="Search 1 item (e.g. 2l milk)"
                aria-label="Quick single-item price search"
                className="min-h-[48px] w-full rounded-xl bg-zinc-100/90 dark:bg-zinc-950 pl-10 pr-10 text-base sm:text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-orange-600/40"
              />
              {singleQuery && (
                <button
                  type="button"
                  onClick={() => onSingleQueryChange('')}
                  aria-label="Clear single item search"
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 flex h-10 w-10 items-center justify-center rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={onOpenBarcodeScanner}
              aria-label="Scan barcode for 7-store price check"
              className="inline-flex min-h-[48px] min-w-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-orange-50 dark:bg-orange-950/45 px-3 text-xs font-semibold text-orange-800 dark:text-orange-200 hover:bg-orange-100 dark:hover:bg-orange-950/65 transition-colors whitespace-nowrap"
            >
              <ScanBarcode className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="hidden md:inline">Scan barcode</span>
              <span className="hidden sm:inline md:hidden">Scan</span>
            </button>
          </form>

          {catalogueWarning && (
            <div
              role="status"
              className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200/80 dark:border-amber-900/60 bg-amber-50/90 dark:bg-amber-950/35 px-3 py-2 text-xs text-amber-900 dark:text-amber-200"
            >
              <span>{catalogueWarning}</span>
              {onRetryLoad && (
                <button
                  type="button"
                  onClick={onRetryLoad}
                  className="min-h-[44px] rounded-xl bg-white dark:bg-zinc-900 px-3.5 text-xs font-semibold text-zinc-800 dark:text-zinc-100"
                >
                  Retry
                </button>
              )}
            </div>
          )}

          {singleQuery.trim() && catalogueStatus === 'loading' && catalogue.length <= 30 ? (
            <div className="mt-4">
              <CompareRowSkeleton />
            </div>
          ) : singleQuery.trim() && catalogueStatus === 'error' && catalogue.length === 0 ? (
            <div className="mt-4 rounded-xl bg-zinc-50 dark:bg-zinc-950/50 p-4 text-center space-y-2.5">
              <p className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                Eish — couldn&apos;t load weekly specials right now.
              </p>
              {onRetryLoad && (
                <button
                  type="button"
                  onClick={onRetryLoad}
                  className="min-h-[48px] rounded-xl bg-orange-600 px-4 text-xs font-semibold text-white hover:bg-orange-700"
                >
                  Retry loading specials
                </button>
              )}
            </div>
          ) : singleResult ? (
            <div className="gb-fade-slide-in mt-4 space-y-3">
              {singleResult.fuzzyCorrectedQuery && (
                <p
                  role="status"
                  className="rounded-xl bg-sky-50/90 dark:bg-sky-950/35 border border-sky-200/80 dark:border-sky-900/60 px-3.5 py-2 text-xs text-sky-950 dark:text-sky-200"
                >
                  No exact match for &ldquo;{singleResult.query}&rdquo; — showing closest matches for{' '}
                  <strong>&ldquo;{singleResult.fuzzyCorrectedQuery}&rdquo;</strong>.
                </p>
              )}

              {singleResult.cheapestProduct ? (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-emerald-50/90 dark:bg-emerald-950/35 border border-emerald-200/70 dark:border-emerald-900/50 px-4 py-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <ShopLogo
                        store={singleResult.cheapestProduct.store}
                        size="md"
                      />
                      <div className="min-w-0">
                        <span className="inline-flex items-center rounded-md bg-emerald-700 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                          Cheapest
                        </span>
                        <p className="mt-1 text-sm sm:text-base font-bold text-zinc-900 dark:text-zinc-100 tabular-nums break-words">
                          <span className="font-mono">
                            {singleSortBy === 'unit' &&
                            formatEffectiveUnitPrice(
                              singleResult.cheapestProduct,
                              ownedCards
                            )
                              ? formatEffectiveUnitPrice(
                                  singleResult.cheapestProduct,
                                  ownedCards
                                )
                              : formatZar(
                                  getSingleUnitPrice(
                                    singleResult.cheapestProduct,
                                    ownedCards
                                  )
                                )}
                          </span>
                          {singleSortBy === 'unit' &&
                            formatEffectiveUnitPrice(
                              singleResult.cheapestProduct,
                              ownedCards
                            ) && (
                              <span className="text-xs font-medium text-zinc-600 dark:text-zinc-300">
                                {' '}
                                ({formatZar(
                                  getSingleUnitPrice(
                                    singleResult.cheapestProduct,
                                    ownedCards
                                  )
                                )}{' '}
                                pack)
                              </span>
                            )}
                          {singleResult.cheapestProduct.multiBuy && (
                            <span className="text-xs font-medium text-emerald-700 dark:text-emerald-300">
                              {' '}
                              single ({singleResult.cheapestProduct.multiBuy.qty}{' '}
                              for{' '}
                              {formatZar(
                                singleResult.cheapestProduct.multiBuy
                                  .bundlePrice
                              )}
                              )
                            </span>
                          )}{' '}
                          at{' '}
                          {getShopInfo(singleResult.cheapestProduct.store).label}
                        </p>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-zinc-600 dark:text-zinc-300 tabular-nums">
                          {singleResult.saveVsDearest > 0 && (
                            <span className="font-semibold text-emerald-800 dark:text-emerald-300">
                              Save {formatZar(singleResult.saveVsDearest)} vs dearest
                            </span>
                          )}
                          <span>
                            ·{' '}
                            {
                              getShopFreshness(
                                catalogueMeta?.shops[
                                  singleResult.cheapestProduct.store
                                ],
                                singleResult.cheapestProduct
                              ).label
                            }
                          </span>
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onSearchList(
                            singleResult.fuzzyCorrectedQuery || singleResult.query,
                            needs.length > 0
                          );
                          setStep('results');
                        }}
                        className="min-h-[48px] rounded-xl bg-white dark:bg-zinc-900 px-3.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300 shadow-[0_1px_3px_rgba(15,23,42,0.06)] dark:shadow-none hover:bg-emerald-100/70 dark:hover:bg-emerald-950/50"
                      >
                        Compare on list
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onQuickAddProduct(singleResult.cheapestProduct!)
                        }
                        className="inline-flex min-h-[48px] items-center gap-1.5 rounded-xl bg-orange-600 px-4 text-xs font-semibold text-white hover:bg-orange-700"
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Add to Order</span>
                      </button>
                    </div>
                  </div>

                  {/* Store count summary & price/unit sort control */}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-500 dark:text-zinc-400">
                    <span>
                      Matched in{' '}
                      <strong className="text-zinc-800 dark:text-zinc-200">
                        {singleResult.perStore.filter((r) => Boolean(r.best)).length} of{' '}
                        {singleResult.perStore.length}
                      </strong>{' '}
                      loaded stores (all {singleResult.perStore.length} shown below · SPAR &amp; Boxer coming soon)
                    </span>

                    <div
                      role="group"
                      aria-label="Sort single-item comparison"
                      className="inline-flex items-center rounded-xl bg-zinc-100 dark:bg-zinc-800 p-0.5"
                    >
                      <button
                        type="button"
                        data-testid="single-sort-price"
                        onClick={() => setSingleSortBy('price')}
                        aria-pressed={singleSortBy === 'price'}
                        className={`min-h-[36px] rounded-lg px-2.5 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                          singleSortBy === 'price'
                            ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-xs'
                            : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                        }`}
                      >
                        Rand price (R)
                      </button>
                      <button
                        type="button"
                        data-testid="single-sort-unit"
                        onClick={() => setSingleSortBy('unit')}
                        aria-pressed={singleSortBy === 'unit'}
                        className={`min-h-[36px] rounded-lg px-2.5 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                          singleSortBy === 'unit'
                            ? 'bg-white dark:bg-zinc-900 text-emerald-700 dark:text-emerald-300 shadow-xs'
                            : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                        }`}
                      >
                        Unit price (R/100g)
                      </button>
                    </div>
                  </div>

                  <div
                    data-testid="single-item-store-grid"
                    className="grid grid-cols-1 gap-3 lg:grid-cols-2"
                  >
                    {singleResult.perStore.map((row) => {
                      const isCheapest =
                        row.best &&
                        singleResult.cheapestProduct &&
                        row.best.id === singleResult.cheapestProduct.id;
                      const loyalty = getStoreLoyaltyProgram(row.store);
                      const shopInfo = getShopInfo(row.store);
                      const fresh = getShopFreshness(
                        catalogueMeta?.shops[row.store],
                        row.best
                      );
                      const allStoreOffers = row.best
                        ? [row.best, ...row.alternatives]
                        : [];
                      const isExpanded = Boolean(expandedStores[row.store]);
                      const offers = isExpanded
                        ? allStoreOffers
                        : allStoreOffers.slice(0, 3);
                      const hiddenCount = Math.max(0, allStoreOffers.length - offers.length);
                      const storeLoadedCount =
                        catalogueMeta?.shops[row.store]?.itemCount ?? 0;

                      return (
                        <div
                          key={row.store}
                          data-store-card={row.store}
                          className={`min-w-0 rounded-xl p-3.5 sm:p-4 border ${
                            isCheapest
                              ? 'bg-emerald-50/75 dark:bg-emerald-950/25 border-emerald-200/80 dark:border-emerald-900/50'
                              : 'bg-zinc-50 dark:bg-zinc-950/50 border-zinc-200/50 dark:border-zinc-800/70'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 pb-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <ShopLogo store={row.store} size="sm" />
                              {isCheapest && (
                                <span className="inline-flex items-center rounded-md bg-emerald-700 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                                  Cheapest
                                </span>
                              )}
                              <span
                                className={`text-xs font-bold ${loyalty.textClass}`}
                              >
                                {loyalty.name}
                              </span>
                              {row.sizeNote && (
                                <span
                                  className="text-[11px] font-semibold text-amber-800 dark:text-amber-300"
                                  title="Exact pack size unavailable at this store — check unit price below"
                                >
                                  · {row.sizeNote} (check unit price)
                                </span>
                              )}
                            </div>
                            {row.best && (() => {
                              const effectiveUnit = formatEffectiveUnitPrice(
                                row.best,
                                ownedCards
                              );
                              return (
                                <div className="text-right shrink-0 tabular-nums">
                                  <span
                                    className={`font-mono text-base font-bold ${
                                      singleSortBy === 'unit' && effectiveUnit
                                        ? 'text-emerald-700 dark:text-emerald-300'
                                        : 'text-zinc-900 dark:text-zinc-100'
                                    }`}
                                  >
                                    {singleSortBy === 'unit' && effectiveUnit
                                      ? effectiveUnit
                                      : formatZar(
                                          getSingleUnitPrice(row.best, ownedCards)
                                        )}
                                  </span>
                                  {singleSortBy === 'unit' ? (
                                    <p className="font-mono text-[11px] text-zinc-600 dark:text-zinc-300">
                                      {formatZar(
                                        getSingleUnitPrice(row.best, ownedCards)
                                      )}{' '}
                                      pack
                                    </p>
                                  ) : (
                                    effectiveUnit && (
                                      <p className="text-[10px] text-zinc-500 dark:text-zinc-400">
                                        {effectiveUnit}
                                      </p>
                                    )
                                  )}
                                </div>
                              );
                            })()}
                          </div>

                          <p
                            className={`text-[11px] font-medium flex flex-wrap items-center gap-x-1.5 gap-y-0.5 ${
                              fresh.ended
                                ? 'text-red-700 dark:text-red-400'
                                : fresh.expiringSoon
                                  ? 'text-amber-700 dark:text-amber-300'
                                  : 'text-zinc-500 dark:text-zinc-400'
                            }`}
                          >
                            {fresh.ended && (
                              <span className="rounded bg-red-100 dark:bg-red-950/70 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-red-800 dark:text-red-300">
                                Expired
                              </span>
                            )}
                            <span>{fresh.label}</span>
                            {ownedCards.includes('vitality') && loyalty.vitality && (
                              <span className="text-rose-700 dark:text-rose-300">
                                · Vitality {loyalty.vitality.program}
                              </span>
                            )}
                          </p>

                          {offers.length > 0 ? (
                            <div className="mt-2.5 flex items-start gap-3.5">
                              <ItemTile
                                name={offers[0].name}
                                category={offers[0].category}
                                store={offers[0].store}
                                image={offers[0].image}
                                imageWeb={offers[0].image_web}
                                imageUrl={offers[0].image_url}
                                size="md"
                              />
                              <div className="min-w-0 flex-1 space-y-2.5">
                                {offers.map((offer) => {
                                  const inOrderQty = order[offer.id] || 0;
                                  const effPrice = getEffectivePrice(
                                    offer,
                                    ownedCards
                                  );
                                  const hasCardDiscount = Boolean(
                                    offer.card && offer.cardPrice < offer.price
                                  );

                                  return (
                                    <div
                                      key={offer.id}
                                      className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"
                                    >
                                      <div className="min-w-0 flex-1">
                                        <button
                                          type="button"
                                          onClick={() => onOpenProduct(offer.id)}
                                          className="text-left text-xs font-semibold text-zinc-900 dark:text-zinc-100 hover:text-orange-700 dark:hover:text-orange-300 line-clamp-2"
                                        >
                                          {offer.name}
                                        </button>
                                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                                          <span className="font-medium text-orange-700 dark:text-orange-300">
                                            {offer.aisle}
                                          </span>
                                          {(() => {
                                            const offerUnit =
                                              formatEffectiveUnitPrice(
                                                offer,
                                                ownedCards
                                              );
                                            return offerUnit ? (
                                              <span>{offerUnit}</span>
                                            ) : null;
                                          })()}
                                          {hasCardDiscount && (
                                            <span className="font-semibold text-teal-800 dark:text-teal-300">
                                              {ownedCards.includes(offer.card!)
                                                ? `${loyalty.name}: ${formatZar(offer.cardPrice)}`
                                                : `Requires ${loyalty.name}: ${formatZar(offer.cardPrice)}`}{' '}
                                              <span className="font-normal text-zinc-500 dark:text-zinc-400">
                                                · Reg {formatZar(offer.price)}
                                              </span>
                                            </span>
                                          )}
                                          {!hasCardDiscount && (
                                            <span className="font-semibold text-zinc-700 dark:text-zinc-200">
                                              {formatZar(effPrice)}
                                              {offer.combo.regularPrice &&
                                                offer.combo.regularPrice > offer.price && (
                                                  <span className="ml-1 font-normal line-through text-zinc-500 dark:text-zinc-400">
                                                    {formatZar(offer.combo.regularPrice)}
                                                  </span>
                                                )}
                                            </span>
                                          )}
                                          {offer.multiBuy && (
                                            <span className="font-semibold text-[#005AA9] dark:text-sky-300">
                                              {offer.multiBuy.qty} for{' '}
                                              {formatZar(offer.multiBuy.bundlePrice)}
                                            </span>
                                          )}
                                        </div>
                                      </div>

                                      <div className="flex flex-wrap items-center justify-between gap-2 sm:justify-end shrink-0">
                                        <button
                                          type="button"
                                          onClick={() => onOpenProduct(offer.id)}
                                          className="min-h-[44px] rounded-xl bg-white dark:bg-zinc-900 px-3 text-xs font-semibold text-zinc-700 dark:text-zinc-300 shadow-[0_1px_2px_rgba(15,23,42,0.05)] dark:shadow-none hover:bg-zinc-100 dark:hover:bg-zinc-800"
                                        >
                                          View
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => onQuickAddProduct(offer)}
                                          className={`inline-flex min-h-[44px] items-center gap-1 rounded-xl px-3.5 text-xs font-semibold transition-colors ${
                                            inOrderQty > 0
                                              ? 'bg-emerald-700 text-white'
                                              : 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 hover:bg-zinc-800 dark:hover:bg-zinc-200'
                                          }`}
                                        >
                                          {inOrderQty > 0 ? (
                                            <>
                                              <Check
                                                className="h-3.5 w-3.5"
                                                aria-hidden="true"
                                              />
                                              <span>({inOrderQty})</span>
                                            </>
                                          ) : (
                                            <>
                                              <Plus
                                                className="h-3.5 w-3.5"
                                                aria-hidden="true"
                                              />
                                              <span>Add</span>
                                            </>
                                          )}
                                        </button>
                                      </div>
                                    </div>
                                  );
                                })}

                                {(hiddenCount > 0 || isExpanded) &&
                                  allStoreOffers.length > 3 && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setExpandedStores((prev) => ({
                                          ...prev,
                                          [row.store]: !prev[row.store],
                                        }))
                                      }
                                      className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-white dark:bg-zinc-900 px-2.5 text-[11px] font-semibold text-orange-700 dark:text-orange-300 hover:bg-orange-50 dark:hover:bg-orange-950/40"
                                    >
                                      {isExpanded
                                        ? 'Show fewer'
                                        : `Show ${hiddenCount} more at ${row.label}`}
                                      {(row.totalMatches ?? allStoreOffers.length) >
                                      allStoreOffers.length && !isExpanded
                                        ? ` (${row.totalMatches} total)`
                                        : ''}
                                    </button>
                                  )}
                              </div>
                            </div>
                          ) : (
                            <p className="mt-2.5 text-xs text-zinc-500 dark:text-zinc-400">
                              {storeLoadedCount === 0
                                ? `${row.label} catalogue could not be loaded in this snapshot.`
                                : `No matching item in the current ${row.label} catalogue snapshot`}
                              {shopInfo.limitedSelection && storeLoadedCount > 0
                                ? ' (limited range loaded).'
                                : storeLoadedCount > 0
                                  ? '.'
                                  : ''}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </>
              ) : (
                <div className="rounded-xl bg-zinc-50 dark:bg-zinc-950/50 p-4 text-xs text-zinc-600 dark:text-zinc-400 space-y-1">
                  <p className="font-semibold text-zinc-800 dark:text-zinc-200">
                    {/^\s*\d{6,14}\s*$/.test(singleQuery)
                      ? `Barcode "${singleQuery.trim()}" was not found in store catalogues.`
                      : /\b(?:spar|boxer)\b/i.test(singleQuery)
                        ? 'SPAR and Boxer catalogues are not loaded yet (coming soon).'
                        : `No specials matched “${singleQuery.trim()}” right now.`}
                  </p>
                  <p>
                    {/^\s*\d{6,14}\s*$/.test(singleQuery)
                      ? 'Our current store snapshots do not include EAN barcode numbers yet — try typing the product name instead (e.g. Sunfoil 2L, milk, bread).'
                      : 'Check the spelling or try a shorter name like “milk”, “bread”, “Sunfoil”, or “eggs”.'}
                  </p>
                </div>
              )}
            </div>
          ) : null}
        </section>
      )}

      {/* ============================================================
          PRICE WATCHLIST & NEAREST STORES (On Demand)
      ============================================================ */}
      {showMoreTools && step === 'results' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-stretch">
          <div className="lg:col-span-6">
            <section className="h-full rounded-2xl bg-white dark:bg-zinc-900 p-5 shadow-[0_2px_10px_rgba(15,23,42,0.05)] dark:shadow-none">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-bold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
                  <BellRing
                    className="h-4 w-4 text-orange-700 dark:text-orange-300"
                    aria-hidden="true"
                  />
                  <span>{t(language, 'watchlist_title')}</span>
                </h2>
                <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400 tabular-nums">
                  {watchedItems.length} watched
                </span>
              </div>
              <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
                Track essentials and set an optional max Rand target to spot
                real specials automatically.
              </p>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const q = watchQuery.trim();
                  if (!q) return;
                  const parsedTarget = Number(watchTarget);
                  onAddWatchQuery(
                    q,
                    parsedTarget > 0 ? parsedTarget : undefined
                  );
                  setWatchQuery('');
                  setWatchTarget('');
                }}
                className="mt-3 flex flex-wrap gap-2 sm:flex-nowrap"
              >
                <input
                  type="text"
                  value={watchQuery}
                  onChange={(e) => setWatchQuery(e.target.value)}
                  placeholder="e.g. cooking oil, coffee, nappies"
                  aria-label="Item to watch for specials"
                  className="min-h-[44px] min-w-0 flex-1 rounded-xl bg-zinc-100/90 dark:bg-zinc-950 px-3 text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-orange-600/40"
                />
                <input
                  type="number"
                  min={0}
                  step={5}
                  value={watchTarget}
                  onChange={(e) => setWatchTarget(e.target.value)}
                  placeholder="Max R"
                  aria-label="Target max price in Rand"
                  className="min-h-[44px] w-20 rounded-xl bg-zinc-100/90 dark:bg-zinc-950 px-2.5 text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-orange-600/40 tabular-nums"
                />
                <button
                  type="submit"
                  className="min-h-[44px] shrink-0 rounded-xl bg-orange-700 px-3.5 text-xs font-semibold text-white hover:bg-orange-800 transition-colors"
                >
                  Watch
                </button>
              </form>

              {watchedItems.length > 0 && (
                <div className="mt-4 space-y-1.5 rounded-xl bg-zinc-50 dark:bg-zinc-950/50 p-1.5">
                  {watchedItems.map((watched) => {
                    const match = watchlistMatches.find(
                      (m) => m.watch.id === watched.id
                    );
                    const bestProduct = match?.bestProduct;
                    const underTarget = Boolean(match?.underTarget);

                    return (
                      <div
                        key={watched.id}
                        className="flex items-center justify-between gap-3 rounded-lg bg-white dark:bg-zinc-900/70 p-3 shadow-[0_1px_3px_rgba(15,23,42,0.03)] dark:shadow-none"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                              {watched.query}
                            </span>
                            {watched.targetPrice !== undefined && (
                              <span className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400 tabular-nums">
                                ≤ {formatZar(watched.targetPrice)}
                              </span>
                            )}
                            {underTarget && bestProduct && (
                              <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                                Deal hit
                              </span>
                            )}
                          </div>
                          {bestProduct && match ? (
                            <button
                              type="button"
                              onClick={() => onOpenProduct(bestProduct.id)}
                              className="mt-0.5 text-left text-[11px] text-zinc-600 dark:text-zinc-300 hover:text-orange-700 dark:hover:text-orange-300 line-clamp-1"
                            >
                              {getShopInfo(bestProduct.store).label}:{' '}
                              <span className="font-mono font-bold text-zinc-900 dark:text-zinc-100">
                                {formatZar(match.effectivePrice)}
                              </span>{' '}
                              — {bestProduct.name}
                            </button>
                          ) : (
                            <p className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                              No active special matched yet
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => onRemoveWatchId(watched.id)}
                          aria-label={`Remove ${watched.query} from watchlist`}
                          className="flex min-h-[36px] min-w-[36px] shrink-0 items-center justify-center rounded-lg text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-700 dark:hover:text-zinc-200"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>

          <div className="lg:col-span-6">
            <NearbyStoresCard
              language={language}
              mapsApiKey={mapsApiKey}
              mapsQuotaExceeded={mapsQuotaExceeded}
              mode={mode}
              activeSplitStores={basketSplit.buckets.map((b) => b.store)}
              onNotify={onNotify}
            />
          </div>
        </div>
      )}

      <VoiceConfirmationDialog
        open={voiceConfirmOpen}
        items={voiceConfirmItems}
        catalogue={catalogue}
        isVoiceSupported={isVoiceSupported}
        voiceError={voiceError}
        isListeningMore={isVoiceListening && voiceConfirmOpen}
        liveTranscript={voiceLiveTranscript}
        onUpdateItems={setVoiceConfirmItems}
        onConfirmAdd={handleConfirmVoiceItems}
        onTryAgain={handleVoiceTryAgain}
        onSpeakMore={handleVoiceSpeakMore}
        onStopSpeakMore={handleStopVoice}
        onClose={() => {
          if (voiceControllerRef.current?.active) {
            voiceControllerRef.current.stop();
          }
          setVoiceConfirmOpen(false);
          setVoiceError(null);
        }}
      />
    </div>
  );
}
