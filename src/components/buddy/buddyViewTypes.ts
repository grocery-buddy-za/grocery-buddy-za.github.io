import type {GoogleUser} from '../../lib/google';
import type {
  AppView,
  BudgetItemTier,
  BudgetModeConfig,
  CatalogueMeta,
  CustomListItem,
  IndexedProduct,
  LanguageCode,
  ListNeed,
  LoyaltyCardKey,
  SavedList,
  ShopComparisonRow,
  ShopKey,
  ShopMode,
  SpendLogEntry,
  SubstituteSuggestion,
  WatchedItem,
} from '../../types/grocery';

export type BuddyStep = 'welcome' | 'build' | 'results';
export type BuddyLaunchAction = 'quick' | 'blank' | 'voice' | null;

export interface BuddyViewProps {
  language: LanguageCode;
  user?: GoogleUser | null;
  budget: number;
  onBudgetChange: (next: number) => void;
  spent: number;
  needs: ListNeed[];
  mode: ShopMode;
  order: Record<string, number>;
  customItems: CustomListItem[];
  ownedCards: LoyaltyCardKey[];
  onToggleCard: (card: LoyaltyCardKey) => void;
  costPerExtraStore: number;
  onCostPerExtraStoreChange: (next: number) => void;
  savedLists: SavedList[];
  activeListId: string;
  onSelectSavedList: (id: string) => void;
  onCreateSavedList: (name: string) => void;
  onRenameSavedList: (id: string, name: string) => void;
  onDeleteSavedList: (id: string) => void;
  onApplySubstitute: (needId: string, substituteProduct: IndexedProduct) => void;
  onApplyStoreWithSubstitutes: (store: ShopKey, substitutes: SubstituteSuggestion[]) => void;
  onUpdateNeedQty: (needId: string, delta: number) => void;
  onOpenBarcodeScanner: () => void;
  mapsApiKey: string;
  mapsQuotaExceeded: boolean;
  onSelectMode: (mode: ShopMode) => void;
  comparison: {mixTotal: number; rows: ShopComparisonRow[]};
  byId: Map<string, IndexedProduct>;
  catalogue: IndexedProduct[];
  orderCount: number;
  catalogueMeta: CatalogueMeta | null;
  watchedItems: WatchedItem[];
  spendingHistory?: SpendLogEntry[];
  familyCode: string | null;
  onAddWatchQuery: (query: string, targetPrice?: number) => void;
  onRemoveWatchId: (id: string) => void;
  onOpenFamilySync: () => void;
  onSearchList: (rawText: string, append: boolean, pinnedOverrides?: Record<string, string>) => {matched: number; missed: string[]};
  onQuickAddProduct: (prod: IndexedProduct) => void;
  onSyncOrderFromNeeds: () => void;
  onSmartFill: () => {total: number; dropped: number; downsized?: number; swapped?: number};
  onClearList: () => void;
  onNavigate: (view: AppView) => void;
  onGoHome?: () => void;
  onOpenProduct: (id: string) => void;
  onNotify: (msg: string) => void;
  singleQuery: string;
  onSingleQueryChange: (next: string) => void;
  quickSearchNonce: number;
  homeResetNonce?: number;
  catalogueStatus?: 'loading' | 'ready' | 'error';
  catalogueWarning?: string | null;
  fullCatalogueLoaded?: boolean;
  isLoadingFullCatalogue?: boolean;
  fullCatalogueError?: string | null;
  enablePriceHistory?: boolean;
  initialStep?: BuddyStep;
  initialLaunchAction?: BuddyLaunchAction;
  onLaunchActionConsumed?: () => void;
  onRetryLoad?: () => void;
  onRetryFullCatalogue?: () => void;
  onEnsureFullCatalogue?: () => Promise<boolean>;
  onOpenHowItWorks?: () => void;
  onOpenProfile?: () => void;
  onReportWrongPrice?: (product: IndexedProduct) => void;
  onStepChange?: (step: BuddyStep) => void;
  budgetConfig?: BudgetModeConfig;
  budgetItemTiers?: Record<string, BudgetItemTier>;
  rejectedBudgetSwapIds?: string[];
  acceptedBudgetSwapSavings?: number;
  onOpenBudgetSetup?: () => void;
  onChangeBudgetItemTier?: (needId: string, tier: BudgetItemTier) => void;
  onToggleRejectBudgetSwap?: (swapId: string) => void;
  onApplyBudgetBasket?: (order: Record<string, number>, savedAmount: number) => void;
}
