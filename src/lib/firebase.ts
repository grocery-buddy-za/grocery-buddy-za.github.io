import {initializeApp} from 'firebase/app';
import {
  GoogleAuthProvider,
  browserPopupRedirectResolver,
  deleteUser,
  getAuth,
  getRedirectResult,
  onAuthStateChanged,
  reauthenticateWithPopup,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type User,
} from 'firebase/auth';
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  increment,
  initializeFirestore,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  getFallbackFirebaseAuthDomain,
  isSameOriginAuthHandlerUsable,
  shouldProbeSameOriginAuthDomain,
} from './authHelpers';
import {
  generateFamilyCode,
  isLegacyFamilyCode,
  isNewFamilyCode,
  isValidFamilyCode,
  resolveFamilyCodeForSave,
  sanitizeFamilyCode,
} from './familyCode';
import type {GoogleUser} from './google';
import type {PersistedAppState} from './offlineDb';
import type {
  AppView,
  BudgetItemTier,
  BudgetModeConfig,
  FamilyListRecord,
  FeedbackCategory,
  LoyaltyCardKey,
  ReceiptConsentState,
  SavedList,
  ShopMode,
  Stokvel,
  StoredReceiptSlip,
} from '../types/grocery';

export const app = initializeApp(firebaseConfig);
export const db =
  typeof window !== 'undefined'
    ? initializeFirestore(
        app,
        {
          experimentalForceLongPolling: true,
          ignoreUndefinedProperties: true,
        },
        firebaseConfig.firestoreDatabaseId
      )
    : getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

const FALLBACK_AUTH_DOMAIN = getFallbackFirebaseAuthDomain(
  firebaseConfig.projectId,
  firebaseConfig.authDomain
);

if (typeof window !== 'undefined' && FALLBACK_AUTH_DOMAIN) {
  (auth.config as {authDomain?: string}).authDomain = FALLBACK_AUTH_DOMAIN;
}

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({prompt: 'select_account'});

let authDomainProbePromise: Promise<void> | null = null;

export function ensureAuthDomainPrepared(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  if (authDomainProbePromise) return authDomainProbePromise;

  authDomainProbePromise = (async () => {
    const {hostname, protocol, host} = window.location;
    if (!shouldProbeSameOriginAuthDomain(hostname, protocol)) {
      if (FALLBACK_AUTH_DOMAIN) {
        (auth.config as {authDomain?: string}).authDomain = FALLBACK_AUTH_DOMAIN;
      }
      return;
    }
    try {
      const controller = new AbortController();
      const timeout = window.setTimeout(() => controller.abort(), 1500);
      try {
        const res = await fetch('/__/auth/handler', {
          method: 'GET',
          cache: 'no-store',
          signal: controller.signal,
        });
        if (!res.ok) return;
        const resolvedHost = res.url
          ? new URL(res.url, window.location.origin).host.toLowerCase()
          : host.toLowerCase();
        if (resolvedHost !== host.toLowerCase()) {
          return;
        }
        const cspHeader = res.headers.get('content-security-policy');
        const text = await res.text();
        if (isSameOriginAuthHandlerUsable(text, cspHeader)) {
          (auth.config as {authDomain?: string}).authDomain = host;
        }
      } finally {
        window.clearTimeout(timeout);
      }
    } catch {
      // Static hosting, offline, or blocked handler: keep FALLBACK_AUTH_DOMAIN
    }
  })();

  return authDomainProbePromise;
}

if (typeof window !== 'undefined') {
  void ensureAuthDomainPrepared();
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<void> {
  if (typeof window === 'undefined') return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return;
  }
  await Promise.race([
    auth.authStateReady().catch(() => undefined),
    new Promise((resolve) => setTimeout(resolve, 1500)),
  ]);
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return;
  }
  const isOfflineOrUnavailable = (err: unknown): boolean =>
    err instanceof Error &&
    (err.message.includes('the client is offline') ||
      err.message.includes('unavailable'));
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (isOfflineOrUnavailable(error)) {
      await new Promise((resolve) => setTimeout(resolve, 2000));
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        return;
      }
      try {
        await getDocFromServer(doc(db, 'test', 'connection'));
      } catch (retryError) {
        if (
          retryError instanceof Error &&
          retryError.message.includes('the client is offline')
        ) {
          console.error('Please check your Firebase configuration.');
        }
      }
    }
  }
}

export function firebaseUserToGoogleUser(user: User | null): GoogleUser | null {
  if (!user) return null;
  return {
    sub: user.uid,
    name: user.displayName || undefined,
    email: user.email || undefined,
    picture: user.photoURL || undefined,
  };
}

export type GoogleSignInOutcome = {status: 'signed_in'; user: GoogleUser};

export async function signInWithGoogleRedirect(): Promise<void> {
  await ensureAuthDomainPrepared();
  await signInWithRedirect(
    auth,
    googleProvider,
    browserPopupRedirectResolver
  );
}

export async function signInWithGooglePopup(): Promise<GoogleSignInOutcome> {
  try {
    const cred = await signInWithPopup(
      auth,
      googleProvider,
      browserPopupRedirectResolver
    );
    const mapped = firebaseUserToGoogleUser(cred.user);
    if (!mapped) {
      throw new Error('Google sign-in did not return a valid user.');
    }
    return {status: 'signed_in', user: mapped};
  } catch (err) {
    const recovered = firebaseUserToGoogleUser(auth.currentUser);
    if (recovered) {
      return {status: 'signed_in', user: recovered};
    }
    throw err;
  }
}

export async function signOutFirebase(): Promise<void> {
  await signOut(auth);
}

export function subscribeFirebaseAuth(
  cb: (user: GoogleUser | null, raw: User | null) => void
): () => void {
  void getRedirectResult(auth, browserPopupRedirectResolver).catch(() => null);
  return onAuthStateChanged(auth, (fbUser) => {
    cb(firebaseUserToGoogleUser(fbUser), fbUser);
  });
}

function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value
      .filter((item) => item !== undefined)
      .map((item) => stripUndefined(item)) as unknown as T;
  }
  if (value && typeof value === 'object' && !(value instanceof Timestamp)) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefined(v);
      }
    }
    return out as T;
  }
  return value;
}

function toEpochMs(ts: unknown, fallback = 0): number {
  if (ts instanceof Timestamp) return ts.toMillis();
  if (typeof ts === 'number' && Number.isFinite(ts)) return ts;
  if (
    ts &&
    typeof ts === 'object' &&
    'toMillis' in ts &&
    typeof (ts as {toMillis: () => number}).toMillis === 'function'
  ) {
    return (ts as {toMillis: () => number}).toMillis();
  }
  return fallback;
}

function sanitizeId(id: string, fallback: string): string {
  const cleaned = id.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 64);
  return cleaned.length >= 1 ? cleaned : fallback;
}

export {
  generateFamilyCode,
  isLegacyFamilyCode,
  isNewFamilyCode,
  isValidFamilyCode,
  sanitizeFamilyCode,
};

const VALID_CARDS = new Set<LoyaltyCardKey>([
  'xtra',
  'smart_shopper',
  'wrewards',
  'mcard',
  'better_rewards',
  'clubcard',
  'vitality',
]);

const VALID_SHOP_MODES = new Set<ShopMode>([
  'mix',
  'checkers',
  'pnp',
  'shoprite',
  'spar',
  'woolworths',
  'makro',
  'dischem',
  'clicks',
  'takealot',
]);

function sanitizeShopMode(mode: unknown): ShopMode {
  return typeof mode === 'string' && VALID_SHOP_MODES.has(mode as ShopMode)
    ? (mode as ShopMode)
    : 'mix';
}

function sanitizeCards(cards: LoyaltyCardKey[] | undefined): LoyaltyCardKey[] {
  if (!Array.isArray(cards)) {
    return [
      'xtra',
      'smart_shopper',
      'wrewards',
      'mcard',
      'better_rewards',
      'clubcard',
    ];
  }
  return Array.from(new Set(cards.filter((c) => VALID_CARDS.has(c)))).slice(0, 7);
}

function clampBudget(n: number | undefined, max = 100000, fallback = 1000): number {
  const num = Number(n);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(0, Math.min(max, Math.round(num * 100) / 100));
}

export interface CloudLoadedState {
  partial: Partial<PersistedAppState>;
  cloudUpdatedAt: number;
}

export async function loadUserCloudState(
  uid: string
): Promise<CloudLoadedState | null> {
  const profilePath = `users/${uid}`;
  const listsPath = `users/${uid}/lists`;
  const workspacePath = `users/${uid}/workspace/state`;

  let profileData: Record<string, unknown> | null = null;
  try {
    const profileSnap = await getDoc(doc(db, 'users', uid));
    if (profileSnap.exists()) {
      profileData = profileSnap.data() as Record<string, unknown>;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, profilePath);
  }

  let savedLists: SavedList[] = [];
  let maxListUpdated = 0;
  try {
    const listsQ = query(
      collection(db, 'users', uid, 'lists'),
      where('ownerUid', '==', uid)
    );
    const listsSnap = await getDocs(listsQ);
    savedLists = listsSnap.docs.map((d) => {
      const raw = d.data() as Record<string, unknown>;
      const updatedAt = toEpochMs(raw.updatedAt, Date.now());
      if (updatedAt > maxListUpdated) maxListUpdated = updatedAt;
      return {
        id: String(raw.id || d.id),
        name: String(raw.name || 'Saved List'),
        updatedAt,
        budget: typeof raw.budget === 'number' ? raw.budget : 1000,
        mode: sanitizeShopMode(raw.mode),
        needs: Array.isArray(raw.needs) ? (raw.needs as SavedList['needs']) : [],
        order:
          raw.order && typeof raw.order === 'object'
            ? (raw.order as SavedList['order'])
            : {},
        checkedIds: Array.isArray(raw.checkedIds)
          ? (raw.checkedIds as string[])
          : [],
        customItems: Array.isArray(raw.customItems)
          ? (raw.customItems as SavedList['customItems'])
          : [],
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, listsPath);
  }

  let workspaceData: Record<string, unknown> | null = null;
  try {
    const wsSnap = await getDoc(doc(db, 'users', uid, 'workspace', 'state'));
    if (wsSnap.exists()) {
      workspaceData = wsSnap.data() as Record<string, unknown>;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, workspacePath);
  }

  if (!profileData && savedLists.length === 0 && !workspaceData) {
    return null;
  }

  const profileUpdated = profileData ? toEpochMs(profileData.updatedAt, 0) : 0;
  const wsUpdated = workspaceData ? toEpochMs(workspaceData.updatedAt, 0) : 0;
  const cloudUpdatedAt = Math.max(profileUpdated, maxListUpdated, wsUpdated);

  const activeListId =
    typeof profileData?.activeListId === 'string'
      ? profileData.activeListId
      : savedLists[0]?.id || 'default-weekly';
  const activeList =
    savedLists.find((l) => l.id === activeListId) || savedLists[0];

  const cloudReceiptConsent =
    workspaceData &&
    workspaceData.receiptConsent &&
    typeof workspaceData.receiptConsent === 'object'
      ? (workspaceData.receiptConsent as ReceiptConsentState)
      : undefined;

  let receiptSlips: StoredReceiptSlip[] | undefined;
  if (cloudReceiptConsent?.cloudSyncConsented) {
    try {
      const loadedSlips = await loadReceiptSlipsFromCloud(uid);
      receiptSlips = loadedSlips;
      for (const s of loadedSlips) {
        if (s.createdAt > cloudUpdatedAt) {
          // keep cloudUpdatedAt consistent if needed
        }
      }
    } catch {
      // Non-fatal: fallback to local slips if list fails
    }
  }

  let stokvels: Stokvel[] | undefined;
  try {
    const loadedStokvels = await loadStokvelsFromCloud(uid);
    if (loadedStokvels.length > 0) {
      stokvels = loadedStokvels;
    }
  } catch {
    // Non-fatal: keep local stokvels if offline
  }

  const partial: Partial<PersistedAppState> = {
    updatedAt: cloudUpdatedAt,
    activeListId,
    ...(profileData
      ? {
          ownedCards: Array.isArray(profileData.ownedCards)
            ? (profileData.ownedCards as LoyaltyCardKey[])
            : undefined,
          costPerExtraStore:
            typeof profileData.costPerExtraStore === 'number'
              ? profileData.costPerExtraStore
              : 40,
          budget:
            typeof profileData.budget === 'number'
              ? profileData.budget
              : activeList?.budget ?? 1000,
          monthlyBudgetGoal:
            typeof profileData.monthlyBudgetGoal === 'number'
              ? profileData.monthlyBudgetGoal
              : 3500,
          language:
            typeof profileData.language === 'string'
              ? (profileData.language as PersistedAppState['language'])
              : 'en',
          theme:
            profileData.theme === 'dark' || profileData.theme === 'light'
              ? profileData.theme
              : 'light',
          familyCode:
            typeof profileData.familyCode === 'string'
              ? profileData.familyCode
              : null,
        }
      : {}),
    ...(savedLists.length > 0 ? {savedLists} : {}),
    ...(activeList
      ? {
          budget: activeList.budget,
          mode: activeList.mode,
          needs: activeList.needs,
          order: activeList.order,
          checkedIds: activeList.checkedIds,
          customItems: activeList.customItems,
        }
      : {}),
    ...(workspaceData
      ? {
          pantryItems: Array.isArray(workspaceData.pantryItems)
            ? (workspaceData.pantryItems as PersistedAppState['pantryItems'])
            : undefined,
          watchedItems: Array.isArray(workspaceData.watchedItems)
            ? (workspaceData.watchedItems as PersistedAppState['watchedItems'])
            : undefined,
          spendingHistory: Array.isArray(workspaceData.spendingHistory)
            ? (workspaceData.spendingHistory as PersistedAppState['spendingHistory'])
            : undefined,
          budgetConfig:
            workspaceData.budgetConfig && typeof workspaceData.budgetConfig === 'object'
              ? (workspaceData.budgetConfig as BudgetModeConfig)
              : undefined,
          budgetItemTiers:
            workspaceData.budgetItemTiers && typeof workspaceData.budgetItemTiers === 'object'
              ? (workspaceData.budgetItemTiers as Record<string, BudgetItemTier>)
              : undefined,
          rejectedBudgetSwapIds: Array.isArray(workspaceData.rejectedBudgetSwapIds)
            ? (workspaceData.rejectedBudgetSwapIds as string[])
            : undefined,
          acceptedBudgetSwapSavings:
            typeof workspaceData.acceptedBudgetSwapSavings === 'number'
              ? workspaceData.acceptedBudgetSwapSavings
              : undefined,
          receiptConsent: cloudReceiptConsent,
          ...(receiptSlips !== undefined ? {receiptSlips} : {}),
        }
      : {}),
    ...(stokvels !== undefined ? {stokvels} : {}),
  };

  return {partial, cloudUpdatedAt};
}

export async function saveUserProfileToCloud(
  uid: string,
  user: GoogleUser,
  state: PersistedAppState
): Promise<void> {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);

  const mutableFields = stripUndefined({
    ...(user.email ? {email: user.email.slice(0, 254)} : {}),
    ...(user.name ? {displayName: user.name.slice(0, 120)} : {}),
    ...(user.picture ? {photoURL: user.picture.slice(0, 512)} : {}),
    ownedCards: sanitizeCards(state.ownedCards),
    costPerExtraStore: Math.max(0, Math.min(500, Math.round(state.costPerExtraStore ?? 40))),
    activeListId: sanitizeId(state.activeListId, 'default-weekly'),
    budget: clampBudget(state.budget, 100000, 1000),
    monthlyBudgetGoal: clampBudget(state.monthlyBudgetGoal, 500000, 3500),
    language: state.language || 'en',
    theme: state.theme === 'dark' ? 'dark' : 'light',
    familyCode: sanitizeFamilyCode(state.familyCode),
  });

  try {
    const existing = await getDoc(ref);
    if (!existing.exists()) {
      await setDoc(ref, {
        uid,
        ...mutableFields,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        ...mutableFields,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveShoppingListToCloud(
  uid: string,
  list: SavedList
): Promise<void> {
  const listId = sanitizeId(list.id, 'default-weekly');
  const path = `users/${uid}/lists/${listId}`;
  const ref = doc(db, 'users', uid, 'lists', listId);

  const cappedOrder: Record<string, number> = {};
  for (const [k, v] of Object.entries(list.order || {}).slice(0, 120)) {
    if (typeof v === 'number' && v > 0) cappedOrder[k.slice(0, 80)] = v;
  }

  const mutableFields = stripUndefined({
    name: (list.name || 'Saved List').trim().slice(0, 80) || 'Saved List',
    budget: clampBudget(list.budget, 100000, 1000),
    mode: sanitizeShopMode(list.mode),
    needs: (list.needs || []).slice(0, 80),
    order: cappedOrder,
    checkedIds: (list.checkedIds || [])
      .slice(0, 120)
      .map((c) => String(c).slice(0, 128)),
    customItems: (list.customItems || []).slice(0, 80),
  });

  try {
    const existing = await getDoc(ref);
    if (!existing.exists()) {
      await setDoc(ref, {
        id: listId,
        ownerUid: uid,
        ...mutableFields,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        ...mutableFields,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteShoppingListFromCloud(
  uid: string,
  listId: string
): Promise<void> {
  const cleanId = sanitizeId(listId, 'default-weekly');
  const path = `users/${uid}/lists/${cleanId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'lists', cleanId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveWorkspaceToCloud(
  uid: string,
  state: PersistedAppState
): Promise<void> {
  const path = `users/${uid}/workspace/state`;
  const ref = doc(db, 'users', uid, 'workspace', 'state');
  const mutableFields = stripUndefined({
    pantryItems: (state.pantryItems || []).slice(0, 120),
    watchedItems: (state.watchedItems || []).slice(0, 60),
    spendingHistory: (state.spendingHistory || []).slice(0, 60),
    ...(state.budgetConfig ? {budgetConfig: state.budgetConfig} : {}),
    ...(state.budgetItemTiers ? {budgetItemTiers: state.budgetItemTiers} : {}),
    ...(Array.isArray(state.rejectedBudgetSwapIds)
      ? {rejectedBudgetSwapIds: state.rejectedBudgetSwapIds.slice(0, 120)}
      : {}),
    ...(typeof state.acceptedBudgetSwapSavings === 'number'
      ? {
          acceptedBudgetSwapSavings: Math.max(
            0,
            Math.min(100000, Math.round(state.acceptedBudgetSwapSavings * 100) / 100)
          ),
        }
      : {}),
    ...(state.receiptConsent ? {receiptConsent: state.receiptConsent} : {}),
  });

  try {
    const existing = await getDoc(ref);
    if (!existing.exists()) {
      await setDoc(ref, {
        ownerUid: uid,
        ...mutableFields,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        ...mutableFields,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function loadReceiptSlipsFromCloud(
  uid: string
): Promise<StoredReceiptSlip[]> {
  const path = `users/${uid}/receiptSlips`;
  try {
    const q = query(
      collection(db, 'users', uid, 'receiptSlips'),
      where('ownerUid', '==', uid)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const raw = d.data() as Record<string, unknown>;
        return {
          id: String(raw.id || d.id),
          store: String(raw.store || 'Unknown Store').slice(0, 60),
          date: String(raw.date || new Date().toISOString().slice(0, 10)).slice(0, 10),
          monthKey: String(raw.monthKey || '').slice(0, 7),
          lines: Array.isArray(raw.lines)
            ? (raw.lines as StoredReceiptSlip['lines'])
            : [],
          total: typeof raw.total === 'number' ? raw.total : 0,
          createdAt: toEpochMs(raw.createdAt, Date.now()),
        };
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveReceiptSlipToCloud(
  uid: string,
  slip: StoredReceiptSlip
): Promise<void> {
  const slipId = sanitizeId(slip.id, `slip-${Date.now()}`);
  const path = `users/${uid}/receiptSlips/${slipId}`;
  const ref = doc(db, 'users', uid, 'receiptSlips', slipId);
  const mutableFields = stripUndefined({
    store: String(slip.store || 'Unknown Store').trim().slice(0, 60) || 'Unknown Store',
    date: String(slip.date || new Date().toISOString().slice(0, 10)).slice(0, 10),
    monthKey: String(slip.monthKey || slip.date || new Date().toISOString().slice(0, 7)).slice(0, 7),
    lines: (slip.lines || []).slice(0, 150).map((line) => ({
      id: String(line.id || '').slice(0, 64),
      name: String(line.name || '').slice(0, 140),
      normalisedName: String(line.normalisedName || line.name || '').toLowerCase().slice(0, 140),
      qty: typeof line.qty === 'number' && line.qty > 0 ? line.qty : 1,
      unitPrice: typeof line.unitPrice === 'number' && line.unitPrice >= 0 ? line.unitPrice : 0,
      lineTotal: typeof line.lineTotal === 'number' && line.lineTotal >= 0 ? line.lineTotal : 0,
      ...(typeof line.confidenceFlag === 'boolean' ? {confidenceFlag: line.confidenceFlag} : {}),
      ...(typeof line.productId === 'string' && line.productId ? {productId: line.productId.slice(0, 128)} : {}),
      ...(typeof line.matchedProductName === 'string' && line.matchedProductName
        ? {matchedProductName: line.matchedProductName.slice(0, 140)}
        : {}),
      ...(line.unitMetric ? {unitMetric: line.unitMetric} : {}),
      ...(typeof line.unitAmount === 'number' ? {unitAmount: line.unitAmount} : {}),
    })),
    total: clampBudget(slip.total, 100000, 0),
  });

  try {
    const existing = await getDoc(ref);
    if (!existing.exists()) {
      await setDoc(ref, {
        id: slipId,
        ownerUid: uid,
        ...mutableFields,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        ...mutableFields,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteAllReceiptSlipsFromCloud(uid: string): Promise<void> {
  const path = `users/${uid}/receiptSlips`;
  try {
    const q = query(
      collection(db, 'users', uid, 'receiptSlips'),
      where('ownerUid', '==', uid)
    );
    const snap = await getDocs(q);
    for (const d of snap.docs) {
      await deleteDoc(d.ref);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function loadStokvelsFromCloud(uid: string): Promise<Stokvel[]> {
  const path = `users/${uid}/stokvels`;
  try {
    const q = query(
      collection(db, 'users', uid, 'stokvels'),
      where('ownerUid', '==', uid)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const raw = d.data() as Record<string, unknown>;
        return {
          id: String(raw.id || d.id),
          name: String(raw.name || 'Our Stokvel').slice(0, 80),
          type: raw.type === 'monthly' ? ('monthly' as const) : ('hamper' as const),
          members: Array.isArray(raw.members)
            ? (raw.members as Stokvel['members'])
            : [],
          monthlyContribution:
            typeof raw.monthlyContribution === 'number' ? raw.monthlyContribution : 0,
          ...(typeof raw.targetDate === 'string' ? {targetDate: raw.targetDate} : {}),
          ...(typeof raw.hamperTemplate === 'string'
            ? {hamperTemplate: raw.hamperTemplate as Stokvel['hamperTemplate']}
            : {}),
          sharedBulkBuy: Boolean(raw.sharedBulkBuy),
          hamperLines: Array.isArray(raw.hamperLines)
            ? (raw.hamperLines as Stokvel['hamperLines'])
            : [],
          ledger: Array.isArray(raw.ledger)
            ? (raw.ledger as Stokvel['ledger'])
            : [],
          createdAt:
            typeof raw.clientCreatedAt === 'number'
              ? raw.clientCreatedAt
              : toEpochMs(raw.createdAt, Date.now()),
        };
      })
      .sort((a, b) => b.createdAt - a.createdAt);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveStokvelToCloud(
  uid: string,
  stokvel: Stokvel
): Promise<void> {
  const stokvelId = sanitizeId(stokvel.id, `stokvel-${Date.now()}`);
  const path = `users/${uid}/stokvels/${stokvelId}`;
  const ref = doc(db, 'users', uid, 'stokvels', stokvelId);
  const cleanFirstName = (s: string, idx: number) =>
    String(s || '')
      .replace(/[0-9+@#()]/g, ' ')
      .trim()
      .split(/\s+/)[0]
      ?.slice(0, 32) || `Member ${idx + 1}`;

  const mutableFields = stripUndefined({
    name: String(stokvel.name || 'Our Stokvel').trim().slice(0, 80) || 'Our Stokvel',
    type: stokvel.type === 'monthly' ? 'monthly' : 'hamper',
    members: (stokvel.members || []).slice(0, 60).map((m, idx) =>
      stripUndefined({
        id: sanitizeId(m.id, `m-${idx + 1}`).slice(0, 64),
        firstName: cleanFirstName(m.firstName, idx),
        contributionOverride:
          typeof m.contributionOverride === 'number' &&
          Number.isFinite(m.contributionOverride) &&
          m.contributionOverride >= 0
            ? Math.round(m.contributionOverride * 100) / 100
            : undefined,
      })
    ),
    monthlyContribution: clampBudget(stokvel.monthlyContribution, 100000, 0),
    targetDate:
      typeof stokvel.targetDate === 'string' &&
      /^\d{4}-\d{2}-\d{2}$/.test(stokvel.targetDate)
        ? stokvel.targetDate
        : undefined,
    hamperTemplate: stokvel.hamperTemplate,
    sharedBulkBuy: Boolean(stokvel.sharedBulkBuy),
    hamperLines: (stokvel.hamperLines || []).slice(0, 80).map((line, idx) =>
      stripUndefined({
        id: sanitizeId(line.id, `hl-${idx + 1}`).slice(0, 64),
        query: String(line.query || '').trim().slice(0, 120),
        qtyPerHamper:
          typeof line.qtyPerHamper === 'number' && line.qtyPerHamper > 0
            ? Math.min(50, Math.round(line.qtyPerHamper))
            : 1,
        productId:
          typeof line.productId === 'string' && line.productId
            ? line.productId.slice(0, 128)
            : undefined,
      })
    ),
    ledger: (stokvel.ledger || []).slice(0, 1000).map((entry, idx) =>
      stripUndefined({
        id: sanitizeId(entry.id, `le-${idx + 1}`).slice(0, 80),
        memberId: String(entry.memberId || '').slice(0, 64),
        monthKey: String(entry.monthKey || '').slice(0, 7),
        amount:
          typeof entry.amount === 'number' && entry.amount >= 0
            ? Math.round(entry.amount * 100) / 100
            : 0,
        paidOn:
          typeof entry.paidOn === 'string' &&
          /^\d{4}-\d{2}-\d{2}$/.test(entry.paidOn)
            ? entry.paidOn
            : undefined,
      })
    ),
  });

  try {
    const existing = await getDoc(ref);
    if (!existing.exists()) {
      await setDoc(ref, {
        id: stokvelId,
        ownerUid: uid,
        ...mutableFields,
        clientCreatedAt:
          typeof stokvel.createdAt === 'number' && stokvel.createdAt >= 0
            ? stokvel.createdAt
            : Date.now(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        ...mutableFields,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteStokvelFromCloud(
  uid: string,
  stokvelId: string
): Promise<void> {
  const cleanId = sanitizeId(stokvelId, stokvelId);
  const path = `users/${uid}/stokvels/${cleanId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'stokvels', cleanId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function deleteAllStokvelsFromCloud(uid: string): Promise<void> {
  const path = `users/${uid}/stokvels`;
  try {
    const q = query(
      collection(db, 'users', uid, 'stokvels'),
      where('ownerUid', '==', uid)
    );
    const snap = await getDocs(q);
    for (const d of snap.docs) {
      await deleteDoc(d.ref);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function syncFullAccountToCloud(
  uid: string,
  user: GoogleUser,
  state: PersistedAppState
): Promise<void> {
  const lists = state.savedLists?.length
    ? state.savedLists
    : [
        {
          id: state.activeListId || 'default-weekly',
          name: 'Weekly Essentials',
          updatedAt: state.updatedAt || Date.now(),
          budget: state.budget,
          mode: state.mode,
          needs: state.needs,
          order: state.order,
          checkedIds: state.checkedIds,
          customItems: state.customItems,
        },
      ];

  const activeList =
    lists.find((l) => l.id === state.activeListId) || lists[0];

  await Promise.all([
    saveUserProfileToCloud(uid, user, state),
    saveShoppingListToCloud(uid, {
      ...activeList,
      budget: state.budget,
      mode: state.mode,
      needs: state.needs,
      order: state.order,
      checkedIds: state.checkedIds,
      customItems: state.customItems,
      updatedAt: Date.now(),
    }),
    saveWorkspaceToCloud(uid, state),
  ]);
}

export async function saveFamilyListToCloud(
  uid: string,
  record: FamilyListRecord
): Promise<FamilyListRecord> {
  const code = resolveFamilyCodeForSave(record.code, {isNew: false});
  const path = `familyLists/${code}`;
  const ref = doc(db, 'familyLists', code);

  const cappedOrder: Record<string, number> = {};
  for (const [k, v] of Object.entries(record.order || {}).slice(0, 120)) {
    if (typeof v === 'number' && v > 0) cappedOrder[k.slice(0, 80)] = v;
  }

  const mutableFields = stripUndefined({
    name: (record.name || 'Family Grocery List').trim().slice(0, 80),
    budget: clampBudget(record.budget, 100000, 1000),
    mode: sanitizeShopMode(record.mode),
    needs: (record.needs || []).slice(0, 80),
    order: cappedOrder,
    customItems: (record.customItems || []).slice(0, 80),
  });

  try {
    const existing = await getDoc(ref);
    if (!existing.exists()) {
      const validatedNewCode = resolveFamilyCodeForSave(code, {isNew: true});
      await setDoc(ref, {
        code: validatedNewCode,
        ownerUid: uid,
        ...mutableFields,
        memberUids: [uid],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return {
        ...record,
        code: validatedNewCode,
        ownerUid: uid,
        memberUids: [uid],
        updatedAt: Date.now(),
      };
    } else {
      const existingData = existing.data() as Record<string, unknown> | undefined;
      const existingOwner = existingData?.ownerUid;
      const hasMemberUids = Array.isArray(existingData?.memberUids);
      const existingMembers = hasMemberUids
        ? (existingData.memberUids as unknown[])
            .filter((v): v is string => typeof v === 'string' && v.length > 0)
            .slice(0, 12)
        : [];
      if (existingOwner === uid) {
        const nextMembers = hasMemberUids
          ? existingMembers.includes(uid)
            ? existingMembers
            : [uid, ...existingMembers].slice(0, 12)
          : [uid];
        await updateDoc(ref, {
          ...mutableFields,
          ...(!hasMemberUids ? {memberUids: nextMembers} : {}),
          updatedAt: serverTimestamp(),
        });
        return {
          ...record,
          code,
          ownerUid: uid,
          memberUids: nextMembers,
          updatedAt: Date.now(),
        };
      } else {
        if (!hasMemberUids) {
          throw new Error(
            'This legacy family list needs its owner to open it once before members can edit.'
          );
        }
        if (!existingMembers.includes(uid)) {
          await updateDoc(ref, {
            memberUids: [...existingMembers.slice(0, 11), uid],
            updatedAt: serverTimestamp(),
          });
        }
        const {name: _omitName, ...collabFields} = mutableFields;
        await updateDoc(ref, {
          ...collabFields,
          updatedAt: serverTimestamp(),
        });
        return {
          ...record,
          code,
          ownerUid: typeof existingOwner === 'string' ? existingOwner : undefined,
          memberUids: existingMembers.includes(uid)
            ? existingMembers
            : [...existingMembers.slice(0, 11), uid],
          updatedAt: Date.now(),
        };
      }
    }
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('New family lists must use') ||
        error.message.includes('Invalid family list code') ||
        error.message.includes('legacy family list needs its owner'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function loadFamilyListFromCloud(
  rawCode: string
): Promise<FamilyListRecord | null> {
  const code = sanitizeFamilyCode(rawCode);
  if (!code) return null;
  const path = `familyLists/${code}`;
  try {
    const ref = doc(db, 'familyLists', code);
    const snap = await getDoc(ref);
    if (!snap.exists()) return null;
    const raw = snap.data() as Record<string, unknown>;
    const ownerUid = typeof raw.ownerUid === 'string' ? raw.ownerUid : undefined;
    let memberUids = Array.isArray(raw.memberUids)
      ? raw.memberUids.filter((v): v is string => typeof v === 'string' && v.length > 0)
      : undefined;

    const currentUid = auth.currentUser?.uid;
    if (currentUid && ownerUid === currentUid && !Array.isArray(raw.memberUids)) {
      memberUids = [currentUid];
      try {
        await updateDoc(ref, {
          memberUids: [currentUid],
          updatedAt: serverTimestamp(),
        });
      } catch {
        // Non-fatal: keep returning the loaded record if offline
      }
    }

    return {
      code: String(raw.code || code),
      name: String(raw.name || 'Family Grocery List'),
      updatedAt: toEpochMs(raw.updatedAt, Date.now()),
      budget: typeof raw.budget === 'number' ? raw.budget : 1000,
      mode: sanitizeShopMode(raw.mode),
      needs: Array.isArray(raw.needs)
        ? (raw.needs as FamilyListRecord['needs'])
        : [],
      order:
        raw.order && typeof raw.order === 'object'
          ? (raw.order as FamilyListRecord['order'])
          : {},
      customItems: Array.isArray(raw.customItems)
        ? (raw.customItems as FamilyListRecord['customItems'])
        : [],
      ownerUid,
      memberUids,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function deleteUserAccountAndData(uid: string): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser || currentUser.uid !== uid) {
    throw new Error('Please sign in again before deleting your account.');
  }

  const listsPath = `users/${uid}/lists`;
  try {
    const listsQ = query(
      collection(db, 'users', uid, 'lists'),
      where('ownerUid', '==', uid)
    );
    const snap = await getDocs(listsQ);
    for (const d of snap.docs) {
      await deleteDoc(d.ref);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, listsPath);
  }

  try {
    await deleteAllReceiptSlipsFromCloud(uid);
  } catch {
    // Non-fatal if user never synced receipt slips
  }

  try {
    await deleteAllStokvelsFromCloud(uid);
  } catch {
    // Non-fatal if user never synced stokvels
  }

  const workspacePath = `users/${uid}/workspace/state`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'workspace', 'state'));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, workspacePath);
  }

  const profilePath = `users/${uid}`;
  try {
    await deleteDoc(doc(db, 'users', uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, profilePath);
  }

  try {
    await deleteUser(currentUser);
  } catch (err) {
    const code =
      err && typeof err === 'object' && 'code' in err
        ? String((err as {code?: unknown}).code || '')
        : '';
    if (code === 'auth/requires-recent-login') {
      await reauthenticateWithPopup(
        currentUser,
        googleProvider,
        browserPopupRedirectResolver
      );
      await deleteUser(currentUser);
      return;
    }
    throw err;
  }
}

export type TechWaitlistCategoryKey =
  | 'appliances'
  | 'phones'
  | 'laptops'
  | 'pc'
  | 'tv_audio'
  | 'gaming';

export const TECH_WAITLIST_CATEGORY_KEYS: readonly TechWaitlistCategoryKey[] = [
  'appliances',
  'phones',
  'laptops',
  'pc',
  'tv_audio',
  'gaming',
] as const;

export const TECH_WAITLIST_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const TECH_WAITLIST_STORE_MAX_LEN = 80;

export interface TechWaitlistEntry {
  uid: string;
  appKey: 'savetechcache-za';
  email: string;
  categories: TechWaitlistCategoryKey[];
  suggestedStore?: string;
  createdAtMs: number;
  updatedAtMs: number;
}

function sanitizeWaitlistCategories(
  categories: readonly string[]
): TechWaitlistCategoryKey[] {
  const allowed = new Set<string>(TECH_WAITLIST_CATEGORY_KEYS);
  const out: TechWaitlistCategoryKey[] = [];
  for (const c of categories) {
    if (allowed.has(c) && !out.includes(c as TechWaitlistCategoryKey)) {
      out.push(c as TechWaitlistCategoryKey);
    }
    if (out.length >= 6) break;
  }
  return out;
}

function parseWaitlistDoc(
  uid: string,
  data: Record<string, unknown>
): TechWaitlistEntry {
  const createdAt =
    data.createdAt instanceof Timestamp ? data.createdAt.toMillis() : Date.now();
  const updatedAt =
    data.updatedAt instanceof Timestamp ? data.updatedAt.toMillis() : createdAt;
  const rawStore =
    typeof data.suggestedStore === 'string'
      ? data.suggestedStore.trim().slice(0, TECH_WAITLIST_STORE_MAX_LEN)
      : '';
  return {
    uid: typeof data.uid === 'string' ? data.uid : uid,
    appKey: 'savetechcache-za',
    email: typeof data.email === 'string' ? data.email : '',
    categories: Array.isArray(data.categories)
      ? sanitizeWaitlistCategories(
          data.categories.filter((v): v is string => typeof v === 'string')
        )
      : [],
    ...(rawStore ? {suggestedStore: rawStore} : {}),
    createdAtMs: createdAt,
    updatedAtMs: updatedAt,
  };
}

export async function getMyTechWaitlistEntry(
  uid: string
): Promise<TechWaitlistEntry | null> {
  const path = `techWaitlist/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'techWaitlist', uid));
    if (!snap.exists()) return null;
    return parseWaitlistDoc(uid, snap.data() as Record<string, unknown>);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveTechWaitlistEntry(
  uid: string,
  input: {
    email: string;
    categories: TechWaitlistCategoryKey[];
    suggestedStore?: string;
  }
): Promise<TechWaitlistEntry> {
  const cleanEmail = input.email.trim().toLowerCase().slice(0, 254);
  if (cleanEmail.length < 5 || !TECH_WAITLIST_EMAIL_RE.test(cleanEmail)) {
    throw new Error('Please enter a valid email address.');
  }
  const cleanCategories = sanitizeWaitlistCategories(input.categories);
  const cleanStore = (input.suggestedStore || '')
    .trim()
    .slice(0, TECH_WAITLIST_STORE_MAX_LEN);

  const ref = doc(db, 'techWaitlist', uid);
  const path = `techWaitlist/${uid}`;
  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await updateDoc(ref, {
        email: cleanEmail,
        categories: cleanCategories,
        suggestedStore: cleanStore,
        updatedAt: serverTimestamp(),
      });
      const existingData = existingSnap.data() as Record<string, unknown>;
      const createdAtMs =
        existingData.createdAt instanceof Timestamp
          ? existingData.createdAt.toMillis()
          : Date.now();
      return {
        uid,
        appKey: 'savetechcache-za',
        email: cleanEmail,
        categories: cleanCategories,
        ...(cleanStore ? {suggestedStore: cleanStore} : {}),
        createdAtMs,
        updatedAtMs: Date.now(),
      };
    }

    await setDoc(ref, {
      uid,
      appKey: 'savetechcache-za',
      email: cleanEmail,
      categories: cleanCategories,
      ...(cleanStore ? {suggestedStore: cleanStore} : {}),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const now = Date.now();
    return {
      uid,
      appKey: 'savetechcache-za',
      email: cleanEmail,
      categories: cleanCategories,
      ...(cleanStore ? {suggestedStore: cleanStore} : {}),
      createdAtMs: now,
      updatedAtMs: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function removeTechWaitlistEntry(uid: string): Promise<void> {
  const path = `techWaitlist/${uid}`;
  try {
    await deleteDoc(doc(db, 'techWaitlist', uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function listTechWaitlistEntries(
  maxRows = 200
): Promise<TechWaitlistEntry[]> {
  const path = 'techWaitlist';
  try {
    const q = query(collection(db, 'techWaitlist'), limit(maxRows));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => parseWaitlistDoc(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveFeedbackToCloud(
  uid: string,
  input: {
    id?: string;
    category: FeedbackCategory;
    page: AppView;
    summary: string;
    details: string;
    contact?: string;
  }
): Promise<string> {
  const safeId =
    input.id && /^[a-zA-Z0-9_-]{1,128}$/.test(input.id)
      ? input.id
      : `fb-${Date.now().toString(36)}`;
  const cleanSummary = (input.summary.trim() || input.details.trim() || 'Feedback report').slice(0, 140);
  const cleanDetails = input.details.trim().slice(0, 2000);
  const cleanContact = (input.contact || '').trim().slice(0, 140);
  const path = `feedback/${safeId}`;
  try {
    await setDoc(doc(db, 'feedback', safeId), {
      id: safeId,
      uid,
      category: input.category,
      page: input.page,
      summary: cleanSummary,
      details: cleanDetails,
      ...(cleanContact ? {contact: cleanContact} : {}),
      createdAt: serverTimestamp(),
    });
    return safeId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function loadProductPriceConfirmations(
  productKey: string
): Promise<Array<{
  id: string;
  store: import('../types/grocery').ShopKey;
  productKey: string;
  price: number;
  sameAsListed: boolean;
  timestampMs: number;
}>> {
  const cleanKey = productKey.trim().toLowerCase();
  if (!/^[a-z0-9_-]{3,120}$/.test(cleanKey)) return [];
  try {
    const q = query(
      collection(db, 'priceConfirmations'),
      where('productKey', '==', cleanKey),
      limit(30)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data() as Record<string, unknown>;
        const ts = data.timestamp;
        const timestampMs =
          ts instanceof Timestamp
            ? ts.toMillis()
            : typeof ts === 'number'
              ? ts
              : 0;
        return {
          id: d.id,
          store: String(data.store || '') as import('../types/grocery').ShopKey,
          productKey: String(data.productKey || ''),
          price: Number(data.price),
          sameAsListed: Boolean(data.sameAsListed),
          timestampMs,
        };
      })
      .filter((r) => Number.isFinite(r.price) && r.price > 0 && r.timestampMs > 0);
  } catch {
    return [];
  }
}

export async function submitPriceConfirmation(input: {
  uid: string;
  store: import('../types/grocery').ShopKey;
  productKey: string;
  price: number;
  sameAsListed: boolean;
}): Promise<{id: string; quotaUsed: number}> {
  const cleanKey = input.productKey.trim().toLowerCase();
  if (!/^[a-z0-9_-]{3,120}$/.test(cleanKey)) {
    throw new Error('Invalid product key.');
  }
  const roundedPrice = Math.round(input.price * 100) / 100;
  if (!Number.isFinite(roundedPrice) || roundedPrice <= 0 || roundedPrice > 100_000) {
    throw new Error('Enter a valid price in Rand.');
  }

  const dayKey = new Date().toISOString().slice(0, 10);
  const quotaRef = doc(db, 'users', input.uid, 'priceCheckQuota', dayKey);
  const quotaSnap = await getDoc(quotaRef);
  const currentCount = quotaSnap.exists() ? Number(quotaSnap.data().count || 0) : 0;
  if (currentCount >= 10) {
    throw new Error('Daily limit reached (10 price checks per day). Thanks for helping!');
  }

  const randSuffix =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 12)
      : Math.random().toString(36).slice(2, 14);
  const confirmId = `pc-${Date.now().toString(36)}-${randSuffix}`;
  const confirmRef = doc(db, 'priceConfirmations', confirmId);

  const batch = writeBatch(db);
  // Anonymous record: strictly NO uid, email, displayName, or personal data.
  batch.set(confirmRef, {
    store: input.store,
    productKey: cleanKey,
    price: roundedPrice,
    sameAsListed: input.sameAsListed,
    timestamp: serverTimestamp(),
  });
  batch.set(quotaRef, {
    day: dayKey,
    count: currentCount + 1,
    updatedAt: serverTimestamp(),
  });
  await batch.commit();

  return {id: confirmId, quotaUsed: currentCount + 1};
}

const VIEWED_ITEMS_SESSION_KEY = 'gb_viewed_items_v1';
const itemViewCache = new Map<string, number>();

function readSessionViewedIds(): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = window.sessionStorage.getItem(VIEWED_ITEMS_SESSION_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.filter((v): v is string => typeof v === 'string')) : new Set();
  } catch {
    return new Set();
  }
}

function markSessionViewed(productId: string): void {
  if (typeof window === 'undefined') return;
  try {
    const set = readSessionViewedIds();
    set.add(productId);
    const trimmed = Array.from(set).slice(-300);
    window.sessionStorage.setItem(VIEWED_ITEMS_SESSION_KEY, JSON.stringify(trimmed));
  } catch {
    // Ignore sessionStorage limits
  }
}

export function formatItemViews(count: number): string {
  if (!Number.isFinite(count) || count < 0) return '0';
  if (count >= 1_000_000) return `${(count / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (count >= 1_000) return `${(count / 1_000).toFixed(1).replace(/\.0$/, '')}k`;
  return String(Math.floor(count));
}

export async function recordAndGetItemViews(rawProductId: string): Promise<number | null> {
  const productId = sanitizeId(rawProductId, '');
  if (!productId || !/^[a-zA-Z0-9_-]{1,128}$/.test(productId)) return null;

  const alreadyViewedThisSession = readSessionViewedIds().has(productId);
  const cached = itemViewCache.get(productId);
  if (alreadyViewedThisSession && typeof cached === 'number') {
    return cached;
  }

  const ref = doc(db, 'itemViews', productId);
  try {
    const snap = await getDoc(ref);
    const currentViews =
      snap.exists() && typeof snap.data()?.views === 'number'
        ? Math.max(0, Math.floor(snap.data().views))
        : 0;

    if (alreadyViewedThisSession) {
      if (currentViews > 0) itemViewCache.set(productId, currentViews);
      return currentViews > 0 ? currentViews : null;
    }

    markSessionViewed(productId);
    if (!snap.exists()) {
      await setDoc(ref, {
        productId,
        views: 1,
        updatedAt: serverTimestamp(),
      });
      itemViewCache.set(productId, 1);
      return 1;
    }

    await updateDoc(ref, {
      views: increment(1),
      updatedAt: serverTimestamp(),
    });
    const nextViews = currentViews + 1;
    itemViewCache.set(productId, nextViews);
    return nextViews;
  } catch {
    // Graceful fallback when offline or before rules are deployed
    return typeof cached === 'number' ? cached : null;
  }
}
