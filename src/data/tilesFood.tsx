import {TILE_PALETTES, type TileDefinition} from './tileTypes';

export const FOOD_TILES: TileDefinition[] = [
  {
    id: 'bread_loaf',
    label: 'Bread Loaf',
    category: 'bakery',
    palette: TILE_PALETTES.amber,
    keywords: [/\b(bread|loaf|albany|sasko|blue ribbon|sunbake|bb)\b/i],
    examples: ['Albany White Bread 700g', 'Sasko Brown Bread 700g'],
    renderArt: () => (
      <g>
        <rect x="11" y="24" width="42" height="27" rx="7" fill="#D97706" />
        <path d="M10 28c0-10 8-16 22-16s22 6 22 16H10z" fill="#F59E0B" />
        <rect x="16" y="27" width="32" height="19" rx="4" fill="#FEF3C7" />
        <path
          d="M24 17l4 4m6-5l4 4m5-2l3 3"
          stroke="#B45309"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
      </g>
    ),
  },
  {
    id: 'rolls_buns',
    label: 'Bread Rolls & Buns',
    category: 'bakery',
    palette: TILE_PALETTES.orange,
    keywords: [/\b(rolls?|buns?|burger roll|hot dog|vetkoek)\b/i],
    examples: ['6-Pack Burger Buns', 'Hot Dog Rolls 6s'],
    renderArt: () => (
      <g>
        <ellipse cx="23" cy="37" rx="13" ry="10" fill="#F59E0B" />
        <ellipse cx="41" cy="37" rx="13" ry="10" fill="#EA580C" />
        <ellipse cx="32" cy="25" rx="14" ry="10" fill="#FBBF24" />
        <circle cx="28" cy="22" r="1.5" fill="#FEF3C7" />
        <circle cx="34" cy="20" r="1.5" fill="#FEF3C7" />
        <circle cx="37" cy="24" r="1.5" fill="#FEF3C7" />
      </g>
    ),
  },
  {
    id: 'croissant_pastry',
    label: 'Pastry & Croissants',
    category: 'bakery',
    palette: TILE_PALETTES.yellow,
    keywords: [/\b(croissant|muffin|scone|donut|doughnut|pie|danish)\b/i],
    examples: ['Butter Croissants 4s', 'Choc Chip Muffins'],
    renderArt: () => (
      <g>
        <path
          d="M12 40c2-13 13-22 20-22s18 9 20 22c-6 3-13 4-20 4s-14-1-20-4z"
          fill="#F59E0B"
        />
        <path
          d="M22 20l4 22M32 18v26M42 20l-4 22"
          stroke="#B45309"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
      </g>
    ),
  },
  {
    id: 'rusks',
    label: 'Rusks',
    category: 'bakery',
    palette: TILE_PALETTES.amber,
    keywords: [/\b(rusks?|ouma|beskuit)\b/i],
    examples: ['Ouma Buttermilk Rusks 500g'],
    renderArt: () => (
      <g>
        <rect x="13" y="20" width="22" height="32" rx="4" fill="#D97706" />
        <rect x="29" y="16" width="22" height="32" rx="4" fill="#F59E0B" />
        <rect x="33" y="20" width="14" height="24" rx="2" fill="#FDE68A" />
      </g>
    ),
  },
  {
    id: 'wraps_pita',
    label: 'Wraps & Tortillas',
    category: 'bakery',
    palette: TILE_PALETTES.orange,
    keywords: [/\b(wraps?|tortillas?|pita|roti)\b/i],
    examples: ['8-Pack Flour Tortilla Wraps'],
    renderArt: () => (
      <g>
        <circle cx="32" cy="34" r="20" fill="#FDE68A" stroke="#D97706" strokeWidth="2" />
        <path d="M18 30c6-5 20-5 28 0" stroke="#D97706" strokeWidth="2" fill="none" />
        <circle cx="26" cy="38" r="2" fill="#B45309" />
        <circle cx="38" cy="35" r="2" fill="#B45309" />
        <circle cx="32" cy="43" r="1.8" fill="#B45309" />
      </g>
    ),
  },
  {
    id: 'milk_carton',
    label: 'Milk',
    category: 'dairy',
    palette: TILE_PALETTES.sky,
    keywords: [/\b(milk|clover|parmalat|uht|full cream|low fat|skim|amasi|maas)\b/i],
    examples: ['Clover Full Cream Milk 2L', 'Parmalat UHT Milk 6x1L'],
    renderArt: () => (
      <g>
        <path d="M20 20l6-9h12l6 9v31a3 3 0 01-3 3H23a3 3 0 01-3-3V20z" fill="#FFFFFF" stroke="#0284C7" strokeWidth="2.5" />
        <path d="M20 20h24l-4-9H24l-4 9z" fill="#38BDF8" />
        <rect x="20" y="30" width="24" height="14" fill="#0EA5E9" />
        <circle cx="32" cy="37" r="4" fill="#FFFFFF" />
      </g>
    ),
  },
  {
    id: 'cheese_block',
    label: 'Cheese',
    category: 'dairy',
    palette: TILE_PALETTES.yellow,
    keywords: [/\b(cheese|cheddar|gouda|mozzarella|feta|cottage cheese|parmesan)\b/i],
    examples: ['Clover Cheddar Cheese 800g', 'Gouda Block'],
    renderArt: () => (
      <g>
        <path d="M12 46L14 26l36-10 2 30H12z" fill="#FACC15" stroke="#CA8A04" strokeWidth="2" />
        <circle cx="24" cy="36" r="3.5" fill="#EAB308" />
        <circle cx="38" cy="32" r="4.5" fill="#EAB308" />
        <circle cx="42" cy="41" r="2.5" fill="#EAB308" />
      </g>
    ),
  },
  {
    id: 'butter_tub',
    label: 'Butter & Margarine',
    category: 'dairy',
    palette: TILE_PALETTES.amber,
    keywords: [/\b(butter|margarine|rama|stork|lurpak|spread)\b/i],
    examples: ['Rama Original Spread 500g', 'Salted Butter 500g'],
    renderArt: () => (
      <g>
        <rect x="13" y="27" width="38" height="22" rx="4" fill="#F59E0B" />
        <rect x="11" y="21" width="42" height="8" rx="3" fill="#FDE047" stroke="#CA8A04" strokeWidth="1.5" />
        <rect x="21" y="33" width="22" height="10" rx="2" fill="#FEF3C7" />
      </g>
    ),
  },
  {
    id: 'yoghurt_cup',
    label: 'Yoghurt',
    category: 'dairy',
    palette: TILE_PALETTES.pink,
    keywords: [/\b(yoghurt|yogurt|danone|nutriday|double cream|tzatziki)\b/i],
    examples: ['Nutriday Strawberry Yoghurt 6x100g'],
    renderArt: () => (
      <g>
        <path d="M17 23h30l-4 27a3 3 0 01-3 3H24a3 3 0 01-3-3l-4-27z" fill="#FFFFFF" stroke="#DB2777" strokeWidth="2" />
        <rect x="15" y="17" width="34" height="7" rx="3" fill="#EC4899" />
        <circle cx="32" cy="38" r="7" fill="#F472B6" />
      </g>
    ),
  },
  {
    id: 'eggs_tray',
    label: 'Eggs',
    category: 'dairy',
    palette: TILE_PALETTES.orange,
    keywords: [/\b(eggs?|egg tray|18 eggs|30 eggs)\b/i],
    examples: ['Nulaid Large Eggs 18-Pack'],
    renderArt: () => (
      <g>
        <rect x="10" y="32" width="44" height="17" rx="4" fill="#D97706" />
        <ellipse cx="21" cy="27" rx="6.5" ry="9" fill="#FEF3C7" stroke="#B45309" strokeWidth="1.5" />
        <ellipse cx="32" cy="25" rx="6.5" ry="9" fill="#FFFBEB" stroke="#B45309" strokeWidth="1.5" />
        <ellipse cx="43" cy="27" rx="6.5" ry="9" fill="#FEF3C7" stroke="#B45309" strokeWidth="1.5" />
      </g>
    ),
  },
  {
    id: 'cream_custard',
    label: 'Cream & Custard',
    category: 'dairy',
    palette: TILE_PALETTES.yellow,
    keywords: [/\b(custard|ultramel|fresh cream|pouring cream)\b/i],
    examples: ['Ultramel Vanilla Custard 1L'],
    renderArt: () => (
      <g>
        <rect x="20" y="17" width="24" height="35" rx="3" fill="#FEF08A" stroke="#CA8A04" strokeWidth="2" />
        <path d="M20 26h24v12H20z" fill="#F59E0B" />
        <rect x="27" y="12" width="10" height="5" rx="1" fill="#CA8A04" />
      </g>
    ),
  },
  {
    id: 'ice_cream',
    label: 'Ice Cream',
    category: 'frozen',
    palette: TILE_PALETTES.pink,
    keywords: [/\b(ice cream|ola|magnum|gino|gelato|sorbet)\b/i],
    examples: ['Ola Rich n Creamy Vanilla 2L'],
    renderArt: () => (
      <g>
        <path d="M21 31h22l-11 23-11-23z" fill="#F59E0B" />
        <circle cx="26" cy="26" r="8" fill="#F472B6" />
        <circle cx="38" cy="26" r="8" fill="#FDE68A" />
        <circle cx="32" cy="19" r="8" fill="#FFFFFF" />
      </g>
    ),
  },
  {
    id: 'chicken_poultry',
    label: 'Chicken & Poultry',
    category: 'meat',
    palette: TILE_PALETTES.orange,
    keywords: [/\b(chicken|breast|thigh|wing|drumstick|iqf|poultry|turkey)\b/i],
    examples: ['Country Range IQF Chicken 2kg', 'Chicken Breasts'],
    renderArt: () => (
      <g>
        <path
          d="M17 37c-5-7-3-18 6-22 9-4 20 1 22 10 1 6-3 11-7 14l9 9-5 5-9-9c-5 2-12-1-16-7z"
          fill="#EA580C"
        />
        <circle cx="48" cy="49" r="4" fill="#FEF3C7" />
        <circle cx="44" cy="52" r="3" fill="#FEF3C7" />
      </g>
    ),
  },
  {
    id: 'beef_steak',
    label: 'Steak & Chops',
    category: 'meat',
    palette: TILE_PALETTES.rose,
    keywords: [/\b(beef|steak|rump|sirloin|pork|chop|rib|lamb|mutton|brisket)\b/i],
    examples: ['Beef Rump Steak per kg', 'Pork Loin Chops'],
    renderArt: () => (
      <g>
        <path
          d="M14 34c0-11 10-19 23-19 10 0 16 6 16 14 0 9-7 19-19 19-12 0-20-6-20-14z"
          fill="#E11D48"
          stroke="#9F1239"
          strokeWidth="2"
        />
        <ellipse cx="29" cy="30" rx="7" ry="4" fill="#FECDD3" />
        <circle cx="41" cy="27" r="3" fill="#FFFFFF" />
      </g>
    ),
  },
  {
    id: 'boerewors_sausage',
    label: 'Boerewors & Sausages',
    category: 'meat',
    palette: TILE_PALETTES.rose,
    keywords: [/\b(boerewors|wors|sausage|russian|vienna|frankfurter)\b/i],
    examples: ['Championship Boerewors 1kg', 'Pork Viennas'],
    renderArt: () => (
      <g>
        <circle cx="32" cy="32" r="18" fill="none" stroke="#9F1239" strokeWidth="7" />
        <circle cx="32" cy="32" r="10" fill="none" stroke="#E11D48" strokeWidth="6" />
        <circle cx="32" cy="32" r="4" fill="#FB7185" />
      </g>
    ),
  },
  {
    id: 'mince_pack',
    label: 'Mince & Patties',
    category: 'meat',
    palette: TILE_PALETTES.rose,
    keywords: [/\b(mince|burger|patty|patties|meatball)\b/i],
    examples: ['Lean Beef Mince 500g', 'Beef Burger Patties 4s'],
    renderArt: () => (
      <g>
        <rect x="11" y="21" width="42" height="25" rx="6" fill="#FFFFFF" stroke="#E11D48" strokeWidth="2" />
        <rect x="15" y="25" width="34" height="17" rx="4" fill="#E11D48" />
        <circle cx="24" cy="32" r="2" fill="#FDA4AF" />
        <circle cx="32" cy="35" r="2" fill="#FDA4AF" />
        <circle cx="40" cy="31" r="2" fill="#FDA4AF" />
      </g>
    ),
  },
  {
    id: 'bacon_rashers',
    label: 'Bacon & Ham',
    category: 'deli',
    palette: TILE_PALETTES.pink,
    keywords: [/\b(bacon|rasher|ham|gammon|polony)\b/i],
    examples: ['Eskort Streaky Bacon 200g', 'French Polony 750g'],
    renderArt: () => (
      <g>
        <path d="M14 22c10-4 24 6 36 0v8c-12 6-26-4-36 0v-8z" fill="#E11D48" />
        <path d="M14 25c10-4 24 6 36 0" stroke="#FECDD3" strokeWidth="3" fill="none" />
        <path d="M14 36c10-4 24 6 36 0v8c-12 6-26-4-36 0v-8z" fill="#BE123C" />
        <path d="M14 39c10-4 24 6 36 0" stroke="#FECDD3" strokeWidth="3" fill="none" />
      </g>
    ),
  },
  {
    id: 'fish_seafood',
    label: 'Fish & Seafood',
    category: 'meat',
    palette: TILE_PALETTES.sky,
    keywords: [/\b(fish|hake|haddock|salmon|prawns|calamari|seafood|snoek)\b/i],
    examples: ['I&J Frozen Hake Fillets 600g'],
    renderArt: () => (
      <g>
        <path d="M13 32c8-11 22-14 33-6l7-6v24l-7-6c-11 8-25 5-33-6z" fill="#0284C7" />
        <circle cx="22" cy="30" r="2.5" fill="#FFFFFF" />
        <path d="M32 24c-2 5-2 11 0 16" stroke="#BAE6FD" strokeWidth="2" fill="none" />
      </g>
    ),
  },
  {
    id: 'tinned_fish',
    label: 'Tinned Pilchards & Tuna',
    category: 'pantry',
    palette: TILE_PALETTES.rose,
    keywords: [/\b(pilchard|lucky star|sardine|tuna|tinned fish)\b/i],
    examples: ['Lucky Star Pilchards in Tomato 400g'],
    renderArt: () => (
      <g>
        <rect x="17" y="16" width="30" height="34" rx="4" fill="#DC2626" />
        <ellipse cx="32" cy="16" rx="15" ry="4" fill="#E4E4E7" />
        <path d="M22 33c5-5 12-5 17 0l3-3v6l-3-3c-5 5-12 5-17 0z" fill="#FEF08A" />
      </g>
    ),
  },
  {
    id: 'biltong_nuts',
    label: 'Biltong & Dry Meat',
    category: 'deli',
    palette: TILE_PALETTES.amber,
    keywords: [/\b(biltong|droewors|beef jerky|cabana|stokkies)\b/i],
    examples: ['Sliced Beef Biltong 100g'],
    renderArt: () => (
      <g>
        <rect x="16" y="16" width="14" height="34" rx="5" transform="rotate(-10 16 16)" fill="#92400E" />
        <rect x="33" y="18" width="14" height="34" rx="5" transform="rotate(8 33 18)" fill="#B45309" />
      </g>
    ),
  },
  {
    id: 'maize_pap',
    label: 'Maize Meal & Samp',
    category: 'pantry',
    palette: TILE_PALETTES.yellow,
    keywords: [/\b(maize|ace|iwisa|white star|nyala|pap|samp|mielie)\b/i],
    examples: ['Ace Super Maize Meal 5kg', 'White Star 10kg'],
    renderArt: () => (
      <g>
        <rect x="16" y="15" width="32" height="36" rx="5" fill="#FACC15" stroke="#B45309" strokeWidth="2" />
        <rect x="20" y="23" width="24" height="18" rx="3" fill="#FFFFFF" />
        <circle cx="32" cy="32" r="5" fill="#EA580C" />
      </g>
    ),
  },
  {
    id: 'rice_grain',
    label: 'Rice & Grains',
    category: 'pantry',
    palette: TILE_PALETTES.sky,
    keywords: [/\b(rice|tastic|spekko|basmati|parboiled|couscous|quinoa)\b/i],
    examples: ['Tastic Parboiled Rice 2kg', 'Spekko Rice'],
    renderArt: () => (
      <g>
        <rect x="17" y="14" width="30" height="38" rx="5" fill="#0284C7" />
        <rect x="21" y="22" width="22" height="20" rx="3" fill="#FFFFFF" />
        <ellipse cx="28" cy="30" rx="2" ry="3.5" fill="#F59E0B" />
        <ellipse cx="34" cy="34" rx="2" ry="3.5" fill="#F59E0B" />
        <ellipse cx="36" cy="28" rx="2" ry="3.5" fill="#F59E0B" />
      </g>
    ),
  },
  {
    id: 'pasta_noodles',
    label: 'Pasta & Noodles',
    category: 'pantry',
    palette: TILE_PALETTES.amber,
    keywords: [/\b(pasta|spaghetti|macaroni|penne|fatti|noodle|2 min|indomie|maggi)\b/i],
    examples: ['Fatti’s & Moni’s Spaghetti 500g', '2-Minute Noodles 5s'],
    renderArt: () => (
      <g>
        <path d="M14 35h36c0 10-8 16-18 16s-18-6-18-16z" fill="#EA580C" />
        <path d="M22 17l-2 18m8-19v19m8-19l2 19m6-17l-3 17" stroke="#F59E0B" strokeWidth="3.5" strokeLinecap="round" />
      </g>
    ),
  },
  {
    id: 'oats_cereal',
    label: 'Cereal & Oats',
    category: 'pantry',
    palette: TILE_PALETTES.orange,
    keywords: [/\b(oats|jungle|weet-?bix|corn flakes|kellogg|bokomo|muesli|granola|bran)\b/i],
    examples: ['Jungle Oats 1kg', 'Weet-Bix 900g'],
    renderArt: () => (
      <g>
        <rect x="16" y="13" width="32" height="39" rx="3" fill="#EA580C" />
        <circle cx="32" cy="33" r="9" fill="#FFFFFF" />
        <circle cx="32" cy="33" r="5" fill="#F59E0B" />
      </g>
    ),
  },
  {
    id: 'flour_baking',
    label: 'Flour & Baking',
    category: 'pantry',
    palette: TILE_PALETTES.stone,
    keywords: [/\b(flour|snowflake|sasko flour|cake flour|self raising|yeast|baking powder|maizena)\b/i],
    examples: ['Snowflake Cake Wheat Flour 2.5kg'],
    renderArt: () => (
      <g>
        <path d="M18 16h28l3 35H15l3-35z" fill="#FFFFFF" stroke="#71717A" strokeWidth="2" />
        <path d="M18 16h28l-2 7H20l-2-7z" fill="#0284C7" />
        <circle cx="32" cy="35" r="6" fill="#BAE6FD" />
      </g>
    ),
  },
  {
    id: 'sugar_bag',
    label: 'Sugar & Sweeteners',
    category: 'pantry',
    palette: TILE_PALETTES.sky,
    keywords: [/\b(sugar|huletts|selati|brown sugar|icing sugar|candarel)\b/i],
    examples: ['Huletts White Sugar 2.5kg'],
    renderArt: () => (
      <g>
        <rect x="16" y="15" width="32" height="36" rx="4" fill="#38BDF8" />
        <rect x="20" y="23" width="24" height="18" rx="3" fill="#FFFFFF" />
        <path d="M27 32h10M32 27v10" stroke="#0284C7" strokeWidth="2.5" strokeLinecap="round" />
      </g>
    ),
  },
  {
    id: 'cooking_oil',
    label: 'Cooking Oil',
    category: 'pantry',
    palette: TILE_PALETTES.yellow,
    keywords: [/\b(oil|sunfoil|excella|b-?well|cooking oil|canola|sunflower|olive oil)\b/i],
    examples: ['Sunfoil Sunflower Oil 2L'],
    renderArt: () => (
      <g>
        <rect x="22" y="20" width="20" height="32" rx="4" fill="#FACC15" stroke="#CA8A04" strokeWidth="2" />
        <rect x="27" y="12" width="10" height="8" rx="2" fill="#EA580C" />
        <circle cx="32" cy="36" r="5" fill="#FEF9C3" />
      </g>
    ),
  },
  {
    id: 'tinned_beans',
    label: 'Canned Goods & Beans',
    category: 'pantry',
    palette: TILE_PALETTES.emerald,
    keywords: [/\b(beans|koo|rhodes|all gold|sweetcorn|peas|chakalaka|chickpea|lentil|canned)\b/i],
    examples: ['Koo Baked Beans 410g', 'Koo Chakalaka'],
    renderArt: () => (
      <g>
        <rect x="18" y="16" width="28" height="35" rx="3" fill="#059669" />
        <ellipse cx="32" cy="16" rx="14" ry="3.5" fill="#D4D4D8" />
        <rect x="18" y="25" width="28" height="16" fill="#FFFFFF" />
        <ellipse cx="32" cy="33" rx="6" ry="4" fill="#EA580C" />
      </g>
    ),
  },
  {
    id: 'tomato_sauce',
    label: 'Sauces, Mayo & Chutney',
    category: 'pantry',
    palette: TILE_PALETTES.rose,
    keywords: [/\b(sauce|mayo|nola|crosse|chutney|mrs balls|ketchup|all gold tomato|mustard|tabasco|perinaise|nando)\b/i],
    examples: ['All Gold Tomato Sauce 700ml', 'Mrs Balls Chutney'],
    renderArt: () => (
      <g>
        <path d="M26 20h12l4 10v20a3 3 0 01-3 3H25a3 3 0 01-3-3V30l4-10z" fill="#DC2626" />
        <rect x="27" y="12" width="10" height="8" rx="2" fill="#FFFFFF" stroke="#DC2626" strokeWidth="1.5" />
        <rect x="25" y="33" width="14" height="11" rx="2" fill="#FEF08A" />
      </g>
    ),
  },
  {
    id: 'jam_peanut',
    label: 'Jam & Peanut Butter',
    category: 'pantry',
    palette: TILE_PALETTES.amber,
    keywords: [/\b(peanut butter|black cat|yum yum|jam|apricot|marmalade|nutella|marmite|bovril|honey)\b/i],
    examples: ['Black Cat Peanut Butter 400g', 'Apricot Jam'],
    renderArt: () => (
      <g>
        <rect x="18" y="21" width="28" height="30" rx="5" fill="#B45309" />
        <rect x="20" y="14" width="24" height="7" rx="2" fill="#18181B" />
        <rect x="21" y="28" width="22" height="15" rx="2" fill="#FEF3C7" />
      </g>
    ),
  },
  {
    id: 'spices_soup',
    label: 'Spices, Soup & Stock',
    category: 'pantry',
    palette: TILE_PALETTES.orange,
    keywords: [/\b(spice|robertson|raja|curry|aromat|knorr|royco|stock|soup|vinegar|salt|cerebos|pepper|braai spice)\b/i],
    examples: ['Robertsons Chicken Spice', 'Knorr Soup Packet'],
    renderArt: () => (
      <g>
        <rect x="21" y="22" width="22" height="29" rx="4" fill="#EA580C" />
        <rect x="24" y="14" width="16" height="8" rx="2" fill="#FACC15" />
        <rect x="25" y="30" width="14" height="13" rx="2" fill="#FFFFFF" />
      </g>
    ),
  },
  {
    id: 'apple_fruit',
    label: 'Fresh Fruit',
    category: 'produce',
    palette: TILE_PALETTES.rose,
    keywords: [/\b(apples?|pears?|grapes?|berries|strawberries|peach|plum)\b/i],
    examples: ['Top Red Apples 1.5kg'],
    renderArt: () => (
      <g>
        <path d="M32 22c-8-4-17 2-17 13 0 10 7 18 14 18 2 0 3-1 3-1s1 1 3 1c7 0 14-8 14-18 0-11-9-17-17-13z" fill="#E11D48" />
        <path d="M32 21c0-5 2-8 5-10" stroke="#78350F" strokeWidth="2.5" strokeLinecap="round" />
        <ellipse cx="38" cy="16" rx="5" ry="2.5" fill="#16A34A" />
      </g>
    ),
  },
  {
    id: 'banana_fruit',
    label: 'Bananas',
    category: 'produce',
    palette: TILE_PALETTES.yellow,
    keywords: [/\b(bananas?|pineapple|mango)\b/i],
    examples: ['Ripe Bananas per kg'],
    renderArt: () => (
      <g>
        <path d="M16 42c11 4 27-4 32-24 2 14-6 31-23 32-6 0-9-4-9-8z" fill="#FACC15" stroke="#CA8A04" strokeWidth="2" />
        <rect x="46" y="14" width="4" height="5" rx="1" fill="#78350F" />
      </g>
    ),
  },
  {
    id: 'citrus_fruit',
    label: 'Oranges & Citrus',
    category: 'produce',
    palette: TILE_PALETTES.orange,
    keywords: [/\b(oranges?|naartjies?|lemons?|limes?|grapefruit|citrus)\b/i],
    examples: ['Pocket Oranges 7kg', 'Soft Citrus'],
    renderArt: () => (
      <g>
        <circle cx="32" cy="35" r="16" fill="#F97316" />
        <ellipse cx="37" cy="17" rx="6" ry="3" fill="#16A34A" />
        <circle cx="26" cy="30" r="2" fill="#FED7AA" />
      </g>
    ),
  },
  {
    id: 'tomato_veg',
    label: 'Tomatoes',
    category: 'produce',
    palette: TILE_PALETTES.rose,
    keywords: [/\b(tomatoes?|tomato\b|cherry tomato)\b/i],
    examples: ['Fresh Tomatoes 1kg'],
    renderArt: () => (
      <g>
        <circle cx="32" cy="35" r="16" fill="#EF4444" />
        <path d="M24 21l8 4 8-4-6-4-2-4-2 4-6 4z" fill="#16A34A" />
      </g>
    ),
  },
  {
    id: 'potato_onion',
    label: 'Potatoes & Onions',
    category: 'produce',
    palette: TILE_PALETTES.amber,
    keywords: [/\b(potatoes?|potato|onions?|onion|garlic|fresh ginger|butternut|sweet potato)\b/i],
    examples: ['Potatoes Pocket 7kg', 'Brown Onions 2kg'],
    renderArt: () => (
      <g>
        <ellipse cx="26" cy="37" rx="13" ry="11" fill="#D97706" />
        <ellipse cx="40" cy="33" rx="12" ry="12" fill="#B45309" />
        <path d="M40 21l-2-6m2 6l3-5" stroke="#65A30D" strokeWidth="2.5" strokeLinecap="round" />
      </g>
    ),
  },
  {
    id: 'fresh_greens',
    label: 'Carrots & Greens',
    category: 'produce',
    palette: TILE_PALETTES.emerald,
    keywords: [/\b(carrots?|cabbage|spinach|lettuce|broccoli|avocado|avo|cucumber|pepper|veg)\b/i],
    examples: ['Baby Spinach 200g', 'Carrots 1kg'],
    renderArt: () => (
      <g>
        <circle cx="29" cy="35" r="14" fill="#16A34A" />
        <circle cx="38" cy="32" r="11" fill="#22C55E" />
        <path d="M22 36c6-4 14-4 20 0" stroke="#DCFCE7" strokeWidth="2" fill="none" />
      </g>
    ),
  },
  {
    id: 'coffee_jar',
    label: 'Coffee',
    category: 'hot',
    palette: TILE_PALETTES.amber,
    keywords: [/\b(coffee|nescafe|rico?ffy|jacobs|frisco|douwe|espresso|cappuccino|koffie)\b/i],
    examples: ['Nescafé Ricoffy 750g', 'Jacobs Kronung'],
    renderArt: () => (
      <g>
        <rect x="18" y="21" width="28" height="30" rx="5" fill="#78350F" />
        <rect x="21" y="13" width="22" height="8" rx="2" fill="#EF4444" />
        <rect x="21" y="29" width="22" height="14" rx="2" fill="#FEF3C7" />
        <ellipse cx="32" cy="36" rx="4" ry="5" fill="#78350F" />
      </g>
    ),
  },
  {
    id: 'tea_box',
    label: 'Tea & Rooibos',
    category: 'hot',
    palette: TILE_PALETTES.emerald,
    keywords: [/\b(tea|five roses|joko|rooibos|freshpak|laager|glen|lipton)\b/i],
    examples: ['Five Roses Tagless 100s', 'Freshpak Rooibos 80s'],
    renderArt: () => (
      <g>
        <rect x="14" y="24" width="36" height="24" rx="3" fill="#059669" />
        <path d="M32 24v-8h7" stroke="#F59E0B" strokeWidth="2.5" fill="none" />
        <ellipse cx="32" cy="36" rx="8" ry="6" fill="#FFFFFF" />
      </g>
    ),
  },
  {
    id: 'creamer_hotchoc',
    label: 'Creamer & Milo',
    category: 'hot',
    palette: TILE_PALETTES.sky,
    keywords: [/\b(creamer|cremora|ellis brown|milo|hot chocolate|cocoa|horlicks|ovaltine)\b/i],
    examples: ['Nestlé Cremora 750g', 'Milo Tin 500g'],
    renderArt: () => (
      <g>
        <rect x="19" y="17" width="26" height="34" rx="4" fill="#0284C7" />
        <rect x="21" y="12" width="22" height="5" rx="2" fill="#FACC15" />
        <circle cx="32" cy="34" r="7" fill="#FFFFFF" />
      </g>
    ),
  },
  {
    id: 'cola_soda',
    label: 'Cooldrinks & Soda',
    category: 'drinks',
    palette: TILE_PALETTES.rose,
    keywords: [/\b(coca[- ]?cola|coke|fanta|sprite|stoney|ginger\s*beer|ginger-?beer|ginger\s*ale|sparletta|creme soda|iron brew|pepsi|7up|twist|cooldrink)\b/i],
    examples: ['Coca-Cola Original 2L', 'Fanta Orange 2L'],
    renderArt: () => (
      <g>
        <path d="M25 22h14l3 10v18a3 3 0 01-3 3H25a3 3 0 01-3-3V32l3-10z" fill="#DC2626" />
        <rect x="28" y="13" width="8" height="9" rx="2" fill="#18181B" />
        <rect x="22" y="33" width="20" height="9" fill="#FFFFFF" />
      </g>
    ),
  },
  {
    id: 'juice_carton',
    label: 'Fruit Juice & Oros',
    category: 'drinks',
    palette: TILE_PALETTES.orange,
    keywords: [/\b(juice|ceres|liquifruit|rhodes|tropika|oros|squash|concentrate|appletiser|grapetiser|ice tea)\b/i],
    examples: ['Ceres Fruit Juice 1L', 'Oros Orange Squash 2L'],
    renderArt: () => (
      <g>
        <rect x="19" y="19" width="26" height="33" rx="3" fill="#F97316" />
        <path d="M19 19l13-7 13 7H19z" fill="#EA580C" />
        <circle cx="32" cy="36" r="7" fill="#FEF08A" />
      </g>
    ),
  },
  {
    id: 'bottled_water',
    label: 'Water & Sparkling',
    category: 'drinks',
    palette: TILE_PALETTES.sky,
    keywords: [/\b(water|valpre|bonaqua|aquelle|sparkling|still water|tonic|schweppes)\b/i],
    examples: ['aQuellé Still Water 6x1.5L'],
    renderArt: () => (
      <g>
        <rect x="23" y="21" width="18" height="31" rx="5" fill="#38BDF8" />
        <rect x="27" y="13" width="10" height="8" rx="2" fill="#0284C7" />
        <rect x="23" y="31" width="18" height="9" fill="#FFFFFF" />
      </g>
    ),
  },
  {
    id: 'energy_drink',
    label: 'Energy & Sports Drinks',
    category: 'drinks',
    palette: TILE_PALETTES.lime,
    keywords: [/\b(energy|red bull|monster|switch|score|dragon|powerade|energade|mageu)\b/i],
    examples: ['Monster Energy 500ml', 'Powerade 500ml'],
    renderArt: () => (
      <g>
        <rect x="22" y="15" width="20" height="37" rx="4" fill="#18181B" />
        <path d="M35 23l-7 10h6l-3 9 7-10h-6l3-9z" fill="#84CC16" />
      </g>
    ),
  },
  {
    id: 'beer_cider',
    label: 'Beer & Cider',
    category: 'liquor',
    palette: TILE_PALETTES.amber,
    keywords: [/\b((?<!ginger\s)(?<!ginger-)(?<!root\s)beer|lager|castle|black label|heineken|stella|amstel|windhoek|flying fish|cider|savanna|hunters|brutal fruit|bernini)\b/i],
    examples: ['Savanna Dry 6x330ml', 'Castle Lite 6-Pack'],
    renderArt: () => (
      <g>
        <rect x="21" y="22" width="22" height="29" rx="3" fill="#D97706" />
        <rect x="27" y="12" width="10" height="10" rx="2" fill="#92400E" />
        <rect x="24" y="30" width="16" height="12" rx="2" fill="#FEF3C7" />
      </g>
    ),
  },
  {
    id: 'wine_spirits',
    label: 'Wine & Spirits',
    category: 'liquor',
    palette: TILE_PALETTES.violet,
    keywords: [/\b(wine|sauvignon|merlot|cabernet|shiraz|chardonnay|rosé|champagne|prosecco|mcc|vodka|gin|brandy|whisky|whiskey|rum|tequila|amarula)\b/i],
    examples: ['Klipdrift Export 750ml', 'Sauvignon Blanc 750ml'],
    renderArt: () => (
      <g>
        <path d="M27 12h10v10l5 8v21a2 2 0 01-2 2H24a2 2 0 01-2-2V30l5-8V12z" fill="#5B21B6" />
        <rect x="26" y="33" width="12" height="12" rx="1.5" fill="#FDE68A" />
      </g>
    ),
  },
  {
    id: 'crisps_chips',
    label: 'Chips & Crisps',
    category: 'snacks',
    palette: TILE_PALETTES.rose,
    keywords: [/\b(chips?|crisps|simba|lays|doritos|niknaks|fritos|pringles|popcorn|pretzel)\b/i],
    examples: ['Simba Smoked Beef Chips 120g'],
    renderArt: () => (
      <g>
        <rect x="17" y="15" width="30" height="36" rx="4" fill="#E11D48" />
        <circle cx="32" cy="33" r="9" fill="#FACC15" />
        <ellipse cx="32" cy="33" rx="5" ry="3.5" fill="#FEF08A" />
      </g>
    ),
  },
  {
    id: 'chocolate_sweets',
    label: 'Chocolate & Sweets',
    category: 'snacks',
    palette: TILE_PALETTES.violet,
    keywords: [/\b(choc|chocolate|cadbury|dairy milk|lunch bar|tex|kitkat|lindt|ferrero|bar[- ]?one|smarties|sweet|candy|gummy|beacon|maynards|gum|mint)\b/i],
    examples: ['Cadbury Dairy Milk 150g', 'Beacon Jelly Tots'],
    renderArt: () => (
      <g>
        <rect x="17" y="15" width="30" height="36" rx="4" fill="#6D28D9" />
        <rect x="21" y="19" width="22" height="16" rx="2" fill="#78350F" />
        <path d="M21 27h22M32 19v16" stroke="#92400E" strokeWidth="2" />
      </g>
    ),
  },
  {
    id: 'biscuits_nuts',
    label: 'Biscuits & Nuts',
    category: 'snacks',
    palette: TILE_PALETTES.amber,
    keywords: [/\b(biscuit|bakers|tenn[ai]s|marie|oreo|romany|provita|cracker|nut|peanut|cashew|almond|raisin)\b/i],
    examples: ['Bakers Tennis Biscuits 200g', 'Roasted Peanuts'],
    renderArt: () => (
      <g>
        <circle cx="27" cy="34" r="13" fill="#D97706" />
        <circle cx="38" cy="30" r="12" fill="#F59E0B" />
        <circle cx="35" cy="27" r="1.5" fill="#78350F" />
        <circle cx="41" cy="30" r="1.5" fill="#78350F" />
        <circle cx="36" cy="34" r="1.5" fill="#78350F" />
      </g>
    ),
  },
];
