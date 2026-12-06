import type {
  CategoryKey,
  ComingSoonShopKey,
  PantryStorage,
  ShopKey,
} from '../types/grocery';

export interface ShopConfig {
  key: ShopKey;
  label: string;
  logo: string;
  url: string;
  color: string;
  limitedSelection?: boolean;
  limitedNote?: string;
}

export const SHOPS: ShopConfig[] = [
  {
    key: 'checkers',
    label: 'Checkers',
    logo: '/store-checkers.png',
    url: 'https://www.checkers.co.za',
    color: '#007B7F',
  },
  {
    key: 'pnp',
    label: 'Pick n Pay',
    logo: '/store-pnp.png',
    url: 'https://www.pnp.co.za',
    color: '#003876',
  },
  {
    key: 'shoprite',
    label: 'Shoprite',
    logo: '/store-shoprite.png',
    url: 'https://www.shoprite.co.za',
    color: '#D9261C',
  },
  {
    key: 'woolworths',
    label: 'Woolworths',
    logo: '/store-woolworths.svg',
    url: 'https://www.woolworths.co.za',
    color: '#18181B',
  },
  {
    key: 'makro',
    label: 'Makro',
    logo: '/store-makro.svg',
    url: 'https://www.makro.co.za',
    color: '#004B93',
  },
  {
    key: 'dischem',
    label: 'Dis-Chem',
    logo: '/store-dischem.svg',
    url: 'https://www.dischem.co.za',
    color: '#007A33',
  },
  {
    key: 'clicks',
    label: 'Clicks',
    logo: '/store-clicks.svg',
    url: 'https://clicks.co.za',
    color: '#11468F',
  },
];

export interface ComingSoonShopConfig {
  key: ComingSoonShopKey;
  label: string;
  shortLabel: string;
  accentColor: string;
  url: string;
}

export const COMING_SOON_SHOPS: ComingSoonShopConfig[] = [
  {
    key: 'spar',
    label: 'SPAR',
    shortLabel: 'SPAR',
    accentColor: '#00843D',
    url: 'https://www.spar.co.za',
  },
  {
    key: 'boxer',
    label: 'Boxer',
    shortLabel: 'BOXER',
    accentColor: '#E30613',
    url: 'https://www.boxer.co.za',
  },
];

export interface CategoryDef {
  key: CategoryKey;
  label: string;
  shortLabel: string;
  regex?: RegExp;
}

export const NON_ALCOHOLIC_BEV_RE =
  /\b(?:ginger\s*beer|ginger-?beer|ginger\s*ale|root\s*beer|birch\s*beer|cream\s*soda|creme\s*soda|non[- ]?alcoholic|alcohol[- ]?free|de[- ]?alcoholi[sz]ed|0[.,]0\s*%|zero\s*alcohol|corona\s*cero)\b/i;

export const MULTI_ALC_BUNDLE_RE =
  /\b(?:lager\s*\/\s*(?:silver\s*\/\s*)?non[- ]?alcoholic|corona\s+extra\s+or\s+cero)\b/i;

export const NON_LIQUOR_CONTEXT_RE =
  /\b(?:vinegar|wine\s*gums?|gums?|chocolate|ice\s*cream|yoghurt|yogurt|cake|fruit\s*cake|biscuits?|cookies?|pudding|tart|sauce|glaze|marinade|chutney|mustard|jelly|sweets|candy|toffee|fudge|turkish\s*delight|deodorant|anti-?perspirant|roll[- ]?on|body\s*spray|lotion|soap|shampoo|conditioner|toilet|tissue|bathroom|perfume|eau\s*de|gift\s*set|sushi|salmon|spice|masala|cough\s*syrup|lozenges)\b/i;

export const CATEGORIES: CategoryDef[] = [
  {key: 'all', label: 'All Aisles', shortLabel: 'All'},
  {
    key: 'produce',
    label: 'Fresh Fruit & Vegetables',
    shortLabel: 'Fruit & Veg',
    regex:
      /\b(apples?|bananas?|oranges?|naartjies?|mandarins?|grapes?|pears?|peaches?|plums?|nectarines?|apricots?|mangoes?|mango|pineapples?|watermelons?|melons?|pawpaws?|papayas?|avocados?|avos?|strawberr(?:y|ies)|blueberr(?:y|ies)|raspberr(?:y|ies)|blackberr(?:y|ies)|kiwis?|figs?|lemons?|limes?|grapefruit|tomatoes?|potatoes?|sweet\s*potato(?:es)?|onions?|spring\s*onions?|carrots?|spinach|lettuce|cabbage|broccoli|cauliflower|cucumber|courgette|peppers?|mushrooms?|pumpkin|butternut|gem\s*squash|sweetcorn|corn\s*cobs?|garlic|beetroot|celery|green\s*beans|chillies|coriander|parsley|salad|veg|vegetables)\b/i,
  },
  {
    key: 'pantry',
    label: 'Food Cupboard',
    shortLabel: 'Food Cupboard',
    regex:
      /\b(maize|ace|iwisa|shibobo|itau|white\s*star|super\s*sun|nyala|pap|samp|rice|tastic|spekko|golden\s*delight|pasta|spaghetti|macaroni|penne|linguine|fusilli|tagliatelle|gnocchi|lasagne|noodles?|2\s*min|2\s*minute|indomie|flour|snowflake|golden\s*cloud|sasko\s*flour|sugar|huletts|selati|illovo|sweetener|canderel|xylitol|erythritol|honey|oil|sunfoil|excella|b-?well|olive\s*oil|beans|koo|chakalaka|relish|bredie|bobotie|all\s*gold|rhodes|gherkins?|cocktail\s*onions?|pickled|miami|buffet|yeast|anchor\s*instant|non-?stick\s*spray|cook\s*'n\s*bake|premix|glutagon|jam|peanut\s*butter|black\s*cat|yum\s*yum|thokoman|marmite|bovril|mayo|mayonnaise|nola|crosse|chutney|mrs\s*balls|mrs\s*h\.?s\.?\s*balls|sauce|soy\s*sauce|pesto|ketchup|salad\s*dressing|dressing|balsamic|spice|masala|robertson|raja|rajah|curry|aromat|knorr|knorrox|benny|royco|stock|soup|vinegar|salt|cerebos|seasoning|peppercorns?|oats|jungle|weet-?bix|corn\s*flakes|cornflakes|all-?bran|bran\s*flakes|otees|bokomo|kellogg'?s|morvite|futurelife|nutrific|muesli|granola|porridge|mabel[ae]|king\s*korn|monati|lentil|chickpea|party\s*cones|custard\s*powder|instant\s*dessert|panna\s*cotta|malva\s*pudding|gelatine|food\s*colouring|syrup|mash\s*potato)\b/i,
  },
  {
    key: 'snacks',
    label: 'Chocolates, Chips & Snacks',
    shortLabel: 'Snacks',
    regex:
      /\b(chips?|crisps|simba|lay'?s|doritos|niknaks|fritos|pringles|stylos|popcorn|pretzel|cracker|provita|tuc|biscuits?|cookies?|wafers?|loacker|shortbread|bakers|tenn[ai]s|marie|oreo|romany|chelsea\s*luxury|de\s*vries|henro|choc|chocolate|cadbury|dairy\s*milk|p\.?s\.?|lunch\s*bar|tex|kit\s*kat|lindt|ferrero|bar[- ]?one|smarties|quality\s*street|celebrations|wawi|merci\b|toffifee|werther'?s|sweets|candy|jelly|gummy|gums?|wine\s*gums?|beacon|maynards|gingerbon|rowntree|pastilles|turkish\s*delight|nougat|sally\s*williams|liquorice|drop\b|mints?|chewing\s*gum|nuts?|peanuts?|cashews?|almonds?|walnuts?|pistachio|macadamia|pecan|raisins?|dried\s*fruit|crispy\s*rings)\b/i,
  },
  {
    key: 'meat',
    label: 'Meat, Poultry & Seafood',
    shortLabel: 'Meat & Fish',
    regex:
      /\b(chicken|breast|thigh|wing|drumstick|leg\s*quarter|soup\s*pack|heads?\s*&\s*feet|liver|gizzard|sizzlers|flatties|beef|steak|chuck|blade|short\s*rib|t-?bone|rump|fillet|mince|boerewors|boer\s*worse?|wors|braaiwors|bangers|sausage|pork|chop|rib|lamb|mutton|venison|ostrich|duck|turkey|luncheon|loaves|corned\s*(?:meat|beef)|cow\s*heels|fish|hake|haddock|salmon|trout|tuna|pilchard|lucky\s*star|sardine|prawns?|calamari|mussels?|seafood|swordfish|burgers?|patty|patties|carpaccio|ready\s*to\s*cook.*curry)\b/i,
  },
  {
    key: 'deli',
    label: 'Deli & Party',
    shortLabel: 'Deli & Party',
    regex:
      /\b(polony|viennas?|russians?|frankfurters?|salami|chorizo|pastrami|pepperoni|biltong|dro[eë]wors|dorswors|drywors|hummus|houmous|tzatziki|guacamole|dip\s*&\s*top|olives|antipasti|pate|paté|sushi|party\s*pack|platter|rotisserie|coleslaw|potato\s*salad|pasta\s*salad|ham\b|gammon|bacon|rasher|eskort)\b/i,
  },
  {
    key: 'bakery',
    label: 'Bakery',
    shortLabel: 'Bakery',
    regex:
      /\b(bread|loaf|albany|sasko|blue\s*ribbon|sunbake|(?:hot\s*dog|burger|bread|ciabatta|dinner|crusty|seeded|garlic|cheese|sub)\s*rolls?|rolls?\s*(?:\d|pack|6s|12s|4s)|buns?|bao|brioche|ciabatta|sourdough|focaccia|croissants?|muffins?|rusks?|ouma|cani\s*rusks|vetkoek|scones?|snowballs?|lamington|milk\s*tart|bagel|wraps?(?!\s*set\s*mousse)|pita|tortilla|roti|crumpet|waffle|cake|cheesecake(?!.*(?:yoghurt|yogurt|ice\s*cream))|donut|doughnut|pie|quiche|tart|stollen|gingerbread\s*man)\b/i,
  },
  {
    key: 'dairy',
    label: 'Milk, Dairy & Eggs',
    shortLabel: 'Dairy & Eggs',
    regex:
      /\b(milk(?!stout|\s*stout)|clover|parmalat|uht|full\s*cream|low\s*fat|skim|eggs?|cheese|cheddar|gouda|mozzarella|feta|cottage|halloumi|haloumi|brie|camembert|ricotta|parmesan|wensleydale|butter(?!\s*(?:chicken|bean|biscuit|shortbread|toffee|flavour))|margarine|fat\s*spread|rama|stork|lurpak|yoghurt|yogurt|dairy\s*(?:snack|blend)|danone|nutriday|amasi|maas|custard|ultramel|ultra\s*mel|cream\b(?!\s*(?:soda|cracker|lotion|cleanser|soap|removal)))\b/i,
  },
  {
    key: 'frozen',
    label: 'Frozen Food',
    shortLabel: 'Frozen Food',
    regex:
      /\b(frozen|ice\s*cream|magnum|cornetto|king\s*cone|ola\b|country\s*fresh|dairymaid|gino\s*ginelli|sorbet|gelato|ice\s*lolly|ice\s*lollies|ice\s*pops?|fruti\s*flow|mccain|nature'?s\s*garden|harvestime|fish\s*fingers|fish\s*cakes|ital\s*pizza|dr\.?\s*oetker|today\s*frozen|puff\s*pastry|samosas?|samoosas?|spring\s*rolls?|crumbed\s*chicken|chicken\s*strips|chicken\s*pops|nuggets?|dine-?in\s*frozen|forage\s*and\s*feast\s*frozen|fry'?s\s*(?:plant-?based|spicy)|ice\s*cubes)\b/i,
  },
  {
    key: 'drinks',
    label: 'Beverages',
    shortLabel: 'Beverages',
    regex:
      /\b(coca[- ]?cola|coke|fanta|sprite|stoney|ginger\s*beer|ginger-?beer|ginger\s*ale|fitch\s*&\s*leedes|spar-?letta|creme?\s*soda|iron\s*brew|pepsi|7up|mirinda|twist|soft\s*drink|powdered\s*drink|appletiser|grapetiser|juice|100%\s*(?:apple|orange|berry|mango|grape|fruit)|nectar|smoothie|ceres|liquifruit|liqui-?fruit|rhodes\s*(?:juice|quality\s*100%)|tropika|oros|brookes|wild\s*island|squash|concentrate|drink-?o-?pop|water|valpre|bona?qua|aquell?[eé]|sparkling|tonic|schweppes|soda\s*water|energy|red\s*bull|monster|switch|score|reboost|dragon|power\s*play|powerade|energade|mageu|mague|madu|number[- ]?1|take\s*5|ice\s*tea|bos\b|kombucha|non[- ]?alcoholic|alcohol[- ]?free|de[- ]?alcoholi[sz]ed|0[.,]0\s*%|zero\s*alcohol|corona\s*cero)\b/i,
  },
  {
    key: 'hot',
    label: 'Coffee, Tea & Hot Drinks',
    shortLabel: 'Hot Drinks',
    regex:
      /\b(coffee|nescaf[eé]|rico?ffy|jacobs|frisco|douwe|espresso|cappuccino|latte|tea|five\s*roses|joko|glen|rooibos|freshpak|laager|lipton|creamer|cremora|ellis\s*brown|cocoa|hot\s*chocolate|milo|horlicks|ovaltine)\b/i,
  },
  {
    key: 'liquor',
    label: 'Liquor Store',
    shortLabel: 'Liquor',
    regex:
      /\b(beer|lager|pilsener|draught|craft\s*beer|ipa|stout|milkstout|milk\s*stout|cider|wine|cuv[eé]e|cinsault|grenache|red\s*blend|steen\b|old\s*vines|sauvignon|cabernet|merlot|shiraz|syrah|pinotage|chenin|chardonnay|pinot\s*noir|moscato|prosecco|champagne|mcc|cap\s*classique|kaapse\s*vonkel|simonsig|pierre\s*jourdan|veuve\s*clicquot|krone|j\.?c\.?\s*le\s*roux|pongr[áa]cz|graham\s*beck|rain\s*dance|chateau\s*del\s*rei|4th\s*street|kanonkop|robertson\s*winery|annabelle|sedgwick|oakridge|drostdy|fat\s*bastard|mo[eë]t|kleine\s*zalze|warwick|vilafont[eé]|boschendal|vergelegen|franschhoek\s*cellars|jakkalsvlei|haute\s*cabri[eè]re|de\s*krans|journey's\s*end|spier|durbanville\s*hills|laborie|jacques\s*mouton|darling\s*cellars|roodeberg|survivor|rupert\s*&\s*rothschild|nederburg|diemersfontein|steenberg|babylonstoren|boplaas|allesverloren|meerlust|van\s*loveren|four\s*cousins|namaqua|tassenberg|cellar\s*cask|two\s*oceans|tall\s*horse|gin|vodka|whisky|whiskey|rum|brandy|cognac|tequila|liqueur|spirit\s*cooler|spirit\s*aperitif|savanna|hunters|hunter'?s|flying\s*fish|brutal\s*fruit|spritzer|kix|breezer|ice\s*tropez|bernini|bella\s*mimosa|castle\s+(?:lager|lite|milk\s*stout|double\s*malt)|black\s*label|carling|heineken|stella\s*artois|corona|amstel|windhoek|strongbow|klipdrift|richelieu|viceroy|kwv|olof|commando|van\s*ryn|captain\s*morgan|bacardi|smirnoff|absolut|russian\s*bear|skyy|gordon|tanqueray|hendrick|old\s*buck|stretton|seagram|belgravia|bombay|jameson|johnnie\s*walker|jack\s*daniel|glenfiddich|glenlivet|singleton|glenmorangie|chivas|monkey\s*shoulder|scottish\s*leader|scottish\s*collie|tullamore|three\s*ships|j&b|bells\b|ballantine|glenbrynth|martell|courvoisier|r[eé]my\s*martin|olmeca|amarula|wild\s*africa|african\s*dew|strawberry\s*lips|cape\s*velvet|j[äa]germeister|springbokkie|sangria|aperol|campari|cape\s*table|simonsvlei)\b/i,
  },
  {
    key: 'baby',
    label: 'Baby',
    shortLabel: 'Baby',
    regex:
      /\b(pampers|huggies|cuddle\s*dry|nappy|nappies|diapers?|baby\s*pants|baby\s*wipes|purity|cerelac|nan\s*(?:1|2|3|optipro)|nankid|nido\b|lactogen|infacare|s-?26|similac|kiddylicious|jolly\s*tots|baby\s*food|baby\s*snack|baby\s*cereal|baby\s*wash|baby\s*lotion|baby\s*oil|baby\s*powder|baby\s*shampoo|baby\s*bag|hey\s*baby|holle\b|aveeno\s*baby|himalaya\s*baby|nu-?baby|tiny\s*tots|snuggle\s*time|snuggletime|little\s*me|burp\s*cloth|bum\s*cream|bepanthen|sudocrem|teething|dummy|pacifier)\b/i,
  },
  {
    key: 'health',
    label: 'Health & Wellness',
    shortLabel: 'Health',
    regex:
      /\b(medirite|w\.?lab|savlon|dettol\s*antiseptic|calpol|panado|disprin|nurofen|ibuprofen|paracetamol|sinulex|linctagon|rehidrat|berocca|slow[- ]?mag|centrum|gaviscon|compral|citro-?soda|grand-?pa|epi-?max|creatine|whey|protein\s*(?:powder|shake|bar)|usn\s*protein|gloot|black\s*bull|nutritech|deep\s*heat|transact|allergex|allerway|hyospasmol|inflamax|adco|coprin|gen-?payne|medazine|allermine|fexogen|nexiflux|omez|pectrolyte|scopex|sinutab|xevolcin|soflax|progast|magasil|quma|painblok|ciplaton|triparc|freshen|mist\s*alba|black\s*forest\s*herbal|l\.?c\.?c|septogard|fair\s*sun|zeptaloz|mentho\s*vapour|benylin|cr[èe]che\s*guard|muthi\s*wenyoni|marshalls|turbovite|bioplus|bayer|zam-?buk|fizz\s*c|clearblue|dutch\s*medicine|mcnab|sela|silverlab|eno\b|rennie|vicks|essentiale|wellvita|vitatech|natura\s*homeopathic|cramp\s*ease|crampEase|tibb|slender\s*you|everysun|sunscreen|spf\s*\d+|plasters|elastoplast|bandage|antiseptic|lozenges|strepsils|cough\s*syrup|electrolytes?|vitamin|multivitamin|probiotic|omega|supplement|iberogast|condoms?|durex|lovers\+|dr\.?\s*lee|lennon\b|antagolin|rychol|zoie\s*health|mighty\s*patch|nicotine\s*pouches)\b|\bvital\b(?!.*\b(?:soy\s*sauce|soya\s*sauce|sauce|rice\s*cakes?|tea)\b)/i,
  },
  {
    key: 'personal',
    label: 'Personal Care & Hygiene',
    shortLabel: 'Personal Care',
    regex:
      /\b(shampoo|conditioner|hair\s*(?:colour|removal|mask|protection|treatment)|ors\b|setting\s*mousse|detangling\s*brush|hairdryer|hair\s*dryer|straightener|hot\s*comb|frula\s*hair|aunt\s*jackie|inecto|dark\s*and\s*lovely|revlon|body\s*wash|shower\s*gel|shower\s*cr[eè]me|foam\s*bath|bubble\s*bath|roll[- ]?on|deodorant|anti-?perspirant|body\s*spray|body\s*mist|perfume|eau\s*de\s*toilette|\bedp\b|\bedt\b|fragrance|rexona|nivea|dove|vaseline|petroleum\s*jelly|dawn|aqueous\s*cream|reitzer|lotion|body\s*cream|face\s*wash|face\s*mask|face\s*polish|facial|cleanser|cleansing|moisturiser|moisturizer|serum|toner|mascara|lipstick|blush|highlighter|eyeshadow|lip\s*mask|cuticle|nail\s*(?:treatment|dryer|set)|toothpaste|colgate|aquafresh|sensodyne|oral[- ]?b|toothbrush|dental\s*floss|dentek|curaprox|mouthwash|listerine|soap|hand\s*wash|handwash|lifebuoy|protex|lux\b|sanex|vinolia|sanitary|pads|pantyliners?|tampons?|always|kotex|libresse|lil-?lets|razor|blades|schick|shave\s*foam|shaving|gillette|garnier|neutrogena|l['’]?or[eé]al|labello|blistex|lip\s*balm|cotton\s*puffs?|cotton\s*buds?|old\s*spice|mitchum|pantene|shower\s*to\s*shower|shield|axe\b|sure\b|brut\s+(?:original|alaska|classic|sport|attraction|cologne|aftershave|deodorant|body\s*spray|roll[- ]?on)|mood\s*for\s*men|mood\s*feeling|mood\s*you\s*shine|mood\s*slay|chanson\s*d'eau|yardley|satiskin|renew|body\s*sure|dettol\s*liquid\s*hand\s*wash|elim\b|skoon\b)\b/i,
  },
  {
    key: 'household',
    label: 'Household & Cleaning',
    shortLabel: 'Cleaning',
    regex:
      /\b(sunlight|omo|skip|surf|maq|ariel|sta[- ]?soft|comfort|fabric\s*softener|fabric\s*conditioner|washing\s*powder|liquid\s*detergent|vanish|dr\.?\s*beckmann|stain\s*remover|handy\s*andy|vim\b|cream\s*cleaner|dishwash(?:ing|er)|finish\s*(?:powerball|quantum|all[- ]in[- ]1)|fairy|jik|bleach|domestos|harpic|mr\s*muscle|mr\.?\s*min|pine\s*gel|floor\s*polish|sunbeam|cobra|braai\s*cleaner|air\s*freshener|room\s*spray|glade|airwick|toilet\s*(?:rolls?|paper|cleaner|brush)|bathroom\s*tissue|twinsaver|baby\s*soft|dinu|snow\s*soft|dreamy|tissues?|facial\s*tissue|paper\s*towel|roller\s*towel|kitchen\s*towel|serviette|glad\b|foil|cling\s*wrap|bin\s*bag|refuse|sponge|scourer|mop|broom|laundry\s*(?:basket|hamper)|clothes\s*horse|doom|raid|mortein|peaceful\s*sleep|insect|cockroach|dyroach|candle|candles|match|lion\s*matches|batter(?:y|ies)|duracell|energizer|bulb)\b/i,
  },
  {
    key: 'pet',
    label: 'Pet Care',
    shortLabel: 'Pet Care',
    regex:
      /\b(dog\s*food|dry\s*dog|wet\s*dog|puppy|cat\s*food|dry\s*cat|wet\s*cat|kitten|pet\s*food|petley'?s|petco|pulvex|im\s*pet|bird\s*seed|rabbit\s*pellets|aquarium|bobtail|montego|husky|pedigree|whiskas|felix|pamper|friskies|alpo|jock|optiwoof|vitagen|dogmor|eukanuba|royal\s*canin|dreamies|cat\s*litter|dog\s*treats|cat\s*treats|pet\s*treats)\b/i,
  },
  {
    key: 'appliances',
    label: 'Home & Appliances',
    shortLabel: 'Appliances',
    regex:
      /\b(air\s*fryer|airfryer|microwave|defy|kelvinator|russell\s*hobbs|philips|kenwood|morphy\s*richards|ottimo|nutribullet|ariete|wahl|xssentials|goldair|home\s*square|soda\s*stream|sodastream|fridge|freezer|washing\s*machine|tumble\s*dryer|(?:mini|electric|built[- ]in)\s*oven|stove|hot\s*plate|kettle|toaster|blender|food\s*processor|carving\s*knife|knife|knives|spoon|ladle|spatula|masher|skimmer|measuring\s*(?:jug|cup)|trivet|thermo\s*(?:flask|jug)|drinking\s*bottle|mixer|pressure\s*cooker|ice\s*maker|fan\b|steam\s*iron|iron\b|vacuum|pot\s*set|stewing\s*set|cookware|bakeware|roaster|casserole|(?:frying|grill|sauce|round|roast|spring\s*form)\s*pan\b|baking\s*(?:tray|mould)|dinner\s*(?:set|starter\s*set|plates?)|side\s*plates?|crockery|glassware|glasses\s*range|decanter|dispenser|dessert\s*bowl|trifle\s*bowl|bowls?\b|mugs?\b|snack\s*jar|storage\s*(?:jar|box)|sweets\s*jar|foodsavers|heavy\s*duty\s*bin|comforter|duvet|pillow|blanket|scatter\s*cushions?|bath\s*(?:towel|sheet)|hand\s*towel|guest\s*towel|face\s*cloth|can\s*opener|stemmed\s*cocktail|hi-?ball|tumbler|ovenware|kitchen\s*aid|christmas\s*tree|baubles|christmas\s*crackers)\b|(?:^|:\s*)platinum\b/i,
  },
  {
    key: 'devices',
    label: 'Electronics & Office',
    shortLabel: 'Tech & Office',
    regex:
      /\b(tv|qled|uhd|oled|hisense|samsung|lg\b|tcl|jvc|skyworth|sinotec|telefunken|sansui|aim\b|honor\s+(?:choice|x\d|t\d|magic|pad|\d+gb)|mobicel|itel|huawei|xiaomi|redmi|nokia|vivo|oppo|stylo|zte|vodacom|telkom|k'?nect|cell\s*c|mtn|data\s*sim|playstation|smartphone|iphone|galaxy|router|wi-?fi|lte|laptop|tablet|soundbar|speaker|earbuds|headphones|powerbank|power\s*bank|travel\s*adaptor|usb\s*.*charger|dash\s*camera|volkano|amplify|supa\s*fly|polartec|loopd|led\s*lights|copper\s*wire\s*led|rotatrim|a4\s*white|copy\s*paper|photocopy\s*paper|report\s*folder|glue\s*stick|staedtler|bostik\s*glue|permanent\s*marker|packaging\s*tape|insulation\s*tape|stationery)\b/i,
  },
  {
    key: 'outdoor',
    label: 'Outdoor & DIY',
    shortLabel: 'Outdoor & DIY',
    regex:
      /\b(braai\s*(?:grid|stand|tool|tongs|lighters?)|mini\s*braai|large\s*braai|lk'?s|bushbaby|charcoal|briquettes|triquettes|etosha|ignite|firelighter|firelighters|weber|gazebo|camping|cooler\s*box|folding\s*chair|weekender\s*chair|metal\s*chair|garden\s*hose|hosepipe|lawnmower|trimmer|ryobi|wolf\s*garden|pool\s*cleaner|rectangular\s*pool|sunclub|intex|chlorine|hth|blu52|engen|motor\s*oil|luggage|suitcase|sunlounger|umbrella\s*stand)\b/i,
  },
  {
    key: 'toys',
    label: 'Toys & Games',
    shortLabel: 'Toys & Games',
    regex:
      /\b(doll|dollhouse|gabby'?s\s*dollhouse|fashion\s*starz|monster\s*high|barbie|lego|hot\s*wheels|plush\s*bear|plush\s*novelty|action\s*figure|nerf|board\s*game|rummikub|jenga|play-?doh|remote\s*control\s*car|friction\s*truck|playset|drone|rattle|stacking\s*.*toy)\b/i,
  },
  {key: 'other', label: 'Other Specials', shortLabel: 'Other'},
];

export const CLASSIFICATION_ORDER: CategoryKey[] = [
  'toys',
  'devices',
  'frozen',
  'outdoor',
  'pet',
  'baby',
  'household',
  'appliances',
  'health',
  'personal',
  'liquor',
  'hot',
  'drinks',
  'bakery',
  'dairy',
  'deli',
  'meat',
  'snacks',
  'pantry',
  'produce',
];

export const AISLE_KEYWORDS: Partial<Record<CategoryKey, RegExp>> = {
  toys: /toy|doll|lego|board game|jenga|playset/i,
  devices: /tv|phone|smartphone|router|tech|earbuds|speaker|stationery|paper/i,
  appliances: /appliance|air fryer|microwave|kettle|fridge|cookware|plate|glassware/i,
  outdoor: /braai stand|charcoal|briquette|camping|gazebo|pool|chlorine/i,
  frozen: /frozen|ice cream|mccain|pizza|fish fingers|samosa/i,
  baby: /baby|nappy|nappies|pampers|huggies|purity|formula|wipes/i,
  pet: /dog|cat|pet food|bobtail|whiskas|husky|montego/i,
  health: /health|medirite|vitamin|panado|medicine|antiseptic|protein|sunscreen/i,
  personal: /shampoo|deodorant|roll[- ]?on|toothpaste|soap|lotion|sanitary|razor/i,
  household: /clean|laundry|detergent|bleach|jik|toilet paper|refuse|foil/i,
  liquor: /alcohol|bottle store|whisky|brandy|vodka|wine|lager|cider/i,
  hot: /coffee|tea|rooibos|mug|cappuccino|hot chocolate/i,
  drinks: /cooldrink|cool drink|ginger beer|ginger ale|juice|soda|water|energy drink|non[- ]?alcoholic/i,
  bakery: /bread|bakery|loaf|croissant|muffin|rusk|cake/i,
  dairy: /dairy|cheese|milk|egg|yoghurt|yogurt|butter|margarine/i,
  deli: /deli|polony|vienna|bacon|salami|biltong|olives|hummus|sushi/i,
  meat: /butcher|meat|chicken|beef|lamb|pork|boerewors|seafood|fish/i,
  snacks: /snack|chocolate|chips|crisps|sweet|biscuit|nuts/i,
  pantry: /cupboard|staple|cooking|rice|maize|pasta|flour|oil|spice|sauce|vinegar/i,
  produce: /fruit|veg|vegetable|produce|apple|banana|tomato|potato|onion|salad/i,
};

export interface QuickPreset {
  id: string;
  label: string;
  text: string;
}

export const QUICK_PRESETS: QuickPreset[] = [
  {
    id: 'r500-month',
    label: 'R500 Month Essentials',
    text: 'maize meal, rice, cooking oil, baked beans, eggs, milk, sugar, chicken, peanut butter, tea, washing powder, toilet paper, soap',
  },
  {
    id: 'weekly-basics',
    label: 'SA Weekly Basics',
    text: 'Albany white bread 700g, 2l milk, 18 eggs, butter, 5kg maize meal, 2kg rice, cooking oil, baked beans, toilet paper',
  },
  {
    id: 'braai-weekend',
    label: 'Weekend Braai',
    text: 'boerewors, chicken portions, pap, chakalaka, tomato, onion, hamburger rolls, potato chips, coca-cola, ice',
  },
  {
    id: 'school-lunch',
    label: 'Lunchbox Pack',
    text: 'brown bread, peanut butter, cheese slices, apples, bananas, yoghurt, juice boxes, provita, biscuits',
  },
  {
    id: 'monthly-clean',
    label: 'Home & Laundry',
    text: '2kg washing powder, sunlight dishwashing liquid, fabric softener, bleach, 18 toilet rolls, toothpaste, bath soap, refuse bags',
  },
];

export interface PantryQuickStaple {
  name: string;
  quantity: string;
  storage: PantryStorage;
}

export const PANTRY_QUICK_STAPLES: PantryQuickStaple[] = [
  {name: 'Ace Maize Meal 2.5kg', quantity: '1/2 bag', storage: 'pantry'},
  {name: 'Tastic Rice 2kg', quantity: '1 kg left', storage: 'pantry'},
  {name: 'Eggs (Large)', quantity: '6 eggs', storage: 'fridge'},
  {name: 'Full Cream Milk', quantity: '1L', storage: 'fridge'},
  {name: 'Albany Brown Bread', quantity: '1/2 loaf', storage: 'pantry'},
  {name: 'Koo Baked Beans 410g', quantity: '2 tins', storage: 'pantry'},
  {name: 'Pilchards in Tomato 400g', quantity: '2 tins', storage: 'pantry'},
  {name: 'Onions & Tomatoes', quantity: '4 each', storage: 'pantry'},
  {name: 'Potatoes', quantity: '1 kg', storage: 'pantry'},
  {name: 'Chicken Portions', quantity: '1 kg', storage: 'freezer'},
  {name: 'Cheddar Cheese', quantity: '250g', storage: 'fridge'},
  {name: 'Spaghetti Pasta 500g', quantity: '1 pack', storage: 'pantry'},
];
