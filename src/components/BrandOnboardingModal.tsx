import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  ImagePlus,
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
  getBrandContacts,
  isGenericStudioName,
  resolveBrandSettings,
} from '../utils/rolesAndBrand';
import { StudioLogo } from './StudioLogo';

interface BrandOnboardingModalProps {
  open: boolean;
  brandSettings: StudioBrandSettings;
  suggestedStudioName?: string;
  onComplete: (next: StudioBrandSettings) => void;
  onDefer: () => void;
  onNotify: (text: string, type?: 'default' | 'error') => void;
}

export const BrandOnboardingModal: React.FC<BrandOnboardingModalProps> = ({
  open,
  brandSettings,
  suggestedStudioName,
  onComplete,
  onDefer,
  onNotify,
}) => {
  const [studioName, setStudioName] = useState('');
  const [studioTagline, setStudioTagline] = useState('');
  const [studioContacts, setStudioContacts] = useState('');
  const [customLogoDataUrl, setCustomLogoDataUrl] = useState<string | undefined>(undefined);
  const [logoDimensions, setLogoDimensions] = useState<{ width: number; height: number } | null>(
    null
  );
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const wasOpenRef = useRef(false);

  // Strictly initialize draft ONLY on open transition so mobile inputs never reset on background sync
  useEffect(() => {
    if (open && !wasOpenRef.current) {
      const safe = resolveBrandSettings(brandSettings);
      const prefilledName =
        safe.studioName ||
        (suggestedStudioName && !isGenericStudioName(suggestedStudioName)
          ? suggestedStudioName.trim()
          : '');
      setStudioName(prefilledName);
      setStudioTagline(safe.studioTagline);
      setStudioContacts(getBrandContacts(safe));
      setCustomLogoDataUrl(safe.customLogoDataUrl);
      setLogoDimensions(null);
      setUploadError(null);
      wasOpenRef.current = true;
    } else if (!open && wasOpenRef.current) {
      wasOpenRef.current = false;
    }
  }, [open, brandSettings, suggestedStudioName]);

  const currentLogoSizeKb = useMemo(() => {
    if (!customLogoDataUrl) return null;
    const bytes = getDataUrlByteSize(customLogoDataUrl);
    return bytes > 0 ? formatLogoSizeKb(bytes) : null;
  }, [customLogoDataUrl]);

  if (!open) return null;

  const trimmedName = studioName.trim();
  const trimmedTagline = studioTagline.trim();
  const trimmedContacts = studioContacts.trim();

  const previewBrand: StudioBrandSettings = {
    studioName: trimmedName,
    studioTagline: trimmedTagline,
    studioContacts: trimmedContacts,
    studioWebsiteOrContacts: trimmedContacts,
    customLogoDataUrl,
    isConfigured: Boolean(trimmedName || customLogoDataUrl),
  };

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
      onNotify(
        `Логотип оптимизирован (${optimized.width}×${optimized.height} px · ${formatLogoSizeKb(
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

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!trimmedName && !customLogoDataUrl) {
      onNotify('Укажите название студии или загрузите логотип', 'error');
      return;
    }
    onComplete({
      studioName: trimmedName,
      studioTagline: trimmedTagline,
      studioContacts: trimmedContacts,
      studioWebsiteOrContacts: trimmedContacts,
      customLogoDataUrl,
      isConfigured: true,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F2936]/45 p-3 backdrop-blur-xs sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="brand-onboarding-title"
    >
      <div className="bento-card flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden bg-white/98">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[#0EA5E9]/14 bg-[#F4FAFC] px-5 py-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#0D9488] to-[#0EA5E9] text-white shadow-xs">
              <Building2 className="h-5 w-5" strokeWidth={1.75} />
            </span>
            <div className="min-w-0">
              <h2
                id="brand-onboarding-title"
                className="text-base font-bold tracking-tight text-[#0F2936] sm:text-lg"
              >
                Оформите вашу дизайн-студию
              </h2>
              <p className="mt-0.5 text-xs text-[#4C6D7C]">
                Ваш логотип и название сразу появятся в шапке, вкладке браузера, КП, PDF и кабинете клиента
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onDefer}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#0EA5E9]/18 bg-white text-[#547585] transition-colors hover:text-[#0F2936]"
            aria-label="Настроить позже"
            title="Настроить позже"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <form onSubmit={handleSubmit} className="flex-1 space-y-5 overflow-y-auto p-5 sm:p-6">
          {/* Live White-Label Preview */}
          <div className="rounded-2xl border border-[#0EA5E9]/18 bg-[#F6FBFD] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-[#0F766E]">
              <span>Предпросмотр вашего бренда</span>
              {customLogoDataUrl && (
                <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-medium tabular-nums text-[#0D9488]">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>
                    Логотип готов
                    {currentLogoSizeKb ? ` · ${currentLogoSizeKb}` : ''}
                    {logoDimensions ? ` · ${logoDimensions.width}×${logoDimensions.height}` : ''}
                  </span>
                </span>
              )}
            </div>

            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-[#0EA5E9]/14 bg-white px-4 py-3">
                <div className="mb-2 text-[11px] font-medium text-[#6B8B99]">
                  В шапке приложения
                </div>
                <div className="flex min-h-[44px] items-center overflow-hidden">
                  <StudioLogo brand={previewBrand} />
                </div>
              </div>

              <div className="rounded-xl border border-[#0EA5E9]/14 bg-white px-4 py-3">
                <div className="mb-2 text-[11px] font-medium text-[#6B8B99]">
                  В КП и PDF-документах А4
                </div>
                <div className="flex min-h-[44px] flex-col justify-center gap-1 overflow-hidden">
                  <StudioLogo brand={previewBrand} variant="document" />
                  {trimmedContacts && (
                    <span className="truncate text-[10px] text-[#547585]">{trimmedContacts}</span>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Studio Text Fields */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="onboarding-studio-name"
                className="mb-1.5 block text-xs font-semibold text-[#0F2936]"
              >
                Название вашей студии *
              </label>
              <input
                id="onboarding-studio-name"
                type="text"
                required={!customLogoDataUrl}
                value={studioName}
                onChange={(e) => setStudioName(e.target.value)}
                placeholder="Например: Бюро Форма"
                className="h-10 w-full rounded-xl border border-[#B5DFE8] bg-white px-3.5 text-sm font-semibold text-[#0F2936] placeholder:font-normal placeholder:text-[#94B4C2] focus:border-[#0284C7] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="onboarding-studio-tagline"
                className="mb-1.5 block text-xs font-semibold text-[#0F2936]"
              >
                Слоган или специализация
              </label>
              <input
                id="onboarding-studio-tagline"
                type="text"
                value={studioTagline}
                onChange={(e) => setStudioTagline(e.target.value)}
                placeholder="Например: дизайн интерьеров"
                className="h-10 w-full rounded-xl border border-[#B5DFE8] bg-white px-3.5 text-sm text-[#0F2936] placeholder:text-[#94B4C2] focus:border-[#0284C7] focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="onboarding-studio-contacts"
                className="mb-1.5 block text-xs font-semibold text-[#0F2936]"
              >
                Контакты для КП и гостевой ссылки клиента
              </label>
              <input
                id="onboarding-studio-contacts"
                type="text"
                value={studioContacts}
                onChange={(e) => setStudioContacts(e.target.value)}
                placeholder="Например: yourstudio.ru · +7 (900) 000-00-00 · @yourstudio"
                className="h-10 w-full rounded-xl border border-[#B5DFE8] bg-white px-3.5 text-sm text-[#0F2936] placeholder:text-[#94B4C2] focus:border-[#0284C7] focus:outline-none"
              />
            </div>
          </div>

          {/* Logo Uploader */}
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-[#0F2936]">
              Логотип студии (PNG, SVG, JPG, WebP — необязательно)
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
                      ? 'Логотип загружен и готов к сохранению'
                      : 'Добавьте фирменный знак вашей студии'}
                  </div>
                  <div className="mt-0.5 text-[11px] text-[#547585]">
                    Автоматическая обрезка пустых полей и сжатие через Canvas до {LOGO_MAX_WIDTH}×
                    {LOGO_MAX_HEIGHT} px (15–30 КБ).
                  </div>
                </div>
              </div>

              <div className="flex shrink-0 flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#0D9488]/40 bg-white px-4 text-xs font-semibold text-[#0F766E] transition-colors hover:bg-[#0D9488] hover:text-white disabled:opacity-60"
                >
                  <Upload className="h-3.5 w-3.5" />
                  {uploading ? 'Оптимизация...' : customLogoDataUrl ? 'Заменить' : 'Загрузить файл'}
                </button>

                {customLogoDataUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      setCustomLogoDataUrl(undefined);
                      setLogoDimensions(null);
                      setUploadError(null);
                    }}
                    className="inline-flex h-9 items-center gap-1.5 rounded-full border border-rose-200 bg-white px-3 text-xs font-medium text-[#E11D48] transition-colors hover:bg-[#FFF1F2]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Убрать
                  </button>
                )}
              </div>
            </div>

            {uploadError && (
              <p className="text-xs font-medium text-[#E11D48]">{uploadError}</p>
            )}
          </div>

          {/* Footer Actions */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#DDF0F4] pt-4">
            <button
              type="button"
              onClick={onDefer}
              className="h-10 rounded-full border border-[#B5DFE8] bg-white px-5 text-xs font-semibold text-[#4C6D7C] transition-colors hover:border-[#0284C7] hover:text-[#0F2936]"
            >
              Настроить позже
            </button>

            <button
              type="submit"
              disabled={uploading}
              className="btn-pulse inline-flex h-10 items-center gap-2 rounded-full px-6 text-xs font-semibold disabled:opacity-60"
            >
              <span>Сохранить и начать работу</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
