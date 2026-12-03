import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowUpRight,
  Building2,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Eye,
  FileCheck2,
  FilePlus2,
  FileText,
  Gift,
  Home,
  Pencil,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  CommercialProposal,
  Project,
  ProposalDiscountType,
  ProposalObjectType,
  ProposalPaymentTemplate,
  ProposalStatus,
  ProposalTariffKey,
  StudioBrandSettings,
} from '../types';
import { formatCurrency, formatDate } from '../utils/calculations';
import { exportProposalPdf } from '../utils/exportProposalPdf';
import {
  calculateProposalFinancials,
  calculateRecommendedDiscount,
  DEFAULT_BONUS_TEXT,
  DEFAULT_HANDOVER_ITEMS,
  DEFAULT_OUTSIDE_PROJECT_ITEMS,
  DEFAULT_WHATS_MORE_ITEMS,
  getDefaultDeliverablesForTemplate,
  getDefaultDurationLabel,
  getDefaultStageDays,
  PROPOSAL_TARIFF_LIST,
  PROPOSAL_TARIFFS,
} from '../utils/proposals';
import { StudioLogo } from './StudioLogo';
import { getBrandContacts, getDisplayStudioName } from '../utils/rolesAndBrand';

interface ProposalBuilderViewProps {
  proposals: CommercialProposal[];
  selectedProposalId: string | null;
  projects: Project[];
  brandSettings: StudioBrandSettings;
  defaultFotLimitPercent?: number;
  onSelectProposal: (id: string) => void;
  onCreateProposal: () => void;
  onDuplicateProposal: (proposal: CommercialProposal) => void;
  onUpdateProposal: (proposal: CommercialProposal) => void;
  onDeleteProposal: (proposal: CommercialProposal) => void;
  onConvertToProject: (proposal: CommercialProposal) => void;
  onOpenProject: (projectId: string) => void;
  onNotify: (text: string, type?: 'default' | 'error') => void;
}

const PROPOSAL_STATUSES: ProposalStatus[] = [
  'Черновик',
  'Отправлено клиенту',
  'Согласовано',
];

function getStatusPillClass(status: ProposalStatus): string {
  switch (status) {
    case 'Согласовано':
      return 'border-[#0D9488]/30 bg-[#F0FDFA] text-[#0F766E]';
    case 'Отправлено клиенту':
      return 'border-[#0284C7]/28 bg-[#F0F9FF] text-[#0369A1]';
    default:
      return 'border-[#94A3B8]/35 bg-[#F8FAFC] text-[#475569]';
  }
}

function hydrateProposalDefaults(p: CommercialProposal): CommercialProposal {
  return {
    ...p,
    durationLabel: (p.durationLabel || '').trim() || getDefaultDurationLabel(p.paymentTemplate),
    outsideProjectItems:
      p.outsideProjectItems && p.outsideProjectItems.length > 0
        ? p.outsideProjectItems
        : [...DEFAULT_OUTSIDE_PROJECT_ITEMS],
    whatsMoreItems:
      p.whatsMoreItems && p.whatsMoreItems.length > 0
        ? p.whatsMoreItems
        : [...DEFAULT_WHATS_MORE_ITEMS],
    bonusText: typeof p.bonusText === 'string' ? p.bonusText : DEFAULT_BONUS_TEXT,
    handoverItems:
      p.handoverItems && p.handoverItems.length > 0
        ? p.handoverItems
        : [...DEFAULT_HANDOVER_ITEMS],
  };
}

export const ProposalBuilderView: React.FC<ProposalBuilderViewProps> = ({
  proposals,
  selectedProposalId,
  projects,
  brandSettings,
  defaultFotLimitPercent = 45,
  onSelectProposal,
  onCreateProposal,
  onDuplicateProposal,
  onUpdateProposal,
  onDeleteProposal,
  onConvertToProject,
  onOpenProject,
  onNotify,
}) => {
  const [mobilePane, setMobilePane] = useState<'editor' | 'preview'>('editor');
  const [statusFilter, setStatusFilter] = useState<'Все' | ProposalStatus>('Все');
  const [isExportingPdf, setIsExportingPdf] = useState(false);

  const [newDeliverableText, setNewDeliverableText] = useState('');
  const [newOutsideText, setNewOutsideText] = useState('');
  const [newWhatsMoreText, setNewWhatsMoreText] = useState('');
  const [newHandoverText, setNewHandoverText] = useState('');

  const convertingLockRef = useRef<string | null>(null);

  const activeProposalFromStore = useMemo(() => {
    if (!proposals.length) return null;
    if (selectedProposalId) {
      const found = proposals.find((p) => p.id === selectedProposalId);
      if (found) return found;
    }
    return proposals[0];
  }, [proposals, selectedProposalId]);

  // Isolated local draft keyed strictly by proposal ID — prevents mobile keyboard
  // and background Supabase refreshes from ever resetting in-progress form fields.
  const [draft, setDraft] = useState<CommercialProposal | null>(() =>
    activeProposalFromStore ? hydrateProposalDefaults(activeProposalFromStore) : null
  );
  const loadedProposalIdRef = useRef<string | null>(activeProposalFromStore?.id || null);

  // Sync draft ONLY when switching to a different proposal ID (or when list becomes empty)
  useEffect(() => {
    const nextId = activeProposalFromStore?.id || null;
    if (!nextId) {
      loadedProposalIdRef.current = null;
      setDraft(null);
      return;
    }
    if (loadedProposalIdRef.current !== nextId && activeProposalFromStore) {
      loadedProposalIdRef.current = nextId;
      setDraft(hydrateProposalDefaults(activeProposalFromStore));
    }
  }, [activeProposalFromStore?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Also mirror convertedProjectId when 1-click conversion succeeds without touching other fields
  useEffect(() => {
    if (
      activeProposalFromStore &&
      draft &&
      activeProposalFromStore.id === draft.id &&
      activeProposalFromStore.convertedProjectId !== draft.convertedProjectId
    ) {
      setDraft((prev) =>
        prev
          ? {
              ...prev,
              convertedProjectId: activeProposalFromStore.convertedProjectId,
              status: activeProposalFromStore.status,
            }
          : prev
      );
    }
  }, [
    activeProposalFromStore?.id,
    activeProposalFromStore?.convertedProjectId,
    activeProposalFromStore?.status,
  ]); // eslint-disable-line react-hooks/exhaustive-deps

  const patchDraft = (patch: Partial<CommercialProposal>) => {
    setDraft((prev) => {
      if (!prev) return prev;
      const next: CommercialProposal = {
        ...prev,
        ...patch,
        updatedAt: new Date().toISOString(),
      };
      onUpdateProposal(next);
      return next;
    });
  };

  const filteredProposals = useMemo(() => {
    if (statusFilter === 'Все') return proposals;
    return proposals.filter((p) => p.status === statusFilter);
  }, [proposals, statusFilter]);

  const pipelineStats = useMemo(() => {
    let totalQuoted = 0;
    let approvedCount = 0;
    for (const p of proposals) {
      const f = calculateProposalFinancials(p);
      totalQuoted += f.finalTotal;
      if (p.status === 'Согласовано') approvedCount += 1;
    }
    return { totalQuoted, approvedCount };
  }, [proposals]);

  const financials = useMemo(
    () => (draft ? calculateProposalFinancials(draft) : null),
    [draft]
  );

  const discountRec = useMemo(
    () => (draft ? calculateRecommendedDiscount(draft, defaultFotLimitPercent) : null),
    [draft, defaultFotLimitPercent]
  );

  const linkedProject = useMemo(() => {
    if (!draft?.convertedProjectId) return null;
    return projects.find((pr) => pr.id === draft.convertedProjectId) || null;
  }, [draft, projects]);

  const isTwoStage = draft?.paymentTemplate === '2-stage-50-50';
  const selectedTariff = draft
    ? PROPOSAL_TARIFFS[draft.tariffKey] || PROPOSAL_TARIFFS.full
    : PROPOSAL_TARIFFS.full;

  const handleSelectTariff = (tariffKey: ProposalTariffKey) => {
    if (!draft) return;
    const preset = PROPOSAL_TARIFFS[tariffKey];
    patchDraft({
      tariffKey,
      ratePerSqm: preset.defaultRatePerSqm,
      deliverables: getDefaultDeliverablesForTemplate(tariffKey, draft.paymentTemplate),
      stageWorkingDays: getDefaultStageDays(tariffKey, draft.paymentTemplate),
    });
  };

  const handleSelectPaymentTemplate = (template: ProposalPaymentTemplate) => {
    if (!draft) return;
    patchDraft({
      paymentTemplate: template,
      durationLabel: getDefaultDurationLabel(template),
      stageWorkingDays: getDefaultStageDays(draft.tariffKey, template),
      deliverables: getDefaultDeliverablesForTemplate(draft.tariffKey, template),
      deductMeasurementAdvance: template === '3-stage-30-50-20' ? draft.deductMeasurementAdvance : false,
    });
  };

  const handleApplyRecommendedDiscount = (asMode: 'fixed' | 'percent') => {
    if (!draft || !discountRec) return;
    const safeRub = Math.max(0, discountRec.recommendedDiscountRub);
    const safePct = Math.max(0, discountRec.recommendedDiscountPercent);
    if (asMode === 'percent') {
      patchDraft({
        discountType: 'percent',
        discountValue: safePct,
      });
      onNotify(`Подставлена рекомендуемая скидка ${safePct}%`);
    } else {
      patchDraft({
        discountType: 'fixed',
        discountValue: safeRub,
      });
      onNotify(`Подставлена рекомендуемая скидка ${formatCurrency(safeRub)}`);
    }
  };

  const handleDownloadPdf = async () => {
    if (!draft || !financials) return;
    if (!financials.isAreaValid) {
      onNotify('Укажите площадь объекта больше 0 м² перед скачиванием PDF', 'error');
      return;
    }
    setIsExportingPdf(true);
    try {
      await exportProposalPdf(draft, brandSettings);
      onNotify(`PDF сформирован и скачан (${draft.number})`);
    } catch (err) {
      onNotify(
        err instanceof Error ? `Ошибка экспорта PDF: ${err.message}` : 'Не удалось создать PDF',
        'error'
      );
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handleConvertClick = () => {
    if (!draft || !financials) return;
    if (linkedProject) {
      onOpenProject(linkedProject.id);
      return;
    }
    if (!financials.isAreaValid) {
      onNotify('Укажите корректную площадь объекта (больше 0 м²)', 'error');
      return;
    }
    if (convertingLockRef.current === draft.id) return;
    convertingLockRef.current = draft.id;
    onConvertToProject(draft);
    window.setTimeout(() => {
      if (convertingLockRef.current === draft.id) {
        convertingLockRef.current = null;
      }
    }, 1200);
  };

  const updateStringList = (
    field: 'deliverables' | 'outsideProjectItems' | 'whatsMoreItems' | 'handoverItems',
    idx: number,
    val: string
  ) => {
    if (!draft) return;
    const list = [...(draft[field] || [])];
    list[idx] = val;
    patchDraft({ [field]: list });
  };

  const removeFromStringList = (
    field: 'deliverables' | 'outsideProjectItems' | 'whatsMoreItems' | 'handoverItems',
    idx: number
  ) => {
    if (!draft) return;
    patchDraft({ [field]: (draft[field] || []).filter((_, i) => i !== idx) });
  };

  const appendToStringList = (
    field: 'deliverables' | 'outsideProjectItems' | 'whatsMoreItems' | 'handoverItems',
    raw: string,
    clearFn: () => void
  ) => {
    if (!draft) return;
    const trimmed = raw.trim();
    if (!trimmed) return;
    patchDraft({ [field]: [...(draft[field] || []), trimmed] });
    clearFn();
  };

  const enabledExtras = draft ? draft.extraOptions.filter((o) => o.enabled) : [];
  const handoverItems =
    draft?.handoverItems && draft.handoverItems.length > 0
      ? draft.handoverItems
      : DEFAULT_HANDOVER_ITEMS;
  const outsideItems =
    draft?.outsideProjectItems && draft.outsideProjectItems.length > 0
      ? draft.outsideProjectItems
      : DEFAULT_OUTSIDE_PROJECT_ITEMS;
  const whatsMoreItems =
    draft?.whatsMoreItems && draft.whatsMoreItems.length > 0
      ? draft.whatsMoreItems
      : DEFAULT_WHATS_MORE_ITEMS;

  return (
    <div className="space-y-5">
      {/* Top Hero */}
      <div className="no-print flex flex-col justify-between gap-3 md:flex-row md:items-end">
        <div>
          <div className="text-xs font-medium text-[#547585]">
            Коммерческие предложения · {proposals.length} док. · Согласовано:{' '}
            <strong className="font-mono text-[#0D9488]">{pipelineStats.approvedCount}</strong> ·
            Портфель:{' '}
            <strong className="font-mono text-[#0F2936]">
              {formatCurrency(pipelineStats.totalQuoted)}
            </strong>
          </div>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#0F2936] sm:text-3xl">
            Конструктор КП
          </h1>
        </div>
        <button
          type="button"
          onClick={onCreateProposal}
          className="btn-pulse flex min-h-[40px] items-center gap-1.5 self-start rounded-full px-4 py-2 text-xs font-semibold md:self-auto whitespace-nowrap shrink-0"
        >
          <FilePlus2 className="h-3.5 w-3.5" strokeWidth={1.8} />
          Создать КП
        </button>
      </div>

      {/* Proposals History Strip */}
      <section className="no-print bento-card p-4" aria-label="История коммерческих предложений">
        <div className="flex flex-col justify-between gap-2.5 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#0F2936]">
            <FileText className="h-4 w-4 text-[#0D9488]" />
            <span>История КП ({filteredProposals.length})</span>
          </div>

          <div className="flex flex-wrap items-center gap-1 rounded-full border border-[#0EA5E9]/16 bg-[#F2FAFC] p-1">
            {(['Все', ...PROPOSAL_STATUSES] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`rounded-full px-2.5 py-1 text-[11px] transition-all whitespace-nowrap ${
                  statusFilter === st
                    ? 'btn-pulse font-semibold'
                    : 'font-medium text-[#4C6D7C] hover:bg-white hover:text-[#0F2936]'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        {filteredProposals.length === 0 ? (
          <div className="mt-3 flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#B5DFE8] bg-[#F4FBFD]/80 px-5 py-7 text-center">
            <p className="text-sm font-medium text-[#0F2936]">Нет коммерческих предложений</p>
            <button
              type="button"
              onClick={onCreateProposal}
              className="btn-pulse mt-3 inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold"
            >
              <Plus className="h-3.5 w-3.5" />
              Создать первое КП
            </button>
          </div>
        ) : (
          <div className="mt-3 flex gap-2.5 overflow-x-auto pb-1">
            {filteredProposals.map((item) => {
              const itemFin = calculateProposalFinancials(item);
              const isSelected = draft?.id === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectProposal(item.id)}
                  className={`flex min-w-[215px] max-w-[250px] shrink-0 flex-col justify-between rounded-2xl border p-3 text-left transition-all ${
                    isSelected
                      ? 'border-[#0D9488]/45 bg-gradient-to-br from-[#F0FDFA] to-[#E0F2FE]/80'
                      : 'border-[#0EA5E9]/14 bg-white/85 hover:border-[#0EA5E9]/35'
                  }`}
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-semibold text-[#0284C7]">
                      {item.number}
                    </span>
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${getStatusPillClass(
                        item.status
                      )}`}
                    >
                      {item.status}
                    </span>
                  </div>
                  <div className="mt-1.5 w-full truncate text-xs font-semibold text-[#0F2936]">
                    {item.objectName.trim() || 'Новый объект'}
                  </div>
                  <div className="mt-2 flex w-full items-center justify-between border-t border-[#0EA5E9]/10 pt-2 font-mono text-[11px] tabular-nums">
                    <span className="font-bold text-[#0F2936]">
                      {formatCurrency(itemFin.finalTotal)}
                    </span>
                    <span className="text-[#547585]">
                      {item.paymentTemplate === '2-stage-50-50' ? '50/50' : '30/50/20'}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {draft && financials && discountRec && (
        <>
          {/* Command Bar */}
          <div className="no-print bento-card flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-[#547585]">Статус:</span>
              <div className="flex flex-wrap items-center gap-1 rounded-full border border-[#0EA5E9]/16 bg-[#F2FAFC] p-1">
                {PROPOSAL_STATUSES.map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => patchDraft({ status: st })}
                    className={`rounded-full px-3 py-1 text-xs transition-all whitespace-nowrap ${
                      draft.status === st
                        ? st === 'Согласовано'
                          ? 'bg-[#0D9488] font-semibold text-white'
                          : st === 'Отправлено клиенту'
                          ? 'bg-[#0284C7] font-semibold text-white'
                          : 'bg-[#334155] font-semibold text-white'
                        : 'font-medium text-[#4C6D7C] hover:bg-white'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onDuplicateProposal(draft)}
                className="flex min-h-[38px] items-center gap-1.5 rounded-full border border-[#0EA5E9]/20 bg-white px-3.5 text-xs font-medium text-[#0F2936] hover:border-[#0D9488]"
              >
                <Copy className="h-3.5 w-3.5" />
                Копия
              </button>
              <button
                type="button"
                onClick={() => onDeleteProposal(draft)}
                className="flex min-h-[38px] items-center gap-1.5 rounded-full border border-rose-200 bg-white px-3.5 text-xs font-medium text-[#E11D48] hover:bg-[#FFF1F2]"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Удалить
              </button>
              <button
                type="button"
                disabled={isExportingPdf}
                onClick={handleDownloadPdf}
                className="flex min-h-[38px] items-center gap-1.5 rounded-full border border-[#0284C7]/30 bg-[#F0F9FF] px-4 text-xs font-semibold text-[#0369A1] transition-colors hover:bg-[#0284C7] hover:text-white disabled:opacity-60"
              >
                <Download className="h-3.5 w-3.5" />
                {isExportingPdf ? 'Готовим PDF...' : 'Скачать .PDF'}
              </button>

              {linkedProject ? (
                <button
                  type="button"
                  onClick={() => onOpenProject(linkedProject.id)}
                  className="flex min-h-[38px] items-center gap-1.5 rounded-full border border-[#0D9488]/35 bg-[#F0FDFA] px-4 text-xs font-semibold text-[#0F766E] hover:bg-[#0D9488] hover:text-white"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Объект в студии
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleConvertClick}
                  className="btn-pulse flex min-h-[38px] items-center gap-1.5 rounded-full px-4 text-xs font-semibold whitespace-nowrap"
                >
                  <FileCheck2 className="h-3.5 w-3.5" />
                  Согласовано → В проект
                </button>
              )}
            </div>
          </div>

          {/* Mobile Switcher: Editor vs Preview */}
          <div className="no-print grid grid-cols-2 gap-1.5 rounded-full border border-[#0EA5E9]/18 bg-white/90 p-1 lg:hidden">
            <button
              type="button"
              onClick={() => setMobilePane('editor')}
              className={`flex min-h-[40px] items-center justify-center gap-1.5 rounded-full text-xs ${
                mobilePane === 'editor' ? 'btn-pulse font-semibold' : 'font-medium text-[#4C6D7C]'
              }`}
            >
              <Pencil className="h-3.5 w-3.5" />
              Редактор КП
            </button>
            <button
              type="button"
              onClick={() => setMobilePane('preview')}
              className={`flex min-h-[40px] items-center justify-center gap-1.5 rounded-full text-xs ${
                mobilePane === 'preview' ? 'btn-pulse font-semibold' : 'font-medium text-[#4C6D7C]'
              }`}
            >
              <Eye className="h-3.5 w-3.5" />
              Предпросмотр А4
            </button>
          </div>

          {/* Two-Column Workspace */}
          <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
            {/* LEFT: EDITOR */}
            <div
              className={`no-print space-y-5 lg:col-span-5 ${
                mobilePane === 'editor' ? 'block' : 'hidden lg:block'
              }`}
            >
              {/* TEMPLATE SWITCHER: 3-STAGE vs 2-STAGE */}
              <section className="bento-card p-5">
                <div className="text-[11px] font-semibold text-[#0D9488]">Шаблон КП</div>
                <h2 className="text-base font-semibold text-[#0F2936]">
                  Этапность оплаты и структура PDF
                </h2>

                <div className="mt-3 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => handleSelectPaymentTemplate('3-stage-30-50-20')}
                    className={`rounded-2xl border p-3 text-left transition-all ${
                      !isTwoStage
                        ? 'border-[#0D9488] bg-[#F0FDFA] shadow-xs'
                        : 'border-[#0EA5E9]/16 bg-white hover:border-[#0EA5E9]/40'
                    }`}
                  >
                    <div className="text-xs font-bold text-[#0F2936]">3 этапа · 30 / 50 / 20</div>
                    <div className="mt-1 text-[10px] leading-snug text-[#547585]">
                      30–50 дней · аванс 10 000 ₽ · «Вне проекта» · «В проектную часть войдёт»
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleSelectPaymentTemplate('2-stage-50-50')}
                    className={`rounded-2xl border p-3 text-left transition-all ${
                      isTwoStage
                        ? 'border-[#0D9488] bg-[#F0FDFA] shadow-xs'
                        : 'border-[#0EA5E9]/16 bg-white hover:border-[#0EA5E9]/40'
                    }`}
                  >
                    <div className="text-xs font-bold text-[#0F2936]">2 этапа · 50 / 50</div>
                    <div className="mt-1 text-[10px] leading-snug text-[#547585]">
                      30 дней · «Что ещё» · «В проект войдёт» · «БОНУС»
                    </div>
                  </button>
                </div>

                {/* Duration Label & Measurement Advance (3-stage) */}
                <div className="mt-3.5 space-y-3">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#4C6D7C]">
                      Срок разработки проекта (в шапке КП)
                    </label>
                    <input
                      type="text"
                      value={draft.durationLabel || ''}
                      onChange={(e) => patchDraft({ durationLabel: e.target.value })}
                      placeholder={isTwoStage ? '30 рабочих дней' : '30–50 рабочих дней'}
                      className="h-9 w-full rounded-xl border border-[#0EA5E9]/22 bg-white px-3 text-xs font-medium text-[#0F2936] focus:border-[#0284C7] focus:outline-none"
                    />
                  </div>

                  {!isTwoStage && (
                    <div className="rounded-2xl border border-[#0D9488]/25 bg-[#F0FDFA]/80 p-3">
                      <label className="flex cursor-pointer items-start gap-2.5">
                        <input
                          type="checkbox"
                          checked={draft.deductMeasurementAdvance}
                          onChange={(e) =>
                            patchDraft({ deductMeasurementAdvance: e.target.checked })
                          }
                          className="mt-0.5 h-4 w-4 accent-[#0D9488]"
                        />
                        <span className="text-xs font-semibold text-[#0F2936]">
                          Учесть аванс 10 000 ₽ за выезд/замеры (вычесть из 1-го этапа)
                        </span>
                      </label>
                      {draft.deductMeasurementAdvance && (
                        <div className="mt-2.5 flex items-center justify-between gap-2 pl-6">
                          <span className="text-[11px] text-[#4C6D7C]">Сумма аванса:</span>
                          <div className="flex items-center gap-1">
                            <input
                              type="number"
                              min={0}
                              step={1000}
                              value={draft.measurementAdvanceAmount}
                              onChange={(e) =>
                                patchDraft({
                                  measurementAdvanceAmount: Math.max(
                                    0,
                                    Math.round(Number(e.target.value) || 0)
                                  ),
                                })
                              }
                              className="h-8 w-24 rounded-lg border border-[#0D9488]/30 bg-white px-2 text-right font-mono text-xs font-semibold tabular-nums text-[#0F2936]"
                            />
                            <span className="text-xs text-[#4C6D7C]">₽</span>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </section>

              {/* BLOCK A: CLIENT & OBJECT */}
              <section className="bento-card p-5">
                <div className="flex items-center justify-between gap-2 border-b border-[#0EA5E9]/12 pb-3">
                  <div>
                    <div className="text-[11px] font-semibold text-[#0D9488]">Блок А</div>
                    <h2 className="text-base font-semibold text-[#0F2936]">Клиент и объект</h2>
                  </div>
                  <input
                    type="text"
                    value={draft.number}
                    onChange={(e) => patchDraft({ number: e.target.value })}
                    aria-label="Номер КП"
                    className="h-8 w-28 rounded-full border border-[#0EA5E9]/22 bg-[#F4FAFC] px-3 text-center font-mono text-xs font-semibold text-[#0F2936]"
                  />
                </div>

                <div className="mt-3.5 space-y-3.5">
                  <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-[#0EA5E9]/16 bg-[#F2FAFC] p-1">
                    {(
                      [
                        { value: 'Жилой интерьер', label: 'Жилой интерьер', icon: Home },
                        {
                          value: 'Коммерческое помещение / Офис',
                          label: 'Коммерция / Офис',
                          icon: Building2,
                        },
                      ] as Array<{ value: ProposalObjectType; label: string; icon: typeof Home }>
                    ).map(({ value, label, icon: Icon }) => (
                      <button
                        key={value}
                        type="button"
                        onClick={() => patchDraft({ objectType: value })}
                        className={`flex min-h-[36px] items-center justify-center gap-1.5 rounded-xl px-2 text-[11px] ${
                          draft.objectType === value
                            ? 'btn-pulse font-semibold'
                            : 'font-medium text-[#4C6D7C]'
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">{label}</span>
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#4C6D7C]">
                        Имя заказчика
                      </label>
                      <input
                        type="text"
                        value={draft.clientName}
                        onChange={(e) => patchDraft({ clientName: e.target.value })}
                        placeholder="Анна Соколова"
                        className="h-9 w-full rounded-xl border border-[#0EA5E9]/22 bg-white px-3 text-xs text-[#0F2936]"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#4C6D7C]">
                        Телефон / мессенджер
                      </label>
                      <input
                        type="text"
                        value={draft.clientContact}
                        onChange={(e) => patchDraft({ clientContact: e.target.value })}
                        placeholder="+7 (978) 000-00-00"
                        className="h-9 w-full rounded-xl border border-[#0EA5E9]/22 bg-white px-3 text-xs text-[#0F2936]"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#4C6D7C]">Город</label>
                      <input
                        type="text"
                        value={draft.city}
                        onChange={(e) => patchDraft({ city: e.target.value })}
                        placeholder="Симферополь"
                        className="h-9 w-full rounded-xl border border-[#0EA5E9]/22 bg-white px-3 text-xs text-[#0F2936]"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#4C6D7C]">
                        Название объекта / ЖК
                      </label>
                      <input
                        type="text"
                        value={draft.objectName}
                        onChange={(e) => patchDraft({ objectName: e.target.value })}
                        placeholder="ЖК Аура, 3-комн."
                        className="h-9 w-full rounded-xl border border-[#0EA5E9]/22 bg-white px-3 text-xs text-[#0F2936]"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#4C6D7C]">
                        Площадь, м²
                      </label>
                      <input
                        type="number"
                        min={1}
                        step="0.5"
                        value={draft.areaSqm === 0 ? '' : draft.areaSqm}
                        onChange={(e) => {
                          const raw = e.target.value;
                          const parsed = Number(raw);
                          patchDraft({
                            areaSqm:
                              raw === '' ? 0 : Number.isFinite(parsed) ? Math.max(0, parsed) : 0,
                          });
                        }}
                        className={`h-9 w-full rounded-xl border bg-white px-3 font-mono text-xs font-semibold tabular-nums ${
                          financials.isAreaValid ? 'border-[#0EA5E9]/22' : 'border-[#E11D48]'
                        }`}
                      />
                      {!financials.isAreaValid && (
                        <p className="mt-1 flex items-center gap-1 text-[10px] font-medium text-[#E11D48]">
                          <AlertCircle className="h-3 w-3" />
                          Укажите площадь больше 0 м²
                        </p>
                      )}
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#4C6D7C]">
                        Дата КП
                      </label>
                      <input
                        type="date"
                        value={draft.createdAt}
                        onChange={(e) => patchDraft({ createdAt: e.target.value })}
                        className="h-9 w-full rounded-xl border border-[#0EA5E9]/22 bg-white px-3 font-mono text-xs text-[#0F2936]"
                      />
                    </div>
                  </div>
                </div>
              </section>

              {/* BLOCK B: TARIFF, DISCOUNT & RECOMMENDED DISCOUNT (45% FOT CAP) */}
              <section className="bento-card p-5">
                <div className="border-b border-[#0EA5E9]/12 pb-3">
                  <div className="text-[11px] font-semibold text-[#0D9488]">Блок Б</div>
                  <h2 className="text-base font-semibold text-[#0F2936]">
                    Тариф, расчёт скидки и опции
                  </h2>
                </div>

                <div className="mt-3.5 space-y-4">
                  {/* Tariff Presets */}
                  <div className="space-y-2">
                    {PROPOSAL_TARIFF_LIST.map((preset) => {
                      const isActive = draft.tariffKey === preset.key;
                      return (
                        <button
                          key={preset.key}
                          type="button"
                          onClick={() => handleSelectTariff(preset.key)}
                          className={`flex w-full items-start justify-between gap-2 rounded-2xl border p-3 text-left transition-all ${
                            isActive
                              ? 'border-[#0D9488]/45 bg-[#F0FDFA]'
                              : 'border-[#0EA5E9]/16 bg-white hover:border-[#0EA5E9]/38'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span
                                className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                                  isActive
                                    ? 'border-[#0D9488] bg-[#0D9488] text-white'
                                    : 'border-[#94B8C6]'
                                }`}
                              >
                                {isActive && <Check className="h-2.5 w-2.5" strokeWidth={2.5} />}
                              </span>
                              <span className="text-xs font-semibold text-[#0F2936]">
                                {preset.title}
                              </span>
                            </div>
                            <p className="mt-0.5 pl-6 text-[10px] text-[#547585]">
                              {preset.subtitle}
                            </p>
                          </div>
                          <span className="shrink-0 font-mono text-xs font-bold tabular-nums text-[#0D9488]">
                            {preset.defaultRatePerSqm.toLocaleString('ru-RU')} ₽/м²
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Rate & Manual Discount */}
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <div className="mb-1 flex items-center justify-between">
                        <label className="text-xs font-medium text-[#4C6D7C]">Ставка, ₽/м²</label>
                        {draft.ratePerSqm !== selectedTariff.defaultRatePerSqm && (
                          <button
                            type="button"
                            onClick={() =>
                              patchDraft({ ratePerSqm: selectedTariff.defaultRatePerSqm })
                            }
                            className="inline-flex items-center gap-0.5 text-[10px] text-[#0284C7] hover:underline"
                          >
                            <RotateCcw className="h-2.5 w-2.5" />
                            {selectedTariff.defaultRatePerSqm}
                          </button>
                        )}
                      </div>
                      <input
                        type="number"
                        min={0}
                        step={100}
                        value={draft.ratePerSqm}
                        onChange={(e) =>
                          patchDraft({
                            ratePerSqm: Math.max(0, Math.round(Number(e.target.value) || 0)),
                          })
                        }
                        className="h-9 w-full rounded-xl border border-[#0EA5E9]/22 bg-white px-3 font-mono text-xs font-semibold tabular-nums text-[#0F2936]"
                      />
                    </div>

                    <div>
                      <div className="mb-1 flex items-center justify-between">
                        <label className="text-xs font-medium text-[#4C6D7C]">Скидка клиенту</label>
                        <div className="inline-flex rounded-full border border-[#0EA5E9]/18 bg-[#F2FAFC] p-0.5 text-[10px]">
                          {(['percent', 'fixed'] as ProposalDiscountType[]).map((dt) => (
                            <button
                              key={dt}
                              type="button"
                              onClick={() => patchDraft({ discountType: dt })}
                              className={`rounded-full px-2 py-0.5 font-semibold ${
                                draft.discountType === dt
                                  ? 'bg-[#0D9488] text-white'
                                  : 'text-[#4C6D7C]'
                              }`}
                            >
                              {dt === 'percent' ? '%' : '₽'}
                            </button>
                          ))}
                        </div>
                      </div>
                      <input
                        type="number"
                        min={0}
                        max={draft.discountType === 'percent' ? 100 : undefined}
                        step={draft.discountType === 'percent' ? 1 : 1000}
                        value={draft.discountValue}
                        onChange={(e) => {
                          const v = Math.max(0, Number(e.target.value) || 0);
                          patchDraft({
                            discountValue:
                              draft.discountType === 'percent' ? Math.min(100, v) : Math.round(v),
                          });
                        }}
                        className="h-9 w-full rounded-xl border border-[#0EA5E9]/22 bg-white px-3 font-mono text-xs font-semibold tabular-nums text-[#0F2936]"
                      />
                    </div>
                  </div>

                  {/* RECOMMENDED DISCOUNT WIDGET (STRICTLY INSIDE PROPOSAL BUILDER ONLY) */}
                  <div
                    className={`rounded-2xl border p-3.5 ${
                      discountRec.isCurrentOverFotLimit
                        ? 'border-[#FDA4AF] bg-gradient-to-br from-[#FFF1F2] to-[#FFF7ED]'
                        : 'border-[#0D9488]/28 bg-gradient-to-br from-[#F0FDFA] to-[#F0F9FF]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-[#0F2936]">
                        <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#0D9488]" />
                        <span>Рекомендуемая скидка (порог ФОТ {discountRec.fotLimitPercent}%)</span>
                      </div>
                      <span
                        className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-bold tabular-nums ${
                          discountRec.isCurrentOverFotLimit
                            ? 'bg-[#E11D48] text-white'
                            : 'bg-white text-[#0D9488]'
                        }`}
                      >
                        ФОТ {discountRec.currentFotPercent.toFixed(1)}%
                      </span>
                    </div>

                    <p className="mt-1 text-[11px] leading-relaxed text-[#4C6D7C]">
                      Учитывает рост доли ФОТ при снижении суммы договора и сохраняет целевую
                      маржинальность студии.
                    </p>

                    {/* Optional custom FOT input */}
                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#0EA5E9]/14 bg-white/85 px-3 py-2 text-[11px]">
                      <span className="text-[#4C6D7C]">
                        Прогноз ФОТ ({discountRec.isFotAutoEstimated ? 'авто 34%' : 'вручную'}):
                      </span>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          min={0}
                          step={5000}
                          value={
                            draft.estimatedFotCost && draft.estimatedFotCost > 0
                              ? draft.estimatedFotCost
                              : ''
                          }
                          placeholder={String(discountRec.estimatedFotCost)}
                          onChange={(e) => {
                            const v = Math.max(0, Math.round(Number(e.target.value) || 0));
                            patchDraft({ estimatedFotCost: v > 0 ? v : undefined });
                          }}
                          aria-label="Прогноз ФОТ проекта в рублях"
                          className="h-7 w-24 rounded-lg border border-[#C5E6EC] bg-white px-2 text-right font-mono text-xs font-semibold tabular-nums text-[#0F2936]"
                        />
                        <span className="text-[#547585]">₽</span>
                      </div>
                    </div>

                    <div className="mt-2.5 grid grid-cols-2 gap-2 font-mono text-xs tabular-nums">
                      <div className="rounded-xl bg-white/85 px-3 py-2">
                        <div className="text-[10px] font-sans text-[#547585]">Рекомендуем</div>
                        <div className="mt-0.5 font-bold text-[#0D9488]">
                          {formatCurrency(Math.max(0, discountRec.recommendedDiscountRub))} (
                          {Math.max(0, discountRec.recommendedDiscountPercent)}%)
                        </div>
                      </div>
                      <div className="rounded-xl bg-white/85 px-3 py-2">
                        <div className="text-[10px] font-sans text-[#547585]">Потолок при ФОТ ≤ 45%</div>
                        <div className="mt-0.5 font-bold text-[#0F2936]">
                          {formatCurrency(Math.max(0, discountRec.maxSafeDiscountRub))} (
                          {Math.max(0, discountRec.maxSafeDiscountPercent).toFixed(1)}%)
                        </div>
                      </div>
                    </div>

                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[10px] text-[#4C6D7C]">
                      <span>
                        Итог со скидкой:{' '}
                        <strong className="font-mono text-[#0F2936]">
                          {formatCurrency(discountRec.resultingContractAtRecommended)}
                        </strong>
                      </span>
                      <span>
                        ФОТ станет:{' '}
                        <strong className="font-mono text-[#0D9488]">
                          {discountRec.resultingFotPercentAtRecommended.toFixed(1)}%
                        </strong>{' '}
                        · Маржа:{' '}
                        <strong className="font-mono text-[#0F2936]">
                          {discountRec.resultingMarginPercentAtRecommended.toFixed(0)}%
                        </strong>
                      </span>
                    </div>

                    <div className="mt-3 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => handleApplyRecommendedDiscount('fixed')}
                        className="btn-pulse flex h-8 flex-1 items-center justify-center gap-1 rounded-full px-3 text-[11px] font-semibold whitespace-nowrap"
                      >
                        Подставить {formatCurrency(Math.max(0, discountRec.recommendedDiscountRub))}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleApplyRecommendedDiscount('percent')}
                        className="flex h-8 items-center justify-center rounded-full border border-[#0D9488]/30 bg-white px-3 text-[11px] font-semibold text-[#0F766E] hover:bg-[#0D9488] hover:text-white whitespace-nowrap"
                      >
                        В % ({Math.max(0, discountRec.recommendedDiscountPercent)}%)
                      </button>
                    </div>
                  </div>

                  {/* Extra Options */}
                  <div className="space-y-1.5">
                    <div className="text-xs font-semibold text-[#0F2936]">Дополнительные опции</div>
                    {draft.extraOptions.map((opt) => (
                      <div
                        key={opt.id}
                        className={`flex items-center justify-between gap-2 rounded-xl border p-2.5 ${
                          opt.enabled
                            ? 'border-[#0D9488]/35 bg-[#F0FDFA]/70'
                            : 'border-[#0EA5E9]/14 bg-white'
                        }`}
                      >
                        <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-xs">
                          <input
                            type="checkbox"
                            checked={opt.enabled}
                            onChange={() =>
                              patchDraft({
                                extraOptions: draft.extraOptions.map((o) =>
                                  o.id === opt.id ? { ...o, enabled: !o.enabled } : o
                                ),
                              })
                            }
                            className="h-4 w-4 shrink-0 accent-[#0D9488]"
                          />
                          <span className="truncate font-medium text-[#0F2936]">{opt.title}</span>
                        </label>
                        <div className="flex shrink-0 items-center gap-1">
                          <input
                            type="number"
                            min={0}
                            step={1000}
                            value={opt.price}
                            onChange={(e) =>
                              patchDraft({
                                extraOptions: draft.extraOptions.map((o) =>
                                  o.id === opt.id
                                    ? {
                                        ...o,
                                        price: Math.max(0, Math.round(Number(e.target.value) || 0)),
                                      }
                                    : o
                                ),
                              })
                            }
                            className="h-7 w-20 rounded-lg border border-[#0EA5E9]/20 bg-white px-2 text-right font-mono text-xs font-semibold"
                          />
                          <span className="text-[11px] text-[#547585]">₽</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </section>

              {/* BLOCK C: TEMPLATE SECTIONS & WHAT CLIENT RECEIVES ON HAND */}
              <section className="bento-card space-y-4 p-5">
                <div className="border-b border-[#0EA5E9]/12 pb-3">
                  <div className="text-[11px] font-semibold text-[#0D9488]">Блок В</div>
                  <h2 className="text-base font-semibold text-[#0F2936]">
                    Состав проекта и выдача на руки
                  </h2>
                </div>

                {/* Main Deliverables («В проектную часть войдёт» or «В проект войдёт») */}
                <div className="rounded-2xl border border-[#0EA5E9]/14 bg-[#F6FBFD] p-3">
                  <div className="mb-2 text-xs font-semibold text-[#0F2936]">
                    {isTwoStage ? 'В проект войдёт' : 'В проектную часть войдёт'} (
                    {draft.deliverables.length})
                  </div>
                  <div className="space-y-1.5">
                    {draft.deliverables.map((item, idx) => (
                      <div key={idx} className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={item}
                          onChange={(e) => updateStringList('deliverables', idx, e.target.value)}
                          className="h-8 min-w-0 flex-1 rounded-lg border border-[#0EA5E9]/16 bg-white px-2.5 text-xs text-[#0F2936]"
                        />
                        <button
                          type="button"
                          onClick={() => removeFromStringList('deliverables', idx)}
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#7A9AA8] hover:text-[#E11D48]"
                          aria-label="Удалить"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                  <div className="mt-2 flex gap-1.5">
                    <input
                      type="text"
                      value={newDeliverableText}
                      onChange={(e) => setNewDeliverableText(e.target.value)}
                      placeholder="Добавить пункт..."
                      className="h-8 min-w-0 flex-1 rounded-lg border border-dashed border-[#0EA5E9]/30 bg-white px-2.5 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        appendToStringList('deliverables', newDeliverableText, () =>
                          setNewDeliverableText('')
                        )
                      }
                      className="rounded-lg bg-[#0D9488] px-3 text-xs font-semibold text-white"
                    >
                      +
                    </button>
                  </div>
                </div>

                {/* Template-Specific Section: 3-stage «Вне проекта» OR 2-stage «Что ещё» + «БОНУС» */}
                {!isTwoStage ? (
                  <div className="rounded-2xl border border-[#0EA5E9]/14 bg-[#F6FBFD] p-3">
                    <div className="mb-2 text-xs font-semibold text-[#0F2936]">
                      Вне проекта ({outsideItems.length})
                    </div>
                    <div className="space-y-1.5">
                      {outsideItems.map((item, idx) => (
                        <div key={idx} className="flex items-center gap-1.5">
                          <input
                            type="text"
                            value={item}
                            onChange={(e) =>
                              updateStringList('outsideProjectItems', idx, e.target.value)
                            }
                            className="h-8 min-w-0 flex-1 rounded-lg border border-[#0EA5E9]/16 bg-white px-2.5 text-xs text-[#0F2936]"
                          />
                          <button
                            type="button"
                            onClick={() => removeFromStringList('outsideProjectItems', idx)}
                            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#7A9AA8] hover:text-[#E11D48]"
                            aria-label="Удалить"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                    <div className="mt-2 flex gap-1.5">
                      <input
                        type="text"
                        value={newOutsideText}
                        onChange={(e) => setNewOutsideText(e.target.value)}
                        placeholder="Добавить пункт «Вне проекта»..."
                        className="h-8 min-w-0 flex-1 rounded-lg border border-dashed border-[#0EA5E9]/30 bg-white px-2.5 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          appendToStringList('outsideProjectItems', newOutsideText, () =>
                            setNewOutsideText('')
                          )
                        }
                        className="rounded-lg bg-[#0D9488] px-3 text-xs font-semibold text-white"
                      >
                        +
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="rounded-2xl border border-[#0EA5E9]/14 bg-[#F6FBFD] p-3">
                      <div className="mb-2 text-xs font-semibold text-[#0F2936]">
                        Что ещё ({whatsMoreItems.length})
                      </div>
                      <div className="space-y-1.5">
                        {whatsMoreItems.map((item, idx) => (
                          <div key={idx} className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={item}
                              onChange={(e) =>
                                updateStringList('whatsMoreItems', idx, e.target.value)
                              }
                              className="h-8 min-w-0 flex-1 rounded-lg border border-[#0EA5E9]/16 bg-white px-2.5 text-xs text-[#0F2936]"
                            />
                            <button
                              type="button"
                              onClick={() => removeFromStringList('whatsMoreItems', idx)}
                              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#7A9AA8] hover:text-[#E11D48]"
                              aria-label="Удалить"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                      <div className="mt-2 flex gap-1.5">
                        <input
                          type="text"
                          value={newWhatsMoreText}
                          onChange={(e) => setNewWhatsMoreText(e.target.value)}
                          placeholder="Добавить пункт «Что ещё»..."
                          className="h-8 min-w-0 flex-1 rounded-lg border border-dashed border-[#0EA5E9]/30 bg-white px-2.5 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            appendToStringList('whatsMoreItems', newWhatsMoreText, () =>
                              setNewWhatsMoreText('')
                            )
                          }
                          className="rounded-lg bg-[#0D9488] px-3 text-xs font-semibold text-white"
                        >
                          +
                        </button>
                      </div>
                    </div>

                    <div className="rounded-2xl border border-[#0D9488]/25 bg-[#F0FDFA]/80 p-3">
                      <label className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-[#0F766E]">
                        <Gift className="h-3.5 w-3.5" />
                        БОНУС для заказчика
                      </label>
                      <textarea
                        rows={3}
                        value={draft.bonusText ?? ''}
                        onChange={(e) => patchDraft({ bonusText: e.target.value })}
                        className="w-full rounded-xl border border-[#0D9488]/25 bg-white px-3 py-2 text-xs text-[#0F2936] focus:border-[#0D9488] focus:outline-none"
                      />
                    </div>
                  </>
                )}

                {/* «Что вы получаете на руки» (replaces «Формат выдачи») */}
                <div className="rounded-2xl border border-[#0EA5E9]/14 bg-[#F6FBFD] p-3">
                  <div className="mb-2 text-xs font-semibold text-[#0F2936]">
                    Что вы получаете на руки ({handoverItems.length})
                  </div>
                  <div className="space-y-1.5">
                    {handoverItems.map((item, idx) => (
                      <div key={idx} className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={item}
                          onChange={(e) => updateStringList('handoverItems', idx, e.target.value)}
                          className="h-8 min-w-0 flex-1 rounded-lg border border-[#0EA5E9]/16 bg-white px-2.5 text-xs text-[#0F2936]"
                        />
                        <button
                          type="button"
                          onClick={() => removeFromStringList('handoverItems', idx)}
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#7A9AA8] hover:text-[#E11D48]"
                          aria-label="Удалить"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                  <div className="mt-2 flex gap-1.5">
                    <input
                      type="text"
                      value={newHandoverText}
                      onChange={(e) => setNewHandoverText(e.target.value)}
                      placeholder="Добавить пункт выдачи..."
                      className="h-8 min-w-0 flex-1 rounded-lg border border-dashed border-[#0EA5E9]/30 bg-white px-2.5 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        appendToStringList('handoverItems', newHandoverText, () =>
                          setNewHandoverText('')
                        )
                      }
                      className="rounded-lg bg-[#0D9488] px-3 text-xs font-semibold text-white"
                    >
                      +
                    </button>
                  </div>
                </div>

                {/* Studio Contacts */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#4C6D7C]">
                      Телефон студии
                    </label>
                    <input
                      type="text"
                      value={draft.studioPhone}
                      onChange={(e) => patchDraft({ studioPhone: e.target.value })}
                      placeholder="+7 (900) 000-00-00"
                      className="h-9 w-full rounded-xl border border-[#0EA5E9]/22 bg-white px-3 text-xs text-[#0F2936]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#4C6D7C]">
                      Email студии
                    </label>
                    <input
                      type="text"
                      value={draft.studioEmail}
                      onChange={(e) => patchDraft({ studioEmail: e.target.value })}
                      placeholder="hello@yourstudio.ru"
                      className="h-9 w-full rounded-xl border border-[#0EA5E9]/22 bg-white px-3 text-xs text-[#0F2936]"
                    />
                  </div>
                </div>
              </section>
            </div>

            {/* RIGHT: LIVE A4 DOCUMENT PREVIEW */}
            <div
              className={`lg:col-span-7 ${
                mobilePane === 'preview' ? 'block' : 'hidden lg:block'
              }`}
            >
              <article
                id="proposal-print-sheet"
                className="mx-auto rounded-[24px] border border-[#0EA5E9]/18 bg-white p-6 text-[#0F2936] shadow-[0_18px_48px_-18px_rgba(15,41,54,0.16)] sm:p-9"
              >
                {/* Document Masthead */}
                <header className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-[#0D9488] pb-5">
                  <StudioLogo variant="document" brand={brandSettings} />
                  <div className="text-right">
                    <div className="text-sm font-bold uppercase tracking-[0.08em] text-[#0F2936]">
                      Коммерческое предложение
                    </div>
                    <div className="mt-1 font-mono text-xs text-[#547585]">
                      {draft.number} · от {formatDate(draft.createdAt)}
                    </div>
                    {getBrandContacts(brandSettings) && (
                      <div className="mt-1 text-[11px] text-[#547585]">
                        {getBrandContacts(brandSettings)}
                      </div>
                    )}
                  </div>
                </header>

                {/* Passport Strip */}
                <div className="mt-5 grid grid-cols-1 gap-3 rounded-2xl border border-[#D4ECF1] bg-[#F4FAFC] p-4 sm:grid-cols-3">
                  <div className="sm:col-span-2">
                    <div className="text-base font-bold text-[#0F2936]">
                      {draft.objectName.trim() || 'Дизайн-проект интерьера'}
                    </div>
                    <div className="mt-1 text-xs text-[#4C6D7C]">
                      {[draft.objectType, draft.city ? `г. ${draft.city}` : '', `${financials.safeAreaSqm} м²`]
                        .filter(Boolean)
                        .join(' · ')}
                    </div>
                    {(draft.clientName || draft.clientContact) && (
                      <div className="mt-1 text-xs text-[#547585]">
                        Заказчик: {[draft.clientName, draft.clientContact].filter(Boolean).join(' · ')}
                      </div>
                    )}
                  </div>
                  <div className="sm:text-right">
                    <div className="text-[11px] text-[#547585]">Срок разработки</div>
                    <div className="mt-0.5 text-sm font-bold text-[#0D9488]">
                      {draft.durationLabel || getDefaultDurationLabel(draft.paymentTemplate)}
                    </div>
                    <div className="mt-1 text-[11px] text-[#4C6D7C]">
                      {isTwoStage ? 'Оплата: 50% / 50%' : 'Оплата: 30% / 50% / 20%'}
                    </div>
                  </div>
                </div>

                {/* Cost Table */}
                <section className="mt-6">
                  <h3 className="border-b border-[#0D9488]/40 pb-1.5 text-xs font-bold uppercase tracking-[0.08em] text-[#0F2936]">
                    Стоимость — {selectedTariff.title}
                  </h3>
                  <div className="mt-2.5 divide-y divide-[#E6F4F7] text-xs">
                    <div className="flex items-center justify-between gap-3 py-2">
                      <span>
                        {selectedTariff.title} ({financials.safeAreaSqm} м² ×{' '}
                        {formatCurrency(financials.ratePerSqm)}/м²)
                      </span>
                      <span className="font-mono font-semibold tabular-nums">
                        {formatCurrency(financials.baseDesignTotal)}
                      </span>
                    </div>

                    {enabledExtras.map((opt) => (
                      <div key={opt.id} className="flex items-center justify-between gap-3 py-2">
                        <span>Доп. опция: {opt.title}</span>
                        <span className="font-mono font-semibold tabular-nums">
                          +{formatCurrency(opt.price)}
                        </span>
                      </div>
                    ))}

                    {financials.discountAmount > 0 && (
                      <div className="flex items-center justify-between gap-3 py-2 text-[#0D9488]">
                        <span>
                          Персональная скидка ({financials.discountEffectivePercent.toFixed(1)}%)
                        </span>
                        <span className="font-mono font-semibold tabular-nums">
                          −{formatCurrency(financials.discountAmount)}
                        </span>
                      </div>
                    )}

                    <div className="mt-1 flex items-center justify-between gap-3 rounded-xl bg-[#F0FDFA] px-3 py-2.5 text-sm font-bold text-[#0F2936]">
                      <span>
                        Итого по проекту ({formatCurrency(financials.effectiveRatePerSqm)} / м²)
                      </span>
                      <span className="font-mono text-base tabular-nums text-[#0D9488]">
                        {formatCurrency(financials.finalTotal)}
                      </span>
                    </div>
                  </div>
                </section>

                {/* Payment Stages */}
                <section className="mt-6">
                  <h3 className="border-b border-[#0D9488]/40 pb-1.5 text-xs font-bold uppercase tracking-[0.08em] text-[#0F2936]">
                    {isTwoStage
                      ? 'Порядок оплаты — 2 этапа (50% / 50%)'
                      : 'Порядок оплаты — 3 этапа (30% / 50% / 20%)'}
                  </h3>
                  <div className="mt-2.5 divide-y divide-[#E6F4F7] text-xs">
                    {financials.stages.map((st) => (
                      <div
                        key={st.order}
                        className="flex flex-wrap items-start justify-between gap-2 py-2.5"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="font-semibold text-[#0F2936]">{st.title}</div>
                          {st.note && (
                            <div className="mt-0.5 text-[11px] font-medium text-[#0D9488]">
                              {st.note}
                            </div>
                          )}
                        </div>
                        <div className="flex shrink-0 items-baseline gap-3 font-mono tabular-nums">
                          <span className="text-[11px] text-[#547585]">
                            {st.workingDays} раб. дн.
                          </span>
                          <span className="font-bold text-[#0F2936]">
                            {formatCurrency(st.payableAmount)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>

                {/* Template Section 1: Deliverables */}
                <section className="mt-6">
                  <h3 className="border-b border-[#0D9488]/40 pb-1.5 text-xs font-bold uppercase tracking-[0.08em] text-[#0F2936]">
                    {isTwoStage ? 'В проект войдёт' : 'В проектную часть войдёт'}
                  </h3>
                  <ul className="mt-2.5 space-y-1.5 text-xs leading-relaxed text-[#1F3D4B]">
                    {draft.deliverables.filter((s) => s.trim()).map((item, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#0D9488]" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </section>

                {/* Template Section 2: 3-stage «Вне проекта» OR 2-stage «Что ещё» + «БОНУС» */}
                {!isTwoStage ? (
                  <section className="mt-6">
                    <h3 className="border-b border-[#0D9488]/40 pb-1.5 text-xs font-bold uppercase tracking-[0.08em] text-[#0F2936]">
                      Вне проекта
                    </h3>
                    <ul className="mt-2.5 space-y-1.5 text-xs leading-relaxed text-[#4C6D7C]">
                      {outsideItems.filter((s) => s.trim()).map((item, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#94B4C2]" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </section>
                ) : (
                  <>
                    <section className="mt-6">
                      <h3 className="border-b border-[#0D9488]/40 pb-1.5 text-xs font-bold uppercase tracking-[0.08em] text-[#0F2936]">
                        Что ещё
                      </h3>
                      <ul className="mt-2.5 space-y-1.5 text-xs leading-relaxed text-[#1F3D4B]">
                        {whatsMoreItems.filter((s) => s.trim()).map((item, idx) => (
                          <li key={idx} className="flex items-start gap-2">
                            <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#0284C7]" />
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    </section>

                    {(draft.bonusText || '').trim() && (
                      <section className="mt-5 rounded-2xl border border-[#0D9488]/35 bg-[#F0FDFA] p-4">
                        <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.08em] text-[#0D9488]">
                          <Gift className="h-4 w-4" />
                          <span>БОНУС</span>
                        </div>
                        <p className="mt-1.5 text-xs leading-relaxed text-[#0F2936]">
                          {draft.bonusText}
                        </p>
                      </section>
                    )}
                  </>
                )}

                {/* «Что вы получаете на руки» */}
                <section className="mt-6">
                  <h3 className="border-b border-[#0D9488]/40 pb-1.5 text-xs font-bold uppercase tracking-[0.08em] text-[#0F2936]">
                    Что вы получаете на руки
                  </h3>
                  <ul className="mt-2.5 space-y-1.5 text-xs leading-relaxed text-[#1F3D4B]">
                    {handoverItems.filter((s) => s.trim()).map((item, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#0D9488]" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </section>

                {/* Document Footer */}
                <footer className="mt-7 flex flex-wrap items-center justify-between gap-2 border-t border-[#DDF0F4] pt-4 text-[11px] text-[#547585]">
                  <span>
                    {[getDisplayStudioName(brandSettings), brandSettings.studioTagline]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                  <span>
                    {[
                      getBrandContacts(brandSettings),
                      draft.studioPhone,
                      draft.studioEmail,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </footer>
              </article>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
