import {lazy, Suspense, useEffect, useState} from 'react';
import {CreditCard, X} from 'lucide-react';
import type {FeedbackPrefill} from '../FeedbackSection';
import type {LegalTab} from '../LegalModal';
import type {GoogleUser} from '../../lib/google';
import {
  type MemberCardPrompt,
  subscribeMemberCardPrompt,
} from '../../lib/cardPrompt';
import {formatZar, getShopInfo} from '../../lib/format';
import {getSingleUnitPrice} from '../../lib/matcher';
import {DEFAULT_BUDGET_MODE_CONFIG} from '../../lib/budgetSolver';
import {
  clearDeviceAccountData,
  DEFAULT_APP_STATE,
  normalizeAppState,
  type PersistedAppState,
  setStorageUser,
} from '../../lib/offlineDb';
import {storeUser} from '../../lib/google';
import {
  loadFirebaseModule,
  writeSignInDismissed,
} from '../../hooks/useShopperAccount';
import type {
  AppView,
  BudgetModeConfig,
  CatalogueMeta,
  IndexedProduct,
  LanguageCode,
  LoyaltyCardKey,
  PantryStorage,
  ReceiptConsentState,
  StoredReceiptSlip,
} from '../../types/grocery';

const BarcodeScannerModal = lazy(() =>
  import('../BarcodeScannerModal').then((m) => ({default: m.BarcodeScannerModal}))
);
const FamilySyncModal = lazy(() =>
  import('../FamilySyncModal').then((m) => ({default: m.FamilySyncModal}))
);
const FeedbackSection = lazy(() =>
  import('../FeedbackSection').then((m) => ({default: m.FeedbackSection}))
);
const LegalModal = lazy(() =>
  import('../LegalModal').then((m) => ({default: m.LegalModal}))
);
const ProductSheet = lazy(() =>
  import('../ProductSheet').then((m) => ({default: m.ProductSheet}))
);
const ProfileModal = lazy(() =>
  import('../ProfileModal').then((m) => ({default: m.ProfileModal}))
);
const SignOutConfirmModal = lazy(() =>
  import('../SignOutConfirmModal').then((m) => ({default: m.SignOutConfirmModal}))
);
const BudgetSetupSheet = lazy(() =>
  import('../BudgetSetupSheet').then((m) => ({default: m.BudgetSetupSheet}))
);
const ReceiptScannerModal = lazy(() =>
  import('../ReceiptScannerModal').then((m) => ({default: m.ReceiptScannerModal}))
);
const WelcomeModal = lazy(() =>
  import('../WelcomeModal').then((m) => ({default: m.WelcomeModal}))
);

export interface AppModalsProps {
  view: AppView;
  language: LanguageCode;
  user: GoogleUser | null;
  setUser: (updater: GoogleUser | null | ((prev: GoogleUser | null) => GoogleUser | null)) => void;
  appState: PersistedAppState;
  setAppState: (s: PersistedAppState) => void;
  updateState: (updater: (prev: PersistedAppState) => PersistedAppState) => void;
  catalogue: IndexedProduct[];
  catalogueMeta: CatalogueMeta | null;
  ownedCards: LoyaltyCardKey[];
  openProduct: IndexedProduct | null;
  openProductInPantry: boolean;
  openProductWatched: boolean;
  familySyncOpen: boolean;
  legalTab: LegalTab | null;
  profileOpen: boolean;
  signOutConfirmOpen: boolean;
  feedbackExpanded: boolean;
  feedbackPrefill: FeedbackPrefill | null;
  priceCheckScannerOpen: boolean;
  welcomeOpen: boolean;
  largeText: boolean;
  dataSaverImages: boolean;
  onToggleLargeText: () => void;
  onToggleDataSaverImages: () => void;
  onCloseProduct: () => void;
  onClearOpenProductDirect: () => void;
  onOpenProduct: (id: string) => void;
  onToggleOrder: (id: string) => void;
  onToggleWatchProduct: (prod: IndexedProduct) => void;
  onAddPantryItem: (
    name: string,
    qty: string,
    storage: PantryStorage
  ) => void;
  onQuickAddProduct: (prod: IndexedProduct) => void;
  onQuickItemShortcut: (q: string) => void;
  onCloseFamilySync: () => void;
  onOpenFamilySync: () => void;
  onOpenLegal: (tab: LegalTab) => void;
  onCloseLegal: () => void;
  onSetProfileOpen: (open: boolean) => void;
  onSetSignOutConfirmOpen: (open: boolean) => void;
  onSetFeedbackExpanded: (open: boolean) => void;
  onSetFeedbackPrefill: (prefill: FeedbackPrefill | null) => void;
  onSetPriceCheckScannerOpen: (open: boolean) => void;
  onSetWelcomeOpen: (open: boolean) => void;
  onCloseWelcome: () => void;
  onStartBuddyFromWelcome: () => void;
  onNavigate: (nextView: AppView) => void;
  onResetHydration: () => void;
  onNotify: (msg: string) => void;
  budgetSetupOpen: boolean;
  onSetBudgetSetupOpen: (open: boolean) => void;
  onToggleCard: (card: LoyaltyCardKey) => void;
  onSaveBudgetConfig: (next: BudgetModeConfig) => void;
  receiptScannerOpen: boolean;
  onSetReceiptScannerOpen: (open: boolean) => void;
  onSaveReceiptConsent: (next: ReceiptConsentState) => void;
  onSaveReceiptSlip: (slip: StoredReceiptSlip, nextConsent: ReceiptConsentState) => void;
}

export function AppModals({
  view,
  language,
  user,
  setUser,
  appState,
  setAppState,
  updateState,
  catalogue,
  catalogueMeta,
  ownedCards,
  openProduct,
  openProductInPantry,
  openProductWatched,
  familySyncOpen,
  legalTab,
  profileOpen,
  signOutConfirmOpen,
  feedbackExpanded,
  feedbackPrefill,
  priceCheckScannerOpen,
  welcomeOpen,
  largeText,
  dataSaverImages,
  onToggleLargeText,
  onToggleDataSaverImages,
  onCloseProduct,
  onClearOpenProductDirect,
  onOpenProduct,
  onToggleOrder,
  onToggleWatchProduct,
  onAddPantryItem,
  onQuickAddProduct,
  onQuickItemShortcut,
  onCloseFamilySync,
  onOpenFamilySync,
  onOpenLegal,
  onCloseLegal,
  onSetProfileOpen,
  onSetSignOutConfirmOpen,
  onSetFeedbackExpanded,
  onSetFeedbackPrefill,
  onSetPriceCheckScannerOpen,
  onSetWelcomeOpen,
  onCloseWelcome,
  onStartBuddyFromWelcome,
  onNavigate,
  onResetHydration,
  onNotify,
  budgetSetupOpen,
  onSetBudgetSetupOpen,
  onToggleCard,
  onSaveBudgetConfig,
  receiptScannerOpen,
  onSetReceiptScannerOpen,
  onSaveReceiptConsent,
  onSaveReceiptSlip,
}: AppModalsProps) {
  const [cardPrompt, setCardPrompt] = useState<MemberCardPrompt | null>(null);

  useEffect(() => {
    return subscribeMemberCardPrompt((next) => {
      setCardPrompt(next);
    });
  }, []);

  return (
    <>
      {openProduct && (
        <Suspense fallback={null}>
          <ProductSheet
            language={language}
            product={openProduct}
            catalogue={catalogue}
            shopMeta={catalogueMeta?.shops[openProduct.store]}
            allShopMetas={catalogueMeta?.shops}
            ownedCards={ownedCards}
            priceSnapshots={appState.priceSnapshots}
            isWatched={openProductWatched}
            orderQty={appState.order[openProduct.id] || 0}
            inPantry={openProductInPantry}
            onClose={onCloseProduct}
            onToggleOrder={onToggleOrder}
            onToggleWatch={onToggleWatchProduct}
            onToggleCard={onToggleCard}
            onAddToPantry={(prod) =>
              onAddPantryItem(
                prod.name,
                'On hand',
                prod.category === 'dairy'
                  ? 'fridge'
                  : prod.category === 'meat'
                    ? 'freezer'
                    : 'pantry'
              )
            }
            onSelectProduct={onOpenProduct}
            onReportIssue={(prod) => {
              onClearOpenProductDirect();
              const shopLabel = getShopInfo(prod.store).label;
              const priceLabel = formatZar(getSingleUnitPrice(prod, ownedCards));
              const effectiveValid =
                prod.validUntil || catalogueMeta?.shops[prod.store]?.validUntil || '';
              onSetFeedbackPrefill({
                key: Date.now(),
                category: 'tile_issue',
                page: view,
                summary: `${shopLabel}: ${prod.name} (${priceLabel})`,
                details: [
                  `Store: ${shopLabel}`,
                  `Product: ${prod.name}`,
                  `Displayed price: ${priceLabel}`,
                  effectiveValid ? `Listed valid until: ${effectiveValid}` : null,
                  'What needs fixing? (wrong price / wrong photo / expired special)',
                ]
                  .filter(Boolean)
                  .join('\n'),
              });
              onSetFeedbackExpanded(true);
            }}
          />
        </Suspense>
      )}

      {familySyncOpen && (
        <Suspense fallback={null}>
          <FamilySyncModal
            open={familySyncOpen}
            language={language}
            onClose={onCloseFamilySync}
            appState={appState}
            user={user}
            onApplyFamilyList={(rec) =>
              updateState((prev) => ({
                ...prev,
                familyCode: rec.code,
                budget: rec.budget,
                mode: rec.mode,
                needs: rec.needs,
                order: rec.order,
                customItems: rec.customItems,
              }))
            }
            onImportFullState={(partial) =>
              updateState((prev) => normalizeAppState({...prev, ...partial}))
            }
            onOpenLegal={onOpenLegal}
            onNotify={onNotify}
          />
        </Suspense>
      )}

      {legalTab !== null && (
        <Suspense fallback={null}>
          <LegalModal
            open={legalTab !== null}
            activeTab={legalTab || 'about'}
            onTabChange={(next) => onOpenLegal(next)}
            onClose={onCloseLegal}
            onOpenFeedback={() => {
              onSetFeedbackPrefill(null);
              onSetFeedbackExpanded(true);
            }}
            catalogueCount={catalogue.length}
            lastUpdated={catalogueMeta?.updated}
            shopsMeta={catalogueMeta?.shops}
            user={user}
            onDeleteAccount={async () => {
              const fb = await loadFirebaseModule();
              const uid = fb.auth.currentUser?.uid || user?.sub;
              if (!uid) throw new Error('Please sign in first.');
              await fb.deleteUserAccountAndData(uid);
              storeUser(null);
              setUser(null);
              updateState((prev) => ({...prev, familyCode: null}));
              onCloseLegal();
              onNotify('Account and cloud data permanently deleted');
            }}
          />
        </Suspense>
      )}

      {profileOpen && (
        <Suspense fallback={null}>
          <ProfileModal
            open={profileOpen}
            onClose={() => onSetProfileOpen(false)}
            user={user}
            onSignIn={(u) => {
              storeUser(u);
              writeSignInDismissed(true);
              setUser((prev) =>
                prev?.sub === u.sub &&
                prev?.name === u.name &&
                prev?.email === u.email &&
                prev?.picture === u.picture
                  ? prev
                  : u
              );
              onNotify(`Signed in as ${u.name || u.email || 'your account'}`);
            }}
            onSignOut={() => onSetSignOutConfirmOpen(true)}
            onRequestSignOut={() => onSetSignOutConfirmOpen(true)}
            onAuthError={(msg) => onNotify(msg || 'Google sign-in failed')}
            language={language}
            onLanguageChange={(nextLang) =>
              updateState((prev) => ({...prev, language: nextLang}))
            }
            theme={appState.theme}
            onThemeChange={(nextTheme) =>
              updateState((prev) => ({...prev, theme: nextTheme}))
            }
            largeText={largeText}
            onToggleLargeText={onToggleLargeText}
            dataSaverImages={dataSaverImages}
            onToggleDataSaverImages={onToggleDataSaverImages}
            onOpenReportBug={() => {
              onSetFeedbackPrefill(null);
              onSetFeedbackExpanded(true);
            }}
            onOpenFamilySync={onOpenFamilySync}
            onOpenWelcome={() => onSetWelcomeOpen(true)}
            onOpenLegal={onOpenLegal}
            onOpenSignInScreen={() => onNavigate('signin')}
            onInstalled={() => onNotify('Grocery Buddy ZA installed!')}
          />
        </Suspense>
      )}

      {signOutConfirmOpen && (
        <Suspense fallback={null}>
          <SignOutConfirmModal
            open={signOutConfirmOpen}
            user={user}
            onCancel={() => onSetSignOutConfirmOpen(false)}
            onConfirm={async (removeFromDevice) => {
              const prevSub = user?.sub ?? null;
              onResetHydration();
              try {
                const fb = await loadFirebaseModule();
                await fb.signOutFirebase();
              } catch {
                // offline sign-out still completes locally
              }
              storeUser(null);
              writeSignInDismissed(false);
              if (removeFromDevice) {
                await clearDeviceAccountData(prevSub);
                setStorageUser(null);
                setAppState(DEFAULT_APP_STATE);
              }
              setUser(null);
              onSetSignOutConfirmOpen(false);
              onSetProfileOpen(false);
              onNavigate('signin');
              onNotify(
                removeFromDevice
                  ? 'Signed out and removed offline data from this device'
                  : 'Signed out — offline copy kept on this device'
              );
            }}
          />
        </Suspense>
      )}

      {feedbackExpanded && (
        <Suspense fallback={null}>
          <FeedbackSection
            asModal
            currentView={view}
            language={language}
            userEmail={user?.email}
            isExpanded={feedbackExpanded}
            prefill={feedbackPrefill}
            onToggleExpand={(open) => {
              if (!open) onSetFeedbackPrefill(null);
              onSetFeedbackExpanded(open);
            }}
            onCloseModal={() => {
              onSetFeedbackPrefill(null);
              onSetFeedbackExpanded(false);
            }}
            onOpenLegal={(tab) => {
              onSetFeedbackPrefill(null);
              onSetFeedbackExpanded(false);
              onOpenLegal(tab);
            }}
            onNotify={onNotify}
          />
        </Suspense>
      )}

      {priceCheckScannerOpen && (
        <Suspense fallback={null}>
          <BarcodeScannerModal
            open={priceCheckScannerOpen}
            onClose={() => onSetPriceCheckScannerOpen(false)}
            catalogue={catalogue}
            mode="price-check"
            ownedCards={ownedCards}
            onAddScannedToOrder={onQuickAddProduct}
            onCompareInBuddy={(q) => {
              onSetPriceCheckScannerOpen(false);
              onQuickItemShortcut(q);
            }}
            onOpenProduct={(id) => {
              onSetPriceCheckScannerOpen(false);
              onOpenProduct(id);
            }}
          />
        </Suspense>
      )}

      {budgetSetupOpen && (
        <Suspense fallback={null}>
          <BudgetSetupSheet
            open={budgetSetupOpen}
            onClose={() => onSetBudgetSetupOpen(false)}
            language={language}
            config={appState.budgetConfig ?? DEFAULT_BUDGET_MODE_CONFIG}
            ownedCards={ownedCards}
            onToggleCard={onToggleCard}
            onSaveConfig={onSaveBudgetConfig}
          />
        </Suspense>
      )}

      {receiptScannerOpen && (
        <Suspense fallback={null}>
          <ReceiptScannerModal
            open={receiptScannerOpen}
            onClose={() => onSetReceiptScannerOpen(false)}
            language={language}
            isSignedIn={Boolean(user)}
            consent={
              appState.receiptConsent ?? {
                scanConsented: false,
                cloudSyncConsented: false,
              }
            }
            catalogue={catalogue}
            ownedCards={ownedCards}
            onSaveConsent={onSaveReceiptConsent}
            onSaveSlip={onSaveReceiptSlip}
          />
        </Suspense>
      )}

      {welcomeOpen && (
        <Suspense fallback={null}>
          <WelcomeModal
            open={welcomeOpen}
            onClose={onCloseWelcome}
            onStartBuddy={onStartBuddyFromWelcome}
          />
        </Suspense>
      )}

      {cardPrompt && !ownedCards.includes(cardPrompt.card) && (
        <div
          role="dialog"
          aria-live="polite"
          data-testid="member-card-prompt"
          className="fixed inset-x-3 bottom-24 z-40 mx-auto max-w-md rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)] p-3.5 shadow-lg sm:bottom-6"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-start gap-2.5">
              <CreditCard className="mt-0.5 h-4 w-4 shrink-0 text-[var(--gb-brand)]" aria-hidden="true" />
              <div className="text-xs leading-snug text-[var(--gb-text)]">
                <p className="font-bold">{cardPrompt.question}</p>
                <p className="mt-0.5 text-[var(--gb-text-secondary)]">
                  We only count member prices in totals after you tap below.
                </p>
              </div>
            </div>
            <button
              type="button"
              aria-label="Dismiss"
              onClick={() => setCardPrompt(null)}
              className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg text-[var(--gb-text-muted)] hover:bg-[var(--gb-surface-alt)]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
          <div className="mt-3 flex items-center gap-2">
            <button
              type="button"
              data-testid="member-card-prompt-yes"
              onClick={() => {
                onToggleCard(cardPrompt.card);
                onNotify(`Added ${cardPrompt.cardName} to your cards`);
                setCardPrompt(null);
              }}
              className="inline-flex min-h-[40px] flex-1 items-center justify-center rounded-xl bg-[var(--gb-brand)] px-3 text-xs font-bold text-white hover:bg-[var(--gb-brand-hover)] cursor-pointer"
            >
              {cardPrompt.actionLabel}
            </button>
            <button
              type="button"
              data-testid="member-card-prompt-dismiss"
              onClick={() => setCardPrompt(null)}
              className="inline-flex min-h-[40px] items-center justify-center rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface-alt)] px-3 text-xs font-semibold text-[var(--gb-text-secondary)] hover:text-[var(--gb-text)] cursor-pointer"
            >
              Not now
            </button>
          </div>
        </div>
      )}
    </>
  );
}
