import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  ImagePlus,
  Palette,
  RotateCcw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { StudioBrandSettings } from '../types';
import {
  formatLogoSizeKb,
  getDataUrlByteSize,
  LOGO_MAX_HEIGHT,
  LOGO_MAX_WIDTH,
  optimizeLogoImageWithStats,
} from '../utils/logoOptimizer';
import {
  DEFAULT_BRAND_SETTINGS,
  getBrandContacts,
  resolveBrandSettings,
} from '../utils/rolesAndBrand';
import { StudioLogo } from './StudioLogo';

interface BrandSettingsModalProps {
  open: boolean;
  brandSettings: StudioBrandSettings;
  onSave: (next: StudioBrandSettings, options?: { silent?: boolean }) => void;
  onOpenStudioLibrary?: () => void;
  onClose: () => void;
  onNotify: (text: string, type?: 'default' | 'error') => void;
}

export const BrandSettingsModal: React.FC<BrandSettingsModalProps> = ({
  open,
  brandSettings,
  onSave,
  onOpenStudioLibrary,
  onClose,
  onNotify,
}) => {
  const [studioName, setStudioName] = useState(brandSettings.studioName);
  const [studioTagline, setStudioTagline] = useState(brandSettings.studioTagline);
  const [studioContacts, setStudioContacts] = useState(getBrandContacts(brandSettings));
  const [customLogoDataUrl, setCustomLogoDataUrl] = useState<string | undefined>(
    brandSettings.customLogoDataUrl
  );
  const [logoDimensions, setLogoDimensions] = useState<{ width: number; height: number } | null>(
    null
  );
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const wasOpenRef = useRef(false);

  // Strictly initialize draft ONLY on open transition (protects mobile inputs from background sync)
  useEffect(() => {
    if (open && !wasOpenRef.current) {
      const safe = resolveBrandSettings(brandSettings);
      setStudioName(safe.studioName);
      setStudioTagline(safe.studioTagline);
      setStudioContacts(getBrandContacts(safe));
      setCustomLogoDataUrl(safe.customLogoDataUrl);
      setLogoDimensions(null);
      setUploadError(null);
      wasOpenRef.current = true;
    } else if (!open && wasOpenRef.current) {
      wasOpenRef.current = false;
    }
  }, [open, brandSettings]);

  const currentLogoSizeKb = useMemo(() => {
    if (!customLogoDataUrl) return null;
    const bytes = getDataUrlByteSize(customLogoDataUrl);
    return bytes > 0 ? formatLogoSizeKb(bytes) : null;
  }, [customLogoDataUrl]);

  if (!open) return null;

  const buildDraftBrand = (
    logoOverride?: string | undefined,
    useOverride = false,
    forceConfigured?: boolean
  ): StudioBrandSettings => {
    const nextLogo = useOverride ? logoOverride : customLogoDataUrl;
    const nextName = studioName.trim();
    const nextTagline = studioTagline.trim();
    const nextContacts = studioContacts.trim();
    const configured =
      typeof forceConfigured === 'boolean'
        ? forceConfigured
        : Boolean(nextName || nextLogo || nextTagline || nextContacts);

    return {
      studioName: nextName,
      studioTagline: nextTagline,
      studioContacts: nextContacts,
      studioWebsiteOrContacts: nextContacts,
      customLogoDataUrl: nextLogo,
      isConfigured: configured,
    };
  };

  const previewBrand = buildDraftBrand();

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploading(true);
    setUploadError(null);
    try {
      const optimized = await optimizeLogoImageWithStats(file);
      setCustomLogoDataUrl(optimized.dataUrl);
      setLogoDimensions({ width: optimized.width, height: optimized.height });

      // Apply immediately across Header, Favicon, Client View, Install Modal, PDFs & Supabase
      const updatedBrand = buildDraftBrand(optimized.dataUrl, true, true);
      onSave(updatedBrand, { silent: true });

      onNotify(
        `Логотип применён везде (${optimized.width}×${optimized.height} px · ${formatLogoSizeKb(
          optimized.byteSize
        )})`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Не удалось обработать изображение логотипа';
      setUploadError(msg);
      onNotify(msg, 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleResetLogoOnly = () => {
    setCustomLogoDataUrl(undefined);
    setLogoDimensions(null);
    setUploadError(null);
    const updatedBrand = buildDraftBrand(undefined, true);
    onSave(updatedBrand, { silent: true });
    onNotify('Загруженный логотип удалён');
  };

  const handleResetAllDefaults = () => {
    setStudioName('');
    setStudioTagline('');
    setStudioContacts('');
    setCustomLogoDataUrl(undefined);
    setLogoDimensions(null);
    setUploadError(null);
    onSave({ ...DEFAULT_BRAND_SETTINGS }, { silent: true });
    onNotify('Оформление сброшено к нейтральному виду платформы');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const nextBrand = buildDraftBrand(undefined, false, true);
    if (!nextBrand.studioName && !nextBrand.customLogoDataUrl) {
      onNotify('Укажите название вашей студии или загрузите логотип', 'error');
      return;
    }
    onSave(nextBrand);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F2936]/35 p-3 backdrop-blur-xs sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="brand-settings-title"
    >
      <div className="bento-card flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden bg-white/98">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-[#0EA5E9]/14 bg-[#F4FAFC] px-5 py-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#0D9488] to-[#0EA5E9] text-white shadow-xs">
              <Palette className="h-4.5 w-4.5" strokeWidth={1.8} />
            </span>
            <div className="min-w-0">
              <h2
                id="brand-settings-title"
                className="truncate text-base font-semibold text-[#0F2936]"
              >
                Бренд и оформление вашей студии
              </h2>
              <p className="truncate text-[11px] text-[#547585]">
                Шапка, фавикон и заголовок вкладки, Конструктор КП, PDF-отчёты и кабинет клиента
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#0EA5E9]/18 bg-white text-[#547585] transition-colors hover:text-[#0F2936]"
            aria-label="Закрыть окно брендинга"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <form onSubmit={handleSubmit} className="flex-1 space-y-5 overflow-y-auto p-5 sm:p-6">
          {/* Live Preview Banner */}
          <div className="rounded-2xl border border-[#0EA5E9]/18 bg-[#F6FBFD] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-[#0F766E]">
              <span>Сквозной предпросмотр (шапка, PDF А4, кабинет клиента)</span>
              {customLogoDataUrl && (
                <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-medium tabular-nums text-[#0D9488]">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>
                    Свой логотип
                    {currentLogoSizeKb ? ` · ${currentLogoSizeKb}` : ''}
                    {logoDimensions ? ` · ${logoDimensions.width}×${logoDimensions.height}` : ''}
                  </span>
                </span>
              )}
            </div>

            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-[#0EA5E9]/14 bg-white px-4 py-3">
                <div className="mb-2 text-[11px] font-medium text-[#6B8B99]">
                  В интерфейсе и шапке
                </div>
                <div className="flex min-h-[46px] items-center overflow-hidden">
                  <StudioLogo brand={previewBrand} />
                </div>
              </div>

              <div className="rounded-xl border border-[#0EA5E9]/14 bg-white px-4 py-3">
                <div className="mb-2 text-[11px] font-medium text-[#6B8B99]">
                  В шапке КП и PDF А4
                </div>
                <div className="flex min-h-[46px] flex-col justify-center gap-1 overflow-hidden">
                  <StudioLogo brand={previewBrand} variant="document" />
                  {previewBrand.studioContacts && (
                    <span className="truncate text-[10px] text-[#547585]">
                      {previewBrand.studioContacts}
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Logo Uploader */}
          <div className="space-y-2.5">
            <label className="block text-xs font-semibold text-[#0F2936]">
              Логотип студии (PNG, SVG, JPG, WebP)
            </label>

            <input
              ref={fileInputRef}
              type="file"
              accept=".png,.svg,.jpg,.jpeg,.webp,image/png,image/svg+xml,image/jpeg,image/webp"
              onChange={handleFileChange}
              className="hidden"
            />

            <div className="flex flex-col gap-3 rounded-2xl border border-dashed border-[#0EA5E9]/35 bg-[#F8FCFD] p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#0EA5E9]/20 bg-white text-[#0D9488]">
                  <ImagePlus className="h-5 w-5" strokeWidth={1.6} />
                </span>
                <div className="min-w-0 text-xs">
                  <div className="font-semibold text-[#0F2936]">
                    {customLogoDataUrl
                      ? 'Собственный логотип активен и применён везде'
                      : 'Загрузите файл логотипа вашей студии'}
                  </div>
                  <div className="mt-0.5 text-[11px] text-[#547585]">
                    Авто-обрезка пустых полей, сжатие до {LOGO_MAX_WIDTH}×{LOGO_MAX_HEIGHT} px
                    (15–30 КБ) и мгновенное обновление шапки, фавикона и PDF.
                  </div>
                </div>
              </div>

              <div className="flex shrink-0 flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => fileInputRef.current?.click()}
                  className="btn-pulse inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-xs font-semibold disabled:opacity-60"
                >
                  <Upload className="h-3.5 w-3.5" />
                  {uploading ? 'Оптимизация...' : customLogoDataUrl ? 'Заменить' : 'Загрузить файл'}
                </button>

                {customLogoDataUrl && (
                  <button
                    type="button"
                    onClick={handleResetLogoOnly}
                    className="inline-flex h-9 items-center gap-1.5 rounded-full border border-rose-200 bg-white px-3.5 text-xs font-medium text-[#E11D48] transition-colors hover:bg-[#FFF1F2]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Убрать логотип
                  </button>
                )}
              </div>
            </div>

            {uploadError && (
              <p className="text-xs font-medium text-[#E11D48]">{uploadError}</p>
            )}
          </div>

          {/* Text Brand Fields */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#4C6D7C]">
                Название студии *
              </label>
              <input
                type="text"
                required={!customLogoDataUrl}
                value={studioName}
                onChange={(e) => setStudioName(e.target.value)}
                placeholder="Например: Бюро Форма"
                className="h-10 w-full rounded-xl border border-[#B5DFE8] bg-white px-3 text-sm font-semibold text-[#0F2936] placeholder:font-normal placeholder:text-[#94B4C2] focus:border-[#0284C7] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#4C6D7C]">
                Слоган / специализация
              </label>
              <input
                type="text"
                value={studioTagline}
                onChange={(e) => setStudioTagline(e.target.value)}
                placeholder="Например: архитектура и интерьеры"
                className="h-10 w-full rounded-xl border border-[#B5DFE8] bg-white px-3 text-sm text-[#0F2936] placeholder:text-[#94B4C2] focus:border-[#0284C7] focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-[#4C6D7C]">
                Контакты / сайт для шапки КП и клиентской страницы
              </label>
              <input
                type="text"
                value={studioContacts}
                onChange={(e) => setStudioContacts(e.target.value)}
                placeholder="Например: studio.ru · +7 (900) 000-00-00 · @studio"
                className="h-10 w-full rounded-xl border border-[#B5DFE8] bg-white px-3 text-sm text-[#0F2936] placeholder:text-[#94B4C2] focus:border-[#0284C7] focus:outline-none"
              />
              <p className="mt-1 text-[11px] text-[#6B8B99]">
                Отображается в шапке коммерческого предложения, PDF-отчётах и подвале гостевой
                ссылки клиента.
              </p>
            </div>
          </div>

          {onOpenStudioLibrary && (
            <div className="flex flex-col gap-2.5 rounded-2xl border border-[#0D9488]/22 bg-[#F0FDFA]/70 p-3.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[#0F2936]">
                  Собственные шаблоны и записи студии
                </div>
                <p className="mt-0.5 text-[11px] text-[#4C6D7C]">
                  Настройте шаблоны КП, этапов работ и текстовые заготовки, изолированные для вашей
                  студии.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenStudioLibrary();
                }}
                className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-full border border-[#0D9488]/35 bg-white px-3.5 text-xs font-semibold text-[#0F766E] transition-colors hover:bg-[#0D9488] hover:text-white"
              >
                <BookOpen className="h-3.5 w-3.5" />
                Открыть шаблоны
              </button>
            </div>
          )}

          {/* Footer Actions */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-[#DDF0F4] pt-4">
            <button
              type="button"
              onClick={handleResetAllDefaults}
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#C5E6EC] bg-white px-3.5 text-xs font-medium text-[#4C6D7C] hover:border-[#0284C7] hover:text-[#0F2936]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Сбросить к нейтральному виду
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="h-10 rounded-full border border-[#B5DFE8] bg-white px-5 text-xs font-semibold text-[#0F2936] hover:border-[#0284C7]"
              >
                Закрыть
              </button>
              <button
                type="submit"
                className="btn-pulse h-10 rounded-full px-6 text-xs font-semibold"
              >
                Сохранить брендинг
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
