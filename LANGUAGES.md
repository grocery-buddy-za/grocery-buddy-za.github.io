# Supported Languages in Grocery Buddy ZA

Grocery Buddy ZA supports all **11 official written languages of South Africa**, while keeping South African Rand (`R 1 250.50` / `R49.90`) formatting consistent across every language.

| Code | Language | Core Screens Coverage | Status |
| --- | --- | --- | --- |
| `en` | English (South Africa) | 100% | Verified primary |
| `af` | Afrikaans | 100% | Beta (machine-assisted translation) |
| `zu` | isiZulu | 100% | Beta (machine-assisted translation) |
| `xh` | isiXhosa | 100% | Beta (machine-assisted translation) |
| `nso` | Sepedi | 100% | Beta (machine-assisted translation) |
| `tn` | Setswana | 100% | Beta (machine-assisted translation) |
| `st` | Sesotho | 100% | Beta (machine-assisted translation) |
| `ts` | Xitsonga | 100% | Beta (machine-assisted translation) |
| `ss` | siSwati | 100% | Beta (machine-assisted translation) |
| `ve` | Tshivenda | 100% | Beta (machine-assisted translation) |
| `nr` | isiNdebele | 100% | Beta (machine-assisted translation) |

## Core Screens Covered at 100%

Every language in `src/lib/i18n.ts` covers 100% of user-facing strings for:
- `home` (main landing search, quick actions, cheapest summary, savings card, navigation)
- `sign-in` (flyer card benefits, Google CTA, guest mode, in-app browser fallback screen)
- `compare` (honest comparison qualifiers, unit-price sorting, card toggles, ProductSheet actions)
- `order` (active order, empty state, checkout checklist, monthly tracker)
- `pantry` (pantry list, barcode scan, AI Meal Plan Buddy)

## Quality Gate (`check:i18n`)

Run locally or in CI:

```bash
npm run check:i18n
```

`scripts/check-i18n.mjs` reports per-language and per-screen coverage and exits with status `1` if any core-screen string is missing or left untranslated in English in any of the 11 languages.

All non-English translations are clearly marked as **Beta** in the Profile & Settings language picker until reviewed by native speakers. Corrections from South African shoppers are welcome via the in-app feedback button.
