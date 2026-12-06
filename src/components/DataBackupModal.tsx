import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileJson,
  RotateCcw,
  Settings2,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { AppData } from '../types';
import {
  BackupImportStats,
  exportDataToJson,
  MAX_BACKUP_BYTES,
  parseImportedJson,
} from '../utils/storage';
import { SyncStatus } from '../utils/supabaseSync';

interface DataBackupModalProps {
  open: boolean;
  data: AppData;
  syncStatus: SyncStatus;
  canManageBackup?: boolean;
  studioName?: string;
  onClose: () => void;
  onOpenSupabaseSettings: () => void;
  onImport: (imported: AppData) => void;
  onResetEmpty: () => void;
  onRestoreDemo: () => void;
  onNotify: (msg: string, type?: 'default' | 'error') => void;
}

interface PendingImportPreview {
  fileName: string;
  data: AppData;
  stats: BackupImportStats;
}

export const DataBackupModal: React.FC<DataBackupModalProps> = ({
  open,
  data,
  syncStatus,
  canManageBackup = true,
  studioName,
  onClose,
  onOpenSupabaseSettings,
  onImport,
  onResetEmpty,
  onRestoreDemo,
  onNotify,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const actionLockRef = useRef(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [isReadingFile, setIsReadingFile] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [pendingImport, setPendingImport] = useState<PendingImportPreview | null>(null);

  useEffect(() => {
    if (!open) {
      actionLockRef.current = false;
      setConfirmClear(false);
      setIsReadingFile(false);
      setImportError(null);
      setPendingImport(null);
    }
  }, [open]);

  if (!open) return null;

  const runLocked = (action: () => void) => {
    if (actionLockRef.current) return;
    actionLockRef.current = true;
    try {
      action();
    } finally {
      window.setTimeout(() => {
        actionLockRef.current = false;
      }, 450);
    }
  };

  const handleExport = () => {
    if (!canManageBackup) {
      onNotify('Недостаточно прав для экспорта резервной копии.', 'error');
      return;
    }
    runLocked(() => {
      try {
        exportDataToJson(data, studioName);
        onNotify('JSON-резервная копия сохранена');
      } catch {
        onNotify('Не удалось сформировать JSON-файл резервной копии.', 'error');
      }
    });
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!canManageBackup) {
      onNotify('Недостаточно прав для импорта резервной копии.', 'error');
      return;
    }

    setImportError(null);
    setPendingImport(null);

    if (file.size === 0) {
      const msg = 'Выбран пустой файл. Текущие данные не изменены.';
      setImportError(msg);
      onNotify(msg, 'error');
      return;
    }

    if (file.size > MAX_BACKUP_BYTES) {
      const msg = 'Размер файла превышает 15 МБ. Выберите корректную резервную копию StudioPulse.';
      setImportError(msg);
      onNotify(msg, 'error');
      return;
    }

    setIsReadingFile(true);
    try {
      const reader = new FileReader();
      reader.onload = () => {
        setIsReadingFile(false);
        const text = typeof reader.result === 'string' ? reader.result : '';
        const result = parseImportedJson(text);
        if (!result.ok) {
          setImportError(result.error);
          onNotify(result.error, 'error');
          return;
        }
        setImportError(null);
        setConfirmClear(false);
        setPendingImport({
          fileName: file.name,
          data: result.data,
          stats: result.stats,
        });
      };
      reader.onerror = () => {
        setIsReadingFile(false);
        const msg = 'Не удалось прочитать выбранный файл. Текущие данные не изменены.';
        setImportError(msg);
        onNotify(msg, 'error');
      };
      reader.readAsText(file, 'utf-8');
    } catch {
      setIsReadingFile(false);
      const msg = 'Ошибка чтения файла на устройстве. Текущие данные не изменены.';
      setImportError(msg);
      onNotify(msg, 'error');
    }
  };

  const handleConfirmImport = () => {
    if (!pendingImport) return;
    if (!canManageBackup) {
      onNotify('Недостаточно прав для импорта резервной копии.', 'error');
      return;
    }
    runLocked(() => {
      onImport(pendingImport.data);
      setPendingImport(null);
      onClose();
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F2936]/40 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="backup-modal-title"
    >
      <div className="bento-card max-h-[92dvh] w-full max-w-lg overflow-y-auto bg-white/95 p-6">
        <div className="flex items-start justify-between gap-4 border-b border-[#DDF0F4] pb-4">
          <div>
            <h2 id="backup-modal-title" className="text-lg font-bold tracking-tight text-[#0F2936]">
              Данные и резервные копии
            </h2>
            <p className="mt-1 text-xs text-[#4C6D7C]">
              Все изменения синхронизируются в реальном времени (Supabase) и кэшируются локально
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#4C6D7C] transition-colors hover:bg-[#EEF8FA] hover:text-[#0F2936]"
            aria-label="Закрыть"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {!canManageBackup && (
          <div className="mt-4 flex items-start gap-2 rounded-2xl border border-amber-200 bg-amber-50/90 px-3.5 py-2.5 text-xs text-[#92400E]">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <span>
              Режим ограниченного доступа: импорт, экспорт и сброс базы доступны только роли с
              правами управления настройками.
            </span>
          </div>
        )}

        <div className="mt-5 grid grid-cols-3 gap-3 border-b border-[#DDF0F4] pb-5">
          <div className="rounded-2xl border border-[#DDF0F4] bg-[#F4FBFD] p-3.5">
            <div className="text-xs text-[#4C6D7C]">Проекты</div>
            <div className="mt-1 font-mono text-xl font-bold tabular-nums text-[#0F2936]">
              {data.projects.length}
            </div>
          </div>
          <div className="rounded-2xl border border-[#DDF0F4] bg-[#F4FBFD] p-3.5">
            <div className="text-xs text-[#4C6D7C]">КП и шаблоны</div>
            <div className="mt-1 font-mono text-xl font-bold tabular-nums text-[#0F2936]">
              {(data.proposals?.length || 0) +
                (data.proposalTemplates?.length || 0) +
                (data.workStageTemplates?.length || 0)}
            </div>
          </div>
          <div className="rounded-2xl border border-[#DDF0F4] bg-[#F4FBFD] p-3.5">
            <div className="text-xs text-[#4C6D7C]">Записи журнала</div>
            <div className="mt-1 font-mono text-xl font-bold tabular-nums text-[#0F2936]">
              {data.worklogs.length + data.expenses.length}
            </div>
          </div>
        </div>

        <div className="mt-5 space-y-4">
          <div className="flex flex-col gap-2.5 sm:flex-row">
            <button
              type="button"
              disabled={!canManageBackup}
              onClick={handleExport}
              className="btn-pulse flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-full px-4 py-2 text-xs font-semibold whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              Экспорт JSON
            </button>

            <button
              type="button"
              disabled={!canManageBackup || isReadingFile}
              onClick={() => fileInputRef.current?.click()}
              className="flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-full border border-[#B5DFE8] bg-white px-4 py-2 text-xs font-semibold text-[#0F2936] transition-colors hover:border-[#0284C9] hover:text-[#0284C9] whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Upload className="h-3.5 w-3.5 text-[#0D9488]" />
              {isReadingFile ? 'Проверка файла...' : 'Импорт JSON'}
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleFileChange}
              className="hidden"
            />
          </div>

          {importError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-2xl border border-[#FDA4AF] bg-[#FFF1F2] p-3.5 text-xs text-[#BE123C]"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{importError}</span>
            </div>
          )}

          {pendingImport && (
            <div className="rounded-2xl border border-[#0D9488]/35 bg-[#F0FDFA] p-4">
              <div className="flex items-center gap-2 text-xs font-bold text-[#0F766E]">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>Файл проверен и готов к восстановлению</span>
              </div>
              <div className="mt-1.5 flex items-center gap-1.5 text-[11px] font-medium text-[#0F2936]">
                <FileJson className="h-3.5 w-3.5 shrink-0 text-[#0284C7]" />
                <span className="truncate">{pendingImport.fileName}</span>
              </div>
              <div className="mt-2.5 grid grid-cols-2 gap-1.5 rounded-xl border border-[#99F6E4] bg-white/90 px-3 py-2 text-[11px] text-[#355A6B]">
                <div>
                  Проекты: <strong className="font-mono text-[#0F2936]">{pendingImport.stats.projects}</strong>
                </div>
                <div>
                  КП: <strong className="font-mono text-[#0F2936]">{pendingImport.stats.proposals}</strong>
                </div>
                <div>
                  Команда: <strong className="font-mono text-[#0F2936]">{pendingImport.stats.team}</strong>
                </div>
                <div>
                  Журнал и расходы:{' '}
                  <strong className="font-mono text-[#0F2936]">
                    {pendingImport.stats.worklogs + pendingImport.stats.expenses}
                  </strong>
                </div>
                <div>
                  Шаблоны: <strong className="font-mono text-[#0F2936]">{pendingImport.stats.templates}</strong>
                </div>
                <div>
                  Заметки: <strong className="font-mono text-[#0F2936]">{pendingImport.stats.notes}</strong>
                </div>
              </div>
              <p className="mt-2.5 text-[11px] leading-relaxed text-[#4C6D7C]">
                Текущие данные этой студии будут заменены выбранной резервной копией и автоматически
                привязаны к текущему аккаунту студии.
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleConfirmImport}
                  className="btn-pulse min-h-[36px] rounded-full px-4 py-1.5 text-xs font-semibold"
                >
                  Применить резервную копию
                </button>
                <button
                  type="button"
                  onClick={() => setPendingImport(null)}
                  className="min-h-[36px] rounded-full border border-[#B5DFE8] bg-white px-4 py-1.5 text-xs font-semibold text-[#0F2936] hover:border-[#0284C9]"
                >
                  Отмена
                </button>
              </div>
            </div>
          )}

          <div className="border-t border-[#DDF0F4] pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-2 text-xs font-semibold text-[#0F2936]">
                  <span>Облачная синхронизация Supabase</span>
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 font-mono text-[10px] font-bold ${
                      syncStatus === 'online' || syncStatus === 'syncing'
                        ? 'border-[#99F6E4] bg-[#F0FDFA] text-[#0D9488]'
                        : 'border-[#FDA4AF] bg-[#FFF1F2] text-[#E11D48]'
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        syncStatus === 'online' || syncStatus === 'syncing'
                          ? 'bg-[#0D9488]'
                          : 'bg-[#E11D48]'
                      }`}
                    />
                    {syncStatus === 'online' || syncStatus === 'syncing' ? 'Онлайн' : 'Офлайн'}
                  </span>
                </div>
                <p className="mt-0.5 text-[11px] text-[#4C6D7C]">
                  Задайте Project URL и Anon Key или проверьте соединение с базой
                </p>
              </div>
              <button
                type="button"
                disabled={!canManageBackup}
                onClick={() => {
                  onClose();
                  onOpenSupabaseSettings();
                }}
                className="flex min-h-[36px] items-center gap-1.5 rounded-full border border-[#B5DFE8] bg-white px-3.5 text-xs font-semibold text-[#0F2936] transition-colors hover:border-[#0284C9] hover:bg-[#F0F9FB] hover:text-[#0284C9] whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Settings2 className="h-3.5 w-3.5 text-[#0284C9]" />
                Настройки Supabase
              </button>
            </div>
          </div>

          <div className="border-t border-[#DDF0F4] pt-4">
            <div className="text-xs font-semibold text-[#0F2936]">Управление демо-данными</div>
            <p className="mt-1 text-xs leading-relaxed text-[#4C6D7C]">
              Вы можете очистить все проекты и журнал для работы с чистого листа (сохранив
              стандартный справочник ролей и брендирование) или загрузить демонстрационный пример.
            </p>

            {!confirmClear ? (
              <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                <button
                  type="button"
                  disabled={!canManageBackup}
                  onClick={() => {
                    setPendingImport(null);
                    setConfirmClear(true);
                  }}
                  className="flex min-h-[40px] flex-1 items-center justify-center gap-2 rounded-full border border-[#FDA4AF] bg-white px-4 py-2 text-xs font-semibold text-[#E11D48] transition-colors hover:bg-[#FFF1F2] whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Очистить демо / Начать с нуля
                </button>
                <button
                  type="button"
                  disabled={!canManageBackup}
                  onClick={() => {
                    runLocked(() => {
                      onRestoreDemo();
                      onClose();
                    });
                  }}
                  className="flex min-h-[40px] flex-1 items-center justify-center gap-2 rounded-full border border-[#B5DFE8] bg-white px-4 py-2 text-xs font-semibold text-[#0F2936] transition-colors hover:border-[#0284C9] hover:text-[#0284C9] whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Загрузить [ДЕМО] пример
                </button>
              </div>
            ) : (
              <div className="mt-3 rounded-2xl border border-[#FDA4AF] bg-[#FFF1F2] p-3.5">
                <p className="text-xs font-semibold text-[#E11D48]">
                  Удалить все текущие проекты, записи выработки, КП и чеки?
                </p>
                <div className="mt-3 flex items-center gap-2">
                  <button
                    type="button"
                    disabled={!canManageBackup}
                    onClick={() => {
                      runLocked(() => {
                        onResetEmpty();
                        setConfirmClear(false);
                        onClose();
                      });
                    }}
                    className="min-h-[36px] rounded-full bg-[#E11D48] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#BE123C] disabled:opacity-50"
                  >
                    Да, начать с нуля
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClear(false)}
                    className="min-h-[36px] rounded-full border border-[#B5DFE8] bg-white px-4 py-1.5 text-xs font-semibold text-[#0F2936] hover:border-[#0284C9]"
                  >
                    Отмена
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
