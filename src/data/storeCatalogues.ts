import type {ShopKey} from '../types/grocery';
import {getJohannesburgTimeParts} from '../lib/seasonalCarousel';
import type {StoreFlyerSlide} from '../lib/storeFlyers';

export interface StoreCatalogueCard {
  storeKey?: ShopKey;
  store: string;
  title: string;
  validLabel: string;
  url: string;
  color: string;
  image?: string;
  expiresOn?: string; // Inclusive YYYY-MM-DD in Africa/Johannesburg
  limitedBadge?: string;
  flyers?: StoreFlyerSlide[];
}

export const CATALOGUES: StoreCatalogueCard[] = [
  {
    storeKey: 'pnp',
    store: 'Pick n Pay',
    title: 'Current Specials',
    validLabel: '7 – 13 Dec 2026',
    url: 'https://www.pnp.co.za',
    color: 'var(--gb-store-pnp)',
    image: '/catalogue-pnp.jpg',
    expiresOn: '2026-12-27',
    flyers: [
      {
        title: 'Current Specials',
        validLabel: '7 – 13 Dec 2026',
        image: '/catalogue-pnp.jpg',
        expiresOn: '2026-12-13',
      },
    ],
  },
  {
    storeKey: 'shoprite',
    store: 'Shoprite',
    title: 'Christmas Favourites',
    validLabel: '30 Nov – 27 Dec 2026',
    url: 'https://www.shoprite.co.za',
    color: 'var(--gb-store-shoprite)',
    image: '/catalogue-shoprite.webp',
    expiresOn: '2026-12-27',
    flyers: [
      {
        title: 'Christmas Favourites',
        validLabel: '30 Nov – 27 Dec 2026',
        image: '/catalogue-shoprite.webp',
        expiresOn: '2026-12-27',
      },
    ],
  },
  {
    storeKey: 'spar',
    store: 'SPAR',
    title: 'Weekly Specials',
    validLabel: '18 – 25 Dec 2026',
    url: 'https://www.spar.co.za',
    color: 'var(--gb-store-spar)',
    image: '/catalogue-spar.svg',
    expiresOn: '2026-12-25',
    flyers: [
      {
        title: 'Weekly Specials',
        validLabel: '18 – 25 Dec 2026',
        image: '/catalogue-spar.svg',
        expiresOn: '2026-12-25',
      },
    ],
  },
  {
    storeKey: 'checkers',
    store: 'Checkers',
    title: 'Festive Entertaining, But Better',
    validLabel: '30 Nov – 27 Dec 2026',
    url: 'https://www.checkers.co.za',
    color: 'var(--gb-store-checkers)',
    image: '/catalogue-checkers.webp',
    expiresOn: '2026-12-27',
    flyers: [
      {
        title: 'Festive Entertaining, But Better',
        validLabel: '30 Nov – 27 Dec 2026',
        image: '/catalogue-checkers.webp',
        expiresOn: '2026-12-27',
      },
    ],
  },
  {
    storeKey: 'woolworths',
    store: 'Woolworths',
    title: 'Daily Difference',
    validLabel: '8 – 20 Dec 2026',
    url: 'https://www.woolworths.co.za/content/look/wconnect-store-catalogue/_/A-cmp216143',
    color: 'var(--gb-store-woolworths)',
    image: '/catalogue-woolworths.jpg',
    expiresOn: '2026-12-20',
  },
  {
    storeKey: 'makro',
    store: 'Makro',
    title: 'From Start to Festive',
    validLabel: '1 – 15 Dec 2026',
    url: 'https://www.makro.co.za',
    color: 'var(--gb-store-makro)',
    image: '/catalogue-makro.jpg',
    expiresOn: '2026-12-31',
    flyers: [
      {
        title: 'From Start to Festive',
        validLabel: '1 – 15 Dec 2026',
        image: '/catalogue-makro.jpg',
        expiresOn: '2026-12-15',
      },
    ],
  },
  {
    storeKey: 'dischem',
    store: 'Dis-Chem',
    title: 'Save More',
    validLabel: '17 Nov – 13 Dec 2026',
    url: 'https://www.dischem.co.za',
    color: 'var(--gb-store-dischem)',
    image: '/catalogue-dischem.jpg',
    expiresOn: '2026-12-24',
    flyers: [
      {
        title: 'Save More',
        validLabel: '17 Nov – 13 Dec 2026',
        image: '/catalogue-dischem.jpg',
        expiresOn: '2026-12-13',
      },
    ],
  },
  {
    storeKey: 'clicks',
    store: 'Clicks',
    title: 'Gift Guide',
    validLabel: '27 Oct – 24 Dec 2026',
    url: 'https://clicks.co.za',
    color: 'var(--gb-store-clicks)',
    image: '/catalogue-clicks.jpg',
    expiresOn: '2026-12-24',
    flyers: [
      {
        title: 'Gift Guide',
        validLabel: '27 Oct – 24 Dec 2026',
        image: '/catalogue-clicks.jpg',
        expiresOn: '2026-12-24',
      },
    ],
  },
];

export function isCatalogueCoverActive(
  cat: StoreCatalogueCard,
  date: Date = new Date()
): boolean {
  if (!cat.image) return false;
  if (!cat.expiresOn) return true;
  const {isoDate} = getJohannesburgTimeParts(date);
  return isoDate <= cat.expiresOn;
}
