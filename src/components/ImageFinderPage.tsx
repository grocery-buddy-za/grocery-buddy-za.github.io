import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  Image as ImageIcon,
  Lock,
  LogOut,
  Pause,
  Play,
  RefreshCw,
  ScanSearch,
  Search,
  ShieldCheck,
  Sparkles,
  Upload,
  XCircle,
} from 'lucide-react';
import {apiUrl} from '../lib/api';
import {auth} from '../lib/firebase';
import {hideBrokenImage} from '../lib/imgUrl';
import {
  buildFoundExportPayload,
  buildMissingExportPayload,
  calculateRetryDelayMs,
  DEFAULT_BATCH_DELAY_MS,
  DEFAULT_BATCH_SIZE,
  DETECT_CONCURRENCY,
  isHttpOrHttpsUrl,
  isRejectedImageUrl,
  runWithConcurrency,
  testImageInBrowser,
  type ImageFinderConfidence,
  type ImageFinderFoundEntry,
  type ImageFinderMissingEntry,
  type ImageFinderPersistedState,
  type ImageFinderProduct,
  type ImageFinderScanEntry,
  type ImageFinderSource,
} from '../lib/imageFinder';
import type {ShopKey} from '../types/grocery';

const LOCAL_BACKUP_KEY = 'gbza_image_finder_cache_v1';
const PAGE_SIZE = 50;
const MAX_RATE_LIMIT_RETRIES = 4;

const STORE_OPTIONS: Array<{key: 'all' | ShopKey; label: string}> = [
  {key: 'all', label: 'All stores'},
  {key: 'checkers', label: 'Checkers'},
  {key: 'pnp', label: 'Pick n Pay'},
  {key: 'shoprite', label: 'Shoprite'},
  {key: 'spar', label: 'SPAR'},
  {key: 'woolworths', label: 'Woolworths'},
  {key: 'makro', label: 'Makro'},
  {key: 'dischem', label: 'Dis-Chem'},
  {key: 'clicks', label: 'Clicks'},
  {key: 'takealot', label: 'Takealot'},
];

const SOURCE_LABELS: Record<ImageFinderSource, string> = {
  'original-no-referrer': '2a · Original (no-referrer)',
  'store-og-image': '2b · Store og:image',
  'gemini-search': '2c · Gemini Search',
  'open-food-facts': '2d · Open Food Facts',
  'sa-retailer-search': '2e · Other SA Retailer',
};

interface AuthStatus {
  envConfigured: boolean;
  claimed: boolean;
  needsClaim: boolean;
  adminEmailHint: string;
  geminiConfigured: boolean;
}

interface ProductsResponse {
  updated: string;
  totalCatalogue: number;
  totalWithoutUrl: number;
  storeCounts: Record<string, number>;
  matchedCount: number;
  products: ImageFinderProduct[];
}

interface StepConfig {
  step2a: boolean;
  step2b: boolean;
  step2c: boolean;
  step2d: boolean;
  step2e: boolean;
  requireDirectExtension: boolean;
  skipCachedMissing: boolean;
}

type TableTab = 'queue' | 'found' | 'missing' | 'all';

class RateLimitError extends Error {
  retryAfter: string | null;
  constructor(message: string, retryAfter: string | null = null) {
    super(message);
    this.name = 'RateLimitError';
    this.retryAfter = retryAfter;
  }
}

class AuthExpiredError extends Error {
  constructor(message = 'Admin session expired. Please sign in again.') {
    super(message);
    this.name = 'AuthExpiredError';
  }
}

function downloadJsonFile(filename: string, data: unknown) {
  const blob = new Blob([JSON.stringify(data, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function sleepAbortable(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0 || signal?.aborted) return Promise.resolve();
  return new Promise((resolve) => {
    const timer = window.setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      window.clearTimeout(timer);
      resolve();
    };
    signal?.addEventListener('abort', onAbort, {once: true});
  });
}

function readLocalBackup(): Partial<ImageFinderPersistedState> | null {
  try {
    const raw = window.localStorage.getItem(LOCAL_BACKUP_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ImageFinderPersistedState>;
    if (!parsed || typeof parsed !== 'object') return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeLocalBackup(
  found: Record<string, ImageFinderFoundEntry>,
  missing: Record<string, ImageFinderMissingEntry>
) {
  try {
    // Store only found/missing maps (never auth tokens)
    const compact = JSON.stringify({
      version: 1,
      updatedAt: new Date().toISOString(),
      found,
      missing,
    });
    if (compact.length < 4_500_000) {
      window.localStorage.setItem(LOCAL_BACKUP_KEY, compact);
    }
  } catch {
    // Ignore quota limits; server JSON cache is primary
  }
}

function confidenceBadgeClass(confidence: ImageFinderConfidence): string {
  if (confidence === 'high') {
    return 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300';
  }
  if (confidence === 'medium') {
    return 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300';
  }
  return 'bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300';
}

export function ImageFinderPage() {
  // Admin token is held strictly in React memory (never written to localStorage/sessionStorage)
  const [authToken, setAuthToken] = useState<string | null>(null);
  const authTokenRef = useRef<string | null>(null);
  const [authMode, setAuthMode] = useState<'none' | 'firebase' | 'passcode'>('none');
  const [authStatus, setAuthStatus] = useState<AuthStatus | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [passcodeInput, setPasscodeInput] = useState('');
  const [confirmPasscodeInput, setConfirmPasscodeInput] = useState('');
  const [submittingAuth, setSubmittingAuth] = useState(false);

  // Catalogue & persisted cache state
  const [products, setProducts] = useState<ImageFinderProduct[]>([]);
  const [totalCatalogue, setTotalCatalogue] = useState(0);
  const [catalogueUpdated, setCatalogueUpdated] = useState('');
  const [storeCounts, setStoreCounts] = useState<Record<string, number>>({});
  const [loadingData, setLoadingData] = useState(false);
  const [banner, setBanner] = useState<{
    kind: 'info' | 'success' | 'warn' | 'error';
    text: string;
  } | null>(null);

  const [foundMap, setFoundMap] = useState<Record<string, ImageFinderFoundEntry>>({});
  const [missingMap, setMissingMap] = useState<Record<string, ImageFinderMissingEntry>>({});
  const [scanMap, setScanMap] = useState<Record<string, ImageFinderScanEntry>>({});
  const [lastSavedAt, setLastSavedAt] = useState<string>('');

  const foundRef = useRef(foundMap);
  const missingRef = useRef(missingMap);
  const scanRef = useRef(scanMap);
  useEffect(() => {
    foundRef.current = foundMap;
  }, [foundMap]);
  useEffect(() => {
    missingRef.current = missingMap;
  }, [missingMap]);
  useEffect(() => {
    scanRef.current = scanMap;
  }, [scanMap]);

  // Filters & pagination
  const [storeFilter, setStoreFilter] = useState<'all' | ShopKey>('all');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [activeTab, setActiveTab] = useState<TableTab>('queue');
  const [page, setPage] = useState(1);

  // Runner config
  const [batchSize, setBatchSize] = useState(DEFAULT_BATCH_SIZE);
  const [batchDelayMs, setBatchDelayMs] = useState(DEFAULT_BATCH_DELAY_MS);
  const [steps, setSteps] = useState<StepConfig>({
    step2a: true,
    step2b: true,
    step2c: true,
    step2d: true,
    step2e: true,
    requireDirectExtension: false,
    skipCachedMissing: true,
  });

  // Live run state
  const [detectRunning, setDetectRunning] = useState(false);
  const [detectProgress, setDetectProgress] = useState({done: 0, total: 0, ok: 0, broken: 0, noUrl: 0});
  const [finderRunning, setFinderRunning] = useState(false);
  const [finderPaused, setFinderPaused] = useState(false);
  const [rateLimitWaitSec, setRateLimitWaitSec] = useState(0);
  const [activeIds, setActiveIds] = useState<Record<string, string>>({});
  const [sessionStats, setSessionStats] = useState({
    processed: 0,
    total: 0,
    found: 0,
    notFound: 0,
  });

  const abortRef = useRef<AbortController | null>(null);
  const pausedRef = useRef(false);
  const importInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    authTokenRef.current = authToken;
  }, [authToken]);

  useEffect(() => {
    const t = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim().toLowerCase());
      setPage(1);
    }, 200);
    return () => window.clearTimeout(t);
  }, [searchInput]);

  useEffect(() => {
    setPage(1);
  }, [storeFilter, activeTab]);

  // Helper for authenticated JSON requests
  const adminFetchJson = useCallback(
    async <T,>(
      path: string,
      opts: {
        method?: 'GET' | 'POST';
        body?: unknown;
        signal?: AbortSignal;
        tokenOverride?: string;
      } = {}
    ): Promise<T> => {
      let token = opts.tokenOverride ?? authTokenRef.current;
      if (authMode === 'firebase' && auth.currentUser) {
        try {
          token = await auth.currentUser.getIdToken();
          authTokenRef.current = token;
        } catch {
          // fall back to current in-memory token
        }
      }
      const res = await fetch(apiUrl(`/api/admin/image-finder${path}`), {
        method: opts.method || 'GET',
        signal: opts.signal,
        headers: {
          ...(opts.body !== undefined ? {'Content-Type': 'application/json'} : {}),
          ...(token ? {Authorization: `Bearer ${token}`} : {}),
        },
        ...(opts.body !== undefined ? {body: JSON.stringify(opts.body)} : {}),
      });

      if (res.status === 401) {
        setAuthToken(null);
        authTokenRef.current = null;
        setAuthMode('none');
        throw new AuthExpiredError();
      }
      if (res.status === 429) {
        const retryAfter = res.headers.get('retry-after');
        let msg = 'Rate limit reached (429).';
        try {
          const j = (await res.json()) as {error?: string};
          if (j?.error) msg = j.error;
        } catch {
          // ignore
        }
        throw new RateLimitError(msg, retryAfter);
      }

      const text = await res.text();
      let data = {} as T & {error?: string};
      try {
        data = JSON.parse(text || '{}') as T & {error?: string};
      } catch {
        throw new Error(`Unexpected response (${res.status}).`);
      }
      if (!res.ok) {
        throw new Error(data.error || `Request failed (${res.status}).`);
      }
      return data;
    },
    [authMode]
  );

  // Check server auth status + auto-authenticate if already signed into Firebase as admin
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch(apiUrl('/api/admin/image-finder/auth/status'));
        const status = (await res.json()) as AuthStatus;
        if (!active) return;
        setAuthStatus(status);

        if (auth.currentUser) {
          try {
            const idToken = await auth.currentUser.getIdToken();
            const probe = await fetch(apiUrl('/api/admin/image-finder/state'), {
              headers: {Authorization: `Bearer ${idToken}`},
            });
            if (active && probe.ok) {
              setAuthToken(idToken);
              authTokenRef.current = idToken;
              setAuthMode('firebase');
            }
          } catch {
            // Fall through to passcode prompt
          }
        }
      } catch {
        if (active) {
          setAuthError('Could not reach the backend server. Ensure the app server is running.');
        }
      } finally {
        if (active) setAuthLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  // Load catalogue products & persisted state once authenticated
  const loadWorkspace = useCallback(async () => {
    if (!authTokenRef.current) return;
    setLoadingData(true);
    setBanner(null);
    try {
      const [prodRes, stateRes] = await Promise.all([
        adminFetchJson<ProductsResponse>('/products'),
        adminFetchJson<ImageFinderPersistedState>('/state'),
      ]);
      setProducts(prodRes.products || []);
      setTotalCatalogue(prodRes.totalCatalogue || 0);
      setCatalogueUpdated(prodRes.updated || '');
      setStoreCounts(prodRes.storeCounts || {});

      // Merge any newer local backup entries that hadn't synced yet
      const backup = readLocalBackup();
      const mergedFound: Record<string, ImageFinderFoundEntry> = {
        ...(backup?.found || {}),
        ...(stateRes.found || {}),
      };
      const mergedMissing: Record<string, ImageFinderMissingEntry> = {
        ...(backup?.missing || {}),
        ...(stateRes.missing || {}),
      };
      for (const id of Object.keys(mergedFound)) {
        delete mergedMissing[id];
      }

      setFoundMap(mergedFound);
      setMissingMap(mergedMissing);
      setScanMap(stateRes.scan || {});
      setLastSavedAt(stateRes.updatedAt || '');
      foundRef.current = mergedFound;
      missingRef.current = mergedMissing;
      scanRef.current = stateRes.scan || {};
    } catch (err) {
      if (!(err instanceof AuthExpiredError)) {
        setBanner({
          kind: 'error',
          text: err instanceof Error ? err.message : 'Failed to load catalogue data.',
        });
      }
    } finally {
      setLoadingData(false);
    }
  }, [adminFetchJson]);

  useEffect(() => {
    if (authToken) {
      void loadWorkspace();
    }
  }, [authToken, loadWorkspace]);

  // Cancel background work cleanly on unmount
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const persistDelta = useCallback(
    async (delta: {
      found?: Record<string, ImageFinderFoundEntry>;
      missing?: Record<string, ImageFinderMissingEntry>;
      scan?: Record<string, ImageFinderScanEntry>;
      removeMissingIds?: string[];
      reset?: 'all' | 'missing' | 'scan';
    }) => {
      writeLocalBackup(foundRef.current, missingRef.current);
      try {
        const res = await adminFetchJson<{ok: boolean; updatedAt?: string}>('/save', {
          method: 'POST',
          body: delta,
        });
        if (res.updatedAt) setLastSavedAt(res.updatedAt);
      } catch (err) {
        if (err instanceof AuthExpiredError) throw err;
        setBanner({
          kind: 'warn',
          text: 'Saved locally, but syncing to server cache failed. Export JSON to back up.',
        });
      }
    },
    [adminFetchJson]
  );

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    const trimmed = passcodeInput.trim();
    if (!trimmed) {
      setAuthError('Enter a passcode.');
      return;
    }
    const isClaim = Boolean(authStatus?.needsClaim);
    if (isClaim) {
      if (trimmed.length < 8) {
        setAuthError('Passcode must be at least 8 characters.');
        return;
      }
      if (trimmed !== confirmPasscodeInput.trim()) {
        setAuthError('Passcodes do not match.');
        return;
      }
    }
    setSubmittingAuth(true);
    try {
      const endpoint = isClaim ? '/auth/claim' : '/auth/login';
      const res = await fetch(apiUrl(`/api/admin/image-finder${endpoint}`), {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({passcode: trimmed}),
      });
      const data = (await res.json()) as {token?: string; error?: string};
      if (!res.ok || !data.token) {
        setAuthError(data.error || 'Authentication failed.');
        return;
      }
      setPasscodeInput('');
      setConfirmPasscodeInput('');
      setAuthToken(data.token);
      authTokenRef.current = data.token;
      setAuthMode('passcode');
      setAuthStatus((prev) =>
        prev ? {...prev, needsClaim: false, claimed: true} : prev
      );
    } catch {
      setAuthError('Could not connect to server.');
    } finally {
      setSubmittingAuth(false);
    }
  };

  const handleSignOut = async () => {
    abortRef.current?.abort();
    const tok = authTokenRef.current;
    setAuthToken(null);
    authTokenRef.current = null;
    setAuthMode('none');
    if (tok && authMode === 'passcode') {
      try {
        await fetch(apiUrl('/api/admin/image-finder/auth/logout'), {
          method: 'POST',
          headers: {Authorization: `Bearer ${tok}`},
        });
      } catch {
        // ignore
      }
    }
  };

  // Filtered products in current scope (store + search)
  const scopedProducts = useMemo(() => {
    return products.filter((p) => {
      if (storeFilter !== 'all' && p.store !== storeFilter) return false;
      if (debouncedSearch) {
        const hay = `${p.name} ${p.id} ${p.barcode} ${p.brand}`.toLowerCase();
        if (!hay.includes(debouncedSearch)) return false;
      }
      return true;
    });
  }, [products, storeFilter, debouncedSearch]);

  // Derived scope counts
  const summary = useMemo(() => {
    let noUrl = 0;
    let scannedOk = 0;
    let scannedBroken = 0;
    let found = 0;
    let missing = 0;
    let queueCount = 0;

    for (const p of scopedProducts) {
      const hasFound = Boolean(foundMap[p.id]);
      const hasMissing = Boolean(missingMap[p.id]);
      const scan = scanMap[p.id];

      if (hasFound) {
        found++;
        continue;
      }
      if (hasMissing) {
        missing++;
      }
      if (!p.originalUrl) {
        noUrl++;
        if (!hasMissing || !steps.skipCachedMissing) queueCount++;
      } else if (scan?.status === 'ok') {
        scannedOk++;
      } else if (scan?.status === 'broken') {
        scannedBroken++;
        if (!hasMissing || !steps.skipCachedMissing) queueCount++;
      }
    }
    return {
      total: scopedProducts.length,
      noUrl,
      scannedOk,
      scannedBroken,
      found,
      missing,
      queueCount,
    };
  }, [scopedProducts, foundMap, missingMap, scanMap, steps.skipCachedMissing]);

  // Queue of items needing images (either no URL or detected broken)
  const queueItems = useMemo(() => {
    return scopedProducts.filter((p) => {
      if (foundMap[p.id]) return false;
      const isMissingCached = Boolean(missingMap[p.id]);
      if (isMissingCached && steps.skipCachedMissing) return false;
      const scan = scanMap[p.id];
      return !p.originalUrl || scan?.status === 'broken';
    });
  }, [scopedProducts, foundMap, missingMap, scanMap, steps.skipCachedMissing]);

  const tabRows = useMemo(() => {
    if (activeTab === 'queue') return queueItems;
    if (activeTab === 'found') return scopedProducts.filter((p) => Boolean(foundMap[p.id]));
    if (activeTab === 'missing') return scopedProducts.filter((p) => Boolean(missingMap[p.id]));
    return scopedProducts;
  }, [activeTab, queueItems, scopedProducts, foundMap, missingMap]);

  const totalPages = Math.max(1, Math.ceil(tabRows.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const visibleRows = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return tabRows.slice(start, start + PAGE_SIZE);
  }, [tabRows, safePage]);

  // ---- Step 3: Strict Candidate Validation (Server magic bytes/MIME/size + Browser new Image()) ----
  const validateCandidate = useCallback(
    async (
      url: string,
      signal?: AbortSignal
    ): Promise<{
      valid: boolean;
      finalUrl?: string;
      width?: number;
      height?: number;
      mimeType?: string;
      reason?: string;
    }> => {
      const reject = isRejectedImageUrl(url);
      if (reject.rejected) return {valid: false, reason: reject.reason};

      // Server validates HTTP 200, image/(jpeg|png|webp) content-type, real header magic bytes, >= 150x150, aspect ratio
      const serverCheck = await adminFetchJson<{
        valid: boolean;
        finalUrl?: string;
        width?: number;
        height?: number;
        mimeType?: string;
        reason?: string;
      }>('/validate-image', {
        method: 'POST',
        body: {url, requireExtension: steps.requireDirectExtension},
        signal,
      });

      if (!serverCheck.valid) {
        return {valid: false, reason: serverCheck.reason || 'Rejected by validator'};
      }

      const targetUrl = serverCheck.finalUrl || url;
      // Confirm the image also renders cleanly in the user's browser with referrerPolicy="no-referrer"
      const browserCheck = await testImageInBrowser(targetUrl, {
        noReferrer: true,
        timeoutMs: 6500,
        signal,
      });
      if (!browserCheck.ok) {
        return {
          valid: false,
          reason: browserCheck.reason || 'Blocked or failed to load in browser',
        };
      }

      return {
        valid: true,
        finalUrl: targetUrl,
        width: browserCheck.width || serverCheck.width,
        height: browserCheck.height || serverCheck.height,
        mimeType: serverCheck.mimeType,
      };
    },
    [adminFetchJson, steps.requireDirectExtension]
  );

  // Rate-limit aware wrapper with live countdown
  const withRateLimitRetry = useCallback(
    async <T,>(fn: () => Promise<T>, signal?: AbortSignal): Promise<T> => {
      for (let attempt = 0; attempt <= MAX_RATE_LIMIT_RETRIES; attempt++) {
        try {
          return await fn();
        } catch (err) {
          if (!(err instanceof RateLimitError) || attempt === MAX_RATE_LIMIT_RETRIES) {
            throw err;
          }
          const delayMs = calculateRetryDelayMs(attempt, err.retryAfter, 8000, 120_000);
          let remainingSec = Math.ceil(delayMs / 1000);
          setRateLimitWaitSec(remainingSec);
          while (remainingSec > 0) {
            if (signal?.aborted) {
              setRateLimitWaitSec(0);
              throw new DOMException('Cancelled', 'AbortError');
            }
            await sleepAbortable(1000, signal);
            remainingSec--;
            setRateLimitWaitSec(remainingSec);
          }
        }
      }
      throw new Error('Exceeded rate-limit retries.');
    },
    []
  );

  // ---- Step 2: 5-stage ordered finder pipeline for a single product ----
  const findImageForProduct = useCallback(
    async (
      product: ImageFinderProduct,
      signal?: AbortSignal
    ): Promise<
      | {ok: true; entry: ImageFinderFoundEntry}
      | {ok: false; entry: ImageFinderMissingEntry}
    > => {
      const attempts: string[] = [];
      let lastReason = 'No working image found';
      const setStatus = (label: string) =>
        setActiveIds((prev) => ({...prev, [product.id]: label}));

      try {
        // 2a. Retry original URL once with referrerPolicy="no-referrer"
        if (steps.step2a && product.originalUrl) {
          setStatus('2a · Retry no-referrer');
          attempts.push('2a:no-referrer');
          const res = await withRateLimitRetry(
            () => validateCandidate(product.originalUrl, signal),
            signal
          );
          if (res.valid && res.finalUrl) {
            return {
              ok: true,
              entry: {
                imageUrl: res.finalUrl,
                source: 'original-no-referrer',
                confidence: 'high',
                width: res.width,
                height: res.height,
                mimeType: res.mimeType,
                foundAt: new Date().toISOString(),
              },
            };
          }
          lastReason = `2a: ${res.reason || 'failed'}`;
        }

        if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError');

        // 2b. Fetch product's own store page (if catalogue has pageUrl) for og:image / image meta tags
        if (steps.step2b && product.pageUrl) {
          setStatus('2b · Store og:image');
          attempts.push('2b:og-image');
          const og = await withRateLimitRetry(
            () =>
              adminFetchJson<{candidates?: string[]; error?: string}>('/og-image', {
                method: 'POST',
                body: {pageUrl: product.pageUrl},
                signal,
              }),
            signal
          );
          for (const candidate of og.candidates || []) {
            if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError');
            const v = await validateCandidate(candidate, signal);
            if (v.valid && v.finalUrl) {
              return {
                ok: true,
                entry: {
                  imageUrl: v.finalUrl,
                  source: 'store-og-image',
                  confidence: 'high',
                  sourcePage: product.pageUrl,
                  width: v.width,
                  height: v.height,
                  mimeType: v.mimeType,
                  foundAt: new Date().toISOString(),
                },
              };
            }
          }
          lastReason = og.error ? `2b: ${og.error}` : '2b: no valid og:image';
        }

        if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError');

        // 2c. Gemini with Google Search grounding (name, brand, size, barcode) -> JSON only
        if (steps.step2c) {
          setStatus('2c · Gemini Search');
          attempts.push('2c:gemini-search');
          try {
            const gem = await withRateLimitRetry(
              () =>
                adminFetchJson<{
                  candidates?: Array<{
                    imageUrl: string;
                    sourcePage: string;
                    confidence: ImageFinderConfidence;
                  }>;
                }>('/gemini-search', {
                  method: 'POST',
                  body: {
                    mode: 'product',
                    store: product.store,
                    name: product.name,
                    brand: product.brand,
                    size: product.size,
                    barcode: product.barcode,
                  },
                  signal,
                }),
              signal
            );
            for (const c of gem.candidates || []) {
              if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError');
              const v = await validateCandidate(c.imageUrl, signal);
              if (v.valid && v.finalUrl) {
                return {
                  ok: true,
                  entry: {
                    imageUrl: v.finalUrl,
                    source: 'gemini-search',
                    confidence: c.confidence || 'medium',
                    ...(c.sourcePage ? {sourcePage: c.sourcePage} : {}),
                    width: v.width,
                    height: v.height,
                    mimeType: v.mimeType,
                    foundAt: new Date().toISOString(),
                  },
                };
              }
            }
            lastReason = '2c: no valid candidate';
          } catch (err) {
            if (err instanceof AuthExpiredError || err instanceof DOMException) throw err;
            if (err instanceof RateLimitError) throw err;
            lastReason = `2c: ${err instanceof Error ? err.message : 'search error'}`;
          }
        }

        if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError');

        // 2d. Barcode/EAN search on Open Food Facts (free, no key)
        if (steps.step2d && product.barcode) {
          setStatus('2d · Open Food Facts');
          attempts.push('2d:open-food-facts');
          const off = await withRateLimitRetry(
            () =>
              adminFetchJson<{
                found?: boolean;
                sourcePage?: string;
                candidates?: string[];
              }>('/openfoodfacts', {
                method: 'POST',
                body: {barcode: product.barcode},
                signal,
              }),
            signal
          );
          for (const candidate of off.candidates || []) {
            if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError');
            const v = await validateCandidate(candidate, signal);
            if (v.valid && v.finalUrl) {
              return {
                ok: true,
                entry: {
                  imageUrl: v.finalUrl,
                  source: 'open-food-facts',
                  confidence: 'high',
                  ...(off.sourcePage ? {sourcePage: off.sourcePage} : {}),
                  width: v.width,
                  height: v.height,
                  mimeType: v.mimeType,
                  foundAt: new Date().toISOString(),
                },
              };
            }
          }
          lastReason = '2d: barcode not found / invalid image';
        }

        if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError');

        // 2e. Try same product on other SA retailers (Checkers, PnP, Makro, Woolworths, Shoprite) via grounded search
        if (steps.step2e) {
          setStatus('2e · Other SA retailers');
          attempts.push('2e:sa-retailers');
          try {
            const gemSa = await withRateLimitRetry(
              () =>
                adminFetchJson<{
                  candidates?: Array<{
                    imageUrl: string;
                    sourcePage: string;
                    confidence: ImageFinderConfidence;
                  }>;
                }>('/gemini-search', {
                  method: 'POST',
                  body: {
                    mode: 'sa-retailers',
                    store: product.store,
                    name: product.name,
                    brand: product.brand,
                    size: product.size,
                    barcode: product.barcode,
                  },
                  signal,
                }),
              signal
            );
            for (const c of gemSa.candidates || []) {
              if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError');
              const v = await validateCandidate(c.imageUrl, signal);
              if (v.valid && v.finalUrl) {
                return {
                  ok: true,
                  entry: {
                    imageUrl: v.finalUrl,
                    source: 'sa-retailer-search',
                    confidence: c.confidence || 'medium',
                    ...(c.sourcePage ? {sourcePage: c.sourcePage} : {}),
                    width: v.width,
                    height: v.height,
                    mimeType: v.mimeType,
                    foundAt: new Date().toISOString(),
                  },
                };
              }
            }
            lastReason = '2e: no valid SA retailer image';
          } catch (err) {
            if (err instanceof AuthExpiredError || err instanceof DOMException) throw err;
            if (err instanceof RateLimitError) throw err;
            lastReason = `2e: ${err instanceof Error ? err.message : 'search error'}`;
          }
        }

        return {
          ok: false,
          entry: {
            productId: product.id,
            store: product.store,
            name: product.name,
            ...(product.brand ? {brand: product.brand} : {}),
            ...(product.size ? {size: product.size} : {}),
            ...(product.barcode ? {barcode: product.barcode} : {}),
            ...(product.originalUrl ? {originalUrl: product.originalUrl} : {}),
            ...(product.pageUrl ? {pageUrl: product.pageUrl} : {}),
            reason: lastReason,
            attempts,
            checkedAt: new Date().toISOString(),
          },
        };
      } finally {
        setActiveIds((prev) => {
          const next = {...prev};
          delete next[product.id];
          return next;
        });
      }
    },
    [adminFetchJson, steps, validateCandidate, withRateLimitRetry]
  );

  // ---- Step 1: Detect Missing or Broken URLs (new Image() onload/onerror, 10 at a time) ----
  const handleRunDetect = async (rescanExisting = false) => {
    if (detectRunning || finderRunning) return;
    const targets = scopedProducts.filter((p) => {
      if (foundRef.current[p.id]) return false;
      if (!rescanExisting && scanRef.current[p.id]) return false;
      return true;
    });
    if (targets.length === 0) {
      setBanner({
        kind: 'info',
        text: 'All products in the current filter have already been scanned. Use Re-scan to test again.',
      });
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    setDetectRunning(true);
    setBanner(null);

    let done = 0;
    let ok = 0;
    let broken = 0;
    let noUrl = 0;
    let pendingBatch: Record<string, ImageFinderScanEntry> = {};

    setDetectProgress({done: 0, total: targets.length, ok: 0, broken: 0, noUrl: 0});

    const flushScanBatch = async () => {
      const keys = Object.keys(pendingBatch);
      if (!keys.length) return;
      const batch = pendingBatch;
      pendingBatch = {};
      setScanMap((prev) => {
        const next = {...prev, ...batch};
        scanRef.current = next;
        return next;
      });
      await persistDelta({scan: batch});
    };

    try {
      await runWithConcurrency(
        targets,
        DETECT_CONCURRENCY,
        async (product) => {
          if (controller.signal.aborted) return;
          const now = new Date().toISOString();
          if (!product.originalUrl) {
            noUrl++;
            pendingBatch[product.id] = {
              status: 'no-url',
              reason: 'No image URL',
              scannedAt: now,
            };
          } else {
            const check = await testImageInBrowser(product.originalUrl, {
              noReferrer: false,
              timeoutMs: 6000,
              signal: controller.signal,
            });
            if (controller.signal.aborted) return;
            if (check.ok) {
              ok++;
              pendingBatch[product.id] = {
                status: 'ok',
                url: product.originalUrl,
                width: check.width,
                height: check.height,
                scannedAt: now,
              };
            } else {
              broken++;
              pendingBatch[product.id] = {
                status: 'broken',
                url: product.originalUrl,
                reason: check.reason || 'Failed to load',
                scannedAt: now,
              };
            }
          }
          done++;
          if (done % 10 === 0 || done === targets.length) {
            setDetectProgress({done, total: targets.length, ok, broken, noUrl});
          }
          if (Object.keys(pendingBatch).length >= 50) {
            await flushScanBatch();
          }
        },
        controller.signal
      );
      await flushScanBatch();
      setBanner({
        kind: 'success',
        text: controller.signal.aborted
          ? `Detection paused after ${done.toLocaleString()} items (${broken.toLocaleString()} broken, ${noUrl.toLocaleString()} without URL).`
          : `Detection complete: ${ok.toLocaleString()} working, ${broken.toLocaleString()} broken, ${noUrl.toLocaleString()} missing URL.`,
      });
    } catch (err) {
      if (!(err instanceof AuthExpiredError)) {
        setBanner({
          kind: 'error',
          text: err instanceof Error ? err.message : 'Detection stopped due to an error.',
        });
      }
    } finally {
      setDetectRunning(false);
      abortRef.current = null;
    }
  };

  // ---- Step 5: Run Image Finder in Batches of 5 with Delay, Pause/Resume, Auto-Save ----
  const handleRunFinder = async () => {
    if (finderRunning || detectRunning) return;
    const queue = [...queueItems];
    if (queue.length === 0) {
      setBanner({
        kind: 'info',
        text: 'Nothing left in the queue for this filter. Run "Detect missing / broken" or clear a filter.',
      });
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    pausedRef.current = false;
    setFinderPaused(false);
    setFinderRunning(true);
    setBanner(null);

    const safeBatch = Math.max(1, Math.min(10, Math.round(batchSize) || DEFAULT_BATCH_SIZE));
    const safeDelay = Math.max(250, Math.min(30_000, Math.round(batchDelayMs) || DEFAULT_BATCH_DELAY_MS));

    let processed = 0;
    let foundCount = 0;
    let notFoundCount = 0;
    setSessionStats({processed: 0, total: queue.length, found: 0, notFound: 0});

    try {
      for (let i = 0; i < queue.length; i += safeBatch) {
        while (pausedRef.current && !controller.signal.aborted) {
          await sleepAbortable(300, controller.signal);
        }
        if (controller.signal.aborted) break;

        const slice = queue.slice(i, i + safeBatch);
        const batchFound: Record<string, ImageFinderFoundEntry> = {};
        const batchMissing: Record<string, ImageFinderMissingEntry> = {};

        let rateLimitTripped = false;
        let trippedRetryAfter: string | null = null;

        await Promise.all(
          slice.map(async (product) => {
            if (controller.signal.aborted) return;
            // Double-check live cache so nothing is ever searched twice
            if (foundRef.current[product.id]) {
              processed++;
              return;
            }
            if (steps.skipCachedMissing && missingRef.current[product.id]) {
              processed++;
              return;
            }
            try {
              const result = await findImageForProduct(product, controller.signal);
              if (controller.signal.aborted) return;
              if (result.ok) {
                batchFound[product.id] = result.entry;
                foundCount++;
              } else {
                batchMissing[product.id] = result.entry;
                notFoundCount++;
              }
              processed++;
            } catch (err) {
              if (err instanceof RateLimitError) {
                rateLimitTripped = true;
                trippedRetryAfter = err.retryAfter;
                return;
              }
              if (err instanceof AuthExpiredError) throw err;
              if (err instanceof DOMException && err.name === 'AbortError') return;
              batchMissing[product.id] = {
                productId: product.id,
                store: product.store,
                name: product.name,
                reason: err instanceof Error ? err.message : 'Unexpected error',
                attempts: [],
                checkedAt: new Date().toISOString(),
              };
              notFoundCount++;
              processed++;
            }
          })
        );

        // Apply & persist after every batch so progress survives reloads/tomorrow
        const hasFound = Object.keys(batchFound).length > 0;
        const hasMissing = Object.keys(batchMissing).length > 0;
        if (hasFound || hasMissing) {
          if (hasFound) {
            setFoundMap((prev) => {
              const next = {...prev, ...batchFound};
              foundRef.current = next;
              return next;
            });
          }
          setMissingMap((prev) => {
            const next = {...prev, ...batchMissing};
            for (const id of Object.keys(batchFound)) delete next[id];
            missingRef.current = next;
            return next;
          });
          await persistDelta({
            ...(hasFound ? {found: batchFound} : {}),
            ...(hasMissing ? {missing: batchMissing} : {}),
          });
        }

        setSessionStats({
          processed,
          total: queue.length,
          found: foundCount,
          notFound: notFoundCount,
        });

        if (rateLimitTripped && !controller.signal.aborted) {
          const waitMs = calculateRetryDelayMs(2, trippedRetryAfter, 15_000, 120_000);
          setBanner({
            kind: 'warn',
            text: `Rate limit hit after saving progress. Waiting ${Math.ceil(waitMs / 1000)}s before retrying the paused batch — you can also pause and resume tomorrow.`,
          });
          let sec = Math.ceil(waitMs / 1000);
          setRateLimitWaitSec(sec);
          while (sec > 0 && !controller.signal.aborted) {
            await sleepAbortable(1000, controller.signal);
            sec--;
            setRateLimitWaitSec(sec);
          }
          // Re-run the same slice index; already-cached items in this slice will be skipped
          i -= safeBatch;
          continue;
        }

        if (i + safeBatch < queue.length && !controller.signal.aborted) {
          await sleepAbortable(safeDelay, controller.signal);
        }
      }

      if (!controller.signal.aborted) {
        setBanner({
          kind: 'success',
          text: `Batch run finished: ${foundCount.toLocaleString()} found, ${notFoundCount.toLocaleString()} still missing. All results are saved.`,
        });
      }
    } catch (err) {
      if (!(err instanceof AuthExpiredError)) {
        setBanner({
          kind: 'error',
          text: err instanceof Error ? err.message : 'Finder stopped unexpectedly.',
        });
      }
    } finally {
      setFinderRunning(false);
      setFinderPaused(false);
      setRateLimitWaitSec(0);
      pausedRef.current = false;
      abortRef.current = null;
    }
  };

  const handleFindSingle = async (product: ImageFinderProduct) => {
    if (finderRunning || detectRunning || activeIds[product.id]) return;
    setBanner(null);
    try {
      const result = await findImageForProduct(product);
      if (result.ok) {
        const nextFound = {...foundRef.current, [product.id]: result.entry};
        const nextMissing = {...missingRef.current};
        delete nextMissing[product.id];
        foundRef.current = nextFound;
        missingRef.current = nextMissing;
        setFoundMap(nextFound);
        setMissingMap(nextMissing);
        await persistDelta({found: {[product.id]: result.entry}});
        setBanner({
          kind: 'success',
          text: `Found image for "${product.name}" via ${SOURCE_LABELS[result.entry.source]} (${result.entry.width}x${result.entry.height}).`,
        });
      } else {
        const nextMissing = {...missingRef.current, [product.id]: result.entry};
        missingRef.current = nextMissing;
        setMissingMap(nextMissing);
        await persistDelta({missing: {[product.id]: result.entry}});
        setBanner({
          kind: 'warn',
          text: `No valid image found for "${product.name}" (${result.entry.reason}).`,
        });
      }
    } catch (err) {
      if (!(err instanceof AuthExpiredError)) {
        setBanner({
          kind: 'error',
          text: err instanceof Error ? err.message : 'Lookup failed.',
        });
      }
    }
  };

  const handleTogglePause = () => {
    pausedRef.current = !pausedRef.current;
    setFinderPaused(pausedRef.current);
  };

  const handleStop = () => {
    pausedRef.current = false;
    setFinderPaused(false);
    abortRef.current?.abort();
  };

  // ---- Step 4 & 6: Exports & Merge Import ----
  const handleExportFound = () => {
    const payload = buildFoundExportPayload(foundRef.current);
    downloadJsonFile('image-found.json', payload);
    setBanner({
      kind: 'success',
      text: `Exported ${Object.keys(payload).length.toLocaleString()} found images to image-found.json.`,
    });
  };

  const handleExportMissing = () => {
    // Combine checked-missing items + any remaining products without a working URL
    const combined: Record<string, ImageFinderMissingEntry> = {...missingRef.current};
    const now = new Date().toISOString();
    for (const p of products) {
      if (foundRef.current[p.id] || combined[p.id]) continue;
      const scan = scanRef.current[p.id];
      if (!p.originalUrl || scan?.status === 'broken') {
        combined[p.id] = {
          productId: p.id,
          store: p.store,
          name: p.name,
          ...(p.brand ? {brand: p.brand} : {}),
          ...(p.size ? {size: p.size} : {}),
          ...(p.barcode ? {barcode: p.barcode} : {}),
          ...(p.originalUrl ? {originalUrl: p.originalUrl} : {}),
          ...(p.pageUrl ? {pageUrl: p.pageUrl} : {}),
          reason: scan?.status === 'broken' ? scan.reason || 'Broken URL (not yet searched)' : 'No image URL (not yet searched)',
          attempts: [],
          checkedAt: scan?.scannedAt || now,
        };
      }
    }
    const payload = buildMissingExportPayload(combined);
    downloadJsonFile('image-missing.json', payload);
    setBanner({
      kind: 'success',
      text: `Exported ${payload.length.toLocaleString()} still-missing products to image-missing.json.`,
    });
  };

  const handleImportFound = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const raw = await file.text();
      const parsed = JSON.parse(raw) as Record<string, ImageFinderFoundEntry>;
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        throw new Error('Expected a JSON object mapping productId -> { imageUrl, source, confidence }.');
      }
      const valid: Record<string, ImageFinderFoundEntry> = {};
      for (const [id, entry] of Object.entries(parsed)) {
        if (!entry?.imageUrl || isRejectedImageUrl(entry.imageUrl).rejected) continue;
        valid[id] = {
          imageUrl: String(entry.imageUrl).trim(),
          source: entry.source || 'gemini-search',
          confidence: entry.confidence || 'medium',
          ...(entry.sourcePage ? {sourcePage: entry.sourcePage} : {}),
          ...(entry.width ? {width: entry.width} : {}),
          ...(entry.height ? {height: entry.height} : {}),
          foundAt: entry.foundAt || new Date().toISOString(),
        };
      }
      const count = Object.keys(valid).length;
      if (count === 0) {
        setBanner({kind: 'warn', text: 'No valid entries found in the imported file.'});
        return;
      }
      const nextFound = {...foundRef.current, ...valid};
      const nextMissing = {...missingRef.current};
      for (const id of Object.keys(valid)) delete nextMissing[id];
      foundRef.current = nextFound;
      missingRef.current = nextMissing;
      setFoundMap(nextFound);
      setMissingMap(nextMissing);
      await persistDelta({found: valid});
      setBanner({
        kind: 'success',
        text: `Merged ${count.toLocaleString()} cached entries from ${file.name}.`,
      });
    } catch (err) {
      setBanner({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Could not parse JSON file.',
      });
    }
  };

  const handleClearMissingCache = async () => {
    if (finderRunning || detectRunning) return;
    missingRef.current = {};
    setMissingMap({});
    await persistDelta({reset: 'missing'});
    setBanner({
      kind: 'info',
      text: 'Cleared "not found" cache so previously missed items can be retried. Found images were kept.',
    });
  };

  // ---- Auth Gate View ----
  if (authLoading) {
    return (
      <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 flex items-center justify-center p-6">
        <div className="flex items-center gap-3 text-sm text-zinc-600 dark:text-zinc-400">
          <RefreshCw className="h-4 w-4 animate-spin" aria-hidden="true" />
          <span>Checking admin session…</span>
        </div>
      </div>
    );
  }

  if (!authToken) {
    const isClaim = Boolean(authStatus?.needsClaim);
    return (
      <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 shadow-sm">
          <div className="flex items-center gap-3 mb-4">
            <div className="h-10 w-10 rounded-xl bg-orange-100 dark:bg-orange-950/60 text-orange-700 dark:text-orange-300 flex items-center justify-center">
              <Lock className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight">Image Finder · Admin</h1>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Internal tool · Phase 1 (direct URL discovery)
              </p>
            </div>
          </div>

          <p className="text-sm text-zinc-600 dark:text-zinc-300 mb-4">
            {isClaim
              ? 'First-run setup: create an admin passcode to lock Image Finder endpoints on this server. You can also set IMAGE_FINDER_ADMIN_PASSCODE in Settings > Secrets at any time.'
              : `Enter your admin passcode, or sign into the main app with ${authStatus?.adminEmailHint || 'the admin Google account'} first.`}
          </p>

          {authError && (
            <div
              role="alert"
              className="mb-4 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3 py-2 text-xs text-red-700 dark:text-red-300"
            >
              {authError}
            </div>
          )}

          <form onSubmit={handleAuthSubmit} className="space-y-3">
            <div>
              <label
                htmlFor="admin-passcode"
                className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1"
              >
                {isClaim ? 'Create admin passcode (min 8 chars)' : 'Admin passcode'}
              </label>
              <input
                id="admin-passcode"
                type="password"
                autoComplete={isClaim ? 'new-password' : 'current-password'}
                value={passcodeInput}
                onChange={(e) => setPasscodeInput(e.target.value)}
                required
                minLength={isClaim ? 8 : 1}
                className="w-full rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500"
                placeholder="••••••••"
              />
            </div>

            {isClaim && (
              <div>
                <label
                  htmlFor="admin-passcode-confirm"
                  className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1"
                >
                  Confirm passcode
                </label>
                <input
                  id="admin-passcode-confirm"
                  type="password"
                  autoComplete="new-password"
                  value={confirmPasscodeInput}
                  onChange={(e) => setConfirmPasscodeInput(e.target.value)}
                  required
                  minLength={8}
                  className="w-full rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500"
                  placeholder="••••••••"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={submittingAuth}
              className="w-full rounded-xl bg-orange-600 hover:bg-orange-700 disabled:opacity-50 text-white font-semibold text-sm py-2.5 transition-colors cursor-pointer"
            >
              {submittingAuth
                ? 'Verifying…'
                : isClaim
                  ? 'Set passcode & open Image Finder'
                  : 'Unlock Image Finder'}
            </button>
          </form>

          <div className="mt-4 pt-4 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
            <a
              href="/?view=specials"
              className="inline-flex items-center gap-1 hover:text-zinc-900 dark:hover:text-zinc-100"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Back to app
            </a>
            <span className="inline-flex items-center gap-1">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
              Session kept in memory
            </span>
          </div>
        </div>
      </div>
    );
  }

  // Progress bar percentage
  const finderPct =
    sessionStats.total > 0
      ? Math.min(100, Math.round((sessionStats.processed / sessionStats.total) * 100))
      : 0;
  const detectPct =
    detectProgress.total > 0
      ? Math.min(100, Math.round((detectProgress.done / detectProgress.total) * 100))
      : 0;

  return (
    <div className="h-dvh w-full overflow-y-auto overflow-x-hidden overscroll-contain bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 [-webkit-overflow-scrolling:touch]">
      {/* Header */}
      <header className="sticky top-0 z-20 border-b border-zinc-200 dark:border-zinc-800 bg-white/95 dark:bg-zinc-900/95 backdrop-blur">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <a
              href="/?view=specials"
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 px-2.5 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              App
            </a>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base sm:text-lg font-bold tracking-tight">
                  Image Finder
                </h1>
                <span className="rounded-md bg-orange-100 dark:bg-orange-950/60 text-orange-800 dark:text-orange-300 px-2 py-0.5 text-xs font-semibold">
                  Admin · Phase 1
                </span>
              </div>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Direct URL discovery &amp; validation · {totalCatalogue.toLocaleString()} catalogue products
                {catalogueUpdated ? ` · Updated ${catalogueUpdated}` : ''}
                {lastSavedAt ? ` · Saved ${new Date(lastSavedAt).toLocaleTimeString()}` : ''}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={importInputRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={handleImportFound}
            />
            <button
              type="button"
              onClick={() => importInputRef.current?.click()}
              disabled={finderRunning || detectRunning}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-1.5 text-xs font-semibold hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-50 cursor-pointer"
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              Import JSON
            </button>
            <button
              type="button"
              onClick={handleExportFound}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 text-xs font-semibold cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              image-found.json ({Object.keys(foundMap).length.toLocaleString()})
            </button>
            <button
              type="button"
              onClick={handleExportMissing}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-1.5 text-xs font-semibold hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              image-missing.json
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              title="Lock admin screen"
              className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 dark:border-zinc-700 px-2.5 py-1.5 text-xs text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              Lock
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-5 space-y-5">
        {banner && (
          <div
            role="status"
            className={`rounded-xl border px-4 py-2.5 text-sm flex items-center justify-between gap-3 ${
              banner.kind === 'success'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200'
                : banner.kind === 'warn'
                  ? 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200'
                  : banner.kind === 'error'
                    ? 'border-red-200 bg-red-50 text-red-900 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200'
                    : 'border-zinc-200 bg-white text-zinc-800 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200'
            }`}
          >
            <span>{banner.text}</span>
            <button
              type="button"
              onClick={() => setBanner(null)}
              className="text-xs underline opacity-75 hover:opacity-100 cursor-pointer shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        {authStatus && !authStatus.geminiConfigured && (
          <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/30 px-4 py-2.5 text-xs text-amber-900 dark:text-amber-200 flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              Gemini Search steps (2c &amp; 2e) require a server Gemini API key in Settings &gt; Secrets. Steps 2a, 2b, and 2d (Open Food Facts) work without a key.
            </span>
          </div>
        )}

        {/* KPI Row */}
        <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <KpiCard label="In scope" value={summary.total} />
          <KpiCard label="Working URL" value={summary.scannedOk} tone="emerald" />
          <KpiCard label="No URL / Broken" value={summary.noUrl + summary.scannedBroken} tone="amber" />
          <KpiCard label="Found (cached)" value={summary.found} tone="emerald" />
          <KpiCard label="Not found" value={summary.missing} tone="red" />
          <KpiCard label="Remaining queue" value={summary.queueCount} tone="orange" />
        </section>

        {/* Controls Card */}
        <section className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
            <div className="md:col-span-3">
              <label
                htmlFor="if-store"
                className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400 mb-1"
              >
                Store filter
              </label>
              <select
                id="if-store"
                value={storeFilter}
                onChange={(e) => setStoreFilter(e.target.value as 'all' | ShopKey)}
                disabled={finderRunning || detectRunning}
                className="w-full rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm"
              >
                {STORE_OPTIONS.map((opt) => (
                  <option key={opt.key} value={opt.key}>
                    {opt.label}
                    {opt.key === 'all'
                      ? ` (${totalCatalogue.toLocaleString()})`
                      : ` (${(storeCounts[opt.key] || 0).toLocaleString()})`}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-5">
              <label
                htmlFor="if-search"
                className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400 mb-1"
              >
                Search name, ID, or barcode
              </label>
              <div className="relative">
                <Search
                  className="h-4 w-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="if-search"
                  type="search"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="e.g. Clover milk, 6009189, checkers-12…"
                  className="w-full rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 pl-9 pr-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="md:col-span-2">
              <label
                htmlFor="if-batch"
                className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400 mb-1"
              >
                Batch size
              </label>
              <input
                id="if-batch"
                type="number"
                min={1}
                max={10}
                value={batchSize}
                onChange={(e) => setBatchSize(Number(e.target.value))}
                disabled={finderRunning}
                className="w-full rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm tabular-nums"
              />
            </div>

            <div className="md:col-span-2">
              <label
                htmlFor="if-delay"
                className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400 mb-1"
              >
                Batch delay (ms)
              </label>
              <input
                id="if-delay"
                type="number"
                min={250}
                max={30000}
                step={250}
                value={batchDelayMs}
                onChange={(e) => setBatchDelayMs(Number(e.target.value))}
                disabled={finderRunning}
                className="w-full rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm tabular-nums"
              />
            </div>
          </div>

          {/* Step Pipeline Toggles */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-zinc-700 dark:text-zinc-300 pt-1 border-t border-zinc-100 dark:border-zinc-800">
            <span className="font-semibold text-zinc-500 dark:text-zinc-400">
              Pipeline order:
            </span>
            {(
              [
                ['step2a', '2a. Retry no-referrer'],
                ['step2b', '2b. Store og:image'],
                ['step2c', '2c. Gemini Search'],
                ['step2d', '2d. Open Food Facts (EAN)'],
                ['step2e', '2e. Other SA retailers'],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={steps[key]}
                  disabled={finderRunning}
                  onChange={(e) =>
                    setSteps((prev) => ({...prev, [key]: e.target.checked}))
                  }
                  className="rounded border-zinc-300 text-orange-600 focus:ring-orange-500"
                />
                <span>{label}</span>
              </label>
            ))}
            <span className="text-zinc-300 dark:text-zinc-700">|</span>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={steps.skipCachedMissing}
                disabled={finderRunning}
                onChange={(e) =>
                  setSteps((prev) => ({...prev, skipCachedMissing: e.target.checked}))
                }
                className="rounded border-zinc-300 text-orange-600 focus:ring-orange-500"
              />
              <span>Skip cached not-found</span>
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={steps.requireDirectExtension}
                disabled={finderRunning}
                onChange={(e) =>
                  setSteps((prev) => ({
                    ...prev,
                    requireDirectExtension: e.target.checked,
                  }))
                }
                className="rounded border-zinc-300 text-orange-600 focus:ring-orange-500"
              />
              <span>Require .jpg/.png/.webp suffix</span>
            </label>
          </div>

          {/* Primary Action Buttons */}
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => void handleRunDetect(false)}
              disabled={loadingData || detectRunning || finderRunning}
              className="inline-flex items-center gap-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 hover:bg-zinc-800 dark:hover:bg-zinc-200 disabled:opacity-50 px-4 py-2 text-sm font-semibold cursor-pointer"
            >
              <ScanSearch className="h-4 w-4" aria-hidden="true" />
              Detect missing / broken (10 at a time)
            </button>

            {!finderRunning ? (
              <button
                type="button"
                onClick={() => void handleRunFinder()}
                disabled={loadingData || detectRunning || queueItems.length === 0}
                className="inline-flex items-center gap-2 rounded-xl bg-orange-600 hover:bg-orange-700 disabled:opacity-50 text-white px-4 py-2 text-sm font-semibold cursor-pointer"
              >
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                Run Finder ({queueItems.length.toLocaleString()} queued)
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={handleTogglePause}
                  className="inline-flex items-center gap-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-zinc-950 px-4 py-2 text-sm font-semibold cursor-pointer"
                >
                  {finderPaused ? (
                    <>
                      <Play className="h-4 w-4" aria-hidden="true" />
                      Resume
                    </>
                  ) : (
                    <>
                      <Pause className="h-4 w-4" aria-hidden="true" />
                      Pause
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleStop}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-red-300 dark:border-red-800 text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/40 px-3.5 py-2 text-sm font-semibold cursor-pointer"
                >
                  Stop &amp; Save
                </button>
              </>
            )}

            {detectRunning && (
              <button
                type="button"
                onClick={handleStop}
                className="inline-flex items-center gap-1.5 rounded-xl border border-red-300 dark:border-red-800 text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/40 px-3.5 py-2 text-sm font-semibold cursor-pointer"
              >
                Stop scan
              </button>
            )}

            <button
              type="button"
              onClick={() => void handleRunDetect(true)}
              disabled={loadingData || detectRunning || finderRunning}
              className="ml-auto inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 dark:border-zinc-700 px-3 py-2 text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Re-scan URLs
            </button>

            {Object.keys(missingMap).length > 0 && (
              <button
                type="button"
                onClick={() => void handleClearMissingCache()}
                disabled={finderRunning || detectRunning}
                className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 dark:border-zinc-700 px-3 py-2 text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-50 cursor-pointer"
              >
                Retry not-found ({Object.keys(missingMap).length.toLocaleString()})
              </button>
            )}
          </div>

          {/* Live Progress Bar */}
          {detectRunning && (
            <div className="space-y-1.5 pt-2">
              <div className="flex items-center justify-between text-xs text-zinc-600 dark:text-zinc-300 tabular-nums">
                <span>
                  Scanning URLs… {detectProgress.done.toLocaleString()} /{' '}
                  {detectProgress.total.toLocaleString()} ({detectPct}%)
                </span>
                <span>
                  OK: {detectProgress.ok.toLocaleString()} · Broken:{' '}
                  {detectProgress.broken.toLocaleString()} · No URL:{' '}
                  {detectProgress.noUrl.toLocaleString()}
                </span>
              </div>
              <progress
                value={detectPct}
                max={100}
                aria-label="URL detection progress"
                className="w-full h-2 overflow-hidden rounded-full [&::-webkit-progress-bar]:bg-zinc-200 dark:[&::-webkit-progress-bar]:bg-zinc-800 [&::-webkit-progress-value]:bg-zinc-900 dark:[&::-webkit-progress-value]:bg-zinc-100 [&::-moz-progress-bar]:bg-zinc-900"
              />
            </div>
          )}

          {(finderRunning || sessionStats.processed > 0) && !detectRunning && (
            <div className="space-y-1.5 pt-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-600 dark:text-zinc-300 tabular-nums">
                <span className="font-medium">
                  {rateLimitWaitSec > 0
                    ? `Rate-limit cooldown: retrying in ${rateLimitWaitSec}s…`
                    : finderPaused
                      ? 'Paused — safe to close tab and resume tomorrow.'
                      : finderRunning
                        ? `Running batches of ${batchSize}…`
                        : 'Last run progress'}
                </span>
                <span>
                  Found: <strong className="text-emerald-700 dark:text-emerald-400">{sessionStats.found.toLocaleString()}</strong>{' '}
                  · Not found: <strong className="text-red-700 dark:text-red-400">{sessionStats.notFound.toLocaleString()}</strong>{' '}
                  · Remaining:{' '}
                  <strong>
                    {Math.max(0, sessionStats.total - sessionStats.processed).toLocaleString()}
                  </strong>{' '}
                  ({finderPct}%)
                </span>
              </div>
              <progress
                value={finderPct}
                max={100}
                aria-label="Image finder batch progress"
                className={`w-full h-2 overflow-hidden rounded-full [&::-webkit-progress-bar]:bg-zinc-200 dark:[&::-webkit-progress-bar]:bg-zinc-800 ${
                  rateLimitWaitSec > 0
                    ? '[&::-webkit-progress-value]:bg-amber-500 [&::-moz-progress-bar]:bg-amber-500'
                    : finderPaused
                      ? '[&::-webkit-progress-value]:bg-zinc-500 [&::-moz-progress-bar]:bg-zinc-500'
                      : '[&::-webkit-progress-value]:bg-orange-600 [&::-moz-progress-bar]:bg-orange-600'
                }`}
              />
            </div>
          )}
        </section>

        {/* Results Table */}
        <section className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden">
          <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5" role="tablist">
              {(
                [
                  ['queue', `Needs image (${summary.queueCount.toLocaleString()})`],
                  ['found', `Found (${summary.found.toLocaleString()})`],
                  ['missing', `Not found (${summary.missing.toLocaleString()})`],
                  ['all', `All (${summary.total.toLocaleString()})`],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  role="tab"
                  type="button"
                  aria-selected={activeTab === key}
                  onClick={() => setActiveTab(key)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    activeTab === key
                      ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                      : 'text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
              <span>
                Page {safePage} of {totalPages} ({tabRows.length.toLocaleString()} items)
              </span>
              <button
                type="button"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={safePage <= 1}
                aria-label="Previous page"
                className="rounded-lg border border-zinc-200 dark:border-zinc-700 p-1 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={safePage >= totalPages}
                aria-label="Next page"
                className="rounded-lg border border-zinc-200 dark:border-zinc-700 p-1 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40 cursor-pointer"
              >
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {loadingData ? (
            <div className="p-12 text-center text-sm text-zinc-500 dark:text-zinc-400 flex items-center justify-center gap-2">
              <RefreshCw className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>Loading catalogue &amp; saved cache…</span>
            </div>
          ) : visibleRows.length === 0 ? (
            <div className="p-12 text-center text-sm text-zinc-500 dark:text-zinc-400">
              <ImageIcon className="h-8 w-8 mx-auto mb-2 opacity-40" aria-hidden="true" />
              No products in this tab for the current filter.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-zinc-50 dark:bg-zinc-950/60 text-zinc-500 dark:text-zinc-400 border-b border-zinc-200 dark:border-zinc-800">
                  <tr>
                    <th className="py-2.5 pl-4 pr-2 font-semibold w-14">Preview</th>
                    <th className="py-2.5 px-2 font-semibold">Product</th>
                    <th className="py-2.5 px-2 font-semibold w-24">Store</th>
                    <th className="py-2.5 px-2 font-semibold w-36">Size / EAN</th>
                    <th className="py-2.5 px-2 font-semibold w-48">Status &amp; Source</th>
                    <th className="py-2.5 pl-2 pr-4 font-semibold text-right w-28">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                  {visibleRows.map((product) => {
                    const found = foundMap[product.id];
                    const missing = missingMap[product.id];
                    const scan = scanMap[product.id];
                    const activeStep = activeIds[product.id];
                    const previewUrl =
                      (found?.imageUrl && isHttpOrHttpsUrl(found.imageUrl)
                        ? found.imageUrl
                        : '') ||
                      (scan?.status === 'ok' && isHttpOrHttpsUrl(product.originalUrl)
                        ? product.originalUrl
                        : '');

                    return (
                      <tr
                        key={product.id}
                        className="hover:bg-zinc-50/70 dark:hover:bg-zinc-800/30 align-middle"
                      >
                        <td className="py-2 pl-4 pr-2">
                          {previewUrl ? (
                            <img
                              src={previewUrl}
                              alt={product.name}
                              width={44}
                              height={44}
                              loading="lazy"
                              decoding="async"
                              referrerPolicy="no-referrer"
                              onError={(e) => hideBrokenImage(e.currentTarget)}
                              className="h-11 w-11 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white object-contain p-0.5"
                            />
                          ) : (
                            <div className="h-11 w-11 rounded-lg" aria-hidden="true" />
                          )}
                        </td>
                        <td className="py-2 px-2">
                          <div className="font-semibold text-zinc-900 dark:text-zinc-100 line-clamp-2">
                            {product.name}
                          </div>
                          <div className="text-xs text-zinc-500 dark:text-zinc-400 flex flex-wrap items-center gap-2 mt-0.5">
                            <span className="font-mono">{product.id}</span>
                            {found?.imageUrl && isHttpOrHttpsUrl(found.imageUrl) && (
                              <a
                                href={found.imageUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-0.5 text-emerald-700 dark:text-emerald-400 hover:underline"
                              >
                                Image
                                <ExternalLink className="h-3 w-3" aria-hidden="true" />
                              </a>
                            )}
                            {found?.sourcePage && isHttpOrHttpsUrl(found.sourcePage) && (
                              <a
                                href={found.sourcePage}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-0.5 text-zinc-600 dark:text-zinc-300 hover:underline"
                              >
                                Source page
                                <ExternalLink className="h-3 w-3" aria-hidden="true" />
                              </a>
                            )}
                          </div>
                        </td>
                        <td className="py-2 px-2 capitalize text-zinc-700 dark:text-zinc-300">
                          {product.store}
                        </td>
                        <td className="py-2 px-2 text-zinc-600 dark:text-zinc-400">
                          <div>{product.size || '—'}</div>
                          {product.barcode && (
                            <div className="font-mono text-xs text-zinc-500">
                              {product.barcode}
                            </div>
                          )}
                        </td>
                        <td className="py-2 px-2">
                          {activeStep ? (
                            <span className="inline-flex items-center gap-1.5 text-orange-700 dark:text-orange-300 font-medium">
                              <RefreshCw className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                              {activeStep}
                            </span>
                          ) : found ? (
                            <div className="space-y-0.5">
                              <div className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-semibold">
                                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>{SOURCE_LABELS[found.source]}</span>
                              </div>
                              <div className="flex items-center gap-1.5">
                                <span
                                  className={`rounded px-1.5 py-0.5 text-xs font-semibold uppercase ${confidenceBadgeClass(found.confidence)}`}
                                >
                                  {found.confidence}
                                </span>
                                {found.width && found.height ? (
                                  <span className="text-xs text-zinc-500 tabular-nums">
                                    {found.width}×{found.height}
                                  </span>
                                ) : null}
                              </div>
                            </div>
                          ) : missing ? (
                            <div className="space-y-0.5">
                              <div className="inline-flex items-center gap-1 text-red-700 dark:text-red-400 font-semibold">
                                <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Not found</span>
                              </div>
                              <div className="text-xs text-zinc-500 line-clamp-1" title={missing.reason}>
                                {missing.reason}
                              </div>
                            </div>
                          ) : !product.originalUrl ? (
                            <span className="text-amber-700 dark:text-amber-400 font-medium">
                              No image URL
                            </span>
                          ) : scan?.status === 'broken' ? (
                            <span className="text-amber-700 dark:text-amber-400 font-medium" title={scan.reason}>
                              Broken URL
                            </span>
                          ) : scan?.status === 'ok' ? (
                            <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                              Original OK ({scan.width}×{scan.height})
                            </span>
                          ) : (
                            <span className="text-zinc-500">Unscanned URL</span>
                          )}
                        </td>
                        <td className="py-2 pl-2 pr-4 text-right">
                          <button
                            type="button"
                            onClick={() => void handleFindSingle(product)}
                            disabled={finderRunning || detectRunning || Boolean(activeStep)}
                            className="min-h-[44px] rounded-lg border border-zinc-200 dark:border-zinc-700 px-3 py-1 text-xs font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40 cursor-pointer"
                          >
                            {found ? 'Re-find' : 'Find 1'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}

function KpiCard({
  label,
  value,
  tone = 'neutral',
}: {
  label: string;
  value: number;
  tone?: 'neutral' | 'emerald' | 'amber' | 'red' | 'orange';
}) {
  const valueClass =
    tone === 'emerald'
      ? 'text-emerald-700 dark:text-emerald-400'
      : tone === 'amber'
        ? 'text-amber-700 dark:text-amber-400'
        : tone === 'red'
          ? 'text-red-700 dark:text-red-400'
          : tone === 'orange'
            ? 'text-orange-700 dark:text-orange-400'
            : 'text-zinc-900 dark:text-zinc-100';
  return (
    <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3.5 py-3">
      <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
        {label}
      </div>
      <div className={`text-xl font-bold tabular-nums mt-0.5 ${valueClass}`}>
        {value.toLocaleString()}
      </div>
    </div>
  );
}
