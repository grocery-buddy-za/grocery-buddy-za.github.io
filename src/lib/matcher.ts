import {
  AISLE_KEYWORDS,
  CATEGORIES,
  MULTI_ALC_BUNDLE_RE,
  NON_ALCOHOLIC_BEV_RE,
  NON_LIQUOR_CONTEXT_RE,
  SHOPS,
} from '../data/categories';
import {classifyCategory} from './categoriser';
import {formatZar} from './format';
import {
  formatMultiBuyLabel,
  inferCardFromPromoText,
  normalizeCataloguePromoItem,
} from './promoNormalizer';
import {
  classifyProductType,
  getIndexedProductType,
  inferQueryTypeSpec,
  isProductCompatibleWithQueryType,
} from './productType';
import {
  detectStapleRule,
  matchesStapleRule,
  resolveStapleTargetSize,
  type StapleRule,
} from './stapleRules';
export {
  classifyProductType,
  getIndexedProductType,
  inferQueryTypeSpec,
  isProductCompatibleWithQueryType,
};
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
  LoyaltyProgramName,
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
  'mcard',
  'better_rewards',
  'clubcard',
];

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function storeDefaultCard(store: ShopKey): LoyaltyCardKey | null {
  if (store === 'checkers' || store === 'shoprite') return 'xtra';
  if (store === 'pnp') return 'smart_shopper';
  if (store === 'woolworths') return 'wrewards';
  if (store === 'makro') return 'mcard';
  if (store === 'dischem') return 'better_rewards';
  if (store === 'clicks') return 'clubcard';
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

export function classifyProduct(
  name: string,
  options?: {includeAisle?: false; sourceCategory?: string}
): CategoryKey;
export function classifyProduct(
  name: string,
  options: {includeAisle: true; sourceCategory?: string}
): ProductClassification;
export function classifyProduct(
  name: string,
  options?: {includeAisle?: boolean; sourceCategory?: string}
): CategoryKey | ProductClassification {
  const detected = classifyCategory(name, undefined, options?.sourceCategory);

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

const SIZE_UNIT_RE_SRC =
  '(kgs?|kilos?|gr|gms?|grams?|g|ml|ltrs?|lt|litres?|l|ℓ)';
const SIZE_BEFORE_RE = new RegExp(
  `\\b(\\d+)\\s*[x×]\\s*(\\d+(?:[.,]\\d+)?)\\s*${SIZE_UNIT_RE_SRC}\\b`,
  'i'
);
const SIZE_AFTER_RE = new RegExp(
  `\\b(\\d+(?:[.,]\\d+)?)\\s*${SIZE_UNIT_RE_SRC}\\s*[x×]\\s*(\\d+)\\b`,
  'i'
);
const SIZE_PLAIN_RE = new RegExp(
  `\\b(\\d+(?:[.,]\\d+)?)\\s*${SIZE_UNIT_RE_SRC}\\b`,
  'i'
);

function normalizeSizeUnit(rawUnit: string): 'kg' | 'g' | 'ml' | 'l' {
  const u = rawUnit.toLowerCase().replace('ℓ', 'l');
  if (u.startsWith('kg') || u.startsWith('kilo')) return 'kg';
  if (u === 'ml') return 'ml';
  if (u === 'g' || u.startsWith('gr') || u.startsWith('gm')) return 'g';
  return 'l';
}

export function parseSize(name: string): ParsedSize | null {
  let rawNum = '';
  let rawUnit = '';
  let packCount: number | undefined;

  const before = name.match(SIZE_BEFORE_RE);
  if (before) {
    packCount = Number(before[1]);
    rawNum = before[2];
    rawUnit = before[3];
  } else {
    const after = name.match(SIZE_AFTER_RE);
    if (after) {
      rawNum = after[1];
      rawUnit = after[2];
      packCount = Number(after[3]);
    } else {
      const plain = name.match(SIZE_PLAIN_RE);
      if (plain) {
        rawNum = plain[1];
        rawUnit = plain[2];
      }
    }
  }

  if (!rawNum || !rawUnit) return null;
  const mult = packCount && packCount > 1 && packCount <= 100 ? packCount : 1;
  const v = parseFloat(rawNum.replace(',', '.')) * mult;
  if (!Number.isFinite(v) || v <= 0) return null;
  const u = normalizeSizeUnit(rawUnit);
  return {
    base: u === 'kg' || u === 'l' ? v * 1000 : v,
    vol: u === 'ml' || u === 'l',
    ...(mult > 1 ? {packCount: mult} : {}),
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
        (packQty && packQty > 1) ||
        (singleEst && Number(singleEst) > Number(price))
          ? {
              packQty: packQty && packQty > 0 ? Number(packQty) : 1,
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
    image:
      typeof entry.image === 'string' && entry.image.trim()
        ? entry.image.trim()
        : undefined,
    image_web:
      typeof entry.image_web === 'string' && entry.image_web.trim()
        ? entry.image_web.trim()
        : undefined,
    image_url:
      typeof entry.image_url === 'string' && entry.image_url.trim()
        ? entry.image_url.trim()
        : undefined,
    fallbackImage:
      typeof entry.fallbackImage === 'string' && entry.fallbackImage.trim()
        ? entry.fallbackImage.trim()
        : undefined,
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
    singlePrice = round2(price / qty);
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

  const hasExplicitMultiBuyPhrase = (rule: MultiBuyRule) =>
    /\b(?:buy(?:\s+any)?\s+\d+|any\s+\d+\s+for|\d+\s+for\s+r)/i.test(name) ||
    /\b(?:buy(?:\s+any)?\s+\d+|\d+\s+for\s+r)/i.test(rule.note || '');

  if (size && size.base > 0) {
    const isEchoedSingleShrinkPack =
      Boolean(multiBuy && size.packCount && size.packCount > 1) &&
      multiBuy!.qty === size.packCount &&
      !hasExplicitMultiBuyPhrase(multiBuy!);
    const totalBase =
      multiBuy && multiBuy.qty > 1 && !isEchoedSingleShrinkPack
        ? size.base * multiBuy.qty
        : size.base;
    const per100Div = totalBase / 100;
    if (per100Div <= 0) return null;
    const basePrice =
      multiBuy && multiBuy.qty > 1 && multiBuy.bundlePrice > 0
        ? multiBuy.bundlePrice
        : price;
    const unitCost = round2(basePrice / per100Div);
    const cardUnitCost = round2((cardPrice || basePrice) / per100Div);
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

  const effectivePackCount =
    packCount && packCount > 1 ? packCount : parsePackCount(name);
  let count = 0;
  if (multiBuy && multiBuy.qty > 1) {
    const innerPack = effectivePackCount && effectivePackCount > 1 ? effectivePackCount : 1;
    const isEchoedPack =
      innerPack > 1 &&
      multiBuy.qty === innerPack &&
      !hasExplicitMultiBuyPhrase(multiBuy);
    count = isEchoedPack ? innerPack : innerPack * multiBuy.qty;
  } else if (effectivePackCount && effectivePackCount > 1) {
    count = effectivePackCount;
  } else if (/\b(?:each|loaf|tub|tin|jar|bottle|pack)\b/i.test(name)) {
    count = 1;
  }
  if (count > 0) {
    const basePrice =
      multiBuy && multiBuy.qty > 1 && multiBuy.bundlePrice > 0
        ? multiBuy.bundlePrice
        : price;
    const unitCost = round2(basePrice / count);
    const cardUnitCost = round2((cardPrice || basePrice) / count);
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

/**
 * Compares two offers without numerically mixing incompatible unit metrics
 * (R/100g vs R/100ml vs R/item vs unsized raw price).
 */
export function compareOffersByValue(
  a: IndexedProduct,
  b: IndexedProduct,
  ownedCards: LoyaltyCardKey[] = [],
  preferredKind?: UnitPriceInfo['unitKind'] | null
): number {
  const aKind = a.unitPrice?.unitKind ?? null;
  const bKind = b.unitPrice?.unitKind ?? null;
  if (aKind && bKind && aKind === bKind) {
    return (
      getEffectiveUnitCost(a, ownedCards) -
        getEffectiveUnitCost(b, ownedCards) ||
      getSingleUnitPrice(a, ownedCards) - getSingleUnitPrice(b, ownedCards)
    );
  }
  if (preferredKind) {
    const aMatch = aKind === preferredKind;
    const bMatch = bKind === preferredKind;
    if (aMatch !== bMatch) return aMatch ? -1 : 1;
  }
  return getSingleUnitPrice(a, ownedCards) - getSingleUnitPrice(b, ownedCards);
}

function getMajorityUnitKind(
  products: IndexedProduct[]
): UnitPriceInfo['unitKind'] | null {
  const counts: Record<UnitPriceInfo['unitKind'], number> = {
    mass: 0,
    volume: 0,
    count: 0,
  };
  for (const p of products) {
    if (p.unitPrice?.unitKind) counts[p.unitPrice.unitKind] += 1;
  }
  let bestKind: UnitPriceInfo['unitKind'] | null = null;
  let bestCount = 0;
  for (const kind of ['volume', 'mass', 'count'] as const) {
    if (counts[kind] > bestCount) {
      bestCount = counts[kind];
      bestKind = kind;
    }
  }
  return bestCount >= 2 ? bestKind : null;
}

export function getEffectivePrice(
  product: IndexedProduct,
  ownedCards: LoyaltyCardKey[] = []
): number {
  if (!product.card) {
    return Math.min(product.price, product.cardPrice || product.price);
  }
  if (ownedCards.includes(product.card)) {
    return product.cardPrice || product.price;
  }
  return product.price;
}

/** Single-unit (qty = 1) effective price — strips multi-buy bundle totals so single items compare fairly */
export function getSingleUnitPrice(
  product: IndexedProduct,
  ownedCards: LoyaltyCardKey[] = []
): number {
  return computeProductCostForQty(product, 1, ownedCards).cost;
}

export function getEffectiveUnitCost(
  product: IndexedProduct,
  ownedCards: LoyaltyCardKey[] = []
): number {
  const qualifies = !product.card || ownedCards.includes(product.card);
  if (product.unitPrice) {
    if (!qualifies && product.multiBuy && product.multiBuy.qty > 1) {
      const singleP =
        product.multiBuy.singlePrice > 0
          ? product.multiBuy.singlePrice
          : product.price;
      if (product.unitPrice.unitKind === 'count') {
        const singlePack =
          product.packCount && product.packCount > 1 ? product.packCount : 1;
        return round2(singleP / singlePack);
      }
      const singleBase =
        product.size?.base ||
        product.unitPrice.totalQuantity / product.multiBuy.qty;
      if (singleBase > 0) {
        return round2(singleP / (singleBase / 100));
      }
    }
    return qualifies
      ? product.unitPrice.cardUnitCost
      : product.unitPrice.unitCost;
  }
  return getSingleUnitPrice(product, ownedCards);
}

export function formatEffectiveUnitPrice(
  product: IndexedProduct,
  ownedCards: LoyaltyCardKey[] = []
): string {
  if (product.unitPrice) {
    const unitCost = getEffectiveUnitCost(product, ownedCards);
    return `${formatZar(unitCost)} / ${product.unitPrice.unitMetric}`;
  }
  return product.unitDisplay || '';
}

export interface MultiBuyNudge {
  addQty: number;
  targetQty: number;
  bundlePrice: number;
  singlePrice: number;
  savingVsSingles: number;
  extraCost: number;
  label: string;
}

function resolveMultiBuyBundlePrice(
  product: IndexedProduct,
  rule: NonNullable<IndexedProduct['multiBuy']>,
  qualifies: boolean
): number {
  if (
    !qualifies ||
    !(product.cardPrice > 0) ||
    product.cardPrice >= rule.bundlePrice
  ) {
    return rule.bundlePrice;
  }
  const single = rule.singlePrice > 0 ? rule.singlePrice : product.price;
  // Guard against a single-unit/per-each cardPrice being mistaken for the full bundle total
  if (
    single > 0 &&
    rule.qty >= 2 &&
    product.cardPrice <= single &&
    rule.bundlePrice > single * 1.1
  ) {
    return rule.bundlePrice;
  }
  return product.cardPrice;
}

/** Resolves the effective bundle total for a multi-buy product given the user's loyalty cards */
export function getEffectiveMultiBuyBundlePrice(
  product: IndexedProduct,
  ownedCards: LoyaltyCardKey[] = []
): number {
  const rule = product.multiBuy;
  if (!rule || rule.qty <= 1) return getEffectivePrice(product, ownedCards);
  const qualifies = !product.card || ownedCards.includes(product.card);
  return resolveMultiBuyBundlePrice(product, rule, qualifies);
}

export function getProductSavingAmount(
  product: IndexedProduct,
  ownedCards: LoyaltyCardKey[] = []
): number {
  const qualifies = !product.card || ownedCards.includes(product.card);
  if (!qualifies) return 0;
  if (product.multiBuy && product.multiBuy.qty > 1) {
    const rule = product.multiBuy;
    const bundlePrice = resolveMultiBuyBundlePrice(product, rule, true);
    const single = rule.singlePrice > 0 ? rule.singlePrice : product.price;
    const bundleSave = round2(rule.qty * single - bundlePrice);
    if (bundleSave > 0) return bundleSave;
    return product.combo.saving > 0 ? round2(product.combo.saving) : 0;
  }
  const cardSave =
    product.cardPrice > 0 && product.cardPrice < product.price
      ? round2(product.price - product.cardPrice)
      : 0;
  const comboSave = product.combo.saving > 0 ? round2(product.combo.saving) : 0;
  return Math.max(cardSave, comboSave);
}

export function getMultiBuyNudge(
  product: IndexedProduct,
  qty: number,
  ownedCards: LoyaltyCardKey[] = []
): MultiBuyNudge | null {
  const rule = product.multiBuy;
  if (!rule || rule.qty <= 1 || qty <= 0) return null;
  const qualifies = !product.card || ownedCards.includes(product.card);
  if (!qualifies) return null;

  const rem = qty % rule.qty;
  if (rem === 0) return null;
  const addQty = rule.qty - rem;
  if (addQty > 2) return null;

  const bundlePrice = resolveMultiBuyBundlePrice(product, rule, true);
  const singlePrice = rule.singlePrice > 0 ? rule.singlePrice : product.price;
  const savingVsSingles = round2(rule.qty * singlePrice - bundlePrice);
  if (savingVsSingles < 1) return null;

  const curCost = computeProductCostForQty(product, qty, ownedCards).cost;
  const nextCost = computeProductCostForQty(
    product,
    qty + addQty,
    ownedCards
  ).cost;
  const extraCost = round2(nextCost - curCost);

  return {
    addQty,
    targetQty: rule.qty,
    bundlePrice,
    singlePrice,
    savingVsSingles,
    extraCost,
    label: `+${addQty} to save ${formatZar(savingVsSingles)} (${formatMultiBuyLabel(rule, product.card, product.store)})`,
  };
}

export function computeProductCostForQty(
  product: IndexedProduct,
  qty: number,
  ownedCards: LoyaltyCardKey[] = []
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
    const bundlePrice = resolveMultiBuyBundlePrice(product, rule, qualifies);
    const single = rule.singlePrice > 0 ? rule.singlePrice : shelfSingle;

    if (qualifies) {
      const bundles = Math.floor(q / rule.qty);
      const rem = q % rule.qty;
      const cost = round2(bundles * bundlePrice + rem * single);
      const noCardCost = round2(q * single);
      const cardSaved = product.card
        ? Math.max(0, round2(noCardCost - cost))
        : 0;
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
      const withCardBundle = resolveMultiBuyBundlePrice(product, rule, true);
      const withCardCost = round2(bundles * withCardBundle + rem * single);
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

export function computeOrderLineSaving(
  product: IndexedProduct,
  qty: number,
  ownedCards: LoyaltyCardKey[] = []
): number {
  const q = Math.max(0, Math.floor(qty || 0));
  if (q === 0) return 0;

  const calc = computeProductCostForQty(product, q, ownedCards);
  if (product.multiBuy && product.multiBuy.qty > 1) {
    const single =
      product.multiBuy.singlePrice > 0
        ? product.multiBuy.singlePrice
        : product.price;
    const regularCost = round2(q * Math.max(product.price, single));
    return Math.max(0, round2(regularCost - calc.cost));
  }

  const comboSaved = Math.max(0, Number(product.combo?.saving) || 0) * q;
  return Math.max(0, round2(calc.cardSaved + comboSaved));
}

export function computeComboInfo(
  item: RawCatalogueItem,
  options?: {allowMultiBuy?: boolean}
): ComboInfo {
  const price = Number(item.price) || 0;
  const allowMultiBuy = options?.allowMultiBuy !== false;
  if (allowMultiBuy && item.combo && item.combo.packQty > 1) {
    const qty = item.combo.packQty;
    const rawSingleEst = Number(item.combo.singleEst);
    const hasRegularPrice = Number.isFinite(rawSingleEst) && rawSingleEst > price;
    const saving = hasRegularPrice ? round2(rawSingleEst - price) : 0;
    const unitPrice = price / qty;
    return {
      isCombo: true,
      packQty: qty,
      unitPrice,
      saving,
      ...(hasRegularPrice ? {regularPrice: round2(rawSingleEst)} : {}),
      bestChoice: saving > 0 ? 'combo' : 'single',
      badgeText: saving > 0 ? `Saves ${formatZar(saving)}` : `Combo (${qty}x)`,
      detailText:
        item.combo.note ||
        `${qty} items for ${formatZar(price)} (${formatZar(unitPrice)} each)`,
    };
  }
  if (item.combo) {
    const rawSingleEst = Number(item.combo.singleEst);
    const hasRegularPrice =
      Number.isFinite(rawSingleEst) && rawSingleEst > price;
    const isCardOnlyNote =
      typeof item.cardPrice === 'number' &&
      item.cardPrice > 0 &&
      item.cardPrice < price &&
      !hasRegularPrice;
    const note =
      typeof item.combo.note === 'string' ? item.combo.note.trim() : '';
    const isDealLabelOnly = /^deal\s*:/i.test(note);
    if (isDealLabelOnly && !hasRegularPrice) {
      return {
        isCombo: false,
        packQty: 1,
        unitPrice: price,
        saving: 0,
        bestChoice: 'single',
        badgeText: '',
        detailText: note,
      };
    }
    if (hasRegularPrice || (note && !isCardOnlyNote)) {
      const regularPrice = hasRegularPrice ? round2(rawSingleEst) : undefined;
      const saving = regularPrice ? round2(regularPrice - price) : 0;
      return {
        isCombo: false,
        packQty: 1,
        unitPrice: price,
        saving,
        ...(regularPrice ? {regularPrice} : {}),
        bestChoice: 'single',
        badgeText: saving > 0 ? `Save ${formatZar(saving)}` : '',
        detailText:
          note ||
          (regularPrice
            ? `Was ${formatZar(regularPrice)} · Save ${formatZar(saving)}`
            : ''),
      };
    }
  }
  if (allowMultiBuy) {
    const m = item.name.match(/\bbuy(?:\s+any)?\s+(\d+)\b/i);
    if (m && Number(m[1]) > 1) {
      const qty = Number(m[1]);
      return {
        isCombo: true,
        packQty: qty,
        unitPrice: price / qty,
        saving: 0,
        bestChoice: 'single',
        badgeText: `Multi-buy (${qty}x)`,
        detailText: `${qty} for ${formatZar(price)} (${formatZar(price / qty)} each)`,
      };
    }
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

const BARE_PROMO_NAME_RE =
  /^\s*(?:any|buy|get|save|mix\s*(?:&|and)?\s*match|combo|special|deal|promo|each|bundle|\d+\s*for\s*r?\s*\d+(?:\.\d{1,2})?)\s*(?:\d+\s*)?(?:for\s*r?\s*\d+(?:\.\d{1,2})?)?\s*$/i;

function isBarePromoWithoutPhoto(entry: {
  name?: string;
  image?: string;
  image_web?: string;
  image_url?: string;
  fallbackImage?: string | null;
}): boolean {
  const name = String(entry.name || '').trim();
  if (!name || !BARE_PROMO_NAME_RE.test(name)) return false;
  return !(
    (typeof entry.image === 'string' && entry.image.trim()) ||
    (typeof entry.image_web === 'string' && entry.image_web.trim()) ||
    (typeof entry.image_url === 'string' && entry.image_url.trim()) ||
    (typeof entry.fallbackImage === 'string' && entry.fallbackImage.trim())
  );
}

function buildIndexedRawProduct(
  rawEntry: RawCatalogueItem | RawCatalogueTuple,
  shop: (typeof SHOPS)[number],
  idx: number
): IndexedProduct | null {
  const item = normalizeCataloguePromoItem(
    normalizeRawItem(rawEntry),
    shop.key
  );
  const price = Number(item.price) || 0;
  if (!item.name || price <= 0 || isBarePromoWithoutPhoto(item)) return null;
  const isNoCardOrMultiBuy =
    shop.key === 'dischem' || shop.key === 'clicks' || shop.key === 'takealot';
  const size = parseSize(item.name);
  const combo = computeComboInfo(item, {allowMultiBuy: !isNoCardOrMultiBuy});
  const multiBuy = isNoCardOrMultiBuy ? null : deriveMultiBuy({...item, price});
  const cardPrice =
    !isNoCardOrMultiBuy &&
    typeof item.cardPrice === 'number' &&
    item.cardPrice > 0
      ? item.cardPrice
      : price;
  const inferredCard = inferCardFromPromoText(
    shop.key,
    item.multiBuy?.note,
    item.combo?.note
  );
  const card = isNoCardOrMultiBuy
    ? (item.card ?? inferredCard)
    : (item.card ?? inferredCard ?? (cardPrice < price ? storeDefaultCard(shop.key) : null));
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
  const classified = classifyProduct(item.name, {
    includeAisle: true,
    sourceCategory: item.sourceCategory,
  });
  const searchTokenSet = buildProductTokenSet(item.name);
  return {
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
    ...(item.sourceCategory ? {sourceCategory: item.sourceCategory} : {}),
    size,
    packCount,
    searchTokenSet,
    combo,
    multiBuy,
    unitPrice,
    unitDisplay,
    eans: item.eans,
    url: item.url || shop.url,
    image: item.image,
    image_web: item.image_web,
    image_url: item.image_url,
    ...(typeof item.fallbackImage === 'string' && item.fallbackImage.trim()
      ? {fallbackImage: item.fallbackImage.trim()}
      : {}),
    ...(typeof item.validUntil === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(item.validUntil.trim())
      ? {validUntil: item.validUntil.trim()}
      : {}),
  };
}

function getHighResClock(): number {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

function yieldToEventLoop(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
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
      const built = buildIndexedRawProduct(rawEntry, shop, idx);
      if (built) products.push(built);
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

export async function indexCatalogueAsync(
  payload: RawCataloguePayload,
  source: CatalogueMeta['source'],
  lastSyncedAt = Date.now(),
  isActive: () => boolean = () => true,
  chunkBudgetMs = 10
): Promise<{products: IndexedProduct[]; meta: CatalogueMeta} | null> {
  if (!isActive()) return null;
  const products: IndexedProduct[] = [];
  const shopMetas = {} as Record<ShopKey, ShopMeta>;
  const safeBudget = Math.max(1, chunkBudgetMs);
  let sliceStart = getHighResClock();

  for (const shop of SHOPS) {
    const rawShop = payload.shops?.[shop.key];
    const items = Array.isArray(rawShop?.items) ? rawShop.items : [];
    shopMetas[shop.key] = {
      validFrom: rawShop?.validFrom || '',
      validUntil: rawShop?.validUntil || '',
      itemCount: items.length,
    };

    for (let idx = 0; idx < items.length; idx++) {
      const built = buildIndexedRawProduct(items[idx], shop, idx);
      if (built) products.push(built);
      if (idx > 0 && idx % 250 === 0 && getHighResClock() - sliceStart >= safeBudget) {
        await yieldToEventLoop();
        if (!isActive()) return null;
        sliceStart = getHighResClock();
      }
    }
  }

  return isActive()
    ? {
        products,
        meta: {
          updated: payload.updated || '',
          lastSyncedAt,
          source,
          shops: shopMetas,
        },
      }
    : null;
}

function hydrateCompactEntry(entry: CompactIndexEntry): IndexedProduct {
  const shopInfo = SHOPS.find((s) => s.key === entry.store);
  const price = Number(entry.price) || 0;
  const isNoCardOrMultiBuy =
    entry.store === 'dischem' || entry.store === 'clicks' || entry.store === 'takealot';
  const cardPrice =
    !isNoCardOrMultiBuy &&
    typeof entry.cardPrice === 'number' &&
    entry.cardPrice > 0
      ? entry.cardPrice
      : price;
  const inferredCard =
    entry.store === 'takealot'
      ? null
      : inferCardFromPromoText(
          entry.store,
          entry.multiBuy?.note,
          entry.comboNote
        );
  const card =
    entry.store === 'takealot'
      ? null
      : isNoCardOrMultiBuy
        ? (entry.card ?? inferredCard)
        : (entry.card ?? inferredCard ?? (cardPrice < price ? storeDefaultCard(entry.store) : null));
  const size = parseSize(entry.name);
  const multiBuy = isNoCardOrMultiBuy ? null : (entry.multiBuy ?? null);
  const packCount = parsePackCount(entry.name);
  const hasSingleDiscount =
    (typeof entry.regularPrice === 'number' && entry.regularPrice > price) ||
    Boolean(entry.comboNote);
  const combo = computeComboInfo(
    {
      name: entry.name,
      price,
      cardPrice: cardPrice < price ? cardPrice : undefined,
      multiBuy: multiBuy ?? undefined,
      combo: multiBuy
        ? {
            packQty: multiBuy.qty,
            singleEst: round2(multiBuy.singlePrice * multiBuy.qty),
            note: entry.comboNote || multiBuy.note,
          }
        : hasSingleDiscount
          ? {
              packQty: 1,
              singleEst: entry.regularPrice,
              note: entry.comboNote,
            }
          : undefined,
    },
    {allowMultiBuy: !isNoCardOrMultiBuy}
  );
  const unitPrice = computeUnitPrice(
    entry.name,
    price,
    cardPrice,
    size,
    multiBuy,
    packCount
  );
  let resolvedCategory: CategoryKey;
  let resolvedAisle: {aisleKey: string; aisle: string};
  if (entry.category && entry.aisleKey && entry.aisle) {
    resolvedCategory = entry.category;
    resolvedAisle = {aisleKey: entry.aisleKey, aisle: entry.aisle};
  } else {
    const classified = classifyProduct(entry.name, {
      includeAisle: true,
      sourceCategory: entry.sourceCategory,
    });
    resolvedCategory = classified.category;
    resolvedAisle = {aisleKey: classified.aisleKey, aisle: classified.aisle};
  }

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
    aisleKey: resolvedAisle.aisleKey,
    aisle: resolvedAisle.aisle,
    ...(entry.sourceCategory ? {sourceCategory: entry.sourceCategory} : {}),
    size,
    packCount,
    searchTokenSet: buildProductTokenSet(entry.name),
    combo,
    multiBuy,
    unitPrice,
    unitDisplay: unitPrice?.display || '',
    eans: entry.eans,
    url: entry.url || shopInfo?.url || 'https://www.grocerybuddyza.co.za/',
    image: entry.image,
    image_web: entry.image_web,
    image_url: entry.image_url,
    ...(typeof entry.fallbackImage === 'string' && entry.fallbackImage.trim()
      ? {fallbackImage: entry.fallbackImage.trim()}
      : {}),
    ...(typeof entry.validUntil === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(entry.validUntil.trim())
      ? {validUntil: entry.validUntil.trim()}
      : {}),
  };
}

function readSplitIndexEntries(
  payload: CatalogueSplitIndexPayload
): CompactIndexEntry[] {
  if (Array.isArray(payload.items) && payload.items.length > 0) {
    return payload.items;
  }
  const rows = payload.rows;
  const stores = payload.stores;
  const categories = payload.categories;
  const aisles = Array.isArray(payload.aisles) ? payload.aisles : null;
  if (!Array.isArray(rows) || !Array.isArray(stores) || !Array.isArray(categories)) {
    return [];
  }
  const entries: CompactIndexEntry[] = new Array(rows.length);
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const store = stores[row[0]];
    const category = categories[row[2]] ?? 'other';
    const meta = row[5];
    const aisleTuple =
      aisles && typeof meta?.a === 'number' ? aisles[meta.a] : undefined;
    entries[i] = {
      id: `${store}-${row[1]}`,
      name: row[3],
      price: row[4],
      store,
      category,
      ...(aisleTuple ? {aisleKey: aisleTuple[0], aisle: aisleTuple[1]} : {}),
      ...(meta?.cp !== undefined ? {cardPrice: meta.cp} : {}),
      ...(meta?.c !== undefined ? {card: meta.c} : {}),
      ...(meta?.e !== undefined ? {eans: meta.e} : {}),
      ...(meta?.rp !== undefined ? {regularPrice: meta.rp} : {}),
      ...(meta?.cn !== undefined ? {comboNote: meta.cn} : {}),
      ...(meta?.vu !== undefined ? {validUntil: meta.vu} : {}),
      ...(meta?.mb
        ? {
            multiBuy: {
              qty: meta.mb.q,
              bundlePrice: meta.mb.bp,
              singlePrice: meta.mb.sp,
            },
          }
        : {}),
      ...(meta?.iw !== undefined ? {image_web: meta.iw} : {}),
      ...(meta?.iu !== undefined ? {image_url: meta.iu} : {}),
      ...(meta?.fi !== undefined ? {fallbackImage: meta.fi} : {}),
      ...(meta?.sc !== undefined ? {sourceCategory: meta.sc} : {}),
    };
  }
  return entries;
}

export function indexSplitCatalogue(
  payload: CatalogueSplitIndexPayload,
  source: CatalogueMeta['source'],
  lastSyncedAt = Date.now()
): {products: IndexedProduct[]; meta: CatalogueMeta} {
  const products = readSplitIndexEntries(payload)
    .filter(
      (entry) =>
        entry &&
        entry.name &&
        Number(entry.price) > 0 &&
        !isBarePromoWithoutPhoto(entry)
    )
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

export async function indexSplitCatalogueAsync(
  payload: CatalogueSplitIndexPayload,
  source: CatalogueMeta['source'],
  lastSyncedAt = Date.now(),
  isActive: () => boolean = () => true,
  chunkBudgetMs = 10
): Promise<{products: IndexedProduct[]; meta: CatalogueMeta} | null> {
  if (!isActive()) return null;
  const items = readSplitIndexEntries(payload);
  const products: IndexedProduct[] = [];
  const safeBudget = Math.max(1, chunkBudgetMs);
  let sliceStart = getHighResClock();

  for (let i = 0; i < items.length; i++) {
    const entry = items[i];
    if (
      entry &&
      entry.name &&
      Number(entry.price) > 0 &&
      !isBarePromoWithoutPhoto(entry)
    ) {
      products.push(hydrateCompactEntry(entry));
    }
    if (i > 0 && i % 250 === 0 && getHighResClock() - sliceStart >= safeBudget) {
      await yieldToEventLoop();
      if (!isActive()) return null;
      sliceStart = getHighResClock();
    }
  }

  return isActive()
    ? {
        products,
        meta: {
          updated: payload.updated || '',
          lastSyncedAt,
          source,
          shops: payload.shops,
        },
      }
    : null;
}

export function mergeCategoryChunk(
  existing: IndexedProduct[],
  chunk: CatalogueCategoryChunkPayload
): IndexedProduct[] {
  const byId = new Map<string, IndexedProduct>();
  for (const item of chunk.items || []) {
    if (
      item &&
      item.id &&
      item.name &&
      Number(item.price) > 0 &&
      !isBarePromoWithoutPhoto(item)
    ) {
      byId.set(item.id, hydrateCompactEntry(item));
    }
  }
  if (byId.size === 0) return existing;
  const seenIds = new Set<string>();
  const merged = existing.map((item) => {
    seenIds.add(item.id);
    const rich = byId.get(item.id);
    if (!rich) return item;
    return {
      ...item,
      aisleKey: rich.aisleKey || item.aisleKey,
      aisle: rich.aisle || item.aisle,
      ...(rich.sourceCategory || item.sourceCategory
        ? {sourceCategory: rich.sourceCategory || item.sourceCategory}
        : {}),
      image: rich.image || item.image,
      image_web: rich.image_web || item.image_web,
      image_url: rich.image_url || item.image_url,
      ...(rich.fallbackImage || item.fallbackImage
        ? {fallbackImage: rich.fallbackImage || item.fallbackImage}
        : {}),
      url: rich.url || item.url,
      ...(rich.validUntil || item.validUntil
        ? {validUntil: rich.validUntil || item.validUntil}
        : {}),
      multiBuy: rich.multiBuy ?? item.multiBuy,
      combo:
        rich.combo.isCombo ||
        rich.combo.saving > 0 ||
        Boolean(rich.combo.detailText)
          ? rich.combo
          : item.combo,
      eans: rich.eans || item.eans,
      packCount: rich.packCount ?? item.packCount,
      searchTokenSet: rich.searchTokenSet ?? item.searchTokenSet,
    };
  });
  for (const [id, rich] of byId) {
    if (!seenIds.has(id)) {
      merged.push(rich);
    }
  }
  return merged;
}

const TOKEN_SYNONYMS: Record<string, string[]> = {
  boerewors: ['boerewors', 'boerwors', 'braaiwors'],
  wors: ['wors', 'boerewors', 'braaiwors'],
  droewors: ['droewors', 'drywors', 'dorswors'],
  chakalaka: ['chakalaka'],
  maize: ['maize', 'mielie', 'mealie', 'pap'],
  mielie: ['mielie', 'mealie', 'maize', 'pap'],
  mealie: ['mealie', 'mielie', 'maize', 'pap'],
  pap: ['pap', 'maize', 'mielie', 'mealie'],
  maas: ['maas', 'amasi'],
  amasi: ['amasi', 'maas'],
  cooldrink: ['cooldrink', 'soda', 'fizzy', 'fizzer'],
  soda: ['soda', 'cooldrink', 'fizzy', 'fizzer'],
  fizzy: ['fizzy', 'fizzer', 'cooldrink', 'soda'],
  fizzer: ['fizzer', 'fizzy', 'cooldrink', 'soda'],
  bikkies: ['bikkies', 'bikky', 'biscuit', 'biscuits', 'cookie', 'cookies'],
  bikky: ['bikky', 'bikkies', 'biscuit', 'biscuits', 'cookie', 'cookies'],
  biscuit: ['biscuit', 'biscuits', 'bikkies', 'cookie', 'cookies'],
  biscuits: ['biscuits', 'biscuit', 'bikkies', 'cookie', 'cookies'],
  diapers: ['diapers', 'diaper', 'nappies', 'nappy'],
  diaper: ['diaper', 'diapers', 'nappy', 'nappies'],
  nappies: ['nappies', 'nappy', 'diapers', 'diaper'],
  nappy: ['nappy', 'nappies', 'diaper', 'diapers'],
  mince: ['mince', 'minced'],
  ketchup: ['ketchup'],
  toilet: ['toilet', 'bathroom', 'bath'],
  tissue: ['tissue', 'paper', 'roll', 'rolls'],
  paper: ['paper', 'tissue'],
};

const EXTRA_NON_FOOD_STOP = new Set([
  'bicarbonate',
  'baking',
  'laundry',
  'stain',
  'fabric',
  'softener',
]);

export function normalizeSaText(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[ëéèê]/g, 'e')
    .replace(/[áàâ]/g, 'a')
    .replace(/[ïíî]/g, 'i')
    .replace(/[óòôö]/g, 'o')
    .replace(/\bboer\s*worse?\b/g, 'boerewors')
    .replace(/\bboerie\b/g, 'boerewors')
    .replace(/\bdro[e]?\s*wors\b|\bdorswors\b|\bdrywors\b/g, 'droewors')
    .replace(/\bchaka\s*laka\b/g, 'chakalaka')
    .replace(/\bm[ie]+lie\s*meal\b/g, 'maize meal')
    .replace(/\b(?:loo\s*rolls?|toilet\s*rolls?|toilet\s*paper|toilet\s*tissues?|bath(?:room)?\s*tissues?)\b/g, 'toilet tissue')
    .replace(/\b(?:cool\s*drinks?|cold\s*drinks?|cooldrinks?|soft\s*drinks?|fizzy\s*drinks?|fizzers?)\b/g, 'cooldrink')
    .replace(/\bground\s+beef\b/g, 'beef mince');
}

function addWordWithStems(set: Set<string>, word: string) {
  if (!word) return;
  set.add(word);
  if (word.length > 4 && word.endsWith('ies')) {
    set.add(word.slice(0, -3) + 'y');
  }
  if (word.length > 4 && word.endsWith('es')) {
    set.add(word.slice(0, -2));
  }
  if (word.length > 3 && word.endsWith('s')) {
    set.add(word.slice(0, -1));
  }
}

export function buildProductTokenSet(name: string): Set<string> {
  const normalized = normalizeSaText(name);
  const words = normalized.replace(/[^\w\s]/g, ' ').split(/\s+/).filter(Boolean);
  const set = new Set<string>();
  for (const w of words) {
    addWordWithStems(set, w);
  }
  // Compound phrase enrichments for accurate SA query bridging without false positives
  if (/\btomato\s+sauce\b/.test(normalized)) {
    set.add('ketchup');
  }
  if (/\bketchup\b/.test(normalized)) {
    set.add('tomato');
    set.add('sauce');
  }
  if (
    /\b(?:soft\s*drink|cooldrink|coca[- ]?cola|coke|fanta|sprite|stoney|spar-?letta|creme?\s*soda|pepsi|7up|mirinda|twist|iron\s*brew)\b/.test(
      normalized
    ) &&
    !words.some((w) => EXTRA_NON_FOOD_STOP.has(w))
  ) {
    set.add('cooldrink');
    set.add('soda');
  }
  if (/\b(?:mince|minced)\b/.test(normalized)) {
    set.add('mince');
  }
  return set;
}

export function getTokenVariants(token: string): string[] {
  const extra = TOKEN_SYNONYMS[token] || [];
  const base = [
    token,
    token.length > 4 && token.endsWith('ies') ? token.slice(0, -3) + 'y' : '',
    token.length > 4 && token.endsWith('es') ? token.slice(0, -2) : '',
    token.length > 3 && token.endsWith('s') ? token.slice(0, -1) : '',
    ...extra,
  ].filter((v) => v.length > 1);
  return [...new Set(base)];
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
  /\b(eggs?|rolls?|toilet\s+(?:rolls?|paper|tissues?)|loo\s+rolls?|tea\s*bags?|teabags?|pods?|slices?|pieces?|wipes?|napp(?:y|ies)|diapers?|pads?|sachets?|capsules?|tablets?)\b/i;

export function parsePackCount(name: string): number | null {
  // Ignore "N Ply" (e.g. "3 Ply") and "Size N" (e.g. "Size 3") so they are never treated as counts.
  const cleaned = String(name || '')
    .replace(/\b\d+\s*-?\s*ply\b/gi, ' ')
    .replace(/\bsize\s+\d+\b/gi, ' ');

  const multiBox = cleaned.match(/\b(\d+)\s*[x×]\s*(\d+)\s*(?:pack|pk|s)?\b/i);
  if (multiBox) {
    const a = Number(multiBox[1]);
    const b = Number(multiBox[2]);
    if (
      a > 1 &&
      b > 1 &&
      !/\b(?:ml|ltrs?|lt|litres?|l|g|gr|gms?|kgs?)\b/i.test(
        cleaned.slice(
          multiBox.index || 0,
          (multiBox.index || 0) + multiBox[0].length + 8
        )
      )
    ) {
      return a * b;
    }
  }
  if (/\bhalf\s*(?:a\s*)?dozen\b/i.test(cleaned)) return 6;
  const dozenM = cleaned.match(/\b(?:(\d+)\s*)?dozen\b/i);
  if (dozenM) {
    const mult = dozenM[1] ? Number(dozenM[1]) : 1;
    if (mult >= 1 && mult <= 12) return mult * 12;
  }
  const packOfM = cleaned.match(/\bpack\s+of\s+(\d+)\b/i);
  if (packOfM) {
    const n = Number(packOfM[1]);
    if (n >= 2 && n <= 500) return n;
  }
  const trayM =
    cleaned.match(/\btray\s*(?:of\s*)?(\d+)\b/i) ||
    cleaned.match(/\b(\d+)\s*[-\s]?tray\b/i);
  if (trayM) {
    const n = Number(trayM[1]);
    if (n >= 2 && n <= 500) return n;
  }
  const direct = cleaned.match(
    /\b(\d+)\s*(?:-?\s*(?:pack|pk|pck|pcs|pieces|per\s+pack|rolls?|eggs?|tea\s*bags?|teabags?|pods?|sachets?|capsules?|tablets?|pads?|wipes?|napp(?:y|ies)|diapers?|bars?|cans?|bottles?|tins?)|'?s\b)/i
  );
  if (direct) {
    const n = Number(direct[1]);
    if (n >= 2 && n <= 500) return n;
  }
  return null;
}

export interface ParsedQuery {
  qty: number;
  rest: string;
  normalizedRest: string;
  tokens: string[];
  wantSize: ParsedSize | null;
  wantPackCount: number | null;
  wantsCookingOil: boolean;
  wantsKetchupOrTomatoSauce: boolean;
  wantsPlainBread: boolean;
  breadColorWant: 'white' | 'brown' | null;
  stapleRule: StapleRule | null;
}

const LEADING_MULTIPACK_SIZE_RE = new RegExp(
  `^\\d+\\s*[x×]\\s*\\d+(?:[.,]\\d+)?\\s*${SIZE_UNIT_RE_SRC}\\b`,
  'i'
);
const TRAILING_MULTIPACK_SIZE_RE = new RegExp(
  `\\b\\d+(?:[.,]\\d+)?\\s*${SIZE_UNIT_RE_SRC}\\s*[x×]\\s*\\d+$`,
  'i'
);

export function parseSingleQuery(raw: string): ParsedQuery {
  let qty = 1;
  let rest = raw.trim();
  let wantPackCount: number | null = null;

  // Keep multipack sizes ("6 x 1L milk", "milk 1L x 6") intact for parseSize()
  const leadingMult = !LEADING_MULTIPACK_SIZE_RE.test(rest)
    ? rest.match(/^(\d+)\s*[x×]\s*(.+)$/i)
    : null;
  const trailingMult =
    !leadingMult && !TRAILING_MULTIPACK_SIZE_RE.test(rest)
      ? rest.match(/^(.+?)\s*[x×]\s*(\d+)$/i)
      : null;
  if (leadingMult) {
    qty = Math.min(99, Number(leadingMult[1]) || 1);
    rest = leadingMult[2].trim();
  } else if (trailingMult) {
    qty = Math.min(99, Number(trailingMult[2]) || 1);
    rest = trailingMult[1].trim();
  }

  // Handle "half dozen eggs", "dozen eggs", "tray of 30 eggs"
  if (/\bhalf\s*(?:a\s*)?dozen\b/i.test(rest)) {
    wantPackCount = 6;
    rest = rest.replace(/\bhalf\s*(?:a\s*)?dozen\b/gi, ' ').trim();
  } else {
    const dozenMatch = rest.match(/\b(?:(\d+)\s*)?dozen\b/i);
    if (dozenMatch) {
      const mult = dozenMatch[1] ? Number(dozenMatch[1]) : 1;
      if (mult >= 1 && mult <= 12) {
        wantPackCount = mult * 12;
        rest = rest.replace(dozenMatch[0], ' ').trim();
      }
    }
  }
  if (!wantPackCount) {
    const trayMatch =
      rest.match(/\btray\s*(?:of\s*)?(\d+)\b/i) ||
      rest.match(/\b(\d+)\s*[-\s]?tray\b/i);
    if (trayMatch) {
      const n = Number(trayMatch[1]);
      if (n >= 2 && n <= 200) {
        wantPackCount = n;
        rest = rest.replace(trayMatch[0], ' ').trim();
      }
    }
  }

  // Detect leading pack-count queries like "30 eggs", "18 toilet rolls", "6 eggs"
  const packPrefix = rest.match(/^(\d+)\s+(?![x×]\b)(.+)$/i);
  if (packPrefix) {
    const leadingNum = Number(packPrefix[1]);
    const afterNum = packPrefix[2].trim();
    const startsWithUnit =
      /^(?:kgs?|kilos?|gr|gms?|grams?|g|ml|ltrs?|lt|litres?|l|ℓ)\b/i.test(
        afterNum
      );
    if (!startsWithUnit) {
      if (PACK_COUNT_NOUN_RE.test(afterNum) || leadingNum >= 6) {
        wantPackCount = wantPackCount ?? leadingNum;
        rest = afterNum;
      } else if (!leadingMult && !trailingMult) {
        qty = Math.min(99, leadingNum || 1);
        rest = afterNum;
      }
    }
  }

  // Also detect trailing or inline pack count like "eggs 30", "18pk toilet paper"
  if (!wantPackCount) {
    const inlinePack = rest.match(
      /\b(\d+)\s*(?:-?\s*(?:pack|pk|pck|eggs|rolls|s)\b)/i
    );
    if (
      inlinePack &&
      !/\d+\s*(?:kgs?|gr|gms?|g|ml|ltrs?|lt|l|ℓ)\b/i.test(inlinePack[0])
    ) {
      const n = Number(inlinePack[1]);
      if (n >= 2 && n <= 200) {
        wantPackCount = n;
        rest = rest.replace(inlinePack[0], ' ').trim();
      }
    } else {
      const bareNum = rest.match(/\b(\d+)\b/);
      if (
        bareNum &&
        !/\d+\s*(?:kgs?|gr|gms?|g|ml|ltrs?|lt|l|ℓ)\b/i.test(rest) &&
        PACK_COUNT_NOUN_RE.test(rest)
      ) {
        const n = Number(bareNum[1]);
        if (n >= 2 && n <= 200) wantPackCount = n;
      }
    }
  }

  const wantSize = parseSize(rest);
  const rawLower = rest.toLowerCase();
  const normalizedRest = normalizeSaText(rest);

  const wantsCookingOil =
    /\boil\b/i.test(normalizedRest) &&
    !/\b(?:olive|avocado|avo|coconut|sesame|truffle|massage|essential|baby|hair|motor|engine|bio)\b/i.test(
      normalizedRest
    );
  const wantsKetchupOrTomatoSauce =
    /\btomato\s+sauce\b|\bketchup\b/i.test(normalizedRest);
  const wantsPlainBread =
    /\b(?:bread|loaf)\b/i.test(normalizedRest) &&
    !/\b(?:garlic|crumbs?|breadcrumbs?|banana|ginger|premix|mix|maker|toaster|bin|board|knife|flour)\b/i.test(
      normalizedRest
    );
  const breadColorWant: 'white' | 'brown' | null = wantsPlainBread
    ? /\bwhite\b/i.test(rawLower)
      ? 'white'
      : /\bbrown\b/i.test(rawLower)
        ? 'brown'
        : null
    : null;

  const tokens = normalizedRest
    .replace(/[^\w\s]/g, ' ')
    .split(/\s+/)
    .filter(
      (t) =>
        t &&
        t !== 'x' &&
        t !== '×' &&
        !STOP_WORDS.has(t) &&
        !/^\d+$/.test(t) &&
        !/^(?:\d+[x×])?\d+(?:[.,]\d+)?(?:kgs?|kilos?|gr|gms?|grams?|g|ml|ltrs?|lt|litres?|l)(?:[x×]\d+)?$/.test(
          t
        )
    )
    .slice(0, 8);

  const stapleRule = detectStapleRule(rest, wantSize, wantPackCount);

  return {
    qty,
    rest,
    normalizedRest,
    tokens,
    wantSize,
    wantPackCount,
    wantsCookingOil,
    wantsKetchupOrTomatoSauce,
    wantsPlainBread,
    breadColorWant,
    stapleRule,
  };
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

const COOKING_OIL_EXCLUDE_RE =
  /\b(?:olive|avocado|avo|coconut|sesame|truffle|flax|macadamia|grapeseed|essential|massage|spray|cook\s*'n\s*bake|spray\s*&\s*cook|baby\s*oil|hair\s*oil|bio-?oil|motor\s*oil)\b/i;
const COOKING_OIL_BOOST_RE =
  /\b(?:sunflower|canola|vegetable|cooking|sunfoil|excella|b-?well|nola|d'?lite)\b/i;
const SPECIALTY_BREAD_EXCLUDE_RE =
  /\b(?:garlic|breadcrumbs?|crumbs?|croutons?|banana\s*bread|ginger\s*bread|premix|bread\s*mix|bread\s*maker|toaster|bread\s*bin|bread\s*board|bread\s*knife|flour)\b/i;

const vocabCache = new WeakMap<IndexedProduct[], Map<string, number>>();

function getCatalogueVocabulary(catalogue: IndexedProduct[]): Map<string, number> {
  const existing = vocabCache.get(catalogue);
  if (existing) return existing;
  const counts = new Map<string, number>();
  for (const item of catalogue) {
    const words = item.lowerName.match(/[a-z]{3,}/g);
    if (!words) continue;
    for (const w of words) {
      counts.set(w, (counts.get(w) || 0) + 1);
    }
  }
  vocabCache.set(catalogue, counts);
  return counts;
}

function damerauLevenshtein(a: string, b: string, maxDist: number): number {
  const la = a.length;
  const lb = b.length;
  if (Math.abs(la - lb) > maxDist) return maxDist + 1;
  if (a === b) return 0;

  const dp: number[][] = Array.from({length: la + 1}, () =>
    new Array<number>(lb + 1).fill(0)
  );
  for (let i = 0; i <= la; i++) dp[i][0] = i;
  for (let j = 0; j <= lb; j++) dp[0][j] = j;

  for (let i = 1; i <= la; i++) {
    let rowMin = maxDist + 1;
    for (let j = 1; j <= lb; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let val = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
      if (
        i > 1 &&
        j > 1 &&
        a[i - 1] === b[j - 2] &&
        a[i - 2] === b[j - 1]
      ) {
        val = Math.min(val, dp[i - 2][j - 2] + 1);
      }
      dp[i][j] = val;
      if (val < rowMin) rowMin = val;
    }
    if (rowMin > maxDist) return maxDist + 1;
  }
  return dp[la][lb];
}

export function suggestFuzzyTokenCorrections(
  tokens: string[],
  catalogue: IndexedProduct[]
): {correctedTokens: string[]; changed: boolean} {
  if (!tokens.length || !catalogue.length) {
    return {correctedTokens: tokens, changed: false};
  }
  const vocab = getCatalogueVocabulary(catalogue);
  let changed = false;
  const correctedTokens = tokens.map((tok) => {
    const clean = tok.toLowerCase().trim();
    // Skip short words, digits, sizes, and mixed alphanumeric nonsense like "xyznonsense999"
    if (clean.length < 4 || !/^[a-z]+$/.test(clean)) return tok;
    if (vocab.has(clean)) return tok;

    // Allow 1 edit for 4-6 char words (covers transpositions like "mlik"->"milk", "bred"->"bread")
    // Allow up to 2 edits for 7+ char words with matching first letter & stricter length bound
    const maxDist = clean.length >= 7 ? 2 : 1;
    let bestWord = tok;
    let bestDist = maxDist + 1;
    let bestFreq = 0;

    for (const [word, freq] of vocab.entries()) {
      if (word.length < 3) continue;
      if (Math.abs(word.length - clean.length) > maxDist) continue;
      // For distance-2 candidates, require matching first character and avoid single-occurrence noise
      const localMax =
        maxDist === 2 && word[0] === clean[0] && freq >= 2 ? 2 : 1;
      if (localMax === 1 && Math.abs(word.length - clean.length) > 1) continue;
      const d = damerauLevenshtein(clean, word, localMax);
      if (d <= localMax) {
        // Require either same first char, or a transposition of the first 2 chars, so random words don't cross-match
        const firstOk =
          word[0] === clean[0] ||
          (d === 1 && word[0] === clean[1] && word[1] === clean[0]);
        if (!firstOk) continue;
        if (d < bestDist || (d === bestDist && freq > bestFreq)) {
          bestDist = d;
          bestWord = word;
          bestFreq = freq;
        }
      }
    }

    if (bestWord !== tok) {
      changed = true;
    }
    return bestWord;
  });

  return {correctedTokens, changed};
}

const tokenIndexCache = new WeakMap<
  IndexedProduct[],
  Map<string, number[]> | null
>();

function getCatalogueTokenIndex(
  catalogue: IndexedProduct[]
): Map<string, number[]> | null {
  const cached = tokenIndexCache.get(catalogue);
  if (cached !== undefined) return cached;
  if (catalogue.length < 64) {
    tokenIndexCache.set(catalogue, null);
    return null;
  }
  const index = new Map<string, number[]>();
  for (let i = 0; i < catalogue.length; i++) {
    const tokenSet = catalogue[i].searchTokenSet;
    if (!tokenSet) {
      tokenIndexCache.set(catalogue, null);
      return null;
    }
    tokenSet.forEach((tok) => {
      let bucket = index.get(tok);
      if (!bucket) {
        bucket = [];
        index.set(tok, bucket);
      }
      bucket.push(i);
    });
  }
  tokenIndexCache.set(catalogue, index);
  return index;
}

export function scoreCandidatesForQuery(
  parsed: ParsedQuery,
  catalogue: IndexedProduct[],
  strict: boolean,
  ownedCards: LoyaltyCardKey[] = []
) {
  const {
    tokens,
    wantSize,
    wantPackCount,
    wantsCookingOil,
    wantsKetchupOrTomatoSauce,
    wantsPlainBread,
    breadColorWant,
    stapleRule,
  } = parsed;
  const stapleColorWant: 'white' | 'brown' | null =
    stapleRule?.id === 'bread'
      ? breadColorWant
      : stapleRule?.id === 'sugar'
        ? /\bwhite\b/i.test(parsed.rest)
          ? 'white'
          : /\bbrown\b/i.test(parsed.rest)
            ? 'brown'
            : null
        : null;
  const queryAisle = classifyProduct(tokens.join(' '));
  const queryTypeSpec = inferQueryTypeSpec(parsed.normalizedRest || parsed.rest, tokens);
  const core = tokens.filter((t) => !GENERIC_TOKENS.has(t));
  const mustHave = core.length ? core : tokens;
  const headToken = mustHave[mustHave.length - 1];
  const tokenVariants = tokens.map((t) => ({
    token: t,
    isCore: mustHave.includes(t),
    isHead: t === headToken,
    variants: getTokenVariants(t),
  }));

  const results: Array<{
    c: IndexedProduct;
    score: number;
    hits: number;
    coreHits: number;
    offTopic: number;
    unitCost: number;
    singlePrice: number;
  }> = [];

  const tokenIndex = strict ? getCatalogueTokenIndex(catalogue) : null;
  let candidateIndices: number[] | null = null;
  if (tokenIndex) {
    const seenIdx = new Set<number>();
    const list: number[] = [];
    for (let j = 0; j < tokenVariants.length; j++) {
      const variants = tokenVariants[j].variants;
      for (let k = 0; k < variants.length; k++) {
        const bucket = tokenIndex.get(variants[k]);
        if (!bucket) continue;
        for (let b = 0; b < bucket.length; b++) {
          const idx = bucket[b];
          if (!seenIdx.has(idx)) {
            seenIdx.add(idx);
            list.push(idx);
          }
        }
      }
    }
    if (list.length > 1) {
      list.sort((a, b) => a - b);
    }
    candidateIndices = list;
  }

  const loopCount = candidateIndices ? candidateIndices.length : catalogue.length;
  for (let loopIdx = 0; loopIdx < loopCount; loopIdx++) {
    const c = catalogue[candidateIndices ? candidateIndices[loopIdx] : loopIdx];
    if (
      stapleRule &&
      !matchesStapleRule(c, stapleRule, {wantColor: stapleColorWant})
    ) {
      continue;
    }
    if (queryTypeSpec && !isProductCompatibleWithQueryType(c, queryTypeSpec)) {
      continue;
    }
    const tokenSet = c.searchTokenSet;
    let score = 0;
    let hits = 0;
    let coreHits = 0;
    let headHit = false;

    for (let j = 0; j < tokenVariants.length; j++) {
      const tv = tokenVariants[j];
      let hit = false;
      if (strict && tokenSet) {
        for (let k = 0; k < tv.variants.length; k++) {
          if (tokenSet.has(tv.variants[k])) {
            hit = true;
            break;
          }
        }
      } else {
        for (let k = 0; k < tv.variants.length; k++) {
          if (c.lowerName.includes(tv.variants[k])) {
            hit = true;
            break;
          }
        }
      }
      if (hit) {
        hits++;
        if (tv.isCore) coreHits++;
        if (tv.isHead) headHit = true;
        score += GENERIC_TOKENS.has(tv.token)
          ? 1
          : tv.token.length > 3
            ? 3
            : 2;
      }
    }

    if (hits === 0) continue;

    // Multi-word query guard: prevent 1-word adjective hit like "white" matching "white wine" for "white bread"
    if (strict && mustHave.length >= 2 && !headHit && hits < mustHave.length) {
      continue;
    }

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

    if (wantsCookingOil) {
      if (c.category !== 'pantry') {
        if (strict) continue;
        score -= 18;
      }
      if (COOKING_OIL_EXCLUDE_RE.test(c.lowerName)) {
        score -= 25;
      } else if (COOKING_OIL_BOOST_RE.test(c.lowerName)) {
        score += 6;
      }
    }

    if (wantsPlainBread) {
      if (SPECIALTY_BREAD_EXCLUDE_RE.test(c.lowerName)) {
        score -= 25;
      }
      if (c.category !== 'bakery' && strict) {
        score -= 12;
      }
      if (breadColorWant === 'white') {
        if (tokenSet?.has('white') || /\bwhite\b/i.test(c.lowerName)) {
          score += 8;
        } else if (
          /\b(?:brown|wholewheat|whole\s*wheat|rye|seeded|high\s*fibre|low\s*gi)\b/i.test(
            c.lowerName
          )
        ) {
          score -= 18;
        }
      } else if (breadColorWant === 'brown') {
        if (tokenSet?.has('brown') || /\bbrown\b/i.test(c.lowerName)) {
          score += 8;
        } else if (/\bwhite\b/i.test(c.lowerName)) {
          score -= 18;
        }
      }
    }

    if (wantsKetchupOrTomatoSauce) {
      if (c.aisleKey === 'pantry-oils-sauces') score += 5;
      if (/\b(?:pilchards|sardines|tuna|baked\s*beans|pasta|spaghetti)\b/i.test(c.lowerName)) {
        score -= 14;
      }
    }

    if (wantSize && c.size) {
      if (c.size.vol !== wantSize.vol) {
        score -= 8;
      } else {
        const diff =
          Math.abs(c.size.base - wantSize.base) / Math.max(wantSize.base, 1);
        if (diff < 0.05) score += 14;
        else if (diff < 0.25) score += 7;
        else if (diff < 0.6) score += 2;
        else score -= 4;
        score += 2;
        if (wantSize.packCount && wantSize.packCount > 1) {
          score += c.size.packCount === wantSize.packCount ? 6 : -4;
        } else if (c.size.packCount && c.size.packCount > 1) {
          score -= 2;
        }
      }
    }

    if (wantPackCount) {
      const cPack = c.packCount ?? parsePackCount(c.name);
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

    if (score <= 0) continue;
    if (strict && coreHits <= 0) continue;

    results.push({
      c,
      score,
      hits,
      coreHits,
      offTopic,
      unitCost: getEffectiveUnitCost(c, ownedCards),
      singlePrice: getSingleUnitPrice(c, ownedCards),
    });
  }

  return results.sort(
    (a, b) =>
      b.score - a.score ||
      compareOffersByValue(a.c, b.c, ownedCards)
  );
}

function formatSizeShort(size: ParsedSize | null, packCount?: number | null): string {
  if (size && size.base > 0) {
    if (size.vol) {
      return size.base >= 1000
        ? `${Number((size.base / 1000).toFixed(2))}L`
        : `${Math.round(size.base)}ml`;
    }
    return size.base >= 1000
      ? `${Number((size.base / 1000).toFixed(2))}kg`
      : `${Math.round(size.base)}g`;
  }
  if (packCount && packCount > 1) return `${packCount}pk`;
  return '';
}

function computeMedianSize(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

function getStapleColorWant(parsed: ParsedQuery): 'white' | 'brown' | null {
  if (parsed.stapleRule?.id === 'bread') return parsed.breadColorWant;
  if (parsed.stapleRule?.id === 'sugar') {
    if (/\bwhite\b/i.test(parsed.rest)) return 'white';
    if (/\bbrown\b/i.test(parsed.rest)) return 'brown';
  }
  return null;
}

function pickSizeAlignedStoreMatches(
  pool: ReturnType<typeof scoreCandidatesForQuery>,
  parsed: ParsedQuery
): Partial<Record<ShopKey, string>> {
  const picks: Partial<Record<ShopKey, string>> = {};
  if (!pool.length) return picks;

  if (parsed.stapleRule) {
    const rule = parsed.stapleRule;
    const explicitSize =
      rule.sizeKind === 'count'
        ? parsed.wantPackCount
        : (parsed.wantSize?.base ?? null);
    const targetSize = resolveStapleTargetSize(
      rule,
      pool.map((x) => ({store: x.c.store, product: x.c})),
      explicitSize
    );
    const wantColor = getStapleColorWant(parsed);
    const targetPool = pool.filter((x) =>
      matchesStapleRule(x.c, rule, {wantColor, targetSize})
    );
    for (const shop of SHOPS) {
      const storeCandidates = targetPool
        .filter((x) => x.c.store === shop.key)
        .sort(
          (a, b) =>
            b.score - a.score ||
            a.unitCost - b.unitCost ||
            a.singlePrice - b.singlePrice
        );
      if (storeCandidates[0]) {
        picks[shop.key] = storeCandidates[0].c.id;
      }
    }
    return picks;
  }

  const topScore = pool[0].score;
  // When user didn't request a specific size or pack count, align around a comparable retail size
  if (!parsed.wantSize && !parsed.wantPackCount) {
    const initialSized: ParsedSize[] = [];
    let volVotes = 0;
    let massVotes = 0;
    for (const shop of SHOPS) {
      const topForShop = pool.find((x) => x.c.store === shop.key);
      if (topForShop && topForShop.score >= topScore - 4 && topForShop.c.size) {
        initialSized.push(topForShop.c.size);
        if (topForShop.c.size.vol) volVotes++;
        else massVotes++;
      }
    }

    if (initialSized.length >= 2) {
      const targetVol = volVotes >= massVotes;
      const alignedPoolSizes = initialSized
        .filter((s) => s.vol === targetVol)
        .map((s) => s.base);
      const anchor = computeMedianSize(
        alignedPoolSizes.length ? alignedPoolSizes : initialSized.map((s) => s.base)
      );

      for (const shop of SHOPS) {
        const shopCandidates = pool.filter(
          (x) => x.c.store === shop.key && x.score >= topScore - 4
        );
        const comparable = shopCandidates
          .filter((x) => {
            if (!x.c.size || x.c.size.vol !== targetVol) return false;
            const ratio = x.c.size.base / Math.max(anchor, 1);
            return ratio >= 0.68 && ratio <= 1.45;
          })
          .sort(
            (a, b) =>
              a.unitCost - b.unitCost ||
              a.singlePrice - b.singlePrice ||
              b.score - a.score
          );
        if (comparable[0]) {
          picks[shop.key] = comparable[0].c.id;
        } else {
          const fallback = pool.find((x) => x.c.store === shop.key);
          if (fallback) picks[shop.key] = fallback.c.id;
        }
      }
      return picks;
    }
  }

  for (const shop of SHOPS) {
    const best = pool.find((x) => x.c.store === shop.key);
    if (best) picks[shop.key] = best.c.id;
  }
  return picks;
}

export type NeedComparisonAnchor =
  | {kind: 'size'; vol: boolean; base: number; label: string}
  | {kind: 'count'; base: number; label: string};

export interface NeedOfferEvaluation {
  comparable: boolean;
  packsNeeded: number;
  reason?: string;
}

const CLOSE_SIZE_MIN_RATIO = 0.85;
const CLOSE_SIZE_MAX_RATIO = 1.18;
const MAX_PACK_SCALE = 12;

function isExactPackMultiple(targetTotal: number, packBase: number): number | null {
  if (targetTotal <= 0 || packBase <= 0) return null;
  const k = targetTotal / packBase;
  const rounded = Math.round(k);
  if (rounded < 1 || rounded > MAX_PACK_SCALE) return null;
  if (Math.abs(k - rounded) > 0.02 * rounded) return null;
  return rounded;
}

export function getNeedComparisonAnchor(
  need: ListNeed,
  byId: Map<string, IndexedProduct>
): NeedComparisonAnchor | null {
  const entries = (Object.entries(need.picks) as Array<[ShopKey, string]>)
    .map(([store, id]) => ({store, product: id ? byId.get(id) : undefined}))
    .filter((x): x is {store: ShopKey; product: IndexedProduct} =>
      Boolean(x.product)
    );
  if (entries.length < 2) return null;

  const parsed = parseSingleQuery(need.raw || need.need);
  if (parsed.wantSize && parsed.wantSize.base > 0) {
    return {
      kind: 'size',
      vol: parsed.wantSize.vol,
      base: parsed.wantSize.base,
      label: formatSizeShort(parsed.wantSize),
    };
  }

  const sized = entries.filter((x) => x.product.size && x.product.size.base > 0);
  if (sized.length >= 1) {
    let volCount = 0;
    for (const s of sized) if (s.product.size!.vol) volCount++;
    const majorityVol = volCount >= sized.length / 2;
    const bases = sized
      .filter((s) => s.product.size!.vol === majorityVol)
      .map((s) => s.product.size!.base);
    if (bases.length >= 1) {
      const anchor = computeMedianSize(bases);
      return {
        kind: 'size',
        vol: majorityVol,
        base: anchor,
        label: formatSizeShort({base: anchor, vol: majorityVol}),
      };
    }
  }

  if (parsed.wantPackCount && parsed.wantPackCount > 1) {
    return {
      kind: 'count',
      base: parsed.wantPackCount,
      label: `${parsed.wantPackCount}pk`,
    };
  }

  const counted = entries.filter(
    (x) => (x.product.packCount ?? parsePackCount(x.product.name) ?? 0) > 1
  );
  if (counted.length >= 1) {
    const counts = counted.map(
      (c) => c.product.packCount ?? parsePackCount(c.product.name)!
    );
    const anchorPack = computeMedianSize(counts);
    return {
      kind: 'count',
      base: anchorPack,
      label: `${anchorPack}pk`,
    };
  }

  return null;
}

export function evaluateNeedOffer(
  need: ListNeed,
  product: IndexedProduct,
  anchor: NeedComparisonAnchor | null
): NeedOfferEvaluation {
  const qty = Math.max(1, Math.floor(need.qty || 1));
  if (!anchor) return {comparable: true, packsNeeded: qty};

  if (anchor.kind === 'size') {
    const sz = product.size;
    if (!sz || sz.base <= 0) {
      return {
        comparable: false,
        packsNeeded: qty,
        reason: `Size not listed vs ${anchor.label} — needs your choice`,
      };
    }
    if (sz.vol !== anchor.vol) {
      const curLabel = formatSizeShort(sz);
      return {
        comparable: false,
        packsNeeded: qty,
        reason: curLabel
          ? `Different unit (${curLabel} vs ${anchor.label}) — needs your choice`
          : 'Different unit — needs your choice',
      };
    }

    const perUnitRatio = sz.base / Math.max(anchor.base, 1);
    if (perUnitRatio >= CLOSE_SIZE_MIN_RATIO && perUnitRatio <= CLOSE_SIZE_MAX_RATIO) {
      return {comparable: true, packsNeeded: qty};
    }

    const totalTarget = anchor.base * qty;
    const packs = isExactPackMultiple(totalTarget, sz.base);
    if (packs !== null) {
      return {comparable: true, packsNeeded: packs};
    }

    const curLabel = formatSizeShort(sz);
    return {
      comparable: false,
      packsNeeded: qty,
      reason:
        curLabel && anchor.label
          ? `Different size (${curLabel} vs ${anchor.label}) — needs your choice`
          : 'Different size — needs your choice',
    };
  }

  // Count-based anchor (e.g. eggs 18s vs 6s vs 30s)
  const cnt = product.packCount ?? parsePackCount(product.name);
  if (!cnt || cnt <= 0) {
    return {
      comparable: false,
      packsNeeded: qty,
      reason: `Pack size not listed vs ${anchor.label} — needs your choice`,
    };
  }
  if (cnt === anchor.base) {
    return {comparable: true, packsNeeded: qty};
  }
  const totalTarget = anchor.base * qty;
  const packs = isExactPackMultiple(totalTarget, cnt);
  if (packs !== null) {
    return {comparable: true, packsNeeded: packs};
  }
  return {
    comparable: false,
    packsNeeded: qty,
    reason: `Different pack (${cnt} vs ${anchor.base}) — needs your choice`,
  };
}

export function getNeedSizeMismatches(
  need: ListNeed,
  byId: Map<string, IndexedProduct>
): Partial<Record<ShopKey, string>> {
  const anchor = getNeedComparisonAnchor(need, byId);
  if (!anchor) return {};

  const out: Partial<Record<ShopKey, string>> = {};
  for (const [store, id] of Object.entries(need.picks) as Array<[ShopKey, string]>) {
    const product = id ? byId.get(id) : undefined;
    if (!product) continue;
    const evalOffer = evaluateNeedOffer(need, product, anchor);
    if (!evalOffer.comparable) {
      out[store] = evalOffer.reason || 'Different size — needs your choice';
    }
  }
  return out;
}

export function matchShoppingList(
  inputText: string,
  catalogue: IndexedProduct[],
  ownedCards: LoyaltyCardKey[] = [],
  pinnedOverrides?: Record<string, string>
): {needs: ListNeed[]; missed: string[]} {
  const parts = inputText
    .split(/[,\n;]+|\s+and\s+/i)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 40);

  const byId = pinnedOverrides ? new Map(catalogue.map((p) => [p.id, p])) : null;
  const needs: ListNeed[] = [];
  const missed: string[] = [];

  parts.forEach((raw, index) => {
    const parsed = parseSingleQuery(raw);
    if (!parsed.tokens.length) return;

    let scored = scoreCandidatesForQuery(parsed, catalogue, true, ownedCards);
    if (!scored.length) {
      scored = scoreCandidatesForQuery(parsed, catalogue, false, ownedCards);
    }
    if (!scored.length && !parsed.stapleRule) {
      const fuzzy = suggestFuzzyTokenCorrections(parsed.tokens, catalogue);
      if (fuzzy.changed) {
        const fuzzyParsed = {
          ...parsed,
          tokens: fuzzy.correctedTokens,
          normalizedRest: fuzzy.correctedTokens.join(' '),
        };
        scored = scoreCandidatesForQuery(fuzzyParsed, catalogue, true, ownedCards);
        if (!scored.length) {
          scored = scoreCandidatesForQuery(fuzzyParsed, catalogue, false, ownedCards);
        }
      }
    }
    const cleanMatches = scored.filter((x) => x.offTopic === 0);
    const pool = cleanMatches.length ? cleanMatches : scored;
    const picks = pickSizeAlignedStoreMatches(pool, parsed);

    const needLabel = parsed.wantPackCount
      ? `${parsed.wantPackCount} ${parsed.tokens.join(' ')}`
      : parsed.tokens.join(' ');
    const overrideKeyCandidates = [
      raw.toLowerCase().trim(),
      parsed.normalizedRest.toLowerCase().trim(),
      needLabel.toLowerCase().trim(),
    ];
    if (pinnedOverrides && byId) {
      for (const key of overrideKeyCandidates) {
        const overrideId = pinnedOverrides[key];
        const pinnedProd = overrideId ? byId.get(overrideId) : undefined;
        if (pinnedProd) {
          picks[pinnedProd.store] = pinnedProd.id;
          break;
        }
      }
    }

    if (!Object.keys(picks).length) {
      missed.push(raw);
      return;
    }

    needs.push({
      id: `need-${Date.now()}-${index}`,
      need: needLabel,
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
  loyaltyProgram: LoyaltyProgramName;
  best: IndexedProduct | null;
  alternatives: IndexedProduct[];
  totalMatches?: number;
  bestSaving: number;
  vsDearestSaving: number;
  sizeNote?: string;
}

export interface SingleItemSearchResult {
  query: string;
  fuzzyCorrectedQuery?: string;
  cheapestProduct: IndexedProduct | null;
  dearestPrice: number;
  saveVsDearest: number;
  xtraSavingsAmount: number;
  smartShopperAmount: number;
  wRewardsAmount: number;
  makroMCardAmount: number;
  betterRewardsAmount: number;
  clubCardAmount: number;
  perStore: SingleItemStoreResult[];
  allMatches: IndexedProduct[];
}

export function searchSingleItemComparison(
  rawQuery: string,
  catalogue: IndexedProduct[],
  ownedCards: LoyaltyCardKey[] = []
): SingleItemSearchResult | null {
  const trimmed = rawQuery.trim();
  if (!trimmed) return null;

  // Support direct barcode digit searches (6-14 digits) pre-filled from Barcode Scanner
  const digitsOnly = trimmed.replace(/\s+/g, '');
  if (/^\d{6,14}$/.test(digitsOnly)) {
    const variants = new Set<string>([digitsOnly]);
    if (digitsOnly.length === 12) variants.add(`0${digitsOnly}`);
    if (digitsOnly.length === 13 && digitsOnly.startsWith('0')) {
      variants.add(digitsOnly.slice(1));
    }
    const eanMatches = catalogue.filter((p) =>
      p.eans?.some((ean) => variants.has(ean))
    );
    if (eanMatches.length > 0) {
      return searchSingleItemComparison(eanMatches[0].name, catalogue, ownedCards);
    }
    return {
      query: trimmed,
      cheapestProduct: null,
      dearestPrice: 0,
      saveVsDearest: 0,
      xtraSavingsAmount: 0,
      smartShopperAmount: 0,
      wRewardsAmount: 0,
      makroMCardAmount: 0,
      betterRewardsAmount: 0,
      clubCardAmount: 0,
      perStore: SHOPS.map((shop) => ({
        store: shop.key,
        label: shop.label,
        loyaltyProgram:
          shop.key === 'pnp'
            ? 'Smart Shopper'
            : shop.key === 'spar'
              ? 'SPAR Rewards'
              : shop.key === 'woolworths'
                ? 'WRewards'
                : shop.key === 'makro'
                  ? 'Makro mCard'
                  : shop.key === 'dischem'
                    ? 'Better Rewards'
                    : shop.key === 'clicks'
                      ? 'ClubCard'
                      : shop.key === 'takealot'
                        ? 'No loyalty card'
                        : 'Xtra Savings',
        best: null,
        alternatives: [],
        totalMatches: 0,
        bestSaving: 0,
        vsDearestSaving: 0,
      })),
      allMatches: [],
    };
  }

  let parsed = parseSingleQuery(trimmed);
  if (!parsed.tokens.length) return null;

  let fuzzyCorrectedQuery: string | undefined;
  let scored = scoreCandidatesForQuery(parsed, catalogue, true, ownedCards);
  if (!scored.length) {
    scored = scoreCandidatesForQuery(parsed, catalogue, false, ownedCards);
  }
  if (!scored.length && !parsed.stapleRule) {
    const fuzzy = suggestFuzzyTokenCorrections(parsed.tokens, catalogue);
    if (fuzzy.changed) {
      const rebuilt = parsed.wantSize
        ? `${fuzzy.correctedTokens.join(' ')} ${formatSizeShort(parsed.wantSize)}`
        : fuzzy.correctedTokens.join(' ');
      const fuzzyParsed = parseSingleQuery(rebuilt);
      let fuzzyScored = scoreCandidatesForQuery(
        fuzzyParsed,
        catalogue,
        true,
        ownedCards
      );
      if (!fuzzyScored.length) {
        fuzzyScored = scoreCandidatesForQuery(
          fuzzyParsed,
          catalogue,
          false,
          ownedCards
        );
      }
      if (fuzzyScored.length > 0) {
        parsed = fuzzyParsed;
        scored = fuzzyScored;
        fuzzyCorrectedQuery = rebuilt.trim();
      }
    }
  }

  const cleanMatches = scored.filter((x) => x.offTopic === 0);
  const pool = cleanMatches.length ? cleanMatches : scored;

  const topScore = pool[0]?.score ?? 0;
  let relevant = pool;
  if (parsed.stapleRule) {
    const rule = parsed.stapleRule;
    const explicitSize =
      rule.sizeKind === 'count'
        ? parsed.wantPackCount
        : (parsed.wantSize?.base ?? null);
    const targetSize = resolveStapleTargetSize(
      rule,
      pool.map((x) => ({store: x.c.store, product: x.c})),
      explicitSize
    );
    const wantColor = getStapleColorWant(parsed);
    relevant = pool.filter((x) =>
      matchesStapleRule(x.c, rule, {wantColor, targetSize})
    );
  } else {
    const threshold = parsed.wantPackCount
      ? Math.max(4, topScore - 8)
      : Math.max(2, topScore - 9);
    relevant = pool.filter(
      (x) =>
        x.score >= threshold &&
        (pool[0]?.hits === parsed.tokens.length
          ? x.hits === parsed.tokens.length
          : true)
    );
  }

  // Determine comparable anchor size across top-tier per-store offers when user omitted size
  let anchorSize: {base: number; vol: boolean} | null = null;
  if (!parsed.stapleRule && !parsed.wantSize && !parsed.wantPackCount && relevant.length > 1) {
    const sizeSamples: ParsedSize[] = [];
    for (const shop of SHOPS) {
      const top = relevant.find(
        (x) => x.c.store === shop.key && x.score >= topScore - 4 && x.c.size
      );
      if (top?.c.size) sizeSamples.push(top.c.size);
    }
    if (sizeSamples.length >= 2) {
      let volCount = 0;
      for (const s of sizeSamples) if (s.vol) volCount++;
      const majVol = volCount >= sizeSamples.length / 2;
      const bases = sizeSamples
        .filter((s) => s.vol === majVol)
        .map((s) => s.base);
      anchorSize = {
        base: computeMedianSize(bases.length ? bases : sizeSamples.map((s) => s.base)),
        vol: majVol,
      };
    }
  }

  const perStoreRaw = SHOPS.map((shop) => {
    const storeHits = relevant
      .filter((x) => x.c.store === shop.key)
      .sort((a, b) => {
        if (anchorSize) {
          const aAligned =
            a.c.size &&
            a.c.size.vol === anchorSize.vol &&
            a.c.size.base / Math.max(anchorSize.base, 1) >= 0.68 &&
            a.c.size.base / Math.max(anchorSize.base, 1) <= 1.45 &&
            a.score >= topScore - 4;
          const bAligned =
            b.c.size &&
            b.c.size.vol === anchorSize.vol &&
            b.c.size.base / Math.max(anchorSize.base, 1) >= 0.68 &&
            b.c.size.base / Math.max(anchorSize.base, 1) <= 1.45 &&
            b.score >= topScore - 4;
          if (aAligned !== bAligned) return aAligned ? -1 : 1;
        }
        return (
          b.score - a.score ||
          compareOffersByValue(a.c, b.c, ownedCards)
        );
      })
      .map((x) => x.c);

    const seenNames = new Set<string>();
    const uniqueHits: IndexedProduct[] = [];
    for (const item of storeHits) {
      if (seenNames.has(item.lowerName)) continue;
      seenNames.add(item.lowerName);
      uniqueHits.push(item);
    }
    const loyaltyProgram: LoyaltyProgramName =
      shop.key === 'pnp'
        ? 'Smart Shopper'
        : shop.key === 'spar'
          ? 'SPAR Rewards'
          : shop.key === 'woolworths'
            ? 'WRewards'
            : shop.key === 'makro'
              ? 'Makro mCard'
              : shop.key === 'dischem'
                ? 'Better Rewards'
                : shop.key === 'clicks'
                  ? 'ClubCard'
                  : shop.key === 'takealot'
                    ? 'No loyalty card'
                    : 'Xtra Savings';
    const topOffers = uniqueHits.slice(0, 20);
    const best = topOffers[0] || null;
    let sizeNote: string | undefined;
    if (best?.size && anchorSize) {
      const ratio = best.size.base / Math.max(anchorSize.base, 1);
      if (best.size.vol !== anchorSize.vol || ratio > 1.45 || ratio < 0.68) {
        const curLbl = formatSizeShort(best.size);
        const ancLbl = formatSizeShort(anchorSize);
        if (curLbl && ancLbl && curLbl !== ancLbl) {
          sizeNote = `Different size (${curLbl} vs ${ancLbl})`;
        }
      }
    }
    const maxOfferSave = topOffers.reduce(
      (max, item) => Math.max(max, getProductSavingAmount(item, ownedCards)),
      0
    );
    const maxLoyaltyCardSave = topOffers.reduce((max, item) => {
      if (!item.card || !ownedCards.includes(item.card)) return max;
      const saved =
        item.multiBuy && item.multiBuy.qty > 1
          ? computeProductCostForQty(item, item.multiBuy.qty, ownedCards).cardSaved
          : item.cardPrice > 0 && item.cardPrice < item.price
            ? round2(item.price - item.cardPrice)
            : 0;
      return Math.max(max, saved);
    }, 0);
    return {
      store: shop.key,
      label: shop.label,
      loyaltyProgram,
      best,
      alternatives: topOffers.slice(1, 20),
      totalMatches: uniqueHits.length,
      bestSaving: round2(maxOfferSave),
      loyaltyCardSaving: round2(maxLoyaltyCardSave),
      vsDearestSaving: 0,
      ...(sizeNote ? {sizeNote} : {}),
    };
  });

  // Use single-unit (qty = 1) price so multi-buy bundles don't masquerade as dearest single items
  const bestSinglePrices = perStoreRaw
    .map((r) => r.best)
    .filter((p): p is IndexedProduct => Boolean(p))
    .map((p) => getSingleUnitPrice(p, ownedCards));
  const dearestPriceEff = bestSinglePrices.length
    ? Math.max(...bestSinglePrices)
    : 0;
  const cheapestPriceEff = bestSinglePrices.length
    ? Math.min(...bestSinglePrices)
    : 0;

  const allBestOffers = perStoreRaw
    .map((r) => r.best)
    .filter((p): p is IndexedProduct => Boolean(p));
  const preferredUnitKind = getMajorityUnitKind(allBestOffers);

  const loyaltySavingByStore = new Map<ShopKey, number>(
    perStoreRaw.map((r) => [r.store, r.loyaltyCardSaving])
  );

  const perStore: SingleItemStoreResult[] = perStoreRaw
    .map(({loyaltyCardSaving: _lc, ...row}) => {
      const singleP = row.best ? getSingleUnitPrice(row.best, ownedCards) : 0;
      const vsDearest =
        row.best && dearestPriceEff > singleP + 0.01
          ? round2(dearestPriceEff - singleP)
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
        return compareOffersByValue(
          a.best,
          b.best,
          ownedCards,
          preferredUnitKind
        );
      }
      if (a.best) return -1;
      if (b.best) return 1;
      return 0;
    });

  const bestPrices = perStore
    .map((r) => r.best)
    .filter((p): p is IndexedProduct => Boolean(p))
    .sort((a, b) =>
      compareOffersByValue(a, b, ownedCards, preferredUnitKind)
    );

  const cheapestProduct = bestPrices[0] || null;
  const saveVsDearest =
    cheapestProduct && dearestPriceEff > cheapestPriceEff + 0.01
      ? round2(dearestPriceEff - cheapestPriceEff)
      : 0;

  const maxLoyaltyFor = (program: LoyaltyProgramName) =>
    round2(
      Math.max(
        0,
        ...perStore
          .filter((r) => r.loyaltyProgram === program)
          .map((r) => loyaltySavingByStore.get(r.store) ?? 0)
      )
    );

  const xtraSavingsAmount = maxLoyaltyFor('Xtra Savings');
  const smartShopperAmount = maxLoyaltyFor('Smart Shopper');
  const wRewardsAmount = maxLoyaltyFor('WRewards');
  const makroMCardAmount = maxLoyaltyFor('Makro mCard');
  const betterRewardsAmount = maxLoyaltyFor('Better Rewards');
  const clubCardAmount = maxLoyaltyFor('ClubCard');

  return {
    query: trimmed,
    ...(fuzzyCorrectedQuery ? {fuzzyCorrectedQuery} : {}),
    cheapestProduct,
    dearestPrice: round2(dearestPriceEff),
    saveVsDearest,
    xtraSavingsAmount,
    smartShopperAmount,
    wRewardsAmount,
    makroMCardAmount,
    betterRewardsAmount,
    clubCardAmount,
    perStore,
    allMatches: relevant.slice(0, 40).map((x) => x.c),
  };
}

export type SingleItemSortMode = 'price' | 'unit';

function compareOffersByEffectiveUnit(
  a: IndexedProduct,
  b: IndexedProduct,
  ownedCards: LoyaltyCardKey[]
): number {
  const aHasUnit = Boolean(a.unitPrice);
  const bHasUnit = Boolean(b.unitPrice);
  if (aHasUnit !== bHasUnit) {
    return aHasUnit ? -1 : 1;
  }
  const unitDiff =
    getEffectiveUnitCost(a, ownedCards) - getEffectiveUnitCost(b, ownedCards);
  if (Math.abs(unitDiff) > 0.0001) return unitDiff;
  return getSingleUnitPrice(a, ownedCards) - getSingleUnitPrice(b, ownedCards);
}

export function sortSingleItemOffersByMode(
  res: SingleItemSearchResult,
  mode: SingleItemSortMode,
  ownedCards: LoyaltyCardKey[] = []
): SingleItemSearchResult {
  if (mode === 'price') return res;

  const updatedRows = res.perStore.map((row) => {
    if (!row.best) return row;
    const pool = [row.best, ...row.alternatives].sort((a, b) =>
      compareOffersByEffectiveUnit(a, b, ownedCards)
    );
    return {
      ...row,
      best: pool[0] || null,
      alternatives: pool.slice(1),
    };
  });

  const activeRows = updatedRows
    .filter((r) => Boolean(r.best))
    .sort((a, b) => compareOffersByEffectiveUnit(a.best!, b.best!, ownedCards));
  const emptyRows = updatedRows.filter((r) => !r.best);
  const perStore = [...activeRows, ...emptyRows];
  const cheapestProduct = activeRows[0]?.best || res.cheapestProduct;
  const allMatches = [...res.allMatches].sort((a, b) =>
    compareOffersByEffectiveUnit(a, b, ownedCards)
  );

  return {
    ...res,
    cheapestProduct,
    perStore,
    allMatches,
  };
}

export function buildOrderFromMode(
  needs: ListNeed[],
  mode: 'mix' | ShopKey,
  byId: Map<string, IndexedProduct>,
  ownedCards: LoyaltyCardKey[] = []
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
  ownedCards: LoyaltyCardKey[] = []
): {mixTotal: number; rows: ShopComparisonRow[]} {
  let mixTotal = 0;
  const anchorByNeed = new Map<string, NeedComparisonAnchor | null>();

  for (const n of needs) {
    const anchor = getNeedComparisonAnchor(n, byId);
    anchorByNeed.set(n.id, anchor);
    const comparableCosts: number[] = [];
    for (const id of Object.values(n.picks)) {
      const p = id ? byId.get(id) : undefined;
      if (!p) continue;
      const evalOffer = evaluateNeedOffer(n, p, anchor);
      if (!evalOffer.comparable) continue;
      comparableCosts.push(
        computeProductCostForQty(p, evalOffer.packsNeeded, ownedCards).cost
      );
    }
    if (comparableCosts.length) {
      mixTotal += Math.min(...comparableCosts);
    }
  }
  mixTotal = round2(mixTotal);

  const rows: ShopComparisonRow[] = SHOPS.map((shop) => {
    let total = 0;
    let totalWithSubstitutes = 0;
    let loyaltySaved = 0;
    let potentialCardSavings = 0;
    const missing: string[] = [];
    const needsChoice: string[] = [];
    const substitutes: SubstituteSuggestion[] = [];
    const comboWins: string[] = [];
    let matchedCount = 0;
    let sizeMismatchCount = 0;

    for (const n of needs) {
      const id = n.picks[shop.key];
      const item = id ? byId.get(id) : undefined;
      const anchor = anchorByNeed.get(n.id) ?? null;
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
        const evalOffer = evaluateNeedOffer(n, item, anchor);
        if (!evalOffer.comparable) {
          // Never add non-comparable sizes into like-for-like totals.
          sizeMismatchCount++;
          needsChoice.push(n.need);
          continue;
        }
        matchedCount++;
        const packs = evalOffer.packsNeeded;
        const calc = computeProductCostForQty(item, packs, ownedCards);
        total += calc.cost;
        totalWithSubstitutes += calc.cost;
        potentialCardSavings += calc.potentialCardSaving;

        const isNoCardStore =
          shop.key === 'dischem' || shop.key === 'clicks' || shop.key === 'takealot';
        const verifiedSinglePromoSave =
          isNoCardStore && !item.multiBuy && item.combo.saving > 0
            ? round2(item.combo.saving * packs)
            : 0;
        loyaltySaved += isNoCardStore ? verifiedSinglePromoSave : calc.cardSaved;
        if (
          calc.multiBuyApplied ||
          (!item.multiBuy && item.combo.isCombo && item.combo.saving > 0)
        ) {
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
          : shop.key === 'spar'
            ? ('SPAR Rewards' as const)
            : shop.key === 'woolworths'
              ? ('WRewards' as const)
              : shop.key === 'makro'
                ? ('Makro mCard' as const)
                : shop.key === 'dischem'
                  ? ('Better Rewards' as const)
                  : shop.key === 'clicks'
                    ? ('ClubCard' as const)
                    : shop.key === 'takealot'
                      ? ('No loyalty card' as const)
                      : ('Xtra Savings' as const),
      requiredCard: reqCard,
      loyaltySaved: round2(loyaltySaved),
      potentialCardSavings: round2(potentialCardSavings),
      total: round2(total),
      totalWithSubstitutes: round2(totalWithSubstitutes),
      missing,
      needsChoice,
      substitutes,
      comboWins,
      matchedCount,
      totalNeeds: needs.length,
      sizeMismatchCount,
    };
  }).sort(
    (a, b) =>
      a.missing.length + (a.sizeMismatchCount ?? 0) -
        (b.missing.length + (b.sizeMismatchCount ?? 0)) ||
      a.total - b.total
  );

  return {mixTotal, rows};
}

const CORE_STAPLE_RE =
  /\b(?:bread|loaf|milk|maize|mielie|mealie|pap|oil|sunfoil|excella|eggs?|rice|tastic|spekko|flour|sugar|tea|coffee|ricoffy|beans|napp(?:y|ies)|diapers?|formula|chicken|beef|mince|boerewors|wors|amasi|maas)\b/i;
const DISCRETIONARY_TREAT_RE =
  /\b(?:chips?|crisps?|simba|lay'?s|doritos|choc|chocolate|cadbury|candy|sweets|biscuits?|bikkies|cookies?|cake|ice\s*cream|soda|cooldrink|coca|coke|fanta|sprite|energy|red\s*bull|monster|beer|cider|wine|gin|vodka|whisky|brandy|rum|liquor|platter|party|bavarian)\b/i;

function getItemEssentialPriority(need: ListNeed, prod: IndexedProduct): 1 | 2 | 3 {
  const combined = `${need.need} ${prod.name}`;
  if (CORE_STAPLE_RE.test(combined)) return 3;
  if (
    prod.category === 'snacks' ||
    prod.category === 'liquor' ||
    prod.category === 'drinks' ||
    DISCRETIONARY_TREAT_RE.test(combined)
  ) {
    return 1;
  }
  return 2;
}

export function smartFillUnderBudget(
  needs: ListNeed[],
  budget: number,
  byId: Map<string, IndexedProduct>,
  ownedCards: LoyaltyCardKey[] = [],
  catalogue: IndexedProduct[] = [],
  costPerExtraStore = 0
): {
  order: Record<string, number>;
  total: number;
  droppedCount: number;
  downsizedCount: number;
  swappedCount: number;
} {
  const rows = needs
    .map((n) => {
      const qty = Math.max(1, n.qty || 1);
      const options = Object.values(n.picks)
        .map((id) => (id ? byId.get(id) : undefined))
        .filter((p): p is IndexedProduct => Boolean(p))
        .sort(
          (a, b) =>
            computeProductCostForQty(a, qty, ownedCards).cost -
            computeProductCostForQty(b, qty, ownedCards).cost
        );
      if (!options[0]) return null;
      return {
        n,
        chosen: options[0],
        qty,
        priority: getItemEssentialPriority(n, options[0]),
      };
    })
    .filter(
      (x): x is {n: ListNeed; chosen: IndexedProduct; qty: number; priority: 1 | 2 | 3} =>
        x !== null
    );

  const rowCost = (r: {chosen: IndexedProduct; qty: number}) =>
    computeProductCostForQty(r.chosen, r.qty, ownedCards).cost;

  let total = round2(rows.reduce((sum, x) => sum + rowCost(x), 0));
  let downsizedCount = 0;
  let swappedCount = 0;
  let droppedCount = 0;

  // Step 1: Reduce quantities (e.g. 2 -> 1) starting with lowest-priority items
  while (total > budget) {
    let bestIdx = -1;
    let bestPriority = 99;
    let bestSaving = 0;
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      if (r.qty <= 1) continue;
      const cur = rowCost(r);
      const next = computeProductCostForQty(r.chosen, r.qty - 1, ownedCards).cost;
      const saving = round2(cur - next);
      if (saving <= 0.01) continue;
      if (
        r.priority < bestPriority ||
        (r.priority === bestPriority && saving > bestSaving)
      ) {
        bestPriority = r.priority;
        bestSaving = saving;
        bestIdx = i;
      }
    }
    if (bestIdx === -1) break;
    rows[bestIdx].qty -= 1;
    total = round2(total - bestSaving);
    downsizedCount++;
  }

  // Step 2: Downsize pack sizes or swap to cheaper compatible substitutes / stores
  if (total > budget && catalogue.length > 0) {
    const storeCounts = new Map<ShopKey, number>();
    for (const r of rows) {
      storeCounts.set(r.chosen.store, (storeCounts.get(r.chosen.store) || 0) + 1);
    }
    const extraStopCost = Math.max(0, Number(costPerExtraStore) || 0);

    // Try up to rows.length * 2 passes of greedy best step-down swap
    for (let pass = 0; pass < rows.length * 2 && total > budget; pass++) {
      let bestSwap: {
        idx: number;
        alt: IndexedProduct;
        merchSaving: number;
        score: number;
        isSmallerPack: boolean;
      } | null = null;

      for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        const curCost = rowCost(r);
        const parsed = parseSingleQuery(r.n.need);
        if (!parsed.tokens.length) continue;

        // Gather strict relaxed substitutes without locking to the large pack size
        const relaxedParsed: ParsedQuery = {...parsed, wantSize: null, wantPackCount: null};
        const cands = scoreCandidatesForQuery(
          relaxedParsed,
          catalogue,
          true,
          ownedCards
        );

        const topScore = cands[0]?.score ?? 0;
        const curSize = r.chosen.size?.base || 0;
        for (let k = 0; k < Math.min(cands.length, 30); k++) {
          const cand = cands[k];
          if (cand.c.id === r.chosen.id) continue;
          if (cand.offTopic !== 0 || cand.score < Math.max(2, topScore - 6)) continue;
          const nextCost = computeProductCostForQty(cand.c, r.qty, ownedCards).cost;
          const merchSaving = round2(curCost - nextCost);
          if (merchSaving < 1) continue;

          // Account for extra-store travel cost impact when picking substitutes
          const curStoreCount = storeCounts.get(r.chosen.store) || 0;
          const altStoreCount = storeCounts.get(cand.c.store) || 0;
          let travelDelta = 0;
          if (cand.c.store !== r.chosen.store) {
            if (curStoreCount === 1) travelDelta -= extraStopCost;
            if (altStoreCount === 0) travelDelta += extraStopCost;
          }
          const netBenefit = merchSaving - travelDelta;
          const isSmallerPack =
            Boolean(cand.c.size && curSize > 0 && cand.c.size.base < curSize);

          if (
            !bestSwap ||
            netBenefit > bestSwap.score ||
            (Math.abs(netBenefit - bestSwap.score) < 0.01 &&
              merchSaving > bestSwap.merchSaving)
          ) {
            bestSwap = {
              idx: i,
              alt: cand.c,
              merchSaving,
              score: netBenefit,
              isSmallerPack,
            };
          }
        }
      }

      if (!bestSwap) break;
      const oldStore = rows[bestSwap.idx].chosen.store;
      const newStore = bestSwap.alt.store;
      storeCounts.set(oldStore, Math.max(0, (storeCounts.get(oldStore) || 1) - 1));
      storeCounts.set(newStore, (storeCounts.get(newStore) || 0) + 1);
      rows[bestSwap.idx].chosen = bestSwap.alt;
      total = round2(total - bestSwap.merchSaving);
      if (bestSwap.isSmallerPack) downsizedCount++;
      else swappedCount++;
    }
  }

  // Step 3: Consolidate 1-item extra stores if travel penalty exceeds price difference and keeps us in budget
  if (costPerExtraStore > 0 && rows.length > 1) {
    const storeCounts = new Map<ShopKey, number>();
    for (const r of rows) {
      storeCounts.set(r.chosen.store, (storeCounts.get(r.chosen.store) || 0) + 1);
    }
    const activeStores = [...storeCounts.entries()]
      .filter(([, cnt]) => cnt > 0)
      .sort((a, b) => b[1] - a[1])
      .map(([s]) => s);

    if (activeStores.length > 1) {
      for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        if ((storeCounts.get(r.chosen.store) || 0) !== 1) continue;
        const curCost = rowCost(r);
        let bestMerge: {store: ShopKey; prod: IndexedProduct; delta: number} | null =
          null;
        for (const targetStore of activeStores) {
          if (targetStore === r.chosen.store) continue;
          const pickId = r.n.picks[targetStore];
          const altProd = pickId ? byId.get(pickId) : undefined;
          if (!altProd) continue;
          const nextCost = computeProductCostForQty(altProd, r.qty, ownedCards).cost;
          const delta = round2(nextCost - curCost);
          if (delta < costPerExtraStore && total + delta <= budget) {
            if (!bestMerge || delta < bestMerge.delta) {
              bestMerge = {store: targetStore, prod: altProd, delta};
            }
          }
        }
        if (bestMerge) {
          storeCounts.set(r.chosen.store, 0);
          storeCounts.set(
            bestMerge.store,
            (storeCounts.get(bestMerge.store) || 0) + 1
          );
          r.chosen = bestMerge.prod;
          total = round2(total + bestMerge.delta);
          swappedCount++;
        }
      }
    }
  }

  // Step 4: Last resort — drop discretionary items (priority 1) before everyday (2), protecting core staples (3)
  while (total > budget && rows.length > 1) {
    rows.sort(
      (a, b) =>
        a.priority - b.priority || rowCost(b) - rowCost(a)
    );
    const dropped = rows.shift();
    if (dropped) {
      total = round2(total - rowCost(dropped));
      droppedCount++;
    }
  }

  const order: Record<string, number> = {};
  for (const x of rows) {
    order[x.chosen.id] = (order[x.chosen.id] || 0) + x.qty;
  }
  return {
    order,
    total: round2(total),
    droppedCount,
    downsizedCount,
    swappedCount,
  };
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

// Tokenising every product name is the slow part, so keep each result.
const relatedTokenCache = new Map<string, string[]>();

function cachedTokens(name: string): string[] {
  let tokens = relatedTokenCache.get(name);
  if (!tokens) {
    tokens = tokenizeName(name);
    relatedTokenCache.set(name, tokens);
  }
  return tokens;
}

// Only this many top matches are sorted; callers show at most a few dozen.
const RELATED_POOL = 600;
const relatedCache = new WeakMap<IndexedProduct[], Map<string, IndexedProduct[]>>();

function cachedRanking(catalogue: IndexedProduct[]): Map<string, IndexedProduct[]> {
  let byBase = relatedCache.get(catalogue);
  if (!byBase) {
    byBase = new Map();
    relatedCache.set(catalogue, byBase);
  }
  return byBase;
}

/** Scores the catalogue in ranges, so callers can pause between them. */
function relatedScorer(base: IndexedProduct, catalogue: IndexedProduct[]) {
  const baseTokens = new Set(cachedTokens(base.name));
  const pair = PAIRS.find(([a]) => a.test(base.lowerName));
  const scores = new Float64Array(catalogue.length);
  const scoreRange = (from: number, to: number) => {
    for (let i = from; i < to; i++) {
      const c = catalogue[i];
      let score = c.category === base.category ? 3 : 0;
      if (pair && pair[1].test(c.lowerName)) score += 4;
      let shared = 0;
      for (const t of cachedTokens(c.name)) {
        if (baseTokens.has(t)) shared++;
      }
      score += Math.min(shared, 4) * 1.4;
      score += Math.max(
        0,
        1.5 - Math.abs(Math.log((c.price || 1) / (base.price || 1)))
      );
      if (c.store !== base.store) score += 0.5;
      scores[i] = score;
    }
  };
  const finish = (): IndexedProduct[] => {
    const cutoff =
      catalogue.length > RELATED_POOL
        ? scores.slice().sort()[catalogue.length - RELATED_POOL]
        : -Infinity;
    const pool: Array<{c: IndexedProduct; score: number}> = [];
    for (let i = 0; i < catalogue.length; i++) {
      if (scores[i] >= cutoff && catalogue[i].id !== base.id) {
        pool.push({c: catalogue[i], score: scores[i]});
      }
    }
    const ranked = pool
      .sort((a, b) => b.score - a.score || a.c.price - b.c.price)
      .map((x) => x.c);
    cachedRanking(catalogue).set(base.id, ranked);
    return ranked;
  };
  return {scoreRange, finish};
}

export function rankRelatedProducts(
  base: IndexedProduct,
  catalogue: IndexedProduct[]
): IndexedProduct[] {
  const hit = cachedRanking(catalogue).get(base.id);
  if (hit) return hit;
  const scorer = relatedScorer(base, catalogue);
  scorer.scoreRange(0, catalogue.length);
  return scorer.finish();
}

const SLICE_ITEMS = 2000;
const SLICE_MS = 30;

/** Hands control back to the browser without the delay a timer adds. */
function yieldToBrowser(): Promise<void> {
  const scheduler = (globalThis as {scheduler?: {yield?: () => Promise<void>}}).scheduler;
  if (scheduler?.yield) return scheduler.yield();
  return new Promise((resolve) => setTimeout(resolve, 0));
}

/**
 * Does the same ranking in short slices so scrolling and taps still work.
 * Resolves false if cancelled.
 */
export async function prepareRelatedProducts(
  base: IndexedProduct,
  catalogue: IndexedProduct[],
  isCancelled: () => boolean = () => false
): Promise<boolean> {
  if (cachedRanking(catalogue).has(base.id)) return true;
  const scorer = relatedScorer(base, catalogue);
  let sliceStart = Date.now();
  for (let from = 0; from < catalogue.length; from += SLICE_ITEMS) {
    scorer.scoreRange(from, Math.min(from + SLICE_ITEMS, catalogue.length));
    if (Date.now() - sliceStart >= SLICE_MS) {
      await yieldToBrowser();
      if (isCancelled()) return false;
      sliceStart = Date.now();
    }
  }
  scorer.finish();
  return true;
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
