import React, { useMemo } from 'react';
import {
  Calendar,
  CheckCircle2,
  Clock3,
  ExternalLink,
  FileText,
  FolderOpen,
  Ruler,
  Smartphone,
} from 'lucide-react';
import { Project, StudioBrandSettings } from '../types';
import { formatDate, formatShortDate } from '../utils/calculations';
import {
  getBrandContacts,
  isBrandCustomized,
  resolveBrandSettings,
} from '../utils/rolesAndBrand';
import { ClientSnapshot } from '../utils/storage';
import { SyncStatus } from '../utils/supabaseSync';
import { StudioLogo } from './StudioLogo';

interface ClientViewProps {
  project: Project | ClientSnapshot | null;
  brandSettings?: StudioBrandSettings;
  allProjects?: Project[];
  isLockedClient: boolean;
  isLoading?: boolean;
  errorMessage?: string | null;
  syncStatus?: SyncStatus;
  onSelectPreviewProject?: (projectId: string) => void;
  onExportPdf?: (target: Project | ClientSnapshot) => Promise<void>;
  onOpenInstallApp?: () => void;
}

/**
 * Validates and normalizes external project material URLs,
 * strictly allowing only http(s) schemes and blocking javascript:/data:/vbscript:.
 */
function normalizeSafeExternalUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  if (/^(javascript|data|vbscript|file):/i.test(trimmed)) return '';
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
    return parsed.toString();
  } catch {
    return '';
  }
}

/**
 * Ultra-clean SaaS Client Guest View:
 * Displays ONLY studio brand logo, project title/area, overall progress,
 * active material links (validated http/https), and work stages with timelines.
 * Zero internal studio statuses, zero financial analytics, zero FOT, zero cross-tenant exposure.
 */
export const ClientView: React.FC<ClientViewProps> = ({
  project,
  brandSettings,
  allProjects = [],
  isLockedClient,
  isLoading = false,
  errorMessage = null,
  onSelectPreviewProject,
  onOpenInstallApp,
}) => {
  const effectiveBrand = useMemo(() => {
    const snapshotBrand =
      project && 'brandSettings' in project ? project.brandSettings : undefined;
    if (brandSettings && isBrandCustomized(brandSettings)) {
      return resolveBrandSettings(brandSettings);
    }
    return resolveBrandSettings(snapshotBrand || brandSettings);
  }, [brandSettings, project]);

  const brandContacts = getBrandContacts(effectiveBrand);

  const overallProgress = useMemo(() => {
    if (!project || !project.workStages.length) return 0;
    const sum = project.workStages.reduce((acc, s) => acc + (Number(s.progress) || 0), 0);
    return Math.round(sum / project.workStages.length);
  }, [project]);

  const stageGroups = useMemo(() => {
    if (!project) return [];
    const groups = project.paymentStages
      .map((ps) => {
        const tasks = project.workStages.filter((ws) => ws.paymentStageId === ps.id);
        const avg = tasks.length
          ? Math.round(tasks.reduce((acc, t) => acc + (Number(t.progress) || 0), 0) / tasks.length)
          : 0;
        const starts = tasks.map((t) => t.planStart).filter(Boolean).sort();
        const ends = tasks.map((t) => t.planEnd).filter(Boolean).sort();
        return {
          id: ps.id,
          title: ps.title,
          tasks,
          avg,
          start: starts[0] || '',
          end: ends[ends.length - 1] || '',
        };
      })
      .filter((g) => g.tasks.length > 0);

    const knownIds = new Set(project.paymentStages.map((ps) => ps.id));
    const extras = project.workStages.filter((ws) => !knownIds.has(ws.paymentStageId));
    if (extras.length > 0) {
      const starts = extras.map((t) => t.planStart).filter(Boolean).sort();
      const ends = extras.map((t) => t.planEnd).filter(Boolean).sort();
      groups.push({
        id: '__extra__',
        title: 'Основные этапы проекта',
        tasks: extras,
        avg: Math.round(
          extras.reduce((acc, t) => acc + (Number(t.progress) || 0), 0) / extras.length
        ),
        start: starts[0] || '',
        end: ends[ends.length - 1] || '',
      });
    }

    return groups;
  }, [project]);

  const activeMaterials = useMemo(() => {
    if (!project) return [];
    return [
      {
        label: 'Коммерческое предложение',
        href: normalizeSafeExternalUrl(project.links?.proposalUrl || ''),
        icon: FileText,
      },
      {
        label: 'Обмерный план',
        href: normalizeSafeExternalUrl(project.links?.measurementUrl || ''),
        icon: Ruler,
      },
      {
        label: 'Материалы и визуализации',
        href: normalizeSafeExternalUrl(project.links?.folderUrl || ''),
        icon: FolderOpen,
      },
    ].filter((item) => item.href.length > 0);
  }, [project]);

  const projectTimeline = useMemo(() => {
    if (!project || project.workStages.length === 0) return null;
    const starts = project.workStages.map((s) => s.planStart).filter(Boolean).sort();
    const ends = project.workStages.map((s) => s.planEnd).filter(Boolean).sort();
    if (!starts.length || !ends.length) return null;
    return { start: starts[0], end: ends[ends.length - 1] };
  }, [project]);

  if (isLoading) {
    return (
      <div className="safe-top safe-bottom flex min-h-screen flex-col items-center justify-center bg-gradient-to-b from-[#F5FBFC] via-[#EDF7F9] to-[#F7FCFD] px-5 py-12 text-center">
        <StudioLogo brand={effectiveBrand} />
        <div className="bento-card mt-8 w-full max-w-md p-8">
          <div className="mx-auto h-7 w-7 animate-spin rounded-full border-2 border-[#CBD5E1] border-t-[#0D9488]" />
          <h1 className="mt-4 text-base font-semibold text-[#0F2936]">
            Загружаем статус вашего проекта...
          </h1>
          <p className="mt-1.5 text-xs text-[#547585]">
            Получаем актуальные этапы и сроки напрямую из студии.
          </p>
        </div>
      </div>
    );
  }

  if (!project) {
    return (
      <div className="safe-top safe-bottom flex min-h-screen flex-col items-center justify-center bg-gradient-to-b from-[#F5FBFC] via-[#EDF7F9] to-[#F7FCFD] px-5 py-12 text-center">
        <StudioLogo brand={effectiveBrand} />
        <div className="bento-card mt-8 max-w-md p-8">
          <h1 className="text-lg font-semibold text-[#0F2936]">Проект не найден</h1>
          <p className="mt-2 text-sm text-[#547585]">
            {errorMessage ||
              'Проверьте корректность ссылки или запросите актуальную ссылку у вашего дизайнера.'}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#F5FBFC] via-[#EDF7F9] to-[#F7FCFD] text-[#0F2936]">
      {/* Clean Minimal Brand Header (for locked guest link) */}
      {isLockedClient && (
        <header className="safe-top sticky top-0 z-20 border-b border-[#0EA5E9]/12 bg-white/88 backdrop-blur-md">
          <div className="mx-auto flex h-[64px] max-w-3xl items-center justify-between gap-3 px-4 sm:px-6">
            <StudioLogo compact={false} brand={effectiveBrand} />
            {onOpenInstallApp && (
              <button
                type="button"
                onClick={onOpenInstallApp}
                className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-[#0EA5E9]/22 bg-white px-3 text-[11px] font-semibold text-[#0F2936] transition-colors hover:border-[#0D9488] hover:text-[#0D9488]"
              >
                <Smartphone className="h-3.5 w-3.5 text-[#0D9488]" />
                <span>На экран</span>
              </button>
            )}
          </div>
        </header>
      )}

      <main className="safe-bottom mx-auto max-w-3xl px-4 py-6 sm:px-6 sm:py-10">
        {/* Internal Director Preview Selector (strictly hidden on guest links) */}
        {!isLockedClient && allProjects.length > 1 && onSelectPreviewProject && (
          <div className="mb-5 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#0EA5E9]/16 bg-white/85 px-4 py-2.5 text-xs">
            <span className="font-medium text-[#547585]">Объект для предпросмотра:</span>
            <select
              value={project.id}
              onChange={(e) => onSelectPreviewProject(e.target.value)}
              className="h-8 rounded-full border border-[#C5E6EC] bg-white px-3 text-xs font-semibold text-[#0F2936] focus:border-[#0D9488] focus:outline-none"
            >
              {allProjects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Project Hero & Overall Progress */}
        <section className="bento-card p-6 sm:p-8">
          {!isLockedClient && (
            <div className="mb-5">
              <StudioLogo variant="document" brand={effectiveBrand} />
            </div>
          )}

          <h1 className="text-2xl font-semibold tracking-tight text-[#0F2936] sm:text-3xl">
            {project.name}
          </h1>

          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#547585] sm:text-sm">
            {project.areaSqm > 0 && (
              <span className="font-mono font-medium text-[#0F2936]">{project.areaSqm} м²</span>
            )}
            {project.address && <span>{project.address}</span>}
            {projectTimeline && (
              <span className="inline-flex items-center gap-1.5 font-mono text-xs text-[#4C6D7C]">
                <Calendar className="h-3.5 w-3.5 text-[#0D9488]" />
                {formatDate(projectTimeline.start)} — {formatDate(projectTimeline.end)}
              </span>
            )}
          </div>

          {/* Overall Readiness Bar */}
          <div className="mt-6 rounded-2xl border border-[#0D9488]/18 bg-[#F4FBFD] p-4 sm:p-5">
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-xs font-medium text-[#4C6D7C] sm:text-sm">
                Общая готовность проекта
              </span>
              <span className="font-mono text-2xl font-bold tabular-nums text-[#0D9488]">
                {overallProgress}%
              </span>
            </div>
            <div className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-[#DCEFF4]">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#0D9488] to-[#0EA5E9] transition-all duration-300"
                style={{ width: `${overallProgress}%` }}
              />
            </div>
          </div>

          {/* Active Material Links (ONLY rendered if at least one safe http/https URL exists) */}
          {activeMaterials.length > 0 && (
            <div className="mt-5 flex flex-wrap gap-2">
              {activeMaterials.map((item) => {
                const Icon = item.icon;
                return (
                  <a
                    key={item.label}
                    href={item.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[38px] items-center gap-2 rounded-full border border-[#0EA5E9]/22 bg-white px-4 py-1.5 text-xs font-semibold text-[#0F2936] transition-colors hover:border-[#0D9488] hover:text-[#0D9488]"
                  >
                    <Icon className="h-3.5 w-3.5 text-[#0D9488]" />
                    <span>{item.label}</span>
                    <ExternalLink className="h-3 w-3 text-[#6B8B99]" />
                  </a>
                );
              })}
            </div>
          )}
        </section>

        {/* Work Stages & Timelines */}
        <section aria-label="Этапы и сроки проекта" className="mt-6 space-y-4">
          <div className="px-1">
            <h2 className="text-base font-semibold tracking-tight text-[#0F2936] sm:text-lg">
              Этапы и сроки реализации
            </h2>
          </div>

          {stageGroups.length === 0 ? (
            <div className="bento-card p-6 text-center text-sm text-[#547585]">
              График этапов проекта готовится и скоро появится здесь.
            </div>
          ) : (
            stageGroups.map((group, groupIdx) => (
              <div key={group.id} className="bento-card overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#0EA5E9]/12 bg-[#F4FAFC]/85 px-5 py-3.5 sm:px-6">
                  <div className="min-w-0">
                    <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#0D9488]">
                      Раздел {String(groupIdx + 1).padStart(2, '0')}
                    </div>
                    <h3 className="mt-0.5 text-sm font-semibold text-[#0F2936] sm:text-base">
                      {group.title}
                    </h3>
                  </div>
                  <div className="flex items-center gap-3">
                    {group.start && group.end && (
                      <span className="font-mono text-[11px] tabular-nums text-[#547585]">
                        {formatShortDate(group.start)} — {formatShortDate(group.end)}
                      </span>
                    )}
                    <span className="rounded-full bg-white px-2.5 py-0.5 font-mono text-xs font-bold tabular-nums text-[#0F2936] shadow-2xs">
                      {group.avg}%
                    </span>
                  </div>
                </div>

                <div className="divide-y divide-[#E6F4F7]">
                  {group.tasks.map((task) => {
                    const isDone = task.progress >= 100;
                    const isInProgress = task.progress > 0 && task.progress < 100;
                    return (
                      <div key={task.id} className="px-5 py-4 sm:px-6">
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex min-w-0 items-start gap-2.5">
                            {isDone ? (
                              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#0D9488]" />
                            ) : (
                              <Clock3
                                className={`mt-0.5 h-4 w-4 shrink-0 ${
                                  isInProgress ? 'text-[#0284C7]' : 'text-[#94B4C2]'
                                }`}
                              />
                            )}
                            <div className="min-w-0">
                              <div className="text-sm font-medium text-[#0F2936]">{task.title}</div>
                              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-[#547585]">
                                <span className="font-mono tabular-nums">
                                  {formatShortDate(task.planStart)} — {formatShortDate(task.planEnd)}
                                </span>
                                <span
                                  className={
                                    isDone
                                      ? 'font-medium text-[#0D9488]'
                                      : isInProgress
                                      ? 'font-medium text-[#0284C7]'
                                      : 'text-[#6B8B99]'
                                  }
                                >
                                  {isDone
                                    ? 'Выполнено'
                                    : isInProgress
                                    ? 'В работе'
                                    : 'Запланировано'}
                                </span>
                              </div>
                            </div>
                          </div>

                          <span className="shrink-0 font-mono text-xs font-semibold tabular-nums text-[#0F2936]">
                            {task.progress}%
                          </span>
                        </div>

                        <div className="mt-2.5 pl-6.5">
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#E5F4F8]">
                            <div
                              className={`h-full rounded-full ${
                                isDone
                                  ? 'bg-[#0D9488]'
                                  : isInProgress
                                  ? 'bg-[#0284C7]'
                                  : 'bg-[#CBD5E1]'
                              }`}
                              style={{ width: `${task.progress}%` }}
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </section>

        {/* Minimal Signature Footer */}
        <footer className="mt-10 flex flex-col items-center justify-center gap-2 border-t border-[#0EA5E9]/14 pt-6 text-center text-[11px] text-[#6B8B99]">
          <StudioLogo compact brand={effectiveBrand} />
          {brandContacts && (
            <span className="font-medium text-[#4C6D7C]">{brandContacts}</span>
          )}
          <span>Индивидуальная страница хода дизайн-проекта</span>
        </footer>
      </main>
    </div>
  );
};
