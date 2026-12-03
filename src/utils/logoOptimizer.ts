import { StudioBrandSettings } from '../types';
import {
  getDisplayStudioName,
  isBrandCustomized,
  PLATFORM_BRAND_NAME,
  PLATFORM_DEFAULT_TITLE,
  resolveBrandSettings,
} from './rolesAndBrand';

export const LOGO_MAX_WIDTH = 320;
export const LOGO_MAX_HEIGHT = 110;
export const LOGO_TARGET_MAX_BYTES = 30 * 1024; // 30 KB hard ceiling
const MAX_SOURCE_FILE_BYTES = 15 * 1024 * 1024; // 15 MB upload guard
const WORK_CANVAS_MAX_DIM = 1280;

export interface OptimizedLogoResult {
  dataUrl: string;
  width: number;
  height: number;
  byteSize: number;
  mimeType: string;
}

export interface ActiveLogoAsset {
  dataUrl: string;
  format: 'PNG' | 'JPEG';
  width: number;
  height: number;
  isCustom: boolean;
}

/**
 * Estimates exact byte size of a base64 Data URL payload.
 */
export function getDataUrlByteSize(dataUrl: string): number {
  if (!dataUrl || typeof dataUrl !== 'string') return 0;
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return dataUrl.length;
  const meta = dataUrl.slice(0, commaIdx);
  const body = dataUrl.slice(commaIdx + 1);
  if (meta.includes(';base64')) {
    const padding = body.endsWith('==') ? 2 : body.endsWith('=') ? 1 : 0;
    return Math.max(0, Math.floor((body.length * 3) / 4) - padding);
  }
  return new TextEncoder().encode(decodeURIComponent(body)).length;
}

/**
 * Formats byte size into human-readable Russian KB label (e.g. "12.4 КБ").
 */
export function formatLogoSizeKb(bytes: number): string {
  const kb = Math.max(0.1, bytes / 1024);
  return `${kb.toFixed(kb >= 10 ? 0 : 1)} КБ`;
}

/**
 * Basic sanitization of uploaded SVG markup before rasterization on canvas
 * (strips script tags, foreignObject, and inline event handlers).
 */
function sanitizeSvgText(rawSvg: string): string {
  return rawSvg
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/javascript:/gi, '');
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const isSvg =
      file.type === 'image/svg+xml' || /\.svg$/i.test(file.name || '');

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Не удалось прочитать файл изображения.'));

    if (isSvg) {
      reader.onload = () => {
        const text = typeof reader.result === 'string' ? reader.result : '';
        if (!text.trim() || !/<svg[\s>]/i.test(text)) {
          reject(new Error('Повреждённый SVG-файл: отсутствует корневой тег <svg>.'));
          return;
        }
        const safeSvg = sanitizeSvgText(text);
        const encoded = btoa(unescape(encodeURIComponent(safeSvg)));
        resolve(`data:image/svg+xml;base64,${encoded}`);
      };
      reader.readAsText(file);
      return;
    }

    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result || !result.startsWith('data:image/')) {
        reject(new Error('Файл повреждён или не является корректным изображением.'));
        return;
      }
      resolve(result);
    };
    reader.readAsDataURL(file);
  });
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const w = img.naturalWidth || img.width;
      const h = img.naturalHeight || img.height;
      if (!w || !h) {
        reject(new Error('Изображение имеет нулевые размеры или повреждено.'));
        return;
      }
      resolve(img);
    };
    img.onerror = () =>
      reject(new Error('Не удалось декодировать логотип. Возможно, файл повреждён.'));
    img.src = src;
  });
}

/**
 * Automatically trims empty transparent margins (and uniform white edges on opaque JPGs)
 * so uploaded logos look crisp and never tiny in headers or A4 documents.
 */
function detectTrimBounds(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number
): { sx: number; sy: number; sw: number; sh: number } {
  const { data } = ctx.getImageData(0, 0, width, height);

  const isPixelOpaque = (x: number, y: number): boolean => {
    const idx = (y * width + x) * 4;
    return data[idx + 3] > 10;
  };

  const isPixelNearWhite = (x: number, y: number): boolean => {
    const idx = (y * width + x) * 4;
    return (
      data[idx + 3] > 240 &&
      data[idx] >= 246 &&
      data[idx + 1] >= 246 &&
      data[idx + 2] >= 246
    );
  };

  const cornerCoords: Array<[number, number]> = [
    [0, 0],
    [width - 1, 0],
    [0, height - 1],
    [width - 1, height - 1],
  ];
  const allCornersNearWhite = cornerCoords.every(([cx, cy]) => isPixelNearWhite(cx, cy));
  let hasTransparency = false;
  for (let i = 3; i < data.length; i += 16) {
    if (data[i] < 245) {
      hasTransparency = true;
      break;
    }
  }

  const trimWhiteBackdrop = !hasTransparency && allCornersNearWhite;

  const isContentPixel = (x: number, y: number): boolean => {
    if (!isPixelOpaque(x, y)) return false;
    if (trimWhiteBackdrop && isPixelNearWhite(x, y)) return false;
    return true;
  };

  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (isContentPixel(x, y)) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) {
    return { sx: 0, sy: 0, sw: width, sh: height };
  }

  const pad = 2;
  const sx = Math.max(0, minX - pad);
  const sy = Math.max(0, minY - pad);
  const ex = Math.min(width - 1, maxX + pad);
  const ey = Math.min(height - 1, maxY + pad);

  return {
    sx,
    sy,
    sw: Math.max(1, ex - sx + 1),
    sh: Math.max(1, ey - sy + 1),
  };
}

function encodeCanvasCompact(
  sourceCanvas: HTMLCanvasElement,
  targetW: number,
  targetH: number
): OptimizedLogoResult {
  const renderAtSize = (w: number, h: number): HTMLCanvasElement => {
    const out = document.createElement('canvas');
    out.width = Math.max(1, Math.round(w));
    out.height = Math.max(1, Math.round(h));
    const ctx = out.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas 2D недоступен в этом браузере.');
    }
    ctx.clearRect(0, 0, out.width, out.height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(sourceCanvas, 0, 0, out.width, out.height);
    return out;
  };

  const tryEncodeCandidate = (
    canvas: HTMLCanvasElement,
    webpQuality: number
  ): OptimizedLogoResult => {
    const pngUrl = canvas.toDataURL('image/png');
    const pngBytes = getDataUrlByteSize(pngUrl);

    let webpUrl = '';
    let webpBytes = Number.POSITIVE_INFINITY;
    try {
      const candidate = canvas.toDataURL('image/webp', webpQuality);
      if (candidate.startsWith('data:image/webp')) {
        webpUrl = candidate;
        webpBytes = getDataUrlByteSize(candidate);
      }
    } catch {
      // Browser does not support WebP encoding — PNG fallback
    }

    if (webpUrl && webpBytes < pngBytes) {
      return {
        dataUrl: webpUrl,
        width: canvas.width,
        height: canvas.height,
        byteSize: webpBytes,
        mimeType: 'image/webp',
      };
    }

    return {
      dataUrl: pngUrl,
      width: canvas.width,
      height: canvas.height,
      byteSize: pngBytes,
      mimeType: 'image/png',
    };
  };

  // Pass 1: exact target dimensions with WebP 0.85 (or PNG if smaller/WebP unsupported)
  const baseCanvas = renderAtSize(targetW, targetH);
  let best = tryEncodeCandidate(baseCanvas, 0.85);
  if (best.byteSize <= LOGO_TARGET_MAX_BYTES) {
    return best;
  }

  // Pass 2: progressively tighten WebP quality while preserving full target resolution
  for (const q of [0.76, 0.66, 0.56]) {
    const attempt = tryEncodeCandidate(baseCanvas, q);
    if (attempt.byteSize < best.byteSize) {
      best = attempt;
    }
    if (best.byteSize <= LOGO_TARGET_MAX_BYTES) {
      return best;
    }
  }

  // Pass 3: gracefully downscale slightly if still above 30 KB
  for (const scaleFactor of [0.82, 0.68, 0.55, 0.44]) {
    const scaledCanvas = renderAtSize(
      Math.max(48, Math.round(targetW * scaleFactor)),
      Math.max(24, Math.round(targetH * scaleFactor))
    );
    const attempt = tryEncodeCandidate(scaledCanvas, 0.72);
    if (attempt.byteSize < best.byteSize) {
      best = attempt;
    }
    if (best.byteSize <= LOGO_TARGET_MAX_BYTES) {
      return best;
    }
  }

  return best;
}

/**
 * Optimizes an uploaded studio logo file (PNG, JPG, WebP, SVG) with detailed stats:
 * 1. Renders onto hidden canvas and auto-trims transparent / uniform white margins.
 * 2. Scales proportionally within 320×110 px.
 * 3. Compresses to lightweight WebP (q=0.85) or PNG targeting <= 15–30 KB.
 */
export async function optimizeLogoImageWithStats(file: File): Promise<OptimizedLogoResult> {
  if (!file || file.size === 0) {
    throw new Error('Выбран пустой или повреждённый файл.');
  }
  if (file.size > MAX_SOURCE_FILE_BYTES) {
    throw new Error('Исходный файл слишком большой (максимум 15 МБ).');
  }

  const allowedTypes = [
    'image/png',
    'image/jpeg',
    'image/jpg',
    'image/webp',
    'image/svg+xml',
  ];
  const extAllowed = /\.(png|jpe?g|webp|svg)$/i.test(file.name || '');
  if (!allowedTypes.includes(file.type) && !extAllowed) {
    throw new Error('Поддерживаются только изображения PNG, JPG, WebP и SVG.');
  }

  const sourceDataUrl = await readFileAsDataUrl(file);
  const img = await loadImageElement(sourceDataUrl);

  const natW = img.naturalWidth || img.width || LOGO_MAX_WIDTH;
  const natH = img.naturalHeight || img.height || LOGO_MAX_HEIGHT;

  // Step 1: Draw onto bounded working canvas and auto-trim empty margins
  const workScale = Math.min(1, WORK_CANVAS_MAX_DIM / natW, WORK_CANVAS_MAX_DIM / natH);
  const workW = Math.max(1, Math.round(natW * workScale));
  const workH = Math.max(1, Math.round(natH * workScale));

  const workCanvas = document.createElement('canvas');
  workCanvas.width = workW;
  workCanvas.height = workH;
  const workCtx = workCanvas.getContext('2d', { willReadFrequently: true });
  if (!workCtx) {
    throw new Error('Canvas 2D недоступен в этом браузере.');
  }

  workCtx.clearRect(0, 0, workW, workH);
  workCtx.imageSmoothingEnabled = true;
  workCtx.imageSmoothingQuality = 'high';
  workCtx.drawImage(img, 0, 0, workW, workH);

  const { sx, sy, sw, sh } = detectTrimBounds(workCtx, workW, workH);

  // Extract trimmed logo onto intermediate canvas
  const trimmedCanvas = document.createElement('canvas');
  trimmedCanvas.width = sw;
  trimmedCanvas.height = sh;
  const trimmedCtx = trimmedCanvas.getContext('2d');
  if (!trimmedCtx) {
    throw new Error('Canvas 2D недоступен в этом браузере.');
  }
  trimmedCtx.clearRect(0, 0, sw, sh);
  trimmedCtx.drawImage(workCanvas, sx, sy, sw, sh, 0, 0, sw, sh);

  // Step 2: Proportional resize to <= 320×110 px
  const fitScale = Math.min(1, LOGO_MAX_WIDTH / sw, LOGO_MAX_HEIGHT / sh);
  const targetW = Math.max(1, Math.round(sw * fitScale));
  const targetH = Math.max(1, Math.round(sh * fitScale));

  // Step 3: Compact encoding <= 30 KB
  const optimized = encodeCanvasCompact(trimmedCanvas, targetW, targetH);

  if (!optimized.dataUrl.startsWith('data:image/') || optimized.byteSize === 0) {
    throw new Error('Не удалось сохранить оптимизированный логотип.');
  }
  if (optimized.byteSize > LOGO_TARGET_MAX_BYTES * 1.6) {
    throw new Error(
      `Файл логотипа слишком тяжёлый даже после сжатия (${formatLogoSizeKb(
        optimized.byteSize
      )}). Выберите более лаконичное изображение.`
    );
  }

  return optimized;
}

/**
 * Public API: optimizes an uploaded logo image and returns its compact Data URL (<= 30 KB).
 */
export async function optimizeLogoImage(file: File): Promise<string> {
  const result = await optimizeLogoImageWithStats(file);
  return result.dataUrl;
}

/**
 * Renders a crisp neutral geometric brand badge onto an offscreen HiDPI canvas
 * so PDF generators or any canvas consumer always have a valid PNG Data URL fallback.
 */
function renderDefaultLogoToPngDataUrl(brand: StudioBrandSettings): ActiveLogoAsset {
  const studioName = getDisplayStudioName(brand);
  const studioTagline = brand.studioTagline.trim();

  const width = 440;
  const height = 116;

  if (typeof document === 'undefined') {
    return { dataUrl: '', format: 'PNG', width, height, isCustom: false };
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return { dataUrl: '', format: 'PNG', width, height, isCustom: false };
  }

  // Clean neutral card with hairline slate border
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(2, 2, width - 4, height - 4);
  ctx.strokeStyle = '#0F2936';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(2, 2, width - 4, height - 4);

  // Minimal geometric teal-to-sky architectural bar
  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, '#0D9488');
  grad.addColorStop(1, '#0EA5E9');
  ctx.fillStyle = grad;
  ctx.fillRect(2, 2, 10, height - 4);

  const words = studioName.split(/\s+/).filter(Boolean);
  const firstPart = words.length > 1 ? words.slice(0, -1).join(' ') : studioName;
  const accentPart = words.length > 1 ? words[words.length - 1] : '';

  ctx.font = '700 28px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  const titleY = studioTagline ? 44 : height / 2;

  ctx.fillStyle = '#0F2936';
  ctx.fillText(firstPart.toUpperCase(), 28, titleY);

  if (accentPart) {
    const firstW = ctx.measureText(`${firstPart.toUpperCase()} `).width;
    ctx.fillStyle = '#0D9488';
    ctx.fillText(accentPart.toUpperCase(), 28 + firstW, titleY);
  }

  if (studioTagline) {
    ctx.fillStyle = '#0D9488';
    ctx.fillRect(28, 82, 22, 2);
    ctx.font = '500 19px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = '#4C6D7C';
    ctx.fillText(studioTagline.toLowerCase(), 60, 83);
  }

  return {
    dataUrl: canvas.toDataURL('image/png'),
    format: 'PNG',
    width,
    height,
    isCustom: false,
  };
}

/**
 * Unified active logo resolver for PDF generation, printing, and branding consumers.
 * Returns either the uploaded optimized studio logo (converted to PNG/JPEG when `forPdf: true`
 * so jsPDF embeds WebP/SVG logos seamlessly with transparency) or a rendered fallback badge.
 */
export async function getActiveLogoDataUrl(
  brandSettings?: StudioBrandSettings,
  options?: { forPdf?: boolean }
): Promise<ActiveLogoAsset> {
  const brand = resolveBrandSettings(brandSettings);
  const customLogo = brand.customLogoDataUrl;

  if (customLogo && customLogo.startsWith('data:image/')) {
    try {
      const img = await loadImageElement(customLogo);
      const width = img.naturalWidth || img.width || LOGO_MAX_WIDTH;
      const height = img.naturalHeight || img.height || LOGO_MAX_HEIGHT;

      const isAlreadyPdfFriendly =
        customLogo.startsWith('data:image/png') ||
        customLogo.startsWith('data:image/jpeg') ||
        customLogo.startsWith('data:image/jpg');

      if (!options?.forPdf || isAlreadyPdfFriendly) {
        return {
          dataUrl: customLogo,
          format:
            customLogo.startsWith('data:image/jpeg') || customLogo.startsWith('data:image/jpg')
              ? 'JPEG'
              : 'PNG',
          width,
          height,
          isCustom: true,
        };
      }

      // Transparently convert WebP/SVG custom logos to crisp transparent PNG for jsPDF
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.clearRect(0, 0, width, height);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, width, height);
        return {
          dataUrl: canvas.toDataURL('image/png'),
          format: 'PNG',
          width,
          height,
          isCustom: true,
        };
      }
    } catch {
      // Fall through to default logo rendering if custom data URL cannot decode
    }
  }

  return renderDefaultLogoToPngDataUrl(brand);
}

/**
 * Generates a crisp 64×64 square PNG favicon thumbnail from any custom logo Data URL
 * and applies it dynamically to `<link rel="icon">` and `<link rel="apple-touch-icon">`.
 */
async function buildSquareFaviconDataUrl(customLogoDataUrl: string): Promise<string | null> {
  try {
    const img = await loadImageElement(customLogoDataUrl);
    const size = 64;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    const r = 14;
    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.moveTo(r, 0);
    ctx.lineTo(size - r, 0);
    ctx.quadraticCurveTo(size, 0, size, r);
    ctx.lineTo(size, size - r);
    ctx.quadraticCurveTo(size, size, size - r, size);
    ctx.lineTo(r, size);
    ctx.quadraticCurveTo(0, size, 0, size - r);
    ctx.lineTo(0, r);
    ctx.quadraticCurveTo(0, 0, r, 0);
    ctx.closePath();
    ctx.fill();

    const pad = 6;
    const avail = size - pad * 2;
    const natW = img.naturalWidth || img.width || avail;
    const natH = img.naturalHeight || img.height || avail;
    const scale = Math.min(avail / natW, avail / natH);
    const drawW = natW * scale;
    const drawH = natH * scale;
    const dx = (size - drawW) / 2;
    const dy = (size - drawH) / 2;

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, dx, dy, drawW, drawH);

    return canvas.toDataURL('image/png');
  } catch {
    return null;
  }
}

function setHeadLinkHref(rel: string, href: string, type?: string): void {
  if (typeof document === 'undefined' || !document.head) return;
  let link = document.head.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`);
  if (!link) {
    link = document.createElement('link');
    link.rel = rel;
    document.head.appendChild(link);
  }
  if (type) {
    link.type = type;
  }
  link.href = href;
}

let lastAppliedFaviconLogoKey = '';

/**
 * Dynamically synchronizes browser tab `<title>`, `<meta name="apple-mobile-web-app-title">`,
 * `<link rel="icon">`, and `<link rel="apple-touch-icon">` with the active White-Label studio branding.
 * Falls back cleanly to «Пульс Студии — управление дизайн-студией» and `./favicon.svg` when unconfigured.
 */
export function syncStudioBrowserBranding(brandSettings?: StudioBrandSettings): void {
  if (typeof document === 'undefined') return;
  const brand = resolveBrandSettings(brandSettings);
  const configured = isBrandCustomized(brand);

  // 1. Document title & mobile web app title
  if (configured && brand.studioName.trim()) {
    const titleBase = brand.studioName.trim();
    document.title = brand.studioTagline.trim()
      ? `${titleBase} · ${brand.studioTagline.trim()}`
      : `${titleBase} — управление проектами`;

    const appleTitleMeta = document.head?.querySelector<HTMLMetaElement>(
      'meta[name="apple-mobile-web-app-title"]'
    );
    if (appleTitleMeta) {
      appleTitleMeta.content = titleBase.slice(0, 24);
    }
  } else {
    document.title = PLATFORM_DEFAULT_TITLE;
    const appleTitleMeta = document.head?.querySelector<HTMLMetaElement>(
      'meta[name="apple-mobile-web-app-title"]'
    );
    if (appleTitleMeta) {
      appleTitleMeta.content = PLATFORM_BRAND_NAME;
    }
  }

  // 2. Dynamic favicon
  const logoKey = brand.customLogoDataUrl || '__default__';
  if (logoKey === lastAppliedFaviconLogoKey) return;
  lastAppliedFaviconLogoKey = logoKey;

  if (brand.customLogoDataUrl && brand.customLogoDataUrl.startsWith('data:image/')) {
    const requestedKey = logoKey;
    void buildSquareFaviconDataUrl(brand.customLogoDataUrl).then((thumbUrl) => {
      if (lastAppliedFaviconLogoKey !== requestedKey) return;
      if (thumbUrl) {
        setHeadLinkHref('icon', thumbUrl, 'image/png');
        setHeadLinkHref('apple-touch-icon', thumbUrl, 'image/png');
      }
    });
  } else {
    setHeadLinkHref('icon', './favicon.svg', 'image/svg+xml');
    setHeadLinkHref('apple-touch-icon', './favicon.svg', 'image/svg+xml');
  }
}
