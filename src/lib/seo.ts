import type {AppView} from '../types/grocery';

export const SITE_ORIGIN = 'https://www.grocerybuddyza.co.za';

export interface ViewSeoMeta {
  title: string;
  description: string;
  path: string;
}

export const VIEW_SEO_META: Record<AppView, ViewSeoMeta> = {
  buddy: {
    title: 'Grocery Buddy ZA — Compare SA Baskets & Weekly Specials',
    description:
      'Compare your full grocery list across Checkers, Pick n Pay, Shoprite, SPAR, Woolworths, Makro, Dis-Chem, and Clicks to spot the cheapest basket in Rands.',
    path: '/?view=buddy',
  },
  specials: {
    title: 'SA Weekly Specials — Checkers, PnP, Shoprite, SPAR & Woolies | Grocery Buddy ZA',
    description:
      'Browse 30 000+ South African grocery specials by store, brand, unit price, or barcode, with honest validity dates and data-saver mode.',
    path: '/?view=specials',
  },
  pantry: {
    title: 'Pantry Tracker & Budget Meal Planner | Grocery Buddy ZA',
    description:
      'Scan barcodes into your kitchen pantry, check expiry and stock, and plan budget South African family meals from ingredients you already own.',
    path: '/?view=pantry',
  },
  order: {
    title: 'My Shopping List & WhatsApp Share | Grocery Buddy ZA',
    description:
      'Tick off items down the aisle, see exact totals per store, export a printable PDF checklist, or share your grocery list on WhatsApp.',
    path: '/?view=order',
  },
  stokvel: {
    title: 'Stokvel Mode — Group Hamper & Savings Planner | Grocery Buddy ZA',
    description:
      'Plan group hampers and bulk grocery buys together: track contributions with first names only, compare bulk unit prices across 8 SA retailers, and share clean summaries.',
    path: '/?view=stokvel',
  },
  tech: {
    title: 'SaveTechCache ZA — SA Tech & Appliance Compare (Coming Soon)',
    description:
      'SaveTechCache ZA is coming soon from Grocery Buddy ZA to help South Africans compare prices on smartphones, laptops, PCs, and home appliances.',
    path: '/?view=tech',
  },
  signin: {
    title: 'Sign In & Cross-Device Sync | Grocery Buddy ZA',
    description:
      'Sign in with Google or continue in Guest mode to sync grocery lists, loyalty cards, pantry stock, and shared family baskets across phones.',
    path: '/?view=signin',
  },
};

export function getViewSeoMeta(view: AppView): ViewSeoMeta {
  return VIEW_SEO_META[view] || VIEW_SEO_META.buddy;
}

function setMetaContent(
  doc: Document,
  selector: string,
  content: string
): void {
  const el = doc.querySelector<HTMLMetaElement>(selector);
  if (el && el.content !== content) {
    el.content = content;
  }
}

export function applySeoMetadata(
  view: AppView,
  doc: Document | undefined = typeof document !== 'undefined' ? document : undefined
): ViewSeoMeta {
  const meta = getViewSeoMeta(view);
  if (!doc) return meta;

  if (doc.title !== meta.title) {
    doc.title = meta.title;
  }

  const canonicalUrl =
    view === 'buddy' ? `${SITE_ORIGIN}/` : `${SITE_ORIGIN}${meta.path}`;

  setMetaContent(doc, 'meta[name="description"]', meta.description);
  setMetaContent(doc, 'meta[property="og:title"]', meta.title);
  setMetaContent(doc, 'meta[property="og:description"]', meta.description);
  setMetaContent(doc, 'meta[property="og:url"]', canonicalUrl);
  setMetaContent(doc, 'meta[name="twitter:title"]', meta.title);
  setMetaContent(doc, 'meta[name="twitter:description"]', meta.description);

  const canonical = doc.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (canonical && canonical.href !== canonicalUrl) {
    canonical.href = canonicalUrl;
  }

  return meta;
}

export const NOT_FOUND_SEO_META: ViewSeoMeta = {
  title: 'Page Not Found (404) — Grocery Buddy ZA',
  description:
    'This page could not be found on Grocery Buddy ZA. Return home to compare current specials and grocery baskets across South Africa.',
  path: '/404.html',
};

export function applyNotFoundSeoMetadata(
  doc: Document | undefined = typeof document !== 'undefined' ? document : undefined
): ViewSeoMeta {
  if (!doc) return NOT_FOUND_SEO_META;
  if (doc.title !== NOT_FOUND_SEO_META.title) {
    doc.title = NOT_FOUND_SEO_META.title;
  }
  setMetaContent(doc, 'meta[name="description"]', NOT_FOUND_SEO_META.description);
  setMetaContent(doc, 'meta[property="og:title"]', NOT_FOUND_SEO_META.title);
  setMetaContent(
    doc,
    'meta[property="og:description"]',
    NOT_FOUND_SEO_META.description
  );
  return NOT_FOUND_SEO_META;
}
