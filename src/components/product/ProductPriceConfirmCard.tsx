import {CheckCircle2, MessageSquareWarning, Store} from 'lucide-react';
import {useEffect, useMemo, useState} from 'react';
import {
  auth,
  loadProductPriceConfirmations,
  submitPriceConfirmation,
} from '../../lib/firebase';
import {formatZar} from '../../lib/format';
import {
  buildConfirmationProductKey,
  summarizePriceConfirmations,
  type PriceConfirmationRecord,
} from '../../lib/priceConfirmations';
import type {IndexedProduct} from '../../types/grocery';

interface ProductPriceConfirmCardProps {
  product: IndexedProduct;
  listedPrice: number;
}

export function ProductPriceConfirmCard({
  product,
  listedPrice,
}: ProductPriceConfirmCardProps) {
  const productKey = useMemo(
    () => buildConfirmationProductKey(product.store, product.id, product.name),
    [product.store, product.id, product.name]
  );

  const [records, setRecords] = useState<PriceConfirmationRecord[]>([]);
  const [diffOpen, setDiffOpen] = useState(false);
  const [customPrice, setCustomPrice] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{kind: 'ok' | 'err'; text: string} | null>(
    null
  );

  useEffect(() => {
    let cancelled = false;
    setDiffOpen(false);
    setCustomPrice('');
    setFeedback(null);
    void loadProductPriceConfirmations(productKey).then((rows) => {
      if (!cancelled) setRecords(rows);
    });
    return () => {
      cancelled = true;
    };
  }, [productKey]);

  const summary = useMemo(
    () => summarizePriceConfirmations(records, listedPrice),
    [records, listedPrice]
  );

  const submit = async (sameAsListed: boolean) => {
    const uid = auth.currentUser?.uid;
    if (!uid) {
      setFeedback({
        kind: 'err',
        text: 'Sign in first to confirm prices seen in store.',
      });
      return;
    }

    let priceToSend = listedPrice;
    if (!sameAsListed) {
      const cleaned = customPrice.trim().replace(',', '.');
      if (cleaned) {
        const parsed = Number(cleaned);
        if (!Number.isFinite(parsed) || parsed <= 0 || parsed > 100_000) {
          setFeedback({kind: 'err', text: 'Enter a valid price in Rand.'});
          return;
        }
        priceToSend = parsed;
      } else {
        // Optional price field left blank: record the listed price flagged as different.
        priceToSend = listedPrice;
      }
    }

    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await submitPriceConfirmation({
        uid,
        store: product.store,
        productKey,
        price: priceToSend,
        sameAsListed,
      });
      setRecords((prev) => [
        {
          id: res.id,
          store: product.store,
          productKey,
          price: Math.round(priceToSend * 100) / 100,
          sameAsListed,
          timestampMs: Date.now(),
        },
        ...prev,
      ]);
      setDiffOpen(false);
      setCustomPrice('');
      setFeedback({
        kind: 'ok',
        text: sameAsListed
          ? 'Thanks! Confirmed anonymously. Catalogue prices are never changed automatically.'
          : 'Thanks! Noted anonymously. Catalogue prices are never changed automatically.',
      });
    } catch (err) {
      setFeedback({
        kind: 'err',
        text:
          err instanceof Error
            ? err.message
            : 'Could not save your confirmation right now.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section
      aria-label="In-store price confirmation"
      className="rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface-alt)] p-3.5 space-y-2.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Store className="h-4 w-4 shrink-0 text-[var(--gb-brand)]" aria-hidden="true" />
          <h3 className="text-sm font-bold text-[var(--gb-text)]">Seen in store?</h3>
        </div>
        {summary && (
          <span className="inline-flex items-center gap-1 rounded-lg bg-[var(--gb-brand-soft)] px-2.5 py-1 text-xs font-semibold text-[var(--gb-brand-on-soft)]">
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{summary.label}</span>
          </span>
        )}
      </div>

      {summary && !summary.matchesListedPrice && (
        <p className="text-xs text-[var(--gb-text-secondary)]">
          {summary.count} shoppers reported around{' '}
          <span className="font-bold text-[var(--gb-text)] gb-price">
            {formatZar(summary.agreedPrice)}
          </span>
          . Displayed catalogue price stays unchanged.
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={submitting}
          onClick={() => void submit(true)}
          className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[var(--gb-surface)] border border-[var(--gb-border)] px-3 text-xs font-semibold text-[var(--gb-text)] hover:border-[var(--gb-brand)] hover:text-[var(--gb-brand)] transition-colors disabled:opacity-60"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Still this price</span>
        </button>
        <button
          type="button"
          disabled={submitting}
          onClick={() => {
            setDiffOpen((v) => !v);
            setFeedback(null);
          }}
          aria-expanded={diffOpen}
          className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[var(--gb-surface)] border border-[var(--gb-border)] px-3 text-xs font-semibold text-[var(--gb-text)] hover:border-[var(--gb-danger)] hover:text-[var(--gb-danger)] transition-colors disabled:opacity-60"
        >
          <MessageSquareWarning className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Price is different</span>
        </button>
      </div>

      {diffOpen && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submit(false);
          }}
          className="flex items-center gap-2 pt-1"
        >
          <input
            type="number"
            inputMode="decimal"
            min={0.01}
            max={100000}
            step="0.01"
            value={customPrice}
            onChange={(e) => setCustomPrice(e.target.value)}
            placeholder="Shelf price in R (optional)"
            aria-label="Observed shelf price in Rand (optional)"
            className="min-h-[44px] min-w-0 flex-1 rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface)] px-3 text-sm text-[var(--gb-text)] placeholder:text-[var(--gb-text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--gb-brand)] tabular-nums"
          />
          <button
            type="submit"
            disabled={submitting}
            className="min-h-[44px] shrink-0 rounded-xl bg-[var(--gb-brand)] px-4 text-xs font-semibold text-[var(--gb-on-brand)] hover:bg-[var(--gb-brand-hover)] disabled:opacity-60"
          >
            Send
          </button>
        </form>
      )}

      {feedback && (
        <p
          role="status"
          className={`text-xs font-medium ${
            feedback.kind === 'ok'
              ? 'text-[var(--gb-savings)]'
              : 'text-[var(--gb-danger)]'
          }`}
        >
          {feedback.text}
        </p>
      )}
    </section>
  );
}
