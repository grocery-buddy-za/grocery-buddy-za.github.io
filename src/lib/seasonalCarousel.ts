export interface SeasonalCardItem {
  title: string;
  query: string;
  sublabel?: string;
}

export interface SeasonalRowConfig {
  id:
    | 'weekend-braai'
    | 'weekend-drinks'
    | 'festive-season'
    | 'payday-stock-up'
    | 'midweek-basics';
  heading: string;
  requires18Plus?: boolean;
  cards: SeasonalCardItem[];
}

export interface SeasonalCarouselSlide {
  key: string;
  rowId: SeasonalRowConfig['id'];
  rowHeading: string;
  slideType: 'card' | 'age-gate';
  card?: SeasonalCardItem;
  requires18Plus?: boolean;
}

export interface SeasonalSectionBoundary {
  rowId: SeasonalRowConfig['id'];
  rowHeading: string;
  startIndex: number;
  count: number;
}

export const SEASONAL_ROWS: SeasonalRowConfig[] = [
  {
    id: 'weekend-braai',
    heading: 'Weekend braai',
    cards: [
      {title: 'Boerewors', query: 'boerewors'},
      {title: "Mrs Ball's", query: 'mrs balls chutney'},
      {title: 'Chicken braai packs', query: 'chicken braaipack'},
      {title: 'Lamb chops', query: 'lamb chops'},
      {title: 'Charcoal / briquettes', query: 'briquettes'},
      {title: 'Braai spice', query: 'braai spice'},
      {title: 'Rolls', query: 'hotdog rolls'},
      {title: 'Cold drinks', query: 'cold drinks'},
    ],
  },
  {
    id: 'weekend-drinks',
    heading: 'Weekend drinks',
    requires18Plus: true,
    cards: [
      {
        title: 'Beer',
        query: 'beer',
        sublabel: '18+ only. Please drink responsibly.',
      },
      {
        title: 'Cider',
        query: 'cider',
        sublabel: '18+ only. Please drink responsibly.',
      },
      {
        title: 'Wine',
        query: 'wine 750ml',
        sublabel: '18+ only. Please drink responsibly.',
      },
      {
        title: 'Mixers',
        query: 'schweppes',
        sublabel: '18+ only. Please drink responsibly.',
      },
    ],
  },
  {
    id: 'festive-season',
    heading: 'Festive season',
    cards: [
      {title: 'Gammon / ham', query: 'gammon'},
      {title: 'Whole chicken', query: 'whole chicken'},
      {title: "Mrs Ball's chutney", query: 'mrs balls chutney'},
      {title: 'Desserts', query: 'custard 1kg'},
      {title: 'Snacks', query: 'chips'},
      {title: 'Braai for the holidays', query: 'boerewors'},
    ],
  },
  {
    id: 'payday-stock-up',
    heading: 'Payday stock-up',
    cards: [
      {title: 'Staples', query: 'staples'},
      {title: 'Bulk rice / maize meal', query: 'long grain rice'},
      {title: 'Oil', query: 'sunflower oil'},
      {title: 'Toilet paper', query: 'toilet paper'},
    ],
  },
  {
    id: 'midweek-basics',
    heading: 'Midweek basics',
    cards: [
      {title: 'Bread', query: 'bread'},
      {title: 'Milk', query: 'milk'},
      {title: 'Eggs', query: 'eggs'},
      {title: 'Tinned food', query: 'baked beans'},
    ],
  },
];

export function getJohannesburgTimeParts(date: Date): {
  year: number;
  month: number;
  day: number;
  weekday: string;
  hour: number;
  minute: number;
  daysInMonth: number;
  isoDate: string;
} {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Africa/Johannesburg',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date);

  const byType = new Map(parts.map((p) => [p.type, p.value]));
  const year = Number(byType.get('year'));
  const month = Number(byType.get('month'));
  const day = Number(byType.get('day'));
  const weekday = byType.get('weekday') || 'Mon';
  const rawHour = Number(byType.get('hour'));
  const hour = rawHour === 24 ? 0 : rawHour;
  const minute = Number(byType.get('minute'));
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const isoDate = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

  return {year, month, day, weekday, hour, minute, daysInMonth, isoDate};
}

export function getActiveRows(date: Date): SeasonalRowConfig[] {
  const {month, day, weekday, hour, minute, daysInMonth} =
    getJohannesburgTimeParts(date);
  const beforeSundayCutoff =
    weekday === 'Sun' && (hour < 18 || (hour === 18 && minute === 0));

  const isWeekendBraai =
    (weekday === 'Thu' && hour >= 12) ||
    weekday === 'Fri' ||
    weekday === 'Sat' ||
    beforeSundayCutoff;

  const isWeekendDrinks =
    (weekday === 'Fri' && hour >= 12) ||
    weekday === 'Sat' ||
    beforeSundayCutoff;

  const isFestiveSeason = (month === 11 && day >= 15) || month === 12;

  const isPaydayWindow =
    (day >= 25 && day <= 28) || day >= daysInMonth - 2;

  const active: SeasonalRowConfig[] = [];

  for (const row of SEASONAL_ROWS) {
    if (row.id === 'weekend-braai' && isWeekendBraai) active.push(row);
    else if (row.id === 'weekend-drinks' && isWeekendDrinks) active.push(row);
    else if (row.id === 'festive-season' && isFestiveSeason) active.push(row);
    else if (row.id === 'payday-stock-up' && isPaydayWindow) active.push(row);
    else if (row.id === 'midweek-basics' && active.length <= 1) {
      active.push(row);
    }
  }

  return active;
}

export function buildSeasonalCarouselSlides(
  rows: SeasonalRowConfig[],
  confirmed18Plus: boolean
): SeasonalCarouselSlide[] {
  const slides: SeasonalCarouselSlide[] = [];
  for (const row of rows) {
    if (row.requires18Plus && !confirmed18Plus) {
      slides.push({
        key: `${row.id}-gate`,
        rowId: row.id,
        rowHeading: row.heading,
        slideType: 'age-gate',
        requires18Plus: true,
      });
      continue;
    }

    for (const card of row.cards) {
      slides.push({
        key: `${row.id}-${card.title}`,
        rowId: row.id,
        rowHeading: row.heading,
        slideType: 'card',
        card,
        requires18Plus: row.requires18Plus,
      });
    }
  }
  return slides;
}

export function stepCarouselIndex(
  current: number,
  delta: number,
  total: number
): number {
  if (total <= 1) return 0;
  const safeCurrent = Number.isFinite(current) ? Math.trunc(current) : 0;
  const safeDelta = Number.isFinite(delta) ? Math.trunc(delta) : 0;
  return (((safeCurrent + safeDelta) % total) + total) % total;
}

export function clampCarouselIndex(current: number, total: number): number {
  if (total <= 0) return 0;
  if (!Number.isFinite(current) || current < 0) return 0;
  return Math.trunc(current) % total;
}

export function resolveStoreOfferIndex(
  offersLength: number,
  storeTick: number,
  slideOffset: number
): number {
  if (offersLength <= 1) return 0;
  const safeTick = Number.isFinite(storeTick) ? Math.trunc(storeTick) : 0;
  const safeOffset = Number.isFinite(slideOffset) ? Math.trunc(slideOffset) : 0;
  return (((safeTick + safeOffset) % offersLength) + offersLength) % offersLength;
}

export function getSectionBoundaries(
  slides: SeasonalCarouselSlide[]
): SeasonalSectionBoundary[] {
  const out: SeasonalSectionBoundary[] = [];
  for (let i = 0; i < slides.length; i++) {
    const slide = slides[i];
    const last = out[out.length - 1];
    if (last && last.rowId === slide.rowId) {
      last.count += 1;
    } else {
      out.push({
        rowId: slide.rowId,
        rowHeading: slide.rowHeading,
        startIndex: i,
        count: 1,
      });
    }
  }
  return out;
}

export function resolveRowStartSlideIndex(
  slides: SeasonalCarouselSlide[],
  rowId: SeasonalRowConfig['id']
): number {
  const idx = slides.findIndex((s) => s.rowId === rowId);
  return idx >= 0 ? idx : 0;
}
