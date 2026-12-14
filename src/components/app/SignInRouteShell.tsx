import {lazy, Suspense} from 'react';
import {writeSignInDismissed} from '../../hooks/useShopperAccount';
import {type GoogleUser, storeUser} from '../../lib/google';
import type {PersistedAppState} from '../../lib/offlineDb';
import type {
  CatalogueMeta,
  IndexedProduct,
  LanguageCode,
  LoyaltyCardKey,
  PantryStorage,
} from '../../types/grocery';
import {ViewSkeleton} from '../ViewSkeleton';

const SignInScreen = lazy(() =>
  import('../SignInScreen').then((m) => ({default: m.SignInScreen}))
);
const ProductSheet = lazy(() =>
  import('../ProductSheet').then((m) => ({default: m.ProductSheet}))
);

interface SignInRouteShellProps {
  language: LanguageCode;
  catalogue: IndexedProduct[];
  catalogueMeta: CatalogueMeta | null;
  catalogueStatus: 'loading' | 'ready' | 'error';
  catalogueBootStarted: boolean;
  appState: PersistedAppState;
  ownedCards: LoyaltyCardKey[];
  user: GoogleUser | null;
  setUser: (updater: GoogleUser | null | ((prev: GoogleUser | null) => GoogleUser | null)) => void;
  openProduct: IndexedProduct | null;
  slipPreviewData: {productId: string; products: IndexedProduct[]} | null;
  toastMessage: string | null;
  onClearSlipPreview: () => void;
  onUpdateSlipPreviewId: (id: string) => void;
  onInspectProduct: (selection: import('../../lib/tillSlipPicker').TillSlipSelection) => void;
  onCloseProduct: () => void;
  onOpenProduct: (id: string) => void;
  onToggleOrder: (id: string) => void;
  onToggleWatch: (prod: IndexedProduct) => void;
  onAddPantryItem: (name: string, qty: string, storage: PantryStorage) => void;
  onRetryLoad: () => void;
  onNavigateBuddy: () => void;
  onNotify: (msg: string) => void;
}

export function SignInRouteShell({
  language,
  catalogue,
  catalogueMeta,
  catalogueStatus,
  catalogueBootStarted,
  appState,
  ownedCards,
  user,
  setUser,
  openProduct,
  slipPreviewData,
  toastMessage,
  onClearSlipPreview,
  onUpdateSlipPreviewId,
  onInspectProduct,
  onCloseProduct,
  onOpenProduct,
  onToggleOrder,
  onToggleWatch,
  onAddPantryItem,
  onRetryLoad,
  onNavigateBuddy,
  onNotify,
}: SignInRouteShellProps) {
  const activeSlipPreviewProduct = slipPreviewData
    ? slipPreviewData.products.find((p) => p.id === slipPreviewData.productId) ||
      slipPreviewData.products[0] ||
      null
    : null;
  const activeProduct = openProduct || activeSlipPreviewProduct;
  const activeCatalogue = openProduct ? catalogue : slipPreviewData?.products || catalogue;

  return (
    <>
      <Suspense fallback={<ViewSkeleton />}>
        <SignInScreen
          language={language}
          catalogue={catalogueStatus === 'error' ? [] : catalogue}
          catalogueMeta={catalogueMeta}
          catalogueStatus={catalogueBootStarted ? catalogueStatus : 'ready'}
          watchedQueries={appState.watchedItems.map((w) => w.query)}
          activeNeedQueries={appState.needs.map((n) => n.need)}
          user={user}
          onSignIn={(u) => {
            onClearSlipPreview();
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
            onNavigateBuddy();
          }}
          onContinueAsGuest={() => {
            onClearSlipPreview();
            writeSignInDismissed(true);
            onNavigateBuddy();
          }}
          onInspectProduct={onInspectProduct}
          onRetryLoad={onRetryLoad}
          onError={(msg) => onNotify(msg || 'Google sign-in failed')}
        />
      </Suspense>
      {activeProduct && (
        <Suspense fallback={null}>
          <ProductSheet
            language={language}
            product={activeProduct}
            catalogue={activeCatalogue}
            shopMeta={openProduct ? catalogueMeta?.shops[activeProduct.store] : undefined}
            allShopMetas={openProduct ? catalogueMeta?.shops : undefined}
            ownedCards={ownedCards}
            priceSnapshots={appState.priceSnapshots}
            isWatched={appState.watchedItems.some((w) =>
              w.query
                .toLowerCase()
                .split(/\s+/)
                .every((tok) => tok.length > 1 && activeProduct.lowerName.includes(tok))
            )}
            orderQty={appState.order[activeProduct.id] || 0}
            inPantry={appState.pantryItems.some(
              (p) => p.name.toLowerCase() === activeProduct.name.toLowerCase()
            )}
            onClose={() => (openProduct ? onCloseProduct() : onClearSlipPreview())}
            onToggleOrder={onToggleOrder}
            onToggleWatch={onToggleWatch}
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
            onSelectProduct={(id) =>
              openProduct ? onOpenProduct(id) : onUpdateSlipPreviewId(id)
            }
          />
        </Suspense>
      )}
      {toastMessage && (
        <div
          role="status"
          className="fixed bottom-6 right-4 sm:right-6 z-[70] rounded-xl bg-[var(--gb-text)] px-4 py-2.5 text-xs font-semibold text-[var(--gb-surface)] shadow-lg"
        >
          {toastMessage}
        </div>
      )}
    </>
  );
}
