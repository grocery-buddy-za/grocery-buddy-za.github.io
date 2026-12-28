import {Check, PackagePlus, Users, Wallet} from 'lucide-react';
import {useEffect, useState} from 'react';
import {SHOPS} from '../data/categories';
import {ALL_STORE_KEYS, DEFAULT_BUDGET_MODE_CONFIG} from '../lib/budgetSolver';
import {t} from '../lib/i18n';
import type {
  BudgetModeConfig,
  BudgetPeriod,
  LanguageCode,
  LoyaltyCardKey,
  ShopKey,
} from '../types/grocery';
import {ShopLogo} from './ShopLogo';
import {BottomSheet} from './ui/BottomSheet';

const LOYALTY_CARD_OPTIONS: Array<{
  key: LoyaltyCardKey;
  label: string;
  hint: string;
}> = [
  {key: 'xtra', label: 'Xtra Savings', hint: 'Checkers & Shoprite'},
  {key: 'smart_shopper', label: 'Smart Shopper', hint: 'Pick n Pay'},
  {key: 'wrewards', label: 'WRewards', hint: 'Woolworths'},
  {key: 'mcard', label: 'Makro mCard', hint: 'Makro'},
  {key: 'better_rewards', label: 'Better Rewards', hint: 'Dis-Chem'},
  {key: 'clubcard', label: 'ClubCard', hint: 'Clicks'},
  {key: 'vitality', label: 'Discovery Vitality', hint: 'Partner stores'},
];

const PERIOD_OPTIONS = [
  {key: 'week', labelKey: 'budget_period_week'},
  {key: 'fortnight', labelKey: 'budget_period_fortnight'},
  {key: 'month', labelKey: 'budget_period_month'},
] as const;

interface BudgetSetupSheetProps {
  open: boolean;
  onClose: () => void;
  language: LanguageCode;
  config: BudgetModeConfig;
  ownedCards: LoyaltyCardKey[];
  onToggleCard: (card: LoyaltyCardKey) => void;
  onSaveConfig: (next: BudgetModeConfig) => void;
}

export function BudgetSetupSheet({
  open,
  onClose,
  language,
  config,
  ownedCards,
  onToggleCard,
  onSaveConfig,
}: BudgetSetupSheetProps) {
  const [amountText, setAmountText] = useState(String(config.amount || DEFAULT_BUDGET_MODE_CONFIG.amount));
  const [period, setPeriod] = useState<BudgetPeriod>(config.period);
  const [householdSizeText, setHouseholdSizeText] = useState(
    String(Math.max(1, config.householdSize || 2))
  );
  const [paydayDayText, setPaydayDayText] = useState(
    String(Math.max(1, Math.min(31, config.paydayDay || 25)))
  );
  const [allowedStores, setAllowedStores] = useState<ShopKey[]>(
    config.allowedStores?.length ? config.allowedStores : ALL_STORE_KEYS
  );
  const [hasStorage, setHasStorage] = useState(Boolean(config.hasStorage));

  useEffect(() => {
    if (!open) return;
    setAmountText(String(config.amount || DEFAULT_BUDGET_MODE_CONFIG.amount));
    setPeriod(config.period || 'week');
    setHouseholdSizeText(String(Math.max(1, config.householdSize || 2)));
    setPaydayDayText(String(Math.max(1, Math.min(31, config.paydayDay || 25))));
    setAllowedStores(
      config.allowedStores?.length ? config.allowedStores : ALL_STORE_KEYS
    );
    setHasStorage(Boolean(config.hasStorage));
  }, [open, config]);

  const toggleStore = (store: ShopKey) => {
    setAllowedStores((prev) => {
      if (prev.includes(store)) {
        return prev.length > 1 ? prev.filter((s) => s !== store) : prev;
      }
      return [...prev, store];
    });
  };

  const handleSave = () => {
    const parsedAmount = Math.max(50, Math.round(Number(amountText) || 0) || 1000);
    const rawHousehold = Number(householdSizeText);
    const rawPayday = Number(paydayDayText);
    const householdSize =
      householdSizeText.trim() !== '' && Number.isFinite(rawHousehold) && rawHousehold >= 1
        ? Math.min(20, Math.round(rawHousehold))
        : Math.max(1, Math.min(20, config.householdSize || 2));
    const paydayDay =
      paydayDayText.trim() !== '' && Number.isFinite(rawPayday) && rawPayday >= 1
        ? Math.min(31, Math.round(rawPayday))
        : Math.max(1, Math.min(31, config.paydayDay || 25));
    onSaveConfig({
      enabled: true,
      amount: parsedAmount,
      period,
      householdSize,
      paydayDay,
      allowedStores: allowedStores.length ? allowedStores : ALL_STORE_KEYS,
      hasStorage,
    });
    onClose();
  };

  const handleDisable = () => {
    onSaveConfig({
      ...config,
      enabled: false,
    });
    onClose();
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      titleId="budget-setup-title"
      title={t(language, 'budget_mode_title')}
      subtitle={t(language, 'budget_mode_subtitle')}
      maxWidthClass="sm:max-w-lg"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5">
          {config.enabled ? (
            <button
              type="button"
              onClick={handleDisable}
              data-testid="budget-setup-disable"
              className="min-h-[44px] rounded-xl px-3.5 text-xs font-semibold text-[var(--gb-danger)] hover:bg-[var(--gb-danger-bg)]"
            >
              {t(language, 'budget_mode_disable')}
            </button>
          ) : (
            <span />
          )}
          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface)] px-4 text-xs font-semibold text-[var(--gb-text)]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSave}
              data-testid="budget-setup-save"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[var(--gb-brand)] px-5 text-xs font-semibold text-white hover:bg-[var(--gb-brand-hover)]"
            >
              <Wallet className="h-4 w-4" aria-hidden="true" />
              <span>{t(language, 'budget_mode_save')}</span>
            </button>
          </div>
        </div>
      }
    >
      <div className="px-5 py-4 space-y-5">
        {/* Budget Amount + Period */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div className="space-y-1.5">
            <label
              htmlFor="budget-setup-amount"
              className="block text-xs font-bold text-[var(--gb-text)]"
            >
              {t(language, 'budget_mode_amount_label')}
            </label>
            <div className="flex items-center gap-1.5 rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface-alt)] px-3 focus-within:border-[var(--gb-brand)] focus-within:ring-2 focus-within:ring-[var(--gb-brand)]/25">
              <span className="gb-price text-lg font-bold text-[var(--gb-brand)]">R</span>
              <input
                id="budget-setup-amount"
                data-testid="budget-setup-amount"
                type="number"
                inputMode="numeric"
                min={50}
                step={50}
                value={amountText}
                onChange={(e) => setAmountText(e.target.value)}
                className="min-h-[44px] w-full bg-transparent gb-price text-lg font-bold text-[var(--gb-text)] focus:outline-none tabular-nums"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="block text-xs font-bold text-[var(--gb-text)]">
              {t(language, 'budget_mode_period_label')}
            </span>
            <div className="grid grid-cols-3 gap-1.5">
              {PERIOD_OPTIONS.map((opt) => {
                const active = period === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    aria-pressed={active}
                    data-testid={`budget-period-${opt.key}`}
                    onClick={() => setPeriod(opt.key)}
                    className={`min-h-[44px] rounded-xl px-2 text-xs font-semibold transition-colors ${
                      active
                        ? 'bg-[var(--gb-brand)] text-white'
                        : 'border border-[var(--gb-border)] bg-[var(--gb-surface-alt)] text-[var(--gb-text)]'
                    }`}
                  >
                    {t(language, opt.labelKey)}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Household Size + Payday */}
        <div className="grid grid-cols-2 gap-3.5">
          <div className="space-y-1.5">
            <label
              htmlFor="budget-setup-household"
              className="flex items-center gap-1 text-xs font-bold text-[var(--gb-text)]"
            >
              <Users className="h-3.5 w-3.5 text-[var(--gb-brand-on-soft)]" aria-hidden="true" />
              <span>{t(language, 'budget_mode_household')}</span>
            </label>
            <input
              id="budget-setup-household"
              data-testid="budget-setup-household"
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              placeholder="2"
              value={householdSizeText}
              onChange={(e) => setHouseholdSizeText(e.target.value.replace(/\D/g, '').slice(0, 2))}
              className="min-h-[44px] w-full rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface-alt)] px-3 text-base font-bold text-[var(--gb-text)] tabular-nums focus:border-[var(--gb-brand)] focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="budget-setup-payday"
              className="block text-xs font-bold text-[var(--gb-text)]"
            >
              {t(language, 'budget_mode_payday')}
            </label>
            <input
              id="budget-setup-payday"
              data-testid="budget-setup-payday"
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              placeholder="25"
              value={paydayDayText}
              onChange={(e) => setPaydayDayText(e.target.value.replace(/\D/g, '').slice(0, 2))}
              className="min-h-[44px] w-full rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface-alt)] px-3 text-base font-bold text-[var(--gb-text)] tabular-nums focus:border-[var(--gb-brand)] focus:outline-none"
            />
          </div>
        </div>

        {/* Storage toggle (gates bulk pack swaps) */}
        <button
          type="button"
          role="switch"
          aria-checked={hasStorage}
          data-testid="budget-setup-storage-toggle"
          onClick={() => setHasStorage((v) => !v)}
          className={`flex min-h-[52px] w-full items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-left transition-colors ${
            hasStorage
              ? 'border-[var(--gb-brand)]/50 bg-[var(--gb-brand-soft)]/50'
              : 'border-[var(--gb-border)] bg-[var(--gb-surface-alt)]'
          }`}
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <PackagePlus
              className="mt-0.5 h-4 w-4 shrink-0 text-[var(--gb-brand-on-soft)]"
              aria-hidden="true"
            />
            <div className="min-w-0">
              <p className="text-xs font-bold text-[var(--gb-text)]">
                {t(language, 'budget_mode_storage')}
              </p>
              <p className="text-xs text-[var(--gb-text-muted)]">
                {t(language, 'budget_mode_storage_hint')}
              </p>
            </div>
          </div>
          <span
            className={`inline-flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors ${
              hasStorage ? 'bg-[var(--gb-brand)]' : 'bg-zinc-400/60 dark:bg-zinc-700'
            }`}
          >
            <span
              className={`h-5 w-5 rounded-full bg-white shadow-xs transition-transform ${
                hasStorage ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </span>
        </button>

        {/* Allowed Stores */}
        <div className="space-y-2">
          <p className="text-xs font-bold text-[var(--gb-text)]">
            {t(language, 'budget_mode_stores')}
          </p>
          <div className="grid grid-cols-2 gap-2">
            {SHOPS.map((shop) => {
              const selected = allowedStores.includes(shop.key);
              return (
                <button
                  key={shop.key}
                  type="button"
                  role="checkbox"
                  aria-checked={selected}
                  data-testid={`budget-store-${shop.key}`}
                  onClick={() => toggleStore(shop.key)}
                  className={`flex min-h-[44px] items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-xs font-semibold transition-colors ${
                    selected
                      ? 'border-[var(--gb-brand)]/45 bg-[var(--gb-brand-soft)]/50 text-[var(--gb-text)]'
                      : 'border-[var(--gb-border)] bg-[var(--gb-surface-alt)] text-[var(--gb-text-muted)] opacity-75'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <ShopLogo store={shop.key} size="sm" />
                    <span className="truncate">{shop.label}</span>
                  </div>
                  <span
                    className={`flex h-4 w-4 shrink-0 items-center justify-center rounded ${
                      selected ? 'bg-[var(--gb-brand)] text-white' : 'bg-[var(--gb-border)]'
                    }`}
                  >
                    {selected && <Check className="h-3 w-3" aria-hidden="true" />}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Loyalty Cards Owned */}
        <div className="space-y-2">
          <p className="text-xs font-bold text-[var(--gb-text)]">
            {t(language, 'budget_mode_cards')}
          </p>
          <div className="grid grid-cols-2 gap-2">
            {LOYALTY_CARD_OPTIONS.map((card) => {
              const owned = ownedCards.includes(card.key);
              return (
                <button
                  key={card.key}
                  type="button"
                  role="checkbox"
                  aria-checked={owned}
                  onClick={() => onToggleCard(card.key)}
                  className={`flex min-h-[44px] items-center gap-2 rounded-xl border px-3 py-2 text-left text-xs font-semibold transition-colors ${
                    owned
                      ? 'border-[var(--gb-brand)]/45 bg-[var(--gb-brand-soft)]/50 text-[var(--gb-brand-on-soft)]'
                      : 'border-[var(--gb-border)] bg-[var(--gb-surface-alt)] text-[var(--gb-text-muted)]'
                  }`}
                >
                  <span
                    className={`flex h-4 w-4 shrink-0 items-center justify-center rounded ${
                      owned ? 'bg-[var(--gb-brand)] text-white' : 'bg-[var(--gb-border)]'
                    }`}
                  >
                    {owned && <Check className="h-3 w-3" aria-hidden="true" />}
                  </span>
                  <span className="min-w-0 leading-tight">
                    <span className="block truncate">{card.label}</span>
                    <span className="block truncate text-xs opacity-75">{card.hint}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </BottomSheet>
  );
}
