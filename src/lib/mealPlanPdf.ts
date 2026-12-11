import {jsPDF} from 'jspdf';
import {formatZar, getJhbTodayIso, getShopInfo} from './format';
import {ALL_LOYALTY_CARDS, getSingleUnitPrice, matchShoppingList} from './matcher';
import {sanitizePdfText} from './orderPdf';
import type {
  IndexedProduct,
  LoyaltyCardKey,
  MealPlanResult,
} from '../types/grocery';

export interface MealPlanPdfShoppingLine {
  item: string;
  reason: string;
  matchedProductName?: string;
  matchedStoreLabel?: string;
  matchedPrice?: number;
}

export interface MealPlanPdfSummary {
  planTitle: string;
  summary: string;
  estimatedSavingsNote: string;
  buddyReply?: string;
  sourceLabel: string;
  generatedAtLabel: string;
  dateIso: string;
  fileName: string;
  totalDays: number;
  totalMeals: number;
  days: MealPlanResult['days'];
  shoppingList: MealPlanPdfShoppingLine[];
  estimatedTopUpTotal: number;
}

export interface BuildMealPlanPdfOptions {
  catalogue?: IndexedProduct[];
  ownedCards?: LoyaltyCardKey[];
  now?: Date;
}

function roundMoney(value: number): number {
  return Math.round((Number.isFinite(value) ? value : 0) * 100) / 100;
}

function formatPlanDate(now: Date): {dateIso: string; generatedAtLabel: string} {
  const dateIso = getJhbTodayIso(now.getTime());
  let generatedAtLabel = dateIso;
  try {
    generatedAtLabel = now.toLocaleDateString('en-ZA', {
      timeZone: 'Africa/Johannesburg',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    generatedAtLabel = dateIso;
  }
  return {dateIso, generatedAtLabel};
}

export function buildMealPlanPdfSummary(
  plan: MealPlanResult,
  options: BuildMealPlanPdfOptions = {}
): MealPlanPdfSummary {
  const {catalogue = [], ownedCards = ALL_LOYALTY_CARDS, now = new Date()} = options;
  const {dateIso, generatedAtLabel} = formatPlanDate(now);
  const days = Array.isArray(plan.days) ? plan.days : [];
  const totalMeals = days.reduce(
    (sum, day) => sum + (Array.isArray(day.meals) ? day.meals.length : 0),
    0
  );

  const matchByRaw = new Map<string, IndexedProduct>();
  const rawShopping = Array.isArray(plan.consolidatedShoppingList)
    ? plan.consolidatedShoppingList
    : [];

  if (rawShopping.length > 0 && catalogue.length > 0) {
    const byId = new Map(catalogue.map((p) => [p.id, p]));
    const query = rawShopping.map((entry) => entry.item).join(', ');
    const {needs} = matchShoppingList(query, catalogue, ownedCards);
    for (const need of needs) {
      const optionsForNeed = Object.values(need.picks)
        .map((id) => (id ? byId.get(id) : undefined))
        .filter((p): p is IndexedProduct => Boolean(p))
        .sort(
          (a, b) =>
            getSingleUnitPrice(a, ownedCards) - getSingleUnitPrice(b, ownedCards)
        );
      if (optionsForNeed[0]) {
        matchByRaw.set(need.raw.trim().toLowerCase(), optionsForNeed[0]);
      }
    }
  }

  let rawTopUpTotal = 0;
  const shoppingList: MealPlanPdfShoppingLine[] = rawShopping.map((entry) => {
    const matched = matchByRaw.get(entry.item.trim().toLowerCase());
    if (!matched) {
      return {
        item: entry.item,
        reason: entry.reason,
      };
    }
    const price = roundMoney(getSingleUnitPrice(matched, ownedCards));
    rawTopUpTotal += price;
    return {
      item: entry.item,
      reason: entry.reason,
      matchedProductName: matched.name,
      matchedStoreLabel: getShopInfo(matched.store).label,
      matchedPrice: price,
    };
  });

  return {
    planTitle: plan.planTitle || 'Pantry Meal Plan',
    summary: plan.summary || '',
    estimatedSavingsNote: plan.estimatedSavingsNote || '',
    buddyReply: plan.buddyReply,
    sourceLabel:
      plan.source === 'offline' ? 'Offline Pantry Planner' : 'Meal Buddy Plan',
    generatedAtLabel,
    dateIso,
    fileName: `grocery-buddy-za-meal-plan-${dateIso}.pdf`,
    totalDays: days.length,
    totalMeals,
    days,
    shoppingList,
    estimatedTopUpTotal: roundMoney(rawTopUpTotal),
  };
}

export function generateMealPlanPdfDocument(
  summary: MealPlanPdfSummary
): jsPDF {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pageWidth = 210;
  const pageHeight = 297;
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;
  const bottomLimit = pageHeight - 16;

  let y = 0;

  const drawHeader = (isContinuation: boolean) => {
    if (!isContinuation) {
      doc.setFillColor(158, 11, 56);
      doc.rect(0, 0, pageWidth, 24, 'F');
      doc.setFillColor(0, 90, 169);
      doc.rect(0, 24, pageWidth, 1.8, 'F');

      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(17);
      doc.text('Grocery Buddy ZA', margin, 11.5);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.5);
      doc.text('Multi-Day Meal Plan & Shopping Checklist', margin, 18);

      doc.setFontSize(8.5);
      doc.text(
        sanitizePdfText(`Date: ${summary.generatedAtLabel}`),
        pageWidth - margin,
        11,
        {align: 'right'}
      );
      doc.text(
        sanitizePdfText(summary.sourceLabel),
        pageWidth - margin,
        17.5,
        {align: 'right'}
      );
      y = 32;
    } else {
      doc.setFillColor(158, 11, 56);
      doc.rect(0, 0, pageWidth, 10, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.text('Grocery Buddy ZA - Meal Plan (continued)', margin, 6.6);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.text(sanitizePdfText(summary.generatedAtLabel), pageWidth - margin, 6.6, {
        align: 'right',
      });
      y = 16;
    }
  };

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > bottomLimit) {
      doc.addPage();
      drawHeader(true);
    }
  };

  const drawCheckbox = (x: number, boxY: number) => {
    doc.setLineWidth(0.35);
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(161, 161, 170);
    doc.roundedRect(x, boxY, 3.8, 3.8, 0.7, 0.7, 'FD');
  };

  drawHeader(false);

  // Plan title & summary intro
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(24, 24, 27);
  const wrappedTitle: string[] = doc
    .splitTextToSize(sanitizePdfText(summary.planTitle), contentWidth)
    .slice(0, 2);
  doc.text(wrappedTitle, margin, y + 2);
  y += wrappedTitle.length * 5.2 + 2;

  if (summary.summary) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(82, 82, 91);
    const wrappedSummary: string[] = doc
      .splitTextToSize(sanitizePdfText(summary.summary), contentWidth)
      .slice(0, 3);
    doc.text(wrappedSummary, margin, y);
    y += wrappedSummary.length * 4.2 + 3;
  }

  // KPI strip
  doc.setFillColor(247, 247, 248);
  doc.setDrawColor(228, 228, 233);
  doc.setLineWidth(0.3);
  doc.roundedRect(margin, y, contentWidth, 18, 2.5, 2.5, 'FD');

  const stats: Array<{label: string; value: string; accent?: [number, number, number]}> = [
    {
      label: 'PLAN LENGTH',
      value: `${summary.totalDays} ${summary.totalDays === 1 ? 'day' : 'days'}`,
    },
    {
      label: 'MEALS PLANNED',
      value: `${summary.totalMeals} ${summary.totalMeals === 1 ? 'meal' : 'meals'}`,
    },
    {
      label: 'TOP-UP ITEMS',
      value: `${summary.shoppingList.length} item${summary.shoppingList.length === 1 ? '' : 's'}`,
    },
    {
      label: 'EST. SPECIALS COST',
      value:
        summary.estimatedTopUpTotal > 0
          ? formatZar(summary.estimatedTopUpTotal)
          : summary.shoppingList.length === 0
            ? 'R0.00'
            : 'Check store',
      accent: [4, 120, 87],
    },
  ];
  const colW = contentWidth / stats.length;
  stats.forEach((stat, idx) => {
    const sx = margin + idx * colW + 4;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(113, 113, 122);
    doc.text(stat.label, sx, y + 6.2);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    if (stat.accent) {
      doc.setTextColor(stat.accent[0], stat.accent[1], stat.accent[2]);
    } else {
      doc.setTextColor(24, 24, 27);
    }
    doc.text(sanitizePdfText(stat.value), sx, y + 13);
  });
  y += 23;

  if (summary.estimatedSavingsNote) {
    ensureSpace(8);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(4, 120, 87);
    const noteLines: string[] = doc
      .splitTextToSize(sanitizePdfText(summary.estimatedSavingsNote), contentWidth)
      .slice(0, 2);
    doc.text(noteLines, margin, y);
    y += noteLines.length * 4 + 3;
  }

  // Day-by-day meal schedule
  for (const day of summary.days) {
    ensureSpace(20);
    doc.setFillColor(158, 11, 56);
    doc.rect(margin, y, 2.2, 8, 'F');
    doc.setFillColor(244, 244, 246);
    doc.rect(margin + 2.2, y, contentWidth - 2.2, 8, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(24, 24, 27);
    doc.text(sanitizePdfText(day.dayLabel), margin + 5, y + 5.5);
    y += 10.5;

    for (const meal of day.meals) {
      const descLines: string[] = meal.description
        ? doc.splitTextToSize(sanitizePdfText(meal.description), contentWidth - 6).slice(0, 2)
        : [];
      const pantryText =
        meal.pantryIngredientsUsed.length > 0
          ? `Pantry: ${meal.pantryIngredientsUsed.join(', ')}`
          : '';
      const pantryLines: string[] = pantryText
        ? doc.splitTextToSize(sanitizePdfText(pantryText), contentWidth - 6).slice(0, 2)
        : [];
      const missingText =
        meal.missingIngredients.length > 0
          ? `Top-up: ${meal.missingIngredients.join(', ')}`
          : '';
      const missingLines: string[] = missingText
        ? doc.splitTextToSize(sanitizePdfText(missingText), contentWidth - 6).slice(0, 2)
        : [];
      const stepLines: string[] = meal.steps.slice(0, 4).flatMap((st, idx) =>
        doc
          .splitTextToSize(
            sanitizePdfText(`${idx + 1}. ${st}`),
            contentWidth - 8
          )
          .slice(0, 2)
      );

      const blockHeight =
        10 +
        descLines.length * 3.8 +
        pantryLines.length * 3.6 +
        missingLines.length * 3.6 +
        stepLines.length * 3.6 +
        3;
      ensureSpace(Math.min(blockHeight, 44));

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(158, 11, 56);
      doc.text(
        sanitizePdfText(`${meal.slot} (${meal.prepMinutes} min)`),
        margin + 2,
        y + 3.5
      );

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.setTextColor(24, 24, 27);
      doc.text(sanitizePdfText(meal.title), margin + 2, y + 8.2);
      y += 11.5;

      if (descLines.length > 0) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.2);
        doc.setTextColor(82, 82, 91);
        doc.text(descLines, margin + 2, y);
        y += descLines.length * 3.8 + 1;
      }

      if (pantryLines.length > 0) {
        ensureSpace(pantryLines.length * 3.6 + 2);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.8);
        doc.setTextColor(4, 120, 87);
        doc.text(pantryLines, margin + 2, y);
        y += pantryLines.length * 3.6 + 0.8;
      }

      if (missingLines.length > 0) {
        ensureSpace(missingLines.length * 3.6 + 2);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.8);
        doc.setTextColor(180, 83, 9);
        doc.text(missingLines, margin + 2, y);
        y += missingLines.length * 3.6 + 1;
      }

      if (stepLines.length > 0) {
        for (const sLine of stepLines) {
          ensureSpace(4.2);
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(7.6);
          doc.setTextColor(63, 63, 70);
          doc.text(sLine, margin + 4, y);
          y += 3.6;
        }
      }

      doc.setDrawColor(236, 236, 240);
      doc.setLineWidth(0.2);
      doc.line(margin + 2, y + 1, pageWidth - margin, y + 1);
      y += 4;
    }
    y += 2;
  }

  // Consolidated printable shopping checklist
  ensureSpace(24);
  doc.setFillColor(0, 90, 169);
  doc.rect(margin, y, 2.2, 8.5, 'F');
  doc.setFillColor(244, 244, 246);
  doc.rect(margin + 2.2, y, contentWidth - 2.2, 8.5, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(24, 24, 27);
  doc.text(
    sanitizePdfText(
      `Consolidated Shopping Checklist (${summary.shoppingList.length})`
    ),
    margin + 5,
    y + 5.7
  );
  if (summary.estimatedTopUpTotal > 0) {
    doc.setFontSize(10);
    doc.text(
      sanitizePdfText(formatZar(summary.estimatedTopUpTotal)),
      pageWidth - margin - 3,
      y + 5.7,
      {align: 'right'}
    );
  }
  y += 11;

  if (summary.shoppingList.length === 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(4, 120, 87);
    doc.text(
      'Zero extra groceries needed - your pantry covers every meal in this plan.',
      margin + 2,
      y + 3
    );
    y += 8;
  } else {
    for (const entry of summary.shoppingList) {
      const nameMaxW = contentWidth - 36;
      const cleanName = sanitizePdfText(entry.item);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      const wrappedName: string[] = doc
        .splitTextToSize(cleanName, nameMaxW)
        .slice(0, 2);

      const metaParts = [entry.reason];
      if (entry.matchedProductName && entry.matchedStoreLabel) {
        metaParts.push(
          `Best special: ${entry.matchedProductName} (${entry.matchedStoreLabel})`
        );
      }
      const metaText = sanitizePdfText(metaParts.filter(Boolean).join(' - '));
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      const wrappedMeta: string[] = metaText
        ? doc.splitTextToSize(metaText, nameMaxW).slice(0, 1)
        : [];

      const rowHeight = Math.max(
        9,
        wrappedName.length * 4 + wrappedMeta.length * 3.5 + 3
      );
      ensureSpace(rowHeight + 1);

      drawCheckbox(margin + 1.2, y + 1.2);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(24, 24, 27);
      wrappedName.forEach((line, idx) => {
        doc.text(line, margin + 7.2, y + 3.9 + idx * 4);
      });
      if (wrappedMeta.length > 0) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.5);
        doc.setTextColor(113, 113, 122);
        doc.text(wrappedMeta[0], margin + 7.2, y + 3.9 + wrappedName.length * 4);
      }

      if (entry.matchedPrice && entry.matchedPrice > 0) {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9);
        doc.setTextColor(4, 120, 87);
        doc.text(
          sanitizePdfText(formatZar(entry.matchedPrice)),
          pageWidth - margin - 3,
          y + 4.1,
          {align: 'right'}
        );
      }

      y += rowHeight;
      doc.setDrawColor(240, 240, 243);
      doc.setLineWidth(0.2);
      doc.line(margin + 7, y, pageWidth - margin, y);
      y += 1.2;
    }

    ensureSpace(10);
    y += 3;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(113, 113, 122);
    doc.text('Prices vary by store and province.', margin + 2, y);
  }

  // Page footer on every page
  const pageCount = doc.getNumberOfPages();
  for (let p = 1; p <= pageCount; p++) {
    doc.setPage(p);
    doc.setDrawColor(228, 228, 233);
    doc.setLineWidth(0.2);
    doc.line(margin, pageHeight - 12, pageWidth - margin, pageHeight - 12);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(113, 113, 122);
    doc.text(
      'Grocery Buddy ZA - Meal Plan & Specials Checklist',
      margin,
      pageHeight - 7.5
    );
    doc.text(
      `Page ${p} of ${pageCount}`,
      pageWidth - margin,
      pageHeight - 7.5,
      {align: 'right'}
    );
  }

  return doc;
}

export function downloadMealPlanPdf(
  plan: MealPlanResult,
  options: BuildMealPlanPdfOptions = {}
): MealPlanPdfSummary {
  const summary = buildMealPlanPdfSummary(plan, options);
  const doc = generateMealPlanPdfDocument(summary);
  doc.save(summary.fileName);
  return summary;
}
