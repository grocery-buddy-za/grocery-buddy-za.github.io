import type {CategoryKey, IndexedProduct} from '../types/grocery';
import {isStrictFreshProduceMainItem} from './mainItemRules';

export type ProductType =
  | 'pet_care'
  | 'stationery_tech'
  | 'household_nonfood'
  | 'kitchen_hardware'
  | 'beauty_personal'
  | 'baby_nappy'
  | 'baby_food'
  | 'alcohol'
  | 'supplement_health'
  | 'ready_meal_deli'
  | 'sauce_condiment'
  | 'breakfast_cereal'
  | 'snack_confectionery'
  | 'bakery_mix'
  | 'creamer'
  | 'beverage_hot'
  | 'beverage_cold'
  | 'plant_dairy_alt'
  | 'eggs'
  | 'cooking_oil'
  | 'jam_spread_sweet'
  | 'pantry_canned'
  | 'dairy_core'
  | 'bread_bakery'
  | 'pantry_grain_dry'
  | 'meat_raw'
  | 'deli_meat'
  | 'fresh_produce'
  | 'other';

export interface QueryTypeSpec {
  allowedTypes: ReadonlySet<ProductType>;
  requiredGroups?: RegExp[];
  rejectNameRe?: RegExp;
  label: string;
}

// ── Shared classification patterns (checked in strict "what it IS" order) ──

const PET_RE =
  /\b(?:dog|cat|puppy|kitten|pet|bird|hamster|rabbit|wild\s*bird)\s*(?:food|treats?|chews?|litter|biscuits?|pellets?|wet|dry|gravy|jelly|chunks?|pouches?|seed|shampoo|biltong|mince)\b|\b(?:whiskas|pedigree|friskies|bobtail|montego|royal\s*canin|hills\s+science|optiwoof|felis|petcare|pet\s+litter|cat\s+litter|posh\s*pets?|marltons)\b/i;

const STATIONERY_TECH_RE =
  /\b(?:eye\s*pencil|eyebrow\s*pencil|lip\s*liner|lip\s*pencil|colour(?:ing)?\s*pencils?|ball\s*pen|ballpoint|gel\s*pen|highlighter|permanent\s*marker|stationery|folder|ring\s*binder|notebook|display\s*book|flip\s*file|iphone|ipad|macbook|airpods|apple\s*watch|usb[- ]?c?\b|charging\s*cable|power\s*bank|earbuds|earphones?|true\s*wireless|noise\s*cancelling|volkano\b|headphones|smartphone|laptop|smart\s*tv|elf\s*bar|elfbar|vuse\b|disposable\s*vape|prefilled\s*pod)\b/i;

const HOUSEHOLD_NONFOOD_RE =
  /\b(?:car\s+shampoo|auto\s+shampoo|carpet\s+shampoo|upholstery\s+shampoo|rug\s+shampoo|pet\s+shampoo|horse\s+shampoo|dog\s+shampoo|cat\s+shampoo|toilet\s*(?:tissue\s*)?(?:wipes?|cleaner|refresh|strips?|blocks?|brush|holder|seat|mat|bin)|moist\s+toilet\s+tissue|(?:\d+\s*)?wipes?\s*(?:per\s*pack|pack| tub)?|wet\s*wipes?|baby\s*wipes?|facial\s*wipes?|cleaning\s*wipes?|disinfectant\s*wipes?|gift\s*wrap|wax\s*wrap|cling\s*wrap|plastic\s*wrap|bubble\s*wrap|food\s*wrap|wrap\s*&\s*store|sylko\b|foil\b|baking\s*paper|greaseproof|reusable\s+(?:shopping\s+|shopper\s+|tote\s+)?bag|shopping\s*bag|shopper\s*bag|tote\s*bag|gift\s*bag|gift\s*set|lunch\s*bag|cooler\s*bag|freezer\s*bag|sandwich\s*bag|zip[- ]?lock\s*bag|nappy\s*bags?|diaper\s*bags?|poop\s*bags?|bin\s*bags?|refuse\s*bags?|trash\s*bags?|garbage\s*bags?|bin\s*liners?|pedal\s*bin\s*liners?|toilet\s*(?:paper|rolls?|tissue)|bath\s*tissue|twinsaver|baby\s*soft|babysoft|nova\s+\d+\s*ply|kitchen\s*towel|paper\s*towel|roller\s*towel|washing\s*powder|laundry\s*powder|liquid\s*detergent|laundry\s*detergent|fabric\s*(?:softener|conditioner)|dishwash(?:ing|er)\s*(?:liquid|powder|tabs?|tablets?|gel|rinse|caps?|pods?)|dish\s+liquid|liquid\s+dish|auto\s*dish|bleach(?!\s*london)|jik\b|domestos\b|handy\s*andy|mr\.?\s*sheen|mr\.?\s*min|scour(?:er|ing)\s*(?:pad|sponge|powder)|steel\s*wool|shoe\s*polish|floor\s*polish|furniture\s*polish|air\s*freshener|room\s*spray|reed\s*diffuser|scented\s*candle|candle\b|laundry\s*basket|clothes\s*pegs?|wash\s*cloth|duster\s*cloth|stain\s*devils?|stain\s*remover|dr\.?\s*beckmann|vibrat(?:ing|or)|potty\b|pacifiers?|soothers?|teether|mattress|head\s*lice|paranix)\b/i;

const KITCHEN_HARDWARE_RE =
  /\b(?:muffin\s*(?:pan|tin|tray|cups?|cases?|liners?)|cake\s*(?:pan|tin)|baking\s*(?:pan|tin|tray)|frying\s*pan|sauce\s*pan|roasting\s*pan|egg\s*(?:yolk\s*)?(?:separator|slicer|poacher|timer|boiler|rings?|pan|whisk|cups?|holder|tray|rack|bite\s*maker|cooker)|yolk\s*separator|rice\s*(?:spoon|bowl)|serving\s*spoon|slotted\s*spoon|coffee\s*(?:mug|cup|pot|maker|machine|filter|plunger|press|grinder|table|tin|canister|tumbler)|tea\s*(?:pot|mug|cup|infuser|strainer|kettle|set|towel)|(?<!hug\s+in\s+a\s+)\bmugs?\b|coke\s+glass|drinking\s+glass|wine\s+glass|pint\s+glass|tumbler|flask|thermos|kettle|toaster|blender|french\s*press|plunger|cutlery|dinner\s*knife|knife\s*set|knives\b|spatula|peeler|slicer|grater|can\s*opener|chopping\s*board|cutting\s*board|cheese\s*board|bread\s*(?:bin|box|board|knife)|soap\s*(?:dish|holder|dispenser|saver|case)|toilet\s*brush|dish\s*rack|drying\s*rack|self[- ]?examination\s*glove|latex\s*glove|cleaning\s*glove|rubber\s*glove|water\s*bottle|baby\s*bottle|hot\s*water\s*bottle|pedal\s*bin|dust\s*bin|steel\s*bin|plastic\s*bin|nappy\s*bin)\b/i;

const BEAUTY_PERSONAL_RE =
  /\b(?:shampoo|conditioner|styling\s*mousse|setting\s*mousse|growth\s*oil|olive\s*miracle|african\s*pride|hair\s*(?:mousse|gel|spray|wax|mask|oil|serum|dye|colour|color|cream|treatment|growth|miracle|butter|lotion|brush|comb|&?\s*scalp)|a\/dandruff|dandruff|body\s*(?:scrub|wash|lotion|cream|butter|oil|mist|spray|polish|yog(?:h)?urt)|moisture\s*butter|intense\s*moisture|beauty\s*butter|beard\s*butter|foot\s*butter|hand\s*butter|glossy\s*butter|cleansing\s*butter|butter\s*balm|butter\s*crme?|butter\s*creme?|sealing\s*butter|butter\s*boss|summer\s*butter|butter\s+me\s+up|chebe\b|batana\b|anti[- ]?thinning|moisture\s*sealant|sole\s*therapy|sunny\s+isle|strong\s+roots|oh\s+so\s+heavenly|sorbet\b|rimmel\b|oh\s+my\s+gloss|palladio\b|rice\s*(?:paper|primer)|pressed\s+rice\s+powder|serum\b|dr\.?\s*sole|shea\s*butter|cocoa\s*butter\s+(?:cream|lotion|balm|oil)|face\s*(?:scrub|wash|mask|cream|serum|cleanser|toner|oil|cloth)|facial\s*(?:scrub|wash|mask|cleanser|cream|oil|mist)|bamboo\s*sheet|detox\s+charcoal|polishing\s*mask|clarifying\s+(?:polishing\s+)?mask|sheet\s*mask|clay\s*mask|(?:salt|sugar|lip|foot|hand|skin)\s*scrub|\bscrub\b|shower\s*(?:gel|cream|oil)|soap\s*bar|bar\s*soap|bath\s*soap|hygiene\s*(?:bath\s*)?soap|glycerine\s*soap|dettol\b|cleansing\s*(?:bar|face|body|gel|foam)|hand\s*(?:wash|soap|cream|lotion)|foot\s*(?:cream|scrub|soak)|bath\s*(?:salt|salts|bomb|foam|gel|oil|milk)|epsom\s*salts?|skin\s*(?:rescue|cream|care|oil|lotion)|moisturi[sz](?:ing|er)|lip\s*(?:balm|gloss|liner|oil|tint|scrub)|deodorant|roll[- ]?on|anti[- ]?perspirant|eau\s*de\s*(?:toilette|parfum|cologne)|perfume|cologne|fragrance|mascara|foundation|concealer|eyeshadow|contour|palette|bronzer|blush(?:er)?\b|highlighter|relove|catrice|makeup|nail\s*(?:polish|files?)|toothpaste|toothbrush|mouthwash|floss|denture|bio[- ]?oil|tissue\s*oil|sunscreen|spf\s*\d+|sanitary\s*pads?|tampons?|pantyliners?|razors?|shavers?|bleach\s*london|hair\s*colour\s*cream|tea\s*tree\s*oil|essential\s*oil|massage\s*oil|baby\s*oil|micellar\s*water|rose\s*water|rice\s*water)\b/i;

const BABY_NAPPY_RE =
  /\b(?:nappies|nappy|diapers?|pull[- ]?ups?|swim\s*pants|baby\s*pants|pampers\b|huggies\b|cuddlers\b)\b/i;

const BABY_FOOD_RE =
  /\b(?:purity\b|cerelac\b|nestum\b|infacare\b|novalac\b|squish\b|made\s*4\s*baby|baby\s*(?:food|cereal|formula|pouch|jar|juice|custard|porridge|rusks?)|\bformula\b|from\s+\d+\s*months|stage\s*[1-4]\b|first\s*foods|second\s*foods|third\s*foods|toddler\b)\b/i;

const ALCOHOL_RE =
  /\b(?:wine|beer|lager|cider|spritzer|ale|stout|vodka|gin|rum|whisky|whiskey|brandy|liqueur|tequila|spirit\b(?!\s*vinegar)|savanna\b|hunter'?s|strongbow|brutal\s*fruit|flying\s*fish|castle\s+(?:lite|lager|milk\s*stout)|black\s*label|heineken|amstel|windhoek|smirnoff|klipdrift|richelieu|amarula|baileys|muskadel|sherry|port\b|jack\s*daniel'?s?|tennessee\s+apple|jameson|johnnie\s*walker|chivas|glenlivet|glenfiddich|tanqueray|beefeater|absolut|hennessy)\b/i;

const SUPPLEMENT_HEALTH_RE =
  /\b(?:capsules?|caplets?|tablets?|softgels?|multivitamins?|vitamins?|vitament\b|viralchoice\b|blood\s+sugar|manna\b|magnesium\s+mixture|milk\s+of\s+magnesia|marshalls\b|emulsion\b|probiotics?(?!.*(?:yoghurt|yogurt|milk|kefir))|omega[- ]?3(?!.*(?:eggs?|milk|yoghurt|yogurt|butter|margarine))|collagen\b|whey\s*protein|egg\s*protein|creatine|pre[- ]?workout|mass\s*gainer|lozenges?|cough\s*(?:syrup|mixture|mix|medicine|drops?)|flutex\b|lennon\b|antacid|laxative|electrolytes?|immune\s*(?:booster|support)|odourless\s*garlic|supplement|flugon\b|effervescent|cold\s*(?:&|and)\s*flu|fizzy\s+orange|supercharge\s*shot|health\s*shot|immunity\s*shot|ginger\s*shot|green\s*tea\s*extracts?|hydrolec\b)\b/i;

const READY_MEAL_DELI_RE =
  /\b(?:sandwich(?:es)?|tramezzini|panini|burger\s+wrap|chicken\s+wrap|beef\s+wrap|tuna\s+wrap|egg\s+wrap|veggie\s+wrap|lunch\s+wrap|deli\s+wrap|toasted\s+wrap|boerewors\s*rolls?|boerie\s*rolls?|wors\s*rolls?|hot\s*dogs?\b|tuna\s+pasta|tuna\s+penne|filled\s+croissant|ham\s*&\s*cheese\s*croissant|pies?\b|pieman'?s|quiche|sausage\s*roll|samoosa|samosa|spring\s*roll|potstickers?|prego\b|our\s+deli\b|money\s+bags?|chicken\s+pancakes?|butter\s+chicken|cheesy\s+chicken|fully\s+cooked|grilled\s+chicken|franks?\b|pizza\b|pasta\s*salad|potato\s*salad|coleslaw|greek\s*salad|bean\s*salad|grain\s*salad|couscous\s*salad|sushi|onigiri|lasagne|bobotie|heat\s*&\s*serve|ready\s*meal|curried\s*mince|chilli\s*mince|mince\s+with\s+vegetables|savoury\s*beef\s*mince|beef\s*&\s*beef\s*burgers?|chicken\s*&\s*beef\s*burgers?|chicken\s+burgers?|burger\s*patt(?:y|ies)|beef\s*patt(?:y|ies)|chicken\s*patt(?:y|ies)|feta\s*puff|spinach\s*&\s*(?:south\s*african\s*)?feta\s*puff|mini\s*puffs?|chicken\s*puffs?|pastry\s*puffs?|puff\s*pastry|fried\s*chicken|rotisserie\s*chicken|boiled\s*eggs?|hard[- ]?boiled\s*eggs?|soft[- ]?boiled\s*eggs?|poached\s*eggs?|scrambled\s*eggs?|egg\s*single|creamy\s*spinach|instant\s*mashed?\s*potato|mash(?:ed)?\s*potato(?:es)?|baby\s*potatoes\s+with\s+garlic|potato\s*&?\s*carrot\s*crush|melted\s*butter|beef\s+corned\s+tongue|bread\s*dough|pizza\s*dough)\b/i;

const SAUCE_CONDIMENT_RE =
  /\b(?:food\s*colou?r(?:ing)?|egg\s+yellow\s+colou?r(?:ing)?|cook[- ]?in[- ]?bag|cook[- ]?in\s*sauces?|cook\s+sauce|curry\s*sauce|chicken\s+sauce|recipe\s+base|rice\s+mix|potjie\s+mix|super[- ]?sheba|knorr\b|royco\b|durky\s*sauce|pasta\s*sauce|tomato\s*sauce|ketchup|soy\s*sauce|oyster\s*sauce|bbq\s*sauce|peri[- ]?peri\s*sauce|steak\s*sauce|cheese\s*sauce|stir[- ]?fry\s*sauce|sweet\s*chilli\s*sauce|sauce\s*mix|stew\s*mix|soup\s*mix|potato\s*bake|marinade|glaze|salad\s*dressing|dressing|aioli|mayo(?:nnaise)?|pesto|boerie\s*relish|relish|salsa|chutney(?!\s+(?:chips?|crisps?|flavour))|tomato\s*(?:&|and)\s*onion\s*mix|onion\s*(?:&|and)\s*tomato\s*mix|tomato\s*paste|tomato\s*puree|curry\s*paste|garlic\s*(?:powder|flakes?|granules?|salt|shaker|spice|sauce|butter)|seasoning|spice\b|spices\b|rub\b|masala|stock\s*(?:cubes?|powder|liquid|pot)|chicken\s+stock|bone\s+broth|broth\b|bouillon|gravy|breading|southern\s+coating|coat\s*&\s*cook|biltong\s*(?:powder|spice|seasoning|spread)|liver\s*(?:&|and)\s*biltong\s*spread|robertson'?s\b|marmite|bovril|oxon|sandwich\s*spread)\b/i;

const BREAKFAST_CEREAL_RE =
  /\b(?:granola|muesli|breakfast\s*cereal|corn\s*flakes|cornflakes|honey\s*hoops|froozels|rice\s*krispies|weet[- ]?bix|bran\s*flakes|choco\s*pops|coco\s*pops|cereal\b|futurelife\b|smart\s*food|oat\s+mixed\s+berry)\b/i;

const SNACK_CONFECTIONERY_RE =
  /\b(?:chips?|crisps?|simba|lay'?s|doritos|niknaks|fritos|pringles|cheetos|flings|spookies\b|puffcorn|cheasnaks?|mini\s+cheddars?|cheeselets?|manhattan\s+milk\s+bottles?|milk\s+bottles\b|truffles?|sugar\s+cones?|sugar\s+decor|sugar\s+baking\s+toppings?|cupcakes?|pretzels?|pretzel\s+sticks?|pretzel\s+pieces?|popcorn|crackzel|deli\s+crunch\s+tower|biscuits?|cookies?|wafers?|crackers?|lemon\s*creams?|rusks?|yoghurt\s*coated|choc(?:olate)?\s*coated|covered\s+pretzel|snack\s*bar|oat\s*bar|oats?\s*bar|muesli\s*bar|protein\s*bar|energy\s*bar|cereal\s*bar|fruit\s*bar|granola\s*bar|ric[ek]e?\s*cakes?|rice\s+(?:puffs?|bites?)|puffed\s+(?:brown\s+|white\s+|ancient\s+)?(?:rice|grains?)|easter\s*eggs?|chocolate\s*eggs?|creme\s*egg|surprise\s*eggs?|fairy\s*eggs?|multi[- ]?colou?red\s*eggs?|speckled\s*eggs?|candy\s*eggs?|marshmallow\s*eggs?|hollow\s*eggs?|mini\s*eggs?|fantastical|zaini\b|shimmer\s*&\s*shine|baby\s*kids\s*mix\s*&\s*match\s*egg|dentalmate|papermints?|microbreath|breath\s*refreshers?|coolcaps?|refreshers?\s+sugar|puffed\s*stars?|salt\s+(?:&|and)\s+vinegar|flyers\s+salt|sweets?|candy|candies|gumm(?:y|ies)|lollipop|toffee|caramel|fudge|marshmallow|wine\s*gums?|jelly\s*(?:beans?|tots?|sweets?)|beacon\b|haribo\b|mister\s*sweet|chocolate\s*(?:bar|bars|slab|box|balls?|bite|bites|blocks?)|milk\s*chocolate|dark\s*chocolate|white\s*chocolate|cadbury\b|dairy\s*milk|lindt\b|ferrero|kit\s*kat|bar[- ]?one|lunch\s*bar|aero\b|crunchie|milkybar|whispers|roasted\s*peanuts?|salted\s*peanuts?|peanuts?\s+\d+g)\b/i;

const BAKERY_MIX_RE =
  /\b(?:wheat\s*flour|cake\s*flour|bread\s*flour|self[- ]?raising\s*flour|all[- ]?purpose\s*flour|white\s*bread\s*flour|brown\s*bread\s*flour|corn\s*flour|cornflour|rice\s*flour|almond\s*flour|coconut\s*flour|oat\s*flour|chickpea\s*flour|buckwheat\s*flour|egg\s*white\s*powder|muffin\s*mix|cake\s*mix|bread\s*mix|premix|easymix|pancake\s*mix|waffle\s*mix|scone\s*mix|brownie\s*mix|bread\s*crumbs?|breadcrumbs?|croutons?|baking\s*powder|bicarbonate)\b/i;

const CREAMER_RE =
  /\b(?:creamer|cremora|ellis\s*brown|creamel|coffee\s*mate|whitener)\b/i;

const BEVERAGE_HOT_RE =
  /\b(?:tea\s*bags?|teabags?|rooibos\s*tea|green\s*tea|black\s*tea|herbal\s*tea|ginger\s*tea|ceylon\s*tea|five\s*roses|joko\b|freshpak\b|laager\b|lipton\b|twinings\b|dilmah\b|glenor\b|instant\s*coffee|ground\s*coffee|coffee\s*beans?|coffee\s*pods?|coffee\s*capsules?|nescaf[eé]|ricoffy|frisco|jacobs\b|douwe\b|lavazza\b|illy\b|hot\s*chocolate|drinking\s*chocolate|cocoa\s*powder|hug\s+in\s+a\s+mug|milo\b|nesquik\b|nomu\s+hot\s+choc)\b/i;

const BEVERAGE_COLD_RE =
  /\b(?:juice|nectar|appletiser|grapetiser|oros\b|cordial|squash(?!\s*(?:$|\d|pack|pk|1s|2s|kg|g))|fruit\s*drink|fruit\s*blend|soft\s*drink|cold\s*drink|cold[- ]?brew|icepresso|sparkling\s+rooibos|carbonated|soda\b|coca[- ]?cola|cola[- ]?cola|coke\b|fanta\b|sprite\b|stoney\b|twizza\b|energy\s*drink|sports?\s*drink|iced?\s*tea|kombucha|milkshake|smoothie|still\s*water|sparkling\s*water|mineral\s*water|flavoured\s*water|drinking\s*water|tonic\s*water|soda\s*water|lemonade|liqui[- ]?fruit|ceres\b|cappy\b|tropika\b|krush\b)\b/i;

const PLANT_DAIRY_ALT_RE =
  /\b(?:oat\s*milk|milk\s*oat|almond\s*milk|soy\s*milk|soya\s*milk|coconut\s*milk|rice\s*milk|rice\s*drink|dairy[- ]?free\s*milk|plant\s*milk|plant\s*butter)\b/i;

const COOKING_OIL_RE =
  /\b(?:sunflower\s*(?:seed\s*)?oil|canola\s*(?:and\s*olive\s*)?(?:blended\s*)?oil|vegetable\s*oil|cooking\s*oil|olive\s*oil|extra\s*virgin\s*olive\s*oil|avocado\s*oil|sunfoil\b|excella\b|b[- ]?well\s*(?:canola|oil|olive)|nola\s*oil|d'?lite\s*oil|blended\s*oil|cook\s*'?\s*n\s*'?\s*bake|spray\s*(?:&|and)\s*cook|flavou?r(?:e|ed)?\s*oil)\b/i;

const JAM_SPREAD_SWEET_RE =
  /\b(?:peanut\s*butter|peanut\s*spread|tahini\b|almond\s*butter|cashew\s*butter|macadamia\s*butter|nut\s*butter|seed\s*butter|yum\s*yum\b|black\s*cat\b|chocolate\s*(?:dreams\s*)?spread|hazelnut\s*spread|nutella\b|marmalade|fruit\s*jam|apricot\s*jam|strawberry\s*jam|mixed\s*fruit\s*jam|peach\s*jam|plum\s*jam|berry\s*jam|fig\s*jam|jam\s+\d+\s*(?:g|ml|kg)|preserve|conserve|honey\b(?!\s*(?:dew|melon)))\b/i;

const CANNED_RE =
  /\b(?:pilchards?|sardines?|mackerel|tinned\s*tuna|canned\s*tuna|\btuna\b|baked\s*beans|corned\s*(?:beef|meat)|tinned\s*tomato(?:es)?|canned\s*tomato(?:es)?|whole\s*(?:un)?peeled\s*(?:cherry\s*)?tomato(?:es)?|chopped\s*(?:peeled\s*)?tomato(?:es)?|diced\s*(?:peeled\s*)?tomato(?:es)?|crushed\s*tomato(?:es)?|sweet\s*corn|sweetcorn|packet\s*soup|instant\s*soup|cup[- ]?a[- ]?soup|\bsoup\b(?!\s*(?:bones?|veg|mix|pack\b(?!\s+of\b))))\b/i;

const DAIRY_CORE_RE =
  /\b(?:full\s*cream\s*milk|low\s*fat\s*milk|fat\s*free\s*milk|skim\s*milk|long\s*life\s*milk|uht\s*milk|fresh\s*milk|everfresh|\bmilk\b|butter\b(?!\s*(?:beans?|lettuce|biscuit|chicken|naan|rotis?))|margarine|rama\b|flora\b|stork\b|sunshine\s*d|wooden\s*spoon|cheddar|gouda|mozzarella|feta|cheese\s*spread|cheese\b|yog(?:h)?urt|amasi|maas\b|inkomazi|fresh\s*cream|pouring\s*cream|whipping\s*cream)\b/i;

const BREAD_BAKERY_RE =
  /\b(?:brown\s*bread|white\s*bread|wholewheat\s*bread|sourdough|bread\s*loaf|\bbread\b|\bloaf\b|burger\s*buns?|hot\s*dog\s*rolls?|bread\s*rolls?|buns?\b|tortilla\s*wraps?|flour\s*wraps?|corn\s*wraps?|wraps?\b|tortillas?|flatbread|naan\b|croissants?|english\s*muffins?|muffins?\b|scones?|doughnuts?|donuts?|baguettes?|ciabatta|pita|roti)\b/i;

const PANTRY_GRAIN_DRY_RE =
  /\b(?:maize\s*meal|mielie\s*meal|iwisa|ace\s+maize|white\s*star|nyala|super\s*sun|\brice\b|\bsamp\b|white\s*sugar|brown\s*sugar|granulated\s*sugar|\bsugar\b|jungle\s*oats|rolled\s*oats|\boats\b|spaghetti|macaroni|fusilli|penne|tagliatelle|pasta\b|instant\s*noodles?|two\s*minute\s*noodles?|indomie|maggi\s+noodles|noodles?\b|table\s*salt|sea\s*salt|iodated\s*salt|fine\s*salt|coarse\s*salt|\bsalt\b|white\s*(?:spirit\s*)?vinegar|brown\s*vinegar|spirit\s*vinegar|\bvinegar\b)\b/i;

const DELI_MEAT_RE =
  /\b(?:bacon|polony|viennas?|frankfurters?|salami|ham\b(?!\s*&\s*cheese\s*croissant)|biltong|dro[eë]wors)\b/i;

const MEAT_RAW_RE =
  /\b(?:boerewors|braaiwors|\bwors\b|chicken\s*(?:breasts?|wings?|thighs?|drumsticks?|portions?|fillets?|braai\s*pack|whole|quarters?|gizzards?|livers?|feet)|whole\s*chicken|frozen\s*chicken|fresh\s*chicken|free\s*range\s*chicken|\bchicken\b|beef\s*mince|steak\s*mince|ground\s*beef|beef\s*(?:steak|roast|stew|brisket|chuck|short\s*rib|shin)|lamb\s*(?:chops?|leg|shoulder|shank|stew|loin)|pork\s*(?:chops?|ribs?|belly|roast|fillet|rashers?|sausage)|hake\s*(?:fillets?|portions?|medallions?|steaks?|loins?)|\bhake\b)\b/i;

const productTypeCache = new WeakMap<IndexedProduct, ProductType>();

/**
 * Classifies a product into ONE primary retail product type BEFORE word scoring.
 * Follows "What a product is beats words in its name":
 * non-food, beauty, hardware, baby food, alcohol, prepared meals, sauces, cereals,
 * and snacks are checked BEFORE raw ingredients and staples.
 */
export function classifyProductType(name: string, category?: CategoryKey): ProductType {
  if (!name || typeof name !== 'string') return 'other';
  const trimmed = name.trim();
  if (!trimmed) return 'other';

  // 1. Pet care (never human food)
  if (PET_RE.test(trimmed)) return 'pet_care';

  // 2. Stationery, beauty pencils, electronics, vapes
  if (STATIONERY_TECH_RE.test(trimmed)) return 'stationery_tech';

  // 3. Household non-food (incl. car/carpet shampoo, toilet wipes, gift/wax/cling wrap, nappy/shopping/gift bags)
  if (HOUSEHOLD_NONFOOD_RE.test(trimmed)) return 'household_nonfood';

  // 4. Kitchen / home hardware (mugs, glasses, muffin pans, exam gloves, empty bins, bottles)
  if (KITCHEN_HARDWARE_RE.test(trimmed)) return 'kitchen_hardware';

  // 5. Beauty & personal care (conditioner, scrubs, styling mousse, hair oils, soap bars, perfume, oral care, deo)
  if (BEAUTY_PERSONAL_RE.test(trimmed)) return 'beauty_personal';

  // 6. Baby nappies (bags/bins/wipes already excluded above)
  if (BABY_NAPPY_RE.test(trimmed)) return 'baby_nappy';

  // 7. Baby food & formula (Purity, Cerelac, Nestum, Infacare, stage 1-4)
  if (BABY_FOOD_RE.test(trimmed)) return 'baby_food';

  // 8. Alcohol (beer, cider, wine, spirits)
  if (ALCOHOL_RE.test(trimmed)) return 'alcohol';

  // 9. Health supplements & remedies
  if (SUPPLEMENT_HEALTH_RE.test(trimmed)) return 'supplement_health';

  // 10. Ready meals, sandwiches, pies, deli salads, burgers, puff pastry
  if (READY_MEAL_DELI_RE.test(trimmed)) return 'ready_meal_deli';

  // 11. Exception: pilchards / baked beans / tinned fish "in tomato sauce" are canned staples, NOT sauce!
  if (/\b(?:pilchards?|sardines?|mackerel|baked\s*beans)\b/i.test(trimmed)) {
    return 'pantry_canned';
  }

  // 12. Exception: Makro's "White Spirit Vinegar Sauce 2 L" is white vinegar
  if (/\bwhite\s+spirit\s+vinegar\b/i.test(trimmed)) {
    return 'pantry_grain_dry';
  }

  // 13. Sauces, relishes, chutneys, mixes, spices, stock, gravy, savoury spreads
  if (SAUCE_CONDIMENT_RE.test(trimmed)) return 'sauce_condiment';

  // 14. Breakfast cereals, granola, muesli (checked before chocolate/honey)
  if (BREAKFAST_CEREAL_RE.test(trimmed)) return 'breakfast_cereal';

  // 15. Creamers (checked BEFORE coffee/tea so Cremora/Ellis Brown never match "coffee")
  if (CREAMER_RE.test(trimmed)) return 'creamer';

  // 16. Snacks, biscuits, crisps, pretzels, sweets, chocolate bars, coated items
  //     (Plain peanut butter jars do not match SNACK_CONFECTIONERY_RE; peanut butter energy bars do.)
  if (SNACK_CONFECTIONERY_RE.test(trimmed)) {
    return 'snack_confectionery';
  }

  // 17. Flour & baking mixes (checked BEFORE bread/muffins so bread wheat flour never matches "bread")
  if (BAKERY_MIX_RE.test(trimmed)) return 'bakery_mix';

  // 18. Hot beverages (tea bags, coffee, hot chocolate) — iced/cold-brew/sparkling & juice blends handled in beverage_cold!
  if (
    !/\b(?:iced?\s*tea|cold[- ]?brew|icepresso|sparkling)\b/i.test(trimmed) &&
    !/\b(?:apple|orange|berry|fruit|peach|mango)\s+juice\b/i.test(trimmed) &&
    BEVERAGE_HOT_RE.test(trimmed)
  ) {
    return 'beverage_hot';
  }

  // 19. Cold beverages (juices, soft drinks, still/sparkling water, iced tea, cordials)
  if (BEVERAGE_COLD_RE.test(trimmed)) return 'beverage_cold';

  // 20. Plant dairy alternatives (oat/almond/soy/coconut milk, plant butter)
  if (PLANT_DAIRY_ALT_RE.test(trimmed)) return 'plant_dairy_alt';

  // 21. Fresh produce guard for "jam tomatoes" (must be produce, NOT jam!)
  if (/\bjam\s+tomato(?:es)?\b/i.test(trimmed)) return 'fresh_produce';

  // 22. Sweet spreads, jam, honey, peanut butter
  if (JAM_SPREAD_SWEET_RE.test(trimmed)) return 'jam_spread_sweet';

  // 23. Cooking oils (edible oils — skip jarred foods preserved "in sunflower/olive/vegetable oil"!)
  if (
    !/\bin\s+(?:sunflower|olive|vegetable|canola)\s+oil\b/i.test(trimmed) &&
    COOKING_OIL_RE.test(trimmed)
  ) {
    return 'cooking_oil';
  }

  // 24. Fresh whole shell eggs — require positive shell-egg cues (pack/size/free range/brand)
  //     so toys, gadgets, boiled singles, candy eggs, and vague "egg" titles never classify as eggs!
  if (
    /\beggs?\b/i.test(trimmed) &&
    !/\b(?:pasta|noodles?|linguini|spaghetti|custard|eggplant|aubergine|salad|vibrat\w*|separator|boiled|surprise|single|powder|liquid|frozen|colour\w*|mattress|lice)\b/i.test(trimmed) &&
    (/\b(?:pack|pk|\d+\s*s|\d+\s*pk|dozen|large|medium|small|jumbo|extra\s*large|xl\b|free\s*range|grain|barn|tray|shell|chilled|nulaid|toplay|fairacres|cage[- ]?free|pasture)\b/i.test(trimmed) ||
      /\beggs?\s*(?:\(\d+|\d+(?!\s*(?:g|kg|ml|l)\b))/i.test(trimmed))
  ) {
    return 'eggs';
  }

  // 25. Canned / tinned goods (must run BEFORE fresh produce for tinned tomatoes, sweetcorn)
  if (
    CANNED_RE.test(trimmed) &&
    !/\bfresh\b/i.test(trimmed) &&
    !(
      /\bsweet\s*corn\b/i.test(trimmed) &&
      /\b(?:cob|cobs|punnet|prepack|tray|husk)\b/i.test(trimmed)
    )
  ) {
    return 'pantry_canned';
  }

  // 25b. Instant noodles (checked BEFORE dairy_core so "Instant Noodles Cheese" stays dry pantry)
  if (/\b(?:instant\s*noodles?|two\s*minute\s*noodles?|indomie|maggi\s+noodles)\b/i.test(trimmed)) {
    return 'pantry_grain_dry';
  }

  // 26. Core dairy (milk, butter, margarine, cheese, yoghurt, amasi, cream)
  if (category !== 'personal' && DAIRY_CORE_RE.test(trimmed)) return 'dairy_core';

  // 27. Bakery bread, buns, rolls, tortilla wraps, naan, croissants, muffins
  if (category !== 'personal' && BREAD_BAKERY_RE.test(trimmed)) return 'bread_bakery';

  // 28. Dry pantry staples (maize meal, rice, samp, sugar, oats, pasta, instant noodles, salt, vinegar)
  //     Run BEFORE raw meat so "Made 4 Tots Instant Noodles Chicken" is pantry_grain_dry, NOT meat_raw!
  if (category !== 'personal' && PANTRY_GRAIN_DRY_RE.test(trimmed)) return 'pantry_grain_dry';

  // 29. Deli meats (bacon, polony, viennas, biltong, ham, salami)
  if (category !== 'personal' && DELI_MEAT_RE.test(trimmed)) return 'deli_meat';

  // 30. Raw/frozen meat, poultry & fish
  if (category !== 'personal' && MEAT_RAW_RE.test(trimmed)) return 'meat_raw';

  // 31. Fresh produce (strict main-item validator from mainItemRules.ts)
  if (
    isStrictFreshProduceMainItem(trimmed).isProduce &&
    category !== 'frozen' &&
    category !== 'pantry' &&
    category !== 'personal' &&
    category !== 'household' &&
    category !== 'drinks'
  ) {
    return 'fresh_produce';
  }

  // 32. Frozen broccoli / veg fallback so frozen florets don't pose as fresh produce
  if (category === 'frozen' && /\b(?:broccoli|cauliflower|carrots?|spinach|peas|mixed\s*veg|corn)\b/i.test(trimmed)) {
    return 'pantry_canned';
  }

  return 'other';
}

export function getIndexedProductType(product: IndexedProduct): ProductType {
  const cached = productTypeCache.get(product);
  if (cached) return cached;
  const pt = classifyProductType(product.name, product.category);
  productTypeCache.set(product, pt);
  return pt;
}

// ── Query-to-product-type specification ──

const FRESH_PRODUCE_QUERY_RE =
  /^(?:apples?|bananas?|oranges?|lemons?|limes?|naartjies?|mandarins?|pears?|peaches?|plums?|grapes?|mangoes?|pineapples?|avocados?|avos?|potatoes?|potato|onions?|tomatoes?|tomato|carrots?|cabbage|spinach|butternut|broccoli|cauliflower|garlic|cucumber|lettuce|mushrooms?|beetroot|green\s+beans|peppers?)$/i;

const RAW_MEAT_QUERY_RE =
  /\b(?:chicken|beef|lamb|pork|boerewors|wors|braaiwors|hake|snoek|mackerel|mutton)\b/i;

function makeSpec(
  label: string,
  allowedTypes: ProductType[],
  opts?: {requiredGroups?: RegExp[]; rejectNameRe?: RegExp}
): QueryTypeSpec {
  return {
    label,
    allowedTypes: new Set(allowedTypes),
    requiredGroups: opts?.requiredGroups,
    rejectNameRe: opts?.rejectNameRe,
  };
}

/**
 * Infers the expected product type(s) and modifier rules for a shopping-list query.
 * Returns null for unrecognized / freeform queries so general search stays open.
 */
export function inferQueryTypeSpec(rawQuery: string, tokens?: string[]): QueryTypeSpec | null {
  const cleanText = (s: string) =>
    s
      .toLowerCase()
      .replace(/\b\d+(?:[.,]\d+)?\s*(?:kgs?|kilos?|g|gr|gms?|grams?|ml|ltrs?|lt|litres?|l|pk|pack|s)\b/g, ' ')
      .replace(/\b\d+\b/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  const qRaw = cleanText(rawQuery);
  const qTok = tokens && tokens.length ? cleanText(tokens.join(' ')) : qRaw;
  // Prefer raw query when stop-word stripping removed a meaningful modifier (e.g. "cooking oil 2l" -> ["oil"])
  const q = qTok || qRaw;
  if (!q) return null;

  // ── Specific multi-word queries first ──
  if (/\b(?:tinned|canned)\s+tomato(?:es)?\b/.test(q)) {
    return makeSpec('tinned tomatoes', ['pantry_canned'], {
      requiredGroups: [/\btomato(?:es)?\b/i],
      rejectNameRe: /\b(?:paste|puree|sauce|ketchup|soup|fresh|loose|punnet|english\s+tomatoes|country\s+value\s+tomatoes)\b/i,
    });
  }
  if (/\bbaked\s+beans\b/.test(q)) {
    return makeSpec('baked beans', ['pantry_canned'], {
      requiredGroups: [/\bbeans\b/i],
      rejectNameRe: /\b(?:green|butter|kidney|sugar|jelly)\s*beans?\b/i,
    });
  }
  if (/\bcorned\s+(?:beef|meat)\b/.test(q)) {
    return makeSpec('corned beef', ['pantry_canned'], {
      requiredGroups: [/\bcorned\s*(?:beef|meat)\b/i],
      rejectNameRe: /\b(?:tongue|pie|pies|mince|stew|burger|soup)\b/i,
    });
  }
  if (/\bpeanut\s+butter\b/.test(q)) {
    return makeSpec('peanut butter', ['jam_spread_sweet'], {
      requiredGroups: [/\bpeanut\s*butter\b/i],
    });
  }
  if (/\btomato\s+sauce\b|\bketchup\b/.test(q)) {
    return makeSpec('tomato sauce', ['sauce_condiment'], {
      requiredGroups: [/\b(?:tomato\s*sauce|ketchup|all\s*gold|heinz)\b/i],
      rejectNameRe: /\b(?:pilchards?|sardines?|baked\s*beans|pasta|spaghetti|tuna)\b/i,
    });
  }
  if (/\bwhite\s+vinegar\b/.test(q)) {
    return makeSpec('white vinegar', ['pantry_grain_dry'], {
      requiredGroups: [/\bvinegar\b/i],
      rejectNameRe: /\b(?:balsamic|apple\s*cider|red\s*wine|malt|dressing|salt\s*&\s*vinegar)\b/i,
    });
  }
  if (/\bolive\s+oil\b/.test(q)) {
    return makeSpec('olive oil', ['cooking_oil'], {
      requiredGroups: [/\bolive\s*oil\b/i],
      rejectNameRe: /\b(?:blended|canola\s+and\s+olive|tuna|sardine|pilchard)\b/i,
    });
  }
  if (/\bsunflower\s+oil\b/.test(q)) {
    return makeSpec('sunflower oil', ['cooking_oil'], {
      requiredGroups: [/\bsunflower\b/i, /\boil\b/i],
      rejectNameRe: /\b(?:tuna|pilchard|sardine|mayo|margarine)\b/i,
    });
  }
  if (/\bcooking\s+oil\b/.test(qRaw) || /^oil$/.test(q)) {
    return makeSpec('cooking oil', ['cooking_oil'], {
      requiredGroups: [/\boil\b/i],
      rejectNameRe: /\b(?:olive|coconut|castor|avocado|sesame|truffle|spray)\b/i,
    });
  }
  if (/\bbrown\s+bread\b/.test(q)) {
    return makeSpec('brown bread', ['bread_bakery'], {
      requiredGroups: [/\b(?:bread|loaf)\b/i, /\b(?:brown|wholewheat|whole\s*wheat)\b/i],
      rejectNameRe: /\b(?:garlic|crumbs?|rusks?|white\s*bread|rolls?|buns?|wraps?|pita)\b/i,
    });
  }
  if (/\bwhite\s+bread\b/.test(q)) {
    return makeSpec('white bread', ['bread_bakery'], {
      requiredGroups: [/\b(?:bread|loaf)\b/i, /\bwhite\b/i],
      rejectNameRe: /\b(?:garlic|crumbs?|rusks?|brown\s*bread|wholewheat|rolls?|buns?|wraps?|pita)\b/i,
    });
  }
  if (/\benglish\s+muffins?\b/.test(q)) {
    return makeSpec('english muffins', ['bread_bakery'], {
      requiredGroups: [/\bmuffins?\b/i],
      rejectNameRe: /\b(?:bran|blueberry|chocolate|choc|banana|vanilla|carrot|lemon|poppy)\b/i,
    });
  }
  if (/\bburger\s+buns?\b/.test(q)) {
    return makeSpec('burger buns', ['bread_bakery'], {
      requiredGroups: [/\b(?:buns?|rolls?)\b/i],
      rejectNameRe: /\b(?:hot\s*cross|cinnamon|patty|patties)\b/i,
    });
  }
  if (/\bhot\s+dog\s+rolls?\b/.test(q)) {
    return makeSpec('hot dog rolls', ['bread_bakery'], {
      requiredGroups: [/\b(?:rolls?|buns?)\b/i],
      rejectNameRe: /\b(?:vienna|sausage|frankfurter|russian|hot\s*cross)\b/i,
    });
  }
  if (/\bcake\s+flour\b/.test(q)) {
    return makeSpec('cake flour', ['bakery_mix'], {
      requiredGroups: [/\bcake\b/i, /\bflour\b/i],
      rejectNameRe: /\b(?:bread\s*flour|self[- ]?raising|corn\s*flour|cornflour|mix|premix)\b/i,
    });
  }
  if (/\bbread\s+flour\b/.test(q)) {
    return makeSpec('bread flour', ['bakery_mix'], {
      requiredGroups: [/\bbread\b/i, /\bflour\b/i],
      rejectNameRe: /\b(?:cake\s*flour|self[- ]?raising|corn\s*flour|mix|premix)\b/i,
    });
  }
  if (/\bmaize\s+meal\b|\bmielie\s+meal\b/.test(q)) {
    return makeSpec('maize meal', ['pantry_grain_dry'], {
      requiredGroups: [/\b(?:maize\s*meal|mielie\s*meal|pap\b|iwisa|ace\b|white\s*star|nyala|super\s*sun)\b/i],
    });
  }
  if (/\bbrown\s+sugar\b/.test(q)) {
    return makeSpec('brown sugar', ['pantry_grain_dry'], {
      requiredGroups: [/\bbrown\b/i, /\bsugar\b/i],
      rejectNameRe: /\b(?:free|zero|less|no\s*added|icing|castor|caster|snap\s*peas|papermints?|dentalmate|microbreath|mints?|contour|palette|bronzer|blush\w*|makeup)\b/i,
    });
  }
  if (/\binstant\s+noodles?\b/.test(q)) {
    return makeSpec('instant noodles', ['pantry_grain_dry'], {
      requiredGroups: [/\bnoodles?\b/i],
      rejectNameRe: /\b(?:pool\s*noodle|egg\s*noodles?\s+dry)\b/i,
    });
  }
  if (/\bcheddar\s+cheese\b/.test(q)) {
    return makeSpec('cheddar cheese', ['dairy_core'], {
      requiredGroups: [/\b(?:cheddar|cheese)\b/i],
      rejectNameRe: /\b(?:spread|dip|sauce|soup|flavour)\b/i,
    });
  }
  if (/\bfull\s+cream\s+milk\b/.test(q)) {
    return makeSpec('full cream milk', ['dairy_core'], {
      requiredGroups: [/\bmilk\b/i],
      rejectNameRe: /\b(?:skim|fat\s*free|condensed|evaporated|powder|milkshake|chocolate|dairy\s*milk|butter|cheese|yoghurt|yogurt)\b/i,
    });
  }
  if (/\blong\s+life\s+milk\b|\buht\s+milk\b/.test(q)) {
    return makeSpec('long life milk', ['dairy_core'], {
      requiredGroups: [/\b(?:milk|uht|long\s*life|everfresh)\b/i],
      rejectNameRe: /\b(?:condensed|evaporated|powder|milkshake|chocolate|dairy\s*milk|butter|cheese|yoghurt|yogurt)\b/i,
    });
  }
  if (/\bchicken\s+breasts?\b/.test(q)) {
    return makeSpec('chicken breasts', ['meat_raw'], {
      requiredGroups: [/\bchicken\b/i, /\bbreasts?\b/i],
      rejectNameRe: /\b(?:sauce|marinade|glaze)\b/i,
    });
  }
  if (/\bchicken\s+wings?\b/.test(q)) {
    return makeSpec('chicken wings', ['meat_raw'], {
      requiredGroups: [/\bchicken\b/i, /\bwings?\b/i],
      rejectNameRe: /\b(?:sauce|marinade|glaze)\b/i,
    });
  }
  if (/\bbeef\s+mince\b/.test(q)) {
    return makeSpec('beef mince', ['meat_raw'], {
      requiredGroups: [/\b(?:(?:beef|steak)\b.*\bmince\b|\bmince\b.*\b(?:beef|steak)\b|\bground\s+beef\b)\b/i],
      rejectNameRe: /\b(?:veg|plant|soya|soy|vegan|vegetarian|curried|chilli|savoury)\b/i,
    });
  }
  if (/\blamb\s+chops?\b/.test(q)) {
    return makeSpec('lamb chops', ['meat_raw'], {
      requiredGroups: [/\blamb\b/i, /\bchops?\b/i],
    });
  }
  if (/\bpork\s+chops?\b/.test(q)) {
    return makeSpec('pork chops', ['meat_raw'], {
      requiredGroups: [/\bpork\b/i, /\bchops?\b/i],
    });
  }
  if (/\brooibos\s+tea\b/.test(q)) {
    return makeSpec('rooibos tea', ['beverage_hot'], {
      requiredGroups: [/\brooibos\b/i],
    });
  }
  if (/\binstant\s+coffee\b/.test(q)) {
    return makeSpec('instant coffee', ['beverage_hot'], {
      requiredGroups: [/\b(?:coffee|nescaf[eé]|ricoffy|frisco|jacobs|douwe)\b/i],
      rejectNameRe: /\b(?:beans?\s+whole|ground\s+coffee)\b/i,
    });
  }
  if (/\bhot\s+chocolate\b/.test(q)) {
    return makeSpec('hot chocolate', ['beverage_hot'], {
      requiredGroups: [/\b(?:hot\s*chocolate|drinking\s*chocolate|cocoa|milo|nesquik|nomu)\b/i],
    });
  }
  if (/\borange\s+juice\b/.test(q)) {
    return makeSpec('orange juice', ['beverage_cold'], {
      requiredGroups: [/\borange\b/i, /\b(?:juice|nectar|blend|100%)\b/i],
      rejectNameRe: /\b(?:cordial|concentrate|oros|fanta|soda|stoney)\b/i,
    });
  }
  if (/\bapple\s+juice\b/.test(q)) {
    return makeSpec('apple juice', ['beverage_cold'], {
      requiredGroups: [/\bapple\b/i, /\b(?:juice|nectar|blend|100%|appletiser)\b/i],
      rejectNameRe: /\b(?:cranberry|vinegar|cider)\b/i,
    });
  }
  if (/\bstill\s+water\b/.test(q)) {
    return makeSpec('still water', ['beverage_cold'], {
      requiredGroups: [/\bwater\b/i],
      rejectNameRe: /\b(?:sparkling|flavoured|flavored|tonic|soda|coconut|melon|watermelon)\b/i,
    });
  }
  if (/\btoilet\s+(?:paper|rolls?|tissue)\b/.test(q)) {
    return makeSpec('toilet paper', ['household_nonfood'], {
      requiredGroups: [/\b(?:toilet\s*(?:paper|rolls?|tissue)|bath\s*tissue|twinsaver|baby\s*soft|babysoft|nova)\b/i],
      rejectNameRe: /\b(?:wipes?|cleaner|refresh|strips?|blocks?|brush|holder|seat|mat|bin|bleach|gel|spray)\b/i,
    });
  }
  if (/\bwashing\s+powder\b/.test(q)) {
    return makeSpec('washing powder', ['household_nonfood'], {
      requiredGroups: [/\b(?:washing\s*powder|laundry\s*powder|omo|skip|surf|ariel|maq|sunlight\s+(?:auto|hand|washing|2in1|tropical|spring))\b/i],
      rejectNameRe: /\b(?:liquid|gel|capsule|pods?|softener|conditioner|dishwash|scour|basket|peg|line)\b/i,
    });
  }
  if (/\bdishwashing\s+liquid\b/.test(q)) {
    return makeSpec('dishwashing liquid', ['household_nonfood'], {
      requiredGroups: [/\b(?:dishwash(?:ing|er)?|sunlight\s+dish|dish\s+liquid|liquid\s+dish)\b/i],
      rejectNameRe: /\b(?:tabs?|tablets?|pods?|capsule|powder|rinse\s*aid|salt|auto\s+dish|finish\b|washing\s*powder|laundry|soap\s*bar)\b/i,
    });
  }
  if (/\bbin\s+bags?\b|\brefuse\s+bags?\b/.test(q)) {
    return makeSpec('bin bags', ['household_nonfood'], {
      requiredGroups: [/\b(?:bin\s*bags?|refuse\s*bags?|trash\s*bags?|garbage\s*bags?|pedal\s*bin\s*liners?|bin\s*liners?)\b/i],
      rejectNameRe: /\b(?:gift\s*bag|shopping\s*bag|reusable|lunch\s*bag|freezer\s*bag|sandwich\s*bag|zip[- ]?lock|nappy\s*bag|poop\s*bag)\b/i,
    });
  }

  // ── Single-word & general staple queries ──
  if (/\beggs?\b/.test(q)) {
    return makeSpec('eggs', ['eggs'], {
      requiredGroups: [/\beggs?\b/i],
      rejectNameRe: /\b(?:vibrat\w*|separator|slicer|poacher|timer|boiler|surprise|boiled|hard[- ]?boiled|soft[- ]?boiled|poached|scrambled|pickled|multi[- ]?colou?red|speckled|novelty|powder|liquid|frozen|yolk|albumen)\b/i,
    });
  }
  if (/\bmilk\b/.test(q) && !/\b(?:coconut|oat|almond|soy|soya|condensed|evaporated|powder|milkshake)\b/.test(q)) {
    return makeSpec('milk', ['dairy_core'], {
      requiredGroups: [/\bmilk\b/i],
      rejectNameRe: /\b(?:condensed|evaporated|powder\w*|creamer|milkshake|ice\s*cream|yoghurt|yogurt|cheese|butter|dairy\s*milk|chocolate|biscuit|tart)\b/i,
    });
  }
  if (/^butter$/.test(q)) {
    return makeSpec('butter', ['dairy_core'], {
      requiredGroups: [/\bbutter\b/i],
      rejectNameRe: /\b(?:margarine|spread|rama|flora|stork|butternut|beans|lettuce|chicken|popcorn|shortbread|biscuit|cookie|croissant|roll|rusk|sauce)\b/i,
    });
  }
  if (/^margarine$/.test(q)) {
    return makeSpec('margarine', ['dairy_core'], {
      requiredGroups: [/\b(?:margarine|spread|rama|flora|stork|sunshine\s*d|blossom|wooden\s*spoon|holsum)\b/i],
      rejectNameRe: /\b(?:cheese|jam|honey|peanut|chocolate)\b/i,
    });
  }
  if (/^yog(?:h)?urt$/.test(q)) {
    return makeSpec('yoghurt', ['dairy_core'], {requiredGroups: [/\byog(?:h)?urt\b/i]});
  }
  if (/^(?:amasi|maas)$/.test(q)) {
    return makeSpec('amasi', ['dairy_core'], {requiredGroups: [/\b(?:amasi|maas|inkomazi)\b/i]});
  }
  if (/^wraps?$/.test(q)) {
    return makeSpec('wraps', ['bread_bakery'], {requiredGroups: [/\b(?:wraps?|tortillas?|flatbread)\b/i]});
  }
  if (/^croissants?$/.test(q)) {
    return makeSpec('croissants', ['bread_bakery'], {requiredGroups: [/\bcroissants?\b/i]});
  }
  if (/^rusks?$/.test(q)) {
    return makeSpec('rusks', ['snack_confectionery', 'bread_bakery'], {requiredGroups: [/\brusks?\b/i]});
  }
  if (/\brice\b/.test(q) && !/\b(?:cake|cakes|crackers?|milk|noodles?|vinegar|pudding)\b/.test(q)) {
    return makeSpec('rice', ['pantry_grain_dry'], {
      requiredGroups: [/\brice\b/i],
      rejectNameRe: /\b(?:mealie\s*rice|pudding|risotto\s*sauce|noodles?|vinegar|wine|milk|pasta|fusilli|penne|spaghetti|macaroni|puffed|puffs?)\b/i,
    });
  }
  if (/^samp$/.test(q)) {
    return makeSpec('samp', ['pantry_grain_dry'], {requiredGroups: [/\bsamp\b/i]});
  }
  if (/^sugar$/.test(q)) {
    return makeSpec('sugar', ['pantry_grain_dry'], {
      requiredGroups: [/\bsugar\b/i],
      rejectNameRe: /\b(?:free|less|no\s+added|no\s+sugar|zero|icing|castor|caster|cinnamon\s*sugar|snap\s*peas|papermints?|dentalmate|microbreath|breath\s*refresh\w*|mints?|contour|palette|bronzer|blush\w*|eyeshadow|highlighter|makeup|cosmetic\w*)\b/i,
    });
  }
  if (/^oats?$/.test(q)) {
    return makeSpec('oats', ['pantry_grain_dry'], {requiredGroups: [/\boats?\b/i]});
  }
  if (/^spaghetti$/.test(q)) {
    return makeSpec('spaghetti', ['pantry_grain_dry'], {
      requiredGroups: [/\bspaghetti\b/i],
      rejectNameRe: /\b(?:hoops|rings|shapes|squash|strap)\b/i,
    });
  }
  if (/^macaroni$/.test(q)) {
    return makeSpec('macaroni', ['pantry_grain_dry'], {
      requiredGroups: [/\bmacaroni\b/i],
      rejectNameRe: /\b(?:mac\s*(?:&|and)\s*cheese|cheese\s*sauce|instant|cup|bake)\b/i,
    });
  }
  if (/^mayo(?:nnaise)?$/.test(q)) {
    return makeSpec('mayonnaise', ['sauce_condiment'], {requiredGroups: [/\bmayo(?:nnaise)?\b/i]});
  }
  if (/^chutney$/.test(q)) {
    return makeSpec('chutney', ['sauce_condiment'], {
      requiredGroups: [/\bchutney\b/i],
      rejectNameRe: /\b(?:sauce\s*mix|marinade|noodles?|biltong|chicken)\b/i,
    });
  }
  if (/^jam$/.test(q)) {
    return makeSpec('jam', ['jam_spread_sweet'], {
      requiredGroups: [/\b(?:jam|preserve|marmalade|conserve)\b/i],
      rejectNameRe: /\b(?:tomato(?:es)?|pyjamas?|pajamas?)\b/i,
    });
  }
  if (/^honey$/.test(q)) {
    return makeSpec('honey', ['jam_spread_sweet'], {
      requiredGroups: [/\bhoney\b/i],
      rejectNameRe: /\b(?:mustard|sauce|marinade|glaze|dressing|tea|rooibos|oats|cereal|nuts?|peanuts?|ham|bacon|chicken|wings|cough|lozenge|syrup|throat|melon|honeydew)\b/i,
    });
  }
  if (/^marmite$/.test(q)) {
    return makeSpec('marmite', ['sauce_condiment'], {requiredGroups: [/\bmarmite\b/i]});
  }
  if (/^salt$/.test(q)) {
    return makeSpec('salt', ['pantry_grain_dry'], {
      requiredGroups: [/\bsalt\b/i],
      rejectNameRe: /\b(?:salted|vinegar|bath|epsom|nasal|saline|pool|chlorine|dishwasher|beef|pork|chicken|fish|snoek|cod|butter|margarine|nuts?|peanuts?|cashews?|caramel)\b/i,
    });
  }
  if (/^pilchards?$/.test(q)) {
    return makeSpec('pilchards', ['pantry_canned'], {requiredGroups: [/\bpilchards?\b/i]});
  }
  if (/^tuna$/.test(q)) {
    return makeSpec('tuna', ['pantry_canned'], {
      requiredGroups: [/\btuna\b/i],
      rejectNameRe: /\b(?:olives?|pasta|sandwich|salad|wrap|sushi)\b/i,
    });
  }
  if (/^sweet\s*corn$/.test(q)) {
    return makeSpec('sweetcorn', ['pantry_canned', 'fresh_produce'], {
      requiredGroups: [/\bsweet\s*corn\b/i],
      rejectNameRe: /\b(?:soup|fritter|bread|muffin|popcorn|salad|pizza)\b/i,
    });
  }
  if (/^soup$/.test(q)) {
    return makeSpec('soup', ['pantry_canned'], {
      requiredGroups: [/\bsoup\b/i],
      rejectNameRe: /\b(?:bones?|veg\s*pack|soup\s*veg|mix\s+fresh)\b/i,
    });
  }
  if (FRESH_PRODUCE_QUERY_RE.test(q)) {
    const prodRe =
      q === 'potatoes' || q === 'potato'
        ? /\bpotato(?:es)?\b/i
        : q === 'apples' || q === 'apple'
          ? /\b(?:apples?|granny\s*smith|golden\s*delicious|pink\s*lady|top\s*red|starking|fuji|royal\s*gala|cripps)\b/i
          : q === 'oranges' || q === 'orange'
            ? /\b(?:oranges?|navel|valencia)\b/i
            : q === 'avocados' || q === 'avocado' || q === 'avos' || q === 'avo'
              ? /\b(?:avocados?|avos?)\b/i
              : new RegExp(`\\b${q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
    return makeSpec(q, ['fresh_produce'], {
      requiredGroups: [prodRe],
      rejectNameRe:
        q === 'potatoes' || q === 'potato'
          ? /\bsweet\s*potato(?:es)?\b/i
          : q === 'oranges' || q === 'orange'
            ? /\b(?:sweet\s*potato(?:es)?|pumpkin)\b/i
            : undefined,
    });
  }
  if (/^tea$/.test(q)) {
    return makeSpec('tea', ['beverage_hot'], {
      requiredGroups: [/\b(?:tea|teabags?|rooibos|five\s*roses|joko|freshpak|laager|lipton|twinings|dilmah|glenor)\b/i],
    });
  }
  if (/^coffee$/.test(q)) {
    return makeSpec('coffee', ['beverage_hot'], {
      requiredGroups: [/\b(?:coffee|nescaf[eé]|ricoffy|frisco|jacobs|douwe|lavazza|illy|kenco)\b/i],
    });
  }
  if (/^creamer$/.test(q)) {
    return makeSpec('creamer', ['creamer'], {
      requiredGroups: [/\b(?:creamer|cremora|ellis\s*brown|creamel|coffee\s*mate)\b/i],
    });
  }
  if (/^(?:coke|coca[- ]?cola)$/.test(q)) {
    return makeSpec('coke', ['beverage_cold'], {
      requiredGroups: [/\b(?:coke|coca[- ]?cola)\b/i],
    });
  }
  if (/^(?:chips?|crisps?)$/.test(q)) {
    return makeSpec('chips', ['snack_confectionery'], {
      requiredGroups: [/\b(?:chips?|crisps?|simba|lay'?s|doritos|niknaks|fritos|pringles|cheetos|flings)\b/i],
      rejectNameRe: /\b(?:choc|chocolate|baking|wood|braai|poker|micro)\b/i,
    });
  }
  if (/^biscuits?$/.test(q)) {
    return makeSpec('biscuits', ['snack_confectionery'], {
      requiredGroups: [/\b(?:biscuits?|cookies?|bakers|tennis|marie|oreo|romany|eet[- ]?sum[- ]?mor|ginger\s*nut|lemon\s*cream|provita|crackers?)\b/i],
    });
  }
  if (/^chocolate$/.test(q)) {
    return makeSpec('chocolate', ['snack_confectionery'], {
      requiredGroups: [/\b(?:choc|chocolate|cadbury|dairy\s*milk|lindt|ferrero|kit\s*kat|bar[- ]?one|lunch\s*bar|tex|aero|whispers|beacon|crunchie|milkybar)\b/i],
      rejectNameRe: /\b(?:milkshake|drinking|hot\s*chocolate|cocoa|cake|muffin|donut|biscuit|cookie|wafer|spread|ice\s*cream|sauce|syrup|pudding|mousse|yoghurt|yogurt|cereal|oats|muesli|granola|protein|whey)\b/i,
    });
  }
  if (/^peanuts?$/.test(q)) {
    return makeSpec('peanuts', ['snack_confectionery'], {
      requiredGroups: [/\bpeanuts?\b/i],
      rejectNameRe: /\b(?:butter|oil|sauce|chocolate|brittle|bar|bars|biscuit|cookie|cake)\b/i,
    });
  }
  if (/^(?:bacon|polony|viennas?|biltong)$/.test(q)) {
    return makeSpec(q, ['deli_meat'], {
      requiredGroups: [new RegExp(`\\b${q}\\b`, 'i')],
    });
  }
  if (RAW_MEAT_QUERY_RE.test(q) && !/\b(?:pie|pies|sauce|spice|soup|noodles?|roll|bun|burger|sandwich)\b/.test(q)) {
    const coreRe =
      /\bboerewors\b/.test(q)
        ? /\b(?:boerewors|braaiwors|wors)\b/i
        : new RegExp(`\\b${q.split(/\s+/)[0]}\\b`, 'i');
    return makeSpec(q, ['meat_raw'], {
      requiredGroups: [coreRe],
      rejectNameRe: /\b(?:polony|vienna|russian|frankfurter|bacon|ham|pate|spread|paste|soya|vegan|mini\s*puffs?|puffs?|fried\s*chicken|rotisserie|robertson'?s?|potty)\b/i,
    });
  }
  if (/^bleach$/.test(q)) {
    return makeSpec('bleach', ['household_nonfood'], {
      requiredGroups: [/\b(?:bleach|jik|domestos)\b/i],
    });
  }
  if (/^toothpaste$/.test(q)) {
    return makeSpec('toothpaste', ['beauty_personal'], {
      requiredGroups: [/\b(?:toothpaste|colgate|aquafresh|sensodyne|oral[- ]?b|close[- ]?up|mentadent|parodontax|pepsodent)\b/i],
      rejectNameRe: /\b(?:toothbrush|floss|mouthwash|rinse|whitening\s*strips?|denture)\b/i,
    });
  }
  if (/^soap$/.test(q)) {
    return makeSpec('soap', ['beauty_personal'], {
      requiredGroups: [/\b(?:soap|lux|dove|protex|lifebuoy|dettol|palmolive|geisha|sunlight\s+(?:bar|bath|soap|green))\b/i],
      rejectNameRe: /\b(?:dishwash|laundry|washing\s*powder|bleach|softener|steel\s*wool|scour)\b/i,
    });
  }
  if (/^shampoo$/.test(q)) {
    return makeSpec('shampoo', ['beauty_personal'], {
      requiredGroups: [/\bshampoo\b/i],
      rejectNameRe: /\b(?:conditioner\s+only|dry\s*shampoo\s+cap)\b/i,
    });
  }
  if (/^deodorant$/.test(q)) {
    return makeSpec('deodorant', ['beauty_personal'], {
      requiredGroups: [/\b(?:deodorant|deo\b|roll[- ]?on|anti[- ]?perspirant|shield|nivea|rexona|dove|axe|old\s*spice|sure|brut|yardley|playboy|playgirl|dawn)\b/i],
      rejectNameRe: /\b(?:room|air\s*freshener|fridge|shoe|foot|carpet|car|toilet|drain|body\s*lotion|shower\s*gel|soap)\b/i,
    });
  }
  if (/^(?:nappies|nappy|diapers?)$/.test(q)) {
    return makeSpec('nappies', ['baby_nappy'], {
      requiredGroups: [/\b(?:nappies|nappy|diapers?|pull[- ]?ups?|pants\b|pampers|huggies|cuddlers)\b/i],
      rejectNameRe: /\b(?:bin|bins|bag|bags|liner|liners|rash|cream|ointment|wipes?|disposal|cassette|refill|adult|incontinence)\b/i,
    });
  }

  return null;
}

/**
 * Hard product-type compatibility gate executed BEFORE word scoring.
 * Ensures wrong-type products (e.g., egg conditioner, cat food chicken,
 * tea face scrub, coffee mugs) can never win a shopping-list match.
 */
export function isProductCompatibleWithQueryType(
  product: IndexedProduct,
  spec: QueryTypeSpec
): boolean {
  const pt = getIndexedProductType(product);
  if (!spec.allowedTypes.has(pt)) return false;

  const name = product.name || '';
  if (spec.rejectNameRe && spec.rejectNameRe.test(name)) return false;

  if (spec.requiredGroups) {
    for (const re of spec.requiredGroups) {
      if (!re.test(name)) return false;
    }
  }
  return true;
}
