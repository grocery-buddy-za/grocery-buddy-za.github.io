import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {SHOPS} from '../data/categories';
import {GB_MAP_COLORS} from '../design-system/tokens';
import {getApiJson} from '../lib/api';
import {
  buildTwoDecimalAreaCacheKey,
  LAST_BRANCHES_STORAGE_KEY,
  readAreaCachedBranches,
  readTravelPreferences,
  type StoreBranchResult,
  type TravelPreferences,
  writeAreaCachedBranches,
  writeTravelPreferences,
} from '../lib/whereToBuy';
import type {ShopKey} from '../types/grocery';

export interface LatLngPoint {
  lat: number;
  lng: number;
}

export type LocationIssueKind =
  | 'offline'
  | 'denied'
  | 'permanently-denied'
  | 'gps-off'
  | 'timeout'
  | 'unsupported'
  | 'lookup-error';

export interface LocationIssue {
  kind: LocationIssueKind;
  title: string;
  detail: string;
  canRetryGps: boolean;
  canRetryLookup?: boolean;
}

const LOCATION_SKIPPED_KEY = 'gb_za_location_skipped_v1';
const GEO_TOTAL_TIMEOUT_MS = 10_000;
const GEO_APPROX_TIMEOUT_MS = 7_500;
const API_LOOKUP_TIMEOUT_MS = 10_000;
const ALL_CHAINS: ShopKey[] = [
  'checkers',
  'pnp',
  'shoprite',
  'spar',
  'woolworths',
  'makro',
  'dischem',
  'clicks',
];

async function queryGeoPermissionState(): Promise<PermissionState | 'unknown'> {
  try {
    if (!navigator.permissions?.query) return 'unknown';
    const status = await navigator.permissions.query({name: 'geolocation'});
    return status.state;
  } catch {
    return 'unknown';
  }
}

export function readCachedBranches(): {
  areaLabel: string;
  branches: StoreBranchResult[];
} | null {
  try {
    const raw = localStorage.getItem(LAST_BRANCHES_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as {
      areaLabel?: string;
      branches?: StoreBranchResult[];
    };
    if (!Array.isArray(parsed?.branches) || parsed.branches.length === 0) return null;
    return {
      areaLabel: parsed.areaLabel || 'your last searched area',
      branches: parsed.branches,
    };
  } catch {
    return null;
  }
}

export function writeCachedBranches(
  areaLabel: string,
  branches: StoreBranchResult[]
): void {
  if (branches.length === 0) return;
  try {
    localStorage.setItem(
      LAST_BRANCHES_STORAGE_KEY,
      JSON.stringify({areaLabel, branches, savedAt: Date.now()})
    );
  } catch {
    // ignore storage quota errors
  }
}

function readSkippedPreference(): boolean {
  try {
    return localStorage.getItem(LOCATION_SKIPPED_KEY) === '1';
  } catch {
    return false;
  }
}

interface NearbyStoresContextValue {
  userCoords: LatLngPoint | null;
  activeArea: string;
  resolvedArea: string;
  areaInput: string;
  setAreaInput: (val: string) => void;
  skipped: boolean;
  locating: boolean;
  locatingHint: string;
  loading: boolean;
  errorMsg: string | null;
  locationIssue: LocationIssue | null;
  branches: StoreBranchResult[];
  branchDistanceByStore: Partial<Record<ShopKey, number>>;
  failedStores: ShopKey[];
  cachedFallback: {areaLabel: string; branches: StoreBranchResult[]} | null;
  searchNonce: number;
  forceOsmFallback: boolean;
  targetStores: ShopKey[];
  setTargetStores: (stores: ShopKey[]) => void;
  preferAllChains: boolean;
  setPreferAllChains: (val: boolean) => void;
  setForceOsmFallback: (val: boolean) => void;
  setUseEmbeddedMapsProvider: (active: boolean) => void;
  recordMapsResults: (found: StoreBranchResult[], failed?: ShopKey[]) => void;
  setMapsLoadingState: (isLoading: boolean) => void;
  setMapsErrorState: (msg: string | null) => void;
  requestLocation: (onNotify?: (msg: string) => void) => void;
  cancelLocation: () => void;
  skipLocation: () => void;
  restoreLocation: () => void;
  searchArea: (areaValue?: string) => boolean;
  retryLookup: () => void;
  travelPrefs: TravelPreferences;
  updateTravelPrefs: (updater: Partial<TravelPreferences>) => void;
}

const NearbyStoresContext = createContext<NearbyStoresContextValue | null>(null);

export function NearbyStoresProvider({children}: {children: ReactNode}) {
  const geoRequestIdRef = useRef(0);
  const geoWatchdogRef = useRef<number | null>(null);

  const [skipped, setSkipped] = useState<boolean>(() => readSkippedPreference());
  const [areaInput, setAreaInput] = useState('');
  const [activeArea, setActiveArea] = useState('');
  const [resolvedArea, setResolvedArea] = useState('');
  // Session-only coordinates — never persisted to localStorage, sessionStorage, or Firestore.
  const [userCoords, setUserCoords] = useState<LatLngPoint | null>(null);
  const [targetStores, setTargetStores] = useState<ShopKey[]>(ALL_CHAINS);
  const [preferAllChains, setPreferAllChains] = useState(false);
  const [searchNonce, setSearchNonce] = useState(0);
  const [loading, setLoading] = useState(false);
  const [locating, setLocating] = useState(false);
  const [locatingHint, setLocatingHint] = useState('Locating...');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [locationIssue, setLocationIssue] = useState<LocationIssue | null>(null);
  const [forceOsmFallback, setForceOsmFallback] = useState(false);
  const [useEmbeddedMapsProvider, setUseEmbeddedMapsProvider] = useState(false);
  const [branches, setBranches] = useState<StoreBranchResult[]>([]);
  const [failedStores, setFailedStores] = useState<ShopKey[]>([]);
  const [cachedFallback, setCachedFallback] = useState<{
    areaLabel: string;
    branches: StoreBranchResult[];
  } | null>(() => readCachedBranches());
  const [travelPrefs, setTravelPrefs] = useState<TravelPreferences>(() =>
    readTravelPreferences()
  );

  const updateTravelPrefs = useCallback((patch: Partial<TravelPreferences>) => {
    setTravelPrefs((prev) => writeTravelPreferences({...prev, ...patch}));
  }, []);

  const clearGeoWatchdog = useCallback(() => {
    if (geoWatchdogRef.current !== null) {
      window.clearTimeout(geoWatchdogRef.current);
      geoWatchdogRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      geoRequestIdRef.current += 1;
      clearGeoWatchdog();
    };
  }, [clearGeoWatchdog]);

  const cancelLocation = useCallback(() => {
    geoRequestIdRef.current += 1;
    clearGeoWatchdog();
    setLocating(false);
    setLocatingHint('Locating...');
    setLocationIssue({
      kind: 'timeout',
      title: 'Location cancelled',
      detail: 'Enter your suburb, town or postcode below, tap Retry, or skip location.',
      canRetryGps: true,
    });
  }, [clearGeoWatchdog]);

  const skipLocation = useCallback(() => {
    geoRequestIdRef.current += 1;
    clearGeoWatchdog();
    setLocating(false);
    setLoading(false);
    setSkipped(true);
    try {
      localStorage.setItem(LOCATION_SKIPPED_KEY, '1');
    } catch {
      // ignore storage errors
    }
  }, [clearGeoWatchdog]);

  const restoreLocation = useCallback(() => {
    setSkipped(false);
    try {
      localStorage.removeItem(LOCATION_SKIPPED_KEY);
    } catch {
      // ignore storage errors
    }
  }, []);

  const recordMapsResults = useCallback(
    (found: StoreBranchResult[], failed: ShopKey[] = []) => {
      setBranches(found);
      setFailedStores(failed);
      if (found.length > 0) {
        const label = activeArea || resolvedArea || 'your area';
        writeCachedBranches(label, found);
        setCachedFallback({areaLabel: label, branches: found});
        const cacheKey = buildTwoDecimalAreaCacheKey({
          coords: userCoords,
          area: activeArea,
          stores: targetStores,
        });
        writeAreaCachedBranches(cacheKey, label, found, failed);
      }
    },
    [activeArea, resolvedArea, userCoords, targetStores]
  );

  const requestLocation = useCallback(
    (onNotify?: (msg: string) => void) => {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        const issue: LocationIssue = {
          kind: 'offline',
          title: 'You appear to be offline',
          detail:
            'We need an internet connection to find nearby branches. Reconnect and tap Retry, or enter your suburb once online.',
          canRetryGps: true,
        };
        setLocationIssue(issue);
        setLocating(false);
        setCachedFallback(readCachedBranches());
        onNotify?.(issue.title);
        return;
      }

      if (!navigator.geolocation) {
        const issue: LocationIssue = {
          kind: 'unsupported',
          title: 'Location is not supported in this browser',
          detail: 'Enter your suburb, town or postcode below to find nearest stores.',
          canRetryGps: false,
        };
        setLocationIssue(issue);
        onNotify?.(issue.title);
        return;
      }

      const requestId = ++geoRequestIdRef.current;
      clearGeoWatchdog();
      setLocating(true);
      setLocatingHint('Checking approximate area...');
      setErrorMsg(null);
      setLocationIssue(null);
      setSkipped(false);

      let settled = false;

      const finishWithIssue = (issue: LocationIssue) => {
        if (settled || geoRequestIdRef.current !== requestId) return;
        settled = true;
        clearGeoWatchdog();
        setLocating(false);
        setLocatingHint('Locating...');
        setLocationIssue(issue);
        onNotify?.(issue.title);
      };

      const finishWithPosition = (pos: GeolocationPosition) => {
        if (settled || geoRequestIdRef.current !== requestId) return;
        settled = true;
        clearGeoWatchdog();
        const coords = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        };
        setUserCoords(coords);
        setActiveArea('');
        setResolvedArea('');
        setLocationIssue(null);
        setLocating(false);
        setLocatingHint('Locating...');
        setSearchNonce((n) => n + 1);
      };

      geoWatchdogRef.current = window.setTimeout(() => {
        finishWithIssue({
          kind: 'timeout',
          title: 'Location timed out after 10 seconds',
          detail:
            'Location signal may be weak indoors or location services may be paused. Tap Retry, enter your suburb/postcode manually, or skip location.',
          canRetryGps: true,
        });
      }, GEO_TOTAL_TIMEOUT_MS);

      const runGeoLookup = (timeoutMs: number) => {
        try {
          // Use approximate location by default for privacy, battery, and fast fixes.
          navigator.geolocation.getCurrentPosition(
            finishWithPosition,
            (err) => {
              if (settled || geoRequestIdRef.current !== requestId) return;

              if (err.code === err.PERMISSION_DENIED) {
                void queryGeoPermissionState().then((permState) => {
                  const isPermanent = permState === 'denied';
                  finishWithIssue(
                    isPermanent
                      ? {
                          kind: 'permanently-denied',
                          title: 'Location access is blocked in your browser',
                          detail:
                            'Open your browser site settings (tap the lock or tune icon beside the address bar), set Location to Allow, then tap Retry. You can also type your suburb or postcode below.',
                          canRetryGps: true,
                        }
                      : {
                          kind: 'denied',
                          title: 'Location permission was denied',
                          detail:
                            'Allow location when prompted to detect your nearest shops, or enter your suburb, town or postcode manually.',
                          canRetryGps: true,
                        }
                  );
                });
                return;
              }

              if (err.code === err.POSITION_UNAVAILABLE) {
                finishWithIssue({
                  kind: 'gps-off',
                  title: 'Device GPS or location is unavailable',
                  detail:
                    'Make sure Location / GPS is switched on in your phone settings, then tap Retry — or enter your suburb, town or postcode below.',
                  canRetryGps: true,
                });
                return;
              }

              finishWithIssue({
                kind: 'timeout',
                title: 'Location timed out (weak signal)',
                detail:
                  'Could not get a fix within 10 seconds. Tap Retry, move near a window, enter your suburb or postcode manually, or skip location.',
                canRetryGps: true,
              });
            },
            {
              enableHighAccuracy: false,
              timeout: Math.max(1500, timeoutMs),
              maximumAge: 180_000,
            }
          );
        } catch {
          finishWithIssue({
            kind: 'gps-off',
            title: 'Could not start location check',
            detail: 'Enter your suburb, town or postcode below, or tap Retry.',
            canRetryGps: true,
          });
        }
      };

      void queryGeoPermissionState().then((initialPerm) => {
        if (settled || geoRequestIdRef.current !== requestId) return;
        if (initialPerm === 'denied') {
          finishWithIssue({
            kind: 'permanently-denied',
            title: 'Location access is blocked in your browser',
            detail:
              'Location was previously denied. Open your browser site settings (lock/tune icon beside the address bar), change Location to Allow, then tap Retry — or enter your suburb or postcode below.',
            canRetryGps: true,
          });
          return;
        }
        runGeoLookup(GEO_APPROX_TIMEOUT_MS);
      });
    },
    [clearGeoWatchdog]
  );

  const searchArea = useCallback(
    (areaValue?: string): boolean => {
      const clean = (areaValue ?? areaInput).trim();
      if (!clean) {
        setLocationIssue({
          kind: 'lookup-error',
          title: 'Enter a suburb, town or postcode',
          detail: 'For example: Sandton, Bellville, Umhlanga, or 2196.',
          canRetryGps: false,
        });
        return false;
      }
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        setLocationIssue({
          kind: 'offline',
          title: 'You appear to be offline',
          detail:
            'Branch lookup needs an internet connection. Reconnect and tap Retry, or skip location for now — grocery specials still work offline.',
          canRetryGps: false,
          canRetryLookup: true,
        });
        setCachedFallback(readCachedBranches());
        return false;
      }
      geoRequestIdRef.current += 1;
      clearGeoWatchdog();
      setLocating(false);
      setSkipped(false);
      setAreaInput(clean);
      setActiveArea(clean);
      setResolvedArea('');
      setUserCoords(null);
      setErrorMsg(null);
      setLocationIssue(null);
      setFailedStores([]);
      setSearchNonce((n) => n + 1);
      return true;
    },
    [areaInput, clearGeoWatchdog]
  );

  const retryLookup = useCallback(() => {
    setLocationIssue(null);
    setErrorMsg(null);
    setSearchNonce((n) => n + 1);
  }, []);

  // On-demand /api/nearby-stores lookup (with 2-decimal area cache) when embedded Google Maps is not handling the search.
  useEffect(() => {
    if (useEmbeddedMapsProvider || searchNonce === 0) return;
    if (!userCoords && !activeArea.trim()) return;

    const cacheKey = buildTwoDecimalAreaCacheKey({
      coords: userCoords,
      area: activeArea,
      stores: targetStores,
    });
    const areaCached = readAreaCachedBranches(cacheKey);
    if (areaCached && areaCached.branches.length > 0) {
      setBranches(areaCached.branches);
      setFailedStores(areaCached.failedStores || []);
      setResolvedArea(areaCached.areaLabel);
      setErrorMsg(null);
      setLocationIssue(null);
      setLoading(false);
      setCachedFallback({
        areaLabel: areaCached.areaLabel,
        branches: areaCached.branches,
      });
      return;
    }

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setLoading(false);
      setLocationIssue({
        kind: 'offline',
        title: 'You appear to be offline',
        detail:
          'Could not contact the branch finder without internet. Reconnect and tap Retry.',
        canRetryGps: Boolean(userCoords),
        canRetryLookup: true,
      });
      setCachedFallback(readCachedBranches());
      return;
    }

    let cancelled = false;
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), API_LOOKUP_TIMEOUT_MS);

    setLoading(true);
    setErrorMsg(null);
    setLocationIssue(null);
    setFailedStores([]);

    const params = new URLSearchParams({
      stores: targetStores.join(','),
    });
    if (userCoords) {
      params.set('lat', String(userCoords.lat));
      params.set('lng', String(userCoords.lng));
    }
    if (activeArea.trim()) {
      params.set('area', activeArea.trim());
    }

    void getApiJson<{
      branches?: Array<{
        store: ShopKey;
        name: string;
        address: string;
        lat: number;
        lng: number;
        distanceKm?: number;
        openingHoursRaw?: string;
        todayHoursLabel?: string;
        isOpenNow?: boolean | null;
        statusLabel?: string;
        phone?: string;
        directionsUrl: string;
      }>;
      failedStores?: ShopKey[];
      area?: string;
    }>(`/api/nearby-stores?${params.toString()}`, undefined, controller.signal)
      .then((res) => {
        if (cancelled) return;
        const mapped: StoreBranchResult[] = (res.branches || []).map((b) => {
          const shop = SHOPS.find((s) => s.key === b.store);
          return {
            store: b.store,
            storeLabel: shop?.label || b.store,
            color: shop?.color || GB_MAP_COLORS.pinOrange,
            placeId: `osm-${b.store}-${b.lat}-${b.lng}`,
            name: b.name,
            address: b.address,
            lat: b.lat,
            lng: b.lng,
            distanceKm: typeof b.distanceKm === 'number' ? b.distanceKm : null,
            googleMapsUri: b.directionsUrl,
            openingHoursRaw: b.openingHoursRaw,
            todayHoursLabel: b.todayHoursLabel,
            isOpenNow: b.isOpenNow ?? null,
            statusLabel: b.statusLabel,
            phone: b.phone,
          };
        });
        const failed = Array.isArray(res.failedStores) ? res.failedStores : [];
        setBranches(mapped);
        setFailedStores(failed);
        if (res.area) setResolvedArea(res.area);
        if (mapped.length > 0) {
          const label = res.area || activeArea || 'your area';
          writeCachedBranches(label, mapped);
          writeAreaCachedBranches(cacheKey, label, mapped, failed);
          setCachedFallback({areaLabel: label, branches: mapped});
        } else if (failed.length > 0) {
          setLocationIssue({
            kind: 'lookup-error',
            title: 'Store branch lookup timed out',
            detail:
              'Map data took too long to respond. Tap Retry, try a nearby town/postcode, or use the direct Google Maps links below.',
            canRetryGps: false,
            canRetryLookup: true,
          });
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setBranches([]);
        const isAbort =
          err instanceof Error &&
          (err.name === 'AbortError' || /abort|timed out/i.test(err.message));
        const isOffline =
          typeof navigator !== 'undefined' && navigator.onLine === false;
        setLocationIssue({
          kind: isOffline ? 'offline' : 'lookup-error',
          title: isOffline
            ? 'You appear to be offline'
            : isAbort
              ? 'Nearby store search timed out (10s)'
              : 'Could not load nearby branches',
          detail: isOffline
            ? 'Reconnect to search nearby branches. You can still browse & compare specials offline.'
            : 'Tap Retry, enter a different suburb/postcode, or use the direct map links below.',
          canRetryGps: false,
          canRetryLookup: true,
        });
        if (isOffline) {
          setCachedFallback(readCachedBranches());
        }
      })
      .finally(() => {
        window.clearTimeout(timeoutId);
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
      window.clearTimeout(timeoutId);
      controller.abort();
    };
  }, [useEmbeddedMapsProvider, searchNonce, userCoords, activeArea, targetStores]);

  const branchDistanceByStore = useMemo(() => {
    const out: Partial<Record<ShopKey, number>> = {};
    for (const b of branches) {
      if (typeof b.distanceKm !== 'number' || !Number.isFinite(b.distanceKm) || b.distanceKm <= 0) {
        continue;
      }
      const existing = out[b.store];
      if (existing === undefined || b.distanceKm < existing) {
        out[b.store] = b.distanceKm;
      }
    }
    return out;
  }, [branches]);

  const value = useMemo<NearbyStoresContextValue>(
    () => ({
      userCoords,
      activeArea,
      resolvedArea,
      areaInput,
      setAreaInput,
      skipped,
      locating,
      locatingHint,
      loading,
      errorMsg,
      locationIssue,
      branches,
      branchDistanceByStore,
      failedStores,
      cachedFallback,
      searchNonce,
      forceOsmFallback,
      targetStores,
      setTargetStores,
      preferAllChains,
      setPreferAllChains,
      setForceOsmFallback,
      setUseEmbeddedMapsProvider,
      recordMapsResults,
      setMapsLoadingState: setLoading,
      setMapsErrorState: setErrorMsg,
      requestLocation,
      cancelLocation,
      skipLocation,
      restoreLocation,
      searchArea,
      retryLookup,
      travelPrefs,
      updateTravelPrefs,
    }),
    [
      userCoords,
      activeArea,
      resolvedArea,
      areaInput,
      skipped,
      locating,
      locatingHint,
      loading,
      errorMsg,
      locationIssue,
      branches,
      branchDistanceByStore,
      failedStores,
      cachedFallback,
      searchNonce,
      forceOsmFallback,
      targetStores,
      preferAllChains,
      recordMapsResults,
      requestLocation,
      cancelLocation,
      skipLocation,
      restoreLocation,
      searchArea,
      retryLookup,
      travelPrefs,
      updateTravelPrefs,
    ]
  );

  return (
    <NearbyStoresContext.Provider value={value}>
      {children}
    </NearbyStoresContext.Provider>
  );
}

export function useNearbyStores(): NearbyStoresContextValue {
  const ctx = useContext(NearbyStoresContext);
  if (!ctx) {
    throw new Error('useNearbyStores must be used inside NearbyStoresProvider');
  }
  return ctx;
}
