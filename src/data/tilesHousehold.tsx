import {TILE_PALETTES, type TileDefinition} from './tileTypes';

export const HOUSEHOLD_AND_TECH_TILES: TileDefinition[] = [
  {
    id: 'dishwash_liquid',
    label: 'Dishwashing Liquid',
    category: 'household',
    palette: TILE_PALETTES.lime,
    keywords: [/\b(dishwash|dish liquid|sunlight liquid|hand wash liquid)\b/i],
    examples: ['Sunlight Dishwashing Liquid 750ml'],
    renderArt: () => (
      <g>
        <rect x="22" y="21" width="20" height="31" rx="6" fill="#16A34A" />
        <rect x="27" y="13" width="10" height="8" rx="2" fill="#FACC15" />
        <circle cx="32" cy="36" r="6" fill="#FEF08A" />
      </g>
    ),
  },
  {
    id: 'laundry_powder',
    label: 'Washing Powder & Gel',
    category: 'household',
    palette: TILE_PALETTES.sky,
    keywords: [/\b(omo|skip|surf|ariel|washing powder|laundry|detergent|sta-?soft|comfort|softener)\b/i],
    examples: ['Omo Auto Washing Powder 2kg', 'Sta-Soft 2L'],
    renderArt: () => (
      <g>
        <rect x="16" y="16" width="32" height="35" rx="4" fill="#0284C7" />
        <circle cx="32" cy="34" r="10" fill="#FFFFFF" />
        <circle cx="32" cy="34" r="5" fill="#F97316" />
      </g>
    ),
  },
  {
    id: 'bleach_cleaner',
    label: 'Bleach & Surface Cleaner',
    category: 'household',
    palette: TILE_PALETTES.teal,
    keywords: [/\b(jik|bleach|domestos|handy andy|harpic|mr muscle|pine gel|dettol|savlon|doom|raid|insect)\b/i],
    examples: ['Jik Bleach 750ml', 'Handy Andy Cream 750ml'],
    renderArt: () => (
      <g>
        <path d="M24 21h16l4 9v20a3 3 0 01-3 3H23a3 3 0 01-3-3V30l4-9z" fill="#0D9488" />
        <rect x="27" y="12" width="10" height="9" rx="2" fill="#EF4444" />
        <rect x="25" y="32" width="14" height="12" rx="2" fill="#FFFFFF" />
      </g>
    ),
  },
  {
    id: 'toilet_paper',
    label: 'Toilet Paper & Tissues',
    category: 'household',
    palette: TILE_PALETTES.stone,
    keywords: [/\b(toilet|twinsaver|baby soft|tissue|paper towel|serviette|2-?ply)\b/i],
    examples: ['Twinsaver 2-Ply Toilet Rolls 18s'],
    renderArt: () => (
      <g>
        <rect x="16" y="21" width="32" height="29" rx="4" fill="#FFFFFF" stroke="#A1A1AA" strokeWidth="2" />
        <ellipse cx="32" cy="21" rx="16" ry="5" fill="#F4F4F5" stroke="#A1A1AA" strokeWidth="2" />
        <ellipse cx="32" cy="21" rx="5" ry="2" fill="#71717A" />
      </g>
    ),
  },
  {
    id: 'foil_bags',
    label: 'Refuse Bags & Foil',
    category: 'household',
    palette: TILE_PALETTES.indigo,
    keywords: [/\b(bin bag|refuse|foil|cling wrap|glad|wax paper|sponge|scourer)\b/i],
    examples: ['Heavy Duty Refuse Bags 20s'],
    renderArt: () => (
      <g>
        <rect x="16" y="24" width="32" height="26" rx="4" fill="#3730A3" />
        <path d="M23 24l9-9 9 9" fill="#4F46E5" />
      </g>
    ),
  },
  {
    id: 'soap_wash',
    label: 'Soap & Body Wash',
    category: 'household',
    palette: TILE_PALETTES.teal,
    keywords: [/\b(soap|protex|lifebuoy|lux|dove|body wash|shower gel|vaseline|nivea|lotion)\b/i],
    examples: ['Protex Bath Soap 4x150g', 'Vaseline Lotion 400ml'],
    renderArt: () => (
      <g>
        <rect x="14" y="24" width="36" height="22" rx="10" fill="#14B8A6" />
        <rect x="20" y="29" width="24" height="12" rx="6" fill="#CCFBF1" />
      </g>
    ),
  },
  {
    id: 'oral_care',
    label: 'Toothpaste & Oral Care',
    category: 'household',
    palette: TILE_PALETTES.rose,
    keywords: [/\b(toothpaste|colgate|aquafresh|sensodyne|toothbrush|mouthwash)\b/i],
    examples: ['Colgate Herbal Toothpaste 100ml'],
    renderArt: () => (
      <g>
        <path d="M16 26l30 5v10l-30 5V26z" fill="#E11D48" />
        <rect x="46" y="31" width="6" height="10" rx="1" fill="#FFFFFF" stroke="#E11D48" strokeWidth="1.5" />
      </g>
    ),
  },
  {
    id: 'hair_deodorant',
    label: 'Shampoo & Deodorant',
    category: 'household',
    palette: TILE_PALETTES.violet,
    keywords: [/\b(shampoo|conditioner|deodorant|roll[- ]?on|shield|rexona|axe|sure|razor|gillette|sanitary|always|kotex)\b/i],
    examples: ['Shield Roll-On 50ml', 'Head & Shoulders Shampoo'],
    renderArt: () => (
      <g>
        <rect x="23" y="21" width="18" height="31" rx="5" fill="#7C3AED" />
        <rect x="26" y="13" width="12" height="8" rx="3" fill="#DDD6FE" />
      </g>
    ),
  },
  {
    id: 'baby_nappies',
    label: 'Baby Care & Nappies',
    category: 'household',
    palette: TILE_PALETTES.sky,
    keywords: [/\b(pampers|huggies|nappy|nappies|baby wipe|purity|baby food)\b/i],
    examples: ['Pampers Active Baby Jumbo Pack'],
    renderArt: () => (
      <g>
        <rect x="16" y="19" width="32" height="31" rx="6" fill="#0EA5E9" />
        <circle cx="32" cy="34" r="8" fill="#FFFFFF" />
        <circle cx="32" cy="34" r="4" fill="#F472B6" />
      </g>
    ),
  },
  {
    id: 'pet_food',
    label: 'Pet Food',
    category: 'household',
    palette: TILE_PALETTES.orange,
    keywords: [/\b(pet food|dog|cat|whiskas|pedigree|husky|pamper|bobtail|montego)\b/i],
    examples: ['Husky Dog Food 6x775g', 'Whiskas Cat Pouches'],
    renderArt: () => (
      <g>
        <path d="M16 47l4-14h24l4 14H16z" fill="#EA580C" />
        <circle cx="25" cy="24" r="3" fill="#EA580C" />
        <circle cx="32" cy="20" r="3" fill="#EA580C" />
        <circle cx="39" cy="24" r="3" fill="#EA580C" />
        <ellipse cx="32" cy="28" rx="5" ry="4" fill="#EA580C" />
      </g>
    ),
  },
  {
    id: 'batteries_candles',
    label: 'Batteries & Candles',
    category: 'household',
    palette: TILE_PALETTES.amber,
    keywords: [/\b(battery|batteries|duracell|energizer|candle|matches|light bulb)\b/i],
    examples: ['Duracell AA Batteries 4-Pack'],
    renderArt: () => (
      <g>
        <rect x="23" y="20" width="18" height="31" rx="3" fill="#18181B" />
        <rect x="23" y="20" width="18" height="10" rx="2" fill="#D97706" />
        <rect x="28" y="15" width="8" height="5" rx="1" fill="#A1A1AA" />
      </g>
    ),
  },
  {
    id: 'tv_screen',
    label: 'TVs & Monitors',
    category: 'devices',
    palette: TILE_PALETTES.indigo,
    keywords: [/\b(tv|qled|uhd|oled|smart tv|hisense tv|samsung tv|lg tv)\b/i],
    examples: ['Hisense 55-inch 4K Smart TV'],
    renderArt: () => (
      <g>
        <rect x="10" y="17" width="44" height="27" rx="3" fill="#18181B" />
        <rect x="13" y="20" width="38" height="21" rx="1.5" fill="#6366F1" />
        <path d="M24 44l-4 6m20-6l4 6m-22 0h20" stroke="#3F3F46" strokeWidth="2.5" strokeLinecap="round" />
      </g>
    ),
  },
  {
    id: 'smartphone_tech',
    label: 'Phones & Routers',
    category: 'devices',
    palette: TILE_PALETTES.sky,
    keywords: [/\b(smartphone|phone|iphone|galaxy|redmi|router|wi-?fi|lte|tablet|laptop)\b/i],
    examples: ['Samsung Galaxy Smartphone', 'LTE Wi-Fi Router'],
    renderArt: () => (
      <g>
        <rect x="21" y="12" width="22" height="40" rx="4" fill="#18181B" />
        <rect x="23" y="16" width="18" height="30" rx="2" fill="#38BDF8" />
        <circle cx="32" cy="49" r="1.5" fill="#A1A1AA" />
      </g>
    ),
  },
  {
    id: 'kitchen_appliance',
    label: 'Air Fryers & Microwaves',
    category: 'devices',
    palette: TILE_PALETTES.stone,
    keywords: [/\b(air fryer|microwave|kettle|toaster|blender|mixer|iron|vacuum|fridge|freezer|washing machine|stove|oven|cookware|pot|pan)\b/i],
    examples: ['Hisense 20L Microwave', '6L Digital Air Fryer'],
    renderArt: () => (
      <g>
        <rect x="12" y="19" width="40" height="28" rx="4" fill="#3F3F46" />
        <rect x="16" y="24" width="24" height="18" rx="2" fill="#18181B" />
        <circle cx="46" cy="28" r="2.5" fill="#F97316" />
        <circle cx="46" cy="37" r="2.5" fill="#A1A1AA" />
      </g>
    ),
  },
];
