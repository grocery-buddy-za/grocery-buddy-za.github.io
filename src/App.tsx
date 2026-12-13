import {
  ChefHat,
  CircleUserRound,
  ListChecks,
  ScanBarcode,
  ShoppingCart,
  Tag,
} from 'lucide-react';
import {lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {ErrorBoundary} from './components/ErrorBoundary';
import {getUserInitial} from './components/GoogleSignIn';
import type {LegalTab} from './components/LegalModal';
import {OfflineBanner} from './components/OfflineBanner';
import type {CatalogueLoadStatus} from './components/SignInScreen';
import type {TillSlipSelection} from './lib/tillSlipPicker';
import {ViewSkeleton} from './components/ViewSkeleton';
import {markWelcomeSeen} from './lib/welcomeState';

const BarcodeScannerModal = lazy(() =>
  import('./components/BarcodeScannerModal').then((m) => ({
    default: m.BarcodeScannerModal,
  }))
);
const BuddyView = lazy(() =>
  import('./components/BuddyView').then((m) => ({default: m.BuddyView}))
);
const ContentStudioPage = lazy(() =>
  import('./components/ContentStudioPage').then((m) => ({
    default: m.ContentStudioPage,
  }))
);
const ImageFinderPage = lazy(() =>
  import('./components/ImageFinderPage').then((m) => ({
    default: m.ImageFinderPage,
  }))
);
const FamilySyncModal = lazy(() =>
  import('./components/FamilySyncModal').then((m) => ({
    default: m.FamilySyncModal,
  }))
);
import type {FeedbackPrefill} from './components/FeedbackSection';
const FeedbackSection = lazy(() =>
  import('./components/FeedbackSection').then((m) => ({
    default: m.FeedbackSection,
  }))
);
const LegalModal = lazy(() =>
  import('./components/LegalModal').then((m) => ({default: m.LegalModal}))
);
const OrderView = lazy(() =>
  import('./components/OrderView').then((m) => ({default: m.OrderView}))
);
const PantryMealBuddyView = lazy(() =>
  import('./components/PantryMealBuddyView').then((m) => ({
    default: m.PantryMealBuddyView,
  }))
);
const ProductSheet = lazy(() =>
  import('./components/ProductSheet').then((m) => ({default: m.ProductSheet}))
);
const ProfileModal = lazy(() =>
  import('./components/ProfileModal').then((m) => ({default: m.ProfileModal}))
);
const SaveTechCacheView = lazy(() =>
  import('./components/SaveTechCacheView').then((m) => ({
    default: m.SaveTechCacheView,
  }))
);
const SignInScreen = lazy(() =>
  import('./components/SignInScreen').then((m) => ({default: m.SignInScreen}))
);
const SignOutConfirmModal = lazy(() =>
  import('./components/SignOutConfirmModal').then((m) => ({
    default: m.SignOutConfirmModal,
  }))
);
const SpecialsView = lazy(() =>
  import('./components/SpecialsView').then((m) => ({default: m.SpecialsView}))
);
const WelcomeModal = lazy(() =>
  import('./components/WelcomeModal').then((m) => ({default: m.WelcomeModal}))
);
import {
  getApiJson,
  subscribeColdStartStatus,
  warmUpBackend,
} from './lib/api';
import {
  parseValidAppView,
  resolveInitialAppView,
  shouldBootstrapFirebaseOnBoot,
  shouldPrefetchSecondaryViews,
} from './lib/authHelpers';

type FirebaseModule = typeof import('./lib/firebase');
let firebaseModulePromise: Promise<FirebaseModule> | null = null;
function loadFirebaseModule(): Promise<FirebaseModule> {
  if (!firebaseModulePromise) {
    firebaseModulePromise = import('./lib/firebase');
  }
  return firebaseModulePromise;
}
import {isContentAdminPath} from './lib/contentPost';
import {isImageFinderAdminPath} from './lib/imageFinder';
import {formatZar, getShopInfo} from './lib/format';
import {type GoogleUser, readStoredUser, storeUser} from './lib/google';
import {
  preloadProductImagesManifest,
  setDataSaverImages,
  swapToPlaceholderImage,
  useDataSaverImages,
} from './lib/productImages';
import {t} from './lib/i18n';
import {recordCatalogueSnapshot} from './lib/insights';
import {isKnownAppPath} from './lib/security';
import {applyNotFoundSeoMetadata, applySeoMetadata} from './lib/seo';
import {
  ALL_LOYALTY_CARDS,
  buildOrderFromMode,
  classifyProduct,
  compareShopsForNeeds,
  computeProductCostForQty,
  getSingleUnitPrice,
  indexCatalogue,
  indexCatalogueAsync,
  indexSplitCatalogueAsync,
  matchShoppingList,
  mergeCategoryChunk,
  smartFillUnderBudget,
} from './lib/matcher';
import {
  clearDeviceAccountData,
  decodeCompressedListShareUrl,
  decodePortableSyncState,
  DEFAULT_APP_STATE,
  normalizeAppState,
  type PersistedAppState,
  readAppState,
  readAppStateSync,
  readCachedCatalogue,
  readCachedCategoryChunk,
  readCachedSplitIndex,
  SEED_CATALOGUE,
  setStorageUser,
  type SharedListPayload,
  STARTER_PANTRY_ITEMS,
  writeAppState,
  writeCachedCatalogue,
  writeCachedCategoryChunk,
  writeCachedSplitIndex,
} from './lib/offlineDb';
import type {
  AppView,
  CatalogueCategoryChunkPayload,
  CatalogueMeta,
  CatalogueSplitIndexPayload,
  CategoryKey,
  IndexedProduct,
  LanguageCode,
  LoyaltyCardKey,
  MealPlanResult,
  PantryItem,
  PantryStorage,
  RawCataloguePayload,
  SavedList,
  ShopKey,
  ShopMode,
  SpendLogEntry,
  SubstituteSuggestion,
} from './types/grocery';

const VIEW_STORAGE_KEY = 'gb_za_active_view';
const SIGNIN_DISMISSED_STORAGE_KEY = 'gb_za_signin_dismissed_v1';
const QUICK_QUERY_STORAGE_KEY = 'gb_za_quick_query';
const UNIT_PRICES_STORAGE_KEY = 'gb_za_show_unit_prices';
const LARGE_TEXT_STORAGE_KEY = 'gb_za_large_text_v1';

function readLargeText(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(LARGE_TEXT_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function writeLargeText(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    if (enabled) {
      window.localStorage.setItem(LARGE_TEXT_STORAGE_KEY, '1');
    } else {
      window.localStorage.removeItem(LARGE_TEXT_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

function readSignInDismissed(): boolean {
  try {
    return (
      window.localStorage.getItem(SIGNIN_DISMISSED_STORAGE_KEY) === '1' ||
      window.sessionStorage.getItem(SIGNIN_DISMISSED_STORAGE_KEY) === '1'
    );
  } catch {
    return false;
  }
}

function writeSignInDismissed(dismissed: boolean): void {
  try {
    if (dismissed) {
      window.localStorage.setItem(SIGNIN_DISMISSED_STORAGE_KEY, '1');
      window.sessionStorage.setItem(SIGNIN_DISMISSED_STORAGE_KEY, '1');
    } else {
      window.localStorage.removeItem(SIGNIN_DISMISSED_STORAGE_KEY);
      window.sessionStorage.removeItem(SIGNIN_DISMISSED_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

function applySharedListPayload(
  prev: PersistedAppState,
  shared: SharedListPayload
): PersistedAppState {
  const now = Date.now();
  const isCurrentEmpty =
    prev.needs.length === 0 &&
    Object.keys(prev.order).length === 0 &&
    prev.customItems.length === 0;

  let nextSavedLists = prev.savedLists;
  let nextActiveId = prev.activeListId;

  if (isCurrentEmpty && prev.savedLists.length > 0) {
    nextSavedLists = prev.savedLists.map((l) =>
      l.id === prev.activeListId
        ? {
            ...l,
            name:
              shared.listName && l.name === 'Weekly Essentials'
                ? shared.listName
                : l.name,
            updatedAt: now,
            budget: shared.budget,
            mode: shared.mode,
            needs: shared.needs,
            order: shared.order,
            checkedIds: [],
            customItems: shared.customItems,
          }
        : l
    );
  } else {
    const newId = `shared-${now.toString(36)}`;
    const baseName = shared.listName
      ? `Shared: ${shared.listName}`
      : 'Shared List';
    nextSavedLists = [
      ...prev.savedLists,
      {
        id: newId,
        name: baseName,
        updatedAt: now,
        budget: shared.budget,
        mode: shared.mode,
        needs: shared.needs,
        order: shared.order,
        checkedIds: [],
        customItems: shared.customItems,
      },
    ];
    nextActiveId = newId;
  }

  return normalizeAppState({
    ...prev,
    updatedAt: now,
    activeListId: nextActiveId,
    budget: shared.budget,
    mode: shared.mode,
    needs: shared.needs,
    order: shared.order,
    checkedIds: [],
    customItems: shared.customItems,
    savedLists: nextSavedLists,
  });
}

interface AppHistoryState {
  view: AppView;
  productId?: string | null;
  familySync?: boolean;
  legalTab?: LegalTab | null;
}

export default function App() {
  const isContentRoute =
    typeof window !== 'undefined' &&
    isContentAdminPath(window.location.pathname);
  const isImageFinderRoute =
    typeof window !== 'undefined' &&
    isImageFinderAdminPath(window.location.pathname);
  const [notFoundRoute, setNotFoundRoute] = useState<boolean>(
    () =>
      typeof window !== 'undefined' &&
      !isKnownAppPath(window.location.pathname)
  );
  const [backendWaking, setBackendWaking] = useState(false);
  const [user, setUser] = useState<GoogleUser | null>(() => readStoredUser());
  const userKey = user?.sub ?? null;

  const [view, setView] = useState<AppView>(() => {
    let savedView: AppView | null = null;
    try {
      savedView =
        parseValidAppView(window.sessionStorage.getItem(VIEW_STORAGE_KEY)) ||
        parseValidAppView(window.localStorage.getItem(VIEW_STORAGE_KEY));
    } catch {
      // ignore storage errors
    }
    return resolveInitialAppView({
      search: window.location.search,
      hash: window.location.hash,
      isSignedIn: Boolean(user),
      hasDismissedSignIn: readSignInDismissed(),
      savedView,
    });
  });
  const dataSaverImages = useDataSaverImages();

  const initialIndex = useMemo(
    () => indexCatalogue(SEED_CATALOGUE, 'seed', Date.now()),
    []
  );
  const [catalogue, setCatalogue] = useState<IndexedProduct[]>(
    initialIndex.products
  );
  const [catalogueMeta, setCatalogueMeta] = useState<CatalogueMeta | null>(
    initialIndex.meta
  );
  const [catalogueStatus, setCatalogueStatus] =
    useState<CatalogueLoadStatus>('loading');
  const [catalogueWarning, setCatalogueWarning] = useState<string | null>(null);
  const [appState, setAppState] = useState<PersistedAppState>(() => {
    setStorageUser(userKey);
    return readAppStateSync(userKey);
  });
  const [hydrated, setHydrated] = useState(false);
  const [openProductId, setOpenProductId] = useState<string | null>(null);
  const [slipPreviewData, setSlipPreviewData] = useState<{
    productId: string;
    products: IndexedProduct[];
  } | null>(null);
  const [familySyncOpen, setFamilySyncOpen] = useState(false);
  const [legalTab, setLegalTab] = useState<LegalTab | null>(() => {
    const param = new URLSearchParams(window.location.search).get('legal');
    if (
      param === 'about' ||
      param === 'terms' ||
      param === 'privacy' ||
      param === 'disclaimers'
    ) {
      return param;
    }
    const hash = window.location.hash.replace(/^#/, '').toLowerCase();
    if (
      hash === 'about' ||
      hash === 'terms' ||
      hash === 'privacy' ||
      hash === 'disclaimers'
    ) {
      return hash;
    }
    return null;
  });
  const [feedbackExpanded, setFeedbackExpanded] = useState(false);
  const [feedbackPrefill, setFeedbackPrefill] =
    useState<FeedbackPrefill | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const [signOutConfirmOpen, setSignOutConfirmOpen] = useState(false);
  const [priceCheckScannerOpen, setPriceCheckScannerOpen] = useState(false);
  const [welcomeOpen, setWelcomeOpen] = useState(false);
  const hydratedUserKeyRef = useRef<string | null | undefined>(undefined);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [splashDone, setSplashDone] = useState<boolean>(() =>
    Boolean((window as Window & {__gbSplashDone?: boolean}).__gbSplashDone)
  );
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);
  const [mapsApiKey, setMapsApiKey] = useState<string>(() =>
    String(import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '').trim()
  );
  const [quickItemQuery, setQuickItemQuery] = useState<string>(() => {
    try {
      return window.sessionStorage.getItem(QUICK_QUERY_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });
  const [quickSearchNonce, setQuickSearchNonce] = useState(0);
  const [homeResetNonce, setHomeResetNonce] = useState(0);
  const [showUnitPrices, setShowUnitPrices] = useState<boolean>(() => {
    try {
      const saved = window.localStorage.getItem(UNIT_PRICES_STORAGE_KEY);
      return saved === null ? true : saved === '1';
    } catch {
      return true;
    }
  });
  const toggleUnitPrices = useCallback(() => {
    setShowUnitPrices((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(UNIT_PRICES_STORAGE_KEY, next ? '1' : '0');
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);
  const [largeText, setLargeText] = useState<boolean>(() => readLargeText());
  const syncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const loadedChunksRef = useRef<Set<CategoryKey>>(new Set());
  const catalogueBootStartedRef = useRef(false);
  const viewRef = useRef<AppView>(view);
  viewRef.current = view;
  const openProductIdRef = useRef<string | null>(openProductId);
  openProductIdRef.current = openProductId;
  const familySyncOpenRef = useRef<boolean>(familySyncOpen);
  familySyncOpenRef.current = familySyncOpen;
  const [fbAuthUid, setFbAuthUid] = useState<string | null>(null);
  const [firebaseNeeded, setFirebaseNeeded] = useState<boolean>(() =>
    shouldBootstrapFirebaseOnBoot({
      hasStoredUser: Boolean(readStoredUser()),
      search: window.location.search,
      hash: window.location.hash,
      view,
    })
  );

  useEffect(() => {
    if (splashDone) return;
    if ((window as Window & {__gbSplashDone?: boolean}).__gbSplashDone) {
      setSplashDone(true);
      return;
    }
    const onSplashDone = () => setSplashDone(true);
    window.addEventListener('gb-splash-done', onSplashDone, {once: true});
    return () => window.removeEventListener('gb-splash-done', onSplashDone);
  }, [splashDone]);

  // Persist active main view & sync browser history for Back/Forward navigation
  useEffect(() => {
    if (view === 'signin') return;
    try {
      window.sessionStorage.setItem(VIEW_STORAGE_KEY, view);
      window.localStorage.setItem(VIEW_STORAGE_KEY, view);
    } catch {
      // ignore storage errors
    }
  }, [view]);

  useEffect(() => {
    try {
      window.sessionStorage.setItem(QUICK_QUERY_STORAGE_KEY, quickItemQuery);
    } catch {
      // ignore storage errors
    }
  }, [quickItemQuery]);

  useEffect(() => {
    if (isContentRoute || isImageFinderRoute) {
      return;
    }
    const url = new URL(window.location.href);
    url.searchParams.set('view', view);
    const initialState: AppHistoryState = {
      view,
      ...(legalTab ? {legalTab} : {}),
    };
    window.history.replaceState(
      initialState,
      '',
      url.pathname + url.search + url.hash
    );

    const onPopState = (e: PopStateEvent) => {
      const st = (e.state as AppHistoryState | null) ?? null;
      const stateView = parseValidAppView(st?.view ?? null);
      const urlParams = new URLSearchParams(window.location.search);
      const paramView = parseValidAppView(urlParams.get('view'));
      const nextView = stateView || paramView || 'buddy';
      setView(nextView);

      setOpenProductId(st?.productId ?? null);
      setFamilySyncOpen(Boolean(st?.familySync));

      const nextLegal = st?.legalTab ?? urlParams.get('legal');
      if (
        nextLegal === 'about' ||
        nextLegal === 'terms' ||
        nextLegal === 'privacy' ||
        nextLegal === 'disclaimers'
      ) {
        setLegalTab(nextLegal);
      } else {
        setLegalTab(null);
      }
    };

    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
    // Run once on mount to initialize history state and popstate handler
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (notFoundRoute) {
      applyNotFoundSeoMetadata();
      return;
    }
    applySeoMetadata(view);
  }, [view, notFoundRoute]);

  useEffect(() => {
    const unsubscribe = subscribeColdStartStatus(setBackendWaking);
    const timer = window.setTimeout(() => {
      warmUpBackend();
    }, 600);
    return () => {
      unsubscribe();
      window.clearTimeout(timer);
    };
  }, []);

  const notify = useCallback((msg: string) => {
    setToastMessage(msg);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = setTimeout(() => setToastMessage(null), 2800);
    return () => clearTimeout(timer);
  }, [toastMessage]);

  const byId = useMemo(() => {
    const map = new Map<string, IndexedProduct>();
    for (const item of catalogue) {
      map.set(item.id, item);
    }
    return map;
  }, [catalogue]);

  const [avatarFailed, setAvatarFailed] = useState(false);

  useEffect(() => {
    setAvatarFailed(false);
  }, [user?.picture]);

  useEffect(() => {
    const root = document.documentElement;
    if (appState.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    root.classList.toggle('gb-large-text', largeText);
    writeLargeText(largeText);
    root.lang = `${appState.language || 'en'}-ZA`;
  }, [appState.theme, appState.language, largeText]);

  useEffect(() => {
    const onQuotaExceeded = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => {
      window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
    };
  }, []);

  useEffect(() => {
    if (mapsApiKey) return;
    let active = true;
    getApiJson<{apiKey?: string}>('/api/maps-config')
      .then((res) => {
        if (active && res?.apiKey) {
          setMapsApiKey(res.apiKey.trim());
        }
      })
      .catch(() => {
        // Static hosting or offline fallback
      });
    return () => {
      active = false;
    };
  }, [mapsApiKey]);

  useEffect(() => {
    if (
      !firebaseNeeded &&
      (user !== null ||
        view === 'signin' ||
        view === 'tech' ||
        profileOpen ||
        familySyncOpen ||
        feedbackExpanded)
    ) {
      setFirebaseNeeded(true);
    }
  }, [firebaseNeeded, user, view, profileOpen, familySyncOpen, feedbackExpanded]);

  // Keep Firebase Auth state synced once Firebase is activated (deferred for pure guests)
  useEffect(() => {
    if (!firebaseNeeded) return;
    let active = true;
    let unsubscribe: (() => void) | undefined;

    void loadFirebaseModule()
      .then((fb) => {
        if (!active) return;
        unsubscribe = fb.subscribeFirebaseAuth((fbUser, raw) => {
          setFbAuthUid(raw?.uid ?? fbUser?.sub ?? null);
          storeUser(fbUser);
          setUser((prev) => {
            if (
              prev?.sub === fbUser?.sub &&
              prev?.name === fbUser?.name &&
              prev?.email === fbUser?.email &&
              prev?.picture === fbUser?.picture
            ) {
              return prev;
            }
            return fbUser;
          });
        });
      })
      .catch(() => {
        // Offline or blocked: continue cleanly in local mode
      });

    return () => {
      active = false;
      unsubscribe?.();
    };
  }, [firebaseNeeded]);

  // Helper to update state with monotonic updatedAt & keep active SavedList synchronized
  const updateState = useCallback(
    (updater: (prev: PersistedAppState) => PersistedAppState) => {
      setAppState((prev) => {
        const next = updater(prev);
        const now = Date.now();
        const currentLists = next.savedLists?.length
          ? next.savedLists
          : DEFAULT_APP_STATE.savedLists;
        const hasActive = currentLists.some((l) => l.id === next.activeListId);
        const syncedLists: SavedList[] = hasActive
          ? currentLists.map((l) =>
              l.id === next.activeListId
                ? {
                    ...l,
                    updatedAt: now,
                    budget: next.budget,
                    mode: next.mode,
                    needs: next.needs,
                    order: next.order,
                    checkedIds: next.checkedIds,
                    customItems: next.customItems,
                  }
                : l
            )
          : [
              ...currentLists,
              {
                id: next.activeListId || 'default-weekly',
                name: 'Weekly Essentials',
                updatedAt: now,
                budget: next.budget,
                mode: next.mode,
                needs: next.needs,
                order: next.order,
                checkedIds: next.checkedIds,
                customItems: next.customItems,
              },
            ];
        return {...next, savedLists: syncedLists, updatedAt: now};
      });
    },
    []
  );

  // Load saved local state + pull Firebase Firestore cloud state if signed in + check URL #sync= / ?family=
  useEffect(() => {
    let active = true;
    hydratedUserKeyRef.current = undefined;
    setStorageUser(userKey);
    setHydrated(false);
    (async () => {
      let merged = await readAppState();
      if (!active) return;

      let loadedCloud: {
        partial: Partial<PersistedAppState>;
        cloudUpdatedAt: number;
      } | null = null;
      if (userKey) {
        try {
          const fb = await loadFirebaseModule();
          await fb.auth.authStateReady().catch(() => undefined);
          const fbUid = fb.auth.currentUser?.uid;
          if (active && fbUid && fbUid === userKey) {
            loadedCloud = await fb.loadUserCloudState(fbUid);
            if (
              active &&
              loadedCloud &&
              loadedCloud.cloudUpdatedAt > (merged.updatedAt || 0)
            ) {
              merged = normalizeAppState({...merged, ...loadedCloud.partial});
              void writeAppState(merged);
            }
          }
        } catch {
          // Offline or unconfigured: keep local IndexedDB state cleanly
        }
      }

      if (
        active &&
        userKey &&
        !loadedCloud &&
        merged.updatedAt === 0 &&
        merged.needs.length === 0 &&
        merged.customItems.length === 0 &&
        Object.keys(merged.order).length === 0
      ) {
        const guestState = readAppStateSync(null);
        if (
          guestState.needs.length > 0 ||
          guestState.customItems.length > 0 ||
          Object.keys(guestState.order).length > 0 ||
          guestState.budget !== DEFAULT_APP_STATE.budget
        ) {
          merged = normalizeAppState({
            ...guestState,
            updatedAt: Date.now(),
          });
        }
      }

      // Check portable #sync= hash or ?family= code on initial open
      const hash = window.location.hash || '';
      const params = new URLSearchParams(window.location.search);
      const famParam = params.get('family');

      if (hash.startsWith('#sync=')) {
        const imported = decodePortableSyncState(hash);
        if (imported) {
          merged = normalizeAppState({
            ...merged,
            ...imported,
            familyCode: famParam || imported.familyCode || merged.familyCode,
            updatedAt: Date.now(),
          });
          window.history.replaceState(
            {view: viewRef.current},
            '',
            window.location.pathname + window.location.search
          );
          notify(
            famParam
              ? `Loaded shared family list (${famParam})!`
              : 'Synced lists & pantry onto this device!'
          );
        }
      } else if (hash.includes('list=') || params.has('list')) {
        const shared = await decodeCompressedListShareUrl(
          hash.includes('list=') ? hash : window.location.search
        );
        if (active && shared) {
          if (shared.rawText && shared.needs.length === 0) {
            try {
              window.sessionStorage.setItem('gb_za_buddy_input', shared.rawText);
            } catch {
              // ignore storage errors
            }
          }
          merged = applySharedListPayload(merged, shared);
          window.history.replaceState(
            {view: 'buddy'},
            '',
            window.location.pathname + '?view=buddy'
          );
          setView('buddy');
          const count = shared.needs.length + shared.customItems.length;
          notify(
            count > 0
              ? `Loaded shared shopping list (${count} item${count === 1 ? '' : 's'})!`
              : 'Loaded shared shopping list!'
          );
        }
      } else if (famParam) {
        try {
          const fb = await loadFirebaseModule();
          const record = await fb.loadFamilyListFromCloud(famParam);
          if (active && record) {
            merged = normalizeAppState({
              ...merged,
              familyCode: record.code,
              budget: record.budget,
              mode: record.mode,
              needs: record.needs,
              order: record.order,
              customItems: record.customItems,
              updatedAt: Date.now(),
            });
            notify(`Loaded family list ${record.code}!`);
          }
        } catch {
          // ignore if family code cannot be fetched offline
        }
      }

      if (!active) return;
      setAppState(merged);
      hydratedUserKeyRef.current = userKey;
      setHydrated(true);
    })();
    return () => {
      active = false;
    };
  }, [userKey, notify]);

  useEffect(() => {
    const onHashChange = async () => {
      const hash = window.location.hash || '';
      if (!hash.includes('list=')) return;
      const shared = await decodeCompressedListShareUrl(hash);
      if (!shared) return;
      if (shared.rawText && shared.needs.length === 0) {
        try {
          window.sessionStorage.setItem('gb_za_buddy_input', shared.rawText);
        } catch {
          // ignore storage errors
        }
      }
      setAppState((prev) => applySharedListPayload(prev, shared));
      window.history.replaceState(
        {view: 'buddy'},
        '',
        window.location.pathname + '?view=buddy'
      );
      setView('buddy');
      const count = shared.needs.length + shared.customItems.length;
      notify(
        count > 0
          ? `Loaded shared shopping list (${count} item${count === 1 ? '' : 's'})!`
          : 'Loaded shared shopping list!'
      );
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, [notify]);

  const loadCategoryChunk = useCallback(async (category: CategoryKey) => {
    if (category === 'all' || loadedChunksRef.current.has(category)) return;
    loadedChunksRef.current.add(category);

    const cachedChunk = await readCachedCategoryChunk(category);
    if (cachedChunk?.items?.length) {
      setCatalogue((prev) => mergeCategoryChunk(prev, cachedChunk));
    }

    try {
      const res = await fetch(`/catalogue-cat-${category}.json`, {
        cache: 'no-cache',
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) {
        loadedChunksRef.current.delete(category);
        setCatalogueWarning(
          `Couldn't refresh extra details for the ${category} aisle (HTTP ${res.status}). Showing core catalogue prices.`
        );
        return;
      }
      const chunk = (await res.json()) as CatalogueCategoryChunkPayload;
      if (chunk?.items?.length) {
        setCatalogue((prev) => mergeCategoryChunk(prev, chunk));
        void writeCachedCategoryChunk(category, chunk);
      }
    } catch {
      loadedChunksRef.current.delete(category);
      if (typeof navigator === 'undefined' || navigator.onLine !== false) {
        setCatalogueWarning(
          `Couldn't load extra details for the ${category} aisle right now. Tap Retry to refresh.`
        );
      }
    }
  }, []);

  const loadCatalogueData = useCallback(async (isActive: () => boolean) => {
    setCatalogueStatus('loading');
    setCatalogueWarning(null);
    let hasCachedData = false;

    const indexFetchPromise = fetch('/catalogue-index.json', {
      cache: 'no-cache',
      signal: AbortSignal.timeout(12_000),
    }).catch(() => null);

    const splitSignature = (p: CatalogueSplitIndexPayload | undefined) =>
      p
        ? `${p.v}|${p.updated}|${p.totalItems ?? p.items?.length ?? 0}|${JSON.stringify(p.shops || {})}`
        : '';

    const cachedSplit = await readCachedSplitIndex();
    if (!isActive()) return;
    let cachedSplitSig = '';
    if (cachedSplit?.payload?.items?.length) {
      hasCachedData = true;
      cachedSplitSig = splitSignature(cachedSplit.payload);
      const indexed = await indexSplitCatalogueAsync(
        cachedSplit.payload,
        'cache',
        cachedSplit.cachedAt,
        isActive
      );
      if (indexed && isActive()) {
        setCatalogue(indexed.products);
        setCatalogueMeta(indexed.meta);
      }
    } else {
      const cachedCat = await readCachedCatalogue();
      if (isActive() && cachedCat?.payload) {
        hasCachedData = true;
        const indexed = await indexCatalogueAsync(
          cachedCat.payload,
          'cache',
          cachedCat.cachedAt,
          isActive
        );
        if (indexed && isActive()) {
          setCatalogue(indexed.products);
          setCatalogueMeta(indexed.meta);
        }
      }
    }

    try {
      const res = await indexFetchPromise;
      if (res && res.ok) {
        const splitPayload = (await res.json()) as CatalogueSplitIndexPayload;
        if (isActive() && splitPayload?.items?.length) {
          const nextSig = splitSignature(splitPayload);
          if (cachedSplitSig && nextSig === cachedSplitSig) {
            setCatalogueMeta((prev) =>
              prev ? {...prev, source: 'network', lastSyncedAt: Date.now()} : prev
            );
            setCatalogueStatus('ready');
            return;
          }
          const indexed = await indexSplitCatalogueAsync(
            splitPayload,
            'network',
            Date.now(),
            isActive
          );
          if (!indexed || !isActive()) return;
          setCatalogue(indexed.products);
          setCatalogueMeta(indexed.meta);
          setCatalogueStatus('ready');
          loadedChunksRef.current.clear();
          await writeCachedSplitIndex(splitPayload);
          return;
        }
      }
    } catch {
      // Fallback to monolithic /catalogue.json below
    }

    try {
      const res = await fetch('/catalogue.json', {cache: 'no-cache'});
      if (res.ok) {
        const payload = (await res.json()) as RawCataloguePayload;
        if (
          isActive() &&
          payload?.shops &&
          Object.values(payload.shops).some(
            (s) => Array.isArray(s.items) && s.items.length > 0
          )
        ) {
          const indexed = await indexCatalogueAsync(
            payload,
            'network',
            Date.now(),
            isActive
          );
          if (!indexed || !isActive()) return;
          setCatalogue(indexed.products);
          setCatalogueMeta(indexed.meta);
          setCatalogueStatus('ready');
          await writeCachedCatalogue(payload);
          setAppState((prev) => ({
            ...prev,
            priceSnapshots: recordCatalogueSnapshot(
              payload,
              prev.priceSnapshots
            ),
          }));
          return;
        }
      }
    } catch {
      // Offline fallback uses IndexedDB cache or enters honest error state
    }

    if (isActive()) {
      if (hasCachedData) {
        setCatalogueStatus('ready');
        setCatalogueWarning(
          typeof navigator !== 'undefined' && navigator.onLine === false
            ? 'Showing saved offline prices because your device is offline.'
            : 'Couldn’t reach the server for the latest catalogue — showing previously saved prices.'
        );
      } else {
        setCatalogueStatus('error');
      }
    }
  }, []);

  // Boot from local IndexedDB cache immediately, then sync /catalogue-index.json once per session
  // (soft-deferred on ?view=signin so initial till-slip paint stays instant, then refreshes to live deals).
  const isSigninView = view === 'signin';
  useEffect(() => {
    if (catalogueBootStartedRef.current) return;
    let active = true;
    let cancelIdle: (() => void) | undefined;
    let startTimer: number | undefined;

    const startBoot = () => {
      if (!active || catalogueBootStartedRef.current) return;
      catalogueBootStartedRef.current = true;
      void loadCatalogueData(() => active).finally(() => {
        if (!active) return;
        const nav =
          typeof navigator !== 'undefined'
            ? (navigator as Navigator & {connection?: {saveData?: boolean}})
            : null;
        const online = nav ? nav.onLine !== false : true;
        const saveData = Boolean(nav?.connection?.saveData);
        const runIdleWarmup = () => {
          if (!active) return;
          if (!dataSaverImages) {
            void preloadProductImagesManifest();
          }
          if (shouldPrefetchSecondaryViews({online, saveData})) {
            void import('./components/BuddyView');
            void import('./components/SpecialsView');
            void import('./components/OrderView');
            void import('./components/PantryMealBuddyView');
          }
        };
        const idleWin = window as Window & {
          requestIdleCallback?: (cb: () => void, opts?: {timeout: number}) => number;
          cancelIdleCallback?: (id: number) => void;
        };
        if (typeof idleWin.requestIdleCallback === 'function') {
          const idleId = idleWin.requestIdleCallback(runIdleWarmup, {timeout: 1500});
          cancelIdle = () => idleWin.cancelIdleCallback?.(idleId);
          return;
        }
        const timer = window.setTimeout(runIdleWarmup, 900);
        cancelIdle = () => window.clearTimeout(timer);
      });
    };

    if (isSigninView) {
      startTimer = window.setTimeout(startBoot, 120);
    } else {
      startBoot();
    }

    return () => {
      active = false;
      if (startTimer !== undefined) window.clearTimeout(startTimer);
      cancelIdle?.();
    };
  }, [isSigninView, loadCatalogueData, dataSaverImages]);

  // Persist locally + debounce Cloud Firestore account sync when signed in
  useEffect(() => {
    if (!hydrated || hydratedUserKeyRef.current !== userKey) return;
    void writeAppState(appState);

    const flushCloudSync = () => {
      if (user && fbAuthUid) {
        void loadFirebaseModule()
          .then((fb) => {
            const uid = fb.auth.currentUser?.uid;
            if (uid) {
              return fb.syncFullAccountToCloud(uid, user, appState);
            }
          })
          .catch(() => {
            // Silently ignore when offline
          });
      }
    };

    if (user && fbAuthUid) {
      if (syncTimerRef.current) clearTimeout(syncTimerRef.current);
      syncTimerRef.current = setTimeout(flushCloudSync, 900);
    }

    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        void writeAppState(appState);
        flushCloudSync();
      }
    };
    const onPageHide = () => {
      void writeAppState(appState);
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('pagehide', onPageHide);

    return () => {
      if (syncTimerRef.current) clearTimeout(syncTimerRef.current);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('pagehide', onPageHide);
    };
  }, [appState, fbAuthUid, hydrated, user]);

  const ownedCards = appState.ownedCards ?? ALL_LOYALTY_CARDS;
  const costPerExtraStore = appState.costPerExtraStore ?? 40;

  const comparison = useMemo(
    () => compareShopsForNeeds(appState.needs, byId, catalogue, ownedCards),
    [appState.needs, byId, catalogue, ownedCards]
  );

  const spent = useMemo(() => {
    let sum = 0;
    for (const [id, qty] of Object.entries(appState.order)) {
      const item = byId.get(id);
      if (item && qty > 0) {
        sum += computeProductCostForQty(item, qty, ownedCards).cost;
      }
    }
    for (const c of appState.customItems) {
      sum += c.estimatedPrice * c.qty;
    }
    return Math.round(sum * 100) / 100;
  }, [appState.order, appState.customItems, byId, ownedCards]);

  const orderCount = useMemo(
    () =>
      Object.values(appState.order).reduce((s, q) => s + (q > 0 ? 1 : 0), 0) +
      appState.customItems.length,
    [appState.order, appState.customItems]
  );

  const handleToggleOrder = useCallback(
    (id: string) => {
      updateState((prev) => {
        const current = prev.order[id] || 0;
        const nextOrder = {...prev.order};
        if (current > 0) {
          delete nextOrder[id];
        } else {
          nextOrder[id] = 1;
        }
        return {...prev, order: nextOrder};
      });
    },
    [updateState]
  );

  const handleAddPantryItem = useCallback(
    (
      name: string,
      quantity: string,
      storage: PantryStorage,
      barcode?: string,
      preferredPackSize?: string,
      barcodeNote?: string
    ) => {
      const clean = name.trim();
      if (!clean) return;
      const cleanPack = preferredPackSize?.trim() || undefined;
      const cleanNote = barcodeNote?.trim() || undefined;
      updateState((prev) => {
        const exists = prev.pantryItems.some(
          (i) => i.name.toLowerCase() === clean.toLowerCase()
        );
        if (exists) {
          return {
            ...prev,
            pantryItems: prev.pantryItems.map((i) =>
              i.name.toLowerCase() === clean.toLowerCase()
                ? {
                    ...i,
                    quantity,
                    storage,
                    barcode: barcode || i.barcode,
                    preferredPackSize: cleanPack ?? i.preferredPackSize,
                    barcodeNote: cleanNote ?? i.barcodeNote,
                  }
                : i
            ),
          };
        }
        const nextItem: PantryItem = {
          id: `pantry-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: clean,
          quantity,
          storage,
          category: classifyProduct(clean),
          addedAt: Date.now(),
          barcode,
          ...(cleanPack ? {preferredPackSize: cleanPack} : {}),
          ...(cleanNote ? {barcodeNote: cleanNote} : {}),
        };
        return {...prev, pantryItems: [nextItem, ...prev.pantryItems]};
      });
      notify(`Saved "${clean}" to Pantry`);
    },
    [notify, updateState]
  );

  const handleToggleWatchProduct = useCallback(
    (prod: IndexedProduct) => {
      const targetQuery = prod.name
        .toLowerCase()
        .replace(/\b\d+(?:g|kg|ml|l|pack|s)\b/g, '')
        .trim()
        .split(/\s+/)
        .slice(0, 3)
        .join(' ');
      const existing = appState.watchedItems.find(
        (w) =>
          w.query.toLowerCase() === prod.lowerName ||
          w.query.toLowerCase() === targetQuery
      );
      if (existing) {
        updateState((prev) => ({
          ...prev,
          watchedItems: prev.watchedItems.filter((w) => w.id !== existing.id),
        }));
        notify(`Removed price watch for "${existing.query}"`);
      } else {
        updateState((prev) => ({
          ...prev,
          watchedItems: [
            {
              id: `watch-${Date.now().toString(36)}`,
              query: targetQuery || prod.lowerName,
              targetPrice: Math.round(getSingleUnitPrice(prod, ownedCards)),
              createdAt: Date.now(),
            },
            ...prev.watchedItems,
          ],
        }));
        notify(`Watching "${targetQuery}" for specials!`);
      }
    },
    [appState.watchedItems, notify, ownedCards, updateState]
  );

  const handleSearchList = useCallback(
    (rawText: string, append: boolean) => {
      const {needs: matchedNeeds, missed} = matchShoppingList(
        rawText,
        catalogue,
        ownedCards
      );
      updateState((prev) => {
        const nextNeeds = append
          ? [...prev.needs, ...matchedNeeds].slice(0, 80)
          : matchedNeeds;
        const nextMode: ShopMode = append ? prev.mode : 'mix';
        const cards = prev.ownedCards ?? ALL_LOYALTY_CARDS;
        const nextOrder = buildOrderFromMode(nextNeeds, nextMode, byId, cards);
        return {
          ...prev,
          needs: nextNeeds,
          mode: nextMode,
          order: nextOrder,
          checkedIds: append ? prev.checkedIds : [],
        };
      });
      return {matched: matchedNeeds.length, missed};
    },
    [catalogue, byId, ownedCards, updateState]
  );

  const handleQuickAddProduct = useCallback(
    (prod: IndexedProduct) => {
      updateState((prev) => ({
        ...prev,
        order: {
          ...prev.order,
          [prod.id]: (prev.order[prod.id] || 0) + 1,
        },
      }));
      const eff = getSingleUnitPrice(prod, ownedCards);
      notify(`Added ${prod.name} (${formatZar(eff)}) to My Order`);
    },
    [notify, ownedCards, updateState]
  );

  const handleSyncOrderFromNeeds = useCallback(() => {
    updateState((prev) => ({
      ...prev,
      order: buildOrderFromMode(
        prev.needs,
        prev.mode,
        byId,
        prev.ownedCards ?? ALL_LOYALTY_CARDS
      ),
    }));
  }, [byId, updateState]);

  const handleAddMissingToShoppingList = useCallback(
    (items: string[]) => {
      if (!items.length) return;
      const rawText = items.join(', ');
      const {needs: matchedNeeds, missed} = matchShoppingList(
        rawText,
        catalogue,
        ownedCards
      );
      updateState((prev) => {
        const nextNeeds = [...prev.needs, ...matchedNeeds];
        const nextOrder = buildOrderFromMode(
          nextNeeds,
          prev.mode,
          byId,
          prev.ownedCards ?? ALL_LOYALTY_CARDS
        );
        const newCustom = missed.map((m, idx) => ({
          id: `custom-${Date.now()}-${idx}`,
          name: m,
          qty: 1,
          estimatedPrice: 0,
          checked: false,
        }));
        return {
          ...prev,
          needs: nextNeeds,
          order: nextOrder,
          customItems: [...prev.customItems, ...newCustom],
        };
      });
      notify(
        `Added ${items.length} ${items.length === 1 ? 'item' : 'items'} to List Buddy`
      );
    },
    [catalogue, byId, notify, updateState]
  );

  const handleToggleCard = useCallback(
    (card: LoyaltyCardKey) => {
      updateState((prev) => {
        const current = prev.ownedCards ?? ALL_LOYALTY_CARDS;
        const nextCards = current.includes(card)
          ? current.filter((c) => c !== card)
          : [...current, card];
        return {
          ...prev,
          ownedCards: nextCards,
          order:
            prev.mode === 'mix'
              ? buildOrderFromMode(prev.needs, prev.mode, byId, nextCards)
              : prev.order,
        };
      });
    },
    [byId, updateState]
  );

  const handleApplySubstitute = useCallback(
    (needId: string, substituteProduct: IndexedProduct) => {
      updateState((prev) => {
        const nextNeeds = prev.needs.map((n) =>
          n.id === needId
            ? {
                ...n,
                picks: {
                  ...n.picks,
                  [substituteProduct.store]: substituteProduct.id,
                },
              }
            : n
        );
        const cards = prev.ownedCards ?? ALL_LOYALTY_CARDS;
        return {
          ...prev,
          needs: nextNeeds,
          mode: substituteProduct.store,
          order: buildOrderFromMode(
            nextNeeds,
            substituteProduct.store,
            byId,
            cards
          ),
        };
      });
      notify(`Substituted ${substituteProduct.name}`);
    },
    [byId, notify, updateState]
  );

  const handleApplyStoreWithSubstitutes = useCallback(
    (store: ShopKey, substitutes: SubstituteSuggestion[]) => {
      updateState((prev) => {
        const subMap = new Map(
          substitutes.map((s) => [s.needId, s.product.id])
        );
        const nextNeeds = prev.needs.map((n) => {
          const subId = subMap.get(n.id);
          return subId
            ? {
                ...n,
                picks: {
                  ...n.picks,
                  [store]: subId,
                },
              }
            : n;
        });
        const cards = prev.ownedCards ?? ALL_LOYALTY_CARDS;
        return {
          ...prev,
          needs: nextNeeds,
          mode: store,
          order: buildOrderFromMode(nextNeeds, store, byId, cards),
        };
      });
      notify(
        substitutes.length > 0
          ? `Applied store basket with ${substitutes.length} compatible swap${substitutes.length === 1 ? '' : 's'}`
          : 'Applied single-store basket'
      );
    },
    [byId, notify, updateState]
  );

  const handleUpdateNeedQty = useCallback(
    (needId: string, delta: number) => {
      updateState((prev) => {
        const nextNeeds = prev.needs.map((n) =>
          n.id === needId
            ? {...n, qty: Math.max(1, (n.qty || 1) + delta)}
            : n
        );
        const cards = prev.ownedCards ?? ALL_LOYALTY_CARDS;
        return {
          ...prev,
          needs: nextNeeds,
          order: buildOrderFromMode(nextNeeds, prev.mode, byId, cards),
        };
      });
    },
    [byId, updateState]
  );

  const handleSelectSavedList = useCallback(
    (listId: string) => {
      updateState((prev) => {
        const target = prev.savedLists.find((l) => l.id === listId);
        if (!target) return prev;
        return {
          ...prev,
          activeListId: target.id,
          budget: target.budget,
          mode: target.mode,
          needs: target.needs,
          order: target.order,
          checkedIds: target.checkedIds,
          customItems: target.customItems,
        };
      });
    },
    [updateState]
  );

  const handleCreateSavedList = useCallback(
    (name: string) => {
      const clean = name.trim();
      if (!clean) return;
      const newList: SavedList = {
        id: `list-${Date.now().toString(36)}`,
        name: clean,
        updatedAt: Date.now(),
        budget: appState.budget,
        mode: 'mix',
        needs: [],
        order: {},
        checkedIds: [],
        customItems: [],
      };
      updateState((prev) => ({
        ...prev,
        activeListId: newList.id,
        savedLists: [...prev.savedLists, newList],
        budget: newList.budget,
        mode: 'mix',
        needs: [],
        order: {},
        checkedIds: [],
        customItems: [],
      }));
      if (user && fbAuthUid) {
        void loadFirebaseModule()
          .then((fb) => {
            const uid = fb.auth.currentUser?.uid;
            if (uid) return fb.saveShoppingListToCloud(uid, newList);
          })
          .catch(() => {});
      }
      notify(`Created list "${clean}"`);
    },
    [appState.budget, fbAuthUid, notify, updateState, user]
  );

  const handleRenameSavedList = useCallback(
    (listId: string, name: string) => {
      const clean = name.trim();
      if (!clean) return;
      updateState((prev) => ({
        ...prev,
        savedLists: prev.savedLists.map((l) =>
          l.id === listId ? {...l, name: clean, updatedAt: Date.now()} : l
        ),
      }));
    },
    [updateState]
  );

  const handleDeleteSavedList = useCallback(
    (listId: string) => {
      updateState((prev) => {
        if (prev.savedLists.length <= 1) return prev;
        const remaining = prev.savedLists.filter((l) => l.id !== listId);
        const nextActive =
          prev.activeListId === listId ? remaining[0] : remaining.find((l) => l.id === prev.activeListId) || remaining[0];
        return {
          ...prev,
          savedLists: remaining,
          activeListId: nextActive.id,
          budget: nextActive.budget,
          mode: nextActive.mode,
          needs: nextActive.needs,
          order: nextActive.order,
          checkedIds: nextActive.checkedIds,
          customItems: nextActive.customItems,
        };
      });
      if (user && fbAuthUid) {
        void loadFirebaseModule()
          .then((fb) => {
            const uid = fb.auth.currentUser?.uid;
            if (uid) return fb.deleteShoppingListFromCloud(uid, listId);
          })
          .catch(() => {});
      }
      notify('Deleted saved list');
    },
    [fbAuthUid, notify, updateState, user]
  );

  const handleMoveCheckedToPantry = useCallback(() => {
    updateState((prev) => {
      const checkedSet = new Set(prev.checkedIds);
      const additions: PantryItem[] = [];
      const nextOrder = {...prev.order};

      for (const [id, qty] of Object.entries(prev.order)) {
        if (qty > 0 && checkedSet.has(id)) {
          const prod = byId.get(id);
          if (prod) {
            additions.push({
              id: `pantry-${Date.now()}-${id}`,
              name: prod.name,
              quantity: qty > 1 ? `${qty} packs` : '1 pack',
              storage:
                prod.category === 'dairy'
                  ? 'fridge'
                  : prod.category === 'meat'
                    ? 'freezer'
                    : 'pantry',
              category: prod.category,
              addedAt: Date.now(),
            });
          }
          delete nextOrder[id];
        }
      }

      const remainingCustom = prev.customItems.filter((c) => {
        if (c.checked) {
          additions.push({
            id: `pantry-${Date.now()}-${c.id}`,
            name: c.name,
            quantity: c.qty > 1 ? `${c.qty}` : 'On hand',
            storage: 'pantry',
            category: classifyProduct(c.name),
            addedAt: Date.now(),
          });
          return false;
        }
        return true;
      });

      const existingNames = new Set(
        prev.pantryItems.map((p) => p.name.toLowerCase())
      );
      const uniqueAdditions = additions.filter(
        (a) => !existingNames.has(a.name.toLowerCase())
      );

      return {
        ...prev,
        order: nextOrder,
        checkedIds: [],
        customItems: remainingCustom,
        pantryItems: [...uniqueAdditions, ...prev.pantryItems],
      };
    });
    notify('Moved checked items into your Pantry!');
  }, [byId, notify, updateState]);

  const pushViewHistory = useCallback((nextView: AppView) => {
    const url = new URL(window.location.href);
    url.searchParams.set('view', nextView);
    window.history.pushState(
      {view: nextView} satisfies AppHistoryState,
      '',
      url.pathname + url.search + url.hash
    );
  }, []);

  const handleOpenProduct = useCallback(
    (id: string) => {
      const prod = byId.get(id);
      if (prod?.category) {
        void loadCategoryChunk(prod.category);
      }
      const nextState: AppHistoryState = {
        view: viewRef.current,
        productId: id,
      };
      if (openProductIdRef.current) {
        window.history.replaceState(nextState, '', window.location.href);
      } else {
        window.history.pushState(nextState, '', window.location.href);
      }
      setOpenProductId(id);
    },
    [byId, loadCategoryChunk]
  );

  const handleCloseProduct = useCallback(() => {
    const st = (window.history.state as AppHistoryState | null) ?? null;
    if (st?.productId) {
      window.history.back();
      return;
    }
    setOpenProductId(null);
  }, []);

  const handleOpenFamilySync = useCallback(() => {
    const st = (window.history.state as AppHistoryState | null) ?? null;
    if (!st?.familySync) {
      window.history.pushState(
        {view: viewRef.current, familySync: true} satisfies AppHistoryState,
        '',
        window.location.href
      );
    }
    setFamilySyncOpen(true);
  }, []);

  const handleCloseFamilySync = useCallback(() => {
    const st = (window.history.state as AppHistoryState | null) ?? null;
    if (st?.familySync) {
      window.history.back();
      return;
    }
    setFamilySyncOpen(false);
  }, []);

  const handleOpenLegal = useCallback((tab: LegalTab) => {
    const st = (window.history.state as AppHistoryState | null) ?? null;
    const nextState: AppHistoryState = {
      view: viewRef.current,
      familySync: familySyncOpenRef.current,
      legalTab: tab,
    };
    if (st?.legalTab) {
      window.history.replaceState(nextState, '', window.location.href);
    } else {
      window.history.pushState(nextState, '', window.location.href);
    }
    setLegalTab(tab);
  }, []);

  const handleCloseLegal = useCallback(() => {
    const st = (window.history.state as AppHistoryState | null) ?? null;
    if (st?.legalTab) {
      window.history.back();
      return;
    }
    setLegalTab(null);
    const url = new URL(window.location.href);
    if (
      url.searchParams.has('legal') ||
      ['#about', '#terms', '#privacy', '#disclaimers'].includes(
        url.hash.toLowerCase()
      )
    ) {
      url.searchParams.delete('legal');
      url.hash = '';
      window.history.replaceState(
        {view: viewRef.current} satisfies AppHistoryState,
        '',
        url.pathname + url.search
      );
    }
  }, []);

  const handleNavigate = (nextView: AppView) => {
    if (notFoundRoute) {
      setNotFoundRoute(false);
      window.history.replaceState(
        {view: nextView} satisfies AppHistoryState,
        '',
        nextView === 'buddy' ? '/' : `/?view=${nextView}`
      );
    }
    if (nextView === 'buddy' && view === 'buddy') {
      setHomeResetNonce((n) => n + 1);
    }
    if (nextView !== view) {
      pushViewHistory(nextView);
    }
    setView(nextView);
    window.scrollTo({top: 0, behavior: 'smooth'});
  };

  const handleGoHome = () => {
    setProfileOpen(false);
    setFeedbackExpanded(false);
    setPriceCheckScannerOpen(false);
    if (openProductId) setOpenProductId(null);
    if (familySyncOpen) setFamilySyncOpen(false);
    if (legalTab !== null) setLegalTab(null);
    if (view !== 'buddy') {
      setHomeResetNonce((n) => n + 1);
    }
    handleNavigate('buddy');
  };

  const handleQuickItemShortcut = useCallback(
    (query: string) => {
      setQuickItemQuery(query);
      setQuickSearchNonce((n) => n + 1);
      if (view !== 'buddy') {
        pushViewHistory('buddy');
      }
      setView('buddy');
    },
    [pushViewHistory, view]
  );

  const handleCloseWelcome = useCallback(() => {
    markWelcomeSeen();
    setWelcomeOpen(false);
  }, []);

  const handleStartBuddyFromWelcome = useCallback(() => {
    markWelcomeSeen();
    setWelcomeOpen(false);
    if (viewRef.current !== 'buddy') {
      pushViewHistory('buddy');
    }
    setView('buddy');
    window.scrollTo({top: 0, behavior: 'smooth'});
  }, [pushViewHistory]);

  const openProduct = openProductId ? byId.get(openProductId) || null : null;

  useEffect(() => {
    const anyModalOpen =
      openProduct !== null ||
      familySyncOpen ||
      legalTab !== null ||
      welcomeOpen ||
      profileOpen ||
      feedbackExpanded ||
      priceCheckScannerOpen;
    if (!anyModalOpen) return;
    const html = document.documentElement;
    const body = document.body;
    const prevHtmlOverflow = html.style.overflow;
    const prevBodyOverflow = body.style.overflow;
    const prevHtmlOverscroll = html.style.overscrollBehavior;
    const prevBodyOverscroll = body.style.overscrollBehavior;
    html.style.overflow = 'hidden';
    body.style.overflow = 'hidden';
    html.style.overscrollBehavior = 'none';
    body.style.overscrollBehavior = 'none';
    return () => {
      html.style.overflow = prevHtmlOverflow;
      body.style.overflow = prevBodyOverflow;
      html.style.overscrollBehavior = prevHtmlOverscroll;
      body.style.overscrollBehavior = prevBodyOverscroll;
    };
  }, [
    openProduct,
    familySyncOpen,
    legalTab,
    welcomeOpen,
    profileOpen,
    feedbackExpanded,
    priceCheckScannerOpen,
  ]);

  const openProductInPantry = useMemo(() => {
    if (!openProduct) return false;
    return appState.pantryItems.some(
      (p) => p.name.toLowerCase() === openProduct.name.toLowerCase()
    );
  }, [openProduct, appState.pantryItems]);

  const openProductWatched = useMemo(() => {
    if (!openProduct) return false;
    return appState.watchedItems.some((w) =>
      w.query
        .toLowerCase()
        .split(/\s+/)
        .every((tok) => tok.length > 1 && openProduct.lowerName.includes(tok))
    );
  }, [openProduct, appState.watchedItems]);

  const language: LanguageCode = appState.language || 'en';

  const navItems: Array<{key: AppView; label: string; ariaLabel?: string}> = [
    {key: 'buddy', label: t(language, 'nav_buddy')},
    {key: 'pantry', label: t(language, 'nav_pantry')},
    {key: 'specials', label: t(language, 'nav_specials')},
    {key: 'order', label: `${t(language, 'nav_order')} (${orderCount})`},
  ];

  const handleInspectTillSlipProduct = useCallback(
    (selection: TillSlipSelection) => {
      if (selection.primaryProductId && byId.has(selection.primaryProductId)) {
        setSlipPreviewData(null);
        handleOpenProduct(selection.primaryProductId);
        return;
      }
      const fullName = selection.sizeLabel
        ? `${selection.productName} ${selection.sizeLabel}`
        : selection.productName;
      const shopsPayload = {} as RawCataloguePayload['shops'];
      for (const row of selection.stores) {
        shopsPayload[row.store] = {
          validFrom: '',
          validUntil: selection.validUntil || '',
          items: [
            {
              name: fullName,
              price: row.price,
              validUntil: selection.validUntil || undefined,
              image: selection.image,
              image_web: selection.imageWeb,
              image_url: selection.imageUrl,
              fallbackImage: selection.fallbackImage,
            },
          ],
        };
      }
      const payload: RawCataloguePayload = {
        v: 2,
        updated: selection.updatedDate || '',
        shops: shopsPayload,
      };
      const indexed = indexCatalogue(
        payload,
        selection.isExample ? 'seed' : 'cache',
        Date.now()
      );
      const firstStore = selection.stores[0]?.store;
      const primary =
        indexed.products.find((p) => p.store === firstStore) ||
        indexed.products[0];
      if (primary) {
        setSlipPreviewData({
          productId: primary.id,
          products: indexed.products,
        });
      }
    },
    [byId, handleOpenProduct]
  );

  if (isImageFinderRoute) {
    return (
      <Suspense fallback={<ViewSkeleton />}>
        <ImageFinderPage />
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

  const activeSlipPreviewProduct = slipPreviewData
    ? slipPreviewData.products.find((p) => p.id === slipPreviewData.productId) ||
      slipPreviewData.products[0] ||
      null
    : null;
  const activeSigninProduct = openProduct || activeSlipPreviewProduct;
  const activeSigninCatalogue = openProduct
    ? catalogue
    : slipPreviewData?.products || catalogue;

  if (view === 'signin') {
    return (
      <>
        <Suspense fallback={<ViewSkeleton />}>
          <SignInScreen
            catalogue={catalogueStatus === 'error' ? [] : catalogue}
            catalogueMeta={catalogueMeta}
            catalogueStatus={
              catalogueBootStartedRef.current ? catalogueStatus : 'ready'
            }
            watchedQueries={appState.watchedItems.map((w) => w.query)}
            activeNeedQueries={appState.needs.map((n) => n.need)}
            user={user}
            onSignIn={(u) => {
              setSlipPreviewData(null);
              storeUser(u);
              writeSignInDismissed(true);
              setUser((prev) =>
                prev?.sub === u.sub &&
                prev?.name === u.name &&
                prev?.email === u.email &&
                prev?.picture === u.picture
                  ? prev
                  : u
              );
              notify(`Signed in as ${u.name || u.email || 'your account'}`);
              handleNavigate('buddy');
            }}
            onContinueAsGuest={() => {
              setSlipPreviewData(null);
              writeSignInDismissed(true);
              handleNavigate('buddy');
            }}
            onInspectProduct={handleInspectTillSlipProduct}
            onRetryLoad={() => void loadCatalogueData(() => true)}
            onError={(msg) => notify(msg || 'Gmail sign-in failed')}
          />
        </Suspense>
        {activeSigninProduct && (
          <Suspense fallback={null}>
            <ProductSheet
              product={activeSigninProduct}
              catalogue={activeSigninCatalogue}
              shopMeta={
                openProduct ? catalogueMeta?.shops[activeSigninProduct.store] : undefined
              }
              allShopMetas={openProduct ? catalogueMeta?.shops : undefined}
              ownedCards={ownedCards}
              priceSnapshots={appState.priceSnapshots}
              isWatched={appState.watchedItems.some((w) =>
                w.query
                  .toLowerCase()
                  .split(/\s+/)
                  .every(
                    (tok) =>
                      tok.length > 1 &&
                      activeSigninProduct.lowerName.includes(tok)
                  )
              )}
              orderQty={appState.order[activeSigninProduct.id] || 0}
              inPantry={appState.pantryItems.some(
                (p) =>
                  p.name.toLowerCase() === activeSigninProduct.name.toLowerCase()
              )}
              onClose={() => {
                if (openProduct) {
                  handleCloseProduct();
                } else {
                  setSlipPreviewData(null);
                }
              }}
              onToggleOrder={handleToggleOrder}
              onToggleWatch={handleToggleWatchProduct}
              onAddToPantry={(prod) =>
                handleAddPantryItem(
                  prod.name,
                  'On hand',
                  prod.category === 'dairy'
                    ? 'fridge'
                    : prod.category === 'meat'
                      ? 'freezer'
                      : 'pantry'
                )
              }
              onSelectProduct={(id) => {
                if (openProduct) {
                  handleOpenProduct(id);
                } else {
                  setSlipPreviewData((prev) =>
                    prev ? {...prev, productId: id} : prev
                  );
                }
              }}
            />
          </Suspense>
        )}
        {toastMessage && (
          <div
            role="status"
            className="fixed bottom-6 right-4 sm:right-6 z-[70] rounded-xl bg-zinc-900 px-4 py-2.5 text-xs font-semibold text-white shadow-lg"
          >
            {toastMessage}
          </div>
        )}
      </>
    );
  }

  return (
    <div className="gb-app-shell min-h-screen flex flex-col text-zinc-900 dark:text-zinc-100">
      {mapsQuotaExceeded && (
        <div className="bg-amber-100 dark:bg-amber-950/80 border-b border-amber-300 dark:border-amber-800/60 text-amber-900 dark:text-amber-200 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold hover:text-amber-950 dark:hover:text-white"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}
      {/* Header: Brand Logo + Grocery Buddy ZA left; Desktop Nav center; Profile Pill right */}
      <header className="gb-header sticky top-0 z-30 shadow-[0_1px_8px_rgba(15,23,42,0.06)] dark:shadow-none backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 sm:gap-6 px-3 sm:px-6">
          {/* Zone 1: Brand Icon + Wordmark */}
          <button
            type="button"
            onClick={handleGoHome}
            aria-label="Grocery Buddy ZA home"
            className="flex items-center gap-2.5 rounded-[12px] px-2 py-1.5 -ml-2 min-h-[44px] font-display text-[17px] sm:text-[20px] font-bold tracking-tight text-zinc-900 dark:text-white hover:bg-zinc-100/80 dark:hover:bg-zinc-800/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-600/50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <img
              src="/favicon.svg"
              alt=""
              width={36}
              height={36}
              onError={(e) => swapToPlaceholderImage(e.currentTarget)}
              className="h-9 w-9 shrink-0 rounded-[10px] object-contain shadow-xs"
            />
            <span>Grocery Buddy ZA</span>
          </button>

          {/* Zone 2: Desktop Single-Line Navigation */}
          <nav
            aria-label="Primary navigation"
            className="hidden lg:flex items-center gap-1.5 xl:gap-2.5"
          >
            {navItems.map((item) => {
              const active = view === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  aria-label={item.ariaLabel}
                  aria-current={active ? 'page' : undefined}
                  onClick={() => handleNavigate(item.key)}
                  className={`relative min-h-[44px] rounded-[12px] px-3.5 lg:px-4 py-2 text-[15px] font-semibold whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-600/50 cursor-pointer ${
                    active
                      ? 'bg-orange-50 dark:bg-orange-950/50 text-orange-700 dark:text-orange-300'
                      : 'text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100/80 dark:hover:bg-zinc-800/70 hover:text-zinc-900 dark:hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Profile Pill */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => setProfileOpen(true)}
              aria-label={
                user
                  ? `Open profile for ${user.name || user.email || 'your account'}`
                  : 'Open profile, language and settings menu'
              }
              className="flex min-h-[44px] items-center gap-2 rounded-full bg-zinc-100/90 dark:bg-zinc-800/90 pl-1.5 pr-3.5 text-sm font-semibold text-zinc-800 dark:text-zinc-100 hover:bg-zinc-200/80 dark:hover:bg-zinc-700/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-600/50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {user?.picture && !avatarFailed ? (
                <img
                  src={user.picture}
                  alt=""
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarFailed(true)}
                  className="h-8 w-8 rounded-full object-cover shrink-0"
                />
              ) : user ? (
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-orange-600 text-xs font-bold text-white">
                  {getUserInitial(user)}
                </span>
              ) : (
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-orange-700 dark:text-orange-300">
                  <CircleUserRound className="h-6 w-6" strokeWidth={1.9} aria-hidden="true" />
                </span>
              )}
              <span className="truncate max-w-[96px] sm:max-w-[140px]">
                {user
                  ? (user.name || user.email || 'Profile').split(/\s+/)[0]
                  : 'Profile'}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* MAIN CONTENT */}
      <main className="mx-auto w-full min-w-0 max-w-7xl flex-1 overflow-x-clip px-3 py-3 sm:px-6 sm:py-6 pb-24 lg:pb-10">
        {backendWaking && (
          <div
            role="status"
            aria-live="polite"
            className="mb-3 rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/90 dark:bg-amber-950/35 px-3.5 py-2 text-xs font-medium text-amber-900 dark:text-amber-200 text-center"
          >
            Waking up server&hellip; this can take a few seconds on free hosting. Your lists &amp; specials continue working offline.
          </div>
        )}
        <ErrorBoundary resetKey={notFoundRoute ? '404' : view} compact>
        <Suspense fallback={<ViewSkeleton />}>
        {notFoundRoute ? (
          <section
            aria-labelledby="not-found-heading"
            data-testid="not-found-view"
            className="mx-auto my-8 max-w-lg rounded-3xl bg-white dark:bg-zinc-900 p-7 sm:p-9 text-center shadow-[0_2px_12px_rgba(15,23,42,0.06)] dark:shadow-none border border-zinc-200/70 dark:border-zinc-800/80 space-y-4"
          >
            <span className="inline-flex items-center rounded-full bg-[#9E0B38] px-3 py-1 text-xs font-bold uppercase tracking-wider text-white">
              404 · Page Not Found
            </span>
            <h1
              id="not-found-heading"
              className="font-display text-2xl font-bold text-zinc-900 dark:text-zinc-100"
            >
              We couldn&rsquo;t find that aisle
            </h1>
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              The page or link you followed doesn&rsquo;t exist. Jump back to compare your grocery basket or browse current SA store specials.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={handleGoHome}
                className="min-h-[48px] rounded-xl bg-[#9E0B38] px-5 text-sm font-semibold text-white hover:bg-[#87092F] transition-colors"
              >
                Go to Compare
              </button>
              <button
                type="button"
                onClick={() => handleNavigate('specials')}
                className="min-h-[48px] rounded-xl bg-zinc-100 dark:bg-zinc-800 px-5 text-sm font-semibold text-zinc-800 dark:text-zinc-100 hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-colors"
              >
                Browse Specials
              </button>
              <button
                type="button"
                onClick={() => {
                  setFeedbackPrefill({
                    key: Date.now(),
                    category: 'bug',
                    page: 'buddy',
                    summary: 'Broken link / 404 page',
                    details: `Visited URL: ${typeof window !== 'undefined' ? window.location.pathname : ''}`,
                  });
                  setFeedbackExpanded(true);
                }}
                className="min-h-[48px] rounded-xl px-4 text-xs font-semibold text-zinc-600 dark:text-zinc-400 underline underline-offset-2 hover:text-zinc-900 dark:hover:text-zinc-100"
              >
                Report broken link
              </button>
            </div>
          </section>
        ) : (
        <>
        {view === 'buddy' && (
          <BuddyView
            homeResetNonce={homeResetNonce}
            language={language}
            budget={appState.budget}
            onBudgetChange={(next) =>
              updateState((prev) => ({...prev, budget: next}))
            }
            spent={spent}
            needs={appState.needs}
            mode={appState.mode}
            order={appState.order}
            customItems={appState.customItems}
            ownedCards={ownedCards}
            onToggleCard={handleToggleCard}
            costPerExtraStore={costPerExtraStore}
            onCostPerExtraStoreChange={(next) =>
              updateState((prev) => ({...prev, costPerExtraStore: next}))
            }
            savedLists={appState.savedLists}
            activeListId={appState.activeListId}
            onSelectSavedList={handleSelectSavedList}
            onCreateSavedList={handleCreateSavedList}
            onRenameSavedList={handleRenameSavedList}
            onDeleteSavedList={handleDeleteSavedList}
            onApplySubstitute={handleApplySubstitute}
            onApplyStoreWithSubstitutes={handleApplyStoreWithSubstitutes}
            onUpdateNeedQty={handleUpdateNeedQty}
            onOpenBarcodeScanner={() => setPriceCheckScannerOpen(true)}
            mapsApiKey={mapsApiKey}
            mapsQuotaExceeded={mapsQuotaExceeded}
            onSelectMode={(mode: ShopMode) =>
              updateState((prev) => ({
                ...prev,
                mode,
                order: buildOrderFromMode(
                  prev.needs,
                  mode,
                  byId,
                  prev.ownedCards ?? ALL_LOYALTY_CARDS
                ),
              }))
            }
            comparison={comparison}
            byId={byId}
            catalogue={catalogue}
            orderCount={orderCount}
            catalogueMeta={catalogueMeta}
            watchedItems={appState.watchedItems}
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
              notify(`Added "${query}" to price watchlist`);
            }}
            onRemoveWatchId={(id) =>
              updateState((prev) => ({
                ...prev,
                watchedItems: prev.watchedItems.filter((w) => w.id !== id),
              }))
            }
            onOpenFamilySync={handleOpenFamilySync}
            onSearchList={handleSearchList}
            onQuickAddProduct={handleQuickAddProduct}
            onSyncOrderFromNeeds={handleSyncOrderFromNeeds}
            onSmartFill={() => {
              const res = smartFillUnderBudget(
                appState.needs,
                appState.budget,
                byId,
                ownedCards,
                catalogue,
                costPerExtraStore
              );
              updateState((prev) => ({
                ...prev,
                mode: 'mix',
                order: res.order,
              }));
              const changes: string[] = [];
              if (res.downsizedCount) changes.push(`${res.downsizedCount} trimmed`);
              if (res.swappedCount) changes.push(`${res.swappedCount} swapped`);
              if (res.droppedCount) changes.push(`${res.droppedCount} dropped`);
              notify(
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
            onNavigate={handleNavigate}
            onOpenProduct={handleOpenProduct}
            onNotify={notify}
            singleQuery={quickItemQuery}
            onSingleQueryChange={setQuickItemQuery}
            quickSearchNonce={quickSearchNonce}
            catalogueStatus={catalogueStatus}
            catalogueWarning={catalogueWarning}
            onRetryLoad={() => void loadCatalogueData(() => true)}
            onOpenHowItWorks={() => setWelcomeOpen(true)}
          />
        )}

        {view === 'pantry' && (
          <PantryMealBuddyView
            language={language}
            pantryItems={appState.pantryItems}
            mealPlan={appState.lastMealPlan}
            catalogue={catalogue}
            onAddPantryItem={handleAddPantryItem}
            onRemovePantryItem={(id) =>
              updateState((prev) => ({
                ...prev,
                pantryItems: prev.pantryItems.filter((i) => i.id !== id),
              }))
            }
            onClearPantry={() =>
              updateState((prev) => ({...prev, pantryItems: []}))
            }
            onResetStarterPantry={() =>
              updateState((prev) => ({
                ...prev,
                pantryItems: STARTER_PANTRY_ITEMS,
              }))
            }
            onSaveMealPlan={(plan: MealPlanResult) =>
              updateState((prev) => ({...prev, lastMealPlan: plan}))
            }
            onAddMissingToShoppingList={handleAddMissingToShoppingList}
            onAddScannedToOrder={handleQuickAddProduct}
            onNavigate={handleNavigate}
            onNotify={notify}
          />
        )}

        {view === 'specials' && (
          <SpecialsView
            language={language}
            catalogue={catalogue}
            catalogueMeta={catalogueMeta}
            catalogueStatus={catalogueStatus}
            catalogueWarning={catalogueWarning}
            onRetryLoad={() => void loadCatalogueData(() => true)}
            order={appState.order}
            ownedCards={ownedCards}
            watchedItems={appState.watchedItems}
            showUnitPrices={showUnitPrices}
            onToggleUnitPrices={toggleUnitPrices}
            onSelectCategoryChunk={(cat) => void loadCategoryChunk(cat)}
            onToggleOrder={handleToggleOrder}
            onToggleWatch={handleToggleWatchProduct}
            onOpenProduct={handleOpenProduct}
            onQuickItemShortcut={handleQuickItemShortcut}
            onOpenBarcodeScanner={() => setPriceCheckScannerOpen(true)}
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
            catalogueUpdated={catalogueMeta?.updated}
            spendingHistory={appState.spendingHistory}
            showUnitPrices={showUnitPrices}
            onToggleUnitPrices={toggleUnitPrices}
            onRecordSpend={(entry: Omit<SpendLogEntry, 'id'>) => {
              updateState((prev) => ({
                ...prev,
                spendingHistory: [
                  {id: `sp-${Date.now().toString(36)}`, ...entry},
                  ...prev.spendingHistory,
                ].slice(0, 50),
              }));
              notify(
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
            onMoveCheckedToPantry={handleMoveCheckedToPantry}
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
              updateState((prev) => ({
                ...prev,
                order: {},
                checkedIds: [],
                customItems: [],
              }))
            }
            onRestoreOrderItem={(id, qty, checked) =>
              updateState((prev) => ({
                ...prev,
                order: {
                  ...prev.order,
                  [id]: Math.max(1, qty),
                },
                checkedIds:
                  checked && !prev.checkedIds.includes(id)
                    ? [...prev.checkedIds, id]
                    : prev.checkedIds,
              }))
            }
            onRestoreCustomItem={(item) =>
              updateState((prev) => ({
                ...prev,
                customItems: prev.customItems.some((c) => c.id === item.id)
                  ? prev.customItems
                  : [...prev.customItems, item],
              }))
            }
            onOpenProduct={handleOpenProduct}
            onNavigate={handleNavigate}
            onNotify={notify}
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
            onBrowseSpecials={() => handleNavigate('specials')}
            onRequestSignIn={() => handleNavigate('signin')}
          />
        )}
        </>
        )}
        </Suspense>
        </ErrorBoundary>

      </main>

      {/* CONNECT WITH US FOOTER */}
      <footer className="mt-8 border-t border-zinc-200/80 dark:border-[#272C37] bg-white dark:bg-[#161A22] pt-7 pb-28 lg:pb-10 transition-colors">
        <div className="mx-auto max-w-3xl px-4 sm:px-6 space-y-5">
          {/* Connect with Us */}
          <section aria-labelledby="footer-connect-heading">
            <h2
              id="footer-connect-heading"
              className="font-display text-lg font-bold tracking-tight text-zinc-900 dark:text-[#F3F4F7]"
            >
              Connect with Us
            </h2>

            <nav
              aria-label="Social media channels"
              className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-2 rounded-2xl border border-zinc-200/80 dark:border-[#272C37] bg-zinc-50/80 dark:bg-[#0D1017] p-2 sm:p-2.5"
            >
              <a
                href="https://www.facebook.com/share/1NZUmTZ9mL/"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Grocery Buddy ZA on Facebook"
                className="flex min-h-[68px] flex-col items-center justify-center gap-1.5 rounded-xl px-2 py-2.5 text-xs sm:text-sm font-medium text-zinc-800 dark:text-[#F3F4F7] hover:bg-white dark:hover:bg-[#161A22] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-600/50 transition-colors"
              >
                <svg
                  className="h-6 w-6 shrink-0 text-[#1877F2]"
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  aria-hidden="true"
                >
                  <path d="M22 12c0-5.523-4.477-10-10-10S2 6.477 2 12c0 4.991 3.657 9.128 8.438 9.878v-6.987h-2.54V12h2.54V9.797c-2.506 1.492-3.89 3.89-3.777-3.89 1.094 0 2.238.195 2.238.195v2.46h-1.26c-1.243 0-1.63.771-1.63 1.562V12h2.773l-.443 2.89h-2.33v6.988C18.343 21.128 22 16.991 22 12z" />
                </svg>
                <span>Facebook</span>
              </a>

              <a
                href="https://www.instagram.com/grocerybuddyza/"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Grocery Buddy ZA on Instagram"
                className="flex min-h-[68px] flex-col items-center justify-center gap-1.5 rounded-xl px-2 py-2.5 text-xs sm:text-sm font-medium text-zinc-800 dark:text-[#F3F4F7] hover:bg-white dark:hover:bg-[#161A22] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-600/50 transition-colors"
              >
                <svg
                  className="h-6 w-6 shrink-0 text-[#E4405F]"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
                  <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
                  <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
                </svg>
                <span>Instagram</span>
              </a>

              <a
                href="https://www.tiktok.com/@grocerybuddyza"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Grocery Buddy ZA on TikTok"
                className="flex min-h-[68px] flex-col items-center justify-center gap-1.5 rounded-xl px-2 py-2.5 text-xs sm:text-sm font-medium text-zinc-800 dark:text-[#F3F4F7] hover:bg-white dark:hover:bg-[#161A22] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-600/50 transition-colors"
              >
                <svg
                  className="h-6 w-6 shrink-0 text-zinc-900 dark:text-[#F3F4F7]"
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  aria-hidden="true"
                >
                  <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64 2.93 2.93 0 0 1 .88.13V9.4a6.84 6.84 0 0 0-1-.05A6.33 6.33 0 0 0 5 20.1a6.34 6.34 0 0 0 10.86-4.43v-7a8.16 8.16 0 0 0 4.77 1.52v-3.4a4.85 4.85 0 0 1-1-.1z" />
                </svg>
                <span>TikTok</span>
              </a>

              <a
                href="https://whatsapp.com/channel/0029Vb8vU1DCMY0NL8eqyw0Y"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Grocery Buddy ZA WhatsApp Channel"
                className="flex min-h-[68px] flex-col items-center justify-center gap-1.5 rounded-xl px-2 py-2.5 text-xs sm:text-sm font-medium text-zinc-800 dark:text-[#F3F4F7] hover:bg-white dark:hover:bg-[#161A22] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-600/50 transition-colors"
              >
                <svg
                  className="h-6 w-6 shrink-0 text-[#25D366]"
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  aria-hidden="true"
                >
                  <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91C21.95 6.45 17.5 2 12.04 2zm5.79 14.01c-.24.68-1.41 1.3-1.95 1.38-.5.07-1.13.1-1.82-.11-.42-.13-.96-.31-1.65-.61-2.9-1.25-4.79-4.18-4.94-4.37-.15-.19-1.18-1.57-1.18-2.99 0-1.42.74-2.12 1.01-2.41.27-.29.58-.36.77-.36.19 0 .39 0 .56.01.18.01.42-.07.66.5.24.58.82 2 .89 2.15.07.15.12.32.02.51-.1.19-.15.32-.29.49-.15.17-.31.38-.44.51-.15.15-.3.31-.13.61.17.29.76 1.25 1.63 2.02 1.12 1 2.06 1.31 2.35 1.46.29.15.46.12.63-.07.17-.19.73-.85.92-1.14.19-.29.39-.24.66-.15.27.1 1.71.81 2 .95.29.15.49.22.56.34.07.12.07.7-.17 1.38z" />
                </svg>
                <span>WhatsApp</span>
              </a>
            </nav>
          </section>

          <div className="pt-2 border-t border-zinc-200/80 dark:border-[#272C37] flex flex-col items-center gap-2 text-center">
            <nav
              aria-label="Legal and support"
              className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs"
            >
              <button
                type="button"
                onClick={() => handleOpenLegal('privacy')}
                className="inline-flex min-h-[44px] items-center px-1.5 font-semibold text-zinc-600 dark:text-[#A9AFBB] hover:text-[#9E0B38] dark:hover:text-[#FF9DB5] underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-600/50 rounded-lg"
              >
                Privacy Policy (POPIA)
              </button>
              <button
                type="button"
                onClick={() => handleOpenLegal('terms')}
                className="inline-flex min-h-[44px] items-center px-1.5 font-semibold text-zinc-600 dark:text-[#A9AFBB] hover:text-[#9E0B38] dark:hover:text-[#FF9DB5] underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-600/50 rounded-lg"
              >
                Terms of Service
              </button>
              <button
                type="button"
                onClick={() => handleOpenLegal('disclaimers')}
                className="inline-flex min-h-[44px] items-center px-1.5 font-semibold text-zinc-600 dark:text-[#A9AFBB] hover:text-[#9E0B38] dark:hover:text-[#FF9DB5] underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-600/50 rounded-lg"
              >
                Price Disclaimers
              </button>
              <button
                type="button"
                onClick={() => {
                  setFeedbackPrefill(null);
                  setFeedbackExpanded(true);
                }}
                className="inline-flex min-h-[44px] items-center px-1.5 font-semibold text-[#9E0B38] dark:text-[#FF9DB5] hover:underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-600/50 rounded-lg"
              >
                Send Feedback
              </button>
            </nav>

            <p className="text-xs text-zinc-500 dark:text-[#A9AFBB] tabular-nums">
              Grocery Buddy ZA · {catalogue.length.toLocaleString('en-ZA')}{' '}
              items · Prices vary by store &amp; province
              {catalogueMeta?.updated ? ` · Updated ${catalogueMeta.updated}` : ''} ·{' '}
              {user
                ? `${t(language, 'signed_in_as')} ${user.name || user.email}`
                : t(language, 'guest_mode')}
            </p>
            <p className="max-w-xl text-[11px] leading-relaxed text-zinc-400 dark:text-[#A9AFBB]">
              Independent South African grocery comparison tool. Store names and marks remain property of their respective retailers.
            </p>
          </div>
        </div>
      </footer>

      {/* MOBILE BOTTOM NAV (5-TAB WITH CENTRE CRIMSON SCAN BUTTON) */}
      <nav
        aria-label="Mobile navigation"
        data-testid="mobile-nav-bar"
        className="fixed bottom-0 inset-x-0 z-30 flex lg:hidden items-end justify-around gap-1 border-t border-zinc-200/85 dark:border-[#272C37] bg-white/95 dark:bg-[#0D1017]/95 px-2 pt-1.5 backdrop-blur-md pb-safe"
      >
        {[
          {key: 'buddy' as const, label: t(language, 'nav_buddy_short'), icon: ListChecks},
          {key: 'pantry' as const, label: t(language, 'nav_pantry_short'), icon: ChefHat},
        ].map((item) => {
          const Icon = item.icon;
          const active = view === item.key;
          return (
            <button
              key={item.key}
              type="button"
              aria-current={active ? 'page' : undefined}
              onClick={() => handleNavigate(item.key)}
              aria-label={item.label}
              className={`flex min-h-[52px] min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-xl px-1 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9E0B38]/50 ${
                active
                  ? 'text-[#9E0B38] dark:text-[#FF9DB5]'
                  : 'text-zinc-600 dark:text-[#A9AFBB] hover:bg-zinc-100/80 dark:hover:bg-[#161A22]'
              }`}
            >
              <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span className="max-w-full truncate">{item.label}</span>
            </button>
          );
        })}

        {/* Centre round crimson Scan button */}
        <div className="flex flex-1 flex-col items-center justify-center pb-0.5">
          <button
            type="button"
            data-testid="mobile-nav-center-scan"
            onClick={() => setPriceCheckScannerOpen(true)}
            aria-label="Scan barcode"
            className="-mt-4 flex h-13 w-13 items-center justify-center rounded-full bg-[#9E0B38] text-white shadow-md hover:bg-[#87092F] active:scale-[0.97] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9E0B38]/50"
          >
            <ScanBarcode className="h-6 w-6 shrink-0" aria-hidden="true" />
          </button>
          <span className="mt-0.5 text-[10px] font-semibold text-[#9E0B38] dark:text-[#FF9DB5]">
            Scan
          </span>
        </div>

        {[
          {key: 'specials' as const, label: t(language, 'nav_specials_short'), icon: Tag},
          {key: 'order' as const, label: t(language, 'nav_order_short'), icon: ShoppingCart},
        ].map((item) => {
          const Icon = item.icon;
          const active = view === item.key;
          const badgeCount = item.key === 'order' ? orderCount : 0;
          return (
            <button
              key={item.key}
              type="button"
              aria-current={active ? 'page' : undefined}
              onClick={() => handleNavigate(item.key)}
              aria-label={
                badgeCount > 0 ? `${item.label} (${badgeCount})` : item.label
              }
              className={`flex min-h-[52px] min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-xl px-1 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9E0B38]/50 ${
                active
                  ? 'text-[#9E0B38] dark:text-[#FF9DB5]'
                  : 'text-zinc-600 dark:text-[#A9AFBB] hover:bg-zinc-100/80 dark:hover:bg-[#161A22]'
              }`}
            >
              <span className="relative inline-flex items-center justify-center">
                <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                {badgeCount > 0 && (
                  <span
                    aria-hidden="true"
                    className="absolute -top-1.5 -right-2.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#9E0B38] px-1 font-mono text-[10px] font-bold leading-none text-white tabular-nums shadow-xs"
                  >
                    {badgeCount > 99 ? '99+' : badgeCount}
                  </span>
                )}
              </span>
              <span className="max-w-full truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* PRODUCT DETAILS MODAL */}
      {openProduct && (
        <Suspense fallback={null}>
          <ProductSheet
            product={openProduct}
            catalogue={catalogue}
            shopMeta={catalogueMeta?.shops[openProduct.store]}
            allShopMetas={catalogueMeta?.shops}
            ownedCards={ownedCards}
            priceSnapshots={appState.priceSnapshots}
            isWatched={openProductWatched}
            orderQty={appState.order[openProduct.id] || 0}
            inPantry={openProductInPantry}
            onClose={handleCloseProduct}
            onToggleOrder={handleToggleOrder}
            onToggleWatch={handleToggleWatchProduct}
            onAddToPantry={(prod) =>
              handleAddPantryItem(
                prod.name,
                'On hand',
                prod.category === 'dairy'
                  ? 'fridge'
                  : prod.category === 'meat'
                    ? 'freezer'
                    : 'pantry'
              )
            }
            onSelectProduct={handleOpenProduct}
            onReportIssue={(prod) => {
              const st = (window.history.state as AppHistoryState | null) ?? null;
              if (st?.productId) {
                window.history.replaceState(
                  {view: viewRef.current} satisfies AppHistoryState,
                  '',
                  window.location.href
                );
              }
              setOpenProductId(null);
              const shopLabel = getShopInfo(prod.store).label;
              const priceLabel = formatZar(getSingleUnitPrice(prod, ownedCards));
              const effectiveValid =
                prod.validUntil ||
                catalogueMeta?.shops[prod.store]?.validUntil ||
                '';
              setFeedbackPrefill({
                key: Date.now(),
                category: 'tile_issue',
                page: view,
                summary: `${shopLabel}: ${prod.name} (${priceLabel})`,
                details: [
                  `Store: ${shopLabel}`,
                  `Product: ${prod.name}`,
                  `Displayed price: ${priceLabel}`,
                  effectiveValid ? `Listed valid until: ${effectiveValid}` : null,
                  'What needs fixing? (wrong price / wrong photo / expired special)',
                ]
                  .filter(Boolean)
                  .join('\n'),
              });
              setFeedbackExpanded(true);
            }}
          />
        </Suspense>
      )}

      {/* SHARED FAMILY LIST & CROSS-PHONE SYNC MODAL */}
      {familySyncOpen && (
        <Suspense fallback={null}>
          <FamilySyncModal
            open={familySyncOpen}
            onClose={handleCloseFamilySync}
            appState={appState}
            user={user}
            onApplyFamilyList={(rec) =>
              updateState((prev) => ({
                ...prev,
                familyCode: rec.code,
                budget: rec.budget,
                mode: rec.mode,
                needs: rec.needs,
                order: rec.order,
                customItems: rec.customItems,
              }))
            }
            onImportFullState={(partial) =>
              updateState((prev) => normalizeAppState({...prev, ...partial}))
            }
            onOpenLegal={handleOpenLegal}
            onNotify={notify}
          />
        </Suspense>
      )}

      {/* TERMS OF SERVICE, PRIVACY POLICY & DISCLAIMERS MODAL */}
      {legalTab !== null && (
        <Suspense fallback={null}>
          <LegalModal
            open={legalTab !== null}
            activeTab={legalTab || 'about'}
            onTabChange={(next) => handleOpenLegal(next)}
            onClose={handleCloseLegal}
            onOpenFeedback={() => {
              setFeedbackPrefill(null);
              setFeedbackExpanded(true);
            }}
            catalogueCount={catalogue.length}
            lastUpdated={catalogueMeta?.updated}
            shopsMeta={catalogueMeta?.shops}
            user={user}
            onDeleteAccount={async () => {
              const fb = await loadFirebaseModule();
              const uid = fb.auth.currentUser?.uid || user?.sub;
              if (!uid) throw new Error('Please sign in first.');
              await fb.deleteUserAccountAndData(uid);
              storeUser(null);
              setUser(null);
              updateState((prev) => ({...prev, familyCode: null}));
              handleCloseLegal();
              notify('Account and cloud data permanently deleted');
            }}
          />
        </Suspense>
      )}

      {/* PROFILE, ACCOUNT, LANGUAGE, THEME & REPORT BUG MENU */}
      {profileOpen && (
        <Suspense fallback={null}>
          <ProfileModal
            open={profileOpen}
            onClose={() => setProfileOpen(false)}
            user={user}
            onSignIn={(u) => {
              storeUser(u);
              writeSignInDismissed(true);
              setUser((prev) =>
                prev?.sub === u.sub &&
                prev?.name === u.name &&
                prev?.email === u.email &&
                prev?.picture === u.picture
                  ? prev
                  : u
              );
              notify(`Signed in as ${u.name || u.email || 'your account'}`);
            }}
            onSignOut={() => setSignOutConfirmOpen(true)}
            onRequestSignOut={() => setSignOutConfirmOpen(true)}
            onAuthError={(msg) => notify(msg || 'Sign-in failed')}
            language={language}
            onLanguageChange={(nextLang) =>
              updateState((prev) => ({...prev, language: nextLang}))
            }
            theme={appState.theme}
            onThemeChange={(nextTheme) =>
              updateState((prev) => ({...prev, theme: nextTheme}))
            }
            largeText={largeText}
            onToggleLargeText={() => setLargeText((v) => !v)}
            dataSaverImages={dataSaverImages}
            onToggleDataSaverImages={() => setDataSaverImages(!dataSaverImages)}
            onOpenReportBug={() => {
              setFeedbackPrefill(null);
              setFeedbackExpanded(true);
            }}
            onOpenFamilySync={handleOpenFamilySync}
            onOpenWelcome={() => setWelcomeOpen(true)}
            onOpenLegal={handleOpenLegal}
            onOpenSignInScreen={() => handleNavigate('signin')}
            onInstalled={() => notify('Grocery Buddy ZA installed!')}
          />
        </Suspense>
      )}

      {/* SIGN OUT CONFIRMATION DIALOG */}
      {signOutConfirmOpen && (
        <Suspense fallback={null}>
          <SignOutConfirmModal
            open={signOutConfirmOpen}
            user={user}
            onCancel={() => setSignOutConfirmOpen(false)}
            onConfirm={async (removeFromDevice) => {
              const prevSub = user?.sub ?? null;
              hydratedUserKeyRef.current = undefined;
              setHydrated(false);
              try {
                const fb = await loadFirebaseModule();
                await fb.signOutFirebase();
              } catch {
                // Ensure local sign-out completes even if offline
              }
              storeUser(null);
              writeSignInDismissed(false);
              if (removeFromDevice) {
                await clearDeviceAccountData(prevSub);
                setStorageUser(null);
                setAppState(DEFAULT_APP_STATE);
              }
              setUser(null);
              setSignOutConfirmOpen(false);
              setProfileOpen(false);
              handleNavigate('signin');
              notify(
                removeFromDevice
                  ? 'Signed out and removed offline data from this device'
                  : 'Signed out — offline copy kept on this device'
              );
            }}
          />
        </Suspense>
      )}

      {/* REPORT BUG & FEEDBACK MODAL */}
      {feedbackExpanded && (
        <Suspense fallback={null}>
          <FeedbackSection
            asModal
            currentView={view}
            language={language}
            userEmail={user?.email}
            isExpanded={feedbackExpanded}
            prefill={feedbackPrefill}
            onToggleExpand={(open) => {
              if (!open) setFeedbackPrefill(null);
              setFeedbackExpanded(open);
            }}
            onCloseModal={() => {
              setFeedbackPrefill(null);
              setFeedbackExpanded(false);
            }}
            onOpenLegal={(tab) => {
              setFeedbackPrefill(null);
              setFeedbackExpanded(false);
              handleOpenLegal(tab);
            }}
            onNotify={notify}
          />
        </Suspense>
      )}

      {/* GLOBAL BARCODE PRICE CHECK MODAL */}
      {priceCheckScannerOpen && (
        <Suspense fallback={null}>
          <BarcodeScannerModal
            open={priceCheckScannerOpen}
            onClose={() => setPriceCheckScannerOpen(false)}
            catalogue={catalogue}
            mode="price-check"
            ownedCards={ownedCards}
            onAddScannedToOrder={handleQuickAddProduct}
            onCompareInBuddy={(q) => {
              setPriceCheckScannerOpen(false);
              handleQuickItemShortcut(q);
            }}
            onOpenProduct={(id) => {
              setPriceCheckScannerOpen(false);
              handleOpenProduct(id);
            }}
          />
        </Suspense>
      )}

      {/* FIRST-VISIT WELCOME & GUIDE POP-UP */}
      {welcomeOpen && (
        <Suspense fallback={null}>
          <WelcomeModal
            open={welcomeOpen}
            onClose={handleCloseWelcome}
            onStartBuddy={handleStartBuddyFromWelcome}
          />
        </Suspense>
      )}

      {/* OFFLINE STATUS BANNER */}
      <OfflineBanner />

      {/* TOAST */}
      {toastMessage && (
        <div
          role="status"
          className="fixed bottom-20 lg:bottom-6 right-4 sm:right-6 z-[70] rounded-xl bg-zinc-900 dark:bg-zinc-100 px-4 py-2.5 text-xs font-semibold text-white dark:text-zinc-900 shadow-lg"
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
}
