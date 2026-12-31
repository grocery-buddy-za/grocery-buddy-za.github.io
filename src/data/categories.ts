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
  onlineOnly?: boolean;
  deferred?: boolean;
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
    key: 'spar',
    label: 'SPAR',
    logo: '/store-spar.svg',
    url: 'https://www.spar.co.za',
    color: '#00843D',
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
  {
    key: 'takealot',
    label: 'Takealot',
    logo: '/store-takealot.svg',
    url: 'https://www.takealot.com',
    color: '#0B79BF',
    onlineOnly: true,
    deferred: true,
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

export const NON_ALCOHOLIC_QUALIFIER_RE =
  /\b(?:non[- ]?alcoholic|alcohol[- ]?free|de[- ]?alcoholi[sz]ed|0[.,]0\s*%|0\.0\b|zero\s*alcohol|alcohol\s*0[.,]?0)\b/i;

export const ALCOHOL_FREE_STYLE_RE =
  /\b(?:ginger\s*beer|ginger-?beer|ginger\s*ale|root\s*beer|birch\s*beer|cream\s*soda|creme\s*soda|corona\s*cero)\b/i;

export const ALCOHOLIC_BEVERAGE_STYLE_RE =
  /\b(?:beer|lager|pilsener|pilsner|draught|ale\b|stout|ipa\b|wine|cuv[eé]e|sparkling|ros[eé]|champagne|mcc|prosecco|cider|perry|savanna|hunter'?s|heineken|castle\s*free|castle\b|corona\b|erdinger|eichbaum|devil'?s\s*peak|annabelle|j\.?c\.?\s*le\s*roux|robertson\s*winery|van\s*hunks|clausthaler|beck'?s|amstel|windhoek|stella\s*artois|bavaria|duchess|rekorderlig|strongbow|gin\s*&\s*tonic|g&t|aperitif|spritzer)\b/i;

export const NON_ALCOHOLIC_NON_DRINK_RE =
  /\b(?:mouthwash|wipes?|deodorant|roll[- ]?on|anti[- ]?perspirant|toner|cleanser|serum|lotion|soap|shampoo|conditioner|body\s*wash|hand\s*wash|milk\s*of\s*magnesia|antacid|cough\s*syrup|medicine|vinegar|saniti[sz]er|perfume|cologne|eau\s*de|mist|spray|glass(?:es|ware)?|mugs?|opener|cooler\s*bag|gift\s*bag|ice\s*bucket)\b/i;

export const NON_ALCOHOLIC_BEV_RE =
  /\b(?:ginger\s*beer|ginger-?beer|ginger\s*ale|root\s*beer|birch\s*beer|cream\s*soda|creme\s*soda|non[- ]?alcoholic|alcohol[- ]?free|de[- ]?alcoholi[sz]ed|0[.,]0\s*%|zero\s*alcohol|corona\s*cero)\b/i;

export const MULTI_ALC_BUNDLE_RE =
  /\b(?:lager\s*\/\s*(?:silver\s*\/\s*)?non[- ]?alcoholic|corona\s+extra\s+or\s+cero)\b/i;

/**
 * Single shared rule for alcohol-free beer, wine, cider, and ginger beer.
 * Excludes non-drink alcohol-free items (mouthwash, wipes, deodorant, Milk of Magnesia, vinegar, drinkware)
 * and mixed alcoholic/non-alcoholic bundles.
 */
export function isNonAlcoholicBeverage(name: string): boolean {
  if (!name || typeof name !== 'string') return false;
  if (MULTI_ALC_BUNDLE_RE.test(name)) return false;
  if (NON_ALCOHOLIC_NON_DRINK_RE.test(name)) return false;
  if (ALCOHOL_FREE_STYLE_RE.test(name)) {
    // Only exclude explicitly alcoholic ginger beer (not "non-alcoholic")
    if (/\balcoholic\b/i.test(name) && !NON_ALCOHOLIC_QUALIFIER_RE.test(name)) {
      return false;
    }
    return true;
  }
  return (
    NON_ALCOHOLIC_QUALIFIER_RE.test(name) &&
    ALCOHOLIC_BEVERAGE_STYLE_RE.test(name)
  );
}

export const NON_LIQUOR_CONTEXT_RE =
  /\b(?:vinegar|wine\s*gums?|gums?|chocolate|ice\s*cream|yoghurt|yogurt|cake|fruit\s*cake|biscuits?|cookies?|pudding|tart|sauce|glaze|marinade|chutney|mustard|jelly|sweets|candy|toffee|fudge|turkish\s*delight|deodorant|anti-?perspirant|roll[- ]?on|body\s*spray|body\s*spritzer|oh\s*so\s*heavenly|caribbeantan|lotion|soap|shampoo|conditioner|toilet|tissue|bathroom|perfume|eau\s*de|gift\s*set|sushi|salmon|spice|masala|cough\s*syrup|lozenges|lipstick|lip\s*(?:gloss|liner|tint|balm|stain)|nail\s*polish|deborah\s*milano|red\s*mat|lifestyle\s*food\s*apple\s*cider|apple\s*cider\s*(?:organic|ginger|turmeric|caps|capsules|gummies)|bacon|ham\b|gammon|cheese|coffee|tea\b|candle|glass(?:es|ware)?|mugs?|decanter|opener|corkscrew|cooler\s*bag|gift\s*bag|ice\s*bucket|stopper|tumbler|goblet|flute|christmas\s*bells?|jingle\s*bells?)\b/i;

export const NON_FROZEN_CONTEXT_RE =
  /^sorbet\b|\b(?:oral[- ]?b|toothbrush|power\s*brush|protein\s*(?:bar|powder|shake)|whey|mass\s*gainer|nail\s*(?:polish|enamel|gel|file|buffer)|emery\s*board|cuticle|pro\s*gel\s*effect|sorbet\s+(?:man|age|salon|skin|body|face|hand|foot|drybar|long\s*wear|pro|nail|lip|eye|hydro|radiance|firming|vitamin|spf|tinted|plumping|bb|cc|lash|brow|hair|shave|post|3\s*in\s*1|deodorant|lotion|cream|serum|gel|scrub|wash|mask|mist|oil|balm|soap|bath|foam|wipes|sponge|brush|gift|beauty|cosmetic|glow|matte|primer|foundation|concealer|mascara|polish|botanical|therapy|get\s*glowing|salon\s*pro|dry\s*bar|bb\s*cream|micellar|cleanser|toner|moisturis)|litchi\s*sorbet|day\s*cream|night\s*cream|face\s*wash|shave\s*gel|shower\s*gel|body\s*lotion|spf\s*\d+|moisturiser|moisturizer|eyeshadow|lipstick|lip\s*gloss|body\s*mist|hand\s*cream|ice\s*cream\s*(?:scoop|maker|machine|cones?|wafer|topping|syrup|sauce)|freezer\s*bags?|(?:chest|upright|bar)\s*freezer|fridge[- ]?freezer)\b/i;

export const NON_DAIRY_CONTEXT_RE =
  /\b(?:peanut\s*butter|almond\s*butter|cashew\s*butter|macadamia\s*butter|nut\s*butter|cream\s*cleaner|handy\s*andy|vim\b|butter\s*(?:dish|knife|spreader|basted)|with\s*butter\s*brine|cheese\s*(?:board|knife|grater|slicer)|egg\s*(?:poacher|cooker|boiler|timer|cup|beater|whisk|holder)|milk\s*(?:frother|jug|pitcher|crate|steamer|of\s*magnesia|bottle\s*(?:warmer|sterili[sz]er|brush|holder|crate))|breast\s*milk|(?:baby|feeding|dr\.?\s*brown'?s|avent|tommee|pigeon|munchkin|wide\s*neck)\s+.*\bbottle\b|guest\s*towel|face\s*towel|bath\s*(?:towel|sheet)|cream\s*(?:relaxer|mask)|moist\s*cream|calming\s*cream|panthenol|heartleaf|pro[- ]?aging\s*cream|lid\s*cream|hand\s*cream|face\s*cream|day\s*cream|night\s*cream|eye\s*cream|body\s*(?:cream|yogh?urt)|tinted\s*cream|foot\s*cream|bum\s*cream|barrier\s*cream|moisturis(?:ing|er)\s*cream|soothing\s*cream|repair\s*cream|sun\s*cream|bb\s*cream|cc\s*cream|shave\s*cream|hair\s*(?:cream|milk)|styling\s*cream|curl\s*cream|hair\s*butter|body\s*butter|shea\s*butter|cocoa\s*butter|lip\s*butter|cleansing\s*milk|hydrating\s*milk|body\s*milk|sun\s*milk|moisturising\s*milk|spf\+?\d*|photoderm|soleil|cetaphil|bioderma|eucerin|olay|la\s*roche|bionike|nilotiqa|vichy|av[eè]ne|cerave|portia\s*m|natures\s*nourishment|payot|dermactin|sof\s*n\s*free|anti[- ]?(?:wrinkle|age|ageing|aging|imperfection|acne|blemish)|unscented|dermatolog|healing\s*hands|npl\s*cream\s*of\s*rice|cream\s*of\s*rice|coconut\s*milk\s*(?:chocolate|bar|slab|soap|lotion|shampoo|conditioner|body))\b/i;

export const NON_PET_CONTEXT_RE =
  /\b(?:playset|doll|dollhouse|barbie|lego|plush|stuffed\s*toy|costume)\b/i;

export const NON_BABY_CONTEXT_RE =
  /\b(?:toilet\s*(?:rolls?|paper|tissue)|bathroom\s*tissue|baby\s*(?:potatoes?|marrows?|spinach|carrots?|corn|tomatoes?|onions?|cabbage|beets?|beetroot|leaf|leaves|gem|squash|back\s*ribs?|hake)|(?:disinfect(?:ing|ant)|surface|floor|kitchen|toilet|makeup(?:\s*remover)?|micellar|facial|cleaning)\s*wipes)\b/i;

export const STRICT_HEALTH_SIGNAL_RE =
  /\b(?:supplement|multivitamin|capsules?|softgels?|lozenges|antacid|laxative|syrup|effervescent|sunscreen|sun\s*(?:block|care)|after\s*sun|spf\+?\d*|panado|nurofen|disprin|ibuprofen|paracetamol|berocca|centrum|solgar|gnc|biogen|usn|npl|evox|vitatech|wellvita|whey|creatine|pre[- ]?workout|mass\s*gainer|bcaa|slow[- ]?mag|rehidrat|gaviscon|allergex|plasters?|bandage|antiseptic|first\s*aid|eye\s*drops?|ear\s*drops?|nasal\s*spray|ferrous|folic\s*acid|\d+\s*(?:mg|mcg|iu)\b)\b/i;

export const NON_HEALTH_HARD_RE =
  /\b(?:samsung|huawei|lenovo|apple|ipad|xiaomi|redmi|honor|mobicel|itel|android|wi-?fi|lte|\d+\s*gb\b|\d+\s*inch|dishwasher\s*(?:tab|tablet|caps)|finish\s*(?:powerball|quantum|all[- ]in[- ]1)|toilet\s*(?:tab|tablet)|chlorine\s*(?:tab|tablet)|(?:coffee|espresso|nespresso|dolce\s*gusto|jacobs|starbucks)\s*caps(?:ules?)?|(?:omo|skip|ariel|surf)\s+.*caps(?:ules?)?|air\s*freshener|room\s*spray|fabric\s*softener|laundry\s*detergent)\b/i;

export const NON_HEALTH_SOFT_RE =
  /\b(?:yoghurt|yogurt|kefir|milk(?!\s*(?:thistle|of\s*magnesia))|eggs?|bread|wraps?|oats|porridge|muesli|granola|cereal|cheese|cottage|margarine|pilchards?|sardines?|tuna|peanut\s*butter|pasta|noodles?|chicken|beef|mince|pork|juice|smoothie|water|ice\s*tea|powerade|energade|shampoo|conditioner|face\s*(?:wash|serum|cream|mask)|hand\s*cream|body\s*(?:wash|lotion|cream|butter)|shower\s*gel|deodorant|roll[- ]?on|toothpaste|lipstick|lip\s*balm|mascara|moisturis(?:er|ing)|cleanser|toner|micellar|nail\s*polish)\b/i;

export const NON_HOT_CONTEXT_RE =
  /\b(?:coffee\s*(?:maker|machine|plunger|press|grinder|filter|mug|cup|table|body\s*scrub|scrub)|tea\s*(?:pot|cup|mug|strainer|infuser|towel|tree\s*oil|set)|teapot|espresso\s*(?:machine|maker|cup)|iced?\s*tea|mug\s*cake|(?:cordless|electric|stainless|glass|plastic)\s*kettle|kettle\s*\d+(?:[.,]\d+)?\s*l\b)\b/i;

export const NON_DRINKS_CONTEXT_RE =
  /\b(?:soda\s*stream\s*(?:machine|maker|starter|cylinder|bottle)|water\s*(?:bottle|flask|jug|filter|pitcher|dispenser|heater|kettle|gun|pistol|balloon|slide|pipe|hose|pump)|energy\s*(?:saving|saver|bulb|led|bar|gel)|(?:nintendo|light|smart)\s*switch|(?:hair|cheese)\s*twist|juice\s*(?:extractor|maker|press|jug|glass)|smoothie\s*(?:maker|blender|cup)|ice\s*maker|(?:cordless|electric|stainless)\s*kettle|dishwasher|washing\s*machine|ironing\s*water)\b/i;

export const NON_SNACKS_CONTEXT_RE =
  /\b(?:christmas\s*crackers?|biscuit\s*(?:tin|jar|barrel|cutter)|cookie\s*(?:jar|sheet|cutter|tray)|popcorn\s*(?:maker|machine|popper|bowl)|snack\s*(?:jar|box|container|tray|bowl)|sweets\s*jar|nut\s*(?:cracker|butter|milk)|almond\s*(?:milk|oil|butter|flour|essence)|peanut\s*butter|coconut\s*(?:oil|milk|cream|water|flour)|samsung\s*galaxy|eye\s*drops?|ear\s*drops?|cough\s*drops?|tex[- ]?mex|kotex|protex|(?:flavoured|flavored)\s+(?:full\s*cream\s+|low\s*fat\s+|fat\s*free\s+)?milk|milkshake|yoghurt|yogurt|custard|ultramel|cake|muffins?|croissants?|donuts?|doughnuts?|brioche|tart|pie|scones?|rusks?|bread|loaf|buns?|rolls?|waffles?|parchment|air\s*fryer\s*(?:liners?|\d)|(?:cordless|electric|stainless)\s*kettle|microwave\s*oven)\b/i;

export const NON_BAKERY_CONTEXT_RE =
  /\b(?:bread\s*(?:bin|box|board|knife|maker|machine|crumbs?)|cake\s*(?:stand|tin|pan|mould|mold|server|lifter|mixer|box|dome|candle)|muffin\s*(?:pan|tray|tin|cases?)|pie\s*(?:dish|maker|server)|waffle\s*(?:maker|iron)|toaster\s*(?:2[- ]?slice|4[- ]?slice|oven|stainless|electric|black|white|silver)|(?:\d[- ]?slice)\s*toaster|sandwich\s*(?:maker|press|toaster|bags?)|donut\s*maker|roti\s*maker|pizza\s*(?:cutter|stone|tray|pan)|toilet\s*rolls?|kitchen\s*rolls?|paper\s*rolls?|roller\s*towel|spring\s*rolls?|rice\s*cakes?|corn\s*cakes?|fish\s*cakes?|soap\s*cake|urinal\s*cake|gift\s*wrap|clear\s*wrap|cling\s*wrap|plastic\s*wrap|wrap\s*refill|hair\s*net)\b/i;

export const NON_MEAT_CONTEXT_RE =
  /\b(?:(?:carving|steak)\s*knif(?:e|es)|(?:carving|steak)\s*knives|meat\s*(?:mincer|grinder|mallet|tenderiser|thermometer|cleaver)|burger\s*press|roast(?:ing)?\s*(?:pan|tray|dish|rack)|chicken\s*roaster\s*(?:pan|rack|stand)|fish\s*(?:slice|tank|bowl|oil)|braai\s*(?:grid|stand|tongs|tool|cleaner)|powdered\s+(?:\w+\s+)*stock|stock\s*(?:cubes?|powder|sachets?|granules?|pots?|paste|liquid|concentrate)|bouillon|gravy|knorr|knorrox|royco|maggi|soup\s*pack\s+of\s+\d+|soup\b(?!\s*pack)|seasoning|spice|marinade|sauce|rub\b|flavour(?:ed)?|flavored|chips?|crisps|noodles?|2\s*min(?:ute)?|dog\s*food|cat\s*food|healthy\s*pet|treats?\s+for\s+(?:dogs?|cats?|pets?)|duck\s+active\s+clean|toilet\s*duck|duck\s+toilet)\b/i;

export const NON_PANTRY_CONTEXT_RE =
  /\b(?:salt\s*(?:mill|grinder|shaker|lamp)|bath\s*salts?|epsom\s*salts?|dishwasher\s*salt|pepper\s*mill|empty\s+pepper\s*grinder|pepper\s*grinder(?!\s*(?:spice|refill|combo|set|\d+\s*(?:g|ml)))|spice\s*(?:rack|jar|mill)|oil\s*(?:pourer|bottle|dispenser|heater|diffuser|burner)|motor\s*oil|engine\s*oil|castrol|shell\s*helix|engen|pasta\s*(?:maker|machine|pot|bowl|server|strainer)|rice\s*(?:cooker|steamer)|slow\s*cooker\s*(?:\d+(?:[.,]\d+)?\s*l|\d+\s*w|stainless|electric|digital)|soup\s*(?:maker|pot|ladle|bowl|mug)|sauce\s*pan|saucepan|frying\s*pan|grill\s*pan|sugar\s*(?:bowl|pot|jar)|honey\s*(?:dipper|jar)|flour\s*sifter|measuring\s*(?:cup|spoon|jug)|wound\s*dressing|first\s*aid|bandage|plasters?|non[- ]?stick\s*(?:pan|pot|frying|frypan|skillet|wok|tray|bakeware|cookware|roaster)|hair\s*oil|body\s*oil|essential\s*oil|tissue\s*oil|bio[- ]?oil|baby\s*oil)\b/i;

export const NON_PRODUCE_CONTEXT_RE =
  /\b(?:salad\s*(?:bowl|server|tongs|spinner|plate|dressing)|garlic\s*(?:press|crusher|flakes)|potato\s*(?:masher|peeler|ricer)|apple\s*(?:corer|slicer|cutter|iphone|ipad|macbook|watch|airpods|cider)|onion\s*(?:chopper|gravy)|lemon\s*(?:squeezer|juicer|balm|essence|creams?)|citrus\s*(?:juicer|press)|veg(?:etable)?\s*(?:peeler|chopper|steamer|brush)|(?:light|led|bayonet|screw|energy\s*sav\w*)\s*bulb|ball\s*pen|ball\s*point|ballpoint|bic\b|pens?\b|pencils?|highlighters?|markers?|erasers?|rulers?|notebooks?|notepads?|stationery|vapes?|vuse\b|puffs?\b|polish|shoe\s*(?:polish|cream|shine|care|brush|wax)|leather\s*(?:shoe|care|polish|cleaner|wax)|wax\s*polish|toilet\s*(?:refresh|strip|block|cleaner|gel)|scour(?:er|ing)|cleaning\s*cream|multipurpose\s*clean|multi[- ]?surface|rinse\s*(?:aid|&\s*shine)|washing\s*powder|disinfectant|saniti[sz]er|duster|cloth\b|handy\s*andy|mr\.?\s*sheen|mr\.?\s*min|finish\b|plush\s*supreme|jik\b|ariel\b|maq\b|cobra\b|cordial|drink\b|beverage|soda\b|cola\b|lemonade|tonic|iced?\s*tea|infuso|tea\s*bags?|teabags?|rooibos|green\s*tea|greentea|sparkling|fruit\s*blend|dairy\s*fruit|nectar|juice|robertsons?|hinds\b|cape\s*herb|spices?|dried\b|dehydrated|sun[- ]?dried|freeze[- ]?dried|powder\b|flakes\b|granules|grinder|shaker|refill\b|envelope\b|seasoning|marinade|gravy|thickener|marmalade|jam\b|spread\b|chutney|pickled\b|pickle(?!\s+onions?\b)|in\s+(?:sweetened\s+)?brine|in\s+syrup|in\s+oil|creamstyle|cream\s*style|peppadew|piquant[eé]\s*peppers?|canned|tinned|mashed\s*potato(?:es)?|bottle\b|mentos|dragees?|vegetarian\s*sausages?|raisins?|sultanas?|currants?|prunes?|fruit\s*rolls?|fruit\s*strips?|mango\s*strips?|pear\s*strips?|lollipops?|toffee|sherbet|fluffs?|puffs?|jell(?:y|ies)|gummies|glucose|teacake|tea\s*cake|danish|muffins?|croissants?|baguettes?|scones?|tart\b|pie\b|cake\b|cookies?|biscuits?|oat\s*crunch|creamed\b|sponge|brush|towel|(?<!onion\s)socks?\b|lunch\s*bag|cosmetic\s*bag|travel\s*bag|makeup|eyeshadow|shadow\s*duo|nail\s*care|body\s*(?:polish|butter)|shea\s*butter|bath\s*bomb|toning\s*essence|glycolic|serum|lube|lubricant|suspension|sachets?|chews?|tablets?|capsules?|isotonic|energy\s*gel|recovery\s*plus|alkaline\s*powder|collagen|stemcell|farbar|shake\b|immune\s*booster|hot\s*toddy|fizzy|odourless|muskadel|jerepigo|hanepoot|cape\s*ruby|fortified|alcoholic|river\s*cellars|snoek|hamster|petcare|seeds?\b|lions?\s*mane|lion'?s\s*mane|mushroom\s*complex|forever\s*aloe|aloe\s*vera|cinnamon\b|flavour(?:ed)?|flavored|scented|blossom|candle|potpourri|incense|air\s*freshener|room\s*spray|diffuser|dishwash(?:ing|er)?|fabric\s*(?:softener|conditioner)|sta[- ]?soft|comfort|airwick|glade|sunlight|omo\b|skip\b|surf\b|domestos|harpic|mr\s*muscle|doom|raid|mortein|shampoo|soap|lotion|wash|cleaner|detergent|bleach)\b/i;

export const NON_APPLIANCES_CONTEXT_RE =
  /\b(?:popcorn|chips?|crisps|fries|ready\s*meal|microwave\s*(?:meal|rice|pasta|pudding|cake|soup|noodles?|veggies?|vegetables?)|kettle\s*(?:cooked|baked|corn)|toaster\s*pastr|slow[- ]?cooker\s*(?:sauce|mix|seasoning)|air\s*fryer\b.*\b(?:seasoning|spice|rub|mix|marinade|sauce|spray|oil|liners?|paper|parchment|foil|sheets?|bags?|mats?)|oven\s*(?:bake|ready)\s*(?:chips?|fries|fish|chicken)|iron\s*brew|iron\s*(?:supplement|tablet|tabs|capsule|caps|chelate|complex|drops|syrup|plus|tonic)|ferrous|supplement|parchment|ironing\s*water|magazine\b|toy\s+washing\s+machine|playset)\b/i;

export const NON_OUTDOOR_CONTEXT_RE =
  /\b(?:charcoal\s*(?:scrub|mask|toothpaste|toothbrush|soap|wash|cleanser|peel|pods?|strips?|extract|diffuser|bath|sheet|towel|blanket|throw|pillow|cushion)|(?:bath\s*sheet|bath\s*towel|hand\s*towel|face\s*towel|guest\s*towel|brush\s*set|doorway\s*gate|baby\s*gate|playpen|blanket|cushion|duvet|pillow|scrub|mask|hair\s*trimmer|beard\s*trimmer|nose\s*(?:and\s*ear\s*)?trimmer|manscaped))\b/i;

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
      /\b(maize|ace|iwisa|shibobo|itau|white\s*star|super\s*sun|nyala|pap|samp|rice|tastic|spekko|golden\s*delight|pasta|spaghetti|macaroni|penne|linguine|fusilli|tagliatelle|gnocchi|lasagne|noodles?|2\s*min|2\s*minute|indomie|tkm\s*foods|rondevlei\s*wild|osman'?s\s*taj\s*mahal|taj\s*mahal\s+(?:vermicelli|breyani|jeera|spice|powder|mix)|flour|snowflake|golden\s*cloud|sasko\s*flour|baking\s*powder|bicarbonate\s*of\s*soda|instant\s*pudding|sugar|huletts|selati|illovo|sweetener|canderel|xylitol|erythritol|honey|oil|sunfoil|excella|b-?well|olive\s*oil|beans|soya\s*mince|koo|chakalaka|relish|bredie|bobotie|all\s*gold|rhodes|gherkins?|cocktail\s*onions?|pickled|pickle(?!\s+onions?\b)|miami|buffet|yeast|anchor\s*instant|non-?stick\s*spray|cook\s*'n\s*bake|premix|glutagon|jam|marmalade|st\.?\s*dalfour\s+spread|peanut\s*butter|nut\s*butter|black\s*cat|yum\s*yum|thokoman|marmite|bovril|mayo|mayonnaise|nola|crosse|chutney|mrs\s*balls|mrs\s*h\.?s\.?\s*balls|sauce|marinade|soy\s*sauce|pesto|ketchup|salad\s*dressing|dressing|balsamic|spices?|masala|robertsons?|hinds\b|cape\s*herb|raja|rajah|curry|aromat|knorr|knorrox|benny|royco|stock|soup|gravy|thickener|vinegar|salt|cerebos|seasoning|peppercorns?|cayenne|black\s*pepper|white\s*pepper|pepper\s*grinder|garlic\s*shaker|crushed\s*chillies|garlic\s*flakes|dried\s+(?:parsley|lime|mushrooms?|tomatoes?|chillies|herbs?|forest\s*mushrooms?|shiitake)|sun[- ]?dried|beetroot\s*powder|parsley\s+(?:bottle|refill|leaves|flakes|shaker|jar|\d+\s*g)|coriander\s+(?:bottle|refill|ground|shaker|jar|\d+\s*g)|celery\s*salt|peppadew|piquant[eé]\s*peppers?|in\s+(?:sweetened\s+)?brine|creamstyle|cream\s*style|diced\s*(?:peeled\s*)?tomatoes?|whole\s*peeled\s*tomatoes?|tomato\s*&\s*onion\s*mix|onion\s*&\s*tomato\s*mix|curried\s*mixed\s*veg(?:etables?)?|grated\s*beetroot|beetroot,?\s*grated|mushroom\s*pieces|creamed\s*mushrooms?|apple\s*cider\s+(?:500ml|organic|turmeric|cayenne|ginger)|lemon\s*essence|stuffing\s*mix|oats|jungle|weet-?bix|corn\s*flakes|cornflakes|all-?bran|bran\s*flakes|otees|bokomo|kellogg'?s|morvite|futurelife|nutrific|muesli|granola|porridge|mabel[ae]|king\s*korn|monati|lentil|chickpea|party\s*cones|custard\s*powder|instant\s*dessert|panna\s*cotta|malva\s*pudding|gelatine|food\s*colouring|syrup|mash(?:ed)?\s*potato(?:es)?)\b/i,
  },
  {
    key: 'snacks',
    label: 'Chocolates, Chips & Snacks',
    shortLabel: 'Snacks',
    regex:
      /\b(chips?|crisps|simba|lay'?s|doritos|niknaks|fritos|pringles|stylos|popcorn|pretzel|crackers?|provita|tuc|biscuits?|cookies?|wafers?|loacker|shortbread|bakers|tenn[ai]s|marie|oreo|romany|chelsea\s*luxury|de\s*vries|henro|lemon\s*creams?|choc|chocolate|cadbury|dairy\s*milk|cadbury\s+p\.?s\.?|p\.s\.|lunch\s*bar|tex\b|kit\s*kat|lindt|ferrero|bar[- ]?one|smarties|quality\s*street|celebrations|wawi|merci\b|toffifee|werther'?s|sweets|candy|jelly|gummy|gums?|wine\s*gums?|mentos|dragees?|chews?|beacon|maynards|mister\s*sweet|magic\s*moments|marshmallows?|sour\s*worms?|padkos|farbar|gingerbon|rowntree|pastilles|turkish\s*delight|nougat|sally\s*williams|liquorice|drop\b|mints?|chewing\s*gum|lollipops?|pin\s*pop|sherbet|toffee(?!\s+(?:caramel|apple))|strawberry\s*fluffs?|strawberry\s*puffs?|nuts?|peanuts?|cashews?|almonds?|walnuts?|pistachio|macadamia|pecan|pumpkin\s*seeds?|raisins?|dried\s*fruit|dried\s+(?:mango(?:es)?|apple|pear|peach(?:es)?|nectarines?|pineapple|apricots?|strawberr(?:y|ies)|blueberr(?:y|ies)|mandarin|lemon|orange|grapefruit|guava|fig|banana|papaya|pawpaw|berry|berries)|freeze[- ]?dried|fruit\s*rolls?|fruit\s*strips?|mango\s*strips?|pear\s*strips?|turkish\s*apricots?|deli\s+(?:mango|dried|peaches|apricot)|smartbite\s+(?:turkish|mango|yellow|pumpkin)|crispy\s*rings|rice\s*cakes?|corn\s*cakes?)\b/i,
  },
  {
    key: 'meat',
    label: 'Meat, Poultry & Seafood',
    shortLabel: 'Meat & Fish',
    regex:
      /\b(chicken|breast(?!\s*(?:pump|pad|milk|feed|shell|shield))|thigh|wing|drumstick|leg\s*quarter|soup\s*pack|heads?\s*&\s*feet|liver|gizzard|sizzlers|flatties|beef|steak|chuck|blade|short\s*rib|t-?bone|rump|fillet|mince|boerewors|boer\s*worse?|wors|braaiwors|bangers|sausage|pork|chop|rib|lamb|mutton|venison|ostrich|duck|turkey|luncheon|loaves|corned\s*(?:meat|beef)|cow\s*heels|fish|hake|haddock|salmon|trout|tuna|pilchard|lucky\s*star|sardine|snoek|prawns?|calamari|mussels?|seafood|swordfish|burgers?|patty|patties|carpaccio|ready\s*to\s*cook.*curry)\b/i,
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
      /\b(bread|loaf|albany|sasko|blue\s*ribbon|sunbake|(?:hot\s*dog|burger|bread|ciabatta|dinner|crusty|seeded|garlic|cheese|sub)\s*rolls?|rolls?\s*(?:\d|pack|6s|12s|4s)|buns?|bao|brioche|baguettes?|ciabatta|sourdough|focaccia|croissants?|danish|muffins?|rusks?|ouma|cani\s*rusks|vetkoek|scones?|snowballs?|lamington|milk\s*tart|bagel|wraps?(?!\s*set\s*mousse)|pita|tortilla|roti|crumpet|waffles?|cakes?|teacake|tea\s*cake|cheesecake(?!.*(?:yoghurt|yogurt|ice\s*cream))|donuts?|doughnuts?|pies?|quiche|tarts?|pop[- ]?tarts?|pastr(?:y|ies)|stollen|gingerbread\s*man|edible\s*prints?)\b/i,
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
      /\b(coca[- ]?cola|coke|fanta|sprite|stoney|ginger\s*beer|ginger-?beer|ginger\s*ale|fitch\s*&\s*leedes|spar-?letta|creme?\s*soda|iron\s*brew|pepsi|7up|mirinda|twist|dr\s*pepper|twizza|footy'?s|lemonade|fruit\s*soda|soft\s*drink|cold\s*drink|fruit\s*drink|sports?\s*drink|powdered\s*drink|instant\s*drink|carbonated\s*drink|appletiser|grapetiser|sir\s*fruit|juice|100%\s*(?:apple|orange|berry|mango|grape|fruit)|nectar|smoothie|ceres|liquifruit|liqui[- ]?fruit|henties|cappy|krush|rhodes\s*(?:juice|quality\s*100%)|tropika|oros|mazoe|rose'?s\s+lime|cordial|brookes|wild\s*island|squash|concentrate|drink-?o-?pop|fruit\s*blend|dairy\s*fruit|drinking\s*meal|forever\s*aloe|alo\s+(?:allure|crisp)|pura\s+(?:soda|kids)|fair\s*cape\s+(?:lunchbox|dairies\s+lunchbox)|water|valpre|bona?qua|aquell?[eé]|sparkling|tonic|schweppes|soda\s*water|energy|red\s*bull|monster|switch|score|reboost|dragon(?!\s*fruit)|power\s*play|powerade|energade|mageu|mague|madu|number[- ]?1|take\s*5|iced?\s*tea|bos\b|kombucha|corona\s*cero)\b/i,
  },
  {
    key: 'hot',
    label: 'Coffee, Tea & Hot Drinks',
    shortLabel: 'Hot Drinks',
    regex:
      /\b(coffee|nescaf[eé]|rico?ffy|jacobs|frisco|douwe|espresso|cappuccino|latte|tea|teabags?|tea\s*bags?|greentea|green\s*tea|infuso|herbal\s*infusion|five\s*roses|joko|glen|rooibos|freshpak|laager|lipton|creamer|cremora|ellis\s*brown|cocoa|hot\s*chocolate|milo|horlicks|ovaltine)\b/i,
  },
  {
    key: 'liquor',
    label: 'Liquor Store',
    shortLabel: 'Liquor',
    regex:
      /\b(beer|lager|pilsener|draught|craft\s*beer|ipa|stout|milkstout|milk\s*stout|cider|swedish\s*perry|rekorderlig|wine|muskadel|jerepigo|hanepoot|cape\s*ruby|fortified|orange\s*river\s*cellars|esprit\s+alcoholic|alcoholic\s*fruit\s*beverage|cuv[eé]e|cinsault|grenache|red\s*blend|steen\b|old\s*vines|sauvignon|cabernet|merlot|shiraz|syrah|pinotage|chenin|chardonnay|pinot\s*noir|moscato|prosecco|champagne|mcc|cap\s*classique|kaapse\s*vonkel|simonsig|pierre\s*jourdan|veuve\s*clicquot|krone|j\.?c\.?\s*le\s*roux|pongr[áa]cz|graham\s*beck|rain\s*dance|chateau\s*del\s*rei|4th\s*street|kanonkop|robertson\s*winery|annabelle|sedgwick|oakridge|drostdy|fat\s*bastard|mo[eë]t|kleine\s*zalze|warwick|vilafont[eé]|boschendal|vergelegen|franschhoek\s*cellars|jakkalsvlei|haute\s*cabri[eè]re|de\s*krans|journey's\s*end|spier|durbanville\s*hills|laborie|jacques\s*mouton|darling\s*cellars|roodeberg|survivor|rupert\s*&\s*rothschild|nederburg|diemersfontein|steenberg|babylonstoren|boplaas|allesverloren|meerlust|van\s*loveren|four\s*cousins|namaqua|tassenberg|cellar\s*cask|two\s*oceans|tall\s*horse|gin|vodka|whisky|whiskey|rum|brandy|cognac|tequila|liqueur|spirit\s*cooler|spirit\s*aperitif|savanna|hunters|hunter'?s|flying\s*fish|brutal\s*fruit|spritzer|kix|breezer|ice\s*tropez|bernini|bella\s*mimosa|castle\s+(?:lager|lite|milk\s*stout|double\s*malt)|black\s*label|carling|heineken|stella\s*artois|corona|amstel|windhoek|strongbow|klipdrift|richelieu|viceroy|kwv|olof|commando|van\s*ryn|captain\s*morgan|bacardi|smirnoff|absolut|russian\s*bear|skyy|gordon|tanqueray|hendrick|old\s*buck|stretton|seagram|belgravia|bombay|jameson|johnnie\s*walker|jack\s*daniel|glenfiddich|glenlivet|singleton|glenmorangie|chivas|monkey\s*shoulder|scottish\s*leader|scottish\s*collie|tullamore|three\s*ships|j&b|bells\b|ballantine|glenbrynth|martell|courvoisier|r[eé]my\s*martin|olmeca|amarula|wild\s*africa|african\s*dew|strawberry\s*lips|cape\s*velvet|j[äa]germeister|springbokkie|sangria|aperol|campari|cape\s*table|simonsvlei)\b/i,
  },
  {
    key: 'baby',
    label: 'Baby',
    shortLabel: 'Baby',
    regex:
      /\b(pampers|huggies|cuddle\s*dry|nappy|nappies|diapers?|baby\s*pants|baby\s*wipes|purity|cerelac|nan\s*(?:1|2|3|optipro)|nankid|nido\b|lactogen|infacare|s-?26|similac|alula\b|infant\s*(?:starter\s*)?formula|follow[- ]?on\s*formula|growing[- ]?up\s*formula|kiddylicious|jolly\s*tots|baby\s*(?:food|snack|cereal|wash|body\s*wash|lotion|oil|powder|shampoo|bag|cream|moisturis(?:ing|er)\s*cream|balm|jelly|soap|bath|bottle|nipple|teat|bib|spoon|bowl|cup|thermometer|brush|comb|cotton|buds|things|essentials|care|soft\s*wipes|monitor)|carriwell\b|maxi[- ]?cosi|car\s*seat|stroller|pram\b|high\s*chair|walking\s*ring|breast\s*pump|breast\s*milk\s*(?:cooler|bag|storage|pump)|sippy\s*cup|sipper\s*(?:cup|sports)|training\s*cup|wide\s*neck\s*(?:bottle|teat)|pigeon\b|munchkin\b|made\s*4\s*tots|mother'?s\s*choice|chelino\b|noola\b|tiny\s*love|bright\s*starts|cot\s*sheet|changing\s*mat|bottle\s*(?:warmer|sterili[sz]er|brush)|for\s*baby|made\s*4\s*baby|hey\s*baby|holle\b|aveeno\s*baby|himalaya\s*baby|nu-?baby|tiny\s*tots|snuggle\s*time|snuggletime|little\s*me|burp\s*cloth|bum\s*cream|bepanthen|sudocrem|teething|teether|soother|dummy|pacifier|tommee\s*tippee|philips\s*avent|avent\b|nuk\b|feeding\s*bottle|kids\s*.*wipes|general\s*purpose\s*wipes|wet\s*wipes|purified\s*wipes|pura\s+.*(?:wipes|napp|baby)|bennetts\s+baby|milton\s+sterilis)\b/i,
  },
  {
    key: 'health',
    label: 'Health & Wellness',
    shortLabel: 'Health',
    regex:
      /\b(medirite|milk\s*of\s*magnesia|deep\s*freeze|phyto\s*force|ready\s*readers|reading\s*glasses|lens\s*wipes|jobst\b|mastectomy|compression\s*(?:stockings?|socks?|hose|sleeve)|(?:ankle|knee|wrist|back|elbow)\s*(?:brace|support)|crutch(?:es)?|wheelchair|walking\s*stick|hearing\s*aid|pill\s*(?:cutter|crusher|organi[sz]er)|nebuli[sz]er|blood\s*pressure|glucose\s*(?:monitor|meter|test\s*strips?)|test\s*strips?|lancets?|diabetic\s*(?:socks?|shoes?|insoles?)|orthotic|corn\s*(?:pads?|plasters?)|bunion|arnica|calamine|lanolin|mercurochrome|betadine|micropore|surgical\s*(?:tape|spirit)|rubbing\s*alcohol|hydrogen\s*peroxide|castor\s*oil|glycerin(?:e)?|epsom\s*salts?|w\.?lab|savlon|dettol\s*antiseptic|calpol|panado|disprin|nurofen|ibuprofen|paracetamol|sinulex|linctagon|rehidrat|berocca|slow[- ]?mag|centrum|gaviscon|compral|citro-?soda|grand-?pa|epi-?max|creatine|whey|protein|usn\b|biogen\b|gnc\b|npl\b|evox\b|muscletech|metagenics|solgar|a\.?\s*vogel|vogel\b|bcaa|l-?carnitine|glutamine|pre[- ]?workout|mass\s*gainer|hyperbolic\s*mass|iso\s*pro|isozero|collagen|lite\s*shake|gloot|black\s*bull|nutritech|deep\s*heat|transact|allergex|allerway|allergin|hyospasmol|inflamax|adco|coprin|gen-?payne|medazine|allermine|fexogen|nexiflux|omez|pectrolyte|scopex|sinutab|xevolcin|soflax|progast|magasil|quma|painblok|ciplaton|triparc|freshen|mist\s*alba|black\s*forest\s*herbal|l\.?c\.?c|septogard|fair\s*sun|zeptaloz|mentho\s*vapour|benylin|cepacol|med[- ]?lemon|corenza|cr[èe]che\s*guard|muthi\s*wenyoni|marshalls|turbovite|bioplus|bayer|zam-?buk|fizz\s*c|clearblue|dutch\s*medicine|mcnab|sela|silverlab|eno\b|rennie|vicks|essentiale|wellvita|vitatech|natura\b|cramp\s*ease|crampEase|tibb|slender\s*you|everysun|sunscreen|sun\s*(?:care|block|lotion|spray|milk|cream|gel|mist)|after\s*sun|self\s*tan(?:ner|ning)?|soleil|photoderm|anthelios|piz\s*buin|hawaiian\s*tropic|techniblock|island\s*tribe|spf\+?\d*|plasters?|elastoplast|bandage|gauze|first\s*aid|antiseptic|lozenges|strepsils|cough\s*syrup|effervescent|electrolytes?|vitamins?|multivitamins?|probiotics?|omega|coq[- ]?10|magnesium|zinc\b|folate|folic\s*acid|ferrous|iron\s*(?:supplement|tablets?|tabs|capsules?|caps|chelate|complex|drops?|syrup|plus|tonic|\d+\s*mg)|b12|calcium|melatonin|ashwagandha|berberine|glucosamine|supplements?|capsules?|caps\b|tablets?|tabs\b|softgels?|liver\s*support|immune\s*support|(?:fish|salmon|cod\s*liver|krill|evening\s*primrose|flaxseed)\s*oil|lifestyle\s*health|dis-?chem\s*gold|eye\s*drops?|ear\s*drops?|nasal\s*spray|antacid|laxative|homeopathic|thermometer|iberogast|condoms?|durex|lovers(?:\+|\s+plus)|liquid\s*lube|lubricant|flugon|efferflu|smecta|ibumol|fybogel|hot\s*toddy|viralchoice|go\s+isotonic|gu\s+roctane|hammer\s+(?:heed|perpetuem)|munch'?d\s+glucose|alkaline\s*powder|recovery\s*plus|lifegain|nativa\s+complex|replace\s+shake|miira-?cell|junglevites|chewy\s*c|lions?\s*mane|lion'?s\s*mane|mushroom\s*complex|foodgrown|odourless\s*garlic|dr\.?\s*lee|lennon\b|antagolin|rychol|zoie\s*health|mighty\s*patch|nicotine\s*pouches|rapid\s*grow)\b|\bvital\b(?!.*\b(?:soy\s*sauce|soya\s*sauce|sauce|rice\s*cakes?|corn\s*cakes?|tea)\b)/i,
  },
  {
    key: 'personal',
    label: 'Personal Care & Hygiene',
    shortLabel: 'Personal Care',
    regex:
      /\b(shampoo|conditioner|leave[- ]?in\s*(?:cond|conditioner|cream|treatment)|hair\s*(?:colour|color|dye|removal|mask|protection|treatment|oil|milk|butter|serum|spray|gel|wax|pomade|mousse|brush|comb|clip|tie|band|food|relaxer|mist|cream|tonic|care|clipper|trimmer|net|elastics?|wraps?|pins?|rings?|bows?|slides?|claws?|accessories|styling)|clip\s*claw|claw\s*grip|claw\s*clip|scrunchies?|bobby\s*pins?|shower\s*cap|sheet\s*mask|clay\s*mask|cream\s*mask|charcoal\s*scrub|exfoliating\s*scrub|wax\s*strips?|styling\s*gel|top\s*coat|perfect\s*touch|the\s*body\s*shop|body\s*yogh?urt|skin\s*(?:functional|republic)|good\s*stuff\s+(?:bee|the\s+five|nourish)|pretty\s*(?:woman|girl)\b|cosmic\s+(?:ladies|kids)\s+hair|bare\s*basics\s+.*socks|clicks\s+trendy\s+socks|stepping\s*out\s+.*(?:insole|foot)|ors\b|setting\s*mousse|wrap\s*(?:and|&)\s*set|mousse\s*wrap|volumizing\s*mousse|detangl(?:er|ing)|paddle\s*brush|vent\s*brush|hairdryer|hair\s*dryer|straightener|hot\s*comb|comb\b|headband|frula\s*hair|aunt(?:y)?\s*jackie|inecto|dark\s*and\s*lovely|revlon|nilotiqa|mielle|afri\s*pure|easy\s*waves|sorbet\b|maybelline|rimmel|deborah\s*(?:milano)?|palladio|sally\s*hansen|catrice|l\.?a\.?\s*girl|nyx\b|wet\s*n\s*wild|max\s*factor|portia\s*m|la\s*roche[- ]?posay|bioderma|cetaphil|cerave|eucerin|vichy|av[eè]ne|bionike|olay|palmer'?s|bio[- ]?oil|tissue\s*oil|oh\s*so\s*heavenly|pond'?s|epimax|ingram'?s?|clere\b|bramley|mhle\b|body\s*(?:wash|oil|butter|scrub|polish|spritzer|spray|mist|milk|balm|cream)|bath\s*bomb|toning\s*essence|perile\s+glow|big\s*apple\s+(?:basic|silicone)|cosmetic\s*bag|face\s*cloth|essie\b|clinique\b|revolution\s+(?:luxury|loose)\s+(?:powder|baking)|clicks\s+pear\s*sponge|shower\s*gel|shower\s*cr[eè]me|foam\s*bath|bubble\s*bath|roll[- ]?on|deodorant|anti-?perspirant|perfume|eau\s*de\s*(?:toilette|parfum|cologne)|parfum|cologne|\bedp\b|\bedt\b|fragrance|rexona|nivea|dove(?!\s*choc)|vaseline|petroleum\s*jelly|dawn|aqueous\s*cream|reitzer|lotion|hand\s*cream|foot\s*(?:cream|file|balm|mask|scrub|powder|spray)|day\s*cream|night\s*cream|moist\s*cream|calming\s*cream|tinted\s*cream|eye\s*(?:cream|liner|pencil|shadow|brow|gel|serum)|face\s*(?:wash|mask|polish|cream|oil|serum|scrub|mist|wipes|roller)|facial|skin\s*(?:therapy|care|cream|oil|balm|gel|serum)|essential\s*oil|anti[- ]?(?:wrinkle|age|ageing|aging|acne|imperfection|blemish)|cleanser|cleansing|micellar|exfoliat(?:or|ing)|moisturis(?:er|ing)|moisturizer|serum|toner|mascara|lipstick|lip\s*(?:balm|mask|gloss|liner|tint|stain|oil|scrub|pencil|butter|care)|jelly\s*tint|blush|highlighter|eyeshadow|foundation|concealer|eyeliner|brow\s*(?:pencil|gel|kit)|primer|setting\s*spray|makeup|make[- ]?up|cuticle|nail\s*(?:treatment|care|dryer|set|polish|lacquer|varnish|enamel|art|stickers?|tips?|base|strengthener|hardener|serum|oil|file|clipper|remover|glue|buffer)|manicure|pedicure|pantihose|tights\b|toothpaste|tpaste|colgate|aquafresh|sensodyne|oral[- ]?b|toothbrush|dental\s*floss|dentek|curaprox|mouthwash|listerine|soap|hand\s*wash|handwash|lifebuoy|protex|lux\b|sanex|vinolia|sanitary|(?:sanitary|maternity|incontinence|maxi|ultra[- ]?thin|panty)\s*pads?|pantyliners?|tampons?|always|kotex|libresse|lil-?lets|razors?|blades|schick|shave\s*(?:foam|gel|cream)|shaving|shaver|after\s*shave|aftershave|gillette|(?:beard|stubble|nose|ear|grooming|hair)\s*trimmer|manscaped|wahl\b|garnier|neutrogena|l['’]?or[eé]al|labello|blistex|cotton\s*(?:puffs?|buds?|wool|pads?|rounds?)|old\s*spice|mitchum|pantene|shower\s*to\s*shower|shield|axe\b|sure\b(?!\s*(?:thing|fit|to))|brut\s+(?:original|alaska|classic|sport|attraction|cologne|aftershave|deodorant|body\s*spray|roll[- ]?on)|mood\s*for\s*men|mood\s*feeling|mood\s*you\s*shine|mood\s*slay|chanson\s*d'eau|yardley|satiskin|renew|body\s*sure|dettol\s*liquid\s*hand\s*wash|elim\b|skoon\b|healing\s*hands|lipikar|effaclar|tweezers?|loofah|pumice|epilator|beauty\s*(?:blender|sponge|bag))\b/i,
  },
  {
    key: 'household',
    label: 'Household & Cleaning',
    shortLabel: 'Cleaning',
    regex:
      /\b(sunlight|omo|skip|surf|maq|ariel|sta[- ]?soft|comfort|fabric\s*softener|fabric\s*conditioner|washing\s*powder|liquid\s*detergent|vanish|dr\.?\s*beckmann|stain\s*remover|handy\s*andy|vim\b|cream\s*cleaner|(?:all[- ]?purpose|multi[- ]?purpose|heavy[- ]?duty|floor|surface|window|glass|oven|bathroom|tile|carpet|upholstery|wood|drain|toilet|foam|kitchen|household)\s*clean(?:er|ing|s)?|cleaning\s*(?:brush(?:es)?|cloths?|tool|kit|pad|sponge|spray|liquid|gel|powder|wipes|glove)|(?:scrub|scrubbing|dish|shoe|wire|crevice|grout|bottle|toilet|cleaning|bath|floor|window|pot|scouring)\s*brush(?:es)?|(?:electric\s+)?spin\s*scrubber|scrubber|microfib(?:re|er)\s*(?:cloths?|towels?|duster|mop|pads?)|feather\s*duster|dustpan|steel\s*wool|garbage\s*bags?|bin\s*liners?|floor\s*drain|dux\s*pro[- ]?spot|pnp\s*ultra\b|isopropyl\s*alcohol|surface\s*saniti[sz]er|dettol\b|chemico\b|jeyes\b|disinfectant|germicide|dishwash(?:ing|er)?|finish\b|fairy|jik|bleach|domestos|harpic|toilet\s*duck|duck\s+active\s+clean|bref\b|pinesol|mr\s*muscle|mr\.?\s*min|mr\.?\s*sheen|plush\s*supreme|pine\s*gel|floor\s*polish|shoe\s*polish|wax\s*polish|leather\s*shoe|kiwi\s+(?:quality\s+|instant\s+|black|dark|light|mid|neutral|brown|paste|leather|shoe)|rinse\s*(?:aid|&\s*shine)|safeguard\s*disinfectant|ef-?active\s*saniti[sz]er|sunbeam|cobra|braai\s*cleaner|air\s*freshener|air\s*scents|dehumidifier|moisture\s*absorber|moth\s*balls?|odour\s*eliminator|room\s*spray|glade|airwick|toilet\s*(?:rolls?|paper|cleaner|brush|refresh)|bathroom\s*tissue|twinsaver|baby\s*soft|dinu|snow\s*soft|dreamy|tissues?|facial\s*tissue|paper\s*towel|roller\s*towel|kitchen\s*towel|serviette|glad\b|foil|cling\s*wrap|clear\s*wrap|baking\s*paper|parchment|air\s*fryer\s*liners?|gift\s*wrap|freezer\s*bags?|sandwich\s*bags?|zip[- ]?lock|ironing\s*water|bin\s*bag|refuse|sponge|scourer|scouring\s*pads?|duster\s*(?:cloth)?|dish\s*cloth|mop|broom|laundry\s*(?:basket|hamper|pegs?)|clothes\s*(?:horse|pegs?)|coat\s*hanger|storage\s*bin|waste\s*bin|dustbin|pedal\s*bin|bucket\b|dish\s*rack|drying\s*rack|ironing\s*board|step\s*ladder|doom|raid|mortein|peaceful\s*sleep|insect|cockroach|roach\s*(?:bait|killer|spray|gel)|ant\s*(?:dust|killer|poison|bait|spray)|rat\s*(?:poison|bait|trap)|mouse\s*trap|rodent\s*bait|mosquito\s*(?:coil|spray|repellent|net)|fly\s*spray|dyroach|candle|candles|match|lion\s*matches|santa'?s\s*village|batter(?:y|ies)|duracell|energizer|bulb)\b/i,
  },
  {
    key: 'pet',
    label: 'Pet Care',
    shortLabel: 'Pet Care',
    regex:
      /\b(dog\s*food|dry\s*dog|wet\s*dog|puppy|cat\s*food|dry\s*cat|wet\s*cat|kitten|pet\s*food|hamster\s*food|petcare|petshop\b|dog'?s\s*life|healthy\s*pet|treats?\s+for\s+(?:dogs?|cats?|pets?)|petley'?s|petco|pulvex|im\s*pet|bird\s*seed|rabbit\s*pellets|aquarium|bobtail|montego|husky|pedigree|whiskas|felix|pamper|friskies|alpo|jock|optiwoof|vitagen|dogmor|eukanuba|royal\s*canin|dreamies|cat\s*litter|dog\s*treats|cat\s*treats|pet\s*treats|(?:dog|cat|pet|puppy|kitten)\s*(?:toys?|balls?|ropes?|collars?|leashes?|leads?|harnesses?|beds?|bowls?|mats?|brushes?|combs?|shampoo|flea|tick|dewormer|dental|chews?|bones?|biscuits?|carriers?|crates?|grooming|spray|wipes)|toy\s*for\s*dogs?|toy\s*for\s*cats?|poop\s*(?:bags?|spade|scoop)|scratching\s*post|flea\s*(?:collar|spray|powder|shampoo)|tick\s*(?:collar|spray|dip))\b/i,
  },
  {
    key: 'appliances',
    label: 'Home & Appliances',
    shortLabel: 'Appliances',
    regex:
      /\b(air\s*fryer|airfryer|microwave|defy|kelvinator|russell\s*hobbs|philips|kenwood|morphy\s*richards|ottimo|nutribullet|ariete|wahl|xssentials|goldair|home\s*square|kitchen\s*inspire|soda\s*stream|sodastream|fridge|freezer|washing\s*machine|tumble\s*dryer|(?:mini|electric|built[- ]in)\s*oven|stove|hot\s*plate|kettle|toaster|blender|food\s*processor|carving\s*knife|knife|knives|spoon|ladle|spatula|masher|skimmer|whisk|tongs|rolling\s*pin|colander|strainer|grater|peeler|chopping\s*board|cutting\s*board|kitchen\s*scale|measuring\s*(?:jug|cup|cups)|lunch\s*(?:box|bag|cooler)|food\s*container|storage\s*container|meal\s*prep\s*container|canister|trivet|thermos\b|thermo\s*(?:flask|jug)|vacuum\s*flask|drinking\s*bottle|water\s*bottle(?!\s*\d+\s*ml)|sipper\s*bottle|insulated\s*(?:cup|bottle|mug|tumbler)|travel\s*mug|mixer|pressure\s*cooker|ice\s*maker|fan\b|steam\s*iron|iron\b|vacuum|pot\s*set|stewing\s*set|cookware|bakeware|roaster|casserole|(?:frying|grill|sauce|round|roast|spring\s*form)\s*pan\b|baking\s*(?:tray|mould)|dinner\s*(?:set|starter\s*set|plates?)|side\s*plates?|crockery|glassware|(?:wine|gin|beer|whisky|whiskey|champagne|cocktail|water|drinking|juice|shot)\s*glass(?:es)?|glasses\s*range|beer\s*mugs?|decanter|dispenser|dessert\s*bowl|trifle\s*bowl|mixing\s*bowl|bowls?\b|mugs?\b|snack\s*jar|storage\s*(?:jar|box)|sweets\s*jar|foodsavers|heavy\s*duty\s*bin|comforter|duvet|pillow|blanket|scatter\s*cushions?|bath\s*(?:towel|sheet)|hand\s*towel|guest\s*towel|face\s*cloth|can\s*opener|stemmed\s*cocktail|hi-?ball|tumbler|ovenware|kitchen\s*aid|christmas\s*tree|baubles|christmas\s*crackers)\b|(?:^|:\s*)platinum\b/i,
  },
  {
    key: 'devices',
    label: 'Electronics & Office',
    shortLabel: 'Tech & Office',
    regex:
      /\b(tv|qled|uhd|oled|hisense|samsung|lg\b|tcl|jvc|skyworth|sinotec|telefunken|sansui|aim\b|honor\s+(?:choice|x\d|t\d|magic|pad|\d+gb)|mobicel|itel|huawei|xiaomi|redmi|nokia|vivo|oppo|stylo|zte|vodacom|telkom|k'?nect|cell\s*c|mtn|data\s*sim|playstation|smartphone|iphone|galaxy|router|wi-?fi|lte|laptop|tablet|soundbar|speaker|earbuds|headphones|powerbank|power\s*bank|travel\s*adaptor|usb\s*.*charger|dash\s*camera|volkano|amplify|supa\s*fly|polartec|loopd|led\s*lights|copper\s*wire\s*led|rotatrim|a4\s*white|copy\s*paper|photocopy\s*paper|report\s*folder|display\s*file|flip\s*file|ring\s*binder|lever\s*arch|clipboard|feint\s*&?\s*margin|exercise\s*book|counter\s*book|exam\s*pad|manuscript|writing\s*pad|sketch\s*pad|book\s*covers?|butterfly\s+(?:bright|pastel|a4|rolls)|tracing\s*paper|glue\s*stick|staedtler|bostik\s*glue|permanent\s*marker|packaging\s*tape|packing\s*tape|masking\s*tape|sellotape|duct\s*tape|double[- ]?sided\s*tape|adhesive\s*tape|clear\s*tape|scotch\s*tape|cello\s*tape|insulation\s*tape|ball\s*pen|ball\s*point|ballpoint|bic\s+(?:orange|crystal|cristal|fine|ball|medium|grip|pen|click|4[- ]?colou?r)|pens?\b|pencils?|highlighters?|(?<!magic\s)erasers?|notebooks?|notepads?|stationery|vuse\b|vapes?|disposable\s*vape|e-?liquid|airspops)\b/i,
  },
  {
    key: 'outdoor',
    label: 'Outdoor & DIY',
    shortLabel: 'Outdoor & DIY',
    regex:
      /\b(braai\s*(?:grid|stand|tool|tongs|lighters?)|mini\s*braai|large\s*braai|lk'?s|bushbaby|charcoal|briquettes|triquettes|etosha|ignite|firelighter|firelighters|weber|gazebo|camping|cooler\s*box|folding\s*chair|weekender\s*chair|metal\s*chair|garden\s*hose|hosepipe|starke\s*ayres|potting\s*soil|compost|fertili[sz]er|lawn\s*(?:seed|food|dressing)|plant\s*food|weed\s*killer|herbicide|pesticide|kombat\b|lawnmower|trimmer|ryobi|wolf\s*garden|pool\s*cleaner|rectangular\s*pool|sunclub|intex|chlorine|hth|blu52|engen|motor\s*oil|luggage|suitcase|sunlounger|umbrella\s*stand)\b/i,
  },
  {
    key: 'toys',
    label: 'Toys & Games',
    shortLabel: 'Toys & Games',
    regex:
      /\b(doll|dollhouse|gabby'?s\s*dollhouse|fashion\s*starz|monster\s*high|barbie|lego|hot\s*wheels|paw\s*patrol|fisher[- ]?price|mattel\b|hasbro\b|vtech\b|plush\s*(?:bear|novelty|toy)|soft\s*toy|bath\s*toy|squeaky\s*toy|sensory\s*plush|sing[- ]along\s*plush|toy\s*(?:car|washing\s*machine|kitchen|microwave|kettle|vacuum|iron|blender|oven)|action\s*figure|die[- ]?cast|nerf|board\s*game|rummikub|jenga|puzzle|jigsaw|play-?doh|playdough|slime\b|kinetic\s*sand|teddy\s*bear|colouring\s*(?:book|set)|craft\s*kit|frisbee|remote\s*control\s*car|friction\s*truck|playset|drone|rattle|stacking\s*.*toy)\b/i,
  },
  {key: 'other', label: 'Other Specials', shortLabel: 'Other'},
];

export const CLASSIFICATION_ORDER: CategoryKey[] = [
  'pet',
  'baby',
  'health',
  'personal',
  'frozen',
  'liquor',
  'hot',
  'drinks',
  'snacks',
  'bakery',
  'dairy',
  'deli',
  'meat',
  'pantry',
  'produce',
  'toys',
  'devices',
  'outdoor',
  'household',
  'appliances',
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
