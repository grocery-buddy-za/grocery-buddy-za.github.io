import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const SHOPS = [
  {key: 'checkers', url: 'https://www.checkers.co.za'},
  {key: 'pnp', url: 'https://www.pnp.co.za'},
  {key: 'shoprite', url: 'https://www.shoprite.co.za'},
  {key: 'woolworths', url: 'https://www.woolworths.co.za'},
  {key: 'makro', url: 'https://www.makro.co.za'},
  {key: 'dischem', url: 'https://www.dischem.co.za'},
  {key: 'clicks', url: 'https://clicks.co.za'},
];

const ALL_CATEGORIES = [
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
  'other',
];

const NON_ALCOHOLIC_BEV_RE =
  /\b(?:ginger\s*beer|ginger-?beer|ginger\s*ale|root\s*beer|birch\s*beer|cream\s*soda|creme\s*soda|non[- ]?alcoholic|alcohol[- ]?free|de[- ]?alcoholi[sz]ed|0[.,]0\s*%|zero\s*alcohol|corona\s*cero)\b/i;

const MULTI_ALC_BUNDLE_RE =
  /\b(?:lager\s*\/\s*(?:silver\s*\/\s*)?non[- ]?alcoholic|corona\s+extra\s+or\s+cero)\b/i;

const NON_LIQUOR_CONTEXT_RE =
  /\b(?:vinegar|wine\s*gums?|gums?|chocolate|ice\s*cream|yoghurt|yogurt|cake|fruit\s*cake|biscuits?|cookies?|pudding|tart|sauce|glaze|marinade|chutney|mustard|jelly|sweets|candy|toffee|fudge|turkish\s*delight|deodorant|anti-?perspirant|roll[- ]?on|body\s*spray|body\s*spritzer|oh\s*so\s*heavenly|lotion|soap|shampoo|conditioner|toilet|tissue|bathroom|perfume|eau\s*de|gift\s*set|sushi|salmon|spice|masala|cough\s*syrup|lozenges|lipstick|lip\s*(?:gloss|liner|tint|balm|stain)|nail\s*polish|deborah\s*milano|red\s*mat|lifestyle\s*food\s*apple\s*cider|apple\s*cider\s*(?:organic|ginger|turmeric|caps|capsules|gummies))\b/i;

const NON_FROZEN_CONTEXT_RE =
  /^sorbet\b|\b(?:oral[- ]?b|toothbrush|power\s*brush|protein\s*(?:bar|powder|shake)|whey|mass\s*gainer|nail\s*(?:polish|enamel|gel|file|buffer)|emery\s*board|cuticle|pro\s*gel\s*effect|sorbet\s+(?:man|age|salon|skin|body|face|hand|foot|drybar|long\s*wear|pro|nail|lip|eye|hydro|radiance|firming|vitamin|spf|tinted|plumping|bb|cc|lash|brow|hair|shave|post|3\s*in\s*1|deodorant|lotion|cream|serum|gel|scrub|wash|mask|mist|oil|balm|soap|bath|foam|wipes|sponge|brush|gift|beauty|cosmetic|glow|matte|primer|foundation|concealer|mascara|polish|botanical|therapy|get\s*glowing|salon\s*pro|dry\s*bar|bb\s*cream|micellar|cleanser|toner|moisturis)|litchi\s*sorbet|day\s*cream|night\s*cream|face\s*wash|shave\s*gel|shower\s*gel|body\s*lotion|spf\s*\d+|moisturiser|moisturizer|eyeshadow|lipstick|lip\s*gloss|body\s*mist|hand\s*cream)\b/i;

const NON_DAIRY_CONTEXT_RE =
  /\b(?:peanut\s*butter|almond\s*butter|cashew\s*butter|macadamia\s*butter|nut\s*butter|cream\s*relaxer|pro[- ]?aging\s*cream|lid\s*cream|hand\s*cream|face\s*cream|day\s*cream|night\s*cream|eye\s*cream|body\s*cream|tinted\s*cream|foot\s*cream|bum\s*cream|barrier\s*cream|moisturis(?:ing|er)\s*cream|soothing\s*cream|repair\s*cream|sun\s*cream|bb\s*cream|cc\s*cream|shave\s*cream|hair\s*cream|styling\s*cream|curl\s*cream|hair\s*butter|body\s*butter|shea\s*butter|cocoa\s*butter|lip\s*butter|cleansing\s*milk|hydrating\s*milk|body\s*milk|sun\s*milk|moisturising\s*milk|spf\+?\d*|photoderm|soleil|cetaphil|bioderma|eucerin|olay|la\s*roche|bionike|nilotiqa|vichy|av[eè]ne|cerave|portia\s*m|natures\s*nourishment|payot|dermactin|sof\s*n\s*free|anti[- ]?(?:wrinkle|age|ageing|aging|imperfection|acne|blemish)|unscented|dermatolog|healing\s*hands|npl\s*cream\s*of\s*rice|cream\s*of\s*rice)\b/i;

function extractCategoryRegexes(categoriesTs) {
  const regexMap = {};
  for (const key of ALL_CATEGORIES) {
    if (key === 'other') continue;
    const blockRe = new RegExp(
      `key:\\s*'${key}'[\\s\\S]*?regex:\\s*([\\s\\S]*?),\\s*\\n\\s*\\}`,
      'm'
    );
    const m = categoriesTs.match(blockRe);
    if (!m) {
      throw new Error(`Could not extract category regex for ${key}`);
    }
    // Evaluate the RegExp literal cleanly from categories.ts
    const lit = m[1].trim();
    const lastSlash = lit.lastIndexOf('/');
    const pattern = lit.slice(1, lastSlash);
    const flags = lit.slice(lastSlash + 1);
    regexMap[key] = new RegExp(pattern, flags);
  }
  return regexMap;
}

function classifyProduct(name, regexMap) {
  for (const key of ALL_CATEGORIES) {
    if (key === 'other') continue;
    if (key === 'frozen' && NON_FROZEN_CONTEXT_RE.test(name)) continue;
    if (key === 'dairy' && NON_DAIRY_CONTEXT_RE.test(name)) continue;
    if (key === 'liquor') {
      if (NON_LIQUOR_CONTEXT_RE.test(name)) continue;
      if (NON_ALCOHOLIC_BEV_RE.test(name) && !MULTI_ALC_BUNDLE_RE.test(name)) {
        continue;
      }
    }
    if (regexMap[key]?.test(name)) return key;
  }
  return 'other';
}

function round2(n) {
  return Math.round(n * 100) / 100;
}

function isMultiItemBundle(name, comboNote = '') {
  if (/\b(?:all\s+\d+|both|hamper)\b/i.test(name)) return true;
  if (/^(?:staples|fruit|veg|braai|breakfast)\s+combo:/i.test(name)) return true;
  if (/\s\+\s/.test(name) && !/\(buy\s*(?:any\s*)?\d+\)/i.test(name)) return true;
  if (/buy all per combo/i.test(comboNote)) return true;
  return false;
}

function normalizeEntry(rawEntry) {
  if (Array.isArray(rawEntry)) {
    const [name, price, packQty, singleEst, image] = rawEntry;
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
  return rawEntry;
}

function deriveMultiBuy(item) {
  const price = Number(item.price) || 0;
  if (item.multiBuy && item.multiBuy.qty > 1) {
    return item.multiBuy;
  }
  const name = String(item.name || '');
  const note = String(item.combo?.note || '');
  if (isMultiItemBundle(name, note)) return null;

  let qty = item.combo?.packQty && item.combo.packQty > 1 ? Number(item.combo.packQty) : 0;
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
  const noteSingle = note.match(/vs\s*~?\s*R?\s*(\d+(?:[.,]\d+)?)\s*(?:each|single)/i);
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

async function main() {
  const categoriesTs = await fs.readFile(
    path.join(ROOT, 'src/data/categories.ts'),
    'utf8'
  );
  const regexMap = extractCategoryRegexes(categoriesTs);

  const rawText = await fs.readFile(
    path.join(ROOT, 'public/catalogue.json'),
    'utf8'
  );
  const payload = JSON.parse(rawText);

  const shopMetas = {};
  const categoryBuckets = Object.fromEntries(
    ALL_CATEGORIES.map((c) => [c, []])
  );
  const categoryCounts = Object.fromEntries(
    ALL_CATEGORIES.map((c) => [c, 0])
  );
  const indexItems = [];

  for (const shop of SHOPS) {
    const rawShop = payload.shops?.[shop.key];
    const items = Array.isArray(rawShop?.items) ? rawShop.items : [];
    shopMetas[shop.key] = {
      validFrom: rawShop?.validFrom || '',
      validUntil: rawShop?.validUntil || '',
      itemCount: items.length,
    };

    items.forEach((rawEntry, idx) => {
      const item = normalizeEntry(rawEntry);
      const price = Number(item.price) || 0;
      if (!item.name || price <= 0) return;

      const isNoCardOrMultiBuy = shop.key === 'dischem' || shop.key === 'clicks';
      const category = classifyProduct(item.name, regexMap);
      const multiBuy = isNoCardOrMultiBuy ? null : deriveMultiBuy(item);
      const rawCardPrice = isNoCardOrMultiBuy
        ? undefined
        : (item.cardPrice ?? item.card_price);
      const cardPrice =
        typeof rawCardPrice === 'number' && rawCardPrice > 0
          ? rawCardPrice
          : undefined;
      const card = isNoCardOrMultiBuy ? undefined : (item.card || undefined);
      const eans = Array.isArray(item.eans) && item.eans.length > 0 ? item.eans : undefined;
      const comboNote =
        typeof item.combo?.note === 'string' && item.combo.note.trim()
          ? item.combo.note.trim()
          : undefined;
      const rawSingleEst = Number(item.combo?.singleEst);
      const regularPrice =
        !multiBuy &&
        Number.isFinite(rawSingleEst) &&
        rawSingleEst > price
          ? round2(rawSingleEst)
          : undefined;
      const hasSingleItemNote =
        Boolean(comboNote) &&
        !multiBuy &&
        !(cardPrice && cardPrice < price && !regularPrice);

      const image =
        typeof item.image === 'string' && item.image.trim()
          ? item.image.trim()
          : undefined;
      const imageWeb =
        typeof item.image_web === 'string' && item.image_web.trim()
          ? item.image_web.trim()
          : undefined;
      const imageUrl =
        typeof item.image_url === 'string' && item.image_url.trim()
          ? item.image_url.trim()
          : undefined;

      const id = `${shop.key}-${idx}`;
      const indexEntry = {
        id,
        name: item.name,
        price,
        ...(cardPrice && cardPrice !== price ? {cardPrice} : {}),
        ...(card ? {card} : {}),
        store: shop.key,
        category,
        ...(eans ? {eans} : {}),
        ...(imageWeb ? {image_web: imageWeb} : {}),
        ...(imageUrl ? {image_url: imageUrl} : {}),
        ...(regularPrice ? {regularPrice} : {}),
        ...(hasSingleItemNote ? {comboNote} : {}),
        ...(typeof item.validUntil === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(item.validUntil.trim())
          ? {validUntil: item.validUntil.trim()}
          : {}),
        ...(multiBuy
          ? {
              multiBuy: {
                qty: multiBuy.qty,
                bundlePrice: multiBuy.bundlePrice,
                singlePrice: multiBuy.singlePrice,
              },
            }
          : {}),
      };

      const fullEntry = {
        ...indexEntry,
        ...(multiBuy ? {multiBuy} : {}),
        ...(comboNote ? {comboNote} : {}),
        ...(image ? {image} : {}),
        ...(item.url ? {url: item.url} : {}),
      };

      indexItems.push(indexEntry);
      categoryBuckets[category].push(fullEntry);
      categoryCounts[category] += 1;
    });
  }

  const indexPayload = {
    v: 3,
    updated: payload.updated || '',
    totalItems: indexItems.length,
    shops: shopMetas,
    categoryCounts,
    items: indexItems,
  };

  await fs.writeFile(
    path.join(ROOT, 'public/catalogue-index.json'),
    JSON.stringify(indexPayload)
  );

  for (const cat of ALL_CATEGORIES) {
    const chunkPayload = {
      v: 3,
      updated: payload.updated || '',
      category: cat,
      items: categoryBuckets[cat],
    };
    await fs.writeFile(
      path.join(ROOT, `public/catalogue-cat-${cat}.json`),
      JSON.stringify(chunkPayload)
    );
  }

  console.log(
    `Split ${indexItems.length} items into catalogue-index.json + ${ALL_CATEGORIES.length} category chunks.`
  );
  console.log('Category counts:', categoryCounts);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
