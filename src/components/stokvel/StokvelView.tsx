import {
  Calculator,
  ClipboardList,
  Package,
  Plus,
  Settings,
  Share2,
  ShieldCheck,
  Users,
} from 'lucide-react';
import {useMemo, useState} from 'react';
import {readFuelPreferences} from '../../lib/deliveryRules';
import {
  computeStokvelPotProjection,
  evaluateHamperAffordability,
  priceStokvelHamper,
  type AffordabilitySwapSuggestion,
} from '../../lib/stokvel';
import type {
  IndexedProduct,
  LoyaltyCardKey,
  Stokvel,
} from '../../types/grocery';
import {AffordabilityCheck} from './AffordabilityCheck';
import {ContributionLedger} from './ContributionLedger';
import {HamperBuilder} from './HamperBuilder';
import {HamperCost} from './HamperCost';
import {ShareSummary} from './ShareSummary';
import {StokvelSetup} from './StokvelSetup';

type StokvelTab = 'ledger' | 'hamper' | 'cost' | 'share' | 'setup';

export interface StokvelViewProps {
  stokvels: Stokvel[];
  catalogue: IndexedProduct[];
  ownedCards: LoyaltyCardKey[];
  onSaveStokvel: (stokvel: Stokvel) => void;
  onDeleteStokvel: (id: string) => void;
  onOpenBarcodeScanner?: () => void;
  onNotify: (msg: string) => void;
}

export function StokvelView({
  stokvels,
  catalogue,
  ownedCards,
  onSaveStokvel,
  onDeleteStokvel,
  onOpenBarcodeScanner,
  onNotify,
}: StokvelViewProps) {
  const [selectedId, setSelectedId] = useState<string | null>(
    stokvels[0]?.id ?? null
  );
  const [creatingNew, setCreatingNew] = useState(stokvels.length === 0);
  const [tab, setTab] = useState<StokvelTab>(stokvels.length === 0 ? 'setup' : 'ledger');

  const activeStokvel = useMemo(() => {
    if (creatingNew) return null;
    return stokvels.find((s) => s.id === selectedId) ?? stokvels[0] ?? null;
  }, [creatingNew, selectedId, stokvels]);

  const fuel = useMemo(() => readFuelPreferences(), []);

  const pot = useMemo(
    () => (activeStokvel ? computeStokvelPotProjection(activeStokvel) : null),
    [activeStokvel]
  );

  const cost = useMemo(
    () =>
      activeStokvel
        ? priceStokvelHamper({
            stokvel: activeStokvel,
            catalogue,
            ownedCards,
            fuel,
          })
        : null,
    [activeStokvel, catalogue, ownedCards, fuel]
  );

  const affordability = useMemo(
    () =>
      activeStokvel && cost && pot
        ? evaluateHamperAffordability({
            stokvel: activeStokvel,
            costAnalysis: cost,
            pot,
            catalogue,
            ownedCards,
          })
        : null,
    [activeStokvel, cost, pot, catalogue, ownedCards]
  );

  const handleSave = (next: Stokvel) => {
    onSaveStokvel(next);
    setSelectedId(next.id);
    setCreatingNew(false);
    if (tab === 'setup' && !activeStokvel) {
      setTab('ledger');
    }
  };

  const handleDelete = (id: string) => {
    onDeleteStokvel(id);
    const remaining = stokvels.filter((s) => s.id !== id);
    if (remaining.length > 0) {
      setSelectedId(remaining[0].id);
      setCreatingNew(false);
      setTab('ledger');
    } else {
      setSelectedId(null);
      setCreatingNew(true);
      setTab('setup');
    }
    onNotify('Stokvel and all its data deleted');
  };

  const handleApplySwap = (swap: AffordabilitySwapSuggestion) => {
    if (!activeStokvel) return;
    const nextLines = (activeStokvel.hamperLines || []).map((line) =>
      line.id === swap.lineId
        ? {...line, productId: swap.toProductId, query: swap.toProductName}
        : line
    );
    onSaveStokvel({
      ...activeStokvel,
      hamperLines: nextLines,
    });
    onNotify(`Swapped to ${swap.toProductName}`);
  };

  const tabs: Array<{key: StokvelTab; label: string; icon: typeof Users}> = [
    {key: 'ledger', label: 'Ledger', icon: ClipboardList},
    {key: 'hamper', label: 'Hamper', icon: Package},
    {key: 'cost', label: 'Cost & Pot', icon: Calculator},
    {key: 'share', label: 'Share', icon: Share2},
    {key: 'setup', label: 'Setup', icon: Settings},
  ];

  return (
    <div data-testid="stokvel-view" className="mx-auto w-full max-w-4xl space-y-4 pb-6">
      <header className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-[var(--gb-brand)] text-[var(--gb-on-brand)] shrink-0">
              <Users className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h1 className="font-display text-2xl font-bold text-[var(--gb-text)] leading-tight">
                Stokvel Mode
              </h1>
              <p className="text-xs text-[var(--gb-text-muted)]">
                Group hamper planner &amp; contribution record book
              </p>
            </div>
          </div>

          <button
            type="button"
            data-testid="stokvel-new-btn"
            onClick={() => {
              setCreatingNew(true);
              setTab('setup');
            }}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[var(--gb-surface)] border border-[var(--gb-border)] px-3.5 text-xs font-bold text-[var(--gb-text)] hover:border-[var(--gb-brand)] cursor-pointer"
          >
            <Plus className="h-4 w-4 text-[var(--gb-brand)]" aria-hidden="true" />
            <span>New stokvel</span>
          </button>
        </div>

        <div className="flex items-center gap-2 rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface-alt)] px-3.5 py-2 text-xs text-[var(--gb-text-secondary)]">
          <ShieldCheck className="h-4 w-4 shrink-0 text-[var(--gb-brand)]" aria-hidden="true" />
          <span>
            Planning &amp; record-keeping only — Grocery Buddy ZA never handles money, bank accounts, or payments.
          </span>
        </div>

        {stokvels.length > 0 && (
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {stokvels.map((sv) => {
              const active = !creatingNew && activeStokvel?.id === sv.id;
              return (
                <button
                  key={sv.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(sv.id);
                    setCreatingNew(false);
                    if (tab === 'setup') setTab('ledger');
                  }}
                  className={`min-h-[44px] shrink-0 rounded-xl border px-3.5 text-xs font-bold whitespace-nowrap cursor-pointer ${
                    active
                      ? 'border-[var(--gb-brand)] bg-[var(--gb-brand)] text-[var(--gb-on-brand)]'
                      : 'border-[var(--gb-border)] bg-[var(--gb-surface)] text-[var(--gb-text)]'
                  }`}
                >
                  {sv.name}
                </button>
              );
            })}
          </div>
        )}
      </header>

      {activeStokvel && (
        <nav
          aria-label="Stokvel sections"
          className="flex items-center gap-1.5 overflow-x-auto pb-1"
        >
          {tabs.map((item) => {
            const Icon = item.icon;
            const active = tab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                data-testid={`stokvel-tab-${item.key}`}
                onClick={() => setTab(item.key)}
                className={`inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl border px-3.5 text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                  active
                    ? 'border-[var(--gb-brand)] bg-[var(--gb-brand-soft)] text-[var(--gb-brand-on-soft)]'
                    : 'border-[var(--gb-border)] bg-[var(--gb-surface)] text-[var(--gb-text-muted)] hover:text-[var(--gb-text)]'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      )}

      {(creatingNew || !activeStokvel || tab === 'setup') && (
        <StokvelSetup
          stokvel={creatingNew ? null : activeStokvel}
          onSave={handleSave}
          onDelete={activeStokvel && !creatingNew ? handleDelete : undefined}
          onNotify={onNotify}
        />
      )}

      {!creatingNew && activeStokvel && pot && tab === 'ledger' && (
        <ContributionLedger
          stokvel={activeStokvel}
          pot={pot}
          onChangeLedger={(nextLedger) =>
            onSaveStokvel({
              ...activeStokvel,
              ledger: nextLedger,
            })
          }
          onNotify={onNotify}
        />
      )}

      {!creatingNew && activeStokvel && tab === 'hamper' && (
        <HamperBuilder
          stokvel={activeStokvel}
          catalogue={catalogue}
          onChangeHamper={(patch) =>
            onSaveStokvel({
              ...activeStokvel,
              ...patch,
            })
          }
          onOpenBarcodeScanner={onOpenBarcodeScanner}
          onNotify={onNotify}
        />
      )}

      {!creatingNew && activeStokvel && cost && affordability && tab === 'cost' && (
        <div className="space-y-4">
          <AffordabilityCheck
            affordability={affordability}
            onApplySwap={handleApplySwap}
          />
          <HamperCost stokvel={activeStokvel} cost={cost} />
        </div>
      )}

      {!creatingNew && activeStokvel && cost && pot && tab === 'share' && (
        <ShareSummary
          stokvel={activeStokvel}
          cost={cost}
          pot={pot}
          onNotify={onNotify}
        />
      )}
    </div>
  );
}
