import {Check, ExternalLink, PackagePlus, Plus, X} from 'lucide-react';
import {motion} from 'motion/react';
import {useEffect, useMemo} from 'react';
import {formatZar, getShopFreshness, getShopInfo} from '../lib/format';
import {getRelatedProducts} from '../lib/matcher';
import type {IndexedProduct} from '../types/grocery';
import {ItemTile} from './ItemTile';
import {ShopLogo} from './ShopLogo';

interface ProductSheetProps {
  product: IndexedProduct | null;
  catalogue: IndexedProduct[];
  catalogueUpdatedLabel: string;
  orderQty: number;
  inPantry: boolean;
  onClose: () => void;
  onToggleOrder: (id: string) => void;
  onAddToPantry: (product: IndexedProduct) => void;
  onSelectProduct: (id: string) => void;
}

export function ProductSheet({
  product,
  catalogue,
  catalogueUpdatedLabel,
  orderQty,
  inPantry,
  onClose,
  onToggleOrder,
  onAddToPantry,
  onSelectProduct,
}: ProductSheetProps) {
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

  if (!product) return null;

  const shopInfo = getShopInfo(product.store);
  const fresh = getShopFreshness({
    validFrom: '',
    validUntil: catalogueUpdatedLabel,
    itemCount: 0,
  });
  const inOrder = orderQty > 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="product-sheet-title"
    >
      <motion.div
        initial={{opacity: 0, y: 20}}
        animate={{opacity: 1, y: 0}}
        exit={{opacity: 0, y: 20}}
        transition={{duration: 0.18, ease: [0.16, 1, 0.3, 1]}}
        onClick={(e) => e.stopPropagation()}
        className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-t-2xl sm:rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 sm:p-6 shadow-xl"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
            <ShopLogo store={product.store} size="sm" />
            <span aria-hidden="true">·</span>
            <span>{fresh.label}</span>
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
          <ItemTile name={product.name} category={product.category} size="xl" />
          <div className="min-w-0 flex-1">
            <h2
              id="product-sheet-title"
              className="text-lg font-bold leading-snug text-zinc-900 dark:text-zinc-100"
            >
              {product.name}
            </h2>
            <div className="mt-1.5 flex flex-wrap items-baseline gap-2.5 tabular-nums">
              <span className="font-mono text-2xl font-bold text-zinc-900 dark:text-zinc-100">
                {formatZar(product.price)}
              </span>
              {product.unitDisplay && (
                <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                  {product.unitDisplay}
                </span>
              )}
            </div>
          </div>
        </div>

        {product.combo.isCombo && (
          <div className="mt-4 rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/30 p-3 text-xs">
            <p className="font-semibold text-emerald-800 dark:text-emerald-300">
              {product.combo.badgeText}
            </p>
            <p className="mt-0.5 text-emerald-700 dark:text-emerald-400">
              {product.combo.detailText}
            </p>
          </div>
        )}

        <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-3">
          <button
            type="button"
            onClick={() => onToggleOrder(product.id)}
            className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
              inOrder
                ? 'bg-emerald-600 text-white hover:bg-emerald-700'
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
            className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
              inPantry
                ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                : 'border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-800 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800'
            }`}
          >
            <PackagePlus className="h-4 w-4" aria-hidden="true" />
            <span>{inPantry ? 'In Pantry' : 'Have in Pantry'}</span>
          </button>

          <a
            href={product.url}
            target="_blank"
            rel="noopener noreferrer"
            className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 text-xs font-semibold text-zinc-800 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 whitespace-nowrap"
          >
            <span>{shopInfo.label}</span>
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        </div>

        {related.length > 0 && (
          <div className="mt-6 border-t border-zinc-100 dark:border-zinc-800 pt-4">
            <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
              Similar specials across stores
            </h3>
            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {related.map((rel) => (
                <button
                  key={rel.id}
                  type="button"
                  onClick={() => onSelectProduct(rel.id)}
                  className="flex items-center justify-between gap-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 p-2.5 text-left hover:bg-zinc-50 dark:hover:bg-zinc-800/60 min-h-[56px]"
                >
                  <ItemTile
                    name={rel.name}
                    category={rel.category}
                    size="xs"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                      {rel.name}
                    </p>
                    <div className="mt-1 flex items-center gap-2">
                      <ShopLogo store={rel.store} size="sm" />
                    </div>
                  </div>
                  <span className="font-mono text-xs font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums shrink-0">
                    {formatZar(rel.price)}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </motion.div>
    </div>
  );
}
