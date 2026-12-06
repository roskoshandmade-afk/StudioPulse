import { jsPDF } from 'jspdf';
import { CommercialProposal, StudioBrandSettings } from '../types';
import { formatCurrency, formatDate } from './calculations';
import {
  downloadPdfDocument,
  drawStudioBrandLogoPdf,
  registerCyrillicFonts,
  sanitizePdfFileName,
} from './pdfCore';
import {
  getBrandContacts,
  getDisplayStudioName,
  resolveBrandSettings,
} from './rolesAndBrand';
import {
  calculateProposalFinancials,
  DEFAULT_BONUS_TEXT,
  DEFAULT_HANDOVER_ITEMS,
  DEFAULT_OUTSIDE_PROJECT_ITEMS,
  DEFAULT_WHATS_MORE_ITEMS,
  PROPOSAL_TARIFFS,
} from './proposals';
import { stripServiceWordsForClientDoc } from './studioTemplates';

/**
 * Strips internal tags and em-dashes, and replaces breakable spaces before currency/unit
 * symbols and inside digit groups with non-breaking spaces (\u00A0) so PDF lines stay
 * clean and never orphan ₽, м², %, дн., or нед. on mobile screens.
 */
function sanitizePdfText(raw: string): string {
  return stripServiceWordsForClientDoc(raw || '')
    .replace(/(\d)\s+(?=\d{3}\b)/g, '$1\u00A0')
    .replace(/(\d)\s+(₽|м²|%|раб\.\s*дн\.|дн\.|нед\.)/g, (_, num, unit) => {
      return `${num}\u00A0${String(unit).replace(/\s+/g, '\u00A0')}`;
    });
}

/**
 * Generates and downloads a mobile-friendly A4 branded `.pdf` for a CommercialProposal
 * using embedded Cyrillic fonts, White-Label studio branding, atomic number/unit formatting,
 * colored discount callout (only when discount > 0), 3 measurement modes, stage work details,
 * and strict zero-blank-trailing-page pagination.
 */
export async function exportProposalPdf(
  proposal: CommercialProposal,
  brandSettings?: StudioBrandSettings
): Promise<void> {
  const brand = resolveBrandSettings(brandSettings);
  const displayStudioName = getDisplayStudioName(brand);
  const brandContacts = getBrandContacts(brand);
  const fin = calculateProposalFinancials(proposal);
  const tariff = PROPOSAL_TARIFFS[proposal.tariffKey] || PROPOSAL_TARIFFS.full;
  const isTwoStage = proposal.paymentTemplate === '2-stage-50-50';

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  await registerCyrillicFonts(doc);

  const pageWidth = 210;
  const pageHeight = 297;
  const marginX = 15;
  const contentW = pageWidth - marginX * 2; // 180mm
  const bottomLimit = pageHeight - 19;

  let y = 14;

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > bottomLimit) {
      doc.addPage();
      y = 17;
      doc.setDrawColor(215, 232, 238);
      doc.setLineWidth(0.25);
      doc.line(marginX, 11.5, marginX + contentW, 11.5);
    }
  };

  const drawSectionHeader = (title: string, minFollowingMm = 14) => {
    ensureSpace(10 + minFollowingMm);
    doc.setFont('ArchSans', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(15, 41, 54);
    doc.text(sanitizePdfText(title).toUpperCase(), marginX, y);
    y += 2.6;
    doc.setDrawColor(13, 148, 136);
    doc.setLineWidth(0.55);
    doc.line(marginX, y, marginX + contentW, y);
    y += 6;
  };

  const drawBulletList = (items: string[]) => {
    const clean = items.map((s) => sanitizePdfText(s)).filter(Boolean);
    if (!clean.length) return;
    doc.setFont('ArchSans', 'normal');
    doc.setFontSize(9.8);
    for (let i = 0; i < clean.length; i++) {
      const item = clean[i];
      const lines = doc.splitTextToSize(item, contentW - 7.5) as string[];
      const blockH = Math.max(5.6, lines.length * 4.6 + 1.6);
      ensureSpace(blockH);
      doc.setFillColor(13, 148, 136);
      doc.circle(marginX + 2.1, y - 1.2, 0.85, 'F');
      doc.setFont('ArchSans', 'normal');
      doc.setFontSize(9.8);
      doc.setTextColor(26, 48, 60);
      doc.text(lines, marginX + 6, y);
      y += blockH;
    }
    y += 2.8;
  };

  // =========================================================================
  // 1. HEADER WITH WHITE-LABEL STUDIO BRAND LOGO
  // =========================================================================
  await drawStudioBrandLogoPdf(doc, marginX, y, 58, 15, brand);

  doc.setFont('ArchSans', 'bold');
  doc.setFontSize(12.5);
  doc.setTextColor(15, 41, 54);
  doc.text('КОММЕРЧЕСКОЕ ПРЕДЛОЖЕНИЕ', marginX + contentW, y + 5, { align: 'right' });

  doc.setFont('ArchMono', 'normal');
  doc.setFontSize(9.2);
  doc.setTextColor(76, 109, 124);
  doc.text(
    `${proposal.number}  ·  от ${formatDate(proposal.createdAt)}`,
    marginX + contentW,
    y + 10.5,
    { align: 'right' }
  );

  if (brandContacts) {
    doc.setFont('ArchSans', 'normal');
    doc.setFontSize(8.4);
    doc.setTextColor(96, 126, 140);
    const shortContacts = (doc.splitTextToSize(sanitizePdfText(brandContacts), 92) as string[])[0] || '';
    if (shortContacts) {
      doc.text(shortContacts, marginX + contentW, y + 15.2, { align: 'right' });
    }
  }

  y += 19.5;
  doc.setDrawColor(13, 148, 136);
  doc.setLineWidth(0.65);
  doc.line(marginX, y, marginX + contentW, y);
  y += 7;

  // =========================================================================
  // 2. OBJECT & CLIENT PASSPORT CARD (DYNAMIC HEIGHT, EMPTY FIELDS HIDDEN)
  // =========================================================================
  const cleanObjectName = sanitizePdfText(proposal.objectName || '');
  const cleanClientName = sanitizePdfText(proposal.clientName || '');
  const cleanWorkStart = sanitizePdfText(proposal.workStartLabel || '');
  const cleanSelectionFormat = sanitizePdfText(proposal.selectionFormatNote || '');
  const cleanAvgDuration = sanitizePdfText(proposal.averageDurationLabel || '');
  const cleanFullDuration = sanitizePdfText(fin.effectiveDurationLabel || '');
  const objTitle = cleanObjectName || sanitizePdfText(tariff.title);

  const subtitleParts = [
    sanitizePdfText(proposal.objectType || ''),
    proposal.city.trim() ? `г.\u00A0${sanitizePdfText(proposal.city)}` : '',
    fin.safeAreaSqm > 0 ? `Площадь:\u00A0${fin.safeAreaSqm}\u00A0м²` : '',
  ].filter(Boolean);

  const clientParts = [
    cleanClientName ? `Клиент: ${cleanClientName}` : '',
    sanitizePdfText(proposal.clientContact || ''),
  ].filter(Boolean);

  const leftColW = contentW - 64;
  const rightColW = 55;

  doc.setFont('ArchSans', 'bold');
  doc.setFontSize(13);
  const titleLines = (doc.splitTextToSize(objTitle, leftColW) as string[]).slice(0, 2);

  doc.setFont('ArchSans', 'normal');
  doc.setFontSize(9.4);
  const subtitleLines = subtitleParts.length
    ? (doc.splitTextToSize(subtitleParts.join('  ·  '), leftColW) as string[]).slice(0, 2)
    : [];
  const clientLines = clientParts.length
    ? (doc.splitTextToSize(clientParts.join('  ·  '), leftColW) as string[]).slice(0, 2)
    : [];

  doc.setFontSize(8.8);
  const workStartLines = cleanWorkStart
    ? (doc.splitTextToSize(`Старт работы: ${cleanWorkStart}`, leftColW) as string[]).slice(0, 2)
    : [];
  const selectionLines = cleanSelectionFormat
    ? (doc.splitTextToSize(`Подбор: ${cleanSelectionFormat}`, leftColW) as string[]).slice(0, 2)
    : [];

  let leftBlockH = 4.5 + titleLines.length * 5.2;
  if (subtitleLines.length) leftBlockH += 1.4 + subtitleLines.length * 4.4;
  if (clientLines.length) leftBlockH += 1.4 + clientLines.length * 4.4;
  if (workStartLines.length) leftBlockH += 1.6 + workStartLines.length * 4.2;
  if (selectionLines.length) leftBlockH += 1.2 + selectionLines.length * 4.2;
  leftBlockH += 3.5;

  doc.setFont('ArchSans', 'bold');
  doc.setFontSize(10.5);
  const primaryDurText = cleanAvgDuration || cleanFullDuration;
  const primaryDurLines = (doc.splitTextToSize(primaryDurText, rightColW) as string[]).slice(0, 2);

  doc.setFont('ArchSans', 'normal');
  doc.setFontSize(8.5);
  const secondaryDurLines =
    cleanAvgDuration && cleanFullDuration && cleanFullDuration !== cleanAvgDuration
      ? (doc.splitTextToSize(`Полный срок: ${cleanFullDuration}`, rightColW) as string[]).slice(0, 2)
      : [];

  let rightBlockH = 4.5 + 4.2 + primaryDurLines.length * 4.8;
  if (secondaryDurLines.length) rightBlockH += 1.2 + secondaryDurLines.length * 4;
  rightBlockH += 5.4 + 3.5;

  const passportH = Math.max(22.5, leftBlockH, rightBlockH);
  ensureSpace(passportH + 6);

  doc.setFillColor(244, 250, 252);
  doc.setDrawColor(200, 228, 236);
  doc.setLineWidth(0.32);
  doc.roundedRect(marginX, y, contentW, passportH, 2.5, 2.5, 'FD');

  // Render Left Column
  let ly = y + 7.5;
  doc.setFont('ArchSans', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(15, 41, 54);
  doc.text(titleLines, marginX + 4.5, ly);
  ly += titleLines.length * 5.2;

  doc.setFont('ArchSans', 'normal');
  doc.setFontSize(9.4);
  doc.setTextColor(76, 109, 124);
  if (subtitleLines.length) {
    ly += 1.4;
    doc.text(subtitleLines, marginX + 4.5, ly);
    ly += subtitleLines.length * 4.4;
  }
  if (clientLines.length) {
    ly += 1.4;
    doc.text(clientLines, marginX + 4.5, ly);
    ly += clientLines.length * 4.4;
  }

  doc.setFontSize(8.8);
  if (workStartLines.length) {
    ly += 1.6;
    doc.setTextColor(26, 48, 60);
    doc.text(workStartLines, marginX + 4.5, ly);
    ly += workStartLines.length * 4.2;
  }
  if (selectionLines.length) {
    ly += 1.2;
    doc.setTextColor(15, 118, 110);
    doc.text(selectionLines, marginX + 4.5, ly);
  }

  // Render Right Column
  let ry = y + 6.8;
  doc.setFont('ArchSans', 'normal');
  doc.setFontSize(8.4);
  doc.setTextColor(76, 109, 124);
  doc.text(cleanAvgDuration ? 'Средний срок' : 'Срок выполнения', marginX + contentW - 4.5, ry, {
    align: 'right',
  });
  ry += 5;

  doc.setFont('ArchSans', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(13, 148, 136);
  doc.text(primaryDurLines, marginX + contentW - 4.5, ry, { align: 'right' });
  ry += primaryDurLines.length * 4.6;

  if (secondaryDurLines.length) {
    ry += 1;
    doc.setFont('ArchSans', 'normal');
    doc.setFontSize(8.4);
    doc.setTextColor(76, 109, 124);
    doc.text(secondaryDurLines, marginX + contentW - 4.5, ry, { align: 'right' });
    ry += secondaryDurLines.length * 4;
  }

  doc.setFont('ArchSans', 'normal');
  doc.setFontSize(8.6);
  doc.setTextColor(76, 109, 124);
  doc.text(`Оплата: ${fin.stageShareSummary}`, marginX + contentW - 4.5, y + passportH - 4.2, {
    align: 'right',
  });

  y += passportH + 7;

  // =========================================================================
  // 3. FINANCIAL SUMMARY, COST TABLE & COLORED DISCOUNT CALLOUT
  // =========================================================================
  drawSectionHeader(`Стоимость: ${tariff.title}`, 28);

  const costRows: Array<{ label: string; value: string }> = [
    {
      label: sanitizePdfText(
        `${tariff.title} (${fin.safeAreaSqm}\u00A0м² × ${formatCurrency(fin.ratePerSqm)}/м²)`
      ),
      value: formatCurrency(fin.baseDesignTotal),
    },
  ];

  for (const opt of (proposal.extraOptions || []).filter((o) => o.enabled)) {
    costRows.push({
      label: sanitizePdfText(`Доп. опция: ${opt.title}`),
      value: `+${formatCurrency(opt.price)}`,
    });
  }

  for (const row of costRows) {
    doc.setFont('ArchSans', 'normal');
    doc.setFontSize(10);
    const labelLines = doc.splitTextToSize(row.label, contentW - 44) as string[];
    const rowH = Math.max(8, labelLines.length * 4.8 + 3);
    ensureSpace(rowH);

    doc.setTextColor(26, 48, 60);
    doc.text(labelLines, marginX + 2.5, y + 0.5);

    doc.setFont('ArchMono', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(15, 41, 54);
    doc.text(row.value, marginX + contentW - 2.5, y + 0.5, { align: 'right' });

    y += rowH;
    doc.setDrawColor(232, 242, 246);
    doc.setLineWidth(0.22);
    doc.line(marginX, y - 2.2, marginX + contentW, y - 2.2);
  }

  const areaFormulaSuffix =
    fin.safeAreaSqm > 0
      ? ` (${fin.safeAreaSqm}\u00A0м² × ${formatCurrency(fin.effectiveRatePerSqm)}/м²)`
      : '';

  if (fin.discountAmount > 0) {
    // COLORED DISCOUNT CALLOUT CARD (SHOWN STRICTLY WHEN DISCOUNT > 0)
    const cardH = 26;
    ensureSpace(cardH + 4);
    y += 2;

    doc.setFillColor(236, 253, 245);
    doc.setDrawColor(13, 148, 136);
    doc.setLineWidth(0.45);
    doc.roundedRect(marginX, y, contentW, cardH, 2.5, 2.5, 'FD');

    // Left emerald accent bar
    doc.setFillColor(13, 148, 136);
    doc.rect(marginX, y, 2.4, cardH, 'F');

    doc.setFont('ArchSans', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(15, 118, 110);
    doc.text('ПЕРСОНАЛЬНОЕ ПРЕДЛОЖЕНИЕ СО СКИДКОЙ', marginX + 6, y + 6.5);

    const col1X = marginX + 6;
    const col2X = marginX + 64;
    const col3X = marginX + contentW - 5;

    // Column 1: Before discount (with strikethrough)
    doc.setFont('ArchSans', 'normal');
    doc.setFontSize(8.6);
    doc.setTextColor(84, 117, 133);
    doc.text('Сумма до скидки', col1X, y + 13.5);

    const beforeStr = formatCurrency(fin.subtotalBeforeDiscount);
    doc.setFont('ArchMono', 'normal');
    doc.setFontSize(11);
    doc.setTextColor(100, 116, 139);
    doc.text(beforeStr, col1X, y + 20.5);
    const beforeW = doc.getTextWidth(beforeStr);
    doc.setDrawColor(100, 116, 139);
    doc.setLineWidth(0.35);
    doc.line(col1X, y + 19.3, col1X + beforeW, y + 19.3);

    // Column 2: Discount value
    doc.setFont('ArchSans', 'normal');
    doc.setFontSize(8.6);
    doc.setTextColor(15, 118, 110);
    doc.text(`Скидка (${fin.discountEffectivePercent.toFixed(1)}%)`, col2X, y + 13.5);

    doc.setFont('ArchMono', 'bold');
    doc.setFontSize(11.5);
    doc.setTextColor(5, 150, 105);
    doc.text(`−${formatCurrency(fin.discountAmount)}`, col2X, y + 20.5);

    // Column 3: Final total with discounted rate formula (метраж × цена со скидкой)
    doc.setFont('ArchSans', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(15, 41, 54);
    doc.text(
      sanitizePdfText(`Итого${areaFormulaSuffix}`),
      col3X,
      y + 13.5,
      { align: 'right' }
    );

    doc.setFont('ArchMono', 'bold');
    doc.setFontSize(13);
    doc.setTextColor(13, 148, 136);
    doc.text(formatCurrency(fin.finalTotal), col3X, y + 21, { align: 'right' });

    y += cardH + 7;
  } else {
    // CLEAN TOTAL BAR (NO DISCOUNT BLOCK WHEN DISCOUNT === 0)
    const barH = 11.5;
    ensureSpace(barH + 4);
    y += 1.5;

    doc.setFillColor(240, 253, 250);
    doc.setDrawColor(180, 232, 224);
    doc.setLineWidth(0.3);
    doc.roundedRect(marginX, y, contentW, barH, 2, 2, 'FD');

    doc.setFont('ArchSans', 'bold');
    doc.setFontSize(10.4);
    doc.setTextColor(15, 41, 54);
    doc.text(
      sanitizePdfText(`Итого по проекту${areaFormulaSuffix}`),
      marginX + 4,
      y + 7.2
    );

    doc.setFont('ArchMono', 'bold');
    doc.setFontSize(12.2);
    doc.setTextColor(13, 148, 136);
    doc.text(formatCurrency(fin.finalTotal), marginX + contentW - 4, y + 7.4, { align: 'right' });

    y += barH + 7;
  }

  // =========================================================================
  // 4. PAYMENT STAGES SCHEDULE + MEASUREMENTS MODE
  // =========================================================================
  drawSectionHeader(
    `Порядок оплаты: ${fin.stages.length} этапа (${fin.stageShareSummary})`,
    22
  );

  // Mode 2 ('paid_green'): Green highlight card for already-paid measurements
  if (fin.measurementMode === 'paid_green' && fin.measurementPaidAmount > 0) {
    const paidBoxH = 11;
    ensureSpace(paidBoxH + 3);
    doc.setFillColor(236, 253, 245);
    doc.setDrawColor(16, 185, 129);
    doc.setLineWidth(0.38);
    doc.roundedRect(marginX, y - 2, contentW, paidBoxH, 2, 2, 'FD');

    doc.setFont('ArchSans', 'bold');
    doc.setFontSize(9.8);
    doc.setTextColor(6, 95, 70);
    doc.text(
      sanitizePdfText(
        `Замеры оплачены · срок ${fin.measurementDurationFormatted} (входит в 1 этап)`
      ),
      marginX + 4,
      y + 4.8
    );

    doc.setFont('ArchMono', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(4, 120, 87);
    doc.text(formatCurrency(fin.measurementPaidAmount), marginX + contentW - 4, y + 4.8, {
      align: 'right',
    });

    y += paidBoxH + 3.5;
  }

  for (const st of fin.stages) {
    const cleanTitle = sanitizePdfText(st.title);
    const detailText = st.detail ? sanitizePdfText(st.detail) : '';
    const noteText = st.note ? sanitizePdfText(st.note) : '';

    doc.setFont('ArchSans', 'bold');
    doc.setFontSize(10);
    const titleLines = doc.splitTextToSize(cleanTitle, 108) as string[];

    doc.setFont('ArchSans', 'normal');
    doc.setFontSize(8.6);
    const detailLines = detailText ? (doc.splitTextToSize(detailText, 114) as string[]) : [];
    const noteLines = noteText ? (doc.splitTextToSize(noteText, 114) as string[]) : [];

    let textH = titleLines.length * 4.7;
    if (detailLines.length > 0) textH += detailLines.length * 4.0 + 1.3;
    if (noteLines.length > 0) textH += noteLines.length * 4.0 + 1.3;
    const rowH = Math.max(10, textH + 3.8);
    ensureSpace(rowH + 1);

    // Share % pill
    doc.setFillColor(240, 253, 250);
    doc.setDrawColor(153, 230, 220);
    doc.setLineWidth(0.25);
    doc.roundedRect(marginX, y - 3.6, 13.5, 5.8, 1.4, 1.4, 'FD');
    doc.setFont('ArchMono', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(13, 148, 136);
    doc.text(`${st.sharePercent}%`, marginX + 6.75, y + 0.3, { align: 'center' });

    // Stage title
    let curY = y + 0.3;
    doc.setFont('ArchSans', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(15, 41, 54);
    doc.text(titleLines, marginX + 16, curY);
    curY += titleLines.length * 4.7;

    // Optional stage work details
    if (detailLines.length > 0) {
      curY += 1.0;
      doc.setFont('ArchSans', 'normal');
      doc.setFontSize(8.6);
      doc.setTextColor(76, 109, 124);
      doc.text(detailLines, marginX + 16, curY);
      curY += detailLines.length * 4.0;
    }

    // Optional measurement note
    if (noteLines.length > 0) {
      curY += 1.0;
      doc.setFont('ArchSans', 'normal');
      doc.setFontSize(8.6);
      doc.setTextColor(13, 148, 136);
      doc.text(noteLines, marginX + 16, curY);
    }

    // Duration with unit (atomic NBSP; ~ prefix on 3-stage preset)
    const stageDurDisplay = !isTwoStage ? `~${st.durationFormatted}` : st.durationFormatted;
    doc.setFont('ArchMono', 'normal');
    doc.setFontSize(9.2);
    doc.setTextColor(76, 109, 124);
    doc.text(stageDurDisplay, marginX + 146, y + 0.3, { align: 'right' });

    // Payable amount (atomic NBSP)
    doc.setFont('ArchMono', 'bold');
    doc.setFontSize(10.8);
    doc.setTextColor(15, 41, 54);
    doc.text(formatCurrency(st.payableAmount), marginX + contentW - 1, y + 0.3, {
      align: 'right',
    });

    y += rowH;
    doc.setDrawColor(232, 242, 246);
    doc.setLineWidth(0.22);
    doc.line(marginX, y - 2.2, marginX + contentW, y - 2.2);
  }
  y += 4;

  // =========================================================================
  // 5. PROJECT SCOPE SECTIONS
  // =========================================================================
  const cleanDeliverables = (proposal.deliverables || []).filter((s) => s.trim());
  if (cleanDeliverables.length > 0) {
    drawSectionHeader(isTwoStage ? 'В проект войдёт' : 'В проектную часть войдёт', 14);
    drawBulletList(cleanDeliverables);
  }

  if (isTwoStage) {
    const whatsMore = (
      Array.isArray(proposal.whatsMoreItems)
        ? proposal.whatsMoreItems
        : DEFAULT_WHATS_MORE_ITEMS
    ).filter((s) => s.trim());
    if (whatsMore.length > 0) {
      drawSectionHeader('Что ещё', 14);
      drawBulletList(whatsMore);
    }

    const bonus = sanitizePdfText(
      typeof proposal.bonusText === 'string' ? proposal.bonusText : DEFAULT_BONUS_TEXT
    );
    if (bonus) {
      doc.setFont('ArchSans', 'normal');
      doc.setFontSize(9.8);
      const bonusLines = doc.splitTextToSize(bonus, contentW - 10) as string[];
      const boxH = Math.max(17, bonusLines.length * 4.8 + 11);
      ensureSpace(boxH + 3);
      doc.setFillColor(240, 253, 250);
      doc.setDrawColor(13, 148, 136);
      doc.setLineWidth(0.4);
      doc.roundedRect(marginX, y, contentW, boxH, 2.5, 2.5, 'FD');

      doc.setFont('ArchSans', 'bold');
      doc.setFontSize(10.5);
      doc.setTextColor(13, 148, 136);
      doc.text('БОНУС', marginX + 5, y + 6.5);

      doc.setFont('ArchSans', 'normal');
      doc.setFontSize(9.8);
      doc.setTextColor(15, 41, 54);
      doc.text(bonusLines, marginX + 5, y + 12.2);
      y += boxH + 6;
    }
  } else {
    const outside = (
      Array.isArray(proposal.outsideProjectItems)
        ? proposal.outsideProjectItems
        : DEFAULT_OUTSIDE_PROJECT_ITEMS
    ).filter((s) => s.trim());
    if (outside.length > 0) {
      drawSectionHeader('Вне проекта', 14);
      drawBulletList(outside);
    }
  }

  // =========================================================================
  // 6. DESIGN ALBUM COMPOSITION & HANDOVER
  // =========================================================================
  const handover = (
    Array.isArray(proposal.handoverItems)
      ? proposal.handoverItems
      : DEFAULT_HANDOVER_ITEMS
  ).filter((s) => s.trim());
  if (handover.length > 0) {
    drawSectionHeader('Состав альбома дизайн-проекта (что вы получаете на руки)', 14);
    drawBulletList(handover);
  }

  const trimmedNotes = sanitizePdfText(proposal.extraNotes || '');
  if (trimmedNotes) {
    doc.setFont('ArchSans', 'normal');
    doc.setFontSize(9.5);
    const noteLines = doc.splitTextToSize(trimmedNotes, contentW - 6) as string[];
    const noteH = noteLines.length * 4.7 + 4;
    ensureSpace(noteH);
    doc.setTextColor(76, 109, 124);
    doc.text(noteLines, marginX, y);
    y += noteH;
  }

  // Optional Signature Block (strictly OFF by default)
  if (proposal.showSignatureBlock) {
    ensureSpace(24);
    y += 4;
    const colW = (contentW - 14) / 2;
    doc.setFont('ArchSans', 'bold');
    doc.setFontSize(9.8);
    doc.setTextColor(15, 41, 54);
    doc.text(sanitizePdfText(displayStudioName), marginX, y);
    doc.text(cleanClientName || 'Клиент', marginX + colW + 14, y);

    doc.setDrawColor(148, 180, 194);
    doc.setLineWidth(0.35);
    doc.line(marginX, y + 11, marginX + colW, y + 11);
    doc.line(marginX + colW + 14, y + 11, marginX + contentW, y + 11);

    doc.setFont('ArchSans', 'normal');
    doc.setFontSize(8.2);
    doc.setTextColor(122, 154, 168);
    doc.text('Подпись / дата', marginX, y + 15.2);
    doc.text('Подпись / дата', marginX + colW + 14, y + 15.2);
  }

  // =========================================================================
  // 7. FOOTER ON EVERY PAGE (DRAWN DIRECTLY ON EXISTING PAGES — NEVER ADDS BLANK PAGE)
  // =========================================================================
  const totalPages = doc.getNumberOfPages();
  const brandSignature = [displayStudioName, brand.studioTagline]
    .map((s) => sanitizePdfText(s || ''))
    .filter(Boolean)
    .join(' · ');
  const contactLine = [
    brandSignature,
    sanitizePdfText(brandContacts || ''),
    sanitizePdfText(proposal.studioPhone || ''),
    sanitizePdfText(proposal.studioEmail || ''),
  ]
    .filter(Boolean)
    .join('  ·  ');

  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    const footerY = pageHeight - 9.5;
    doc.setDrawColor(215, 232, 238);
    doc.setLineWidth(0.25);
    doc.line(marginX, footerY - 4.2, marginX + contentW, footerY - 4.2);

    doc.setFont('ArchSans', 'normal');
    doc.setFontSize(8.4);
    doc.setTextColor(76, 109, 124);
    const fittedContact =
      (doc.splitTextToSize(contactLine, contentW - 26) as string[])[0] || contactLine;
    doc.text(fittedContact, marginX, footerY);

    doc.setFont('ArchMono', 'normal');
    doc.setFontSize(8.4);
    doc.text(`Стр. ${p} / ${totalPages}`, marginX + contentW, footerY, { align: 'right' });
  }

  const safeBrand = sanitizePdfFileName(displayStudioName, 'StudioPulse');
  const safeObj = sanitizePdfFileName(cleanObjectName || proposal.number, 'KP');
  const fileName = `${safeBrand}_${sanitizePdfFileName(proposal.number, 'KP')}_${safeObj}.pdf`;
  downloadPdfDocument(doc, fileName);
}
