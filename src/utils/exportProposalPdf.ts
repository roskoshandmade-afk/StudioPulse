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
  getDefaultDurationLabel,
  PROPOSAL_TARIFFS,
} from './proposals';

/**
 * Generates and downloads an A4 branded `.pdf` for a CommercialProposal
 * using embedded local Cyrillic fonts, the client studio's White-Label logo & contacts,
 * and direct Blob download (with base64 fallback for mobile WebView / Android Studio).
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
  const marginX = 16;
  const contentW = pageWidth - marginX * 2; // 178mm
  const bottomLimit = pageHeight - 20;

  let y = 15;

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > bottomLimit) {
      doc.addPage();
      y = 18;
      doc.setDrawColor(215, 232, 238);
      doc.setLineWidth(0.25);
      doc.line(marginX, 12, marginX + contentW, 12);
    }
  };

  const drawSectionHeader = (title: string) => {
    ensureSpace(16);
    doc.setFont('ArchSans', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(15, 41, 54);
    doc.text(title.toUpperCase(), marginX, y);
    y += 2.4;
    doc.setDrawColor(13, 148, 136);
    doc.setLineWidth(0.5);
    doc.line(marginX, y, marginX + contentW, y);
    y += 5.2;
  };

  const drawBulletList = (items: string[]) => {
    const clean = items.map((s) => s.trim()).filter(Boolean);
    for (const item of clean) {
      const lines = doc.splitTextToSize(item, contentW - 7) as string[];
      const blockH = Math.max(5.5, lines.length * 4.2 + 1.5);
      ensureSpace(blockH + 1);
      doc.setFillColor(13, 148, 136);
      doc.circle(marginX + 2, y - 1.1, 0.8, 'F');
      doc.setFont('ArchSans', 'normal');
      doc.setFontSize(8.6);
      doc.setTextColor(26, 48, 60);
      doc.text(lines, marginX + 5.5, y);
      y += blockH;
    }
    y += 2.5;
  };

  // =========================================================================
  // 1. HEADER WITH WHITE-LABEL STUDIO BRAND LOGO
  // =========================================================================
  await drawStudioBrandLogoPdf(doc, marginX, y, 56, 14.5, brand);

  doc.setFont('ArchSans', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 41, 54);
  doc.text('КОММЕРЧЕСКОЕ ПРЕДЛОЖЕНИЕ', marginX + contentW, y + 4.8, { align: 'right' });

  doc.setFont('ArchMono', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(76, 109, 124);
  doc.text(
    `${proposal.number}  ·  от ${formatDate(proposal.createdAt)}`,
    marginX + contentW,
    y + 9.8,
    { align: 'right' }
  );

  if (brandContacts) {
    doc.setFont('ArchSans', 'normal');
    doc.setFontSize(7.4);
    doc.setTextColor(96, 126, 140);
    doc.text(brandContacts.slice(0, 62), marginX + contentW, y + 14.1, { align: 'right' });
  }

  y += 18.5;
  doc.setDrawColor(13, 148, 136);
  doc.setLineWidth(0.6);
  doc.line(marginX, y, marginX + contentW, y);
  y += 7;

  // =========================================================================
  // 2. OBJECT & CLIENT PASSPORT CARD
  // =========================================================================
  const durationLabel =
    (proposal.durationLabel || '').trim() || getDefaultDurationLabel(proposal.paymentTemplate);

  doc.setFillColor(244, 250, 252);
  doc.setDrawColor(200, 228, 236);
  doc.setLineWidth(0.28);
  doc.rect(marginX, y, contentW, 24, 'FD');

  doc.setFont('ArchSans', 'bold');
  doc.setFontSize(12.5);
  doc.setTextColor(15, 41, 54);
  const objTitle = (proposal.objectName || 'Дизайн-проект интерьера').trim();
  doc.text(doc.splitTextToSize(objTitle, contentW - 52)[0] as string, marginX + 4, y + 7);

  doc.setFont('ArchSans', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(76, 109, 124);
  const subtitleParts = [
    proposal.objectType,
    proposal.city ? `г. ${proposal.city}` : '',
    `Площадь: ${fin.safeAreaSqm} м²`,
  ].filter(Boolean);
  doc.text(subtitleParts.join('  ·  '), marginX + 4, y + 13.5);

  const clientParts = [
    proposal.clientName ? `Заказчик: ${proposal.clientName}` : '',
    proposal.clientContact || '',
  ].filter(Boolean);
  if (clientParts.length > 0) {
    doc.text(clientParts.join('  ·  '), marginX + 4, y + 19.5);
  }

  // Right side summary badge inside passport
  doc.setFont('ArchSans', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(76, 109, 124);
  doc.text('Срок разработки:', marginX + contentW - 4, y + 7, { align: 'right' });
  doc.setFont('ArchSans', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(13, 148, 136);
  doc.text(durationLabel, marginX + contentW - 4, y + 12.5, { align: 'right' });
  doc.setFont('ArchSans', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(76, 109, 124);
  doc.text(
    isTwoStage ? 'Схема оплаты: 50% / 50%' : 'Схема оплаты: 30% / 50% / 20%',
    marginX + contentW - 4,
    y + 19.5,
    { align: 'right' }
  );

  y += 30;

  // =========================================================================
  // 3. FINANCIAL SUMMARY & COST TABLE
  // =========================================================================
  drawSectionHeader(`Стоимость — ${tariff.title}`);

  const rows: Array<{ label: string; value: string; accent?: 'teal' | 'rose' | 'bold' }> = [
    {
      label: `${tariff.title} (${fin.safeAreaSqm} м² × ${formatCurrency(fin.ratePerSqm)}/м²)`,
      value: formatCurrency(fin.baseDesignTotal),
    },
  ];

  for (const opt of (proposal.extraOptions || []).filter((o) => o.enabled)) {
    rows.push({
      label: `Доп. опция: ${opt.title}`,
      value: `+${formatCurrency(opt.price)}`,
    });
  }

  if (fin.discountAmount > 0) {
    rows.push({
      label: `Персональная скидка (${fin.discountEffectivePercent.toFixed(1)}%)`,
      value: `−${formatCurrency(fin.discountAmount)}`,
      accent: 'teal',
    });
  }

  rows.push({
    label: `Итоговая стоимость проекта (${formatCurrency(fin.effectiveRatePerSqm)} / м²)`,
    value: formatCurrency(fin.finalTotal),
    accent: 'bold',
  });

  for (const row of rows) {
    ensureSpace(8);
    if (row.accent === 'bold') {
      doc.setFillColor(240, 253, 250);
      doc.rect(marginX, y - 4, contentW, 8.2, 'F');
      doc.setFont('ArchSans', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(15, 41, 54);
    } else {
      doc.setFont('ArchSans', 'normal');
      doc.setFontSize(8.6);
      doc.setTextColor(row.accent === 'teal' ? 13 : 26, row.accent === 'teal' ? 148 : 48, row.accent === 'teal' ? 136 : 60);
    }
    doc.text(row.label, marginX + 2.5, y + 1);
    doc.setFont('ArchMono', row.accent === 'bold' ? 'bold' : 'normal');
    doc.text(row.value, marginX + contentW - 2.5, y + 1, { align: 'right' });
    y += 7.5;
    doc.setDrawColor(232, 242, 246);
    doc.setLineWidth(0.2);
    doc.line(marginX, y - 2, marginX + contentW, y - 2);
  }
  y += 4;

  // =========================================================================
  // 4. PAYMENT STAGES SCHEDULE
  // =========================================================================
  drawSectionHeader(
    isTwoStage
      ? 'Порядок оплаты — 2 этапа (50% / 50%)'
      : 'Порядок оплаты — 3 этапа (30% / 50% / 20%)'
  );

  for (const st of fin.stages) {
    const titleLines = doc.splitTextToSize(st.title, 120) as string[];
    const rowH = Math.max(8, titleLines.length * 4.2 + (st.note ? 4.5 : 2.5));
    ensureSpace(rowH + 2);

    doc.setFont('ArchSans', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(15, 41, 54);
    doc.text(titleLines, marginX + 2, y);

    if (st.note) {
      doc.setFont('ArchSans', 'normal');
      doc.setFontSize(7.4);
      doc.setTextColor(13, 148, 136);
      doc.text(st.note, marginX + 2, y + titleLines.length * 4.2 + 0.5);
    }

    doc.setFont('ArchMono', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(76, 109, 124);
    doc.text(`${st.workingDays} раб. дн.`, marginX + 136, y, { align: 'right' });

    doc.setFont('ArchMono', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(15, 41, 54);
    doc.text(formatCurrency(st.payableAmount), marginX + contentW - 2, y, { align: 'right' });

    y += rowH;
    doc.setDrawColor(232, 242, 246);
    doc.setLineWidth(0.2);
    doc.line(marginX, y - 2, marginX + contentW, y - 2);
  }
  y += 3;

  // =========================================================================
  // 5. TEMPLATE-SPECIFIC SECTIONS
  // =========================================================================
  drawSectionHeader(isTwoStage ? 'В проект войдёт' : 'В проектную часть войдёт');
  drawBulletList(proposal.deliverables || []);

  if (isTwoStage) {
    const whatsMore =
      proposal.whatsMoreItems && proposal.whatsMoreItems.length > 0
        ? proposal.whatsMoreItems
        : DEFAULT_WHATS_MORE_ITEMS;
    drawSectionHeader('Что ещё');
    drawBulletList(whatsMore);

    const bonus = (proposal.bonusText ?? DEFAULT_BONUS_TEXT).trim();
    if (bonus) {
      ensureSpace(20);
      const bonusLines = doc.splitTextToSize(bonus, contentW - 10) as string[];
      const boxH = Math.max(15, bonusLines.length * 4.4 + 10);
      doc.setFillColor(240, 253, 250);
      doc.setDrawColor(13, 148, 136);
      doc.setLineWidth(0.4);
      doc.rect(marginX, y, contentW, boxH, 'FD');

      doc.setFont('ArchSans', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(13, 148, 136);
      doc.text('БОНУС', marginX + 5, y + 6);

      doc.setFont('ArchSans', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(15, 41, 54);
      doc.text(bonusLines, marginX + 5, y + 11.2);
      y += boxH + 6;
    }
  } else {
    const outside =
      proposal.outsideProjectItems && proposal.outsideProjectItems.length > 0
        ? proposal.outsideProjectItems
        : DEFAULT_OUTSIDE_PROJECT_ITEMS;
    drawSectionHeader('Вне проекта');
    drawBulletList(outside);
  }

  // =========================================================================
  // 6. WHAT THE CLIENT RECEIVES ON HAND (REPLACES «ФОРМАТ ВЫДАЧИ»)
  // =========================================================================
  const handover =
    proposal.handoverItems && proposal.handoverItems.length > 0
      ? proposal.handoverItems
      : DEFAULT_HANDOVER_ITEMS;
  drawSectionHeader('Что вы получаете на руки');
  drawBulletList(handover);

  if (proposal.extraNotes && proposal.extraNotes.trim()) {
    ensureSpace(14);
    const noteLines = doc.splitTextToSize(proposal.extraNotes.trim(), contentW - 6) as string[];
    doc.setFont('ArchSans', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(76, 109, 124);
    doc.text(noteLines, marginX, y);
    y += noteLines.length * 4 + 4;
  }

  // =========================================================================
  // 7. FOOTER ON EVERY PAGE
  // =========================================================================
  const totalPages = doc.getNumberOfPages();
  const brandSignature = [displayStudioName, brand.studioTagline].filter(Boolean).join(' · ');
  const contactLine = [brandSignature, brandContacts, proposal.studioPhone, proposal.studioEmail]
    .filter(Boolean)
    .join('   ·   ');

  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    const footerY = pageHeight - 10.5;
    doc.setDrawColor(215, 232, 238);
    doc.setLineWidth(0.25);
    doc.line(marginX, footerY - 4, marginX + contentW, footerY - 4);

    doc.setFont('ArchSans', 'normal');
    doc.setFontSize(7.4);
    doc.setTextColor(76, 109, 124);
    const fittedContact =
      (doc.splitTextToSize(contactLine, contentW - 24) as string[])[0] || contactLine;
    doc.text(fittedContact, marginX, footerY);

    doc.setFont('ArchMono', 'normal');
    doc.setFontSize(7.5);
    doc.text(`Стр. ${p} / ${totalPages}`, marginX + contentW, footerY, { align: 'right' });
  }

  const safeBrand = sanitizePdfFileName(displayStudioName, 'StudioPulse');
  const safeObj = sanitizePdfFileName(proposal.objectName || proposal.number, 'KP');
  const fileName = `${safeBrand}_${sanitizePdfFileName(proposal.number, 'KP')}_${safeObj}.pdf`;
  downloadPdfDocument(doc, fileName);
}
