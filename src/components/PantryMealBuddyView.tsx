import {
  ChefHat,
  ChevronDown,
  ChevronUp,
  Clock,
  FileDown,
  Plus,
  RefreshCw,
  ScanBarcode,
  Search,
  Send,
  ShoppingBag,
  Sparkles,
  Trash2,
  Utensils,
  X,
} from 'lucide-react';
import {lazy, Suspense, useMemo, useState} from 'react';
import {PANTRY_QUICK_STAPLES} from '../data/categories';
import {useJhbTodayIso} from '../hooks/useJhbTodayIso';
import {selectRelevantFoodSpecials} from '../lib/aiHelpers';
import {postAiJson} from '../lib/api';
import {formatZar, getShopInfo} from '../lib/format';
import {t} from '../lib/i18n';
import {
  filterAndCountPantryItems,
  generateLocalMealPlan,
  refineLocalMealPlan,
} from '../lib/localMealPlanner';
import {getSingleUnitPrice, matchShoppingList} from '../lib/matcher';
import type {
  AppView,
  CatalogueMeta,
  IndexedProduct,
  LanguageCode,
  MealPlanResult,
  PantryItem,
  PantryStorage,
} from '../types/grocery';
import {ItemTile} from './ItemTile';

const BarcodeScannerModal = lazy(() =>
  import('./BarcodeScannerModal').then((m) => ({
    default: m.BarcodeScannerModal,
  }))
);

interface PantryMealBuddyViewProps {
  language: LanguageCode;
  pantryItems: PantryItem[];
  mealPlan: MealPlanResult | null;
  catalogue: IndexedProduct[];
  catalogueMeta?: CatalogueMeta | null;
  onAddPantryItem: (
    name: string,
    quantity: string,
    storage: PantryStorage,
    barcode?: string
  ) => void;
  onRemovePantryItem: (id: string) => void;
  onClearPantry: () => void;
  onResetStarterPantry: () => void;
  onSaveMealPlan: (plan: MealPlanResult) => void;
  onAddMissingToShoppingList: (items: string[]) => void;
  onAddScannedToOrder?: (product: IndexedProduct) => void;
  onNavigate: (view: AppView) => void;
  onNotify: (msg: string) => void;
}

const DIETARY_STYLES = [
  'Family & Budget-friendly',
  'Quick Weeknight (under 25 min)',
  'High Protein',
  'Vegetarian',
  'Braai & Weekend',
  'Load-shedding Friendly (1-pot / no oven)',
];

const REFINE_SHORTCUTS = [
  'Make dinners load-shedding friendly (no oven)',
  'Swap a meal to use up eggs and bread first',
  'Keep lunches easy to pack for work/school',
  'Reduce missing ingredients even further',
];

export function PantryMealBuddyView({
  language,
  pantryItems,
  mealPlan,
  catalogue,
  catalogueMeta,
  onAddPantryItem,
  onRemovePantryItem,
  onClearPantry,
  onResetStarterPantry,
  onSaveMealPlan,
  onAddMissingToShoppingList,
  onAddScannedToOrder,
  onNavigate,
  onNotify,
}: PantryMealBuddyViewProps) {
  const todayIso = useJhbTodayIso();
  const [itemName, setItemName] = useState('');
  const [itemQty, setItemQty] = useState('');
  const [itemStorage, setItemStorage] = useState<PantryStorage>('pantry');
  const [storageFilter, setStorageFilter] = useState<'all' | PantryStorage>(
    'all'
  );
  const [pantrySearch, setPantrySearch] = useState('');
  const [scannerOpen, setScannerOpen] = useState(false);

  const [days, setDays] = useState(3);
  const [servings, setServings] = useState(2);
  const [dietaryFocus, setDietaryFocus] = useState(DIETARY_STYLES[0]);
  const [preferences, setPreferences] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [selectedDayIdx, setSelectedDayIdx] = useState(0);
  const [expandedSteps, setExpandedSteps] = useState<Record<string, boolean>>(
    {}
  );
  const [refineText, setRefineText] = useState('');
  const [isRefining, setIsRefining] = useState(false);

  const {filtered: filteredPantry, counts: pantryCounts} = useMemo(
    () => filterAndCountPantryItems(pantryItems, storageFilter, pantrySearch),
    [pantryItems, storageFilter, pantrySearch]
  );

  const pantryNameSet = useMemo(
    () => new Set(pantryItems.map((p) => p.name.toLowerCase())),
    [pantryItems]
  );

  const [fallbackNotice, setFallbackNotice] = useState<string | null>(null);

  const missingSpecialsMap = useMemo(() => {
    const map = new Map<string, IndexedProduct>();
    if (!mealPlan?.consolidatedShoppingList?.length || !catalogue.length) {
      return map;
    }
    const byId = new Map(catalogue.map((p) => [p.id, p]));
    const query = mealPlan.consolidatedShoppingList
      .map((x) => x.item)
      .join(', ');
    const {needs} = matchShoppingList(query, catalogue);
    for (const need of needs) {
      const options = Object.values(need.picks)
        .map((id) => (id ? byId.get(id) : undefined))
        .filter((p): p is IndexedProduct => Boolean(p))
        .sort((a, b) => a.price - b.price);
      if (options[0]) {
        map.set(need.raw.toLowerCase(), options[0]);
      }
    }
    return map;
  }, [mealPlan, catalogue]);

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = itemName.trim();
    if (!clean) {
      onNotify('Type a pantry item name first.');
      return;
    }
    onAddPantryItem(clean, itemQty.trim() || 'On hand', itemStorage);
    setItemName('');
    setItemQty('');
  };

  const handleGeneratePlan = async () => {
    if (pantryItems.length === 0) {
      onNotify('Add at least one item to your pantry first.');
      return;
    }
    setIsGenerating(true);
    setErrorMessage(null);
    setFallbackNotice(null);

    try {
      const specialsSample = selectRelevantFoodSpecials(
        catalogue,
        pantryItems,
        18,
        catalogueMeta?.shops,
        todayIso
      );

      const data = await postAiJson<MealPlanResult>('/api/meal-plan', {
        pantryItems,
        days,
        servings,
        dietaryFocus,
        preferences,
        specialsSample,
      });
      onSaveMealPlan(data);
      setSelectedDayIdx(0);
      setExpandedSteps({});
      onNotify('AI Meal Plan ready!');
    } catch (err) {
      const reason =
        err instanceof Error && err.message.trim()
          ? err.message.trim()
          : 'Live AI service could not be reached.';
      // Automatic client-side SA Meal Planner fallback for static/offline use
      const localPlan = generateLocalMealPlan({
        pantryItems,
        days,
        servings,
        dietaryFocus,
        preferences,
        catalogue,
      });
      onSaveMealPlan(localPlan);
      setSelectedDayIdx(0);
      setExpandedSteps({});
      setFallbackNotice(
        `Built with the offline pantry planner because live AI was unavailable (${reason}).`
      );
      onNotify('AI unavailable — built an offline pantry plan.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleRefinePlan = async (instructionOverride?: string) => {
    const instruction = (instructionOverride ?? refineText).trim();
    if (!mealPlan || !instruction) return;
    setIsRefining(true);
    setErrorMessage(null);
    setFallbackNotice(null);

    try {
      const data = await postAiJson<MealPlanResult>('/api/meal-plan/refine', {
        currentPlan: mealPlan,
        pantryItems,
        instruction,
      });
      onSaveMealPlan(data);
      setRefineText('');
      onNotify('Meal plan updated!');
    } catch (err) {
      const reason =
        err instanceof Error && err.message.trim()
          ? err.message.trim()
          : 'Live AI service could not be reached.';
      const refined = refineLocalMealPlan({
        currentPlan: mealPlan,
        pantryItems,
        instruction,
        catalogue,
      });
      onSaveMealPlan(refined);
      setRefineText('');
      setFallbackNotice(
        `Updated with the offline planner because live AI was unavailable (${reason}).`
      );
      onNotify('AI unavailable — updated plan offline.');
    } finally {
      setIsRefining(false);
    }
  };

  const activeDay = mealPlan?.days?.[selectedDayIdx] || mealPlan?.days?.[0];

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[400px_minmax(0,1fr)] items-start">
      {/* LEFT COLUMN: PANTRY INVENTORY */}
      <section className="rounded-2xl bg-white dark:bg-zinc-900 p-5 shadow-[0_2px_10px_rgba(15,23,42,0.05)] dark:shadow-none">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">
              {t(language, 'pantry_title')} ({pantryItems.length})
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              {t(language, 'pantry_sub')}
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setScannerOpen(true)}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-orange-700 px-3.5 text-xs font-semibold text-white hover:bg-orange-800 whitespace-nowrap"
            >
              <ScanBarcode className="h-4 w-4" aria-hidden="true" />
              <span>{t(language, 'scan_barcode')}</span>
            </button>
          </div>
        </div>

        <div className="mt-1 flex items-center justify-end">
          {pantryItems.length > 0 ? (
            <button
              type="button"
              onClick={onClearPantry}
              className="min-h-[44px] rounded-lg px-2.5 text-xs font-medium text-zinc-600 hover:text-red-600 dark:text-zinc-400 dark:hover:text-red-400 whitespace-nowrap"
            >
              Clear all
            </button>
          ) : (
            <button
              type="button"
              onClick={onResetStarterPantry}
              className="min-h-[44px] rounded-lg px-2.5 text-xs font-semibold text-orange-700 dark:text-orange-300 hover:underline whitespace-nowrap"
            >
              Load starter staples
            </button>
          )}
        </div>

        {/* Add pantry item form */}
        <form onSubmit={handleAddSubmit} className="mt-2 space-y-2.5">
          <div className="flex items-center gap-2.5">
            <ItemTile
              name={itemName || 'Albany White Bread 700g'}
              size="sm"
            />
            <input
              type="text"
              value={itemName}
              onChange={(e) => setItemName(e.target.value)}
              placeholder="e.g. Albany White Bread 700g"
              aria-label="Pantry item name"
              className="min-h-[44px] flex-1 min-w-0 rounded-xl bg-zinc-100/90 dark:bg-zinc-950 px-3 text-sm text-zinc-900 dark:text-zinc-100 focus:ring-2 focus:ring-orange-600/40 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-[1fr_auto_auto] gap-2">
            <input
              type="text"
              value={itemQty}
              onChange={(e) => setItemQty(e.target.value)}
              placeholder="Qty (e.g. 1 loaf)"
              aria-label="Item quantity"
              className="min-h-[44px] min-w-0 rounded-xl bg-zinc-100/90 dark:bg-zinc-950 px-3 text-xs text-zinc-900 dark:text-zinc-100 focus:ring-2 focus:ring-orange-600/40 focus:outline-none"
            />
            <select
              value={itemStorage}
              onChange={(e) => setItemStorage(e.target.value as PantryStorage)}
              aria-label="Storage location"
              className="min-h-[44px] rounded-xl bg-zinc-100/90 dark:bg-zinc-950 px-2.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 focus:ring-2 focus:ring-orange-600/40 focus:outline-none"
            >
              <option value="pantry">Pantry</option>
              <option value="fridge">Fridge</option>
              <option value="freezer">Freezer</option>
            </select>
            <button
              type="submit"
              className="flex min-h-[44px] items-center justify-center gap-1 rounded-xl bg-zinc-900 dark:bg-zinc-100 px-3.5 text-xs font-semibold text-white dark:text-zinc-900 hover:bg-zinc-800 dark:hover:bg-zinc-200 whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Add</span>
            </button>
          </div>
        </form>

        {/* Quick add staples */}
        <div className="mt-4 pt-3">
          <p className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">
            Quick add SA staples
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {PANTRY_QUICK_STAPLES.filter(
              (s) => !pantryNameSet.has(s.name.toLowerCase())
            )
              .slice(0, 8)
              .map((staple) => (
                <button
                  key={staple.name}
                  type="button"
                  onClick={() =>
                    onAddPantryItem(staple.name, staple.quantity, staple.storage)
                  }
                  className="inline-flex min-h-[44px] items-center gap-1 rounded-lg bg-zinc-100 dark:bg-zinc-800 px-3 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-orange-50 dark:hover:bg-orange-950/30 hover:text-orange-800 dark:hover:text-orange-300 transition-colors"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{staple.name.replace(/\s+\d+(g|kg|ml|l|s)$/i, '')}</span>
                </button>
              ))}
          </div>
        </div>

        {/* Storage filter tabs */}
        <div className="mt-4 flex items-center gap-1 rounded-xl bg-zinc-100 dark:bg-zinc-800 p-1">
          {(
            [
              {key: 'all', label: 'All'},
              {key: 'pantry', label: 'Pantry'},
              {key: 'fridge', label: 'Fridge'},
              {key: 'freezer', label: 'Freezer'},
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setStorageFilter(tab.key)}
              className={`flex-1 min-h-[44px] rounded-lg px-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                storageFilter === tab.key
                  ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-xs'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
              }`}
            >
              {tab.label} ({pantryCounts[tab.key]})
            </button>
          ))}
        </div>

        {/* Pantry search bar */}
        <div className="mt-2.5 relative">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400"
            aria-hidden="true"
          />
          <input
            type="text"
            value={pantrySearch}
            onChange={(e) => setPantrySearch(e.target.value)}
            placeholder="Search pantry items..."
            aria-label="Search pantry items"
            className="min-h-[44px] w-full rounded-xl bg-zinc-100/90 dark:bg-zinc-950 pl-9 pr-11 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-500 dark:placeholder:text-zinc-400 focus:ring-2 focus:ring-orange-600/40 focus:outline-none"
          />
          {pantrySearch && (
            <button
              type="button"
              onClick={() => setPantrySearch('')}
              aria-label="Clear pantry search"
              className="absolute right-0.5 top-1/2 -translate-y-1/2 flex h-11 w-11 items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 hover:text-zinc-700 dark:hover:text-zinc-200"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>

        {/* Pantry items list */}
        <div className="mt-3 space-y-1.5 max-h-[460px] overflow-y-auto pr-1">
          {filteredPantry.length === 0 ? (
            <div className="py-8 text-center">
              {pantrySearch.trim() ? (
                <>
                  <p className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    No pantry items match &ldquo;{pantrySearch.trim()}&rdquo;
                  </p>
                  <button
                    type="button"
                    onClick={() => setPantrySearch('')}
                    className="mt-2 min-h-[44px] rounded-lg px-3 text-xs font-semibold text-orange-700 dark:text-orange-300 hover:underline"
                  >
                    Clear search
                  </button>
                </>
              ) : (
                <>
                  <p className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    No items in this section yet
                  </p>
                  <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                    Add items above, scan a barcode, or tap a quick staple.
                  </p>
                </>
              )}
            </div>
          ) : (
            filteredPantry.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-3 rounded-xl bg-zinc-50/80 dark:bg-zinc-950/40 px-2.5 py-2"
              >
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <ItemTile
                    name={item.name}
                    category={item.category}
                    size="sm"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                      {item.name}
                    </p>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      {item.quantity} ·{' '}
                      {item.storage.charAt(0).toUpperCase() +
                        item.storage.slice(1)}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onRemovePantryItem(item.id)}
                  aria-label={`Remove ${item.name} from pantry`}
                  className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-red-600 dark:hover:text-red-400"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))
          )}
        </div>
      </section>

      {/* RIGHT COLUMN: AI MEAL PLAN BUDDY */}
      <div className="space-y-5">
        <section className="rounded-2xl bg-white dark:bg-zinc-900 p-5 sm:p-6 shadow-[0_2px_10px_rgba(15,23,42,0.05)] dark:shadow-none">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <h1 className="text-2xl font-bold text-zinc-900 dark:text-zinc-100">
                {t(language, 'meal_buddy_title')}
              </h1>
              <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
                {t(language, 'meal_buddy_sub')}
              </p>
            </div>
            <button
              type="button"
              onClick={handleGeneratePlan}
              disabled={isGenerating || pantryItems.length === 0}
              className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-orange-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-orange-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              {isGenerating ? (
                <>
                  <RefreshCw
                    className="h-4 w-4 animate-spin"
                    aria-hidden="true"
                  />
                  <span>{t(language, 'planning_meals')}</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {mealPlan
                      ? t(language, 'regenerate_plan')
                      : t(language, 'create_meal_plan')}
                  </span>
                </>
              )}
            </button>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label
                htmlFor="plan-days"
                className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300"
              >
                Plan length
              </label>
              <select
                id="plan-days"
                value={days}
                onChange={(e) => setDays(Number(e.target.value))}
                className="mt-1 min-h-[44px] w-full rounded-xl bg-zinc-100/90 dark:bg-zinc-950 px-3 text-sm text-zinc-900 dark:text-zinc-100 focus:ring-2 focus:ring-orange-600/40 focus:outline-none"
              >
                <option value={1}>1 Day (Today)</option>
                <option value={3}>3 Days</option>
                <option value={5}>5 Days (Workweek)</option>
                <option value={7}>7 Days (Full Week)</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="plan-servings"
                className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300"
              >
                People eating
              </label>
              <select
                id="plan-servings"
                value={servings}
                onChange={(e) => setServings(Number(e.target.value))}
                className="mt-1 min-h-[44px] w-full rounded-xl bg-zinc-100/90 dark:bg-zinc-950 px-3 text-sm text-zinc-900 dark:text-zinc-100 focus:ring-2 focus:ring-orange-600/40 focus:outline-none"
              >
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <option key={n} value={n}>
                    {n} {n === 1 ? 'person' : 'people'}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="plan-style"
                className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300"
              >
                Meal style
              </label>
              <select
                id="plan-style"
                value={dietaryFocus}
                onChange={(e) => setDietaryFocus(e.target.value)}
                className="mt-1 min-h-[44px] w-full rounded-xl bg-zinc-100/90 dark:bg-zinc-950 px-3 text-sm text-zinc-900 dark:text-zinc-100 focus:ring-2 focus:ring-orange-600/40 focus:outline-none"
              >
                {DIETARY_STYLES.map((style) => (
                  <option key={style} value={style}>
                    {style}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="mt-3">
            <input
              type="text"
              value={preferences}
              onChange={(e) => setPreferences(e.target.value)}
              placeholder="Optional note (e.g. use chicken first, no spicy food for kids, packable lunches)"
              aria-label="Extra meal plan notes"
              className="min-h-[44px] w-full rounded-xl bg-zinc-100/90 dark:bg-zinc-950 px-3.5 text-sm text-zinc-900 dark:text-zinc-100 focus:ring-2 focus:ring-orange-600/40 focus:outline-none"
            />
          </div>

          {errorMessage && (
            <div className="mt-4 rounded-xl bg-red-50 dark:bg-red-950/30 p-3.5 text-sm text-red-700 dark:text-red-300">
              <p className="font-semibold">Could not create meal plan</p>
              <p className="mt-0.5 text-xs">{errorMessage}</p>
            </div>
          )}

          {fallbackNotice && !errorMessage && (
            <div
              role="status"
              className="mt-4 flex items-start justify-between gap-2 rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/90 dark:bg-amber-950/30 p-3 text-xs text-amber-900 dark:text-amber-200"
            >
              <p>{fallbackNotice}</p>
              <button
                type="button"
                onClick={() => setFallbackNotice(null)}
                aria-label="Dismiss offline planner notice"
                className="shrink-0 rounded-md p-0.5 text-amber-700 hover:bg-amber-100 dark:text-amber-300 dark:hover:bg-amber-900/50"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          )}
        </section>

        {isGenerating && (
          <section className="rounded-2xl bg-white dark:bg-zinc-900 p-6 space-y-4 shadow-[0_2px_10px_rgba(15,23,42,0.05)] dark:shadow-none">
            <div className="h-6 w-2/5 rounded-lg bg-zinc-100 dark:bg-zinc-800" />
            <div className="h-4 w-4/5 rounded-lg bg-zinc-100 dark:bg-zinc-800" />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 pt-2">
              {[0, 1, 2].map((i) => (
                <div
                  key={i}
                  className="h-40 rounded-xl bg-zinc-50 dark:bg-zinc-950"
                />
              ))}
            </div>
          </section>
        )}

        {!isGenerating && !mealPlan && (
          <section className="rounded-2xl bg-white dark:bg-zinc-900 p-8 text-center shadow-[0_2px_10px_rgba(15,23,42,0.05)] dark:shadow-none">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-orange-50 dark:bg-orange-950/40 text-orange-700 dark:text-orange-300">
              <ChefHat className="h-7 w-7" aria-hidden="true" />
            </div>
            <h2 className="mt-4 text-lg font-bold text-zinc-900 dark:text-zinc-100">
              Ready to cook from your pantry
            </h2>
            <p className="mx-auto mt-1.5 max-w-md text-sm text-zinc-600 dark:text-zinc-400">
              You have {pantryItems.length}{' '}
              {pantryItems.length === 1 ? 'item' : 'items'} in your pantry. Hit
              &ldquo;{t(language, 'create_meal_plan')}&rdquo; above to build
              breakfast, lunch, and dinner around them.
            </p>
            <button
              type="button"
              onClick={handleGeneratePlan}
              disabled={pantryItems.length === 0}
              className="mt-5 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-zinc-900 dark:bg-zinc-100 px-5 text-xs font-semibold text-white dark:text-zinc-900 hover:bg-zinc-800 dark:hover:bg-zinc-200 disabled:opacity-50"
            >
              <Utensils className="h-4 w-4" aria-hidden="true" />
              <span>Generate {days}-Day Plan Now</span>
            </button>
          </section>
        )}

        {!isGenerating && mealPlan && (
          <>
            <section className="rounded-2xl bg-white dark:bg-zinc-900 p-5 sm:p-6 shadow-[0_2px_10px_rgba(15,23,42,0.05)] dark:shadow-none">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <h2 className="text-xl font-bold text-zinc-900 dark:text-zinc-100">
                    {mealPlan.planTitle}
                  </h2>
                  <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
                    {mealPlan.summary}
                  </p>
                </div>
                <button
                  type="button"
                  data-testid="meal-plan-export-pdf"
                  onClick={async () => {
                    try {
                      const {downloadMealPlanPdf} = await import('../lib/mealPlanPdf');
                      const fileName = downloadMealPlanPdf(mealPlan);
                      onNotify(`Downloaded ${fileName}`);
                    } catch {
                      onNotify('Could not export meal plan PDF.');
                    }
                  }}
                  className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-orange-600 px-3.5 text-xs font-semibold text-white hover:bg-orange-700 transition-colors whitespace-nowrap"
                >
                  <FileDown className="h-4 w-4" aria-hidden="true" />
                  <span>Export PDF</span>
                </button>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-emerald-800 dark:text-emerald-400 font-medium">
                <span>{mealPlan.estimatedSavingsNote}</span>
                {mealPlan.buddyReply && (
                  <>
                    <span aria-hidden="true" className="text-zinc-300 dark:text-zinc-700">
                      ·
                    </span>
                    <span className="text-zinc-600 dark:text-zinc-300">
                      {mealPlan.buddyReply}
                    </span>
                  </>
                )}
              </div>

              {mealPlan.days.length > 1 && (
                <div className="mt-5 flex gap-1.5 overflow-x-auto scrollbar-none pb-1">
                  {mealPlan.days.map((d, idx) => (
                    <button
                      key={d.dayLabel}
                      type="button"
                      onClick={() => setSelectedDayIdx(idx)}
                      className={`min-h-[38px] rounded-xl px-3.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                        selectedDayIdx === idx
                          ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900'
                          : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-700'
                      }`}
                    >
                      {d.dayLabel}
                    </button>
                  ))}
                </div>
              )}

              {activeDay && (
                <div className="mt-4 space-y-3">
                  {activeDay.meals.map((meal, mIdx) => {
                    const mealKey = `${selectedDayIdx}-${mIdx}`;
                    const showSteps = Boolean(expandedSteps[mealKey]);
                    return (
                      <article
                        key={mealKey}
                        className="rounded-xl bg-zinc-50/80 dark:bg-zinc-950/50 p-4"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                              <span className="font-semibold text-orange-700 dark:text-orange-300">
                                {meal.slot}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="inline-flex items-center gap-1 tabular-nums">
                                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                                {meal.prepMinutes} min
                              </span>
                            </div>
                            <h3 className="mt-1 text-base font-bold text-zinc-900 dark:text-zinc-100">
                              {meal.title}
                            </h3>
                            <p className="mt-0.5 text-sm text-zinc-600 dark:text-zinc-400">
                              {meal.description}
                            </p>
                          </div>

                          <button
                            type="button"
                            onClick={() =>
                              setExpandedSteps((prev) => ({
                                ...prev,
                                [mealKey]: !prev[mealKey],
                              }))
                            }
                            className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-white dark:bg-zinc-900 px-3 text-xs font-semibold text-zinc-700 dark:text-zinc-300 shadow-[0_1px_2px_rgba(15,23,42,0.05)] dark:shadow-none hover:bg-zinc-100 dark:hover:bg-zinc-800 whitespace-nowrap"
                          >
                            <span>{showSteps ? 'Hide steps' : 'Cook steps'}</span>
                            {showSteps ? (
                              <ChevronUp className="h-3.5 w-3.5" />
                            ) : (
                              <ChevronDown className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </div>

                        <div className="mt-3 pt-2">
                          <p className="text-xs font-semibold text-emerald-800 dark:text-emerald-400">
                            From your pantry ({meal.pantryIngredientsUsed.length})
                          </p>
                          <div className="mt-2 flex flex-wrap gap-2">
                            {meal.pantryIngredientsUsed.map((ing) => (
                              <div
                                key={ing}
                                className="inline-flex items-center gap-2 rounded-lg bg-white dark:bg-zinc-900 pr-2.5 pl-1 py-1 shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:shadow-none"
                              >
                                <ItemTile name={ing} size="xs" />
                                <span className="text-xs font-medium text-zinc-800 dark:text-zinc-200">
                                  {ing}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>

                        {meal.missingIngredients.length > 0 && (
                          <div className="mt-3 pt-2 flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-xs font-semibold text-amber-800 dark:text-amber-400">
                                Top-up needed:
                              </span>
                              {meal.missingIngredients.map((miss) => (
                                <div
                                  key={miss}
                                  className="inline-flex items-center gap-1.5 rounded-lg bg-amber-100/75 dark:bg-amber-950/35 pr-2.5 pl-1 py-0.5"
                                >
                                  <ItemTile name={miss} size="xs" />
                                  <span className="text-xs font-medium text-zinc-800 dark:text-zinc-200">
                                    {miss}
                                  </span>
                                </div>
                              ))}
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                onAddMissingToShoppingList(meal.missingIngredients)
                              }
                              className="min-h-[34px] rounded-lg bg-zinc-900 dark:bg-zinc-100 px-3 text-xs font-semibold text-white dark:text-zinc-900 hover:bg-zinc-800 whitespace-nowrap"
                            >
                              + Add to List
                            </button>
                          </div>
                        )}

                        {showSteps && meal.steps.length > 0 && (
                          <ol className="mt-3 pt-2 space-y-1.5 text-xs text-zinc-700 dark:text-zinc-300 list-decimal list-inside">
                            {meal.steps.map((step, sIdx) => (
                              <li key={sIdx} className="leading-relaxed">
                                {step}
                              </li>
                            ))}
                          </ol>
                        )}
                      </article>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Consolidated Top-up Shopping List */}
            <section className="rounded-2xl bg-white dark:bg-zinc-900 p-5 sm:p-6 shadow-[0_2px_10px_rgba(15,23,42,0.05)] dark:shadow-none">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h3 className="text-base font-bold text-zinc-900 dark:text-zinc-100">
                    Missing Top-Up Items ({mealPlan.consolidatedShoppingList.length})
                  </h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Matched against live Checkers, Pick n Pay, Shoprite, Woolworths, Makro, Dis-Chem &amp; Clicks specials
                  </p>
                </div>
                {mealPlan.consolidatedShoppingList.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      onAddMissingToShoppingList(
                        mealPlan.consolidatedShoppingList.map((i) => i.item)
                      );
                      onNavigate('buddy');
                    }}
                    className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 text-xs font-semibold text-white hover:bg-emerald-800 whitespace-nowrap"
                  >
                    <ShoppingBag className="h-4 w-4" aria-hidden="true" />
                    <span>Add All to List Buddy</span>
                  </button>
                )}
              </div>

              {mealPlan.consolidatedShoppingList.length === 0 ? (
                <p className="mt-3 text-sm text-emerald-800 dark:text-emerald-400 font-medium">
                  Zero extra groceries needed — your pantry covers every meal in this plan!
                </p>
              ) : (
                <div className="mt-3 space-y-1.5">
                  {mealPlan.consolidatedShoppingList.map((entry) => {
                    const match = missingSpecialsMap.get(entry.item.toLowerCase());
                    return (
                      <div
                        key={entry.item}
                        className="flex items-center justify-between gap-3 rounded-xl bg-zinc-50/80 dark:bg-zinc-950/40 p-2.5"
                      >
                        <div className="flex min-w-0 flex-1 items-center gap-3">
                          <ItemTile
                            id={match?.id}
                            eans={match?.eans}
                            name={match?.name || entry.item}
                            store={match?.store}
                            image={match?.image}
                            imageWeb={match?.image_web}
                            imageUrl={match?.image_url}
                            fallbackImage={match?.fallbackImage}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                              {entry.item}
                            </p>
                            <p className="truncate text-xs text-zinc-500 dark:text-zinc-400">
                              {entry.reason}
                              {match && (
                                <>
                                  {' · '}
                                  Best special: {match.name} ({getShopInfo(match.store).label})
                                </>
                              )}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2.5 shrink-0">
                          {match && (
                            <span className="font-mono text-xs font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                              {formatZar(getSingleUnitPrice(match))}
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => onAddMissingToShoppingList([entry.item])}
                            className="min-h-[36px] rounded-lg bg-white dark:bg-zinc-900 px-2.5 text-xs font-semibold text-zinc-700 dark:text-zinc-200 shadow-[0_1px_2px_rgba(15,23,42,0.05)] dark:shadow-none hover:bg-zinc-100 dark:hover:bg-zinc-800 whitespace-nowrap"
                          >
                            + Add
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Refine Meal Plan */}
            <section className="rounded-2xl bg-white dark:bg-zinc-900 p-5 sm:p-6 shadow-[0_2px_10px_rgba(15,23,42,0.05)] dark:shadow-none">
              <h3 className="text-base font-bold text-zinc-900 dark:text-zinc-100">
                Tweak this plan with your Meal Buddy
              </h3>
              <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                Ask for swaps, load-shedding adjustments, or leftover ideas
              </p>

              <div className="mt-3 flex flex-wrap gap-1.5">
                {REFINE_SHORTCUTS.map((hint) => (
                  <button
                    key={hint}
                    type="button"
                    disabled={isRefining}
                    onClick={() => handleRefinePlan(hint)}
                    className="min-h-[34px] rounded-lg bg-zinc-100 dark:bg-zinc-800 px-2.5 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-orange-50 dark:hover:bg-orange-950/30 hover:text-orange-800 dark:hover:text-orange-300 disabled:opacity-50"
                  >
                    {hint}
                  </button>
                ))}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleRefinePlan();
                }}
                className="mt-3 flex gap-2"
              >
                <input
                  type="text"
                  value={refineText}
                  onChange={(e) => setRefineText(e.target.value)}
                  placeholder="e.g. Swap Day 2 dinner to something vegetarian"
                  aria-label="Meal plan refinement request"
                  className="min-h-[44px] flex-1 min-w-0 rounded-xl bg-zinc-100/90 dark:bg-zinc-950 px-3.5 text-sm text-zinc-900 dark:text-zinc-100 focus:ring-2 focus:ring-orange-600/40 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={isRefining || !refineText.trim()}
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-zinc-900 dark:bg-zinc-100 px-4 text-xs font-semibold text-white dark:text-zinc-900 hover:bg-zinc-800 disabled:opacity-50 whitespace-nowrap"
                >
                  {isRefining ? (
                    <RefreshCw className="h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}
                  <span>{isRefining ? 'Updating...' : 'Update Plan'}</span>
                </button>
              </form>
            </section>
          </>
        )}
      </div>

      {scannerOpen && (
        <Suspense fallback={null}>
          <BarcodeScannerModal
            open={scannerOpen}
            onClose={() => setScannerOpen(false)}
            catalogue={catalogue}
            onAddScannedItem={onAddPantryItem}
            onAddScannedToOrder={onAddScannedToOrder}
          />
        </Suspense>
      )}
    </div>
  );
}
