import {
  ArrowLeft,
  Bell,
  BellRing,
  Check,
  ExternalLink,
  Image as ImageIcon,
  PackagePlus,
  Plus,
  TrendingDown,
  X,
} from 'lucide-react';
import {motion} from 'motion/react';
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {CATEGORIES} from '../data/categories';
import {
  formatZar,
  getShopFreshness,
  getShopInfo,
  getStoreLoyaltyProgram,
} from '../lib/format';
import {getProductPriceHistory} from '../lib/insights';
import {
  ALL_LOYALTY_CARDS,
  getEffectivePrice,
  getRelatedProducts,
  getSingleUnitPrice,
} from '../lib/matcher';
import {getProductDiscountInfo} from '../lib/specialsDeals';
import {
  getPushPermissionState,
  suggestTargetPrice,
  validateTargetPrice,
} from '../lib/pushNotifications';
import {useDataSaverImages} from '../lib/productImages';
import type {
  IndexedProduct,
  LoyaltyCardKey,
  PriceDropSubscription,
  PriceHistorySnapshot,
  PushPermissionState,
  ShopMeta,
} from '../types/grocery';
import {ItemTile} from './ItemTile';
import {ShopLogo} from './ShopLogo';

interface ProductSheetProps {
  product: IndexedProduct | null;
  catalogue: IndexedProduct[];
  shopMeta?: ShopMeta;
  ownedCards?: LoyaltyCardKey[];
  priceSnapshots: PriceHistorySnapshot[];
  isWatched: boolean;
  priceDropSubscription?: PriceDropSubscription | null;
  orderQty: number;
  inPantry: boolean;
  onClose: () => void;
  onToggleOrder: (id: string) => void;
  onToggleWatch: (product: IndexedProduct) => void;
  onSubscribePriceDrop: (
    product: IndexedProduct,
    targetPrice: number
  ) => Promise<{
    permission: PushPermissionState;
    pushSubscribed: boolean;
  }>;
  onUnsubscribePriceDrop: (productId: string) => Promise<void>;
  onAddToPantry: (product: IndexedProduct) => void;
  onSelectProduct: (id: string) => void;
}

export function ProductSheet({
  product,
  catalogue,
  shopMeta,
  ownedCards = ALL_LOYALTY_CARDS,
  priceSnapshots,
  isWatched,
  priceDropSubscription = null,
  orderQty,
  inPantry,
  onClose,
  onToggleOrder,
  onToggleWatch,
  onSubscribePriceDrop,
  onUnsubscribePriceDrop,
  onAddToPantry,
  onSelectProduct,
}: ProductSheetProps) {
  const sheetScrollRef = useRef<HTMLDivElement | null>(null);
  const expectedNextIdRef = useRef<string | null>(null);
  const dataSaverImages = useDataSaverImages();
  const [manualPhotoProductId, setManualPhotoProductId] = useState<string | null>(
    null
  );
  const [navHistory, setNavHistory] = useState<Array<{id: string; name: string}>>(
    []
  );
  const [targetPriceInput, setTargetPriceInput] = useState<string>('');
  const [notifyError, setNotifyError] = useState<string | null>(null);
  const [notifyBusy, setNotifyBusy] = useState(false);
  const [permissionState, setPermissionState] = useState<PushPermissionState>(() =>
    getPushPermissionState()
  );

  useEffect(() => {
    setManualPhotoProductId(null);
    setNotifyError(null);
    if (!product) {
      expectedNextIdRef.current = null;
      setNavHistory([]);
      setTargetPriceInput('');
      return;
    }
    if (
      expectedNextIdRef.current &&
      expectedNextIdRef.current !== product.id
    ) {
      setNavHistory([]);
    }
    expectedNextIdRef.current = null;
    const currentEffective = getSingleUnitPrice(product, ownedCards);
    const savedTarget = priceDropSubscription?.targetPrice;
    setTargetPriceInput(
      savedTarget && savedTarget > 0
        ? String(savedTarget)
        : String(suggestTargetPrice(currentEffective))
    );
    setPermissionState(getPushPermissionState());
  }, [product, ownedCards, priceDropSubscription?.targetPrice]);

  useLayoutEffect(() => {
    if (!product?.id) return;
    if (sheetScrollRef.current) {
      sheetScrollRef.current.scrollTop = 0;
    }
  }, [product?.id]);

  useEffect(() => {
    if (!product) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [product, onClose]);

  const related = useMemo(() => {
    if (!product) return [];
    return getRelatedProducts(product, catalogue, 6);
  }, [product, catalogue]);

  const history = useMemo(() => {
    if (!product) return null;
    return getProductPriceHistory(product, priceSnapshots, catalogue);
  }, [product, priceSnapshots, catalogue]);

  if (!product) return null;

  const shopInfo = getShopInfo(product.store);
  const loyalty = getStoreLoyaltyProgram(product.store);
  const fresh = getShopFreshness(shopMeta, product);
  const discount = getProductDiscountInfo(product, ownedCards);
  const inOrder = orderQty > 0;
  const categoryLabel =
    CATEGORIES.find((c) => c.key === product.category)?.label || 'Specials';
  const currentUnitPrice = getSingleUnitPrice(product, ownedCards);
  const isNotifyEnabled = Boolean(priceDropSubscription?.enabled);
  const savedTargetPrice = priceDropSubscription?.targetPrice;
  const parsedInputNumber = Number(targetPriceInput);
  const isTargetDirty =
    isNotifyEnabled &&
    savedTargetPrice !== undefined &&
    Number.isFinite(parsedInputNumber) &&
    Math.abs(parsedInputNumber - savedTargetPrice) >= 0.01;

  const commitNotifySubscription = async () => {
    const check = validateTargetPrice(targetPriceInput);
    if (!check.valid) {
      setNotifyError(check.error);
      return;
    }
    setNotifyError(null);
    setNotifyBusy(true);
    try {
      const res = await onSubscribePriceDrop(product, check.value);
      setPermissionState(res.permission);
      setTargetPriceInput(String(check.value));
    } finally {
      setNotifyBusy(false);
    }
  };

  const handleToggleNotifyMe = async () => {
    if (notifyBusy) return;
    if (isNotifyEnabled) {
      setNotifyError(null);
      setNotifyBusy(true);
      try {
        await onUnsubscribePriceDrop(product.id);
      } finally {
        setNotifyBusy(false);
      }
      return;
    }
    await commitNotifySubscription();
  };

  // Build crisp SVG polyline points for price history sparkline
  const sparkline = (() => {
    if (!history || history.points.length < 2) return null;
    const pts = history.points;
    const w = 220;
    const h = 44;
    const min = Math.min(...pts.map((p) => p.price)) * 0.96;
    const max = Math.max(...pts.map((p) => p.price)) * 1.03;
    const span = Math.max(1, max - min);
    const coords = pts.map((p, idx) => {
      const x = Math.round((idx / (pts.length - 1)) * (w - 16) + 8);
      const y = Math.round(h - 8 - ((p.price - min) / span) * (h - 16));
      return {x, y, label: p.label, price: p.price};
    });
    const pathD = coords
      .map((c, idx) => `${idx === 0 ? 'M' : 'L'}${c.x} ${c.y}`)
      .join(' ');
    return {coords, pathD, w, h};
  })();

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4 overscroll-contain touch-none"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="product-sheet-title"
    >
      <motion.div
        ref={sheetScrollRef}
        initial={{opacity: 0, y: 20}}
        animate={{opacity: 1, y: 0}}
        exit={{opacity: 0, y: 20}}
        transition={{duration: 0.18, ease: [0.16, 1, 0.3, 1]}}
        onClick={(e) => e.stopPropagation()}
        className="max-h-[90vh] w-full max-w-xl overflow-y-auto overscroll-contain touch-pan-y rounded-t-2xl sm:rounded-2xl bg-white dark:bg-zinc-900 p-5 sm:p-6 shadow-2xl"
      >
        {navHistory.length > 0 && (
          <div className="mb-2.5">
            <button
              type="button"
              onClick={() => {
                const prev = navHistory[navHistory.length - 1];
                if (!prev) return;
                expectedNextIdRef.current = prev.id;
                setNavHistory((stack) => stack.slice(0, -1));
                if (sheetScrollRef.current) {
                  sheetScrollRef.current.scrollTop = 0;
                }
                onSelectProduct(prev.id);
              }}
              className="inline-flex min-h-[36px] max-w-full items-center gap-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 px-3 text-xs font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200/80 dark:hover:bg-zinc-700 transition-colors"
            >
              <ArrowLeft className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">
                Back to {navHistory[navHistory.length - 1].name}
              </span>
            </button>
          </div>
        )}

        <motion.div
          key={product.id}
          initial={{opacity: 0.45, y: 8}}
          animate={{opacity: 1, y: 0}}
          transition={{duration: 0.18, ease: [0.16, 1, 0.3, 1]}}
        >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
            <ShopLogo store={product.store} size="sm" />
            <span aria-hidden="true">·</span>
            <span className={`font-semibold ${loyalty.textClass}`}>
              {loyalty.name}
            </span>
            <span aria-hidden="true">·</span>
            <span
              className={
                fresh.ended
                  ? 'font-semibold text-red-700 dark:text-red-400'
                  : fresh.expiringSoon
                    ? 'font-semibold text-amber-700 dark:text-amber-300'
                    : ''
              }
            >
              {fresh.label}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close product details"
            className="flex min-h-[44px] min-w-[44px] -mr-2 -mt-2 items-center justify-center rounded-xl text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-3 flex items-start gap-4">
          <div className="flex flex-col items-center gap-1.5 shrink-0">
            <ItemTile
              name={product.name}
              category={product.category}
              store={product.store}
              image={product.image}
              imageWeb={product.image_web}
              imageUrl={product.image_url}
              size="xl"
              priority
              forceLoad={manualPhotoProductId === product.id}
            />
            {dataSaverImages && manualPhotoProductId !== product.id && (
              <button
                type="button"
                onClick={() => setManualPhotoProductId(product.id)}
                className="inline-flex min-h-[36px] items-center justify-center gap-1 rounded-lg bg-zinc-100 dark:bg-zinc-800 px-2.5 text-[11px] font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200/80 dark:hover:bg-zinc-700 transition-colors whitespace-nowrap"
              >
                <ImageIcon className="h-3 w-3" aria-hidden="true" />
                <span>Load photo</span>
              </button>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <h2
              id="product-sheet-title"
              className="text-lg font-bold leading-snug text-zinc-900 dark:text-zinc-100"
            >
              {product.name}
            </h2>
            <p className="mt-1 text-xs font-medium text-zinc-600 dark:text-zinc-400">
              <span>{categoryLabel}</span>
              <span aria-hidden="true"> · </span>
              <span className="font-semibold text-orange-700 dark:text-orange-300">
                {product.aisle}
              </span>
            </p>
            <div className="mt-1.5 flex flex-wrap items-baseline gap-2.5 tabular-nums">
              <span className="font-mono text-2xl font-bold text-zinc-900 dark:text-zinc-100">
                {formatZar(getEffectivePrice(product, ownedCards))}
              </span>
              {discount.hasDiscount && (
                <span className="rounded-md bg-emerald-100/90 dark:bg-emerald-950/60 px-2 py-0.5 text-[11px] font-bold text-emerald-800 dark:text-emerald-300">
                  {discount.badgeLabel}
                </span>
              )}
              {product.card && product.cardPrice < product.price && (
                <span className="rounded-md bg-teal-50 dark:bg-teal-950/40 px-2 py-0.5 text-[11px] font-semibold text-teal-800 dark:text-teal-300">
                  {loyalty.name}: {formatZar(product.cardPrice)} · Shelf:{' '}
                  {formatZar(product.price)}
                </span>
              )}
              {product.unitDisplay && (
                <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                  {product.unitDisplay}
                </span>
              )}
            </div>
            {product.multiBuy && (
              <p className="mt-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                Multi-buy: {product.multiBuy.qty} for{' '}
                {formatZar(product.multiBuy.bundlePrice)} (
                {formatZar(product.multiBuy.singlePrice)} each)
              </p>
            )}
            <p className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400">
              {product.validUntil
                ? `Deal valid until ${product.validUntil}`
                : `Updated ${shopMeta?.validUntil || fresh.label}`}{' '}
              · Prices may differ in store
            </p>
          </div>
        </div>

        {shopInfo.limitedSelection && (
          <div className="mt-3 rounded-xl bg-amber-50/90 dark:bg-amber-950/35 px-3 py-2 text-xs text-amber-900 dark:text-amber-200">
            <span className="font-semibold">{shopInfo.label}:</span>{' '}
            {shopInfo.limitedNote || 'Limited items available right now — more deals will be added soon.'}
          </div>
        )}

        {/* Price History & Real Special Check */}
        {history && (
          <div className="mt-4 rounded-xl bg-zinc-50 dark:bg-zinc-950/70 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold">
                <TrendingDown
                  className={`h-4 w-4 ${
                    history.verdict === 'real_special'
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-orange-700 dark:text-orange-300'
                  }`}
                  aria-hidden="true"
                />
                <span
                  className={
                    history.verdict === 'real_special'
                      ? 'text-emerald-800 dark:text-emerald-300'
                      : 'text-zinc-800 dark:text-zinc-200'
                  }
                >
                  {history.verdictLabel}
                </span>
              </div>
              <span className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                Avg {formatZar(history.avgPrice)} · Low {formatZar(history.minPrice)}
              </span>
            </div>

            {sparkline && (
              <div className="mt-2.5 flex items-center justify-between gap-3">
                <svg
                  viewBox={`0 0 ${sparkline.w} ${sparkline.h}`}
                  className="h-11 w-full max-w-[240px]"
                  role="img"
                  aria-label="6-week price history trend"
                >
                  <path
                    d={sparkline.pathD}
                    fill="none"
                    stroke={
                      history.verdict === 'real_special' ? '#047857' : '#C2410C'
                    }
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  {sparkline.coords.map((pt, i) => (
                    <circle
                      key={pt.label + i}
                      cx={pt.x}
                      cy={pt.y}
                      r={i === sparkline.coords.length - 1 ? 4 : 2.5}
                      fill={
                        i === sparkline.coords.length - 1
                          ? '#047857'
                          : '#94A3B8'
                      }
                    />
                  ))}
                </svg>
                <div className="text-right text-[11px] text-zinc-500 dark:text-zinc-400 shrink-0">
                  <div>6-week price trend</div>
                  <div className="font-mono text-zinc-700 dark:text-zinc-300 tabular-nums">
                    Peak {formatZar(history.maxPrice)}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {product.combo.isCombo && (
          <div className="mt-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/35 p-3 text-xs">
            <p className="font-semibold text-emerald-800 dark:text-emerald-300">
              {product.combo.saving > 0
                ? `${loyalty.name} saves you ${formatZar(product.combo.saving)}`
                : `${loyalty.name} · ${product.combo.badgeText}`}
            </p>
            <p className="mt-0.5 text-emerald-700 dark:text-emerald-400">
              {product.combo.detailText}
            </p>
          </div>
        )}

        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <button
            type="button"
            onClick={() => onToggleOrder(product.id)}
            className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
              inOrder
                ? 'bg-emerald-700 text-white hover:bg-emerald-800'
                : 'bg-orange-700 text-white hover:bg-orange-800'
            }`}
          >
            {inOrder ? (
              <>
                <Check className="h-4 w-4" aria-hidden="true" />
                <span>In order ({orderQty})</span>
              </>
            ) : (
              <>
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Add to order</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => onAddToPantry(product)}
            className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
              inPantry
                ? 'bg-emerald-50 dark:bg-emerald-950/45 text-emerald-800 dark:text-emerald-300'
                : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 hover:bg-zinc-200/80 dark:hover:bg-zinc-700'
            }`}
          >
            <PackagePlus className="h-4 w-4" aria-hidden="true" />
            <span>{inPantry ? 'In Pantry' : 'In Pantry'}</span>
          </button>

          <button
            type="button"
            onClick={() => onToggleWatch(product)}
            className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
              isWatched
                ? 'bg-orange-50 dark:bg-orange-950/45 text-orange-800 dark:text-orange-300'
                : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 hover:bg-zinc-200/80 dark:hover:bg-zinc-700'
            }`}
          >
            {isWatched ? (
              <BellRing className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Bell className="h-4 w-4" aria-hidden="true" />
            )}
            <span>{isWatched ? 'Watching' : 'Price alert'}</span>
          </button>

          <a
            href={product.url}
            target="_blank"
            rel="noopener noreferrer"
            className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 px-3 text-xs font-semibold text-zinc-800 dark:text-zinc-200 hover:bg-zinc-200/80 dark:hover:bg-zinc-700 whitespace-nowrap"
          >
            <span>{shopInfo.label}</span>
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        </div>

        {/* Product-Specific Price Drop Push Notification Toggle */}
        <section
          aria-labelledby="notify-me-heading"
          className={`mt-4 rounded-xl border p-3.5 transition-colors ${
            isNotifyEnabled
              ? 'border-emerald-200 bg-emerald-50/70 dark:border-emerald-900/60 dark:bg-emerald-950/30'
              : 'border-zinc-200/80 bg-zinc-50/90 dark:border-zinc-800 dark:bg-zinc-950/60'
          }`}
        >
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                {isNotifyEnabled ? (
                  <BellRing
                    className="h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400"
                    aria-hidden="true"
                  />
                ) : (
                  <Bell
                    className="h-4 w-4 shrink-0 text-orange-700 dark:text-orange-300"
                    aria-hidden="true"
                  />
                )}
                <span
                  id="notify-me-heading"
                  className="text-xs font-bold text-zinc-900 dark:text-zinc-100"
                >
                  Notify Me
                </span>
                {isNotifyEnabled && (
                  <span className="rounded-md bg-emerald-700/10 dark:bg-emerald-400/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800 dark:text-emerald-300">
                    Active
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-[11px] text-zinc-600 dark:text-zinc-400">
                Subscribe to push notifications if this product drops below your target price.
              </p>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={isNotifyEnabled}
              aria-labelledby="notify-me-heading"
              disabled={notifyBusy}
              onClick={() => void handleToggleNotifyMe()}
              className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full p-0.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-600 disabled:opacity-50 ${
                isNotifyEnabled
                  ? 'bg-emerald-700 dark:bg-emerald-600'
                  : 'bg-zinc-300 dark:bg-zinc-700'
              }`}
            >
              <span
                aria-hidden="true"
                className={`inline-block h-6 w-6 rounded-full bg-white shadow-sm transition-transform ${
                  isNotifyEnabled ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <label
              htmlFor="notify-target-price-input"
              className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 shrink-0"
            >
              Target price
            </label>
            <div className="relative flex items-center">
              <span
                aria-hidden="true"
                className="pointer-events-none absolute left-2.5 text-xs font-mono font-bold text-zinc-500 dark:text-zinc-400"
              >
                R
              </span>
              <input
                id="notify-target-price-input"
                type="number"
                min={0.5}
                max={100000}
                step={0.5}
                inputMode="decimal"
                value={targetPriceInput}
                onChange={(e) => {
                  setTargetPriceInput(e.target.value);
                  if (notifyError) setNotifyError(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void commitNotifySubscription();
                  }
                }}
                className="min-h-[38px] w-28 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 pl-6 pr-2.5 font-mono text-xs font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums focus:outline-none focus:ring-2 focus:ring-orange-600/40"
              />
            </div>

            {isTargetDirty && (
              <button
                type="button"
                disabled={notifyBusy}
                onClick={() => void commitNotifySubscription()}
                className="min-h-[38px] rounded-lg bg-emerald-700 px-3 text-xs font-semibold text-white hover:bg-emerald-800 transition-colors disabled:opacity-50"
              >
                Update target
              </button>
            )}

            <span className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400 tabular-nums ml-auto">
              Now {formatZar(currentUnitPrice)}
            </span>
          </div>

          {notifyError && (
            <p
              role="alert"
              className="mt-2 text-xs font-medium text-red-700 dark:text-red-400"
            >
              {notifyError}
            </p>
          )}

          {!notifyError && isNotifyEnabled && savedTargetPrice !== undefined && (
            <p className="mt-2 text-[11px] font-medium text-emerald-800 dark:text-emerald-300 tabular-nums">
              {currentUnitPrice < savedTargetPrice
                ? `Already below ${formatZar(savedTargetPrice)} — you’ll be alerted on further drops.`
                : `Push alert set below ${formatZar(savedTargetPrice)}.`}
              {permissionState === 'denied'
                ? ' Browser notifications are blocked — allow them in site settings.'
                : priceDropSubscription?.pushSubscribed
                  ? ' Web Push active.'
                  : permissionState === 'granted'
                    ? ' Browser alerts ready.'
                    : ''}
            </p>
          )}
        </section>

        {related.length > 0 && (
          <div className="mt-6 pt-2">
            <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
              Similar specials across stores
            </h3>
            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {related.map((rel) => (
                <button
                  key={rel.id}
                  type="button"
                  onClick={() => {
                    expectedNextIdRef.current = rel.id;
                    setNavHistory((stack) => [
                      ...stack,
                      {id: product.id, name: product.name},
                    ]);
                    if (sheetScrollRef.current) {
                      sheetScrollRef.current.scrollTop = 0;
                    }
                    onSelectProduct(rel.id);
                  }}
                  className="flex items-center justify-between gap-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-950/60 p-2.5 text-left hover:bg-zinc-100 dark:hover:bg-zinc-800/70 min-h-[56px] transition-colors"
                >
                  <ItemTile
                    name={rel.name}
                    category={rel.category}
                    store={rel.store}
                    image={rel.image}
                    imageWeb={rel.image_web}
                    imageUrl={rel.image_url}
                    size="xs"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                      {rel.name}
                    </p>
                    <div className="mt-1 flex items-center gap-2 min-w-0">
                      <ShopLogo store={rel.store} size="sm" />
                      <span className="text-[10px] text-zinc-500 dark:text-zinc-400 truncate">
                        {rel.aisle}
                      </span>
                    </div>
                  </div>
                  <div className="text-right shrink-0 tabular-nums">
                    <span className="font-mono text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                      {formatZar(getSingleUnitPrice(rel, ownedCards))}
                    </span>
                    {rel.multiBuy && (
                      <p className="text-[10px] font-medium text-emerald-700 dark:text-emerald-400">
                        {rel.multiBuy.qty} for {formatZar(rel.multiBuy.bundlePrice)}
                      </p>
                    )}
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}
        </motion.div>
      </motion.div>
    </div>
  );
}
