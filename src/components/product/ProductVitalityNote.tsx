import {formatZar, getProductVitalityInfo, getShopInfo, getStoreLoyaltyProgram} from '../../lib/format';
import {getEffectiveMultiBuyBundlePrice} from '../../lib/matcher';
import type {IndexedProduct, LoyaltyCardKey} from '../../types/grocery';

export function ProductMultiBuyLine({
  product,
  ownedCards,
}: {
  product: IndexedProduct;
  ownedCards: LoyaltyCardKey[];
}) {
  if (!product.multiBuy) return null;
  const loyalty = getStoreLoyaltyProgram(product.store);
  const bundleTotal = getEffectiveMultiBuyBundlePrice(product, ownedCards);
  const eachPrice = bundleTotal / product.multiBuy.qty;
  const singleP =
    product.multiBuy.singlePrice > 0 ? product.multiBuy.singlePrice : product.price;
  const bundleSaving =
    Math.round((product.multiBuy.qty * singleP - bundleTotal) * 100) / 100;
  const needsCard = Boolean(product.card) && !ownedCards.includes(product.card!);
  return (
    <div className="mt-1.5 text-xs font-semibold text-[var(--gb-savings)] tabular-nums">
      {needsCard ? `${loyalty.name} multi-buy: ` : 'Multi-buy: '}
      Any {product.multiBuy.qty} for {formatZar(bundleTotal)} ({formatZar(eachPrice)} each
      {bundleSaving > 0.01 ? ` · Save ${formatZar(bundleSaving)}` : ''})
    </div>
  );
}

export function ProductVitalityNote({
  product,
  ownedCards,
}: {
  product: IndexedProduct;
  ownedCards: LoyaltyCardKey[];
}) {
  const shopInfo = getShopInfo(product.store);
  const loyalty = getStoreLoyaltyProgram(product.store);
  const vitality = getProductVitalityInfo(product.store, product.category);
  const hasVitality = ownedCards.includes('vitality');
  const showPharmacyCardInfo = product.store === 'dischem' || product.store === 'clicks';
  const showVitalityNote = Boolean(vitality) && (hasVitality || showPharmacyCardInfo);
  if (!showPharmacyCardInfo && !showVitalityNote) return null;
  const hasStoreCard = Boolean(loyalty.cardKey && ownedCards.includes(loyalty.cardKey));

  return (
    <div className="mt-3 space-y-1.5 rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface-alt)] px-3 py-2.5 text-xs leading-snug text-[var(--gb-text-secondary)]">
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
        <p className="text-[var(--gb-brand)]">
          <span className="font-bold">
            Discovery Vitality {vitality.program}
            {hasVitality ? ' (active)' : ''}:
          </span>{' '}
          {vitality.headline}. Check for the Vitality &ldquo;V&rdquo; tag in store and swipe your
          linked {vitality.linkedCardName} card.
        </p>
      )}
    </div>
  );
}
