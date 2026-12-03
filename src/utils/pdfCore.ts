import { jsPDF } from 'jspdf';
import { StudioBrandSettings } from '../types';
import { getActiveLogoDataUrl } from './logoOptimizer';
import {
  getDisplayStudioName,
  PLATFORM_BRAND_NAME,
  resolveBrandSettings,
} from './rolesAndBrand';
import liberationRegularUrl from '../assets/fonts/LiberationSans-Regular.ttf';
import liberationBoldUrl from '../assets/fonts/LiberationSans-Bold.ttf';
import monoRegularUrl from '../assets/fonts/JetBrainsMono-Regular.ttf';
import monoBoldUrl from '../assets/fonts/JetBrainsMono-Bold.ttf';

export { getActiveLogoDataUrl };

interface LoadedFonts {
  sansRegular: string;
  sansBold: string;
  monoRegular: string;
  monoBold: string;
}

let cachedFonts: LoadedFonts | null = null;

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

async function fetchFontBase64(url: string): Promise<string> {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Не удалось загрузить локальный шрифт (${res.status})`);
  }
  const buf = await res.arrayBuffer();
  return arrayBufferToBase64(buf);
}

export async function registerCyrillicFonts(doc: jsPDF): Promise<void> {
  if (!cachedFonts) {
    const [sansRegular, sansBold, monoRegular, monoBold] = await Promise.all([
      fetchFontBase64(liberationRegularUrl),
      fetchFontBase64(liberationBoldUrl),
      fetchFontBase64(monoRegularUrl),
      fetchFontBase64(monoBoldUrl),
    ]);
    cachedFonts = { sansRegular, sansBold, monoRegular, monoBold };
  }

  doc.addFileToVFS('ArchSans-Regular.ttf', cachedFonts.sansRegular);
  doc.addFont('ArchSans-Regular.ttf', 'ArchSans', 'normal');
  doc.addFileToVFS('ArchSans-Bold.ttf', cachedFonts.sansBold);
  doc.addFont('ArchSans-Bold.ttf', 'ArchSans', 'bold');
  doc.addFileToVFS('ArchMono-Regular.ttf', cachedFonts.monoRegular);
  doc.addFont('ArchMono-Regular.ttf', 'ArchMono', 'normal');
  doc.addFileToVFS('ArchMono-Bold.ttf', cachedFonts.monoBold);
  doc.addFont('ArchMono-Bold.ttf', 'ArchMono', 'bold');
}

function drawArchitecturalBrandBadgePdf(
  doc: jsPDF,
  x: number,
  y: number,
  widthMm: number,
  heightMm: number,
  studioName: string,
  studioTagline: string
): void {
  const cleanName = studioName.trim() || PLATFORM_BRAND_NAME;
  const cleanTagline = studioTagline.trim();
  const nameTokens = cleanName.split(/\s+/).filter(Boolean);
  const firstWord = nameTokens[0] || cleanName;
  const restWords = nameTokens.slice(1).join(' ');

  // Dynamically widen box if custom studio name is long (capped safely at 86mm)
  doc.setFont('ArchSans', 'bold');
  doc.setFontSize(cleanName.length > 20 ? 8.8 : 10);
  const measuredTitleW = doc.getTextWidth(cleanName);
  const effectiveWidth = Math.min(86, Math.max(widthMm, measuredTitleW + 10));

  // White rectangular card with crisp architectural slate border
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(15, 41, 54);
  doc.setLineWidth(0.42);
  doc.rect(x, y, effectiveWidth, heightMm, 'FD');

  // Left signature teal accent strip
  doc.setFillColor(13, 148, 136);
  doc.rect(x, y, 1.6, heightMm, 'F');

  // Primary brand title
  const titleY = cleanTagline ? y + 6.4 : y + heightMm / 2 + 1.4;
  doc.setTextColor(15, 41, 54);
  if (restWords) {
    doc.text(firstWord, x + 4.5, titleY);
    const firstW = doc.getTextWidth(`${firstWord} `);
    doc.setTextColor(13, 148, 136);
    const maxRestW = Math.max(10, effectiveWidth - 7 - firstW);
    const restLine = (doc.splitTextToSize(restWords, maxRestW) as string[])[0] || restWords;
    doc.text(restLine, x + 4.5 + firstW, titleY);
  } else {
    const titleLine =
      (doc.splitTextToSize(cleanName, effectiveWidth - 7) as string[])[0] || cleanName;
    doc.text(titleLine, x + 4.5, titleY);
  }

  // Subtitle hairline + tagline
  if (cleanTagline) {
    doc.setDrawColor(13, 148, 136);
    doc.setLineWidth(0.3);
    doc.line(x + 4.5, y + 10.6, x + 9.2, y + 10.6);

    doc.setFont('ArchSans', 'normal');
    doc.setFontSize(7.4);
    doc.setTextColor(76, 109, 124);
    const tagLine =
      (doc.splitTextToSize(cleanTagline, effectiveWidth - 13) as string[])[0] || cleanTagline;
    doc.text(tagLine, x + 10.8, y + 11.4);
  }
}

/**
 * Draws the studio White-Label brand logo in jsPDF using the unified `getActiveLogoDataUrl()`:
 * - If a custom uploaded logo (`customLogoDataUrl`, including WebP/SVG/PNG/JPG) is active,
 *   converts it cleanly to PDF-compatible PNG/JPEG preserving transparency & natural aspect ratio,
 *   and embeds it alongside the studio name & tagline.
 * - Otherwise draws a crisp vector architectural badge using the studio's configured name
 *   (or neutral platform name «Пульс Студии»).
 */
export async function drawStudioBrandLogoPdf(
  doc: jsPDF,
  x: number,
  y: number,
  widthMm = 56,
  heightMm = 14.5,
  brandSettings?: StudioBrandSettings
): Promise<void> {
  const brand = resolveBrandSettings(brandSettings);
  const displayName = getDisplayStudioName(brand);
  const activeLogo = await getActiveLogoDataUrl(brand, { forPdf: true });

  if (activeLogo.isCustom && activeLogo.dataUrl) {
    try {
      const maxImgW = Math.min(42, widthMm);
      const maxImgH = heightMm;

      let drawW = maxImgW;
      let drawH = maxImgH;
      if (activeLogo.width > 0 && activeLogo.height > 0) {
        const aspect = activeLogo.width / activeLogo.height;
        if (aspect >= maxImgW / maxImgH) {
          drawW = maxImgW;
          drawH = maxImgW / aspect;
        } else {
          drawH = maxImgH;
          drawW = maxImgH * aspect;
        }
      }

      const imgY = y + (heightMm - drawH) / 2;
      doc.addImage(activeLogo.dataUrl, activeLogo.format, x, imgY, drawW, drawH, undefined, 'FAST');

      // Render studio name & tagline neatly beside the uploaded mark
      if (brand.studioName.trim()) {
        const textX = x + drawW + 3.2;
        const textMaxW = Math.max(24, 94 - drawW - 3.2);
        const hasTagline = Boolean(brand.studioTagline.trim());

        doc.setFont('ArchSans', 'bold');
        doc.setFontSize(brand.studioName.length > 20 ? 9 : 10.2);
        doc.setTextColor(15, 41, 54);
        const nameLine =
          (doc.splitTextToSize(brand.studioName, textMaxW) as string[])[0] || brand.studioName;
        doc.text(nameLine, textX, hasTagline ? y + 6.3 : y + heightMm / 2 + 1.4);

        if (hasTagline) {
          doc.setFont('ArchSans', 'normal');
          doc.setFontSize(7.5);
          doc.setTextColor(76, 109, 124);
          const tagLine =
            (doc.splitTextToSize(brand.studioTagline, textMaxW) as string[])[0] ||
            brand.studioTagline;
          doc.text(tagLine, textX, y + 11.2);
        }
      }
      return;
    } catch {
      // Fallback to crisp architectural badge if image embedding fails
    }
  }

  drawArchitecturalBrandBadgePdf(
    doc,
    x,
    y,
    widthMm,
    heightMm,
    displayName,
    brand.studioTagline
  );
}

export function sanitizePdfFileName(raw: string, fallback = 'document'): string {
  const cleaned = raw
    .replace(/\[ДЕМО\]/gi, 'DEMO')
    .replace(/[<>:"/\\|?*]+/g, '')
    .replace(/\s+/g, '_')
    .trim();
  return cleaned.slice(0, 64) || fallback;
}

function isMobileWebView(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return /;\s*wv\)|WebView|Android.*Version\/\d/i.test(ua);
}

/**
 * Downloads a generated jsPDF document directly as a `.pdf` file via Blob URL,
 * with an automatic base64 data-URI fallback (and optional Android WebView JS bridge)
 * for Android Studio WebView / mobile wrappers.
 */
export function downloadPdfDocument(doc: jsPDF, fileName: string): void {
  const safeName = fileName.endsWith('.pdf') ? fileName : `${fileName}.pdf`;

  const triggerBase64Fallback = () => {
    const dataUri = doc.output('datauristring');
    const base64Payload = dataUri.includes(',') ? dataUri.split(',')[1] : '';

    const win = window as unknown as {
      Android?: { savePdfBase64?: (base64: string, name: string) => void };
      AndroidBridge?: { savePdfBase64?: (base64: string, name: string) => void };
    };
    const nativeBridge = win.Android?.savePdfBase64 || win.AndroidBridge?.savePdfBase64;
    if (typeof nativeBridge === 'function' && base64Payload) {
      nativeBridge(base64Payload, safeName);
      return;
    }

    const link = document.createElement('a');
    link.href = dataUri;
    link.download = safeName;
    link.rel = 'noopener';
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    window.setTimeout(() => {
      document.body.removeChild(link);
    }, 800);
  };

  if (isMobileWebView()) {
    try {
      triggerBase64Fallback();
      return;
    } catch {
      // Fall through to Blob attempt
    }
  }

  try {
    const blob = doc.output('blob');
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = safeName;
    link.rel = 'noopener';
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    window.setTimeout(() => {
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    }, 2500);
  } catch {
    triggerBase64Fallback();
  }
}
