import {jsPDF} from 'jspdf';
import {formatZar} from './format';
import {
  buildOrderPdfSummary,
  buildOrderShareText,
  sanitizePdfText,
  type BuildOrderPdfOptions,
  type BuildOrderShareTextOptions,
  type OrderPdfCustomItem,
  type OrderPdfLineItem,
  type OrderPdfStoreSection,
  type OrderPdfSummary,
} from './orderShareText';

export {
  buildOrderPdfSummary,
  buildOrderShareText,
  sanitizePdfText,
  type BuildOrderPdfOptions,
  type BuildOrderShareTextOptions,
  type OrderPdfCustomItem,
  type OrderPdfLineItem,
  type OrderPdfStoreSection,
  type OrderPdfSummary,
};

export interface RenderOrderPdfOptions {
  includePrices?: boolean;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return [158, 11, 56];
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}



export function generateOrderPdfDocument(
  summary: OrderPdfSummary,
  options: RenderOrderPdfOptions = {}
): jsPDF {
  const includePrices = options.includePrices ?? true;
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

  const drawTopHeader = (isContinuation: boolean) => {
    if (!isContinuation) {
      // Brand gradient-inspired header band (#9E0B38 + #005AA9 accent bar)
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
      doc.text(
        includePrices
          ? 'Shopping List & Order Summary'
          : 'Printable Shopping Checklist',
        margin,
        18
      );

      doc.setFontSize(8.5);
      doc.text(
        sanitizePdfText(`Date: ${summary.generatedAtLabel}`),
        pageWidth - margin,
        11,
        {align: 'right'}
      );
      doc.text(
        sanitizePdfText(`Specials updated: ${summary.catalogueUpdatedLabel}`),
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
      doc.text('Grocery Buddy ZA - Order Summary (continued)', margin, 6.6);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.text(
        sanitizePdfText(summary.generatedAtLabel),
        pageWidth - margin,
        6.6,
        {align: 'right'}
      );
      y = 16;
    }
  };

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > bottomLimit) {
      doc.addPage();
      drawTopHeader(true);
    }
  };

  const drawCheckbox = (x: number, boxY: number, checked: boolean) => {
    doc.setLineWidth(0.35);
    if (checked) {
      doc.setFillColor(4, 120, 87);
      doc.setDrawColor(4, 120, 87);
      doc.roundedRect(x, boxY, 3.8, 3.8, 0.7, 0.7, 'FD');
      doc.setDrawColor(255, 255, 255);
      doc.setLineWidth(0.5);
      doc.line(x + 0.85, boxY + 2.0, x + 1.6, boxY + 2.75);
      doc.line(x + 1.6, boxY + 2.75, x + 3.0, boxY + 1.05);
    } else {
      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(161, 161, 170);
      doc.roundedRect(x, boxY, 3.8, 3.8, 0.7, 0.7, 'FD');
    }
  };

  drawTopHeader(false);

  // KPI Summary Card
  doc.setFillColor(247, 247, 248);
  doc.setDrawColor(228, 228, 233);
  doc.setLineWidth(0.3);
  doc.roundedRect(margin, y, contentWidth, 18, 2.5, 2.5, 'FD');

  const cols = includePrices ? 4 : 2;
  const colW = contentWidth / cols;
  const stats: Array<{label: string; value: string; accent?: [number, number, number]}> = [
    {
      label: 'ITEMS IN LIST',
      value: `${summary.totalItems} item${summary.totalItems === 1 ? '' : 's'} (${summary.totalUnits} qty)`,
    },
  ];
  if (includePrices) {
    stats.push(
      {
        label: 'ESTIMATED TOTAL',
        value: formatZar(summary.totalCost),
      },
      {
        label: 'EST. SPECIALS SAVED',
        value: formatZar(summary.estimatedSaved),
        accent: [4, 120, 87],
      },
      {
        label: summary.budget > 0 ? 'BUDGET TARGET' : 'STORES',
        value:
          summary.budget > 0
            ? formatZar(summary.budget)
            : `${summary.stores.length} store${summary.stores.length === 1 ? '' : 's'}`,
      }
    );
  } else {
    stats.push({
      label: 'STORES',
      value: `${summary.stores.length} store${summary.stores.length === 1 ? '' : 's'}`,
    });
  }

  stats.forEach((stat, idx) => {
    const sx = margin + idx * colW + 4;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(113, 113, 122);
    doc.text(stat.label, sx, y + 6.2);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    if (stat.accent) {
      doc.setTextColor(stat.accent[0], stat.accent[1], stat.accent[2]);
    } else {
      doc.setTextColor(24, 24, 27);
    }
    doc.text(sanitizePdfText(stat.value), sx, y + 13);
  });

  y += 23;

  // Store-grouped sections
  for (const section of summary.stores) {
    ensureSpace(18);

    const [sr, sg, sb] = hexToRgb(section.color);
    doc.setFillColor(sr, sg, sb);
    doc.rect(margin, y, 2.2, 8.5, 'F');
    doc.setFillColor(244, 244, 246);
    doc.rect(margin + 2.2, y, contentWidth - 2.2, 8.5, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(24, 24, 27);
    doc.text(
      sanitizePdfText(
        `${section.label} (${section.items.length})${section.onlineOnly ? ' - Online only' : ''}`
      ),
      margin + 5,
      y + 5.7
    );

    if (includePrices) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.text(
        sanitizePdfText(
          `${formatZar(section.subtotal)}${section.onlineOnly ? ' (excludes delivery)' : ''}`
        ),
        pageWidth - margin - 3,
        y + 5.7,
        {align: 'right'}
      );
    }

    y += 10.5;

    // Column headers
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(113, 113, 122);
    doc.text('ITEM & DETAILS', margin + 7, y + 3);
    doc.text('QTY', includePrices ? pageWidth - margin - 34 : pageWidth - margin - 6, y + 3, {
      align: 'right',
    });
    if (includePrices) {
      doc.text('TOTAL', pageWidth - margin - 3, y + 3, {align: 'right'});
    }
    y += 4.5;
    doc.setDrawColor(228, 228, 233);
    doc.setLineWidth(0.25);
    doc.line(margin, y, pageWidth - margin, y);
    y += 1.5;

    for (const item of section.items) {
      const nameMaxWidth = includePrices ? contentWidth - 46 : contentWidth - 20;
      const cleanName = sanitizePdfText(item.name);
      doc.setFont('helvetica', item.checked ? 'normal' : 'bold');
      doc.setFontSize(9.2);
      const wrappedName: string[] = doc.splitTextToSize(cleanName, nameMaxWidth).slice(0, 2);

      const metaParts = [item.aisle];
      if (includePrices && !item.expired) {
        metaParts.push(`${formatZar(item.unitPriceEach)} ea`);
      }
      if (item.unitDisplay) {
        metaParts.push(item.unitDisplay);
      }
      if (item.promoNote) {
        metaParts.push(item.promoNote);
      }
      const metaLine = sanitizePdfText(metaParts.filter(Boolean).join(' - '));
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      const wrappedMeta: string[] = metaLine
        ? doc.splitTextToSize(metaLine, nameMaxWidth).slice(0, 1)
        : [];

      const rowHeight = Math.max(
        9.5,
        wrappedName.length * 4.2 + wrappedMeta.length * 3.5 + 3.2
      );
      ensureSpace(rowHeight + 1);

      drawCheckbox(margin + 1.2, y + 1.4, item.checked);

      doc.setFont('helvetica', item.checked ? 'normal' : 'bold');
      doc.setFontSize(9.2);
      if (item.checked) {
        doc.setTextColor(161, 161, 170);
      } else {
        doc.setTextColor(24, 24, 27);
      }
      wrappedName.forEach((line, idx) => {
        const lineY = y + 4.1 + idx * 4.2;
        doc.text(line, margin + 7.2, lineY);
        if (item.checked) {
          const textW = doc.getTextWidth(line);
          doc.setDrawColor(161, 161, 170);
          doc.setLineWidth(0.25);
          doc.line(margin + 7.2, lineY - 1.1, margin + 7.2 + textW, lineY - 1.1);
        }
      });

      if (wrappedMeta.length > 0) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.5);
        doc.setTextColor(113, 113, 122);
        doc.text(wrappedMeta[0], margin + 7.2, y + 4.1 + wrappedName.length * 4.2);
      }

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(63, 63, 70);
      doc.text(
        `x${item.qty}`,
        includePrices ? pageWidth - margin - 34 : pageWidth - margin - 6,
        y + 4.3,
        {align: 'right'}
      );

      if (includePrices) {
        doc.setFont('helvetica', item.expired ? 'normal' : 'bold');
        doc.setFontSize(item.expired ? 7.5 : 9.5);
        doc.setTextColor(item.expired ? 180 : 24, item.expired ? 83 : 24, item.expired ? 9 : 27);
        doc.text(
          sanitizePdfText(item.expired ? 'Ended' : formatZar(item.lineTotal)),
          pageWidth - margin - 3,
          y + 4.3,
          {align: 'right'}
        );
      }

      y += rowHeight;
      doc.setDrawColor(240, 240, 243);
      doc.setLineWidth(0.2);
      doc.line(margin + 7, y, pageWidth - margin, y);
      y += 1.2;
    }

    y += 4;
  }

  // Extra / Non-special items section
  if (summary.customItems.length > 0) {
    ensureSpace(16);
    doc.setFillColor(82, 82, 91);
    doc.rect(margin, y, 2.2, 8.5, 'F');
    doc.setFillColor(244, 244, 246);
    doc.rect(margin + 2.2, y, contentWidth - 2.2, 8.5, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(24, 24, 27);
    doc.text(
      `Extra / Non-special Items (${summary.customItems.length})`,
      margin + 5,
      y + 5.7
    );
    if (includePrices) {
      doc.setFontSize(10);
      doc.text(
        sanitizePdfText(formatZar(summary.customSubtotal)),
        pageWidth - margin - 3,
        y + 5.7,
        {align: 'right'}
      );
    }

    y += 10.5;

    for (const item of summary.customItems) {
      const nameMaxWidth = includePrices ? contentWidth - 46 : contentWidth - 20;
      doc.setFont('helvetica', item.checked ? 'normal' : 'bold');
      doc.setFontSize(9.2);
      const wrappedName: string[] = doc
        .splitTextToSize(sanitizePdfText(item.name), nameMaxWidth)
        .slice(0, 2);
      const rowHeight = Math.max(8.5, wrappedName.length * 4.2 + 3.2);
      ensureSpace(rowHeight + 1);

      drawCheckbox(margin + 1.2, y + 1.2, item.checked);

      doc.setTextColor(item.checked ? 161 : 24, item.checked ? 161 : 24, item.checked ? 170 : 27);
      wrappedName.forEach((line, idx) => {
        const lineY = y + 4 + idx * 4.2;
        doc.text(line, margin + 7.2, lineY);
        if (item.checked) {
          const textW = doc.getTextWidth(line);
          doc.setDrawColor(161, 161, 170);
          doc.setLineWidth(0.25);
          doc.line(margin + 7.2, lineY - 1.1, margin + 7.2 + textW, lineY - 1.1);
        }
      });

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(63, 63, 70);
      doc.text(
        `x${item.qty}`,
        includePrices ? pageWidth - margin - 34 : pageWidth - margin - 6,
        y + 4.2,
        {align: 'right'}
      );

      if (includePrices) {
        doc.setFontSize(9.5);
        doc.setTextColor(24, 24, 27);
        doc.text(
          sanitizePdfText(formatZar(item.lineTotal)),
          pageWidth - margin - 3,
          y + 4.2,
          {align: 'right'}
        );
      }

      y += rowHeight;
      doc.setDrawColor(240, 240, 243);
      doc.setLineWidth(0.2);
      doc.line(margin + 7, y, pageWidth - margin, y);
      y += 1.2;
    }

    y += 4;
  }

  // Grand total callout footer box
  if (includePrices) {
    ensureSpace(22);
    doc.setFillColor(255, 241, 244);
    doc.setDrawColor(254, 205, 216);
    doc.setLineWidth(0.35);
    doc.roundedRect(margin, y, contentWidth, 16, 2.5, 2.5, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(135, 9, 47);
    doc.text('Estimated Basket Total', margin + 4.5, y + 6.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(113, 113, 122);
    doc.text(
      sanitizePdfText(
        `Est. specials saved: ${formatZar(summary.estimatedSaved)} - Prices may differ in store`
      ),
      margin + 4.5,
      y + 12.2
    );

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13.5);
    doc.setTextColor(24, 24, 27);
    doc.text(
      sanitizePdfText(formatZar(summary.totalCost)),
      pageWidth - margin - 4.5,
      y + 10,
      {align: 'right'}
    );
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
      'Grocery Buddy ZA - Weekly SA Specials Comparison',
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

export function buildOrderPdfBlob(
  summary: OrderPdfSummary,
  options: RenderOrderPdfOptions = {}
): Blob {
  const doc = generateOrderPdfDocument(summary, options);
  return doc.output('blob');
}

export function downloadOrderPdf(
  summary: OrderPdfSummary,
  options: RenderOrderPdfOptions = {}
): void {
  const doc = generateOrderPdfDocument(summary, options);
  doc.save(summary.fileName);
}


