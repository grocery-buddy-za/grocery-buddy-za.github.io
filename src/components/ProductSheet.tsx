import {
  ArrowLeft,
  Bookmark,
  BookmarkCheck,
  Check,
  ExternalLink,
  Eye,
  Flag,
  Image as ImageIcon,
  MoreHorizontal,
  PackagePlus,
  Plus,
  TrendingDown,
  X,
} from 'lucide-react';
import {useEffect, useLayoutEffect, useMemo, useRef, useState} from 'react';
import {useRelatedMatches} from '../hooks/useRelatedMatches';
import {needAllShops} from '../lib/shopDemand';
import {CATEGORIES} from '../data/categories';
import {formatItemViews, recordAndGetItemViews} from '../lib/firebase';
import {
  formatShortDate,
  formatZar,
  getShopFreshness,
  getShopInfo,
  getStoreLoyaltyProgram,
} from '../lib/format';
import {describePricingConditions} from '../lib/honestComparison';
import {usePriceInsight} from '../hooks/usePriceInsight';
import {t, tFormat} from '../lib/i18n';
import {
  getRelatedProducts,
  getSingleUnitPrice,
} from '../lib/matcher';
import {useDataSaverImages} from '../lib/productImages';
import {
  buildStoreComparisonRows,
  isItemOnSpecial,
  isVatZeroRatedItem,
} from '../lib/saShopper';
import type {
  IndexedProduct,
  LanguageCode,
  LoyaltyCardKey,
  PriceHistorySnapshot,
  ShopKey,
  ShopMeta,
} from '../types/grocery';
import {ItemTile} from './ItemTile';
import {ProductComparisonTable} from './ProductComparisonTable';
import {
  ProductPriceHistoryCard,
  ProductRelatedGrid,
} from './product/ProductHistoryAndRelated';
import {
  ProductMultiBuyLine,
  ProductVitalityNote,
} from './product/ProductVitalityNote';
import {ProductPriceConfirmCard} from './product/ProductPriceConfirmCard';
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
  language?: LanguageCode;
  onClose: () => void;
  onToggleOrder: (id: string) => void;
  onToggleWatch: (product: IndexedProduct) => void;
  onAddToPantry: (product: IndexedProduct) => void;
  onSelectProduct: (id: string) => void;
  onReportIssue?: (product: IndexedProduct) => void;
  onToggleCard?: (card: LoyaltyCardKey) => void;
}

export function ProductSheet({
  product,
  catalogue,
  shopMeta,
  allShopMetas,
  ownedCards = [],
  priceSnapshots,
  isWatched,
  orderQty,
  inPantry,
  language = 'en',
  onClose,
  onToggleOrder,
  onToggleWatch,
  onAddToPantry,
  onSelectProduct,
  onReportIssue,
  onToggleCard,
}: ProductSheetProps) {
  const sheetScrollRef = useRef<HTMLDivElement | null>(null);
  const expectedNextIdRef = useRef<string | null>(null);
  const dataSaverImages = useDataSaverImages();
  const [manualPhotoProductId, setManualPhotoProductId] = useState<string | null>(null);
  const [showHowWeCheck, setShowHowWeCheck] = useState(false);
  const [overflowOpen, setOverflowOpen] = useState(false);
  const [navHistory, setNavHistory] = useState<Array<{id: string; name: string}>>([]);
  const [viewCount, setViewCount] = useState<number | null>(null);

  useEffect(() => {
    setManualPhotoProductId(null);
    setShowHowWeCheck(false);
    setOverflowOpen(false);
    if (!product) {
      expectedNextIdRef.current = null;
      setNavHistory([]);
      return;
    }
    if (expectedNextIdRef.current && expectedNextIdRef.current !== product.id) {
      setNavHistory([]);
    }
    expectedNextIdRef.current = null;
  }, [product]);

  useLayoutEffect(() => {
    if (!product?.id) return;
    if (sheetScrollRef.current) sheetScrollRef.current.scrollTop = 0;
  }, [product?.id]);

  useEffect(() => {
    if (!product) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [product, onClose]);

  useEffect(() => {
    const productId = product?.id;
    if (!productId) {
      setViewCount(null);
      return;
    }
    let active = true;
    setViewCount(null);
    void recordAndGetItemViews(productId).then((count) => {
      if (active) setViewCount(count);
    });
    return () => {
      active = false;
    };
  }, [product?.id]);

  // Paint the sheet first, then match the whole catalogue in short slices.
  const matchCatalogue = useRelatedMatches(product, catalogue);
  const matchesReady = matchCatalogue !== null;
  useEffect(() => void (matchesReady && needAllShops()), [matchesReady]);
  const related = useMemo(
    () => (product && matchCatalogue ? getRelatedProducts(product, matchCatalogue, 6) : []),
    [product, matchCatalogue]
  );

  const comparison = useMemo(() => {
    if (!product || !matchCatalogue) return null;
    const metas =
      allShopMetas ||
      (shopMeta ? ({[product.store]: shopMeta} as Partial<Record<ShopKey, ShopMeta>>) : undefined);
    return buildStoreComparisonRows(product, matchCatalogue, ownedCards, metas);
  }, [product, matchCatalogue, ownedCards, allShopMetas, shopMeta]);

  const priceInsight = usePriceInsight(product);

  if (!product) return null;

  const shopInfo = getShopInfo(product.store);
  const loyalty = getStoreLoyaltyProgram(product.store);
  const fresh = getShopFreshness(shopMeta, product);
  const pricing = describePricingConditions(product, ownedCards);
  const inOrder = orderQty > 0;
  const categoryLabel =
    CATEGORIES.find((c) => c.key === product.category)?.label || 'Specials';
  const hasWasPrice =
    Boolean(product.combo.regularPrice) && (product.combo.regularPrice ?? 0) > product.price;
  const effectiveValidUntil = product.validUntil || shopMeta?.validUntil || '';

  const jumpToProduct = (targetId: string) => {
    if (targetId === product.id) return;
    expectedNextIdRef.current = targetId;
    setNavHistory((stack) => [...stack, {id: product.id, name: product.name}]);
    if (sheetScrollRef.current) sheetScrollRef.current.scrollTop = 0;
    onSelectProduct(targetId);
  };

  const pctBelowAvg =
    priceInsight && priceInsight.typical > 0
      ? Math.max(
          0,
          Math.round(
            ((priceInsight.typical - pricing.effectiveDisplayPrice) / priceInsight.typical) * 100
          )
        )
      : 0;

  const headerParts: string[] = [];
  if (shopInfo.onlineOnly) {
    headerParts.push('Online only · excludes delivery');
  } else if (loyalty.name) {
    headerParts.push(loyalty.name);
  }
  if (fresh.label) headerParts.push(fresh.label);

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
        className="gb-fade-slide-in max-h-[90vh] w-full max-w-2xl overflow-y-auto overscroll-contain touch-pan-y rounded-t-2xl sm:rounded-2xl bg-[var(--gb-surface)] text-[var(--gb-text)] p-4 sm:p-6 shadow-2xl"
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
                if (sheetScrollRef.current) sheetScrollRef.current.scrollTop = 0;
                onSelectProduct(prev.id);
              }}
              className="inline-flex min-h-[44px] max-w-full items-center gap-1.5 rounded-xl bg-[var(--gb-surface-alt)] px-3 text-xs font-semibold text-[var(--gb-text-secondary)] hover:text-[var(--gb-text)] transition-colors"
            >
              <ArrowLeft className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">Back to {navHistory[navHistory.length - 1].name}</span>
            </button>
          </div>
        )}

        <div key={product.id} className="gb-fade-slide-in">
          <div className="flex items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--gb-text-secondary)]">
              <ShopLogo store={product.store} size="sm" />
              {headerParts.map((part, idx) => (
                <span key={`${part}-${idx}`} className="inline-flex items-center gap-2">
                  <span aria-hidden="true">·</span>
                  <span
                    className={
                      idx === 0
                        ? `font-semibold ${loyalty.textClass}`
                        : fresh.ended
                          ? 'font-semibold text-[var(--gb-danger)]'
                          : fresh.expiringSoon
                            ? 'font-semibold text-[var(--gb-warning)]'
                            : ''
                    }
                  >
                    {part}
                  </span>
                </span>
              ))}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close product details"
              className="flex min-h-[48px] min-w-[48px] -mr-2 -mt-2 items-center justify-center rounded-xl text-[var(--gb-text-muted)] hover:bg-[var(--gb-surface-alt)] transition-colors cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="mt-3 flex items-start gap-3.5 sm:gap-4">
            <div className="flex flex-col items-center gap-1.5 shrink-0">
              <ItemTile
                id={product.id}
                eans={product.eans}
                name={product.name}
                category={product.category}
                store={product.store}
                image={product.image}
                imageWeb={product.image_web}
                imageUrl={product.image_url}
                fallbackImage={product.fallbackImage}
                size="xl"
                priority
                forceLoad={manualPhotoProductId === product.id}
              />
              {dataSaverImages && manualPhotoProductId !== product.id && (
                <button
                  type="button"
                  onClick={() => setManualPhotoProductId(product.id)}
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[var(--gb-surface-alt)] px-3 text-xs font-semibold text-[var(--gb-text)] transition-colors whitespace-nowrap"
                >
                  <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Load photo</span>
                </button>
              )}
            </div>

            <div className="min-w-0 flex-1">
              <h2
                id="product-sheet-title"
                className="text-base sm:text-lg font-bold leading-snug text-[var(--gb-text)]"
              >
                {product.name}
              </h2>
              <p className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs font-medium text-[var(--gb-text-secondary)]">
                <span>{categoryLabel}</span>
                <span aria-hidden="true">·</span>
                <span className="font-semibold text-[var(--gb-brand)]">{product.aisle}</span>
                {viewCount !== null && viewCount > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span
                      data-testid="product-view-count"
                      className="inline-flex items-center gap-1 tabular-nums text-[var(--gb-text-muted)]"
                      aria-label={`${viewCount} ${viewCount === 1 ? 'view' : 'views'}`}
                    >
                      <Eye className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>{formatItemViews(viewCount)}</span>
                    </span>
                  </>
                )}
              </p>

              <div className="mt-2 flex flex-wrap items-baseline gap-x-3 gap-y-1 tabular-nums">
                <span
                  data-testid="product-sheet-price"
                  className="font-sans text-[32px] font-extrabold leading-none tracking-tight text-[var(--gb-text)]"
                >
                  {formatZar(
                    pricing.hasCardOffer
                      ? pricing.effectiveDisplayPrice
                      : getSingleUnitPrice(product, ownedCards)
                  )}
                </span>

                {pricing.hasCardOffer ? (
                  <span className="text-sm font-medium text-[var(--gb-text-secondary)]">
                    {t(language, 'product_shelf_price')}:{' '}
                    <span className="font-semibold text-[var(--gb-text)]">
                      {pricing.shelfPriceText}
                    </span>
                  </span>
                ) : (
                  hasWasPrice && (
                    <span className="text-sm font-medium text-[var(--gb-text-muted)] line-through">
                      {t(language, 'product_shelf_price')}: {formatZar(product.combo.regularPrice!)}
                    </span>
                  )
                )}

                {product.unitDisplay && (
                  <span className="text-xs font-medium text-[var(--gb-text-secondary)]">
                    {product.unitDisplay}
                  </span>
                )}
              </div>

              {pricing.hasCardOffer && pricing.cardPriceLabel && pricing.cardPriceText && (
                <p className="mt-1 text-xs font-semibold text-[var(--gb-info)] tabular-nums">
                  {pricing.cardPriceLabel}: {pricing.cardPriceText}
                  {!pricing.cardApplied && ' (card required)'}
                </p>
              )}

              {pricing.hasCardOffer && product.card && product.card !== 'vitality' && onToggleCard && (
                <button
                  type="button"
                  role="switch"
                  aria-checked={pricing.cardApplied}
                  data-testid="product-have-card-btn"
                  onClick={() => onToggleCard(product.card!)}
                  className={`mt-1.5 inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                    pricing.cardApplied
                      ? 'border-[var(--gb-savings)]/40 bg-[var(--gb-savings-bg)] text-[var(--gb-savings-on-soft)]'
                      : 'border-[var(--gb-border)] bg-[var(--gb-surface-alt)] text-[var(--gb-info-on-soft)] hover:border-[var(--gb-info)]/50'
                  }`}
                >
                  {pricing.cardApplied
                    ? `${pricing.cardProgramName} applied`
                    : `${t(language, 'compare_have_card')} (${pricing.cardProgramName})`}
                </button>
              )}

              {priceInsight &&
                (priceInsight.verdict === 'lowest' || priceInsight.verdict === 'good') &&
                pctBelowAvg > 0 && (
                <div className="mt-2">
                  <span
                    data-testid="product-real-special-pill"
                    className="inline-flex items-center gap-1.5 rounded-full bg-[var(--gb-savings-bg)] px-3 py-1 text-xs font-semibold text-[var(--gb-savings-on-soft)]"
                  >
                    <TrendingDown className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{tFormat(language, 'product_real_special', {pct: pctBelowAvg})}</span>
                  </span>
                </div>
              )}

              {!isItemOnSpecial(product) && (
                <p className="mt-1.5 text-xs font-semibold text-[var(--gb-text-secondary)]">
                  Regular shelf price
                  {isVatZeroRatedItem(product) ? ' · 0% VAT essential' : ''}
                </p>
              )}
              {isItemOnSpecial(product) && isVatZeroRatedItem(product) && (
                <p className="mt-1 text-xs font-semibold text-[var(--gb-savings)]">
                  0% VAT essential
                </p>
              )}

              <ProductMultiBuyLine product={product} ownedCards={ownedCards} />

              {!product.multiBuy && product.combo?.detailText && (
                <p
                  data-testid="product-sheet-combo-note"
                  className="mt-1.5 text-xs font-semibold text-[var(--gb-savings)]"
                >
                  {product.combo.detailText}
                </p>
              )}

              <p className="mt-1.5 text-xs text-[var(--gb-text-muted)]">
                {effectiveValidUntil
                  ? tFormat(language, 'compare_valid_to', {
                      date: formatShortDate(effectiveValidUntil),
                    })
                  : fresh.label}
                {' · '}Prices may differ by store/province
              </p>
            </div>
          </div>

          {shopInfo.limitedSelection && (
            <div className="mt-3 rounded-xl bg-[var(--gb-warning-bg)] px-3 py-2 text-xs text-[var(--gb-warning)]">
              <span className="font-semibold">{shopInfo.label}:</span>{' '}
              {shopInfo.limitedNote || 'Limited items available right now — more deals will be added soon.'}
            </div>
          )}

          <ProductVitalityNote product={product} ownedCards={ownedCards} />

          <div className="mt-4 space-y-2.5">
            <div
              data-testid="product-sheet-actions"
              className="flex flex-nowrap items-center gap-1.5 sm:gap-2"
            >
              <button
                type="button"
                onClick={() => onToggleOrder(product.id)}
                className={`flex-1 min-w-0 sm:min-w-[140px] min-h-[44px] sm:min-h-[48px] inline-flex items-center justify-center gap-1.5 sm:gap-2 rounded-xl px-2.5 sm:px-4 text-xs sm:text-sm font-bold text-white transition-colors cursor-pointer whitespace-nowrap ${
                  inOrder
                    ? 'bg-[var(--gb-savings)] hover:bg-[var(--gb-savings-hover)]'
                    : 'bg-[var(--gb-brand)] hover:bg-[var(--gb-brand-hover)]'
                }`}
              >
                {inOrder ? (
                  <>
                    <Check className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0" aria-hidden="true" />
                    <span>In order ({orderQty})</span>
                  </>
                ) : (
                  <>
                    <Plus className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0" aria-hidden="true" />
                    <span>{t(language, 'product_add_to_order')}</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => onAddToPantry(product)}
                className={`shrink-0 min-h-[44px] sm:min-h-[48px] inline-flex items-center justify-center gap-1 sm:gap-1.5 rounded-xl border px-2 sm:px-3.5 text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  inPantry
                    ? 'border-[var(--gb-savings)] bg-[var(--gb-savings-bg)] text-[var(--gb-savings-on-soft)]'
                    : 'border-[var(--gb-border)] bg-transparent text-[var(--gb-text)] hover:bg-[var(--gb-surface-alt)]'
                }`}
              >
                <PackagePlus className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0" aria-hidden="true" />
                <span>{t(language, 'product_pantry')}</span>
              </button>

              <button
                type="button"
                onClick={() => onToggleWatch(product)}
                className={`shrink-0 min-h-[44px] sm:min-h-[48px] inline-flex items-center justify-center gap-1 sm:gap-1.5 rounded-xl border px-2 sm:px-3.5 text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  isWatched
                    ? 'border-[var(--gb-brand)] bg-[var(--gb-brand-soft)] text-[var(--gb-brand-on-soft)]'
                    : 'border-[var(--gb-border)] bg-transparent text-[var(--gb-text)] hover:bg-[var(--gb-surface-alt)]'
                }`}
              >
                {isWatched ? (
                  <BookmarkCheck className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0" aria-hidden="true" />
                ) : (
                  <Bookmark className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0" aria-hidden="true" />
                )}
                <span>{t(language, 'product_alert')}</span>
              </button>

              {onReportIssue && (
                <div className="relative shrink-0">
                  <button
                    type="button"
                    aria-label={t(language, 'product_more_actions')}
                    aria-expanded={overflowOpen}
                    onClick={() => setOverflowOpen((v) => !v)}
                    className="flex min-h-[44px] min-w-[44px] sm:min-h-[48px] sm:min-w-[48px] items-center justify-center rounded-xl border border-[var(--gb-border)] text-[var(--gb-text-secondary)] hover:bg-[var(--gb-surface-alt)] transition-colors cursor-pointer"
                  >
                    <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                  </button>
                  {overflowOpen && (
                    <div
                      role="menu"
                      className="absolute right-0 top-12 sm:top-13 z-20 min-w-[190px] rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface)] p-1.5 shadow-lg"
                    >
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setOverflowOpen(false);
                          onReportIssue(product);
                        }}
                        className="flex min-h-[44px] w-full items-center gap-2 rounded-lg px-3 text-left text-xs font-semibold text-[var(--gb-text)] hover:bg-[var(--gb-surface-alt)] cursor-pointer"
                      >
                        <Flag className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>{t(language, 'compare_report_wrong_price')}</span>
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="flex items-center justify-between gap-3">
              <a
                href={product.url || shopInfo.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-semibold text-[var(--gb-brand)] hover:underline underline-offset-2"
              >
                <span>
                  {tFormat(language, 'product_open_in_store', {store: shopInfo.label})}
                </span>
                <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              </a>

              <button
                type="button"
                onClick={() => setShowHowWeCheck((v) => !v)}
                aria-expanded={showHowWeCheck}
                className="inline-flex min-h-[44px] items-center text-xs font-semibold text-[var(--gb-info)] hover:underline underline-offset-2 cursor-pointer"
              >
                {t(language, 'product_how_we_check')}
              </button>
            </div>

            {showHowWeCheck && (
              <div className="rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface-alt)] px-3.5 py-2.5 text-xs leading-relaxed text-[var(--gb-text-secondary)]">
                {t(language, 'product_how_we_check_body')}
              </div>
            )}
          </div>

          <ProductPriceConfirmCard
            product={product}
            listedPrice={getSingleUnitPrice(product, ownedCards)}
          />

          <ProductPriceHistoryCard insight={priceInsight} />

          {!matchesReady && <div aria-busy="true" aria-label="Comparing stores" className="h-24 rounded-2xl bg-[var(--gb-surface-alt)]" />}
          {comparison && (
            <ProductComparisonTable
              comparison={comparison}
              allShopMetas={allShopMetas}
              language={language}
              onJumpToProduct={jumpToProduct}
              onReportIssue={onReportIssue}
            />
          )}

          <ProductRelatedGrid
            related={related}
            ownedCards={ownedCards}
            onSelectProduct={jumpToProduct}
          />
        </div>
      </div>
    </div>
  );
}
