import type {
  IndexedProduct,
  MealPlanDay,
  MealPlanResult,
  MealPlanShoppingItem,
  PantryItem,
  PantryStorage,
  PlannedMeal,
} from '../types/grocery';

interface RecipeTemplate {
  id: string;
  slot: PlannedMeal['slot'];
  title: string;
  prepMinutes: number;
  description: string;
  vegetarian?: boolean;
  noOven?: boolean;
  braai?: boolean;
  highProtein?: boolean;
  quick?: boolean;
  matches: RegExp[];
  baseTopUps: string[];
  steps: string[];
}

const SA_RECIPES: RecipeTemplate[] = [
  {
    id: 'bf-eggs-toast',
    slot: 'Breakfast',
    title: 'Scrambled Eggs, Cheesy Toast & Fried Tomato',
    prepMinutes: 12,
    description:
      'Quick pan-cooked eggs over warm buttered toast with seasoned tomato slices.',
    vegetarian: true,
    noOven: true,
    highProtein: true,
    quick: true,
    matches: [/egg/i, /bread|loaf|toast/i, /milk|cheese|tomato/i],
    baseTopUps: ['Eggs 6s', 'Albany Brown Bread 700g'],
    steps: [
      'Beat eggs with a splash of milk, salt, and pepper.',
      'Lightly fry sliced tomato and toast bread slices on a pan or toaster.',
      'Scramble eggs gently on low heat, fold in grated cheese if on hand, and serve warm.',
    ],
  },
  {
    id: 'bf-pap-porridge',
    slot: 'Breakfast',
    title: 'Creamy Slap Pap & Cinnamon Milk',
    prepMinutes: 14,
    description:
      'Traditional warm maize meal porridge finished with milk and a touch of sugar.',
    vegetarian: true,
    noOven: true,
    quick: true,
    matches: [/maize|pap|ace|oats/i, /milk/i],
    baseTopUps: ['Maize Meal 2.5kg', 'Full Cream Milk 2L'],
    steps: [
      'Bring salted water to a rolling boil in a medium pot.',
      'Whisk in maize meal steadily to keep it smooth with zero lumps.',
      'Simmer covered for 10 minutes, then stir in milk and sweeten to taste.',
    ],
  },
  {
    id: 'bf-beans-toast',
    slot: 'Breakfast',
    title: 'Curried Baked Beans on Golden Toast',
    prepMinutes: 10,
    description:
      'Filling stovetop baked beans warmed with onion and mild curry spices over toast.',
    vegetarian: true,
    noOven: true,
    highProtein: true,
    quick: true,
    matches: [/bean/i, /bread|toast/i],
    baseTopUps: ['Koo Baked Beans 410g', 'Sasko Bread 700g'],
    steps: [
      'Fry finely chopped onion for 3 minutes until soft.',
      'Pour in baked beans with a pinch of curry powder or pepper and simmer 4 minutes.',
      'Spoon generously onto warm toasted bread.',
    ],
  },
  {
    id: 'ln-cheese-tomato-toasted',
    slot: 'Lunch',
    title: 'Braaibroodjie-Style Toasted Cheese & Tomato Sarmie',
    prepMinutes: 12,
    description:
      'Crispy pan-toasted sandwiches layered with melted cheddar, tomato, and thinly sliced onion.',
    vegetarian: true,
    noOven: true,
    braai: true,
    quick: true,
    matches: [/bread|loaf/i, /cheese|cheddar/i, /tomato|onion/i],
    baseTopUps: ['Cheddar Cheese 400g', 'Tomatoes'],
    steps: [
      'Layer cheese, sliced tomato, and thin onion rings between buttered bread slices.',
      'Season lightly with salt and black pepper.',
      'Toast in a frying pan over medium-low heat until golden and melted.',
    ],
  },
  {
    id: 'ln-egg-mayo-rolls',
    slot: 'Lunch',
    title: 'Packed Egg & Tomato Lunchbox Sarmies',
    prepMinutes: 15,
    description:
      'Easy protein-rich chopped boiled egg sandwiches ideal for school or work.',
    noOven: true,
    highProtein: true,
    quick: true,
    matches: [/egg/i, /bread|roll/i],
    baseTopUps: ['Eggs 18s', 'Mayonnaise 750g'],
    steps: [
      'Boil eggs for 8 minutes, cool in cold water, peel, and mash with a little milk or mayo.',
      'Season with salt and pepper.',
      'Spread over bread with sliced tomato and pack neatly for lunch.',
    ],
  },
  {
    id: 'ln-pilchard-rice-bowl',
    slot: 'Lunch',
    title: 'Spicy Pilchard & Onion Tomato Rice Bowl',
    prepMinutes: 18,
    description:
      'Fluffy white rice topped with Lucky Star-style tomato pilchards and sauteed onion.',
    noOven: true,
    highProtein: true,
    quick: true,
    matches: [/rice|pasta/i, /pilchard|tuna|bean|tomato/i],
    baseTopUps: ['Pilchards in Tomato Sauce 400g', 'Tastic Rice 2kg'],
    steps: [
      'Steam rice until tender (~15 minutes).',
      'Saute chopped onion, then warm pilchards and sauce gently without breaking the fish.',
      'Serve warm over the rice bowl.',
    ],
  },
  {
    id: 'ln-bean-veg-pasta',
    slot: 'Lunch',
    title: 'One-Pot Tomato, Onion & Bean Pasta',
    prepMinutes: 20,
    description:
      'Comforting stovetop pasta simmered in a rich onion, tomato, and baked-bean sauce.',
    vegetarian: true,
    noOven: true,
    quick: true,
    matches: [/pasta|spaghetti|macaroni/i, /tomato|bean|onion/i],
    baseTopUps: ['Spaghetti Pasta 500g', 'Onions 1kg'],
    steps: [
      'Fry chopped onion and diced tomatoes with a spoon of cooking oil.',
      'Add pasta, baked beans, and water to cover; simmer stirring until al dente.',
      'Top with grated cheese if available.',
    ],
  },
  {
    id: 'dn-pap-chicken-gravy',
    slot: 'Dinner',
    title: 'One-Pot Saucy Chicken Thighs with Pap & Tomato Onion Gravy',
    prepMinutes: 35,
    description:
      'Golden braised chicken portions in classic South African tomato-onion sheba served alongside stiff pap.',
    noOven: true,
    braai: true,
    highProtein: true,
    matches: [/chicken/i, /maize|pap|rice/i, /tomato|onion/i],
    baseTopUps: ['Chicken Portions 1kg', 'Maize Meal 5kg'],
    steps: [
      'Brown seasoned chicken pieces in a wide pot with oil.',
      'Add sliced onions and chopped tomatoes; cover and simmer 20 minutes into rich gravy.',
      'Boil water and whisk maize meal for stiff pap, cooking covered 15 minutes before serving.',
    ],
  },
  {
    id: 'dn-curried-mince-rice',
    slot: 'Dinner',
    title: 'SA Curried Beef & Bean Rice Skillet',
    prepMinutes: 30,
    description:
      'Budget-stretching savoury savoury rice studded with browned meat, onion, and tomato.',
    noOven: true,
    highProtein: true,
    matches: [/chicken|mince|wors|beef/i, /rice/i, /onion|tomato|bean/i],
    baseTopUps: ['Long Grain Rice 2kg', 'Onions 1kg'],
    steps: [
      'Cook rice in salted boiling water until fluffy.',
      'Brown meat with diced onions and spice, then stir in tomatoes or baked beans.',
      'Simmer 10 minutes until thick and serve over rice.',
    ],
  },
  {
    id: 'dn-chakalaka-beans-pap',
    slot: 'Dinner',
    title: 'Hearty Vegetable Chakalaka Beans & Warm Pap',
    prepMinutes: 25,
    description:
      'Filling vegetarian South African supper combining spiced beans, tomato, onion, and pap.',
    vegetarian: true,
    noOven: true,
    braai: true,
    quick: true,
    matches: [/bean/i, /maize|pap|rice/i, /onion|tomato/i],
    baseTopUps: ['Koo Baked Beans 410g', 'Ace Maize Meal 2.5kg'],
    steps: [
      'Saute chopped onions and tomatoes with curry powder or paprika.',
      'Stir in baked beans and simmer 6 minutes into thick chakalaka-style sauce.',
      'Serve alongside freshly cooked warm pap or rice.',
    ],
  },
  {
    id: 'dn-cheese-potato-bake',
    slot: 'Dinner',
    title: 'Skillet Egg, Potato & Cheddar Frittata',
    prepMinutes: 22,
    description:
      'Crispy pan-cooked egg and sliced potato supper topped with bubbling melted cheddar.',
    vegetarian: true,
    noOven: true,
    highProtein: true,
    quick: true,
    matches: [/egg/i, /cheese|potato|onion|tomato/i],
    baseTopUps: ['Potatoes 1kg', 'Cheddar Cheese 400g'],
    steps: [
      'Thinly slice potato and onion and fry covered in a greased skillet until tender.',
      'Pour whisked eggs and milk over the vegetables and cook gently on low heat.',
      'Sprinkle cheddar on top and cover for 2 minutes until melted.',
    ],
  },
  {
    id: 'sn-cheese-crackers-toast',
    slot: 'Snack',
    title: 'Toasted Cheese Fingers & Fruit',
    prepMinutes: 8,
    description: 'Simple afternoon bite pairing toast strips with cheddar.',
    vegetarian: true,
    noOven: true,
    quick: true,
    matches: [/bread|cheese|apple|banana/i],
    baseTopUps: ['Brown Bread 700g'],
    steps: [
      'Slice cheese into fingers and lightly toast bread strips.',
      'Serve alongside fresh fruit if on hand.',
    ],
  },
];

const INGREDIENT_STEM_RULES: Array<[RegExp, RegExp]> = [
  [/\bbread\b|\bloaf\b|\btoast\b|\broll/i, /\bbread\b|\bloaf\b|\btoast\b|\broll/i],
  [/\bmilk\b/i, /\bmilk\b|\bamasi\b/i],
  [/\begg/i, /\begg/i],
  [/\bmaize\b|\bpap\b/i, /\bmaize\b|\bpap\b|\bmielie\b/i],
  [/\brice\b/i, /\brice\b/i],
  [/\bbean/i, /\bbean/i],
  [/\bcheese\b|\bcheddar\b/i, /\bcheese\b|\bcheddar\b|\bgouda\b/i],
  [/\bmayonnaise\b|\bmayo\b/i, /\bmayo/i],
  [/\bpilchard|\btuna\b/i, /\bpilchard|\btuna\b|\bfish\b/i],
  [/\bpasta\b|\bspaghetti\b|\bmacaroni\b/i, /\bpasta\b|\bspaghetti\b|\bmacaroni\b/i],
  [/\bchicken\b/i, /\bchicken\b/i],
  [/\bpotato/i, /\bpotato/i],
  [/\bonion/i, /\bonion/i],
  [/\btomato/i, /\btomato/i],
];

function isTopUpCoveredByPantry(candidate: string, pantry: PantryItem[]): boolean {
  for (const [candRe, pantryRe] of INGREDIENT_STEM_RULES) {
    if (candRe.test(candidate)) {
      return pantry.some((p) => pantryRe.test(p.name));
    }
  }
  const meaningfulWords = candidate
    .toLowerCase()
    .replace(/\b\d+(?:[.,]\d+)?(?:g|kg|ml|l|s)\b/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3);
  return meaningfulWords.some((word) =>
    pantry.some((p) => p.name.toLowerCase().includes(word))
  );
}

function matchTemplateToPantry(
  tpl: RecipeTemplate,
  pantry: PantryItem[]
): {used: string[]; missing: string[]; score: number} {
  const used: string[] = [];
  let matchedGroups = 0;

  for (const re of tpl.matches) {
    const hits = pantry.filter((item) => re.test(item.name));
    if (hits.length > 0) {
      matchedGroups++;
      for (const hit of hits) {
        if (!used.includes(hit.name)) used.push(hit.name);
      }
    }
  }

  const ratio = matchedGroups / Math.max(1, tpl.matches.length);
  const missing: string[] = [];
  if ((matchedGroups === 0 || ratio < 1) && tpl.baseTopUps.length > 0) {
    for (const candidate of tpl.baseTopUps) {
      if (!isTopUpCoveredByPantry(candidate, pantry)) {
        missing.push(candidate);
      }
    }
  }

  return {used, missing: missing.slice(0, 2), score: used.length * 3 - missing.length * 2};
}

export function generateLocalMealPlan(params: {
  pantryItems: PantryItem[];
  days: number;
  servings: number;
  dietaryFocus: string;
  preferences?: string;
  catalogue?: IndexedProduct[];
}): MealPlanResult {
  const {pantryItems, days, servings, dietaryFocus, preferences = ''} = params;
  const safeDays = Math.min(7, Math.max(1, days || 3));
  const focusLower = `${dietaryFocus} ${preferences}`.toLowerCase();
  const wantVeg = /veg|no meat/i.test(focusLower);
  const wantNoOven = /load.?shedding|no oven|1-pot/i.test(focusLower);
  const wantBraai = /braai|weekend/i.test(focusLower);
  const wantQuick = /quick|25 min|fast/i.test(focusLower);

  const slots: Array<'Breakfast' | 'Lunch' | 'Dinner'> = [
    'Breakfast',
    'Lunch',
    'Dinner',
  ];

  const dayNames = [
    'Monday',
    'Tuesday',
    'Wednesday',
    'Thursday',
    'Friday',
    'Saturday',
    'Sunday',
  ];

  const usedTemplateCounts = new Map<string, number>();
  const builtDays: MealPlanDay[] = [];
  const missingMap = new Map<string, Set<string>>();

  for (let d = 0; d < safeDays; d++) {
    const meals: PlannedMeal[] = [];
    for (const slot of slots) {
      const candidates = SA_RECIPES.filter((r) => {
        if (r.slot !== slot) return false;
        if (wantVeg && !r.vegetarian) return false;
        if (wantNoOven && !r.noOven) return false;
        return true;
      })
        .map((r) => {
          const m = matchTemplateToPantry(r, pantryItems);
          const repeatPenalty = (usedTemplateCounts.get(r.id) || 0) * 6;
          const styleBonus =
            (wantBraai && r.braai ? 3 : 0) + (wantQuick && r.quick ? 3 : 0);
          return {r, m, rank: m.score + styleBonus - repeatPenalty};
        })
        .sort((a, b) => b.rank - a.rank);

      const pick = candidates[0] || {
        r: SA_RECIPES.find((r) => r.slot === slot)!,
        m: {used: pantryItems.slice(0, 2).map((i) => i.name), missing: [], score: 1},
      };

      usedTemplateCounts.set(
        pick.r.id,
        (usedTemplateCounts.get(pick.r.id) || 0) + 1
      );

      for (const miss of pick.m.missing) {
        if (!missingMap.has(miss)) missingMap.set(miss, new Set());
        missingMap.get(miss)!.add(pick.r.title);
      }

      meals.push({
        slot: pick.r.slot,
        title: pick.r.title,
        prepMinutes: pick.r.prepMinutes,
        description: pick.r.description,
        pantryIngredientsUsed: pick.m.used,
        missingIngredients: pick.m.missing,
        steps: pick.r.steps,
      });
    }

    builtDays.push({
      dayLabel: `Day ${d + 1} · ${dayNames[d % dayNames.length]}`,
      meals,
    });
  }

  const consolidatedShoppingList: MealPlanShoppingItem[] = Array.from(
    missingMap.entries()
  )
    .slice(0, 10)
    .map(([item, mealTitles]) => ({
      item,
      reason: `For ${Array.from(mealTitles).slice(0, 2).join(', ')}`,
    }));

  const usedCount = new Set(
    builtDays.flatMap((d) => d.meals.flatMap((m) => m.pantryIngredientsUsed))
  ).size;

  return {
    planTitle: `${safeDays}-Day Pantry-First SA Plan (${servings} ${
      servings === 1 ? 'person' : 'people'
    })`,
    summary: `Built offline-ready from ${usedCount} items already in your pantry so you stretch every Rand and keep top-up shopping tiny.`,
    estimatedSavingsNote:
      consolidatedShoppingList.length === 0
        ? '100% covered by your pantry — R0 extra spend needed.'
        : `Only ${consolidatedShoppingList.length} small top-up ${
            consolidatedShoppingList.length === 1 ? 'item' : 'items'
          } needed across ${safeDays} days.`,
    buddyReply: wantNoOven
      ? 'Planned 100% stove/pan-friendly meals for easy cooking even during load-shedding.'
      : wantVeg
        ? 'Focused on hearty vegetarian South African meals using your pantry staples.'
        : 'Prioritized fresh & fridge staples first to cut food waste.',
    days: builtDays,
    consolidatedShoppingList,
    source: 'offline',
    generatedAt: Date.now(),
  };
}

export function refineLocalMealPlan(params: {
  currentPlan: MealPlanResult;
  pantryItems: PantryItem[];
  instruction: string;
  catalogue?: IndexedProduct[];
}): MealPlanResult {
  const {currentPlan, pantryItems, instruction, catalogue} = params;
  const days = currentPlan.days?.length || 3;
  const matchServings = currentPlan.planTitle.match(/(\d+)\s+people/i);
  const servings = matchServings ? Number(matchServings[1]) : 2;
  const lower = instruction.toLowerCase();

  let dietaryFocus = 'Family & Budget-friendly';
  if (/veg|meatless/i.test(lower)) dietaryFocus = 'Vegetarian';
  else if (/load.?shed|no oven|pot/i.test(lower))
    dietaryFocus = 'Load-shedding Friendly (1-pot / no oven)';
  else if (/quick|fast|school|pack/i.test(lower))
    dietaryFocus = 'Quick Weeknight (under 25 min)';
  else if (/braai/i.test(lower)) dietaryFocus = 'Braai & Weekend';

  // Boost pantry items explicitly mentioned in refinement prompt
  const prioritized = [...pantryItems].sort((a, b) => {
    const aHit = lower.includes(a.name.split(' ')[0].toLowerCase()) ? 1 : 0;
    const bHit = lower.includes(b.name.split(' ')[0].toLowerCase()) ? 1 : 0;
    return bHit - aHit;
  });

  const next = generateLocalMealPlan({
    pantryItems: prioritized,
    days,
    servings,
    dietaryFocus,
    preferences: instruction,
    catalogue,
  });

  return {
    ...next,
    buddyReply: `Updated your plan for "${instruction.trim()}" using your pantry first.`,
  };
}

export function filterAndCountPantryItems(
  items: PantryItem[],
  storageFilter: 'all' | PantryStorage,
  query: string
): {
  filtered: PantryItem[];
  counts: Record<'all' | PantryStorage, number>;
} {
  const counts: Record<'all' | PantryStorage, number> = {
    all: items.length,
    pantry: 0,
    fridge: 0,
    freezer: 0,
  };
  const cleanQuery = query.trim().toLowerCase();
  const filtered: PantryItem[] = [];

  for (const item of items) {
    if (
      item.storage === 'pantry' ||
      item.storage === 'fridge' ||
      item.storage === 'freezer'
    ) {
      counts[item.storage] += 1;
    }
    if (storageFilter !== 'all' && item.storage !== storageFilter) continue;
    if (cleanQuery && !item.name.toLowerCase().includes(cleanQuery)) continue;
    filtered.push(item);
  }

  return {filtered, counts};
}
