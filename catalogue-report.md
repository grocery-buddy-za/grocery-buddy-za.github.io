# Catalogue Quality Report

- **Generated (JHB):** 2026-12-28
- **Master updated:** 2026-12-26 | **Index updated:** 2026-12-26
- **Deploy gate:** PASS (master/index in sync, no empty shops or zero/unreadable prices)
- **Policy:** Zero/unreadable prices, empty shops, and master/index count or date mismatches stop the deploy. Everything else is a warning. No prices are changed automatically.

## Summary by shop

| Shop | Items | Prev / Δ | Dates (span) | Zero / bad price (BLOCK) | Bad item dates | Multi-buy risk | Unlabelled member | >60% swings | Duplicates | Missing size | Status |
| --- | ---: | ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| checkers | 17215 | 12714 (+35.4%) | 2026-12-28 → 2027-01-03 (6d) | 0 | 0 | 1182 | 3242 | 216 | 2 | 2565 | WARN |
| pnp | 26119 | 23836 (+9.58%) | 2026-12-28 → 2027-01-03 (6d) | 0 | 0 | 361 | 1485 | 170 | 1 | 3141 | WARN |
| shoprite | 8033 | 6514 (+23.32%) | 2026-12-28 → 2027-01-03 (6d) | 0 | 0 | 513 | 1725 | 54 | 1 | 843 | WARN |
| spar | 7983 | 8684 (-8.07%) | 2026-12-28 → 2027-01-03 (6d) | 0 | 0 | 304 | 0 | 46 | 0 | 1 | WARN |
| woolworths | 8024 | 8024 (0%) | 2026-12-08 → 2027-01-03 (26d) | 0 | 0 | 1204 | 0 | 0 | 0 | 435 | WARN |
| makro | 4180 | 4180 (0%) | 2026-12-09 → 2026-12-28 (19d) | 0 | 0 | 0 | 0 | 0 | 0 | 100 | WARN |
| dischem | 17395 | 6567 (+164.89%) | 2026-12-21 → 2026-12-29 (8d) | 0 | 0 | 0 | 1052 | 70 | 0 | 5321 | WARN |
| clicks | 16948 | 7687 (+120.48%) | 2026-12-21 → 2026-12-28 (7d) | 0 | 0 | 0 | 0 | 25 | 1 | 4573 | WARN |

## checkers

- **Products:** 17215 (previous: 12714, +35.4%)
- **Valid dates:** 2026-12-28 → 2027-01-03 (6 days)

### Worst 30 flagged items (max 30)

| # | Level | Product | Price | Flags | Details |
| ---: | --- | --- | ---: | --- | --- |
| 1 | WARN | Checkers Housebrand Baked Beans in Tomato Sauce 410g | R144.99 | price_swing | Price swung +1016%: R12.99 → R144.99 (was 2026-12-15) |
| 2 | WARN | Oral-B iO Night Black Series 2 Rechargeable Toothbrush | R1799.99 | unlabelled_member_price, price_swing, missing_size | Has cardPrice (R720.00) without card label; Price swung +141%: R748.00 → R1799.99 (was 2026-12-15); No size, weight, volume, or pack count in name |
| 3 | WARN | Oral-B iO Simple White Series 2 Rechargeable Toothbrush | R1799.99 | unlabelled_member_price, price_swing, missing_size | Has cardPrice (R720.00) without card label; Price swung +141%: R748.00 → R1799.99 (was 2026-12-15); No size, weight, volume, or pack count in name |
| 4 | WARN | Oral-B iO Spider-Man Kids Electric Toothbrush | R1799.99 | unlabelled_member_price, price_swing, missing_size | Has cardPrice (R720.00) without card label; Price swung +141%: R748.00 → R1799.99 (was 2026-12-15); No size, weight, volume, or pack count in name |
| 5 | WARN | Oral-B iO Ice Blue Series 3 Rechargeable Toothbrush | R1999.99 | unlabelled_member_price, price_swing, missing_size | Has cardPrice (R800.00) without card label; Price swung +119%: R912.00 → R1999.99 (was 2026-12-15); No size, weight, volume, or pack count in name |
| 6 | WARN | Oral-B iO Stitch Kids Electric Toothbrush 0.9W | R1799.99 | unlabelled_member_price, price_swing | Has cardPrice (R720.00) without card label; Price swung +141%: R748.00 → R1799.99 (was 2026-12-15) |
| 7 | WARN | Super Brite Value Scouring Sponges Set 20-Pack | R79.99 | unlabelled_member_price, price_swing, missing_size | Has cardPrice (R39.99) without card label; Price swung +100%: R39.99 → R79.99 (was 2026-12-15); No size, weight, volume, or pack count in name |
| 8 | WARN | Oral-B Vitality Black 150 Cross Action Electric Toothbrush 3 Piece | R849.99 | unlabelled_member_price, price_swing | Has cardPrice (R382.50) without card label; Price swung +122%: R382.50 → R849.99 (was 2026-12-15) |
| 9 | WARN | Soleo Classic with Salt Pretzels 35g | R14.99 | unlabelled_member_price, price_swing | Has cardPrice (R6.99) without card label; Price swung +114%: R6.99 → R14.99 (was 2026-12-15) |
| 10 | WARN | Apple Danish Cocktail Pastry | R5.99 | multibuy_as_single, unlabelled_member_price, missing_size | Unstructured multi-buy mention (5 for R20.00) without multiBuy metadata; Has cardPrice (R4.00) without card label; No size, weight, volume, or pack count in name |
| 11 | WARN | Bebeto Mix Fruit Sour Sticks 30g | R9.99 | multibuy_as_single, unlabelled_member_price, price_swing | Unstructured multi-buy mention (4 for R30.00) without multiBuy metadata; Has cardPrice (R7.50) without card label; Price swung -78%: R45.00 → R9.99 (was 2026-12-15) |
| 12 | WARN | Bebeto Sour Sticks Apple Flavoured Soft Candy 30g | R9.99 | multibuy_as_single, unlabelled_member_price, price_swing | Unstructured multi-buy mention (4 for R30.00) without multiBuy metadata; Has cardPrice (R7.50) without card label; Price swung -78%: R45.00 → R9.99 (was 2026-12-15) |
| 13 | WARN | Bebeto Sour Sticks Cola Flavoured Soft Candy 35g | R9.99 | multibuy_as_single, unlabelled_member_price, price_swing | Unstructured multi-buy mention (4 for R30.00) without multiBuy metadata; Has cardPrice (R7.50) without card label; Price swung -78%: R45.00 → R9.99 (was 2026-12-15) |
| 14 | WARN | Bebeto Sour Sticks Watermelon Flavour Soft Candy 35g | R9.99 | multibuy_as_single, unlabelled_member_price, price_swing | Unstructured multi-buy mention (4 for R30.00) without multiBuy metadata; Has cardPrice (R7.50) without card label; Price swung -78%: R45.00 → R9.99 (was 2026-12-15) |
| 15 | WARN | Bebeto Strawberry Flavour Sour Sticks 35g | R9.99 | multibuy_as_single, unlabelled_member_price, price_swing | Unstructured multi-buy mention (4 for R30.00) without multiBuy metadata; Has cardPrice (R7.50) without card label; Price swung -78%: R45.00 → R9.99 (was 2026-12-15) |
| 16 | WARN | BIC 1 Men's Disposable Razors Pouch 7 + 3 Free | R44.99 | multibuy_as_single, unlabelled_member_price, missing_size | Unstructured multi-buy mention (2 for R60.00) without multiBuy metadata; Has cardPrice (R30.00) without card label; No size, weight, volume, or pack count in name |
| 17 | WARN | BIC 3 Sensitive Men's Disposable Razors Pouch 4 + 2 Free | R79.99 | multibuy_as_single, unlabelled_member_price, missing_size | Unstructured multi-buy mention (2 for R120.00) without multiBuy metadata; Has cardPrice (R60.00) without card label; No size, weight, volume, or pack count in name |
| 18 | WARN | Carmién Cranberry Hibiscus Flavoured Cold Brew Rooibos Pyramid Teabags 20-Pack | R54.99 | multibuy_as_single, unlabelled_member_price, missing_size | Unstructured multi-buy mention (2 for R80.00) without multiBuy metadata; Has cardPrice (R40.00) without card label; No size, weight, volume, or pack count in name |
| 19 | WARN | Carmién Ginger with Chai Flavour Ashwagandha Rooibos Tea Blend with Ginseng 20-Pack | R104.99 | multibuy_as_single, unlabelled_member_price, missing_size | Unstructured multi-buy mention (2 for R140.00) without multiBuy metadata; Has cardPrice (R70.00) without card label; No size, weight, volume, or pack count in name |
| 20 | WARN | Carmién Ginkgo Biloba & Ginseng Brain Rooibos Tea Blend with Lion’s Mane 20-Pack | R104.99 | multibuy_as_single, unlabelled_member_price, missing_size | Unstructured multi-buy mention (2 for R140.00) without multiBuy metadata; Has cardPrice (R70.00) without card label; No size, weight, volume, or pack count in name |
| 21 | WARN | Checkers Housebrand Black Refuse Bags 20-Pack | R44.99 | multibuy_as_single, unlabelled_member_price, missing_size | Unstructured multi-buy mention (2 for R60.00) without multiBuy metadata; Has cardPrice (R30.00) without card label; No size, weight, volume, or pack count in name |
| 22 | WARN | Chocolate Danish Cocktail Pastry | R5.99 | multibuy_as_single, unlabelled_member_price, missing_size | Unstructured multi-buy mention (5 for R20.00) without multiBuy metadata; Has cardPrice (R4.00) without card label; No size, weight, volume, or pack count in name |
| 23 | WARN | Custard Danish Cocktail Pastry | R5.99 | multibuy_as_single, unlabelled_member_price, missing_size | Unstructured multi-buy mention (5 for R20.00) without multiBuy metadata; Has cardPrice (R4.00) without card label; No size, weight, volume, or pack count in name |
| 24 | WARN | Dinu Everyday Collection 2-Ply Household Towel Rolls 2-Pack | R29.99 | multibuy_as_single, unlabelled_member_price, missing_size | Unstructured multi-buy mention (2 for R50.00) without multiBuy metadata; Has cardPrice (R25.00) without card label; No size, weight, volume, or pack count in name |
| 25 | WARN | Dinu Premium Collection 3-Ply Household Towel Roll 2-Pack | R29.99 | multibuy_as_single, unlabelled_member_price, missing_size | Unstructured multi-buy mention (2 for R50.00) without multiBuy metadata; Has cardPrice (R25.00) without card label; No size, weight, volume, or pack count in name |
| 26 | WARN | Eskort Frozen Gold Medal Pork Sausages 375g | R79.99 | multibuy_as_single, unlabelled_member_price, price_swing | Unstructured multi-buy mention (2 for R120.00) without multiBuy metadata; Has cardPrice (R60.00) without card label; Price swung +60%: R49.99 → R79.99 (was 2026-12-15) |
| 27 | WARN | Harvestime Frozen Gourmet Country Crop 250g | R21.99 | multibuy_as_single, unlabelled_member_price, price_swing | Unstructured multi-buy mention (3 for R59.00) without multiBuy metadata; Has cardPrice (R19.67) without card label; Price swung -60%: R55.00 → R21.99 (was 2026-12-15) |
| 28 | WARN | Harvestime Frozen Gourmet Garden Peas 250g | R21.99 | multibuy_as_single, unlabelled_member_price, price_swing | Unstructured multi-buy mention (3 for R59.00) without multiBuy metadata; Has cardPrice (R19.67) without card label; Price swung -60%: R55.00 → R21.99 (was 2026-12-15) |
| 29 | WARN | Harvestime Frozen Gourmet Sweet Corn 250g | R21.99 | multibuy_as_single, unlabelled_member_price, price_swing | Unstructured multi-buy mention (3 for R59.00) without multiBuy metadata; Has cardPrice (R19.67) without card label; Price swung -60%: R55.00 → R21.99 (was 2026-12-15) |
| 30 | WARN | Harvestime Gourmet Frozen French Stir Fry 250g | R21.99 | multibuy_as_single, unlabelled_member_price, price_swing | Unstructured multi-buy mention (3 for R59.00) without multiBuy metadata; Has cardPrice (R19.67) without card label; Price swung -60%: R55.00 → R21.99 (was 2026-12-15) |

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

- **Products:** 8033 (previous: 6514, +23.32%)
- **Valid dates:** 2026-12-28 → 2027-01-03 (6 days)

### Worst 30 flagged items (max 30)

| # | Level | Product | Price | Flags | Details |
| ---: | --- | --- | ---: | --- | --- |
| 1 | WARN | DOOM Super Deadly Mosquito Coils 10-Pack | R21.99 | multibuy_as_single, unlabelled_member_price, missing_size | Unstructured multi-buy mention (2 for R35.00) without multiBuy metadata; Has cardPrice (R17.50) without card label; No size, weight, volume, or pack count in name |
| 2 | WARN | Medirite Dynadol Pain Relief 20-Tablets | R24.99 | multibuy_as_single, unlabelled_member_price, missing_size | Unstructured multi-buy mention (2 for R35.00) without multiBuy metadata; Has cardPrice (R17.50) without card label; No size, weight, volume, or pack count in name |
| 3 | WARN | Jolly Tots Cooling Teether 6 Months + (Colour May Vary) | R34.99 | price_swing, missing_size, duplicate_diff_price | Price swung +75%: R19.99 → R34.99 (was 2026-12-07); No size, weight, volume, or pack count in name; Duplicate product in shoprite with 2 prices: R19.99, R34.99 |
| 4 | WARN | A4 Multi S25 Kids Trolley Backpack Assorted | R139.99 | unlabelled_member_price, missing_size | Has cardPrice (R129.99) without card label; No size, weight, volume, or pack count in name |
| 5 | WARN | Academy Brushware Black Wooden Shoe Brush | R14.99 | unlabelled_member_price, missing_size | Has cardPrice (R12.99) without card label; No size, weight, volume, or pack count in name |
| 6 | WARN | ADDIS Black Bristle Shoe Brush | R49.99 | unlabelled_member_price, missing_size | Has cardPrice (R44.99) without card label; No size, weight, volume, or pack count in name |
| 7 | WARN | ADDIS Black Bristle Wooden Shoe Brush | R19.99 | unlabelled_member_price, missing_size | Has cardPrice (R14.99) without card label; No size, weight, volume, or pack count in name |
| 8 | WARN | ADDIS Iron Scrub Brush (Colour May Vary) | R69.99 | unlabelled_member_price, missing_size | Has cardPrice (R49.99) without card label; No size, weight, volume, or pack count in name |
| 9 | WARN | ADDIS Shoe Shine Kit | R39.99 | unlabelled_member_price, missing_size | Has cardPrice (R34.99) without card label; No size, weight, volume, or pack count in name |
| 10 | WARN | ADDIS White Bristle Wooden Shoe Brush | R19.99 | unlabelled_member_price, missing_size | Has cardPrice (R14.99) without card label; No size, weight, volume, or pack count in name |
| 11 | WARN | Aero Milk Chocolate Slab 135g | R52.99 | multibuy_as_single, unlabelled_member_price | Unstructured multi-buy mention (2 for R85.00) without multiBuy metadata; Has cardPrice (R42.50) without card label |
| 12 | WARN | Aero Peppermint Milk Chocolate Slab 135g | R52.99 | multibuy_as_single, unlabelled_member_price | Unstructured multi-buy mention (2 for R85.00) without multiBuy metadata; Has cardPrice (R42.50) without card label |
| 13 | WARN | ALL GOLD Tomato Sauce Bottle 700ml | R39.99 | multibuy_as_single, unlabelled_member_price | Unstructured multi-buy mention (3 for R99.00) without multiBuy metadata; Has cardPrice (R33.00) without card label |
| 14 | WARN | Alpha Discover Book 10-Pockets | R17.99 | unlabelled_member_price, missing_size | Has cardPrice (R12.99) without card label; No size, weight, volume, or pack count in name |
| 15 | WARN | Alpha Display Book 20 Pockets | R24.99 | unlabelled_member_price, missing_size | Has cardPrice (R15.99) without card label; No size, weight, volume, or pack count in name |
| 16 | WARN | Alpha Display Book 30 Pockets | R37.99 | unlabelled_member_price, missing_size | Has cardPrice (R24.99) without card label; No size, weight, volume, or pack count in name |
| 17 | WARN | Alpha Display Book 50-Pockets (Design May Vary) | R59.99 | unlabelled_member_price, missing_size | Has cardPrice (R42.99) without card label; No size, weight, volume, or pack count in name |
| 18 | WARN | Amazon Fizzy Dip Cherry Fizz Sherbet with Cola Lollipop 54g | R6.99 | multibuy_as_single, unlabelled_member_price | Unstructured multi-buy mention (4 for R25.00) without multiBuy metadata; Has cardPrice (R6.25) without card label |
| 19 | WARN | Amazon Fizzy Dip Raspberry Fizz Sherbet with Apple Lollipop 54g | R6.99 | multibuy_as_single, unlabelled_member_price | Unstructured multi-buy mention (4 for R25.00) without multiBuy metadata; Has cardPrice (R6.25) without card label |
| 20 | WARN | Amazon Monsta Assorted Pencil Sour Candy 12 Pack | R14.99 | multibuy_as_single, unlabelled_member_price | Unstructured multi-buy mention (2 for R25.00) without multiBuy metadata; Has cardPrice (R12.50) without card label |
| 21 | WARN | Amazon Monsta Sour Apple Pencil Candy 12 Pack | R14.99 | multibuy_as_single, unlabelled_member_price | Unstructured multi-buy mention (2 for R25.00) without multiBuy metadata; Has cardPrice (R12.50) without card label |
| 22 | WARN | Amazon Monsta Strawberry Pencil Candy 12 Pack | R14.99 | multibuy_as_single, unlabelled_member_price | Unstructured multi-buy mention (2 for R25.00) without multiBuy metadata; Has cardPrice (R12.50) without card label |
| 23 | WARN | Amila Apple Flavoured Powdered Ice Tea 25g | R7.99 | multibuy_as_single, unlabelled_member_price | Unstructured multi-buy mention (2 for R14.00) without multiBuy metadata; Has cardPrice (R7.00) without card label |
| 24 | WARN | Amila Fruit Cocktail Flavoured Powdered Drink 25g | R7.99 | multibuy_as_single, unlabelled_member_price | Unstructured multi-buy mention (2 for R12.00) without multiBuy metadata; Has cardPrice (R6.00) without card label |
| 25 | WARN | Amila Lemon Flavoured Powdered Ice Tea 25g | R7.99 | multibuy_as_single, unlabelled_member_price | Unstructured multi-buy mention (2 for R14.00) without multiBuy metadata; Has cardPrice (R7.00) without card label |
| 26 | WARN | Amila Mango & Apricot Flavoured Powdered Drink 25g | R7.99 | multibuy_as_single, unlabelled_member_price | Unstructured multi-buy mention (2 for R12.00) without multiBuy metadata; Has cardPrice (R6.00) without card label |
| 27 | WARN | Amila Mixed Berries Flavoured Powdered Drink 25g | R7.99 | multibuy_as_single, unlabelled_member_price | Unstructured multi-buy mention (2 for R12.00) without multiBuy metadata; Has cardPrice (R6.00) without card label |
| 28 | WARN | Amila Orange & Naartjie Flavoured Powdered Drink 25g | R7.99 | multibuy_as_single, unlabelled_member_price | Unstructured multi-buy mention (2 for R12.00) without multiBuy metadata; Has cardPrice (R6.00) without card label |
| 29 | WARN | Amila Orange Flavoured Powdered Drink 25g | R7.99 | multibuy_as_single, unlabelled_member_price | Unstructured multi-buy mention (2 for R12.00) without multiBuy metadata; Has cardPrice (R6.00) without card label |
| 30 | WARN | Amila Passion Fruit Flavoured Powdered Drink 25g | R7.99 | multibuy_as_single, unlabelled_member_price | Unstructured multi-buy mention (2 for R12.00) without multiBuy metadata; Has cardPrice (R6.00) without card label |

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

- **Products:** 8024 (previous: 8024, 0%)
- **Valid dates:** 2026-12-08 → 2027-01-03 (26 days)

### Worst 30 flagged items (max 30)

| # | Level | Product | Price | Flags | Details |
| ---: | --- | --- | ---: | --- | --- |
| 1 | WARN | Aquafresh Kids Advance Soft Toothbrush Ages 9 - 13 yrs | R107.98 | multibuy_as_single, missing_size | Bundle price R107.98 for 3 stored as item price (single R44.99); No size, weight, volume, or pack count in name |
| 2 | WARN | Aquafresh Kids Big Teeth Soft Toothbrush Ages 6 - 8 years | R107.98 | multibuy_as_single, missing_size | Bundle price R107.98 for 3 stored as item price (single R44.99); No size, weight, volume, or pack count in name |
| 3 | WARN | Aquafresh Kids Little Teeth Soft Toothbrush Ages 3 -5 years | R107.98 | multibuy_as_single, missing_size | Bundle price R107.98 for 3 stored as item price (single R44.99); No size, weight, volume, or pack count in name |
| 4 | WARN | Aquafresh Kids Milk Teeth Toothbrush Ages 0 - 2 years | R107.98 | multibuy_as_single, missing_size | Bundle price R107.98 for 3 stored as item price (single R44.99); No size, weight, volume, or pack count in name |
| 5 | WARN | Colgate 360 Optic White Power Toothbrush | R335.98 | multibuy_as_single, missing_size | Bundle price R335.98 for 3 stored as item price (single R139.99); No size, weight, volume, or pack count in name |
| 6 | WARN | Colgate 360 Optic White Toothbrush | R239.98 | multibuy_as_single, missing_size | Bundle price R239.98 for 3 stored as item price (single R99.99); No size, weight, volume, or pack count in name |
| 7 | WARN | Colgate Slim Soft Charcoal Toothbrush | R203.98 | multibuy_as_single, missing_size | Bundle price R203.98 for 3 stored as item price (single R84.99); No size, weight, volume, or pack count in name |
| 8 | WARN | LEMONVERB LOTION 250 | R167.98 | multibuy_as_single, missing_size | Bundle price R167.98 for 3 stored as item price (single R69.99); No size, weight, volume, or pack count in name |
| 9 | WARN | Oral -B 3D Whitening Therapy Pulsar Toothbrush | R455.98 | multibuy_as_single, missing_size | Bundle price R455.98 for 3 stored as item price (single R189.99); No size, weight, volume, or pack count in name |
| 10 | WARN | Oral-B Pro-Expert Bacteria Blast Medium Toothbrush | R287.98 | multibuy_as_single, missing_size | Bundle price R287.98 for 3 stored as item price (single R119.99); No size, weight, volume, or pack count in name |
| 11 | WARN | OralFresh Dual Action Medium Toothbrush | R107.98 | multibuy_as_single, missing_size | Bundle price R107.98 for 3 stored as item price (single R44.99); No size, weight, volume, or pack count in name |
| 12 | WARN | OralFresh Dual Action Soft Toothbrush | R107.98 | multibuy_as_single, missing_size | Bundle price R107.98 for 3 stored as item price (single R44.99); No size, weight, volume, or pack count in name |
| 13 | WARN | OralFreshPro Gum Care Medium Toothbrush | R119.98 | multibuy_as_single, missing_size | Bundle price R119.98 for 3 stored as item price (single R49.99); No size, weight, volume, or pack count in name |
| 14 | WARN | OralFreshPro Multi Action Anti-Bacterial Soft Toothbrush | R119.98 | multibuy_as_single, missing_size | Bundle price R119.98 for 3 stored as item price (single R49.99); No size, weight, volume, or pack count in name |
| 15 | WARN | Pineapple Flavoured Jelly Powder | R39.00 | multibuy_as_single, missing_size | Bundle price R39.00 for 3 stored as item price (single R16.99); No size, weight, volume, or pack count in name |
| 16 | WARN | Wooliesbabes Baby Toothbrus 0-2 Years | R83.98 | multibuy_as_single, missing_size | Bundle price R83.98 for 3 stored as item price (single R34.99); No size, weight, volume, or pack count in name |
| 17 | WARN | Red Festive Poinsettia Euphorbia pulcherrima in Pot | R319.98 | multibuy_as_single, missing_size | Bundle price R319.98 for 2 stored as item price (single R169.99); No size, weight, volume, or pack count in name |
| 18 | WARN | Speciality Poinsettia Euphorbia pulcherrima in Pot | R339.98 | multibuy_as_single, missing_size | Bundle price R339.98 for 2 stored as item price (single R179.99); No size, weight, volume, or pack count in name |
| 19 | WARN | White Poinsettia Eurphorbia pulcherrima in Pot | R319.98 | multibuy_as_single, missing_size | Bundle price R319.98 for 2 stored as item price (single R169.99); No size, weight, volume, or pack count in name |
| 20 | WARN | Chicken and Herb Flavoured Noodles 75 g | R45.00 | multibuy_as_single | Bundle price R45.00 for 5 stored as item price (single R10.99) |
| 21 | WARN | Mac and Cheese Flavoured Noodles 75 g | R45.00 | multibuy_as_single | Bundle price R45.00 for 5 stored as item price (single R10.99) |
| 22 | WARN | Roast Beef Flavoured Noodles 75 g | R45.00 | multibuy_as_single | Bundle price R45.00 for 5 stored as item price (single R10.99) |
| 23 | WARN | Spicy Curry Flavoured Noodles 75 g | R45.00 | multibuy_as_single | Bundle price R45.00 for 5 stored as item price (single R10.99) |
| 24 | WARN | Stir-Fry Flavoured Noodles 75 g | R45.00 | multibuy_as_single | Bundle price R45.00 for 5 stored as item price (single R10.99) |
| 25 | WARN | Anchovy Butter Avg 150 g | R207.00 | multibuy_as_single | Bundle price R207.00 for 4 stored as item price (single R69.00) |
| 26 | WARN | Anchovy Fillets in Sunflower Oil 100 g | R479.97 | multibuy_as_single | Bundle price R479.97 for 4 stored as item price (single R159.99) |
| 27 | WARN | Baked Beans in Tomato Sauce 400 g | R58.00 | multibuy_as_single | Bundle price R58.00 for 4 stored as item price (single R16.99) |
| 28 | WARN | Bang Bang Sauce 150 g | R149.97 | multibuy_as_single | Bundle price R149.97 for 4 stored as item price (single R49.99) |
| 29 | WARN | Chilli & Garlic Prawns 200 g | R599.97 | multibuy_as_single | Bundle price R599.97 for 4 stored as item price (single R199.99) |
| 30 | WARN | Christmas Reindeer Bao Buns 8 pk | R599.97 | multibuy_as_single | Bundle price R599.97 for 4 stored as item price (single R199.99) |

## makro

- **Products:** 4180 (previous: 4180, 0%)
- **Valid dates:** 2026-12-09 → 2026-12-28 (19 days)
- **Approved extended promo date(s):** 2027-02-07 (allowed past the 42d / 8-week span check)

### Worst 30 flagged items (max 30)

| # | Level | Product | Price | Flags | Details |
| ---: | --- | --- | ---: | --- | --- |
| 1 | WARN | AKANE Extra-large Electric Barbecue Grill Mechanical Health Grill | R1300.00 | missing_size | No size, weight, volume, or pack count in name |
| 2 | WARN | Al-khair Moringa Daily Wellness Support Gummies 60 Gummies | R239.00 | missing_size | No size, weight, volume, or pack count in name |
| 3 | WARN | Al-Khair Turmeric with Ginger Dietary Supplement 60 Gummies | R184.99 | missing_size | No size, weight, volume, or pack count in name |
| 4 | WARN | Alva Mojave 4-Burner Glass Hood Drop-In BBQ \| Illuminated Knobs \| Includes Bullnose regulator and hose Gas Braai | R6999.00 | missing_size | No size, weight, volume, or pack count in name |
| 5 | WARN | Alva Piece Delux Wood Bbq Tools Steel Grilling Tool Brown | R749.00 | missing_size | No size, weight, volume, or pack count in name |
| 6 | WARN | Amigo Braai Tools with Apron Set of 8 Black -BBQ25F Charcoal Braai | R219.00 | missing_size | No size, weight, volume, or pack count in name |
| 7 | WARN | Amigo, MPTALX14629372-0, BBQ Fork Set Red | R239.00 | missing_size | No size, weight, volume, or pack count in name |
| 8 | WARN | ASHCOMONLINE 56220330 Rotisserie & Grill Grill | R539.00 | missing_size | No size, weight, volume, or pack count in name |
| 9 | WARN | AVAX Compact Braai Mate Steel Braai Stand Charcoal Braai | R249.00 | missing_size | No size, weight, volume, or pack count in name |
| 10 | WARN | Bic Comfort Gel Twin Blades Lady Women | R47.95 | missing_size | No size, weight, volume, or pack count in name |
| 11 | WARN | Bic Comfort Gel Twin Blades Lady Women Pack of 20 | R721.95 | missing_size | No size, weight, volume, or pack count in name |
| 12 | WARN | Bic Disposable Razor Normal Men | R28.95 | missing_size | No size, weight, volume, or pack count in name |
| 13 | WARN | Bic Disposable Razor Normal Men Pack of 20 | R393.95 | missing_size | No size, weight, volume, or pack count in name |
| 14 | WARN | Bic Disposable razors Men | R62.95 | missing_size | No size, weight, volume, or pack count in name |
| 15 | WARN | Bic Disposable Shaver Pure 3 Lady Women | R71.95 | missing_size | No size, weight, volume, or pack count in name |
| 16 | WARN | Bic Disposable Shaver Pure 3 Lady Women Pack of 20 | R950.00 | missing_size | No size, weight, volume, or pack count in name |
| 17 | WARN | Bic Easy Triple Blade Razor 8 Cartridge Men | R111.95 | missing_size | No size, weight, volume, or pack count in name |
| 18 | WARN | BIC Flex 4 Hybrid Men | R132.95 | missing_size | No size, weight, volume, or pack count in name |
| 19 | WARN | Bic Flex 4 Pouch 4 Blade Men | R94.95 | missing_size | No size, weight, volume, or pack count in name |
| 20 | WARN | Bic Flex 5 Hybrid Men | R194.95 | missing_size | No size, weight, volume, or pack count in name |
| 21 | WARN | Bic Flex 5 Hybrid Men Pack of 10 | R1475.95 | missing_size | No size, weight, volume, or pack count in name |
| 22 | WARN | Bic Miss Soleil, Sensitive Women | R78.95 | missing_size | No size, weight, volume, or pack count in name |
| 23 | WARN | Bic Soleil Bella Blades 4 Blades Women | R94.95 | missing_size | No size, weight, volume, or pack count in name |
| 24 | WARN | Bic Soleil Teenage Disposable Razor Women | R75.95 | missing_size | No size, weight, volume, or pack count in name |
| 25 | WARN | Bic Soleil Teenage Disposable Razor Women Pack of 10 | R1199.00 | missing_size | No size, weight, volume, or pack count in name |
| 26 | WARN | Big5 Cookware Kettle Braai Charcoal Braai | R744.00 | missing_size | No size, weight, volume, or pack count in name |
| 27 | WARN | Bomaster Wall mounted Braai Charcoal Braai | R2500.00 | missing_size | No size, weight, volume, or pack count in name |
| 28 | WARN | Braai Stand Portable Folding BBQ Stand Charcoal Braai | R251.00 | missing_size | No size, weight, volume, or pack count in name |
| 29 | WARN | Camp Master Folding Charcoal Braai | R999.00 | missing_size | No size, weight, volume, or pack count in name |
| 30 | WARN | Camp Master Grid Polyester Braai Cover Black | R169.00 | missing_size | No size, weight, volume, or pack count in name |

## dischem

- **Products:** 17395 (previous: 6567, +164.89%)
- **Valid dates:** 2026-12-21 → 2026-12-29 (8 days)

### Worst 30 flagged items (max 30)

| # | Level | Product | Price | Flags | Details |
| ---: | --- | --- | ---: | --- | --- |
| 1 | WARN | Essie Nail Polish | R142.00 | price_swing, missing_size | Price swung +233%: R42.60 → R142.00 (was 2026-12-16); No size, weight, volume, or pack count in name |
| 2 | WARN | Oral-b D300 Kids Frozen Power Brush | R999.99 | unlabelled_member_price, price_swing, missing_size | Mentions member/card offer ("for members") without card label; Price swung +178%: R360.00 → R999.99 (was 2026-12-06); No size, weight, volume, or pack count in name |
| 3 | WARN | Oral-b D300 Kids Spiderman Power Oral Brush | R999.99 | unlabelled_member_price, price_swing, missing_size | Mentions member/card offer ("for members") without card label; Price swung +178%: R360.00 → R999.99 (was 2026-12-06); No size, weight, volume, or pack count in name |
| 4 | WARN | Oral-b Io Series 3 Power Toothbrush | R2199.99 | price_swing, missing_size | Price swung +178%: R792.00 → R2199.99 (was 2026-12-06); No size, weight, volume, or pack count in name |
| 5 | WARN | Oral-b Io3 Pink Electric Power Brush | R2199.99 | price_swing, missing_size | Price swung +178%: R792.00 → R2199.99 (was 2026-12-06); No size, weight, volume, or pack count in name |
| 6 | WARN | Oral B I02 Black Power Brush | R1799.99 | price_swing, missing_size | Price swung +178%: R648.00 → R1799.99 (was 2026-12-06); No size, weight, volume, or pack count in name |
| 7 | WARN | Oral B I02 White Power Brush | R1799.99 | price_swing, missing_size | Price swung +178%: R648.00 → R1799.99 (was 2026-12-06); No size, weight, volume, or pack count in name |
| 8 | WARN | Oral-b Io 2 Power Toothbrush Spiderman | R1799.99 | price_swing, missing_size | Price swung +178%: R648.00 → R1799.99 (was 2026-12-06); No size, weight, volume, or pack count in name |
| 9 | WARN | Oral B B Head Eb 18 - 4 3d White | R709.99 | price_swing, missing_size | Price swung +178%: R255.60 → R709.99 (was 2026-12-06); No size, weight, volume, or pack count in name |
| 10 | WARN | Oral B Precision Clean 4 Brush Heads | R549.99 | price_swing, missing_size | Price swung +178%: R198.00 → R549.99 (was 2026-12-06); No size, weight, volume, or pack count in name |
| 11 | WARN | Oral B Brush Head Eb60 - 2 Sensitive Refill | R379.99 | price_swing, missing_size | Price swung +178%: R136.80 → R379.99 (was 2026-12-06); No size, weight, volume, or pack count in name |
| 12 | WARN | Oral B Pwr Tbrush D300 Black | R999.99 | unlabelled_member_price, price_swing, missing_size | Mentions member/card offer ("for members") without card label; Price swung +122%: R449.99 → R999.99 (was 2026-12-16); No size, weight, volume, or pack count in name |
| 13 | WARN | Oral B B Power Crossaction Black 4ct Refill | R699.99 | price_swing | Price swung +178%: R252.00 → R699.99 (was 2026-12-06) |
| 14 | WARN | Oral B Heads 3d White 2's | R421.99 | price_swing | Price swung +178%: R151.92 → R421.99 (was 2026-12-06) |
| 15 | WARN | Oral B Brush Head Crossaction Black Edition 2's Refill | R379.99 | price_swing | Price swung +178%: R136.80 → R379.99 (was 2026-12-06) |
| 16 | WARN | Oral B Head Eb50 2's Crossaction Refill | R379.99 | price_swing | Price swung +178%: R136.80 → R379.99 (was 2026-12-06) |
| 17 | WARN | Oral B Heads Floss Action 2's | R379.99 | price_swing | Price swung +178%: R136.80 → R379.99 (was 2026-12-06) |
| 18 | WARN | Oral B Power Toothbrush Refill Stages 2's | R379.99 | price_swing | Price swung +178%: R136.80 → R379.99 (was 2026-12-06) |
| 19 | WARN | Oral B Heads Precision Clean 2's | R299.99 | price_swing | Price swung +178%: R108.00 → R299.99 (was 2026-12-06) |
| 20 | WARN | Portable Wheat Bag Assorted | R99.99 | unlabelled_member_price, price_swing, missing_size | Mentions member/card offer ("for members") without card label; Price swung +108%: R48.00 → R99.99 (was 2026-12-16); No size, weight, volume, or pack count in name |
| 21 | WARN | Medic Pill Box 7days Clear Small | R36.99 | unlabelled_member_price, price_swing, missing_size | Mentions member/card offer ("for members") without card label; Price swung +100%: R18.49 → R36.99 (was 2026-12-16); No size, weight, volume, or pack count in name |
| 22 | WARN | Water Kefir Starter Kit | R339.99 | unlabelled_member_price, price_swing, missing_size | Mentions member/card offer ("for members") without card label; Price swung +100%: R169.99 → R339.99 (was 2026-12-16); No size, weight, volume, or pack count in name |
| 23 | WARN | Philips Black Sonicare Optimal White Toothbrush Heads | R389.99 | unlabelled_member_price, price_swing, missing_size | Mentions member/card offer ("for members") without card label; Price swung +100%: R194.99 → R389.99 (was 2026-12-16); No size, weight, volume, or pack count in name |
| 24 | WARN | Philips Sonicare Optimal Toothbrush Heads - White | R389.99 | unlabelled_member_price, price_swing, missing_size | Mentions member/card offer ("for members") without card label; Price swung +100%: R194.99 → R389.99 (was 2026-12-16); No size, weight, volume, or pack count in name |
| 25 | WARN | Lifestyle Food Milk 1l Fat Free | R25.99 | unlabelled_member_price, price_swing | Mentions member/card offer ("for members") without card label; Price swung +122%: R11.69 → R25.99 (was 2026-12-16) |
| 26 | WARN | Lifestyle Food Sweetener 300 Tablets | R99.99 | unlabelled_member_price, price_swing | Mentions member/card offer ("for members") without card label; Price swung +122%: R44.99 → R99.99 (was 2026-12-06) |
| 27 | WARN | Lifestyle Food Sweetener 500's Tablets | R119.99 | unlabelled_member_price, price_swing | Mentions member/card offer ("for members") without card label; Price swung +122%: R53.99 → R119.99 (was 2026-12-06) |
| 28 | WARN | Oral B Power Toothbrush D100 Cross Action | R899.99 | price_swing, missing_size | Price swung +122%: R404.99 → R899.99 (was 2026-12-16); No size, weight, volume, or pack count in name |
| 29 | WARN | Sugarlean Chews 25g Caramel Cream | R15.99 | unlabelled_member_price, price_swing | Mentions member/card offer ("for members") without card label; Price swung +100%: R7.99 → R15.99 (was 2026-12-16) |
| 30 | WARN | Sugarlean Chews 25g Fresh Fruit | R15.99 | unlabelled_member_price, price_swing | Mentions member/card offer ("for members") without card label; Price swung +100%: R7.99 → R15.99 (was 2026-12-16) |

## clicks

- **Products:** 16948 (previous: 7687, +120.48%)
- **Valid dates:** 2026-12-21 → 2026-12-28 (7 days)

### Worst 30 flagged items (max 30)

| # | Level | Product | Price | Flags | Details |
| ---: | --- | --- | ---: | --- | --- |
| 1 | WARN | Smudge Matte Lipstick Oops | R64.99 | price_swing, missing_size | Price swung +100%: R32.49 → R64.99 (was 2026-12-15); No size, weight, volume, or pack count in name |
| 2 | WARN | Smudge Long Lasting Liquid Matte Lipstick Creamy | R79.99 | price_swing, missing_size | Price swung +100%: R39.99 → R79.99 (was 2026-12-15); No size, weight, volume, or pack count in name |
| 3 | WARN | Smudge Matte Finish Foundation Stick Medium Beige | R79.99 | price_swing, missing_size | Price swung +100%: R39.99 → R79.99 (was 2026-12-15); No size, weight, volume, or pack count in name |
| 4 | WARN | Smudge Felt Tip Liner Black | R62.99 | price_swing, missing_size | Price swung +100%: R31.50 → R62.99 (was 2026-12-15); No size, weight, volume, or pack count in name |
| 5 | WARN | Smudge Lip Stain Woke | R54.99 | price_swing, missing_size | Price swung +100%: R27.50 → R54.99 (was 2026-12-15); No size, weight, volume, or pack count in name |
| 6 | WARN | Smudge Brow Fix | R39.99 | price_swing, missing_size | Price swung +100%: R20.00 → R39.99 (was 2026-12-15); No size, weight, volume, or pack count in name |
| 7 | WARN | NYX Professional Makeup Pro Palette Highlight & Contour | R65.00 | price_swing, missing_size | Price swung -90%: R649.00 → R65.00 (was 2026-12-15); No size, weight, volume, or pack count in name |
| 8 | WARN | Gillette Disposable Razors Blue 3 Comfort | R120.00 | price_swing, missing_size | Price swung +76%: R67.99 → R120.00 (was 2026-12-15); No size, weight, volume, or pack count in name |
| 9 | WARN | Smudge Kohl Pencil Navy Blue 0.78g | R24.99 | price_swing | Price swung +100%: R12.49 → R24.99 (was 2026-12-15) |
| 10 | WARN | Smudge Natural Bronzing Powder 9g | R67.99 | price_swing | Price swung +100%: R33.99 → R67.99 (was 2026-12-15) |
| 11 | WARN | Avent Nipple Shield Small Pair | R39.00 | price_swing, missing_size | Price swung -67%: R117.00 → R39.00 (was 2026-12-15); No size, weight, volume, or pack count in name |
| 12 | WARN | Smudge Gel Eyeliner Dark Blue 0.78g | R34.99 | price_swing | Price swung +100%: R17.50 → R34.99 (was 2026-12-15) |
| 13 | WARN | Smudge Retractable Eye Liner Green 0.35g | R33.99 | price_swing | Price swung +100%: R17.00 → R33.99 (was 2026-12-15) |
| 14 | WARN | Smudge Brow Pencil Black 0.78g | R32.99 | price_swing | Price swung +100%: R16.50 → R32.99 (was 2026-12-15) |
| 15 | WARN | Smudge Gel Lip Liner Vamp Purple 0.78g | R32.99 | price_swing | Price swung +100%: R16.50 → R32.99 (was 2026-12-15) |
| 16 | WARN | L'Oreal Color Riche Lip Liner Couture Beige | R19.00 | price_swing, missing_size | Price swung -66%: R56.70 → R19.00 (was 2026-12-15); No size, weight, volume, or pack count in name |
| 17 | WARN | Bump Patrol Razor Bump Solution 30ml | R66.99 | price_swing | Price swung +97%: R33.99 → R66.99 (was 2026-12-15) |
| 18 | WARN | Exclamation Inspired Body & Hair Mist 220ml | R22.00 | price_swing | Price swung -74%: R85.00 → R22.00 (was 2026-12-15) |
| 19 | WARN | Ralph Lauren Polo Red Eau de Toilette 75ml | R1900.00 | price_swing | Price swung +70%: R1120.00 → R1900.00 (was 2026-12-15) |
| 20 | WARN | Oh So Heavenly Pearls Of Pleasure Lip Balm 4.6g | R29.99 | price_swing | Price swung +67%: R17.99 → R29.99 (was 2026-12-15) |
| 21 | WARN | Oh So Heavenly Crushed Candy Bubble Lip Balm 8g | R46.99 | price_swing | Price swung +67%: R28.19 → R46.99 (was 2026-12-15) |
| 22 | WARN | Oh So Heavenly Summer Berry Bubble Lip Balm 8g | R46.99 | price_swing | Price swung +67%: R28.19 → R46.99 (was 2026-12-15) |
| 23 | WARN | Oh So Heavenly Vanilla Glaze Bubble Lip Balm 8g | R46.99 | price_swing | Price swung +67%: R28.19 → R46.99 (was 2026-12-15) |
| 24 | WARN | Benzac AC 5 Gel 40g | R335.00 | price_swing | Price swung +67%: R201.00 → R335.00 (was 2026-12-06) |
| 25 | WARN | Benzac AC 5 Wash 100g | R335.00 | price_swing | Price swung +67%: R201.00 → R335.00 (was 2026-12-15) |
| 26 | WARN | Made 4 Baby Wide- Neck Bottle Mustard 250ml | R54.99 | duplicate_diff_price | Duplicate product in clicks with 2 prices: R54.99, R59.99 |
| 27 | WARN | Made 4 Baby Wide-Neck Bottle Mustard 250ml | R59.99 | duplicate_diff_price | Duplicate product in clicks with 2 prices: R54.99, R59.99 |
| 28 | WARN | 3CP Anti-Bacterial Mouthwash & Gargle Spearmint+10 Lozenges | R139.00 | missing_size | No size, weight, volume, or pack count in name |
| 29 | WARN | 7th Heaven Face Sheet Mask Unicorn | R34.99 | missing_size | No size, weight, volume, or pack count in name |
| 30 | WARN | 7th Heaven Ladies Charcoal Peel Off Mask | R34.99 | missing_size | No size, weight, volume, or pack count in name |
