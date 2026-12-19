import {Minus, Package, Plus, ScanBarcode, Search, Trash2} from 'lucide-react';
import {useMemo, useState} from 'react';
import {
  getEffectiveHamperCount,
  HAMPER_TEMPLATES,
} from '../../lib/stokvel';
import type {
  IndexedProduct,
  Stokvel,
  StokvelHamperLine,
  StokvelHamperTemplateKey,
} from '../../types/grocery';

export interface HamperBuilderProps {
  stokvel: Stokvel;
  catalogue: IndexedProduct[];
  onChangeHamper: (patch: {
    hamperTemplate?: StokvelHamperTemplateKey;
    hamperLines: StokvelHamperLine[];
    sharedBulkBuy?: boolean;
  }) => void;
  onOpenBarcodeScanner?: () => void;
  onNotify: (msg: string) => void;
}

function makeLineId(): string {
  return `hl-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function HamperBuilder({
  stokvel,
  catalogue,
  onChangeHamper,
  onOpenBarcodeScanner,
  onNotify,
}: HamperBuilderProps) {
  const [searchText, setSearchText] = useState('');
  const lines = stokvel.hamperLines || [];
  const hamperCount = getEffectiveHamperCount(stokvel);

  const suggestions = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    if (q.length < 2) return [];
    const seen = new Set<string>();
    const out: IndexedProduct[] = [];
    for (const prod of catalogue) {
      if (prod.lowerName.includes(q)) {
        const key = prod.normalizedKey || prod.lowerName;
        if (!seen.has(key)) {
          seen.add(key);
          out.push(prod);
          if (out.length >= 6) break;
        }
      }
    }
    return out;
  }, [catalogue, searchText]);

  const handleApplyTemplate = (key: Exclude<StokvelHamperTemplateKey, 'custom'>) => {
    const tpl = HAMPER_TEMPLATES.find((t) => t.key === key);
    if (!tpl) return;
    const nextLines: StokvelHamperLine[] = tpl.lines.map((l) => ({
      id: makeLineId(),
      query: l.query,
      qtyPerHamper: l.qtyPerHamper,
    }));
    onChangeHamper({
      hamperTemplate: key,
      hamperLines: nextLines,
    });
    onNotify(`Loaded ${tpl.label} template (${nextLines.length} items)`);
  };

  const handleAddQuery = (query: string, productId?: string) => {
    const clean = query.trim();
    if (!clean) return;
    const existing = lines.find(
      (l) => l.query.toLowerCase() === clean.toLowerCase() && l.productId === productId
    );
    if (existing) {
      onChangeHamper({
        hamperTemplate: stokvel.hamperTemplate ?? 'custom',
        hamperLines: lines.map((l) =>
          l.id === existing.id ? {...l, qtyPerHamper: l.qtyPerHamper + 1} : l
        ),
      });
    } else {
      onChangeHamper({
        hamperTemplate: stokvel.hamperTemplate ?? 'custom',
        hamperLines: [
          ...lines,
          {id: makeLineId(), query: clean, qtyPerHamper: 1, productId},
        ],
      });
    }
    setSearchText('');
  };

  const handleQtyDelta = (id: string, delta: number) => {
    const target = lines.find((l) => l.id === id);
    if (!target) return;
    const nextQty = target.qtyPerHamper + delta;
    if (nextQty <= 0) {
      onChangeHamper({
        hamperTemplate: stokvel.hamperTemplate ?? 'custom',
        hamperLines: lines.filter((l) => l.id !== id),
      });
      return;
    }
    onChangeHamper({
      hamperTemplate: stokvel.hamperTemplate ?? 'custom',
      hamperLines: lines.map((l) => (l.id === id ? {...l, qtyPerHamper: nextQty} : l)),
    });
  };

  const handleRemove = (id: string) => {
    onChangeHamper({
      hamperTemplate: stokvel.hamperTemplate ?? 'custom',
      hamperLines: lines.filter((l) => l.id !== id),
    });
  };

  return (
    <div className="space-y-4">
      {/* Shared bulk buy toggle */}
      <div className="rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)] p-4 shadow-[var(--gb-shadow-card)] flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5 min-w-0">
          <h3 className="text-sm font-bold text-[var(--gb-text)]">Hamper count</h3>
          <p className="text-xs text-[var(--gb-text-muted)]">
            {stokvel.sharedBulkBuy
              ? `1 shared bulk buy split across ${stokvel.members.length} members`
              : `${hamperCount} hamper${hamperCount === 1 ? '' : 's'} (1 per member)`}
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={Boolean(stokvel.sharedBulkBuy)}
          data-testid="stokvel-shared-bulk-toggle"
          onClick={() =>
            onChangeHamper({
              hamperLines: lines,
              sharedBulkBuy: !stokvel.sharedBulkBuy,
            })
          }
          className={`min-h-[44px] rounded-xl border px-3.5 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
            stokvel.sharedBulkBuy
              ? 'border-[var(--gb-brand)] bg-[var(--gb-brand)] text-[var(--gb-on-brand)]'
              : 'border-[var(--gb-border)] bg-[var(--gb-surface-alt)] text-[var(--gb-text)]'
          }`}
        >
          {stokvel.sharedBulkBuy ? 'One shared bulk buy ✓' : 'Switch to one shared bulk buy'}
        </button>
      </div>

      {/* Templates */}
      <div className="rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)] p-4 space-y-3 shadow-[var(--gb-shadow-card)]">
        <div className="flex items-center gap-2">
          <Package className="h-4 w-4 text-[var(--gb-brand)]" aria-hidden="true" />
          <h3 className="text-sm font-bold text-[var(--gb-text)]">Start from a hamper template</h3>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {HAMPER_TEMPLATES.map((tpl) => {
            const active = stokvel.hamperTemplate === tpl.key && lines.length > 0;
            return (
              <button
                key={tpl.key}
                type="button"
                data-testid={`stokvel-template-${tpl.key}`}
                onClick={() => handleApplyTemplate(tpl.key)}
                className={`min-h-[56px] rounded-xl border p-3 text-left transition-colors cursor-pointer ${
                  active
                    ? 'border-[var(--gb-brand)] bg-[var(--gb-brand-soft)]/50'
                    : 'border-[var(--gb-border)] bg-[var(--gb-surface-alt)] hover:border-[var(--gb-brand)]/50'
                }`}
              >
                <span className="block text-sm font-bold text-[var(--gb-text)]">{tpl.label}</span>
                <span className="block text-xs text-[var(--gb-text-muted)] mt-0.5">
                  {tpl.description}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Add item search */}
      <div className="rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)] p-4 space-y-3 shadow-[var(--gb-shadow-card)]">
        <h3 className="text-sm font-bold text-[var(--gb-text)]">Add items to each hamper</h3>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleAddQuery(searchText);
          }}
          className="flex items-center gap-2"
        >
          <div className="relative flex-1 min-w-0">
            <Search
              className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--gb-text-muted)] pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              data-testid="stokvel-hamper-search"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="e.g. rice 5kg, cooking oil 2l, maize meal"
              className="w-full min-h-[44px] rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface-alt)] pl-9 pr-3 text-sm text-[var(--gb-text)] focus:outline-none focus:ring-2 focus:ring-[var(--gb-brand)]"
            />
          </div>
          {onOpenBarcodeScanner && (
            <button
              type="button"
              onClick={onOpenBarcodeScanner}
              aria-label="Scan barcode"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface-alt)] text-[var(--gb-text)] hover:border-[var(--gb-brand)] cursor-pointer"
            >
              <ScanBarcode className="h-5 w-5" aria-hidden="true" />
            </button>
          )}
          <button
            type="submit"
            className="inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-xl bg-[var(--gb-brand)] px-4 text-sm font-bold text-[var(--gb-on-brand)] hover:bg-[var(--gb-brand-hover)] cursor-pointer"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Add</span>
          </button>
        </form>

        {suggestions.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {suggestions.map((prod) => (
              <button
                key={prod.id}
                type="button"
                onClick={() => handleAddQuery(prod.name, prod.id)}
                className="min-h-[44px] rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface-alt)] px-3 text-xs font-semibold text-[var(--gb-text)] hover:border-[var(--gb-brand)] cursor-pointer text-left"
              >
                + {prod.name}
              </button>
            ))}
          </div>
        )}

        {/* Current lines */}
        {lines.length === 0 ? (
          <p className="text-xs text-[var(--gb-text-muted)] py-3 text-center">
            No items yet. Pick a template above or add your own staples.
          </p>
        ) : (
          <ul className="divide-y divide-[var(--gb-border)]">
            {lines.map((line) => (
              <li
                key={line.id}
                className="flex items-center justify-between gap-2 py-2.5"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-[var(--gb-text)] truncate">
                    {line.query}
                  </p>
                  <p className="text-xs text-[var(--gb-text-muted)] tabular-nums">
                    {line.qtyPerHamper} per hamper · {line.qtyPerHamper * hamperCount} total
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    aria-label={`Decrease ${line.query}`}
                    onClick={() => handleQtyDelta(line.id, -1)}
                    className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface-alt)] text-[var(--gb-text)] cursor-pointer"
                  >
                    <Minus className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <span className="w-7 text-center text-sm font-bold tabular-nums text-[var(--gb-text)]">
                    {line.qtyPerHamper}
                  </span>
                  <button
                    type="button"
                    aria-label={`Increase ${line.query}`}
                    onClick={() => handleQtyDelta(line.id, 1)}
                    className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface-alt)] text-[var(--gb-text)] cursor-pointer"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Remove ${line.query}`}
                    onClick={() => handleRemove(line.id)}
                    className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--gb-border)] text-[var(--gb-text-muted)] hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
