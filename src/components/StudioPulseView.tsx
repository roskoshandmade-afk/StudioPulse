import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  ChevronDown,
  ChevronUp,
  FilePlus2,
  Link2,
  Pencil,
  Plus,
  Search,
  Table2,
  Trash2,
  Users,
  Wallet,
} from 'lucide-react';
import { AppData, CostRoleGroup, Project, ProjectStatus, RolePermissions } from '../types';
import {
  calculateSpecialistWorkload,
  calculateStudioCashflow,
  calculateStudioPulse,
  formatCurrency,
  formatMonthLabel,
  getCurrentMonthIso,
  getProjectProgress,
} from '../utils/calculations';
import { canSeeAnyProjects, FULL_OWNER_PERMISSIONS } from '../utils/rolesAndBrand';
import { ArchitecturalDonutChart, DonutSlice } from './ArchitecturalDonutChart';

interface StudioPulseViewProps {
  data: AppData;
  permissions?: RolePermissions;
  assignedOnlyHint?: string;
  hasDemoProposals?: boolean;
  onSelectProject: (projectId: string) => void;
  onOpenNewProject: () => void;
  onCreateProposal: () => void;
  onEditProject: (project: Project) => void;
  onDeleteProject: (project: Project) => void;
  onDeleteAllDemo: () => void;
  onLoadDemo?: () => void;
  onCopyClientLink: (project: Project) => void;
  onUpdateProjectStatus: (projectId: string, status: ProjectStatus) => void;
  onOpenBackup: () => void;
  onOpenSpecialist: (specialistKey: string) => void;
}

type StatusFilter = 'Все' | ProjectStatus | 'Риск';

const STATUS_FILTERS: StatusFilter[] = ['Все', 'В работе', 'Риск', 'На паузе', 'Сдан'];
const PROJECT_STATUSES: ProjectStatus[] = ['В работе', 'На паузе', 'Заморожен', 'Сдан'];

const ROLE_COLORS: Record<CostRoleGroup, string> = {
  Дизайнер: '#0D9488',
  Визуализатор: '#0284C7',
  Чертёжник: '#4F46E5',
  Замеры: '#D97706',
  Комплектатор: '#7C3AED',
  'Руководитель проекта': '#0F766E',
  'Печать и логистика': '#E11D48',
  'Прочие роли': '#64748B',
};

function getTrafficSignal(level: 'ok' | 'warning' | 'critical') {
  if (level === 'critical') {
    return {
      label: 'Риск',
      dotClass: 'bg-[#E11D48]',
      badgeClass: 'border-[#FDA4AF]/75 bg-[#FFF1F2] text-[#BE123C]',
      cardAccentClass: 'border-[#FDA4AF]/70 bg-gradient-to-b from-[#FFF5F6] to-white',
    };
  }
  if (level === 'warning') {
    return {
      label: 'Внимание',
      dotClass: 'bg-[#D97706]',
      badgeClass: 'border-amber-300/75 bg-amber-50 text-[#B45309]',
      cardAccentClass: 'border-amber-200/80 bg-gradient-to-b from-[#FFFDF2] to-white',
    };
  }
  return {
    label: 'В норме',
    dotClass: 'bg-[#0D9488]',
    badgeClass: 'border-[#0D9488]/25 bg-[#F0FDFA] text-[#0F766E]',
    cardAccentClass: 'border-[#0EA5E9]/18 bg-white/92',
  };
}

export const StudioPulseView: React.FC<StudioPulseViewProps> = ({
  data,
  permissions = FULL_OWNER_PERMISSIONS,
  assignedOnlyHint,
  hasDemoProposals = false,
  onSelectProject,
  onOpenNewProject,
  onCreateProposal,
  onEditProject,
  onDeleteProject,
  onDeleteAllDemo,
  onLoadDemo,
  onCopyClientLink,
  onUpdateProjectStatus,
  onOpenSpecialist,
}) => {
  const isReadOnly = permissions.readOnlyMode;
  const canViewProjects = canSeeAnyProjects(permissions);
  const canEditProjects = permissions.canEditProjects && !isReadOnly;
  const canViewProjectFinances = permissions.canViewProjectFinances;
  const canViewStudioCash = permissions.canViewStudioCashAndAnalytics;
  const canManagePayroll =
    permissions.canViewTeamAndWorkload || permissions.canManagePayroll;
  const canUseProposalBuilder = permissions.canEditProposalsAndDocs && !isReadOnly;

  const [statusFilter, setStatusFilter] = useState<StatusFilter>('Все');
  const [searchQuery, setSearchQuery] = useState('');
  const [forecastMonth, setForecastMonth] = useState<string>(() => getCurrentMonthIso());

  // Collapsible long sections (clean summary counters when collapsed)
  const [showBudgetChart, setShowBudgetChart] = useState(true);
  const [showCostDonut, setShowCostDonut] = useState(true);
  const [showRisks, setShowRisks] = useState(false);
  const [showSpecialists, setShowSpecialists] = useState(false);
  const [showAccountingTable, setShowAccountingTable] = useState(false);

  const pulse = useMemo(() => calculateStudioPulse(data), [data]);
  const cashflow = useMemo(
    () => calculateStudioCashflow(data, forecastMonth),
    [data, forecastMonth]
  );

  const specialistsList = useMemo(() => {
    const map = calculateSpecialistWorkload(data.projects);
    return Object.values(map).sort((a, b) => b.totalBudget - a.totalBudget);
  }, [data.projects]);

  const hasDemoProjects = useMemo(
    () => data.projects.some((p) => p.isDemo || p.name.includes('[ДЕМО]')),
    [data.projects]
  );

  const filteredProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return data.projects.filter((project) => {
      if (statusFilter === 'Риск') {
        const fin = pulse.projectFinances[project.id];
        const fotRatio =
          fin && fin.fotLimitPercent > 0 ? fin.fotPercentOfContract / fin.fotLimitPercent : 0;
        if (!pulse.projectAtRisk[project.id] && fotRatio < 0.8) return false;
      } else if (statusFilter !== 'Все' && project.status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        project.name.toLowerCase().includes(q) ||
        project.address.toLowerCase().includes(q) ||
        project.clientContact.toLowerCase().includes(q)
      );
    });
  }, [data.projects, statusFilter, searchQuery, pulse]);

  const maxContract = useMemo(() => {
    const vals = data.projects.map((p) => pulse.projectFinances[p.id]?.contractTotal || 0);
    return Math.max(1, ...vals);
  }, [data.projects, pulse]);

  const donutSlices: DonutSlice[] = useMemo(
    () =>
      pulse.studioCostBreakdown.map((item) => ({
        id: item.group,
        label: item.group,
        value: item.amount,
        percent: item.percent,
        color: ROLE_COLORS[item.group] || '#64748B',
      })),
    [pulse.studioCostBreakdown]
  );

  const visibleRisks = useMemo(() => {
    if (canViewProjectFinances || canViewStudioCash) return pulse.risks;
    return pulse.risks.filter((r) => r.category === 'deadline');
  }, [pulse.risks, canViewProjectFinances, canViewStudioCash]);

  const criticalRiskCount = useMemo(
    () => visibleRisks.filter((r) => r.severity === 'critical').length,
    [visibleRisks]
  );

  return (
    <div className="space-y-6">
      {/* Compact Hero Bar */}
      <div className="flex flex-col justify-between gap-3 md:flex-row md:items-end">
        <div className="min-w-0">
          <div className="text-xs font-medium text-[#547585]">
            Объектов: <strong className="font-mono text-[#0F2936]">{data.projects.length}</strong> ·
            В работе:{' '}
            <strong className="font-mono text-[#0D9488]">{pulse.activeProjectsCount}</strong> ·
            Площадь:{' '}
            <strong className="font-mono text-[#0F2936]">{pulse.totalAreaSqm} м²</strong>
          </div>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#0F2936] sm:text-3xl">
            Пульс студии
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canUseProposalBuilder && (
            <button
              type="button"
              onClick={onCreateProposal}
              className="flex min-h-[40px] items-center gap-1.5 rounded-full border border-[#0D9488]/30 bg-white/95 px-4 text-xs font-semibold text-[#0F766E] transition-colors hover:bg-[#F0FDFA] whitespace-nowrap shrink-0"
            >
              <FilePlus2 className="h-3.5 w-3.5" strokeWidth={1.8} />
              Создать КП
            </button>
          )}
          {canEditProjects && (
            <button
              type="button"
              onClick={onOpenNewProject}
              className="btn-pulse flex min-h-[40px] items-center gap-1.5 rounded-full px-4 text-xs font-semibold whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" strokeWidth={1.9} />
              Новый проект
            </button>
          )}
        </div>
      </div>

      {/* Demo Banner */}
      {(hasDemoProjects || hasDemoProposals) && canEditProjects && (
        <div className="flex flex-col justify-between gap-2.5 rounded-2xl border border-[#0EA5E9]/24 bg-white/85 px-4 py-3 text-xs text-[#4C6D7C] sm:flex-row sm:items-center">
          <span>
            В рабочей области есть демонстрационные данные (проекты и/или КП). Вы можете полностью
            очистить их в один клик и продолжить работу с реальными проектами.
          </span>
          <button
            type="button"
            onClick={onDeleteAllDemo}
            className="self-start rounded-full border border-[#E11D48]/30 bg-[#FFF1F2] px-3 py-1.5 text-[11px] font-semibold text-[#BE123C] transition-colors hover:bg-[#E11D48] hover:text-white sm:self-auto whitespace-nowrap shrink-0"
          >
            Удалить демо-примеры
          </button>
        </div>
      )}

      {/* =====================================================================
          1. TOP SECTION: PROJECTS IN 2-COLUMN GRID (MOBILE 360-430px READY)
         ===================================================================== */}
      {canViewProjects && (
      <section aria-label="Объекты студии" className="space-y-3.5">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          {/* Status / Risk Filter Pills */}
          <div className="flex flex-wrap items-center gap-1 rounded-2xl border border-[#0EA5E9]/16 bg-white/85 p-1">
            {STATUS_FILTERS.map((st) => {
              const isRiskFilter = st === 'Риск';
              return (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`rounded-xl px-2.5 py-1.5 text-[11px] transition-all whitespace-nowrap sm:px-3 sm:text-xs ${
                    statusFilter === st
                      ? isRiskFilter
                        ? 'bg-[#E11D48] font-semibold text-white'
                        : 'btn-pulse font-semibold'
                      : 'font-medium text-[#4C6D7C] hover:bg-[#F2FAFC] hover:text-[#0F2936]'
                  }`}
                >
                  {st}
                  {isRiskFilter && pulse.riskProjectsCount > 0 && (
                    <span className="ml-1 font-mono">({pulse.riskProjectsCount})</span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Search Input */}
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#6B8B99]" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Поиск объекта или адреса..."
              className="h-9 w-full rounded-full border border-[#0EA5E9]/20 bg-white/95 pr-3.5 pl-8.5 text-xs text-[#0F2936] placeholder:text-[#8BA5B2] focus:border-[#0284C7] focus:outline-none"
            />
          </div>
        </div>

        {filteredProjects.length === 0 ? (
          <div className="bento-card flex flex-col items-center justify-center px-6 py-10 text-center">
            <p className="text-sm font-semibold text-[#0F2936]">
              {data.projects.length === 0
                ? assignedOnlyHint || 'У вас пока нет активных дизайн-проектов'
                : 'По выбранному фильтру объекты не найдены'}
            </p>
            {data.projects.length === 0 && !assignedOnlyHint && canEditProjects && (
              <p className="mt-1.5 max-w-md text-xs leading-relaxed text-[#547585]">
                Начните с создания первого объекта или загрузите готовый демо-пример, чтобы
                посмотреть расчёт ФОТ, график Ганта и КП (демо можно удалить в один клик).
              </p>
            )}
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
              {(data.projects.length > 0 || canEditProjects) && (
                <button
                  type="button"
                  onClick={
                    data.projects.length === 0
                      ? onOpenNewProject
                      : () => {
                          setStatusFilter('Все');
                          setSearchQuery('');
                        }
                  }
                  className="btn-pulse rounded-full px-4 py-2 text-xs font-semibold"
                >
                  {data.projects.length === 0 ? '+ Создать первый объект' : 'Сбросить фильтр'}
                </button>
              )}
              {data.projects.length === 0 && !assignedOnlyHint && canEditProjects && onLoadDemo && (
                <button
                  type="button"
                  onClick={onLoadDemo}
                  className="rounded-full border border-[#B5DFE8] bg-white px-4 py-2 text-xs font-semibold text-[#0F2936] transition-colors hover:border-[#0284C9] hover:text-[#0284C9]"
                >
                  Загрузить демо-пример
                </button>
              )}
            </div>
          </div>
        ) : (
          /* Strictly 2 columns on mobile (360-430px), 3 on lg, 4 on xl — zero overlap */
          <div className="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-3 xl:grid-cols-4">
            {filteredProjects.map((project) => {
              const fin = pulse.projectFinances[project.id];
              const progress = getProjectProgress(project);
              const fotUsageRatio =
                fin && fin.fotLimitPercent > 0 ? fin.fotPercentOfContract / fin.fotLimitPercent : 0;
              const rawRisk = pulse.projectRiskLevel[project.id] || 'ok';
              const effectiveRisk: 'ok' | 'warning' | 'critical' =
                rawRisk === 'critical'
                  ? 'critical'
                  : rawRisk === 'warning' || fotUsageRatio >= 0.8
                  ? 'warning'
                  : 'ok';
              const signal = getTrafficSignal(effectiveRisk);
              const riskReasons = pulse.projectRiskReasons[project.id] || [];

              return (
                <article
                  key={project.id}
                  className={`flex min-w-0 flex-col justify-between rounded-[18px] border p-3 shadow-[0_8px_24px_-12px_rgba(15,76,92,0.12)] transition-all hover:border-[#0D9488]/45 sm:rounded-[22px] sm:p-4 ${signal.cardAccentClass}`}
                >
                  {/* Card Body */}
                  <div className="min-w-0">
                    {/* Top Row: Traffic-Light Badge + Quick Status */}
                    <div className="flex items-center justify-between gap-1.5">
                      <span
                        className={`inline-flex max-w-full items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap ${signal.badgeClass}`}
                      >
                        <span
                          className={`h-1.5 w-1.5 shrink-0 rounded-full ${signal.dotClass}`}
                          aria-hidden="true"
                        />
                        <span className="truncate">{signal.label}</span>
                      </span>
                      <span className="truncate font-mono text-[10px] font-medium text-[#547585]">
                        {project.areaSqm} м²
                      </span>
                    </div>

                    {/* Project Title (never overlapped by any button) */}
                    <h2
                      onClick={() => onSelectProject(project.id)}
                      className="mt-2 line-clamp-2 cursor-pointer break-words text-[13px] font-semibold leading-snug text-[#0F2936] hover:text-[#0D9488] sm:text-sm"
                      title={project.name}
                    >
                      {project.name}
                    </h2>

                    <div className="mt-0.5 truncate text-[10px] text-[#547585] sm:text-[11px]">
                      {project.status}
                      {project.address ? ` · ${project.address}` : ''}
                    </div>

                    {/* Optional Compact Risk Reason */}
                    {riskReasons.length > 0 && (
                      <div className="mt-1.5 truncate text-[10px] font-semibold text-[#BE123C]">
                        {riskReasons[0]}
                      </div>
                    )}

                    {/* Progress Bar */}
                    <div className="mt-2.5">
                      <div className="flex items-center justify-between text-[10px]">
                        <span className="text-[#547585]">Готовность</span>
                        <span className="font-mono font-semibold tabular-nums text-[#0F2936]">
                          {progress}%
                        </span>
                      </div>
                      <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[#E5F4F8]">
                        <div
                          className={`h-full rounded-full ${
                            progress === 100
                              ? 'bg-[#0D9488]'
                              : effectiveRisk === 'critical'
                              ? 'bg-[#E11D48]'
                              : 'bg-[#0284C7]'
                          }`}
                          style={{ width: `${progress}%` }}
                        />
                      </div>
                    </div>

                    {/* Compact Financial Snapshot (strictly hidden if !canViewProjectFinances) */}
                    {canViewProjectFinances && fin && (
                      <div className="mt-2.5 grid grid-cols-2 gap-1.5 border-t border-[#0EA5E9]/12 pt-2 text-[10px] sm:text-[11px]">
                        <div className="min-w-0">
                          <div className="text-[#547585]">КП · {fin.paidPercent}%</div>
                          <div className="truncate font-mono font-semibold tabular-nums text-[#0F2936]">
                            {formatCurrency(fin.contractTotal)}
                          </div>
                        </div>
                        <div className="min-w-0 text-right">
                          <div className="text-[#547585]">
                            ФОТ{' '}
                            <span
                              className={
                                fin.isOverFotLimit
                                  ? 'font-bold text-[#E11D48]'
                                  : 'font-semibold text-[#0F2936]'
                              }
                            >
                              {fin.fotPercentOfContract.toFixed(0)}%
                            </span>
                          </div>
                          <div
                            className={`truncate font-mono font-semibold tabular-nums ${
                              fin.isNegativeMargin ? 'text-[#E11D48]' : 'text-[#0D9488]'
                            }`}
                          >
                            {fin.projectedMarginPercent.toFixed(0)}% маржа
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Dedicated Bottom Action Row — Zero Overlap with Title */}
                  <div className="mt-3 space-y-1.5 border-t border-[#0EA5E9]/12 pt-2.5">
                    <button
                      type="button"
                      onClick={() => onSelectProject(project.id)}
                      className="btn-pulse flex h-8 w-full items-center justify-center gap-1 rounded-xl px-2 text-[11px] font-semibold sm:h-9 sm:rounded-full sm:text-xs"
                    >
                      <span>Перейти</span>
                      <ArrowRight className="h-3.5 w-3.5 shrink-0" strokeWidth={1.8} />
                    </button>

                    <div className="flex items-center justify-between gap-1">
                      <button
                        type="button"
                        onClick={() => onCopyClientLink(project)}
                        className="flex h-7 flex-1 items-center justify-center rounded-lg border border-[#0EA5E9]/16 bg-white text-[#4C6D7C] transition-colors hover:border-[#0D9488] hover:text-[#0D9488]"
                        title="Скопировать гостевую ссылку для клиента"
                        aria-label="Скопировать ссылку клиенту"
                      >
                        <Link2 className="h-3 w-3" strokeWidth={1.7} />
                      </button>
                      {canEditProjects && (
                        <>
                          <button
                            type="button"
                            onClick={() => onEditProject(project)}
                            className="flex h-7 flex-1 items-center justify-center rounded-lg border border-[#0EA5E9]/16 bg-white text-[#4C6D7C] transition-colors hover:border-[#0284C7] hover:text-[#0284C7]"
                            title="Редактировать объект"
                            aria-label="Редактировать"
                          >
                            <Pencil className="h-3 w-3" strokeWidth={1.7} />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteProject(project)}
                            className="flex h-7 flex-1 items-center justify-center rounded-lg border border-[#0EA5E9]/16 bg-white text-[#4C6D7C] transition-colors hover:border-[#E11D48] hover:text-[#E11D48]"
                            title="Удалить объект"
                            aria-label="Удалить"
                          >
                            <Trash2 className="h-3 w-3" strokeWidth={1.7} />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
      )}

      {/* =====================================================================
          2. GENERAL FINANCIAL POSITION + CHARTS (ONLY IF canViewStudioCashAndAnalytics)
         ===================================================================== */}
      {canViewStudioCash && (
      <>
      <section aria-label="Общее финансовое положение" className="bento-card-balance p-4 sm:p-5">
        <div className="flex flex-col justify-between gap-3 md:flex-row md:items-center">
          <div className="flex flex-wrap items-center gap-4 sm:gap-6">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#0F6E6E]">
                <Wallet className="h-3.5 w-3.5 shrink-0" />
                <span>Касса студии сегодня</span>
              </div>
              <div
                className={`mt-0.5 font-mono text-xl font-bold tabular-nums sm:text-2xl ${
                  cashflow.cashOnHandToday < 0 ? 'text-[#E11D48]' : 'text-[#0D9488]'
                }`}
              >
                {cashflow.cashOnHandToday >= 0 ? '+' : ''}
                {formatCurrency(cashflow.cashOnHandToday)}
              </div>
            </div>

            <div className="h-8 w-[1px] bg-[#0D9488]/20 hidden sm:block" aria-hidden="true" />

            <div className="min-w-0">
              <div className="text-[11px] font-medium text-[#0F6E6E]">
                Прогноз «голого» остатка ({formatMonthLabel(forecastMonth)})
              </div>
              <div
                className={`mt-0.5 font-mono text-xl font-bold tabular-nums sm:text-2xl ${
                  cashflow.forecastBareBalance < 0 ? 'text-[#E11D48]' : 'text-[#0F2936]'
                }`}
              >
                {cashflow.forecastBareBalance >= 0 ? '+' : ''}
                {formatCurrency(cashflow.forecastBareBalance)}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 self-start rounded-full border border-[#0D9488]/25 bg-white/90 px-3 py-1.5 md:self-auto">
            <Calendar className="h-3.5 w-3.5 text-[#0D9488]" />
            <input
              type="month"
              aria-label="Месяц прогноза остатка"
              value={forecastMonth}
              onChange={(e) => setForecastMonth(e.target.value || getCurrentMonthIso())}
              className="bg-transparent font-mono text-xs font-semibold text-[#0F2936] focus:outline-none"
            />
          </div>
        </div>
      </section>

      {/* Financial Charts Grid */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Chart 1: Бюджет КП vs Получено vs Затраты (Collapsible) */}
        <section className="bento-card overflow-hidden lg:col-span-7">
          <button
            type="button"
            onClick={() => setShowBudgetChart((v) => !v)}
            className="flex w-full items-center justify-between gap-2 border-b border-[#0EA5E9]/12 px-4 py-3.5 text-left sm:px-6 sm:py-4"
          >
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-[#0F2936] sm:text-base">
                Бюджет КП{' '}
                <span className="font-mono text-xs font-medium text-[#547585]">
                  ({data.projects.length})
                </span>
              </h2>
              <p className="mt-0.5 text-[11px] text-[#547585]">
                Договор: {formatCurrency(pulse.totalContract)} · Получено:{' '}
                {formatCurrency(pulse.totalPaid)}
              </p>
            </div>
            {showBudgetChart ? (
              <ChevronUp className="h-4 w-4 shrink-0 text-[#547585]" />
            ) : (
              <ChevronDown className="h-4 w-4 shrink-0 text-[#547585]" />
            )}
          </button>

          {showBudgetChart && (
            <div className="space-y-3.5 p-4 sm:p-6">
              <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#547585]">
                <span className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#CBD5E1]" />
                  Бюджет КП
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#0D9488]" />
                  Получено
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#0284C7]" />
                  Затраты (ФОТ + расходы)
                </span>
              </div>

              {data.projects.length === 0 ? (
                <div className="py-6 text-center text-xs text-[#547585]">
                  Нет объектов для сравнения бюджетов
                </div>
              ) : (
                <div className="space-y-3">
                  {data.projects.map((p) => {
                    const fin = pulse.projectFinances[p.id];
                    if (!fin) return null;
                    const contractW = Math.min(100, (fin.contractTotal / maxContract) * 100);
                    const paidW = Math.min(100, (fin.paidTotal / maxContract) * 100);
                    const costW = Math.min(100, (fin.totalCosts / maxContract) * 100);
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => onSelectProject(p.id)}
                        className="block w-full rounded-xl border border-transparent p-2 text-left transition-colors hover:border-[#0EA5E9]/20 hover:bg-[#F4FAFC]"
                      >
                        <div className="flex items-baseline justify-between gap-2 text-xs">
                          <span className="truncate font-semibold text-[#0F2936]">{p.name}</span>
                          <span className="shrink-0 font-mono text-[11px] tabular-nums text-[#547585]">
                            {formatCurrency(fin.contractTotal)}
                          </span>
                        </div>
                        <div className="mt-1.5 space-y-1">
                          <div className="h-2 w-full overflow-hidden rounded-full bg-[#EDF6F9]">
                            <div
                              className="h-full rounded-full bg-[#CBD5E1]"
                              style={{ width: `${contractW}%` }}
                            />
                          </div>
                          <div className="h-2 w-full overflow-hidden rounded-full bg-[#EDF6F9]">
                            <div
                              className="h-full rounded-full bg-[#0D9488]"
                              style={{ width: `${paidW}%` }}
                            />
                          </div>
                          <div className="h-2 w-full overflow-hidden rounded-full bg-[#EDF6F9]">
                            <div
                              className={`h-full rounded-full ${
                                fin.isOverFotLimit ? 'bg-[#E11D48]' : 'bg-[#0284C7]'
                              }`}
                              style={{ width: `${costW}%` }}
                            />
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </section>

        {/* Chart 2: Структура затрат студии (Collapsible) */}
        <section className="bento-card overflow-hidden lg:col-span-5">
          <button
            type="button"
            onClick={() => setShowCostDonut((v) => !v)}
            className="flex w-full items-center justify-between gap-2 border-b border-[#0EA5E9]/12 px-4 py-3.5 text-left sm:px-6 sm:py-4"
          >
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-[#0F2936] sm:text-base">
                Структура затрат студии
              </h2>
              <p className="mt-0.5 text-[11px] text-[#547585]">
                Всего по проектам: {formatCurrency(pulse.totalCosts)}
              </p>
            </div>
            {showCostDonut ? (
              <ChevronUp className="h-4 w-4 shrink-0 text-[#547585]" />
            ) : (
              <ChevronDown className="h-4 w-4 shrink-0 text-[#547585]" />
            )}
          </button>

          {showCostDonut && (
            <div className="p-4 sm:p-6">
              <ArchitecturalDonutChart
                slices={donutSlices}
                centerLabel="Затраты"
                centerValue={formatCurrency(pulse.totalCosts)}
                centerSublabel={`ФОТ ${
                  pulse.totalContract > 0
                    ? ((pulse.totalFot / pulse.totalContract) * 100).toFixed(0)
                    : 0
                }%`}
                size={180}
              />
            </div>
          )}
        </section>
      </div>
      </>
      )}

      {/* =====================================================================
          3. COLLAPSIBLE RISK ZONES & «СОТРУДНИКИ И ОБЪЁМЫ» (COMPACT CARDS)
         ===================================================================== */}
      <div className={`grid grid-cols-1 gap-5 ${canManagePayroll ? 'lg:grid-cols-2' : ''}`}>
        {/* Collapsible Risk Alerts */}
        <section className="bento-card overflow-hidden">
          <button
            type="button"
            onClick={() => setShowRisks((v) => !v)}
            className="flex w-full items-center justify-between gap-2 px-4 py-3.5 text-left sm:px-6 sm:py-4"
          >
            <div className="flex min-w-0 items-center gap-2">
              <AlertTriangle
                className={`h-4 w-4 shrink-0 ${
                  criticalRiskCount > 0
                    ? 'text-[#E11D48]'
                    : visibleRisks.length > 0
                    ? 'text-[#D97706]'
                    : 'text-[#0D9488]'
                }`}
              />
              <span className="truncate text-sm font-semibold text-[#0F2936] sm:text-base">
                Зоны риска
              </span>
              <span
                className={`rounded-full px-2 py-0.5 font-mono text-[11px] font-semibold ${
                  criticalRiskCount > 0
                    ? 'bg-[#FFF1F2] text-[#BE123C]'
                    : visibleRisks.length > 0
                    ? 'bg-amber-50 text-[#B45309]'
                    : 'bg-[#F0FDFA] text-[#0F766E]'
                }`}
              >
                {visibleRisks.length}
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-2 text-xs text-[#547585]">
              {!showRisks && visibleRisks.length > 0 && (
                <span className="hidden sm:inline">
                  {criticalRiskCount > 0 ? `Критичных: ${criticalRiskCount}` : 'На контроле'}
                </span>
              )}
              {showRisks ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </div>
          </button>

          {showRisks && (
            <div className="border-t border-[#0EA5E9]/12 p-4 sm:px-6">
              {visibleRisks.length === 0 ? (
                <div className="rounded-xl bg-[#F0FDFA] px-4 py-3 text-xs font-medium text-[#0F766E]">
                  Все объекты в пределах графика и рабочих параметров.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {visibleRisks.map((risk) => (
                    <div
                      key={risk.id}
                      onClick={() => risk.projectId && canViewProjects && onSelectProject(risk.projectId)}
                      className={`rounded-xl border p-3 text-xs transition-colors ${
                        risk.projectId && canViewProjects ? 'cursor-pointer' : ''
                      } ${
                        risk.severity === 'critical'
                          ? 'border-[#FDA4AF]/75 bg-[#FFF1F2]/75 hover:bg-[#FFE4E6]/75'
                          : 'border-amber-200 bg-amber-50/65 hover:bg-amber-50'
                      }`}
                    >
                      <div className="font-semibold text-[#0F2936]">{risk.title}</div>
                      <div className="mt-0.5 text-[11px] text-[#4C6D7C]">{risk.detail}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>

        {/* Collapsible «Сотрудники и объёмы» (ONLY IF canManagePayroll) */}
        {canManagePayroll && (
        <section className="bento-card overflow-hidden">
          <button
            type="button"
            onClick={() => setShowSpecialists((v) => !v)}
            className="flex w-full items-center justify-between gap-2 px-4 py-3.5 text-left sm:px-6 sm:py-4"
          >
            <div className="flex min-w-0 items-center gap-2">
              <Users className="h-4 w-4 shrink-0 text-[#0D9488]" />
              <span className="truncate text-sm font-semibold text-[#0F2936] sm:text-base">
                Сотрудники и объёмы
              </span>
              <span className="rounded-full bg-[#EEF8FA] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#0F2936]">
                {specialistsList.length}
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-2 text-xs text-[#547585]">
              {!showSpecialists && specialistsList.length > 0 && (
                <span className="hidden sm:inline">Загрузка и выплаты</span>
              )}
              {showSpecialists ? (
                <ChevronUp className="h-4 w-4" />
              ) : (
                <ChevronDown className="h-4 w-4" />
              )}
            </div>
          </button>

          {showSpecialists && (
            <div className="border-t border-[#0EA5E9]/12 p-4 sm:px-6">
              {specialistsList.length === 0 ? (
                <div className="rounded-xl bg-[#F8FCFD] px-4 py-3 text-xs text-[#547585]">
                  Назначьте исполнителей в сметах объектов, чтобы видеть их загрузку и объёмы.
                </div>
              ) : (
                <div className="divide-y divide-[#E4F3F7]">
                  {specialistsList.map((sp) => (
                    <div
                      key={sp.key}
                      className="flex flex-wrap items-center justify-between gap-2.5 py-2.5 first:pt-0 last:pb-0"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-xs font-semibold text-[#0F2936] sm:text-sm">
                          {sp.displayName}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 font-mono text-[11px] tabular-nums text-[#547585]">
                          <span>Объектов: {sp.projectsCount}</span>
                          <span>План: {formatCurrency(sp.totalBudget)}</span>
                          <span className="text-[#0D9488]">
                            Выпл.: {formatCurrency(sp.totalPaid)}
                          </span>
                          {sp.totalRemaining > 0 && (
                            <span className="text-[#B45309]">
                              Ост.: {formatCurrency(sp.totalRemaining)}
                            </span>
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onOpenSpecialist(sp.key)}
                        className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full border border-[#0D9488]/30 bg-[#F0FDFA] px-3 text-[11px] font-semibold text-[#0F766E] transition-colors hover:bg-[#0D9488] hover:text-white"
                      >
                        Перейти
                        <ArrowRight className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>
        )}
      </div>

      {/* =====================================================================
          4. BOTTOM ACCOUNTING SECTION: ONLY IF canViewStudioCashAndAnalytics
         ===================================================================== */}
      {canViewStudioCash && (
      <section aria-label="Сводная бухгалтерия по проектам" className="space-y-4">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
          <div className="bento-card min-w-0 p-4">
            <div className="text-[11px] font-medium text-[#547585]">Портфель по КП</div>
            <div className="mt-1 truncate font-mono text-lg font-semibold tabular-nums text-[#0F2936] sm:text-xl">
              {formatCurrency(pulse.totalContract)}
            </div>
            <div className="mt-1 text-[11px] text-[#547585]">
              Дебиторка: {formatCurrency(pulse.totalReceivables)}
            </div>
          </div>

          <div className="bento-card min-w-0 p-4">
            <div className="text-[11px] font-medium text-[#547585]">Получено от клиентов</div>
            <div className="mt-1 truncate font-mono text-lg font-semibold tabular-nums text-[#0D9488] sm:text-xl">
              {formatCurrency(pulse.totalPaid)}
            </div>
            <div className="mt-1 text-[11px] text-[#547585]">
              {pulse.totalContract > 0
                ? `${Math.round((pulse.totalPaid / pulse.totalContract) * 100)}% от портфеля`
                : '0%'}
            </div>
          </div>

          <div className="bento-card min-w-0 p-4">
            <div className="text-[11px] font-medium text-[#547585]">Затраты и ФОТ (план)</div>
            <div className="mt-1 truncate font-mono text-lg font-semibold tabular-nums text-[#0F2936] sm:text-xl">
              {formatCurrency(pulse.totalCosts)}
            </div>
            <div className="mt-1 text-[11px] text-[#547585]">
              Выплачено: {formatCurrency(pulse.totalCostsPaid)}
            </div>
          </div>

          <div className="bento-card min-w-0 p-4">
            <div className="text-[11px] font-medium text-[#547585]">Прогноз прибыли</div>
            <div
              className={`mt-1 truncate font-mono text-lg font-semibold tabular-nums sm:text-xl ${
                pulse.totalMargin < 0 ? 'text-[#E11D48]' : 'text-[#0D9488]'
              }`}
            >
              {formatCurrency(pulse.totalMargin)}
            </div>
            <div className="mt-1 text-[11px] text-[#547585]">
              Маржа: {pulse.averageMarginPercent.toFixed(1)}%
            </div>
          </div>
        </div>

        {/* Collapsible Accounting Registry Table */}
        <div className="bento-card overflow-hidden">
          <button
            type="button"
            onClick={() => setShowAccountingTable((v) => !v)}
            className="flex w-full items-center justify-between gap-2 px-4 py-3.5 text-left sm:px-6"
          >
            <div className="flex min-w-0 items-center gap-2">
              <Table2 className="h-4 w-4 shrink-0 text-[#0284C7]" />
              <span className="truncate text-sm font-semibold text-[#0F2936]">
                Сводная бухгалтерская таблица объектов
              </span>
              <span className="font-mono text-xs text-[#547585]">({filteredProjects.length})</span>
            </div>
            {showAccountingTable ? (
              <ChevronUp className="h-4 w-4 shrink-0 text-[#547585]" />
            ) : (
              <ChevronDown className="h-4 w-4 shrink-0 text-[#547585]" />
            )}
          </button>

          {showAccountingTable && (
            <div className="overflow-x-auto border-t border-[#0EA5E9]/14">
              <table className="w-full min-w-[820px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#0EA5E9]/14 bg-[#EFF9FB] text-[11px] font-semibold text-[#0F2936]">
                    <th className="px-4 py-3">Объект</th>
                    <th className="px-3 py-3">Статус</th>
                    <th className="px-3 py-3 text-right">КП</th>
                    <th className="px-3 py-3 text-right">Оплачено</th>
                    <th className="px-3 py-3 text-right">Затраты / ФОТ</th>
                    <th className="px-3 py-3 text-right">Маржа</th>
                    <th className="px-4 py-3 text-right">Переход</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4F3F7]">
                  {filteredProjects.map((project) => {
                    const fin = pulse.projectFinances[project.id];
                    if (!fin) return null;
                    return (
                      <tr key={project.id} className="hover:bg-[#F4FAFC]">
                        <td className="px-4 py-3 font-semibold text-[#0F2936]">
                          <div>{project.name}</div>
                          <div className="text-[11px] font-normal text-[#547585]">
                            {project.areaSqm} м²
                          </div>
                        </td>
                        <td className="px-3 py-3">
                          {canEditProjects ? (
                            <select
                              aria-label={`Статус ${project.name}`}
                              value={project.status}
                              onChange={(e) =>
                                onUpdateProjectStatus(project.id, e.target.value as ProjectStatus)
                              }
                              className="h-7 rounded-full border border-[#C5E6EC] bg-white px-2.5 text-[11px] font-medium text-[#0F2936]"
                            >
                              {PROJECT_STATUSES.map((st) => (
                                <option key={st} value={st}>
                                  {st}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <span className="rounded-full border border-[#C5E6EC] bg-[#F4FAFC] px-2.5 py-0.5 text-[11px] font-medium text-[#0F2936]">
                              {project.status}
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-3 text-right font-mono font-semibold tabular-nums whitespace-nowrap">
                          {formatCurrency(fin.contractTotal)}
                        </td>
                        <td className="px-3 py-3 text-right font-mono tabular-nums whitespace-nowrap text-[#0D9488]">
                          {formatCurrency(fin.paidTotal)} ({fin.paidPercent}%)
                        </td>
                        <td className="px-3 py-3 text-right font-mono tabular-nums whitespace-nowrap">
                          <div>{formatCurrency(fin.totalCosts)}</div>
                          <div
                            className={`text-[10px] ${
                              fin.isOverFotLimit ? 'font-bold text-[#E11D48]' : 'text-[#547585]'
                            }`}
                          >
                            ФОТ {fin.fotPercentOfContract.toFixed(1)}%
                          </div>
                        </td>
                        <td
                          className={`px-3 py-3 text-right font-mono font-semibold tabular-nums whitespace-nowrap ${
                            fin.isNegativeMargin ? 'text-[#E11D48]' : 'text-[#0D9488]'
                          }`}
                        >
                          {formatCurrency(fin.projectedMarginAmount)} (
                          {fin.projectedMarginPercent.toFixed(1)}%)
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          {canViewProjects && (
                            <button
                              type="button"
                              onClick={() => onSelectProject(project.id)}
                              className="btn-pulse h-7 rounded-full px-3 text-[11px] font-semibold"
                            >
                              Перейти
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
      )}
    </div>
  );
};
