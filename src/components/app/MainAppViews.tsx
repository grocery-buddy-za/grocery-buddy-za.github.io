import {lazy, type ReactNode, type RefObject, Suspense, useEffect, useMemo, useState} from 'react';
import {PriceDropBanner} from '../PriceDropBanner';
import {trackEvent} from '../../lib/analytics';
import {recordMeaningfulInstallAction} from '../../lib/installPromo';
import {useJhbTodayIso} from '../../hooks/useJhbTodayIso';
import {filterCurrentSpecials, formatZar} from '../../lib/format';
import type {GoogleUser} from '../../lib/google';
import {
  buildOrderFromMode,
  searchSingleItemComparison,
  smartFillUnderBudget,
  sortSingleItemOffersByMode,
  type SingleItemSortMode,
} from '../../lib/matcher';
import {applyOrderStoreReplacements} from '../../lib/listStorePricing';
import {type PersistedAppState, STARTER_PANTRY_ITEMS} from '../../lib/offlineDb';
import {decodeSharedListLink, type SharedSimpleListItem} from '../../lib/sharedListLink';
import type {
  AppView,
  BudgetItemTier,
  CatalogueMeta,
  CategoryKey,
  CustomListItem,
  IndexedProduct,
  LanguageCode,
  LoyaltyCardKey,
  MealPlanResult,
  PantryStorage,
  ShopComparisonRow,
  ShopKey,
  ShopMode,
  SpendLogEntry,
  Stokvel,
} from '../../types/grocery';
import {SharedListBanner} from '../buddy/SharedListBanner';
import type {BuddyStep} from '../BuddyView';
import {ErrorBoundary} from '../ErrorBoundary';
import type {FeedbackPrefill} from '../FeedbackSection';
import {HomeScreen} from '../HomeScreen';
import {ViewSkeleton} from '../ViewSkeleton';

const BuddyView = lazy(() =>
  import('../BuddyView').then((m) => ({default: m.BuddyView}))
);
const OrderView = lazy(() =>
  import('../OrderView').then((m) => ({default: m.OrderView}))
);
const PantryMealBuddyView = lazy(() =>
  import('../PantryMealBuddyView').then((m) => ({default: m.PantryMealBuddyView}))
);
const SaveTechCacheView = lazy(() =>
  import('../SaveTechCacheView').then((m) => ({default: m.SaveTechCacheView}))
);
const SpecialsView = lazy(() =>
  import('../SpecialsView').then((m) => ({default: m.SpecialsView}))
);
const StokvelView = lazy(() =>
  import('../stokvel/StokvelView').then((m) => ({default: m.StokvelView}))
);

interface MainAppViewsProps {
  view: AppView;
  notFoundRoute: boolean;
  backendWaking: boolean;
  language: LanguageCode;
  user: GoogleUser | null;
  fbAuthUid: string | null;
  appState: PersistedAppState;
  updateState: (updater: (prev: PersistedAppState) => PersistedAppState) => void;
  catalogue: IndexedProduct[];
  catalogueMeta: CatalogueMeta | null;
  catalogueStatus: 'loading' | 'ready' | 'error';
  catalogueWarning: string | null;
  fullCatalogueLoaded?: boolean;
  isLoadingFullCatalogue?: boolean;
  fullCatalogueError?: string | null;
  onRetryFullCatalogue?: () => void;
  loadedShops?: Partial<Record<ShopKey, boolean>>;
  loadingShops?: Partial<Record<ShopKey, boolean>>;
  shopErrors?: Partial<Record<ShopKey, string>>;
  onEnsureShopCatalogue?: (shop: ShopKey) => Promise<boolean>;
  onRetryShopCatalogue?: (shop: ShopKey) => void;
  loadedCategories?: Partial<Record<CategoryKey, boolean>>;
  loadingCategories?: Partial<Record<CategoryKey, boolean>>;
  categoryErrors?: Partial<Record<CategoryKey, string>>;
  onRetryCategoryChunk?: (cat: CategoryKey) => void;
  byId: Map<string, IndexedProduct>;
  ownedCards: LoyaltyCardKey[];
  costPerExtraStore: number;
  comparison: {mixTotal: number; rows: ShopComparisonRow[]};
  spent: number;
  orderCount: number;
  mapsApiKey: string;
  mapsQuotaExceeded: boolean;
  showUnitPrices: boolean;
  quickItemQuery: string;
  quickSearchNonce: number;
  homeResetNonce: number;
  onSetQuickItemQuery: (q: string) => void;
  onToggleUnitPrices: () => void;
  onLoadCategoryChunk: (cat: CategoryKey) => Promise<void>;
  onRetryCatalogue: () => void;
  onGoHome: () => void;
  onNavigate: (view: AppView) => void;
  onOpenProduct: (id: string) => void;
  onOpenFamilySync: () => void;
  onOpenBarcodeScanner: () => void;
  onOpenHowItWorks: () => void;
  onOpenProfile: () => void;
  onReportWrongPrice: (prod: IndexedProduct, page: AppView) => void;
  onOpenBrokenLinkReport: () => void;
  onQuickItemShortcut: (q: string) => void;
  onStepChange: (step: BuddyStep) => void;
  onNotify: (msg: string) => void;
  onOpenBudgetSetup: () => void;
  onOpenReceiptScanner: () => void;
  onEnsureFullCatalogue?: () => Promise<boolean>;
  actions: {
    handleToggleCard: (card: LoyaltyCardKey) => void;
    handleSelectSavedList: (id: string) => void;
    handleCreateSavedList: (name: string) => void;
    handleRenameSavedList: (id: string, name: string) => void;
    handleDeleteSavedList: (id: string) => void;
    handleApplySubstitute: (needId: string, substituteProduct: IndexedProduct) => void;
    handleApplyStoreWithSubstitutes: (
      store: import('../../types/grocery').ShopKey,
      substitutes: import('../../types/grocery').SubstituteSuggestion[]
    ) => void;
    handleUpdateNeedQty: (needId: string, delta: number) => void;
    handleSearchList: (rawText: string, append: boolean, pinnedOverrides?: Record<string, string>) => {matched: number; missed: string[]};
    handleQuickAddProduct: (prod: IndexedProduct) => void;
    handleSyncOrderFromNeeds: () => void;
    handleToggleOrder: (id: string) => void;
    handleToggleWatchProduct: (prod: IndexedProduct) => void;
    handleAddPantryItem: (name: string, qty: string, storage: PantryStorage) => void;
    handleAddMissingToShoppingList: (names: string[]) => void;
    handleMoveCheckedToPantry: () => void;
    handleSetBudgetItemTier: (needId: string, tier: BudgetItemTier) => void;
    handleToggleRejectBudgetSwap: (swapId: string) => void;
    handleApplyBudgetBasket: (nextOrder: Record<string, number>, savedAmount: number) => void;
    handleDeleteAllReceiptSlips: () => Promise<void>;
    handleSaveStokvel: (stokvel: Stokvel) => void;
    handleDeleteStokvel: (id: string) => void;
  };
  onSetFeedbackPrefill?: (prefill: FeedbackPrefill) => void;
  scrollAreaRef?: RefObject<HTMLElement | null>;
  footer?: ReactNode;
}

export function MainAppViews({
  view,
  notFoundRoute,
  backendWaking,
  language,
  user,
  fbAuthUid,
  appState,
  updateState,
  catalogue,
  catalogueMeta,
  catalogueStatus,
  catalogueWarning,
  fullCatalogueLoaded = false,
  isLoadingFullCatalogue = false,
  fullCatalogueError = null,
  onRetryFullCatalogue,
  loadedShops,
  loadingShops,
  shopErrors,
  onEnsureShopCatalogue,
  onRetryShopCatalogue,
  loadedCategories,
  loadingCategories,
  categoryErrors,
  onRetryCategoryChunk,
  byId,
  ownedCards,
  costPerExtraStore,
  comparison,
  spent,
  orderCount,
  mapsApiKey,
  mapsQuotaExceeded,
  showUnitPrices,
  quickItemQuery,
  quickSearchNonce,
  homeResetNonce,
  onSetQuickItemQuery,
  onToggleUnitPrices,
  onLoadCategoryChunk,
  onRetryCatalogue,
  onGoHome,
  onNavigate,
  onOpenProduct,
  onOpenFamilySync,
  onOpenBarcodeScanner,
  onOpenHowItWorks,
  onOpenProfile,
  onReportWrongPrice,
  onOpenBrokenLinkReport,
  onQuickItemShortcut,
  onStepChange,
  onNotify,
  onOpenBudgetSetup,
  onOpenReceiptScanner,
  onEnsureFullCatalogue,
  actions,
  scrollAreaRef,
  footer,
}: MainAppViewsProps) {
  const [sharedListItems, setSharedListItems] = useState<SharedSimpleListItem[]>([]);
  const [buddyOpened, setBuddyOpened] = useState<boolean>(() => appState.needs.length > 0);
  const [buddyLaunchAction, setBuddyLaunchAction] = useState<'quick' | 'blank' | 'voice' | null>(null);
  const [buddyInitialStep, setBuddyInitialStep] = useState<BuddyStep | undefined>(undefined);
  const [homeSortMode, setHomeSortMode] = useState<SingleItemSortMode>('price');
  const [homeExpandedStores, setHomeExpandedStores] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (appState.needs.length > 0 || quickSearchNonce > 0) {
      setBuddyOpened(true);
    }
  }, [appState.needs.length, quickSearchNonce]);

  useEffect(() => {
    setHomeExpandedStores({});
  }, [quickItemQuery]);

  const todayIso = useJhbTodayIso();
  const activeCatalogue = useMemo(
    () => filterCurrentSpecials(catalogue, catalogueMeta?.shops, todayIso),
    [catalogue, catalogueMeta, todayIso]
  );
  const activeById = useMemo(() => {
    const map = new Map<string, IndexedProduct>();
    for (const p of activeCatalogue) map.set(p.id, p);
    return map;
  }, [activeCatalogue]);

  const homeSingleResult = useMemo(
    () =>
      !buddyOpened && quickItemQuery.trim()
        ? searchSingleItemComparison(quickItemQuery, activeCatalogue, ownedCards)
        : null,
    [buddyOpened, quickItemQuery, activeCatalogue, ownedCards]
  );
  const homeSortedSingleResult = useMemo(
    () =>
      homeSingleResult
        ? sortSingleItemOffersByMode(homeSingleResult, homeSortMode, ownedCards)
        : null,
    [homeSingleResult, homeSortMode, ownedCards]
  );
  const isVoiceSupported = useMemo(() => {
    if (typeof window === 'undefined') return false;
    const w = window as Window & {
      SpeechRecognition?: unknown;
      webkitSpeechRecognition?: unknown;
    };
    return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const search = window.location.search || '';
    if (!search.includes('list=')) return;
    let active = true;
    void decodeSharedListLink(search).then((items) => {
      if (active && items && items.length > 0) {
        setSharedListItems(items);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (view === 'specials') trackEvent('specials_viewed');
    if (
      view === 'order' ||
      view === 'pantry' ||
      view === 'stokvel' ||
      view === 'tech'
    ) {
      void onEnsureFullCatalogue?.();
    }
  }, [onEnsureFullCatalogue, view]);

  const clearSharedListParam = () => {
    setSharedListItems([]);
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    if (!params.has('list')) return;
    params.delete('list');
    const qs = params.toString();
    window.history.replaceState(
      {view},
      '',
      `${window.location.pathname}${qs ? `?${qs}` : ''}`
    );
  };

  return (
    <main
      id="scroll-area"
      ref={scrollAreaRef}
      className="flex-1 min-h-0 w-full max-w-full overflow-y-auto overflow-x-hidden px-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom,0px))] sm:px-4 sm:py-5"
    >
      {backendWaking && (
        <div
          role="status"
          aria-live="polite"
          className="mb-3 rounded-xl border border-[var(--gb-border)] bg-[var(--gb-warning-bg)] px-3.5 py-2 text-xs font-medium text-[var(--gb-warning)] text-center"
        >
          Waking up server&hellip; this can take a few seconds on free hosting. Your lists &amp; specials continue working offline.
        </div>
      )}

      {sharedListItems.length > 0 && (
        <SharedListBanner
          items={sharedListItems}
          catalogue={catalogue}
          catalogueMeta={catalogueMeta}
          ownedCards={ownedCards}
          catalogueStatus={catalogueStatus}
          fullCatalogueLoaded={fullCatalogueLoaded}
          isLoadingFullCatalogue={isLoadingFullCatalogue}
          fullCatalogueError={fullCatalogueError}
          onEnsureFullCatalogue={onEnsureFullCatalogue}
          onRetryFullCatalogue={onRetryFullCatalogue}
          onAddToMyList={(rawText) => {
            const res = actions.handleSearchList(rawText, true);
            trackEvent('list_created');
            recordMeaningfulInstallAction();
            clearSharedListParam();
            onNavigate('buddy');
            onNotify(
              res.matched > 0
                ? `Added ${res.matched} shared item${res.matched === 1 ? '' : 's'} to your list!`
                : 'Shared items added to your list!'
            );
          }}
          onDismiss={clearSharedListParam}
        />
      )}

      <div className="min-h-[100svh]">
      <ErrorBoundary resetKey={notFoundRoute ? '404' : view} compact>
        <Suspense fallback={<ViewSkeleton />}>
          {notFoundRoute ? (
            <section
              aria-labelledby="not-found-heading"
              data-testid="not-found-view"
              className="mx-auto my-8 max-w-lg rounded-3xl bg-[var(--gb-surface)] p-7 sm:p-9 text-center shadow-[var(--gb-shadow-card)] border border-[var(--gb-border)] space-y-4"
            >
              <span className="inline-flex items-center rounded-full bg-[var(--gb-brand)] px-3 py-1 text-xs font-bold uppercase tracking-wider text-[var(--gb-on-brand)]">
                404 · Page Not Found
              </span>
              <h1 id="not-found-heading" className="font-display text-2xl font-bold text-[var(--gb-text)]">
                We couldn&rsquo;t find that aisle
              </h1>
              <p className="text-sm text-[var(--gb-text-muted)]">
                The page or link you followed doesn&rsquo;t exist. Jump back to compare your grocery basket or browse current SA store specials.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={onGoHome}
                  className="min-h-[48px] rounded-xl bg-[var(--gb-brand)] px-5 text-sm font-semibold text-[var(--gb-on-brand)] hover:bg-[var(--gb-brand-hover)] transition-colors"
                >
                  Go to Compare
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('specials')}
                  className="min-h-[48px] rounded-xl bg-[var(--gb-surface-alt)] px-5 text-sm font-semibold text-[var(--gb-text)] hover:opacity-85 transition-colors"
                >
                  Browse Specials
                </button>
                <button
                  type="button"
                  onClick={onOpenBrokenLinkReport}
                  className="min-h-[48px] rounded-xl px-4 text-xs font-semibold text-[var(--gb-text-muted)] underline underline-offset-2 hover:text-[var(--gb-text)]"
                >
                  Report broken link
                </button>
              </div>
            </section>
          ) : (
            <>
              {(view === 'buddy' || view === 'specials') && (
                <PriceDropBanner
                  watchedItems={appState.watchedItems}
                  catalogue={activeCatalogue}
                  catalogueMeta={catalogueMeta}
                  ownedCards={ownedCards}
                  ready={fullCatalogueLoaded}
                  onOpenProduct={onOpenProduct}
                />
              )}
              {view === 'buddy' && !buddyOpened && (
                <HomeScreen
                  language={language}
                  user={user}
                  activeView="buddy"
                  orderCount={orderCount}
                  catalogue={catalogue}
                  catalogueMeta={catalogueMeta}
                  catalogueStatus={catalogueStatus}
                  catalogueWarning={catalogueWarning}
                  fullCatalogueLoaded={fullCatalogueLoaded}
                  isLoadingFullCatalogue={isLoadingFullCatalogue}
                  fullCatalogueError={fullCatalogueError}
                  enablePriceHistory={fullCatalogueLoaded}
                  onRetryLoad={onRetryCatalogue}
                  onRetryFullCatalogue={onRetryFullCatalogue}
                  ownedCards={ownedCards}
                  onToggleCard={actions.handleToggleCard}
                  order={appState.order}
                  needsCount={appState.needs.length}
                  spendingHistory={appState.spendingHistory}
                  singleQuery={quickItemQuery}
                  onSingleQueryChange={onSetQuickItemQuery}
                  sortedSingleResult={homeSortedSingleResult}
                  singleSortMode={homeSortMode}
                  onSingleSortModeChange={setHomeSortMode}
                  expandedStores={homeExpandedStores}
                  onToggleStoreExpand={(store) =>
                    setHomeExpandedStores((prev) => ({...prev, [store]: !prev[store]}))
                  }
                  isVoiceSupported={isVoiceSupported}
                  onStartQuickList={() => {
                    void onEnsureFullCatalogue?.();
                    setBuddyInitialStep('build');
                    setBuddyLaunchAction('quick');
                    setBuddyOpened(true);
                  }}
                  onStartWithVoice={() => {
                    void onEnsureFullCatalogue?.();
                    setBuddyInitialStep('build');
                    setBuddyLaunchAction('voice');
                    setBuddyOpened(true);
                  }}
                  onStartBlankList={() => {
                    void onEnsureFullCatalogue?.();
                    setBuddyInitialStep('build');
                    setBuddyLaunchAction('blank');
                    setBuddyOpened(true);
                  }}
                  onViewActiveBasket={() => {
                    void onEnsureFullCatalogue?.();
                    setBuddyInitialStep('results');
                    setBuddyOpened(true);
                  }}
                  onCompareOnList={(query) => {
                    void onEnsureFullCatalogue?.();
                    trackEvent('compare_run');
                    recordMeaningfulInstallAction();
                    actions.handleSearchList(query, appState.needs.length > 0);
                    setBuddyInitialStep('results');
                    setBuddyOpened(true);
                  }}
                  onQuickAddProduct={actions.handleQuickAddProduct}
                  onOpenProduct={onOpenProduct}
                  onReportWrongPrice={(prod) => onReportWrongPrice(prod, 'buddy')}
                  onNavigate={onNavigate}
                  onGoHome={onGoHome}
                  onOpenHowItWorks={onOpenHowItWorks}
                  onOpenProfile={onOpenProfile}
                  budgetConfig={appState.budgetConfig}
                  acceptedBudgetSwapSavings={appState.acceptedBudgetSwapSavings}
                  onOpenBudgetSetup={onOpenBudgetSetup}
                />
              )}

              {view === 'buddy' && buddyOpened && (
                <BuddyView
                  homeResetNonce={homeResetNonce}
                  initialStep={buddyInitialStep}
                  initialLaunchAction={buddyLaunchAction}
                  onLaunchActionConsumed={() => setBuddyLaunchAction(null)}
                  fullCatalogueLoaded={fullCatalogueLoaded}
                  isLoadingFullCatalogue={isLoadingFullCatalogue}
                  fullCatalogueError={fullCatalogueError}
                  enablePriceHistory={fullCatalogueLoaded}
                  onRetryFullCatalogue={onRetryFullCatalogue}
                  onEnsureFullCatalogue={onEnsureFullCatalogue}
                  language={language}
                  user={user}
                  budget={appState.budget}
                  onBudgetChange={(next) => updateState((prev) => ({...prev, budget: next}))}
                  spent={spent}
                  needs={appState.needs}
                  mode={appState.mode}
                  order={appState.order}
                  customItems={appState.customItems}
                  ownedCards={ownedCards}
                  onToggleCard={actions.handleToggleCard}
                  costPerExtraStore={costPerExtraStore}
                  onCostPerExtraStoreChange={(next) =>
                    updateState((prev) => ({...prev, costPerExtraStore: next}))
                  }
                  savedLists={appState.savedLists}
                  activeListId={appState.activeListId}
                  onSelectSavedList={actions.handleSelectSavedList}
                  onCreateSavedList={(name) => {
                    trackEvent('list_created');
                    recordMeaningfulInstallAction();
                    actions.handleCreateSavedList(name);
                  }}
                  onRenameSavedList={actions.handleRenameSavedList}
                  onDeleteSavedList={actions.handleDeleteSavedList}
                  onApplySubstitute={actions.handleApplySubstitute}
                  onApplyStoreWithSubstitutes={actions.handleApplyStoreWithSubstitutes}
                  onUpdateNeedQty={actions.handleUpdateNeedQty}
                  onOpenBarcodeScanner={onOpenBarcodeScanner}
                  mapsApiKey={mapsApiKey}
                  mapsQuotaExceeded={mapsQuotaExceeded}
                  onSelectMode={(mode: ShopMode) =>
                    updateState((prev) => ({
                      ...prev,
                      mode,
                      order: buildOrderFromMode(
                        prev.needs,
                        mode,
                        activeById,
                        prev.ownedCards ?? []
                      ),
                    }))
                  }
                  comparison={comparison}
                  byId={activeById}
                  catalogue={activeCatalogue}
                  orderCount={orderCount}
                  catalogueMeta={catalogueMeta}
                  watchedItems={appState.watchedItems}
                  spendingHistory={appState.spendingHistory}
                  familyCode={appState.familyCode}
                  onAddWatchQuery={(query, targetPrice) => {
                    updateState((prev) => ({
                      ...prev,
                      watchedItems: [
                        {
                          id: `watch-${Date.now().toString(36)}`,
                          query,
                          targetPrice,
                          createdAt: Date.now(),
                        },
                        ...prev.watchedItems,
                      ],
                    }));
                    onNotify(`Added "${query}" to price watchlist`);
                  }}
                  onRemoveWatchId={(id) =>
                    updateState((prev) => ({
                      ...prev,
                      watchedItems: prev.watchedItems.filter((w) => w.id !== id),
                    }))
                  }
                  onOpenFamilySync={onOpenFamilySync}
                  onSearchList={(rawText, append, pinnedOverrides) => {
                    void onEnsureFullCatalogue?.();
                    trackEvent('compare_run');
                    recordMeaningfulInstallAction();
                    return actions.handleSearchList(rawText, append, pinnedOverrides);
                  }}
                  onQuickAddProduct={actions.handleQuickAddProduct}
                  onSyncOrderFromNeeds={actions.handleSyncOrderFromNeeds}
                  onSmartFill={() => {
                    const res = smartFillUnderBudget(
                      appState.needs,
                      appState.budget,
                      activeById,
                      ownedCards,
                      activeCatalogue,
                      costPerExtraStore
                    );
                    updateState((prev) => ({...prev, mode: 'mix', order: res.order}));
                    const changes: string[] = [];
                    if (res.downsizedCount) changes.push(`${res.downsizedCount} trimmed`);
                    if (res.swappedCount) changes.push(`${res.swappedCount} swapped`);
                    if (res.droppedCount) changes.push(`${res.droppedCount} dropped`);
                    onNotify(
                      changes.length
                        ? `Order adjusted (${changes.join(', ')})`
                        : 'Order adjusted to fit budget'
                    );
                    return {
                      total: res.total,
                      dropped: res.droppedCount,
                      downsized: res.downsizedCount,
                      swapped: res.swappedCount,
                    };
                  }}
                  onClearList={() =>
                    updateState((prev) => ({
                      ...prev,
                      needs: [],
                      order: {},
                      checkedIds: [],
                      mode: 'mix',
                    }))
                  }
                  onNavigate={onNavigate}
                  onGoHome={onGoHome}
                  onOpenProduct={onOpenProduct}
                  onNotify={onNotify}
                  singleQuery={quickItemQuery}
                  onSingleQueryChange={onSetQuickItemQuery}
                  quickSearchNonce={quickSearchNonce}
                  catalogueStatus={catalogueStatus}
                  catalogueWarning={catalogueWarning}
                  onRetryLoad={onRetryCatalogue}
                  onOpenHowItWorks={onOpenHowItWorks}
                  onOpenProfile={onOpenProfile}
                  onReportWrongPrice={(prod) => onReportWrongPrice(prod, 'buddy')}
                  onStepChange={onStepChange}
                  budgetConfig={appState.budgetConfig}
                  budgetItemTiers={appState.budgetItemTiers}
                  rejectedBudgetSwapIds={appState.rejectedBudgetSwapIds}
                  acceptedBudgetSwapSavings={appState.acceptedBudgetSwapSavings}
                  onOpenBudgetSetup={onOpenBudgetSetup}
                  onChangeBudgetItemTier={actions.handleSetBudgetItemTier}
                  onToggleRejectBudgetSwap={actions.handleToggleRejectBudgetSwap}
                  onApplyBudgetBasket={(nextOrder, savedAmount) => {
                    actions.handleApplyBudgetBasket(nextOrder, savedAmount);
                    onNavigate('order');
                  }}
                />
              )}

              {view === 'pantry' && (
                <PantryMealBuddyView
                  language={language}
                  pantryItems={appState.pantryItems}
                  mealPlan={appState.lastMealPlan}
                  catalogue={activeCatalogue}
                  catalogueMeta={catalogueMeta}
                  onAddPantryItem={actions.handleAddPantryItem}
                  onRemovePantryItem={(id) =>
                    updateState((prev) => ({
                      ...prev,
                      pantryItems: prev.pantryItems.filter((i) => i.id !== id),
                    }))
                  }
                  onClearPantry={() => updateState((prev) => ({...prev, pantryItems: []}))}
                  onResetStarterPantry={() =>
                    updateState((prev) => ({...prev, pantryItems: STARTER_PANTRY_ITEMS}))
                  }
                  onSaveMealPlan={(plan: MealPlanResult) =>
                    updateState((prev) => ({...prev, lastMealPlan: plan}))
                  }
                  onAddMissingToShoppingList={actions.handleAddMissingToShoppingList}
                  onAddScannedToOrder={actions.handleQuickAddProduct}
                  onNavigate={onNavigate}
                  onNotify={onNotify}
                />
              )}

              {view === 'specials' && (
                <SpecialsView
                  language={language}
                  catalogue={catalogue}
                  catalogueMeta={catalogueMeta}
                  catalogueStatus={catalogueStatus}
                  catalogueWarning={catalogueWarning}
                  fullCatalogueLoaded={fullCatalogueLoaded}
                  isLoadingFullCatalogue={isLoadingFullCatalogue}
                  fullCatalogueError={fullCatalogueError}
                  loadedShops={loadedShops}
                  loadingShops={loadingShops}
                  shopErrors={shopErrors}
                  loadedCategories={loadedCategories}
                  loadingCategories={loadingCategories}
                  categoryErrors={categoryErrors}
                  onEnsureFullCatalogue={onEnsureFullCatalogue}
                  onRetryFullCatalogue={onRetryFullCatalogue}
                  onEnsureShopCatalogue={onEnsureShopCatalogue}
                  onRetryShopCatalogue={onRetryShopCatalogue}
                  onRetryCategoryChunk={onRetryCategoryChunk}
                  onRetryLoad={onRetryCatalogue}
                  order={appState.order}
                  ownedCards={ownedCards}
                  onToggleCard={actions.handleToggleCard}
                  watchedItems={appState.watchedItems}
                  showUnitPrices={showUnitPrices}
                  onToggleUnitPrices={onToggleUnitPrices}
                  onSelectCategoryChunk={(cat) => {
                    if (cat !== 'all') {
                      void onLoadCategoryChunk(cat);
                    }
                  }}
                  onToggleOrder={actions.handleToggleOrder}
                  onToggleWatch={actions.handleToggleWatchProduct}
                  onOpenProduct={onOpenProduct}
                  onQuickItemShortcut={onQuickItemShortcut}
                  onOpenBarcodeScanner={onOpenBarcodeScanner}
                />
              )}

              {view === 'order' && (
                <OrderView
                  language={language}
                  order={appState.order}
                  byId={byId}
                  checkedIds={appState.checkedIds}
                  customItems={appState.customItems}
                  budget={appState.budget}
                  ownedCards={ownedCards}
                  onToggleCard={actions.handleToggleCard}
                  catalogueMeta={catalogueMeta}
                  catalogueUpdated={catalogueMeta?.updated}
                  spendingHistory={appState.spendingHistory}
                  showUnitPrices={showUnitPrices}
                  onToggleUnitPrices={onToggleUnitPrices}
                  onRecordSpend={(entry: Omit<SpendLogEntry, 'id'>) => {
                    updateState((prev) => ({
                      ...prev,
                      spendingHistory: [
                        {id: `sp-${Date.now().toString(36)}`, ...entry},
                        ...prev.spendingHistory,
                      ].slice(0, 50),
                    }));
                    onNotify(
                      `Logged ${formatZar(entry.totalSpent)} (${formatZar(entry.estimatedSaved)} saved)`
                    );
                  }}
                  onRemoveSpendEntry={(id) =>
                    updateState((prev) => ({
                      ...prev,
                      spendingHistory: prev.spendingHistory.filter((s) => s.id !== id),
                    }))
                  }
                  onUpdateQty={(id, delta) =>
                    updateState((prev) => {
                      const nextQty = (prev.order[id] || 0) + delta;
                      const nextOrder = {...prev.order};
                      if (nextQty <= 0) delete nextOrder[id];
                      else nextOrder[id] = nextQty;
                      return {...prev, order: nextOrder};
                    })
                  }
                  onRemoveOrderItem={(id) =>
                    updateState((prev) => {
                      const nextOrder = {...prev.order};
                      delete nextOrder[id];
                      return {...prev, order: nextOrder};
                    })
                  }
                  onToggleChecked={(id) =>
                    updateState((prev) => ({
                      ...prev,
                      checkedIds: prev.checkedIds.includes(id)
                        ? prev.checkedIds.filter((x) => x !== id)
                        : [...prev.checkedIds, id],
                    }))
                  }
                  onAddCustomItem={(name, estimatedPrice) =>
                    updateState((prev) => ({
                      ...prev,
                      customItems: [
                        ...prev.customItems,
                        {
                          id: `custom-${Date.now()}`,
                          name,
                          qty: 1,
                          estimatedPrice,
                          checked: false,
                        },
                      ],
                    }))
                  }
                  onToggleCustomChecked={(id) =>
                    updateState((prev) => ({
                      ...prev,
                      customItems: prev.customItems.map((c) =>
                        c.id === id ? {...c, checked: !c.checked} : c
                      ),
                    }))
                  }
                  onRemoveCustomItem={(id) =>
                    updateState((prev) => ({
                      ...prev,
                      customItems: prev.customItems.filter((c) => c.id !== id),
                    }))
                  }
                  onMoveCheckedToPantry={actions.handleMoveCheckedToPantry}
                  onClearChecked={() =>
                    updateState((prev) => {
                      const checked = new Set(prev.checkedIds);
                      const nextOrder = {...prev.order};
                      for (const id of Object.keys(nextOrder)) {
                        if (checked.has(id)) delete nextOrder[id];
                      }
                      return {
                        ...prev,
                        order: nextOrder,
                        checkedIds: [],
                        customItems: prev.customItems.filter((c) => !c.checked),
                      };
                    })
                  }
                  onClearAllOrder={() =>
                    updateState((prev) => ({...prev, order: {}, checkedIds: [], customItems: []}))
                  }
                  onRestoreOrderItem={(id, qty, checked) =>
                    updateState((prev) => ({
                      ...prev,
                      order: {...prev.order, [id]: Math.max(1, qty)},
                      checkedIds:
                        checked && !prev.checkedIds.includes(id)
                          ? [...prev.checkedIds, id]
                          : prev.checkedIds,
                    }))
                  }
                  onRestoreCustomItem={(item: CustomListItem) =>
                    updateState((prev) => ({
                      ...prev,
                      customItems: prev.customItems.some((c) => c.id === item.id)
                        ? prev.customItems
                        : [...prev.customItems, item],
                    }))
                  }
                  onOpenProduct={onOpenProduct}
                  onNavigate={onNavigate}
                  onNotify={onNotify}
                  receiptSlips={appState.receiptSlips}
                  onOpenReceiptScanner={onOpenReceiptScanner}
                  onDeleteAllReceiptSlips={actions.handleDeleteAllReceiptSlips}
                  catalogue={catalogue}
                  fullCatalogueLoaded={fullCatalogueLoaded}
                  isLoadingFullCatalogue={isLoadingFullCatalogue}
                  onEnsureFullCatalogue={onEnsureFullCatalogue}
                  onApplyStoreMatches={(replacements, summaryLabel) => {
                    if (replacements.length > 0) {
                      updateState((prev) => {
                        const applied = applyOrderStoreReplacements(
                          prev.order,
                          prev.checkedIds,
                          replacements
                        );
                        return {
                          ...prev,
                          order: applied.order,
                          checkedIds: applied.checkedIds,
                        };
                      });
                    }
                    onNotify(summaryLabel);
                  }}
                  onRestoreOrderSnapshot={(snapshot) => {
                    updateState((prev) => ({
                      ...prev,
                      order: {...snapshot.order},
                      checkedIds: [...snapshot.checkedIds],
                      customItems: snapshot.customItems.map((c) => ({...c})),
                    }));
                  }}
                />
              )}

              {view === 'tech' && (
                <SaveTechCacheView
                  user={user}
                  authUid={user ? fbAuthUid : null}
                  existingTechItemCount={catalogue.reduce(
                    (count, item) =>
                      item.category === 'appliances' || item.category === 'devices'
                        ? count + 1
                        : count,
                    0
                  )}
                  onBrowseSpecials={() => onNavigate('specials')}
                  onRequestSignIn={() => onNavigate('signin')}
                />
              )}

              {view === 'stokvel' && (
                <StokvelView
                  stokvels={appState.stokvels ?? []}
                  catalogue={catalogue}
                  ownedCards={ownedCards}
                  onSaveStokvel={(stokvel) => {
                    const isNew = !(appState.stokvels ?? []).some((s) => s.id === stokvel.id);
                    if (isNew) trackEvent('stokvel_created');
                    actions.handleSaveStokvel(stokvel);
                  }}
                  onDeleteStokvel={actions.handleDeleteStokvel}
                  onOpenBarcodeScanner={onOpenBarcodeScanner}
                  onNotify={onNotify}
                />
              )}
            </>
          )}
        </Suspense>
      </ErrorBoundary>
      </div>
      {footer}
    </main>
  );
}
