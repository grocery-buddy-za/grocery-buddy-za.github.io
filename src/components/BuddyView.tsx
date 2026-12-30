import {useEffect, useRef, useState} from 'react';
import {useBuddyComparison} from '../hooks/useBuddyComparison';
import {useBuddyDraft} from '../hooks/useBuddyDraft';
import {useBuddyVoice} from '../hooks/useBuddyVoice';
import {useListPhotoSnap} from '../hooks/useListPhotoSnap';
import {
  draftToSearchString,
  findMatchingDraftItem,
  needsToDraft,
  parseListTextToDraft,
} from '../lib/basketEstimate';
import {formatZar} from '../lib/format';
import type {SingleItemSortMode} from '../lib/matcher';
import type {ResultsComparisonPlan} from '../lib/resultsComparison';
import type {ListItem} from '../lib/voiceListParser';
import {BuddyBuildStep} from './buddy/BuddyBuildStep';
import {BuddyResultsStep} from './buddy/BuddyResultsStep';
import type {BuddyStep, BuddyViewProps} from './buddy/buddyViewTypes';
import {HomeScreen} from './HomeScreen';
import {VoiceConfirmationDialog} from './VoiceConfirmationDialog';

export type {BuddyStep} from './buddy/buddyViewTypes';

export function BuddyView({
  language,
  user = null,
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
  mapsApiKey,
  mapsQuotaExceeded,
  onSelectMode,
  comparison,
  byId,
  catalogue,
  orderCount,
  catalogueMeta,
  watchedItems,
  spendingHistory = [],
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
  onGoHome,
  onOpenProduct,
  onNotify,
  singleQuery,
  onSingleQueryChange,
  quickSearchNonce,
  homeResetNonce = 0,
  catalogueStatus = 'ready',
  catalogueWarning = null,
  fullCatalogueLoaded = false,
  isLoadingFullCatalogue = false,
  fullCatalogueError = null,
  enablePriceHistory = false,
  initialStep,
  initialLaunchAction = null,
  onLaunchActionConsumed,
  onRetryLoad,
  onRetryFullCatalogue,
  onEnsureFullCatalogue,
  onOpenHowItWorks,
  onOpenProfile,
  onReportWrongPrice,
  onStepChange,
  budgetConfig,
  budgetItemTiers = {},
  rejectedBudgetSwapIds = [],
  acceptedBudgetSwapSavings = 0,
  onOpenBudgetSetup,
  onChangeBudgetItemTier,
  onToggleRejectBudgetSwap,
  onApplyBudgetBasket,
}: BuddyViewProps) {
  const [step, setStep] = useState<BuddyStep>(() =>
    initialStep ?? (needs.length > 0 ? 'results' : 'welcome')
  );
  const [showSplitDetails, setShowSplitDetails] = useState(false);
  const [showPreferences, setShowPreferences] = useState(false);
  const [showQuickCheck, setShowQuickCheck] = useState(() => Boolean(singleQuery.trim()));
  const [showMoreTools, setShowMoreTools] = useState(false);
  const [showAllStoreCards, setShowAllStoreCards] = useState(false);
  const [expandedStores, setExpandedStores] = useState<Record<string, boolean>>({});
  const [singleSortMode, setSingleSortMode] = useState<SingleItemSortMode>('price');
  const [lastSummary, setLastSummary] = useState<{
    matched: number;
    missed: string[];
    note?: string;
  } | null>(null);

  const buildInputRef = useRef<HTMLInputElement | null>(null);
  const quickItemRef = useRef<HTMLDivElement | null>(null);
  const prevNeedsCountRef = useRef(needs.length);

  const draft = useBuddyDraft({needs, budget, catalogue, onBudgetChange});
  const voice = useBuddyVoice(catalogue, step);
  const photoSnap = useListPhotoSnap(catalogue);
  const activeListName = savedLists.find((l) => l.id === activeListId)?.name || 'My List';

  const comp = useBuddyComparison({
    activeListName,
    budget,
    mode,
    needs,
    order,
    customItems,
    draftItems: draft.draftItems, pinnedOverrides: draft.pinnedOverrides,
    spent,
    singleQuery,
    singleSortMode,
    catalogue,
    catalogueMeta,
    byId,
    ownedCards,
    costPerExtraStore,
    watchedItems,
    comparison,
    fullCatalogueLoaded,
    onNotify,
  });

  useEffect(() => {
    if (step === 'build' && !fullCatalogueLoaded) {
      void onEnsureFullCatalogue?.();
    }
  }, [step, fullCatalogueLoaded, onEnsureFullCatalogue]);

  useEffect(() => {
    onStepChange?.(step);
  }, [step, onStepChange]);

  useEffect(() => {
    setExpandedStores({});
  }, [singleQuery]);

  useEffect(() => {
    const prev = prevNeedsCountRef.current;
    prevNeedsCountRef.current = needs.length;
    if (prev === 0 && needs.length > 0 && step === 'welcome') {
      draft.setDraftItems(needsToDraft(needs));
      setStep('results');
    }
  }, [needs, step, draft]);

  useEffect(() => {
    if (quickSearchNonce <= 0) return;
    setShowQuickCheck(true);
    requestAnimationFrame(() => {
      if (quickItemRef.current) {
        quickItemRef.current.scrollIntoView({behavior: 'smooth', block: 'start'});
      } else {
        document.getElementById('scroll-area')?.scrollTo({top: 0, behavior: 'smooth'});
      }
    });
  }, [quickSearchNonce]);

  useEffect(() => {
    if (homeResetNonce <= 0) return;
    setStep('welcome');
    setShowQuickCheck(false);
    setShowSplitDetails(false);
    setShowPreferences(false);
    setShowMoreTools(false);
  }, [homeResetNonce]);

  const consumedLaunchRef = useRef<string | null>(null);
  useEffect(() => {
    if (!initialLaunchAction) {
      consumedLaunchRef.current = null;
      return;
    }
    if (consumedLaunchRef.current === initialLaunchAction) return;
    consumedLaunchRef.current = initialLaunchAction;
    if (initialLaunchAction === 'quick') {
      // New shoppers start with an empty list; never overwrite a saved list or pre-fill a preset
      void onEnsureFullCatalogue?.();
      if (draft.draftItems.length === 0 && needs.length > 0) {
        draft.setDraftItems(needsToDraft(needs));
      }
      setStep('build');
      requestAnimationFrame(() => buildInputRef.current?.focus());
    } else if (initialLaunchAction === 'blank') {
      void onEnsureFullCatalogue?.();
      draft.setActivePresetId(null);
      if (draft.draftItems.length === 0 && needs.length > 0) {
        draft.setDraftItems(needsToDraft(needs));
      }
      setStep('build');
      requestAnimationFrame(() => buildInputRef.current?.focus());
    } else if (initialLaunchAction === 'voice') {
      void onEnsureFullCatalogue?.();
      draft.setActivePresetId(null);
      setStep('build');
      voice.startFreshVoice();
    }
    onLaunchActionConsumed?.();
  }, [initialLaunchAction, draft, voice, needs, onEnsureFullCatalogue, onLaunchActionConsumed]);

  const remaining = budget - spent;
  const pct = budget > 0 ? Math.min(100, Math.round((spent / budget) * 100)) : 0;
  const overBudget = remaining < 0;

  const handleConfirmVoiceItems = (confirmed: ListItem[]) => {
    if (confirmed.length === 0) return;
    draft.appendConfirmedVoiceItems(confirmed);
    const isPhoto = photoSnap.confirmOpen;
    if (isPhoto) photoSnap.resetConfirm();
    else voice.resetVoiceConfirm();
    onNotify(
      `Added ${confirmed.length} ${isPhoto ? 'snapped' : 'voice'} ${
        confirmed.length === 1 ? 'item' : 'items'
      } to your list`
    );
  };

  const handleStartWithQuickList = () => {
    void onEnsureFullCatalogue?.();
    if (draft.draftItems.length === 0 && needs.length > 0) {
      draft.setDraftItems(needsToDraft(needs));
    }
    setStep('build');
    requestAnimationFrame(() => buildInputRef.current?.focus());
  };

  const handleStartBlankList = () => {
    void onEnsureFullCatalogue?.();
    draft.setActivePresetId(null);
    if (draft.draftItems.length === 0 && needs.length > 0) {
      draft.setDraftItems(needsToDraft(needs));
    }
    setStep('build');
    requestAnimationFrame(() => buildInputRef.current?.focus());
  };

  const handleStartWithVoice = () => {
    void onEnsureFullCatalogue?.();
    draft.setActivePresetId(null);
    setStep('build');
    voice.startFreshVoice();
  };

  const handleFindBestPrices = () => {
    let workingDraft = draft.draftItems;
    const leftover = draft.itemInput.trim();
    if (leftover) {
      const extra = parseListTextToDraft(leftover);
      if (extra.length > 0) {
        const merged = [...draft.draftItems];
        for (const incoming of extra) {
          const match = findMatchingDraftItem(merged, incoming.label);
          if (!match) {
            merged.push(incoming);
          } else if (match.matchType === 'exact') {
            merged[match.existingIndex] = {
              ...merged[match.existingIndex],
              qty: Math.min(99, merged[match.existingIndex].qty + incoming.qty),
            };
          } else {
            merged.push(incoming);
          }
        }
        workingDraft = merged;
        draft.setDraftItems(workingDraft);
        draft.setItemInput('');
        draft.setShowSuggestions(false);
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
    const result = onSearchList(draftToSearchString(workingDraft), false, draft.pinnedOverrides);
    setLastSummary({matched: result.matched, missed: result.missed});
    if (result.matched > 0) {
      setShowSplitDetails(false);
      setStep('results');
      document.getElementById('scroll-area')?.scrollTo({top: 0, behavior: 'smooth'});
    } else {
      onNotify('No matches found — try simpler names like milk, bread, eggs.');
    }
  };

  const handleUseRecommendedPlan = (plan?: ResultsComparisonPlan) => {
    if (plan?.recommendedStrategy === 'split' && plan.bestSplit) {
      onSelectMode('mix');
      onNotify(`Applied ${plan.bestSplit.labels.join(' + ')} split to My Order`);
    } else if (plan?.recommendedStrategy === 'single' && plan.bestSingle) {
      onSelectMode(plan.bestSingle.store);
      onNotify(`Loaded ${plan.bestSingle.label} plan into My Order`);
    } else if (comp.primaryOneStop) {
      onSelectMode(comp.primaryOneStop.store);
      onNotify(`Loaded ${comp.primaryOneStop.label} plan into My Order`);
    } else {
      onSelectMode('mix');
    }
    onNavigate('order');
  };

  const handleSmartFillClick = () => {
    if (!needs.length) return onNotify('Build a shopping list first.');
    if (budget <= 0) return onNotify('Set a budget above R0 first.');
    const res = onSmartFill();
    const left = budget - res.total;
    setLastSummary({
      matched: Math.max(0, needs.length - res.dropped),
      missed: [],
      note:
        left >= 0
          ? `Fit ${needs.length - res.dropped} items within budget (${formatZar(left)} left).`
          : `Lowest compatible prices total ${formatZar(res.total)}.`,
    });
  };

  const handleClearEverything = () => {
    onClearList();
    draft.clearDraftState();
    setLastSummary(null);
    setShowSplitDetails(false);
    setShowPreferences(false);
    setStep('build');
  };

  const handleCompareOnList = (query: string) => {
    onSearchList(query, needs.length > 0);
    setStep('results');
  };

  return (
    <div className="space-y-5 min-w-0 max-w-full">
      {step === 'welcome' && (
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
          enablePriceHistory={enablePriceHistory}
          onRetryLoad={onRetryLoad}
          onRetryFullCatalogue={onRetryFullCatalogue}
          ownedCards={ownedCards}
          onToggleCard={onToggleCard}
          order={order}
          needsCount={needs.length}
          spendingHistory={spendingHistory}
          singleQuery={singleQuery}
          onSingleQueryChange={onSingleQueryChange}
          sortedSingleResult={comp.sortedSingleResult}
          singleSortMode={singleSortMode}
          onSingleSortModeChange={setSingleSortMode}
          expandedStores={expandedStores}
          onToggleStoreExpand={(store) =>
            setExpandedStores((prev) => ({...prev, [store]: !prev[store]}))
          }
          isVoiceSupported={voice.isVoiceSupported}
          onStartQuickList={handleStartWithQuickList}
          onStartWithVoice={handleStartWithVoice}
          onStartBlankList={handleStartBlankList}
          onViewActiveBasket={() => setStep('results')}
          onCompareOnList={handleCompareOnList}
          onQuickAddProduct={onQuickAddProduct}
          onOpenProduct={onOpenProduct}
          onReportWrongPrice={(prod) => onReportWrongPrice?.(prod)}
          onNavigate={onNavigate}
          onGoHome={() => (onGoHome ? onGoHome() : setStep('welcome'))}
          onOpenHowItWorks={() => onOpenHowItWorks?.()}
          onOpenProfile={() => onOpenProfile?.()}
          budgetConfig={budgetConfig}
          acceptedBudgetSwapSavings={acceptedBudgetSwapSavings}
          onOpenBudgetSetup={onOpenBudgetSetup}
        />
      )}

      {step === 'build' && (
        <BuddyBuildStep
          language={language}
          needsCount={needs.length}
          savedLists={savedLists}
          activeListId={activeListId}
          familyCode={familyCode}
          orderedPresets={draft.orderedPresets}
          activePresetId={draft.activePresetId}
          itemInput={draft.itemInput}
          onItemInputChange={draft.setItemInput}
          showSuggestions={draft.showSuggestions}
          onShowSuggestionsChange={draft.setShowSuggestions}
          itemSuggestions={draft.itemSuggestions}
          draftItems={draft.draftItems}
          draftMatchMap={comp.draftMatchMap} onChangeDraftMatch={draft.setDraftOverride}
          draftPriceMap={comp.draftPriceMap} draftEstimate={comp.draftEstimate}
          fullCatalogueLoaded={fullCatalogueLoaded}
          isLoadingFullCatalogue={isLoadingFullCatalogue}
          fullCatalogueError={fullCatalogueError}
          onRetryFullCatalogue={onRetryFullCatalogue}
          pendingDuplicate={draft.pendingDuplicate}
          onResolvePendingDuplicate={draft.resolvePendingDuplicate}
          isVoiceSupported={voice.isVoiceSupported}
          isVoiceListening={voice.isVoiceListening}
          voiceConfirmOpen={voice.voiceConfirmOpen}
          voiceLiveTranscript={voice.voiceLiveTranscript}
          voiceError={voice.voiceError}
          buildInputRef={buildInputRef}
          onBackToWelcome={() => setStep('welcome')}
          onBackToResults={() => setStep('results')}
          onSelectSavedList={(id) => {
            onSelectSavedList(id);
            const target = savedLists.find((l) => l.id === id);
            if (target) draft.setDraftItems(needsToDraft(target.needs));
            draft.setActivePresetId(null);
          }}
          onCreateSavedList={(name) => {
            onCreateSavedList(name);
            draft.setDraftItems([]);
            draft.setActivePresetId(null);
          }}
          onRenameSavedList={onRenameSavedList}
          onDeleteSavedList={onDeleteSavedList}
          onOpenFamilySync={onOpenFamilySync}
          onSelectPreset={draft.selectStarterPreset}
          onAddItemsToDraft={draft.addItemsToDraft}
          onUpdateDraftQty={draft.updateDraftQty}
          onRemoveDraftItem={draft.removeDraftItem}
          onToggleVoiceListening={voice.handleToggleVoiceListening}
          onStopVoice={voice.handleStopVoice}
          onDismissVoiceError={() => voice.setVoiceError(null)}
          onClearEverything={handleClearEverything}
          onFindBestPrices={handleFindBestPrices}
          onOpenBudgetSetup={onOpenBudgetSetup}
          budgetModeEnabled={Boolean(budgetConfig?.enabled)}
          photoFileInputRef={photoSnap.fileInputRef}
          isPhotoParsing={photoSnap.isParsing}
          photoError={photoSnap.error}
          photoConsentPromptOpen={photoSnap.consentPromptOpen}
          onSnapListClick={photoSnap.triggerSnapClick}
          onConfirmPhotoConsent={photoSnap.confirmConsentAndOpenPicker}
          onDismissPhotoConsent={photoSnap.dismissConsentPrompt}
          onDismissPhotoError={() => photoSnap.setError(null)}
          onPhotoFileChange={(e) => void photoSnap.handleFileChange(e)}
        />
      )}

      {step === 'results' && (
        <BuddyResultsStep
          language={language}
          activeListName={activeListName}
          needs={needs}
          budget={budget}
          spent={spent}
          remaining={remaining}
          pct={pct}
          overBudget={overBudget}
          mode={mode}
          ownedCards={ownedCards}
          costPerExtraStore={costPerExtraStore}
          orderCount={orderCount}
          catalogue={catalogue}
          catalogueMeta={catalogueMeta}
          catalogueStatus={catalogueStatus}
          fullCatalogueLoaded={fullCatalogueLoaded}
          fullCatalogueError={fullCatalogueError}
          onRetryFullCatalogue={onRetryFullCatalogue}
          comparison={comparison}
          bestSingleShop={comp.bestSingleShop}
          bestOneStopWithSubs={comp.bestOneStopWithSubs}
          primaryOneStop={comp.primaryOneStop}
          basketSplit={comp.basketSplit}
          byId={byId}
          watchedItems={watchedItems}
          watchlistMatches={comp.watchlistMatches}
          mapsApiKey={mapsApiKey}
          mapsQuotaExceeded={mapsQuotaExceeded}
          isVoiceSupported={voice.isVoiceSupported}
          lastSummary={lastSummary}
          showPreferences={showPreferences}
          onTogglePreferences={() => setShowPreferences((v) => !v)}
          showSplitDetails={showSplitDetails}
          onToggleSplitDetails={() => setShowSplitDetails((v) => !v)}
          showQuickCheck={showQuickCheck}
          onToggleQuickCheck={() => setShowQuickCheck((v) => !v)}
          showMoreTools={showMoreTools}
          onToggleMoreTools={() => setShowMoreTools((v) => !v)}
          copiedShareLink={comp.copiedShareLink}
          shareUrl={comp.shareUrl}
          whatsappShareHref={comp.whatsappShareHref}
          quickItemRef={quickItemRef}
          singleQuery={singleQuery}
          onSingleQueryChange={onSingleQueryChange}
          sortedSingleResult={comp.sortedSingleResult}
          singleSortMode={singleSortMode}
          onSingleSortModeChange={setSingleSortMode}
          expandedStores={expandedStores}
          onToggleStoreExpand={(store) =>
            setExpandedStores((prev) => ({...prev, [store]: !prev[store]}))
          }
          showAllStoreCards={showAllStoreCards}
          onToggleShowAllStoreCards={() => setShowAllStoreCards((v) => !v)}
          onBudgetChange={onBudgetChange}
          onToggleCard={onToggleCard}
          onCostPerExtraStoreChange={onCostPerExtraStoreChange}
          onSelectMode={onSelectMode}
          onApplySubstitute={onApplySubstitute}
          onApplyStoreWithSubstitutes={onApplyStoreWithSubstitutes}
          onUpdateNeedQty={onUpdateNeedQty}
          onSmartFillClick={handleSmartFillClick}
          onUseRecommendedPlan={handleUseRecommendedPlan}
          onEditList={() => {
            draft.setDraftItems(needsToDraft(needs));
            setStep('build');
          }}
          onStartQuickList={handleStartWithQuickList}
          onResultsVoiceStart={() => {
            draft.setDraftItems(needsToDraft(needs));
            setStep('build');
            voice.startFreshVoice();
          }}
          onCopyShareableLink={() => void comp.handleCopyShareableLink()}
          onAddWatchQuery={onAddWatchQuery}
          onRemoveWatchId={onRemoveWatchId}
          onQuickAddProduct={onQuickAddProduct}
          onCompareOnList={handleCompareOnList}
          onNavigate={onNavigate}
          onOpenProduct={onOpenProduct}
          onReportWrongPrice={(prod) => onReportWrongPrice?.(prod)}
          onNotify={onNotify}
          budgetConfig={budgetConfig}
          budgetItemTiers={budgetItemTiers}
          rejectedBudgetSwapIds={rejectedBudgetSwapIds}
          spendingHistory={spendingHistory}
          onOpenBudgetSetup={onOpenBudgetSetup}
          onChangeBudgetItemTier={onChangeBudgetItemTier}
          onToggleRejectBudgetSwap={onToggleRejectBudgetSwap}
          onApplyBudgetBasket={onApplyBudgetBasket}
          onOpenSettings={onOpenProfile}
        />
      )}

      <VoiceConfirmationDialog
        open={voice.voiceConfirmOpen || photoSnap.confirmOpen}
        items={photoSnap.confirmOpen ? photoSnap.confirmItems : voice.voiceConfirmItems}
        catalogue={catalogue}
        isVoiceSupported={photoSnap.confirmOpen ? false : voice.isVoiceSupported}
        voiceError={photoSnap.confirmOpen ? null : voice.voiceError}
        isListeningMore={voice.isVoiceListening && voice.voiceConfirmOpen}
        liveTranscript={voice.voiceLiveTranscript}
        onUpdateItems={
          photoSnap.confirmOpen ? photoSnap.setConfirmItems : voice.setVoiceConfirmItems
        }
        onConfirmAdd={handleConfirmVoiceItems}
        onTryAgain={voice.handleVoiceTryAgain}
        onSpeakMore={voice.handleVoiceSpeakMore}
        onStopSpeakMore={voice.handleStopVoice}
        onClose={photoSnap.confirmOpen ? photoSnap.closeConfirm : voice.closeVoiceDialog}
        title={photoSnap.confirmOpen ? 'Check your snapped list' : undefined}
        skippedNote={
          photoSnap.confirmOpen && photoSnap.skippedLines.length > 0
            ? `Skipped non-grocery: ${photoSnap.skippedLines.join(', ')}`
            : undefined
        }
      />
    </div>
  );
}
