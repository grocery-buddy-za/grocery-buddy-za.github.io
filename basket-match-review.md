# Basket Index Match Review

Generated from `public/catalogue.json` (updated **2026-12-18**).

> **Review only:** This script NEVER modifies `src/data/basketIndexMapping.json`.
> Copy approved keys (`ean:...` when available, otherwise `key:<store>:<normalized-name>`) into `src/data/basketIndexMapping.json`, then run `npm run build-basket-index`.

## Candidate Coverage Summary

- **Grocery Branded (28 items):** checkers 28/28, pnp 28/28, shoprite 27/28, spar 28/28, woolworths 28/28
- **Grocery Store-Brand (28 items):** checkers 28/28, pnp 28/28, shoprite 27/28, spar 28/28, woolworths 28/28
- **Health & Baby Branded (4 items):** checkers 4/4, pnp 4/4, shoprite 4/4, spar 4/4, woolworths 3/4, makro 0/4, dischem 3/4, clicks 2/4

### Grocery Branded gaps
- cheddar-400g (missing: shoprite)

### Grocery Store-Brand gaps
- cheddar-400g (missing: shoprite)

## Grocery Basket (28 staples × 5 shops)

### Tier: Branded Basket

#### White bread (700g loaf) — `white-bread-700g`

- **Checkers** (current: `_(unmapped)_`)
  1. `ean:6001069311018` — Sunbake Thick Slice White Bread 700g | **R16.99** | size: 700g | size:700g, brand, has-ean
  2. `ean:6001253010178` — Albany Superior White Bread 700g | **R18.99** | size: 700g | size:700g, brand, has-ean
  3. `ean:6009629181064` — Blue Ribbon Classic White Bread 700g | **R20.99** | size: 700g | size:700g, brand, has-ean
- **Pick n Pay** (current: `_(unmapped)_`)
  1. `key:pnp:albany everyday white bread 700g` — Albany Everyday White Bread 700g | **R19.49** | size: 700g | size:700g, brand
  2. `key:pnp:albany everyday thick sliced white bread 700g` — Albany Everyday Thick Sliced White Bread 700g | **R19.49** | size: 700g | size:700g, brand
  3. `key:pnp:sasko more slices white bread 700g` — Sasko More Slices White Bread 700g | **R19.49** | size: 700g | size:700g, brand
- **Shoprite** (current: `_(unmapped)_`)
  1. `ean:6001069311018` — Sunbake Thick Slice White Bread 700g | **R18.99** (card: R16.99) | size: 700g | size:700g, brand, has-ean
  2. `ean:6001253010178` — Albany Superior White Bread 700g | **R18.99** | size: 700g | size:700g, brand, has-ean
  3. `ean:6009629181064` — Blue Ribbon Classic White Bread 700g | **R20.99** | size: 700g | size:700g, brand, has-ean
- **SPAR (SPAR2U app)** (current: `_(unmapped)_`)
  1. `key:spar:sasko more slices white bread 700g` — SASKO More Slices White Bread (700g) | **R17.99** | size: 700g | size:700g, brand
  2. `key:spar:sunbake thick slice white bread 700g` — Sunbake Thick Slice White Bread (700g) | **R17.99** | size: 700g | size:700g, brand
  3. `key:spar:albany superior white bread 700g` — Albany Superior White Bread (700g) | **R19.99** | size: 700g | size:700g, brand
- **Woolworths** (current: `_(unmapped)_`)
  1. `ean:6009226001468` — White Bread 700 g | **R34.99** | size: 700 g | size:700 g, woolworths-own-label, has-ean
  2. `ean:20018702` — White Thick Slice Bread 700 g | **R22.99** | size: 700 g | size:700 g, woolworths-own-label, has-ean
  3. `ean:20033897` — White Sandwich Bread 700 g | **R22.99** | size: 700 g | size:700 g, woolworths-own-label, has-ean

#### Brown bread (700g loaf) — `brown-bread-700g`

- **Checkers** (current: `_(unmapped)_`)
  1. `ean:6001253010185` — Albany Superior Brown Bread 700g | **R15.99** | size: 700g | size:700g, brand, has-ean
  2. `ean:6009518602533` — Albany Superior Thick Slice Brown Bread 700g | **R15.99** | size: 700g | size:700g, brand, has-ean
  3. `ean:6001069311063` — Sunbake Brown Bread 700g | **R16.99** | size: 700g | size:700g, brand, has-ean
- **Pick n Pay** (current: `_(unmapped)_`)
  1. `key:pnp:sasko premium sliced brown bread 700g` — Sasko Premium Sliced Brown Bread 700g | **R14.99** | size: 700g | size:700g, brand
  2. `key:pnp:sasko more slices brown bread 700g` — Sasko More Slices Brown Bread 700g | **R14.99** | size: 700g | size:700g, brand
  3. `key:pnp:albany superior sliced brown bread 700g` — Albany Superior Sliced Brown Bread 700g | **R17.49** | size: 700g | size:700g, brand
- **Shoprite** (current: `_(unmapped)_`)
  1. `ean:6001069311063` — Sunbake Brown Bread 700g | **R16.99** (card: R14.99) | size: 700g | size:700g, brand, has-ean
  2. `ean:6001253010185` — Albany Superior Brown Bread 700g | **R15.99** | size: 700g | size:700g, brand, has-ean
  3. `ean:6009518602533` — Albany Superior Thick Slice Brown Bread 700g | **R15.99** | size: 700g | size:700g, brand, has-ean
- **SPAR (SPAR2U app)** (current: `_(unmapped)_`)
  1. `key:spar:blue ribbon classic brown bread 700g` — Blue Ribbon Classic Brown Bread (700g) | **R15.99** | size: 700g | size:700g, brand
  2. `key:spar:sasko more slices brown bread 700g` — SASKO More Slices Brown Bread (700g) | **R16.99** | size: 700g | size:700g, brand
  3. `key:spar:sunbake brown bread 700g` — Sunbake Brown Bread (700g) | **R16.99** | size: 700g | size:700g, brand
- **Woolworths** (current: `_(unmapped)_`)
  1. `ean:6001009005168` — Thick Slice Brown Bread 700 g | **R20.99** | size: 700 g | size:700 g, woolworths-own-label, has-ean
  2. `ean:6009204921979` — High Fibre Wholewheat Brown Bread 700 g | **R28.99** | size: 700 g | size:700 g, woolworths-own-label, has-ean
  3. `ean:6001009031341` — Tante Anna Wholewheat Brown Bread 700 g | **R29.99** | size: 700 g | size:700 g, woolworths-own-label, has-ean

#### Full-cream fresh milk (2L bottle) — `full-cream-milk-2l`

- **Checkers** (current: `_(unmapped)_`)
  1. `ean:6001458000059` — Douglasdale Full Cream Milk 2L | **R29.99** | size: 2l | size:2l, brand, has-ean
  2. `ean:6001299016158` — Clover Fresh Full Cream Milk 2L | **R29.99** | size: 2l | size:2l, brand, has-ean
  3. `ean:6001224162240` — Crystal Valley Full Cream Milk 2L | **R28.99** | size: 2l | size:2l, store-brand, has-ean
- **Pick n Pay** (current: `_(unmapped)_`)
  1. `key:pnp:clover full cream milk fresh 2l` — Clover Full Cream Milk Fresh 2L | **R29.99** | size: 2l | size:2l, brand
  2. `key:pnp:fair cape ecofresh full cream milk 2l` — Fair Cape Ecofresh Full Cream Milk 2L | **R35.99** | size: 2l | size:2l, brand
  3. `key:pnp:clover ultra pasteurised fresh full cream milk 2l` — Clover Ultra Pasteurised Fresh Full Cream Milk 2L | **R29.99** | size: 2l | size:2l, brand
- **Shoprite** (current: `_(unmapped)_`)
  1. `ean:6001299000270` — Clover Fresh Full Cream Milk 2L | **R37.99** (card: R29.99) | size: 2l | size:2l, brand, has-ean
  2. `ean:6001458000059` — Douglasdale Full Cream Milk 2L | **R37.99** (card: R29.99) | size: 2l | size:2l, brand, has-ean
  3. `ean:6001391000086` — Orange Grove Fresh Full Cream Milk 2L | **R37.99** (card: R33.99) | size: 2l | size:2l, has-ean
- **SPAR (SPAR2U app)** (current: `_(unmapped)_`)
  1. `key:spar:clover fresh full cream milk 2l` — Clover Fresh Full Cream Milk (2L) | **R34.99** | size: 2l | size:2l, brand
  2. `key:spar:douglasdale full cream milk 2l` — Douglasdale Full Cream Milk (2L) | **R38.99** | size: 2l | size:2l, brand
  3. `key:spar:bosparadys full cream milk 2l` — Bosparadys Full Cream Milk (2L) | **R29.99** | size: 2l | size:2l, store-brand
- **Woolworths** (current: `_(unmapped)_`)
  1. `ean:20011697` — Fresh Full Cream Milk 2 L | **R38.99** | size: 2 l | size:2 l, woolworths-own-label, has-ean

#### Long-life full-cream milk (6 × 1L pack) — `long-life-milk-6x1l`

- **Checkers** (current: `_(unmapped)_`)
  1. `ean:6002100140598` — Parmalat Everfresh UHT Full Cream Milk 6 x 1L | **R129.99** | size: 6 x 1l | size:6 x 1l, brand, has-ean
  2. `ean:6001299020292` — Clover Ultra UHT Long Life Full Cream Milk Carton 6 x 1L | **R99.99** | size: 6 x 1l | size:6 x 1l, brand, has-ean
  3. `ean:6001299015205` — Clover UHT Process Full Cream Milk 6 x 1L | **R99.99** | size: 6 x 1l | size:6 x 1l, brand, has-ean
- **Pick n Pay** (current: `_(unmapped)_`)
  1. `key:pnp:clover ultra uht long life full cream milk 6 x 1l` — Clover Ultra UHT Long Life Full Cream Milk 6 x 1L | **R119.99** | size: 6 x 1l | size:6 x 1l, brand
  2. `key:pnp:clover uht full cream long life milk 6 x 1l` — Clover UHT Full Cream Long Life Milk 6 x 1L | **R190.00** | size: 6 x 1l | size:6 x 1l, brand
  3. `key:pnp:parmalat everfresh full cream long life milk 6 x 1l` — Parmalat Everfresh Full Cream Long Life Milk 6 x 1L | **R114.99** | size: 6 x 1l | size:6 x 1l, brand
- **Shoprite** (current: `_(unmapped)_`)
  1. `ean:6002100140598` — Parmalat Everfresh UHT Full Cream Milk 6 x 1L | **R124.99** (card: R94.99) | size: 6 x 1l | size:6 x 1l, brand, has-ean
  2. `ean:6001299025624` — Clover Ultra UHT Long Life Full Cream Milk Carton 6 x 1L | **R124.99** | size: 6 x 1l | size:6 x 1l, brand, has-ean
  3. `ean:6001001271097` — Ritebrand Long Life Full Cream Milk 6 x 1L | **R99.99** | size: 6 x 1l | size:6 x 1l, store-brand, has-ean
- **SPAR (SPAR2U app)** (current: `_(unmapped)_`)
  1. `key:spar:clover uht process full cream milk 6x1l` — Clover UHT Process Full Cream Milk (6x1L) | **R125.99** | size: 6x1l | size:6x1l, brand
  2. `key:spar:spar long life full cream milk 6x1l` — SPAR Long Life Full Cream Milk (6x1L) | **R89.99** | size: 6x1l | size:6x1l, store-brand
  3. `key:spar:dewfresh long life full cream milk 6x1l` — Dewfresh Long Life Full Cream Milk (6x1L) | **R124.99** | size: 6x1l | size:6x1l, store-brand
- **Woolworths** (current: `_(unmapped)_`)
  1. `ean:6009171091446` — Long Life Full Cream Milk 6 x 1 L | **R99.99** | size: 6 x 1 l | size:6 x 1 l, woolworths-own-label, has-ean

#### Large eggs (18 pack) — `eggs-18s`

- **Checkers** (current: `_(unmapped)_`)
  1. `ean:6001430001333` — Eggbert Large Eggs 18 Pack | **R59.99** | size: 18 pack | size:18 pack, brand, has-ean
- **Pick n Pay** (current: `_(unmapped)_`)
  1. `key:pnp:pnp white all grain eggs 18 pack` — PnP White All Grain Eggs 18 Pack | **R62.99** | size: 18 pack | size:18 pack, store-brand
  2. `key:pnp:pnp large eggs 18 pack` — PnP Large Eggs 18 Pack | **R64.99** | size: 18 pack | size:18 pack, store-brand
  3. `key:pnp:pnp live well free range large eggs 18 pack` — PnP Live Well Free Range Large Eggs 18 Pack | **R76.99** | size: 18 pack | size:18 pack, store-brand
- **Shoprite** (current: `_(unmapped)_`)
  1. `ean:60070715` — Fairacres Large Eggs 18 Pack | **R57.99** | size: 18 pack | size:18 pack, store-brand, has-ean
- **SPAR (SPAR2U app)** (current: `_(unmapped)_`)
  1. `key:spar:spar eggs large 18pk` — SPAR Eggs, Large (18pk) | **R64.99** | size: 18pk | size:18pk, store-brand
- **Woolworths** (current: `_(unmapped)_`)
  1. `ean:20068929` — Free Range Large Eggs 18 pk | **R91.99** | size: 18 pk | size:18 pk, woolworths-own-label, has-ean
  2. `ean:6009245269153` — Free Range Chilled Indigenous Mixed Size Eggs 18 pk | **R91.99** | size: 18 pk | size:18 pk, woolworths-own-label, has-ean
  3. `ean:6009226497094` — Free Range Large Chilled Eggs 18 pk | **R91.99** | size: 18 pk | size:18 pk, woolworths-own-label, has-ean

#### Super maize meal (5kg bag) — `maize-meal-5kg`

- **Checkers** (current: `_(unmapped)_`)
  1. `ean:6001571152161` — White Star Super Maize Meal 5kg | **R54.99** | size: 5kg | size:5kg, brand, has-ean
  2. `ean:6001069001735` — Tafelberg Super Maize Meal 5kg | **R54.99** | size: 5kg | size:5kg, brand, has-ean
  3. `ean:6001205050054` — Iwisa No. 1 Super Maize Meal 5kg | **R59.99** | size: 5kg | size:5kg, brand, has-ean
- **Pick n Pay** (current: `_(unmapped)_`)
  1. `key:pnp:white star super maize meal 5kg` — White Star Super Maize Meal 5kg | **R59.99** | size: 5kg | size:5kg, brand
  2. `key:pnp:iwisa super maize meal 5kg` — Iwisa Super Maize Meal 5kg | **R59.99** | size: 5kg | size:5kg, brand
  3. `key:pnp:ubuntu super maize meal 5kg` — Ubuntu Super Maize Meal 5kg | **R59.99** | size: 5kg | size:5kg
- **Shoprite** (current: `_(unmapped)_`)
  1. `ean:6001205050054` — Iwisa No. 1 Super Maize Meal 5kg | **R59.99** | size: 5kg | size:5kg, brand, has-ean
  2. `ean:6001571152161` — White Star Super Maize Meal 5kg | **R79.99** | size: 5kg | size:5kg, brand, has-ean
  3. `ean:6009622270574` — Super White Super Maize Meal 5kg | **R54.99** (card: R49.99) | size: 5kg | size:5kg, has-ean
- **SPAR (SPAR2U app)** (current: `_(unmapped)_`)
  1. `key:spar:iwisa no 1 super maize meal 5kg` — Iwisa No.1 Super Maize Meal (5kg) | **R49.99** | size: 5kg | size:5kg, brand
  2. `key:spar:white star super maize meal 5kg` — White Star Super Maize Meal (5kg) | **R72.99** | size: 5kg | size:5kg, brand
- **Woolworths** (current: `_(unmapped)_`)
  1. `ean:6001205051181` — Iwisa No 1 Super Maize Meal 5 kg | **R69.99** | size: 5 kg | size:5 kg, brand, has-ean
  2. `ean:6001571015602` — White Star Super Maize Meal 5 kg | **R79.99** | size: 5 kg | size:5 kg, brand, has-ean

#### White sugar (2.5kg bag) — `white-sugar-2-5kg`

- **Checkers** (current: `_(unmapped)_`)
  1. `ean:6001042000304` — Huletts White Sugar 2.5kg | **R59.99** | size: 2.5kg | size:2.5kg, brand, has-ean
  2. `ean:6001345000209` — Selati Pure White Sugar Bag 2.5kg | **R79.99** | size: 2.5kg | size:2.5kg, brand, has-ean
- **Pick n Pay** (current: `_(unmapped)_`)
  1. `key:pnp:huletts white sugar 2 5kg` — Huletts White Sugar 2.5kg | **R73.99** | size: 2.5kg | size:2.5kg, brand
  2. `key:pnp:selati white sugar 2 5kg` — Selati White Sugar 2.5kg | **R74.99** | size: 2.5kg | size:2.5kg, brand
  3. `key:pnp:no name white sugar 2 5kg` — No Name White Sugar 2.5kg | **R59.99** | size: 2.5kg | size:2.5kg, store-brand
- **Shoprite** (current: `_(unmapped)_`)
  1. `ean:6001345203129` — Selati Pure White Sugar Bag 2.5kg | **R79.99** | size: 2.5kg | size:2.5kg, brand, has-ean
  2. `ean:6001042000304` — Huletts White Sugar 2.5kg | **R164.00** | size: 2.5kg | size:2.5kg, brand, has-ean | **CHECK OUTLIER (>2.1× median ~R72.99)**
- **SPAR (SPAR2U app)** (current: `_(unmapped)_`)
  1. `key:spar:huletts white sugar 2 5kg` — Huletts White Sugar (2.5kg) | **R74.99** | size: 2.5kg | size:2.5kg, brand
  2. `key:spar:selati pure white sugar 2 5kg` — Selati Pure White Sugar (2.5kg) | **R78.99** | size: 2.5kg | size:2.5kg, brand
  3. `key:spar:spar refined white sugar 2 5kg` — SPAR Refined White Sugar (2.5kg) | **R77.99** | size: 2.5kg | size:2.5kg, store-brand
- **Woolworths** (current: `_(unmapped)_`)
  1. `ean:6001345000209` — Selati White Sugar 2.5 kg | **R69.99** | size: 2.5 kg | size:2.5 kg, brand, has-ean
  2. `ean:20003272` — White Sugar 2.5 kg | **R61.99** | size: 2.5 kg | size:2.5 kg, woolworths-own-label, has-ean

#### Sunflower cooking oil (2L bottle) — `cooking-oil-2l`

- **Checkers** (current: `_(unmapped)_`)
  1. `ean:6001582051132` — Excella Sunflower Oil 2L | **R94.99** | size: 2l | size:2l, brand, has-ean
  2. `ean:6001565010392` — Sunfoil Pure Sunflower Seed Oil 2L | **R94.99** | size: 2l | size:2l, brand, has-ean
  3. `ean:6001001311885` — Checkers Housebrand Sunflower Seed Oil 2L | **R87.99** | size: 2l | size:2l, store-brand, has-ean
- **Pick n Pay** (current: `_(unmapped)_`)
  1. `key:pnp:d lite cooking oil 2l` — D'Lite Cooking Oil 2l | **R79.99** | size: 2l | size:2l, brand
  2. `key:pnp:sunfoil sunflower oil 2l` — Sunfoil Sunflower Oil 2L | **R84.99** | size: 2l | size:2l, brand
  3. `key:pnp:excella sunflower oil 2l` — Excella Sunflower Oil 2l | **R89.99** | size: 2l | size:2l, brand
- **Shoprite** (current: `_(unmapped)_`)
  1. `ean:6001565009037` — D'Lite Pure Cooking Oil 2L | **R79.99** | size: 2l | size:2l, brand, has-ean
  2. `ean:6001582051132` — Excella Sunflower Oil 2L | **R89.99** | size: 2l | size:2l, brand, has-ean
  3. `ean:6001565010392` — Sunfoil Pure Sunflower Seed Oil 2L | **R94.99** (card: R74.99) | size: 2l | size:2l, brand, has-ean
- **SPAR (SPAR2U app)** (current: `_(unmapped)_`)
  1. `key:spar:excella sunflower oil 2l` — Excella Sunflower Oil (2L) | **R92.99** | size: 2l | size:2l, brand
  2. `key:spar:pan cooking oil 2l` — Pan Cooking Oil (2L) | **R76.99** | size: 2l | size:2l
  3. `key:spar:b well omega 3 cooking oil blend 2l` — B-well Omega 3 Cooking Oil Blend (2L) | **R87.99** | size: 2l | size:2l
- **Woolworths** (current: `_(unmapped)_`)
  1. `ean:20123680` — Sunflower Oil 2 L | **R71.99** | size: 2 l | size:2 l, woolworths-own-label, has-ean

#### Parboiled long-grain rice (2kg bag) — `rice-2kg`

- **Checkers** (current: `_(unmapped)_`)
  1. `ean:6001231000191` — Tastic Long Grain Parboiled White Rice 2kg | **R34.99** | size: 2kg | size:2kg, brand, has-ean
  2. `ean:6001168042127` — Spekko Long Grain Parboiled White Rice 2kg | **R45.99** | size: 2kg | size:2kg, brand, has-ean
  3. `ean:6001571152888` — Spekko Long Grain White Rice 2kg | **R45.99** | size: 2kg | size:2kg, brand, has-ean
- **Pick n Pay** (current: `_(unmapped)_`)
  1. `key:pnp:spekko rice parboiled 2kg` — Spekko Rice Parboiled 2kg | **R39.99** | size: 2kg | size:2kg, brand
  2. `key:pnp:tastic rice 2kg` — Tastic Rice 2kg | **R56.00** | size: 2kg | size:2kg, brand
  3. `key:pnp:spekko long grain white rice 2kg` — Spekko Long Grain White Rice 2kg | **R39.99** | size: 2kg | size:2kg, brand
- **Shoprite** (current: `_(unmapped)_`)
  1. `ean:6001231000191` — Tastic Long Grain Parboiled White Rice 2kg | **R44.99** (card: R34.99) | size: 2kg | size:2kg, brand, has-ean
  2. `ean:6001571152888` — Spekko Long Grain White Rice 2kg | **R45.99** | size: 2kg | size:2kg, brand, has-ean
  3. `ean:6001231002409` — Tastic Soft & Absorbing Long Grain White Rice 2kg | **R44.99** (card: R34.99) | size: 2kg | size:2kg, brand, has-ean
- **SPAR (SPAR2U app)** (current: `_(unmapped)_`)
  1. `key:spar:tastic long grain parboiled white rice 2kg` — Tastic Long Grain Parboiled White Rice (2kg) | **R32.99** | size: 2kg | size:2kg, brand
  2. `key:spar:spekko long grain parboiled white rice 2kg` — Spekko Long Grain Parboiled White Rice (2kg) | **R39.99** | size: 2kg | size:2kg, brand
  3. `key:spar:tastic soft absorbing long grain white rice 2kg` — Tastic Soft & Absorbing Long Grain White Rice (2kg) | **R32.99** | size: 2kg | size:2kg, brand
- **Woolworths** (current: `_(unmapped)_`)
  1. `ean:6001231000191` — Tastic Parboiled Rice 2 kg | **R44.99** | size: 2 kg | size:2 kg, brand, has-ean
  2. `ean:6001168042028` — Spekko Long Grain Parboiled White Rice 2 kg | **R44.99** | size: 2 kg | size:2 kg, brand, has-ean
  3. `ean:6001231000788` — Aunt Caroline Long Grain Parboiled Rice 2 kg | **R44.99** | size: 2 kg | size:2 kg, brand, has-ean

#### Cake wheat flour (2.5kg bag) — `cake-flour-2-5kg`

- **Checkers** (current: `_(unmapped)_`)
  1. `ean:6001205102562` — Snowflake Cake Wheat Flour 2.5kg | **R32.99** | size: 2.5kg | size:2.5kg, brand, has-ean
  2. `ean:6001256000770` — Golden Cloud Cake Wheat Flour 2.5kg | **R44.99** | size: 2.5kg | size:2.5kg, brand, has-ean
  3. `ean:6001571010409` — SASKO Cake Wheat Flour Bag 2.5kg | **R46.99** | size: 2.5kg | size:2.5kg, brand, has-ean
- **Pick n Pay** (current: `_(unmapped)_`)
  1. `key:pnp:snowflake cake flour 2 5kg` — Snowflake Cake Flour 2.5kg | **R41.99** | size: 2.5kg | size:2.5kg, brand
  2. `key:pnp:sasko cake wheat flour 2 5kg` — Sasko Cake Wheat Flour 2.5kg | **R32.99** | size: 2.5kg | size:2.5kg, brand
  3. `key:pnp:golden cloud cake wheat flour 2 5kg` — Golden Cloud Cake Wheat Flour 2.5kg | **R41.99** | size: 2.5kg | size:2.5kg, brand
- **Shoprite** (current: `_(unmapped)_`)
  1. `ean:6001205102562` — Snowflake Cake Wheat Flour 2.5kg | **R41.99** (card: R32.99) | size: 2.5kg | size:2.5kg, brand, has-ean
  2. `ean:6001256000770` — Golden Cloud Cake Wheat Flour 2.5kg | **R44.99** | size: 2.5kg | size:2.5kg, brand, has-ean
  3. `ean:6001571010409` — SASKO Cake Wheat Flour Bag 2.5kg | **R45.99** | size: 2.5kg | size:2.5kg, brand, has-ean
- **SPAR (SPAR2U app)** (current: `_(unmapped)_`)
  1. `key:spar:snowflake cake wheat flour 2 5kg` — Snowflake Cake Wheat Flour (2.5kg) | **R36.99** | size: 2.5kg | size:2.5kg, brand
  2. `key:spar:sasko cake wheat flour 2 5kg` — SASKO Cake Wheat Flour (2.5kg) | **R44.99** | size: 2.5kg | size:2.5kg, brand
  3. `key:spar:golden cloud wheat flour cake 2 5kg` — Golden Cloud Wheat Flour, Cake (2.5kg) | **R44.99** | size: 2.5kg | size:2.5kg, brand
- **Woolworths** (current: `_(unmapped)_`)
  1. `ean:6001205102562` — Snowflake Cake Wheat Flour 2.5 kg | **R41.99** | size: 2.5 kg | size:2.5 kg, brand, has-ean

#### Tagless black tea bags (100 tea bags) — `tea-bags-100s`

- **Checkers** (current: `_(unmapped)_`)
  1. `ean:8720608603275` — Glen African Blend Tea Bags 100 Pack | **R39.99** | size: 100 pack | size:100 pack, brand, has-ean
  2. `ean:6001156232257` — Trinco Black Tea Blend Tea Bags 100 Pack | **R39.99** | size: 100 pack | size:100 pack, brand, has-ean
  3. `ean:6001089120843` — Joko Strong Quality Teabags 100 Pack | **R54.99** | size: 100 pack | size:100 pack, brand, has-ean
- **Pick n Pay** (current: `_(unmapped)_`)
  1. `key:pnp:trinco tea bags pouch tagless 100 pack` — Trinco Tea Bags Pouch Tagless 100 Pack | **R39.99** | size: 100 pack | size:100 pack, brand
  2. `key:pnp:glen black tea tagless tea bags 100 pack` — Glen Black Tea Tagless Tea Bags 100 Pack | **R39.99** | size: 100 pack | size:100 pack, brand
  3. `key:pnp:joko regular tagless tea bags 100 pack` — Joko Regular Tagless Tea Bags 100 Pack | **R49.99** | size: 100 pack | size:100 pack, brand
- **Shoprite** (current: `_(unmapped)_`)
  1. `ean:6001089121772` — Glen African Blend Tea Bags 100 Pack | **R39.99** | size: 100 pack | size:100 pack, brand, has-ean
  2. `ean:6001156232257` — Trinco Black Tea Blend Tea Bags 100 Pack | **R99.00** | size: 100 pack | size:100 pack, brand, has-ean | **CHECK OUTLIER (>2.1× median ~R32.99)**
  3. `ean:6006822000116` — Tea Time Tea Blend Tagless Teabags 100 Pack | **R29.99** (card: R27.99) | size: 100 pack | size:100 pack, has-ean
- **SPAR (SPAR2U app)** (current: `_(unmapped)_`)
  1. `key:spar:trinco black tea blend tea bags 100pk` — Trinco Black Tea Blend Tea Bags (100pk) | **R39.99** | size: 100pk | size:100pk, brand
  2. `key:spar:joko african blend teabags 100pk` — Joko African Blend Teabags (100pk) | **R54.99** | size: 100pk | size:100pk, brand
  3. `key:spar:five roses ceylon blend tagged tea bags 100pk` — Five Roses Ceylon Blend Tagged Tea Bags (100pk) | **R139.99** | size: 100pk | size:100pk, brand | **CHECK OUTLIER (>2.1× median ~R32.99)**
- **Woolworths** (current: `_(unmapped)_`)
  1. `ean:6001089120843` — Joko Tagless Tea Bags 100 pk | **R65.99** | size: 100 pk | size:100 pk, brand, has-ean
  2. `ean:6001156592016` — Five Roses Smooth Ceylon Blend Tagged Tea Bags 100 pk | **R134.99** | size: 100 pk | size:100 pk, brand, has-ean | **CHECK OUTLIER (>2.1× median ~R32.99)**
  3. `ean:6009101265794` — One Cup Tagless Black Tea Bags 100 pk | **R45.99** | size: 100 pk | size:100 pk, woolworths-own-label, has-ean

#### Instant coffee (200g jar/pouch) — `instant-coffee-200g`

- **Checkers** (current: `_(unmapped)_`)
  1. `ean:8711000055175` — Douwe Egberts Pure Gold Instant Coffee 200g | **R169.99** | size: 200g | size:200g, brand, has-ean
  2. `ean:8711000262948` — Douwe Egberts Brazil Instant Coffee 200g | **R169.99** | size: 200g | size:200g, brand, has-ean
  3. `ean:8714599200537` — Jacobs Gold Freeze Dried Instant Coffee 200g | **R209.99** | size: 200g | size:200g, brand, has-ean
- **Pick n Pay** (current: `_(unmapped)_`)
  1. `key:pnp:frisco original instant coffee refill 200g` — Frisco Original Instant Coffee Refill 200g | **R64.99** | size: 200g | size:200g, brand
  2. `key:pnp:frisco instant coffee granules pouch 200g` — Frisco Instant Coffee Granules Pouch 200g | **R64.99** | size: 200g | size:200g, brand
  3. `key:pnp:nescafe classic crema instant coffee 200g` — Nescafe Classic Crema Instant Coffee 200g | **R119.99** | size: 200g | size:200g, brand
- **Shoprite** (current: `_(unmapped)_`)
  1. `ean:8714599200537` — Jacobs Gold Freeze Dried Instant Coffee 200g | **R209.99** | size: 200g | size:200g, brand, has-ean
  2. `ean:8711000055175` — Douwe Egberts Pure Gold Instant Coffee 200g | **R249.99** | size: 200g | size:200g, brand, has-ean
  3. `ean:6009702441078` — Frisco Original Instant Coffee & Chicory Pouch 200g | **R64.99** (card: R52.99) | size: 200g | size:200g, brand, has-ean
- **SPAR (SPAR2U app)** (current: `_(unmapped)_`)
  1. `key:spar:frisco original instant coffee chicory 200g` — Frisco Original Instant Coffee & Chicory (200g) | **R67.99** | size: 200g | size:200g, brand
  2. `key:spar:jacobs origins 100 freeze dried instant coffee latin america 200g` — Jacobs Origins 100% Freeze Dried Instant Coffee, Latin America (200g) | **R179.99** | size: 200g | size:200g, brand
  3. `key:spar:jacobs origins freeze dried instant coffee southeast asia 200g` — Jacobs Origins Freeze Dried Instant Coffee, Southeast Asia (200g) | **R179.99** | size: 200g | size:200g, brand
- **Woolworths** (current: `_(unmapped)_`)
  1. `ean:7613033677724` — Nescafé Classic Instant Coffee 200 g | **R149.99** | size: 200 g | size:200 g, brand, has-ean
  2. `ean:7613036412704` — Nescafé Espresso Instant Coffee 200 g | **R149.99** | size: 200 g | size:200 g, brand, has-ean
  3. `ean:7613033745843` — Nescafé Gold Instant Coffee 200 g | **R149.99** | size: 200 g | size:200 g, brand, has-ean

#### Baked beans in tomato sauce (400g/410g tin) — `baked-beans-410g`

- **Checkers** (current: `_(unmapped)_`)
  1. `ean:5000232822222` — KOO Baked Beans in Tomato Sauce 400g | **R16.99** | size: 400g | size:400g, brand, has-ean
  2. `ean:6005044000379` — Rhodes Quality Baked Beans in Tomato Sauce 400g | **R15.99** | size: 400g | size:400g, brand, has-ean
  3. `ean:6001001006330` — Pot O' Gold Baked Beans In Tomato Sauce 410g | **R27.00** | size: 410g | size:410g, has-ean
- **Pick n Pay** (current: `_(unmapped)_`)
  1. `key:pnp:dursots baked beans in tomato sauce 410g` — Dursots Baked Beans in Tomato Sauce 410g | **R12.99** | size: 410g | size:410g, brand
  2. `key:pnp:koo baked beans in tomato sauce 400g` — Koo Baked Beans In Tomato Sauce 400g | **R32.00** | size: 400g | size:400g, brand
  3. `key:pnp:rhodes quality baked beans in tomato sauce 400g` — Rhodes Quality Baked Beans In Tomato Sauce 400g | **R15.99** | size: 400g | size:400g, brand
- **Shoprite** (current: `_(unmapped)_`)
  1. `ean:6001115004611` — Lucky Star Baked Beans in Tomato Sauce 410g | **R16.99** | size: 410g | size:410g, brand, has-ean
  2. `ean:6005044000379` — Rhodes Quality Baked Beans in Tomato Sauce 400g | **R15.99** | size: 400g | size:400g, brand, has-ean
  3. `ean:6005044006227` — Rhodes Quality Baked Beans in Braai Sauce 400g | **R22.99** (card: R15.99) | size: 400g | size:400g, brand, has-ean
- **SPAR (SPAR2U app)** (current: `_(unmapped)_`)
  1. `key:spar:dursots baked beans in tomato sauce 410g` — Dursots Baked Beans in Tomato Sauce (410g) | **R15.49** | size: 410g | size:410g, brand
  2. `key:spar:koo baked beans in tomato sauce 400g` — KOO Baked Beans in Tomato Sauce (400g) | **R15.99** | size: 400g | size:400g, brand
  3. `key:spar:koo lite baked beans in tomato sauce 410g` — KOO Lite Baked Beans in Tomato Sauce (410g) | **R21.99** | size: 410g | size:410g, brand
- **Woolworths** (current: `_(unmapped)_`)
  1. `ean:6009522310363` — Koo Baked Beans in Tomato Sauce 400 g | **R17.99** | size: 400 g | size:400 g, brand, has-ean
  2. `ean:20002480` — Baked Beans in Tomato Sauce 400 g | **R58.00** | size: 400 g | size:400 g, woolworths-own-label, has-ean | **CHECK OUTLIER (>2.1× median ~R15.49)**

#### Pasta (macaroni/spaghetti) (500g pack) — `pasta-500g`

- **Checkers** (current: `_(unmapped)_`)
  1. `ean:6001277000322` — Fatti's & Moni's Spaghetti Pasta 500g | **R19.99** | size: 500g | size:500g, brand, has-ean
  2. `ean:6001277200012` — Fatti's & Moni's Macaroni Pasta 500g | **R19.99** | size: 500g | size:500g, brand, has-ean
  3. `ean:6001277216365` — Fatti's & Moni's Fusilli Pasta Screws 500g | **R30.00** | size: 500g | size:500g, brand, has-ean
- **Pick n Pay** (current: `_(unmapped)_`)
  1. `key:pnp:fatti s moni s pasta quills 500g` — Fatti's & Moni's Pasta Quills 500g | **R29.99** | size: 500g | size:500g, brand
  2. `key:pnp:fatti s moni s elbow macaroni 500g` — Fatti's & Moni's Elbow Macaroni 500g | **R29.99** | size: 500g | size:500g, brand
  3. `key:pnp:fatti s moni s pasta shells 500g` — Fatti's & Moni's Pasta Shells 500g | **R29.99** | size: 500g | size:500g, brand
- **Shoprite** (current: `_(unmapped)_`)
  1. `ean:6001277215474` — Fatti's & Moni's Elbow Macaroni 500g | **R30.00** | size: 500g | size:500g, brand, has-ean
  2. `ean:6001277204195` — Fatti's & Moni's Spaghetti Pasta 500g | **R30.00** | size: 500g | size:500g, brand, has-ean
  3. `ean:6001277200012` — Fatti's & Moni's Macaroni Pasta 500g | **R30.00** | size: 500g | size:500g, brand, has-ean
- **SPAR (SPAR2U app)** (current: `_(unmapped)_`)
  1. `key:spar:polana macaroni pasta 500g` — Polana Macaroni Pasta (500g) | **R16.99** | size: 500g | size:500g, brand
  2. `key:spar:polana pasta spaghetti 500g` — Polana Pasta, Spaghetti (500g) | **R16.99** | size: 500g | size:500g, brand
  3. `key:spar:polana elbows pasta 500g` — Polana Elbows Pasta (500g) | **R16.99** | size: 500g | size:500g, brand
- **Woolworths** (current: `_(unmapped)_`)
  1. `ean:6009223182665` — Whole Wheat Penne 500 g | **R47.99** | size: 500 g | size:500 g, woolworths-own-label, has-ean
  2. `ean:6009189404979` — Whole Wheat Spaghetti 500 g | **R47.99** | size: 500 g | size:500 g, woolworths-own-label, has-ean
  3. `ean:20074579` — Fusilli Pasta 500 g | **R49.99** | size: 500 g | size:500 g, woolworths-own-label, has-ean

#### Smooth peanut butter (400g jar) — `peanut-butter-400g`

- **Checkers** (current: `_(unmapped)_`)
  1. `ean:6006081001220` — Thokoman Smooth Peanut Butter 400g | **R39.99** | size: 400g | size:400g, brand, has-ean
  2. `ean:6001069033538` — Yum Yum Smooth Peanut Butter 400g | **R52.99** | size: 400g | size:400g, brand, has-ean
  3. `ean:6001069033552` — Yum Yum Ultra Creamy Peanut Butter 400g | **R52.99** | size: 400g | size:400g, brand, has-ean
- **Pick n Pay** (current: `_(unmapped)_`)
  1. `key:pnp:black cat smooth peanut butter 400g` — Black Cat Smooth Peanut Butter 400g | **R36.99** | size: 400g | size:400g, brand
  2. `key:pnp:black cat creamia smooth peanut butter 400g` — Black Cat Creamia Smooth Peanut Butter 400g | **R42.99** | size: 400g | size:400g, brand
  3. `key:pnp:thokoman smooth peanut butter 400g` — Thokoman Smooth Peanut Butter 400g | **R44.99** | size: 400g | size:400g, brand
- **Shoprite** (current: `_(unmapped)_`)
  1. `ean:6001069033538` — Yum Yum Smooth Peanut Butter 400g | **R52.99** | size: 400g | size:400g, brand, has-ean
  2. `ean:6001069033552` — Yum Yum Ultra Creamy Peanut Butter 400g | **R52.99** | size: 400g | size:400g, brand, has-ean
  3. `ean:60054715` — Black Cat Smooth Peanut Butter 400g | **R54.99** | size: 400g | size:400g, brand, has-ean
- **SPAR (SPAR2U app)** (current: `_(unmapped)_`)
  1. `key:spar:yum yum peanut butter ultra creamy 400g` — Yum Yum Peanut Butter, Ultra Creamy (400g) | **R52.99** | size: 400g | size:400g, brand
  2. `key:spar:yum yum double crunch peanut butter 400g` — Yum Yum Double Crunch Peanut Butter (400g) | **R52.99** | size: 400g | size:400g, brand
  3. `key:spar:yum yum smooth peanut butter 400g` — Yum Yum Smooth Peanut Butter (400g) | **R52.99** | size: 400g | size:400g, brand
- **Woolworths** (current: `_(unmapped)_`)
  1. `ean:6009522300623` — Black Cat Smooth Peanut Butter 400 g | **R54.99** | size: 400 g | size:400 g, brand, has-ean
  2. `ean:6009522300647` — Black Cat No Added Sugar and Salt Smooth Peanut Butter 400 g | **R54.99** | size: 400 g | size:400 g, brand, has-ean
  3. `ean:20026660` — Smooth Peanut Butter 400 g | **R54.99** | size: 400 g | size:400 g, woolworths-own-label, has-ean

#### Margarine / brick spread (500g brick/tub) — `margarine-500g`

- **Checkers** (current: `_(unmapped)_`)
  1. `ean:6009710390580` — Rama 37% Fat Spread for Bread Brick 500g | **R22.99** | size: 500g | size:500g, brand, has-ean
  2. `ean:6001250015008` — Sunshine D Original Margarine Brick 500g | **R26.99** | size: 500g | size:500g, brand, has-ean
  3. `ean:6001087350891` — Rama 37% Fat Spread for Bread 500g | **R32.99** | size: 500g | size:500g, brand, has-ean
- **Pick n Pay** (current: `_(unmapped)_`)
  1. `key:pnp:rama 37 fat spread for bread 500g` — Rama 37% Fat Spread For Bread 500g | **R18.99** | size: 500g | size:500g, brand
  2. `key:pnp:blossom regular margarine 500g` — Blossom Regular Margarine 500g | **R22.99** | size: 500g | size:500g, brand
  3. `key:pnp:sunshine d original margarine brick 500g` — Sunshine D Original Margarine Brick 500g | **R26.99** | size: 500g | size:500g, brand
- **Shoprite** (current: `_(unmapped)_`)
  1. `ean:6001087373814` — Rama 37% Fat Spread for Bread Brick 500g | **R22.99** | size: 500g | size:500g, brand, has-ean
  2. `ean:6001250015008` — Sunshine D Original Margarine Brick 500g | **R26.99** | size: 500g | size:500g, brand, has-ean
  3. `ean:6001087015424` — Rama Original 70% Fat Spread 500g | **R34.99** (card: R27.99) | size: 500g | size:500g, brand, has-ean
- **SPAR (SPAR2U app)** (current: `_(unmapped)_`)
  1. `key:spar:rama 37 fat spread for bread 500g` — Rama 37% Fat Spread for Bread (500g) | **R21.99** | size: 500g | size:500g, brand
  2. `key:spar:sunshine d original margarine brick 500g` — Sunshine D Original Margarine Brick (500g) | **R27.99** | size: 500g | size:500g, brand
  3. `key:spar:rama original 70 fat spread 500g` — Rama Original 70% Fat Spread (500g) | **R29.99** | size: 500g | size:500g, brand
- **Woolworths** (current: `_(unmapped)_`)
  1. `ean:6009710390566` — Rama Spread 500 g | **R32.99** | size: 500 g | size:500 g, brand, has-ean
  2. `ean:6009710390184` — Rama Original 500 g | **R36.99** | size: 500 g | size:500 g, brand, has-ean
  3. `ean:6009710390702` — Flora 50% Plant Spread™ 500 g | **R44.99** | size: 500 g | size:500 g, brand, has-ean

#### Cheddar cheese (400g block) — `cheddar-400g`

- **Checkers** (current: `_(unmapped)_`)
  1. `ean:6001049014113` — Parmalat White Cheddar Cheese Pack 400g | **R99.99** | size: 400g | size:400g, brand, has-ean
- **Pick n Pay** (current: `_(unmapped)_`)
  1. `key:pnp:parmalat cheddar cheese 400g` — Parmalat Cheddar Cheese 400g | **R104.99** | size: 400g | size:400g, brand
- **Shoprite** (current: `_(unmapped)_`)
  - _No exact-size candidates found in current catalogue._
- **SPAR (SPAR2U app)** (current: `_(unmapped)_`)
  1. `key:spar:spar cheddar cheese 400g` — SPAR Cheddar Cheese (400g) | **R87.99** | size: 400g | size:400g, store-brand
- **Woolworths** (current: `_(unmapped)_`)
  1. `ean:6009101877430` — Cheddar Cheese 400 g | **R99.99** | size: 400 g | size:400 g, woolworths-own-label, has-ean
  2. `ean:20143268` — Mild Cheddar Cheese 400 g | **R99.99** | size: 400 g | size:400 g, woolworths-own-label, has-ean

#### Tomato sauce (700ml bottle) — `tomato-sauce-700ml`

- **Checkers** (current: `_(unmapped)_`)
  1. `ean:6001030003966` — Wellington's Full Flavour Tomato Sauce 700ml | **R37.99** | size: 700ml | size:700ml, brand, has-ean
  2. `ean:6001030003553` — Wellington's Ketchup Style Tomato Sauce 700ml | **R37.99** | size: 700ml | size:700ml, brand, has-ean
  3. `ean:60019578` — ALL GOLD Tomato Sauce Bottle 700ml | **R41.99** | size: 700ml | size:700ml, brand, has-ean
- **Pick n Pay** (current: `_(unmapped)_`)
  1. `key:pnp:all gold tomato sauce 700ml` — All Gold Tomato Sauce 700ml | **R34.99** | size: 700ml | size:700ml, brand
  2. `key:pnp:wellington s new recipe tomato sauce 700ml` — Wellington's New Recipe Tomato Sauce 700ml | **R37.99** | size: 700ml | size:700ml, brand
  3. `key:pnp:wellington s ketchup style tomato sauce 700ml` — Wellington's Ketchup Style Tomato Sauce 700ml | **R39.99** | size: 700ml | size:700ml, brand
- **Shoprite** (current: `_(unmapped)_`)
  1. `ean:6001030003966` — Wellington's Full Flavour Tomato Sauce 700ml | **R37.99** | size: 700ml | size:700ml, brand, has-ean
  2. `ean:6001030003553` — Wellington's Ketchup Style Tomato Sauce 700ml | **R37.99** | size: 700ml | size:700ml, brand, has-ean
  3. `ean:60019578` — ALL GOLD Tomato Sauce Bottle 700ml | **R99.00** | size: 700ml | size:700ml, brand, has-ean | **CHECK OUTLIER (>2.1× median ~R37.99)**
- **SPAR (SPAR2U app)** (current: `_(unmapped)_`)
  1. `key:spar:all gold tomato sauce 700ml` — ALL GOLD Tomato Sauce (700ml) | **R34.99** | size: 700ml | size:700ml, brand
  2. `key:spar:spar tomato sauce 700ml` — SPAR Tomato Sauce (700ml) | **R34.99** | size: 700ml | size:700ml, store-brand
- **Woolworths** (current: `_(unmapped)_`)
  1. `ean:60019578` — All Gold Original Tomato Sauce 700 ml | **R41.99** | size: 700 ml | size:700 ml, brand, has-ean

#### Iodated table salt (1kg pack) — `salt-1kg`

- **Checkers** (current: `_(unmapped)_`)
  1. `ean:6001021023119` — Cerebos Iodated Table Salt Pack 1kg | **R44.00** | size: 1kg | size:1kg, brand, has-ean
  2. `ean:6001001291644` — Checkers Housebrand Table Salt 1kg | **R25.00** | size: 1kg | size:1kg, store-brand, has-ean
- **Pick n Pay** (current: `_(unmapped)_`)
  1. `key:pnp:cerebos salt iodated sea plastic bag 1kg` — Cerebos Salt Iodated Sea Plastic Bag 1kg | **R26.49** | size: 1kg | size:1kg, brand
  2. `key:pnp:cerebos salt iodated table poly 1kg` — Cerebos Salt Iodated Table Poly 1kg | **R26.49** | size: 1kg | size:1kg, brand
  3. `key:pnp:etosha iodated table salt 1kg` — Etosha Iodated Table Salt 1kg | **R14.99** | size: 1kg | size:1kg
- **Shoprite** (current: `_(unmapped)_`)
  1. `ean:6001021023119` — Cerebos Iodated Table Salt Pack 1kg | **R44.00** | size: 1kg | size:1kg, brand, has-ean
  2. `ean:6001001001199` — Ritebrand Table Salt 1kg | **R25.00** | size: 1kg | size:1kg, store-brand, has-ean
- **SPAR (SPAR2U app)** (current: `_(unmapped)_`)
  1. `key:spar:cerebos iodated table salt 1kg` — Cerebos Iodated Table Salt (1kg) | **R19.99** | size: 1kg | size:1kg, brand
  2. `key:spar:spar iodated salt medium 1kg` — SPAR Iodated Salt, Medium (1kg) | **R17.99** | size: 1kg | size:1kg, store-brand
  3. `key:spar:spar iodated refined salt 1kg` — SPAR Iodated Refined Salt (1kg) | **R21.49** | size: 1kg | size:1kg, store-brand
- **Woolworths** (current: `_(unmapped)_`)
  1. `ean:6001021023119` — Cerebos Iodated Table Salt 1 kg | **R25.99** | size: 1 kg | size:1 kg, brand, has-ean

#### Rolled oats (1kg box/bag) — `oats-1kg`

- **Checkers** (current: `_(unmapped)_`)
  1. `ean:6002680000312` — Bokomo Traditional Wholegrain Rolled Oats 1kg | **R42.99** | size: 1kg | size:1kg, brand, has-ean
  2. `ean:6001275000003` — Jungle Oats 1kg | **R49.99** | size: 1kg | size:1kg, brand, has-ean
  3. `ean:6009518201361` — Jungle Oats Large Tiger Oat Flakes Porridge 1kg | **R74.99** | size: 1kg | size:1kg, brand, has-ean
- **Pick n Pay** (current: `_(unmapped)_`)
  1. `key:pnp:jungle oats 1kg` — Jungle Oats 1kg | **R39.99** | size: 1kg | size:1kg, brand
  2. `key:pnp:bokomo traditional oats 1kg` — Bokomo Traditional Oats 1kg | **R41.99** | size: 1kg | size:1kg, brand
  3. `key:pnp:jungle oats traditional large flakes 1kg` — Jungle Oats Traditional Large Flakes 1kg | **R74.99** | size: 1kg | size:1kg, brand
- **Shoprite** (current: `_(unmapped)_`)
  1. `ean:6009518203013` — Jungle Oats 1kg | **R49.99** | size: 1kg | size:1kg, brand, has-ean
  2. `ean:6002680000312` — Bokomo Traditional Wholegrain Rolled Oats 1kg | **R99.00** | size: 1kg | size:1kg, brand, has-ean | **CHECK OUTLIER (>2.1× median ~R43.99)**
  3. `ean:6001001003018` — Ritebrand Oats 1kg | **R36.99** | size: 1kg | size:1kg, store-brand, has-ean
- **SPAR (SPAR2U app)** (current: `_(unmapped)_`)
  1. `key:spar:bokomo traditional oats 1kg` — Bokomo Traditional Oats (1kg) | **R43.99** | size: 1kg | size:1kg, brand
  2. `key:spar:jungle oats 1kg` — Jungle Oats (1kg) | **R46.99** | size: 1kg | size:1kg, brand
- **Woolworths** (current: `_(unmapped)_`)
  1. `ean:6001275000003` — Jungle Oats 1 kg | **R48.99** | size: 1 kg | size:1 kg, brand, has-ean
  2. `ean:6009101343263` — Rolled Oats 1 kg | **R47.99** | size: 1 kg | size:1 kg, woolworths-own-label, has-ean
  3. `ean:6009101343270` — Quick Oats 1 kg | **R47.99** | size: 1 kg | size:1 kg, woolworths-own-label, has-ean

#### Carbonated cold drink (2L bottle) — `cold-drink-2l`

- **Checkers** (current: `_(unmapped)_`)
  1. `ean:5449000003768` — Fanta Pineapple Flavoured Sparkling Drink 2L | **R39.00** | size: 2l | size:2l, brand, has-ean
  2. `ean:5449000004864` — Sprite Lemon-Lime Flavoured Sparkling Drink 2L | **R39.00** | size: 2l | size:2l, brand, has-ean
  3. `ean:5449000004840` — Fanta Orange Flavoured Sparkling Soft Drink Bottle 2L | **R39.00** | size: 2l | size:2l, brand, has-ean
- **Pick n Pay** (current: `_(unmapped)_`)
  1. `key:pnp:twizza cold drink raspberry 2l` — Twizza Cold Drink Raspberry 2L | **R14.99** | size: 2l | size:2l, brand
  2. `key:pnp:twizza ginger beer cold drink 2l` — Twizza Ginger Beer Cold Drink 2L | **R14.99** | size: 2l | size:2l, brand
  3. `key:pnp:twizza cold drink orange 2l` — Twizza Cold Drink Orange 2L | **R14.99** | size: 2l | size:2l, brand
- **Shoprite** (current: `_(unmapped)_`)
  1. `ean:5449000003768` — Fanta Pineapple Flavoured Sparkling Drink 2L | **R21.99** | size: 2l | size:2l, brand, has-ean
  2. `ean:5449000010070` — Fanta Grape Flavoured Sparkling Soft Drink Bottle 2L | **R21.99** | size: 2l | size:2l, brand, has-ean
  3. `ean:8901764022401` — Fanta Orange Flavoured Sparkling Soft Drink Bottle 2L | **R21.99** | size: 2l | size:2l, brand, has-ean
- **SPAR (SPAR2U app)** (current: `_(unmapped)_`)
  1. `key:spar:fanta soft drink grape flavoured 2l` — Fanta Soft Drink, Grape Flavoured (2L) | **R21.99** | size: 2l | size:2l, brand
  2. `key:spar:fanta sparkling drink orange flavoured 2l` — Fanta Sparkling Drink, Orange Flavoured (2L) | **R21.99** | size: 2l | size:2l, brand
  3. `key:spar:sprite sparkling drink lemon lime flavoured 2l` — Sprite Sparkling Drink, Lemon-Lime Flavoured (2L) | **R21.99** | size: 2l | size:2l, brand
- **Woolworths** (current: `_(unmapped)_`)
  1. `ean:5449000010117` — Sprite Lemon - Lime Flavoured Drink 2 L | **R19.99** | size: 2 l | size:2 l, brand, has-ean
  2. `ean:5449000010049` — Fanta Sparkling Orange Flavoured Drink 2 L | **R21.99** | size: 2 l | size:2 l, brand, has-ean
  3. `ean:5449000010070` — Fanta Grape Flavoured Soft Drink 2 L | **R21.99** | size: 2 l | size:2 l, brand, has-ean

#### Toilet paper (1-ply or 2-ply) (9 rolls) — `toilet-paper-9s`

- **Checkers** (current: `_(unmapped)_`)
  1. `ean:6001070951401` — Twinsaver 3 Ply Luxury Toilet Tissue Rolls 9 Pack | **R94.99** | size: 9 pack | size:9 pack, brand, has-ean
  2. `ean:6001070113243` — Twinsaver Classic 2-Ply Toilet Tissue Rolls 9 Pack | **R94.99** | size: 9 pack | size:9 pack, brand, has-ean
  3. `ean:6001019002232` — Baby Soft Fresh White 2 Ply Toilet Tissue Roll 9 Pack | **R96.99** | size: 9 pack | size:9 pack, brand, has-ean
- **Pick n Pay** (current: `_(unmapped)_`)
  1. `key:pnp:baby soft white 2 ply toilet paper 9 pack` — Baby Soft White 2 Ply Toilet Paper 9 Pack | **R89.99** | size: 9 pack | size:9 pack, brand
  2. `key:pnp:twinsaver 2 ply white luxury toilet paper 9s` — Twinsaver 2 Ply White Luxury Toilet Paper 9s | **R89.99** | size: 9s | size:9s, brand
  3. `key:pnp:baby soft mini white 2 ply toilet paper 9 pack` — Baby Soft Mini White 2 Ply Toilet Paper 9 Pack | **R69.99** | size: 9 pack | size:9 pack, brand
- **Shoprite** (current: `_(unmapped)_`)
  1. `ean:6001070950053` — Twinsaver Classic 2-Ply Mini Toilet Tissue Roll 9 Pack | **R59.99** | size: 9 pack | size:9 pack, brand, has-ean
  2. `ean:6001070113243` — Twinsaver Classic 2-Ply Toilet Tissue Rolls 9 Pack | **R94.99** (card: R59.99) | size: 9 pack | size:9 pack, brand, has-ean
  3. `ean:6001224579352` — Ritebrand 2-Ply Mini Toilet Rolls 9 Pack | **R49.99** | size: 9 pack | size:9 pack, store-brand, has-ean
- **SPAR (SPAR2U app)** (current: `_(unmapped)_`)
  1. `key:spar:twinsaver luxury 3 ply toilet tissue 9pk` — Twinsaver Luxury 3-Ply Toilet Tissue (9pk) | **R96.99** | size: 9pk | size:9pk, brand
  2. `key:spar:twinsaver classic 2 ply mini toilet tissue roll 9pk` — Twinsaver Classic 2-Ply Mini Toilet Tissue Roll (9pk) | **R66.99** | size: 9pk | size:9pk, brand
  3. `key:spar:twinsaver classic 2 ply toilet tissue rolls 9pk` — Twinsaver Classic 2-Ply Toilet Tissue Rolls (9pk) | **R97.99** | size: 9pk | size:9pk, brand
- **Woolworths** (current: `_(unmapped)_`)
  1. `ean:20183714` — Super Soft 2 Ply Toilet Paper 9 pk | **R79.99** | size: 9 pk | size:9 pk, woolworths-own-label, has-ean
  2. `ean:6009223937166` — Luxury Silky Soft 3 Ply Toilet Paper 9 pk | **R94.99** | size: 9 pk | size:9 pk, woolworths-own-label, has-ean

#### Laundry washing powder (2kg bag/box) — `washing-powder-2kg`

- **Checkers** (current: `_(unmapped)_`)
  1. `ean:6001085126719` — Surf Hand Washing Powder 2kg | **R62.99** | size: 2kg | size:2kg, brand, has-ean
  2. `ean:6001085126573` — OMO Supersoak Hand Washing Powder 2kg | **R74.99** | size: 2kg | size:2kg, brand, has-ean
  3. `ean:6009678261472` — MAQ Hand Washing Powder 2kg | **R76.99** | size: 2kg | size:2kg, brand, has-ean
- **Pick n Pay** (current: `_(unmapped)_`)
  1. `key:pnp:maq auto washing powder 2kg` — Maq Auto Washing Powder 2kg | **R69.99** | size: 2kg | size:2kg, brand
  2. `key:pnp:maq washing powder flexi regular 2kg` — Maq Washing Powder Flexi Regular 2kg | **R69.99** | size: 2kg | size:2kg, brand
  3. `key:pnp:omo supersoak hand washing powder 2kg` — Omo Supersoak Hand Washing Powder 2kg | **R74.99** | size: 2kg | size:2kg, brand
- **Shoprite** (current: `_(unmapped)_`)
  1. `ean:6001085126719` — Surf Hand Washing Powder 2kg | **R62.99** | size: 2kg | size:2kg, brand, has-ean
  2. `ean:6009678261472` — MAQ Hand Washing Powder 2kg | **R76.99** | size: 2kg | size:2kg, brand, has-ean
  3. `ean:6009678262073` — MAQ Auto Washing Powder 2kg | **R82.99** | size: 2kg | size:2kg, brand, has-ean
- **SPAR (SPAR2U app)** (current: `_(unmapped)_`)
  1. `key:spar:surf hand washing powder 2kg` — Surf Hand Washing Powder (2kg) | **R64.99** | size: 2kg | size:2kg, brand
  2. `key:spar:maq hand washing powder 2kg` — MAQ Hand Washing Powder (2kg) | **R79.99** | size: 2kg | size:2kg, brand
  3. `key:spar:maq auto washing powder 2kg` — MAQ Auto Washing Powder (2kg) | **R81.99** | size: 2kg | size:2kg, brand
- **Woolworths** (current: `_(unmapped)_`)
  1. `ean:6001087365437` — Omo Auto Laundry Washing Powder 2 kg | **R94.99** | size: 2 kg | size:2 kg, brand, has-ean
  2. `ean:6001085126733` — OMO Auto Washing Powder 2 kg | **R94.99** | size: 2 kg | size:2 kg, brand, has-ean
  3. `ean:6001085126696` — Sunlight 2in1 Spring Sensations Hand Washing Powder 2 kg | **R74.99** | size: 2 kg | size:2 kg, brand, has-ean

#### Dishwashing liquid (750ml bottle) — `dishwashing-liquid-750ml`

- **Checkers** (current: `_(unmapped)_`)
  1. `ean:6001085116789` — Sunlight Original Dishwashing Liquid 750ml | **R31.99** | size: 750ml | size:750ml, brand, has-ean
  2. `ean:6009678260536` — MAQ Regular Dishwashing Liquid 750ml | **R34.99** | size: 750ml | size:750ml, brand, has-ean
  3. `ean:6001087404020` — Sunlight Platinum Ultra Power Dishwashing Liquid 750ml | **R39.99** | size: 750ml | size:750ml, brand, has-ean
- **Pick n Pay** (current: `_(unmapped)_`)
  1. `key:pnp:maq dishwashing liquid 750ml` — Maq Dishwashing Liquid 750ml | **R36.99** | size: 750ml | size:750ml, brand
  2. `key:pnp:sunlight ultra power dishwashing liquid 750ml` — Sunlight Ultra Power Dishwashing Liquid 750ml | **R39.99** | size: 750ml | size:750ml, brand
  3. `key:pnp:sunlight original dishwashing liquid 750ml` — Sunlight Original Dishwashing Liquid 750ml | **R58.00** | size: 750ml | size:750ml, brand
- **Shoprite** (current: `_(unmapped)_`)
  1. `ean:5601068011547` — Sunlight Original Dishwashing Liquid 750ml | **R36.99** (card: R31.99) | size: 750ml | size:750ml, brand, has-ean
  2. `ean:6001087404020` — Sunlight Platinum Ultra Power Dishwashing Liquid 750ml | **R39.99** | size: 750ml | size:750ml, brand, has-ean
  3. `ean:6001087367677` — Sunlight Dishwashing Liquid & Laundry Bar Combo Pack 750ml + 500g | **R61.99** | size: 750ml | size:750ml, brand, has-ean
- **SPAR (SPAR2U app)** (current: `_(unmapped)_`)
  1. `key:spar:sunlight original dishwashing liquid 750ml` — Sunlight Original Dishwashing Liquid (750ml) | **R36.99** | size: 750ml | size:750ml, brand
  2. `key:spar:maq dishwashing liquid with active lemon 750ml` — MAQ Dishwashing Liquid with Active Lemon (750ml) | **R34.99** | size: 750ml | size:750ml, brand
  3. `key:spar:sunlight platinum degreasing dishwashing liquid nature 750ml` — Sunlight Platinum Degreasing Dishwashing Liquid, Nature (750ml) | **R39.99** | size: 750ml | size:750ml, brand
- **Woolworths** (current: `_(unmapped)_`)
  1. `ean:6001087403856` — Sunlight Dishwashing Liquid 750 ml | **R28.99** | size: 750 ml | size:750 ml, brand, has-ean
  2. `ean:6001087404105` — Sunlight Platinum Antibacterial Dishwashing Liquid 750 ml | **R39.99** | size: 750 ml | size:750 ml, brand, has-ean
  3. `ean:6001087404068` — Sunlight Platinum Biocare Nature Dishwashing Liquid 750 ml | **R39.99** | size: 750 ml | size:750 ml, brand, has-ean

#### Toothpaste (100ml tube) — `toothpaste-100ml`

- **Checkers** (current: `_(unmapped)_`)
  1. `ean:6001085103611` — Mentadent P Herbal Toothpaste 100ml | **R39.99** | size: 100ml | size:100ml, brand, has-ean
  2. `ean:6001088084900` — Mentadent P Protection Toothpaste 100ml | **R39.99** | size: 100ml | size:100ml, brand, has-ean
  3. `ean:8850006321263` — Colgate Herbal Fluoride Toothpaste 100ml | **R40.00** | size: 100ml | size:100ml, brand, has-ean
- **Pick n Pay** (current: `_(unmapped)_`)
  1. `key:pnp:aquafresh fresh minty toothpaste 100ml` — Aquafresh Fresh & Minty Toothpaste 100ml | **R30.00** | size: 100ml | size:100ml, brand
  2. `key:pnp:aquafresh mild minty toothpaste 100ml` — Aquafresh Mild & Minty Toothpaste 100ml | **R30.00** | size: 100ml | size:100ml, brand
  3. `key:pnp:aquafresh herbal toothpaste 100ml` — Aquafresh Herbal Toothpaste 100ml | **R30.00** | size: 100ml | size:100ml, brand
- **Shoprite** (current: `_(unmapped)_`)
  1. `ean:8850006321263` — Colgate Herbal Fluoride Toothpaste 100ml | **R40.00** | size: 100ml | size:100ml, brand, has-ean
  2. `ean:6001076121808` — Aquafresh All-in-One Protection Herbal Fluoride Toothpaste 100ml | **R25.99** (card: R17.99) | size: 100ml | size:100ml, brand, has-ean
  3. `ean:6001076001025` — Aquafresh All-in-One Protection Fresh & Minty Fluoride Toothpaste 100ml | **R25.99** (card: R17.99) | size: 100ml | size:100ml, brand, has-ean
- **SPAR (SPAR2U app)** (current: `_(unmapped)_`)
  1. `key:spar:colgate fluoride toothpaste herbal 100ml` — Colgate Fluoride Toothpaste, Herbal (100ml) | **R37.99** | size: 100ml | size:100ml, brand
  2. `key:spar:aquafresh all in one protection fluoride toothpaste fresh minty 100ml` — Aquafresh All-in-One Protection Fluoride Toothpaste, Fresh & Minty (100ml) | **R26.99** | size: 100ml | size:100ml, brand
  3. `key:spar:aquafresh all in one protection fluoride toothpaste mild minty 100ml` — Aquafresh All-in-One Protection Fluoride Toothpaste, Mild & Minty (100ml) | **R26.99** | size: 100ml | size:100ml, brand
- **Woolworths** (current: `_(unmapped)_`)
  1. `ean:6001076001025` — Aquafresh Fresh and Minty Toothpaste 100 ml | **R64.78** | size: 100 ml | size:100 ml, brand, has-ean | **CHECK OUTLIER (>2.1× median ~R26.99)**
  2. `ean:6001076001032` — Aquafresh Mild and Minty Toothpaste 100 ml | **R64.78** | size: 100 ml | size:100 ml, brand, has-ean | **CHECK OUTLIER (>2.1× median ~R26.99)**
  3. `ean:6001076121808` — Aquafresh Herbal Toothpaste 100 ml | **R64.78** | size: 100 ml | size:100 ml, brand, has-ean | **CHECK OUTLIER (>2.1× median ~R26.99)**

#### Pilchards in tomato sauce (400g tin) — `pilchards-400g`

- **Checkers** (current: `_(unmapped)_`)
  1. `ean:6001115001535` — Lucky Star Pilchards in Tomato Sauce 400g | **R34.99** | size: 400g | size:400g, brand, has-ean
- **Pick n Pay** (current: `_(unmapped)_`)
  1. `key:pnp:saldanha pilchards in tomato sauce 400g` — Saldanha Pilchards In Tomato Sauce 400g | **R30.99** | size: 400g | size:400g, brand
  2. `key:pnp:lucky star pilchards in peri peri sauce 400g` — Lucky Star Pilchards in Peri Peri Sauce 400g | **R35.99** | size: 400g | size:400g, brand
  3. `key:pnp:lucky star pilchards in tomato sauce 400g` — Lucky Star Pilchards in Tomato Sauce 400g | **R35.99** | size: 400g | size:400g, brand
- **Shoprite** (current: `_(unmapped)_`)
  1. `ean:6001115000606` — Lucky Star Pilchards in Tomato Sauce 400g | **R34.99** | size: 400g | size:400g, brand, has-ean
  2. `ean:6001115005083` — Lucky Star Pilchards in Peri-Peri Sauce 400g | **R34.99** | size: 400g | size:400g, brand, has-ean
- **SPAR (SPAR2U app)** (current: `_(unmapped)_`)
  1. `key:spar:lucky star pilchards in tomato sauce 400g` — Lucky Star Pilchards in Tomato Sauce (400g) | **R34.99** | size: 400g | size:400g, brand
  2. `key:spar:lucky star pilchards in peri peri sauce 400g` — Lucky Star Pilchards in Peri-Peri Sauce (400g) | **R34.99** | size: 400g | size:400g, brand
  3. `key:spar:koo pilchards in tomato sauce 400g` — KOO Pilchards in Tomato Sauce (400g) | **R31.99** | size: 400g | size:400g
- **Woolworths** (current: `_(unmapped)_`)
  1. `ean:6001115001535` — Lucky Star Pilchards in Tomato Sauce 400 g | **R36.99** | size: 400 g | size:400 g, brand, has-ean

#### Tinned chopped/whole tomatoes (400g/410g tin) — `tinned-tomatoes-400g`

- **Checkers** (current: `_(unmapped)_`)
  1. `ean:6001317040349` — Miami Indian Style Diced Tomatoes 410g | **R19.99** | size: 410g | size:410g, has-ean
  2. `ean:6001317040356` — Miami Mexican Style Diced Tomatoes 410g | **R19.99** | size: 410g | size:410g, has-ean
  3. `ean:6001317040332` — Miami Italian Style Italian Style Diced Tomatoes 410g | **R19.99** | size: 410g | size:410g, has-ean
- **Pick n Pay** (current: `_(unmapped)_`)
  1. `key:pnp:serena italian chopped tomatoes 400g` — Serena Italian Chopped Tomatoes 400g | **R25.21** | size: 400g | size:400g, brand
  2. `key:pnp:serena italian whole peeled tomatoes 400g` — Serena Italian Whole Peeled Tomatoes 400g | **R25.21** | size: 400g | size:400g, brand
  3. `key:pnp:rhodes tomatoes chopped peeled 410g` — Rhodes Tomatoes Chopped & Peeled 410g | **R26.99** | size: 410g | size:410g, brand
- **Shoprite** (current: `_(unmapped)_`)
  1. `ean:6001001279970` — Pot O' Gold Diced Italian Tomatoes In Juice 400g | **R24.99** | size: 400g | size:400g, has-ean
- **SPAR (SPAR2U app)** (current: `_(unmapped)_`)
  1. `key:spar:serena italian chopped tomatoes in tomato juice 400g` — Serena Italian Chopped Tomatoes in Tomato Juice (400g) | **R23.99** | size: 400g | size:400g, brand
  2. `key:spar:rhodes quality chopped peeled tomatoes 410g` — Rhodes Quality Chopped & Peeled Tomatoes (410g) | **R26.99** | size: 410g | size:410g, brand
  3. `key:spar:mayfair italian whole peeled tomatoes in tomato juice 400g` — Mayfair Italian Whole Peeled Tomatoes in Tomato Juice (400g) | **R19.99** | size: 400g | size:400g
- **Woolworths** (current: `_(unmapped)_`)
  1. `ean:6001009035981` — Organic Italian Chopped Tomatoes 400 g | **R39.99** | size: 400 g | size:400 g, woolworths-own-label, has-ean
  2. `ean:6009217888436` — Organic™ Whole Peeled Tomatoes 400 g | **R39.99** | size: 400 g | size:400 g, woolworths-own-label, has-ean
  3. `ean:20108809` — Diced Tomatoes 400 g | **R40.00** | size: 400 g | size:400 g, woolworths-own-label, has-ean

#### Corn flakes cereal (500g box) — `cornflakes-500g`

- **Checkers** (current: `_(unmapped)_`)
  1. `ean:6001052001506` — Bokomo Corn Flakes 500g | **R49.99** | size: 500g | size:500g, brand, has-ean
  2. `ean:4003994111901` — Kellogg's Corn Flakes Toasted Golden Cereal Flakes 500g | **R59.99** | size: 500g | size:500g, brand, has-ean
  3. `ean:6003678180306` — Simple Truth Gluten Free Corn Flakes 500g | **R69.99** | size: 500g | size:500g, has-ean
- **Pick n Pay** (current: `_(unmapped)_`)
  1. `key:pnp:bokomo corn flakes 500g` — Bokomo Corn Flakes 500g | **R52.99** | size: 500g | size:500g, brand
  2. `key:pnp:kellogg s corn flakes 500g` — Kellogg's Corn Flakes 500g | **R56.99** | size: 500g | size:500g, brand
- **Shoprite** (current: `_(unmapped)_`)
  1. `ean:6001052001506` — Bokomo Corn Flakes 500g | **R49.99** | size: 500g | size:500g, brand, has-ean
  2. `ean:4003994111901` — Kellogg's Corn Flakes Toasted Golden Cereal Flakes 500g | **R59.99** | size: 500g | size:500g, brand, has-ean
  3. `ean:6001001495585` — Ritebrand Corn Flakes 500g | **R34.99** (card: R24.99) | size: 500g | size:500g, store-brand, has-ean
- **SPAR (SPAR2U app)** (current: `_(unmapped)_`)
  1. `key:spar:bokomo corn flakes 500g` — Bokomo Corn Flakes (500g) | **R45.99** | size: 500g | size:500g, brand
  2. `key:spar:kellogg s corn flakes toasted golden cereal flakes 500g` — Kellogg's Corn Flakes Toasted Golden Cereal Flakes (500g) | **R59.99** | size: 500g | size:500g, brand
  3. `key:spar:spar golden corn flakes 500g` — SPAR Golden Corn Flakes (500g) | **R42.99** | size: 500g | size:500g, store-brand
- **Woolworths** (current: `_(unmapped)_`)
  1. `ean:6001306015501` — Kellogg's Corn Flakes 500 g | **R58.99** | size: 500 g | size:500 g, brand, has-ean

### Tier: Store-Brand Basket

#### White bread (700g loaf) — `white-bread-700g`

- **Checkers** (current: `_(unmapped)_`)
  1. `ean:6001224946390` — The Bakery White Bread 700g | **R16.99** | size: 700g | size:700g, store-brand, has-ean
  2. `ean:6001069311018` — Sunbake Thick Slice White Bread 700g | **R16.99** | size: 700g | size:700g, national-brand, has-ean
  3. `ean:6001253010178` — Albany Superior White Bread 700g | **R18.99** | size: 700g | size:700g, national-brand, has-ean
- **Pick n Pay** (current: `_(unmapped)_`)
  1. `key:pnp:albany everyday white bread 700g` — Albany Everyday White Bread 700g | **R19.49** | size: 700g | size:700g, national-brand
  2. `key:pnp:albany everyday thick sliced white bread 700g` — Albany Everyday Thick Sliced White Bread 700g | **R19.49** | size: 700g | size:700g, national-brand
  3. `key:pnp:sasko more slices white bread 700g` — Sasko More Slices White Bread 700g | **R19.49** | size: 700g | size:700g, national-brand
- **Shoprite** (current: `_(unmapped)_`)
  1. `ean:6001069311018` — Sunbake Thick Slice White Bread 700g | **R18.99** (card: R16.99) | size: 700g | size:700g, national-brand, has-ean
  2. `ean:6001253010178` — Albany Superior White Bread 700g | **R18.99** | size: 700g | size:700g, national-brand, has-ean
  3. `ean:6009629181064` — Blue Ribbon Classic White Bread 700g | **R20.99** | size: 700g | size:700g, national-brand, has-ean
- **SPAR (SPAR2U app)** (current: `_(unmapped)_`)
  1. `key:spar:spar bakery white bread sliced 700g` — SPAR Bakery White Bread, Sliced (700g) | **R16.99** | size: 700g | size:700g, store-brand
  2. `key:spar:sasko more slices white bread 700g` — SASKO More Slices White Bread (700g) | **R17.99** | size: 700g | size:700g, national-brand
  3. `key:spar:sunbake thick slice white bread 700g` — Sunbake Thick Slice White Bread (700g) | **R17.99** | size: 700g | size:700g, national-brand
- **Woolworths** (current: `_(unmapped)_`)
  1. `ean:6009226001468` — White Bread 700 g | **R34.99** | size: 700 g | size:700 g, woolworths-own-label, has-ean
  2. `ean:20018702` — White Thick Slice Bread 700 g | **R22.99** | size: 700 g | size:700 g, woolworths-own-label, has-ean
  3. `ean:20033897` — White Sandwich Bread 700 g | **R22.99** | size: 700 g | size:700 g, woolworths-own-label, has-ean

#### Brown bread (700g loaf) — `brown-bread-700g`

- **Checkers** (current: `_(unmapped)_`)
  1. `ean:6001224946383` — The Bakery Brown Bread 700g | **R15.99** | size: 700g | size:700g, store-brand, has-ean
  2. `ean:6001253010185` — Albany Superior Brown Bread 700g | **R15.99** | size: 700g | size:700g, national-brand, has-ean
  3. `ean:6009518602533` — Albany Superior Thick Slice Brown Bread 700g | **R15.99** | size: 700g | size:700g, national-brand, has-ean
- **Pick n Pay** (current: `_(unmapped)_`)
  1. `key:pnp:sasko premium sliced brown bread 700g` — Sasko Premium Sliced Brown Bread 700g | **R14.99** | size: 700g | size:700g, national-brand
  2. `key:pnp:sasko more slices brown bread 700g` — Sasko More Slices Brown Bread 700g | **R14.99** | size: 700g | size:700g, national-brand
  3. `key:pnp:albany superior sliced brown bread 700g` — Albany Superior Sliced Brown Bread 700g | **R17.49** | size: 700g | size:700g, national-brand
- **Shoprite** (current: `_(unmapped)_`)
  1. `ean:6001069311063` — Sunbake Brown Bread 700g | **R16.99** (card: R14.99) | size: 700g | size:700g, national-brand, has-ean
  2. `ean:6001253010185` — Albany Superior Brown Bread 700g | **R15.99** | size: 700g | size:700g, national-brand, has-ean
  3. `ean:6009518602533` — Albany Superior Thick Slice Brown Bread 700g | **R15.99** | size: 700g | size:700g, national-brand, has-ean
- **SPAR (SPAR2U app)** (current: `_(unmapped)_`)
  1. `key:spar:spar bakery brown bread 700g` — SPAR Bakery Brown Bread (700g) | **R14.99** | size: 700g | size:700g, store-brand
  2. `key:spar:blue ribbon classic brown bread 700g` — Blue Ribbon Classic Brown Bread (700g) | **R15.99** | size: 700g | size:700g, national-brand
  3. `key:spar:sasko more slices brown bread 700g` — SASKO More Slices Brown Bread (700g) | **R16.99** | size: 700g | size:700g, national-brand
- **Woolworths** (current: `_(unmapped)_`)
  1. `ean:6001009005168` — Thick Slice Brown Bread 700 g | **R20.99** | size: 700 g | size:700 g, woolworths-own-label, has-ean
  2. `ean:6009204921979` — High Fibre Wholewheat Brown Bread 700 g | **R28.99** | size: 700 g | size:700 g, woolworths-own-label, has-ean
  3. `ean:6001009031341` — Tante Anna Wholewheat Brown Bread 700 g | **R29.99** | size: 700 g | size:700 g, woolworths-own-label, has-ean

#### Full-cream fresh milk (2L bottle) — `full-cream-milk-2l`

- **Checkers** (current: `_(unmapped)_`)
  1. `ean:6001224162240` — Crystal Valley Full Cream Milk 2L | **R28.99** | size: 2l | size:2l, store-brand, has-ean
  2. `ean:6001001926249` — Crystal Valley Fresh Full Cream Milk 2L | **R28.99** | size: 2l | size:2l, store-brand, has-ean
  3. `ean:6002138001045` — Dewfresh Pasteurised Fresh Full Cream Milk 2L | **R29.99** | size: 2l | size:2l, store-brand, has-ean
- **Pick n Pay** (current: `_(unmapped)_`)
  1. `key:pnp:pnp ultra pasteurised full cream milk 2l` — PnP Ultra Pasteurised Full Cream Milk 2L | **R34.99** | size: 2l | size:2l, store-brand
  2. `key:pnp:pnp full cream fresh milk 2l` — PnP Full Cream Fresh Milk 2L | **R34.99** | size: 2l | size:2l, store-brand
  3. `key:pnp:clover full cream milk fresh 2l` — Clover Full Cream Milk Fresh 2L | **R29.99** | size: 2l | size:2l, national-brand
- **Shoprite** (current: `_(unmapped)_`)
  1. `ean:6001224162240` — Crystal Valley Full Cream Milk 2L | **R34.99** (card: R28.99) | size: 2l | size:2l, store-brand, has-ean
  2. `ean:6001391000086` — Orange Grove Fresh Full Cream Milk 2L | **R37.99** (card: R33.99) | size: 2l | size:2l, has-ean
  3. `ean:6001391000222` — Orange Grove Jersey Gold Fresh Full Cream Milk 2L | **R38.99** (card: R36.99) | size: 2l | size:2l, has-ean
- **SPAR (SPAR2U app)** (current: `_(unmapped)_`)
  1. `key:spar:bosparadys full cream milk 2l` — Bosparadys Full Cream Milk (2L) | **R29.99** | size: 2l | size:2l, store-brand
  2. `key:spar:dewfresh fresh full cream milk 2l` — Dewfresh Fresh Full Cream Milk (2L) | **R36.99** | size: 2l | size:2l, store-brand
  3. `key:spar:spar extra shelf life full cream fresh milk 2l` — SPAR Extra Shelf Life Full Cream Fresh Milk (2L) | **R31.99** | size: 2l | size:2l, store-brand
- **Woolworths** (current: `_(unmapped)_`)
  1. `ean:20011697` — Fresh Full Cream Milk 2 L | **R38.99** | size: 2 l | size:2 l, woolworths-own-label, has-ean

#### Long-life full-cream milk (6 × 1L pack) — `long-life-milk-6x1l`

- **Checkers** (current: `_(unmapped)_`)
  1. `ean:6002138009584` — Dewfresh Long Life Full Cream Milk 6 x 1L | **R94.99** | size: 6 x 1l | size:6 x 1l, store-brand, has-ean
  2. `ean:6002100140598` — Parmalat Everfresh UHT Full Cream Milk 6 x 1L | **R129.99** | size: 6 x 1l | size:6 x 1l, national-brand, has-ean
  3. `ean:6001299020292` — Clover Ultra UHT Long Life Full Cream Milk Carton 6 x 1L | **R99.99** | size: 6 x 1l | size:6 x 1l, national-brand, has-ean
- **Pick n Pay** (current: `_(unmapped)_`)
  1. `key:pnp:pnp uht full cream milk 6 x 1l` — PnP UHT Full Cream Milk 6 x 1L | **R97.99** | size: 6 x 1l | size:6 x 1l, store-brand
  2. `key:pnp:fair cape eco uht full cream milk 6 x 1l` — Fair Cape Eco UHT Full Cream Milk 6 x 1L | **R104.99** | size: 6 x 1l | size:6 x 1l
  3. `key:pnp:clover ultra uht long life full cream milk 6 x 1l` — Clover Ultra UHT Long Life Full Cream Milk 6 x 1L | **R119.99** | size: 6 x 1l | size:6 x 1l, national-brand
- **Shoprite** (current: `_(unmapped)_`)
  1. `ean:6001001271097` — Ritebrand Long Life Full Cream Milk 6 x 1L | **R99.99** | size: 6 x 1l | size:6 x 1l, store-brand, has-ean
  2. `ean:6002100140598` — Parmalat Everfresh UHT Full Cream Milk 6 x 1L | **R124.99** (card: R94.99) | size: 6 x 1l | size:6 x 1l, national-brand, has-ean
  3. `ean:6001299025624` — Clover Ultra UHT Long Life Full Cream Milk Carton 6 x 1L | **R124.99** | size: 6 x 1l | size:6 x 1l, national-brand, has-ean
- **SPAR (SPAR2U app)** (current: `_(unmapped)_`)
  1. `key:spar:spar long life full cream milk 6x1l` — SPAR Long Life Full Cream Milk (6x1L) | **R89.99** | size: 6x1l | size:6x1l, store-brand
  2. `key:spar:dewfresh long life full cream milk 6x1l` — Dewfresh Long Life Full Cream Milk (6x1L) | **R124.99** | size: 6x1l | size:6x1l, store-brand
  3. `key:spar:clover uht process full cream milk 6x1l` — Clover UHT Process Full Cream Milk (6x1L) | **R125.99** | size: 6x1l | size:6x1l, national-brand
- **Woolworths** (current: `_(unmapped)_`)
  1. `ean:6009171091446` — Long Life Full Cream Milk 6 x 1 L | **R99.99** | size: 6 x 1 l | size:6 x 1 l, woolworths-own-label, has-ean

#### Large eggs (18 pack) — `eggs-18s`

- **Checkers** (current: `_(unmapped)_`)
  1. `ean:6001430001333` — Eggbert Large Eggs 18 Pack | **R59.99** | size: 18 pack | size:18 pack, national-brand, has-ean
- **Pick n Pay** (current: `_(unmapped)_`)
  1. `key:pnp:pnp white all grain eggs 18 pack` — PnP White All Grain Eggs 18 Pack | **R62.99** | size: 18 pack | size:18 pack, store-brand
  2. `key:pnp:pnp large eggs 18 pack` — PnP Large Eggs 18 Pack | **R64.99** | size: 18 pack | size:18 pack, store-brand
  3. `key:pnp:pnp live well free range large eggs 18 pack` — PnP Live Well Free Range Large Eggs 18 Pack | **R76.99** | size: 18 pack | size:18 pack, store-brand
- **Shoprite** (current: `_(unmapped)_`)
  1. `ean:60070715` — Fairacres Large Eggs 18 Pack | **R57.99** | size: 18 pack | size:18 pack, store-brand, has-ean
- **SPAR (SPAR2U app)** (current: `_(unmapped)_`)
  1. `key:spar:spar eggs large 18pk` — SPAR Eggs, Large (18pk) | **R64.99** | size: 18pk | size:18pk, store-brand
- **Woolworths** (current: `_(unmapped)_`)
  1. `ean:20068929` — Free Range Large Eggs 18 pk | **R91.99** | size: 18 pk | size:18 pk, woolworths-own-label, has-ean
  2. `ean:6009245269153` — Free Range Chilled Indigenous Mixed Size Eggs 18 pk | **R91.99** | size: 18 pk | size:18 pk, woolworths-own-label, has-ean
  3. `ean:6009226497094` — Free Range Large Chilled Eggs 18 pk | **R91.99** | size: 18 pk | size:18 pk, woolworths-own-label, has-ean

#### Super maize meal (5kg bag) — `maize-meal-5kg`

- **Checkers** (current: `_(unmapped)_`)
  1. `ean:6009622270574` — Super White Super Maize Meal 5kg | **R59.99** | size: 5kg | size:5kg, has-ean
  2. `ean:6001205730536` — Super Sun Super Maize Meal 5kg | **R59.99** | size: 5kg | size:5kg, has-ean
  3. `ean:6002310003430` — Pride Super Maize Meal 5kg | **R69.99** | size: 5kg | size:5kg, has-ean
- **Pick n Pay** (current: `_(unmapped)_`)
  1. `key:pnp:pnp super maize meal 5kg` — PnP Super Maize Meal 5kg | **R49.99** | size: 5kg | size:5kg, store-brand
  2. `key:pnp:ubuntu super maize meal 5kg` — Ubuntu Super Maize Meal 5kg | **R59.99** | size: 5kg | size:5kg
  3. `key:pnp:white star super maize meal 5kg` — White Star Super Maize Meal 5kg | **R59.99** | size: 5kg | size:5kg, national-brand
- **Shoprite** (current: `_(unmapped)_`)
  1. `ean:6009622270574` — Super White Super Maize Meal 5kg | **R54.99** (card: R49.99) | size: 5kg | size:5kg, has-ean
  2. `ean:6001205730536` — Super Sun Super Maize Meal 5kg | **R59.99** | size: 5kg | size:5kg, has-ean
  3. `ean:6005485000136` — Super Power Maize Meal 5kg | **R69.99** | size: 5kg | size:5kg, has-ean
- **SPAR (SPAR2U app)** (current: `_(unmapped)_`)
  1. `key:spar:iwisa no 1 super maize meal 5kg` — Iwisa No.1 Super Maize Meal (5kg) | **R49.99** | size: 5kg | size:5kg, national-brand
  2. `key:spar:white star super maize meal 5kg` — White Star Super Maize Meal (5kg) | **R72.99** | size: 5kg | size:5kg, national-brand
- **Woolworths** (current: `_(unmapped)_`)
  1. `ean:6001205051181` — Iwisa No 1 Super Maize Meal 5 kg | **R69.99** | size: 5 kg | size:5 kg, national-brand, has-ean
  2. `ean:6001571015602` — White Star Super Maize Meal 5 kg | **R79.99** | size: 5 kg | size:5 kg, national-brand, has-ean

#### White sugar (2.5kg bag) — `white-sugar-2-5kg`

- **Checkers** (current: `_(unmapped)_`)
  1. `ean:6001042000304` — Huletts White Sugar 2.5kg | **R59.99** | size: 2.5kg | size:2.5kg, national-brand, has-ean
  2. `ean:6001345000209` — Selati Pure White Sugar Bag 2.5kg | **R79.99** | size: 2.5kg | size:2.5kg, national-brand, has-ean
- **Pick n Pay** (current: `_(unmapped)_`)
  1. `key:pnp:no name white sugar 2 5kg` — No Name White Sugar 2.5kg | **R59.99** | size: 2.5kg | size:2.5kg, store-brand
  2. `key:pnp:pnp white sugar 2 5kg` — PnP White Sugar 2.5kg | **R72.99** | size: 2.5kg | size:2.5kg, store-brand
  3. `key:pnp:huletts white sugar 2 5kg` — Huletts White Sugar 2.5kg | **R73.99** | size: 2.5kg | size:2.5kg, national-brand
- **Shoprite** (current: `_(unmapped)_`)
  1. `ean:6001345203129` — Selati Pure White Sugar Bag 2.5kg | **R79.99** | size: 2.5kg | size:2.5kg, national-brand, has-ean
  2. `ean:6001042000304` — Huletts White Sugar 2.5kg | **R164.00** | size: 2.5kg | size:2.5kg, national-brand, has-ean | **CHECK OUTLIER (>2.1× median ~R72.99)**
- **SPAR (SPAR2U app)** (current: `_(unmapped)_`)
  1. `key:spar:spar refined white sugar 2 5kg` — SPAR Refined White Sugar (2.5kg) | **R77.99** | size: 2.5kg | size:2.5kg, store-brand
  2. `key:spar:huletts white sugar 2 5kg` — Huletts White Sugar (2.5kg) | **R74.99** | size: 2.5kg | size:2.5kg, national-brand
  3. `key:spar:selati pure white sugar 2 5kg` — Selati Pure White Sugar (2.5kg) | **R78.99** | size: 2.5kg | size:2.5kg, national-brand
- **Woolworths** (current: `_(unmapped)_`)
  1. `ean:20003272` — White Sugar 2.5 kg | **R61.99** | size: 2.5 kg | size:2.5 kg, woolworths-own-label, has-ean
  2. `ean:6001345000209` — Selati White Sugar 2.5 kg | **R69.99** | size: 2.5 kg | size:2.5 kg, national-brand, has-ean

#### Sunflower cooking oil (2L bottle) — `cooking-oil-2l`

- **Checkers** (current: `_(unmapped)_`)
  1. `ean:6001001311885` — Checkers Housebrand Sunflower Seed Oil 2L | **R87.99** | size: 2l | size:2l, store-brand, has-ean
  2. `ean:6001582051132` — Excella Sunflower Oil 2L | **R94.99** | size: 2l | size:2l, national-brand, has-ean
  3. `ean:6001565010392` — Sunfoil Pure Sunflower Seed Oil 2L | **R94.99** | size: 2l | size:2l, national-brand, has-ean
- **Pick n Pay** (current: `_(unmapped)_`)
  1. `key:pnp:no name cooking oil 2l` — No Name Cooking Oil 2l | **R69.99** | size: 2l | size:2l, store-brand
  2. `key:pnp:no name sunflower oil 2l` — No Name Sunflower Oil 2L | **R89.99** | size: 2l | size:2l, store-brand
  3. `key:pnp:pantry pride blended cooking oil 2l` — Pantry Pride Blended Cooking Oil 2L | **R68.99** | size: 2l | size:2l
- **Shoprite** (current: `_(unmapped)_`)
  1. `ean:6001224907292` — Homegrown Cooking Oil Blend 2L | **R79.99** | size: 2l | size:2l, store-brand, has-ean
  2. `ean:6001001000321` — Ritebrand Sunflower Seed Oil 2L | **R87.99** | size: 2l | size:2l, store-brand, has-ean
  3. `ean:6009668781485` — Pan Cooking Oil 2L | **R69.99** | size: 2l | size:2l, has-ean
- **SPAR (SPAR2U app)** (current: `_(unmapped)_`)
  1. `key:spar:savemor cooking oil 2l` — SAVEMOR Cooking Oil (2L) | **R76.99** | size: 2l | size:2l, store-brand
  2. `key:spar:spar sunflower oil 2l` — SPAR Sunflower Oil (2L) | **R84.99** | size: 2l | size:2l, store-brand
  3. `key:spar:pan cooking oil 2l` — Pan Cooking Oil (2L) | **R76.99** | size: 2l | size:2l
- **Woolworths** (current: `_(unmapped)_`)
  1. `ean:20123680` — Sunflower Oil 2 L | **R71.99** | size: 2 l | size:2 l, woolworths-own-label, has-ean

#### Parboiled long-grain rice (2kg bag) — `rice-2kg`

- **Checkers** (current: `_(unmapped)_`)
  1. `ean:6001001311922` — Checkers Housebrand Parboiled White Rice 2kg | **R27.99** | size: 2kg | size:2kg, store-brand, has-ean
  2. `ean:6009668781409` — Excella Long Grain Parboiled White Rice 2kg | **R34.99** | size: 2kg | size:2kg, has-ean
  3. `ean:6009881151119` — Golden Delight Long Grain White Parboiled Thai Rice 2kg | **R32.99** | size: 2kg | size:2kg, has-ean
- **Pick n Pay** (current: `_(unmapped)_`)
  1. `key:pnp:pnp white rice 2kg` — PnP White Rice 2kg | **R65.99** | size: 2kg | size:2kg, store-brand
  2. `key:pnp:allsome parboiled white rice 2kg` — Allsome Parboiled White Rice 2kg | **R29.99** | size: 2kg | size:2kg
  3. `key:pnp:golden delight long grain parboiled rice 2kg` — Golden Delight Long Grain Parboiled Rice 2kg | **R32.99** | size: 2kg | size:2kg
- **Shoprite** (current: `_(unmapped)_`)
  1. `ean:6001001001052` — Ritebrand Parboiled Medium Grain White Rice 2kg | **R28.99** | size: 2kg | size:2kg, store-brand, has-ean
  2. `ean:6009881151119` — Golden Delight Long Grain White Parboiled Thai Rice 2kg | **R31.99** | size: 2kg | size:2kg, has-ean
  3. `ean:6001231000191` — Tastic Long Grain Parboiled White Rice 2kg | **R44.99** (card: R34.99) | size: 2kg | size:2kg, national-brand, has-ean
- **SPAR (SPAR2U app)** (current: `_(unmapped)_`)
  1. `key:spar:spar long grain parboiled rice long grain parboiled 2kg` — SPAR Long Grain Parboiled Rice, Long Grain, Parboiled (2kg) | **R27.99** | size: 2kg | size:2kg, store-brand
  2. `key:spar:savemor medium grain white parboiled rice 2kg` — SAVEMOR Medium Grain White Parboiled Rice (2kg) | **R27.99** | size: 2kg | size:2kg, store-brand
  3. `key:spar:wilmar long grain parboiled white rice 2kg` — Wilmar Long Grain Parboiled White Rice (2kg) | **R36.99** | size: 2kg | size:2kg
- **Woolworths** (current: `_(unmapped)_`)
  1. `ean:6009189404528` — Parboiled Long Grain White Rice 2 kg | **R41.99** | size: 2 kg | size:2 kg, woolworths-own-label, has-ean
  2. `ean:6001231000191` — Tastic Parboiled Rice 2 kg | **R44.99** | size: 2 kg | size:2 kg, national-brand, has-ean
  3. `ean:6001168042028` — Spekko Long Grain Parboiled White Rice 2 kg | **R44.99** | size: 2 kg | size:2 kg, national-brand, has-ean

#### Cake wheat flour (2.5kg bag) — `cake-flour-2-5kg`

- **Checkers** (current: `_(unmapped)_`)
  1. `ean:700371694517` — Gideon Milling Cake Flour 2.5kg | **R49.99** | size: 2.5kg | size:2.5kg, has-ean
  2. `ean:6001205102562` — Snowflake Cake Wheat Flour 2.5kg | **R32.99** | size: 2.5kg | size:2.5kg, national-brand, has-ean
  3. `ean:6001256000770` — Golden Cloud Cake Wheat Flour 2.5kg | **R44.99** | size: 2.5kg | size:2.5kg, national-brand, has-ean
- **Pick n Pay** (current: `_(unmapped)_`)
  1. `key:pnp:no name cake wheat flour 2 5kg` — No Name Cake Wheat Flour 2.5kg | **R32.99** | size: 2.5kg | size:2.5kg, store-brand
  2. `key:pnp:snowflake cake flour 2 5kg` — Snowflake Cake Flour 2.5kg | **R41.99** | size: 2.5kg | size:2.5kg, national-brand
  3. `key:pnp:sasko cake wheat flour 2 5kg` — Sasko Cake Wheat Flour 2.5kg | **R32.99** | size: 2.5kg | size:2.5kg, national-brand
- **Shoprite** (current: `_(unmapped)_`)
  1. `ean:6001205102562` — Snowflake Cake Wheat Flour 2.5kg | **R41.99** (card: R32.99) | size: 2.5kg | size:2.5kg, national-brand, has-ean
  2. `ean:6001256000770` — Golden Cloud Cake Wheat Flour 2.5kg | **R44.99** | size: 2.5kg | size:2.5kg, national-brand, has-ean
  3. `ean:6001571010409` — SASKO Cake Wheat Flour Bag 2.5kg | **R45.99** | size: 2.5kg | size:2.5kg, national-brand, has-ean
- **SPAR (SPAR2U app)** (current: `_(unmapped)_`)
  1. `key:spar:spar cake wheat flour 2 5kg` — SPAR Cake Wheat Flour (2.5kg) | **R39.99** | size: 2.5kg | size:2.5kg, store-brand
  2. `key:spar:snowflake cake wheat flour 2 5kg` — Snowflake Cake Wheat Flour (2.5kg) | **R36.99** | size: 2.5kg | size:2.5kg, national-brand
  3. `key:spar:sasko cake wheat flour 2 5kg` — SASKO Cake Wheat Flour (2.5kg) | **R44.99** | size: 2.5kg | size:2.5kg, national-brand
- **Woolworths** (current: `_(unmapped)_`)
  1. `ean:6001205102562` — Snowflake Cake Wheat Flour 2.5 kg | **R41.99** | size: 2.5 kg | size:2.5 kg, national-brand, has-ean

#### Tagless black tea bags (100 tea bags) — `tea-bags-100s`

- **Checkers** (current: `_(unmapped)_`)
  1. `ean:6001001270847` — Checkers Housebrand Black Tea Blend Tagless Teabags 100 Pack | **R19.99** | size: 100 pack | size:100 pack, store-brand, has-ean
  2. `ean:8720608603275` — Glen African Blend Tea Bags 100 Pack | **R39.99** | size: 100 pack | size:100 pack, national-brand, has-ean
  3. `ean:6001156232257` — Trinco Black Tea Blend Tea Bags 100 Pack | **R39.99** | size: 100 pack | size:100 pack, national-brand, has-ean
- **Pick n Pay** (current: `_(unmapped)_`)
  1. `key:pnp:no name black tea 100 pack` — No Name Black Tea 100 Pack | **R28.99** | size: 100 pack | size:100 pack, store-brand
  2. `key:pnp:teeco tagless teabags in pouch 100 pack` — Teeco Tagless Teabags In Pouch 100 Pack | **R32.99** | size: 100 pack | size:100 pack
  3. `key:pnp:trinco tea bags pouch tagless 100 pack` — Trinco Tea Bags Pouch Tagless 100 Pack | **R39.99** | size: 100 pack | size:100 pack, national-brand
- **Shoprite** (current: `_(unmapped)_`)
  1. `ean:6001001000819` — Ritebrand Black Tea Blend Tagless Tea Bags 100 Pack | **R24.99** (card: R19.99) | size: 100 pack | size:100 pack, store-brand, has-ean
  2. `ean:6006822000116` — Tea Time Tea Blend Tagless Teabags 100 Pack | **R29.99** (card: R27.99) | size: 100 pack | size:100 pack, has-ean
  3. `ean:6001089121772` — Glen African Blend Tea Bags 100 Pack | **R39.99** | size: 100 pack | size:100 pack, national-brand, has-ean
- **SPAR (SPAR2U app)** (current: `_(unmapped)_`)
  1. `key:spar:spar black tea blend tagless teabags 100pk` — SPAR Black Tea Blend Tagless Teabags (100pk) | **R29.99** | size: 100pk | size:100pk, store-brand
  2. `key:spar:savemor tea blend tagless teabags 100pk` — SAVEMOR Tea Blend Tagless Teabags (100pk) | **R30.99** | size: 100pk | size:100pk, store-brand
  3. `key:spar:teaspoon tips tagless teabags 100pk` — Teaspoon Tips Tagless Teabags (100pk) | **R28.99** | size: 100pk | size:100pk
- **Woolworths** (current: `_(unmapped)_`)
  1. `ean:6009101265794` — One Cup Tagless Black Tea Bags 100 pk | **R45.99** | size: 100 pk | size:100 pk, woolworths-own-label, has-ean
  2. `ean:6001089120843` — Joko Tagless Tea Bags 100 pk | **R65.99** | size: 100 pk | size:100 pk, national-brand, has-ean
  3. `ean:6001156592016` — Five Roses Smooth Ceylon Blend Tagged Tea Bags 100 pk | **R134.99** | size: 100 pk | size:100 pk, national-brand, has-ean | **CHECK OUTLIER (>2.1× median ~R32.99)**

#### Instant coffee (200g jar/pouch) — `instant-coffee-200g`

- **Checkers** (current: `_(unmapped)_`)
  1. `ean:6001224584448` — Antigua Classic Medium Roast Instant Coffee 200g | **R139.99** | size: 200g | size:200g, has-ean
  2. `ean:6001001605632` — Antigua Continental Medium Roast Instant Coffee 200g | **R139.99** | size: 200g | size:200g, has-ean
  3. `ean:8711000055175` — Douwe Egberts Pure Gold Instant Coffee 200g | **R169.99** | size: 200g | size:200g, national-brand, has-ean
- **Pick n Pay** (current: `_(unmapped)_`)
  1. `key:pnp:melitta original 100 instant coffee 200g` — Melitta Original 100% Instant Coffee 200g | **R89.99** | size: 200g | size:200g
  2. `key:pnp:frisco original instant coffee refill 200g` — Frisco Original Instant Coffee Refill 200g | **R64.99** | size: 200g | size:200g, national-brand
  3. `key:pnp:frisco instant coffee granules pouch 200g` — Frisco Instant Coffee Granules Pouch 200g | **R64.99** | size: 200g | size:200g, national-brand
- **Shoprite** (current: `_(unmapped)_`)
  1. `ean:6001224584448` — Antigua Classic Medium Roast Instant Coffee 200g | **R139.99** (card: R109.99) | size: 200g | size:200g, has-ean
  2. `ean:6001001605625` — Antigua Brazilian Dark Roast Instant Coffee 200g | **R139.99** | size: 200g | size:200g, has-ean
  3. `ean:6001001605632` — Antigua Continental Medium Roast Instant Coffee 200g | **R139.99** | size: 200g | size:200g, has-ean
- **SPAR (SPAR2U app)** (current: `_(unmapped)_`)
  1. `key:spar:spar pure instant coffee classic 200g` — SPAR Pure Instant Coffee, Classic (200g) | **R142.99** | size: 200g | size:200g, store-brand
  2. `key:spar:frisco original instant coffee chicory 200g` — Frisco Original Instant Coffee & Chicory (200g) | **R67.99** | size: 200g | size:200g, national-brand
  3. `key:spar:jacobs origins 100 freeze dried instant coffee latin america 200g` — Jacobs Origins 100% Freeze Dried Instant Coffee, Latin America (200g) | **R179.99** | size: 200g | size:200g, national-brand
- **Woolworths** (current: `_(unmapped)_`)
  1. `ean:20144067` — Rich Roast Instant Coffee 200 g | **R144.99** | size: 200 g | size:200 g, woolworths-own-label, has-ean
  2. `ean:7613036412346` — Nescafè Gold Mild Instant Coffee 200 g | **R149.99** | size: 200 g | size:200 g, woolworths-own-label, has-ean
  3. `ean:8445290321602` — Nescafê Classic Crema Instant Coffee 200 g | **R149.99** | size: 200 g | size:200 g, woolworths-own-label, has-ean

#### Baked beans in tomato sauce (400g/410g tin) — `baked-beans-410g`

- **Checkers** (current: `_(unmapped)_`)
  1. `ean:6001224966541` — Homegrown Baked Beans in Tomato Sauce 410g | **R11.99** | size: 410g | size:410g, store-brand, has-ean
  2. `ean:6001001289191` — Checkers Housebrand Baked Beans In Tomato Sauce 410g | **R12.99** | size: 410g | size:410g, store-brand, has-ean
  3. `ean:6001001006330` — Pot O' Gold Baked Beans In Tomato Sauce 410g | **R27.00** | size: 410g | size:410g, has-ean
- **Pick n Pay** (current: `_(unmapped)_`)
  1. `key:pnp:no name baked beans in tomato sauce 410g` — No Name Baked Beans In Tomato Sauce 410g | **R12.99** | size: 410g | size:410g, store-brand
  2. `key:pnp:pantry pride baked beans in tomato sauce 400g` — Pantry Pride Baked Beans In Tomato Sauce 400g | **R9.99** | size: 400g | size:400g
  3. `key:pnp:dursots baked beans in tomato sauce 410g` — Dursots Baked Beans in Tomato Sauce 410g | **R12.99** | size: 410g | size:410g, national-brand
- **Shoprite** (current: `_(unmapped)_`)
  1. `ean:6001001001083` — Ritebrand Baked Beans in Tomato Sauce 410g | **R12.99** | size: 410g | size:410g, store-brand, has-ean
  2. `ean:6001224966541` — Homegrown Baked Beans in Tomato Sauce 410g | **R20.00** | size: 410g | size:410g, store-brand, has-ean
  3. `ean:6001001006330` — Pot O' Gold Baked Beans In Tomato Sauce 410g | **R15.99** | size: 410g | size:410g, has-ean
- **SPAR (SPAR2U app)** (current: `_(unmapped)_`)
  1. `key:spar:savemor baked beans in tomato sauce 410g` — SAVEMOR Baked Beans in Tomato Sauce (410g) | **R11.99** | size: 410g | size:410g, store-brand
  2. `key:spar:dursots baked beans in tomato sauce 410g` — Dursots Baked Beans in Tomato Sauce (410g) | **R15.49** | size: 410g | size:410g, national-brand
  3. `key:spar:koo baked beans in tomato sauce 400g` — KOO Baked Beans in Tomato Sauce (400g) | **R15.99** | size: 400g | size:400g, national-brand
- **Woolworths** (current: `_(unmapped)_`)
  1. `ean:20002480` — Baked Beans in Tomato Sauce 400 g | **R58.00** | size: 400 g | size:400 g, woolworths-own-label, has-ean | **CHECK OUTLIER (>2.1× median ~R15.49)**
  2. `ean:6009522310363` — Koo Baked Beans in Tomato Sauce 400 g | **R17.99** | size: 400 g | size:400 g, national-brand, has-ean

#### Pasta (macaroni/spaghetti) (500g pack) — `pasta-500g`

- **Checkers** (current: `_(unmapped)_`)
  1. `ean:6009880358304` — Mr. Pasta Macaroni 500g | **R16.99** | size: 500g | size:500g, has-ean
  2. `ean:6002504000108` — Mr. Pasta Spaghetti 500g | **R16.99** | size: 500g | size:500g, has-ean
  3. `ean:6002504000214` — Mr. Pasta Fusilli Pasta Screws 500g | **R18.99** | size: 500g | size:500g, has-ean
- **Pick n Pay** (current: `_(unmapped)_`)
  1. `key:pnp:no name macaroni pasta 500g` — No Name Macaroni Pasta 500g | **R16.99** | size: 500g | size:500g, store-brand
  2. `key:pnp:no name pasta spaghetti 500g` — No Name Pasta Spaghetti 500g | **R16.99** | size: 500g | size:500g, store-brand
  3. `key:pnp:no name pasta penne rigate 500g` — No Name Pasta Penne Rigate 500g | **R18.99** | size: 500g | size:500g, store-brand
- **Shoprite** (current: `_(unmapped)_`)
  1. `ean:6001001001274` — Ritebrand Spaghetti 500g | **R14.99** | size: 500g | size:500g, store-brand, has-ean
  2. `ean:6001001001281` — Ritebrand Macaroni 500g | **R14.99** | size: 500g | size:500g, store-brand, has-ean
  3. `ean:6002504000016` — Mr. Pasta Macaroni 500g | **R16.99** | size: 500g | size:500g, has-ean
- **SPAR (SPAR2U app)** (current: `_(unmapped)_`)
  1. `key:spar:spar italian style spaghetti 500g` — SPAR Italian Style Spaghetti (500g) | **R16.49** | size: 500g | size:500g, store-brand
  2. `key:spar:spar italian style macaroni 500g` — SPAR Italian Style Macaroni (500g) | **R16.49** | size: 500g | size:500g, store-brand
  3. `key:spar:spar signature selection penne 500g` — SPAR Signature Selection Penne (500g) | **R36.99** | size: 500g | size:500g, store-brand
- **Woolworths** (current: `_(unmapped)_`)
  1. `ean:6009223182665` — Whole Wheat Penne 500 g | **R47.99** | size: 500 g | size:500 g, woolworths-own-label, has-ean
  2. `ean:6009189404979` — Whole Wheat Spaghetti 500 g | **R47.99** | size: 500 g | size:500 g, woolworths-own-label, has-ean
  3. `ean:20074579` — Fusilli Pasta 500 g | **R49.99** | size: 500 g | size:500 g, woolworths-own-label, has-ean

#### Smooth peanut butter (400g jar) — `peanut-butter-400g`

- **Checkers** (current: `_(unmapped)_`)
  1. `ean:6001001312172` — Checkers Housebrand Smooth Peanut Butter 400g | **R38.99** | size: 400g | size:400g, store-brand, has-ean
  2. `ean:6001001611855` — Pot O' Gold Smooth Peanut Butter 400g | **R32.99** | size: 400g | size:400g, has-ean
  3. `ean:6001224518627` — Simple Truth 100% Roasted Smooth Peanut Butter 400g | **R47.99** | size: 400g | size:400g, has-ean
- **Pick n Pay** (current: `_(unmapped)_`)
  1. `key:pnp:no name smooth peanut butter 400g` — No Name Smooth Peanut Butter 400g | **R38.99** | size: 400g | size:400g, store-brand
  2. `key:pnp:no name no added salt sugar peanut butter 400g` — No Name No Added Salt & Sugar Peanut Butter 400g | **R38.99** | size: 400g | size:400g, store-brand
  3. `key:pnp:pnp chococlate peanut butter flavoured rusks 400g` — PnP Chococlate & Peanut Butter Flavoured Rusks 400g | **R74.99** | size: 400g | size:400g, store-brand
- **Shoprite** (current: `_(unmapped)_`)
  1. `ean:6001001002493` — Ritebrand Smooth Peanut Butter 400g | **R37.99** | size: 400g | size:400g, store-brand, has-ean
  2. `ean:6001001611855` — Pot O' Gold Smooth Peanut Butter 400g | **R42.99** (card: R32.99) | size: 400g | size:400g, has-ean
  3. `ean:6001069033538` — Yum Yum Smooth Peanut Butter 400g | **R52.99** | size: 400g | size:400g, national-brand, has-ean
- **SPAR (SPAR2U app)** (current: `_(unmapped)_`)
  1. `key:spar:spar peanut butter smooth 400g` — SPAR Peanut Butter, Smooth (400g) | **R46.99** | size: 400g | size:400g, store-brand
  2. `key:spar:spar peanut butter smooth no added sugar 400g` — SPAR Peanut Butter, Smooth, No Added Sugar (400g) | **R46.99** | size: 400g | size:400g, store-brand
  3. `key:spar:yum yum peanut butter ultra creamy 400g` — Yum Yum Peanut Butter, Ultra Creamy (400g) | **R52.99** | size: 400g | size:400g, national-brand
- **Woolworths** (current: `_(unmapped)_`)
  1. `ean:20026660` — Smooth Peanut Butter 400 g | **R54.99** | size: 400 g | size:400 g, woolworths-own-label, has-ean
  2. `ean:6001009012685` — No Added Salt and Sugar Peanut Butter 400 g | **R54.99** | size: 400 g | size:400 g, woolworths-own-label, has-ean
  3. `ean:6009173469533` — Double Crunch Peanut Butter 400 g | **R54.99** | size: 400 g | size:400 g, woolworths-own-label, has-ean

#### Margarine / brick spread (500g brick/tub) — `margarine-500g`

- **Checkers** (current: `_(unmapped)_`)
  1. `ean:6001224497434` — Flowergold Margarine 500g | **R27.99** | size: 500g | size:500g, has-ean
  2. `ean:6001250075002` — Wooden Spoon White Margarine 500g | **R32.99** | size: 500g | size:500g, has-ean
  3. `ean:6001250075019` — Wooden Spoon Yellow Margarine 500g | **R32.99** | size: 500g | size:500g, has-ean
- **Pick n Pay** (current: `_(unmapped)_`)
  1. `key:pnp:pnp best for bake margarine brick 500g` — PnP Best for Bake Margarine Brick 500g | **R24.99** | size: 500g | size:500g, store-brand
  2. `key:pnp:wooden spoon yellow margarine 500g` — Wooden Spoon Yellow Margarine 500g | **R32.99** | size: 500g | size:500g
  3. `key:pnp:rama 37 fat spread for bread 500g` — Rama 37% Fat Spread For Bread 500g | **R18.99** | size: 500g | size:500g, national-brand
- **Shoprite** (current: `_(unmapped)_`)
  1. `ean:6001114000959` — Canola Original Margarine 500g | **R27.99** (card: R19.99) | size: 500g | size:500g, has-ean
  2. `ean:6001250075002` — Wooden Spoon White Margarine 500g | **R32.99** (card: R24.99) | size: 500g | size:500g, has-ean
  3. `ean:6001250075019` — Wooden Spoon Yellow Margarine 500g | **R32.99** (card: R24.99) | size: 500g | size:500g, has-ean
- **SPAR (SPAR2U app)** (current: `_(unmapped)_`)
  1. `key:spar:spar margarine brick 500g` — SPAR Margarine, Brick (500g) | **R27.99** | size: 500g | size:500g, store-brand
  2. `key:spar:spar margarine tub 500g` — SPAR Margarine Tub (500g) | **R39.99** | size: 500g | size:500g, store-brand
  3. `key:spar:wooden spoon yellow margarine 500g` — Wooden Spoon Yellow Margarine (500g) | **R29.99** | size: 500g | size:500g
- **Woolworths** (current: `_(unmapped)_`)
  1. `ean:6009710390566` — Rama Spread 500 g | **R32.99** | size: 500 g | size:500 g, national-brand, has-ean
  2. `ean:6009710390184` — Rama Original 500 g | **R36.99** | size: 500 g | size:500 g, national-brand, has-ean
  3. `ean:6009710390702` — Flora 50% Plant Spread™ 500 g | **R44.99** | size: 500 g | size:500 g, national-brand, has-ean

#### Cheddar cheese (400g block) — `cheddar-400g`

- **Checkers** (current: `_(unmapped)_`)
  1. `ean:6001049014113` — Parmalat White Cheddar Cheese Pack 400g | **R99.99** | size: 400g | size:400g, national-brand, has-ean
- **Pick n Pay** (current: `_(unmapped)_`)
  1. `key:pnp:parmalat cheddar cheese 400g` — Parmalat Cheddar Cheese 400g | **R104.99** | size: 400g | size:400g, national-brand
- **Shoprite** (current: `_(unmapped)_`)
  - _No exact-size candidates found in current catalogue._
- **SPAR (SPAR2U app)** (current: `_(unmapped)_`)
  1. `key:spar:spar cheddar cheese 400g` — SPAR Cheddar Cheese (400g) | **R87.99** | size: 400g | size:400g, store-brand
- **Woolworths** (current: `_(unmapped)_`)
  1. `ean:6009101877430` — Cheddar Cheese 400 g | **R99.99** | size: 400 g | size:400 g, woolworths-own-label, has-ean
  2. `ean:20143268` — Mild Cheddar Cheese 400 g | **R99.99** | size: 400 g | size:400 g, woolworths-own-label, has-ean

#### Tomato sauce (700ml bottle) — `tomato-sauce-700ml`

- **Checkers** (current: `_(unmapped)_`)
  1. `ean:6001030003966` — Wellington's Full Flavour Tomato Sauce 700ml | **R37.99** | size: 700ml | size:700ml, national-brand, has-ean
  2. `ean:6001030003553` — Wellington's Ketchup Style Tomato Sauce 700ml | **R37.99** | size: 700ml | size:700ml, national-brand, has-ean
  3. `ean:60019578` — ALL GOLD Tomato Sauce Bottle 700ml | **R41.99** | size: 700ml | size:700ml, national-brand, has-ean
- **Pick n Pay** (current: `_(unmapped)_`)
  1. `key:pnp:no name tomato sauce 700ml` — No Name Tomato Sauce 700ml | **R22.99** | size: 700ml | size:700ml, store-brand
  2. `key:pnp:pnp tomato sauce 700ml` — PnP Tomato Sauce 700ml | **R34.99** | size: 700ml | size:700ml, store-brand
  3. `key:pnp:all gold tomato sauce 700ml` — All Gold Tomato Sauce 700ml | **R34.99** | size: 700ml | size:700ml, national-brand
- **Shoprite** (current: `_(unmapped)_`)
  1. `ean:6001224496376` — Homegrown Tomato Sauce 700ml | **R34.99** | size: 700ml | size:700ml, store-brand, has-ean
  2. `ean:6001030003966` — Wellington's Full Flavour Tomato Sauce 700ml | **R37.99** | size: 700ml | size:700ml, national-brand, has-ean
  3. `ean:6001030003553` — Wellington's Ketchup Style Tomato Sauce 700ml | **R37.99** | size: 700ml | size:700ml, national-brand, has-ean
- **SPAR (SPAR2U app)** (current: `_(unmapped)_`)
  1. `key:spar:spar tomato sauce 700ml` — SPAR Tomato Sauce (700ml) | **R34.99** | size: 700ml | size:700ml, store-brand
  2. `key:spar:all gold tomato sauce 700ml` — ALL GOLD Tomato Sauce (700ml) | **R34.99** | size: 700ml | size:700ml, national-brand
- **Woolworths** (current: `_(unmapped)_`)
  1. `ean:60019578` — All Gold Original Tomato Sauce 700 ml | **R41.99** | size: 700 ml | size:700 ml, national-brand, has-ean

#### Iodated table salt (1kg pack) — `salt-1kg`

- **Checkers** (current: `_(unmapped)_`)
  1. `ean:6001001291644` — Checkers Housebrand Table Salt 1kg | **R25.00** | size: 1kg | size:1kg, store-brand, has-ean
  2. `ean:6001021023119` — Cerebos Iodated Table Salt Pack 1kg | **R44.00** | size: 1kg | size:1kg, national-brand, has-ean
- **Pick n Pay** (current: `_(unmapped)_`)
  1. `key:pnp:no name iodated table salt 1kg` — No Name Iodated Table Salt 1kg | **R14.99** | size: 1kg | size:1kg, store-brand
  2. `key:pnp:etosha iodated table salt 1kg` — Etosha Iodated Table Salt 1kg | **R14.99** | size: 1kg | size:1kg
  3. `key:pnp:suchets iodated kitchen salt 1kg` — Suchets Iodated Kitchen Salt 1kg | **R25.99** | size: 1kg | size:1kg
- **Shoprite** (current: `_(unmapped)_`)
  1. `ean:6001001001199` — Ritebrand Table Salt 1kg | **R25.00** | size: 1kg | size:1kg, store-brand, has-ean
  2. `ean:6001021023119` — Cerebos Iodated Table Salt Pack 1kg | **R44.00** | size: 1kg | size:1kg, national-brand, has-ean
- **SPAR (SPAR2U app)** (current: `_(unmapped)_`)
  1. `key:spar:spar iodated salt medium 1kg` — SPAR Iodated Salt, Medium (1kg) | **R17.99** | size: 1kg | size:1kg, store-brand
  2. `key:spar:spar iodated refined salt 1kg` — SPAR Iodated Refined Salt (1kg) | **R21.49** | size: 1kg | size:1kg, store-brand
  3. `key:spar:cerebos iodated table salt 1kg` — Cerebos Iodated Table Salt (1kg) | **R19.99** | size: 1kg | size:1kg, national-brand
- **Woolworths** (current: `_(unmapped)_`)
  1. `ean:6001021023119` — Cerebos Iodated Table Salt 1 kg | **R25.99** | size: 1 kg | size:1 kg, national-brand, has-ean

#### Rolled oats (1kg box/bag) — `oats-1kg`

- **Checkers** (current: `_(unmapped)_`)
  1. `ean:6002680000312` — Bokomo Traditional Wholegrain Rolled Oats 1kg | **R42.99** | size: 1kg | size:1kg, national-brand, has-ean
  2. `ean:6001275000003` — Jungle Oats 1kg | **R49.99** | size: 1kg | size:1kg, national-brand, has-ean
  3. `ean:6009518201361` — Jungle Oats Large Tiger Oat Flakes Porridge 1kg | **R74.99** | size: 1kg | size:1kg, national-brand, has-ean
- **Pick n Pay** (current: `_(unmapped)_`)
  1. `key:pnp:no name live well quick cooking oats 1kg` — No Name Live Well Quick Cooking Oats 1kg | **R39.99** | size: 1kg | size:1kg, store-brand
  2. `key:pnp:early morning quick cooking oats 1kg` — Early Morning Quick Cooking Oats 1kg | **R33.99** | size: 1kg | size:1kg
  3. `key:pnp:health connection rolled oats 1kg` — Health Connection Rolled Oats 1kg | **R89.99** | size: 1kg | size:1kg
- **Shoprite** (current: `_(unmapped)_`)
  1. `ean:6001001003018` — Ritebrand Oats 1kg | **R36.99** | size: 1kg | size:1kg, store-brand, has-ean
  2. `ean:6009518203013` — Jungle Oats 1kg | **R49.99** | size: 1kg | size:1kg, national-brand, has-ean
  3. `ean:6002680000312` — Bokomo Traditional Wholegrain Rolled Oats 1kg | **R99.00** | size: 1kg | size:1kg, national-brand, has-ean | **CHECK OUTLIER (>2.1× median ~R43.99)**
- **SPAR (SPAR2U app)** (current: `_(unmapped)_`)
  1. `key:spar:bokomo traditional oats 1kg` — Bokomo Traditional Oats (1kg) | **R43.99** | size: 1kg | size:1kg, national-brand
  2. `key:spar:jungle oats 1kg` — Jungle Oats (1kg) | **R46.99** | size: 1kg | size:1kg, national-brand
- **Woolworths** (current: `_(unmapped)_`)
  1. `ean:6009101343263` — Rolled Oats 1 kg | **R47.99** | size: 1 kg | size:1 kg, woolworths-own-label, has-ean
  2. `ean:6009101343270` — Quick Oats 1 kg | **R47.99** | size: 1 kg | size:1 kg, woolworths-own-label, has-ean
  3. `ean:6001275000003` — Jungle Oats 1 kg | **R48.99** | size: 1 kg | size:1 kg, national-brand, has-ean

#### Carbonated cold drink (2L bottle) — `cold-drink-2l`

- **Checkers** (current: `_(unmapped)_`)
  1. `ean:5449000105660` — Sparletta Soft Drink Creme Soda Bottle 2L | **R21.99** | size: 2l | size:2l, store-brand, has-ean
  2. `ean:5449000121509` — Sparletta Iron Brew Soft Drink 2L | **R21.99** | size: 2l | size:2l, store-brand, has-ean
  3. `ean:5449000180056` — Sparletta Soft Drink Sparberry Bottle 2L | **R21.99** | size: 2l | size:2l, store-brand, has-ean
- **Pick n Pay** (current: `_(unmapped)_`)
  1. `key:pnp:sparletta creme soda 2l` — Sparletta Creme Soda 2L | **R17.99** | size: 2l | size:2l, store-brand
  2. `key:pnp:sparletta sparberry 2l` — Sparletta Sparberry 2L | **R17.99** | size: 2l | size:2l, store-brand
  3. `key:pnp:sparletta pine nut 2l` — Sparletta Pine Nut 2L | **R17.99** | size: 2l | size:2l, store-brand
- **Shoprite** (current: `_(unmapped)_`)
  1. `ean:5449000003768` — Fanta Pineapple Flavoured Sparkling Drink 2L | **R21.99** | size: 2l | size:2l, store-brand, has-ean
  2. `ean:5449000105660` — Sparletta Soft Drink Creme Soda Bottle 2L | **R34.00** | size: 2l | size:2l, store-brand, has-ean
  3. `ean:6001134297308` — Sparletta Iron Brew Soft Drink 2L | **R34.00** | size: 2l | size:2l, store-brand, has-ean
- **SPAR (SPAR2U app)** (current: `_(unmapped)_`)
  1. `key:spar:sparletta soft drink iron brew 2l` — Sparletta Soft Drink, Iron Brew (2L) | **R18.99** | size: 2l | size:2l, store-brand
  2. `key:spar:sparletta soft drink pine nut 2l` — Sparletta Soft Drink, Pine Nut (2L) | **R18.99** | size: 2l | size:2l, store-brand
  3. `key:spar:sparletta soft drink sparberry 2l` — Sparletta Soft Drink, Sparberry (2L) | **R18.99** | size: 2l | size:2l, store-brand
- **Woolworths** (current: `_(unmapped)_`)
  1. `ean:6001134087305` — Sparletta Creme Soda 2 L | **R18.99** | size: 2 l | size:2 l, woolworths-own-label, has-ean
  2. `ean:6001134687307` — Sparletta Sparberry 2 L | **R18.99** | size: 2 l | size:2 l, woolworths-own-label, has-ean
  3. `ean:5449000010049` — Fanta Sparkling Orange Flavoured Drink 2 L | **R21.99** | size: 2 l | size:2 l, store-brand, has-ean

#### Toilet paper (1-ply or 2-ply) (9 rolls) — `toilet-paper-9s`

- **Checkers** (current: `_(unmapped)_`)
  1. `ean:6001070951401` — Twinsaver 3 Ply Luxury Toilet Tissue Rolls 9 Pack | **R94.99** | size: 9 pack | size:9 pack, national-brand, has-ean
  2. `ean:6001070113243` — Twinsaver Classic 2-Ply Toilet Tissue Rolls 9 Pack | **R94.99** | size: 9 pack | size:9 pack, national-brand, has-ean
  3. `ean:6001019002232` — Baby Soft Fresh White 2 Ply Toilet Tissue Roll 9 Pack | **R96.99** | size: 9 pack | size:9 pack, national-brand, has-ean
- **Pick n Pay** (current: `_(unmapped)_`)
  1. `key:pnp:no name mini 2 ply toilet paper 9 pack` — No Name Mini 2 Ply Toilet Paper 9 Pack | **R49.99** | size: 9 pack | size:9 pack, store-brand
  2. `key:pnp:no name 2 ply toilet paper 9 pack` — No Name 2-Ply Toilet Paper 9 Pack | **R69.99** | size: 9 pack | size:9 pack, store-brand
  3. `key:pnp:dinu white rose toilet rolls 2 ply 9s` — Dinu White Rose Toilet Rolls 2 Ply 9s | **R89.99** | size: 9s | size:9s
- **Shoprite** (current: `_(unmapped)_`)
  1. `ean:6001224579352` — Ritebrand 2-Ply Mini Toilet Rolls 9 Pack | **R49.99** | size: 9 pack | size:9 pack, store-brand, has-ean
  2. `ean:6001001002806` — Ritebrand 2 Ply Toilet Rolls 9 Pack | **R69.99** | size: 9 pack | size:9 pack, store-brand, has-ean
  3. `ean:6001070950053` — Twinsaver Classic 2-Ply Mini Toilet Tissue Roll 9 Pack | **R59.99** | size: 9 pack | size:9 pack, national-brand, has-ean
- **SPAR (SPAR2U app)** (current: `_(unmapped)_`)
  1. `key:spar:spar mini toilet rolls 1ply 300 sheets 9s` — SPAR Mini Toilet Rolls, 1Ply, 300 Sheets (9s) | **R32.99** | size: 9s | size:9s, store-brand
  2. `key:spar:spar 2 ply toilet tissue 9pk` — SPAR 2 Ply Toilet Tissue (9pk) | **R69.99** | size: 9pk | size:9pk, store-brand
  3. `key:spar:twinsaver luxury 3 ply toilet tissue 9pk` — Twinsaver Luxury 3-Ply Toilet Tissue (9pk) | **R96.99** | size: 9pk | size:9pk, national-brand
- **Woolworths** (current: `_(unmapped)_`)
  1. `ean:20183714` — Super Soft 2 Ply Toilet Paper 9 pk | **R79.99** | size: 9 pk | size:9 pk, woolworths-own-label, has-ean
  2. `ean:6009223937166` — Luxury Silky Soft 3 Ply Toilet Paper 9 pk | **R94.99** | size: 9 pk | size:9 pk, woolworths-own-label, has-ean

#### Laundry washing powder (2kg bag/box) — `washing-powder-2kg`

- **Checkers** (current: `_(unmapped)_`)
  1. `ean:6001085126719` — Surf Hand Washing Powder 2kg | **R62.99** | size: 2kg | size:2kg, national-brand, has-ean
  2. `ean:6001085126573` — OMO Supersoak Hand Washing Powder 2kg | **R74.99** | size: 2kg | size:2kg, national-brand, has-ean
  3. `ean:6009678261472` — MAQ Hand Washing Powder 2kg | **R76.99** | size: 2kg | size:2kg, national-brand, has-ean
- **Pick n Pay** (current: `_(unmapped)_`)
  1. `key:pnp:no name hand washing powder 2kg` — No Name Hand Washing Powder 2kg | **R69.99** | size: 2kg | size:2kg, store-brand
  2. `key:pnp:ultra auto washing powder 2kg` — Ultra Auto Washing Powder 2kg | **R79.99** | size: 2kg | size:2kg
  3. `key:pnp:maq auto washing powder 2kg` — Maq Auto Washing Powder 2kg | **R69.99** | size: 2kg | size:2kg, national-brand
- **Shoprite** (current: `_(unmapped)_`)
  1. `ean:6001224874174` — Optimo Auto Washing Powder 2kg | **R89.99** | size: 2kg | size:2kg, has-ean
  2. `ean:6001085126719` — Surf Hand Washing Powder 2kg | **R62.99** | size: 2kg | size:2kg, national-brand, has-ean
  3. `ean:6009678261472` — MAQ Hand Washing Powder 2kg | **R76.99** | size: 2kg | size:2kg, national-brand, has-ean
- **SPAR (SPAR2U app)** (current: `_(unmapped)_`)
  1. `key:spar:surf hand washing powder 2kg` — Surf Hand Washing Powder (2kg) | **R64.99** | size: 2kg | size:2kg, national-brand
  2. `key:spar:maq hand washing powder 2kg` — MAQ Hand Washing Powder (2kg) | **R79.99** | size: 2kg | size:2kg, national-brand
  3. `key:spar:maq auto washing powder 2kg` — MAQ Auto Washing Powder (2kg) | **R81.99** | size: 2kg | size:2kg, national-brand
- **Woolworths** (current: `_(unmapped)_`)
  1. `ean:6001085126757` — Skip Anti-Ageing Auto Washing Powder 2 kg | **R99.99** | size: 2 kg | size:2 kg, woolworths-own-label, has-ean
  2. `ean:6001087365437` — Omo Auto Laundry Washing Powder 2 kg | **R94.99** | size: 2 kg | size:2 kg, national-brand, has-ean
  3. `ean:6001085126733` — OMO Auto Washing Powder 2 kg | **R94.99** | size: 2 kg | size:2 kg, national-brand, has-ean

#### Dishwashing liquid (750ml bottle) — `dishwashing-liquid-750ml`

- **Checkers** (current: `_(unmapped)_`)
  1. `ean:6001001287319` — Checkers Housebrand Lemon Dishwashing Liquid 750ml | **R27.99** | size: 750ml | size:750ml, store-brand, has-ean
  2. `ean:6001001614153` — Checkers Housebrand Spearmint Dishwashing Liquid 750ml | **R27.99** | size: 750ml | size:750ml, store-brand, has-ean
  3. `ean:6001001429016` — Checkers Housebrand Antibacterial Dishwashing Liquid 750ml | **R33.99** | size: 750ml | size:750ml, store-brand, has-ean
- **Pick n Pay** (current: `_(unmapped)_`)
  1. `key:pnp:no name dishwashing liquid 750ml` — No Name Dishwashing Liquid 750ml | **R29.99** | size: 750ml | size:750ml, store-brand
  2. `key:pnp:no name citrus antibacterial dishwashing liquid 750ml` — No Name Citrus Antibacterial Dishwashing Liquid 750ml | **R34.99** | size: 750ml | size:750ml, store-brand
  3. `key:pnp:plush dishwashing liquid 750ml` — Plush Dishwashing Liquid 750ml | **R29.99** | size: 750ml | size:750ml
- **Shoprite** (current: `_(unmapped)_`)
  1. `ean:6001425005186` — Plush Supreme Lemon Dishwashing Liquid 750ml | **R29.99** | size: 750ml | size:750ml, has-ean
  2. `ean:5601068011547` — Sunlight Original Dishwashing Liquid 750ml | **R36.99** (card: R31.99) | size: 750ml | size:750ml, national-brand, has-ean
  3. `ean:6001087404020` — Sunlight Platinum Ultra Power Dishwashing Liquid 750ml | **R39.99** | size: 750ml | size:750ml, national-brand, has-ean
- **SPAR (SPAR2U app)** (current: `_(unmapped)_`)
  1. `key:spar:savemor dishwashing liquid 750ml` — SAVEMOR Dishwashing Liquid (750ml) | **R24.99** | size: 750ml | size:750ml, store-brand
  2. `key:spar:homecare by spar dishwashing liquid lemon 750ml` — HOMECARE BY SPAR Dishwashing Liquid, Lemon (750ml) | **R31.99** | size: 750ml | size:750ml, store-brand
  3. `key:spar:homecare by spar dishwashing liquid green tea 750ml` — HOMECARE BY SPAR Dishwashing Liquid, Green Tea (750ml) | **R37.99** | size: 750ml | size:750ml, store-brand
- **Woolworths** (current: `_(unmapped)_`)
  1. `ean:20003784` — W.Lab Zesty Lime Dishwash Liquid 750 ml | **R50.00** | size: 750 ml | size:750 ml, woolworths-own-label, has-ean
  2. `ean:6001009020093` — W.Lab 3 in 1 Pink Grapefruit Dishwash Liquid 750 ml | **R37.99** | size: 750 ml | size:750 ml, woolworths-own-label, has-ean
  3. `ean:20138868` — W.Lab 3 in 1 Citrus Anti-Bacterial Dishwash Liquid 750 ml | **R37.99** | size: 750 ml | size:750 ml, woolworths-own-label, has-ean

#### Toothpaste (100ml tube) — `toothpaste-100ml`

- **Checkers** (current: `_(unmapped)_`)
  1. `ean:6001001600569` — Oralwise Tri Protect Toothpaste 100ml | **R19.99** | size: 100ml | size:100ml, has-ean
  2. `ean:8934839114572` — Pepsodent Green Tea Toothpaste 100ml | **R29.99** | size: 100ml | size:100ml, has-ean
  3. `ean:6001001600576` — Renew Oralcare Herbal Botanical Action Fluoride Toothpaste 100ml | **R19.99** | size: 100ml | size:100ml, has-ean
- **Pick n Pay** (current: `_(unmapped)_`)
  1. `key:pnp:aquafresh fresh minty toothpaste 100ml` — Aquafresh Fresh & Minty Toothpaste 100ml | **R30.00** | size: 100ml | size:100ml, national-brand
  2. `key:pnp:aquafresh mild minty toothpaste 100ml` — Aquafresh Mild & Minty Toothpaste 100ml | **R30.00** | size: 100ml | size:100ml, national-brand
  3. `key:pnp:aquafresh herbal toothpaste 100ml` — Aquafresh Herbal Toothpaste 100ml | **R30.00** | size: 100ml | size:100ml, national-brand
- **Shoprite** (current: `_(unmapped)_`)
  1. `ean:8850006321263` — Colgate Herbal Fluoride Toothpaste 100ml | **R40.00** | size: 100ml | size:100ml, national-brand, has-ean
  2. `ean:6001076121808` — Aquafresh All-in-One Protection Herbal Fluoride Toothpaste 100ml | **R25.99** (card: R17.99) | size: 100ml | size:100ml, national-brand, has-ean
  3. `ean:6001076001025` — Aquafresh All-in-One Protection Fresh & Minty Fluoride Toothpaste 100ml | **R25.99** (card: R17.99) | size: 100ml | size:100ml, national-brand, has-ean
- **SPAR (SPAR2U app)** (current: `_(unmapped)_`)
  1. `key:spar:pepsodent fluoride toothpaste green tea 100ml` — Pepsodent Fluoride Toothpaste, Green Tea (100ml) | **R24.99** | size: 100ml | size:100ml
  2. `key:spar:colgate fluoride toothpaste herbal 100ml` — Colgate Fluoride Toothpaste, Herbal (100ml) | **R37.99** | size: 100ml | size:100ml, national-brand
  3. `key:spar:aquafresh all in one protection fluoride toothpaste fresh minty 100ml` — Aquafresh All-in-One Protection Fluoride Toothpaste, Fresh & Minty (100ml) | **R26.99** | size: 100ml | size:100ml, national-brand
- **Woolworths** (current: `_(unmapped)_`)
  1. `ean:6001076001025` — Aquafresh Fresh and Minty Toothpaste 100 ml | **R64.78** | size: 100 ml | size:100 ml, national-brand, has-ean | **CHECK OUTLIER (>2.1× median ~R26.99)**
  2. `ean:6001076001032` — Aquafresh Mild and Minty Toothpaste 100 ml | **R64.78** | size: 100 ml | size:100 ml, national-brand, has-ean | **CHECK OUTLIER (>2.1× median ~R26.99)**
  3. `ean:6001076121808` — Aquafresh Herbal Toothpaste 100 ml | **R64.78** | size: 100 ml | size:100 ml, national-brand, has-ean | **CHECK OUTLIER (>2.1× median ~R26.99)**

#### Pilchards in tomato sauce (400g tin) — `pilchards-400g`

- **Checkers** (current: `_(unmapped)_`)
  1. `ean:6001115001535` — Lucky Star Pilchards in Tomato Sauce 400g | **R34.99** | size: 400g | size:400g, national-brand, has-ean
- **Pick n Pay** (current: `_(unmapped)_`)
  1. `key:pnp:no name pilchards in tomato sauce 400g` — No Name Pilchards In Tomato Sauce 400g | **R26.99** | size: 400g | size:400g, store-brand
  2. `key:pnp:saldanha pilchards in tomato sauce 400g` — Saldanha Pilchards In Tomato Sauce 400g | **R30.99** | size: 400g | size:400g, national-brand
  3. `key:pnp:lucky star pilchards in peri peri sauce 400g` — Lucky Star Pilchards in Peri Peri Sauce 400g | **R35.99** | size: 400g | size:400g, national-brand
- **Shoprite** (current: `_(unmapped)_`)
  1. `ean:6001115000606` — Lucky Star Pilchards in Tomato Sauce 400g | **R34.99** | size: 400g | size:400g, national-brand, has-ean
  2. `ean:6001115005083` — Lucky Star Pilchards in Peri-Peri Sauce 400g | **R34.99** | size: 400g | size:400g, national-brand, has-ean
- **SPAR (SPAR2U app)** (current: `_(unmapped)_`)
  1. `key:spar:spar pilchards in tomato sauce 400g` — SPAR Pilchards in Tomato Sauce (400g) | **R29.99** | size: 400g | size:400g, store-brand
  2. `key:spar:koo pilchards in tomato sauce 400g` — KOO Pilchards in Tomato Sauce (400g) | **R31.99** | size: 400g | size:400g
  3. `key:spar:lucky star pilchards in tomato sauce 400g` — Lucky Star Pilchards in Tomato Sauce (400g) | **R34.99** | size: 400g | size:400g, national-brand
- **Woolworths** (current: `_(unmapped)_`)
  1. `ean:6001115001535` — Lucky Star Pilchards in Tomato Sauce 400 g | **R36.99** | size: 400 g | size:400 g, national-brand, has-ean

#### Tinned chopped/whole tomatoes (400g/410g tin) — `tinned-tomatoes-400g`

- **Checkers** (current: `_(unmapped)_`)
  1. `ean:6001317040349` — Miami Indian Style Diced Tomatoes 410g | **R19.99** | size: 410g | size:410g, has-ean
  2. `ean:6001317040356` — Miami Mexican Style Diced Tomatoes 410g | **R19.99** | size: 410g | size:410g, has-ean
  3. `ean:6001317040332` — Miami Italian Style Italian Style Diced Tomatoes 410g | **R19.99** | size: 410g | size:410g, has-ean
- **Pick n Pay** (current: `_(unmapped)_`)
  1. `key:pnp:pnp live well whole peeled tomatoes 400g` — PnP Live Well Whole Peeled Tomatoes 400g | **R24.99** | size: 400g | size:400g, store-brand
  2. `key:pnp:pnp live well diced peeled tomatoes 400g` — PnP Live Well Diced Peeled Tomatoes 400g | **R24.99** | size: 400g | size:400g, store-brand
  3. `key:pnp:regano italian whole peeled tomatoes 400g` — Regano Italian Whole Peeled Tomatoes 400g | **R19.99** | size: 400g | size:400g
- **Shoprite** (current: `_(unmapped)_`)
  1. `ean:6001001279970` — Pot O' Gold Diced Italian Tomatoes In Juice 400g | **R24.99** | size: 400g | size:400g, has-ean
- **SPAR (SPAR2U app)** (current: `_(unmapped)_`)
  1. `key:spar:spar diced tomatoes 400g` — SPAR Diced Tomatoes (400g) | **R21.99** | size: 400g | size:400g, store-brand
  2. `key:spar:spar whole peeled tomatoes in tomato juice choice grade 400g` — SPAR Whole Peeled Tomatoes in Tomato Juice, Choice Grade (400g) | **R24.99** | size: 400g | size:400g, store-brand
  3. `key:spar:mayfair italian whole peeled tomatoes in tomato juice 400g` — Mayfair Italian Whole Peeled Tomatoes in Tomato Juice (400g) | **R19.99** | size: 400g | size:400g
- **Woolworths** (current: `_(unmapped)_`)
  1. `ean:6001009035981` — Organic Italian Chopped Tomatoes 400 g | **R39.99** | size: 400 g | size:400 g, woolworths-own-label, has-ean
  2. `ean:6009217888436` — Organic™ Whole Peeled Tomatoes 400 g | **R39.99** | size: 400 g | size:400 g, woolworths-own-label, has-ean
  3. `ean:20108809` — Diced Tomatoes 400 g | **R40.00** | size: 400 g | size:400 g, woolworths-own-label, has-ean

#### Corn flakes cereal (500g box) — `cornflakes-500g`

- **Checkers** (current: `_(unmapped)_`)
  1. `ean:6001001495561` — Checkers Housebrand Corn Flakes Cereal 500g | **R29.99** | size: 500g | size:500g, store-brand, has-ean
  2. `ean:6003678180306` — Simple Truth Gluten Free Corn Flakes 500g | **R69.99** | size: 500g | size:500g, has-ean
  3. `ean:6001052001506` — Bokomo Corn Flakes 500g | **R49.99** | size: 500g | size:500g, national-brand, has-ean
- **Pick n Pay** (current: `_(unmapped)_`)
  1. `key:pnp:bokomo corn flakes 500g` — Bokomo Corn Flakes 500g | **R52.99** | size: 500g | size:500g, national-brand
  2. `key:pnp:kellogg s corn flakes 500g` — Kellogg's Corn Flakes 500g | **R56.99** | size: 500g | size:500g, national-brand
- **Shoprite** (current: `_(unmapped)_`)
  1. `ean:6001001495585` — Ritebrand Corn Flakes 500g | **R34.99** (card: R24.99) | size: 500g | size:500g, store-brand, has-ean
  2. `ean:6001052001506` — Bokomo Corn Flakes 500g | **R49.99** | size: 500g | size:500g, national-brand, has-ean
  3. `ean:4003994111901` — Kellogg's Corn Flakes Toasted Golden Cereal Flakes 500g | **R59.99** | size: 500g | size:500g, national-brand, has-ean
- **SPAR (SPAR2U app)** (current: `_(unmapped)_`)
  1. `key:spar:spar golden corn flakes 500g` — SPAR Golden Corn Flakes (500g) | **R42.99** | size: 500g | size:500g, store-brand
  2. `key:spar:bokomo corn flakes 500g` — Bokomo Corn Flakes (500g) | **R45.99** | size: 500g | size:500g, national-brand
  3. `key:spar:kellogg s corn flakes toasted golden cereal flakes 500g` — Kellogg's Corn Flakes Toasted Golden Cereal Flakes (500g) | **R59.99** | size: 500g | size:500g, national-brand
- **Woolworths** (current: `_(unmapped)_`)
  1. `ean:6001306015501` — Kellogg's Corn Flakes 500 g | **R58.99** | size: 500 g | size:500 g, national-brand, has-ean

## Health & Baby Basket (4 items × 8 shops)

### Tier: Branded Basket

#### Baby nappies size 3 (Size 3, 58–60 pack) — `nappies-size-3-60s`

- **Checkers** (current: `_(unmapped)_`)
  1. `ean:8001090697585` — Pampers Premium Care Size 3 Disposable Nappy Pants 58 Pack | **R219.99** | size: 58 pack | size:58 pack, brand, has-ean
- **Pick n Pay** (current: `_(unmapped)_`)
  1. `key:pnp:pampers premium care size 3 60 nappies` — Pampers Premium Care Size 3 60 Nappies | **R249.99** | size: 60 nappies | size:60 nappies, brand
  2. `key:pnp:huggies extra care size 3 60 nappies` — Huggies Extra Care Size 3, 60 Nappies | **R326.99** | size: 60 nappies | size:60 nappies, brand
  3. `key:pnp:huggies dry comfort nappies jumbo pack size 3 60 pack` — Huggies Dry Comfort Nappies Jumbo Pack Size 3 60 Pack | **R300.00** | size: 60 pack | size:60 pack, brand
- **Shoprite** (current: `_(unmapped)_`)
  1. `ean:6001019913453` — Huggies Dry Comfort Size 3 Disposable Nappies 60 Pack | **R300.00** | size: 60 pack | size:60 pack, brand, has-ean
  2. `ean:6001019910698` — Huggies Gold Skin Soft Size 3 Disposable Nappies 58 Pack | **R300.00** | size: 58 pack | size:58 pack, brand, has-ean
- **SPAR (SPAR2U app)** (current: `_(unmapped)_`)
  1. `key:spar:pampers disposable nappies size 3 58pk` — Pampers Disposable Nappies, Size 3 (58pk) | **R248.99** | size: 58pk | size:58pk, brand
  2. `key:spar:huggies dry comfort disposable nappies size 3 60pk` — Huggies Dry Comfort Disposable Nappies, Size 3 (60pk) | **R199.99** | size: 60pk | size:60pk, brand
  3. `key:spar:huggies gold disposable nappy pants size 3 62pk` — Huggies Gold Disposable Nappy Pants, Size 3 (62pk) | **R209.99** | size: 62pk | size:62pk, brand
- **Woolworths** (current: `_(unmapped)_`)
  - _No exact-size candidates found in current catalogue._
- **Makro** (current: `_(unmapped)_`)
  - _No exact-size candidates found in current catalogue._
- **Dis-Chem** (current: `_(unmapped)_`)
  1. `ean:5029053575087` — Huggies Extra Care Disposable Diapers Size 3 60s | **R208.79** | size: 60s | size:60s, brand, has-ean
- **Clicks** (current: `_(unmapped)_`)
  - _No exact-size candidates found in current catalogue._

#### Bath soap multipack (4-pack soap bars) — `bath-soap-4pack`

- **Checkers** (current: `_(unmapped)_`)
  1. `ean:6001087367073` — Lifebuoy Total 10 Hygiene Soap Bar 4 x 175g | **R59.99** | size: 4 x 175g | size:4 x 175g, brand, has-ean
  2. `ean:6001106228262` — Dettol Original Hygiene Bath Soap Bar 4 x 175g | **R69.99** | size: 4 x 175g | size:4 x 175g, brand, has-ean
  3. `ean:8718951721197` — Protex Fresh Bar Soap 4 x 175g | **R64.99** | size: 4 x 175g | size:4 x 175g, brand, has-ean
- **Pick n Pay** (current: `_(unmapped)_`)
  1. `key:pnp:dove original white beauty soap 4 x 90g` — Dove Original White Beauty Soap 4 x 90g | **R64.99** | size: 4 x 90g | size:4 x 90g, brand
  2. `key:pnp:dove go fresh revive beauty soap 4 x 90g` — Dove Go Fresh Revive Beauty Soap 4 x 90g | **R64.99** | size: 4 x 90g | size:4 x 90g, brand
  3. `key:pnp:protex herbal body soap 4 x 174g` — Protex Herbal Body Soap 4 x 174g | **R64.99** | size: 4 x 174g | size:4 x 174g, brand
- **Shoprite** (current: `_(unmapped)_`)
  1. `ean:6001087367073` — Lifebuoy Total 10 Hygiene Soap Bar 4 x 175g | **R59.99** | size: 4 x 175g | size:4 x 175g, brand, has-ean
  2. `ean:6001106228262` — Dettol Original Hygiene Bath Soap Bar 4 x 175g | **R69.99** | size: 4 x 175g | size:4 x 175g, brand, has-ean
  3. `ean:8718951721296` — Protex Deep Clean Bar Soap 4 x 175g | **R64.99** | size: 4 x 175g | size:4 x 175g, brand, has-ean
- **SPAR (SPAR2U app)** (current: `_(unmapped)_`)
  1. `key:spar:dettol hygiene bath bar soap active 4x175g` — Dettol Hygiene Bath Bar Soap, Active (4x175g) | **R64.99** | size: 4x175g | size:4x175g, brand
  2. `key:spar:dettol hygiene bath bar soap herbal 4x175g` — Dettol Hygiene Bath Bar Soap, Herbal (4x175g) | **R64.99** | size: 4x175g | size:4x175g, brand
  3. `key:spar:dettol hygiene bath bar soap original 4x175g` — Dettol Hygiene Bath Bar Soap, Original (4x175g) | **R64.99** | size: 4x175g | size:4x175g, brand
- **Woolworths** (current: `_(unmapped)_`)
  1. `ean:8718951721296` — Protex Deep Clean AntiGerm Soap Bar Pack 4 x 175 g | **R155.98** | size: 4 x 175 g | size:4 x 175 g, brand, has-ean | **CHECK OUTLIER (>2.1× median ~R64.99)**
- **Makro** (current: `_(unmapped)_`)
  - _No exact-size candidates found in current catalogue._
- **Dis-Chem** (current: `_(unmapped)_`)
  1. `ean:8720181219962` — Dove Soap 4x90g | **R80.99** | size: 4x90g | size:4x90g, brand, has-ean
- **Clicks** (current: `_(unmapped)_`)
  1. `key:clicks:lifebuoy hygiene bar soap total 10 4x175g` — Lifebuoy Hygiene Bar Soap Total 10 4x175g | **R59.99** | size: 4x175g | size:4x175g, brand
  2. `key:clicks:reitzer pure soap value pack hard bar 4x150g` — Reitzer Pure Soap Value Pack hard bar 4x150g | **R111.00** | size: 4x150g | size:4x150g

#### Toothpaste (100ml tube) — `toothpaste-100ml`

- **Checkers** (current: `_(unmapped)_`)
  1. `ean:6001085103611` — Mentadent P Herbal Toothpaste 100ml | **R39.99** | size: 100ml | size:100ml, brand, has-ean
  2. `ean:6001088084900` — Mentadent P Protection Toothpaste 100ml | **R39.99** | size: 100ml | size:100ml, brand, has-ean
  3. `ean:8850006321263` — Colgate Herbal Fluoride Toothpaste 100ml | **R40.00** | size: 100ml | size:100ml, brand, has-ean
- **Pick n Pay** (current: `_(unmapped)_`)
  1. `key:pnp:aquafresh fresh minty toothpaste 100ml` — Aquafresh Fresh & Minty Toothpaste 100ml | **R30.00** | size: 100ml | size:100ml, brand
  2. `key:pnp:aquafresh mild minty toothpaste 100ml` — Aquafresh Mild & Minty Toothpaste 100ml | **R30.00** | size: 100ml | size:100ml, brand
  3. `key:pnp:aquafresh herbal toothpaste 100ml` — Aquafresh Herbal Toothpaste 100ml | **R30.00** | size: 100ml | size:100ml, brand
- **Shoprite** (current: `_(unmapped)_`)
  1. `ean:8850006321263` — Colgate Herbal Fluoride Toothpaste 100ml | **R40.00** | size: 100ml | size:100ml, brand, has-ean
  2. `ean:6001076121808` — Aquafresh All-in-One Protection Herbal Fluoride Toothpaste 100ml | **R25.99** (card: R17.99) | size: 100ml | size:100ml, brand, has-ean
  3. `ean:6001076001025` — Aquafresh All-in-One Protection Fresh & Minty Fluoride Toothpaste 100ml | **R25.99** (card: R17.99) | size: 100ml | size:100ml, brand, has-ean
- **SPAR (SPAR2U app)** (current: `_(unmapped)_`)
  1. `key:spar:colgate fluoride toothpaste herbal 100ml` — Colgate Fluoride Toothpaste, Herbal (100ml) | **R37.99** | size: 100ml | size:100ml, brand
  2. `key:spar:aquafresh all in one protection fluoride toothpaste fresh minty 100ml` — Aquafresh All-in-One Protection Fluoride Toothpaste, Fresh & Minty (100ml) | **R26.99** | size: 100ml | size:100ml, brand
  3. `key:spar:aquafresh all in one protection fluoride toothpaste mild minty 100ml` — Aquafresh All-in-One Protection Fluoride Toothpaste, Mild & Minty (100ml) | **R26.99** | size: 100ml | size:100ml, brand
- **Woolworths** (current: `_(unmapped)_`)
  1. `ean:6001076001025` — Aquafresh Fresh and Minty Toothpaste 100 ml | **R64.78** | size: 100 ml | size:100 ml, brand, has-ean | **CHECK OUTLIER (>2.1× median ~R26.99)**
  2. `ean:6001076001032` — Aquafresh Mild and Minty Toothpaste 100 ml | **R64.78** | size: 100 ml | size:100 ml, brand, has-ean | **CHECK OUTLIER (>2.1× median ~R26.99)**
  3. `ean:6001076121808` — Aquafresh Herbal Toothpaste 100 ml | **R64.78** | size: 100 ml | size:100 ml, brand, has-ean | **CHECK OUTLIER (>2.1× median ~R26.99)**
- **Makro** (current: `_(unmapped)_`)
  - _No exact-size candidates found in current catalogue._
- **Dis-Chem** (current: `_(unmapped)_`)
  1. `ean:6001076001025` — Aquafresh Toothpaste 100ml | **R25.99** | size: 100ml | size:100ml, brand, has-ean
  2. `key:dischem:aloe fresh toothpaste 100ml` — Aloe Fresh Toothpaste 100ml | **R75.99** | size: 100ml | size:100ml | **CHECK OUTLIER (>2.1× median ~R26.99)**
- **Clicks** (current: `_(unmapped)_`)
  1. `key:clicks:colgate triple action toothpaste 100ml` — Colgate Triple Action Toothpaste 100ml | **R26.99** | size: 100ml | size:100ml, brand
  2. `key:clicks:aquafresh toothpaste lemon mint 100ml` — Aquafresh Toothpaste Lemon Mint 100ml | **R26.99** | size: 100ml | size:100ml, brand
  3. `key:clicks:colgate toothpaste herbal 100ml` — Colgate Toothpaste Herbal 100ml | **R35.99** | size: 100ml | size:100ml, brand

#### Toilet paper (1-ply or 2-ply) (9 rolls) — `toilet-paper-9s`

- **Checkers** (current: `_(unmapped)_`)
  1. `ean:6001070951401` — Twinsaver 3 Ply Luxury Toilet Tissue Rolls 9 Pack | **R94.99** | size: 9 pack | size:9 pack, brand, has-ean
  2. `ean:6001070113243` — Twinsaver Classic 2-Ply Toilet Tissue Rolls 9 Pack | **R94.99** | size: 9 pack | size:9 pack, brand, has-ean
  3. `ean:6001019002232` — Baby Soft Fresh White 2 Ply Toilet Tissue Roll 9 Pack | **R96.99** | size: 9 pack | size:9 pack, brand, has-ean
- **Pick n Pay** (current: `_(unmapped)_`)
  1. `key:pnp:baby soft white 2 ply toilet paper 9 pack` — Baby Soft White 2 Ply Toilet Paper 9 Pack | **R89.99** | size: 9 pack | size:9 pack, brand
  2. `key:pnp:twinsaver 2 ply white luxury toilet paper 9s` — Twinsaver 2 Ply White Luxury Toilet Paper 9s | **R89.99** | size: 9s | size:9s, brand
  3. `key:pnp:baby soft mini white 2 ply toilet paper 9 pack` — Baby Soft Mini White 2 Ply Toilet Paper 9 Pack | **R69.99** | size: 9 pack | size:9 pack, brand
- **Shoprite** (current: `_(unmapped)_`)
  1. `ean:6001070950053` — Twinsaver Classic 2-Ply Mini Toilet Tissue Roll 9 Pack | **R59.99** | size: 9 pack | size:9 pack, brand, has-ean
  2. `ean:6001070113243` — Twinsaver Classic 2-Ply Toilet Tissue Rolls 9 Pack | **R94.99** (card: R59.99) | size: 9 pack | size:9 pack, brand, has-ean
  3. `ean:6001224579352` — Ritebrand 2-Ply Mini Toilet Rolls 9 Pack | **R49.99** | size: 9 pack | size:9 pack, store-brand, has-ean
- **SPAR (SPAR2U app)** (current: `_(unmapped)_`)
  1. `key:spar:twinsaver luxury 3 ply toilet tissue 9pk` — Twinsaver Luxury 3-Ply Toilet Tissue (9pk) | **R96.99** | size: 9pk | size:9pk, brand
  2. `key:spar:twinsaver classic 2 ply mini toilet tissue roll 9pk` — Twinsaver Classic 2-Ply Mini Toilet Tissue Roll (9pk) | **R66.99** | size: 9pk | size:9pk, brand
  3. `key:spar:twinsaver classic 2 ply toilet tissue rolls 9pk` — Twinsaver Classic 2-Ply Toilet Tissue Rolls (9pk) | **R97.99** | size: 9pk | size:9pk, brand
- **Woolworths** (current: `_(unmapped)_`)
  1. `ean:20183714` — Super Soft 2 Ply Toilet Paper 9 pk | **R79.99** | size: 9 pk | size:9 pk, woolworths-own-label, has-ean
  2. `ean:6009223937166` — Luxury Silky Soft 3 Ply Toilet Paper 9 pk | **R94.99** | size: 9 pk | size:9 pk, woolworths-own-label, has-ean
- **Makro** (current: `_(unmapped)_`)
  - _No exact-size candidates found in current catalogue._
- **Dis-Chem** (current: `_(unmapped)_`)
  - _No exact-size candidates found in current catalogue._
- **Clicks** (current: `_(unmapped)_`)
  - _No exact-size candidates found in current catalogue._

### Tier: Store-Brand Basket

#### Baby nappies size 3 (Size 3, 58–60 pack) — `nappies-size-3-60s`

- **Checkers** (current: `_(unmapped)_`)
  1. `ean:8001090697585` — Pampers Premium Care Size 3 Disposable Nappy Pants 58 Pack | **R219.99** | size: 58 pack | size:58 pack, national-brand, has-ean
- **Pick n Pay** (current: `_(unmapped)_`)
  1. `key:pnp:pnp tiny tots gold care s3 diapers 60 pack` — PnP Tiny Tots Gold Care S3 Diapers 60 Pack | **R169.99** | size: 60 pack | size:60 pack, store-brand
  2. `key:pnp:pampers premium care size 3 60 nappies` — Pampers Premium Care Size 3 60 Nappies | **R249.99** | size: 60 nappies | size:60 nappies, national-brand
  3. `key:pnp:huggies extra care size 3 60 nappies` — Huggies Extra Care Size 3, 60 Nappies | **R326.99** | size: 60 nappies | size:60 nappies, national-brand
- **Shoprite** (current: `_(unmapped)_`)
  1. `ean:6001019913453` — Huggies Dry Comfort Size 3 Disposable Nappies 60 Pack | **R300.00** | size: 60 pack | size:60 pack, national-brand, has-ean
  2. `ean:6001019910698` — Huggies Gold Skin Soft Size 3 Disposable Nappies 58 Pack | **R300.00** | size: 58 pack | size:58 pack, national-brand, has-ean
- **SPAR (SPAR2U app)** (current: `_(unmapped)_`)
  1. `key:spar:pampers disposable nappies size 3 58pk` — Pampers Disposable Nappies, Size 3 (58pk) | **R248.99** | size: 58pk | size:58pk, national-brand
  2. `key:spar:huggies dry comfort disposable nappies size 3 60pk` — Huggies Dry Comfort Disposable Nappies, Size 3 (60pk) | **R199.99** | size: 60pk | size:60pk, national-brand
  3. `key:spar:huggies gold disposable nappy pants size 3 62pk` — Huggies Gold Disposable Nappy Pants, Size 3 (62pk) | **R209.99** | size: 62pk | size:62pk, national-brand
- **Woolworths** (current: `_(unmapped)_`)
  - _No exact-size candidates found in current catalogue._
- **Makro** (current: `_(unmapped)_`)
  - _No exact-size candidates found in current catalogue._
- **Dis-Chem** (current: `_(unmapped)_`)
  1. `ean:5029053575087` — Huggies Extra Care Disposable Diapers Size 3 60s | **R208.79** | size: 60s | size:60s, national-brand, has-ean
- **Clicks** (current: `_(unmapped)_`)
  - _No exact-size candidates found in current catalogue._

#### Bath soap multipack (4-pack soap bars) — `bath-soap-4pack`

- **Checkers** (current: `_(unmapped)_`)
  1. `ean:6005259008399` — Reitzer's Aqueous Cream Glycerine Soap Bar 4 x 100g | **R94.99** | size: 4 x 100g | size:4 x 100g, has-ean
  2. `ean:6001087367073` — Lifebuoy Total 10 Hygiene Soap Bar 4 x 175g | **R59.99** | size: 4 x 175g | size:4 x 175g, national-brand, has-ean
  3. `ean:6001106228262` — Dettol Original Hygiene Bath Soap Bar 4 x 175g | **R69.99** | size: 4 x 175g | size:4 x 175g, national-brand, has-ean
- **Pick n Pay** (current: `_(unmapped)_`)
  1. `key:pnp:reitzer s pure soap value pack 4 pack` — Reitzer's Pure Soap Value Pack 4 Pack | **R114.99** | size: 4 pack | size:4 pack
  2. `key:pnp:vinolia sandalwood soap 4 x 125g` — Vinolia Sandalwood Soap 4 x 125g | **R129.99** | size: 4 x 125g | size:4 x 125g
  3. `key:pnp:dove original white beauty soap 4 x 90g` — Dove Original White Beauty Soap 4 x 90g | **R64.99** | size: 4 x 90g | size:4 x 90g, national-brand
- **Shoprite** (current: `_(unmapped)_`)
  1. `ean:6001087367073` — Lifebuoy Total 10 Hygiene Soap Bar 4 x 175g | **R59.99** | size: 4 x 175g | size:4 x 175g, national-brand, has-ean
  2. `ean:6001106228262` — Dettol Original Hygiene Bath Soap Bar 4 x 175g | **R69.99** | size: 4 x 175g | size:4 x 175g, national-brand, has-ean
  3. `ean:8718951721296` — Protex Deep Clean Bar Soap 4 x 175g | **R64.99** | size: 4 x 175g | size:4 x 175g, national-brand, has-ean
- **SPAR (SPAR2U app)** (current: `_(unmapped)_`)
  1. `key:spar:dettol hygiene bath bar soap active 4x175g` — Dettol Hygiene Bath Bar Soap, Active (4x175g) | **R64.99** | size: 4x175g | size:4x175g, national-brand
  2. `key:spar:dettol hygiene bath bar soap herbal 4x175g` — Dettol Hygiene Bath Bar Soap, Herbal (4x175g) | **R64.99** | size: 4x175g | size:4x175g, national-brand
  3. `key:spar:dettol hygiene bath bar soap original 4x175g` — Dettol Hygiene Bath Bar Soap, Original (4x175g) | **R64.99** | size: 4x175g | size:4x175g, national-brand
- **Woolworths** (current: `_(unmapped)_`)
  1. `ean:8718951721296` — Protex Deep Clean AntiGerm Soap Bar Pack 4 x 175 g | **R155.98** | size: 4 x 175 g | size:4 x 175 g, national-brand, has-ean | **CHECK OUTLIER (>2.1× median ~R64.99)**
- **Makro** (current: `_(unmapped)_`)
  - _No exact-size candidates found in current catalogue._
- **Dis-Chem** (current: `_(unmapped)_`)
  1. `ean:8720181219962` — Dove Soap 4x90g | **R80.99** | size: 4x90g | size:4x90g, national-brand, has-ean
- **Clicks** (current: `_(unmapped)_`)
  1. `key:clicks:reitzer pure soap value pack hard bar 4x150g` — Reitzer Pure Soap Value Pack hard bar 4x150g | **R111.00** | size: 4x150g | size:4x150g
  2. `key:clicks:lifebuoy hygiene bar soap total 10 4x175g` — Lifebuoy Hygiene Bar Soap Total 10 4x175g | **R59.99** | size: 4x175g | size:4x175g, national-brand

#### Toothpaste (100ml tube) — `toothpaste-100ml`

- **Checkers** (current: `_(unmapped)_`)
  1. `ean:6001001600569` — Oralwise Tri Protect Toothpaste 100ml | **R19.99** | size: 100ml | size:100ml, has-ean
  2. `ean:8934839114572` — Pepsodent Green Tea Toothpaste 100ml | **R29.99** | size: 100ml | size:100ml, has-ean
  3. `ean:6001001600576` — Renew Oralcare Herbal Botanical Action Fluoride Toothpaste 100ml | **R19.99** | size: 100ml | size:100ml, has-ean
- **Pick n Pay** (current: `_(unmapped)_`)
  1. `key:pnp:aquafresh fresh minty toothpaste 100ml` — Aquafresh Fresh & Minty Toothpaste 100ml | **R30.00** | size: 100ml | size:100ml, national-brand
  2. `key:pnp:aquafresh mild minty toothpaste 100ml` — Aquafresh Mild & Minty Toothpaste 100ml | **R30.00** | size: 100ml | size:100ml, national-brand
  3. `key:pnp:aquafresh herbal toothpaste 100ml` — Aquafresh Herbal Toothpaste 100ml | **R30.00** | size: 100ml | size:100ml, national-brand
- **Shoprite** (current: `_(unmapped)_`)
  1. `ean:8850006321263` — Colgate Herbal Fluoride Toothpaste 100ml | **R40.00** | size: 100ml | size:100ml, national-brand, has-ean
  2. `ean:6001076121808` — Aquafresh All-in-One Protection Herbal Fluoride Toothpaste 100ml | **R25.99** (card: R17.99) | size: 100ml | size:100ml, national-brand, has-ean
  3. `ean:6001076001025` — Aquafresh All-in-One Protection Fresh & Minty Fluoride Toothpaste 100ml | **R25.99** (card: R17.99) | size: 100ml | size:100ml, national-brand, has-ean
- **SPAR (SPAR2U app)** (current: `_(unmapped)_`)
  1. `key:spar:pepsodent fluoride toothpaste green tea 100ml` — Pepsodent Fluoride Toothpaste, Green Tea (100ml) | **R24.99** | size: 100ml | size:100ml
  2. `key:spar:colgate fluoride toothpaste herbal 100ml` — Colgate Fluoride Toothpaste, Herbal (100ml) | **R37.99** | size: 100ml | size:100ml, national-brand
  3. `key:spar:aquafresh all in one protection fluoride toothpaste fresh minty 100ml` — Aquafresh All-in-One Protection Fluoride Toothpaste, Fresh & Minty (100ml) | **R26.99** | size: 100ml | size:100ml, national-brand
- **Woolworths** (current: `_(unmapped)_`)
  1. `ean:6001076001025` — Aquafresh Fresh and Minty Toothpaste 100 ml | **R64.78** | size: 100 ml | size:100 ml, national-brand, has-ean | **CHECK OUTLIER (>2.1× median ~R26.99)**
  2. `ean:6001076001032` — Aquafresh Mild and Minty Toothpaste 100 ml | **R64.78** | size: 100 ml | size:100 ml, national-brand, has-ean | **CHECK OUTLIER (>2.1× median ~R26.99)**
  3. `ean:6001076121808` — Aquafresh Herbal Toothpaste 100 ml | **R64.78** | size: 100 ml | size:100 ml, national-brand, has-ean | **CHECK OUTLIER (>2.1× median ~R26.99)**
- **Makro** (current: `_(unmapped)_`)
  - _No exact-size candidates found in current catalogue._
- **Dis-Chem** (current: `_(unmapped)_`)
  1. `ean:6001076001025` — Aquafresh Toothpaste 100ml | **R25.99** | size: 100ml | size:100ml, national-brand, has-ean
  2. `key:dischem:aloe fresh toothpaste 100ml` — Aloe Fresh Toothpaste 100ml | **R75.99** | size: 100ml | size:100ml | **CHECK OUTLIER (>2.1× median ~R26.99)**
- **Clicks** (current: `_(unmapped)_`)
  1. `key:clicks:clicks gel toothpaste 100ml` — Clicks Gel Toothpaste 100ml | **R19.99** | size: 100ml | size:100ml, store-brand
  2. `key:clicks:clicks herbal toothpaste 100ml` — Clicks Herbal Toothpaste 100ml | **R19.99** | size: 100ml | size:100ml, store-brand
  3. `key:clicks:clicks triple action toothpaste 100ml` — Clicks Triple Action Toothpaste 100ml | **R21.99** | size: 100ml | size:100ml, store-brand

#### Toilet paper (1-ply or 2-ply) (9 rolls) — `toilet-paper-9s`

- **Checkers** (current: `_(unmapped)_`)
  1. `ean:6001070951401` — Twinsaver 3 Ply Luxury Toilet Tissue Rolls 9 Pack | **R94.99** | size: 9 pack | size:9 pack, national-brand, has-ean
  2. `ean:6001070113243` — Twinsaver Classic 2-Ply Toilet Tissue Rolls 9 Pack | **R94.99** | size: 9 pack | size:9 pack, national-brand, has-ean
  3. `ean:6001019002232` — Baby Soft Fresh White 2 Ply Toilet Tissue Roll 9 Pack | **R96.99** | size: 9 pack | size:9 pack, national-brand, has-ean
- **Pick n Pay** (current: `_(unmapped)_`)
  1. `key:pnp:no name mini 2 ply toilet paper 9 pack` — No Name Mini 2 Ply Toilet Paper 9 Pack | **R49.99** | size: 9 pack | size:9 pack, store-brand
  2. `key:pnp:no name 2 ply toilet paper 9 pack` — No Name 2-Ply Toilet Paper 9 Pack | **R69.99** | size: 9 pack | size:9 pack, store-brand
  3. `key:pnp:dinu white rose toilet rolls 2 ply 9s` — Dinu White Rose Toilet Rolls 2 Ply 9s | **R89.99** | size: 9s | size:9s
- **Shoprite** (current: `_(unmapped)_`)
  1. `ean:6001224579352` — Ritebrand 2-Ply Mini Toilet Rolls 9 Pack | **R49.99** | size: 9 pack | size:9 pack, store-brand, has-ean
  2. `ean:6001001002806` — Ritebrand 2 Ply Toilet Rolls 9 Pack | **R69.99** | size: 9 pack | size:9 pack, store-brand, has-ean
  3. `ean:6001070950053` — Twinsaver Classic 2-Ply Mini Toilet Tissue Roll 9 Pack | **R59.99** | size: 9 pack | size:9 pack, national-brand, has-ean
- **SPAR (SPAR2U app)** (current: `_(unmapped)_`)
  1. `key:spar:spar mini toilet rolls 1ply 300 sheets 9s` — SPAR Mini Toilet Rolls, 1Ply, 300 Sheets (9s) | **R32.99** | size: 9s | size:9s, store-brand
  2. `key:spar:spar 2 ply toilet tissue 9pk` — SPAR 2 Ply Toilet Tissue (9pk) | **R69.99** | size: 9pk | size:9pk, store-brand
  3. `key:spar:twinsaver luxury 3 ply toilet tissue 9pk` — Twinsaver Luxury 3-Ply Toilet Tissue (9pk) | **R96.99** | size: 9pk | size:9pk, national-brand
- **Woolworths** (current: `_(unmapped)_`)
  1. `ean:20183714` — Super Soft 2 Ply Toilet Paper 9 pk | **R79.99** | size: 9 pk | size:9 pk, woolworths-own-label, has-ean
  2. `ean:6009223937166` — Luxury Silky Soft 3 Ply Toilet Paper 9 pk | **R94.99** | size: 9 pk | size:9 pk, woolworths-own-label, has-ean
- **Makro** (current: `_(unmapped)_`)
  - _No exact-size candidates found in current catalogue._
- **Dis-Chem** (current: `_(unmapped)_`)
  - _No exact-size candidates found in current catalogue._
- **Clicks** (current: `_(unmapped)_`)
  - _No exact-size candidates found in current catalogue._
