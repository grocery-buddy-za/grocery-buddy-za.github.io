# Catalogue Quality Report

- **Generated (JHB):** 2026-12-30
- **Master updated:** 2026-12-26 | **Index updated:** 2026-12-26
- **Deploy gate:** PASS (master/index in sync, no empty shops or zero/unreadable prices)
- **Policy:** Zero/unreadable prices, empty shops, and master/index count or date mismatches stop the deploy. Everything else is a warning. No prices are changed automatically.

## Summary by shop

| Shop | Items | Prev / Δ | Dates (span) | Zero / bad price (BLOCK) | Bad item dates | Multi-buy risk | Unlabelled member | >60% swings | Duplicates | Missing size | Status |
| --- | ---: | ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| checkers | 28870 | 12714 (+127.07%) | 2026-12-28 → 2027-01-03 (6d) | 0 | 0 | 1263 | 5023 | 284 | 1 | 7753 | WARN |
| pnp | 26119 | 23836 (+9.58%) | 2026-12-28 → 2027-01-03 (6d) | 0 | 0 | 361 | 1485 | 170 | 1 | 3141 | WARN |
| shoprite | 9022 | 6514 (+38.5%) | 2026-12-28 → 2027-01-03 (6d) | 0 | 0 | 410 | 1583 | 105 | 1 | 1512 | WARN |
| spar | 7983 | 8684 (-8.07%) | 2026-12-28 → 2027-01-03 (6d) | 0 | 0 | 304 | 0 | 46 | 0 | 1 | WARN |
| woolworths | 12758 | 8024 (+59%) | 2026-12-29 → 2027-01-03 (5d) | 0 | 0 | 0 | 0 | 147 | 4 | 5506 | WARN |
| makro | 15302 | 4180 (+266.08%) | 2026-12-29 → 2027-01-03 (5d) | 0 | 0 | 0 | 0 | 105 | 7 | 305 | WARN |
| dischem | 17231 | 6567 (+162.39%) | 2026-12-30 → 2027-01-10 (11d) | 0 | 0 | 0 | 4 | 68 | 0 | 5265 | WARN |
| clicks | 15599 | 7687 (+102.93%) | 2026-12-29 → 2027-01-03 (5d) | 0 | 0 | 0 | 0 | 11 | 1 | 4220 | WARN |
| takealot | 25958 | — | 2026-12-30 → 2027-01-03 (4d) | 0 | 0 | 0 | 0 | 0 | 55 | 7392 | WARN |

## checkers

- **Products:** 28870 (previous: 12714, +127.07%)
- **Valid dates:** 2026-12-28 → 2027-01-03 (6 days)

### Worst 30 flagged items (max 30)

| # | Level | Product | Price | Flags | Details |
| ---: | --- | --- | ---: | --- | --- |
| 1 | WARN | Oral-B iO Night Black Series 2 Rechargeable Toothbrush | R1799.99 | unlabelled_member_price, price_swing, missing_size | Mentions member/card offer ("Xtra Savings") without card label; Price swung +141%: R748.00 → R1799.99 (was 2026-12-15); No size, weight, volume, or pack count in name |
| 2 | WARN | Oral-B iO Simple White Series 2 Rechargeable Toothbrush | R1799.99 | unlabelled_member_price, price_swing, missing_size | Mentions member/card offer ("Xtra Savings") without card label; Price swung +141%: R748.00 → R1799.99 (was 2026-12-15); No size, weight, volume, or pack count in name |
| 3 | WARN | Oral-B iO Spider-Man Kids Electric Toothbrush | R1799.99 | unlabelled_member_price, price_swing, missing_size | Mentions member/card offer ("Xtra Savings") without card label; Price swung +141%: R748.00 → R1799.99 (was 2026-12-15); No size, weight, volume, or pack count in name |
| 4 | WARN | DENNY Chakalaka Potato Bake Sauce 400g | R59.99 | price_swing | Price swung +200%: R20.00 → R59.99 (was 2026-12-15) |
| 5 | WARN | Oral-B iO Ice Blue Series 3 Rechargeable Toothbrush | R1999.99 | unlabelled_member_price, price_swing, missing_size | Mentions member/card offer ("Xtra Savings") without card label; Price swung +119%: R912.00 → R1999.99 (was 2026-12-15); No size, weight, volume, or pack count in name |
| 6 | WARN | Apple Danish Cocktail Pastry | R5.99 | multibuy_as_single, unlabelled_member_price, price_swing, missing_size | Unstructured multi-buy mention (5 for R20.00) without multiBuy metadata; Mentions member/card offer ("Xtra Savings") without card label; Price swung -70%: R20.00 → R5.99 (was 2026-11-30); No size, weight, volume, or pack count in name |
| 7 | WARN | Chocolate Danish Cocktail Pastry | R5.99 | multibuy_as_single, unlabelled_member_price, price_swing, missing_size | Unstructured multi-buy mention (5 for R20.00) without multiBuy metadata; Mentions member/card offer ("Xtra Savings") without card label; Price swung -70%: R20.00 → R5.99 (was 2026-11-30); No size, weight, volume, or pack count in name |
| 8 | WARN | Custard Danish Cocktail Pastry | R5.99 | multibuy_as_single, unlabelled_member_price, price_swing, missing_size | Unstructured multi-buy mention (5 for R20.00) without multiBuy metadata; Mentions member/card offer ("Xtra Savings") without card label; Price swung -70%: R20.00 → R5.99 (was 2026-11-30); No size, weight, volume, or pack count in name |
| 9 | WARN | Mini Cheese Puff | R7.99 | multibuy_as_single, unlabelled_member_price, price_swing, missing_size | Unstructured multi-buy mention (5 for R30.00) without multiBuy metadata; Mentions member/card offer ("Xtra Savings") without card label; Price swung -73%: R30.00 → R7.99 (was 2026-11-30); No size, weight, volume, or pack count in name |
| 10 | WARN | PIEMAN'S Mini Beef Steak Pie | R7.99 | multibuy_as_single, unlabelled_member_price, price_swing, missing_size | Unstructured multi-buy mention (5 for R30.00) without multiBuy metadata; Mentions member/card offer ("Xtra Savings") without card label; Price swung -73%: R30.00 → R7.99 (was 2026-11-30); No size, weight, volume, or pack count in name |
| 11 | WARN | PIEMAN'S Mini Creamy Chicken Pie | R7.99 | multibuy_as_single, unlabelled_member_price, price_swing, missing_size | Unstructured multi-buy mention (5 for R30.00) without multiBuy metadata; Mentions member/card offer ("Xtra Savings") without card label; Price swung -73%: R30.00 → R7.99 (was 2026-11-30); No size, weight, volume, or pack count in name |
| 12 | WARN | Oral-B iO Stitch Kids Electric Toothbrush 0.9W | R1799.99 | unlabelled_member_price, price_swing | Mentions member/card offer ("Xtra Savings") without card label; Price swung +141%: R748.00 → R1799.99 (was 2026-12-15) |
| 13 | WARN | Super Brite Value Scouring Sponges Set 20-Pack | R79.99 | unlabelled_member_price, price_swing, missing_size | Mentions member/card offer ("Xtra Savings") without card label; Price swung +100%: R39.99 → R79.99 (was 2026-12-15); No size, weight, volume, or pack count in name |
| 14 | WARN | Hot Wheels Speed Track Transporter | R399.99 | unlabelled_member_price, price_swing, missing_size | Mentions member/card offer ("Xtra Savings") without card label; Price swung +100%: R199.99 → R399.99 (was 2026-11-24); No size, weight, volume, or pack count in name |
| 15 | WARN | Oral-B Vitality Black 150 Cross Action Electric Toothbrush 3 Piece | R849.99 | unlabelled_member_price, price_swing | Mentions member/card offer ("Xtra Savings") without card label; Price swung +122%: R382.50 → R849.99 (was 2026-12-15) |
| 16 | WARN | Albany Loose Hi Ball Glass Single | R16.99 | multibuy_as_single, unlabelled_member_price, missing_size | Unstructured multi-buy mention (2 for R29.99) without multiBuy metadata; Mentions member/card offer ("Xtra Savings") without card label; No size, weight, volume, or pack count in name |
| 17 | WARN | Albany Loose Whiskey Glass Single | R14.99 | multibuy_as_single, unlabelled_member_price, missing_size | Unstructured multi-buy mention (2 for R24.99) without multiBuy metadata; Mentions member/card offer ("Xtra Savings") without card label; No size, weight, volume, or pack count in name |
| 18 | WARN | Bebeto Mix Fruit Sour Sticks 30g | R9.99 | multibuy_as_single, unlabelled_member_price, price_swing | Unstructured multi-buy mention (4 for R30.00) without multiBuy metadata; Mentions member/card offer ("Xtra Savings") without card label; Price swung -78%: R45.00 → R9.99 (was 2026-12-15) |
| 19 | WARN | Bebeto Sour Sticks Apple Flavoured Soft Candy 30g | R9.99 | multibuy_as_single, unlabelled_member_price, price_swing | Unstructured multi-buy mention (4 for R30.00) without multiBuy metadata; Mentions member/card offer ("Xtra Savings") without card label; Price swung -78%: R45.00 → R9.99 (was 2026-12-15) |
| 20 | WARN | Bebeto Sour Sticks Cola Flavoured Soft Candy 35g | R9.99 | multibuy_as_single, unlabelled_member_price, price_swing | Unstructured multi-buy mention (4 for R30.00) without multiBuy metadata; Mentions member/card offer ("Xtra Savings") without card label; Price swung -78%: R45.00 → R9.99 (was 2026-12-15) |
| 21 | WARN | Bebeto Sour Sticks Watermelon Flavour Soft Candy 35g | R9.99 | multibuy_as_single, unlabelled_member_price, price_swing | Unstructured multi-buy mention (4 for R30.00) without multiBuy metadata; Mentions member/card offer ("Xtra Savings") without card label; Price swung -78%: R45.00 → R9.99 (was 2026-12-15) |
| 22 | WARN | Bebeto Strawberry Flavour Sour Sticks 35g | R9.99 | multibuy_as_single, unlabelled_member_price, price_swing | Unstructured multi-buy mention (4 for R30.00) without multiBuy metadata; Mentions member/card offer ("Xtra Savings") without card label; Price swung -78%: R45.00 → R9.99 (was 2026-12-15) |
| 23 | WARN | BIC Clic Blue Medium Ball Pen 9-Pack | R49.99 | multibuy_as_single, unlabelled_member_price, missing_size | Unstructured multi-buy mention (2 for R99.99) without multiBuy metadata; Mentions member/card offer ("Xtra Savings") without card label; No size, weight, volume, or pack count in name |
| 24 | WARN | BIC Firelighter Cubes 24-Pack | R34.99 | multibuy_as_single, unlabelled_member_price, missing_size | Unstructured multi-buy mention (2 for R60.00) without multiBuy metadata; Mentions member/card offer ("Xtra Savings") without card label; No size, weight, volume, or pack count in name |
| 25 | WARN | BIC Firelighter Cubes 60-Pack | R89.99 | multibuy_as_single, unlabelled_member_price, missing_size | Unstructured multi-buy mention (2 for R150.00) without multiBuy metadata; Mentions member/card offer ("Xtra Savings") without card label; No size, weight, volume, or pack count in name |
| 26 | WARN | Bug Blue Alcoholic Shooter Bottle 20ml | R17.99 | multibuy_as_single, unlabelled_member_price, price_swing | Unstructured multi-buy mention (4 for R50.00) without multiBuy metadata; Mentions member/card offer ("Xtra Savings") without card label; Price swung -64%: R50.00 → R17.99 (was 2026-12-15) |
| 27 | WARN | Bug Booster Alcoholic Shooter Bottle 20ml | R17.99 | multibuy_as_single, unlabelled_member_price, price_swing | Unstructured multi-buy mention (4 for R50.00) without multiBuy metadata; Mentions member/card offer ("Xtra Savings") without card label; Price swung -64%: R50.00 → R17.99 (was 2026-12-15) |
| 28 | WARN | Bug Red Alcoholic Shooter Bottle 20ml | R17.99 | multibuy_as_single, unlabelled_member_price, price_swing | Unstructured multi-buy mention (4 for R50.00) without multiBuy metadata; Mentions member/card offer ("Xtra Savings") without card label; Price swung -64%: R50.00 → R17.99 (was 2026-12-15) |
| 29 | WARN | Bug Stag Alcoholic Shooter Bottle 20ml | R17.99 | multibuy_as_single, unlabelled_member_price, price_swing | Unstructured multi-buy mention (4 for R50.00) without multiBuy metadata; Mentions member/card offer ("Xtra Savings") without card label; Price swung -64%: R50.00 → R17.99 (was 2026-12-15) |
| 30 | WARN | Carmién Cranberry Hibiscus Flavoured Cold Brew Rooibos Pyramid Teabags 20-Pack | R54.99 | multibuy_as_single, unlabelled_member_price, missing_size | Unstructured multi-buy mention (2 for R80.00) without multiBuy metadata; Mentions member/card offer ("Xtra Savings") without card label; No size, weight, volume, or pack count in name |

## pnp

- **Products:** 26119 (previous: 23836, +9.58%)
- **Valid dates:** 2026-12-28 → 2027-01-03 (6 days)

### Worst 30 flagged items (max 30)

| # | Level | Product | Price | Flags | Details |
| ---: | --- | --- | ---: | --- | --- |
| 1 | WARN | PnP Russian & Chips | R94.99 | price_swing, missing_size | Price swung +188%: R32.99 → R94.99 (was 2026-12-18); No size, weight, volume, or pack count in name |
| 2 | WARN | O2 White Carving Knife | R249.99 | price_swing, missing_size | Price swung +178%: R89.99 → R249.99 (was 2026-11-24); No size, weight, volume, or pack count in name |
| 3 | WARN | O2 Carving Knife with Soft Touch | R79.99 | price_swing, missing_size | Price swung +167%: R29.99 → R79.99 (was 2026-11-24); No size, weight, volume, or pack count in name |
| 4 | WARN | O2 Utility Knife | R149.99 | price_swing, missing_size | Price swung +150%: R59.99 → R149.99 (was 2026-11-24); No size, weight, volume, or pack count in name |
| 5 | WARN | O2 White Pairing Knife | R149.99 | price_swing, missing_size | Price swung +150%: R59.99 → R149.99 (was 2026-11-24); No size, weight, volume, or pack count in name |
| 6 | WARN | Chupa Chups Cola Melody Pops | R9.99 | price_swing, missing_size | Price swung +150%: R4.00 → R9.99 (was 2026-11-24); No size, weight, volume, or pack count in name |
| 7 | WARN | PnP Stone Face Cloth 30 x 30cm | R32.99 | price_swing | Price swung +175%: R12.00 → R32.99 (was 2026-11-29) |
| 8 | WARN | PnP Jalapeno Poppers 300g | R69.99 | price_swing | Price swung +159%: R26.99 → R69.99 (was 2026-12-18) |
| 9 | WARN | Always Maxi Plus Duo 20 Pack | R61.99 | multibuy_as_single, unlabelled_member_price, price_swing | Unstructured multi-buy mention (2 for R60.00) without multiBuy metadata; Mentions member/card offer ("Smart Shopper") without card label; Price swung -65%: R175.00 → R61.99 (was 2026-12-01) |
| 10 | WARN | BIC 4 - Colours Original Pen | R39.99 | unlabelled_member_price, missing_size, duplicate_diff_price | Has cardPrice (R26.99) without card label; No size, weight, volume, or pack count in name; Duplicate product in pnp with 2 prices: R39.99, R59.99 |
| 11 | WARN | Croxley Assorted Presentation Folder | R44.99 | multibuy_as_single, unlabelled_member_price, missing_size | Unstructured multi-buy mention (2 for R36.00) without multiBuy metadata; Mentions member/card offer ("Smart Shopper") without card label; No size, weight, volume, or pack count in name |
| 12 | WARN | Files Board Blue Ringbinder | R44.99 | multibuy_as_single, unlabelled_member_price, missing_size | Unstructured multi-buy mention (2 for R60.00) without multiBuy metadata; Mentions member/card offer ("Smart Shopper") without card label; No size, weight, volume, or pack count in name |
| 13 | WARN | Flip File Display Book A4 20 Pocket | R34.99 | multibuy_as_single, unlabelled_member_price, missing_size | Unstructured multi-buy mention (2 for R48.00) without multiBuy metadata; Mentions member/card offer ("Smart Shopper") without card label; No size, weight, volume, or pack count in name |
| 14 | WARN | Flip File Display Book A4 30 Pocket | R49.99 | multibuy_as_single, unlabelled_member_price, missing_size | Unstructured multi-buy mention (2 for R66.00) without multiBuy metadata; Mentions member/card offer ("Smart Shopper") without card label; No size, weight, volume, or pack count in name |
| 15 | WARN | Freedom Branded Exam Pad 100 Pages | R19.99 | multibuy_as_single, unlabelled_member_price, missing_size | Unstructured multi-buy mention (2 for R28.00) without multiBuy metadata; Mentions member/card offer ("Smart Shopper") without card label; No size, weight, volume, or pack count in name |
| 16 | WARN | Kenzel A4 Pvc Book Bag Assorted Colours | R39.99 | multibuy_as_single, unlabelled_member_price, missing_size | Unstructured multi-buy mention (2 for R60.00) without multiBuy metadata; Mentions member/card offer ("Smart Shopper") without card label; No size, weight, volume, or pack count in name |
| 17 | WARN | Kenzel Assorted A4 Carry Folder | R13.99 | multibuy_as_single, unlabelled_member_price, missing_size | Unstructured multi-buy mention (5 for R50.00) without multiBuy metadata; Mentions member/card offer ("Smart Shopper") without card label; No size, weight, volume, or pack count in name |
| 18 | WARN | Kenzel Book Bag Fashion Colours | R39.99 | multibuy_as_single, unlabelled_member_price, missing_size | Unstructured multi-buy mention (2 for R60.00) without multiBuy metadata; Mentions member/card offer ("Smart Shopper") without card label; No size, weight, volume, or pack count in name |
| 19 | WARN | Lion Brand Report Folder A4 | R17.99 | multibuy_as_single, unlabelled_member_price, missing_size | Unstructured multi-buy mention (3 for R39.00) without multiBuy metadata; Mentions member/card offer ("Smart Shopper") without card label; No size, weight, volume, or pack count in name |
| 20 | WARN | Mama's Chicken & Mushroom Pies 6 Pies | R149.99 | multibuy_as_single, unlabelled_member_price, missing_size | Unstructured multi-buy mention (2 for R220.00) without multiBuy metadata; Mentions member/card offer ("Smart Shopper") without card label; No size, weight, volume, or pack count in name |
| 21 | WARN | Mentos Discovery Chews Roll | R13.99 | multibuy_as_single, unlabelled_member_price, missing_size | Unstructured multi-buy mention (4 for R35.00) without multiBuy metadata; Mentions member/card offer ("Smart Shopper") without card label; No size, weight, volume, or pack count in name |
| 22 | WARN | Mentos Feeling Berry Good Chewy Dragees | R13.99 | multibuy_as_single, unlabelled_member_price, missing_size | Unstructured multi-buy mention (4 for R35.00) without multiBuy metadata; Mentions member/card offer ("Smart Shopper") without card label; No size, weight, volume, or pack count in name |
| 23 | WARN | Penflex Green Highlighter | R24.99 | multibuy_as_single, unlabelled_member_price, missing_size | Unstructured multi-buy mention (2 for R30.00) without multiBuy metadata; Mentions member/card offer ("Smart Shopper") without card label; No size, weight, volume, or pack count in name |
| 24 | WARN | Penflex Green Pastel Higlo Highlighter 1 Card | R24.99 | multibuy_as_single, unlabelled_member_price, missing_size | Unstructured multi-buy mention (2 for R30.00) without multiBuy metadata; Mentions member/card offer ("Smart Shopper") without card label; No size, weight, volume, or pack count in name |
| 25 | WARN | Penflex Higlo Blue | R24.99 | multibuy_as_single, unlabelled_member_price, missing_size | Unstructured multi-buy mention (2 for R30.00) without multiBuy metadata; Mentions member/card offer ("Smart Shopper") without card label; No size, weight, volume, or pack count in name |
| 26 | WARN | Penflex Pink Highlighter | R24.99 | multibuy_as_single, unlabelled_member_price, missing_size | Unstructured multi-buy mention (2 for R30.00) without multiBuy metadata; Mentions member/card offer ("Smart Shopper") without card label; No size, weight, volume, or pack count in name |
| 27 | WARN | Penflex Pink Pastel Higlo Highlighter 1 Card | R24.99 | multibuy_as_single, unlabelled_member_price, missing_size | Unstructured multi-buy mention (2 for R30.00) without multiBuy metadata; Mentions member/card offer ("Smart Shopper") without card label; No size, weight, volume, or pack count in name |
| 28 | WARN | Penflex Turquoise Pastel Higlo Highlighter | R24.99 | multibuy_as_single, unlabelled_member_price, missing_size | Unstructured multi-buy mention (2 for R30.00) without multiBuy metadata; Mentions member/card offer ("Smart Shopper") without card label; No size, weight, volume, or pack count in name |
| 29 | WARN | Penflex Yellow Highlighter | R24.99 | multibuy_as_single, unlabelled_member_price, missing_size | Unstructured multi-buy mention (2 for R30.00) without multiBuy metadata; Mentions member/card offer ("Smart Shopper") without card label; No size, weight, volume, or pack count in name |
| 30 | WARN | PnP A4 192 Page Quad & Margin Counter Book | R25.99 | multibuy_as_single, unlabelled_member_price, missing_size | Unstructured multi-buy mention (4 for R60.00) without multiBuy metadata; Mentions member/card offer ("Smart Shopper") without card label; No size, weight, volume, or pack count in name |

## shoprite

- **Products:** 9022 (previous: 6514, +38.5%)
- **Valid dates:** 2026-12-28 → 2027-01-03 (6 days)

### Worst 30 flagged items (max 30)

| # | Level | Product | Price | Flags | Details |
| ---: | --- | --- | ---: | --- | --- |
| 1 | WARN | Cappy Breakfast Blend 100% Fruit Juice Blend 300ml | R18.99 | multibuy_as_single, unlabelled_member_price, price_swing | Unstructured multi-buy mention (4 for R60.00) without multiBuy metadata; Mentions member/card offer ("Xtra Savings") without card label; Price swung -68%: R60.00 → R18.99 (was 2026-11-30) |
| 2 | WARN | Cappy Sparkling Passion Peach Juice Can 300ml | R18.99 | multibuy_as_single, unlabelled_member_price, price_swing | Unstructured multi-buy mention (4 for R60.00) without multiBuy metadata; Mentions member/card offer ("Xtra Savings") without card label; Price swung -68%: R60.00 → R18.99 (was 2026-11-30) |
| 3 | WARN | Cappy Tropical 100% Fruit Juice Blend 300ml | R18.99 | multibuy_as_single, unlabelled_member_price, price_swing | Unstructured multi-buy mention (4 for R60.00) without multiBuy metadata; Mentions member/card offer ("Xtra Savings") without card label; Price swung -68%: R60.00 → R18.99 (was 2026-11-30) |
| 4 | WARN | Coca-Cola Light Soft Drink 440ml | R16.99 | multibuy_as_single, unlabelled_member_price, price_swing | Unstructured multi-buy mention (5 for R74.00) without multiBuy metadata; Mentions member/card offer ("Xtra Savings") without card label; Price swung -77%: R74.00 → R16.99 (was 2026-11-30) |
| 5 | WARN | Coca-Cola Original Taste Soft Drink 440ml | R16.99 | multibuy_as_single, unlabelled_member_price, price_swing | Unstructured multi-buy mention (5 for R74.00) without multiBuy metadata; Mentions member/card offer ("Xtra Savings") without card label; Price swung -77%: R74.00 → R16.99 (was 2026-11-24) |
| 6 | WARN | Coca-Cola Zero Sugar Soft Drink 440ml | R16.99 | multibuy_as_single, unlabelled_member_price, price_swing | Unstructured multi-buy mention (5 for R74.00) without multiBuy metadata; Mentions member/card offer ("Xtra Savings") without card label; Price swung -77%: R74.00 → R16.99 (was 2026-11-24) |
| 7 | WARN | Coca-Cola Zero Sugar Zero Caffeine Soft Drink 440ml | R16.99 | multibuy_as_single, unlabelled_member_price, price_swing | Unstructured multi-buy mention (5 for R74.00) without multiBuy metadata; Mentions member/card offer ("Xtra Savings") without card label; Price swung -77%: R74.00 → R16.99 (was 2026-11-30) |
| 8 | WARN | DOOM Super Deadly Mosquito Coils 10-Pack | R21.99 | multibuy_as_single, unlabelled_member_price, missing_size | Unstructured multi-buy mention (2 for R35.00) without multiBuy metadata; Mentions member/card offer ("Xtra Savings") without card label; No size, weight, volume, or pack count in name |
| 9 | WARN | Fanta Grape Flavoured Sparkling Soft Drink Bottle 440ml | R16.99 | multibuy_as_single, unlabelled_member_price, price_swing | Unstructured multi-buy mention (5 for R74.00) without multiBuy metadata; Mentions member/card offer ("Xtra Savings") without card label; Price swung -77%: R74.00 → R16.99 (was 2026-11-30) |
| 10 | WARN | Fanta Orange Flavoured Sparkling Zero Sugar Soft Drink Bottle 440ml | R16.99 | multibuy_as_single, unlabelled_member_price, price_swing | Unstructured multi-buy mention (5 for R74.00) without multiBuy metadata; Mentions member/card offer ("Xtra Savings") without card label; Price swung -77%: R74.00 → R16.99 (was 2026-11-30) |
| 11 | WARN | Fanta Orange Soft Drink Bottle 440ml | R16.99 | multibuy_as_single, unlabelled_member_price, price_swing | Unstructured multi-buy mention (5 for R74.00) without multiBuy metadata; Mentions member/card offer ("Xtra Savings") without card label; Price swung -77%: R74.00 → R16.99 (was 2026-11-30) |
| 12 | WARN | Fanta Pineapple Flavoured Sparkling Soft Drink Bottle 440ml | R16.99 | multibuy_as_single, unlabelled_member_price, price_swing | Unstructured multi-buy mention (5 for R74.00) without multiBuy metadata; Mentions member/card offer ("Xtra Savings") without card label; Price swung -77%: R74.00 → R16.99 (was 2026-11-30) |
| 13 | WARN | Flowergold Pure Canola Oil 750ml | R34.99 | multibuy_as_single, unlabelled_member_price, price_swing | Unstructured multi-buy mention (3 for R99.00) without multiBuy metadata; Mentions member/card offer ("Xtra Savings") without card label; Price swung -65%: R99.00 → R34.99 (was 2026-12-14) |
| 14 | WARN | Hall's Fruit Punch Flavoured Dairy Blend Concentrate 1L | R23.99 | multibuy_as_single, unlabelled_member_price, price_swing | Unstructured multi-buy mention (4 for R80.00) without multiBuy metadata; Mentions member/card offer ("Xtra Savings") without card label; Price swung -70%: R80.00 → R23.99 (was 2026-11-30) |
| 15 | WARN | Hall's Mango & Orange Flavoured Dairy Blend Concentrate 1L | R23.99 | multibuy_as_single, unlabelled_member_price, price_swing | Unstructured multi-buy mention (4 for R80.00) without multiBuy metadata; Mentions member/card offer ("Xtra Savings") without card label; Price swung -70%: R80.00 → R23.99 (was 2026-11-30) |
| 16 | WARN | Hall's Smooth Peach & Apricot Flavoured Fruit Drink Concentrate 1L | R23.99 | multibuy_as_single, unlabelled_member_price, price_swing | Unstructured multi-buy mention (4 for R80.00) without multiBuy metadata; Mentions member/card offer ("Xtra Savings") without card label; Price swung -70%: R80.00 → R23.99 (was 2026-11-30) |
| 17 | WARN | Highball Glass Single | R8.99 | multibuy_as_single, unlabelled_member_price, missing_size | Unstructured multi-buy mention (3 for R20.00) without multiBuy metadata; Mentions member/card offer ("Xtra Savings") without card label; No size, weight, volume, or pack count in name |
| 18 | WARN | Imana Beef & Onion Flavoured Soup 45g | R6.99 | multibuy_as_single, unlabelled_member_price, price_swing | Unstructured multi-buy mention (4 for R22.00) without multiBuy metadata; Mentions member/card offer ("Xtra Savings") without card label; Price swung -68%: R22.00 → R6.99 (was 2026-11-26) |
| 19 | WARN | Imana Brown Onion Flavoured Soup 45g | R6.99 | multibuy_as_single, unlabelled_member_price, price_swing | Unstructured multi-buy mention (4 for R22.00) without multiBuy metadata; Mentions member/card offer ("Xtra Savings") without card label; Price swung -68%: R22.00 → R6.99 (was 2026-11-26) |
| 20 | WARN | Jaba Chicken Stock Powder 15g | R1.99 | multibuy_as_single, unlabelled_member_price, price_swing | Unstructured multi-buy mention (5 for R5.00) without multiBuy metadata; Mentions member/card offer ("Xtra Savings") without card label; Price swung -60%: R5.00 → R1.99 (was 2026-11-26) |
| 21 | WARN | Jaba Mild Powdered Curry Stock 15g | R1.99 | multibuy_as_single, unlabelled_member_price, price_swing | Unstructured multi-buy mention (5 for R5.00) without multiBuy metadata; Mentions member/card offer ("Xtra Savings") without card label; Price swung -60%: R5.00 → R1.99 (was 2026-11-26) |
| 22 | WARN | Jaba Powdered Beef Stock 15g | R1.99 | multibuy_as_single, unlabelled_member_price, price_swing | Unstructured multi-buy mention (5 for R5.00) without multiBuy metadata; Mentions member/card offer ("Xtra Savings") without card label; Price swung -60%: R5.00 → R1.99 (was 2026-11-26) |
| 23 | WARN | KOO Baked Beans in Tomato Sauce 400g | R16.99 | multibuy_as_single, unlabelled_member_price, price_swing | Unstructured multi-buy mention (4 for R58.00) without multiBuy metadata; Mentions member/card offer ("Xtra Savings") without card label; Price swung -71%: R58.00 → R16.99 (was 2026-11-30) |
| 24 | WARN | Laager Tea4Kidz Strawberry Flavoured Rooibos Tea Bags 40-Pack | R31.99 | multibuy_as_single, unlabelled_member_price, missing_size | Unstructured multi-buy mention (2 for R50.00) without multiBuy metadata; Mentions member/card offer ("Xtra Savings") without card label; No size, weight, volume, or pack count in name |
| 25 | WARN | MAQ Regular Dishwashing Liquid 750ml | R34.99 | multibuy_as_single, unlabelled_member_price, price_swing | Unstructured multi-buy mention (3 for R99.00) without multiBuy metadata; Mentions member/card offer ("Xtra Savings") without card label; Price swung -65%: R99.00 → R34.99 (was 2026-12-14) |
| 26 | WARN | Medirite Dynadol Pain Relief 20-Tablets | R24.99 | multibuy_as_single, unlabelled_member_price, missing_size | Unstructured multi-buy mention (2 for R35.00) without multiBuy metadata; Mentions member/card offer ("Xtra Savings") without card label; No size, weight, volume, or pack count in name |
| 27 | WARN | Moments 3 Ply Facial Pocket Tissues Single 10 Pack | R3.99 | multibuy_as_single, unlabelled_member_price, price_swing | Unstructured multi-buy mention (3 for R10.00) without multiBuy metadata; Mentions member/card offer ("Xtra Savings") without card label; Price swung -60%: R10.00 → R3.99 (was 2026-11-30) |
| 28 | WARN | Niveen Medley Berry Blast Granola & Oats Bar 40g | R9.99 | multibuy_as_single, unlabelled_member_price, price_swing | Unstructured multi-buy mention (3 for R27.00) without multiBuy metadata; Mentions member/card offer ("Xtra Savings") without card label; Price swung -63%: R27.00 → R9.99 (was 2026-11-30) |
| 29 | WARN | Niveen Medley Chocolate Brownie Granola & Oats Bar 40g | R9.99 | multibuy_as_single, unlabelled_member_price, price_swing | Unstructured multi-buy mention (3 for R27.00) without multiBuy metadata; Mentions member/card offer ("Xtra Savings") without card label; Price swung -63%: R27.00 → R9.99 (was 2026-11-30) |
| 30 | WARN | Niveen Medley Cookies & Cream Granola & Oats Bar 40g | R9.99 | multibuy_as_single, unlabelled_member_price, price_swing | Unstructured multi-buy mention (3 for R27.00) without multiBuy metadata; Mentions member/card offer ("Xtra Savings") without card label; Price swung -63%: R27.00 → R9.99 (was 2026-11-30) |

## spar

- **Products:** 7983 (previous: 8684, -8.07%)
- **Valid dates:** 2026-12-28 → 2027-01-03 (6 days)

### Worst 30 flagged items (max 30)

| # | Level | Product | Price | Flags | Details |
| ---: | --- | --- | ---: | --- | --- |
| 1 | WARN | Dairymaid Country Fresh Ice Cream, Lemon Cream Flavoured (1.8L) | R82.99 | price_swing | Price swung +4049%: R2.00 → R82.99 (was 2026-12-18) |
| 2 | WARN | MYSPAR Brocolli (1s) | R49.99 | price_swing | Price swung +285%: R12.99 → R49.99 (was 2026-12-18) |
| 3 | WARN | Scripto Flexi Ruler, Assorted (1s) | R39.99 | price_swing | Price swung +167%: R14.99 → R39.99 (was 2026-12-18) |
| 4 | WARN | SPAR Goodliving A4 Quad & Margin College Exercise Book (1s) | R12.99 | price_swing | Price swung +160%: R4.99 → R12.99 (was 2026-12-18) |
| 5 | WARN | SPAR Goodliving A4 3 Quire Feint & Margin Counter Book (1s) | R61.99 | price_swing | Price swung +158%: R23.99 → R61.99 (was 2026-12-18) |
| 6 | WARN | Staedtler Tradition HB Pencils (3pk) | R49.99 | price_swing | Price swung +150%: R19.99 → R49.99 (was 2026-12-18) |
| 7 | WARN | Bostik Prestik (100g) | R36.99 | price_swing | Price swung +147%: R14.99 → R36.99 (was 2026-12-18) |
| 8 | WARN | Staedtler Noris 10 Piece Maths Set (10s) | R69.99 | price_swing | Price swung +133%: R29.99 → R69.99 (was 2026-12-18) |
| 9 | WARN | SPAR Goodliving A4 2-Quire Feint & Margin Counter Book (1s) | R35.99 | price_swing | Price swung +125%: R15.99 → R35.99 (was 2026-12-18) |
| 10 | WARN | SPAR Goodliving A4 1 Quire Feint & Margin Counter Book (1s) | R25.99 | price_swing | Price swung +117%: R11.99 → R25.99 (was 2026-12-18) |
| 11 | WARN | Scripto Retro Assorted Ball Pen, Medium (5s) | R64.99 | price_swing | Price swung +117%: R29.99 → R64.99 (was 2026-12-18) |
| 12 | WARN | Scripto Retro Ball Pen, Medium (5s) | R64.99 | price_swing | Price swung +117%: R29.99 → R64.99 (was 2026-12-18) |
| 13 | WARN | SPAR Goodliving A5 Manuscript Book, Feint & Margin (1s) | R26.99 | price_swing | Price swung +93%: R13.99 → R26.99 (was 2026-12-18) |
| 14 | WARN | Scripto Apex Fineliner (2pk) | R54.99 | price_swing | Price swung +83%: R29.99 → R54.99 (was 2026-12-18) |
| 15 | WARN | Marlin Kids Retractable Wax Crayons (12pk) | R72.99 | price_swing | Price swung +83%: R39.99 → R72.99 (was 2026-12-18) |
| 16 | WARN | Marlin Gifting Everyday Giftwrap (1s) | R15.99 | price_swing | Price swung +78%: R8.99 → R15.99 (was 2026-12-18) |
| 17 | WARN | MYSPAR Tomatoes (1kg) | R29.99 | price_swing | Price swung +77%: R16.99 → R29.99 (was 2026-12-18) |
| 18 | WARN | SPAR Goodliving Carry Folder (1s) | R13.99 | price_swing | Price swung +75%: R7.99 → R13.99 (was 2026-12-18) |
| 19 | WARN | Pantene Pro-V 3 In 1 Classic Clean (360ml) | R109.99 | price_swing | Price swung +75%: R62.99 → R109.99 (was 2026-12-18) |
| 20 | WARN | Pantene Pro-V 3 in 1 Smooth & Sleek (360ml) | R109.99 | price_swing | Price swung +75%: R62.99 → R109.99 (was 2026-12-18) |
| 21 | WARN | Pantene Pro-V Aqua Light Conditioner (400ml) | R109.99 | price_swing | Price swung +75%: R62.99 → R109.99 (was 2026-12-18) |
| 22 | WARN | Pantene Pro-V AquaLight Shampoo (400ml) | R109.99 | price_swing | Price swung +75%: R62.99 → R109.99 (was 2026-12-18) |
| 23 | WARN | Pantene Pro-V Colour Protect Conditioner (400ml) | R109.99 | price_swing | Price swung +75%: R62.99 → R109.99 (was 2026-12-18) |
| 24 | WARN | Pantene Pro-V Colour Protect Shampoo (400ml) | R109.99 | price_swing | Price swung +75%: R62.99 → R109.99 (was 2026-12-18) |
| 25 | WARN | Pantene Pro-V Conditioner, Classic Clean (400ml) | R109.99 | price_swing | Price swung +75%: R62.99 → R109.99 (was 2026-12-18) |
| 26 | WARN | Pantene Pro-V Conditioner, Full & Thick (400ml) | R109.99 | price_swing | Price swung +75%: R62.99 → R109.99 (was 2026-12-18) |
| 27 | WARN | Pantene Pro-V Conditioner, Moisture Renewal (400ml) | R109.99 | price_swing | Price swung +75%: R62.99 → R109.99 (was 2026-12-18) |
| 28 | WARN | Pantene Pro-V Repair & Protect Conditioner (400ml) | R109.99 | price_swing | Price swung +75%: R62.99 → R109.99 (was 2026-12-18) |
| 29 | WARN | Pantene Pro-V Repair & Protect Shampoo (400ml) | R109.99 | price_swing | Price swung +75%: R62.99 → R109.99 (was 2026-12-18) |
| 30 | WARN | Pantene Pro-V Shampoo, Full & Thick (400ml) | R109.99 | price_swing | Price swung +75%: R62.99 → R109.99 (was 2026-12-18) |

## woolworths

- **Products:** 12758 (previous: 8024, +59%)
- **Valid dates:** 2026-12-29 → 2027-01-03 (5 days)

### Worst 30 flagged items (max 30)

| # | Level | Product | Price | Flags | Details |
| ---: | --- | --- | ---: | --- | --- |
| 1 | WARN | Gorgeous! Eau De Parfum | R1580.00 | price_swing, missing_size, duplicate_diff_price | Price swung +333%: R365.00 → R1580.00 (was 2026-12-26); No size, weight, volume, or pack count in name; Duplicate product in woolworths with 2 prices: R365.00, R1580.00 |
| 2 | WARN | Miso Tasty Rich and Spicy Miso Glaze 150 g | R54.99 | price_swing | Price swung +300%: R13.75 → R54.99 (was 2026-12-08) |
| 3 | WARN | Ottolenghi Green Harissa 170 g | R129.99 | price_swing | Price swung +300%: R32.50 → R129.99 (was 2026-12-08) |
| 4 | WARN | Ottolenghi Kalamate Olive and Harissa Sauce 350 g | R129.99 | price_swing | Price swung +300%: R32.50 → R129.99 (was 2026-12-08) |
| 5 | WARN | Fan Fest Fanning & Volumizing Mascara Mini | R555.00 | price_swing, missing_size, duplicate_diff_price | Price swung +73%: R320.00 → R555.00 (was 2026-12-26); No size, weight, volume, or pack count in name; Duplicate product in woolworths with 2 prices: R320.00, R555.00 |
| 6 | WARN | Cherry Design Single Compartment Cooler Lunch Bag | R45.00 | price_swing, missing_size | Price swung -75%: R179.99 → R45.00 (was 2026-12-08); No size, weight, volume, or pack count in name |
| 7 | WARN | Gorgeous Eau de Parfum | R365.00 | missing_size, duplicate_diff_price | No size, weight, volume, or pack count in name; Duplicate product in woolworths with 2 prices: R365.00, R1580.00 |
| 8 | WARN | Super Soft Double Ply White Tissues in Tube 80 pcs | R17.50 | price_swing | Price swung -78%: R78.99 → R17.50 (was 2026-12-15) |
| 9 | WARN | Chicken and Herb Flavoured Noodles 75 g | R10.99 | price_swing | Price swung -76%: R45.00 → R10.99 (was 2026-11-30) |
| 10 | WARN | Mac and Cheese Flavoured Noodles 75 g | R10.99 | price_swing | Price swung -76%: R45.00 → R10.99 (was 2026-11-30) |
| 11 | WARN | Roast Beef Flavoured Noodles 75 g | R10.99 | price_swing | Price swung -76%: R45.00 → R10.99 (was 2026-11-30) |
| 12 | WARN | Spicy Curry Flavoured Noodles 75 g | R10.99 | price_swing | Price swung -76%: R45.00 → R10.99 (was 2026-11-30) |
| 13 | WARN | Stir-Fry Flavoured Noodles 75 g | R10.99 | price_swing | Price swung -76%: R45.00 → R10.99 (was 2026-11-30) |
| 14 | WARN | Creamy Cheddar Flavoured Lentil Chips 100 g | R10.50 | price_swing | Price swung -75%: R41.99 → R10.50 (was 2026-12-08) |
| 15 | WARN | Rainbow Trout Skin Salt and Vinegar Flavoured Crisps 35 g | R5.50 | price_swing | Price swung -75%: R21.99 → R5.50 (was 2026-12-08) |
| 16 | WARN | Sweet Chilli Flavoured Chickpea Chips 40 g | R5.00 | price_swing | Price swung -75%: R19.99 → R5.00 (was 2026-12-08) |
| 17 | WARN | Hand Cooked Dijon Mustard Potato Crisps 50 g | R4.50 | price_swing | Price swung -75%: R17.99 → R4.50 (was 2026-12-08) |
| 18 | WARN | Hand Cooked Rotisserie Chicken Flavoured Potato Crisps 50 g | R4.50 | price_swing | Price swung -75%: R17.99 → R4.50 (was 2026-12-08) |
| 19 | WARN | MULTIGRAIN WAVES™ Pizza Flavoured Nibbles 30 g | R4.50 | price_swing | Price swung -75%: R17.99 → R4.50 (was 2026-12-15) |
| 20 | WARN | Coca-Cola Original Taste Soft Drink 1.5 L | R21.99 | price_swing | Price swung -72%: R78.00 → R21.99 (was 2026-12-08) |
| 21 | WARN | Light Meat Tuna Shredded in Brine 170 g | R28.99 | price_swing | Price swung -71%: R100.00 → R28.99 (was 2026-11-30) |
| 22 | WARN | Light Meat Tuna Shredded with Vegetable Oil 170 g | R28.99 | price_swing | Price swung -71%: R100.00 → R28.99 (was 2026-11-30) |
| 23 | WARN | Baked Beans in Tomato Sauce 400 g | R16.99 | price_swing | Price swung -71%: R58.00 → R16.99 (was 2026-11-30) |
| 24 | WARN | Reduced Sugar Baked Beans in Tomato Sauce 400 g | R16.99 | price_swing | Price swung -71%: R58.00 → R16.99 (was 2026-11-30) |
| 25 | WARN | Anchovy Butter Avg 150 g | R69.00 | price_swing | Price swung -67%: R207.00 → R69.00 (was 2026-11-30) |
| 26 | WARN | Anchovy Fillets in Sunflower Oil 100 g | R159.99 | price_swing | Price swung -67%: R479.97 → R159.99 (was 2026-11-30) |
| 27 | WARN | Bang Bang Sauce 150 g | R49.99 | price_swing | Price swung -67%: R149.97 → R49.99 (was 2026-11-30) |
| 28 | WARN | Chilli & Garlic Prawns 200 g | R199.99 | price_swing | Price swung -67%: R599.97 → R199.99 (was 2026-11-30) |
| 29 | WARN | Danish Herring 300 g | R84.99 | price_swing | Price swung -67%: R254.97 → R84.99 (was 2026-11-30) |
| 30 | WARN | Fresh Anchovy Paste 56 g | R69.99 | price_swing | Price swung -67%: R209.97 → R69.99 (was 2026-11-30) |

## makro

- **Products:** 15302 (previous: 4180, +266.08%)
- **Valid dates:** 2026-12-29 → 2027-01-03 (5 days)
- **Approved extended promo date(s):** 2027-02-07 (allowed past the 42d / 8-week span check)

### Worst 30 flagged items (max 30)

| # | Level | Product | Price | Flags | Details |
| ---: | --- | --- | ---: | --- | --- |
| 1 | WARN | D&L Braid - Hi Sheen Polish Spray All Hair Types 250 ml | R669.95 | price_swing, duplicate_diff_price | Price swung +931%: R64.95 → R669.95 (was 2026-12-09); Duplicate product in makro with 2 prices: R64.95, R669.95 |
| 2 | WARN | D&L Precise Diamond Super Straight & Shine Relaxer Cream All Hair Types 450 ml | R979.95 | price_swing | Price swung +932%: R94.95 → R979.95 (was 2026-12-09) |
| 3 | WARN | Sugarlean Caramel Cream Chews Caramel Cream Toffee 70 g | R35.95 | price_swing | Price swung +349%: R8.00 → R35.95 (was 2026-11-30) |
| 4 | WARN | Sugarlean Chocolate Coated Almond 60 g | R39.95 | price_swing | Price swung +399%: R8.00 → R39.95 (was 2026-11-30) |
| 5 | WARN | Sugarlean Chocolate Coated Nut Mix 60 g | R39.95 | price_swing | Price swung +399%: R8.00 → R39.95 (was 2026-11-30) |
| 6 | WARN | Sugarlean Creamy White Chocolate White Chocolate Slabs 75 g | R35.95 | price_swing | Price swung +349%: R8.00 → R35.95 (was 2026-11-30) |
| 7 | WARN | Sugarlean Fresh Fruit Chews Fresh Fruit Toffee 70 g | R35.95 | price_swing | Price swung +349%: R8.00 → R35.95 (was 2026-11-30) |
| 8 | WARN | Sugarlean Hazelnut Milk Chocolate Milk Chocolate Slabs 75 g | R35.95 | price_swing | Price swung +349%: R8.00 → R35.95 (was 2026-11-30) |
| 9 | WARN | Sugarlean Juicy Fruit Jellies Fruit Jelly Sweets 70 g | R35.95 | price_swing | Price swung +349%: R8.00 → R35.95 (was 2026-11-30) |
| 10 | WARN | Sugarlean Juicy Fruit Jellies Gluten free Fruit Jelly Sweets 70 g | R35.95 | price_swing | Price swung +349%: R8.00 → R35.95 (was 2026-11-30) |
| 11 | WARN | Sugarlean Milk Chocolate Balls Milk Chocolate Bites 80 g | R39.15 | price_swing | Price swung +389%: R8.00 → R39.15 (was 2026-11-30) |
| 12 | WARN | Sugarlean Mini Soft Gums Fruits Galore Fruit Jelly Sweets 70 g | R35.95 | price_swing | Price swung +349%: R8.00 → R35.95 (was 2026-11-30) |
| 13 | WARN | Sugarlean Mint Smarts Mint Coated Candy 70 g | R36.95 | price_swing | Price swung +362%: R8.00 → R36.95 (was 2026-11-30) |
| 14 | WARN | Sugarlean Smarts Milk Chocolate Fruit Toffee 70 g | R36.95 | price_swing | Price swung +362%: R8.00 → R36.95 (was 2026-11-30) |
| 15 | WARN | Sugarlean Snack Attack Caramel Flavoured Chocolate Milk Chocolate Bars 150 g | R67.95 | price_swing | Price swung +580%: R10.00 → R67.95 (was 2026-11-30) |
| 16 | WARN | Sugarlean Snack Attack Milk Chocolate Milk Chocolate Bars 150 g | R67.95 | price_swing | Price swung +580%: R10.00 → R67.95 (was 2026-11-30) |
| 17 | WARN | Sugarlean Snack Attack Mint Flavoured Chocolate Milk Chocolate Bars 150 g | R67.95 | price_swing | Price swung +580%: R10.00 → R67.95 (was 2026-11-30) |
| 18 | WARN | Sugarlean Snake Worms Fruit Jelly Sweets 70 g | R35.95 | price_swing | Price swung +349%: R8.00 → R35.95 (was 2026-11-30) |
| 19 | WARN | Sugarlean Strawberry Chews Strawberry Coated Candy 70 g | R35.95 | price_swing | Price swung +349%: R8.00 → R35.95 (was 2026-11-30) |
| 20 | WARN | Sugarlean Wine Gums Wine Toffee 70 g | R35.95 | price_swing | Price swung +349%: R8.00 → R35.95 (was 2026-11-30) |
| 21 | WARN | UltraMel Vanilla Flavoured Custard Flavored Curd Vanilla 1 kg Pack of 6 | R986.00 | price_swing | Price swung +182%: R349.99 → R986.00 (was 2026-11-30) |
| 22 | WARN | Youthful Living Protein Cookie Sandwich Pouch 25 g | R32.00 | price_swing, duplicate_diff_price | Price swung +67%: R19.20 → R32.00 (was 2026-12-26); Duplicate product in makro with 2 prices: R19.20, R32.00 |
| 23 | WARN | Trinco Roi Pure Rooibos Rooibos Tea Strips 20 x 10 Bags | R8.75 | price_swing | Price swung -99%: R927.75 → R8.75 (was 2026-12-15) |
| 24 | WARN | Clere Glycerine 100 ml | R28.95 | price_swing | Price swung -98%: R1617.95 → R28.95 (was 2026-12-15) |
| 25 | WARN | Nestle Kitkat Mint Tart Flavour Milk Chocolate Bars 41.5 g | R15.95 | price_swing | Price swung -97%: R599.95 → R15.95 (was 2026-12-15) |
| 26 | WARN | Palmolive Classic Anti-Dandruff Shampoo Shampoo 350 ml | R30.95 | price_swing | Price swung -97%: R1098.00 → R30.95 (was 2026-12-15) |
| 27 | WARN | Robertsons Epsom Iodized Salt 14 g | R3.95 | price_swing | Price swung -97%: R113.95 → R3.95 (was 2026-12-15) |
| 28 | WARN | Dark & Lovely Relaxer Kit Super 100 ml | R114.95 | price_swing | Price swung -96%: R2698.00 → R114.95 (was 2026-12-15) |
| 29 | WARN | Garnier Cleansing Lotion Oil Control 125 ml | R54.95 | price_swing | Price swung -95%: R1179.00 → R54.95 (was 2026-12-15) |
| 30 | WARN | Colgate Classic apple Conditioner 350 ml | R24.95 | price_swing | Price swung -95%: R534.95 → R24.95 (was 2026-12-15) |

## dischem

- **Products:** 17231 (previous: 6567, +162.39%)
- **Valid dates:** 2026-12-30 → 2027-01-10 (11 days)

### Worst 30 flagged items (max 30)

| # | Level | Product | Price | Flags | Details |
| ---: | --- | --- | ---: | --- | --- |
| 1 | WARN | Essie Nail Polish | R142.00 | price_swing, missing_size | Price swung +233%: R42.60 → R142.00 (was 2026-12-16); No size, weight, volume, or pack count in name |
| 2 | WARN | Oral-b Io Series 3 Power Toothbrush | R2199.99 | price_swing, missing_size | Price swung +178%: R792.00 → R2199.99 (was 2026-12-06); No size, weight, volume, or pack count in name |
| 3 | WARN | Oral-b Io3 Pink Electric Power Brush | R2199.99 | price_swing, missing_size | Price swung +178%: R792.00 → R2199.99 (was 2026-12-06); No size, weight, volume, or pack count in name |
| 4 | WARN | Oral B I02 Black Power Brush | R1799.99 | price_swing, missing_size | Price swung +178%: R648.00 → R1799.99 (was 2026-12-06); No size, weight, volume, or pack count in name |
| 5 | WARN | Oral B I02 White Power Brush | R1799.99 | price_swing, missing_size | Price swung +178%: R648.00 → R1799.99 (was 2026-12-06); No size, weight, volume, or pack count in name |
| 6 | WARN | Oral-b Io 2 Power Toothbrush Spiderman | R1799.99 | price_swing, missing_size | Price swung +178%: R648.00 → R1799.99 (was 2026-12-06); No size, weight, volume, or pack count in name |
| 7 | WARN | Oral-b D300 Kids Frozen Power Brush | R999.99 | price_swing, missing_size | Price swung +178%: R360.00 → R999.99 (was 2026-12-06); No size, weight, volume, or pack count in name |
| 8 | WARN | Oral-b D300 Kids Spiderman Power Oral Brush | R999.99 | price_swing, missing_size | Price swung +178%: R360.00 → R999.99 (was 2026-12-06); No size, weight, volume, or pack count in name |
| 9 | WARN | Oral B B Head Eb 18 - 4 3d White | R709.99 | price_swing, missing_size | Price swung +178%: R255.60 → R709.99 (was 2026-12-06); No size, weight, volume, or pack count in name |
| 10 | WARN | Oral B Precision Clean 4 Brush Heads | R549.99 | price_swing, missing_size | Price swung +178%: R198.00 → R549.99 (was 2026-12-06); No size, weight, volume, or pack count in name |
| 11 | WARN | Oral B Brush Head Eb60 - 2 Sensitive Refill | R379.99 | price_swing, missing_size | Price swung +178%: R136.80 → R379.99 (was 2026-12-06); No size, weight, volume, or pack count in name |
| 12 | WARN | Oral B B Power Crossaction Black 4ct Refill | R699.99 | price_swing | Price swung +178%: R252.00 → R699.99 (was 2026-12-06) |
| 13 | WARN | Oral B Heads 3d White 2's | R421.99 | price_swing | Price swung +178%: R151.92 → R421.99 (was 2026-12-06) |
| 14 | WARN | Oral B Brush Head Crossaction Black Edition 2's Refill | R379.99 | price_swing | Price swung +178%: R136.80 → R379.99 (was 2026-12-06) |
| 15 | WARN | Oral B Head Eb50 2's Crossaction Refill | R379.99 | price_swing | Price swung +178%: R136.80 → R379.99 (was 2026-12-06) |
| 16 | WARN | Oral B Heads Floss Action 2's | R379.99 | price_swing | Price swung +178%: R136.80 → R379.99 (was 2026-12-06) |
| 17 | WARN | Oral B Power Toothbrush Refill Stages 2's | R379.99 | price_swing | Price swung +178%: R136.80 → R379.99 (was 2026-12-06) |
| 18 | WARN | Oral B Heads Precision Clean 2's | R299.99 | price_swing | Price swung +178%: R108.00 → R299.99 (was 2026-12-06) |
| 19 | WARN | Oral B Power Toothbrush D100 Cross Action | R899.99 | price_swing, missing_size | Price swung +122%: R404.99 → R899.99 (was 2026-12-16); No size, weight, volume, or pack count in name |
| 20 | WARN | Oral B Pwr Tbrush D300 Black | R999.99 | price_swing, missing_size | Price swung +122%: R449.99 → R999.99 (was 2026-12-16); No size, weight, volume, or pack count in name |
| 21 | WARN | Portable Wheat Bag Assorted | R99.99 | price_swing, missing_size | Price swung +108%: R48.00 → R99.99 (was 2026-12-16); No size, weight, volume, or pack count in name |
| 22 | WARN | Medic Pill Box 7days Clear Small | R36.99 | price_swing, missing_size | Price swung +100%: R18.49 → R36.99 (was 2026-12-16); No size, weight, volume, or pack count in name |
| 23 | WARN | Philips Black Sonicare Optimal White Toothbrush Heads | R389.99 | price_swing, missing_size | Price swung +100%: R194.99 → R389.99 (was 2026-12-16); No size, weight, volume, or pack count in name |
| 24 | WARN | Philips Sonicare Optimal Toothbrush Heads - White | R389.99 | price_swing, missing_size | Price swung +100%: R194.99 → R389.99 (was 2026-12-16); No size, weight, volume, or pack count in name |
| 25 | WARN | Black Opal Color Splurge Lipgloss Stick | R185.00 | price_swing, missing_size | Price swung +100%: R92.50 → R185.00 (was 2026-12-16); No size, weight, volume, or pack count in name |
| 26 | WARN | Gliss Shampoo 400ml | R102.99 | price_swing | Price swung +129%: R45.00 → R102.99 (was 2026-12-16) |
| 27 | WARN | Lifestyle Food Milk 1l Fat Free | R25.99 | price_swing | Price swung +122%: R11.69 → R25.99 (was 2026-12-16) |
| 28 | WARN | Lifestyle Food Sweetener 300 Tablets | R99.99 | price_swing | Price swung +122%: R44.99 → R99.99 (was 2026-12-06) |
| 29 | WARN | Lifestyle Food Sweetener 500's Tablets | R119.99 | price_swing | Price swung +122%: R53.99 → R119.99 (was 2026-12-06) |
| 30 | WARN | Sugarlean 30g | R15.99 | price_swing | Price swung +100%: R7.99 → R15.99 (was 2026-12-16) |

## clicks

- **Products:** 15599 (previous: 7687, +102.93%)
- **Valid dates:** 2026-12-29 → 2027-01-03 (5 days)

### Worst 30 flagged items (max 30)

| # | Level | Product | Price | Flags | Details |
| ---: | --- | --- | ---: | --- | --- |
| 1 | WARN | Smudge Matte Lipstick Oops | R64.99 | price_swing, missing_size | Price swung +100%: R32.49 → R64.99 (was 2026-12-15); No size, weight, volume, or pack count in name |
| 2 | WARN | Smudge Long Lasting Liquid Matte Lipstick Creamy | R79.99 | price_swing, missing_size | Price swung +100%: R39.99 → R79.99 (was 2026-12-15); No size, weight, volume, or pack count in name |
| 3 | WARN | Smudge Lip Stain Woke | R54.99 | price_swing, missing_size | Price swung +100%: R27.50 → R54.99 (was 2026-12-15); No size, weight, volume, or pack count in name |
| 4 | WARN | Gillette Disposable Razors Blue 3 Comfort | R120.00 | price_swing, missing_size | Price swung +76%: R67.99 → R120.00 (was 2026-12-15); No size, weight, volume, or pack count in name |
| 5 | WARN | Avent Nipple Shield Small Pair | R39.00 | price_swing, missing_size | Price swung -67%: R117.00 → R39.00 (was 2026-12-15); No size, weight, volume, or pack count in name |
| 6 | WARN | Smudge Gel Lip Liner Vamp Purple 0.78g | R32.99 | price_swing | Price swung +100%: R16.50 → R32.99 (was 2026-12-15) |
| 7 | WARN | L'Oreal Color Riche Lip Liner Couture Beige | R19.00 | price_swing, missing_size | Price swung -66%: R56.70 → R19.00 (was 2026-12-15); No size, weight, volume, or pack count in name |
| 8 | WARN | Bump Patrol Razor Bump Solution 30ml | R66.99 | price_swing | Price swung +97%: R33.99 → R66.99 (was 2026-12-15) |
| 9 | WARN | Exclamation Inspired Body & Hair Mist 220ml | R22.00 | price_swing | Price swung -74%: R85.00 → R22.00 (was 2026-12-15) |
| 10 | WARN | Benzac AC 5 Gel 40g | R335.00 | price_swing | Price swung +67%: R201.00 → R335.00 (was 2026-12-06) |
| 11 | WARN | Benzac AC 5 Wash 100g | R335.00 | price_swing | Price swung +67%: R201.00 → R335.00 (was 2026-12-15) |
| 12 | WARN | Made 4 Baby Wide- Neck Bottle Mustard 250ml | R54.99 | duplicate_diff_price | Duplicate product in clicks with 2 prices: R54.99, R59.99 |
| 13 | WARN | Made 4 Baby Wide-Neck Bottle Mustard 250ml | R59.99 | duplicate_diff_price | Duplicate product in clicks with 2 prices: R54.99, R59.99 |
| 14 | WARN | 3CP Anti-Bacterial Mouthwash & Gargle Spearmint+10 Lozenges | R139.00 | missing_size | No size, weight, volume, or pack count in name |
| 15 | WARN | 7th Heaven Face Sheet Mask Unicorn | R34.99 | missing_size | No size, weight, volume, or pack count in name |
| 16 | WARN | 7th Heaven Ladies Charcoal Peel Off Mask | R34.99 | missing_size | No size, weight, volume, or pack count in name |
| 17 | WARN | 7th Heaven Nutriactive Sheet Mask Hyaluronic | R34.99 | missing_size | No size, weight, volume, or pack count in name |
| 18 | WARN | 7th Heaven Nutriactive Sheet Mask Retinol | R24.00 | missing_size | No size, weight, volume, or pack count in name |
| 19 | WARN | 7th Heaven Nutriactive Sheet Mask Vitamin C | R34.99 | missing_size | No size, weight, volume, or pack count in name |
| 20 | WARN | 7th Heaven Sheet Mask Panda Face | R34.99 | missing_size | No size, weight, volume, or pack count in name |
| 21 | WARN | A.Vogel Prostasan Prostate Capsules 30 | R515.00 | missing_size | No size, weight, volume, or pack count in name |
| 22 | WARN | A.Vogel Sore Throat Spray | R417.00 | missing_size | No size, weight, volume, or pack count in name |
| 23 | WARN | Accu-Check Active Blood Glucose Monitoring System | R261.00 | missing_size | No size, weight, volume, or pack count in name |
| 24 | WARN | Accu-Check Active Test Strips 50 Strips | R160.00 | missing_size | No size, weight, volume, or pack count in name |
| 25 | WARN | Accu-Check Instant Test Strips 50 Strips | R159.00 | missing_size | No size, weight, volume, or pack count in name |
| 26 | WARN | Accu-Check Performa Test Strips 50 Strips | R199.00 | missing_size | No size, weight, volume, or pack count in name |
| 27 | WARN | Accu-Check Softclix Lancets 25 Lancets | R126.00 | missing_size | No size, weight, volume, or pack count in name |
| 28 | WARN | Accurate Medical Malaria Test | R94.99 | missing_size | No size, weight, volume, or pack count in name |
| 29 | WARN | Acurate Tablets 40 | R42.99 | missing_size | No size, weight, volume, or pack count in name |
| 30 | WARN | Addis Comfi Grip Dustpan & Brush Set | R51.00 | missing_size | No size, weight, volume, or pack count in name |

## takealot

- **Products:** 25958
- **Valid dates:** 2026-12-30 → 2027-01-03 (4 days)

### Worst 30 flagged items (max 30)

| # | Level | Product | Price | Flags | Details |
| ---: | --- | --- | ---: | --- | --- |
| 1 | WARN | 5-In-1 Electric Cleaning Brush | R172.00 | missing_size, duplicate_diff_price | No size, weight, volume, or pack count in name; Duplicate product in takealot with 2 prices: R172.00, R451.00 |
| 2 | WARN | Care + Protect Universal Fridge Odour Remover | R129.00 | missing_size, duplicate_diff_price | No size, weight, volume, or pack count in name; Duplicate product in takealot with 2 prices: R129.00, R473.00 |
| 3 | WARN | Care+Protect Universal Fridge Odour Remover | R473.00 | missing_size, duplicate_diff_price | No size, weight, volume, or pack count in name; Duplicate product in takealot with 2 prices: R129.00, R473.00 |
| 4 | WARN | 8-Piece Portable Steel Wire Cleaning Balls/Reusable Kitchen Scrubber | R355.00 | missing_size, duplicate_diff_price | No size, weight, volume, or pack count in name; Duplicate product in takealot with 2 prices: R184.00, R355.00 |
| 5 | WARN | 5 in 1 Electric Cleaning Brush | R451.00 | duplicate_diff_price | Duplicate product in takealot with 2 prices: R172.00, R451.00 |
| 6 | WARN | 5 in 1 Floor Cleaner Mop Solution for Wood and Tile 2 Pack | R299.00 | duplicate_diff_price | Duplicate product in takealot with 2 prices: R299.00, R3354.00 |
| 7 | WARN | 5-in-1 Floor Cleaner Mop Solution for Wood and Tile 2 Pack | R3354.00 | duplicate_diff_price | Duplicate product in takealot with 2 prices: R299.00, R3354.00 |
| 8 | WARN | Rummo - Spaghetti Alla Chittara Pasta No. 104 500g | R75.00 | duplicate_diff_price | Duplicate product in takealot with 2 prices: R75.00, R243.00 |
| 9 | WARN | Rummo - Spaghetti Alla Chittara Pasta No.104 500g | R243.00 | duplicate_diff_price | Duplicate product in takealot with 2 prices: R75.00, R243.00 |
| 10 | WARN | Sta-Soft Aromatherapy Passion Fabric Softener Refill - 500ml | R49.00 | duplicate_diff_price | Duplicate product in takealot with 2 prices: R49.00, R199.00 |
| 11 | WARN | Sta-Soft Aromatherapy Passion Fabric Softener Refill 500ml | R199.00 | duplicate_diff_price | Duplicate product in takealot with 2 prices: R49.00, R199.00 |
| 12 | WARN | Toblerone Milk Chocolate - 100g | R170.00 | duplicate_diff_price | Duplicate product in takealot with 2 prices: R85.00, R170.00 |
| 13 | WARN | Toblerone Milk Chocolate 100g | R85.00 | duplicate_diff_price | Duplicate product in takealot with 2 prices: R85.00, R170.00 |
| 14 | WARN | Xtreem - All Purpose Cleaner 5L, Bulk Value Size | R907.00 | duplicate_diff_price | Duplicate product in takealot with 2 prices: R79.00, R907.00 |
| 15 | WARN | Xtreem - Disinfectant Cleaner 5L , Bulk Value Size | R907.00 | duplicate_diff_price | Duplicate product in takealot with 2 prices: R89.00, R907.00 |
| 16 | WARN | Xtreem - Window Cleaner 5L, Bulk Value Size | R907.00 | duplicate_diff_price | Duplicate product in takealot with 2 prices: R59.00, R907.00 |
| 17 | WARN | Xtreem All Purpose Cleaner 5L - Bulk Value Size | R79.00 | duplicate_diff_price | Duplicate product in takealot with 2 prices: R79.00, R907.00 |
| 18 | WARN | Xtreem Disinfectant Cleaner 5L - Bulk Value Size | R89.00 | duplicate_diff_price | Duplicate product in takealot with 2 prices: R89.00, R907.00 |
| 19 | WARN | Xtreem Window Cleaner 5L - Bulk Value Size | R59.00 | duplicate_diff_price | Duplicate product in takealot with 2 prices: R59.00, R907.00 |
| 20 | WARN | Kings Guard Leather Cleaner (12x750ml) | R1079.00 | duplicate_diff_price | Duplicate product in takealot with 2 prices: R542.00, R1079.00 |
| 21 | WARN | Kings Guard Leather Cleaner 12x750ml | R542.00 | duplicate_diff_price | Duplicate product in takealot with 2 prices: R542.00, R1079.00 |
| 22 | WARN | 8 Piece Portable Steel Wire Cleaning Balls Reusable Kitchen Scrubber | R184.00 | duplicate_diff_price | Duplicate product in takealot with 2 prices: R184.00, R355.00 |
| 23 | WARN | 5-in-1 Electric Magic Cleaning Brush | R155.00 | missing_size, duplicate_diff_price | No size, weight, volume, or pack count in name; Duplicate product in takealot with 2 prices: R97.00, R155.00 |
| 24 | WARN | Hillmark - Scraper For Ceramic Cooktop | R115.00 | missing_size, duplicate_diff_price | No size, weight, volume, or pack count in name; Duplicate product in takealot with 2 prices: R115.00, R180.00 |
| 25 | WARN | Hillmark Scraper For Ceramic Cooktop | R180.00 | missing_size, duplicate_diff_price | No size, weight, volume, or pack count in name; Duplicate product in takealot with 2 prices: R115.00, R180.00 |
| 26 | WARN | House of Coffees - Hug In A Mug - Vanilla Cappuccino 8 x 24G | R85.00 | duplicate_diff_price | Duplicate product in takealot with 2 prices: R85.00, R145.00 |
| 27 | WARN | House of Coffees Hug in a Mug Vanilla Cappuccino (8 x 24g) | R145.00 | duplicate_diff_price | Duplicate product in takealot with 2 prices: R85.00, R145.00 |
| 28 | WARN | 5 in 1 Electric Magic Cleaning Brush | R97.00 | duplicate_diff_price | Duplicate product in takealot with 2 prices: R97.00, R155.00 |
| 29 | WARN | Silicone Shower Squeegee with Hook - Streak-Free Cleaner for Bathroom | R244.00 | missing_size, duplicate_diff_price | No size, weight, volume, or pack count in name; Duplicate product in takealot with 2 prices: R244.00, R341.00 |
| 30 | WARN | Silicone Shower Squeegee with Hook Streak-Free Cleaner for Bathroom | R341.00 | missing_size, duplicate_diff_price | No size, weight, volume, or pack count in name; Duplicate product in takealot with 2 prices: R244.00, R341.00 |
