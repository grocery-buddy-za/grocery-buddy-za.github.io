import {jsPDF} from 'jspdf';
import {getJhbTodayIso} from './format';
import {sanitizePdfText} from './orderShareText';
import type {MealPlanResult} from '../types/grocery';

export interface MealPlanPdfSummary {
  title: string;
  summary: string;
  savingsNote: string;
  buddyReply: string;
  dateIso: string;
  generatedAtLabel: string;
  fileName: string;
  totalDays: number;
  totalMeals: number;
  topUpCount: number;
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
  options?: {now?: Date}
): MealPlanPdfSummary {
  const now = options?.now ?? new Date();
  const {dateIso, generatedAtLabel} = formatPlanDate(now);
  const totalDays = plan.days.length;
  const totalMeals = plan.days.reduce((sum, d) => sum + d.meals.length, 0);
  const topUpCount = plan.consolidatedShoppingList.length;

  return {
    title: sanitizePdfText(plan.planTitle || 'Pantry Meal Plan'),
    summary: sanitizePdfText(plan.summary || ''),
    savingsNote: sanitizePdfText(plan.estimatedSavingsNote || ''),
    buddyReply: sanitizePdfText(plan.buddyReply || ''),
    dateIso,
    generatedAtLabel,
    fileName: `GroceryBuddy-MealPlan-${dateIso}.pdf`,
    totalDays,
    totalMeals,
    topUpCount,
  };
}

export function buildMealPlanPdfDocument(
  plan: MealPlanResult,
  options?: {now?: Date}
): {doc: jsPDF; summary: MealPlanPdfSummary} {
  const summary = buildMealPlanPdfSummary(plan, options);
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pageW = 210;
  const pageH = 297;
  const margin = 14;
  const contentW = pageW - margin * 2;
  let y = 16;

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm <= pageH - 18) return;
    doc.addPage();
    y = 16;
  };

  // Header brand banner
  doc.setFillColor(24, 24, 27);
  doc.roundedRect(margin, y, contentW, 24, 3, 3, 'F');
  doc.setFillColor(217, 119, 6);
  doc.rect(margin, y, 4, 24, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text('Grocery Buddy ZA - Meal Plan', margin + 8, y + 8.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(212, 212, 216);
  doc.text(
    sanitizePdfText(
      `Generated ${summary.generatedAtLabel} | ${summary.totalDays} day(s) | ${summary.totalMeals} meal(s)`
    ),
    margin + 8,
    y + 15.5
  );
  y += 30;

  // Title & summary
  doc.setTextColor(24, 24, 27);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  const titleLines = doc.splitTextToSize(summary.title, contentW);
  doc.text(titleLines, margin, y);
  y += titleLines.length * 5.5 + 2;

  if (summary.summary) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(63, 63, 70);
    const sumLines = doc.splitTextToSize(summary.summary, contentW);
    doc.text(sumLines, margin, y);
    y += sumLines.length * 4.5 + 2;
  }

  if (summary.savingsNote) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(4, 120, 87);
    const savLines = doc.splitTextToSize(summary.savingsNote, contentW);
    doc.text(savLines, margin, y);
    y += savLines.length * 4.5 + 2;
  }

  if (summary.buddyReply) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8.5);
    doc.setTextColor(82, 82, 91);
    const tipLines = doc.splitTextToSize(`Tip: ${summary.buddyReply}`, contentW);
    doc.text(tipLines, margin, y);
    y += tipLines.length * 4.2 + 3;
  }

  // Daily breakdown
  for (const day of plan.days) {
    ensureSpace(22);
    doc.setFillColor(244, 244, 245);
    doc.roundedRect(margin, y, contentW, 8, 2, 2, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(24, 24, 27);
    doc.text(sanitizePdfText(day.dayLabel), margin + 3, y + 5.5);
    y += 11;

    for (const meal of day.meals) {
      ensureSpace(26);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(194, 65, 12);
      doc.text(
        sanitizePdfText(`${meal.slot} (${meal.prepMinutes} min)`),
        margin + 2,
        y
      );
      y += 4.5;

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10.5);
      doc.setTextColor(24, 24, 27);
      const mealTitleLines = doc.splitTextToSize(sanitizePdfText(meal.title), contentW - 4);
      doc.text(mealTitleLines, margin + 2, y);
      y += mealTitleLines.length * 4.8;

      if (meal.description) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.8);
        doc.setTextColor(63, 63, 70);
        const descLines = doc.splitTextToSize(sanitizePdfText(meal.description), contentW - 4);
        ensureSpace(descLines.length * 4.2 + 4);
        doc.text(descLines, margin + 2, y);
        y += descLines.length * 4.2 + 1.5;
      }

      if (meal.pantryIngredientsUsed.length > 0) {
        const pantryText = sanitizePdfText(
          `From pantry: ${meal.pantryIngredientsUsed.join(', ')}`
        );
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.3);
        doc.setTextColor(4, 120, 87);
        const pantryLines = doc.splitTextToSize(pantryText, contentW - 4);
        ensureSpace(pantryLines.length * 4 + 3);
        doc.text(pantryLines, margin + 2, y);
        y += pantryLines.length * 4 + 1;
      }

      if (meal.missingIngredients.length > 0) {
        const missText = sanitizePdfText(
          `Top-up needed: ${meal.missingIngredients.join(', ')}`
        );
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.3);
        doc.setTextColor(146, 64, 14);
        const missLines = doc.splitTextToSize(missText, contentW - 4);
        ensureSpace(missLines.length * 4 + 3);
        doc.text(missLines, margin + 2, y);
        y += missLines.length * 4 + 1;
      }

      if (meal.steps.length > 0) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.2);
        doc.setTextColor(82, 82, 91);
        for (let i = 0; i < meal.steps.length; i++) {
          const stepText = sanitizePdfText(`${i + 1}. ${meal.steps[i]}`);
          const stepLines = doc.splitTextToSize(stepText, contentW - 7);
          ensureSpace(stepLines.length * 3.9 + 2);
          doc.text(stepLines, margin + 4, y);
          y += stepLines.length * 3.9 + 0.8;
        }
      }

      y += 3.5;
    }
  }

  // Consolidated Top-up Shopping List
  if (plan.consolidatedShoppingList.length > 0) {
    ensureSpace(20);
    doc.setFillColor(236, 253, 245);
    doc.roundedRect(margin, y, contentW, 8, 2, 2, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(6, 95, 70);
    doc.text(
      `Missing Top-Up Items (${plan.consolidatedShoppingList.length})`,
      margin + 3,
      y + 5.5
    );
    y += 11;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.8);
    doc.setTextColor(24, 24, 27);
    for (const entry of plan.consolidatedShoppingList) {
      const rowText = sanitizePdfText(
        `[ ] ${entry.item}${entry.reason ? ` - ${entry.reason}` : ''}`
      );
      const rowLines = doc.splitTextToSize(rowText, contentW - 4);
      ensureSpace(rowLines.length * 4.2 + 2);
      doc.text(rowLines, margin + 2, y);
      y += rowLines.length * 4.2 + 1;
    }
  }

  // Footer note on final page
  const pageCount = doc.getNumberOfPages();
  for (let p = 1; p <= pageCount; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(113, 113, 122);
    doc.text(
      'Grocery Buddy ZA | Prices vary by store and province',
      margin,
      pageH - 8
    );
    doc.text(`Page ${p} of ${pageCount}`, pageW - margin, pageH - 8, {
      align: 'right',
    });
  }

  return {doc, summary};
}

export function buildMealPlanPdfBlob(
  plan: MealPlanResult,
  options?: {now?: Date}
): Blob {
  const {doc} = buildMealPlanPdfDocument(plan, options);
  return doc.output('blob');
}

export function downloadMealPlanPdf(
  plan: MealPlanResult,
  options?: {now?: Date}
): string {
  const {doc, summary} = buildMealPlanPdfDocument(plan, options);
  doc.save(summary.fileName);
  return summary.fileName;
}
