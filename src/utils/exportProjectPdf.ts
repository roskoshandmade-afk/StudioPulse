import { jsPDF } from 'jspdf';
import { Project, StudioBrandSettings } from '../types';
import { ClientSnapshot } from './storage';
import { formatCurrency, formatDate, formatShortDate, getTodayIso } from './calculations';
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

type ExportableProject = Project | ClientSnapshot;

function normalizeUrl(url: string): string {
  if (!url) return '';
  if (/^https?:\/\//i.test(url)) return url;
  return `https://${url}`;
}

export async function exportProjectFinancialPdf(
  project: ExportableProject,
  brandSettings?: StudioBrandSettings
): Promise<void> {
  const snapshotBrand = 'brandSettings' in project ? project.brandSettings : undefined;
  const brand = resolveBrandSettings(brandSettings || snapshotBrand);
  const displayStudioName = getDisplayStudioName(brand);
  const brandContacts = getBrandContacts(brand);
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
  const contentW = pageWidth - marginX * 2;
  const bottomLimit = pageHeight - 20;

  const todayIso = getTodayIso();
  const todayFormatted = formatDate(todayIso);

  const contractTotal = project.paymentStages.reduce(
    (acc, s) => acc + (Number(s.amount) || 0),
    0
  );
  const paidTotal = project.paymentStages
    .filter((s) => s.isPaid)
    .reduce((acc, s) => acc + (Number(s.amount) || 0), 0);
  const remainingTotal = Math.max(0, contractTotal - paidTotal);
  const paidPct = contractTotal > 0 ? Math.round((paidTotal / contractTotal) * 100) : 0;

  const overallProgress = project.workStages.length
    ? Math.round(
        project.workStages.reduce((acc, ws) => acc + (ws.progress || 0), 0) /
          project.workStages.length
      )
    : 0;

  let y = 15;

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > bottomLimit) {
      doc.addPage();
      y = 18;
      doc.setDrawColor(229, 229, 229);
      doc.setLineWidth(0.25);
      doc.line(marginX, 12, marginX + contentW, 12);
    }
  };

  // 1. ARCHITECTURAL MASTHEAD WITH WHITE-LABEL STUDIO BRAND LOGO
  await drawStudioBrandLogoPdf(doc, marginX, y, 56, 14.5, brand);

  doc.setFont('ArchSans', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(15, 41, 54);
  doc.text('СВОДКА ПО ПРОЕКТУ', marginX + contentW, y + 4.8, { align: 'right' });

  doc.setFont('ArchMono', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(76, 109, 124);
  doc.text(todayFormatted, marginX + contentW, y + 9.8, { align: 'right' });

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
  y += 8;

  // 2. PROJECT PASSPORT
  doc.setFont('ArchSans', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(15, 41, 54);
  const titleLines = doc.splitTextToSize(project.name, contentW) as string[];
  doc.text(titleLines, marginX, y);
  y += titleLines.length * 6.5 + 1.5;

  const metaParts: string[] = [`Площадь: ${project.areaSqm} м²`];
  if (project.address) metaParts.push(project.address);

  doc.setFont('ArchSans', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(82, 82, 82);
  const metaLines = doc.splitTextToSize(metaParts.join('   ·   '), contentW) as string[];
  doc.text(metaLines, marginX, y);
  y += metaLines.length * 4.5 + 4;

  // Readiness Bar
  doc.setFont('ArchSans', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(76, 109, 124);
  doc.text('ОБЩАЯ ГОТОВНОСТЬ ДИЗАЙН-ПРОЕКТА', marginX, y);

  doc.setFont('ArchMono', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(13, 148, 136);
  doc.text(`${overallProgress}%`, marginX + contentW, y, { align: 'right' });

  y += 2.2;
  doc.setFillColor(230, 244, 248);
  doc.rect(marginX, y, contentW, 2.2, 'F');
  if (overallProgress > 0) {
    doc.setFillColor(13, 148, 136);
    doc.rect(marginX, y, (contentW * overallProgress) / 100, 2.2, 'F');
  }
  y += 9;

  // 3. THREE-COLUMN FINANCIAL KPI GRID
  const kpiH = 22;
  const colW = contentW / 3;

  doc.setFillColor(244, 250, 252);
  doc.setDrawColor(200, 228, 236);
  doc.setLineWidth(0.25);
  doc.rect(marginX, y, contentW, kpiH, 'FD');
  doc.line(marginX + colW, y, marginX + colW, y + kpiH);
  doc.line(marginX + colW * 2, y, marginX + colW * 2, y + kpiH);

  doc.setFont('ArchSans', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(76, 109, 124);
  doc.text('СТОИМОСТЬ ПО КП', marginX + 4.5, y + 6.5);
  doc.setFont('ArchMono', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 41, 54);
  doc.text(formatCurrency(contractTotal), marginX + 4.5, y + 14.5);
  doc.setFont('ArchSans', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(100, 120, 130);
  doc.text(`Этапов оплаты: ${project.paymentStages.length}`, marginX + 4.5, y + 19);

  doc.setFont('ArchSans', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(76, 109, 124);
  doc.text(`ОПЛАЧЕНО (${paidPct}%)`, marginX + colW + 4.5, y + 6.5);
  doc.setFont('ArchMono', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(13, 148, 136);
  doc.text(formatCurrency(paidTotal), marginX + colW + 4.5, y + 14.5);
  doc.setFont('ArchSans', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(100, 120, 130);
  const paidCount = project.paymentStages.filter((s) => s.isPaid).length;
  doc.text(`Закрыто этапов: ${paidCount} из ${project.paymentStages.length}`, marginX + colW + 4.5, y + 19);

  doc.setFont('ArchSans', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(76, 109, 124);
  doc.text('ОСТАТОК К ОПЛАТЕ', marginX + colW * 2 + 4.5, y + 6.5);
  doc.setFont('ArchMono', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(remainingTotal > 0 ? 185 : 13, remainingTotal > 0 ? 28 : 148, remainingTotal > 0 ? 28 : 136);
  doc.text(formatCurrency(remainingTotal), marginX + colW * 2 + 4.5, y + 14.5);
  doc.setFont('ArchSans', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(100, 120, 130);
  doc.text(
    remainingTotal > 0 ? 'По графику платежей КП' : 'Договор полностью оплачен',
    marginX + colW * 2 + 4.5,
    y + 19
  );

  y += kpiH + 10;

  // 4. PAYMENT SCHEDULE
  ensureSpace(24);
  doc.setFont('ArchSans', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 41, 54);
  doc.text('01. ГРАФИК ПЛАТЕЖЕЙ ПО КП', marginX, y);
  y += 2.4;
  doc.setDrawColor(13, 148, 136);
  doc.setLineWidth(0.45);
  doc.line(marginX, y, marginX + contentW, y);
  y += 5;

  const colX = {
    num: marginX + 2,
    title: marginX + 11,
    date: marginX + 106,
    status: marginX + 134,
    amountRight: marginX + contentW - 2,
  };

  doc.setFillColor(244, 250, 252);
  doc.rect(marginX, y - 3.5, contentW, 6.5, 'F');
  doc.setFont('ArchSans', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(76, 109, 124);
  doc.text('№', colX.num, y + 0.8);
  doc.text('Наименование этапа', colX.title, y + 0.8);
  doc.text('Срок / Оплата', colX.date, y + 0.8);
  doc.text('Статус', colX.status, y + 0.8);
  doc.text('Сумма', colX.amountRight, y + 0.8, { align: 'right' });
  y += 4;

  project.paymentStages.forEach((ps, idx) => {
    const wrappedTitle = doc.splitTextToSize(ps.title, 90) as string[];
    const rowH = Math.max(8, wrappedTitle.length * 4.2 + 3.5);
    ensureSpace(rowH + 3);
    const textY = y + 4.5;

    doc.setFont('ArchMono', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(115, 115, 115);
    doc.text(String(idx + 1).padStart(2, '0'), colX.num, textY);

    doc.setFont('ArchSans', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(15, 41, 54);
    doc.text(wrappedTitle, colX.title, textY);

    doc.setFont('ArchMono', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(82, 82, 82);
    doc.text(ps.isPaid ? formatDate(ps.paidDate || ps.dueDate) : formatDate(ps.dueDate), colX.date, textY);

    doc.setFont('ArchSans', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(ps.isPaid ? 13 : 185, ps.isPaid ? 148 : 28, ps.isPaid ? 136 : 28);
    doc.text(ps.isPaid ? 'Оплачено' : 'Ожидается', colX.status, textY);

    doc.setFont('ArchMono', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(15, 41, 54);
    doc.text(formatCurrency(ps.amount), colX.amountRight, textY, { align: 'right' });

    y += rowH;
    doc.setDrawColor(232, 242, 246);
    doc.setLineWidth(0.2);
    doc.line(marginX, y, marginX + contentW, y);
  });

  y += 10;

  // 5. WORK STAGES PROGRESS
  if (project.workStages.length > 0) {
    ensureSpace(24);
    doc.setFont('ArchSans', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 41, 54);
    doc.text('02. ТЕКУЩИЙ ПРОГРЕСС ПО ЭТАПАМ РАБОТ', marginX, y);
    y += 2.4;
    doc.setDrawColor(13, 148, 136);
    doc.setLineWidth(0.45);
    doc.line(marginX, y, marginX + contentW, y);
    y += 5;

    for (const task of project.workStages) {
      const taskTitleLines = doc.splitTextToSize(task.title, 95) as string[];
      const rowH = Math.max(7.5, taskTitleLines.length * 4 + 3);
      ensureSpace(rowH + 2);
      const textY = y + 4;

      doc.setFont('ArchSans', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(15, 41, 54);
      doc.text(taskTitleLines, marginX + 2, textY);

      doc.setFont('ArchMono', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(82, 82, 82);
      doc.text(`${formatShortDate(task.planStart)}–${formatShortDate(task.planEnd)}`, marginX + 104, textY);

      const barX = marginX + 142;
      const barW = 20;
      doc.setFillColor(230, 244, 248);
      doc.rect(barX, textY - 2, barW, 1.8, 'F');
      if (task.progress > 0) {
        doc.setFillColor(task.progress === 100 ? 13 : 2, task.progress === 100 ? 148 : 132, task.progress === 100 ? 136 : 199);
        doc.rect(barX, textY - 2, (barW * task.progress) / 100, 1.8, 'F');
      }

      doc.setFont('ArchMono', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(15, 41, 54);
      doc.text(`${task.progress}%`, marginX + contentW - 2, textY, { align: 'right' });

      y += rowH;
      doc.setDrawColor(235, 243, 246);
      doc.setLineWidth(0.18);
      doc.line(marginX, y, marginX + contentW, y);
    }
  }

  // 6. PROJECT LINKS
  const linksList = [
    { label: 'Коммерческое предложение (КП)', url: project.links.proposalUrl },
    { label: 'Обмерный план', url: project.links.measurementUrl },
    { label: 'Папка с материалами проекта', url: project.links.folderUrl },
  ].filter((item) => item.url && item.url.trim().length > 0);

  if (linksList.length > 0) {
    y += 7;
    ensureSpace(14 + linksList.length * 6.5);
    doc.setFont('ArchSans', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 41, 54);
    doc.text('03. ДОКУМЕНТЫ И МАТЕРИАЛЫ ПРОЕКТА', marginX, y);
    y += 2.4;
    doc.setDrawColor(13, 148, 136);
    doc.setLineWidth(0.45);
    doc.line(marginX, y, marginX + contentW, y);
    y += 5.5;

    for (const item of linksList) {
      const href = normalizeUrl(item.url.trim());
      doc.setFont('ArchSans', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(15, 41, 54);
      doc.text(item.label, marginX + 2, y);

      doc.setFont('ArchMono', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(2, 132, 199);
      const displayUrl = href.length > 62 ? `${href.slice(0, 59)}...` : href;
      doc.textWithLink(displayUrl, marginX + 68, y, { url: href });
      y += 6;
    }
  }

  // 7. FOOTER
  const totalPages = doc.getNumberOfPages();
  const brandSignature = [displayStudioName, brand.studioTagline].filter(Boolean).join(' · ');
  const footerText = [brandSignature, brandContacts, `Отчёт от ${todayFormatted}`]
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
    const fittedFooter =
      (doc.splitTextToSize(footerText, contentW - 24) as string[])[0] || footerText;
    doc.text(fittedFooter, marginX, footerY);

    doc.setFont('ArchMono', 'normal');
    doc.setFontSize(7.5);
    doc.text(`Стр. ${p} / ${totalPages}`, marginX + contentW, footerY, { align: 'right' });
  }

  const safeBrand = sanitizePdfFileName(displayStudioName, 'StudioPulse');
  const fileName = `${safeBrand}_Отчет_${sanitizePdfFileName(project.name, 'project')}_${todayIso}.pdf`;
  downloadPdfDocument(doc, fileName);
}
