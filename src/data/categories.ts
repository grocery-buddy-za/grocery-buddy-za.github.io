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
    key: 'boxer',
    label: 'Boxer',
    logo: '/store-boxer.svg',
    url: 'https://www.boxer.co.za',
    color: '#E30613',
    limitedSelection: true,
    limitedNote: 'Limited items available right now — more deals will be added soon.',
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
];

export interface CategoryDef {
  key: CategoryKey;
  label: string;
  shortLabel: string;
  regex?: RegExp;
}

export const CATEGORIES: CategoryDef[] = [
  {key: 'all', label: 'All Aisles', shortLabel: 'All'},
  {
    key: 'bakery',
    label: 'Bakery & Bread',
    shortLabel: 'Bakery',
    regex:
      /\b(bread|loaf|albany|sasko|blue ribbon|sunbake|roll|bun|bao|brioche|ciabatta|sourdough|focaccia|hot dog|croissant|muffin|rusk|ouma|vetkoek|scones?|snowballs?|lamington|milk tart|bagel|wrap|pita|tortilla|roti|crumpet|waffle|cake|donut|doughnut|pie|quiche|tart)\b/i,
  },
  {
    key: 'dairy',
    label: 'Dairy, Eggs & Cheese',
    shortLabel: 'Dairy & Eggs',
    regex:
      /\b(milk|clover|parmalat|uht|full cream|low fat|skim|egg|eggs|cheese|cheddar|gouda|mozzarella|feta|cottage|halloumi|haloumi|brie|camembert|ricotta|parmesan|butter|margarine|fat spread|rama|stork|lurpak|yoghurt|yogurt|dairy snack|danone|amasi|maas|custard|ultramel|ultra mel|cream|ice cream|ola|magnum|gino)\b/i,
  },
  {
    key: 'meat',
    label: 'Butchery & Deli',
    shortLabel: 'Meat & Fish',
    regex:
      /\b(chicken|breast|thigh|wing|drumstick|leg quarter|soup pack|heads?\s*&\s*feet|liver|gizzard|sizzlers|flatties|beef|steak|chuck|blade|short rib|t-bone|rump|fillet|mince|boerewors|boer\s*worse?|wors|braaiwors|dro[eë]\s*wors|dorswors|droewors|bangers|sausage|pork|chop|rib|lamb|mutton|venison|ostrich|duck|turkey|bacon|rasher|polony|viennas?|russian|luncheon|loaves|ham|gammon|biltong|fish|hake|haddock|salmon|trout|tuna|pilchard|lucky star|sardine|prawns?|calamari|mussels?|seafood|burger|patty|eskort|salami|chorizo|carpaccio)\b/i,
  },
  {
    key: 'pantry',
    label: 'Pantry & Fresh Produce',
    shortLabel: 'Pantry & Veg',
    regex:
      /\b(maize|ace|iwisa|shibobo|itau|white star|super sun|nyala|pap|samp|rice|tastic|spekko|golden delight|pasta|spaghetti|macaroni|penne|linguine|fusilli|tagliatelle|gnocchi|lasagne|noodle|2 min|indomie|flour|snowflake|golden cloud|sasko flour|sugar|huletts|selati|illovo|oil|sunfoil|excella|b-well|olive|beans|koo|chakalaka|relish|bredie|bobotie|all gold|rhodes|tomato|tomatoes|onion|potato|potatoes|carrot|beetroot|cabbage|spinach|broccoli|cauliflower|lettuce|cucumber|courgette|mushroom|butternut|avocado|avo|apple|banana|orange|naartjie|lemon|lime|grape|pear|berr(?:y|ies)|strawberr(?:y|ies)|blueberr(?:y|ies)|raspberr(?:y|ies)|blackberr(?:y|ies)|mango|pineapple|watermelon|melon|peach|peaches|plum|nectarine|veg|salad|jam|peanut butter|black cat|yum yum|thokoman|marmite|bovril|mayo|mayonnaise|nola|crosse|chutney|mrs balls|mrs h\.?s\.? balls|sauce|pesto|hummus|houmous|ketchup|spice|robertson|raja|rajah|curry|aromat|knorr|knorrox|benny|royco|stock|soup|vinegar|salt|cerebos|oats|jungle|weet-?bix|corn flakes|cornflakes|morvite|futurelife|nutrific|muesli|granola|lentil|chickpea)\b/i,
  },
  {
    key: 'hot',
    label: 'Tea, Coffee & Hot Drinks',
    shortLabel: 'Tea & Coffee',
    regex:
      /\b(coffee|nescaf[eé]|rico?ffy|jacobs|frisco|douwe|espresso|cappuccino|latte|tea|five roses|joko|glen|rooibos|freshpak|laager|lipton|creamer|cremora|ellis brown|cocoa|hot chocolate|milo|horlicks|ovaltine)\b/i,
  },
  {
    key: 'drinks',
    label: 'Cold Drinks & Juice',
    shortLabel: 'Cold Drinks',
    regex:
      /\b(coca[- ]?cola|coke|fanta|sprite|stoney|spar-?letta|creme soda|iron brew|pepsi|7up|mirinda|twist|appletiser|grapetiser|juice|smoothie|ceres|liquifruit|liqui-fruit|rhodes juice|tropika|oros|brookes|wild island|squash|concentrate|water|valpre|bona?qua|aquell?[eé]|sparkling|tonic|schweppes|soda water|energy|red bull|monster|switch|score|reboost|dragon|power play|powerade|energade|mageu|mague|madu|number[- ]?1|take 5|ice tea|bos|kombucha)\b/i,
  },
  {
    key: 'liquor',
    label: 'Beer, Wine & Spirits',
    shortLabel: 'Liquor',
    regex:
      /\b(beer|lager|castle|black label|carling|heineken|stella|amstel|windhoek|flying fish|corona|cider|savanna|hunters|hunter's|strongbow|bernini|brutal fruit|spritzer|kix|breezer|ice tropez|bahama|chillers|belgravia|sangria|wine|sauvignon|merlot|cabernet|shiraz|syrah|chardonnay|chenin|pinotage|pinot noir|moscato|ros[eé]|champagne|prosecco|mcc|cap classique|brut|krone|j\.?c\.? le roux|rain dance|chateau del rei|4th street|kanonkop|robertson winery|annabelle|sedgwick|oakridge|drostdy|fat bastard|mo[eë]t|kleine zalze|warwick|vilafont[eé]|boschendal|vergelegen|franschhoek cellars|jakkalsvlei|haute cabri[eè]re|de krans|journey's end|spier|durbanville hills|laborie|jacques mouton|darling cellars|roodeberg|survivor|rupert & rothschild|nederburg|diemersfontein|pongr[áa]cz|graham beck|steenberg|babylonstoren|boplaas|allesverloren|meerlust|van loveren|vodka|russian bear|smirnoff|skyy|gin|gordon|tanqueray|hendrick|old buck|stretton|seagram|brandy|klipdrift|richelieu|kwv|viceroy|commando|van ryn|cognac|martell|courvoisier|r[eé]my martin|bisquit|honor\s+(?:vs|select|v\.s\.o\.p)|whisky|whiskey|jameson|johnnie walker|bells|jack daniel|glenfiddich|glenlivet|singleton|glenmorangie|chivas|monkey shoulder|scottish leader|scottish collie|tullamore|paddy|j&b|three ships|ballantine|glenbrynth|rum|captain morgan|bacardi|tequila|olmeca|amarula|wild africa|african dew|j[äa]germeister|springbokkie|liqueur)\b/i,
  },
  {
    key: 'snacks',
    label: 'Snacks, Sweets & Biscuits',
    shortLabel: 'Snacks',
    regex:
      /\b(chip|chips|crisps|simba|lay'?s|doritos|niknaks|fritos|pringles|popcorn|pretzel|cracker|provita|tuc|biscuit|shortbread|bakers|tenn[ai]s|marie|oreo|romany|choc|chocolate|cadbury|dairy milk|p\.?s\.?|lunch bar|tex|kit ?kat|lindt|ferrero|bar[- ]?one|smarties|sweet|candy|jelly|gummy|beacon|maynards|mint|gum|nut|peanut|cashew|almond|pistachio|macadamia|pecan|raisin|dried fruit)\b/i,
  },
  {
    key: 'household',
    label: 'Household, Cleaning & Care',
    shortLabel: 'Household',
    regex:
      /\b(medirite|w\.?lab|savlon|dettol|calpol|panado|sinulex|linctagon|rehidrat|berocca|slow[- ]?mag|centrum|gaviscon|compral|citro-?soda|grand-?pa|bepanthen|epi-?max|sanex|mitchum|pantene|listerine|old spice|creatine|protein|gloot|black bull|nutritech|deep heat|transact|allergex|hyospasmol|inflamax|adco|coprin|gen-?payne|medazine|allermine|fexogen|nexiflux|omez|pectrolyte|scopex|sinutab|xevolcin|soflax|progast|magasil|quma|painblok|ciplaton|triparc|freshen|mist alba|black forest herbal|l\.c\.c|septogard|fair sun|zeptaloz|mentho vapour|benylin|cr[èe]che guard|muthi wenyoni|marshalls|turbovite|bioplus|bayer|zam-?buk|fizz c|clearblue|dutch medicine|mcnab|sela|silverlab|eno|rennie|vicks|essentiale|vital|wellvita|everysun|sunscreen|body\s*sure|plasters|snow soft|vanish|mr\.?\s*min|dinu|fairy|sunlight|omo|skip|surf|maq|ariel|sta[- ]?soft|comfort|handy andy|cream cleaner|dishwash|jik|bleach|domestos|harpic|mr muscle|pine gel|floor polish|sunbeam|cobra|air freshener|glade|cockroach|dyroach|toilet|twinsaver|baby soft|dreamy|tissue|tissues|paper towel|roller towel|serviette|glad|foil|cling wrap|bin bag|refuse|sponge|scourer|doom|raid|mortein|peaceful sleep|soap|handwash|hand wash|protex|lifebuoy|lux|dove|nivea|dawn|vaseline|petroleum jelly|aqueous cream|reitzer|garnier|neutrogena|l['’]?or[eé]al|labello|blistex|pantyliners?|sanitary|tampons?|face mask|facial|cleanser|cleansing|moisturiser|moisturizer|face polish|serum|lip balm|cotton puffs?|foam bath|body wash|body cream|body lotion|shower gel|shampoo|conditioner|colgate|aquafresh|sensodyne|toothpaste|toothbrush|deodorant|anti-?perspirant|perfume|eau de toilette|shave foam|roll[- ]?on|playboy|playgirl|shower to shower|shield|rexona|axe|sure|gillette|razor|always|kotex|libresse|lil-lets|pampers|huggies|diapers?|baby pants|nappy|nappies|wipe|wipes|baby food|purity|pet food|dog|cat|whiskas|pedigree|husky|pamper|bobtail|vitagen|candle|match|lion matches|battery|batteries|duracell|energizer|bulb|engen|charcoal|briquettes|triquettes|etosha|ignite|chlorine|hth|blu52|rotatrim|storage box|cooler box|foodsavers|heavy duty bin)\b/i,
  },
  {
    key: 'devices',
    label: 'Appliances & Tech',
    shortLabel: 'Appliances',
    regex:
      /\b(tv|qled|uhd|oled|hisense|samsung|lg|tcl|jvc|skyworth|honor\s+(?:choice|x\d|t\d|magic|pad|\d+gb)|mobicel|itel|huawei|xiaomi|redmi|nokia|vivo|oppo|stylo|zte|vodacom|telkom|k'nect|cell c|mtn|data sim|playstation|smartphone|phone|iphone|galaxy|router|wi-?fi|lte|laptop|tablet|air ?fryer|microwave|defy|kelvinator|russell hobbs|philips|kenwood|morphy richards|ottimo|nutribullet|ariete|wahl|xssentials|goldair|home square|aim|volkano|amplify|polartec|supa fly|loopd|soda\s*stream|sodastream|ryobi|wolf garden|lawnmower|trimmer|pool cleaner|intex|gazebo|camping chair|fridge|freezer|washing machine|dishwasher|oven|mini oven|stove|hot ?plate|kettle|toaster|blender|mixer|pressure cooker|ice maker|fan|iron|vacuum|soundbar|speaker|earbuds|powerbank|dash camera|pot|pan|cookware|stewing set|folding chair|comforter|scale)\b|(?:^|:\s*)platinum\b/i,
  },
  {key: 'other', label: 'Other Specials', shortLabel: 'Other'},
];

export const CLASSIFICATION_ORDER: CategoryKey[] = [
  'devices',
  'liquor',
  'hot',
  'drinks',
  'bakery',
  'dairy',
  'meat',
  'snacks',
  'household',
  'pantry',
];

export const AISLE_KEYWORDS: Partial<Record<CategoryKey, RegExp>> = {
  devices: /tv|appliance|tech|kitchen|air fryer|microwave|fridge|phone/i,
  liquor: /alcohol|bottle store|braai drinks|wine|beer|cider/i,
  hot: /coffee|tea|mug|kettle/i,
  drinks: /cooldrink|cool drink|juice|soda|water|thirst/i,
  bakery: /bread|bakery|breakfast toast|sandwich/i,
  dairy: /dairy|fridge|cheese|milk|egg/i,
  meat: /braai|butcher|meat|poultry|seafood/i,
  snacks: /snack|tuckshop|sweet|treat|padkos/i,
  household: /clean|laundry|bathroom|toilet|baby|pet|hygiene/i,
  pantry: /cupboard|staple|cooking|grain|veggie|fruit|produce/i,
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
