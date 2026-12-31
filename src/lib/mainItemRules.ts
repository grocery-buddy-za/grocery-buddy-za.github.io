import {isNonAlcoholicBeverage} from '../data/categories';
import type {CategoryKey} from '../types/grocery';

export type ClassificationConfidence = 'high' | 'medium' | 'low';

export interface ClassificationResult {
  category: CategoryKey;
  confidence: ClassificationConfidence;
  reason: string;
  headTerm: string;
  sourceCategory?: string;
}

export interface ProduceCheckResult {
  isProduce: boolean;
  headTerm: string;
  reason: string;
}

/**
 * High-confidence product-type rules checked BEFORE retailer `sourceCategory`
 * so strong product nouns override wrong aisles, ingredients, or flavour words.
 */
const STRONG_PRODUCT_TYPE_RULES: Array<{
  re: RegExp;
  exclude?: RegExp;
  category: CategoryKey;
  headTerm: string;
  reason: string;
}> = [
  // Milk of Magnesia is a pharmacy antacid/laxative (never dairy or drinks)
  {
    re: /\bmilk\s+of\s+magnesia\b/i,
    category: 'health',
    headTerm: 'milk-of-magnesia',
    reason: 'strong-type:milk-of-magnesia (health)',
  },
  // Pet food, treats, litter, toys, and pet accessories (never toys or produce)
  {
    re: /\b(?:dog\s*food|cat\s*food|pet\s*food|hamster\s*food|rabbit\s*(?:food|pellets)|bird\s*(?:food|seed)|fish\s*food|petcare|petshop\b|dog'?s\s*life|healthy\s*pet|treats?\s+for\s+(?:dogs?|cats?|pets?)|pet\s*treats|dog\s*treats|cat\s*treats|cat\s*litter|(?:dog|cat|pet|puppy|kitten)\s*(?:toys?|balls?|ropes?|collars?|leashes?|leads?|harnesses?|beds?|bowls?|mats?|brushes?|combs?|shampoo|flea|tick|dewormer|dental|chews?|bones?|biscuits?|carriers?|crates?|grooming|spray|wipes)|toy\s*for\s*dogs?|toy\s*for\s*cats?|poop\s*(?:bags?|spade|scoop)|scratching\s*post|flea\s*(?:collar|spray|powder|shampoo)|tick\s*(?:collar|spray|dip))\b/i,
    exclude: /\b(?:playset|dollhouse|barbie|lego)\b/i,
    category: 'pet',
    headTerm: 'pet-product',
    reason: 'strong-type:pet-product (pet)',
  },
  // Baby nappies, formula, gear, feeding, and baby bath/care (before personal & appliances)
  {
    re: /\b(?:nappies|nappy|diapers?|infant\s*(?:starter\s*)?formula|follow[- ]?on\s*formula|growing[- ]?up\s*formula|baby\s*(?:(?:[a-z0-9-]+\s+){0,3}(?:wipes|wash|lotion|oil|powder|shampoo|soap|bath|formula|cereal|food|bottle|teat|bib|pants)|car\s*seat|monitor)|wide\s*neck\s*(?:bottle|teat)|breast\s*pump|sippy\s*cup|high\s*chair|stroller|pram\b|car\s*seat|walking\s*ring|carriwell\b|alula\b|maxi[- ]?cosi|pigeon\b|munchkin\b|chelino\b|noola\b|tiny\s*love|bright\s*starts|made\s*4\s*tots|mother'?s\s*choice)\b/i,
    exclude: /\b(?:toilet\s*(?:rolls?|paper|tissue)|baby\s*(?:potatoes?|marrows?|spinach|carrots?|corn|tomatoes?|onions?|cabbage|beets?|beetroot|gem|squash|back\s*ribs?|hake))\b/i,
    category: 'baby',
    headTerm: 'baby-product',
    reason: 'strong-type:baby-product (baby)',
  },
  // Strong personal care types (body yoghurt, hair spray/oil/care, toothpaste, mouthwash, etc.)
  {
    re: /\b(?:body\s*yogh?urt|hair\s*(?:milk|spray|oil|serum|mask|dye|colour|color|gel|wax|pomade|mousse|cream|tonic|relaxer|butter|treatment|mist|net|elastics?|wraps?|clips?|claws?|accessories|styling)|argan\s+oil\s+hair|shampoo|conditioner|body\s*(?:wash|lotion|butter|scrub|polish|oil|mist|spray|cream)|charcoal\s*scrub|(?:face|facial|exfoliating)\s*scrub|shower\s*gel|foam\s*bath|bubble\s*bath|deodorant|roll[- ]?on|anti[- ]?perspirant|toothpaste|toothbrush|mouthwash|nail\s*(?:polish|lacquer|varnish|enamel|remover|clipper|scissors?|file|buffer)|lipstick|lip\s*(?:balm|gloss|liner|oil|tint|butter)|eyeshadow|mascara|foundation|concealer|perfume|eau\s*de\s*(?:parfum|toilette|cologne)|sanitary\s*pads?|pantyliners?|tampons?|shavers?|razors?|wax\s*strips?|shower\s*cap|sheet\s*mask|clay\s*mask|cream\s*mask|clip\s*claw|claw\s*grip|scrunchies?)\b/i,
    exclude: /\b(?:baby|dog|cat|pet|puppy|kitten)\s+(?:shampoo|wash|lotion|oil|spray|cream|butter)\b/i,
    category: 'personal',
    headTerm: 'personal-care',
    reason: 'strong-type:personal-care (personal)',
  },
  // Strong appliances, cookware & drinkware (before liquor/hot/drinks so wine glasses & beer mugs never leak)
  {
    re: /\b(?:air\s*fryer|airfryer|dinner\s*(?:set|starter\s*set|plates?)|side\s*plates?|crockery|glassware|(?:wine|gin|beer|whisky|whiskey|champagne|cocktail|water|drinking|juice|shot)\s*glass(?:es)?|mugs?|microwave\s*oven|(?:electric|cordless)\s*kettle|steam\s*iron|milk\s*bottle\s*(?:warmer|sterili[sz]er)|kitchen\s*inspire|chopping\s*board|cutting\s*board|frying\s*pan|sauce\s*pan|saucepan|pressure\s*cooker)\b/i,
    exclude: /\b(?:air\s*fryer\b.*\b(?:seasoning|spice|rub|mix|marinade|sauce|spray|oil|liners?|paper|parchment|foil|sheets?|bags?|mats?)|microwave\s*(?:meal|rice|pasta|pudding|cake|soup|noodles?|popcorn|veggies?|vegetables?)|kettle\s*(?:cooked|baked|corn)|mug\s*(?:cake|mix|pudding|soup|noodles?|meal)|in[- ]a[- ]mug|mug\s+shots?|cup\s+of\s+soup)\b/i,
    category: 'appliances',
    headTerm: 'appliance-tableware',
    reason: 'strong-type:appliance-tableware (appliances)',
  },
  // Chocolate bars/slabs (e.g. coconut milk chocolate bars), chips, marshmallows & biscuits
  {
    re: /\b(?:chocolate\s*(?:bars?|slabs?|box(?:es)?|balls?|bites?)|potato\s*chips?|corn\s*chips?|tortilla\s*chips?|cheese\s*curls|marshmallows?|sour\s*worms?|magic\s*moments|wine\s*gums?|jelly\s*(?:sweets?|beans?|tots?)|biscuits?|cookies?|wafers?|crackers?)\b/i,
    exclude: /\b(?:christmas\s*crackers?|biscuit\s*(?:tin|jar|barrel|cutter)|cookie\s*(?:jar|sheet|cutter|tray)|dog\s*biscuits?|cat\s*biscuits?|pet\s*biscuits?|biscuits?\s+for\s+dogs?)\b/i,
    category: 'snacks',
    headTerm: 'snack-confectionery',
    reason: 'strong-type:snack-confectionery (snacks)',
  },
  // Butter basted chicken/poultry & strong raw meat cuts (overrides dairy "butter" & wrong sourceCategory)
  {
    re: /\b(?:butter\s*basted\s+(?:[a-z]+\s+){0,3}(?:chicken|turkey|duck|poultry|meat|beef|lamb|pork)|(?:chicken|turkey|duck)\s+with\s+butter\s+brine|boerewors|chicken\s*(?:portions?|breast|thigh|wing|drumstick)|beef\s*(?:steak|mince|roast)|lamb\s*(?:chops?|shanks?)|pork\s*(?:chops?|ribs?|belly))\b/i,
    exclude: /\b(?:stock|powdered|soup\s*(?:powder|mix|packet|pack\s+of)|seasoning|spice|marinade|sauce|paste|rub\b|flavour(?:ed)?\s+(?:chips?|crisps?|noodles?|snacks?|popcorn)|2\s*min(?:ute)?|noodles?|dog\s*food|cat\s*food|frozen)\b/i,
    category: 'meat',
    headTerm: 'meat-poultry',
    reason: 'strong-type:meat-poultry (meat)',
  },
  // Real fresh / full cream / low fat / skim / UHT milk (including Milk Bottle)
  {
    re: /\b(?:fresh|full\s*cream|low\s*fat|medium\s*fat|2%|skim|fat\s*free|long\s*life|uht)\s+(?:[a-z0-9%]+\s+){0,2}milk\b/i,
    exclude: /\b(?:chocolate|choc\b|bar|slab|lotion|body|cleansing|hydrating|bath|sun|spf|liqueur|stout|warmer|sterili[sz]er|frother|pitcher|jug|candy|magnesia|coconut|almond|oat|soy|soya|rice|macadamia|cashew)\b/i,
    category: 'dairy',
    headTerm: 'fresh-milk',
    reason: 'strong-type:fresh-milk (dairy)',
  },
];

/**
 * Leading non-produce brand rules matched BEFORE any food/colour/flavour word.
 * Returns the true aisle with high confidence when the brand+product matches.
 */
const BRAND_MAIN_ITEM_RULES: Array<{
  re: RegExp;
  category: CategoryKey;
  headTerm: string;
  reason: string;
}> = [
  // Vapes & e-cigarettes (never drinks, snacks, or produce even with fruit flavours)
  {
    re: /\b(?:elf\s*bar|elfbar|vuse\b|airspops\b|e-?liquid\b|ignite\b.*\b(?:vape|puffs?|pod)|disposable\s*pod|prefilled\s*pod|disposable\s*vape|ew\d{4}\b)/i,
    category: 'devices',
    headTerm: 'vape/pod',
    reason: 'main-item:vape-pod (devices)',
  },
  // Stationery & office folders/pens (never produce even with colour words like "Orange")
  {
    re: /\b(?:marlin\b.*\b(?:folder|file|binder|notebook|book|pad|pen|pencil|marker|ruler|eraser|bag|scissors|envelope|cover|wallet)|quotation\s*folder|ring\s*binder|lever\s*arch|display\s*book|flip\s*file|report\s*folder|presentation\s*folder|poly\s*envelope)\b/i,
    category: 'devices',
    headTerm: 'folder/stationery',
    reason: 'main-item:stationery-folder (devices)',
  },
  // Big Apple is a personal care & beauty accessories brand (bags, travel sets, mirrors, pillboxes, nail care)
  {
    re: /\bbig\s*apple\b/i,
    category: 'personal',
    headTerm: 'beauty-accessory',
    reason: 'brand:Big Apple (personal)',
  },
  // Natural Gourmay baking products (muffin cups -> bakery, everything else -> pantry)
  {
    re: /\bnatural\s*gourmay\b.*\bmuffin\s*cups?\b/i,
    category: 'bakery',
    headTerm: 'muffin-cup',
    reason: 'brand:Natural Gourmay muffin cup (bakery)',
  },
  {
    re: /\bnatural\s*gourmay\b/i,
    category: 'pantry',
    headTerm: 'baking-ingredient',
    reason: 'brand:Natural Gourmay baking ingredient (pantry)',
  },
  // Mmmore sour candy cables & sweets
  {
    re: /\bmmmore\b/i,
    category: 'snacks',
    headTerm: 'candy',
    reason: 'brand:Mmmore candy (snacks)',
  },
  // Sports energy bars (PVM, Racefood)
  {
    re: /\b(?:pvm\b|racefood\b)/i,
    category: 'health',
    headTerm: 'energy-bar',
    reason: 'brand:sports nutrition bar (health)',
  },
  // Rush healthy snack bars & nutriballs (not Rush juice)
  {
    re: /\brush\b.*\b(?:bar|bars|nutriballs?|flik|flax|o\s*nuts|grizzly|on[- ]the[- ]go)\b/i,
    category: 'snacks',
    headTerm: 'snack-bar',
    reason: 'brand:Rush snack bar/nutriballs (snacks)',
  },
  // Reusable / printed shopper bags (NOT fruit sold in a bag!)
  {
    re: /\b(?:shopper\s*bag|printed\s*shopper|reusable\s*shopper|easy\s*fold\s+reusable|tote\s*bag|carrier\s*bag|shopping\s*bag|carry\s*bag|cooler\s*bag|gift\s*bag|drawstring\s*bag|grocery\s*bag|fabric\s*bag|canvas\s*bag|woven\s*bag)\b/i,
    category: 'household',
    headTerm: 'shopper-bag',
    reason: 'main-item:shopper-bag (household)',
  },
  // Tech cables, chargers, adapters, earbuds, phones, tablets, laptops (never produce even with "Apple"/"Green Apple")
  {
    re: /\b(?:iphone|ipad|macbook|airpods|apple\s*watch|usb[- ]?c?\b|lightning\s*cable|charging\s*cable|data\s*cable|power\s*bank|powerbank|travel\s*adaptor|wall\s*charger|car\s*charger|earbuds|headphones|soundbar|bluetooth\s*speaker|smartphone|tablet\s+\d+gb|laptop|chromebook|smart\s*tv|qled|oled|uhd\s*tv|led\s*tv|router|modem|wi-?fi\s*extender)\b/i,
    category: 'devices',
    headTerm: 'electronics',
    reason: 'main-item:electronics (devices)',
  },
  // Pens, pencils, highlighters, markers (BIC Orange Ball Pen etc.)
  {
    re: /\b(?:ball\s*pen|ball\s*point|ballpoint|gel\s*pen|fountain\s*pen|fine\s*pens?|bic\s+(?:orange|crystal|cristal|fine|ball|medium|grip|pen|click|4[- ]?colou?r)|permanent\s*marker|whiteboard\s*marker|highlighter|clutch\s*pencil|colour(?:ing)?\s*pencils?|pencil\s*(?:case|bag|sharpener)|staedtler|pilot\s+pen|pentel)\b/i,
    category: 'devices',
    headTerm: 'stationery-pen',
    reason: 'main-item:stationery-pen (devices)',
  },
  // Shoe polish / leather care (Kiwi is a shoe polish brand!)
  {
    re: /\b(?:shoe\s*polish|leather\s*shoe\s*polish|wax\s*polish|multi[- ]?surface\s*polish|floor\s*polish|furniture\s*polish|kiwi\s+(?:quality\s+|instant\s+|paste\s+|liquid\s+|black|dark|light|mid|neutral|brown|tan|white|leather|shoe|shine|polish))\b/i,
    category: 'household',
    headTerm: 'polish',
    reason: 'main-item:polish (household)',
  },
  // Toilet / dishwashing / laundry / multipurpose cleaning
  {
    re: /\b(?:dishwash(?:ing|er)\s*(?:liquid|powder|tabs?|tablets?|gel|rinse|freshener|deodoriser|salt|caps?)|auto\s*dishwash|handy\s*andy|mr\.?\s*sheen|mr\.?\s*min|finish\s+(?:quantum|powerball|all[- ]in[- ]1|rinse|lemon|2in1)|washing\s*powder|liquid\s*detergent|laundry\s*detergent|fabric\s*(?:softener|conditioner)|bleach|toilet\s*(?:cleaner|refresh|strips?|blocks?|rolls?|paper|tissue|brush)|kitchen\s*towel|paper\s*towel|roller\s*towel|duster\s*cloth|dish\s*cloth|scour(?:er|ing)\s*(?:powder|pads?|sponge)|bin\s*bags?|refuse\s*bags?|freezer\s*bags?|sandwich\s*bags?|zip[- ]?lock\s*bags?|cling\s*wrap|baking\s*paper|air\s*freshener|room\s*spray|reed\s*diffuser|scented\s*candle)\b/i,
    category: 'household',
    headTerm: 'cleaning-household',
    reason: 'main-item:household-cleaning (household)',
  },
  // Baby nappies, wipes, formula, food & baby bath/care (checked BEFORE generic personal care)
  {
    re: /\b(?:nappies|nappy|diapers?|baby\s*(?:wipes|formula|food|cereal|wash|lotion|oil|powder|shampoo|soap|bath|bottle|teat|bib|pants|care\s+aqueous)|johnson'?s\s+baby|jolly\s+tots|purity\b|cerelac\b|pampers\b|huggies\b)\b/i,
    category: 'baby',
    headTerm: 'baby-item',
    reason: 'main-item:baby-care (baby)',
  },
  // Bath / body / toiletry / cosmetic bags & accessories
  {
    re: /\b(?:toiletry\s*bag|cosmetic\s*bag|makeup\s*bag|vanity\s*bag|beauty\s*bag|bath\s*glove|body\s*brush|nail\s*brush|nail\s*scissors?|nail\s*clipper|nail\s*(?:polish|lacquer|varnish|enamel)|nail\s*care|hand\s*mirror|standing\s*mirror|pill\s*box|pillbox|travel\s*set|travel\s*bottle|body\s*(?:yogh?urt|polish|scrub|wash|lotion|butter|oil|mist|spray|cream)|shower\s*gel|foam\s*bath|bubble\s*bath|bath\s*bomb|face\s*(?:cloth|wash|mask|serum|cream|scrub)|hand\s*(?:wash|cream|soap)|bar\s*soap|deodorant|roll[- ]?on|anti[- ]?perspirant|shampoo|conditioner|hair\s*(?:dye|colour|color|mask|oil|serum|spray|gel|wax|brush|comb|elastics?|wraps?|clips?|claws?|styling)|toothpaste|toothbrush|mouthwash|lipstick|lip\s*(?:balm|gloss|liner|oil|tint)|eyeshadow|mascara|foundation|concealer|perfume|eau\s*de\s*(?:parfum|toilette|cologne)|sanitary\s*pads?|pantyliners?|tampons?|shavers?|razors?|wax\s*strips?|shower\s*cap|sheet\s*mask)\b/i,
    category: 'personal',
    headTerm: 'personal-care',
    reason: 'main-item:personal-care (personal)',
  },
  // Pet food & pet toys (never produce even when name mentions "Fruit & Vegetables")
  {
    re: /\b(?:dog\s*food|cat\s*food|pet\s*food|hamster\s*food|rabbit\s*(?:food|pellets)|bird\s*(?:food|seed)|fish\s*food|petcare|petshop\b|dog'?s\s*life|pet\s*treats|dog\s*treats|cat\s*treats|cat\s*litter|(?:dog|cat|pet|puppy|kitten)\s*(?:toys?|balls?|ropes?|collars?|leashes?|leads?|harnesses?|beds?|bowls?)|toy\s*for\s*dogs?|toy\s*for\s*cats?)\b/i,
    category: 'pet',
    headTerm: 'pet-food',
    reason: 'main-item:pet-food (pet)',
  },
  // Fortified wines & alcoholic fruit beverages (Orange River Cellars, Esprit, Hooch etc.)
  {
    re: /\b(?:orange\s*river\s*cellars|muskadel|jerepigo|hanepoot|cape\s*ruby|fortified\s*wine|alcoholic\s*fruit\s*beverage|esprit\s+alcoholic|savanna\b|hunter'?s\s+(?:dry|gold|export)|brutal\s*fruit|flying\s*fish|smirnoff\s+storm|castle\s+(?:lager|lite|milk\s*stout)|carling\s+black\s*label|black\s*label\s+(?:beer|lager|can|bottle|quart|\d+\s*x)|carling\b(?!.*bacon)|heineken|windhoek|amstel|stella\s*artois|hooch\b)\b/i,
    category: 'liquor',
    headTerm: 'alcohol',
    reason: 'main-item:alcohol (liquor)',
  },
  // Cordials, squashes, juices, sodas, sports drinks, dairy fruit blends
  {
    re: /\b(?:cordial|mazoe\b|rose'?s\s+lime|cappy\b|krush\b|liqui[- ]?fruit|liquifruit|henties\b|twizza\b|dr\.?\s*pepper|tropika\b|oros\b|appletiser|grapetiser|ceres\s+(?:juice|100%)|soft\s*drink|cold\s*drink|fruit\s*drink|sports?\s*drink|energy\s*drink|carbonated\s*drink|instant\s*drink|fruit\s*soda|dairy\s*fruit\s*blend|fruit\s*blend|lemonade|iced?\s*tea|kombucha|drinking\s*meal|sparkling\s*water|still\s*water|mineral\s*water|flavoured\s*water|infused\s*drink|forever\s*aloe|lucozade\b|jive\b|fruit\s*lagoon\b|100%\s*pulpy)\b/i,
    category: 'drinks',
    headTerm: 'beverage',
    reason: 'main-item:beverage (drinks)',
  },
  // Tea & coffee
  {
    re: /\b(?:tea\s*bags?|teabags?|green\s*tea|greentea|rooibos\s*tea|black\s*tea|herbal\s*tea|infuso\b|coffee\b|jacobs\s+(?:kr[oö]nung|espresso|gold|coffee)|nescaf[eé]|rico?ffy|five\s*roses|joko\b|freshpak\b|laager\b|hot\s*chocolate|cocoa\s*powder)\b/i,
    category: 'hot',
    headTerm: 'hot-drink',
    reason: 'main-item:hot-drink (hot)',
  },
  // Frozen desserts, ice cream, frozen veg & seafood
  {
    re: /\b(?:haagen[- ]?dazs|de[- ]?lish\s+banana\s+strawberry|sea\s*harvest\b|tempura\s+baby\s*marrow|no\s*name\s+mixed\s*vegetables?|pnp\s+live\s+well\s+(?:country\s+crisp|sweetcorn)|^spar\s+(?:mixed\s+vegetables?|garden\s+peas|sweetcorn|mediterranean\s+roast\s+vegetable|tropical\s+stir\s+fry\s+vegetable|whole\s+baby\s+carrots))\b/i,
    category: 'frozen',
    headTerm: 'frozen-food',
    reason: 'main-item:frozen-food (frozen)',
  },
  // Confectionery, energy/protein snacks, dried fruit, nuts, seeds, biscuits, crisps
  {
    re: /\b(?:energy\s*bar|protein\s*bar|snack\s*bar|oat\s*bar|flax\s*bar|nut\s*bar|cereal\s*bar|fruit\s*bar|granola\s*bar|breakfast\s*bar|muesli\s*bar|nutriballs?|fruit\s*rolls?|fruit\s*strips?|mango\s*strips?|pear\s*strips?|dried\s*fruit|dried\s+(?:mango(?:es)?|apple|pear|peach(?:es)?|nectarines?|pineapple|apricots?|strawberr(?:y|ies)|blueberr(?:y|ies)|mandarin|lemon|orange|grapefruit|guava|fig|banana|papaya|pawpaw|berry|berries|cranberr(?:y|ies))|freeze[- ]?dried(?!.*coffee)|raisins?|sultanas?|currants?|prunes?|turkish\s*apricots?|goji\s*berries|pumpkin\s*seeds?(?!\s*oil)|sunflower\s*seeds?(?!\s*oil)|flax\s*seeds?(?!\s*oil)|chia\s*seeds?(?!\s*oil)|lollipops?|mouth\s*paint|sherbet|toffee(?!\s+(?:caramel|apple))|strawberry\s*fluffs?|strawberry\s*puffs?|mentos\b|dragees?|glow\s*cables?|sour\s*mix|sour\s*sticks?|sour\s*cherries|wine\s*gums?|jelly\s*(?:sweets?|beans?|tots?)|gummies(?!.*(?:vitamin|omega|immune|multi|kids|adult|collagen|zinc|iron))|mister\s*sweet|padkos\b|bakers\b|beacon\b|tasty\s+treats|haribo\b|bebeto\b|beechies\b|lolilu\b|rascals\b|smartbite\b|spookies\b|tang\s+sour|^gaby'?s\b|^l\/s\s+food\s+ginger\s+cubes|potato\s*chips?|corn\s*chips?|tortilla\s*chips?|cheese\s*curls|maize\s*(?:snack|puffs?)|crisps\b|chutney\s+flavour(?:ed)?\s+(?:chips?|crisps?|maize|snack)|biscuits?|cookies?|wafers?|crackers?|lemon\s*creams?|chocolate\s*(?:slab|bar|box|balls?))\b/i,
    category: 'snacks',
    headTerm: 'snack-confectionery',
    reason: 'main-item:snack-confectionery (snacks)',
  },
  // Health, supplements, pharmacy, lubricants, sports gels/powders
  {
    re: /\b(?:milk\s+of\s+magnesia|deep\s*freeze|liquid\s*lube|lubricant|lubricate|condoms?|durex\b|lovers(?:\+|\s+plus)|immune\s*(?:booster|support)|cold\s*&\s*flu|flugon\b|efferflu\b|smecta\b|ibumol\b|fybogel\b|hot\s*toddy|viralchoice|isotonic\s*(?:gel|drink|powder)|energy\s*gel|recovery\s*plus|alkaline\s*powder|collagen\b|stemcell|multivitamins?|vitamins?|probiotics?(?!.*(?:yoghurt|yogurt|milk|kefir))|omega[- ]?3(?!.*(?:eggs?|milk|yoghurt|yogurt|butter|margarine))|capsules?|tablets?|softgels?|lozenges|cough\s*syrup|suspension|antacid|laxative|electrolytes?|whey\s*protein|creatine|pre[- ]?workout|mass\s*gainer|lifegain|replace\s+(?:shake|diabetic)|nativa\s*complex|junglevites|chewy\s*c|lions?\s*mane|lion'?s\s*mane|mushroom\s*complex|foodgrown|odourless\s*garlic|glucose\s*c|nutritech\b|health\s+connection\b|lifeway\s+shot|^natural\s+products\b|eden\s+lifespring|^super\s+celery\b)\b/i,
    category: 'health',
    headTerm: 'health-product',
    reason: 'main-item:health-product (health)',
  },
  // Deli, cooked/prepared meals, grain & bean salads
  {
    re: /\b(?:stuffed\s*mushrooms?|cheesy\s+garlic|hasselback|triple\s+cooked|smashed\s+potatoes|jacket\s+potatoes|creamy\s+spinach|marinated\s+beetroot|roasted\s+cabbage|couscous\s+salad|tabbouleh\s+salad|ancient\s+grain\s+salad|mixed\s+grain\s+salad|bean\s+salad|roasted\s+butternut\s*&\s*beetroot\s+salad|true\s+roots\s+beetroot\s+salad|^deli\s+(?:mixed\s+fruit|peeled\s+cling))\b/i,
    category: 'deli',
    headTerm: 'deli-prepared',
    reason: 'main-item:deli-prepared (deli)',
  },
  // Bakery items (danish, teacakes, baguettes, muffins, loaves)
  {
    re: /\b(?:apple\s*danish|danish\b|teacake|tea\s*cake|baguettes?|croissants?|muffins?|scones?|rusks?|bread\s*loaf|white\s*bread|brown\s*bread|wholewheat\s*bread|sourdough|ciabatta|hot\s*dog\s*rolls?|burger\s*buns?|doughnuts?|donuts?|milk\s*tart|cheesecake)\b/i,
    category: 'bakery',
    headTerm: 'baked-good',
    reason: 'main-item:baked-good (bakery)',
  },
  // Spices, dried herbs, dried legumes, canned/jarred veg, sauces, marinades, gravies, jams, marmalade
  {
    re: /\b(?:robertsons\b|hinds\s+(?:spices?|herbs?|cayenne|crushed|pure|ground|white|black|pepper|parsley)|cape\s*herb\s*(?:&|and)?\s*spice|natural\s*herbs\s*and\s*spices|spices?\b|allspice\b|juniper\s+berries|split\s+(?:green\s+|yellow\s+)?peas|garlic\s*flakes|black\s+garlic|belazu\b|confit\b|bulgur\s+wheat|cayenne\s*pepper|black\s*pepper|white\s*pepper|pepper\s*grinder|garlic\s*shaker|celery\s*salt|dried\s+(?:parsley|lime|mushrooms?|tomatoes?|chillies|herbs?|forest\s*mushrooms?|shiitake)|sun[- ]?dried|beetroot\s*powder|parsley\s+(?:bottle|refill|leaves|flakes|shaker|jar|\d+\s*g)|coriander\s+(?:bottle|refill|ground|shaker|jar|\d+\s*g)|gravy\b|thickener\b|marmalade\b|fruit\s*jam\b|st\.?\s*dalfour|marinade\b|chutney\b(?!\s+flavour)|\bsalad\s*dressing|mayonnaise|peppadew\b|piquant[eé]\s*peppers?|in\s+(?:sweetened\s+)?brine|in\s+syrup|creamstyle|cream\s*style|diced\s*(?:peeled\s*)?tomatoes?|whole\s*peeled\s*tomatoes?|whole\s+unpeeled\s+cherry\s+tomatoes?|mediterranean\s+style\s+tomatoes?|mexican[- ]?style\s+tomatoes?|tomato\s*&\s*onion\s*mix|onion\s*&\s*tomato\s*mix|curried\s*mixed\s*veg(?:etables?)?|grated\s*beetroot|beetroot,?\s*grated|mushroom\s*pieces|creamed\s*mushrooms?|apple\s*cider\s+(?:vinegar|500ml|organic|turmeric|cayenne|ginger)|lemon\s*essence|mash(?:ed)?\s*potato(?:es)?|pickled\b|pickle(?!\s+onions?\b)|shipka\b|hq\s+foods\b|kuisine\b|lifestyle\s+food\s+herbs|onicrust\b|croutons?\b|staffords\b(?!.*chocolate)|vegland\b|wholesome\s+harvest\b|grants\s+chillies|italian\s+herbs\s+10\s*g)\b/i,
    category: 'pantry',
    headTerm: 'pantry-staple',
    reason: 'main-item:pantry-staple (pantry)',
  },
  // Meat, fish & vegetarian meat alternatives
  {
    re: /\b(?:braai\s*snoek|snoek\b|mackerel\b|vegetarian\s*sausages?|boerewors|chicken\s*(?:portions?|breast|thigh|wing|drumstick)|beef\s*(?:steak|mince|roast)|lamb\s*(?:chops?|shanks?)|pork\s*(?:chops?|ribs?|belly))\b/i,
    category: 'meat',
    headTerm: 'meat-seafood',
    reason: 'main-item:meat-seafood (meat)',
  },
];

/**
 * Valid fresh fruit, vegetable, fresh herb, and prepared fresh salad head nouns.
 * Only matched as the MAIN ITEM after stripping packaging and legitimate produce brands.
 */
const FRESH_PRODUCE_HEAD_RE =
  /^(?:apples?|starking|granny\s*smith|golden\s*delicious|delicious\s*apples?|cripps'?\s*(?:pink|red)|pink\s*lady|top\s*red|fuji|royal\s*gala|bananas?|oranges?|naartjies?|mandarins?|clementines?|satsumas?|tangerines?|grapes?|pears?|forelle|packham|peaches?|cling\s*peaches?|dessert\s*peaches?|plums?|nectarines?|apricots?|mangoes?|mango|pineapples?|watermelons?|melons?|spanspek|honeydew|cantaloupe|pawpaws?|papayas?|avocados?|avos?|hass|greenskin|strawberr(?:y|ies)|blueberr(?:y|ies)|raspberr(?:y|ies)|blackberr(?:y|ies)|berries|berry|kiwis?|kiwi\s*fruit|figs?|lemons?|limes?|grapefruit|litchis?|lychees?|pomegranates?|guavas?|passion\s*fruit|granadillas?|dragon\s*fruit|persimmons?|cherries|tomatoes?|cherry\s*tomatoes?|cocktail\s*tomatoes?|roma\s*tomatoes?|plum\s*tomatoes?|jam\s*tomatoes?|slicing\s*tomatoes?|potatoes?|potato|sweet\s*potato(?:es)?|onions?|onion|spring\s*onions?|red\s*onions?|white\s*onions?|pickling\s*onions?|pickle\s*onions?|carrots?|spinach|baby\s*spinach|swiss\s*chard|lettuce|aqualeaf|butter\s*lettuce|cos\s*lettuce|iceberg|rocket|wild\s*rocket|cabbage|red\s*cabbage|chinese\s*cabbage|broccoli|tenderstem\s*broccoli|broccolini|cauliflower|cucumbers?|english\s*cucumber|courgettes?|zucchinis?|baby\s*marrows?|marrows?|peppers?|rainbow\s*peppers?|bell\s*peppers?|sweet\s*peppers?|palermo\s*peppers?|robot\s*peppers?|green\s*peppers?|red\s*peppers?|yellow\s*peppers?|mushrooms?|button\s*mushrooms?|portobello|shiitake|oyster\s*mushrooms?|pumpkin|butternut|gem\s*squash|hubbard\s*squash|patty\s*pans?|sweetcorn|corn\s*cobs?|baby\s*corn|garlic|ginger|dhania|coriander|parsley|basil|mint|rosemary|thyme|sage|chives|dill|oregano|lemongrass|fennel|beetroot|celery|green\s*beans?|runner\s*beans?|sugar\s*snap|mangetout|snow\s*peas?|peas|brinjal|eggplant|aubergine|radish(?:es)?|turnips?|parsnips?|leeks?|artichokes?|asparagus|avocado|chillies?|chilli|jalape[ñn]o\s*chillies?|jalape[ñn]os?|habanero|birds\s*eye\s*chillies?|salad|seasonal\s*salad|garden\s*salad|greek\s*salad|green\s*crunch\s*salad|fruit\s*salad|mixed\s*vegetables?|mixed\s*veg|stir[- ]?fry\s*veg(?:etables?)?|roasting\s*veg(?:etables?)?|veg(?:etables?)?|produce|fresh\s*herbs?|herbs?|garlic\s*paste|garlic\s*&\s*ginger|garlic,?\s*ginger\s*&\s*dhania|garlic,?\s*ginger\s*&\s*chillies?|garlic\s*&\s*herb|crushed\s*garlic|crushed\s*garlic\s*&\s*herbs?)$/i;

/**
 * Known fresh produce store brands / quality labels stripped before head-noun extraction.
 */
const PRODUCE_BRAND_PREFIX_RE =
  /^(?:(?:my\s*spar|spar\s+freshline|spar\s+country\s+value|spar|market\s+fresh|freshmark|checkers\s+freshmark|checkers|pnp|pick\s*n\s*pay|woolworths|woolies|shoprite|tru[- ]?cape|dutoit|wildeklawer|tender\s*top|forage\s+and\s+feast|nature'?s\s+choice|country\s+value|denny|qualifresh|earthwise|good\s+earth|kids™?|food\s*lovers?|sweetest\s+little|o[- ]?so[- ]?orange™?|palermo™?|sweet\s+palermo™?|jewel|kara|bulk|everyday|fresh|choice\s+grade|class\s+1|ripen\s+at\s+home|ready\s+to\s+eat|ripe\s+(?:and|&)\s+ready|sun[- ]?ripened|locally\s+grown|local|imported|organic|hydroponic|free[- ]?range|seasonal|value\s*pack|economy|family\s*pack|mini|baby|large|medium|small|xl|xxl|extra\s+large|whole|cut|sliced|diced|peeled|chopped|crushed|washed|wrapped|loose|mixed|mix|assorted|pre[- ]?packed?|seedless|white\s+flesh|yellow\s+flesh|green\s+skin|greenskin|red\s+skin|pink|red|green|yellow|white|golden|sweet|crisp|juicy|tender|all\s+purpose|boil\s*&\s*roast|mash\s*&\s*bake|jacket|low\s+gi|tri[- ]?colour|rainbow|mini\s+plum|plum|cherry|cocktail|roma|english|hass|queen|trio\s+of|golden\s+delicious|granny\s+smith|cripps)\b[\s,:-]*)+/i;

/**
 * Trailing packaging, weights, counts, grades and descriptors stripped to isolate the main item.
 * Notice real fruit/veg packaging like "bag", "box", "karri bag", "sock", "pocket", "punnet", "net", "tray" is ALLOWED here.
 */
const PRODUCE_TRAILING_PACK_RE =
  /[\s,;-]*(?:\([^)]*\)|\b\d+(?:[.,]\d+)?\s*(?:[x×]\s*\d+(?:[.,]\d+)?)?\s*(?:kgs?|kilos?|g|gr|gms?|grams?|ml|l|s|pk|pack|packs|pcs?|pieces?|count|ct|ea|each|bunch(?:es)?)\b|\b\d+\s*[-–]\s*\d+\s*(?:kgs?|g)\b|\b(?:class\s*\d+|choice\s*grade|ripen\s*at\s*home|ready\s*to\s*eat|ripe\s*(?:and|&)\s*ready|pre[- ]?pack(?:ed)?|karri\s*bags?|bags?|boxes?|box|socks?|pockets?|punnets?|trays?|nets?|sleeves?|crates?|snackpots?|pots?|tubs?|buckets?|bowls?|packs?|pk|bunches?|bunch|heads?|head|loose|seedless|peeled|sliced|diced|chopped|cubes?|spears?|trio|mix|sharing|for\s+me|mini\s*cobs?|cobs?|cloves?|bulbs?|mild|hot|sweet|red|white|green|yellow|gold(?:en)?|pink|large|medium|small|baby|fresh|organic|raw|local|imported|valuepack|value\s*pack)\b)[\s,;-]*$/i;

/**
 * Strict non-produce product nouns/contexts. If ANY matches, the item CANNOT enter produce
 * unless overridden by an explicit shop sourceCategory.
 */
const STRICT_NON_PRODUCE_RE =
  /\b(?:folder|file|binder|notebook|notepad|marlin|quotation|stationery|pen\b|pens\b|ballpoint|ball\s*pen|ball\s*point|bic\b|pencil|marker|highlighter|eraser|ruler|tape|glue|stapler|scissors?|mirror|pill\s*box|pillbox|tweezer|clipper|cuticle|brush|comb|sponge|loofah|bath\s*glove|towel|cloth|(?<!onion\s)socks?\b|shopper\s*bag|printed\s*shopper|reusable\s*shopper|tote\s*bag|carrier\s*bag|shopping\s*bag|carry\s*bag|toiletry\s*bag|clutch\s*bag|cosmetic\s*bag|makeup\s*bag|vanity\s*bag|lunch\s*bag|travel\s*bag|gift\s*bag|cooler\s*bag|bin\s*bag|refuse\s*bag|freezer\s*bag|sandwich\s*bag|zip[- ]?lock\s*bag|pencil\s*bag|storage\s*bag|drawstring\s*bag|travel\s*set|dispenser|decanter|bottle\s*set|bottle\b|flask|jug|cup|mug|bowl|plate|pan|pot|knife|fork|spoon|peeler|masher|grater|chopper|slicer|corer|juicer|blender|air\s*fryer|silicone|denim|leather|glow\s*cables?|cables?|charger|adaptor|usb|iphone|ipad|macbook|airpods|phone|tablet|laptop|vape|elf\s*bar|elfbar|vuse|ignite|puffs?\b|prefilled\s*pod|disposable\s*pod|\bpod\b|\bpods\b|candle|diffuser|incense|potpourri|air\s*freshener|room\s*spray|spray|mist|perfume|cologne|deodorant|roll[- ]?on|soap|shampoo|conditioner|lotion|moisturis|serum|toner|cleanser|scrub|mask|lip\s*balm|lipstick|nail|eyeshadow|shadow|makeup|foundation|mascara|bath\s*bomb|polish|wax|cleaner|detergent|bleach|dishwash|rinse\s*aid|rinse\s*&\s*shine|toilet|scour|saniti[sz]er|disinfectant|duster|handy\s*andy|mr\.?\s*sheen|mr\.?\s*min|finish\b|plush\s*supreme|jik\b|ariel\b|maq\b|cobra\b|vim\b|glade|airwick|omo\b|skip\b|surf\b|sunlight|big\s*apple|natural\s*gourmay|mmmore|pvm\b|racefood|rush\s+(?:flik|apple|cacao|grizzly|o\s*nuts|on[- ]the[- ]go|nutriballs?)|colouring|coloring|food\s*colour|extract|essence|gel\b|flavour(?:ing|ed)?|flavored|scented|syrup|cordial|squash(?!\s*(?:$|\d|pack|pk|1s|2s|kg|g))|nectar|juice|smoothie|drink|beverage|soda|cola|lemonade|tonic|tea\b|teabags?|coffee|cocoa|infuso|kombucha|water|sparkling|blend|wine|beer|lager|cider|spirit|vodka|gin|rum|whisky|brandy|liqueur|muskadel|jerepigo|hanepoot|fortified|alcoholic|cellars|energy\s*bar|protein\s*bar|snack\s*bar|oat\s*bar|flax\s*bar|nut\s*bar|cereal\s*bar|fruit\s*bar|\bbar\b|\bbars\b|nutriballs?|bitesize|sweets\b|candy|candies|gummy|gummies|jelly|jellies|drops?|chews?|mentos|dragees?|lollipop|toffee|caramel|fudge|nougat|chocolate|choc\b|sherbet|fluffs?|puffs?|biscuit|cookie|wafer|cracker|crisps\b|chips\b|popcorn|pretzel|cake|teacake|danish|muffin|croissant|donut|doughnut|pie|tart|quiche|scone|rusk|bread|loaf|baguette|bun|roll(?!\s*pack)|fruit\s*rolls?|fruit\s*strips?|mango\s*strips?|pear\s*strips?|dried\b|dehydrated|freeze[- ]?dried|sun[- ]?dried|raisin|sultana|currant|prune|seeds?\b|peanuts?|cashew|almond|walnut|pistachio|macadamia|pecan|spices?|robertsons?|hinds\b|cape\s*herb|masala|curry|seasoning|rub\b|gravy|stock|soup(?!\s*veg)|thickener|sauce|marinade|glaze|dressing|mayo|chutney|jam\b|marmalade|preserve|spread|pickle(?!\s+onions?\b)|pickled|in\s+(?:sweetened\s+)?brine|in\s+syrup|in\s+oil|canned|tinned|creamstyle|cream\s*style|grated\s*beetroot|beetroot,?\s*grated|sliced\s*beetroot|whole\s*baby\s*beetroot|cooked\s*beetroot|chopped\s*tomatoes?|diced\s*(?:peeled\s*)?tomatoes?|whole\s*peeled\s*tomatoes?|peeled\s*whole\s*tomatoes?|whole\s+unpeeled\s+cherry\s+tomatoes?|mediterranean\s+style\s+tomatoes?|mexican[- ]?style\s+tomatoes?|seasoned\s*tomato|tomato\s*&\s*onion\s*mix|onion\s*&\s*tomato\s*mix|peppadew|piquant[eé]|chargrilled\s*peppers?|glac[eé]d?\s*(?:mixed\s*)?cherries|red\s*cherries|green\s*cherries|ground\s*ginger|minced\s*lemongrass|boiled\s*chick\s*peas?|fried\s*onions?|fried\s*jalapeno|soup\s*vegetable|squish\b|mashed?\s*potato|mash\s*potato|coleslaw\s*salad|potato\s*salad|pasta\s*salad|squeeze\b|salsa\b|powder|flakes|granules|grinder|shaker|refill|envelope|sachet|capsule|tablet|softgel|vitamin|supplement|collagen|stemcell|protein|shake|isotonic|recovery|electrolyte|glucose|immune|lube|lubricant|lubricate|suspension|remedy|medicine|hamster|dog\b|cat\b|petcare|pet\b|bird\b|sausage|bacon|ham\b|polony|vienna|chicken|beef|pork|lamb|mutton|fish|hake|snoek|mackerel|tuna|salmon|prawn|burger|patty|nugget|cheese|cheesy|feta|chevin|yoghurt|yogurt|milk|butter|cream\b|creamy|custard|ice\s*cream|sorbet|gelato|frozen|pasta|noodle|rice|flour|sugar|oil|vinegar|honey|oats|muesli|granola|cereal|porridge|pancake|waffle|pastry|wrap|tortilla|roti|pita|hummus|dip\b|pate|sushi|bobotie|stew|bbq|roast\s*butternut|creamed\s*spinach|creamed\s*mushrooms?|stuffed\s*mushrooms?|hasselback|triple\s+cooked|smashed\s+potatoes|jacket\s+potatoes|marinated\s+beetroot|roasted\s+cabbage|couscous|tabbouleh|ancient\s+grain|mixed\s+grain|bean\s+salad|roasted\s+butternut\s*&\s*beetroot|true\s+roots|farbar|plantlove|babes|wooliesbabes|from\s+\d+\s*months|lemon\s*balm|aloe\s*vera|forever\s*aloe|body\s*butter|shea\s*butter|glycolic|toning|perile|lunchbox|cosmetic|beach\s*towel|reusable|fold|shirt|dress|shoe|hat|cap|beanie|scarf|belt|wallet|purse|keyring|cushion|pillow|blanket|duvet|curtain|paint|dye|toy|doll|plush|game|book|card|salted\b|cinnamon\b|flavours?|colours?|bakers\b|beacon\b|trumps\b|brilliantbake|koo\b|dursots|miami\b|serena\b|pomi\b|tuscanini|fiamma|k[üu]hne|d'amico|harvestime|tasty\s+treats|gordon'?s|ice\s+tropez|pr[eé]sident|jan\s+braai|ina\s+paarman|minnies|thai[- ]?choice|mayfair|checkers\s+housebrand\s+mixed|earthwise\s+peeled|hooch\b|lucozade\b|jive\b|fruit\s*lagoon|pulpy|haagen[- ]?dazs|de[- ]?lish|sea\s*harvest|tempura|bebeto|beechies|haribo|lolilu|rascals|smartbite|spookies|tang\s+sour|sour\s*sticks?|sour\s*cherries|goji\s*berries|gaby'?s|nutritech|health\s+connection|lifeway\s+shot|natural\s+products|eden\s+lifespring|super\s+celery|allspice|juniper|split\s+(?:green\s+|yellow\s+)?peas|black\s+garlic|belazu|confit|bulgur|shipka|hq\s+foods|kuisine|lifestyle\s+food|onicrust|croutons?|staffords|vegland|wholesome\s+harvest|grants\s+chillies|no\s+name\s+mixed|live\s+well\s+(?:country\s+crisp|sweetcorn)|^deli\s+(?:mixed\s+fruit|peeled\s+cling)|^spar\s+(?:mixed\s+vegetables?|garden\s+peas|sweetcorn|mediterranean\s+roast|tropical\s+stir\s+fry|whole\s+baby\s+carrots)|italian\s+herbs\s+10\s*g|410\s*g\b|385\s*g\b|390\s*g\b|395\s*g\b|780\s*g\b|285\s*g\b|720\s*ml\b)\b/i;

const MULTI_WORD_PRODUCE_TOKENS = [
  'fruit salad',
  'seasonal salad',
  'garden salad',
  'mixed veg',
  'mixed vegetables',
  'sweet potato',
  'sweet potatoes',
  'spring onion',
  'spring onions',
  'green beans',
  'runner beans',
  'sugar snap',
  'snow peas',
  'gem squash',
  'hubbard squash',
  'patty pan',
  'patty pans',
  'sweet corn',
  'corn cobs',
  'baby corn',
  'red cabbage',
  'chinese cabbage',
  'baby spinach',
  'swiss chard',
  'rainbow peppers',
  'rainbow pepper',
  'bell peppers',
  'sweet peppers',
  'green pepper',
  'red pepper',
  'yellow pepper',
  'button mushrooms',
  'mixed mushrooms',
  'sliced mushrooms',
  'chopped mushrooms',
  'cocktail tomatoes',
  'cherry tomatoes',
  'plum tomatoes',
  'roma tomatoes',
  'jam tomatoes',
  'baby potatoes',
  'english cucumber',
  'large cucumber',
  'pickle onions',
  'pickling onions',
  'passion fruit',
  'dragon fruit',
  'kiwi fruit',
  'garlic paste',
  'crushed garlic',
  'garlic & ginger',
  'garlic & herb',
  'garlic & herbs',
  'roasting vegetables',
  'roasting veg',
  'stir fry veg',
  'soup veg',
  'jalapeno chillies',
  'jalapeño chillies',
];

/**
 * Extracts a cleaned main item string for produce checking by stripping
 * trailing pack sizes/packaging (keeping bag/box/karri bag/sock/pocket safe for real produce)
 * and leading known fresh-produce brand/quality modifiers.
 */
function extractProduceCore(rawName: string): string {
  let s = rawName
    .replace(/[™®©]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  // Repeatedly strip trailing weights, counts, grades and packaging (e.g. "3kg Bag", "Box (1s)", "Karri Bag")
  for (let i = 0; i < 6; i++) {
    const next = s.replace(PRODUCE_TRAILING_PACK_RE, '').trim();
    if (next === s) break;
    s = next;
  }

  // Strip leading fresh-produce brand & quality modifiers
  for (let i = 0; i < 4; i++) {
    const next = s.replace(PRODUCE_BRAND_PREFIX_RE, '').trim();
    if (next === s) break;
    s = next;
  }

  // Strip leftover punctuation at edges
  s = s.replace(/^[\s,.:;-]+|[\s,.:;-]+$/g, '').trim();
  return s;
}

/**
 * Strict main-item fresh produce validator:
 * Allows a product ONLY when its main item (NOT brand, colour, or flavour)
 * is a genuine fresh fruit, vegetable, fresh herb, or prepared fresh salad.
 */
export function isStrictFreshProduceMainItem(rawName: string): ProduceCheckResult {
  if (typeof rawName !== 'string' || !rawName.trim()) {
    return {isProduce: false, headTerm: '', reason: 'empty-name'};
  }
  const trimmed = rawName.trim();

  // Allow explicit fresh garlic tubs like "Qualifresh Garlic Paste (125g)" (user confirmed garlic belongs in produce)
  const isQualifreshGarlicTub = /^qualifresh\s+(?:garlic|crushed\s+garlic)\b/i.test(trimmed);

  // Reject any non-produce brand or product head noun immediately
  const nonProduceMatch = trimmed.match(STRICT_NON_PRODUCE_RE);
  if (nonProduceMatch) {
    // Special carve-out: "Qualifresh Garlic Paste (125g)" and "Crushed Garlic & Herbs 100g"
    if (isQualifreshGarlicTub && /\bgarlic\b/i.test(trimmed)) {
      return {isProduce: true, headTerm: 'garlic', reason: 'produce-main-item:garlic'};
    }
    // Special carve-out: fresh "Mixed Vegetables (250g)" / "Roasting Vegetables 500g" have no non-produce hits,
    // and "Natural" alone isn't blocked (only "Natural Gourmay").
    return {
      isProduce: false,
      headTerm: nonProduceMatch[0].toLowerCase(),
      reason: `rejected-non-produce:"${nonProduceMatch[0].toLowerCase()}"`,
    };
  }

  // Special case: "Big Apple" without any extra match (already caught above)
  // Special case: "Banana" / "Apple" / "Orange" standalone or with colour/pack modifiers
  const core = extractProduceCore(trimmed);
  if (!core) {
    return {isProduce: false, headTerm: '', reason: 'no-produce-head-noun'};
  }

  // Guard: "Orange" alone is only produce when it's plural/fresh ("Oranges", "MYSPAR Oranges (1kg)", "Navel Orange")
  if (/^orange$/i.test(core) && !/\b(?:navel|valencia|blood|fresh|loose|class\s*1|bag|kg)\b/i.test(trimmed)) {
    return {isProduce: false, headTerm: 'orange', reason: 'ambiguous-colour-word:"orange"'};
  }

  // Guard: If the core phrase matches a known multi-word fresh produce item directly
  const lowerCore = core.toLowerCase();
  if (FRESH_PRODUCE_HEAD_RE.test(lowerCore)) {
    return {
      isProduce: true,
      headTerm: lowerCore,
      reason: `produce-main-item:"${lowerCore}"`,
    };
  }

  // Check if the core ENDS with a multi-word fresh produce head noun (e.g. "Wildeklawer Sweet Peeled Onions", "Sweet Palermo Peppers")
  for (const phrase of MULTI_WORD_PRODUCE_TOKENS) {
    if (lowerCore.endsWith(phrase)) {
      return {
        isProduce: true,
        headTerm: phrase,
        reason: `produce-main-item:"${phrase}"`,
      };
    }
  }

  // Extract rightmost word (head noun in English retail naming, e.g. "White Flesh Nectarines" -> "nectarines")
  // Also strip trailing "and X" / "& X" combos of two valid produce items (e.g. "Cauliflower & Broccoli", "Butternut, Pumpkin & Sweet Potato")
  const parts = lowerCore
    .split(/\s*(?:,|&|\band\b|\/)\s*/i)
    .map((p) => p.trim())
    .filter(Boolean);

  if (parts.length >= 2) {
    const allPartsProduce = parts.every((part) => {
      if (FRESH_PRODUCE_HEAD_RE.test(part)) return true;
      const lastWord = part.split(/\s+/).pop() || '';
      return FRESH_PRODUCE_HEAD_RE.test(lastWord);
    });
    if (allPartsProduce) {
      return {
        isProduce: true,
        headTerm: lowerCore,
        reason: `produce-combo-main-item:"${lowerCore}"`,
      };
    }
  }

  // Check rightmost head word ONLY if the preceding tokens look like valid produce descriptors (not unknown nouns!)
  const words = lowerCore.split(/\s+/).filter(Boolean);
  const lastWord = words[words.length - 1] || '';
  if (FRESH_PRODUCE_HEAD_RE.test(lastWord)) {
    // Disallow single-word colour/flavour leaks when there's an extra non-produce brand/noun prefix
    // e.g. "Purple White Gold Brown Orange", "Freshline Tomato Snack" (snack already blocked)
    if (words.length <= 4) {
      const hasColorList = words.filter((w) => /^(?:purple|white|gold|brown|orange|blue|black|grey|gray|silver|beige|cream|teal|navy|maroon|violet|indigo|magenta|cyan)$/i.test(w)).length >= 2;
      if (hasColorList) {
        return {isProduce: false, headTerm: lastWord, reason: `colour-list:"${lowerCore}"`};
      }
      return {
        isProduce: true,
        headTerm: lastWord,
        reason: `produce-head-noun:"${lastWord}"`,
      };
    }
  }

  return {
    isProduce: false,
    headTerm: lastWord,
    reason: `no-produce-head-noun:"${lowerCore}"`,
  };
}

/**
 * Strong product-type pre-pass checked BEFORE retailer `sourceCategory`.
 * Also applies the single shared rule for alcohol-free beer, wine, cider, and ginger beer.
 */
export function matchStrongProductTypeRule(name: string): ClassificationResult | null {
  if (!name || typeof name !== 'string') return null;
  const trimmed = name.trim();
  if (!trimmed) return null;

  if (isNonAlcoholicBeverage(trimmed)) {
    return {
      category: 'drinks',
      confidence: 'high',
      reason: 'strong-type:non-alcoholic-beverage (drinks)',
      headTerm: 'non-alcoholic-beverage',
    };
  }

  for (const rule of STRONG_PRODUCT_TYPE_RULES) {
    if (rule.exclude && rule.exclude.test(trimmed)) continue;
    if (rule.re.test(trimmed)) {
      return {
        category: rule.category,
        confidence: 'high',
        reason: rule.reason,
        headTerm: rule.headTerm,
      };
    }
  }
  return null;
}

/**
 * High-precision brand + main-item pre-pass for non-produce categories.
 * Runs BEFORE fallback regexes so single fruit/colour/flavour words never hijack products.
 */
export function matchBrandOrMainItemRule(name: string): ClassificationResult | null {
  if (!name || typeof name !== 'string') return null;
  const trimmed = name.trim();
  const isNonAlc = isNonAlcoholicBeverage(trimmed);
  for (const rule of BRAND_MAIN_ITEM_RULES) {
    if (rule.category === 'liquor' && isNonAlc) continue;
    if (rule.re.test(trimmed)) {
      return {
        category: rule.category,
        confidence: 'high',
        reason: rule.reason,
        headTerm: rule.headTerm,
      };
    }
  }
  return null;
}

/**
 * Checks whether a product name carries conflicting signals across unrelated aisles
 * (used to flag low-confidence items for the audit CSV).
 */
export function hasAmbiguousSingleWordMatch(name: string, assigned: CategoryKey): boolean {
  if (assigned === 'other') return true;
  const words = name.trim().split(/\s+/).filter(Boolean);
  // Very short generic names without units/brands are low-confidence outside produce
  if (words.length === 1 && assigned !== 'produce') return true;
  // Colour-swatch strings like "Purple White Gold Brown. Orange Blue"
  const colourWords = words.filter((w) =>
    /^(?:red|blue|green|orange|yellow|purple|pink|black|white|gold|brown|silver|grey|gray|beige|navy|teal)\.?$/i.test(w)
  ).length;
  if (colourWords >= 3) return true;
  return false;
}
