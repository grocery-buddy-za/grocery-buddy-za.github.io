# Changelog — Grocery Buddy ZA

## Round 9 (Offline Cross-Shop Image Fallback) — 2026-12-13

### What Changed & Why

1. **Standalone Offline `O(n)` Fallback Matcher (`image_share.py`)**
   - **What:** Added standalone Windows/Python 3 script using strict `O(n)` dictionary indexing (EAN barcode or identical normalized brand + product name + size/unit + flavour/variant + multipack count), blocking store house brands (`HOUSE_BRANDS` on brand & product-name prefix) and missing/unknown brands, verifying local `public/` files and remote images (with retries, polite rate limiting, header dimension resolution checks, and JSON caching), and writing non-destructively to `catalogue_with_fallbacks.json` + `fallback_report.csv` with built-in self-tests and 20-match spot-check output.
   - **Why:** Fills missing third-party product photos offline for 36,000+ items without browser matching overhead, dead links, or store-brand cross-contamination.

2. **Frontend `fallbackImage` Support & Loop-Safe Rendering (`src/components/ItemTile.tsx`, `src/lib/imgUrl.ts`, `src/lib/productImages.ts`, `src/lib/matcher.ts`, `src/lib/tillSlipPicker.ts`, `src/types/grocery.ts`, `scripts/split-catalogue.mjs`)**
   - **What:** Wired `fallbackImage?: string | null` across catalogue hydration, split-index scripts, product card views, and `ItemTile` in strict order (`own image` -> `fallbackImage` -> SVG placeholder) with a one-time `onError` guard so broken images never loop or display broken icons, while keeping behavior unchanged when `fallbackImage` is absent or `null`.
   - **Why:** Ensures clean progressive photo display across all shopper screens.

## Round 8 (Production & Play Store Audit) — 2026-12-13

### What Changed & Why

1. **Production Security Hardening, Strict CSP & `mailto:` + Copy Feedback (`server.ts`, `server/imageFinderRoutes.ts`, `src/lib/security.ts`, `src/lib/security.test.ts`, `src/components/FeedbackSection.tsx`, `public/splash.js`, `index.html`, `vite.config.ts`, `package.json`, `.env.example`)**
   - **What:** Fixed a Temporal Dead Zone (`isProd` reference order) bug in `startServer()`, externalized inline boot splash script to `public/splash.js` so production CSP omits `'unsafe-inline'`/`'unsafe-eval'` in `script-src`, added `frame-ancestors 'self'` and `X-Frame-Options: SAMEORIGIN`, enforced unconditional HTTPS 301 redirect in production, rejected untrusted cross-origin API writes (`403`), sanitized public API error messages, removed all Resend/SMTP/`nodemailer` dependencies and env vars, and upgraded feedback to a validated, honeypot-protected, client+server rate-limited in-app form that opens a pre-filled `mailto:` draft (with subject `"Grocery Buddy ZA Feedback"`, app version, and device/browser info) plus a `"Copy feedback"` fallback and gentle non-blocking degradation instead of error screens.
   - **Why:** Eliminates backend mail-credential management and failure modes while keeping Play Store compliance, spam/abuse protection, and reliable offline/WebView usability.

2. **POPIA Legal Pages, Static Fallbacks & Branded 404 Screen (`public/terms.html`, `public/privacy.html`, `public/404.html`, `public/offline.html`, `public/sitemap.xml`, `vite.config.ts`, `src/lib/seo.ts`, `src/lib/seo.test.ts`, `src/App.tsx`)**
   - **What:** Added POPIA-aligned Terms of Service (`/terms.html`) cross-linked with `/privacy.html`, branded standalone `404.html` and `offline.html` fallback documents, in-app 404 route handling (`isKnownAppPath`), and a compact accessible footer strip linking Privacy Policy (POPIA), Terms of Service, Price Disclaimers, Send Feedback, live catalogue freshness (`Prices vary by store & province · Updated {date}`), and independent retailer notice.
   - **Why:** Satisfies Play Store compliance, South African POPIA transparency, and graceful error recovery for deep links and offline visits.

3. **Specials Expiry Filtering, Regular-Price Badges & Render Cold-Start Warmup (`src/lib/format.ts`, `src/lib/format.test.ts`, `src/components/SpecialsView.tsx`, `src/components/ProductSheet.tsx`, `src/components/BuddyView.tsx`, `src/components/OrderView.tsx`, `src/lib/api.ts`)**
   - **What:** Defaulted Specials `hideEnded` filter to `true` using unified `isItemPromoUnavailable()` promo start/end date logic, clearly labeled non-special items with a `Regular price` badge across Specials, Product Sheet, and Quick Compare, bumped primary controls to `min-h-[44px]`/`48px`, and added background `/api/health` warmup with a non-blocking `"Waking up server..."` status banner during Render cold starts.
   - **Why:** Guarantees shoppers never confuse expired deals or everyday shelf prices with active weekly specials while keeping mobile touch ergonomics and budget-phone latency smooth.

## Round 7 — 2026-12-12

### What Changed & Why

1. **Unified Home Card with Integrated Item Search & Barcode Scan (`src/components/BuddyView.tsx`)**
   - **What:** Moved the single-item search bar (`"Search item (e.g. 2l milk)"`), quick-pick chips, barcode scanner button, and inline 7-store comparison output directly inside the primary welcome hero card beneath `"How it works"`, eliminating the duplicate second `"Quick 1-item price check"` card on initial landing (`step === 'welcome'`).
   - **Why:** Removes redundant visual cards on mobile (`390px`), fixes search placeholder clipping beside the barcode button, and puts both quick-list comparison and instant 1-item barcode/text search inside the first screen.
   - **Files:** `src/components/BuddyView.tsx`.

2. **Simplified Footer (`Connect with Us` Only) & Consolidated Profile Settings (`src/App.tsx`, `src/components/ProfileModal.tsx`)**
   - **What:** Removed the duplicate `"Settings & Info"` section from `<footer>` in `src/App.tsx` so scrolling down displays `"Connect with Us"` and the quiet footer notice only. Consolidated `"About, data sources & contact"` inside `src/components/ProfileModal.tsx` under the renamed `"Settings & Info"` heading, and added `aria-current="page"` to `Compare` and `Pantry` tabs on the mobile nav bar.
   - **Why:** Keeps footer clean and focused on social/contact channels while placing every account/app preference and info dialog in `Profile`.
   - **Files:** `src/App.tsx`, `src/components/ProfileModal.tsx`.

3. **Auto-Rolling Crossover Seasonal Store Carousel (`src/components/SpecialsView.tsx`, `src/lib/saShopper.ts`, `src/lib/saShopper.test.ts`)**
   - **What:** Extracted `stepCarouselIndex`, `shouldAdvanceSpecialsCarousel`, and `buildStoreCarouselRotation` in `src/lib/saShopper.ts` with full unit coverage in `src/lib/saShopper.test.ts`. Updated the seasonal specials strip in `src/components/SpecialsView.tsx` to rotate highlighted supermarkets across adjacent cards while cycling up to 4 alternating store offers per card, auto-rolling horizontally with seamless crossover back to slide 1, pausing on hover/focus/reduced-motion/hidden-tab or explicit `Stop`/`Resume` + `Prev`/`Next` controls, rotating the active section title, and jumping straight to filtered `#specials-product-grid` (`All specials`) when tapping any featured item (keeping `"View deal"` for the detail sheet).
   - **Why:** Lets shoppers passively browse alternating store specials across Checkers, Pick n Pay, Shoprite, Woolworths, Makro, Dis-Chem, and Clicks, pause on an interesting item, and jump immediately into all matching specials.
   - **Files:** `src/components/SpecialsView.tsx`, `src/lib/saShopper.ts`, `src/lib/saShopper.test.ts`.

### Risks & Notes

- **Core Behavior Changes & How to Undo:**
  1. **Welcome screen merges Quick Search + Barcode inside the hero card instead of rendering a separate card:** *Undo:* Restore the standalone `showQuickCheck` `<section>` unconditionally in `src/components/BuddyView.tsx` when `step === 'welcome'`.
  2. **Footer shows only `"Connect with Us"` while Info/Settings live exclusively in Profile:** *Undo:* Re-add the `"Settings & Info"` `<section>` block inside `<footer>` in `src/App.tsx`.
  3. **Seasonal deals section auto-rolls horizontally and taps jump straight into `"All specials"` filtered by that query:** *Undo:* Remove `seasonalCarouselIndex` interval/scroll-sync in `src/components/SpecialsView.tsx` and change the main card `onClick` back to `onOpenProduct(activeOffer.id)`.

## Round 6 — 2026-12-12

### What Changed & Why

1. **Main Menu Navigation Reset, Active States & Design-System CSS Tokens (`src/App.tsx`, `src/components/BuddyView.tsx`, `src/index.css`, `eslint.config.mjs`)**
   - **What:** Added a `homeResetNonce` reset counter triggered when clicking `"Grocery Buddy ZA home"` or clicking the already-active `"Compare"` nav tab (returning `BuddyView` to its landing view while offering `"View active basket (N items)"` whenever items exist), added `aria-current="page"` across desktop and mobile navigation bars, added `pb-24 lg:pb-10` on `<main>` so the fixed mobile bar never covers content, restored full `--gb-*` CSS variables and `.gb-price` tabular figures in `src/index.css`, and ignored generated `dev-dist/**/*` artifacts in `eslint.config.mjs`.
   - **Why:** Fixes broken main menu return-to-home navigation after sync, restores missing theme tokens, prevents mobile footer overlap, and restores a clean lint baseline.
   - **Files:** `src/App.tsx`, `src/components/BuddyView.tsx`, `src/index.css`, `eslint.config.mjs`.

2. **Swipe-Left to Remove & Swipe-Right to Check Order Items with Undo (`src/lib/orderSwipe.ts`, `src/lib/orderSwipe.test.ts`, `src/components/OrderView.tsx`, `src/App.tsx`)**
   - **What:** Extracted `clampOrderSwipeOffset` and `resolveOrderSwipeAction` (`ORDER_SWIPE_THRESHOLD_PX = 72`, vertical-scroll cancellation, suppressed nested click-after-drag) and wrapped store and custom items in `SwipeableOrderRow`. Swiping left removes the row and shows an inline `"Undo"` toast backed by `onRestoreOrderItem` / `onRestoreCustomItem`; swiping right toggles in-trolley status. Existing Check and Trash icon buttons remain available.
   - **Why:** Gives mobile shoppers fast one-handed checklist control without losing accidental removals.
   - **Files:** `src/lib/orderSwipe.ts`, `src/lib/orderSwipe.test.ts`, `src/components/OrderView.tsx`, `src/App.tsx`.

3. **Quick 1-Item Compare Unit-Price Sort Toggle (`src/lib/matcher.ts`, `src/lib/matcherCompare.test.ts`, `src/components/BuddyView.tsx`)**
   - **What:** Added `SingleItemSortMode` (`'price' | 'unit'`) and `sortSingleItemOffersByMode` in `src/lib/matcher.ts` and exposed a `Lowest price` / `Unit price` sort toggle inside Quick 1-Item Compare in `src/components/BuddyView.tsx`.
   - **Why:** Lets shoppers compare per-litre / per-kg value directly alongside sticker prices when pack sizes differ.
   - **Files:** `src/lib/matcher.ts`, `src/lib/matcherCompare.test.ts`, `src/components/BuddyView.tsx`.

4. **Automated & On-Demand Live Weekly Flyer Refresh (`src/lib/storeFlyers.ts`, `src/lib/storeFlyers.test.ts`, `server.ts`, `src/components/SpecialsView.tsx`)**
   - **What:** Added `shouldForceCatalogueRefresh` and `formatFlyerCheckedAtLabel` in `src/lib/storeFlyers.ts`, added `?refresh=1` with a 15-second cooldown guard, `checkedAt` timestamp, `Cache-Control: no-store`, and periodic background refresh in `server.ts`, and added a `"Refresh flyers"` button plus `"Checked ..."` status label in `SpecialsView.tsx`.
   - **Why:** Ensures shoppers can pull fresh weekly PDF flyers on demand and see when catalogue data was last verified.
   - **Files:** `src/lib/storeFlyers.ts`, `src/lib/storeFlyers.test.ts`, `server.ts`, `src/components/SpecialsView.tsx`.

5. **Printable A4 Meal Plan PDF Export (`src/lib/mealPlanPdf.ts`, `src/lib/mealPlanPdf.test.ts`, `src/components/PantryMealBuddyView.tsx`)**
   - **What:** Added `buildMealPlanPdfSummary`, `buildMealPlanPdfDocument`, `buildMealPlanPdfBlob`, and `downloadMealPlanPdf` using `jspdf` (`sanitizePdfText`), and wired an `"Export PDF"` button onto generated 3-day/5-day/7-day meal plans in `PantryMealBuddyView.tsx`.
   - **Why:** Lets families print or share a clean A4 kitchen meal plan and shopping checklist offline.
   - **Files:** `src/lib/mealPlanPdf.ts`, `src/lib/mealPlanPdf.test.ts`, `src/components/PantryMealBuddyView.tsx`.

6. **Persistent Local Barcode Notes & Pack-Size Memory (`src/lib/barcode.ts`, `src/lib/barcode.test.ts`, `src/components/BarcodeScannerModal.tsx`)**
   - **What:** Added `gb_za_barcode_notes_v1` `localStorage` helpers (`normalizeBarcodeDigits`, `readCustomBarcodeMemory`, `saveCustomBarcodeMemory`, `removeCustomBarcodeMemory`) merged offline-first inside `lookupBarcodeDetailed`, plus custom note, pack-size, storage editing, `Remember` / `Update note` / `Forget` buttons, and a `"Saved on device"` badge in `BarcodeScannerModal.tsx`.
   - **Why:** Remembers household pack sizes and brand/price notes per barcode completely offline across scans.
   - **Files:** `src/lib/barcode.ts`, `src/lib/barcode.test.ts`, `src/components/BarcodeScannerModal.tsx`.

### Risks & Notes

- **Core Behavior Changes & How to Undo:**
  1. **Clicking `"Grocery Buddy ZA home"` or active `"Compare"` resets Compare back to its landing screen:** *Undo:* Remove the `homeResetNonce` state/prop and `useEffect` reset in `src/App.tsx` and `src/components/BuddyView.tsx`.
  2. **Order rows respond to horizontal pointer swipes:** *Undo:* Replace `<SwipeableOrderRow>` usages in `src/components/OrderView.tsx` with plain row containers and remove the `SwipeableOrderRow` helper / undo toast state.
  3. **Quick 1-item Compare defaults to `Lowest price` with an optional `Unit price` toggle:** *Undo:* Render `singleResult` directly in `src/components/BuddyView.tsx` without `sortSingleItemOffersByMode`.
  4. **Specials Flyers header exposes `"Refresh flyers"` (`?refresh=1`) & background periodic refresh:** *Undo:* Remove the `Refresh flyers` button in `src/components/SpecialsView.tsx` and the `setInterval` / `?refresh=1` bypass in `server.ts`.
  5. **Barcode lookups check local `gb_za_barcode_notes_v1` first:** *Undo:* Remove the `readCustomBarcodeMemory` lookup in `src/lib/barcode.ts` and custom note fields in `src/components/BarcodeScannerModal.tsx`.

## Round 5 — 2026-12-11

### What Changed & Why

1. **Modal `Escape`-Key Accessibility (`src/components/BarcodeScannerModal.tsx`, `src/components/FamilySyncModal.tsx`)**
   - **What:** Added `Escape` key listeners to close `BarcodeScannerModal` (cleanly stopping camera tracks before closing) and `FamilySyncModal` (respecting active `busy` operations), closing the final gap across all app dialogs.
   - **Why:** Improves keyboard and Android hardware-back navigation without requiring manual clicks on `X`.
   - **Files:** `src/components/BarcodeScannerModal.tsx`, `src/components/FamilySyncModal.tsx`.

2. **Hardened Monthly Budget Tracker Math (`src/lib/insights.ts`, `src/components/OrderView.tsx`, `src/lib/insights.test.ts`)**
   - **What:** Extracted `computeBudgetProgress(spent, budget)` in `src/lib/insights.ts` with `NaN`/zero-budget clamping and explicit `{ pct, remaining, overBudget }` output, wired it into `OrderView.tsx`, and standardized the trolley subtitle disclaimer to `"Prices vary by store and province"`.
   - **Why:** Guarantees accurate budget bar percentages and over-budget states even with corrupted or zero budgets, while keeping regional price messaging consistent across cards, PDFs, and WhatsApp shares.
   - **Files:** `src/lib/insights.ts`, `src/components/OrderView.tsx`, `src/lib/insights.test.ts`.

3. **Single-Pass Pantry Storage Counts & Filtering (`src/lib/localMealPlanner.ts`, `src/components/PantryMealBuddyView.tsx`, `src/lib/localMealPlanner.test.ts`)**
   - **What:** Added `filterAndCountPantryItems` in `src/lib/localMealPlanner.ts` to compute `all`, `pantry`, `fridge`, and `freezer` counts plus filtered results in one pass, and updated `PantryMealBuddyView.tsx` storage tabs (`All (N)`, `Pantry (N)`, `Fridge (N)`, `Freezer (N)`) to display live counts cleanly without mobile overflow.
   - **Why:** Gives shoppers immediate visibility into how many items are in each storage location while eliminating redundant filter passes.
   - **Files:** `src/lib/localMealPlanner.ts`, `src/components/PantryMealBuddyView.tsx`, `src/lib/localMealPlanner.test.ts`.

4. **Custom-Only Order Share Verification (`src/lib/orderPdf.test.ts`)**
   - **What:** Added automated test coverage for sharing lists composed purely of custom items (`order: {}`, `customItems: [...]`), ensuring valid `Other items:` formatting, totals, regional disclaimer, and omitted `Estimated savings:` when savings are zero.
   - **Why:** Prevents regressions for shoppers who share mixed or custom-item-only lists via WhatsApp/clipboard.
   - **Files:** `src/lib/orderPdf.test.ts`.

5. **Offline Barcode Price-Check Guidance (`src/components/BarcodeScannerModal.tsx`)**
   - **What:** Added a clear inline prompt whenever a scanned offline SA staple is recognized without an active catalogue promo, guiding shoppers to tap `Search` / `7-Store Compare` or save straight to Pantry.
   - **Why:** Eliminates ambiguity between "barcode matched offline staple" and "no active store promo in this week's snapshot".
   - **Files:** `src/components/BarcodeScannerModal.tsx`.

### Risks & Notes

- **Core Behavior Changes & How to Undo:**
  1. **Pantry filter tabs show counts (`All (N)`, `Pantry (N)`, `Fridge (N)`, `Freezer (N)`):** *Undo:* Render `{tab.label}` without `({pantryCounts[tab.key]})` inside `src/components/PantryMealBuddyView.tsx`.
  2. **Escape key dismisses Barcode Scanner & Family Sync dialogs:** *Undo:* Remove the `window.addEventListener('keydown', ...)` `useEffect` in `src/components/BarcodeScannerModal.tsx` and `src/components/FamilySyncModal.tsx`.
  3. **Trolley total disclaimer copy:** Now reads `"Prices vary by store and province"`. *Undo:* Restore `"Prices may differ in store"` in `src/components/OrderView.tsx`.

## Round 4 — 2026-12-11

### What Changed & Why

1. **Specials Card Memoization, CSS `content-visibility:auto`, & Back-to-Top (`src/components/SpecialsView.tsx`, `src/lib/saShopper.ts`, `src/lib/saShopper.test.ts`)**
   - **What:** Extracted `React.memo`-ized `SpecialsProductCard` with `[content-visibility:auto] [contain-intrinsic-size:auto_330px]` in `src/components/SpecialsView.tsx`, added `isSearchShortcutEvent` and `shouldShowBackToTop` helpers in `src/lib/saShopper.ts`, and rendered a floating `"Back to top"` button once shoppers scroll deep into Specials.
   - **Why:** Reduces main-thread re-render and paint work when browsing 36,589+ grocery specials on entry-level phones without sacrificing browser scroll/find-in-page behavior.
   - **Files:** `src/components/SpecialsView.tsx`, `src/lib/saShopper.ts`, `src/lib/saShopper.test.ts`.

2. **Keyboard Search Shortcut & Pack-Size Guidance (`src/components/SpecialsView.tsx`, `src/components/BuddyView.tsx`, `src/lib/saShopper.ts`)**
   - **What:** Bound `/` (outside form controls) and `Ctrl/Cmd+K` in `SpecialsView.tsx` to focus the Specials search box (plus `Escape` to clear/blur), and clarified differing pack-size comparison rows in `BuddyView.tsx` (`diff pack size`, `· <sizeNote> (check unit price)`).
   - **Why:** Speeds up desktop item lookup and keeps unit-price transparency clear when stores advertise slightly different pack sizes.
   - **Files:** `src/components/SpecialsView.tsx`, `src/components/BuddyView.tsx`, `src/lib/saShopper.ts`, `src/lib/saShopper.test.ts`.

3. **Save-Data-Guarded Idle Prefetch of Secondary Views (`src/lib/authHelpers.ts`, `src/App.tsx`, `src/lib/authHelpers.test.ts`)**
   - **What:** Added `shouldPrefetchSecondaryViews({ online, saveData })` in `src/lib/authHelpers.ts` and scheduled `requestIdleCallback` (with fallback timeout) prefetch of `BuddyView`, `SpecialsView`, `OrderView`, and `PantryMealBuddyView` chunks in `src/App.tsx` only when online and Data Saver (`navigator.connection.saveData`) is disabled.
   - **Why:** Makes switching tabs nearly instantaneous after initial render while respecting metered SA mobile connections.
   - **Files:** `src/lib/authHelpers.ts`, `src/App.tsx`, `src/lib/authHelpers.test.ts`.

4. **Step 2 Per-Item Draft Unit Estimates & Unmatched Count (`src/lib/basketEstimate.ts`, `src/components/BuddyView.tsx`, `src/lib/basketEstimate.test.ts`)**
   - **What:** Added `getDraftItemUnitPrice` and `unmatchedCount` to `computeDraftBasketEstimate` in `src/lib/basketEstimate.ts` and displayed live `From R...` per-item hints inside Step 2 basket rows in `src/components/BuddyView.tsx`.
   - **Why:** Gives shoppers immediate per-item price context while building their list before running the full 7-store comparison.
   - **Files:** `src/lib/basketEstimate.ts`, `src/components/BuddyView.tsx`, `src/lib/basketEstimate.test.ts`.

5. **Expanded Offline SA Barcode Directory & Strict HTTP Error Handling (`src/lib/barcode.ts`, `src/lib/barcode.test.ts`)**
   - **What:** Doubled `SA_BARCODE_DIRECTORY` from 12 to 24 everyday SA pantry/household EAN-13 staples (including Bokomo Weet-Bix, All Gold, Huletts, Nescafe, Oros, Five Roses, Baby Soft, and Simba), and fixed `fetchOpenFactsProduct` / `lookupBarcodeDetailed` so an OpenBeautyFacts `network-error` (e.g. HTTP 503) accurately returns `status: 'network-error'` instead of silently masquerading as `'not-found'`.
   - **Why:** Increases offline hit rates for common household scans and ensures shoppers get accurate retry prompts during transient network outages.
   - **Files:** `src/lib/barcode.ts`, `src/lib/barcode.test.ts`.

### Risks & Notes

- **Core Behavior Changes & How to Undo:**
  1. **Specials `content-visibility:auto` & memoized card:** Cards outside the viewport skip layout/paint work using `contain-intrinsic-size: auto 330px`. *Undo:* Remove `[content-visibility:auto] [contain-intrinsic-size:auto_330px]` on `<article>` inside `SpecialsProductCard` in `src/components/SpecialsView.tsx`.
  2. **Idle prefetch of secondary route chunks:** Downloads `BuddyView`, `SpecialsView`, `OrderView`, and `PantryMealBuddyView` in the background when online and `saveData !== true`. *Undo:* Remove the `shouldPrefetchSecondaryViews` idle effect in `src/App.tsx`.
  3. **OpenBeautyFacts non-2xx/timeout surfaces `'network-error'`:** Shows retry prompt instead of `'not-found'` when external lookup fails. *Undo:* Remove the `obfRes.kind === 'network-error'` branch in `src/lib/barcode.ts`.

## Round 3 — 2026-12-11

### What Changed & Why

1. **Cooperative Async Catalogue Indexing (`src/lib/matcher.ts`, `src/App.tsx`, `src/lib/matcherCompare.test.ts`)**
   - **What:** Added `buildIndexedRawProduct`, `indexCatalogueAsync`, and `indexSplitCatalogueAsync` (time-sliced with a ~10ms chunk budget via `setTimeout(resolve, 0)` and `isActive()` cancellation) and switched all 4 large-catalogue indexing paths inside `loadCatalogueData` in `src/App.tsx` to `await` non-blocking indexing.
   - **Why:** Prevents main-thread UI freezes on 2GB Android Go phones when indexing ~36,589 grocery specials without shipping a duplicate Web Worker bundle or cloning the catalogue twice in RAM.
   - **Files:** `src/lib/matcher.ts`, `src/App.tsx`, `src/lib/matcherCompare.test.ts`.

2. **One-Shot Specials Scroll Restoration (`src/lib/saShopper.ts`, `src/components/SpecialsView.tsx`, `src/lib/saShopper.test.ts`)**
   - **What:** Added `parseSavedScrollY` and `shouldRestoreSpecialsScroll` in `src/lib/saShopper.ts`, replaced the per-effect `let restored = false` variable in `SpecialsView.tsx` with a persistent `hasRestoredScrollRef`, waited until the full catalogue is loaded (`catalogueStatus === 'ready' || catalogueLength > 35`), and used a double `requestAnimationFrame` restore cleanly separated from the `scroll` listener.
   - **Why:** Stops `SpecialsView` from prematurely restoring scroll against the 35-item seed catalogue or re-scrolling whenever `catalogue.length` changes.
   - **Files:** `src/lib/saShopper.ts`, `src/components/SpecialsView.tsx`, `src/lib/saShopper.test.ts`.

3. **Mobile Quick-Search Placeholder Fit (`src/components/BuddyView.tsx`)**
   - **What:** Shortened the Step 2 quick single-item search placeholder from `"Search 1 item (e.g. 2l milk, bread, 30 eggs)"` to `"Search 1 item (e.g. 2l milk)"`.
   - **Why:** Prevents mid-word clipping on `390x844` mobile viewports next to the scan-barcode button.
   - **Files:** `src/components/BuddyView.tsx`.

4. **Harden Till-Slip Auto-Rotation (`src/lib/tillSlipPicker.ts`, `src/components/SignInScreen.tsx`, `src/lib/tillSlipPicker.test.ts`)**
   - **What:** Exported `TILL_SLIP_ROTATE_INTERVAL_MS` (`4500`), `wrapSlipPoolIndex`, and `shouldAutoRotateTillSlip` in `src/lib/tillSlipPicker.ts` and wired them into `SignInScreen.tsx` while preserving automatic rotation and pause rules (hover/focus, tab visibility, `prefers-reduced-motion`, and zero manual Next button).
   - **Why:** Replaces inline modulo arithmetic and timer checks with unit-tested helpers.
   - **Files:** `src/lib/tillSlipPicker.ts`, `src/components/SignInScreen.tsx`, `src/lib/tillSlipPicker.test.ts`.

5. **Structured Order Share Text & Regional Disclaimer (`src/lib/orderPdf.ts`, `src/components/OrderView.tsx`, `src/lib/orderPdf.test.ts`, `src/lib/format.test.ts`)**
   - **What:** Extracted `buildOrderShareText` in `src/lib/orderPdf.ts`, updated `handleShare` in `OrderView.tsx` to use it, and added formatting edge-case tests in `src/lib/format.test.ts`. Shared text groups items per store, includes `Estimated savings` only when strictly `> 0`, and appends `"Prices vary by store and province."`.
   - **Why:** Keeps shared lists consistent with loyalty/multi-buy order math and enforces the store/province price disclaimer on every share.
   - **Files:** `src/lib/orderPdf.ts`, `src/components/OrderView.tsx`, `src/lib/orderPdf.test.ts`, `src/lib/format.test.ts`.

### Risks & Notes

- **Core Behavior Changes & How to Undo:**
  1. **Async catalogue indexing on boot:** Large catalogues yield every ~10ms during indexing instead of blocking in one synchronous pass (keeping the 35-item seed usable while background indexing finishes). *Undo:* Replace `await indexSplitCatalogueAsync(...)` / `await indexCatalogueAsync(...)` calls in `src/App.tsx` (`loadCatalogueData`) with synchronous `indexSplitCatalogue` / `indexCatalogue`.
  2. **Specials scroll restoration waits for full catalogue:** Returning to Specials only restores saved scroll once the full catalogue is ready (`catalogueStatus === 'ready' || catalogueLength > 35`), instead of jumping on the 35-item seed. *Undo:* Remove `shouldRestoreSpecialsScroll` guard in `src/components/SpecialsView.tsx` and check `catalogue.length > 0`.
  3. **Quick single-item search placeholder shortened:** Now displays `"Search 1 item (e.g. 2l milk)"`. *Undo:* Restore `"Search 1 item (e.g. 2l milk, bread, 30 eggs)"` in `src/components/BuddyView.tsx`.
  4. **Shared Order text includes savings and store/province disclaimer:** Native share / clipboard text now adds `Estimated savings` (when `> 0`) and `"Prices vary by store and province."`. *Undo:* Inline the previous minimal string builder in `handleShare` inside `src/components/OrderView.tsx`.

## Round 2 — 2026-12-11

### What Changed & Why

1. **Inverted Token Index in Product Matcher (`src/lib/matcher.ts`)**
   - **What:** Added a `WeakMap`-cached token-to-index lookup (`getCatalogueTokenIndex`) for strict matching in `scoreCandidatesForQuery` whenever the catalogue has 64+ indexed products. Expanded `matcherCompare.test.ts` with multi-buy bundle threshold, smart budget step-down/downsize swap, and fuzzy typo correction (`'2l mlik'` → `'milk 2L'`) + unmatched preservation tests.
   - **Why:** Eliminates repeated full linear scans across ~36,589 products during shopping-list matching, budget smart-fill, and single-item searches while preserving identical candidate order and tie-breakers.
   - **Files:** `src/lib/matcher.ts`, `src/lib/matcherCompare.test.ts`.

2. **Instant Step 2 Running Basket Estimate (`src/lib/basketEstimate.ts`, `src/components/BuddyView.tsx`)**
   - **What:** Extracted pure draft-list helpers (`parseEntryToDraftItem`, `parseListTextToDraft`, `needsToDraft`, `draftToSearchString`, `formatDraftItemDisplay`, `buildDraftPriceMapFromLabels`, `computeDraftBasketEstimate`) into `src/lib/basketEstimate.ts` and split price lookup memoization (`draftPriceMap`, keyed by distinct item labels) from quantity math (`draftEstimate`) inside `BuddyView.tsx`. Added unit tests in `src/lib/basketEstimate.test.ts`.
   - **Why:** Makes `+` / `-` quantity changes on Step 2 instant ($O(N)$ instead of re-searching ~36,589 products per list item on every tap) and unit-tests multipack formatting (`6 × 1L`) cleanly.
   - **Files:** `src/lib/basketEstimate.ts`, `src/components/BuddyView.tsx`, `src/lib/basketEstimate.test.ts`.

3. **Pantry-to-Meal Top-Up Ingredient Stem Matching (`src/lib/localMealPlanner.ts`, `src/components/PantryMealBuddyView.tsx`)**
   - **What:** Added `INGREDIENT_STEM_RULES` and `isTopUpCoveredByPantry` in `localMealPlanner.ts` (replacing the broken first-word `candidate.split(' ')[0]` check that tested `'full'`, `'tastic'`, `'long'`, `'koo'`, and `'albany'` instead of generic ingredients like `'milk'`, `'rice'`, `'beans'`, and `'bread'`), covered `matchedGroups === 0` templates, and passed `catalogue` into `refineLocalMealPlan` in `PantryMealBuddyView.tsx`. Added TDD unit tests in `src/lib/localMealPlanner.test.ts`.
   - **Why:** Prevents the offline meal planner from recommending you buy branded staples (e.g. `Long Grain Rice 2kg` or `Full Cream Milk 2L`) you already have in your pantry.
   - **Files:** `src/lib/localMealPlanner.ts`, `src/components/PantryMealBuddyView.tsx`, `src/lib/localMealPlanner.test.ts`.

4. **Specials Auto-Pagination on Scroll (`src/components/SpecialsView.tsx`, `src/lib/saShopper.ts`)**
   - **What:** Added `getNextSpecialsLimit` in `src/lib/saShopper.ts` (tested in `src/lib/saShopper.test.ts`) and wired an `IntersectionObserver` (`rootMargin: '400px 0px'`) to the previously unused `loadMoreRef` sentinel in `SpecialsView.tsx`, keeping the accessible `"Load more specials"` button intact.
   - **Why:** Scrolling past the initial 48 Specials items automatically loads subsequent batches without requiring manual clicks on mobile or desktop.
   - **Files:** `src/lib/saShopper.ts`, `src/lib/saShopper.test.ts`, `src/components/SpecialsView.tsx`.

5. **Specials Card Accessibility & Retailer Link Guard (`src/components/SpecialsView.tsx`)**
   - **What:** Un-nested the external retailer `<a href={item.url}>` link from the card `<button>` inside `SpecialsView.tsx`, separating the image trigger `<button>`, store badge `<button>` + sibling external `<a>` (`min-h-[44px]`/`h-11 w-11` targets), and price/title `<button>`, and guarded external links with `/^https?:\/\//i.test(item.url)`.
   - **Why:** Fixes invalid nested `<button><a>` interactive HTML across Specials cards and guards against missing/non-HTTP product URLs while keeping visual layout intact.
   - **Files:** `src/components/SpecialsView.tsx`.

### Risks & Notes

- **Core Behavior Changes & How to Undo:**
  1. **Specials auto-loads more items while scrolling (`PAGE_SIZE = 48`):** Previously required tapping `"Load more specials"`. *Undo:* Remove the `IntersectionObserver` `useEffect` on `loadMoreRef` in `src/components/SpecialsView.tsx`.
  2. **Pantry generic ingredient matching skips branded top-ups:** If you want branded top-ups suggested even when a generic staple (e.g. `Rice`) is in your pantry, *Undo:* Replace `isTopUpCoveredByPantry` in `src/lib/localMealPlanner.ts` with the original `candidate.split(' ')[0]` check.
  3. **Specials card interactive split:** Store badge, image, and price/title each act as sibling `<button>` triggers alongside the external retailer `<a>` link. *Undo:* Restore the outer `<button>` wrapper around the card header in `src/components/SpecialsView.tsx`.

## Round 1 — 2026-12-11

### What Changed & Why

1. **Honest Savings Math & Accurate SAST (`Africa/Johannesburg`) Dates**
   - **What:** Added `computeOrderLineSaving` in `src/lib/matcher.ts` so order summary lines and exports only count genuine loyalty card, multi-buy, and combo savings (returning `0` on regular-priced items). Replaced UTC `.toISOString()` date defaults with `getJhbTodayIso` and `getJhbMonthKey` across `src/lib/format.ts`, `src/lib/orderPdf.ts`, `src/lib/insights.ts`, and `src/components/OrderView.tsx`.
   - **Why:** Complies with strict no-fabricated-savings rules and prevents off-by-one calendar day/month rollovers for South African shoppers between 00:00 and 01:59 SAST.
   - **Files:** `src/lib/format.ts`, `src/lib/matcher.ts`, `src/lib/orderPdf.ts`, `src/lib/insights.ts`, `src/components/OrderView.tsx`, `src/lib/orderPdf.test.ts`, `src/lib/insights.test.ts`.

2. **Lazy-Load Firebase & Barcode Scanner Modules**
   - **What:** Added `shouldBootstrapFirebaseOnBoot` in `src/lib/authHelpers.ts`, removed the eager top-level `void testConnection()` call in `src/lib/firebase.ts`, switched `src/App.tsx` to cached dynamic `loadFirebaseModule()` gated by user sign-in or account/sync entry (`?view=signin`, `?family=`, `tech`, profile/sync/feedback modals), and lazy-loaded `BarcodeScannerModal` inside `src/components/PantryMealBuddyView.tsx`.
   - **Why:** Eliminates the 554 KB Firebase chunk and the `DB_TIMEOUT` auth warning on initial guest boot, improving load speed on low-end phones without altering sign-in or Firestore sync functionality.
   - **Files:** `src/lib/authHelpers.ts`, `src/lib/firebase.ts`, `src/App.tsx`, `src/components/PantryMealBuddyView.tsx`, `src/lib/authHelpers.test.ts`.

3. **Mobile Chrome Budget (<15%) & Input Placeholder Sizing**
   - **What:** Changed the bottom `"Find Best Prices"` bar in `src/components/BuddyView.tsx` and the filter card in `src/components/SpecialsView.tsx` from mobile `sticky` to `sm:sticky`, made Step 2 quick-add staples single-row horizontal scroll on `< sm`, added a compact inline `"Compare prices →"` jump button on mobile Step 2, added `pr-4 scroll-px-2` to Specials chip scrollers, and shortened `specials_search_placeholder` in English and Afrikaans in `src/lib/i18n.ts` plus the Step 2 input placeholder.
   - **Why:** Keeps fixed/sticky chrome under 15% of the `390x844` viewport so grocery items aren't covered and placeholders don't clip mid-word on narrow phones.
   - **Files:** `src/components/BuddyView.tsx`, `src/components/SpecialsView.tsx`, `src/lib/i18n.ts`.

4. **Card Accessibility, Clean UI & CSS Deduplication**
   - **What:** Replaced `<div role="button">` wrapper cards in `src/components/BuddyView.tsx` Step 3 results with `<article>` containers holding separate `<button type="button">` card actions, `<a>` store links, and substitute buttons (eliminating nested interactive elements). Removed the decorative green status dot in `src/components/SignInScreen.tsx` and removed a duplicate `gbFadeSlideIn` keyframe block in `src/index.css`.
   - **Why:** Fixes invalid nested interactive HTML for screen readers/keyboard navigation and keeps the UI clean without status indicator dots.
   - **Files:** `src/components/BuddyView.tsx`, `src/components/SignInScreen.tsx`, `src/index.css`.

5. **Initial HTML SEO & Meta Alignment**
   - **What:** Synced default `<title>`, `meta[name="description"]`, `og:title`, `og:description`, `twitter:title`, and `twitter:description` in `index.html` with `VIEW_SEO_META.buddy` (`src/lib/seo.ts`), without modifying `SITE_ORIGIN`, `CANONICAL_ORIGIN`, or canonical URLs.
   - **Why:** Ensures crawlers and social share previews receive consistent metadata before client hydration.
   - **Files:** `index.html`, `src/lib/seo.test.ts`.

### Risks & Notes

- **Guest Firebase Deferral:** Unauthenticated guests browsing `buddy` or `specials` do not initialize Firebase Auth or Firestore until they open sign-in, profile, family sync, feedback, or tech cache. Signed-in users (`gb_user` in `localStorage`) and `?view=signin` / `?family=` entry URLs bootstrap Firebase immediately as before.
- **Core Behavior Changes & How to Undo:**
  1. **OrderView & Order PDF savings (`R0.00` when no card/multi-buy/combo discount applies):** Previously fell back to an estimated 10% (`calc.cost * 0.1`). *Undo:* In `src/lib/matcher.ts` (`computeOrderLineSaving`), return `Math.round(unitRegular * qty * 0.1 * 100) / 100` instead of `0` when all discounts are zero.
  2. **Mobile scrolling on `BuddyView` Step 2 & `SpecialsView`:** Filter card (`SpecialsView`) and bottom CTA bar (`BuddyView` Step 2) now scroll inline below `640px` (`sm:sticky`). *Undo:* Change `sm:sticky` back to `sticky` in `src/components/BuddyView.tsx` and `src/components/SpecialsView.tsx`.
  3. **Deferred guest Firebase boot:** Guests don't load `firebase.js` on landing. *Undo:* Return `true` unconditionally from `shouldBootstrapFirebaseOnBoot` in `src/lib/authHelpers.ts`.
