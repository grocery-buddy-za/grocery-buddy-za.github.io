<div align="center">
  <img src="public/og-preview.png" alt="Grocery Buddy ZA preview banner" width="760" />
</div>

# Grocery Buddy ZA

South African grocery budgeting app, multi-retailer specials comparator, pantry tracker, and meal planner built with **React 19**, **Vite**, **Tailwind CSS v4**, and **Node/Express**. Works offline-first as an installable **PWA** and runs seamlessly both on full-stack hosting (Cloud Run) and static **GitHub Pages**.

## Key Features

- **List Buddy & Cheapest Basket Split**: Compare weekly specials across **Checkers**, **Pick n Pay**, **Shoprite**, **SPAR**, **Woolworths**, **Makro**, **Dis-Chem**, and **Clicks**, view the cheapest multi-store split breakdown vs single-store totals, and fit items under a Rand budget.
- **Price History & Watchlist**: See real tracked price changes per product ("lowest in 25 days we've tracked", usual price, low/high) built from our own catalogue snapshots, and save key staples to your watchlist with an optional max Rand target. Run `npm run price-history` after each catalogue update to record the new prices.
- **Pantry & Barcode Scanner + Meal Planner**: Scan product barcodes (camera `BarcodeDetector` + offline SA EAN directory + Open Food Facts) directly into Pantry, and plan South African pantry-first meals with Gemini AI or the built-in offline SA planner on static hosts.
- **Shared Family Lists & Cross-Phone Sync**: Generate WhatsApp-ready family grocery links or sync lists and pantry across devices via Google Sign-In and portable transfer codes.
- **Monthly Spending & Savings Tracker**: Record completed shops and track monthly spend vs budget alongside cumulative Rand savings.
- **Multilingual & Accessible**: Switch live across all 11 written official South African languages (**English**, **Afrikaans**, **isiZulu**, **isiXhosa**, **Sepedi**, **Setswana**, **Sesotho**, **Xitsonga**, **siSwati**, **Tshivenda**, and **isiNdebele**), with WCAG AA high-contrast orange (`#C2410C`) light & dark themes and offline SVG item tiles.

## Local Development

**Prerequisites:** Node.js 20+

```bash
npm install --legacy-peer-deps
cp .env.example .env
# Add GEMINI_API_KEY in .env for server-side Gemini meal planning
npm run dev
```

Open `http://localhost:3000`.

### Production-Preview Check (Service Worker & Caching)

Before deploying changes that touch the service worker or image caching, test the built bundle locally:

```bash
npm run build
npm run preview
```

Open the preview URL in a fresh browser tab and verify that broken or cross-origin images are not added to any Cache Storage bucket.

## Deployment

- **GitHub Pages (Static Frontend):** Pushes to `main` run `.github/workflows/deploy.yml`, building `./dist` with offline Pantry-first meal planning, barcode lookup, GitHub Issue feedback reporting, and cross-phone portable sync links.
- **Cloud Run / Node Full-Stack (Recommended):** Set `GEMINI_API_KEY` and deploy using `Dockerfile` (`npm run build && npm start`) to enable Gemini AI meal generation (`/api/meal-plan`), cross-device Google account sync (`/api/account/state`), shared family codes (`/api/family-lists`), and server feedback logging (`/api/feedback`). Optional: set `VITE_API_BASE` during static builds to point GitHub Pages at your Cloud Run backend URL.

## Store Flyers & Promo Dates Convention

- **Multi-Flyer Rotation:** Whenever a retailer runs multiple active promotional leaflets simultaneously — especially **Shoprite** (e.g. *Christmas Favourites*, *Clover Dairy Cheese Savings*, *Cash & Carry Stokvel / Mid-Month / Weekend Rush*, and *LiquorShop Festive Savings*) — keep **all** distinct active flyers in `/api/store-catalogues` (`flyers[]`) and in the offline fallback `CATALOGUES` list so the store's flyer card automatically rotates through them (with pause-on-hover and manual previous/next/dot controls).
- **Extended Promo Dates:** On every catalogue sync, verify active and extended store flyer dates across all 8 supported retailers (`checkers`, `pnp`, `shoprite`, `spar`, `woolworths`, `makro`, `dischem`, `clicks`) and update each store's `validFrom` / `validUntil` in `public/catalogue.json` (plus per-item `validUntil` where provided) before running `npm run split-catalogue`.

## Catalogue update runbook

1. Update retailer items and `validFrom` / `validUntil` dates in `public/catalogue.json`, and bump its top-level `updated` date (`YYYY-MM-DD`).
2. Run `npm run verify-catalogue` to inspect item counts, expiry dates, and any sync errors before splitting.
3. Run `npm run split-catalogue` to regenerate `public/catalogue-index.json` and `public/catalogue-cat-*.json`. It refuses to run if the master looks stale or mismatched compared to the existing index; reconcile `public/catalogue.json` first (or pass `--force` only when intentionally overwriting the index).
4. Confirm with `npm run verify-catalogue --strict` (exits `1` on errors or shops expiring within 3 days / already expired).
5. Run `npm test` and check the **Catalogue health & expiry** table on `/metrics` (admin account) after deploy.

## Editing with AI Studio

- AI Studio must never modify `public/catalogue.json`, `public/catalogue-index.json`, or `public/catalogue-cat-*.json`. Data changes are made only through the merge and split scripts on the owner's PC.
- Screenshots and attachments must not be saved under `public/`.
- `package-lock.json` must only be changed by running `npm install`.

## Rebuilding the master catalogue

Use the **Rebuild master catalogue** workflow only when `public/catalogue.json` is stale or missing. Never run `npm run split-catalogue` from a rebuilt master (it renumbers product IDs). The real master lives on the owner's PC.
