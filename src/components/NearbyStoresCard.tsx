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
  ExternalLink,
  LocateFixed,
  MapPin,
  Navigation,
  Search,
} from 'lucide-react';
import {useCallback, useEffect, useMemo, useState} from 'react';
import {SHOPS} from '../data/categories';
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
}

interface LatLngPoint {
  lat: number;
  lng: number;
}

const DEFAULT_SA_CENTER: LatLngPoint = {lat: -26.2041, lng: 28.0473};

const AREA_SUGGESTIONS = [
  'Sandton',
  'Soweto',
  'Cape Town CBD',
  'Umhlanga',
  'Pretoria',
];

function isQuotaError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err || '');
  return /RESOURCE_EXHAUSTED|OVER_QUERY_LIMIT|QuotaExceeded|OverQuota|429/i.test(
    msg
  );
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
          borderColor="#ffffff"
          glyphColor="#ffffff"
        />
      </AdvancedMarker>
      {selected && marker && (
        <InfoWindow anchor={marker} pixelOffset={[0, -4]} onCloseClick={onClose}>
          <div className="max-w-[220px] p-0.5 text-zinc-900">
            <p className="text-xs font-bold">{branch.name}</p>
            {branch.address && (
              <p className="mt-0.5 text-[11px] text-zinc-600">
                {branch.address}
              </p>
            )}
            {branch.distanceKm !== null && (
              <p className="mt-1 text-[11px] font-semibold text-emerald-700">
                {branch.distanceKm.toFixed(1)} km away
              </p>
            )}
            <a
              href={branch.googleMapsUri}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold text-orange-700 hover:underline"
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
  onLoadingChange,
  onErrorChange,
}: {
  targetStores: ShopKey[];
  userCoords: LatLngPoint | null;
  areaQuery: string;
  searchNonce: number;
  onResults: (branches: StoreBranchResult[]) => void;
  onLoadingChange: (loading: boolean) => void;
  onErrorChange: (msg: string | null) => void;
}) {
  const map = useMap();
  const placesLib = useMapsLibrary('places');
  const coreLib = useMapsLibrary('core');
  const geometryLib = useMapsLibrary('geometry');
  const [selectedPlaceId, setSelectedPlaceId] = useState<string | null>(null);
  const [branches, setBranches] = useState<StoreBranchResult[]>([]);

  useEffect(() => {
    if (!placesLib || searchNonce === 0) return;
    if (!userCoords && !areaQuery.trim()) return;

    let cancelled = false;
    onLoadingChange(true);
    onErrorChange(null);

    (async () => {
      try {
        const PlaceClass = placesLib.Place;
        const found: StoreBranchResult[] = [];

        for (const storeKey of targetStores) {
          const shop = SHOPS.find((s) => s.key === storeKey);
          if (!shop) continue;

          const placeLabel =
            storeKey === 'woolworths'
              ? 'Woolworths Food'
              : storeKey === 'boxer'
                ? 'Boxer Superstore'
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

          const {places} = await PlaceClass.searchByText(request);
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
        }

        if (cancelled) return;
        setBranches(found);
        onResults(found);
        setSelectedPlaceId(found[0]?.placeId || null);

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
          'Could not look up nearby branches right now. Check your connection or try another suburb.'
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
    onLoadingChange,
    onErrorChange,
  ]);

  return (
    <div className="h-[260px] sm:h-[300px] w-full overflow-hidden rounded-xl border border-zinc-200 dark:border-zinc-800">
      <GoogleMap
        defaultCenter={userCoords || DEFAULT_SA_CENTER}
        defaultZoom={12}
        mapId="DEMO_MAP_ID"
        gestureHandling="greedy"
        disableDefaultUI={false}
        streetViewControl={false}
        mapTypeControl={false}
        internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
        style={{width: '100%', height: '100%'}}
        onClick={() => setSelectedPlaceId(null)}
      >
        {userCoords && (
          <AdvancedMarker position={userCoords} title="Your location" zIndex={1200}>
            <Pin
              background="#C2410C"
              borderColor="#ffffff"
              glyphColor="#ffffff"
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
  const [areaInput, setAreaInput] = useState('');
  const [activeArea, setActiveArea] = useState('');
  const [userCoords, setUserCoords] = useState<LatLngPoint | null>(null);
  const [showAllChains, setShowAllChains] = useState(false);
  const [searchNonce, setSearchNonce] = useState(0);
  const [loading, setLoading] = useState(false);
  const [locating, setLocating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [branches, setBranches] = useState<StoreBranchResult[]>([]);

  const targetStores = useMemo<ShopKey[]>(() => {
    if (showAllChains) return ['checkers', 'pnp', 'shoprite', 'woolworths', 'boxer'];
    if (mode !== 'mix') return [mode];
    if (activeSplitStores.length > 0) return activeSplitStores;
    return ['checkers', 'pnp', 'shoprite', 'woolworths', 'boxer'];
  }, [mode, activeSplitStores, showAllChains]);

  // Re-run nearby search automatically when shop selection changes and location is already known
  useEffect(() => {
    if (searchNonce > 0 && (userCoords || activeArea)) {
      setSearchNonce((n) => n + 1);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetStores.join(',')]);

  const handleUseLocation = useCallback(() => {
    if (!navigator.geolocation) {
      onNotify('Location is not supported in this browser. Enter your suburb instead.');
      return;
    }
    setLocating(true);
    setErrorMsg(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserCoords({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        });
        setActiveArea('');
        setLocating(false);
        setSearchNonce((n) => n + 1);
      },
      () => {
        setLocating(false);
        onNotify('Location permission was denied. Enter your suburb or city instead.');
      },
      {enableHighAccuracy: true, timeout: 10000, maximumAge: 120000}
    );
  }, [onNotify]);

  const handleAreaSearch = (areaValue?: string) => {
    const clean = (areaValue ?? areaInput).trim();
    if (!clean) {
      onNotify('Enter your suburb or city, or tap Use my location.');
      return;
    }
    setAreaInput(clean);
    setActiveArea(clean);
    setUserCoords(null);
    setErrorMsg(null);
    setSearchNonce((n) => n + 1);
  };

  const selectedShopLabel =
    mode === 'mix'
      ? activeSplitStores.length > 0
        ? activeSplitStores
            .map((k) => SHOPS.find((s) => s.key === k)?.label || k)
            .join(', ')
        : 'Checkers, Pick n Pay, Shoprite, Woolworths & Boxer'
      : SHOPS.find((s) => s.key === mode)?.label || 'Selected shop';

  const canUseEmbeddedMaps = Boolean(mapsApiKey) && !mapsQuotaExceeded;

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

  return (
    <section
      id="nearest-shops-section"
      className="h-full rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
            <MapPin
              className="h-4 w-4 text-orange-700 dark:text-orange-300"
              aria-hidden="true"
            />
            <span>{t(language, 'nearest_shops_title')}</span>
          </h3>
          <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
            Showing nearest branches for:{' '}
            <span className="font-semibold text-zinc-800 dark:text-zinc-200">
              {showAllChains ? 'Checkers, Pick n Pay, Shoprite, Woolworths & Boxer' : selectedShopLabel}
            </span>
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowAllChains((v) => !v)}
          className="min-h-[34px] rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800/70 px-2.5 text-xs font-semibold text-zinc-700 dark:text-zinc-200 hover:border-orange-500"
        >
          {showAllChains ? 'Match selected shop' : 'Show all 5 chains'}
        </button>
      </div>

      {/* Location Controls */}
      <div className="mt-3.5 flex flex-col gap-2 sm:flex-row">
        <button
          type="button"
          onClick={handleUseLocation}
          disabled={locating}
          className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-zinc-900 dark:bg-zinc-100 px-3.5 text-xs font-semibold text-white dark:text-zinc-900 hover:bg-zinc-800 dark:hover:bg-zinc-200 disabled:opacity-60"
        >
          <LocateFixed className="h-3.5 w-3.5" aria-hidden="true" />
          <span>
            {locating ? 'Locating...' : t(language, 'use_my_location')}
          </span>
        </button>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleAreaSearch();
          }}
          className="flex flex-1 gap-2 min-w-0"
        >
          <input
            type="text"
            value={areaInput}
            onChange={(e) => setAreaInput(e.target.value)}
            placeholder="Or enter suburb / city (e.g. Sandton, Bellville)"
            aria-label="Suburb or city for nearest stores"
            className="min-h-[42px] flex-1 min-w-0 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-3 text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:border-orange-600 focus:outline-none"
          />
          <button
            type="submit"
            className="inline-flex min-h-[42px] shrink-0 items-center gap-1 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 px-3 text-xs font-semibold text-zinc-800 dark:text-zinc-100 hover:border-orange-500"
          >
            <Search className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Find</span>
          </button>
        </form>
      </div>

      {/* Quick SA Area Suggestions */}
      {!userCoords && !activeArea && (
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
            Quick areas:
          </span>
          {AREA_SUGGESTIONS.map((area) => (
            <button
              key={area}
              type="button"
              onClick={() => handleAreaSearch(area)}
              className="rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800/60 px-2.5 py-1 text-[11px] font-medium text-zinc-700 dark:text-zinc-300 hover:border-orange-500"
            >
              {area}
            </button>
          ))}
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
              onResults={setBranches}
              onLoadingChange={setLoading}
              onErrorChange={setErrorMsg}
            />
          </APIProvider>

          {loading && (
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Finding nearest branches near {userCoords ? 'your location' : activeArea}...
            </p>
          )}

          {errorMsg && (
            <p className="text-xs text-amber-800 dark:text-amber-400">
              {errorMsg}
            </p>
          )}

          {!loading && branches.length > 0 && (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {branches.map((b) => (
                <div
                  key={b.placeId}
                  className="flex flex-col justify-between rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/60 p-3"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <ShopLogo store={b.store} size="sm" />
                      {b.distanceKm !== null && (
                        <span className="font-mono text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                          {b.distanceKm.toFixed(1)} km
                        </span>
                      )}
                    </div>
                    <p className="mt-2 text-xs font-bold text-zinc-900 dark:text-zinc-100 line-clamp-1">
                      {b.name}
                    </p>
                    {b.address && (
                      <p className="mt-0.5 text-[11px] text-zinc-600 dark:text-zinc-400 line-clamp-2">
                        {b.address}
                      </p>
                    )}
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

      {/* Safe fallback when Maps API key isn't configured on static host or quota exceeded */}
      {(!canUseEmbeddedMaps || errorMsg) && (userCoords || activeArea) && (
        <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
          {targetStores.map((storeKey) => {
            const shop = SHOPS.find((s) => s.key === storeKey);
            if (!shop) return null;
            return (
              <a
                key={shop.key}
                href={buildExternalMapsSearchUrl(shop.label)}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between gap-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800/60 p-3 text-xs font-semibold text-zinc-800 dark:text-zinc-100 hover:border-orange-500"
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
      )}
    </section>
  );
}
