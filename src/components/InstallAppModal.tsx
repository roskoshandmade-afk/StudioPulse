import React, { useState } from 'react';
import { CheckCircle2, Download, Share, Smartphone, X } from 'lucide-react';
import { StudioBrandSettings } from '../types';
import { getDisplayStudioName, resolveBrandSettings } from '../utils/rolesAndBrand';
import { StudioLogo } from './StudioLogo';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

interface InstallAppModalProps {
  open: boolean;
  brandSettings?: StudioBrandSettings;
  deferredPrompt?: BeforeInstallPromptEvent | null;
  onPromptConsumed?: () => void;
  onClose: () => void;
}

export const InstallAppModal: React.FC<InstallAppModalProps> = ({
  open,
  brandSettings,
  deferredPrompt = null,
  onPromptConsumed,
  onClose,
}) => {
  const [installing, setInstalling] = useState(false);
  const [installed, setInstalled] = useState(false);

  if (!open) return null;

  const brand = resolveBrandSettings(brandSettings);
  const displayName = getDisplayStudioName(brand);
  const isIos =
    typeof navigator !== 'undefined' &&
    /iPad|iPhone|iPod/i.test(navigator.userAgent || '');

  const handleNativeInstall = async () => {
    if (!deferredPrompt || installing) return;
    setInstalling(true);
    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        setInstalled(true);
      }
      onPromptConsumed?.();
    } catch {
      // Ignore prompt dismissal errors
    } finally {
      setInstalling(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F2936]/40 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="install-app-modal-title"
    >
      <div className="bento-card w-full max-w-md overflow-hidden bg-white/98">
        {/* Branded Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[#0EA5E9]/14 bg-gradient-to-br from-[#F4FAFC] to-[#F0FDFA] px-5 py-4">
          <div className="min-w-0">
            <StudioLogo brand={brand} />
            <h2
              id="install-app-modal-title"
              className="mt-3 text-base font-bold tracking-tight text-[#0F2936]"
            >
              Установить приложение на экран
            </h2>
            <p className="mt-0.5 text-xs text-[#4C6D7C]">
              Быстрый доступ к «{displayName}» одним касанием, как нативное приложение.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#0EA5E9]/18 bg-white text-[#547585] transition-colors hover:text-[#0F2936]"
            aria-label="Закрыть окно установки"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="space-y-4 p-5">
          {installed ? (
            <div className="flex items-start gap-2.5 rounded-2xl border border-[#0D9488]/30 bg-[#F0FDFA] p-4 text-xs text-[#0F766E]">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#0D9488]" />
              <div>
                <div className="font-semibold">Приложение устанавливается</div>
                <p className="mt-0.5 opacity-90">
                  Иконка «{displayName}» скоро появится на главном экране вашего устройства.
                </p>
              </div>
            </div>
          ) : deferredPrompt ? (
            <div className="rounded-2xl border border-[#0D9488]/25 bg-[#F4FBFD] p-4">
              <p className="text-xs leading-relaxed text-[#1F3D4B]">
                Ваш браузер поддерживает мгновенную установку «{displayName}» с сохранением
                фирменного значка и офлайн-доступа.
              </p>
              <button
                type="button"
                disabled={installing}
                onClick={() => void handleNativeInstall()}
                className="btn-pulse mt-3.5 flex h-10 w-full items-center justify-center gap-2 rounded-full px-5 text-xs font-semibold disabled:opacity-60"
              >
                <Download className="h-4 w-4" />
                {installing ? 'Запуск установки...' : `Установить «${displayName}»`}
              </button>
            </div>
          ) : null}

          {/* Manual cross-platform instructions */}
          <div className="space-y-2.5 rounded-2xl border border-[#DDF0F4] bg-[#F8FCFD] p-4 text-xs text-[#1F3D4B]">
            <div className="flex items-center gap-2 font-semibold text-[#0F2936]">
              <Smartphone className="h-4 w-4 text-[#0D9488]" />
              <span>{isIos ? 'Инструкция для iPhone / iPad (Safari)' : 'Как добавить на экран смартфона'}</span>
            </div>

            {isIos ? (
              <ol className="list-decimal space-y-1.5 pl-4 text-[12px] leading-relaxed text-[#4C6D7C]">
                <li>
                  Нажмите кнопку <span className="inline-flex items-center gap-0.5 font-semibold text-[#0F2936]"><Share className="h-3 w-3" /> Поделиться</span> в нижней панели Safari.
                </li>
                <li>
                  Пролистайте меню и выберите <span className="font-semibold text-[#0F2936]">«На экран „Домой“»</span>.
                </li>
                <li>
                  Нажмите <span className="font-semibold text-[#0F2936]">«Добавить»</span> — появится значок «{displayName}».
                </li>
              </ol>
            ) : (
              <ol className="list-decimal space-y-1.5 pl-4 text-[12px] leading-relaxed text-[#4C6D7C]">
                <li>
                  В Chrome / Яндекс Браузере откройте меню браузера (<span className="font-semibold text-[#0F2936]">⋮</span>) в правом верхнем углу.
                </li>
                <li>
                  Выберите <span className="font-semibold text-[#0F2936]">«Установить приложение»</span> или <span className="font-semibold text-[#0F2936]">«Добавить на главный экран»</span>.
                </li>
                <li>
                  На iPhone в Safari нажмите <span className="font-semibold text-[#0F2936]">«Поделиться» → «На экран „Домой“»</span>.
                </li>
              </ol>
            )}
          </div>

          <div className="flex justify-end pt-1">
            <button
              type="button"
              onClick={onClose}
              className="h-9 rounded-full border border-[#B5DFE8] bg-white px-5 text-xs font-semibold text-[#0F2936] hover:border-[#0284C7]"
            >
              Понятно
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
