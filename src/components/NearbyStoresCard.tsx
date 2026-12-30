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
import {
  type LatLngPoint,
  useNearbyStores,
} from '../hooks/useNearbyStores';
import {t} from '../lib/i18n';
import {
  buildTwoDecimalAreaCacheKey,
  haversineDistanceKm,
  readAreaCachedBranches,
  type StoreBranchResult,
} from '../lib/whereToBuy';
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

const DEFAULT_SA_CENTER: LatLngPoint = {lat: -26.2041, lng: 28.0473};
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

function formatGoogleOpenStatus(
  isOpenNow: boolean | null,
  todayHoursLabel?: string
): string | undefined {
  const cleanHours = todayHoursLabel?.trim();
  if (isOpenNow === true) {
    return cleanHours ? `Open · ${cleanHours}` : 'Open now';
  }
  if (isOpenNow === false) {
    return cleanHours ? `Closed · ${cleanHours}` : 'Closed now';
  }
  return cleanHours || undefined;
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
  visibleStores,
  userCoords,
  areaQuery,
  searchNonce,
  onResults,
  onLoadingChange,
  onErrorChange,
  onFallbackToOsm,
}: {
  targetStores: ShopKey[];
  visibleStores: ShopKey[];
  userCoords: LatLngPoint | null;
  areaQuery: string;
  searchNonce: number;
  onResults: (branches: StoreBranchResult[], failed?: ShopKey[]) => void;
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

    const cacheKey = buildTwoDecimalAreaCacheKey({
      coords: userCoords,
      area: areaQuery,
      stores: targetStores,
    });
    const areaCached = readAreaCachedBranches(cacheKey);
    if (areaCached && areaCached.branches.length > 0) {
      setBranches(areaCached.branches);
      onResults(areaCached.branches, areaCached.failedStores || []);
      setSelectedPlaceId(areaCached.branches[0]?.placeId || null);
      onLoadingChange(false);
      if (map && coreLib) {
        const bounds = new coreLib.LatLngBounds();
        if (userCoords) bounds.extend(userCoords);
        for (const b of areaCached.branches) {
          bounds.extend({lat: b.lat, lng: b.lng});
        }
        map.fitBounds(bounds, 56);
      }
      return;
    }

    let cancelled = false;
    onLoadingChange(true);
    onErrorChange(null);

    (async () => {
      try {
        const PlaceClass = placesLib.Place;
        const found: StoreBranchResult[] = [];
        const failed: ShopKey[] = [];
        const deadlineAt = Date.now() + API_LOOKUP_TIMEOUT_MS;

        let distanceOrigin: LatLngPoint | null = userCoords;
        if (!distanceOrigin && areaQuery.trim()) {
          try {
            const {places: areaPlaces} = await withTimeout(
              PlaceClass.searchByText({
                textQuery: `${areaQuery.trim()}, South Africa`,
                fields: ['location'],
                language: 'en',
                region: 'ZA',
                maxResultCount: 1,
              }),
              3500,
              'Area center lookup'
            );
            const areaLoc = areaPlaces?.[0]?.location;
            if (areaLoc) {
              const areaLat =
                typeof areaLoc.lat === 'function' ? areaLoc.lat() : Number(areaLoc.lat);
              const areaLng =
                typeof areaLoc.lng === 'function' ? areaLoc.lng() : Number(areaLoc.lng);
              if (Number.isFinite(areaLat) && Number.isFinite(areaLng)) {
                distanceOrigin = {lat: areaLat, lng: areaLng};
              }
            }
          } catch {
            // Distance origin falls back cleanly if area center lookup fails
          }
        }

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
          const queryText = distanceOrigin
            ? areaQuery.trim()
              ? `${placeLabel} near ${areaQuery.trim()}, South Africa`
              : placeLabel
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
              'utcOffsetMinutes',
              'nationalPhoneNumber',
            ],
            language: 'en',
            region: 'ZA',
            maxResultCount: 3,
            ...(distanceOrigin
              ? {
                  locationBias: {
                    center: distanceOrigin,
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
            const candidates: Array<{
              branch: StoreBranchResult;
              place: google.maps.places.Place;
            }> = (places || [])
              .map((p: google.maps.places.Place) => {
                const loc = p.location;
                if (!loc) return null;
                const lat = typeof loc.lat === 'function' ? loc.lat() : Number(loc.lat);
                const lng = typeof loc.lng === 'function' ? loc.lng() : Number(loc.lng);
                if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;

                let distanceKm: number | null = null;
                if (distanceOrigin) {
                  if (geometryLib && coreLib) {
                    const from = new coreLib.LatLng(distanceOrigin.lat, distanceOrigin.lng);
                    const to = new coreLib.LatLng(lat, lng);
                    distanceKm =
                      geometryLib.spherical.computeDistanceBetween(from, to) / 1000;
                  } else {
                    distanceKm = haversineDistanceKm(
                      distanceOrigin.lat,
                      distanceOrigin.lng,
                      lat,
                      lng
                    );
                  }
                }

                const fallbackDir = `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&destination_place_id=${encodeURIComponent(p.id || '')}`;
                const hoursObj = p.currentOpeningHours || p.regularOpeningHours;
                const weekdayDescs = hoursObj?.weekdayDescriptions;
                const jhbIdx = (new Date().getDay() + 6) % 7;
                const todayHoursLabel = weekdayDescs?.[jhbIdx]?.replace(/^[^:]+:\s*/, '');
                const phoneRaw = (p as unknown as {nationalPhoneNumber?: string}).nationalPhoneNumber;

                const branch: StoreBranchResult = {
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
                  isOpenNow: null,
                  statusLabel: todayHoursLabel || undefined,
                  phone: typeof phoneRaw === 'string' && phoneRaw.trim() ? phoneRaw.trim() : undefined,
                };
                return {branch, place: p};
              })
              .filter(
                (
                  x
                ): x is {
                  branch: StoreBranchResult;
                  place: google.maps.places.Place;
                } => Boolean(x)
              );

            if (candidates.length > 0) {
              if (distanceOrigin) {
                candidates.sort(
                  (a, b) =>
                    (a.branch.distanceKm ?? Number.POSITIVE_INFINITY) -
                    (b.branch.distanceKm ?? Number.POSITIVE_INFINITY)
                );
              }
              const winner = candidates[0];
              try {
                const isOpenFn = (
                  winner.place as unknown as {isOpen?: () => Promise<boolean | undefined>}
                ).isOpen;
                if (typeof isOpenFn === 'function') {
                  const openNow = await withTimeout(
                    isOpenFn.call(winner.place),
                    800,
                    'Place isOpen check'
                  );
                  if (typeof openNow === 'boolean') {
                    winner.branch.isOpenNow = openNow;
                    winner.branch.statusLabel = formatGoogleOpenStatus(
                      openNow,
                      winner.branch.todayHoursLabel
                    );
                  }
                }
              } catch {
                // ignore isOpen check failure
              }
              found.push(winner.branch);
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
        onResults(found, failed);
        setSelectedPlaceId(
          found.find((b) => visibleStores.includes(b.store))?.placeId ||
            found[0]?.placeId ||
            null
        );

        if (found.length === 0 && failed.length > 0) {
          onErrorChange(
            'Branch lookup timed out. Check your connection, tap Retry, or open map links below.'
          );
        }

        if (map && coreLib) {
          const mapFocus = found.filter((b) => visibleStores.includes(b.store));
          const fitList = mapFocus.length > 0 ? mapFocus : found;
          if (fitList.length > 0) {
            const bounds = new coreLib.LatLngBounds();
            if (distanceOrigin) bounds.extend(distanceOrigin);
            for (const b of fitList) {
              bounds.extend({lat: b.lat, lng: b.lng});
            }
            map.fitBounds(bounds, 56);
          } else if (distanceOrigin) {
            map.panTo(distanceOrigin);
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
    visibleStores,
    userCoords,
    areaQuery,
    onResults,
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
  const [showAllChains, setShowAllChains] = useState(false);

  const {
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
    failedStores,
    cachedFallback,
    searchNonce,
    forceOsmFallback,
    preferAllChains,
    setTargetStores,
    setForceOsmFallback,
    setUseEmbeddedMapsProvider,
    recordMapsResults,
    setMapsLoadingState,
    setMapsErrorState,
    requestLocation,
    cancelLocation,
    skipLocation,
    restoreLocation,
    searchArea,
    retryLookup,
  } = useNearbyStores();

  const isOnlineOnlyMode =
    mode !== 'mix' && Boolean(SHOPS.find((s) => s.key === mode)?.onlineOnly);

  const visibleChains = useMemo<ShopKey[]>(() => {
    if (showAllChains) {
      return ['checkers', 'pnp', 'shoprite', 'spar', 'woolworths', 'makro', 'dischem', 'clicks'];
    }
    if (mode !== 'mix') {
      return SHOPS.find((s) => s.key === mode)?.onlineOnly ? [] : [mode];
    }
    const physicalSplit = activeSplitStores.filter(
      (k) => !SHOPS.find((s) => s.key === k)?.onlineOnly
    );
    if (physicalSplit.length > 0) return physicalSplit;
    return ['checkers', 'pnp', 'shoprite', 'spar', 'woolworths', 'makro', 'dischem', 'clicks'];
  }, [mode, activeSplitStores, showAllChains]);

  const targetStores = useMemo<ShopKey[]>(() => {
    if (preferAllChains || showAllChains) {
      return ['checkers', 'pnp', 'shoprite', 'spar', 'woolworths', 'makro', 'dischem', 'clicks'];
    }
    return visibleChains;
  }, [preferAllChains, showAllChains, visibleChains]);

  useEffect(() => {
    setTargetStores(targetStores);
  }, [targetStores, setTargetStores]);

  const visibleBranches = useMemo(
    () => branches.filter((b) => visibleChains.includes(b.store)),
    [branches, visibleChains]
  );

  const canUseEmbeddedMaps =
    Boolean(mapsApiKey) && !mapsQuotaExceeded && !forceOsmFallback;

  useEffect(() => {
    setUseEmbeddedMapsProvider(canUseEmbeddedMaps);
    return () => {
      setUseEmbeddedMapsProvider(false);
    };
  }, [canUseEmbeddedMaps, setUseEmbeddedMapsProvider]);

  const handleUseLocation = useCallback(() => {
    requestLocation(onNotify);
  }, [requestLocation, onNotify]);

  const handleAreaSearch = (areaValue?: string) => {
    const ok = searchArea(areaValue);
    if (!ok && !(areaValue ?? areaInput).trim()) {
      areaInputRef.current?.focus();
    }
  };

  const selectedShopLabel =
    mode === 'mix'
      ? activeSplitStores.length > 0
        ? activeSplitStores
            .map((k) => SHOPS.find((s) => s.key === k)?.label || k)
            .join(', ')
        : 'Checkers, Pick n Pay, Shoprite, Woolworths, Makro, Dis-Chem & Clicks'
      : SHOPS.find((s) => s.key === mode)?.label || 'Selected shop';

  const handleMapsResults = useCallback(
    (found: StoreBranchResult[], failed: ShopKey[] = []) => {
      recordMapsResults(found, failed);
    },
    [recordMapsResults]
  );

  const buildExternalMapsSearchUrl = (shopLabel: string) => {
    if (userCoords) {
      return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
        `${shopLabel} near ${userCoords.lat.toFixed(2)},${userCoords.lng.toFixed(2)}`
      )}`;
    }
    const q = activeArea || areaInput.trim();
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
      q ? `${shopLabel} near ${q}, South Africa` : `${shopLabel} South Africa`
    )}`;
  };

  if (isOnlineOnlyMode && !showAllChains) {
    const shopLabel = SHOPS.find((s) => s.key === mode)?.label || 'Selected shop';
    return (
      <section
        id="nearest-shops-section"
        className="rounded-2xl bg-white dark:bg-zinc-900 p-4 sm:p-5 shadow-[0_2px_10px_rgba(15,23,42,0.05)] dark:shadow-none flex flex-wrap items-center justify-between gap-3"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <ShopLogo store={mode as ShopKey} size="sm" />
          <p className="text-xs text-zinc-600 dark:text-zinc-300">
            <strong className="text-zinc-900 dark:text-zinc-100">{shopLabel}</strong> is online only — no physical stores nearby. Prices shown exclude delivery.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAllChains(true)}
          className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 px-3 text-xs font-semibold text-zinc-800 dark:text-zinc-100 hover:bg-zinc-200 dark:hover:bg-zinc-700"
        >
          <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Show physical stores</span>
        </button>
      </section>
    );
  }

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
          onClick={restoreLocation}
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
      className="scroll-mt-20 h-full rounded-2xl bg-white dark:bg-zinc-900 p-5 shadow-[0_2px_10px_rgba(15,23,42,0.05)] dark:shadow-none"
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
                ? 'Checkers, Pick n Pay, Shoprite, SPAR, Woolworths, Makro, Dis-Chem & Clicks'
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
            {showAllChains ? 'Match selected shop' : 'Show all 8 chains'}
          </button>
          <button
            type="button"
            onClick={skipLocation}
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
              onClick={cancelLocation}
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
                onClick={retryLookup}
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
              onClick={skipLocation}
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
      {!loading && failedLabels.length > 0 && (
        <div
          role="status"
          className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-amber-50/80 dark:bg-amber-950/30 px-3 py-2 text-xs text-amber-900 dark:text-amber-200"
        >
          <span>
            Could not load branch details for: <strong>{failedLabels.join(', ')}</strong>. Use the map links below or retry.
          </span>
          <button
            type="button"
            onClick={retryLookup}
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
              visibleStores={visibleChains}
              userCoords={userCoords}
              areaQuery={activeArea}
              searchNonce={searchNonce}
              onResults={handleMapsResults}
              onLoadingChange={setMapsLoadingState}
              onErrorChange={setMapsErrorState}
              onFallbackToOsm={() => setForceOsmFallback(true)}
            />
          </APIProvider>

          {loading && (
            <p className="inline-flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
              <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" aria-hidden="true" />
              <span>
                Finding nearest branches near {userCoords ? 'your area' : activeArea}...
              </span>
            </p>
          )}

          {errorMsg && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-amber-50 dark:bg-amber-950/35 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
              <span>{errorMsg}</span>
              <button
                type="button"
                onClick={retryLookup}
                className="inline-flex min-h-[44px] items-center gap-1 rounded-lg bg-white dark:bg-zinc-900 px-3 text-xs font-semibold text-zinc-800 dark:text-zinc-100"
              >
                <RefreshCw className="h-3 w-3" aria-hidden="true" />
                <span>Retry</span>
              </button>
            </div>
          )}

          {!loading && visibleBranches.length > 0 && (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {visibleBranches.map((b) => (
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
                    className="mt-2.5 inline-flex min-h-[44px] items-center gap-1 text-xs font-semibold text-orange-700 dark:text-orange-300 hover:underline"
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
          {loading && (
            <p className="inline-flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
              <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" aria-hidden="true" />
              <span>
                Checking nearest branches &amp; store hours near{' '}
                {userCoords ? resolvedArea || 'your area' : activeArea}...
              </span>
            </p>
          )}

          {!loading && visibleBranches.length > 0 && (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {visibleBranches.map((b) => (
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
                      className="inline-flex min-h-[44px] items-center gap-1 text-xs font-semibold text-orange-700 dark:text-orange-300 hover:underline"
                    >
                      <Navigation className="h-3 w-3" aria-hidden="true" />
                      <span>Directions</span>
                    </a>
                    <a
                      href={buildExternalMapsSearchUrl(b.storeLabel)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[44px] items-center gap-1 text-xs font-medium text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200"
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
          {!loading &&
            (() => {
              const matchedStores = new Set(visibleBranches.map((b) => b.store));
              const remaining = visibleChains.filter((k) => !matchedStores.has(k));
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
                        className="flex min-h-[44px] items-center justify-between gap-2 rounded-xl bg-zinc-100/80 dark:bg-zinc-800/60 p-3 text-xs font-semibold text-zinc-800 dark:text-zinc-100 hover:bg-zinc-200/80 dark:hover:bg-zinc-700"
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
