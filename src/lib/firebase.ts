import {initializeApp} from 'firebase/app';
import {
  GoogleAuthProvider,
  browserLocalPersistence,
  browserPopupRedirectResolver,
  browserSessionPersistence,
  deleteUser,
  getAuth,
  indexedDBLocalPersistence,
  initializeAuth,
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
  initializeFirestore,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  canAttemptFirestoreConnectionCheck,
  isFirebaseAuthHandlerHtml,
  isTransientFirestoreOfflineError,
  shouldProbeSameOriginAuthDomain,
} from './authHelpers';
import type {GoogleUser} from './google';
import type {PersistedAppState} from './offlineDb';
import type {
  FamilyListRecord,
  LoyaltyCardKey,
  PriceDropSubscription,
  SavedList,
  ShopKey,
  ShopMode,
} from '../types/grocery';

export const app = initializeApp(firebaseConfig);
export const db =
  typeof window !== 'undefined'
    ? initializeFirestore(
        app,
        {experimentalAutoDetectLongPolling: true},
        firebaseConfig.firestoreDatabaseId
      )
    : getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth =
  typeof window !== 'undefined'
    ? initializeAuth(app, {
        persistence: [
          indexedDBLocalPersistence,
          browserLocalPersistence,
          browserSessionPersistence,
        ],
      })
    : getAuth(app);

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({prompt: 'select_account'});

let authDomainProbePromise: Promise<void> | null = null;

export function ensureAuthDomainPrepared(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  if (authDomainProbePromise) return authDomainProbePromise;

  authDomainProbePromise = (async () => {
    const {hostname, protocol, host} = window.location;
    if (!shouldProbeSameOriginAuthDomain(hostname, protocol)) {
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
        const text = await res.text();
        if (isFirebaseAuthHandlerHtml(text)) {
          (auth.config as {authDomain?: string}).authDomain = host;
        }
      } finally {
        window.clearTimeout(timeout);
      }
    } catch {
      // Static hosting or offline: keep firebaseConfig.authDomain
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

function canProbeFirestoreNow(): boolean {
  return canAttemptFirestoreConnectionCheck({
    onLine: typeof navigator !== 'undefined' ? navigator.onLine : true,
    visibilityState:
      typeof document !== 'undefined' ? document.visibilityState : 'visible',
  });
}

export async function testConnection(): Promise<void> {
  if (!canProbeFirestoreNow()) {
    return;
  }
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (isTransientFirestoreOfflineError(error)) {
      await new Promise((resolve) => setTimeout(resolve, 1500));
      if (!canProbeFirestoreNow()) {
        return;
      }
      try {
        await getDocFromServer(doc(db, 'test', 'connection'));
      } catch (retryError) {
        if (isTransientFirestoreOfflineError(retryError)) {
          console.error('Please check your Firebase configuration.');
        }
      }
    }
  }
}

function scheduleInitialConnectionTest(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    void testConnection();
    return;
  }

  let started = false;
  const runWhenReady = () => {
    if (started || !canProbeFirestoreNow()) return;
    started = true;
    window.removeEventListener('load', scheduleAfterLoad);
    document.removeEventListener('visibilitychange', runWhenReady);
    window.removeEventListener('online', runWhenReady);
    window.setTimeout(() => {
      if (canProbeFirestoreNow()) {
        void testConnection();
      }
    }, 150);
  };

  const scheduleAfterLoad = () => {
    if (canProbeFirestoreNow()) {
      runWhenReady();
    }
  };

  if (document.readyState === 'complete') {
    scheduleAfterLoad();
  } else {
    window.addEventListener('load', scheduleAfterLoad, {once: true});
  }

  if (!started) {
    document.addEventListener('visibilitychange', runWhenReady);
    window.addEventListener('online', runWhenReady);
  }
}

scheduleInitialConnectionTest();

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

function sanitizeFamilyCode(code: string | null | undefined): string | null {
  if (!code) return null;
  const cleaned = code
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '')
    .slice(0, 16);
  return cleaned.length >= 4 ? cleaned : null;
}

const VALID_CARDS = new Set<LoyaltyCardKey>([
  'xtra',
  'smart_shopper',
  'wrewards',
  'mcard',
]);

const VALID_SHOP_MODES = new Set<ShopMode>([
  'mix',
  'checkers',
  'pnp',
  'shoprite',
  'woolworths',
  'makro',
]);

function sanitizeShopMode(mode: unknown): ShopMode {
  return typeof mode === 'string' && VALID_SHOP_MODES.has(mode as ShopMode)
    ? (mode as ShopMode)
    : 'mix';
}

function sanitizeCards(cards: LoyaltyCardKey[] | undefined): LoyaltyCardKey[] {
  if (!Array.isArray(cards)) return ['xtra', 'smart_shopper', 'wrewards', 'mcard'];
  return Array.from(new Set(cards.filter((c) => VALID_CARDS.has(c)))).slice(0, 4);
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
        }
      : {}),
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
  const code = sanitizeFamilyCode(record.code) || 'FAM-HOME';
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
      await setDoc(ref, {
        code,
        ownerUid: uid,
        ...mutableFields,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const existingOwner = existing.data()?.ownerUid;
      if (existingOwner === uid) {
        await updateDoc(ref, {
          ...mutableFields,
          updatedAt: serverTimestamp(),
        });
      } else {
        const {name: _omitName, ...collabFields} = mutableFields;
        await updateDoc(ref, {
          ...collabFields,
          updatedAt: serverTimestamp(),
        });
      }
    }
    return {...record, code, updatedAt: Date.now()};
  } catch (error) {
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
    const snap = await getDoc(doc(db, 'familyLists', code));
    if (!snap.exists()) return null;
    const raw = snap.data() as Record<string, unknown>;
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

  const workspacePath = `users/${uid}/workspace/state`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'workspace', 'state'));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, workspacePath);
  }

  const priceAlertsPath = `users/${uid}/priceAlerts`;
  try {
    const alertsQ = query(
      collection(db, 'users', uid, 'priceAlerts'),
      where('ownerUid', '==', uid),
      limit(60)
    );
    const alertsSnap = await getDocs(alertsQ);
    for (const d of alertsSnap.docs) {
      await deleteDoc(d.ref);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, priceAlertsPath);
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

const VALID_ALERT_STORES = new Set<ShopKey>([
  'checkers',
  'pnp',
  'shoprite',
  'woolworths',
  'makro',
]);

function sanitizeAlertStore(store: unknown): ShopKey {
  return typeof store === 'string' && VALID_ALERT_STORES.has(store as ShopKey)
    ? (store as ShopKey)
    : 'pnp';
}

function clampPositivePrice(value: unknown, fallback = 1): number {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return fallback;
  return Math.max(0.01, Math.min(100000, Math.round(num * 100) / 100));
}

export async function loadUserPriceAlerts(
  uid: string
): Promise<PriceDropSubscription[]> {
  const path = `users/${uid}/priceAlerts`;
  try {
    const q = query(
      collection(db, 'users', uid, 'priceAlerts'),
      where('ownerUid', '==', uid),
      limit(60)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const raw = d.data() as Record<string, unknown>;
      const updatedAt = toEpochMs(raw.updatedAt, Date.now());
      const createdAt = toEpochMs(raw.createdAt, updatedAt);
      return {
        id: String(raw.id || d.id),
        productId: String(raw.productId || d.id),
        productName: String(raw.productName || 'Tracked Special'),
        store: sanitizeAlertStore(raw.store),
        targetPrice: clampPositivePrice(raw.targetPrice, 10),
        currentPrice: clampPositivePrice(raw.currentPrice, 10),
        enabled: raw.enabled !== false,
        pushSubscribed: Boolean(raw.pushSubscribed),
        ...(typeof raw.pushEndpoint === 'string' && raw.pushEndpoint
          ? {pushEndpoint: raw.pushEndpoint}
          : {}),
        ...(typeof raw.lastNotifiedPrice === 'number'
          ? {lastNotifiedPrice: raw.lastNotifiedPrice}
          : {}),
        createdAt,
        updatedAt,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function savePriceAlertToCloud(
  uid: string,
  alert: PriceDropSubscription
): Promise<void> {
  const alertId = sanitizeId(alert.id || alert.productId, 'alert-item');
  const path = `users/${uid}/priceAlerts/${alertId}`;
  const ref = doc(db, 'users', uid, 'priceAlerts', alertId);

  const mutableFields = stripUndefined({
    productName: (alert.productName || 'Tracked Special').trim().slice(0, 160) || 'Tracked Special',
    store: sanitizeAlertStore(alert.store),
    targetPrice: clampPositivePrice(alert.targetPrice, 10),
    currentPrice: clampPositivePrice(alert.currentPrice, 10),
    enabled: Boolean(alert.enabled),
    pushSubscribed: Boolean(alert.pushSubscribed),
    ...(alert.pushEndpoint
      ? {pushEndpoint: String(alert.pushEndpoint).slice(0, 512)}
      : {}),
    ...(typeof alert.lastNotifiedPrice === 'number' &&
    Number.isFinite(alert.lastNotifiedPrice) &&
    alert.lastNotifiedPrice >= 0
      ? {
          lastNotifiedPrice: Math.min(
            100000,
            Math.round(alert.lastNotifiedPrice * 100) / 100
          ),
        }
      : {}),
  });

  try {
    const existing = await getDoc(ref);
    if (!existing.exists()) {
      await setDoc(ref, {
        id: alertId,
        ownerUid: uid,
        productId: String(alert.productId || alertId).slice(0, 128),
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

export async function deletePriceAlertFromCloud(
  uid: string,
  alertIdOrProductId: string
): Promise<void> {
  const alertId = sanitizeId(alertIdOrProductId, 'alert-item');
  const path = `users/${uid}/priceAlerts/${alertId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'priceAlerts', alertId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

