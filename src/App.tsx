import {lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {AppBottomNav} from './components/app/AppBottomNav';
import {AppFooter} from './components/app/AppFooter';
import {AppHeader} from './components/app/AppHeader';
import {AppModals} from './components/app/AppModals';
import {MainAppViews} from './components/app/MainAppViews';
import {SignInRouteShell} from './components/app/SignInRouteShell';
import type {BuddyStep} from './components/BuddyView';
import type {FeedbackPrefill} from './components/FeedbackSection';
import {OfflineBanner} from './components/OfflineBanner';
import {ViewSkeleton} from './components/ViewSkeleton';
import {useAppCatalogue} from './hooks/useAppCatalogue';
import {buildSlipPreviewProducts, buildWrongPricePrefill, useAppChrome, VIEW_STORAGE_KEY} from './hooks/useAppChrome';
import {useAppNavigation} from './hooks/useAppNavigation';
import {NearbyStoresProvider} from './hooks/useNearbyStores';
import {readSignInDismissed, useShopperAccount, useShopperActions} from './hooks/useShopperAccount';
import {parseValidAppView, parseValidOpenParam, resolveInitialAppView, stripOpenParamFromUrl} from './lib/authHelpers';
import {isContentAdminPath} from './lib/contentPost';
import {isImageFinderAdminPath} from './lib/imageFinder';
import {
  isAnalyticsAdminPath,
  trackDailyLinkVisitOncePerSession,
  trackEvent,
} from './lib/analytics';
import {recordInstallVisitOncePerSession} from './lib/installPromo';
import {isBasketIndexPath} from './lib/basketIndex';
import {AskBuddyLauncher} from './components/ask/AskBuddyLauncher';
import type {PersistedAppState} from './lib/offlineDb';
import {setDataSaverImages, useDataSaverImages} from './lib/productImages';
import {isKnownAppPath} from './lib/security';
import type {TillSlipSelection} from './lib/tillSlipPicker';
import {markWelcomeSeen} from './lib/welcomeState';
import type {AppView, IndexedProduct, LanguageCode} from './types/grocery';

const ContentStudioPage = lazy(() =>
  import('./components/ContentStudioPage').then((m) => ({default: m.ContentStudioPage}))
);
const ImageFinderPage = lazy(() =>
  import('./components/ImageFinderPage').then((m) => ({default: m.ImageFinderPage}))
);
const MetricsPage = lazy(() =>
  import('./components/MetricsPage').then((m) => ({default: m.MetricsPage}))
);
const BasketIndexPage = lazy(() =>
  import('./components/index/BasketIndexPage').then((m) => ({default: m.BasketIndexPage}))
);

export default function App() {
  const isContentRoute =
    typeof window !== 'undefined' && isContentAdminPath(window.location.pathname);
  const isImageFinderRoute =
    typeof window !== 'undefined' && isImageFinderAdminPath(window.location.pathname);
  const isMetricsRoute =
    typeof window !== 'undefined' && isAnalyticsAdminPath(window.location.pathname);
  const isBasketIndexRoute =
    typeof window !== 'undefined' && isBasketIndexPath(window.location.pathname);
  const [notFoundRoute, setNotFoundRoute] = useState(
    () => typeof window !== 'undefined' && !isKnownAppPath(window.location.pathname)
  );

  useEffect(() => {
    if (!(isContentRoute || isImageFinderRoute || isMetricsRoute)) return;
    if (typeof document === 'undefined') return;
    const prev = document.querySelector<HTMLMetaElement>('meta[name="robots"]');
    const created = !prev;
    const meta = prev ?? document.createElement('meta');
    const prevContent = prev?.getAttribute('content') ?? null;
    meta.name = 'robots';
    meta.content = 'noindex, nofollow';
    if (created) {
      document.head.appendChild(meta);
    }
    return () => {
      if (created) {
        meta.remove();
      } else if (prevContent !== null) {
        meta.setAttribute('content', prevContent);
      }
    };
  }, [isContentRoute, isImageFinderRoute, isMetricsRoute]);

  const [view, setView] = useState<AppView>(() => {
    let savedView: AppView | null = null;
    try {
      savedView =
        parseValidAppView(window.sessionStorage.getItem(VIEW_STORAGE_KEY)) ||
        parseValidAppView(window.localStorage.getItem(VIEW_STORAGE_KEY));
    } catch {}
    return resolveInitialAppView({
      search: window.location.search,
      hash: window.location.hash,
      isSignedIn: false,
      hasDismissedSignIn: readSignInDismissed(),
      savedView,
    });
  });

  const dataSaverImages = useDataSaverImages();
  const [slipPreviewData, setSlipPreviewData] = useState<{
    productId: string;
    products: IndexedProduct[];
  } | null>(null);
  const [feedbackExpanded, setFeedbackExpanded] = useState(false);
  const [feedbackPrefill, setFeedbackPrefill] = useState<FeedbackPrefill | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const [signOutConfirmOpen, setSignOutConfirmOpen] = useState(false);
  const [priceCheckScannerOpen, setPriceCheckScannerOpen] = useState(false);
  const [budgetSetupOpen, setBudgetSetupOpen] = useState(false);
  const [askBuddyOpen, setAskBuddyOpen] = useState(false);
  const [receiptScannerOpen, setReceiptScannerOpen] = useState(false);
  const [welcomeOpen, setWelcomeOpen] = useState(false);
  const [quickSearchNonce, setQuickSearchNonce] = useState(0);
  const [homeResetNonce, setHomeResetNonce] = useState(0);
  const [toastRefMessage, setToastRefMessage] = useState<((msg: string) => void) | null>(null);
  const scrollAreaRef = useRef<HTMLElement | null>(null);

  const setAppStateRef = useRef<(updater: (prev: PersistedAppState) => PersistedAppState) => void>(
    () => {}
  );
  const recordSnapshotUpdater = useCallback(
    (updater: (prev: PersistedAppState) => PersistedAppState) => {
      setAppStateRef.current(updater);
    },
    []
  );

  const catHook = useAppCatalogue(view === 'signin', recordSnapshotUpdater);
  const {catalogue, catalogueMeta, catalogueStatus, catalogueWarning, fullCatalogueLoaded, isLoadingFullCatalogue, fullCatalogueError, loadedShops, loadingShops, shopErrors, loadedCategories, loadingCategories, categoryErrors, ensureFullCatalogue, retryFullCatalogue, ensureShopCatalogue, retryShopCatalogue, byId, catalogueBootStartedRef, loadCategoryChunk, retryCategoryChunk, loadCatalogueData} = catHook;

  const nav = useAppNavigation({
    view,
    setView,
    isContentRoute,
    isImageFinderRoute,
    byId,
    loadCategoryChunk, ensureFullCatalogue,
  });

  const notifyProxy = useCallback(
    (msg: string) => {
      toastRefMessage?.(msg);
    },
    [toastRefMessage]
  );

  const account = useShopperAccount({
    view,
    viewRef: nav.viewRef,
    setView,
    notify: notifyProxy,
    profileOpen,
    familySyncOpen: nav.familySyncOpen,
    feedbackExpanded,
  });
  const {user, setUser, fbAuthUid, appState, setAppState, setHydrated, hydratedUserKeyRef, updateState} =
    account;
  setAppStateRef.current = setAppState;

  const openProduct = nav.openProductId ? byId.get(nav.openProductId) || null : null;
  const anyModalOpen =
    openProduct !== null || nav.familySyncOpen || nav.legalTab !== null ||
    welcomeOpen || profileOpen || feedbackExpanded ||
    priceCheckScannerOpen || budgetSetupOpen || receiptScannerOpen;

  const chrome = useAppChrome({view, notFoundRoute, appState, anyModalOpen});

  useEffect(() => {
    setToastRefMessage(() => chrome.notify);
  }, [chrome.notify]);

  const [buddyStep, setBuddyStep] = useState<BuddyStep>(() =>
    appState.needs.length > 0 ? 'results' : 'welcome'
  );

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (user && view === 'signin' && params.get('view') !== 'signin') {
      setView('buddy');
    }

    const isPrimaryMainRoute =
      !isContentRoute && !isImageFinderRoute && !isMetricsRoute && !isBasketIndexRoute && view !== 'signin';
    const openParam = parseValidOpenParam(params.get('open'));
    if (openParam && isPrimaryMainRoute) {
      if (openParam === 'budget') {
        if (view !== 'buddy') setView('buddy');
        setBudgetSetupOpen(true);
      } else {
        setAskBuddyOpen(true);
      }
      window.history.replaceState(window.history.state, '', stripOpenParamFromUrl(window.location));
    }

    if (isContentRoute) void ensureFullCatalogue();
    trackEvent('app_open');
    trackDailyLinkVisitOncePerSession();
    recordInstallVisitOncePerSession();
    const onInstalled = () => trackEvent('pwa_installed');
    window.addEventListener('appinstalled', onInstalled);
    return () => window.removeEventListener('appinstalled', onInstalled);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSetQuickItemQuery = useCallback(
    (q: string) => {
      if (q.trim()) void ensureFullCatalogue();
      chrome.setQuickItemQuery(q);
    },
    [chrome, ensureFullCatalogue]
  );
  const openBarcodeScanner = () => { void ensureFullCatalogue(); setPriceCheckScannerOpen(true); };
  const openReceiptScanner = () => { void ensureFullCatalogue(); setReceiptScannerOpen(true); };

  const actions = useShopperActions({
    appState,
    updateState,
    catalogue,
    catalogueMeta,
    byId,
    user,
    fbAuthUid,
    notify: chrome.notify,
  });
  const {ownedCards, costPerExtraStore, comparison, spent, orderCount} = actions;

  const closeAllOverlays = useCallback(() => {
    setProfileOpen(false);
    setSignOutConfirmOpen(false);
    setFeedbackExpanded(false);
    setPriceCheckScannerOpen(false);
    setBudgetSetupOpen(false);
    setAskBuddyOpen(false);
    setReceiptScannerOpen(false);
    setWelcomeOpen(false);
    if (nav.openProductId) nav.setOpenProductId(null);
    if (nav.familySyncOpen) nav.setFamilySyncOpen(false);
    if (nav.legalTab !== null) nav.setLegalTab(null);
  }, [nav]);

  const resetScrollArea = useCallback(() => {
    if (scrollAreaRef.current) {
      scrollAreaRef.current.scrollTop = 0;
    }
  }, []);

  const handleNavigate = (nextView: AppView) => {
    closeAllOverlays();
    if (notFoundRoute) {
      setNotFoundRoute(false);
      window.history.replaceState(
        {view: nextView},
        '',
        nextView === 'buddy' ? '/' : `/?view=${nextView}`
      );
    }
    if (nextView === 'buddy' && view === 'buddy') {
      setHomeResetNonce((n) => n + 1);
      setBuddyStep('welcome');
    }
    if (nextView !== view) nav.pushViewHistory(nextView);
    setView(nextView);
    resetScrollArea();
  };

  const handleGoHome = () => {
    closeAllOverlays();
    setHomeResetNonce((n) => n + 1);
    setBuddyStep('welcome');
    if (view !== 'buddy') nav.pushViewHistory('buddy');
    setView('buddy');
    resetScrollArea();
  };

  const handleQuickItemShortcut = useCallback(
    (query: string) => {
      if (query.trim()) void ensureFullCatalogue();
      chrome.setQuickItemQuery(query);
      setQuickSearchNonce((n) => n + 1);
      if (view !== 'buddy') nav.pushViewHistory('buddy');
      setView('buddy');
    },
    [chrome, ensureFullCatalogue, nav, view]
  );

  const openWrongPriceFeedback = useCallback(
    (prod: IndexedProduct, page: AppView) => {
      setFeedbackPrefill(buildWrongPricePrefill(prod, page, ownedCards, catalogueMeta));
      setFeedbackExpanded(true);
    },
    [catalogueMeta, ownedCards]
  );

  const openProductInPantry = useMemo(
    () =>
      Boolean(
        openProduct &&
          appState.pantryItems.some((p) => p.name.toLowerCase() === openProduct.name.toLowerCase())
      ),
    [openProduct, appState.pantryItems]
  );

  const openProductWatched = useMemo(
    () =>
      Boolean(
        openProduct &&
          appState.watchedItems.some((w) =>
            w.query
              .toLowerCase()
              .split(/\s+/)
              .every((tok) => tok.length > 1 && openProduct.lowerName.includes(tok))
          )
      ),
    [openProduct, appState.watchedItems]
  );

  const language: LanguageCode = appState.language || 'en';

  const handleInspectTillSlipProduct = useCallback(
    (selection: TillSlipSelection) => {
      if (selection.primaryProductId && byId.has(selection.primaryProductId)) {
        setSlipPreviewData(null);
        nav.handleOpenProduct(selection.primaryProductId);
        return;
      }
      const nextPreview = buildSlipPreviewProducts(selection);
      if (nextPreview) setSlipPreviewData(nextPreview);
    },
    [byId, nav]
  );

  if (isImageFinderRoute) {
    return (
      <Suspense fallback={<ViewSkeleton />}>
        <ImageFinderPage />
      </Suspense>
    );
  }
  if (isMetricsRoute) {
    return (
      <Suspense fallback={<ViewSkeleton />}>
        <MetricsPage />
      </Suspense>
    );
  }
  if (isBasketIndexRoute) {
    return (
      <Suspense fallback={<ViewSkeleton />}>
        <BasketIndexPage language={language} />
      </Suspense>
    );
  }
  if (isContentRoute) {
    return (
      <Suspense fallback={<ViewSkeleton />}>
        <ContentStudioPage
          catalogue={catalogueStatus === 'error' ? [] : catalogue}
          catalogueMeta={catalogueMeta}
          catalogueStatus={catalogueStatus}
          onRetryLoad={() => void loadCatalogueData(() => true)}
        />
      </Suspense>
    );
  }

  if (view === 'signin') {
    return (
      <NearbyStoresProvider>
        <SignInRouteShell
          language={language}
          catalogue={catalogue}
          catalogueMeta={catalogueMeta}
          catalogueStatus={catalogueStatus}
          catalogueBootStarted={catalogueBootStartedRef.current}
          appState={appState}
          ownedCards={ownedCards}
          user={user}
          setUser={setUser}
          openProduct={openProduct}
          slipPreviewData={slipPreviewData}
          toastMessage={chrome.toastMessage}
          onClearSlipPreview={() => setSlipPreviewData(null)}
          onUpdateSlipPreviewId={(id) =>
            setSlipPreviewData((prev) => (prev ? {...prev, productId: id} : prev))
          }
          onInspectProduct={handleInspectTillSlipProduct}
          onCloseProduct={nav.handleCloseProduct}
          onOpenProduct={nav.handleOpenProduct}
          onToggleOrder={actions.handleToggleOrder}
          onToggleWatch={actions.handleToggleWatchProduct}
          onAddPantryItem={actions.handleAddPantryItem}
          onRetryLoad={() => void loadCatalogueData(() => true)}
          onNavigateBuddy={() => handleNavigate('buddy')}
          onNotify={chrome.notify}
        />
      </NearbyStoresProvider>
    );
  }

  return (
    <NearbyStoresProvider>
    <div id="app-shell" className="gb-app-shell text-[var(--gb-text)]">
      {chrome.mapsQuotaExceeded && (
        <div className="shrink-0 bg-[var(--gb-warning-bg)] border-b border-[var(--gb-border)] text-[var(--gb-warning)] px-4 py-2 text-xs md:text-sm text-center z-20">
          <span>
            Nearby-store maps are temporarily unavailable. Your lists, specials and comparisons still work.
          </span>
        </div>
      )}

      <AppHeader
        language={language}
        view={view}
        orderCount={orderCount}
        user={user}
        onGoHome={handleGoHome}
        onNavigate={handleNavigate}
        onOpenHowItWorks={() => setWelcomeOpen(true)}
        onOpenProfile={() => setProfileOpen(true)}
      />

      <MainAppViews
        scrollAreaRef={scrollAreaRef}
        footer={
          <AppFooter
            language={language}
            catalogueCount={catalogue.length}
            catalogueMeta={catalogueMeta}
            user={user}
            onOpenLegal={nav.handleOpenLegal}
            onOpenFeedback={() => {
              setFeedbackPrefill(null);
              setFeedbackExpanded(true);
            }}
          />
        }
        view={view}
        notFoundRoute={notFoundRoute}
        backendWaking={chrome.backendWaking}
        language={language}
        user={user}
        fbAuthUid={fbAuthUid}
        appState={appState}
        updateState={updateState}
        catalogue={catalogue}
        catalogueMeta={catalogueMeta}
        catalogueStatus={catalogueStatus}
        catalogueWarning={catalogueWarning} fullCatalogueLoaded={fullCatalogueLoaded} isLoadingFullCatalogue={isLoadingFullCatalogue} fullCatalogueError={fullCatalogueError} onRetryFullCatalogue={() => void retryFullCatalogue()}
        loadedShops={loadedShops} loadingShops={loadingShops} shopErrors={shopErrors} onEnsureShopCatalogue={ensureShopCatalogue} onRetryShopCatalogue={(shop) => void retryShopCatalogue(shop)}
        loadedCategories={loadedCategories} loadingCategories={loadingCategories} categoryErrors={categoryErrors} onRetryCategoryChunk={(cat) => void retryCategoryChunk(cat)}
        byId={byId}
        ownedCards={ownedCards}
        costPerExtraStore={costPerExtraStore}
        comparison={comparison}
        spent={spent}
        orderCount={orderCount}
        mapsApiKey={chrome.mapsApiKey}
        mapsQuotaExceeded={chrome.mapsQuotaExceeded}
        showUnitPrices={chrome.showUnitPrices}
        quickItemQuery={chrome.quickItemQuery}
        quickSearchNonce={quickSearchNonce}
        homeResetNonce={homeResetNonce}
        onSetQuickItemQuery={handleSetQuickItemQuery}
        onToggleUnitPrices={chrome.toggleUnitPrices}
        onLoadCategoryChunk={loadCategoryChunk}
        onRetryCatalogue={() => void loadCatalogueData(() => true)}
        onGoHome={handleGoHome}
        onNavigate={handleNavigate}
        onOpenProduct={nav.handleOpenProduct}
        onOpenFamilySync={nav.handleOpenFamilySync}
        onOpenBarcodeScanner={openBarcodeScanner}
        onOpenHowItWorks={() => setWelcomeOpen(true)}
        onOpenProfile={() => setProfileOpen(true)}
        onReportWrongPrice={openWrongPriceFeedback}
        onOpenBrokenLinkReport={() => {
          setFeedbackPrefill({
            key: Date.now(),
            category: 'bug',
            page: 'buddy',
            summary: 'Broken link / 404 page',
            details: `Visited URL: ${typeof window !== 'undefined' ? window.location.pathname : ''}`,
          });
          setFeedbackExpanded(true);
        }}
        onQuickItemShortcut={handleQuickItemShortcut}
        onStepChange={setBuddyStep}
        onNotify={chrome.notify}
        onOpenBudgetSetup={() => setBudgetSetupOpen(true)}
        onOpenReceiptScanner={openReceiptScanner}
        onEnsureFullCatalogue={ensureFullCatalogue}
        actions={actions}
      />

      <AppBottomNav
        language={language}
        view={view}
        orderCount={orderCount}
        profileOpen={profileOpen}
        onNavigate={handleNavigate}
        onOpenScanner={openBarcodeScanner}
        onOpenProfile={() => setProfileOpen(true)}
      />

      <AppModals
        view={view}
        language={language}
        user={user}
        setUser={setUser}
        appState={appState}
        setAppState={setAppState}
        updateState={updateState}
        catalogue={catalogue}
        catalogueMeta={catalogueMeta}
        ownedCards={ownedCards}
        openProduct={openProduct}
        openProductInPantry={openProductInPantry}
        openProductWatched={openProductWatched}
        familySyncOpen={nav.familySyncOpen}
        legalTab={nav.legalTab}
        profileOpen={profileOpen}
        signOutConfirmOpen={signOutConfirmOpen}
        feedbackExpanded={feedbackExpanded}
        feedbackPrefill={feedbackPrefill}
        priceCheckScannerOpen={priceCheckScannerOpen}
        welcomeOpen={welcomeOpen}
        largeText={chrome.largeText}
        dataSaverImages={dataSaverImages}
        onToggleLargeText={() => chrome.setLargeText((v) => !v)}
        onToggleDataSaverImages={() => setDataSaverImages(!dataSaverImages)}
        onCloseProduct={nav.handleCloseProduct}
        onClearOpenProductDirect={nav.clearOpenProductDirect}
        onOpenProduct={nav.handleOpenProduct}
        onToggleOrder={actions.handleToggleOrder}
        onToggleWatchProduct={actions.handleToggleWatchProduct}
        onAddPantryItem={actions.handleAddPantryItem}
        onQuickAddProduct={actions.handleQuickAddProduct}
        onQuickItemShortcut={handleQuickItemShortcut}
        onCloseFamilySync={nav.handleCloseFamilySync}
        onOpenFamilySync={nav.handleOpenFamilySync}
        onOpenLegal={nav.handleOpenLegal}
        onCloseLegal={nav.handleCloseLegal}
        onSetProfileOpen={setProfileOpen}
        onSetSignOutConfirmOpen={setSignOutConfirmOpen}
        onSetFeedbackExpanded={setFeedbackExpanded}
        onSetFeedbackPrefill={setFeedbackPrefill}
        onSetPriceCheckScannerOpen={setPriceCheckScannerOpen}
        onSetWelcomeOpen={setWelcomeOpen}
        onCloseWelcome={() => {
          markWelcomeSeen();
          setWelcomeOpen(false);
        }}
        onStartBuddyFromWelcome={() => {
          markWelcomeSeen();
          setWelcomeOpen(false);
          if (nav.viewRef.current !== 'buddy') nav.pushViewHistory('buddy');
          setView('buddy');
          resetScrollArea();
        }}
        onNavigate={handleNavigate}
        onResetHydration={() => {
          hydratedUserKeyRef.current = undefined;
          setHydrated(false);
        }}
        onNotify={chrome.notify}
        budgetSetupOpen={budgetSetupOpen}
        onSetBudgetSetupOpen={setBudgetSetupOpen}
        onToggleCard={actions.handleToggleCard}
        onSaveBudgetConfig={actions.handleSaveBudgetConfig}
        receiptScannerOpen={receiptScannerOpen}
        onSetReceiptScannerOpen={setReceiptScannerOpen}
        onSaveReceiptConsent={actions.handleUpdateReceiptConsent}
        onSaveReceiptSlip={actions.handleSaveReceiptSlip}
      />

      <AskBuddyLauncher
        visible={view === 'buddy' && !anyModalOpen}
        open={askBuddyOpen}
        onOpenChange={setAskBuddyOpen}
        language={language}
        budget={appState.budget}
        catalogueDate={
          catalogueMeta?.shops
            ? Object.values(catalogueMeta.shops)
                .map((s) => s?.validFrom || s?.validUntil || '')
                .filter(Boolean)
                .sort()
                .pop()
            : undefined
        }
        onAddToList={(query) => {
          actions.handleSearchList(query, true);
          chrome.notify(`Added "${query.slice(0, 32)}" to your list`);
        }}
        onOpenProduct={nav.handleOpenProduct}
        onOpenSpecials={(q) => {
          if (q) chrome.setQuickItemQuery(q);
          handleNavigate('specials');
        }}
        onNotify={chrome.notify}
      />

      <OfflineBanner />

      {chrome.toastMessage && (
        <div
          role="status"
          className="fixed bottom-20 lg:bottom-6 right-4 sm:right-6 z-[70] rounded-xl bg-[var(--gb-text)] px-4 py-2.5 text-xs font-semibold text-[var(--gb-surface)] shadow-lg"
        >
          {chrome.toastMessage}
        </div>
      )}
    </div>
    </NearbyStoresProvider>
  );
}
