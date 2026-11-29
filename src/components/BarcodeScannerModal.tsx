import {Camera, Check, Loader2, ScanBarcode, X} from 'lucide-react';
import {useCallback, useEffect, useRef, useState} from 'react';
import {
  type BarcodeLookupResult,
  lookupBarcodeProduct,
  SAMPLE_BARCODES,
} from '../lib/barcode';
import {formatZar, getShopInfo} from '../lib/format';
import type {IndexedProduct, PantryStorage} from '../types/grocery';
import {ItemTile} from './ItemTile';

interface BarcodeScannerModalProps {
  open: boolean;
  onClose: () => void;
  catalogue?: IndexedProduct[];
  onAddScannedItem: (
    name: string,
    quantity: string,
    storage: PantryStorage,
    barcode?: string
  ) => void;
  onAddScannedToOrder?: (product: IndexedProduct) => void;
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
  onAddScannedItem,
  onAddScannedToOrder,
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
      const hit = await lookupBarcodeProduct(clean, catalogue);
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
          `Barcode ${clean} scanned — enter a product name below to save it to your pantry.`
        );
      }
    },
    [stopCamera, catalogue]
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
        className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-2xl sm:rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 sm:p-6 shadow-xl"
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
                Scan Grocery Barcode
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Scan EAN-13 camera barcode or enter digits for Pantry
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
        <div className="mt-4 overflow-hidden rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-950">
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
            className="min-h-[44px] flex-1 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-3.5 font-mono text-sm text-zinc-900 dark:text-zinc-100 focus:border-orange-600 focus:outline-none"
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
          <p className="mt-3 rounded-xl border border-amber-200 dark:border-amber-900/50 bg-amber-50 dark:bg-amber-950/30 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
            {cameraError}
          </p>
        )}

        {/* Scanned Result Editor */}
        {result && (
          <div className="mt-4 rounded-xl border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50/50 dark:bg-emerald-950/20 p-4 space-y-3">
            <div className="flex items-center gap-3">
              <ItemTile
                name={customName || 'Grocery item'}
                store={result.matchedProduct?.store}
                image={result.matchedProduct?.image}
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
                  <p className="mt-0.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                    {getShopInfo(result.matchedProduct.store).label} ·{' '}
                    {formatZar(result.matchedProduct.price)}
                    {result.matchedProduct.unitDisplay
                      ? ` (${result.matchedProduct.unitDisplay})`
                      : ''}
                  </p>
                )}
                <input
                  type="text"
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  placeholder="Product name"
                  aria-label="Scanned product name"
                  className="mt-1 min-h-[38px] w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-2.5 text-sm font-semibold text-zinc-900 dark:text-zinc-100 focus:border-orange-600 focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={customQty}
                onChange={(e) => setCustomQty(e.target.value)}
                placeholder="Qty (e.g. 2 L)"
                aria-label="Scanned quantity"
                className="min-h-[38px] rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-2.5 text-xs text-zinc-900 dark:text-zinc-100"
              />
              <select
                value={customStorage}
                onChange={(e) =>
                  setCustomStorage(e.target.value as PantryStorage)
                }
                aria-label="Scanned item storage"
                className="min-h-[38px] rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-2.5 text-xs font-medium text-zinc-800 dark:text-zinc-200"
              >
                <option value="pantry">Pantry</option>
                <option value="fridge">Fridge</option>
                <option value="freezer">Freezer</option>
              </select>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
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
                className="flex flex-1 min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-emerald-700 px-4 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
              >
                <Check className="h-4 w-4" aria-hidden="true" />
                <span>Save scanned item to Pantry</span>
              </button>
              {result.matchedProduct && onAddScannedToOrder && (
                <button
                  type="button"
                  onClick={() => {
                    if (result.matchedProduct) {
                      onAddScannedToOrder(result.matchedProduct);
                      onClose();
                    }
                  }}
                  className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-orange-300 dark:border-orange-800 bg-orange-50 dark:bg-orange-950/40 px-4 text-xs font-semibold text-orange-800 dark:text-orange-200 hover:bg-orange-100 dark:hover:bg-orange-950/60"
                >
                  <span>Add to Order</span>
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
