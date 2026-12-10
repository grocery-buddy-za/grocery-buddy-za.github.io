import {
  AlertTriangle,
  ArrowLeft,
  Bell,
  BellRing,
  Check,
  ExternalLink,
  Flag,
  Image as ImageIcon,
  PackagePlus,
  Plus,
  Scale,
  TrendingDown,
  X,
} from 'lucide-react';
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {CATEGORIES} from '../data/categories';
import {
  formatShortDate,
  formatZar,
  getProductVitalityInfo,
  getShopFreshness,
  getShopInfo,
  getShopUpdateAge,
  getStoreLoyaltyProgram,
} from '../lib/format';
import {getProductPriceHistory} from '../lib/insights';
import {
  ALL_LOYALTY_CARDS,
  getEffectiveMultiBuyBundlePrice,
  getRelatedProducts,
  getSingleUnitPrice,
} from '../lib/matcher';
import {useDataSaverImages} from '../lib/productImages';
import {
  buildStoreComparisonRows,
  isVatZeroRatedItem,
} from '../lib/saShopper';
import type {
  IndexedProduct,
  LoyaltyCardKey,
  PriceHistorySnapshot,
  ShopKey,
  ShopMeta,
} from '../types/grocery';
import {InfoTooltip} from './InfoTooltip';
import {ItemTile} from './ItemTile';
import {ShopLogo} from './ShopLogo';

interface ProductSheetProps {
  product: IndexedProduct | null;
  catalogue: IndexedProduct[];
  shopMeta?: ShopMeta;
  allShopMetas?: Partial<Record<ShopKey, ShopMeta>>;
  ownedCards?: LoyaltyCardKey[];
  priceSnapshots: PriceHistorySnapshot[];
  isWatched: boolean;
  orderQty: number;
  inPantry: boolean;
  onClose: () => void;
  onToggleOrder: (id: string) => void;
  onToggleWatch: (product: IndexedProduct) => void;
  onAddToPantry: (product: IndexedProduct) => void;
  onSelectProduct: (id: string) => void;
  onReportIssue?: (product: IndexedProduct) => void;
}

export function ProductSheet({
  product,
  catalogue,
  shopMeta,
  allShopMetas,
  ownedCards = ALL_LOYALTY_CARDS,
  priceSnapshots,
  isWatched,
  orderQty,
  inPantry,
  onClose,
  onToggleOrder,
  onToggleWatch,
  onAddToPantry,
  onSelectProduct,
  onReportIssue,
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

  useEffect(() => {
    setManualPhotoProductId(null);
    if (!product) {
      expectedNextIdRef.current = null;
      setNavHistory([]);
      return;
    }
    if (
      expectedNextIdRef.current &&
      expectedNextIdRef.current !== product.id
    ) {
      setNavHistory([]);
    }
    expectedNextIdRef.current = null;
  }, [product]);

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

  const comparison = useMemo(() => {
    if (!product) return null;
    const metas =
      allShopMetas ||
      (shopMeta ? ({[product.store]: shopMeta} as Partial<Record<ShopKey, ShopMeta>>) : undefined);
    return buildStoreComparisonRows(product, catalogue, ownedCards, metas);
  }, [product, catalogue, ownedCards, allShopMetas, shopMeta]);

  const history = useMemo(() => {
    if (!product) return null;
    return getProductPriceHistory(product, priceSnapshots, catalogue);
  }, [product, priceSnapshots, catalogue]);

  if (!product) return null;

  const shopInfo = getShopInfo(product.store);
  const loyalty = getStoreLoyaltyProgram(product.store);
  const fresh = getShopFreshness(shopMeta, product);
  const updateAge = getShopUpdateAge(shopMeta);
  const inOrder = orderQty > 0;
  const categoryLabel =
    CATEGORIES.find((c) => c.key === product.category)?.label || 'Specials';
  const hasCardDiscount =
    Boolean(product.card) && product.cardPrice < product.price;
  const hasWasPrice =
    Boolean(product.combo.regularPrice) &&
    (product.combo.regularPrice ?? 0) > product.price;
  const effectiveValidUntil = product.validUntil || shopMeta?.validUntil || '';

  const jumpToProduct = (targetId: string) => {
    if (targetId === product.id) return;
    expectedNextIdRef.current = targetId;
    setNavHistory((stack) => [...stack, {id: product.id, name: product.name}]);
    if (sheetScrollRef.current) {
      sheetScrollRef.current.scrollTop = 0;
    }
    onSelectProduct(targetId);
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
      <div
        ref={sheetScrollRef}
        onClick={(e) => e.stopPropagation()}
        className="gb-fade-slide-in max-h-[90vh] w-full max-w-2xl overflow-y-auto overscroll-contain touch-pan-y rounded-t-2xl sm:rounded-2xl bg-white dark:bg-zinc-900 p-4 sm:p-6 shadow-2xl"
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
              className="inline-flex min-h-[44px] max-w-full items-center gap-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 px-3 text-xs font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200/80 dark:hover:bg-zinc-700 transition-colors duration-150"
            >
              <ArrowLeft className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">
                Back to {navHistory[navHistory.length - 1].name}
              </span>
            </button>
          </div>
        )}

        <div key={product.id} className="gb-fade-slide-in">
          <div className="flex items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-600 dark:text-zinc-400">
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
              className="flex min-h-[48px] min-w-[48px] -mr-2 -mt-2 items-center justify-center rounded-xl text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors duration-150"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="mt-3 flex items-start gap-3.5 sm:gap-4">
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
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 px-3 text-xs font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200/80 dark:hover:bg-zinc-700 transition-colors whitespace-nowrap"
                >
                  <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Load photo</span>
                </button>
              )}
            </div>
            <div className="min-w-0 flex-1">
              <h2
                id="product-sheet-title"
                className="text-base sm:text-lg font-bold leading-snug text-zinc-900 dark:text-zinc-100"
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
              <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 tabular-nums">
                <span className="font-mono text-2xl font-bold text-zinc-900 dark:text-zinc-100">
                  {formatZar(getSingleUnitPrice(product, ownedCards))}
                </span>
                {!product.multiBuy &&
                  (hasCardDiscount ? (
                    <span className="inline-flex items-center rounded-md bg-teal-50 dark:bg-teal-950/40 px-2 py-0.5 text-xs font-semibold text-teal-800 dark:text-teal-300">
                      {loyalty.name}: {formatZar(product.cardPrice)} · Shelf:{' '}
                      {formatZar(product.price)}
                    </span>
                  ) : (
                    hasWasPrice && (
                      <span className="text-sm font-medium text-zinc-500 dark:text-zinc-400 line-through">
                        {formatZar(product.combo.regularPrice!)}
                      </span>
                    )
                  ))}
                {!product.multiBuy && (hasCardDiscount || hasWasPrice) && (
                  <InfoTooltip
                    topic={hasCardDiscount ? 'loyalty' : 'wasNow'}
                    ariaLabel={
                      hasCardDiscount
                        ? 'Explain loyalty card price vs shelf price'
                        : 'Explain was and now special price'
                    }
                    className="-my-2 -mx-1"
                  />
                )}
                {product.unitDisplay && (
                  <span className="inline-flex items-center text-xs font-medium text-zinc-600 dark:text-zinc-400">
                    <span>{product.unitDisplay}</span>
                    <InfoTooltip
                      topic="unitPrice"
                      ariaLabel="Explain unit price per 100g, 100ml or item"
                      className="-my-2 -mr-2"
                    />
                  </span>
                )}
                {isVatZeroRatedItem(product) && (
                  <span className="inline-flex items-center text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                    <span>0% VAT essential</span>
                    <InfoTooltip
                      topic="vatZero"
                      ariaLabel="Explain 0% VAT basic essentials"
                      className="-my-2 -mx-1"
                    />
                  </span>
                )}
              </div>
              {product.multiBuy &&
                (() => {
                  const bundleTotal = getEffectiveMultiBuyBundlePrice(
                    product,
                    ownedCards
                  );
                  const eachPrice = bundleTotal / product.multiBuy.qty;
                  const singleP =
                    product.multiBuy.singlePrice > 0
                      ? product.multiBuy.singlePrice
                      : product.price;
                  const bundleSaving =
                    Math.round(
                      (product.multiBuy.qty * singleP - bundleTotal) * 100
                    ) / 100;
                  const needsCard =
                    Boolean(product.card) && !ownedCards.includes(product.card!);
                  return (
                    <div className="mt-1 flex flex-wrap items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                      <span>
                        {needsCard ? `${loyalty.name} multi-buy: ` : 'Multi-buy: '}
                        {product.multiBuy.qty} for {formatZar(bundleTotal)} (
                        {formatZar(eachPrice)} each
                        {bundleSaving > 0.01
                          ? ` · Save ${formatZar(bundleSaving)}`
                          : ''}
                        )
                      </span>
                      <InfoTooltip
                        topic={product.card ? 'loyalty' : 'wasNow'}
                        ariaLabel="Explain multi-buy and card specials"
                        className="-my-2 -mx-1"
                      />
                    </div>
                  );
                })()}
              <div className="mt-1 flex flex-wrap items-center gap-x-1.5 text-xs text-zinc-600 dark:text-zinc-400">
                <span>
                  {effectiveValidUntil
                    ? `Valid until ${formatShortDate(effectiveValidUntil)}`
                    : fresh.label}
                  {updateAge.shortLabel ? ` · ${updateAge.shortLabel}` : ''} · Prices
                  may differ by store/province
                </span>
                <InfoTooltip
                  topic="province"
                  ariaLabel="Why prices may differ by store or province"
                  className="-my-2 -mx-1"
                />
              </div>
            </div>
          </div>

          {updateAge.isStale && (
            <div
              role="status"
              className="mt-3 flex items-start gap-2 rounded-xl border border-amber-300/80 dark:border-amber-800/70 bg-amber-50 dark:bg-amber-950/40 px-3 py-2.5 text-xs text-amber-950 dark:text-amber-200"
            >
              <AlertTriangle
                className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300"
                aria-hidden="true"
              />
              <p className="min-w-0 leading-snug">
                <strong className="font-semibold">{shopInfo.label}</strong> prices
                were last updated{' '}
                <strong className="font-semibold">{updateAge.updatedLabel}</strong>{' '}
                ({updateAge.daysAgo} days ago) — older than 7 days, so please verify
                the shelf tag in store.
              </p>
            </div>
          )}

          {shopInfo.limitedSelection && (
            <div className="mt-3 rounded-xl bg-amber-50/90 dark:bg-amber-950/35 px-3 py-2 text-xs text-amber-900 dark:text-amber-200">
              <span className="font-semibold">{shopInfo.label}:</span>{' '}
              {shopInfo.limitedNote ||
                'Limited items available right now — more deals will be added soon.'}
            </div>
          )}

          {(() => {
            const vitality = getProductVitalityInfo(
              product.store,
              product.category
            );
            const hasVitality = ownedCards.includes('vitality');
            const showPharmacyCardInfo =
              product.store === 'dischem' || product.store === 'clicks';
            const showVitalityNote =
              Boolean(vitality) && (hasVitality || showPharmacyCardInfo);
            if (!showPharmacyCardInfo && !showVitalityNote) return null;
            const hasStoreCard = ownedCards.includes(loyalty.cardKey);
            return (
              <div className="mt-3 space-y-1.5 rounded-xl border border-zinc-200/70 dark:border-zinc-800 bg-zinc-50/80 dark:bg-zinc-950/50 px-3 py-2.5 text-xs leading-snug text-zinc-700 dark:text-zinc-300">
                {showPharmacyCardInfo && (
                  <p>
                    <span className={`font-bold ${loyalty.textClass}`}>
                      {shopInfo.label} {loyalty.name}
                      {hasStoreCard ? ' (active)' : ''}:
                    </span>{' '}
                    {loyalty.shortBenefit}
                  </p>
                )}
                {showVitalityNote && vitality && (
                  <p className="text-rose-800 dark:text-rose-300">
                    <span className="font-bold">
                      Discovery Vitality {vitality.program}
                      {hasVitality ? ' (active)' : ''}:
                    </span>{' '}
                    {vitality.headline}. Check for the Vitality &ldquo;V&rdquo; tag
                    in store and swipe your linked {vitality.linkedCardName} card.
                  </p>
                )}
              </div>
            );
          })()}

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
                <span className="font-mono text-xs text-zinc-600 dark:text-zinc-400 tabular-nums">
                  Avg {formatZar(history.avgPrice)} · Low{' '}
                  {formatZar(history.minPrice)}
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
                        history.verdict === 'real_special'
                          ? '#047857'
                          : '#C2410C'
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
                  <div className="text-right text-xs text-zinc-600 dark:text-zinc-400 shrink-0">
                    <div>6-week trend</div>
                    <div className="font-mono text-zinc-800 dark:text-zinc-200 tabular-nums">
                      Peak {formatZar(history.maxPrice)}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {(product.combo.isCombo ||
            product.combo.saving > 0 ||
            Boolean(product.combo.detailText)) && (
            <div className="mt-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/35 p-3 text-xs">
              <p className="font-semibold text-emerald-800 dark:text-emerald-300">
                {product.combo.saving > 0
                  ? `${product.card ? loyalty.name : 'Special'} saves you ${formatZar(product.combo.saving)}${
                      !product.combo.isCombo && product.combo.regularPrice
                        ? ` (was ${formatZar(product.combo.regularPrice)})`
                        : ''
                    }`
                  : product.card
                    ? `${loyalty.name} · ${product.combo.badgeText || 'Special'}`
                    : product.combo.badgeText || 'Special offer'}
              </p>
              {product.combo.detailText && (
                <p className="mt-0.5 text-emerald-700 dark:text-emerald-400">
                  {product.combo.detailText}
                </p>
              )}
            </div>
          )}

          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <button
              type="button"
              onClick={() => onToggleOrder(product.id)}
              className={`flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-semibold transition-colors duration-150 whitespace-nowrap ${
                inOrder
                  ? 'bg-emerald-700 text-white hover:bg-emerald-800'
                  : 'bg-orange-600 text-white hover:bg-orange-700'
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
              className={`flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-semibold transition-colors duration-150 whitespace-nowrap ${
                inPantry
                  ? 'bg-emerald-50 dark:bg-emerald-950/45 text-emerald-800 dark:text-emerald-300'
                  : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 hover:bg-zinc-200/80 dark:hover:bg-zinc-700'
              }`}
            >
              <PackagePlus className="h-4 w-4" aria-hidden="true" />
              <span>{inPantry ? 'Saved in Pantry' : 'Save to Pantry'}</span>
            </button>

            <button
              type="button"
              onClick={() => onToggleWatch(product)}
              className={`flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-semibold transition-colors duration-150 whitespace-nowrap ${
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
              className="flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 px-3 text-xs font-semibold text-zinc-800 dark:text-zinc-200 hover:bg-zinc-200/80 dark:hover:bg-zinc-700 transition-colors duration-150 whitespace-nowrap"
            >
              <span>{shopInfo.label}</span>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          </div>

          {onReportIssue && (
            <div className="mt-2.5 flex justify-end">
              <button
                type="button"
                onClick={() => onReportIssue(product)}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-zinc-200 transition-colors duration-150"
              >
                <Flag className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Report wrong price / photo</span>
              </button>
            </div>
          )}

          {/* Side-by-side store comparison table */}
          {comparison && comparison.rows.length >= 2 && (
            <section
              aria-labelledby="store-compare-table-heading"
              className="mt-5 pt-1 space-y-2.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <Scale
                    className="h-4 w-4 text-emerald-700 dark:text-emerald-400 shrink-0"
                    aria-hidden="true"
                  />
                  <h3
                    id="store-compare-table-heading"
                    className="text-sm font-bold text-zinc-900 dark:text-zinc-100"
                  >
                    Compare across stores
                  </h3>
                  <InfoTooltip
                    mode="guide"
                    ariaLabel="Open South African grocery price guide"
                    className="-my-2"
                  />
                </div>
                {comparison.maxSavingRand > 0 ? (
                  <span className="inline-flex items-center rounded-lg bg-emerald-100 dark:bg-emerald-950/60 px-2.5 py-1 text-xs font-bold text-emerald-900 dark:text-emerald-200 tabular-nums">
                    Cheapest at {comparison.cheapestStoreLabel} · Save{' '}
                    {formatZar(comparison.maxSavingRand)} ({comparison.maxSavingPct}
                    %)
                  </span>
                ) : (
                  <span className="inline-flex items-center rounded-lg bg-zinc-100 dark:bg-zinc-800 px-2.5 py-1 text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    Same price at {comparison.rows.length} stores
                  </span>
                )}
              </div>

              <div className="overflow-x-auto rounded-xl border border-zinc-200 dark:border-zinc-800">
                <table className="w-full min-w-[420px] border-collapse text-left text-xs tabular-nums">
                  <thead>
                    <tr className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/80 text-zinc-600 dark:text-zinc-400">
                      <th scope="col" className="px-3 py-2.5 font-semibold">
                        Store
                      </th>
                      <th
                        scope="col"
                        className="px-2.5 py-2.5 text-right font-semibold"
                      >
                        Normal
                      </th>
                      <th
                        scope="col"
                        className="px-2.5 py-2.5 text-right font-semibold"
                      >
                        Card / Now
                      </th>
                      <th
                        scope="col"
                        className="px-2.5 py-2.5 text-right font-semibold"
                      >
                        Unit
                      </th>
                      <th
                        scope="col"
                        className="px-3 py-2.5 text-right font-semibold"
                      >
                        vs Best
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-200/80 dark:divide-zinc-800">
                    {comparison.rows.map((row) => (
                      <tr
                        key={row.product.id}
                        className={
                          row.isCheapest
                            ? 'bg-emerald-50/90 dark:bg-emerald-950/35'
                            : 'bg-white dark:bg-zinc-900'
                        }
                      >
                        <td className="px-3 py-2 align-middle">
                          {row.isCurrent ? (
                            <div className="min-h-[44px] flex flex-col justify-center">
                              <div className="flex items-center gap-1.5">
                                <ShopLogo store={row.store} size="sm" />
                                <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                                  (viewing)
                                </span>
                              </div>
                              {row.isStale && (
                                <span className="mt-0.5 text-xs font-medium text-amber-700 dark:text-amber-300">
                                  {row.updatedShort}
                                </span>
                              )}
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => jumpToProduct(row.product.id)}
                              className="min-h-[44px] w-full flex flex-col items-start justify-center rounded-lg px-1 -mx-1 text-left hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
                            >
                              <div className="flex items-center gap-1.5">
                                <ShopLogo store={row.store} size="sm" />
                                {row.exactBarcodeMatch && (
                                  <span className="rounded bg-zinc-200/80 dark:bg-zinc-800 px-1.5 py-0.5 text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                                    EAN
                                  </span>
                                )}
                              </div>
                              <span className="mt-0.5 max-w-[160px] truncate text-xs text-zinc-600 dark:text-zinc-400">
                                {row.product.name}
                              </span>
                              {row.isStale && (
                                <span className="text-xs font-medium text-amber-700 dark:text-amber-300">
                                  {row.updatedShort}
                                </span>
                              )}
                            </button>
                          )}
                        </td>
                        <td className="px-2.5 py-2 text-right font-mono text-zinc-700 dark:text-zinc-300 whitespace-nowrap">
                          {row.hasCardDiscount ? (
                            <span className="line-through opacity-75">
                              {formatZar(row.normalPrice)}
                            </span>
                          ) : (
                            formatZar(row.normalPrice)
                          )}
                        </td>
                        <td className="px-2.5 py-2 text-right whitespace-nowrap">
                          <span
                            className={`font-mono font-bold ${
                              row.isCheapest
                                ? 'text-emerald-800 dark:text-emerald-300'
                                : 'text-zinc-900 dark:text-zinc-100'
                            }`}
                          >
                            {formatZar(row.effectivePrice)}
                          </span>
                          {row.hasCardDiscount && (
                            <div className="text-xs font-medium text-teal-800 dark:text-teal-300">
                              {row.loyaltyName}
                            </div>
                          )}
                        </td>
                        <td className="px-2.5 py-2 text-right font-mono text-zinc-600 dark:text-zinc-400 whitespace-nowrap">
                          {row.unitDisplay || '—'}
                        </td>
                        <td className="px-3 py-2 text-right whitespace-nowrap">
                          {row.isCheapest ? (
                            <span className="inline-flex items-center rounded-md bg-emerald-700 px-2 py-0.5 text-xs font-bold text-white">
                              Cheapest
                            </span>
                          ) : (
                            <span className="font-mono font-semibold text-zinc-700 dark:text-zinc-300">
                              +{formatZar(row.diffRand)}
                              {row.diffPct > 0 ? ` (+${row.diffPct}%)` : ''}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Closest matching size per store. Tap another store to inspect that
                listing.
              </p>
            </section>
          )}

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
                    onClick={() => jumpToProduct(rel.id)}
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
                        <span className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                          {rel.aisle}
                        </span>
                      </div>
                    </div>
                    <div className="text-right shrink-0 tabular-nums">
                      <span className="font-mono text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                        {formatZar(getSingleUnitPrice(rel, ownedCards))}
                      </span>
                      {rel.multiBuy && (
                        <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                          {rel.multiBuy.qty} for{' '}
                          {formatZar(rel.multiBuy.bundlePrice)}
                        </p>
                      )}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
