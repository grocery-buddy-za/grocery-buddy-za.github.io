import {
  ChefHat,
  Grid,
  ListChecks,
  Moon,
  ShoppingCart,
  Sun,
  Tag,
} from 'lucide-react';
import {useCallback, useEffect, useMemo, useState} from 'react';
import {BuddyView} from './components/BuddyView';
import {FeedbackSection} from './components/FeedbackSection';
import {GoogleSignIn} from './components/GoogleSignIn';
import {OfflineBanner} from './components/OfflineBanner';
import {OrderView} from './components/OrderView';
import {PantryMealBuddyView} from './components/PantryMealBuddyView';
import {ProductSheet} from './components/ProductSheet';
import {PWAInstallButton} from './components/PWAInstallButton';
import {SpecialsView} from './components/SpecialsView';
import {SplashScreen} from './components/SplashScreen';
import {TileGalleryView} from './components/TileGalleryView';
import {type GoogleUser, readStoredUser, storeUser} from './lib/google';
import {
  buildOrderFromMode,
  classifyProduct,
  compareShopsForNeeds,
  indexCatalogue,
  matchShoppingList,
  smartFillUnderBudget,
} from './lib/matcher';
import {
  DEFAULT_APP_STATE,
  type PersistedAppState,
  readAppState,
  readCachedCatalogue,
  SEED_CATALOGUE,
  setStorageUser,
  STARTER_PANTRY_ITEMS,
  writeAppState,
  writeCachedCatalogue,
} from './lib/offlineDb';
import type {
  AppView,
  CatalogueMeta,
  IndexedProduct,
  MealPlanResult,
  PantryItem,
  PantryStorage,
  RawCataloguePayload,
  ShopMode,
} from './types/grocery';

export default function App() {
  const [view, setView] = useState<AppView>(() => {
    const param = new URLSearchParams(window.location.search).get('view');
    if (
      param === 'specials' ||
      param === 'order' ||
      param === 'pantry' ||
      param === 'tiles'
    ) {
      return param;
    }
    return 'buddy';
  });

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
  const [appState, setAppState] = useState<PersistedAppState>(DEFAULT_APP_STATE);
  const [hydrated, setHydrated] = useState(false);
  const [user, setUser] = useState<GoogleUser | null>(() => readStoredUser());
  const userKey = user?.sub ?? null;
  const [openProductId, setOpenProductId] = useState<string | null>(null);
  const [feedbackExpanded, setFeedbackExpanded] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [splashVisible, setSplashVisible] = useState(true);
  const [splashFading, setSplashFading] = useState(false);

  useEffect(() => {
    if (!splashVisible) return;
    const minTimer = setTimeout(() => {
      setSplashFading(true);
    }, 1500);
    return () => clearTimeout(minTimer);
  }, [splashVisible]);

  useEffect(() => {
    if (!splashFading) return;
    const hideTimer = setTimeout(() => {
      setSplashVisible(false);
    }, 320);
    return () => clearTimeout(hideTimer);
  }, [splashFading]);

  const notify = useCallback((msg: string) => {
    setToastMessage(msg);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const t = setTimeout(() => setToastMessage(null), 2800);
    return () => clearTimeout(t);
  }, [toastMessage]);

  const byId = useMemo(() => {
    const map = new Map<string, IndexedProduct>();
    for (const item of catalogue) {
      map.set(item.id, item);
    }
    return map;
  }, [catalogue]);

  useEffect(() => {
    const root = document.documentElement;
    if (appState.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [appState.theme]);

  // Load this account's saved lists, pantry & meal plan (anonymous when signed out)
  useEffect(() => {
    let active = true;
    setStorageUser(userKey);
    setHydrated(false);
    (async () => {
      const savedState = await readAppState();
      if (!active) return;
      setAppState(savedState);
      setHydrated(true);
    })();
    return () => {
      active = false;
    };
  }, [userKey]);

  // Load cached catalogue then refresh from local /catalogue.json
  useEffect(() => {
    let active = true;
    (async () => {
      const cachedCat = await readCachedCatalogue();
      if (!active) return;
      if (cachedCat?.payload) {
        const indexed = indexCatalogue(
          cachedCat.payload,
          'cache',
          cachedCat.cachedAt
        );
        setCatalogue(indexed.products);
        setCatalogueMeta(indexed.meta);
      }

      try {
        const res = await fetch('/catalogue.json');
        if (!res.ok) return;
        const payload = (await res.json()) as RawCataloguePayload;
        if (
          active &&
          payload?.shops &&
          Object.values(payload.shops).some(
            (s) => Array.isArray(s.items) && s.items.length > 0
          )
        ) {
          const indexed = indexCatalogue(payload, 'network', Date.now());
          setCatalogue(indexed.products);
          setCatalogueMeta(indexed.meta);
          await writeCachedCatalogue(payload);
        }
      } catch {
        // Offline fallback uses IndexedDB cache or seed
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    void writeAppState(appState);
  }, [appState, hydrated]);

  const comparison = useMemo(
    () => compareShopsForNeeds(appState.needs, byId),
    [appState.needs, byId]
  );

  const spent = useMemo(() => {
    let sum = 0;
    for (const [id, qty] of Object.entries(appState.order)) {
      const item = byId.get(id);
      if (item && qty > 0) sum += item.price * qty;
    }
    for (const c of appState.customItems) {
      sum += c.estimatedPrice * c.qty;
    }
    return sum;
  }, [appState.order, appState.customItems, byId]);

  const orderCount = useMemo(
    () =>
      Object.values(appState.order).reduce((s, q) => s + (q > 0 ? 1 : 0), 0) +
      appState.customItems.length,
    [appState.order, appState.customItems]
  );

  const handleToggleOrder = useCallback((id: string) => {
    setAppState((prev) => {
      const current = prev.order[id] || 0;
      const nextOrder = {...prev.order};
      if (current > 0) {
        delete nextOrder[id];
      } else {
        nextOrder[id] = 1;
      }
      return {...prev, order: nextOrder};
    });
  }, []);

  const handleAddPantryItem = useCallback(
    (name: string, quantity: string, storage: PantryStorage) => {
      const clean = name.trim();
      if (!clean) return;
      setAppState((prev) => {
        const exists = prev.pantryItems.some(
          (i) => i.name.toLowerCase() === clean.toLowerCase()
        );
        if (exists) {
          return {
            ...prev,
            pantryItems: prev.pantryItems.map((i) =>
              i.name.toLowerCase() === clean.toLowerCase()
                ? {...i, quantity, storage}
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
        };
        return {...prev, pantryItems: [nextItem, ...prev.pantryItems]};
      });
      notify(`Saved "${clean}" to Pantry`);
    },
    [notify]
  );

  const handleSearchList = useCallback(
    (rawText: string, append: boolean) => {
      const {needs: matchedNeeds, missed} = matchShoppingList(
        rawText,
        catalogue
      );
      setAppState((prev) => {
        const nextNeeds = append
          ? [...prev.needs, ...matchedNeeds].slice(0, 80)
          : matchedNeeds;
        const nextMode: ShopMode = append ? prev.mode : 'mix';
        const nextOrder = buildOrderFromMode(nextNeeds, nextMode, byId);
        return {...prev, needs: nextNeeds, mode: nextMode, order: nextOrder};
      });
      return {matched: matchedNeeds.length, missed};
    },
    [catalogue, byId]
  );

  const handleAddMissingToShoppingList = useCallback(
    (items: string[]) => {
      if (!items.length) return;
      const rawText = items.join(', ');
      const {needs: matchedNeeds, missed} = matchShoppingList(
        rawText,
        catalogue
      );
      setAppState((prev) => {
        const nextNeeds = [...prev.needs, ...matchedNeeds];
        const nextOrder = buildOrderFromMode(nextNeeds, prev.mode, byId);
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
    [catalogue, byId, notify]
  );

  const handleMoveCheckedToPantry = useCallback(() => {
    setAppState((prev) => {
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
  }, [byId, notify]);

  const handleNavigate = (nextView: AppView) => {
    setView(nextView);
    window.scrollTo({top: 0, behavior: 'smooth'});
  };

  const openProduct = openProductId ? byId.get(openProductId) || null : null;
  const openProductInPantry = useMemo(() => {
    if (!openProduct) return false;
    return appState.pantryItems.some(
      (p) => p.name.toLowerCase() === openProduct.name.toLowerCase()
    );
  }, [openProduct, appState.pantryItems]);

  const navItems: Array<{key: AppView; label: string}> = [
    {key: 'buddy', label: 'List Buddy'},
    {key: 'pantry', label: 'Pantry & AI'},
    {key: 'specials', label: 'Specials'},
    {key: 'order', label: `My Order (${orderCount})`},
    {key: 'tiles', label: 'Tile Library'},
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#FAFAF8] dark:bg-[#121016] text-zinc-900 dark:text-zinc-100">
      {splashVisible && (
        <SplashScreen
          fading={splashFading}
          onDismiss={() => setSplashVisible(false)}
        />
      )}
      {/* Three-Zone Grocery Buddy ZA Top Bar */}
      <header className="md:sticky md:top-0 z-30 border-b border-zinc-200 dark:border-zinc-800 bg-white/95 dark:bg-[#121016]/95 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-8 px-4 sm:px-6">
          {/* Zone 1: Brand Wordmark & Bright Grocery Buddy ZA Logo */}
          <button
            type="button"
            onClick={() => handleNavigate('buddy')}
            className="flex items-center gap-2.5 font-display text-lg font-bold tracking-tight text-zinc-900 dark:text-zinc-100 whitespace-nowrap shrink-0"
          >
            <img
              src="/favicon.svg"
              alt="Grocery Buddy ZA logo"
              referrerPolicy="no-referrer"
              className="h-8 w-8 rounded-lg shrink-0 shadow-xs"
            />
            <span>Grocery Buddy ZA</span>
          </button>

          {/* Zone 2: Desktop Single-Line Navigation (Home = List Buddy) */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-6"
          >
            {navItems.map((item) => {
              const active = view === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => handleNavigate(item.key)}
                  className={`relative py-2 text-sm font-medium whitespace-nowrap shrink-0 transition-colors ${
                    active
                      ? 'text-orange-600 dark:text-orange-400 font-semibold'
                      : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                  }`}
                >
                  {item.label}
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-0 -bottom-[11px] h-0.5 bg-orange-600 dark:bg-orange-400"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Install App, Google Sign-In & Theme Toggle */}
          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton
              onInstalled={() => notify('Grocery Buddy ZA installed!')}
            />
            <GoogleSignIn
              user={user}
              onSignIn={(u) => {
                storeUser(u);
                setUser(u);
                notify(`Signed in as ${u.name || u.email || 'your account'}`);
              }}
              onSignOut={() => {
                storeUser(null);
                setUser(null);
                try {
                  (
                    window as unknown as {
                      google?: {accounts?: {id?: {disableAutoSelect?: () => void}}};
                    }
                  ).google?.accounts?.id?.disableAutoSelect?.();
                } catch {
                  // ignore
                }
                notify('Signed out');
              }}
              onError={() => notify('Sign-in failed')}
            />
            <button
              type="button"
              onClick={() =>
                setAppState((prev) => ({
                  ...prev,
                  theme: prev.theme === 'dark' ? 'light' : 'dark',
                }))
              }
              aria-label={
                appState.theme === 'dark'
                  ? 'Switch to light mode'
                  : 'Switch to dark mode'
              }
              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800"
            >
              {appState.theme === 'dark' ? (
                <Sun className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Moon className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* MAIN CONTENT */}
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 pb-24 md:pb-10">
        {view === 'buddy' && (
          <BuddyView
            budget={appState.budget}
            onBudgetChange={(next) =>
              setAppState((prev) => ({...prev, budget: next}))
            }
            spent={spent}
            needs={appState.needs}
            mode={appState.mode}
            onSelectMode={(mode: ShopMode) =>
              setAppState((prev) => ({
                ...prev,
                mode,
                order: buildOrderFromMode(prev.needs, mode, byId),
              }))
            }
            comparison={comparison}
            byId={byId}
            orderCount={orderCount}
            catalogueMeta={catalogueMeta}
            onSearchList={handleSearchList}
            onSmartFill={() => {
              const res = smartFillUnderBudget(
                appState.needs,
                appState.budget,
                byId
              );
              setAppState((prev) => ({
                ...prev,
                mode: 'mix',
                order: res.order,
              }));
              notify('Order adjusted to fit budget');
              return {total: res.total, dropped: res.droppedCount};
            }}
            onClearList={() =>
              setAppState((prev) => ({
                ...prev,
                needs: [],
                order: {},
                checkedIds: [],
                mode: 'mix',
              }))
            }
            onNavigate={handleNavigate}
            onOpenProduct={setOpenProductId}
            onNotify={notify}
          />
        )}

        {view === 'pantry' && (
          <PantryMealBuddyView
            pantryItems={appState.pantryItems}
            mealPlan={appState.lastMealPlan}
            catalogue={catalogue}
            onAddPantryItem={handleAddPantryItem}
            onRemovePantryItem={(id) =>
              setAppState((prev) => ({
                ...prev,
                pantryItems: prev.pantryItems.filter((i) => i.id !== id),
              }))
            }
            onClearPantry={() =>
              setAppState((prev) => ({...prev, pantryItems: []}))
            }
            onResetStarterPantry={() =>
              setAppState((prev) => ({
                ...prev,
                pantryItems: STARTER_PANTRY_ITEMS,
              }))
            }
            onSaveMealPlan={(plan: MealPlanResult) =>
              setAppState((prev) => ({...prev, lastMealPlan: plan}))
            }
            onAddMissingToShoppingList={handleAddMissingToShoppingList}
            onNavigate={handleNavigate}
            onNotify={notify}
          />
        )}

        {view === 'specials' && (
          <SpecialsView
            catalogue={catalogue}
            catalogueMeta={catalogueMeta}
            order={appState.order}
            onToggleOrder={handleToggleOrder}
            onOpenProduct={setOpenProductId}
          />
        )}

        {view === 'order' && (
          <OrderView
            order={appState.order}
            byId={byId}
            checkedIds={appState.checkedIds}
            customItems={appState.customItems}
            budget={appState.budget}
            onUpdateQty={(id, delta) =>
              setAppState((prev) => {
                const nextQty = (prev.order[id] || 0) + delta;
                const nextOrder = {...prev.order};
                if (nextQty <= 0) delete nextOrder[id];
                else nextOrder[id] = nextQty;
                return {...prev, order: nextOrder};
              })
            }
            onRemoveOrderItem={(id) =>
              setAppState((prev) => {
                const nextOrder = {...prev.order};
                delete nextOrder[id];
                return {...prev, order: nextOrder};
              })
            }
            onToggleChecked={(id) =>
              setAppState((prev) => ({
                ...prev,
                checkedIds: prev.checkedIds.includes(id)
                  ? prev.checkedIds.filter((x) => x !== id)
                  : [...prev.checkedIds, id],
              }))
            }
            onAddCustomItem={(name, estimatedPrice) =>
              setAppState((prev) => ({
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
              setAppState((prev) => ({
                ...prev,
                customItems: prev.customItems.map((c) =>
                  c.id === id ? {...c, checked: !c.checked} : c
                ),
              }))
            }
            onRemoveCustomItem={(id) =>
              setAppState((prev) => ({
                ...prev,
                customItems: prev.customItems.filter((c) => c.id !== id),
              }))
            }
            onMoveCheckedToPantry={handleMoveCheckedToPantry}
            onClearChecked={() =>
              setAppState((prev) => {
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
              setAppState((prev) => ({
                ...prev,
                order: {},
                checkedIds: [],
                customItems: [],
              }))
            }
            onOpenProduct={setOpenProductId}
            onNavigate={handleNavigate}
            onNotify={notify}
          />
        )}

        {view === 'tiles' && <TileGalleryView />}

        <FeedbackSection
          currentView={view}
          userEmail={user?.email}
          isExpanded={feedbackExpanded}
          onToggleExpand={setFeedbackExpanded}
          onNotify={notify}
        />
      </main>

      {/* QUIET FOOTER */}
      <footer className="hidden md:block border-t border-zinc-200 dark:border-zinc-800 py-5">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 text-xs text-zinc-500 dark:text-zinc-400">
          <span>
            Grocery Buddy ZA · {catalogue.length.toLocaleString('en-ZA')}{' '}
            specials indexed · Offline illustrated tiles
          </span>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => {
                setFeedbackExpanded(true);
                document
                  .getElementById('feedback-section')
                  ?.scrollIntoView({behavior: 'smooth'});
              }}
              className="font-medium text-orange-600 dark:text-orange-400 hover:underline"
            >
              Report bug or missing item
            </button>
            <span aria-hidden="true">·</span>
            <span>
              {user ? `Signed in as ${user.name || user.email}` : 'Guest mode'}
            </span>
          </div>
        </div>
      </footer>

      {/* MOBILE BOTTOM NAV */}
      <nav
        aria-label="Mobile navigation"
        className="fixed bottom-0 inset-x-0 z-30 flex md:hidden items-center justify-around border-t border-zinc-200 dark:border-zinc-800 bg-white/95 dark:bg-zinc-950/95 backdrop-blur-md pb-safe"
      >
        {[
          {key: 'buddy' as const, label: 'Buddy', icon: ListChecks},
          {key: 'pantry' as const, label: 'Pantry', icon: ChefHat},
          {key: 'specials' as const, label: 'Specials', icon: Tag},
          {key: 'order' as const, label: 'Order', icon: ShoppingCart},
          {key: 'tiles' as const, label: 'Tiles', icon: Grid},
        ].map((item) => {
          const Icon = item.icon;
          const active = view === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => handleNavigate(item.key)}
              className={`flex min-h-[52px] flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${
                active
                  ? 'text-orange-600 dark:text-orange-400'
                  : 'text-zinc-500 dark:text-zinc-400'
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* PRODUCT DETAILS MODAL */}
      <ProductSheet
        product={openProduct}
        catalogue={catalogue}
        catalogueUpdatedLabel={catalogueMeta?.updated || ''}
        orderQty={openProduct ? appState.order[openProduct.id] || 0 : 0}
        inPantry={openProductInPantry}
        onClose={() => setOpenProductId(null)}
        onToggleOrder={handleToggleOrder}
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
        onSelectProduct={setOpenProductId}
      />

      {/* OFFLINE STATUS BANNER */}
      <OfflineBanner />

      {/* TOAST */}
      {toastMessage && (
        <div
          role="status"
          className="fixed bottom-20 md:bottom-6 right-4 sm:right-6 z-50 rounded-xl bg-zinc-900 dark:bg-zinc-100 px-4 py-2.5 text-xs font-semibold text-white dark:text-zinc-900 shadow-lg"
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
}
