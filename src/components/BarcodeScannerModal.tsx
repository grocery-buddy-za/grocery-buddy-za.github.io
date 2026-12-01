import {
  Camera,
  Check,
  Loader2,
  PackagePlus,
  Plus,
  ScanBarcode,
  Search,
  X,
} from 'lucide-react';
import {useCallback, useEffect, useRef, useState} from 'react';
import {
  type BarcodeLookupResult,
  lookupBarcodeProduct,
  SAMPLE_BARCODES,
} from '../lib/barcode';
import {formatZar, getShopInfo} from '../lib/format';
import {
  ALL_LOYALTY_CARDS,
  getSingleUnitPrice,
} from '../lib/matcher';
import type {
  IndexedProduct,
  LoyaltyCardKey,
  PantryStorage,
} from '../types/grocery';
import {ItemTile} from './ItemTile';
import {ShopLogo} from './ShopLogo';

interface BarcodeScannerModalProps {
  open: boolean;
  onClose: () => void;
  catalogue?: IndexedProduct[];
  mode?: 'pantry' | 'price-check';
  ownedCards?: LoyaltyCardKey[];
  onAddScannedItem?: (
    name: string,
    quantity: string,
    storage: PantryStorage,
    barcode?: string
  ) => void;
  onAddScannedToOrder?: (product: IndexedProduct) => void;
  onCompareInBuddy?: (query: string) => void;
  onOpenProduct?: (id: string) => void;
}

interface DetectedBarcode {
  rawValue: string;
}

interface BarcodeDetectorInstance {
  detect: (src: HTMLVideoElement) => Promise<DetectedBarcode[]>;
}

type BarcodeDetectorCtor = new (opts?: {
  formats?: string[];
}) => BarcodeDetectorInstance;

export function BarcodeScannerModal({
  open,
  onClose,
  catalogue = [],
  mode = 'pantry',
  ownedCards = ALL_LOYALTY_CARDS,
  onAddScannedItem,
  onAddScannedToOrder,
  onCompareInBuddy,
  onOpenProduct,
}: BarcodeScannerModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const zxingControlsRef = useRef<{stop: () => void} | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [startingCamera, setStartingCamera] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [manualBarcode, setManualBarcode] = useState('');
  const [lookingUp, setLookingUp] = useState(false);
  const [result, setResult] = useState<BarcodeLookupResult | null>(null);
  const [customName, setCustomName] = useState('');
  const [customQty, setCustomQty] = useState('1 pack');
  const [customStorage, setCustomStorage] = useState<PantryStorage>('pantry');

  const stopCamera = useCallback(() => {
    if (zxingControlsRef.current) {
      try {
        zxingControlsRef.current.stop();
      } catch {
        // ignore stop errors
      }
      zxingControlsRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
    setStartingCamera(false);
  }, []);

  useEffect(() => {
    if (!open) {
      stopCamera();
      setCameraError(null);
    }
    return () => stopCamera();
  }, [open, stopCamera]);

  const handleLookupCode = useCallback(
    async (code: string) => {
      const clean = code.replace(/\D/g, '').trim();
      if (!clean) return;
      stopCamera();
      setLookingUp(true);
      setCameraError(null);
      const hit = await lookupBarcodeProduct(clean, catalogue, ownedCards);
      setLookingUp(false);
      if (hit) {
        setResult(hit);
        setCustomName(hit.name);
        setCustomQty(hit.quantity);
        setCustomStorage(hit.storage);
      } else {
        setResult({
          barcode: clean,
          name: '',
          quantity: '1 pack',
          storage: 'pantry',
          source: 'manual',
        });
        setCustomName('');
        setCustomQty('1 pack');
        setCustomStorage('pantry');
        setCameraError(
          mode === 'price-check'
            ? `Barcode ${clean} scanned — enter a product name below to check prices across stores.`
            : `Barcode ${clean} scanned — enter a product name below to save it to your pantry.`
        );
      }
    },
    [stopCamera, catalogue, ownedCards, mode]
  );

  // Bind MediaStream to the mounted <video> element and start barcode decoding
  useEffect(() => {
    if (!cameraActive || !streamRef.current || !videoRef.current) return;

    const videoEl = videoRef.current;
    const stream = streamRef.current;
    let cancelled = false;
    let rafId = 0;

    videoEl.srcObject = stream;
    void videoEl.play().catch(() => {
      // Autoplay handled by muted + playsInline; ignore transient AbortError
    });

    const startDecoding = async () => {
      const Ctor = (
        window as unknown as {BarcodeDetector?: BarcodeDetectorCtor}
      ).BarcodeDetector;

      if (Ctor) {
        try {
          const detector = new Ctor({
            formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'itf'],
          });
          const scanFrame = async () => {
            if (cancelled || !videoRef.current || !streamRef.current) return;
            try {
              if (videoRef.current.readyState >= 2) {
                const codes = await detector.detect(videoRef.current);
                if (codes.length > 0 && codes[0].rawValue) {
                  cancelled = true;
                  void handleLookupCode(codes[0].rawValue);
                  return;
                }
              }
            } catch {
              // continue scanning next frame
            }
            if (!cancelled) {
              rafId = requestAnimationFrame(() => {
                void scanFrame();
              });
            }
          };
          rafId = requestAnimationFrame(() => {
            void scanFrame();
          });
          return;
        } catch {
          // Fall through to ZXing software decoder if native detector rejects formats
        }
      }

      // Universal fallback for Brave / Firefox / iOS Safari without Shape Detection API
      try {
        const [{BrowserMultiFormatOneDReader}, {BarcodeFormat, DecodeHintType}] =
          await Promise.all([
            import('@zxing/browser'),
            import('@zxing/library'),
          ]);
        if (cancelled || !videoRef.current) return;

        const hints = new Map();
        hints.set(DecodeHintType.POSSIBLE_FORMATS, [
          BarcodeFormat.EAN_13,
          BarcodeFormat.EAN_8,
          BarcodeFormat.UPC_A,
          BarcodeFormat.UPC_E,
          BarcodeFormat.CODE_128,
          BarcodeFormat.ITF,
        ]);
        hints.set(DecodeHintType.TRY_HARDER, true);

        const reader = new BrowserMultiFormatOneDReader(hints, {
          delayBetweenScanAttempts: 180,
        });

        const controls = await reader.decodeFromVideoElement(
          videoEl,
          (scanResult) => {
            if (cancelled) return;
            const text = scanResult?.getText();
            if (text) {
              cancelled = true;
              void handleLookupCode(text);
            }
          }
        );
        if (cancelled) {
          controls.stop();
        } else {
          zxingControlsRef.current = controls;
        }
      } catch {
        if (!cancelled) {
          setCameraError(
            'Camera preview is open, but auto-scan could not start on this browser. Enter the barcode digits below.'
          );
        }
      }
    };

    void startDecoding();

    return () => {
      cancelled = true;
      if (rafId) cancelAnimationFrame(rafId);
      if (zxingControlsRef.current) {
        try {
          zxingControlsRef.current.stop();
        } catch {
          // ignore
        }
        zxingControlsRef.current = null;
      }
    };
  }, [cameraActive, handleLookupCode]);

  const startCamera = async () => {
    if (
      typeof window !== 'undefined' &&
      !window.isSecureContext &&
      window.location.hostname !== 'localhost' &&
      window.location.hostname !== '127.0.0.1'
    ) {
      setCameraError(
        'Camera access requires a secure HTTPS connection. Open the HTTPS site or enter barcode digits below.'
      );
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError(
        'Camera access is unavailable in this browser. Type a barcode below.'
      );
      return;
    }

    stopCamera();
    setCameraError(null);
    setStartingCamera(true);

    try {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: {ideal: 'environment'},
            width: {ideal: 1280},
            height: {ideal: 720},
          },
          audio: false,
        });
      } catch (constraintErr) {
        const name =
          constraintErr instanceof Error ? constraintErr.name : '';
        if (
          name === 'OverconstrainedError' ||
          name === 'ConstraintNotSatisfiedError'
        ) {
          stream = await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: false,
          });
        } else {
          throw constraintErr;
        }
      }

      streamRef.current = stream;
      setStartingCamera(false);
      setCameraActive(true);
    } catch (err) {
      const errName = err instanceof Error ? err.name : '';
      if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
        setCameraError(
          'Camera permission was denied. Check your browser site settings (lock icon near the address bar) and allow Camera, then tap Start camera scan again.'
        );
      } else if (
        errName === 'NotReadableError' ||
        errName === 'TrackStartError'
      ) {
        setCameraError(
          'Camera is currently busy in another app or tab. Close other camera apps and try again.'
        );
      } else if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
        setCameraError(
          'No camera was found on this device. Enter the barcode digits below.'
        );
      } else {
        setCameraError(
          'Could not start camera. Allow camera permission or enter the barcode digits manually.'
        );
      }
      stopCamera();
    }
  };

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="barcode-modal-title"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-2xl sm:rounded-2xl bg-white dark:bg-zinc-900 p-5 sm:p-6 shadow-2xl"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-orange-50 dark:bg-orange-950/50 text-orange-700 dark:text-orange-300">
              <ScanBarcode className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="barcode-modal-title"
                className="text-base font-bold text-zinc-900 dark:text-zinc-100"
              >
                {mode === 'price-check'
                  ? 'Scan for 5-Store Price Check'
                  : 'Scan Grocery Barcode'}
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                {mode === 'price-check'
                  ? 'Scan a product barcode to compare live SA specials across 5 stores'
                  : 'Scan EAN-13 camera barcode or enter digits for Pantry & prices'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close barcode scanner"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Camera viewport */}
        <div className="mt-4 overflow-hidden rounded-xl bg-zinc-950">
          {cameraActive ? (
            <div className="relative aspect-video w-full">
              <video
                ref={videoRef}
                autoPlay
                muted
                playsInline
                className="h-full w-full object-cover"
              />
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div className="h-24 w-64 rounded-xl border-2 border-orange-400/90 shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]" />
              </div>
              <span className="pointer-events-none absolute bottom-3 left-3 rounded-lg bg-black/70 px-2.5 py-1 text-[11px] font-medium text-white">
                Align barcode inside the box
              </span>
              <button
                type="button"
                onClick={stopCamera}
                className="absolute bottom-3 right-3 rounded-lg bg-zinc-900/90 px-3 py-1.5 text-xs font-semibold text-white hover:bg-zinc-800"
              >
                Stop camera
              </button>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center gap-2.5 py-7 px-4 text-center">
              <Camera className="h-7 w-7 text-zinc-400" aria-hidden="true" />
              <p className="text-xs text-zinc-300">
                Point your rear phone camera at the product barcode.
              </p>
              <button
                type="button"
                disabled={startingCamera}
                onClick={startCamera}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-orange-700 px-4 text-xs font-semibold text-white hover:bg-orange-800 disabled:opacity-60 transition-colors"
              >
                {startingCamera ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Camera className="h-4 w-4" aria-hidden="true" />
                )}
                <span>
                  {startingCamera ? 'Opening camera...' : 'Start camera scan'}
                </span>
              </button>
            </div>
          )}
        </div>

        {/* Manual barcode lookup */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleLookupCode(manualBarcode);
          }}
          className="mt-4 flex gap-2"
        >
          <input
            type="text"
            inputMode="numeric"
            value={manualBarcode}
            onChange={(e) => setManualBarcode(e.target.value)}
            placeholder="Enter barcode digits (e.g. 6001087358125)"
            aria-label="Manual barcode number"
            className="min-h-[44px] flex-1 rounded-xl bg-zinc-100/90 dark:bg-zinc-950 px-3.5 font-mono text-sm text-zinc-900 dark:text-zinc-100 focus:ring-2 focus:ring-orange-600/40 focus:outline-none"
          />
          <button
            type="submit"
            disabled={lookingUp || !manualBarcode.trim()}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-zinc-900 dark:bg-zinc-100 px-4 text-xs font-semibold text-white dark:text-zinc-900 disabled:opacity-50 whitespace-nowrap"
          >
            {lookingUp && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            <span>Lookup</span>
          </button>
        </form>

        {/* Quick SA barcodes */}
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
            Test SA barcodes:
          </span>
          {SAMPLE_BARCODES.map((sample) => (
            <button
              key={sample.barcode}
              type="button"
              onClick={() => {
                setManualBarcode(sample.barcode);
                void handleLookupCode(sample.barcode);
              }}
              className="rounded-lg bg-zinc-100 dark:bg-zinc-800 px-2.5 py-1 text-[11px] font-medium text-zinc-700 dark:text-zinc-300 hover:bg-orange-50 dark:hover:bg-orange-950/30 hover:text-orange-700 dark:hover:text-orange-300"
            >
              {sample.label}
            </button>
          ))}
        </div>

        {cameraError && (
          <p className="mt-3 rounded-xl bg-amber-50 dark:bg-amber-950/35 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
            {cameraError}
          </p>
        )}

        {/* Scanned Result Editor & 5-Store Price Breakdown */}
        {result && (
          <div className="mt-4 rounded-xl bg-emerald-50/75 dark:bg-emerald-950/25 p-4 space-y-3">
            <div className="flex items-center gap-3">
              <ItemTile
                name={customName || 'Grocery item'}
                store={result.matchedProduct?.store}
                image={result.matchedProduct?.image}
                imageWeb={result.matchedProduct?.image_web}
                imageUrl={result.matchedProduct?.image_url}
                size="sm"
                priority
              />
              <div className="min-w-0 flex-1">
                <p className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                  EAN {result.barcode} ·{' '}
                  {result.source === 'catalogue'
                    ? 'SA Catalogue Match'
                    : result.source === 'sa-local'
                      ? 'SA Staple Match'
                      : result.source === 'openfoodfacts'
                        ? 'Open Food Facts'
                        : 'Custom entry'}
                </p>
                {result.matchedProduct && (
                  <p className="mt-0.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                    Cheapest: {getShopInfo(result.matchedProduct.store).label} ·{' '}
                    {formatZar(
                      getSingleUnitPrice(result.matchedProduct, ownedCards)
                    )}
                    {result.matchedProduct.unitDisplay
                      ? ` (${result.matchedProduct.unitDisplay})`
                      : ''}
                    {result.comparison && result.comparison.saveVsDearest > 0
                      ? ` · Save ${formatZar(result.comparison.saveVsDearest)}`
                      : ''}
                  </p>
                )}
                <input
                  type="text"
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  placeholder="Product name"
                  aria-label="Scanned product name"
                  className="mt-1 min-h-[38px] w-full rounded-lg bg-white dark:bg-zinc-950 px-2.5 text-sm font-semibold text-zinc-900 dark:text-zinc-100 shadow-[0_1px_2px_rgba(15,23,42,0.05)] focus:ring-2 focus:ring-orange-600/40 focus:outline-none"
                />
              </div>
            </div>

            {result.comparison &&
              result.comparison.perStore.some((row) => Boolean(row.best)) && (
                <div className="rounded-xl bg-white/90 dark:bg-zinc-950/60 p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[11px] font-bold text-zinc-800 dark:text-zinc-200">
                      5-Store Price Check
                    </p>
                    {result.comparison.saveVsDearest > 0 && (
                      <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                        Save {formatZar(result.comparison.saveVsDearest)} vs dearest
                      </span>
                    )}
                  </div>
                  <div className="space-y-1.5">
                    {result.comparison.perStore.map((row) => {
                      const best = row.best;
                      if (!best) {
                        return (
                          <div
                            key={row.store}
                            className="flex items-center justify-between gap-2 rounded-lg bg-zinc-50/80 dark:bg-zinc-900/50 px-2.5 py-1.5 text-[11px] text-zinc-400 dark:text-zinc-500"
                          >
                            <ShopLogo store={row.store} size="sm" />
                            <span>No active special</span>
                          </div>
                        );
                      }
                      const isCheapest =
                        result.matchedProduct?.id === best.id;
                      const singleP = getSingleUnitPrice(best, ownedCards);
                      return (
                        <div
                          key={row.store}
                          className={`flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 ${
                            isCheapest
                              ? 'bg-emerald-50/90 dark:bg-emerald-950/40'
                              : 'bg-zinc-50/90 dark:bg-zinc-900/60'
                          }`}
                        >
                          <div className="flex min-w-0 flex-1 items-center gap-2">
                            <ShopLogo store={row.store} size="sm" />
                            <div className="min-w-0 flex-1">
                              {onOpenProduct ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    onOpenProduct(best.id);
                                    onClose();
                                  }}
                                  className="block max-w-full truncate text-left text-xs font-semibold text-zinc-900 dark:text-zinc-100 hover:text-orange-700 dark:hover:text-orange-300"
                                >
                                  {best.name}
                                </button>
                              ) : (
                                <p className="truncate text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                                  {best.name}
                                </p>
                              )}
                              <p className="text-[10px] text-zinc-500 dark:text-zinc-400 truncate tabular-nums">
                                {best.unitDisplay || row.label}
                                {best.multiBuy
                                  ? ` · ${best.multiBuy.qty} for ${formatZar(best.multiBuy.bundlePrice)}`
                                  : ''}
                                {row.sizeNote ? ` · ${row.sizeNote}` : ''}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span
                              className={`font-mono text-xs font-bold tabular-nums ${
                                isCheapest
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'text-zinc-900 dark:text-zinc-100'
                              }`}
                            >
                              {formatZar(singleP)}
                            </span>
                            {onAddScannedToOrder && (
                              <button
                                type="button"
                                onClick={() => {
                                  onAddScannedToOrder(best);
                                  onClose();
                                }}
                                className="inline-flex min-h-[30px] items-center gap-0.5 rounded-lg bg-orange-700 px-2 text-[11px] font-semibold text-white hover:bg-orange-800 whitespace-nowrap"
                              >
                                <Plus className="h-3 w-3" aria-hidden="true" />
                                <span>Add</span>
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

            {mode === 'pantry' && (
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={customQty}
                  onChange={(e) => setCustomQty(e.target.value)}
                  placeholder="Qty (e.g. 2 L)"
                  aria-label="Scanned quantity"
                  className="min-h-[38px] rounded-lg bg-white dark:bg-zinc-950 px-2.5 text-xs text-zinc-900 dark:text-zinc-100 shadow-[0_1px_2px_rgba(15,23,42,0.05)] focus:ring-2 focus:ring-orange-600/40 focus:outline-none"
                />
                <select
                  value={customStorage}
                  onChange={(e) =>
                    setCustomStorage(e.target.value as PantryStorage)
                  }
                  aria-label="Scanned item storage"
                  className="min-h-[38px] rounded-lg bg-white dark:bg-zinc-950 px-2.5 text-xs font-medium text-zinc-800 dark:text-zinc-200 shadow-[0_1px_2px_rgba(15,23,42,0.05)] focus:ring-2 focus:ring-orange-600/40 focus:outline-none"
                >
                  <option value="pantry">Pantry</option>
                  <option value="fridge">Fridge</option>
                  <option value="freezer">Freezer</option>
                </select>
              </div>
            )}

            <div className="flex flex-col sm:flex-row flex-wrap gap-2">
              {mode === 'price-check' ? (
                <>
                  {result.matchedProduct && onAddScannedToOrder && (
                    <button
                      type="button"
                      onClick={() => {
                        if (result.matchedProduct) {
                          onAddScannedToOrder(result.matchedProduct);
                          onClose();
                        }
                      }}
                      className="flex flex-1 min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-orange-700 px-4 text-xs font-semibold text-white hover:bg-orange-800 whitespace-nowrap"
                    >
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      <span>Add cheapest to Order</span>
                    </button>
                  )}
                  {onCompareInBuddy && customName.trim() && (
                    <button
                      type="button"
                      onClick={() => {
                        onCompareInBuddy(customName.trim());
                        onClose();
                      }}
                      className="flex flex-1 min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-zinc-900 dark:bg-zinc-100 px-4 text-xs font-semibold text-white dark:text-zinc-900 hover:bg-zinc-800 whitespace-nowrap"
                    >
                      <Search className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Compare in List Buddy</span>
                    </button>
                  )}
                  {onAddScannedItem && customName.trim() && (
                    <button
                      type="button"
                      onClick={() => {
                        onAddScannedItem(
                          customName.trim(),
                          customQty.trim() || '1 pack',
                          customStorage,
                          result.barcode
                        );
                        onClose();
                      }}
                      className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-white dark:bg-zinc-900 px-3.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300 shadow-[0_1px_2px_rgba(15,23,42,0.06)] dark:shadow-none hover:bg-emerald-50 whitespace-nowrap"
                    >
                      <PackagePlus className="h-4 w-4" aria-hidden="true" />
                      <span>Save to Pantry</span>
                    </button>
                  )}
                </>
              ) : (
                <>
                  {onAddScannedItem && (
                    <button
                      type="button"
                      disabled={!customName.trim()}
                      onClick={() => {
                        onAddScannedItem(
                          customName.trim(),
                          customQty.trim() || '1 pack',
                          customStorage,
                          result.barcode
                        );
                        onClose();
                      }}
                      className="flex flex-1 min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-emerald-700 px-4 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50 whitespace-nowrap"
                    >
                      <Check className="h-4 w-4" aria-hidden="true" />
                      <span>Save scanned item to Pantry</span>
                    </button>
                  )}
                  {result.matchedProduct && onAddScannedToOrder && (
                    <button
                      type="button"
                      onClick={() => {
                        if (result.matchedProduct) {
                          onAddScannedToOrder(result.matchedProduct);
                          onClose();
                        }
                      }}
                      className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-orange-50 dark:bg-orange-950/45 px-4 text-xs font-semibold text-orange-800 dark:text-orange-200 hover:bg-orange-100 dark:hover:bg-orange-950/65 whitespace-nowrap"
                    >
                      <span>Add to Order</span>
                    </button>
                  )}
                  {onCompareInBuddy && customName.trim() && (
                    <button
                      type="button"
                      onClick={() => {
                        onCompareInBuddy(customName.trim());
                        onClose();
                      }}
                      className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-white dark:bg-zinc-900 px-3.5 text-xs font-semibold text-zinc-800 dark:text-zinc-200 shadow-[0_1px_2px_rgba(15,23,42,0.06)] dark:shadow-none hover:bg-zinc-100 whitespace-nowrap"
                    >
                      <Search className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>5-Store Compare</span>
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
