import type {CategoryKey, ShopKey} from '../types/grocery';
import type {ContentSpecialItem, GeneratedCaptionsResponse, PlatformCaption} from './contentPost';

/**
 * Smart hashtags for Content Studio posts.
 *
 * Every platform gets at most MAX_TAGS tags (the app's existing cap), picked from four "slots":
 *   1. product / brand  - what the post is about (most specific, finds people searching for the item)
 *   2. niche            - the season if there is one, otherwise the aisle / theme
 *   3. #GroceryBuddyZA  - the app's own tag, so every post builds one searchable home for the brand
 *   4. broad            - well-known saving / grocery tags that people already follow (alcohol: #DrinkResponsibly)
 * Local tags (#SouthAfrica, #Mzansi ...) go in the bank and fill any slot that would otherwise be empty.
 * A longer "bank" of extra tags is also returned for pasting in a first comment.
 *
 * Tag popularity changes over time - check the platform's own hashtag search now and then and edit the lists below.
 */

export const MAX_TAGS = 4;
export const APP_TAG = '#GroceryBuddyZA';

export type HashtagPlatform = 'facebook' | 'instagram' | 'tiktok';

export interface HashtagPlan {
  platforms: Record<HashtagPlatform, string[]>;
  groups: {
    product: string[];
    niche: string[];
    seasonal: string[];
    retailers: string[];
    local: string[];
    broad: string[];
  };
  bank: string[];
}

const RETAILER_TAGS: Record<ShopKey, string> = {
  checkers: '#Checkers',
  pnp: '#PicknPay',
  shoprite: '#Shoprite',
  spar: '#SPAR',
  woolworths: '#Woolworths',
  makro: '#Makro',
  dischem: '#DisChem',
  clicks: '#Clicks',
  takealot: '#Takealot',
};

const CATEGORY_TAGS: Partial<Record<CategoryKey, string[]>> = {
  produce: ['#FreshProduce', '#FruitAndVeg'],
  pantry: ['#PantryStaples', '#SouthAfricanFood'],
  snacks: ['#Snacks', '#SnackTime'],
  meat: ['#MeatLovers', '#Braai'],
  deli: ['#PartyFood', '#Entertaining'],
  bakery: ['#Baking', '#FreshBread'],
  dairy: ['#DairyDeals', '#Breakfast'],
  frozen: ['#FrozenFood', '#EasyMeals'],
  drinks: ['#ColdDrinks', '#Refreshments'],
  hot: ['#CoffeeLovers', '#TeaTime'],
  liquor: ['#LiquorSpecials', '#WeekendDrinks'],
  baby: ['#BabyEssentials', '#MomLife'],
  health: ['#HealthAndWellness', '#SelfCare'],
  personal: ['#PersonalCare', '#SelfCare'],
  household: ['#HouseholdEssentials', '#CleaningHacks'],
  pet: ['#PetCare', '#PetParents'],
  outdoor: ['#BraaiTime', '#OutdoorLiving'],
};

/** Words in the product name that make a good tag on their own (checked in order, first hit wins). */
const PRODUCT_KEYWORDS: Array<[RegExp, string[]]> = [
  [/\b(boerewors|wors)\b/i, ['#Boerewors', '#Braai']],
  [/\b(steak|rump|sirloin|ribeye|rib-?eye|t-?bone)\b/i, ['#SteakNight', '#Braai']],
  [/\b(lamb|chops?)\b/i, ['#LambChops', '#Braai']],
  [/\b(chicken|wings|drumsticks?|thighs?)\b/i, ['#Chicken', '#ChickenDinner']],
  [/\b(mince|beef)\b/i, ['#BeefMince', '#DinnerIdeas']],
  [/\b(bacon|eggs?)\b/i, ['#BreakfastIdeas']],
  [/\b(milk|amasi|maas|yoghurt|yogurt)\b/i, ['#Dairy', '#Breakfast']],
  [/\b(bread|rolls?|buns?)\b/i, ['#FreshBread']],
  [/\b(maize\s*meal|mealie\s*meal|pap)\b/i, ['#Pap', '#SouthAfricanFood']],
  [/\b(rice|pasta|spaghetti|macaroni)\b/i, ['#PantryStaples']],
  [/\b(cooking\s*oil|sunflower\s*oil)\b/i, ['#CookingOil', '#PantryStaples']],
  [/\b(coffee|nescafe|ricoffy|rooibos|tea)\b/i, ['#CoffeeLovers', '#TeaTime']],
  [/\b(chips|crisps|simba|lays)\b/i, ['#Chips', '#SnackTime']],
  [/\b(chocolate|sweets?|candy)\b/i, ['#Chocolate', '#SweetTooth']],
  [/\b(cold\s*drink|cola|coke|fanta|sprite|juice|water)\b/i, ['#ColdDrinks']],
  [/\b(beer|lager|cider)\b/i, ['#BeerTime', '#CraftBeerSA']],
  [/\b(wine|sauvignon|chardonnay|merlot|cabernet|pinotage|shiraz)\b/i, ['#WineLovers', '#SouthAfricanWine']],
  [/\b(whisky|whiskey|brandy|gin|vodka|rum)\b/i, ['#Spirits']],
  [/\b(washing\s*powder|laundry|fabric\s*softener|dishwash\w*)\b/i, ['#LaundryDay', '#CleaningHacks']],
  [/\b(toilet\s*(paper|rolls?)|tissues?)\b/i, ['#HouseholdEssentials']],
  [/\b(nappies|diapers?|wet\s*wipes)\b/i, ['#BabyEssentials', '#MomLife']],
  [/\b(dog|puppy|cat|kitten)\b/i, ['#PetCare', '#PetParents']],
  [/\b(charcoal|briquettes|firelighters?)\b/i, ['#BraaiTime', '#Braai']],
];

/** Well-known SA brands -> tag. Anything not listed falls back to the first word of the product name. */
const BRAND_TAGS: Record<string, string> = {
  clover: '#Clover', albany: '#Albany', sasko: '#Sasko', tastic: '#Tastic', spekko: '#Spekko',
  koo: '#Koo', rhodes: '#Rhodes', bokomo: '#Bokomo', jungle: '#JungleOats', kelloggs: '#Kelloggs',
  nestle: '#Nestle', simba: '#Simba', lays: '#Lays', coca: '#CocaCola', pepsi: '#Pepsi',
  castle: '#CastleLager', carling: '#CarlingBlackLabel', savanna: '#SavannaCider', hunters: '#HuntersCider',
  klipdrift: '#Klipdrift', richelieu: '#Richelieu', jameson: '#Jameson', smirnoff: '#Smirnoff',
  mrs: '#MrsBalls', ouma: '#Ouma', allgold: '#AllGold', rama: '#Rama', flora: '#Flora',
  sunlight: '#Sunlight', omo: '#Omo', surf: '#Surf', domestos: '#Domestos', pampers: '#Pampers',
  huggies: '#Huggies', johnsons: '#JohnsonsBaby', colgate: '#Colgate', dove: '#Dove', nivea: '#Nivea',
  lux: '#Lux', vaseline: '#Vaseline', eskort: '#Eskort', lucky: '#LuckyStar', nescafe: '#Nescafe',
  ricoffy: '#Ricoffy', frisco: '#Frisco', five: '#FiveRoses', huletts: '#Huletts', selati: '#Selati',
  robertsons: '#Robertsons', knorr: '#Knorr', royco: '#Royco', bakers: '#BakersBiscuits', tennis: '#TennisBiscuits',
  woolworths: '#Woolworths', checkers: '#Checkers', pick: '#PicknPay', shoprite: '#Shoprite', spar: '#SPAR',
};

const GENERIC_FIRST_WORDS = new Set([
  'fresh', 'frozen', 'large', 'small', 'medium', 'extra', 'super', 'full', 'low', 'high', 'free', 'range',
  'premium', 'assorted', 'selected', 'pack', 'value', 'family', 'mixed', 'organic', 'classic', 'original',
  'whole', 'white', 'brown', 'long', 'life', 'the', 'and', 'with', 'per', 'for', 'any', 'new',
]);

const LOCAL_TAGS = ['#SouthAfrica', '#Mzansi', '#ProudlySA', '#SAFoodie'];
const BROAD_TAGS = ['#SaveMoney', '#GroceryHaul', '#BudgetFriendly', '#SupermarketSpecials'];

function toTag(word: string): string {
  const clean = word.replace(/[^A-Za-z0-9]/g, '');
  return clean.length >= 3 ? `#${clean.charAt(0).toUpperCase()}${clean.slice(1)}` : '';
}

function unique(tags: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const t of tags) {
    if (!t) continue;
    const key = t.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(t);
  }
  return out;
}

function brandTag(productName: string): string {
  const words = productName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/['’`]s\b/gi, 's')
    .split(/\s+/)
    .map((w) => w.replace(/[^A-Za-z0-9-]/g, ''))
    .filter(Boolean);
  const first = (words[0] || '').toLowerCase().replace(/-/g, '');
  if (!first) return '';
  const two = `${first}${(words[1] || '').toLowerCase()}`;
  if (BRAND_TAGS[two]) return BRAND_TAGS[two];
  if (BRAND_TAGS[first]) return BRAND_TAGS[first];
  if (first.length >= 4 && !GENERIC_FIRST_WORDS.has(first) && /^[a-z]+$/.test(first) && /^[A-Z]/.test(words[0])) {
    return toTag(words[0]);
  }
  return '';
}

/** Seasonal / calendar tags for the given date (South Africa). */
export function seasonalTags(now: Date = new Date()): string[] {
  const m = now.getMonth() + 1;
  const d = now.getDate();
  const tags: string[] = [];
  if ((m === 11 && d >= 20) || (m === 12 && d <= 2)) tags.push('#BlackFriday');
  if (m === 12) tags.push('#FestiveSeason', '#Christmas');
  if (m === 1) tags.push('#BackToSchool', '#NewYear');
  if (m === 9 && d >= 17 && d <= 25) tags.push('#BraaiDay', '#HeritageDay');
  if (m === 4 || (m === 3 && d >= 20)) tags.push('#Easter');
  if (d >= 24 && d <= 28) tags.push('#PayDay');
  return tags;
}

export function buildHashtagPlan(item: ContentSpecialItem, now: Date = new Date()): HashtagPlan {
  const product: string[] = [];
  const brand = brandTag(item.productName);
  const keywordTags = PRODUCT_KEYWORDS.find(([re]) => re.test(item.productName))?.[1] || [];
  if (brand) product.push(brand);
  product.push(...keywordTags);

  const niche = unique([
    ...(CATEGORY_TAGS[item.category] || []),
    ...(item.isBraai ? ['#BraaiTime', '#WeekendBraai'] : []),
    ...(item.isAlcohol ? ['#LiquorSpecials', '#WeekendDrinks'] : []),
  ]);
  const seasonal = seasonalTags(now);
  const retailers = unique(item.stores.map((s) => RETAILER_TAGS[s.store]).filter(Boolean));
  const broad = item.isAlcohol ? ['#DrinkResponsibly', ...BROAD_TAGS] : [...BROAD_TAGS];
  const local = [...LOCAL_TAGS];

  const productPick = unique(product);
  const nichePick = seasonal.length > 0 ? unique([seasonal[0], ...niche]) : niche;

  const build = (platform: HashtagPlatform): string[] => {
    const slots: string[] = [];
    slots.push(productPick[0] || niche[0] || '');
    slots.push(nichePick.find((t) => !slots.includes(t)) || '');
    slots.push(APP_TAG);
    if (item.isAlcohol) slots.push('#DrinkResponsibly');
    else if (platform === 'tiktok') slots.push('#GroceryHaul');
    else if (platform === 'instagram') slots.push('#SupermarketSpecials');
    else slots.push('#SouthAfrica');
    // fill any empty slot from the remaining pools, then cap
    const pool = unique([...productPick, ...nichePick, ...retailers, ...local, ...broad]);
    const picked = unique(slots);
    for (const t of pool) {
      if (picked.length >= MAX_TAGS) break;
      if (!picked.some((p) => p.toLowerCase() === t.toLowerCase())) picked.push(t);
    }
    return picked.slice(0, MAX_TAGS);
  };

  const bank = unique([
    APP_TAG, ...productPick, ...seasonal, ...niche, ...retailers, ...local, ...broad,
  ]).slice(0, 15);

  return {
    platforms: {facebook: build('facebook'), instagram: build('instagram'), tiktok: build('tiktok')},
    groups: {product: productPick, niche, seasonal, retailers, local, broad},
    bank,
  };
}

export function stripHashtags(text: string): string {
  return text
    .replace(/#[A-Za-z0-9_]+/g, '')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Replaces whatever hashtags the model wrote with the plan's tags (end of the caption, never in the hook). */
export function applyHashtagPlan(
  captions: GeneratedCaptionsResponse,
  plan: HashtagPlan
): GeneratedCaptionsResponse {
  const apply = (platform: HashtagPlatform, entry: PlatformCaption): PlatformCaption => {
    const tags = plan.platforms[platform].slice(0, MAX_TAGS).join(' ');
    const caption = stripHashtags(entry.caption);
    return {
      hook: stripHashtags(entry.hook),
      caption: tags ? (caption ? `${caption}\n\n${tags}` : tags) : caption,
    };
  };
  return {
    ...captions,
    facebook: apply('facebook', captions.facebook),
    instagram: apply('instagram', captions.instagram),
    tiktok: apply('tiktok', captions.tiktok),
  };
}

/**
 * Deterministic hashtag plan for a multi-item Basket Story post.
 * Covers dominant categories/niches, cheapest retailers, braai/alcohol rules,
 * local SA tags, and #GroceryBuddyZA — strictly capped at MAX_TAGS per platform.
 */
export function buildBasketHashtagPlan(
  items: ReadonlyArray<ContentSpecialItem>,
  now: Date = new Date()
): HashtagPlan {
  if (items.length === 0) {
    const fallback = unique([APP_TAG, '#SouthAfrica', '#GroceryHaul', '#SaveMoney']);
    return {
      platforms: {
        facebook: fallback.slice(0, MAX_TAGS),
        instagram: fallback.slice(0, MAX_TAGS),
        tiktok: fallback.slice(0, MAX_TAGS),
      },
      groups: {
        product: [],
        niche: [],
        seasonal: seasonalTags(now),
        retailers: [],
        local: [...LOCAL_TAGS],
        broad: [...BROAD_TAGS],
      },
      bank: unique([...fallback, ...LOCAL_TAGS, ...BROAD_TAGS]).slice(0, 15),
    };
  }

  const catCounts = new Map<CategoryKey, number>();
  const shopCounts = new Map<ShopKey, number>();
  let hasBraai = false;
  let hasAlcohol = false;
  const productTags: string[] = [];

  for (const item of items) {
    catCounts.set(item.category, (catCounts.get(item.category) ?? 0) + 1);
    const cheapest =
      item.cheapestStores[0]?.store ??
      [...item.stores].sort((a, b) => a.price - b.price)[0]?.store;
    if (cheapest) {
      shopCounts.set(cheapest, (shopCounts.get(cheapest) ?? 0) + 1);
    }
    if (item.isBraai || item.category === 'meat' || item.category === 'outdoor') {
      hasBraai = true;
    }
    if (item.isAlcohol || item.category === 'liquor') {
      hasAlcohol = true;
    }
    const brand = brandTag(item.productName);
    if (brand) productTags.push(brand);
  }

  const rankedCats = [...catCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([cat]) => cat);
  const rankedShops = [...shopCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([shop]) => RETAILER_TAGS[shop])
    .filter(Boolean);

  const seasonal = seasonalTags(now);
  const niche = unique([
    ...(hasBraai ? ['#Braai', '#BraaiTime'] : []),
    ...rankedCats.flatMap((cat) => CATEGORY_TAGS[cat] || []),
    ...(hasAlcohol ? ['#LiquorSpecials'] : []),
  ]);
  const retailers = unique(rankedShops);
  const productPick = unique(productTags);
  const local = [...LOCAL_TAGS];
  const broad = hasAlcohol
    ? ['#DrinkResponsibly', ...BROAD_TAGS]
    : [...BROAD_TAGS];

  const nicheLead =
    (hasBraai ? '#Braai' : '') ||
    niche[0] ||
    seasonal[0] ||
    '#GroceryHaul';

  const build = (platform: HashtagPlatform): string[] => {
    const slots: string[] = [];
    slots.push(nicheLead);
    slots.push(
      platform === 'facebook'
        ? retailers[0] || local[0]
        : platform === 'instagram'
          ? seasonal[0] || retailers[0] || '#SupermarketSpecials'
          : '#GroceryHaul'
    );
    slots.push(APP_TAG);
    slots.push(
      hasAlcohol
        ? '#DrinkResponsibly'
        : platform === 'facebook'
          ? '#SouthAfrica'
          : platform === 'instagram'
            ? '#SupermarketSpecials'
            : '#SaveMoney'
    );

    const pool = unique([
      ...niche,
      ...retailers,
      ...seasonal,
      ...local,
      ...broad,
      ...productPick,
    ]);
    const picked = unique(slots);
    for (const tag of pool) {
      if (picked.length >= MAX_TAGS) break;
      if (!picked.some((p) => p.toLowerCase() === tag.toLowerCase())) {
        picked.push(tag);
      }
    }
    return picked.slice(0, MAX_TAGS);
  };

  const bank = unique([
    APP_TAG,
    ...niche,
    ...retailers,
    ...seasonal,
    ...productPick,
    ...local,
    ...broad,
  ]).slice(0, 15);

  return {
    platforms: {
      facebook: build('facebook'),
      instagram: build('instagram'),
      tiktok: build('tiktok'),
    },
    groups: {product: productPick, niche, seasonal, retailers, local, broad},
    bank,
  };
}

/**
 * Stable key identifying the active caption target (single item vs Basket Story set).
 * Changing pins, shuffling other slots, or switching modes flips the key so captions mark stale.
 */
export function buildCaptionsTargetKey(
  isBasketMode: boolean,
  selectedItem: Pick<ContentSpecialItem, 'id'> | null,
  basketItems: ReadonlyArray<Pick<ContentSpecialItem, 'id'>>
): string {
  if (isBasketMode) {
    return basketItems.length > 0
      ? `basket:${basketItems.map((i) => i.id).join(',')}`
      : '';
  }
  return selectedItem ? `item:${selectedItem.id}` : '';
}

