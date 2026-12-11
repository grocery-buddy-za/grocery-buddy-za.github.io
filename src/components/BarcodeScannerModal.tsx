import {
  AlertTriangle,
  Camera,
  Check,
  Flashlight,
  FlashlightOff,
  Info,
  Loader2,
  PackagePlus,
  Plus,
  RefreshCw,
  ScanBarcode,
  Search,
  WifiOff,
  X,
} from 'lucide-react';
import {useCallback, useEffect, useRef, useState} from 'react';
import {
  type BarcodeLookupResult,
  lookupBarcodeDetailed,
  SAMPLE_BARCODES,
} from '../lib/barcode';
import {saveBarcodeNote} from '../lib/barcodeNotes';
import {formatZar, getShopInfo, getStoreLoyaltyProgram} from '../lib/format';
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
    barcode?: string,
    preferredPackSize?: string,
    barcodeNote?: string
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

type ScannerNotice = {
  kind: 'camera-error' | 'could-not-read' | 'not-found' | 'network-error' | 'invalid';
  title: string;
  detail: string;
  barcode?: string;
};

const CAMERA_START_TIMEOUT_MS = 10_000;
const SCAN_STALL_HINT_MS = 12_000;

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const id = window.setTimeout(() => {
      const err = new Error('Camera startup timed out');
      err.name = 'TimeoutError';
      reject(err);
    }, ms);
    promise.then(
      (v) => {
        window.clearTimeout(id);
        resolve(v);
      },
      (e) => {
        window.clearTimeout(id);
        reject(e);
      }
    );
  });
}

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
  const customNameRef = useRef<HTMLInputElement | null>(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [startingCamera, setStartingCamera] = useState(false);
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [notice, setNotice] = useState<ScannerNotice | null>(null);
  const [manualBarcode, setManualBarcode] = useState('');
  const [lookingUp, setLookingUp] = useState(false);
  const [result, setResult] = useState<BarcodeLookupResult | null>(null);
  const [customName, setCustomName] = useState('');
  const [customQty, setCustomQty] = useState('1 pack');
  const [customStorage, setCustomStorage] = useState<PantryStorage>('pantry');
  const [customNote, setCustomNote] = useState('');
  const [noteSavedFeedback, setNoteSavedFeedback] = useState(false);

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
    setTorchSupported(false);
    setTorchOn(false);
  }, []);

  useEffect(() => {
    if (!open) {
      stopCamera();
      setNotice(null);
      return () => stopCamera();
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        stopCamera();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      stopCamera();
    };
  }, [open, stopCamera, onClose]);

  const toggleTorch = useCallback(async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track || !torchSupported) return;
    const next = !torchOn;
    try {
      await track.applyConstraints({
        advanced: [{torch: next} as MediaTrackConstraintSet],
      });
      setTorchOn(next);
    } catch {
      setTorchSupported(false);
      setTorchOn(false);
    }
  }, [torchOn, torchSupported]);

  const handleLookupCode = useCallback(
    async (code: string) => {
      const clean = code.replace(/\D/g, '').trim();
      if (!clean) {
        setNotice({
          kind: 'invalid',
          title: "Couldn't read barcode digits",
          detail: 'Enter the 6 to 14 digits printed below the barcode (e.g. 6001087358125).',
        });
        return;
      }
      stopCamera();
      setManualBarcode(clean);
      setLookingUp(true);
      setNotice(null);

      const outcome = await lookupBarcodeDetailed(clean, catalogue, ownedCards);
      setLookingUp(false);

      if (outcome.status === 'found') {
        const hit = outcome.result;
        setResult(hit);
        setCustomName(hit.name);
        setCustomQty(hit.preferredPackSize || hit.quantity);
        setCustomStorage(hit.storage);
        setCustomNote(hit.note || '');
        setNoteSavedFeedback(false);
        if (!hit.matchedProduct && mode === 'price-check') {
          setNotice({
            kind: 'not-found',
            barcode: hit.barcode,
            title: `Product recognised, no active store special matched`,
            detail: `Barcode ${hit.barcode} is "${hit.name}", but no current special matched it automatically. Edit the name or tap Search to check nearby matches.`,
          });
        }
        return;
      }

      if (outcome.status === 'invalid') {
        setResult(null);
        setCustomNote('');
        setNoteSavedFeedback(false);
        setNotice({
          kind: 'invalid',
          barcode: outcome.barcode || undefined,
          title: "Couldn't read barcode",
          detail: outcome.reason,
        });
        return;
      }

      setResult({
        barcode: outcome.barcode,
        name: '',
        quantity: '1 pack',
        storage: 'pantry',
        source: 'manual',
      });
      setCustomName('');
      setCustomQty('1 pack');
      setCustomStorage('pantry');
      setCustomNote('');
      setNoteSavedFeedback(false);

      if (outcome.status === 'network-error') {
        setNotice({
          kind: 'network-error',
          barcode: outcome.barcode,
          title: outcome.offline
            ? `Offline — couldn't look up barcode ${outcome.barcode}`
            : `Network error looking up barcode ${outcome.barcode}`,
          detail: outcome.reason,
        });
      } else {
        setNotice({
          kind: 'not-found',
          barcode: outcome.barcode,
          title: `Product not found for barcode ${outcome.barcode}`,
          detail: outcome.catalogueHasEans
            ? 'This barcode was read successfully but is not in our store specials or Open Food Facts yet. Search using the barcode or enter the product name below.'
            : 'The barcode was read successfully, but store catalogues in this snapshot do not carry EAN barcode numbers and it was not found in Open Food Facts. Search below or type the product name.',
        });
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

    // Show a helpful "Couldn't read barcode yet" tip after 12s without stopping camera
    const stallTimer = window.setTimeout(() => {
      if (!cancelled) {
        setNotice({
          kind: 'could-not-read',
          title: "Couldn't read barcode yet",
          detail:
            'Hold your phone 12–20 cm away, keep the barcode flat inside the orange box, and avoid glare. You can also turn on the flash (if supported) or type the digits below.',
        });
      }
    }, SCAN_STALL_HINT_MS);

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
                  window.clearTimeout(stallTimer);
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
              window.clearTimeout(stallTimer);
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
          setNotice({
            kind: 'could-not-read',
            title: "Couldn't read barcode automatically on this browser",
            detail:
              'Camera preview is open, but auto-scan could not start. Type the barcode digits printed below the lines instead.',
          });
        }
      }
    };

    void startDecoding();

    return () => {
      cancelled = true;
      window.clearTimeout(stallTimer);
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
      setNotice({
        kind: 'camera-error',
        title: 'Camera requires a secure HTTPS connection',
        detail:
          'Open the HTTPS link or enter the barcode digits manually below.',
      });
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      setNotice({
        kind: 'camera-error',
        title: 'Camera access is unavailable in this browser',
        detail: 'Type the barcode digits printed below the lines instead.',
      });
      return;
    }

    stopCamera();
    setNotice(null);
    setStartingCamera(true);

    try {
      let stream: MediaStream;
      try {
        stream = await withTimeout(
          navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: {ideal: 'environment'},
              width: {ideal: 1280},
              height: {ideal: 720},
            },
            audio: false,
          }),
          CAMERA_START_TIMEOUT_MS
        );
      } catch (constraintErr) {
        const name =
          constraintErr instanceof Error ? constraintErr.name : '';
        if (
          name === 'OverconstrainedError' ||
          name === 'ConstraintNotSatisfiedError'
        ) {
          stream = await withTimeout(
            navigator.mediaDevices.getUserMedia({
              video: true,
              audio: false,
            }),
            CAMERA_START_TIMEOUT_MS
          );
        } else {
          throw constraintErr;
        }
      }

      // Apply continuous autofocus & detect torch support when exposed by mobile rear cameras
      const track = stream.getVideoTracks()[0];
      if (track && typeof track.getCapabilities === 'function') {
        try {
          const caps = track.getCapabilities() as MediaTrackCapabilities & {
            focusMode?: string[];
            torch?: boolean;
          };
          if (Array.isArray(caps.focusMode) && caps.focusMode.includes('continuous')) {
            await track
              .applyConstraints({
                advanced: [{focusMode: 'continuous'} as MediaTrackConstraintSet],
              })
              .catch(() => {
                // Ignore devices that reject advanced focus constraints
              });
          }
          setTorchSupported(Boolean(caps.torch));
        } catch {
          setTorchSupported(false);
        }
      }

      streamRef.current = stream;
      setStartingCamera(false);
      setCameraActive(true);
    } catch (err) {
      const errName = err instanceof Error ? err.name : '';
      if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
        setNotice({
          kind: 'camera-error',
          title: 'Camera permission was denied',
          detail:
            'Open your browser site settings (tap the lock or tune icon beside the address bar), set Camera to Allow, then tap Start camera scan again — or type the barcode digits below.',
        });
      } else if (
        errName === 'NotReadableError' ||
        errName === 'TrackStartError'
      ) {
        setNotice({
          kind: 'camera-error',
          title: 'Camera is busy in another app',
          detail:
            'Close other apps or tabs using your camera and tap Start camera scan again.',
        });
      } else if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
        setNotice({
          kind: 'camera-error',
          title: 'No camera found on this device',
          detail: 'Type the barcode digits printed below the lines instead.',
        });
      } else if (errName === 'TimeoutError') {
        setNotice({
          kind: 'camera-error',
          title: 'Camera took too long to start',
          detail:
            'Tap Start camera scan to try again, or enter the barcode digits manually below.',
        });
      } else {
        setNotice({
          kind: 'camera-error',
          title: 'Could not start camera',
          detail:
            'Allow camera permission in your browser settings or enter the barcode digits manually below.',
        });
      }
      stopCamera();
    }
  };

  if (!open) return null;

  const prefilledSearchQuery = customName.trim() || result?.barcode || '';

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
        className="max-h-[92vh] w-full max-w-lg overflow-y-auto overscroll-contain rounded-t-2xl sm:rounded-2xl bg-white dark:bg-zinc-900 p-4 sm:p-6 shadow-2xl"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-orange-50 dark:bg-orange-950/50 text-orange-700 dark:text-orange-300">
              <ScanBarcode className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2
                id="barcode-modal-title"
                className="text-base font-bold text-zinc-900 dark:text-zinc-100 leading-tight"
              >
                {mode === 'price-check'
                  ? 'Scan for 7-Store Price Check'
                  : 'Scan Grocery Barcode'}
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Supports EAN-13, EAN-8, UPC-A &amp; UPC-E
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close barcode scanner"
            className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Camera viewport — height-capped in landscape so controls stay accessible */}
        <div className="mt-3.5 overflow-hidden rounded-xl bg-zinc-950">
          {cameraActive ? (
            <div className="relative aspect-video max-h-[38vh] sm:max-h-[44vh] w-full">
              <video
                ref={videoRef}
                autoPlay
                muted
                playsInline
                className="h-full w-full object-cover"
              />
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div className="h-20 sm:h-24 w-56 sm:w-64 max-w-[82%] rounded-xl border-2 border-orange-400/90 shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]" />
              </div>
              <span className="pointer-events-none absolute bottom-2.5 left-2.5 rounded-lg bg-black/75 px-2.5 py-1 text-[11px] font-medium text-white">
                Align barcode inside box
              </span>
              <div className="absolute bottom-2.5 right-2.5 flex items-center gap-1.5">
                {torchSupported && (
                  <button
                    type="button"
                    onClick={() => void toggleTorch()}
                    aria-pressed={torchOn}
                    aria-label={torchOn ? 'Turn off flashlight' : 'Turn on flashlight'}
                    className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-zinc-900/90 px-2.5 text-xs font-semibold text-white hover:bg-zinc-800"
                  >
                    {torchOn ? (
                      <FlashlightOff className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <Flashlight className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span className="hidden sm:inline">{torchOn ? 'Flash off' : 'Flash'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={stopCamera}
                  className="min-h-[34px] rounded-lg bg-zinc-900/90 px-3 text-xs font-semibold text-white hover:bg-zinc-800"
                >
                  Stop
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center gap-2 py-5 sm:py-7 px-4 text-center">
              <Camera className="h-6 w-6 sm:h-7 sm:w-7 text-zinc-400" aria-hidden="true" />
              <p className="text-xs text-zinc-300">
                Point your rear camera at the product barcode.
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
          className="mt-3.5 flex gap-2"
        >
          <input
            type="text"
            inputMode="numeric"
            value={manualBarcode}
            onChange={(e) => setManualBarcode(e.target.value)}
            placeholder="Enter barcode digits (e.g. 6001087358125)"
            aria-label="Manual barcode number"
            className="min-h-[44px] min-w-0 flex-1 rounded-xl bg-zinc-100/90 dark:bg-zinc-950 px-3.5 font-mono text-sm text-zinc-900 dark:text-zinc-100 focus:ring-2 focus:ring-orange-600/40 focus:outline-none"
          />
          <button
            type="submit"
            disabled={lookingUp || !manualBarcode.trim()}
            className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl bg-zinc-900 dark:bg-zinc-100 px-4 text-xs font-semibold text-white dark:text-zinc-900 disabled:opacity-50 whitespace-nowrap"
          >
            {lookingUp && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
            <span>Lookup</span>
          </button>
        </form>

        {/* Quick SA barcodes */}
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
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

        {/* Distinct status/error alerts: couldn't read vs not found vs network error vs camera error */}
        {notice && (
          <div
            role="alert"
            className={`mt-3 rounded-xl border px-3.5 py-2.5 text-xs space-y-2 ${
              notice.kind === 'network-error'
                ? 'border-red-200 dark:border-red-900/60 bg-red-50/90 dark:bg-red-950/35 text-red-900 dark:text-red-200'
                : notice.kind === 'not-found'
                  ? 'border-sky-200 dark:border-sky-900/60 bg-sky-50/90 dark:bg-sky-950/35 text-sky-950 dark:text-sky-200'
                  : 'border-amber-200 dark:border-amber-900/60 bg-amber-50/90 dark:bg-amber-950/35 text-amber-900 dark:text-amber-200'
            }`}
          >
            <div className="flex items-start gap-2">
              {notice.kind === 'network-error' ? (
                <WifiOff className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
              ) : notice.kind === 'not-found' ? (
                <Info className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
              ) : (
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
              )}
              <div className="min-w-0 flex-1">
                <p className="font-bold">{notice.title}</p>
                <p className="mt-0.5 text-[11px] opacity-90">{notice.detail}</p>
              </div>
            </div>
            {(notice.kind === 'network-error' || notice.kind === 'camera-error') && (
              <div className="flex flex-wrap gap-2 pl-6">
                {notice.kind === 'network-error' && notice.barcode && (
                  <button
                    type="button"
                    onClick={() => void handleLookupCode(notice.barcode!)}
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-red-800 dark:bg-red-200 px-3 text-[11px] font-semibold text-white dark:text-red-950"
                  >
                    <RefreshCw className="h-3 w-3" aria-hidden="true" />
                    <span>Retry lookup</span>
                  </button>
                )}
                {notice.kind === 'camera-error' && (
                  <button
                    type="button"
                    onClick={() => void startCamera()}
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-amber-900 dark:bg-amber-200 px-3 text-[11px] font-semibold text-white dark:text-amber-950"
                  >
                    <RefreshCw className="h-3 w-3" aria-hidden="true" />
                    <span>Try camera again</span>
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {/* Scanned Result Editor & 7-Store Price Breakdown */}
        {result && (
          <div className="mt-4 rounded-xl bg-emerald-50/75 dark:bg-emerald-950/25 p-3.5 sm:p-4 space-y-3">
            <div className="flex items-start gap-3">
              <ItemTile
                name={customName || `Barcode ${result.barcode}`}
                store={result.matchedProduct?.store}
                image={result.matchedProduct?.image}
                imageWeb={result.matchedProduct?.image_web}
                imageUrl={result.matchedProduct?.image_url}
                size="sm"
                priority
              />
              <div className="min-w-0 flex-1">
                <p className="font-mono text-xs font-semibold text-zinc-700 dark:text-zinc-300 break-all">
                  Barcode {result.barcode}{' '}
                  <span className="font-sans text-[11px] font-normal text-zinc-500 dark:text-zinc-400">
                    ·{' '}
                    {result.source === 'catalogue'
                      ? 'SA Catalogue Match'
                      : result.source === 'sa-local'
                        ? 'SA Staple Match'
                        : result.source === 'local-note'
                          ? 'Saved Offline Note'
                          : result.source === 'openfoodfacts'
                            ? 'Open Food Facts'
                            : result.source === 'openbeautyfacts'
                              ? 'Open Beauty Facts'
                              : 'Not matched yet'}
                  </span>
                </p>
                {result.matchedProduct ? (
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
                ) : (
                  result.name && (
                    <p className="mt-0.5 text-[11px] font-medium text-zinc-600 dark:text-zinc-300">
                      {result.source === 'local-note'
                        ? 'Loaded from your saved offline note — preferred pack size and notes remembered on this device.'
                        : 'Recognized offline staple — tap Search or 7-Store Compare below to check current specials, or save straight to Pantry.'}
                    </p>
                  )
                )}
                <input
                  ref={customNameRef}
                  type="text"
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  placeholder="Type product name to search (e.g. Sunfoil 2L)"
                  aria-label="Scanned product name"
                  className="mt-1.5 min-h-[40px] w-full rounded-lg bg-white dark:bg-zinc-950 px-2.5 text-sm font-semibold text-zinc-900 dark:text-zinc-100 shadow-[0_1px_2px_rgba(15,23,42,0.05)] focus:ring-2 focus:ring-orange-600/40 focus:outline-none"
                />
              </div>
            </div>

            {result.comparison &&
              result.comparison.perStore.some((row) => Boolean(row.best)) && (
                <div className="rounded-xl bg-white/90 dark:bg-zinc-950/60 p-3 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[11px] font-bold text-zinc-800 dark:text-zinc-200">
                      7-Store Price Check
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
                            className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-zinc-50/80 dark:bg-zinc-900/50 px-2.5 py-1.5 text-[11px] text-zinc-500 dark:text-zinc-400"
                          >
                            <ShopLogo store={row.store} size="sm" />
                            <span>No active special</span>
                          </div>
                        );
                      }
                      const isCheapest =
                        result.matchedProduct?.id === best.id;
                      const singleP = getSingleUnitPrice(best, ownedCards);
                      const loyalty = getStoreLoyaltyProgram(row.store);
                      const hasCardDiscount = Boolean(
                        best.card && best.cardPrice < best.price
                      );
                      return (
                        <div
                          key={row.store}
                          className={`flex flex-wrap items-center justify-between gap-2 rounded-lg px-2.5 py-2 ${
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
                                  className="block max-w-full text-left text-xs font-semibold text-zinc-900 dark:text-zinc-100 hover:text-orange-700 dark:hover:text-orange-300 break-words"
                                >
                                  {best.name}
                                </button>
                              ) : (
                                <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 break-words">
                                  {best.name}
                                </p>
                              )}
                              <p className="text-[10px] text-zinc-500 dark:text-zinc-400 tabular-nums break-words">
                                {best.unitDisplay || row.label}
                                {hasCardDiscount
                                  ? ` · ${loyalty.name}: ${formatZar(best.cardPrice)} (shelf ${formatZar(best.price)})`
                                  : ''}
                                {best.multiBuy
                                  ? ` · ${best.multiBuy.qty} for ${formatZar(best.multiBuy.bundlePrice)}`
                                  : ''}
                                {row.sizeNote ? ` · ${row.sizeNote}` : ''}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0 ml-auto">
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
                                className="inline-flex min-h-[32px] items-center gap-0.5 rounded-lg bg-orange-700 px-2.5 text-[11px] font-semibold text-white hover:bg-orange-800 whitespace-nowrap"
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
              <div className="space-y-2">
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={customQty}
                    onChange={(e) => {
                      setCustomQty(e.target.value);
                      setNoteSavedFeedback(false);
                    }}
                    placeholder="Preferred pack size (e.g. 2 L)"
                    aria-label="Preferred pack size"
                    className="min-h-[38px] rounded-lg bg-white dark:bg-zinc-950 px-2.5 text-xs text-zinc-900 dark:text-zinc-100 shadow-[0_1px_2px_rgba(15,23,42,0.05)] focus:ring-2 focus:ring-orange-600/40 focus:outline-none"
                  />
                  <select
                    value={customStorage}
                    onChange={(e) => {
                      setCustomStorage(e.target.value as PantryStorage);
                      setNoteSavedFeedback(false);
                    }}
                    aria-label="Scanned item storage"
                    className="min-h-[38px] rounded-lg bg-white dark:bg-zinc-950 px-2.5 text-xs font-medium text-zinc-800 dark:text-zinc-200 shadow-[0_1px_2px_rgba(15,23,42,0.05)] focus:ring-2 focus:ring-orange-600/40 focus:outline-none"
                  >
                    <option value="pantry">Pantry</option>
                    <option value="fridge">Fridge</option>
                    <option value="freezer">Freezer</option>
                  </select>
                </div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    data-testid="barcode-note-input"
                    value={customNote}
                    onChange={(e) => {
                      setCustomNote(e.target.value);
                      setNoteSavedFeedback(false);
                    }}
                    placeholder="Offline note (e.g. Yellow bag preferred, Checkers aisle 4)"
                    aria-label="Offline barcode note"
                    className="min-h-[38px] flex-1 rounded-lg bg-white dark:bg-zinc-950 px-2.5 text-xs text-zinc-900 dark:text-zinc-100 shadow-[0_1px_2px_rgba(15,23,42,0.05)] focus:ring-2 focus:ring-orange-600/40 focus:outline-none"
                  />
                  <button
                    type="button"
                    data-testid="save-barcode-note-btn"
                    disabled={!customName.trim() && !customQty.trim() && !customNote.trim()}
                    onClick={() => {
                      const saved = saveBarcodeNote({
                        barcode: result.barcode,
                        productName: customName.trim(),
                        preferredPackSize: customQty.trim(),
                        storage: customStorage,
                        note: customNote.trim(),
                      });
                      if (saved) {
                        setNoteSavedFeedback(true);
                      }
                    }}
                    className="min-h-[38px] shrink-0 rounded-lg bg-white dark:bg-zinc-900 px-3 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300 shadow-[0_1px_2px_rgba(15,23,42,0.05)] hover:bg-emerald-50 dark:hover:bg-emerald-950/40 disabled:opacity-50 whitespace-nowrap"
                  >
                    {noteSavedFeedback ? 'Saved offline ✓' : 'Save note offline'}
                  </button>
                </div>
                {noteSavedFeedback && (
                  <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                    Remembered offline on this device for future scans of {result.barcode}.
                  </p>
                )}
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
                  {onCompareInBuddy && prefilledSearchQuery && (
                    <button
                      type="button"
                      onClick={() => {
                        onCompareInBuddy(prefilledSearchQuery);
                        onClose();
                      }}
                      className="flex flex-1 min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-zinc-900 dark:bg-zinc-100 px-4 text-xs font-semibold text-white dark:text-zinc-900 hover:bg-zinc-800 dark:hover:bg-zinc-200"
                    >
                      <Search className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span className="truncate">
                        {customName.trim()
                          ? `Search "${customName.trim()}"`
                          : `Search barcode ${result.barcode}`}
                      </span>
                    </button>
                  )}
                  {onAddScannedItem && customName.trim() && (
                    <button
                      type="button"
                      onClick={() => {
                        const cleanName = customName.trim();
                        const cleanPack = customQty.trim() || '1 pack';
                        const cleanNote = customNote.trim() || undefined;
                        saveBarcodeNote({
                          barcode: result.barcode,
                          productName: cleanName,
                          preferredPackSize: cleanPack,
                          storage: customStorage,
                          note: cleanNote,
                        });
                        onAddScannedItem(
                          cleanName,
                          cleanPack,
                          customStorage,
                          result.barcode,
                          cleanPack,
                          cleanNote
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
                        const cleanName = customName.trim();
                        const cleanPack = customQty.trim() || '1 pack';
                        const cleanNote = customNote.trim() || undefined;
                        saveBarcodeNote({
                          barcode: result.barcode,
                          productName: cleanName,
                          preferredPackSize: cleanPack,
                          storage: customStorage,
                          note: cleanNote,
                        });
                        onAddScannedItem(
                          cleanName,
                          cleanPack,
                          customStorage,
                          result.barcode,
                          cleanPack,
                          cleanNote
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
                  {onCompareInBuddy && prefilledSearchQuery && (
                    <button
                      type="button"
                      onClick={() => {
                        onCompareInBuddy(prefilledSearchQuery);
                        onClose();
                      }}
                      className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-white dark:bg-zinc-900 px-3.5 text-xs font-semibold text-zinc-800 dark:text-zinc-200 shadow-[0_1px_2px_rgba(15,23,42,0.06)] dark:shadow-none hover:bg-zinc-100"
                    >
                      <Search className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span className="truncate">
                        {customName.trim()
                          ? '7-Store Compare'
                          : `Search ${result.barcode}`}
                      </span>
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
