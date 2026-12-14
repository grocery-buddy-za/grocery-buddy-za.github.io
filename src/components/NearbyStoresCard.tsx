/// <reference types="google.maps" />
import {
  AdvancedMarker,
  APIProvider,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useAdvancedMarkerRef,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  AlertTriangle,
  Clock,
  ExternalLink,
  Loader2,
  LocateFixed,
  MapPin,
  Navigation,
  RefreshCw,
  Search,
  WifiOff,
  X,
} from 'lucide-react';
import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {SHOPS} from '../data/categories';
import {GB_MAP_COLORS} from '../design-system/tokens';
import {getApiJson} from '../lib/api';
import {t} from '../lib/i18n';
import type {LanguageCode, ShopKey, ShopMode} from '../types/grocery';
import {ShopLogo} from './ShopLogo';

interface NearbyStoresCardProps {
  language: LanguageCode;
  mapsApiKey: string;
  mapsQuotaExceeded: boolean;
  mode: ShopMode;
  activeSplitStores: ShopKey[];
  onNotify: (msg: string) => void;
}

interface StoreBranchResult {
  store: ShopKey;
  storeLabel: string;
  color: string;
  placeId: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
  distanceKm: number | null;
  googleMapsUri: string;
  businessStatus?: string;
  openingHoursRaw?: string;
  todayHoursLabel?: string;
  isOpenNow?: boolean | null;
  statusLabel?: string;
}

interface LatLngPoint {
  lat: number;
  lng: number;
}

type LocationIssueKind =
  | 'offline'
  | 'denied'
  | 'permanently-denied'
  | 'gps-off'
  | 'timeout'
  | 'unsupported'
  | 'lookup-error';

interface LocationIssue {
  kind: LocationIssueKind;
  title: string;
  detail: string;
  canRetryGps: boolean;
  canRetryLookup?: boolean;
}

const DEFAULT_SA_CENTER: LatLngPoint = {lat: -26.2041, lng: 28.0473};
const LOCATION_SKIPPED_KEY = 'gb_za_location_skipped_v1';
const LAST_BRANCHES_KEY = 'gb_za_last_branches_v1';
const GEO_TOTAL_TIMEOUT_MS = 10_000;
const GEO_HIGH_ACCURACY_TIMEOUT_MS = 5_500;
const API_LOOKUP_TIMEOUT_MS = 10_000;
const MAPS_LIB_TIMEOUT_MS = 8_000;

const AREA_SUGGESTIONS = [
  'Sandton',
  'Soweto',
  'Cape Town CBD',
  'Umhlanga',
  'Pretoria',
  '2196',
];

function isQuotaError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err || '');
  return /RESOURCE_EXHAUSTED|OVER_QUERY_LIMIT|QuotaExceeded|OverQuota|429/i.test(
    msg
  );
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const id = window.setTimeout(() => {
      reject(new Error(`${label} timed out after ${ms}ms`));
    }, ms);
    promise.then(
      (val) => {
        window.clearTimeout(id);
        resolve(val);
      },
      (err) => {
        window.clearTimeout(id);
        reject(err);
      }
    );
  });
}

async function queryGeoPermissionState(): Promise<PermissionState | 'unknown'> {
  try {
    if (!navigator.permissions?.query) return 'unknown';
    const status = await navigator.permissions.query({name: 'geolocation'});
    return status.state;
  } catch {
    return 'unknown';
  }
}

function readCachedBranches(): {
  areaLabel: string;
  branches: StoreBranchResult[];
} | null {
  try {
    const raw = localStorage.getItem(LAST_BRANCHES_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as {
      areaLabel?: string;
      branches?: StoreBranchResult[];
      savedAt?: number;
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

function writeCachedBranches(areaLabel: string, branches: StoreBranchResult[]) {
  if (branches.length === 0) return;
  try {
    localStorage.setItem(
      LAST_BRANCHES_KEY,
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

function StoreMarkerWithWindow({
  branch,
  selected,
  onSelect,
  onClose,
}: {
  branch: StoreBranchResult;
  selected: boolean;
  onSelect: () => void;
  onClose: () => void;
}) {
  const [markerRef, marker] = useAdvancedMarkerRef();

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={{lat: branch.lat, lng: branch.lng}}
        title={`${branch.storeLabel} - ${branch.name}`}
        zIndex={selected ? 1000 : 10}
        onClick={onSelect}
      >
        <Pin
          background={branch.color}
          borderColor={GB_MAP_COLORS.pinBorder}
          glyphColor={GB_MAP_COLORS.pinGlyph}
        />
      </AdvancedMarker>
      {selected && marker && (
        <InfoWindow anchor={marker} pixelOffset={[0, -4]} onCloseClick={onClose}>
          <div className="max-w-[220px] p-0.5 text-zinc-900">
            <p className="text-xs font-bold">{branch.name}</p>
            {branch.address && (
              <p className="mt-0.5 text-xs text-zinc-600">
                {branch.address}
              </p>
            )}
            {branch.distanceKm !== null && (
              <p className="mt-1 text-xs font-semibold text-emerald-700">
                {branch.distanceKm.toFixed(1)} km away
              </p>
            )}
            <a
              href={branch.googleMapsUri}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-1.5 inline-flex min-h-[44px] items-center gap-1 text-xs font-semibold text-orange-700 hover:underline"
            >
              <span>Directions</span>
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        </InfoWindow>
      )}
    </>
  );
}

function MapsStoreFinderInner({
  targetStores,
  userCoords,
  areaQuery,
  searchNonce,
  onResults,
  onFailedStores,
  onLoadingChange,
  onErrorChange,
  onFallbackToOsm,
}: {
  targetStores: ShopKey[];
  userCoords: LatLngPoint | null;
  areaQuery: string;
  searchNonce: number;
  onResults: (branches: StoreBranchResult[]) => void;
  onFailedStores: (failed: ShopKey[]) => void;
  onLoadingChange: (loading: boolean) => void;
  onErrorChange: (msg: string | null) => void;
  onFallbackToOsm: () => void;
}) {
  const map = useMap();
  const placesLib = useMapsLibrary('places');
  const coreLib = useMapsLibrary('core');
  const geometryLib = useMapsLibrary('geometry');
  const [selectedPlaceId, setSelectedPlaceId] = useState<string | null>(null);
  const [branches, setBranches] = useState<StoreBranchResult[]>([]);

  // If Google Maps Places library fails to load within 8s (blocked/offline/slow), fall back to OSM
  useEffect(() => {
    if (placesLib || searchNonce === 0) return;
    const id = window.setTimeout(() => {
      onLoadingChange(false);
      onFallbackToOsm();
    }, MAPS_LIB_TIMEOUT_MS);
    return () => window.clearTimeout(id);
  }, [placesLib, searchNonce, onLoadingChange, onFallbackToOsm]);

  useEffect(() => {
    if (!placesLib || searchNonce === 0) return;
    if (!userCoords && !areaQuery.trim()) return;

    let cancelled = false;
    onLoadingChange(true);
    onErrorChange(null);
    onFailedStores([]);

    (async () => {
      try {
        const PlaceClass = placesLib.Place;
        const found: StoreBranchResult[] = [];
        const failed: ShopKey[] = [];
        const deadlineAt = Date.now() + API_LOOKUP_TIMEOUT_MS;

        const tasks = targetStores.map(async (storeKey) => {
          const shop = SHOPS.find((s) => s.key === storeKey);
          if (!shop) return;

          const remaining = deadlineAt - Date.now();
          if (remaining <= 500) {
            failed.push(storeKey);
            return;
          }

          const placeLabel =
            storeKey === 'woolworths'
              ? 'Woolworths Food'
              : storeKey === 'makro'
                ? 'Makro'
                : storeKey === 'dischem'
                  ? 'Dis-Chem Pharmacy'
                  : storeKey === 'clicks'
                    ? 'Clicks Pharmacy'
                    : `${shop.label} supermarket`;
          const queryText = userCoords
            ? placeLabel
            : `${placeLabel} near ${areaQuery.trim()}, South Africa`;

          const request = {
            textQuery: queryText,
            fields: [
              'id',
              'displayName',
              'formattedAddress',
              'location',
              'googleMapsURI',
              'businessStatus',
              'regularOpeningHours',
              'currentOpeningHours',
            ],
            language: 'en',
            region: 'ZA',
            maxResultCount: 3,
            ...(userCoords
              ? {
                  locationBias: {
                    center: userCoords,
                    radius: 18000,
                  },
                }
              : {}),
          };

          try {
            const {places} = await withTimeout(
              PlaceClass.searchByText(request),
              Math.min(5500, remaining),
              `${shop.label} branch lookup`
            );
            const candidates = (places || [])
              .map((p: google.maps.places.Place): StoreBranchResult | null => {
                const loc = p.location;
                if (!loc) return null;
                const lat = typeof loc.lat === 'function' ? loc.lat() : Number(loc.lat);
                const lng = typeof loc.lng === 'function' ? loc.lng() : Number(loc.lng);
                if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;

                let distanceKm: number | null = null;
                if (userCoords && geometryLib && coreLib) {
                  const from = new coreLib.LatLng(userCoords.lat, userCoords.lng);
                  const to = new coreLib.LatLng(lat, lng);
                  distanceKm =
                    geometryLib.spherical.computeDistanceBetween(from, to) / 1000;
                }

                const fallbackDir = `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&destination_place_id=${encodeURIComponent(p.id || '')}`;
                const hoursObj = p.currentOpeningHours || p.regularOpeningHours;
                const weekdayDescs = hoursObj?.weekdayDescriptions;
                const jhbIdx = (new Date().getDay() + 6) % 7;
                const todayHoursLabel = weekdayDescs?.[jhbIdx]?.replace(/^[^:]+:\s*/, '');

                return {
                  store: storeKey,
                  storeLabel: shop.label,
                  color: shop.color,
                  placeId: p.id || `${storeKey}-${lat}-${lng}`,
                  name: p.displayName || shop.label,
                  address: p.formattedAddress || '',
                  lat,
                  lng,
                  distanceKm,
                  googleMapsUri: p.googleMapsURI || fallbackDir,
                  businessStatus: p.businessStatus || undefined,
                  todayHoursLabel: todayHoursLabel || undefined,
                };
              })
              .filter((x: StoreBranchResult | null): x is StoreBranchResult =>
                Boolean(x)
              );

            if (candidates.length > 0) {
              if (userCoords) {
                candidates.sort(
                  (a: StoreBranchResult, b: StoreBranchResult) =>
                    (a.distanceKm ?? Number.POSITIVE_INFINITY) -
                    (b.distanceKm ?? Number.POSITIVE_INFINITY)
                );
              }
              found.push(candidates[0]);
            }
          } catch (err) {
            if (isQuotaError(err)) {
              throw err;
            }
            failed.push(storeKey);
          }
        });

        await Promise.all(tasks);

        if (cancelled) return;
        found.sort(
          (a, b) =>
            (a.distanceKm ?? Number.POSITIVE_INFINITY) -
            (b.distanceKm ?? Number.POSITIVE_INFINITY)
        );
        setBranches(found);
        onResults(found);
        onFailedStores(failed);
        setSelectedPlaceId(found[0]?.placeId || null);

        if (found.length === 0 && failed.length > 0) {
          onErrorChange(
            'Branch lookup timed out. Check your connection, tap Retry, or open map links below.'
          );
        }

        if (map && coreLib) {
          if (found.length > 0) {
            const bounds = new coreLib.LatLngBounds();
            if (userCoords) bounds.extend(userCoords);
            for (const b of found) {
              bounds.extend({lat: b.lat, lng: b.lng});
            }
            map.fitBounds(bounds, 56);
          } else if (userCoords) {
            map.panTo(userCoords);
            map.setZoom(13);
          }
        }
      } catch (err) {
        if (cancelled) return;
        if (isQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        onErrorChange(
          'Could not look up nearby branches right now. Check your connection, tap Retry, or try another suburb.'
        );
      } finally {
        if (!cancelled) onLoadingChange(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    placesLib,
    coreLib,
    geometryLib,
    map,
    searchNonce,
    targetStores,
    userCoords,
    areaQuery,
    onResults,
    onFailedStores,
    onLoadingChange,
    onErrorChange,
  ]);

  return (
    <div className="h-[260px] sm:h-[300px] w-full overflow-hidden rounded-xl">
      <GoogleMap
        defaultCenter={userCoords || DEFAULT_SA_CENTER}
        defaultZoom={12}
        mapId="DEMO_MAP_ID"
        gestureHandling="greedy"
        disableDefaultUI={false}
        streetViewControl={false}
        mapTypeControl={false}
        internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
        className="h-full w-full"
        onClick={() => setSelectedPlaceId(null)}
      >
        {userCoords && (
          <AdvancedMarker position={userCoords} title="Your location" zIndex={1200}>
            <Pin
              background={GB_MAP_COLORS.pinOrange}
              borderColor={GB_MAP_COLORS.pinBorder}
              glyphColor={GB_MAP_COLORS.pinGlyph}
            />
          </AdvancedMarker>
        )}
        {branches.map((b) => (
          <StoreMarkerWithWindow
            key={b.placeId}
            branch={b}
            selected={selectedPlaceId === b.placeId}
            onSelect={() => {
              setSelectedPlaceId(b.placeId);
              map?.panTo({lat: b.lat, lng: b.lng});
            }}
            onClose={() => setSelectedPlaceId(null)}
          />
        ))}
      </GoogleMap>
    </div>
  );
}

export function NearbyStoresCard({
  language,
  mapsApiKey,
  mapsQuotaExceeded,
  mode,
  activeSplitStores,
  onNotify,
}: NearbyStoresCardProps) {
  const areaInputRef = useRef<HTMLInputElement | null>(null);
  const geoRequestIdRef = useRef(0);
  const geoWatchdogRef = useRef<number | null>(null);

  const [skipped, setSkipped] = useState<boolean>(() => readSkippedPreference());
  const [areaInput, setAreaInput] = useState('');
  const [activeArea, setActiveArea] = useState('');
  const [resolvedArea, setResolvedArea] = useState('');
  const [userCoords, setUserCoords] = useState<LatLngPoint | null>(null);
  const [showAllChains, setShowAllChains] = useState(false);
  const [searchNonce, setSearchNonce] = useState(0);
  const [loading, setLoading] = useState(false);
  const [locating, setLocating] = useState(false);
  const [locatingHint, setLocatingHint] = useState('Locating...');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [locationIssue, setLocationIssue] = useState<LocationIssue | null>(null);
  const [forceOsmFallback, setForceOsmFallback] = useState(false);
  const [branches, setBranches] = useState<StoreBranchResult[]>([]);
  const [failedStores, setFailedStores] = useState<ShopKey[]>([]);
  const [cachedFallback, setCachedFallback] = useState<{
    areaLabel: string;
    branches: StoreBranchResult[];
  } | null>(() => readCachedBranches());

  const targetStores = useMemo<ShopKey[]>(() => {
    if (showAllChains) {
      return ['checkers', 'pnp', 'shoprite', 'woolworths', 'makro', 'dischem', 'clicks'];
    }
    if (mode !== 'mix') return [mode];
    if (activeSplitStores.length > 0) return activeSplitStores;
    return ['checkers', 'pnp', 'shoprite', 'woolworths', 'makro', 'dischem', 'clicks'];
  }, [mode, activeSplitStores, showAllChains]);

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

  // Re-run nearby search automatically when shop selection changes and location is already known
  useEffect(() => {
    if (searchNonce > 0 && (userCoords || activeArea)) {
      setSearchNonce((n) => n + 1);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetStores.join(',')]);

  const handleCancelLocation = useCallback(() => {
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

  const handleSkipLocation = useCallback(() => {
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

  const handleRestoreLocation = useCallback(() => {
    setSkipped(false);
    try {
      localStorage.removeItem(LOCATION_SKIPPED_KEY);
    } catch {
      // ignore storage errors
    }
  }, []);

  const handleUseLocation = useCallback(() => {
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
      onNotify(issue.title);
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
      onNotify(issue.title);
      return;
    }

    const requestId = ++geoRequestIdRef.current;
    clearGeoWatchdog();
    setLocating(true);
    setLocatingHint('Getting GPS fix...');
    setErrorMsg(null);
    setLocationIssue(null);
    setSkipped(false);

    const startedAt = Date.now();
    let settled = false;

    const finishWithIssue = (issue: LocationIssue) => {
      if (settled || geoRequestIdRef.current !== requestId) return;
      settled = true;
      clearGeoWatchdog();
      setLocating(false);
      setLocatingHint('Locating...');
      setLocationIssue(issue);
      onNotify(issue.title);
    };

    const finishWithPosition = (pos: GeolocationPosition) => {
      if (settled || geoRequestIdRef.current !== requestId) return;
      settled = true;
      clearGeoWatchdog();
      setUserCoords({
        lat: pos.coords.latitude,
        lng: pos.coords.longitude,
      });
      setActiveArea('');
      setResolvedArea('');
      setLocationIssue(null);
      setLocating(false);
      setLocatingHint('Locating...');
      setSearchNonce((n) => n + 1);
    };

    // Hard JS watchdog (~10s) so a hung browser/WebView callback can NEVER spin forever
    geoWatchdogRef.current = window.setTimeout(() => {
      finishWithIssue({
        kind: 'timeout',
        title: 'Location timed out after 10 seconds',
        detail:
          'GPS signal may be weak indoors or location services may be paused. Tap Retry, enter your suburb/postcode manually, or skip location.',
        canRetryGps: true,
      });
    }, GEO_TOTAL_TIMEOUT_MS);

    const runGeoLookup = (highAccuracy: boolean, timeoutMs: number) => {
      try {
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

            // If high-accuracy GPS failed/timed out early, fall back once to network/coarse location
            const remaining = GEO_TOTAL_TIMEOUT_MS - (Date.now() - startedAt);
            if (highAccuracy && remaining >= 2000) {
              setLocatingHint('Weak GPS — trying network location...');
              runGeoLookup(false, remaining - 300);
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
            enableHighAccuracy: highAccuracy,
            timeout: Math.max(1500, timeoutMs),
            maximumAge: 120_000,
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
      runGeoLookup(true, GEO_HIGH_ACCURACY_TIMEOUT_MS);
    });
  }, [clearGeoWatchdog, onNotify]);

  const handleAreaSearch = (areaValue?: string) => {
    const clean = (areaValue ?? areaInput).trim();
    if (!clean) {
      setLocationIssue({
        kind: 'lookup-error',
        title: 'Enter a suburb, town or postcode',
        detail: 'For example: Sandton, Bellville, Umhlanga, or 2196.',
        canRetryGps: false,
      });
      areaInputRef.current?.focus();
      return;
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
      return;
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
  };

  const selectedShopLabel =
    mode === 'mix'
      ? activeSplitStores.length > 0
        ? activeSplitStores
            .map((k) => SHOPS.find((s) => s.key === k)?.label || k)
            .join(', ')
        : 'Checkers, Pick n Pay, Shoprite, Woolworths, Makro, Dis-Chem & Clicks'
      : SHOPS.find((s) => s.key === mode)?.label || 'Selected shop';

  const canUseEmbeddedMaps =
    Boolean(mapsApiKey) && !mapsQuotaExceeded && !forceOsmFallback;
  const [osmBranches, setOsmBranches] = useState<StoreBranchResult[]>([]);
  const [osmLoading, setOsmLoading] = useState(false);

  const handleMapsResults = useCallback(
    (found: StoreBranchResult[]) => {
      setBranches(found);
      if (found.length > 0) {
        const label = activeArea || 'your location';
        writeCachedBranches(label, found);
        setCachedFallback({areaLabel: label, branches: found});
      }
    },
    [activeArea]
  );

  // When embedded Google Maps is disabled (or timed out), look up nearest SA stores + OSM opening_hours via backend with a 10s AbortController timeout
  useEffect(() => {
    if (canUseEmbeddedMaps || searchNonce === 0) return;
    if (!userCoords && !activeArea.trim()) return;

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setOsmLoading(false);
      setLocationIssue({
        kind: 'offline',
        title: 'You appear to be offline',
        detail:
          'Could not contact the branch finder without internet. Reconnect and tap Retry.',
        canRetryGps: Boolean(userCoords),
        canRetryLookup: true,
      });
      return;
    }

    let cancelled = false;
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), API_LOOKUP_TIMEOUT_MS);

    setOsmLoading(true);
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
          };
        });
        setOsmBranches(mapped);
        setFailedStores(Array.isArray(res.failedStores) ? res.failedStores : []);
        if (res.area) setResolvedArea(res.area);
        if (mapped.length > 0) {
          const label = res.area || activeArea || 'your location';
          writeCachedBranches(label, mapped);
          setCachedFallback({areaLabel: label, branches: mapped});
        } else if (Array.isArray(res.failedStores) && res.failedStores.length > 0) {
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
        setOsmBranches([]);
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
      })
      .finally(() => {
        window.clearTimeout(timeoutId);
        if (!cancelled) setOsmLoading(false);
      });

    return () => {
      cancelled = true;
      window.clearTimeout(timeoutId);
      controller.abort();
    };
  }, [canUseEmbeddedMaps, searchNonce, userCoords, activeArea, targetStores]);

  const buildExternalMapsSearchUrl = (shopLabel: string) => {
    if (userCoords) {
      return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
        `${shopLabel} near ${userCoords.lat.toFixed(5)},${userCoords.lng.toFixed(5)}`
      )}`;
    }
    const q = activeArea || areaInput.trim();
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
      q ? `${shopLabel} near ${q}, South Africa` : `${shopLabel} South Africa`
    )}`;
  };

  if (skipped) {
    return (
      <section
        id="nearest-shops-section"
        className="rounded-2xl bg-white dark:bg-zinc-900 p-4 sm:p-5 shadow-[0_2px_10px_rgba(15,23,42,0.05)] dark:shadow-none flex flex-wrap items-center justify-between gap-3"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <MapPin
            className="h-4 w-4 shrink-0 text-zinc-400"
            aria-hidden="true"
          />
          <p className="text-xs text-zinc-600 dark:text-zinc-300">
            Location skipped — all grocery prices and specials are still available.
          </p>
        </div>
        <button
          type="button"
          onClick={handleRestoreLocation}
          className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 px-3 text-xs font-semibold text-zinc-800 dark:text-zinc-100 hover:bg-zinc-200 dark:hover:bg-zinc-700"
        >
          <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Find nearest shops</span>
        </button>
      </section>
    );
  }

  const failedLabels = failedStores
    .map((k) => SHOPS.find((s) => s.key === k)?.label || k)
    .filter(Boolean);

  return (
    <section
      id="nearest-shops-section"
      className="h-full rounded-2xl bg-white dark:bg-zinc-900 p-5 shadow-[0_2px_10px_rgba(15,23,42,0.05)] dark:shadow-none"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h3 className="text-base font-bold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
            <MapPin
              className="h-4 w-4 shrink-0 text-orange-700 dark:text-orange-300"
              aria-hidden="true"
            />
            <span>{t(language, 'nearest_shops_title')}</span>
          </h3>
          <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400 break-words">
            Showing nearest branches for:{' '}
            <span className="font-semibold text-zinc-800 dark:text-zinc-200">
              {showAllChains
                ? 'Checkers, Pick n Pay, Shoprite, Woolworths, Makro, Dis-Chem & Clicks'
                : selectedShopLabel}
            </span>
            {resolvedArea && userCoords ? ` near ${resolvedArea}` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setShowAllChains((v) => !v)}
            className="min-h-[44px] rounded-lg bg-zinc-100 dark:bg-zinc-800/80 px-2.5 text-xs font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200/80 dark:hover:bg-zinc-700"
          >
            {showAllChains ? 'Match selected shop' : 'Show all 7 chains'}
          </button>
          <button
            type="button"
            onClick={handleSkipLocation}
            className="min-h-[44px] rounded-lg px-2.5 text-xs font-medium text-zinc-500 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-800 dark:hover:text-zinc-200"
          >
            Skip location
          </button>
        </div>
      </div>

      {/* Location Controls */}
      <div className="mt-3.5 flex flex-col gap-2 sm:flex-row">
        <div className="flex gap-2 shrink-0">
          <button
            type="button"
            onClick={handleUseLocation}
            disabled={locating}
            className="inline-flex min-h-[44px] flex-1 sm:flex-initial shrink-0 items-center justify-center gap-1.5 rounded-xl bg-zinc-900 dark:bg-zinc-100 px-3.5 text-xs font-semibold text-white dark:text-zinc-900 hover:bg-zinc-800 dark:hover:bg-zinc-200 disabled:opacity-70"
          >
            {locating ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" aria-hidden="true" />
            ) : (
              <LocateFixed className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            )}
            <span>{locating ? locatingHint : t(language, 'use_my_location')}</span>
          </button>

          {locating && (
            <button
              type="button"
              onClick={handleCancelLocation}
              aria-label="Cancel location check"
              className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1 rounded-xl bg-zinc-100 dark:bg-zinc-800 px-3 text-xs font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200 dark:hover:bg-zinc-700"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Cancel</span>
            </button>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleAreaSearch();
          }}
          className="flex flex-1 gap-2 min-w-0"
        >
          <input
            ref={areaInputRef}
            type="text"
            value={areaInput}
            onChange={(e) => setAreaInput(e.target.value)}
            placeholder="Suburb, town or postcode (e.g. Sandton, Bellville, 2196)"
            aria-label="Suburb, town or postcode for nearest stores"
            className="min-h-[44px] flex-1 min-w-0 rounded-xl bg-zinc-100/90 dark:bg-zinc-950 px-3 text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:ring-2 focus:ring-orange-600/40 focus:outline-none"
          />
          <button
            type="submit"
            className="inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-xl bg-zinc-100 dark:bg-zinc-800 px-3 text-xs font-semibold text-zinc-800 dark:text-zinc-100 hover:bg-zinc-200/80 dark:hover:bg-zinc-700"
          >
            <Search className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Find</span>
          </button>
        </form>
      </div>

      {/* Inline Location / Lookup Error with Retry, Manual Entry & Skip */}
      {locationIssue && (
        <div
          role="alert"
          className="mt-3 rounded-xl border border-amber-200/90 dark:border-amber-900/60 bg-amber-50/90 dark:bg-amber-950/35 p-3 text-xs text-amber-950 dark:text-amber-200 space-y-2"
        >
          <div className="flex items-start gap-2">
            {locationIssue.kind === 'offline' ? (
              <WifiOff className="h-4 w-4 shrink-0 mt-0.5 text-amber-700 dark:text-amber-300" aria-hidden="true" />
            ) : (
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-700 dark:text-amber-300" aria-hidden="true" />
            )}
            <div className="min-w-0 flex-1">
              <p className="font-bold">{locationIssue.title}</p>
              <p className="mt-0.5 text-xs text-amber-900/90 dark:text-amber-200/90">
                {locationIssue.detail}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 pl-6">
            {locationIssue.canRetryGps && (
              <button
                type="button"
                onClick={handleUseLocation}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-amber-900 dark:bg-amber-200 px-3 text-xs font-semibold text-white dark:text-amber-950 hover:opacity-90"
              >
                <RefreshCw className="h-3 w-3" aria-hidden="true" />
                <span>Retry location</span>
              </button>
            )}
            {locationIssue.canRetryLookup && (userCoords || activeArea) && (
              <button
                type="button"
                onClick={() => {
                  setLocationIssue(null);
                  setErrorMsg(null);
                  setSearchNonce((n) => n + 1);
                }}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-amber-900 dark:bg-amber-200 px-3 text-xs font-semibold text-white dark:text-amber-950 hover:opacity-90"
              >
                <RefreshCw className="h-3 w-3" aria-hidden="true" />
                <span>Retry search</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => areaInputRef.current?.focus()}
              className="inline-flex min-h-[44px] items-center rounded-lg bg-white dark:bg-zinc-900 px-3 text-xs font-semibold text-zinc-800 dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              Enter suburb / postcode
            </button>
            <button
              type="button"
              onClick={handleSkipLocation}
              className="inline-flex min-h-[44px] items-center rounded-lg px-2.5 text-xs font-semibold text-amber-900 dark:text-amber-300 hover:underline"
            >
              Skip location
            </button>
          </div>
        </div>
      )}

      {/* Quick SA Area Suggestions */}
      {!userCoords && !activeArea && (
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-zinc-500 dark:text-zinc-400">
            Quick areas:
          </span>
          {AREA_SUGGESTIONS.map((area) => (
            <button
              key={area}
              type="button"
              onClick={() => handleAreaSearch(area)}
              className="min-h-[44px] rounded-lg bg-zinc-100 dark:bg-zinc-800/70 px-3 py-1 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200/80 dark:hover:bg-zinc-700"
            >
              {area}
            </button>
          ))}
        </div>
      )}

      {/* Cached branches fallback when offline */}
      {locationIssue?.kind === 'offline' &&
        cachedFallback &&
        cachedFallback.branches.length > 0 &&
        osmBranches.length === 0 &&
        branches.length === 0 && (
          <div className="mt-3 space-y-2">
            <p className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">
              Last saved branches ({cachedFallback.areaLabel}):
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {cachedFallback.branches.map((b) => (
                <div
                  key={`cached-${b.placeId}`}
                  className="rounded-xl bg-zinc-50 dark:bg-zinc-950/60 p-3 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <ShopLogo store={b.store} size="sm" />
                    {b.distanceKm !== null && (
                      <span className="font-mono text-xs text-zinc-500 tabular-nums">
                        {b.distanceKm.toFixed(1)} km
                      </span>
                    )}
                  </div>
                  <p className="mt-1.5 font-bold text-zinc-900 dark:text-zinc-100">
                    {b.name}
                  </p>
                  {b.address && (
                    <p className="mt-0.5 text-xs text-zinc-600 dark:text-zinc-400">
                      {b.address}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

      {/* Partial store failure banner */}
      {!loading && !osmLoading && failedLabels.length > 0 && (
        <div
          role="status"
          className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-amber-50/80 dark:bg-amber-950/30 px-3 py-2 text-xs text-amber-900 dark:text-amber-200"
        >
          <span>
            Could not load branch details for: <strong>{failedLabels.join(', ')}</strong>. Use the map links below or retry.
          </span>
          <button
            type="button"
            onClick={() => setSearchNonce((n) => n + 1)}
            className="inline-flex min-h-[44px] items-center gap-1 rounded-lg bg-white dark:bg-zinc-900 px-3 font-semibold text-zinc-800 dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <RefreshCw className="h-3 w-3" aria-hidden="true" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {/* Embedded Interactive Map + Places Results */}
      {canUseEmbeddedMaps && (userCoords || activeArea) && (
        <div className="mt-4 space-y-3">
          <APIProvider
            apiKey={mapsApiKey}
            libraries={['places', 'marker', 'geometry', 'core']}
            language={language === 'af' ? 'af' : 'en'}
            region="ZA"
          >
            <MapsStoreFinderInner
              targetStores={targetStores}
              userCoords={userCoords}
              areaQuery={activeArea}
              searchNonce={searchNonce}
              onResults={handleMapsResults}
              onFailedStores={setFailedStores}
              onLoadingChange={setLoading}
              onErrorChange={setErrorMsg}
              onFallbackToOsm={() => setForceOsmFallback(true)}
            />
          </APIProvider>

          {loading && (
            <p className="inline-flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
              <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" aria-hidden="true" />
              <span>
                Finding nearest branches near {userCoords ? 'your location' : activeArea}...
              </span>
            </p>
          )}

          {errorMsg && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-amber-50 dark:bg-amber-950/35 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
              <span>{errorMsg}</span>
              <button
                type="button"
                onClick={() => {
                  setErrorMsg(null);
                  setSearchNonce((n) => n + 1);
                }}
                className="inline-flex min-h-[44px] items-center gap-1 rounded-lg bg-white dark:bg-zinc-900 px-3 text-xs font-semibold text-zinc-800 dark:text-zinc-100"
              >
                <RefreshCw className="h-3 w-3" aria-hidden="true" />
                <span>Retry</span>
              </button>
            </div>
          )}

          {!loading && branches.length > 0 && (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {branches.map((b) => (
                <div
                  key={b.placeId}
                  className="flex flex-col justify-between rounded-xl bg-zinc-50/90 dark:bg-zinc-950/60 p-3 min-w-0"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <ShopLogo store={b.store} size="sm" />
                      {b.distanceKm !== null && (
                        <span className="font-mono text-xs font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                          {b.distanceKm.toFixed(1)} km
                        </span>
                      )}
                    </div>
                    <p className="mt-2 text-xs font-bold text-zinc-900 dark:text-zinc-100 break-words">
                      {b.name}
                    </p>
                    {b.address && (
                      <p className="mt-0.5 text-xs text-zinc-600 dark:text-zinc-400 break-words">
                        {b.address}
                      </p>
                    )}
                    <p className="mt-1.5 inline-flex items-center gap-1 text-xs text-zinc-600 dark:text-zinc-400">
                      <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
                      <span>
                        {b.statusLabel || b.todayHoursLabel || 'Hours not listed in map data'}
                      </span>
                    </p>
                  </div>
                  <a
                    href={b.googleMapsUri}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-2.5 inline-flex items-center gap-1 text-xs font-semibold text-orange-700 dark:text-orange-300 hover:underline"
                  >
                    <Navigation className="h-3 w-3" aria-hidden="true" />
                    <span>Directions</span>
                  </a>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* OSM Nominatim branch results + open/closing hours + map links when embedded Maps is disabled */}
      {(!canUseEmbeddedMaps || errorMsg) && (userCoords || activeArea) && (
        <div className="mt-4 space-y-3">
          {osmLoading && (
            <p className="inline-flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
              <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" aria-hidden="true" />
              <span>
                Checking nearest branches &amp; store hours near{' '}
                {userCoords ? resolvedArea || 'your location' : activeArea}...
              </span>
            </p>
          )}

          {!osmLoading && osmBranches.length > 0 && (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {osmBranches.map((b) => (
                <div
                  key={b.placeId}
                  className="flex flex-col justify-between rounded-xl bg-zinc-50/90 dark:bg-zinc-950/60 p-3 min-w-0"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <ShopLogo store={b.store} size="sm" />
                      <div className="flex items-center gap-1.5">
                        {b.isOpenNow !== undefined && b.isOpenNow !== null && (
                          <span
                            className={`rounded-md px-1.5 py-0.5 text-xs font-bold ${
                              b.isOpenNow
                                ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                                : 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300'
                            }`}
                          >
                            {b.isOpenNow ? 'Open' : 'Closed'}
                          </span>
                        )}
                        {b.distanceKm !== null && (
                          <span className="font-mono text-xs font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                            {b.distanceKm.toFixed(1)} km
                          </span>
                        )}
                      </div>
                    </div>
                    <p className="mt-2 text-xs font-bold text-zinc-900 dark:text-zinc-100 break-words">
                      {b.name}
                    </p>
                    {b.address && (
                      <p className="mt-0.5 text-xs text-zinc-600 dark:text-zinc-400 break-words">
                        {b.address}
                      </p>
                    )}
                    <p className="mt-1.5 flex items-start gap-1 text-xs text-zinc-600 dark:text-zinc-400">
                      <Clock className="h-3 w-3 shrink-0 mt-0.5" aria-hidden="true" />
                      <span>
                        {b.statusLabel
                          ? b.todayHoursLabel && b.statusLabel !== b.todayHoursLabel
                            ? `${b.statusLabel} (${b.todayHoursLabel})`
                            : b.statusLabel
                          : b.todayHoursLabel || 'Hours not listed in map data'}
                      </span>
                    </p>
                  </div>
                  <div className="mt-2.5 flex items-center justify-between gap-2">
                    <a
                      href={b.googleMapsUri}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-orange-700 dark:text-orange-300 hover:underline"
                    >
                      <Navigation className="h-3 w-3" aria-hidden="true" />
                      <span>Directions</span>
                    </a>
                    <a
                      href={buildExternalMapsSearchUrl(b.storeLabel)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-medium text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200"
                    >
                      <span>Open map</span>
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </a>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Direct map search links for any chains not returned by OSM search */}
          {!osmLoading &&
            (() => {
              const matchedStores = new Set(osmBranches.map((b) => b.store));
              const remaining = targetStores.filter((k) => !matchedStores.has(k));
              if (remaining.length === 0) return null;
              return (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {remaining.map((storeKey) => {
                    const shop = SHOPS.find((s) => s.key === storeKey);
                    if (!shop) return null;
                    return (
                      <a
                        key={shop.key}
                        href={buildExternalMapsSearchUrl(shop.label)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-between gap-2 rounded-xl bg-zinc-100/80 dark:bg-zinc-800/60 p-3 text-xs font-semibold text-zinc-800 dark:text-zinc-100 hover:bg-zinc-200/80 dark:hover:bg-zinc-700"
                      >
                        <ShopLogo store={shop.key} size="sm" />
                        <span className="inline-flex items-center gap-1 text-orange-700 dark:text-orange-300">
                          <span>Open map</span>
                          <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        </span>
                      </a>
                    );
                  })}
                </div>
              );
            })()}
        </div>
      )}
    </section>
  );
}
