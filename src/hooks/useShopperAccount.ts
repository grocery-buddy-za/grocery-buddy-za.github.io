import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {trackEvent} from '../lib/analytics';
import {shouldBootstrapFirebaseOnBoot} from '../lib/authHelpers';
import {filterCurrentSpecials, formatZar, isSpecialExpired} from '../lib/format';
import {useJhbTodayIso} from './useJhbTodayIso';
import {type GoogleUser, readStoredUser, storeUser} from '../lib/google';
import {
  emitMemberCardPrompt,
  getMemberCardPromptForProduct,
} from '../lib/cardPrompt';
import {
  buildOrderFromMode,
  classifyProduct,
  compareShopsForNeeds,
  computeProductCostForQty,
  getSingleUnitPrice,
  matchShoppingList,
} from '../lib/matcher';
import {
  decodeCompressedListShareUrl,
  decodePortableSyncState,
  DEFAULT_APP_STATE,
  normalizeAppState,
  type PersistedAppState,
  readAppState,
  readAppStateSync,
  setStorageUser,
  type SharedListPayload,
  writeAppState,
} from '../lib/offlineDb';
import {
  PRICE_DROP_PUSH_ALERTS_ENABLED,
  isPushPromptDismissed,
  isPushSupported,
  syncWatchedItemsToPush,
} from '../lib/webPush';
import type {
  AppView,
  BudgetItemTier,
  BudgetModeConfig,
  CatalogueMeta,
  IndexedProduct,
  LoyaltyCardKey,
  PantryItem,
  PantryStorage,
  ReceiptConsentState,
  SavedList,
  ShopKey,
  ShopMode,
  StoredReceiptSlip,
  SubstituteSuggestion,
} from '../types/grocery';

export type FirebaseModule = typeof import('../lib/firebase');
let firebaseModulePromise: Promise<FirebaseModule> | null = null;
export function loadFirebaseModule(): Promise<FirebaseModule> {
  if (!firebaseModulePromise) {
    firebaseModulePromise = import('../lib/firebase');
  }
  return firebaseModulePromise;
}

const SIGNIN_DISMISSED_STORAGE_KEY = 'gb_za_signin_dismissed_v1';

export function readSignInDismissed(): boolean {
  try {
    return (
      window.localStorage.getItem(SIGNIN_DISMISSED_STORAGE_KEY) === '1' ||
      window.sessionStorage.getItem(SIGNIN_DISMISSED_STORAGE_KEY) === '1'
    );
  } catch {
    return false;
  }
}

export function writeSignInDismissed(dismissed: boolean): void {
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
    const baseName = shared.listName ? `Shared: ${shared.listName}` : 'Shared List';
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

interface UseShopperAccountParams {
  view: AppView;
  viewRef: React.MutableRefObject<AppView>;
  setView: (v: AppView) => void;
  notify: (msg: string) => void;
  profileOpen: boolean;
  familySyncOpen: boolean;
  feedbackExpanded: boolean;
}

export function useShopperAccount({
  view,
  viewRef,
  setView,
  notify,
  profileOpen,
  familySyncOpen,
  feedbackExpanded,
}: UseShopperAccountParams) {
  const [user, setUser] = useState<GoogleUser | null>(() => readStoredUser());
  const userKey = user?.sub ?? null;

  const [appState, setAppState] = useState<PersistedAppState>(() => {
    setStorageUser(userKey);
    return readAppStateSync(userKey);
  });
  const [hydrated, setHydrated] = useState(false);
  const hydratedUserKeyRef = useRef<string | null | undefined>(undefined);
  const syncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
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
      .catch(() => {});

    return () => {
      active = false;
      unsubscribe?.();
    };
  }, [firebaseNeeded]);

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

  useEffect(() => {
    let active = true;
    hydratedUserKeyRef.current = undefined;
    setStorageUser(userKey);
    setHydrated(false);
    (async () => {
      let merged = await readAppState();
      if (!active) return;

      let loadedCloud: {partial: Partial<PersistedAppState>; cloudUpdatedAt: number} | null = null;
      if (userKey) {
        try {
          const fb = await loadFirebaseModule();
          await fb.auth.authStateReady().catch(() => undefined);
          const fbUid = fb.auth.currentUser?.uid;
          if (active && fbUid && fbUid === userKey) {
            loadedCloud = await fb.loadUserCloudState(fbUid);
            if (active && loadedCloud && loadedCloud.cloudUpdatedAt > (merged.updatedAt || 0)) {
              merged = normalizeAppState({...merged, ...loadedCloud.partial});
              void writeAppState(merged);
            }
          }
        } catch {
          // keep IndexedDB state offline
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
          merged = normalizeAppState({...guestState, updatedAt: Date.now()});
        }
      }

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
            } catch {}
          }
          merged = applySharedListPayload(merged, shared);
          window.history.replaceState({view: 'buddy'}, '', window.location.pathname + '?view=buddy');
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
        } catch {}
      }

      if (!active) return;
      setAppState(merged);
      hydratedUserKeyRef.current = userKey;
      setHydrated(true);
    })();
    return () => {
      active = false;
    };
  }, [userKey, notify, setView, viewRef]);

  useEffect(() => {
    const onHashChange = async () => {
      const hash = window.location.hash || '';
      if (!hash.includes('list=')) return;
      const shared = await decodeCompressedListShareUrl(hash);
      if (!shared) return;
      if (shared.rawText && shared.needs.length === 0) {
        try {
          window.sessionStorage.setItem('gb_za_buddy_input', shared.rawText);
        } catch {}
      }
      setAppState((prev) => applySharedListPayload(prev, shared));
      window.history.replaceState({view: 'buddy'}, '', window.location.pathname + '?view=buddy');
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
  }, [notify, setView]);

  useEffect(() => {
    if (!hydrated || hydratedUserKeyRef.current !== userKey) return;
    void writeAppState(appState);

    const flushCloudSync = () => {
      if (user && fbAuthUid) {
        void loadFirebaseModule()
          .then((fb) => {
            const uid = fb.auth.currentUser?.uid;
            if (uid) return fb.syncFullAccountToCloud(uid, user, appState);
          })
          .catch(() => {});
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
    const onPageHide = () => void writeAppState(appState);
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('pagehide', onPageHide);
    return () => {
      if (syncTimerRef.current) clearTimeout(syncTimerRef.current);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('pagehide', onPageHide);
    };
  }, [appState, fbAuthUid, hydrated, user, userKey]);

  return {
    user,
    setUser,
    fbAuthUid,
    appState,
    setAppState,
    setHydrated,
    hydratedUserKeyRef,
    updateState,
  };
}

export function useShopperActions({
  appState,
  updateState,
  catalogue,
  catalogueMeta,
  byId,
  user,
  fbAuthUid,
  notify,
}: {
  appState: PersistedAppState;
  updateState: (updater: (prev: PersistedAppState) => PersistedAppState) => void;
  catalogue: IndexedProduct[];
  catalogueMeta?: CatalogueMeta | null;
  byId: Map<string, IndexedProduct>;
  user: GoogleUser | null;
  fbAuthUid: string | null;
  notify: (msg: string) => void;
}) {
  const ownedCards = appState.ownedCards ?? [];
  const costPerExtraStore = appState.costPerExtraStore ?? 40;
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

  const comparison = useMemo(
    () => compareShopsForNeeds(appState.needs, activeById, activeCatalogue, ownedCards),
    [appState.needs, activeById, activeCatalogue, ownedCards]
  );

  const spent = useMemo(() => {
    let sum = 0;
    for (const [id, qty] of Object.entries(appState.order)) {
      const item = byId.get(id);
      if (item && qty > 0 && !isSpecialExpired(item, catalogueMeta?.shops[item.store], todayIso)) {
        sum += computeProductCostForQty(item, qty, ownedCards).cost;
      }
    }
    for (const c of appState.customItems) sum += c.estimatedPrice * c.qty;
    return Math.round(sum * 100) / 100;
  }, [appState.order, appState.customItems, byId, ownedCards, catalogueMeta, todayIso]);

  const orderCount = useMemo(
    () =>
      Object.values(appState.order).reduce((s, q) => s + (q > 0 ? 1 : 0), 0) +
      appState.customItems.length,
    [appState.order, appState.customItems]
  );

  const orderRef = useRef(appState.order);
  orderRef.current = appState.order;

  const handleToggleOrder = useCallback(
    (id: string) => {
      const wasInOrder = (orderRef.current[id] || 0) > 0;
      if (!wasInOrder) {
        trackEvent('basket_item_added');
      }
      let promptToEmit: ReturnType<typeof getMemberCardPromptForProduct> = null;
      updateState((prev) => {
        const nextOrder = {...prev.order};
        if ((nextOrder[id] || 0) > 0) {
          delete nextOrder[id];
          return {...prev, order: nextOrder};
        }
        nextOrder[id] = 1;
        const prod = byId.get(id);
        const prompt = getMemberCardPromptForProduct(
          prod,
          prev.ownedCards ?? [],
          prev.promptedCards ?? []
        );
        if (prompt) {
          promptToEmit = prompt;
          return {
            ...prev,
            order: nextOrder,
            promptedCards: [...(prev.promptedCards ?? []), prompt.card],
          };
        }
        return {...prev, order: nextOrder};
      });
      if (promptToEmit) {
        emitMemberCardPrompt(promptToEmit);
      }
    },
    [byId, updateState]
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
        const exists = prev.pantryItems.some((i) => i.name.toLowerCase() === clean.toLowerCase());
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
        (w) => w.query.toLowerCase() === prod.lowerName || w.query.toLowerCase() === targetQuery
      );
      if (existing) {
        updateState((prev) => ({
          ...prev,
          watchedItems: prev.watchedItems.filter((w) => w.id !== existing.id),
        }));
        notify(`Removed price watch for "${existing.query}"`);
      } else {
        const wasEmpty = appState.watchedItems.length === 0;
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
        if (
          PRICE_DROP_PUSH_ALERTS_ENABLED &&
          wasEmpty &&
          isPushSupported() &&
          Notification.permission === 'default' &&
          !isPushPromptDismissed()
        ) {
          notify(`Watching "${targetQuery}" — enable price-drop alerts in your Watchlist!`);
        } else {
          notify(`Watching "${targetQuery}" for specials!`);
        }
      }
    },
    [appState.watchedItems, notify, ownedCards, updateState]
  );

  useEffect(() => {
    void syncWatchedItemsToPush(appState.watchedItems);
  }, [appState.watchedItems]);

  const handleSearchList = useCallback(
    (rawText: string, append: boolean) => {
      const {needs: matchedNeeds, missed} = matchShoppingList(
        rawText,
        activeCatalogue,
        ownedCards
      );
      updateState((prev) => {
        const nextNeeds = append ? [...prev.needs, ...matchedNeeds].slice(0, 80) : matchedNeeds;
        const nextMode: ShopMode = append ? prev.mode : 'mix';
        const cards = prev.ownedCards ?? [];
        return {
          ...prev,
          needs: nextNeeds,
          mode: nextMode,
          order: buildOrderFromMode(nextNeeds, nextMode, activeById, cards),
          checkedIds: append ? prev.checkedIds : [],
        };
      });
      return {matched: matchedNeeds.length, missed};
    },
    [activeCatalogue, activeById, ownedCards, updateState]
  );

  const handleQuickAddProduct = useCallback(
    (prod: IndexedProduct) => {
      let promptToEmit: ReturnType<typeof getMemberCardPromptForProduct> = null;
      updateState((prev) => {
        const nextOrder = {...prev.order, [prod.id]: (prev.order[prod.id] || 0) + 1};
        const prompt = getMemberCardPromptForProduct(
          prod,
          prev.ownedCards ?? [],
          prev.promptedCards ?? []
        );
        if (prompt) {
          promptToEmit = prompt;
          return {
            ...prev,
            order: nextOrder,
            promptedCards: [...(prev.promptedCards ?? []), prompt.card],
          };
        }
        return {...prev, order: nextOrder};
      });
      notify(`Added ${prod.name} (${formatZar(getSingleUnitPrice(prod, ownedCards))}) to My Order`);
      if (promptToEmit) {
        emitMemberCardPrompt(promptToEmit);
      }
    },
    [notify, ownedCards, updateState]
  );

  const handleSyncOrderFromNeeds = useCallback(() => {
    updateState((prev) => ({
      ...prev,
      order: buildOrderFromMode(prev.needs, prev.mode, activeById, prev.ownedCards ?? []),
    }));
  }, [activeById, updateState]);

  const handleAddMissingToShoppingList = useCallback(
    (items: string[]) => {
      if (!items.length) return;
      const {needs: matchedNeeds, missed} = matchShoppingList(
        items.join(', '),
        activeCatalogue,
        ownedCards
      );
      updateState((prev) => {
        const nextNeeds = [...prev.needs, ...matchedNeeds];
        const nextOrder = buildOrderFromMode(
          nextNeeds,
          prev.mode,
          activeById,
          prev.ownedCards ?? []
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
      notify(`Added ${items.length} ${items.length === 1 ? 'item' : 'items'} to List Buddy`);
    },
    [activeCatalogue, activeById, notify, ownedCards, updateState]
  );

  const handleToggleCard = useCallback(
    (card: LoyaltyCardKey) => {
      updateState((prev) => {
        const current = prev.ownedCards ?? [];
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
            ? {...n, picks: {...n.picks, [substituteProduct.store]: substituteProduct.id}}
            : n
        );
        return {
          ...prev,
          needs: nextNeeds,
          mode: substituteProduct.store,
          order: buildOrderFromMode(nextNeeds, substituteProduct.store, byId, prev.ownedCards ?? []),
        };
      });
      notify(`Substituted ${substituteProduct.name}`);
    },
    [byId, notify, updateState]
  );

  const handleApplyStoreWithSubstitutes = useCallback(
    (store: ShopKey, substitutes: SubstituteSuggestion[]) => {
      updateState((prev) => {
        const subMap = new Map(substitutes.map((s) => [s.needId, s.product.id]));
        const nextNeeds = prev.needs.map((n) => {
          const subId = subMap.get(n.id);
          return subId ? {...n, picks: {...n.picks, [store]: subId}} : n;
        });
        return {
          ...prev,
          needs: nextNeeds,
          mode: store,
          order: buildOrderFromMode(nextNeeds, store, byId, prev.ownedCards ?? []),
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
          n.id === needId ? {...n, qty: Math.max(1, (n.qty || 1) + delta)} : n
        );
        return {
          ...prev,
          needs: nextNeeds,
          order: buildOrderFromMode(nextNeeds, prev.mode, byId, prev.ownedCards ?? []),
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
          prev.activeListId === listId
            ? remaining[0]
            : remaining.find((l) => l.id === prev.activeListId) || remaining[0];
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
      const existingNames = new Set(prev.pantryItems.map((p) => p.name.toLowerCase()));
      const uniqueAdditions = additions.filter((a) => !existingNames.has(a.name.toLowerCase()));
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

  const handleSaveBudgetConfig = useCallback(
    (nextConfig: BudgetModeConfig) => {
      updateState((prev) => ({
        ...prev,
        budgetConfig: nextConfig,
        budget: nextConfig.enabled && nextConfig.amount > 0 ? nextConfig.amount : prev.budget,
        acceptedBudgetSwapSavings: nextConfig.enabled ? prev.acceptedBudgetSwapSavings : 0,
      }));
      if (nextConfig.enabled && nextConfig.amount > 0) {
        trackEvent('budget_set');
      }
      notify(nextConfig.enabled ? 'Budget Mode active' : 'Budget Mode turned off');
    },
    [notify, updateState]
  );

  const handleSetBudgetItemTier = useCallback(
    (needId: string, tier: BudgetItemTier) => {
      updateState((prev) => ({
        ...prev,
        budgetItemTiers: {
          ...prev.budgetItemTiers,
          [needId]: tier,
        },
      }));
    },
    [updateState]
  );

  const handleToggleRejectBudgetSwap = useCallback(
    (swapId: string) => {
      updateState((prev) => {
        const current = prev.rejectedBudgetSwapIds || [];
        const nextRejected = current.includes(swapId)
          ? current.filter((id) => id !== swapId)
          : [...current, swapId];
        return {
          ...prev,
          rejectedBudgetSwapIds: nextRejected,
        };
      });
    },
    [updateState]
  );

  const handleApplyBudgetBasket = useCallback(
    (nextOrder: Record<string, number>, savedAmount: number) => {
      updateState((prev) => ({
        ...prev,
        mode: 'mix',
        order: nextOrder,
        acceptedBudgetSwapSavings: Math.max(0, Number(savedAmount) || 0),
      }));
      notify(
        savedAmount > 0
          ? `Applied budget basket (saving ${formatZar(savedAmount)})`
          : 'Applied budget basket to My Order'
      );
    },
    [notify, updateState]
  );

  const handleUpdateReceiptConsent = useCallback(
    (nextConsent: ReceiptConsentState) => {
      updateState((prev) => ({
        ...prev,
        receiptConsent: nextConsent,
      }));
    },
    [updateState]
  );

  const handleSaveReceiptSlip = useCallback(
    (slip: StoredReceiptSlip, nextConsent: ReceiptConsentState) => {
      updateState((prev) => ({
        ...prev,
        receiptConsent: nextConsent,
        receiptSlips: [
          slip,
          ...(prev.receiptSlips || []).filter((s) => s.id !== slip.id),
        ].slice(0, 200),
      }));
      if (user && fbAuthUid && nextConsent.cloudSyncConsented) {
        void loadFirebaseModule()
          .then((fb) => {
            const uid = fb.auth.currentUser?.uid;
            if (uid) return fb.saveReceiptSlipToCloud(uid, slip);
          })
          .catch(() => {});
      }
      trackEvent('receipt_scanned');
      notify(`Saved ${slip.store} till slip (${formatZar(slip.total)})`);
    },
    [fbAuthUid, notify, updateState, user]
  );

  const handleSaveStokvel = useCallback(
    (stokvel: import('../types/grocery').Stokvel) => {
      updateState((prev) => {
        const list = prev.stokvels || [];
        const exists = list.some((s) => s.id === stokvel.id);
        const nextList = exists
          ? list.map((s) => (s.id === stokvel.id ? stokvel : s))
          : [stokvel, ...list].slice(0, 20);
        return {
          ...prev,
          stokvels: nextList,
        };
      });
      if (user && fbAuthUid) {
        void loadFirebaseModule()
          .then((fb) => {
            const uid = fb.auth.currentUser?.uid;
            if (uid) return fb.saveStokvelToCloud(uid, stokvel);
          })
          .catch(() => {});
      }
    },
    [fbAuthUid, updateState, user]
  );

  const handleDeleteStokvel = useCallback(
    (stokvelId: string) => {
      updateState((prev) => ({
        ...prev,
        stokvels: (prev.stokvels || []).filter((s) => s.id !== stokvelId),
      }));
      if (user && fbAuthUid) {
        void loadFirebaseModule()
          .then((fb) => {
            const uid = fb.auth.currentUser?.uid;
            if (uid) return fb.deleteStokvelFromCloud(uid, stokvelId);
          })
          .catch(() => {});
      }
      notify('Deleted stokvel and all its data');
    },
    [fbAuthUid, notify, updateState, user]
  );

  const handleDeleteAllReceiptSlips = useCallback(async () => {
    updateState((prev) => ({
      ...prev,
      receiptSlips: [],
      receiptConsent: {
        scanConsented: false,
        cloudSyncConsented: false,
      },
    }));
    if (user && fbAuthUid) {
      try {
        const fb = await loadFirebaseModule();
        const uid = fb.auth.currentUser?.uid;
        if (uid) await fb.deleteAllReceiptSlipsFromCloud(uid);
      } catch {
        // local state is already wiped; non-fatal if offline
      }
    }
  }, [fbAuthUid, updateState, user]);

  return {
    ownedCards,
    costPerExtraStore,
    comparison,
    spent,
    orderCount,
    handleToggleOrder,
    handleAddPantryItem,
    handleToggleWatchProduct,
    handleSearchList,
    handleQuickAddProduct,
    handleSyncOrderFromNeeds,
    handleAddMissingToShoppingList,
    handleToggleCard,
    handleApplySubstitute,
    handleApplyStoreWithSubstitutes,
    handleUpdateNeedQty,
    handleSelectSavedList,
    handleCreateSavedList,
    handleRenameSavedList,
    handleDeleteSavedList,
    handleMoveCheckedToPantry,
    handleSaveBudgetConfig,
    handleSetBudgetItemTier,
    handleToggleRejectBudgetSwap,
    handleApplyBudgetBasket,
    handleUpdateReceiptConsent,
    handleSaveReceiptSlip,
    handleDeleteAllReceiptSlips,
    handleSaveStokvel,
    handleDeleteStokvel,
  };
}
