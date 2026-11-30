import {
  AISLE_KEYWORDS,
  CATEGORIES,
  CLASSIFICATION_ORDER,
  MULTI_ALC_BUNDLE_RE,
  NON_ALCOHOLIC_BEV_RE,
  NON_LIQUOR_CONTEXT_RE,
  SHOPS,
} from '../data/categories';
import {formatZar} from './format';
import type {
  CatalogueCategoryChunkPayload,
  CatalogueMeta,
  CatalogueSplitIndexPayload,
  CategoryKey,
  ComboInfo,
  CompactIndexEntry,
  IndexedProduct,
  ListNeed,
  LoyaltyCardKey,
  MultiBuyRule,
  ParsedSize,
  RawCatalogueItem,
  RawCataloguePayload,
  RawCatalogueTuple,
  ShopComparisonRow,
  ShopKey,
  ShopMeta,
  SubstituteSuggestion,
  UnitPriceInfo,
} from '../types/grocery';

export const ALL_LOYALTY_CARDS: LoyaltyCardKey[] = [
  'xtra',
  'smart_shopper',
  'wrewards',
  'boxer',
];

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function storeDefaultCard(store: ShopKey): LoyaltyCardKey | null {
  if (store === 'checkers' || store === 'shoprite') return 'xtra';
  if (store === 'pnp') return 'smart_shopper';
  if (store === 'woolworths') return 'wrewards';
  if (store === 'boxer') return 'boxer';
  return null;
}

export interface GranularAisleRule {
  key: string;
  label: string;
  regex: RegExp;
}

export interface CategoryAisleConfig {
  defaultAisleKey: string;
  defaultAisleLabel: string;
  subAisles: GranularAisleRule[];
}

export interface ProductClassification {
  category: CategoryKey;
  aisleKey: string;
  aisle: string;
}

export const CATEGORY_AISLE_MAP: Record<CategoryKey, CategoryAisleConfig> = {
  all: {
    defaultAisleKey: 'all',
    defaultAisleLabel: 'All Aisles',
    subAisles: [],
  },
  produce: {
    defaultAisleKey: 'produce-general',
    defaultAisleLabel: 'Fresh Fruit & Veg',
    subAisles: [
      {
        key: 'produce-fruit',
        label: 'Fresh Fruit',
        regex:
          /\b(apples?|bananas?|oranges?|naartjies?|mandarins?|grapes?|pears?|peaches?|plums?|nectarines?|apricots?|mangoes?|mango|pineapples?|watermelons?|melons?|pawpaws?|papayas?|avocados?|avos?|strawberr|blueberr|raspberr|blackberr|kiwis?|figs?|lemons?|limes?|grapefruit|fruit)\b/i,
      },
      {
        key: 'produce-veg',
        label: 'Vegetables & Salad',
        regex:
          /\b(potatoes?|sweet\s*potato|onions?|tomatoes?|carrots?|spinach|lettuce|cabbage|broccoli|cauliflower|cucumber|courgette|peppers?|mushrooms?|pumpkin|butternut|gem\s*squash|sweetcorn|garlic|beetroot|celery|green\s*beans|chillies|coriander|parsley|salad|veg|vegetables)\b/i,
      },
    ],
  },
  pantry: {
    defaultAisleKey: 'pantry-cupboard',
    defaultAisleLabel: 'Food Cupboard',
    subAisles: [
      {
        key: 'pantry-staples',
        label: 'Maize, Rice & Pasta',
        regex:
          /\b(maize|ace|iwisa|shibobo|itau|white\s*star|super\s*sun|nyala|pap|samp|rice|tastic|spekko|golden\s*delight|pasta|spaghetti|macaroni|penne|linguine|fusilli|tagliatelle|gnocchi|lasagne|noodles?|2\s*min|indomie|flour|mash\s*potato)\b/i,
      },
      {
        key: 'pantry-oils-sauces',
        label: 'Oils, Vinegars & Sauces',
        regex:
          /\b(oil|sunfoil|excella|b-?well|vinegar|balsamic|mayo|mayonnaise|nola|crosse|chutney|mrs\s*balls|sauce|ketchup|pesto|dressing|relish|bredie|bobotie)\b/i,
      },
      {
        key: 'pantry-spices-soup',
        label: 'Spices, Stocks & Soup',
        regex:
          /\b(spice|masala|robertson|raja|rajah|curry|aromat|knorr|knorrox|benny|royco|stock|soup|salt|cerebos|seasoning|peppercorns?)\b/i,
      },
      {
        key: 'pantry-tinned',
        label: 'Canned & Tinned Food',
        regex:
          /\b(beans|koo|chakalaka|all\s*gold|rhodes|gherkins?|pickled|miami|buffet|lentil|chickpea|syrup)\b/i,
      },
      {
        key: 'pantry-cereal',
        label: 'Cereals & Porridge',
        regex:
          /\b(oats|jungle|weet-?bix|corn\s*flakes|cornflakes|all-?bran|bran\s*flakes|otees|bokomo|kellogg|morvite|futurelife|nutrific|muesli|granola|porridge|mabel[ae]|king\s*korn|monati)\b/i,
      },
      {
        key: 'pantry-baking-spreads',
        label: 'Baking, Sugar & Spreads',
        regex:
          /\b(sugar|huletts|selati|illovo|sweetener|canderel|xylitol|erythritol|honey|jam|peanut\s*butter|black\s*cat|yum\s*yum|thokoman|marmite|bovril|yeast|premix|baking|gelatine|food\s*colouring|custard\s*powder|instant\s*dessert|panna\s*cotta|malva\s*pudding)\b/i,
      },
    ],
  },
  snacks: {
    defaultAisleKey: 'snacks-treats',
    defaultAisleLabel: 'Snacks & Treats',
    subAisles: [
      {
        key: 'snacks-chocolate-sweets',
        label: 'Chocolates & Sweets',
        regex:
          /\b(choc|chocolate|cadbury|dairy\s*milk|lunch\s*bar|tex|kit\s*kat|lindt|ferrero|bar[- ]?one|smarties|quality\s*street|celebrations|merci|toffifee|werther|sweets|candy|jelly|gummy|gums?|wine\s*gums?|beacon|maynards|gingerbon|rowntree|pastilles|turkish\s*delight|nougat|liquorice|drop\b|mints?|chewing\s*gum)\b/i,
      },
      {
        key: 'snacks-chips',
        label: 'Chips, Crisps & Popcorn',
        regex:
          /\b(chips?|crisps|simba|lay'?s|doritos|niknaks|fritos|pringles|stylos|popcorn|pretzel|crispy\s*rings)\b/i,
      },
      {
        key: 'snacks-biscuits',
        label: 'Biscuits & Crackers',
        regex:
          /\b(biscuits?|cookies?|wafers?|loacker|shortbread|bakers|tenn[ai]s|marie|oreo|romany|chelsea|de\s*vries|henro|cracker|provita|tuc)\b/i,
      },
      {
        key: 'snacks-nuts',
        label: 'Nuts & Dried Fruit',
        regex:
          /\b(nuts?|peanuts?|cashews?|almonds?|walnuts?|pistachio|macadamia|pecan|raisins?|dried\s*fruit)\b/i,
      },
    ],
  },
  meat: {
    defaultAisleKey: 'meat-butchery',
    defaultAisleLabel: 'Butchery & Seafood',
    subAisles: [
      {
        key: 'meat-poultry',
        label: 'Chicken & Poultry',
        regex:
          /\b(chicken|breast|thigh|wing|drumstick|leg\s*quarter|soup\s*pack|heads?\s*&\s*feet|liver|gizzard|sizzlers|flatties|duck|turkey)\b/i,
      },
      {
        key: 'meat-wors',
        label: 'Boerewors & Sausages',
        regex: /\b(boerewors|boer\s*worse?|wors|braaiwors|bangers|sausage)\b/i,
      },
      {
        key: 'meat-seafood',
        label: 'Fish & Seafood',
        regex:
          /\b(fish|hake|haddock|salmon|trout|tuna|pilchard|lucky\s*star|sardine|prawns?|calamari|mussels?|seafood|swordfish)\b/i,
      },
      {
        key: 'meat-red',
        label: 'Beef, Lamb & Pork',
        regex:
          /\b(beef|steak|chuck|blade|short\s*rib|t-?bone|rump|fillet|mince|pork|chop|rib|lamb|mutton|venison|ostrich|burgers?|patty|patties|corned\s*(?:meat|beef)|cow\s*heels|luncheon|loaves)\b/i,
      },
    ],
  },
  deli: {
    defaultAisleKey: 'deli-party',
    defaultAisleLabel: 'Deli & Party',
    subAisles: [
      {
        key: 'deli-biltong',
        label: 'Biltong & Droëwors',
        regex: /\b(biltong|dro[eë]wors|dorswors|drywors)\b/i,
      },
      {
        key: 'deli-cold-meats',
        label: 'Cold Meats & Bacon',
        regex:
          /\b(polony|viennas?|russians?|frankfurters?|salami|chorizo|pastrami|pepperoni|ham\b|gammon|bacon|rasher|eskort)\b/i,
      },
      {
        key: 'deli-dips-platters',
        label: 'Dips, Olives & Platters',
        regex:
          /\b(hummus|houmous|tzatziki|guacamole|dip|olives|antipasti|pate|paté|sushi|platter|rotisserie|salad|party)\b/i,
      },
    ],
  },
  bakery: {
    defaultAisleKey: 'bakery-fresh',
    defaultAisleLabel: 'Bakery',
    subAisles: [
      {
        key: 'bakery-bread',
        label: 'Bread, Rolls & Wraps',
        regex:
          /\b(bread|loaf|albany|sasko|blue\s*ribbon|sunbake|rolls?|buns?|bao|brioche|ciabatta|sourdough|focaccia|bagel|wraps?|pita|tortilla|roti|vetkoek)\b/i,
      },
      {
        key: 'bakery-pastries',
        label: 'Rusks, Croissants & Muffins',
        regex:
          /\b(rusks?|ouma|croissants?|muffins?|scones?|donut|doughnut|crumpet|waffle|snowballs?)\b/i,
      },
      {
        key: 'bakery-cakes',
        label: 'Cakes, Pies & Tarts',
        regex:
          /\b(cake|cheesecake|lamington|milk\s*tart|pie|quiche|tart|stollen|gingerbread)\b/i,
      },
    ],
  },
  dairy: {
    defaultAisleKey: 'dairy-chilled',
    defaultAisleLabel: 'Milk, Dairy & Eggs',
    subAisles: [
      {
        key: 'dairy-eggs',
        label: 'Eggs',
        regex: /\beggs?\b/i,
      },
      {
        key: 'dairy-milk',
        label: 'Milk, Amasi & Cream',
        regex:
          /\b(milk|clover|parmalat|uht|full\s*cream|low\s*fat|skim|amasi|maas|cream)\b/i,
      },
      {
        key: 'dairy-cheese',
        label: 'Cheese',
        regex:
          /\b(cheese|cheddar|gouda|mozzarella|feta|cottage|halloumi|haloumi|brie|camembert|ricotta|parmesan|wensleydale)\b/i,
      },
      {
        key: 'dairy-butter',
        label: 'Butter & Margarine',
        regex: /\b(butter|margarine|fat\s*spread|rama|stork|lurpak)\b/i,
      },
      {
        key: 'dairy-yoghurt',
        label: 'Yoghurt & Custard',
        regex:
          /\b(yoghurt|yogurt|dairy\s*(?:snack|blend)|danone|nutriday|custard|ultramel|ultra\s*mel)\b/i,
      },
    ],
  },
  frozen: {
    defaultAisleKey: 'frozen-aisle',
    defaultAisleLabel: 'Frozen Food',
    subAisles: [
      {
        key: 'frozen-ice-cream',
        label: 'Ice Cream & Lollies',
        regex:
          /\b(ice\s*cream|magnum|cornetto|king\s*cone|ola\b|country\s*fresh|dairymaid|gino\s*ginelli|sorbet|gelato|ice\s*loll|ice\s*pops?|fruti\s*flow)\b/i,
      },
      {
        key: 'frozen-veg-chips',
        label: 'Frozen Veg & Chips',
        regex: /\b(mccain|nature'?s\s*garden|harvestime|veg|peas|corn|chips|ice\s*cubes)\b/i,
      },
      {
        key: 'frozen-meals',
        label: 'Pizza, Crumbed & Savoury',
        regex:
          /\b(pizza|dr\.?\s*oetker|fish\s*fingers|fish\s*cakes|pastry|samosas?|samoosas?|spring\s*rolls?|crumbed|strips|pops|nuggets?|plant-?based)\b/i,
      },
    ],
  },
  drinks: {
    defaultAisleKey: 'drinks-cold',
    defaultAisleLabel: 'Beverages',
    subAisles: [
      {
        key: 'drinks-soda',
        label: 'Soft Drinks & Mixers',
        regex:
          /\b(coca[- ]?cola|coke|fanta|sprite|stoney|ginger\s*beer|ginger\s*ale|creme?\s*soda|spar-?letta|iron\s*brew|pepsi|7up|mirinda|twist|soft\s*drink|tonic|schweppes|soda\s*water|fitch|non[- ]?alcoholic|alcohol[- ]?free|0[.,]0\s*%|corona\s*cero)\b/i,
      },
      {
        key: 'drinks-juice',
        label: 'Juice, Squash & Ice Tea',
        regex:
          /\b(juice|nectar|smoothie|ceres|liquifruit|rhodes|tropika|oros|brookes|wild\s*island|squash|concentrate|drink-?o-?pop|powdered\s*drink|appletiser|grapetiser|ice\s*tea|bos\b|kombucha|mageu|mague|dairy\s*blend)\b/i,
      },
      {
        key: 'drinks-water',
        label: 'Still & Sparkling Water',
        regex: /\b(water|valpre|bona?qua|aquell?[eé]|sparkling)\b/i,
      },
      {
        key: 'drinks-energy',
        label: 'Energy & Sports Drinks',
        regex:
          /\b(energy|red\s*bull|monster|switch|score|reboost|dragon|power\s*play|powerade|energade)\b/i,
      },
    ],
  },
  hot: {
    defaultAisleKey: 'hot-drinks',
    defaultAisleLabel: 'Coffee, Tea & Hot Drinks',
    subAisles: [
      {
        key: 'hot-coffee',
        label: 'Coffee & Creamers',
        regex:
          /\b(coffee|nescaf[eé]|rico?ffy|jacobs|frisco|douwe|espresso|cappuccino|latte|creamer|cremora|ellis\s*brown)\b/i,
      },
      {
        key: 'hot-tea',
        label: 'Tea & Rooibos',
        regex: /\b(tea|five\s*roses|joko|glen|rooibos|freshpak|laager|lipton)\b/i,
      },
      {
        key: 'hot-cocoa',
        label: 'Hot Chocolate & Malt',
        regex: /\b(cocoa|hot\s*chocolate|milo|horlicks|ovaltine)\b/i,
      },
    ],
  },
  liquor: {
    defaultAisleKey: 'liquor-store',
    defaultAisleLabel: 'Liquor Store',
    subAisles: [
      {
        key: 'liquor-beer-cider',
        label: 'Beer, Cider & Coolers',
        regex:
          /\b(beer|lager|pilsener|draught|ipa|stout|milkstout|cider|savanna|hunters|flying\s*fish|brutal\s*fruit|spritzer|kix|breezer|castle|black\s*label|carling|heineken|stella|corona|amstel|windhoek|strongbow)\b/i,
      },
      {
        key: 'liquor-wine',
        label: 'Wine & Cap Classique',
        regex:
          /\b(wine|cuv[eé]e|cinsault|grenache|red\s*blend|steen|old\s*vines|sauvignon|cabernet|merlot|shiraz|syrah|pinotage|chenin|chardonnay|pinot|moscato|prosecco|champagne|mcc|cap\s*classique|krone|le\s*roux|pongr|graham\s*beck|drostdy|kanonkop|robertson|spier|boschendal|nederburg|four\s*cousins|namaqua|tassenberg|two\s*oceans|tall\s*horse|bernini|ice\s*tropez)\b/i,
      },
      {
        key: 'liquor-spirits',
        label: 'Spirits & Liqueurs',
        regex:
          /\b(gin|vodka|whisky|whiskey|rum|brandy|cognac|tequila|liqueur|klipdrift|richelieu|viceroy|kwv|olof|captain\s*morgan|bacardi|smirnoff|absolut|russian\s*bear|skyy|gordon|tanqueray|hendrick|jameson|johnnie|jack\s*daniel|glenfiddich|glenlivet|chivas|amarula|j[äa]germeister|aperol|campari)\b/i,
      },
    ],
  },
  baby: {
    defaultAisleKey: 'baby-aisle',
    defaultAisleLabel: 'Baby Care',
    subAisles: [
      {
        key: 'baby-nappies',
        label: 'Nappies & Wipes',
        regex:
          /\b(pampers|huggies|cuddle\s*dry|nappy|nappies|diapers?|baby\s*pants|tiny\s*tots|wipes)\b/i,
      },
      {
        key: 'baby-feeding',
        label: 'Formula & Baby Food',
        regex:
          /\b(purity|cerelac|nan\s*|nankid|nido|lactogen|infacare|s-?26|similac|kiddylicious|hey\s*baby|holle|baby\s*food|baby\s*snack|baby\s*cereal)\b/i,
      },
      {
        key: 'baby-care',
        label: 'Baby Bath, Gear & Skin',
        regex:
          /\b(baby\s*wash|baby\s*lotion|baby\s*oil|baby\s*powder|baby\s*shampoo|aveeno|himalaya|bum\s*cream|bepanthen|sudocrem|teething|dummy|pacifier|snuggle\s*time|snuggletime|little\s*me|burp\s*cloth|baby\s*bag)\b/i,
      },
    ],
  },
  health: {
    defaultAisleKey: 'health-pharmacy',
    defaultAisleLabel: 'Health & Wellness',
    subAisles: [
      {
        key: 'health-meds',
        label: 'Pain, Cold & Relief',
        regex:
          /\b(medirite|panado|disprin|nurofen|ibuprofen|paracetamol|sinulex|linctagon|calpol|benylin|vicks|compral|grand-?pa|allergex|allerway|gaviscon|eno|rennie|cough|lozenges|strepsils|lennon|deep\s*heat|transact)\b/i,
      },
      {
        key: 'health-vitamins',
        label: 'Vitamins & Supplements',
        regex:
          /\b(berocca|slow[- ]?mag|centrum|vitamin|multivitamin|probiotic|omega|supplement|whey|creatine|protein|usn|gloot|electrolytes?|rehidrat|bioplus|turbovite|antagolin|rychol|zoie\s*health)\b/i,
      },
      {
        key: 'health-firstaid',
        label: 'First Aid & Suncare',
        regex:
          /\b(savlon|dettol|plasters|elastoplast|bandage|antiseptic|zam-?buk|sunscreen|spf|everysun|condoms?|durex|lovers\+|mighty\s*patch)\b/i,
      },
    ],
  },
  personal: {
    defaultAisleKey: 'personal-care',
    defaultAisleLabel: 'Personal Care & Beauty',
    subAisles: [
      {
        key: 'personal-hair',
        label: 'Hair Care & Styling',
        regex:
          /\b(shampoo|conditioner|hair|pantene|inecto|dark\s*and\s*lovely|ors\b|setting\s*mousse|detangling|hairdryer|straightener|hot\s*comb|frula|aunt\s*jackie)\b/i,
      },
      {
        key: 'personal-oral',
        label: 'Oral Care',
        regex:
          /\b(toothpaste|colgate|aquafresh|sensodyne|oral[- ]?b|toothbrush|dental|curaprox|mouthwash|listerine)\b/i,
      },
      {
        key: 'personal-deodorant',
        label: 'Deodorants & Fragrances',
        regex:
          /\b(roll[- ]?on|deodorant|anti-?perspirant|body\s*spray|body\s*mist|perfume|eau\s*de|\bedp\b|\bedt\b|fragrance|rexona|shield|axe\b|old\s*spice|mitchum|brut\b|mood\s*|chanson)\b/i,
      },
      {
        key: 'personal-skincare',
        label: 'Bath, Skincare & Makeup',
        regex:
          /\b(body\s*wash|shower\s*gel|shower\s*cr[eè]me|foam\s*bath|bubble\s*bath|soap|hand\s*wash|handwash|lifebuoy|protex|lux\b|vinolia|satiskin|nivea|dove|vaseline|dawn|aqueous|lotion|moistur|face|facial|cleanser|serum|toner|mascara|lipstick|blush|highlighter|eyeshadow|lip\s*balm|lip\s*mask|cuticle|nail|skoon|elim)\b/i,
      },
      {
        key: 'personal-shaving-sanitary',
        label: 'Shaving & Sanitary',
        regex:
          /\b(sanitary|pads|pantyliner|tampons?|always|kotex|libresse|lil-?lets|razor|blades|schick|shave|shaving|gillette|hair\s*removal)\b/i,
      },
    ],
  },
  household: {
    defaultAisleKey: 'household-cleaning',
    defaultAisleLabel: 'Household & Cleaning',
    subAisles: [
      {
        key: 'household-laundry',
        label: 'Laundry & Stain Care',
        regex:
          /\b(omo|skip|surf|maq|ariel|sta[- ]?soft|comfort|softener|washing\s*powder|liquid\s*detergent|vanish|dr\.?\s*beckmann|stain\s*remover|laundry|clothes\s*horse)\b/i,
      },
      {
        key: 'household-cleaners',
        label: 'Dishwashing & Cleaners',
        regex:
          /\b(sunlight|dishwash|finish|fairy|handy\s*andy|vim\b|jik|bleach|domestos|harpic|mr\s*muscle|mr\.?\s*min|pine\s*gel|floor\s*polish|cleaner|glade|airwick|air\s*freshener|room\s*spray)\b/i,
      },
      {
        key: 'household-paper-wrap',
        label: 'Toilet Paper, Foil & Bags',
        regex:
          /\b(toilet|bathroom\s*tissue|twinsaver|baby\s*soft|dinu|snow\s*soft|tissue|paper\s*towel|roller\s*towel|serviette|foil|cling\s*wrap|glad\b|bin\s*bag|refuse)\b/i,
      },
      {
        key: 'household-pest-utility',
        label: 'Pest Control & Batteries',
        regex:
          /\b(doom|raid|mortein|peaceful\s*sleep|insect|cockroach|dyroach|candles?|match|batter|duracell|energizer|bulb|sponge|scourer|mop|broom)\b/i,
      },
    ],
  },
  pet: {
    defaultAisleKey: 'pet-care',
    defaultAisleLabel: 'Pet Care',
    subAisles: [
      {
        key: 'pet-dog',
        label: 'Dog Food & Care',
        regex:
          /\b(dog|puppy|bobtail|montego|husky|pedigree|alpo|jock|optiwoof|dogmor)\b/i,
      },
      {
        key: 'pet-cat',
        label: 'Cat Food & Litter',
        regex:
          /\b(cat|kitten|kitty|whiskas|felix|pamper|friskies|dreamies|cat\s*litter)\b/i,
      },
      {
        key: 'pet-small',
        label: 'Birds, Fish & Small Pets',
        regex: /\b(bird|rabbit|aquarium|pellets|seed)\b/i,
      },
    ],
  },
  appliances: {
    defaultAisleKey: 'appliances-home',
    defaultAisleLabel: 'Home & Appliances',
    subAisles: [
      {
        key: 'appliances-kitchen',
        label: 'Kitchen Appliances',
        regex:
          /\b(air\s*fryer|airfryer|microwave|defy|kelvinator|russell\s*hobbs|philips|kenwood|nutribullet|soda\s*stream|fridge|freezer|washing\s*machine|tumble\s*dryer|oven|stove|kettle|toaster|blender|mixer|pressure\s*cooker|ice\s*maker)\b/i,
      },
      {
        key: 'appliances-cookware',
        label: 'Cookware, Mugs & Dining',
        regex:
          /\b(pot\s*set|cookware|bakeware|pan\b|casserole|roaster|dinner|plate|crockery|glassware|bowl|mugs?|knife|knives|spoon|ladle|spatula|masher|skimmer|measuring|trivet|jar|foodsavers|tumbler|flask|bottle)\b/i,
      },
      {
        key: 'appliances-home-linen',
        label: 'Towels, Bedding & Home',
        regex:
          /\b(comforter|duvet|pillow|blanket|cushion|towel|bath\s*sheet|face\s*cloth|iron\b|vacuum|fan\b|christmas)\b/i,
      },
    ],
  },
  devices: {
    defaultAisleKey: 'devices-tech',
    defaultAisleLabel: 'Electronics & Office',
    subAisles: [
      {
        key: 'devices-tv-audio',
        label: 'TVs, Audio & Gaming',
        regex:
          /\b(tv|qled|uhd|oled|hisense|samsung|lg\b|tcl|jvc|skyworth|sinotec|telefunken|sansui|soundbar|speaker|earbuds|headphones|playstation)\b/i,
      },
      {
        key: 'devices-mobile-power',
        label: 'Phones, Tablets & Power',
        regex:
          /\b(honor|mobicel|itel|huawei|xiaomi|redmi|nokia|vivo|oppo|iphone|galaxy|smartphone|tablet|laptop|router|wi-?fi|lte|vodacom|telkom|mtn|sim|power\s*bank|powerbank|adaptor|charger|camera)\b/i,
      },
      {
        key: 'devices-stationery',
        label: 'Paper & Stationery',
        regex:
          /\b(rotatrim|a4|copy\s*paper|photocopy|folder|glue|staedtler|bostik|marker|tape|stationery)\b/i,
      },
    ],
  },
  outdoor: {
    defaultAisleKey: 'outdoor-diy',
    defaultAisleLabel: 'Outdoor & DIY',
    subAisles: [
      {
        key: 'outdoor-braai',
        label: 'Braai & Charcoal',
        regex:
          /\b(braai|charcoal|briquettes|triquettes|firelighter|ignite|weber|lk'?s)\b/i,
      },
      {
        key: 'outdoor-garden-pool',
        label: 'Camping, Garden & Pool',
        regex:
          /\b(gazebo|camping|cooler|chair|hose|lawnmower|trimmer|pool|chlorine|hth|blu52|luggage|suitcase|motor\s*oil)\b/i,
      },
    ],
  },
  toys: {
    defaultAisleKey: 'toys-games',
    defaultAisleLabel: 'Toys & Games',
    subAisles: [
      {
        key: 'toys-dolls-playsets',
        label: 'Dolls, Plush & Playsets',
        regex: /\b(doll|barbie|lego|plush|nerf|hot\s*wheels|playset|rattle)\b/i,
      },
      {
        key: 'toys-games-rc',
        label: 'Board Games & RC Toys',
        regex: /\b(board\s*game|rummikub|jenga|play-?doh|remote\s*control|drone)\b/i,
      },
    ],
  },
  other: {
    defaultAisleKey: 'other-general',
    defaultAisleLabel: 'General Specials',
    subAisles: [],
  },
};

export function getAisleForCategory(
  name: string,
  category: CategoryKey
): {aisleKey: string; aisle: string} {
  const config = CATEGORY_AISLE_MAP[category] || CATEGORY_AISLE_MAP.other;
  for (const sub of config.subAisles) {
    if (sub.regex.test(name)) {
      return {aisleKey: sub.key, aisle: sub.label};
    }
  }
  return {
    aisleKey: config.defaultAisleKey,
    aisle: config.defaultAisleLabel,
  };
}

export function getGranularAislesForCategory(
  category: CategoryKey
): Array<{key: string; label: string}> {
  const config = CATEGORY_AISLE_MAP[category];
  if (!config || config.subAisles.length === 0) return [];
  return config.subAisles.map((s) => ({key: s.key, label: s.label}));
}

export function classifyProduct(name: string): CategoryKey;
export function classifyProduct(
  name: string,
  options: {includeAisle: true}
): ProductClassification;
export function classifyProduct(
  name: string,
  options?: {includeAisle?: boolean}
): CategoryKey | ProductClassification {
  let detected: CategoryKey = 'other';
  for (const key of CLASSIFICATION_ORDER) {
    if (key === 'liquor') {
      if (NON_LIQUOR_CONTEXT_RE.test(name)) continue;
      if (NON_ALCOHOLIC_BEV_RE.test(name) && !MULTI_ALC_BUNDLE_RE.test(name)) {
        continue;
      }
    }
    const def = CATEGORIES.find((c) => c.key === key);
    if (def?.regex && def.regex.test(name)) {
      detected = key;
      break;
    }
  }

  if (options?.includeAisle) {
    const {aisleKey, aisle} = getAisleForCategory(name, detected);
    return {
      category: detected,
      aisleKey,
      aisle,
    };
  }

  return detected;
}

export function normalizeProductKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/\b(?:buy(?:\s+any)?\s+\d+|pack\s+of\s+\d+|combo|special)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .slice(0, 6)
    .join('-');
}

export function parseSize(name: string): ParsedSize | null {
  const m = name.match(
    /(?:(\d+)\s*[x×]\s*)?(\d+(?:[.,]\d+)?)\s*(kg|g|ml|l|ℓ)\b/i
  );
  if (!m) return null;
  const packCount = m[1] ? Number(m[1]) : undefined;
  const v = parseFloat(m[2].replace(',', '.')) * (packCount || 1);
  const u = m[3].toLowerCase().replace('ℓ', 'l');
  return {
    base: u === 'kg' || u === 'l' ? v * 1000 : v,
    vol: u === 'ml' || u === 'l',
    ...(packCount && packCount > 1 ? {packCount} : {}),
  };
}

function isMultiItemBundle(name: string, comboNote = ''): boolean {
  if (/\b(?:all\s+\d+|both|hamper)\b/i.test(name)) return true;
  if (/^(?:staples|fruit|veg|braai|breakfast)\s+combo:/i.test(name)) return true;
  if (/\s\+\s/.test(name) && !/\(buy\s*(?:any\s*)?\d+\)/i.test(name)) return true;
  if (/buy all per combo/i.test(comboNote)) return true;
  return false;
}

function normalizeRawItem(entry: RawCatalogueItem | RawCatalogueTuple): RawCatalogueItem {
  if (Array.isArray(entry)) {
    const [name, price, packQty, singleEst, image] = entry;
    return {
      name: String(name || ''),
      price: Number(price) || 0,
      image: typeof image === 'string' && image.trim() ? image.trim() : undefined,
      combo:
        packQty && packQty > 1
          ? {
              packQty: Number(packQty),
              singleEst: singleEst ? Number(singleEst) : undefined,
            }
          : undefined,
    };
  }
  const withSnake = entry as RawCatalogueItem & {card_price?: number};
  const cardPrice =
    typeof withSnake.cardPrice === 'number'
      ? withSnake.cardPrice
      : typeof withSnake.card_price === 'number'
        ? withSnake.card_price
        : undefined;
  return {
    ...entry,
    cardPrice,
  };
}

export function deriveMultiBuy(item: {
  name: string;
  price: number;
  combo?: RawCatalogueItem['combo'];
  multiBuy?: MultiBuyRule | null;
}): MultiBuyRule | null {
  const price = Number(item.price) || 0;
  if (item.multiBuy && item.multiBuy.qty > 1) {
    return item.multiBuy;
  }
  const name = String(item.name || '');
  const note = String(item.combo?.note || '');
  if (isMultiItemBundle(name, note)) return null;

  let qty =
    item.combo?.packQty && item.combo.packQty > 1
      ? Number(item.combo.packQty)
      : 0;
  if (!qty) {
    const m = name.match(/\b(?:buy(?:\s+any)?|any)\s+(\d+)\b/i);
    if (m && Number(m[1]) > 1) qty = Number(m[1]);
  }
  if (qty <= 1) return null;

  const isExplicitSameItemMultiBuy =
    /\b(?:buy(?:\s+any)?\s+\d+|any\s+\d+\s+for|\d+\s+for\s+r)/i.test(name) ||
    /\b(?:buy\s+any\s+\d+|\d+\s+for\s+r)/i.test(note);
  if (!isExplicitSameItemMultiBuy && !item.combo?.singleEst) {
    return null;
  }

  let singlePrice = 0;
  const noteSingle = note.match(
    /vs\s*~?\s*R?\s*(\d+(?:[.,]\d+)?)\s*(?:each|single)/i
  );
  if (noteSingle) {
    singlePrice = parseFloat(noteSingle[1].replace(',', '.'));
  } else if (item.combo?.singleEst && item.combo.singleEst > price) {
    singlePrice = round2(Number(item.combo.singleEst) / qty);
  } else {
    singlePrice = round2((price * 1.18) / qty);
  }

  return {
    qty,
    bundlePrice: round2(price),
    singlePrice: round2(Math.max(singlePrice, price / qty)),
    ...(note ? {note} : {}),
  };
}

export function computeUnitPrice(
  name: string,
  price: number,
  cardPrice: number,
  size: ParsedSize | null,
  multiBuy: MultiBuyRule | null,
  packCount: number | null
): UnitPriceInfo | null {
  if (price <= 0) return null;

  if (size && size.base > 0) {
    // If price is a multi-buy bundle for single-pack items (e.g. "Coca-Cola 2L (Buy 2)" R44), scale base by multiBuy.qty
    const totalBase =
      multiBuy && multiBuy.qty > 1 && !(size.packCount && size.packCount > 1)
        ? size.base * multiBuy.qty
        : size.base;
    const per100Div = totalBase / 100;
    if (per100Div <= 0) return null;
    const unitCost = round2(price / per100Div);
    const cardUnitCost = round2((cardPrice || price) / per100Div);
    const metric = size.vol ? '100ml' : '100g';
    return {
      unitKind: size.vol ? 'volume' : 'mass',
      unitMetric: metric,
      totalQuantity: totalBase,
      unitCost,
      cardUnitCost,
      display: `${formatZar(unitCost)} / ${metric}`,
    };
  }

  const count =
    multiBuy && multiBuy.qty > 1
      ? multiBuy.qty
      : packCount && packCount > 1
        ? packCount
        : /\b(?:each|loaf|tub|tin|jar|bottle|pack)\b/i.test(name)
          ? 1
          : 0;
  if (count > 0) {
    const unitCost = round2(price / count);
    const cardUnitCost = round2((cardPrice || price) / count);
    return {
      unitKind: 'count',
      unitMetric: 'item',
      totalQuantity: count,
      unitCost,
      cardUnitCost,
      display: `${formatZar(unitCost)} / item`,
    };
  }

  return null;
}

export function getEffectivePrice(
  product: IndexedProduct,
  ownedCards: LoyaltyCardKey[] = ALL_LOYALTY_CARDS
): number {
  if (!product.card) {
    return Math.min(product.price, product.cardPrice || product.price);
  }
  if (ownedCards.includes(product.card)) {
    return product.cardPrice || product.price;
  }
  return product.price;
}

export function getEffectiveUnitCost(
  product: IndexedProduct,
  ownedCards: LoyaltyCardKey[] = ALL_LOYALTY_CARDS
): number {
  if (product.unitPrice) {
    const qualifies = !product.card || ownedCards.includes(product.card);
    return qualifies
      ? product.unitPrice.cardUnitCost
      : product.unitPrice.unitCost;
  }
  return getEffectivePrice(product, ownedCards);
}

export function formatEffectiveUnitPrice(
  product: IndexedProduct,
  ownedCards: LoyaltyCardKey[] = ALL_LOYALTY_CARDS
): string {
  if (product.unitPrice) {
    const unitCost = getEffectiveUnitCost(product, ownedCards);
    return `${formatZar(unitCost)} / ${product.unitPrice.unitMetric}`;
  }
  return product.unitDisplay || '';
}

export function computeProductCostForQty(
  product: IndexedProduct,
  qty: number,
  ownedCards: LoyaltyCardKey[] = ALL_LOYALTY_CARDS
): {
  cost: number;
  cardSaved: number;
  potentialCardSaving: number;
  multiBuyApplied: boolean;
} {
  const q = Math.max(0, Math.floor(qty || 0));
  if (q === 0) {
    return {cost: 0, cardSaved: 0, potentialCardSaving: 0, multiBuyApplied: false};
  }

  const qualifies = !product.card || ownedCards.includes(product.card);
  const effSingle = getEffectivePrice(product, ownedCards);
  const shelfSingle = product.price;

  if (product.multiBuy && product.multiBuy.qty > 1) {
    const rule = product.multiBuy;
    const bundlePrice =
      qualifies && product.cardPrice > 0 && product.cardPrice < rule.bundlePrice
        ? product.cardPrice
        : rule.bundlePrice;
    const single = rule.singlePrice > 0 ? rule.singlePrice : shelfSingle;

    if (qualifies) {
      const bundles = Math.floor(q / rule.qty);
      const rem = q % rule.qty;
      const cost = round2(bundles * bundlePrice + rem * single);
      const noCardCost = round2(q * single);
      const cardSaved = product.card
        ? Math.max(0, round2(noCardCost - cost))
        : Math.max(0, round2(q * single - cost));
      return {
        cost,
        cardSaved,
        potentialCardSaving: 0,
        multiBuyApplied: bundles > 0,
      };
    } else {
      // Shopper lacks required loyalty card: cannot claim multi-buy bundle discount
      const cost = round2(q * single);
      const bundles = Math.floor(q / rule.qty);
      const rem = q % rule.qty;
      const withCardCost = round2(bundles * bundlePrice + rem * single);
      return {
        cost,
        cardSaved: 0,
        potentialCardSaving: Math.max(0, round2(cost - withCardCost)),
        multiBuyApplied: false,
      };
    }
  }

  const cost = round2(effSingle * q);
  const noCardCost = round2(shelfSingle * q);
  const cardSaved = product.card && qualifies ? Math.max(0, round2(noCardCost - cost)) : 0;
  const potentialCardSaving =
    product.card && !qualifies
      ? Math.max(0, round2(cost - round2((product.cardPrice || shelfSingle) * q)))
      : 0;

  return {
    cost,
    cardSaved,
    potentialCardSaving,
    multiBuyApplied: false,
  };
}

export function computeComboInfo(item: RawCatalogueItem): ComboInfo {
  const price = Number(item.price) || 0;
  if (item.combo && item.combo.packQty > 1) {
    const qty = item.combo.packQty;
    const singleEst = Number(item.combo.singleEst) || price * 1.18;
    const saving = Math.round((singleEst - price) * 100) / 100;
    const unitPrice = price / qty;
    return {
      isCombo: true,
      packQty: qty,
      unitPrice,
      saving,
      bestChoice: saving > 0 ? 'combo' : 'single',
      badgeText: saving > 0 ? `Saves ${formatZar(saving)}` : `Combo (${qty}x)`,
      detailText:
        item.combo.note ||
        `${qty} items for ${formatZar(price)} (${formatZar(unitPrice)} each)`,
    };
  }
  const m = item.name.match(/\b(?:buy(?:\s+any)?|pack\s+of)\s+(\d+)\b/i);
  if (m && Number(m[1]) > 1) {
    const qty = Number(m[1]);
    const estSingle = (price * 1.18) / qty;
    const saving = Math.round((estSingle * qty - price) * 100) / 100;
    return {
      isCombo: true,
      packQty: qty,
      unitPrice: price / qty,
      saving,
      bestChoice: saving > 0 ? 'combo' : 'single',
      badgeText:
        saving > 0 ? `Saves ~${formatZar(saving)}` : `Multi-buy (${qty}x)`,
      detailText: `${qty} for ${formatZar(price)} (${formatZar(price / qty)} each)`,
    };
  }
  return {
    isCombo: false,
    packQty: 1,
    unitPrice: price,
    saving: 0,
    bestChoice: 'single',
    badgeText: '',
    detailText: '',
  };
}

export function indexCatalogue(
  payload: RawCataloguePayload,
  source: CatalogueMeta['source'],
  lastSyncedAt = Date.now()
): {products: IndexedProduct[]; meta: CatalogueMeta} {
  const products: IndexedProduct[] = [];
  const shopMetas = {} as Record<ShopKey, ShopMeta>;

  for (const shop of SHOPS) {
    const rawShop = payload.shops?.[shop.key];
    const items = Array.isArray(rawShop?.items) ? rawShop.items : [];
    shopMetas[shop.key] = {
      validFrom: rawShop?.validFrom || '',
      validUntil: rawShop?.validUntil || '',
      itemCount: items.length,
    };

    items.forEach((rawEntry, idx) => {
      const item = normalizeRawItem(rawEntry);
      const price = Number(item.price) || 0;
      if (!item.name || price <= 0) return;
      const size = parseSize(item.name);
      const combo = computeComboInfo(item);
      const multiBuy = deriveMultiBuy({...item, price});
      const cardPrice =
        typeof item.cardPrice === 'number' && item.cardPrice > 0
          ? item.cardPrice
          : price;
      const card = item.card ?? (cardPrice < price ? storeDefaultCard(shop.key) : null);
      const packCount = parsePackCount(item.name);
      const unitPrice = computeUnitPrice(
        item.name,
        price,
        cardPrice,
        size,
        multiBuy,
        packCount
      );
      const unitDisplay = unitPrice?.display || '';
      const classified = classifyProduct(item.name, {includeAisle: true});
      products.push({
        id: `${shop.key}-${idx}`,
        name: item.name,
        lowerName: item.name.toLowerCase(),
        normalizedKey: normalizeProductKey(item.name),
        price,
        cardPrice,
        card,
        store: shop.key,
        category: classified.category,
        aisleKey: classified.aisleKey,
        aisle: classified.aisle,
        size,
        combo,
        multiBuy,
        unitPrice,
        unitDisplay,
        eans: item.eans,
        url: item.url || shop.url,
        image: item.image,
      });
    });
  }

  return {
    products,
    meta: {
      updated: payload.updated || '',
      lastSyncedAt,
      source,
      shops: shopMetas,
    },
  };
}

function hydrateCompactEntry(entry: CompactIndexEntry): IndexedProduct {
  const shopInfo = SHOPS.find((s) => s.key === entry.store);
  const price = Number(entry.price) || 0;
  const cardPrice =
    typeof entry.cardPrice === 'number' && entry.cardPrice > 0
      ? entry.cardPrice
      : price;
  const card =
    entry.card ?? (cardPrice < price ? storeDefaultCard(entry.store) : null);
  const size = parseSize(entry.name);
  const multiBuy = entry.multiBuy ?? null;
  const packCount = parsePackCount(entry.name);
  const combo = computeComboInfo({
    name: entry.name,
    price,
    multiBuy: multiBuy ?? undefined,
    combo: multiBuy
      ? {
          packQty: multiBuy.qty,
          singleEst: round2(multiBuy.singlePrice * multiBuy.qty),
          note: entry.comboNote || multiBuy.note,
        }
      : undefined,
  });
  const unitPrice = computeUnitPrice(
    entry.name,
    price,
    cardPrice,
    size,
    multiBuy,
    packCount
  );
  const classified = classifyProduct(entry.name, {includeAisle: true});
  const resolvedCategory =
    classified.category !== 'other' ? classified.category : entry.category;
  const resolvedAisle =
    classified.category === resolvedCategory
      ? {aisleKey: classified.aisleKey, aisle: classified.aisle}
      : getAisleForCategory(entry.name, resolvedCategory);

  return {
    id: entry.id,
    name: entry.name,
    lowerName: entry.name.toLowerCase(),
    normalizedKey: normalizeProductKey(entry.name),
    price,
    cardPrice,
    card,
    store: entry.store,
    category: resolvedCategory,
    aisleKey: entry.aisleKey || resolvedAisle.aisleKey,
    aisle: entry.aisle || resolvedAisle.aisle,
    size,
    combo,
    multiBuy,
    unitPrice,
    unitDisplay: unitPrice?.display || '',
    eans: entry.eans,
    url: entry.url || shopInfo?.url || 'https://www.grocerybuddyza.co.za/',
    image: entry.image,
  };
}

export function indexSplitCatalogue(
  payload: CatalogueSplitIndexPayload,
  source: CatalogueMeta['source'],
  lastSyncedAt = Date.now()
): {products: IndexedProduct[]; meta: CatalogueMeta} {
  const products = (payload.items || [])
    .filter((entry) => entry && entry.name && Number(entry.price) > 0)
    .map(hydrateCompactEntry);

  return {
    products,
    meta: {
      updated: payload.updated || '',
      lastSyncedAt,
      source,
      shops: payload.shops,
    },
  };
}

export function mergeCategoryChunk(
  existing: IndexedProduct[],
  chunk: CatalogueCategoryChunkPayload
): IndexedProduct[] {
  const byId = new Map<string, IndexedProduct>();
  for (const item of chunk.items || []) {
    if (item && item.id && item.name && Number(item.price) > 0) {
      byId.set(item.id, hydrateCompactEntry(item));
    }
  }
  return existing.map((item) => {
    const rich = byId.get(item.id);
    if (!rich) return item;
    return {
      ...item,
      aisleKey: rich.aisleKey || item.aisleKey,
      aisle: rich.aisle || item.aisle,
      image: rich.image || item.image,
      url: rich.url || item.url,
      multiBuy: rich.multiBuy ?? item.multiBuy,
      combo: rich.combo.isCombo ? rich.combo : item.combo,
      eans: rich.eans || item.eans,
    };
  });
}

const TOKEN_SYNONYMS: Record<string, string[]> = {
  boerewors: ['boerewors', 'boerwors', 'boer wors', 'braaiwors'],
  wors: ['wors', 'boerewors', 'braaiwors'],
  droewors: ['droewors', 'droëwors', 'droe wors', 'dorswors'],
  chakalaka: ['chakalaka', 'chaka laka'],
};

const wordReCache = new Map<string, RegExp>();
function wordRe(token: string): RegExp {
  let cached = wordReCache.get(token);
  if (!cached) {
    const esc = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const extra = TOKEN_SYNONYMS[token] || [];
    const variants = [
      ...new Set(
        [token, token.replace(/es$/, ''), token.replace(/s$/, ''), ...extra].filter(
          (v) => v.length > 1
        )
      ),
    ].map(esc);
    cached = new RegExp(
      `(?:^|[^a-z0-9])(?:${variants.join('|')})(?:s|es)?(?![a-z0-9])`,
      'i'
    );
    wordReCache.set(token, cached);
  }
  return cached;
}

const OFFTOPIC_RE =
  /(?:^|[^a-z])(marshmallows?|gingerbread|cookies?|chocolates?|candy|candies|sweets|lollipops?|gummy|gummies|toffee|liquorice|milkshakes?|smoothies?|flavou?red|flavour|snacks?|banana|strawberry|nectar|condensed|evaporated|cats?|dogs?|puppy|kitten|tumbler|brownies?|cheesecake|muffins?|dainties|jelly|mageu|motoho|kitkat|slab|wafer|fingers?|nuggets?|steaklets?|pops|polony|viennas?|crumbed|bites|corn|smoked|mussels|oysters|sardines|pilchards|tuna|cocoa|lotion|balm|lip|tissue|spray|tonic|puree|dip|bread|loaf|icing|castor|caster|soya|chips|crisps|spice|seasoning|beans|ice|squish|elbow|speckled|kinder|cooker|tray|veggie|droewors|droëwors|dorswors|biltong|soup|sachet)(?![a-z])/gi;

const GENERIC_TOKENS = new Set([
  'portions',
  'portion',
  'pieces',
  'piece',
  'fresh',
  'frozen',
  'bulk',
  'pack',
  'packs',
  'large',
  'small',
  'medium',
]);

const STOP_WORDS = new Set([
  'of',
  'the',
  'for',
  'with',
  'some',
  'please',
  'need',
  'want',
  'buy',
  'get',
  'and',
  'cooking',
  'a',
  'an',
  'my',
  'our',
  'pack',
]);

const PACK_COUNT_NOUN_RE =
  /\b(eggs?|rolls?|toilet\s+(?:rolls?|paper)|tea\s*bags?|teabags?|pods?|slices?|pieces?|wipes?|napp(?:y|ies)|pads?|sachets?|capsules?|tablets?)\b/i;

export function parsePackCount(name: string): number | null {
  const multiBox = name.match(/\b(\d+)\s*[x×]\s*(\d+)\s*(?:pack|pk|s)?\b/i);
  if (multiBox) {
    const a = Number(multiBox[1]);
    const b = Number(multiBox[2]);
    if (a > 1 && b > 1 && !/\b(?:ml|l|g|kg)\b/i.test(name.slice(multiBox.index || 0, (multiBox.index || 0) + multiBox[0].length + 6))) {
      return a * b;
    }
  }
  const direct = name.match(
    /\b(\d+)\s*(?:-?\s*pack|pk|per\s+pack|'?s\b|eggs\b|rolls\b)/i
  );
  if (direct) {
    const n = Number(direct[1]);
    if (n >= 2 && n <= 200) return n;
  }
  return null;
}

function parseSingleQuery(raw: string) {
  let qty = 1;
  let rest = raw.trim();
  let wantPackCount: number | null = null;

  const explicitMult =
    rest.match(/^(\d+)\s*[x×]\s*(.+)$/i) ||
    rest.match(/^(.+?)\s*[x×]\s*(\d+)$/i);
  if (explicitMult) {
    if (/^\d/.test(explicitMult[1])) {
      qty = Math.min(99, Number(explicitMult[1]) || 1);
      rest = explicitMult[2].trim();
    } else {
      qty = Math.min(99, Number(explicitMult[2]) || 1);
      rest = explicitMult[1].trim();
    }
  }

  // Detect leading pack-count queries like "30 eggs", "18 toilet rolls", "6 eggs"
  const packPrefix = rest.match(/^(\d+)\s+(?![x×]\b)(.+)$/i);
  if (packPrefix) {
    const leadingNum = Number(packPrefix[1]);
    const afterNum = packPrefix[2].trim();
    const startsWithUnit = /^(kg|g|ml|l|ℓ)\b/i.test(afterNum);
    if (!startsWithUnit) {
      if (PACK_COUNT_NOUN_RE.test(afterNum) || leadingNum >= 6) {
        wantPackCount = leadingNum;
        rest = afterNum;
      } else if (!explicitMult) {
        qty = Math.min(99, leadingNum || 1);
        rest = afterNum;
      }
    }
  }

  // Also detect trailing or inline pack count like "eggs 30" or "eggs 30 pack"
  if (!wantPackCount) {
    const inlinePack = rest.match(/\b(\d+)\s*(?:pack|pk|s|eggs|rolls)?\b/i);
    if (
      inlinePack &&
      !/\d+\s*(?:kg|g|ml|l|ℓ)\b/i.test(inlinePack[0]) &&
      PACK_COUNT_NOUN_RE.test(rest)
    ) {
      const n = Number(inlinePack[1]);
      if (n >= 2 && n <= 200) {
        wantPackCount = n;
      }
    }
  }

  const sizeM = rest.match(/(\d+(?:[.,]\d+)?)\s*(kg|g|ml|l|ℓ)\b/i);
  let wantSize: ParsedSize | null = null;
  if (sizeM) {
    const v = parseFloat(sizeM[1].replace(',', '.'));
    const u = sizeM[2].toLowerCase().replace('ℓ', 'l');
    wantSize = {
      base: u === 'kg' || u === 'l' ? v * 1000 : v,
      vol: u === 'ml' || u === 'l',
    };
  }

  const normalizedRest = rest
    .toLowerCase()
    .replace(/\bboer\s*worse?\b/g, 'boerewors')
    .replace(/\bboerie\b/g, 'boerewors')
    .replace(/\bdro[eë]\s*wors\b|\bdorswors\b/g, 'droewors')
    .replace(/\bchaka\s*laka\b/g, 'chakalaka');

  const tokens = normalizedRest
    .replace(/[^\w\s]/g, ' ')
    .split(/\s+/)
    .filter(
      (t) =>
        t &&
        !STOP_WORDS.has(t) &&
        !/^\d+$/.test(t) &&
        !/^\d+(kg|g|ml|l)$/.test(t)
    )
    .slice(0, 8);

  return {qty, rest, normalizedRest, tokens, wantSize, wantPackCount};
}

function offTopicPenalty(name: string, tokens: string[]): number {
  const found = new Set(
    (name.match(OFFTOPIC_RE) || []).map((w) =>
      w.replace(/^[^a-z]/i, '').toLowerCase()
    )
  );
  let count = 0;
  found.forEach((w) => {
    if (!tokens.some((t) => t === w || t.startsWith(w) || w.startsWith(t))) {
      count++;
    }
  });
  return count ? -7 * Math.min(count, 2) : 0;
}

function scoreCandidatesForQuery(
  parsed: ReturnType<typeof parseSingleQuery>,
  catalogue: IndexedProduct[],
  strict: boolean
) {
  const {tokens, wantSize, wantPackCount} = parsed;
  const queryAisle = classifyProduct(tokens.join(' '));
  const core = tokens.filter((t) => !GENERIC_TOKENS.has(t));
  const mustHave = core.length ? core : tokens;

  return catalogue
    .map((c) => {
      let score = 0;
      let hits = 0;
      let coreHits = 0;
      for (const t of tokens) {
        const hit = strict
          ? wordRe(t).test(c.lowerName)
          : c.lowerName.includes(t);
        if (hit) {
          hits++;
          if (mustHave.includes(t)) coreHits++;
          score += GENERIC_TOKENS.has(t) ? 1 : t.length > 3 ? 3 : 2;
        }
      }
      if (hits === 0) return {c, score: 0, hits: 0, coreHits: 0, offTopic: 0};
      if (hits === tokens.length) score += 8;
      else if (hits >= Math.ceil(tokens.length * 0.6)) score += 3;
      let offTopic = 0;
      if (strict) {
        offTopic = offTopicPenalty(c.lowerName, tokens);
        score += offTopic;
        if (queryAisle !== 'other') {
          score += c.category === queryAisle ? 4 : -5;
        }
      }
      if (wantSize && c.size) {
        const diff =
          Math.abs(c.size.base - wantSize.base) / Math.max(wantSize.base, 1);
        if (diff < 0.05) score += 12;
        else if (diff < 0.25) score += 6;
        else if (diff < 0.6) score += 2;
        else score -= 4;
        if (c.size.vol === wantSize.vol) score += 2;
      }
      if (wantPackCount) {
        const cPack = parsePackCount(c.name);
        if (cPack === wantPackCount) {
          score += 18;
        } else if (cPack !== null) {
          const ratio = Math.abs(cPack - wantPackCount) / wantPackCount;
          if (ratio <= 0.25) score += 4;
          else score -= 9;
        } else {
          score -= 4;
        }
      }
      return {c, score, hits, coreHits, offTopic};
    })
    .filter((x) => x.score > 0 && x.hits > 0 && (x.coreHits > 0 || !strict))
    .sort((a, b) => b.score - a.score || a.c.price - b.c.price);
}

export function matchShoppingList(
  inputText: string,
  catalogue: IndexedProduct[]
): {needs: ListNeed[]; missed: string[]} {
  const parts = inputText
    .split(/[,\n;]+|\s+and\s+/i)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 40);

  const needs: ListNeed[] = [];
  const missed: string[] = [];

  parts.forEach((raw, index) => {
    const parsed = parseSingleQuery(raw);
    if (!parsed.tokens.length) return;

    let scored = scoreCandidatesForQuery(parsed, catalogue, true);
    if (!scored.length) scored = scoreCandidatesForQuery(parsed, catalogue, false);
    if (!scored.length) {
      missed.push(raw);
      return;
    }

    const cleanMatches = scored.filter((x) => x.offTopic === 0);
    const pool = cleanMatches.length ? cleanMatches : scored;

    const picks: Partial<Record<ShopKey, string>> = {};
    for (const shop of SHOPS) {
      const best = pool.find((x) => x.c.store === shop.key);
      if (best) picks[shop.key] = best.c.id;
    }
    if (!Object.keys(picks).length) {
      missed.push(raw);
      return;
    }

    needs.push({
      id: `need-${Date.now()}-${index}`,
      need: parsed.wantPackCount
        ? `${parsed.wantPackCount} ${parsed.tokens.join(' ')}`
        : parsed.tokens.join(' '),
      raw,
      qty: parsed.qty,
      picks,
    });
  });

  return {needs, missed};
}

export interface SingleItemStoreResult {
  store: ShopKey;
  label: string;
  loyaltyProgram: 'Xtra Savings' | 'Smart Shopper' | 'WRewards' | 'Boxer Specials';
  best: IndexedProduct | null;
  alternatives: IndexedProduct[];
  bestSaving: number;
  vsDearestSaving: number;
}

export interface SingleItemSearchResult {
  query: string;
  cheapestProduct: IndexedProduct | null;
  dearestPrice: number;
  saveVsDearest: number;
  xtraSavingsAmount: number;
  smartShopperAmount: number;
  wRewardsAmount: number;
  boxerSpecialsAmount: number;
  perStore: SingleItemStoreResult[];
  allMatches: IndexedProduct[];
}

export function searchSingleItemComparison(
  rawQuery: string,
  catalogue: IndexedProduct[],
  ownedCards: LoyaltyCardKey[] = ALL_LOYALTY_CARDS
): SingleItemSearchResult | null {
  const trimmed = rawQuery.trim();
  if (!trimmed) return null;

  const parsed = parseSingleQuery(trimmed);
  if (!parsed.tokens.length) return null;

  let scored = scoreCandidatesForQuery(parsed, catalogue, true);
  if (!scored.length) scored = scoreCandidatesForQuery(parsed, catalogue, false);

  const cleanMatches = scored.filter((x) => x.offTopic === 0);
  const pool = cleanMatches.length ? cleanMatches : scored;

  const topScore = pool[0]?.score ?? 0;
  // Keep close relevance tier so unrelated multi-item hampers don't dilute store cards
  const threshold = parsed.wantPackCount
    ? Math.max(4, topScore - 8)
    : Math.max(2, topScore - 9);
  const relevant = pool.filter(
    (x) =>
      x.score >= threshold &&
      (pool[0]?.hits === parsed.tokens.length
        ? x.hits === parsed.tokens.length
        : true)
  );

  const perStoreRaw = SHOPS.map((shop) => {
    const storeHits = relevant
      .filter((x) => x.c.store === shop.key)
      .sort(
        (a, b) =>
          b.score - a.score ||
          getEffectiveUnitCost(a.c, ownedCards) -
            getEffectiveUnitCost(b.c, ownedCards) ||
          getEffectivePrice(a.c, ownedCards) -
            getEffectivePrice(b.c, ownedCards)
      )
      .map((x) => x.c);
    // Deduplicate identical names within the same store
    const seenNames = new Set<string>();
    const uniqueHits: IndexedProduct[] = [];
    for (const item of storeHits) {
      if (seenNames.has(item.lowerName)) continue;
      seenNames.add(item.lowerName);
      uniqueHits.push(item);
    }
    const loyaltyProgram:
      | 'Xtra Savings'
      | 'Smart Shopper'
      | 'WRewards'
      | 'Boxer Specials' =
      shop.key === 'pnp'
        ? 'Smart Shopper'
        : shop.key === 'woolworths'
          ? 'WRewards'
          : shop.key === 'boxer'
            ? 'Boxer Specials'
            : 'Xtra Savings';
    const topOffers = uniqueHits.slice(0, 4);
    const maxComboSave = topOffers.reduce(
      (max, item) => Math.max(max, item.combo.saving > 0 ? item.combo.saving : 0),
      0
    );
    return {
      store: shop.key,
      label: shop.label,
      loyaltyProgram,
      best: topOffers[0] || null,
      alternatives: topOffers.slice(1, 4),
      bestSaving: round2(maxComboSave),
      vsDearestSaving: 0,
    };
  });

  const bestEffPrices = perStoreRaw
    .map((r) => r.best)
    .filter((p): p is IndexedProduct => Boolean(p))
    .map((p) => getEffectivePrice(p, ownedCards));
  const dearestPriceEff = bestEffPrices.length ? Math.max(...bestEffPrices) : 0;
  const cheapestPriceEff = bestEffPrices.length ? Math.min(...bestEffPrices) : 0;

  const perStore: SingleItemStoreResult[] = perStoreRaw
    .map((row) => {
      const effP = row.best ? getEffectivePrice(row.best, ownedCards) : 0;
      const vsDearest =
        row.best && dearestPriceEff > effP + 0.01
          ? round2(dearestPriceEff - effP)
          : 0;
      const bestSaving = Math.max(row.bestSaving, vsDearest);
      return {
        ...row,
        bestSaving: round2(bestSaving),
        vsDearestSaving: vsDearest,
      };
    })
    .sort((a, b) => {
      if (a.best && b.best) {
        return (
          getEffectiveUnitCost(a.best, ownedCards) -
            getEffectiveUnitCost(b.best, ownedCards) ||
          getEffectivePrice(a.best, ownedCards) -
            getEffectivePrice(b.best, ownedCards)
        );
      }
      if (a.best) return -1;
      if (b.best) return 1;
      return 0;
    });

  const bestPrices = perStore
    .map((r) => r.best)
    .filter((p): p is IndexedProduct => Boolean(p))
    .sort(
      (a, b) =>
        getEffectiveUnitCost(a, ownedCards) -
          getEffectiveUnitCost(b, ownedCards) ||
        getEffectivePrice(a, ownedCards) - getEffectivePrice(b, ownedCards)
    );

  const cheapestProduct = bestPrices[0] || null;
  const saveVsDearest =
    cheapestProduct && dearestPriceEff > cheapestPriceEff + 0.01
      ? round2(dearestPriceEff - cheapestPriceEff)
      : 0;

  const xtraSavingsAmount = round2(
    Math.max(
      0,
      ...perStore
        .filter((r) => r.loyaltyProgram === 'Xtra Savings')
        .map((r) => r.bestSaving)
    )
  );

  const smartShopperAmount = round2(
    Math.max(
      0,
      ...perStore
        .filter((r) => r.loyaltyProgram === 'Smart Shopper')
        .map((r) => r.bestSaving)
    )
  );

  const wRewardsAmount = round2(
    Math.max(
      0,
      ...perStore
        .filter((r) => r.loyaltyProgram === 'WRewards')
        .map((r) => r.bestSaving)
    )
  );

  const boxerSpecialsAmount = round2(
    Math.max(
      0,
      ...perStore
        .filter((r) => r.loyaltyProgram === 'Boxer Specials')
        .map((r) => r.bestSaving)
    )
  );

  return {
    query: trimmed,
    cheapestProduct,
    dearestPrice: round2(dearestPriceEff),
    saveVsDearest,
    xtraSavingsAmount,
    smartShopperAmount,
    wRewardsAmount,
    boxerSpecialsAmount,
    perStore,
    allMatches: relevant.slice(0, 12).map((x) => x.c),
  };
}

export function buildOrderFromMode(
  needs: ListNeed[],
  mode: 'mix' | ShopKey,
  byId: Map<string, IndexedProduct>,
  ownedCards: LoyaltyCardKey[] = ALL_LOYALTY_CARDS
): Record<string, number> {
  const nextOrder: Record<string, number> = {};
  for (const n of needs) {
    let chosen: IndexedProduct | undefined;
    if (mode === 'mix') {
      const options = Object.values(n.picks)
        .map((id) => (id ? byId.get(id) : undefined))
        .filter((p): p is IndexedProduct => Boolean(p))
        .sort(
          (a, b) =>
            computeProductCostForQty(a, n.qty || 1, ownedCards).cost -
            computeProductCostForQty(b, n.qty || 1, ownedCards).cost
        );
      chosen = options[0];
    } else {
      const id = n.picks[mode];
      if (id) chosen = byId.get(id);
    }
    if (chosen) {
      nextOrder[chosen.id] = (nextOrder[chosen.id] || 0) + (n.qty || 1);
    }
  }
  return nextOrder;
}

function findUnitPriceSubstitute(
  need: ListNeed,
  store: ShopKey,
  byId: Map<string, IndexedProduct>,
  catalogue: IndexedProduct[],
  ownedCards: LoyaltyCardKey[]
): SubstituteSuggestion | null {
  if (!catalogue.length) return null;
  const storeItems = catalogue.filter((p) => p.store === store);
  if (!storeItems.length) return null;

  // Determine target category from peer picks at other stores or query classification
  const peerCats = Object.values(need.picks)
    .map((id) => (id ? byId.get(id)?.category : undefined))
    .filter((c): c is CategoryKey => Boolean(c));
  const targetCategory = peerCats[0] || classifyProduct(need.need);
  const parsed = parseSingleQuery(need.need);

  // Relaxed token matching inside this store
  const relaxed = scoreCandidatesForQuery(parsed, storeItems, false);
  let pool: IndexedProduct[] = [];
  if (relaxed.length > 0) {
    pool = relaxed.map((x) => x.c);
  } else if (targetCategory !== 'other') {
    pool = storeItems.filter((p) => p.category === targetCategory);
  }

  if (!pool.length) return null;

  // Rank substitutes by lowest effective unit price (R/100g, R/100ml, or R/item)
  const sorted = [...pool].sort(
    (a, b) =>
      getEffectiveUnitCost(a, ownedCards) -
        getEffectiveUnitCost(b, ownedCards) ||
      getEffectivePrice(a, ownedCards) - getEffectivePrice(b, ownedCards)
  );
  const best = sorted[0];
  if (!best) return null;
  const qty = need.qty || 1;
  const {cost} = computeProductCostForQty(best, qty, ownedCards);
  return {
    needId: need.id,
    needName: need.need,
    product: best,
    costForQty: cost,
    unitDisplay: best.unitDisplay || `${formatZar(getEffectivePrice(best, ownedCards))}`,
  };
}

export function compareShopsForNeeds(
  needs: ListNeed[],
  byId: Map<string, IndexedProduct>,
  catalogue: IndexedProduct[] = [],
  ownedCards: LoyaltyCardKey[] = ALL_LOYALTY_CARDS
): {mixTotal: number; rows: ShopComparisonRow[]} {
  let mixTotal = 0;
  const maxCostByNeed = new Map<string, number>();

  for (const n of needs) {
    const qty = n.qty || 1;
    const candidates = Object.values(n.picks)
      .map((id) => (id ? byId.get(id) : undefined))
      .filter((p): p is IndexedProduct => Boolean(p));
    if (candidates.length) {
      const costs = candidates.map(
        (c) => computeProductCostForQty(c, qty, ownedCards).cost
      );
      const minCost = Math.min(...costs);
      const maxCost = Math.max(...costs);
      mixTotal += minCost;
      maxCostByNeed.set(n.id, maxCost);
    }
  }
  mixTotal = round2(mixTotal);

  const rows: ShopComparisonRow[] = SHOPS.map((shop) => {
    let total = 0;
    let totalWithSubstitutes = 0;
    let loyaltySaved = 0;
    let potentialCardSavings = 0;
    const missing: string[] = [];
    const substitutes: SubstituteSuggestion[] = [];
    const comboWins: string[] = [];
    let matchedCount = 0;

    for (const n of needs) {
      const id = n.picks[shop.key];
      const item = id ? byId.get(id) : undefined;
      const qty = n.qty || 1;
      if (!item) {
        missing.push(n.need);
        const sub = findUnitPriceSubstitute(
          n,
          shop.key,
          byId,
          catalogue,
          ownedCards
        );
        if (sub) {
          substitutes.push(sub);
          totalWithSubstitutes += sub.costForQty;
        }
      } else {
        matchedCount++;
        const calc = computeProductCostForQty(item, qty, ownedCards);
        total += calc.cost;
        totalWithSubstitutes += calc.cost;
        potentialCardSavings += calc.potentialCardSaving;

        const maxPeerCost = maxCostByNeed.get(n.id) ?? calc.cost;
        const vsDearest = Math.max(0, maxPeerCost - calc.cost);
        const comboSave =
          item.combo.isCombo && item.combo.saving > 0
            ? item.combo.saving * qty
            : 0;
        const itemSaving = calc.cardSaved > 0 ? calc.cardSaved : comboSave > 0 ? comboSave : vsDearest;
        loyaltySaved += itemSaving;
        if (comboSave > 0 || calc.multiBuyApplied) {
          comboWins.push(n.need);
        }
      }
    }

    const reqCard = storeDefaultCard(shop.key);
    return {
      store: shop.key,
      label: shop.label,
      loyaltyProgram:
        shop.key === 'pnp'
          ? ('Smart Shopper' as const)
          : shop.key === 'woolworths'
            ? ('WRewards' as const)
            : shop.key === 'boxer'
              ? ('Boxer Specials' as const)
              : ('Xtra Savings' as const),
      requiredCard: reqCard,
      loyaltySaved: round2(loyaltySaved),
      potentialCardSavings: round2(potentialCardSavings),
      total: round2(total),
      totalWithSubstitutes: round2(totalWithSubstitutes),
      missing,
      substitutes,
      comboWins,
      matchedCount,
      totalNeeds: needs.length,
    };
  }).sort((a, b) => a.missing.length - b.missing.length || a.total - b.total);

  return {mixTotal, rows};
}

export function smartFillUnderBudget(
  needs: ListNeed[],
  budget: number,
  byId: Map<string, IndexedProduct>,
  ownedCards: LoyaltyCardKey[] = ALL_LOYALTY_CARDS
): {order: Record<string, number>; total: number; droppedCount: number} {
  const candidates = needs
    .map((n) => {
      const qty = n.qty || 1;
      const options = Object.values(n.picks)
        .map((id) => (id ? byId.get(id) : undefined))
        .filter((p): p is IndexedProduct => Boolean(p))
        .sort(
          (a, b) =>
            computeProductCostForQty(a, qty, ownedCards).cost -
            computeProductCostForQty(b, qty, ownedCards).cost
        );
      return {n, chosen: options[0] || null};
    })
    .filter(
      (x): x is {n: ListNeed; chosen: IndexedProduct} => x.chosen !== null
    );

  let total = candidates.reduce(
    (sum, x) =>
      sum + computeProductCostForQty(x.chosen, x.n.qty || 1, ownedCards).cost,
    0
  );
  let droppedCount = 0;
  while (total > budget && candidates.length > 1) {
    candidates.sort(
      (a, b) =>
        computeProductCostForQty(b.chosen, b.n.qty || 1, ownedCards).cost -
        computeProductCostForQty(a.chosen, a.n.qty || 1, ownedCards).cost
    );
    const dropped = candidates.shift();
    if (dropped) {
      total -= computeProductCostForQty(
        dropped.chosen,
        dropped.n.qty || 1,
        ownedCards
      ).cost;
      droppedCount++;
    }
  }
  const order: Record<string, number> = {};
  for (const x of candidates) {
    order[x.chosen.id] = (order[x.chosen.id] || 0) + (x.n.qty || 1);
  }
  return {order, total: round2(total), droppedCount};
}

export function inferAisleForQuery(
  query: string,
  pool: IndexedProduct[]
): CategoryKey | null {
  const s = query.toLowerCase().trim();
  if (s.length < 2) return null;
  const hasItems = (k: CategoryKey) => pool.some((c) => c.category === k);
  const blockLiquor =
    NON_LIQUOR_CONTEXT_RE.test(s) ||
    (NON_ALCOHOLIC_BEV_RE.test(s) && !MULTI_ALC_BUNDLE_RE.test(s));
  const searchable = CATEGORIES.filter(
    (c) => c.key !== 'all' && c.key !== 'other'
  );
  for (const c of searchable) {
    if (c.key === 'liquor' && blockLiquor) continue;
    const kw = AISLE_KEYWORDS[c.key];
    if (kw && kw.test(s) && hasItems(c.key)) return c.key;
  }
  for (const c of searchable) {
    if (c.key === 'liquor' && blockLiquor) continue;
    if (c.regex && c.regex.test(s) && hasItems(c.key)) return c.key;
  }
  return null;
}

function tokenizeName(name: string): string[] {
  return name
    .toLowerCase()
    .replace(/[^\w\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 2 && !STOP_WORDS.has(t));
}

const PAIRS: Array<[RegExp, RegExp]> = [
  [/bread|roll|\bbun/, /butter|margarine|rama|jam|cheese|polony|egg|milk/],
  [/milk/, /cereal|oats|coffee|tea|cremora|creamer|custard|bread|egg|flour/],
  [/\btea\b|coffee/, /milk|sugar|creamer|cremora|biscuit|rusk/],
  [
    /flour|baking|yeast/,
    /butter|egg|sugar|yeast|milk|condensed|cream|icing|flour/,
  ],
  [
    /chicken|steak|wors|rib|chop|mince|rasher/,
    /braai|sauce|spice|\bpap\b|maize|rice|potato|beer|cider|stir fry|noodle/,
  ],
  [
    /\bpap\b|maize|\brice\b/,
    /chicken|wors|beef|mince|sauce|tomato|beans|stir fry/,
  ],
  [
    /beer|cider|vodka|brandy|whisky|\bgin\b|wine|aperol/,
    /soda|schweppes|coke|ice|chips|crisps|snack|biscuit/,
  ],
  [/\btv\b|qled|smart/, /\btv\b|router|wi-?fi|phone|device/],
  [/fridge|freezer/, /freezer|fridge|microwave|oven|air fryer|washing/],
  [
    /air fryer|oven|microwave|mixer|scale/,
    /oven|mixer|scale|air fryer|microwave|flour|butter|egg/,
  ],
  [
    /chips|crisps|snack|chocolate|biscuit/,
    /cooldrink|coca|fanta|sprite|juice|drink|energy|stoney/,
  ],
  [
    /washing|omo|powder|soap/,
    /bleach|softener|dishwash|toilet|sponge|detergent/,
  ],
  [/\begg/, /bread|butter|bacon|rasher|cheese|milk|rama/],
];

export function rankRelatedProducts(
  base: IndexedProduct,
  catalogue: IndexedProduct[]
): IndexedProduct[] {
  const baseTokens = new Set(tokenizeName(base.name));
  const pair = PAIRS.find(([a]) => a.test(base.lowerName));
  return catalogue
    .filter((c) => c.id !== base.id)
    .map((c) => {
      let score = c.category === base.category ? 3 : 0;
      if (pair && pair[1].test(c.lowerName)) score += 4;
      let shared = 0;
      for (const t of tokenizeName(c.name)) {
        if (baseTokens.has(t)) shared++;
      }
      score += Math.min(shared, 4) * 1.4;
      score += Math.max(
        0,
        1.5 - Math.abs(Math.log((c.price || 1) / (base.price || 1)))
      );
      if (c.store !== base.store) score += 0.5;
      return {c, score};
    })
    .sort((a, b) => b.score - a.score || a.c.price - b.c.price)
    .map((x) => x.c);
}

export function getRelatedProducts(
  base: IndexedProduct,
  catalogue: IndexedProduct[],
  limit = 6
): IndexedProduct[] {
  const out: IndexedProduct[] = [];
  const seen = new Set<string>();
  for (const item of rankRelatedProducts(base, catalogue)) {
    const sig = tokenizeName(item.name).slice(0, 3).join(' ') + '|' + item.store;
    if (seen.has(sig)) continue;
    seen.add(sig);
    out.push(item);
    if (out.length >= limit) break;
  }
  return out;
}
