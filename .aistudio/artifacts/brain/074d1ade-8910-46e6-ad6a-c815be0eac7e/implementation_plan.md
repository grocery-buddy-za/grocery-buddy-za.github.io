# Bright Warm-Cream Login Screen & Optional Guest Entry

Restyle the full-screen login experience into a bright, friendly warm-cream welcome screen with flat-filled animated grocery artwork while removing the mandatory sign-in gate so shoppers can browse immediately as guests and sign in later whenever they choose.

## User Review & Critical Decisions

> [!IMPORTANT]
> Your three preferences from the design questions are locked into this plan, alongside two small UX edge-case defaults noted below for your review.

- **Confirmed Choice 1 — Guest Entry on Login Screen**: First-time visitors see a clear **"Continue as guest"** action directly below the sign-in controls on the login screen so they can enter the app immediately without creating an account.
- **Confirmed Choice 2 — Remember Guest Choice Across Visits**: Tapping **"Continue as guest"** persists the guest preference locally in browser storage so future visits skip the login gate automatically and open straight into the app.
- **Confirmed Choice 3 — Re-opening Sign-In Later**: Signed-out shoppers can open the full-screen login view anytime from both the **top header trigger** (a direct **"Sign in"** pill button alongside or inside the guest profile access) and inside the **Profile & Settings menu** account card.
- **Recommended Edge-Case Defaults**:
  - *Email Sign-In Link Return*: Even if a visitor previously chose guest mode, opening the app from a Firebase email sign-in link automatically surfaces the login screen to finish signing in without extra taps.
  - *Explicit Sign-Out*: If a signed-in user deliberately signs out, they return to the login screen (where they can either switch accounts or tap **"Continue as guest"** again).

---

## 1. Overview & Core Concept

- **What It Does**: Replaces the dark outline login screen with a welcoming, daylight-friendly South African pantry aesthetic (`#FBF8F1` warm cream, `#FFE3D0` peach glow, `#B8420F` rust, `#8B0A2E` crimson) and switches authentication from a hard blocker to an opt-in welcome step.
- **Target Audience / Persona**: South African grocery shoppers on mobile browsers or installed PWAs who often want to compare weekly specials at Checkers, Pick n Pay, and Shoprite right away before deciding to sync lists across devices.
- **Key Value**: Removes first-visit friction for casual browsers while preserving one-tap Google sign-in and passwordless email-link sign-in for multi-device cloud backup and family sharing.

---

## 2. User Experience & Visual Design

### Key User Flows

1. **First-Time Visit (Signed Out & No Guest Preference Stored)**
   - The shopper sees the full-screen, non-scrolling `100dvh` login screen respecting device safe areas.
   - Grocery items inside the basket pop in smoothly once on load while the gold `"R"` coins gently bob.
   - The shopper can either tap **"Continue with Google"**, enter an email for a sign-in link, tap **Terms / Privacy Policy** links, or tap **"Continue as guest"** to enter the main app immediately.
2. **Returning Guest Visit**
   - Because guest choice is saved locally, subsequent visits launch straight into the main shopping views without interrupting with the login screen.
3. **Signing In Later as a Guest**
   - In the top bar, signed-out guests have clear access to both open the **Profile & Settings menu** and jump directly to **"Sign in"**.
   - Inside **Profile & Settings**, the Account section offers a full **"Sign in with Google or Email"** action that launches the login screen (in addition to language, light/dark theme, data-saver, and install controls remaining fully usable as a guest).
4. **Completing Sign-In**
   - Signing in via Google popup or email link dismisses the login overlay, clears any temporary guest dismissal state, updates the header avatar/profile state, and enables cloud list sync.

### Visual Identity & Theme

- **Aesthetic Direction**: Warm, friendly, appetizing South African pantry editorial — sunlit cream paper paired with flat vector food illustration and soft layered warmth. Strictly **no pure black** anywhere on the login canvas (deep warm espresso `#2A1810` handles high-contrast dark text where needed).
- **Color Palette & Mood**:
  - *Canvas Background*: Warm cream `#FBF8F1` with a soft radial peach glow `#FFE3D0` centered behind the basket illustration.
  - *Wordmark & Headline*: Rust `#B8420F` for `"Grocery Buddy ZA"` and `"Shop smarter."`, paired with crimson `#8B0A2E` emphasis on `"Spend less."`.
  - *Supporting Copy & Legal Links*: Warm umber `#6B4A3A` (well above WCAG AA contrast on `#FBF8F1`).
  - *Interactive Controls*:
    - Google button: crisp white (`#FFFFFF`) full-width pill (`min-h-[48px]`) with a thin `#E7DCCB` border, soft warm shadow, multicolor Google mark, and warm espresso `#2A1810` label.
    - Email input: crisp white (`#FFFFFF`) rounded field (`min-h-[46px]`) with `#E7DCCB` border, `#2A1810` input text, and muted `#6B4A3A` placeholder.
    - Continue button: crimson `#8B0A2E` fill with `#FBF8F1` text and a lighter crimson hover state (`#A6103A`), meeting touch ergonomics (`min-h-[46px]`).
    - Guest button: clean tertiary pill/link button (`min-h-[44px]`) in `#6B4A3A` with warm `#B8420F` hover and subtle `#E7DCCB` outline or soft warm tint so it is easy to spot and tap with one thumb without competing against primary sign-in CTAs.
- **Typography & Hierarchy**:
  - `Fraunces` (fallback `Georgia, serif`) for the top brand lockup and large centered display headline (`clamp(1.65rem, 6.5vw, 2.5rem)`, tight `1.08` leading).
  - Clean sans-serif body typography for subline (`"Compare weekly specials across Checkers, Pick n Pay & Shoprite"`), buttons, status messages, and footer legal notice.
- **Flat Filled Basket Artwork (Inline SVG)**:
  - Rust `#B8420F` woven basket body and angled handles with warm subtle depth bands.
  - Golden bread loaf (`#E8B26A`) with warm baked score marks.
  - Clean white milk carton with soft cool-cream side shading and rust/crimson droplet emblem.
  - Bright orange (`#F39C34`) topped with a fresh green leaf.
  - Smooth cream eggs nestled at the rim.
  - Two gold `"R"` Rand coins (`#C79A3B` with crisp cream `"R"` letterforms).

### Interactive Feedback & Motion

- **CSS-Only Entrance & Ambient Loop**:
  - Grocery items inside the basket (bread, milk carton, orange, eggs) run a staggered, single-play pop-in animation on load (`transform` + `opacity` ease-out).
  - Both gold `"R"` coins animate with an asynchronous, gentle vertical bobbing loop (`3.4s` and `3.8s` `ease-in-out infinite`).
  - All custom keyframe animations are explicitly disabled under `@media (prefers-reduced-motion: reduce)` so sensitive users see a calm static illustration.
- **Auth State Feedback**:
  - Inline loading spinners during Google popup or email-link dispatch, clear `"Check <email> for your sign-in link."` status, warm high-contrast error messages on failure, and clickable **Terms** and **Privacy Policy** modals directly above the safe-area bottom inset.

---

## 3. Key Product Decisions & Trade-Offs

- **Decision 1 — Remembering Guest Mode in Persistent Local Storage**
  - *Chosen Approach*: Persist a simple flag in browser storage once a visitor clicks **"Continue as guest"**, and check both that flag and whether a pending email-link sign-in URL is active before deciding to display the full-screen login screen on startup.
  - *Why*: Matches user preference so returning guests are never nagged at launch, while ensuring passwordless email-link verification still completes seamlessly when returning from an inbox.
  - *Alternatives Considered*: Session-only state (`sessionStorage`) was skipped because it would re-prompt guests on every cold PWA launch.

- **Decision 2 — Opening the Full Login Screen from Header & Profile Menu**
  - *Chosen Approach*: Keep a compact **"Sign in"** action visible for guests in the top header bar alongside the **Profile** button, and update the Account card inside **Profile & Settings** so guests can open the full login screen (supporting both Google and email link sign-in) rather than being limited to a Google-only popup button.
  - *Why*: Gives guests an unmistakable one-tap path to sign in from either the top navigation bar or settings, and keeps email-link authentication reachable after dismissing the initial screen.
  - *Alternatives Considered*: Keeping only a Google popup button inside the profile drawer would have left email-link sign-in unreachable once a user chose guest mode.

- **Decision 3 — Preserving Existing Shell Modals While Login Screen Is Closed**
  - *Chosen Approach*: First-visit onboarding guides and mobile PWA install prompts remain suppressed whenever the full-screen login screen is actively displayed, and resume naturally once the user signs in or chooses **"Continue as guest"**.
  - *Why*: Prevents overlapping modals and keeps the login screen focused, uncluttered, and strictly non-scrolling on mobile viewports.

---

## 4. Technical Architecture & Data Strategy

### Architecture & Component Flow

```
┌──────────────────────────────────────────────────────────────────────┐
│                         Application Shell                            │
│                                                                      │
│  Reads: Auth User State + Local Guest Preference + Email Link URL    │
│                                                                      │
│  Should Show Login Screen?                                           │
│    = (no signed-in user AND guest preference not set)                │
│      OR explicit "Sign in" requested by user                         │
│      OR active passwordless email sign-in link in URL                │
└───────────────┬──────────────────────────────────┬───────────────────┘
                │ Show Login                       │ Enter App (User or Guest)
                ▼                                  ▼
┌───────────────────────────────┐    ┌─────────────────────────────────┐
│         Login Screen          │    │         Main Workspace          │
│                               │    │                                 │
│  • Header (Fraunces wordmark) │    │  ┌───────────────────────────┐  │
│  • Center (Peach glow + flat  │    │  │ Top Bar (Header)          │  │
│    filled basket SVG w/ CSS   │    │  │  • Signed out: [Sign in]  │  │
│    pop-in & coin bobbing)     │    │  │    + [Profile] button     │  │
│  • Google Sign-In Pill        │    │  │  • Signed in: Avatar pill │  │
│  • Email Link Form            │    │  └─────────────┬─────────────┘  │
│  • "Continue as guest" CTA    │    │                │ Opens          │
│  • Terms / Privacy Modals     │    │                ▼                │
│                               │    │  ┌───────────────────────────┐  │
│  On Auth Success:             │    │  │ Profile & Settings Sheet  │  │
│   -> Save user & close        │    │  │  • Guest Account Card:    │  │
│  On Guest Tap:                │    │  │    "Sign in" opens full   │  │
│   -> Save guest flag & close  │    │  │    Login Screen           │  │
└──────────────┬────────────────┘    │  │  • Language/Theme/Install │  │
               │                     │  └───────────────────────────┘  │
               ▼                     └─────────────────────────────────┘
┌───────────────────────────────┐
│     Firebase Auth Service     │
│  • Google Popup Sign-In       │
│  • Passwordless Email Links   │
└───────────────────────────────┘
```

### Data Model & State Transitions

- **Authentication & Guest State**:
  - *Signed-In User*: Synchronizes user identity to local session storage and unlocks cloud list sync.
  - *Guest Flag (`localStorage`)*: Boolean marker set when clicking **"Continue as guest"**; read at startup so future visits bypass the initial login screen. Automatically ignored whenever a user taps **"Sign in"** manually or opens a pending email sign-in link.
  - *Manual Login Overlay Flag*: Transient UI boolean toggled to `true` when tapping **"Sign in"** in the header or **Profile & Settings** modal, and cleared on sign-in completion or tapping **"Continue as guest"** / dismissing back to the app.

### Interactive Component & State Mapping

- **Login Screen**:
  - *Google button*: Triggers Firebase Google popup auth; disabled during pending Google or email requests; surfaces friendly formatted error notices if closed or blocked.
  - *Email form*: Validates email syntax, dispatches Firebase passwordless sign-in link (or completes verification if returning via email link), displays confirmation status or error inline without clearing input.
  - *Continue as guest button*: Saves guest preference locally, closes the login screen immediately, and drops the user straight into the main shopping experience.
  - *Terms & Privacy links*: Opens the existing legal modal directly over the login screen without losing form state.
- **Top Bar & Profile Menu (Guest State)**:
  - *Header "Sign in" trigger*: Visible when signed out so guests always see a single-tap entry point to open the login screen.
  - *Profile & Settings Account section*: Displays guest status with a button to open the full login screen (plus quick Google option if desired), closing the settings sheet cleanly as the login view opens.
