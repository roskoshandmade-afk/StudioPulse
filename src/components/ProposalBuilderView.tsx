import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowUpRight,
  BookmarkCheck,
  BookmarkPlus,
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
  StickyNote,
  Tag,
  Trash2,
} from 'lucide-react';
import {
  CommercialProposal,
  Project,
  ProposalDiscountType,
  ProposalDurationUnit,
  ProposalMeasurementMode,
  ProposalObjectType,
  ProposalPaymentTemplate,
  ProposalStatus,
  ProposalTariffKey,
  StudioBrandSettings,
  StudioNoteEntry,
  StudioProposalTemplate,
} from '../types';
import { formatCurrency, formatDate } from '../utils/calculations';
import { exportProposalPdf } from '../utils/exportProposalPdf';
import {
  calculateProposalFinancials,
  calculateRecommendedDiscount,
  DEFAULT_AVERAGE_DURATION_LABEL,
  DEFAULT_BONUS_TEXT,
  DEFAULT_HANDOVER_ITEMS,
  DEFAULT_OUTSIDE_PROJECT_ITEMS,
  DEFAULT_SELECTION_FORMAT_2STAGE,
  DEFAULT_WHATS_MORE_ITEMS,
  getDefaultDeliverablesForTemplate,
  getDefaultStageDays,
  getDefaultStageDetails,
  getDefaultStageShares,
  getDefaultStageTitles,
  getDefaultStageUnits,
  getDefaultWorkStartLabel,
  PROPOSAL_DURATION_UNIT_OPTIONS,
  PROPOSAL_TARIFF_LIST,
  PROPOSAL_TARIFFS,
  resolveMeasurementMode,
} from '../utils/proposals';
import {
  applyProposalTemplateToProposal,
  createProposalTemplateFromProposal,
  createStandardProposalTemplates,
  hasProposalManualEdits,
  stripServiceWordsForClientDoc,
} from '../utils/studioTemplates';
import { StudioLogo } from './StudioLogo';
import { getBrandContacts, getDisplayStudioName } from '../utils/rolesAndBrand';

interface ProposalBuilderViewProps {
  studioId: string;
  proposals: CommercialProposal[];
  selectedProposalId: string | null;
  projects: Project[];
  brandSettings: StudioBrandSettings;
  proposalTemplates?: StudioProposalTemplate[];
  studioNotes?: StudioNoteEntry[];
  defaultFotLimitPercent?: number;
  externalApplyRevision?: number;
  canEditProposals?: boolean;
  canExportPdf?: boolean;
  canConvertToProject?: boolean;
  canViewMarginAndFot?: boolean;
  onSelectProposal: (id: string) => void;
  onCreateProposal: () => void;
  onDuplicateProposal: (proposal: CommercialProposal) => void;
  onUpdateProposal: (proposal: CommercialProposal) => void;
  onDeleteProposal: (proposal: CommercialProposal) => void;
  onConvertToProject: (proposal: CommercialProposal) => void;
  onOpenProject: (projectId: string) => void;
  onSaveProposalTemplate?: (tpl: StudioProposalTemplate, isNew: boolean) => void;
  onRestoreStandardTemplates?: () => void;
  onOpenStudioLibrary?: (tab: 'proposals' | 'stages' | 'roles' | 'notes') => void;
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

/**
 * Mobile-safe numeric input that buffers text while focused so clearing a field,
 * typing decimals on iOS/Android keyboards, or receiving background Supabase syncs
 * never resets the value or snaps empty input to 0 mid-edit.
 */
interface SafeNumberInputProps {
  value: number | undefined;
  onValueChange: (next: number) => void;
  resetKey?: string;
  allowDecimal?: boolean;
  allowEmptyZero?: boolean;
  min?: number;
  max?: number;
  placeholder?: string;
  className?: string;
  ariaLabel?: string;
}

const SafeNumberInput: React.FC<SafeNumberInputProps> = ({
  value,
  onValueChange,
  resetKey,
  allowDecimal = false,
  allowEmptyZero = false,
  min = 0,
  max,
  placeholder,
  className,
  ariaLabel,
}) => {
  const formatProp = (v: number | undefined) => {
    if (v === undefined || v === null || !Number.isFinite(v)) return '';
    if (allowEmptyZero && v === 0) return '';
    return String(v);
  };

  const [text, setText] = useState<string>(() => formatProp(value));
  const isFocusedRef = useRef(false);
  const lastResetKeyRef = useRef(resetKey);

  useEffect(() => {
    if (lastResetKeyRef.current !== resetKey) {
      lastResetKeyRef.current = resetKey;
      isFocusedRef.current = false;
      setText(formatProp(value));
      return;
    }
    if (!isFocusedRef.current) {
      setText(formatProp(value));
    }
  }, [value, resetKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const clampValue = (num: number) => {
    let safe = allowDecimal ? num : Math.round(num);
    if (typeof min === 'number') safe = Math.max(min, safe);
    if (typeof max === 'number') safe = Math.min(max, safe);
    return safe;
  };

  return (
    <input
      type="text"
      inputMode={allowDecimal ? 'decimal' : 'numeric'}
      value={text}
      placeholder={placeholder}
      aria-label={ariaLabel}
      onFocus={() => {
        isFocusedRef.current = true;
      }}
      onChange={(e) => {
        const raw = e.target.value.replace(/\s+/g, '');
        const cleaned = allowDecimal
          ? raw.replace(',', '.').replace(/[^0-9.]/g, '')
          : raw.replace(/[^0-9]/g, '');

        // Prevent multiple decimal dots
        const normalized = allowDecimal
          ? cleaned.replace(/(\..*)\./g, '$1')
          : cleaned;

        setText(normalized);

        if (normalized === '' || normalized === '.') {
          onValueChange(0);
          return;
        }
        const parsed = Number(normalized);
        if (Number.isFinite(parsed)) {
          onValueChange(clampValue(parsed));
        }
      }}
      onBlur={() => {
        isFocusedRef.current = false;
        const parsed = Number(text.replace(',', '.'));
        if (!text.trim() || !Number.isFinite(parsed)) {
          const fallback = min > 0 && !allowEmptyZero ? min : 0;
          onValueChange(fallback);
          setText(formatProp(fallback));
        } else {
          const clamped = clampValue(parsed);
          onValueChange(clamped);
          setText(formatProp(clamped));
        }
      }}
      className={className}
    />
  );
};

function hydrateProposalDefaults(p: CommercialProposal): CommercialProposal {
  const stageCount = p.paymentTemplate === '2-stage-50-50' ? 2 : 3;
  const defaultTitles = getDefaultStageTitles(p.paymentTemplate);
  const defaultDetails = getDefaultStageDetails(p.paymentTemplate);
  const defaultUnits = getDefaultStageUnits(p.paymentTemplate);
  const defaultDays = getDefaultStageDays(p.tariffKey, p.paymentTemplate);
  const measurementMode = resolveMeasurementMode(p);

  const stageWorkingDays = Array.from({ length: stageCount }).map((_, idx) => {
    const val = Number(p.stageWorkingDays?.[idx]);
    return Number.isFinite(val) && val > 0 ? Math.round(val) : defaultDays[idx] || 10;
  });

  const stageDurationUnits: ProposalDurationUnit[] = Array.from({ length: stageCount }).map(
    (_, idx) => p.stageDurationUnits?.[idx] || defaultUnits[idx] || 'days'
  );

  const stageTitles = Array.from({ length: stageCount }).map((_, idx) => {
    const existing = p.stageTitles?.[idx];
    return typeof existing === 'string' && existing.trim() ? existing : defaultTitles[idx];
  });

  const stageDetails = Array.isArray(p.stageDetails)
    ? Array.from({ length: stageCount }).map((_, idx) =>
        typeof p.stageDetails?.[idx] === 'string' ? p.stageDetails[idx] : ''
      )
    : defaultDetails;

  return {
    ...p,
    measurementMode,
    deductMeasurementAdvance: measurementMode === 'deduct',
    measurementDurationValue:
      typeof p.measurementDurationValue === 'number' && p.measurementDurationValue > 0
        ? Math.round(p.measurementDurationValue)
        : 3,
    measurementDurationUnit: p.measurementDurationUnit || 'days',
    stageWorkingDays,
    stageDurationUnits,
    stageTitles,
    stageDetails,
    workStartLabel:
      typeof p.workStartLabel === 'string'
        ? p.workStartLabel
        : getDefaultWorkStartLabel(p.paymentTemplate),
    averageDurationLabel:
      typeof p.averageDurationLabel === 'string'
        ? p.averageDurationLabel
        : DEFAULT_AVERAGE_DURATION_LABEL,
    selectionFormatNote:
      typeof p.selectionFormatNote === 'string'
        ? p.selectionFormatNote
        : p.paymentTemplate === '2-stage-50-50'
        ? DEFAULT_SELECTION_FORMAT_2STAGE
        : '',
    isDurationLabelManual: Boolean(p.isDurationLabelManual),
    showSignatureBlock: Boolean(p.showSignatureBlock),
    outsideProjectItems: Array.isArray(p.outsideProjectItems)
      ? p.outsideProjectItems
      : [...DEFAULT_OUTSIDE_PROJECT_ITEMS],
    whatsMoreItems: Array.isArray(p.whatsMoreItems)
      ? p.whatsMoreItems
      : [...DEFAULT_WHATS_MORE_ITEMS],
    bonusText: typeof p.bonusText === 'string' ? p.bonusText : DEFAULT_BONUS_TEXT,
    handoverItems: Array.isArray(p.handoverItems)
      ? p.handoverItems
      : [...DEFAULT_HANDOVER_ITEMS],
  };
}

export const ProposalBuilderView: React.FC<ProposalBuilderViewProps> = ({
  studioId,
  proposals,
  selectedProposalId,
  projects,
  brandSettings,
  proposalTemplates = [],
  studioNotes = [],
  defaultFotLimitPercent = 45,
  externalApplyRevision = 0,
  canEditProposals = true,
  canExportPdf = true,
  canConvertToProject = true,
  canViewMarginAndFot = true,
  onSelectProposal,
  onCreateProposal,
  onDuplicateProposal,
  onUpdateProposal,
  onDeleteProposal,
  onConvertToProject,
  onOpenProject,
  onSaveProposalTemplate,
  onRestoreStandardTemplates,
  onOpenStudioLibrary,
  onNotify,
}) => {
  const [mobilePane, setMobilePane] = useState<'editor' | 'preview'>(
    canEditProposals ? 'editor' : 'preview'
  );
  const [statusFilter, setStatusFilter] = useState<'Все' | ProposalStatus>('Все');
  const [isExportingPdf, setIsExportingPdf] = useState(false);

  const [newDeliverableText, setNewDeliverableText] = useState('');
  const [newOutsideText, setNewOutsideText] = useState('');
  const [newWhatsMoreText, setNewWhatsMoreText] = useState('');
  const [newHandoverText, setNewHandoverText] = useState('');

  // Studio custom proposal templates & snippet insertion UI state
  const [selectedStudioTplId, setSelectedStudioTplId] = useState<string>(
    proposalTemplates[0]?.id || ''
  );
  const [saveTplOpen, setSaveTplOpen] = useState(false);
  const [saveTplName, setSaveTplName] = useState('');
  const [saveTplDesc, setSaveTplDesc] = useState('');
  const [saveTplError, setSaveTplError] = useState<string | null>(null);
  const [pendingApplyTpl, setPendingApplyTpl] = useState<StudioProposalTemplate | null>(null);
  const [pendingSchemeSwitch, setPendingSchemeSwitch] = useState<ProposalPaymentTemplate | null>(
    null
  );
  const [activeSnippetTarget, setActiveSnippetTarget] = useState<
    null | { type: 'stage'; idx: number } | { type: 'notes' }
  >(null);
  const saveTplLockRef = useRef(false);
  const actionLockRef = useRef(false);
  const [templateApplyNonce, setTemplateApplyNonce] = useState(0);

  const convertingLockRef = useRef<string | null>(null);

  const activeProposalFromStore = useMemo(() => {
    if (!proposals.length) return null;
    if (selectedProposalId) {
      const found = proposals.find((p) => p.id === selectedProposalId);
      if (found) return found;
    }
    return proposals[0];
  }, [proposals, selectedProposalId]);

  // Isolated local draft keyed strictly by proposal ID so mobile keyboard
  // and background Supabase refreshes never reset in-progress form fields.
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

  // Re-hydrate draft explicitly when a template is applied externally from Studio Library
  useEffect(() => {
    if (externalApplyRevision > 0 && activeProposalFromStore) {
      loadedProposalIdRef.current = activeProposalFromStore.id;
      setDraft(hydrateProposalDefaults(activeProposalFromStore));
      setTemplateApplyNonce((n) => n + 1);
    }
  }, [externalApplyRevision]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSafeCreateProposal = () => {
    if (actionLockRef.current) return;
    actionLockRef.current = true;
    onCreateProposal();
    window.setTimeout(() => {
      actionLockRef.current = false;
    }, 550);
  };

  const handleSafeDuplicateProposal = (item: CommercialProposal) => {
    if (actionLockRef.current) return;
    actionLockRef.current = true;
    onDuplicateProposal(item);
    window.setTimeout(() => {
      actionLockRef.current = false;
    }, 550);
  };

  // Mirror convertedProjectId when 1-click conversion succeeds without touching form fields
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
    if (!canEditProposals) return;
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

  /**
   * Updates pricing inputs (area, rate, discount, extra options) WITHOUT losing manual edits:
   * - All custom texts, stage titles/details, durations, deliverables, and notes stay 100% intact.
   * - If the user customized stage proportions (e.g. 40/40/20), custom stage amounts rescale
   *   proportionally to the new total so neither the new price nor custom percentages are lost.
   */
  const patchPricingPreservingManualEdits = (patch: Partial<CommercialProposal>) => {
    if (!canEditProposals) return;
    setDraft((prev) => {
      if (!prev) return prev;
      const prevFin = calculateProposalFinancials(prev);
      const defaultShares = getDefaultStageShares(prev.paymentTemplate);
      const prevShares = prevFin.stages.map((s) => s.sharePercent);
      const hasCustomSplit =
        prevFin.hasCustomStageAmounts && prevShares.some((s, i) => s !== defaultShares[i]);

      const candidateWithoutCustom: CommercialProposal = {
        ...prev,
        ...patch,
        customStageAmounts: undefined,
        updatedAt: new Date().toISOString(),
      };

      let nextCustomAmounts: Array<number | null> | undefined = undefined;
      if (hasCustomSplit) {
        const nextFin = calculateProposalFinancials(candidateWithoutCustom);
        const newTotal = nextFin.finalTotal;
        if (newTotal > 0) {
          let running = 0;
          nextCustomAmounts = prevShares.map((share, idx) => {
            if (idx < prevShares.length - 1) {
              const amt = Math.round((newTotal * share) / 100);
              running += amt;
              return amt;
            }
            return Math.max(0, newTotal - running);
          });
        }
      }

      const next: CommercialProposal = {
        ...candidateWithoutCustom,
        customStageAmounts: nextCustomAmounts,
      };
      onUpdateProposal(next);
      return next;
    });
  };

  const handleSelectTariff = (tariffKey: ProposalTariffKey) => {
    if (!draft) return;
    const preset = PROPOSAL_TARIFFS[tariffKey];
    const prevDefaults = getDefaultDeliverablesForTemplate(draft.tariffKey, draft.paymentTemplate);
    const deliverablesUntouched =
      draft.deliverables.length === prevDefaults.length &&
      draft.deliverables.every((item, i) => item.trim() === (prevDefaults[i] || '').trim());

    patchPricingPreservingManualEdits({
      tariffKey,
      ratePerSqm: preset.defaultRatePerSqm,
      ...(deliverablesUntouched
        ? { deliverables: getDefaultDeliverablesForTemplate(tariffKey, draft.paymentTemplate) }
        : {}),
    });
  };

  const applyBuiltInSchemePreset = (template: ProposalPaymentTemplate, keepCustomTexts: boolean) => {
    if (!draft) return;
    if (keepCustomTexts) {
      const stageCount = template === '2-stage-50-50' ? 2 : 3;
      const nextTitles = getDefaultStageTitles(template);
      const nextDetails = getDefaultStageDetails(template);
      const nextDays = getDefaultStageDays(draft.tariffKey, template);
      const nextUnits = getDefaultStageUnits(template);
      patchDraft({
        paymentTemplate: template,
        stageTitles: Array.from({ length: stageCount }).map(
          (_, i) => draft.stageTitles?.[i]?.trim() || nextTitles[i]
        ),
        stageDetails: Array.from({ length: stageCount }).map(
          (_, i) => draft.stageDetails?.[i] ?? nextDetails[i]
        ),
        stageWorkingDays: Array.from({ length: stageCount }).map(
          (_, i) => draft.stageWorkingDays?.[i] || nextDays[i]
        ),
        stageDurationUnits: Array.from({ length: stageCount }).map(
          (_, i) => draft.stageDurationUnits?.[i] || nextUnits[i]
        ),
        customStageAmounts: undefined,
      });
      setTemplateApplyNonce((n) => n + 1);
      onNotify(
        template === '2-stage-50-50'
          ? 'Схема переключена на 2 этапа (50/50), ваши тексты сохранены'
          : 'Схема переключена на 3 этапа (30/50/20), ваши тексты сохранены'
      );
      return;
    }

    const builtInPresets = createStandardProposalTemplates(studioId);
    const presetTpl =
      template === '2-stage-50-50' ? builtInPresets[1] : builtInPresets[0];
    const applied = applyProposalTemplateToProposal(draft, presetTpl);
    setDraft(hydrateProposalDefaults(applied));
    setTemplateApplyNonce((n) => n + 1);
    onUpdateProposal(applied);
    onNotify(`Загружен шаблон «${presetTpl.name}»`);
  };

  const handleSelectPaymentTemplate = (template: ProposalPaymentTemplate) => {
    if (!draft) return;
    if (draft.paymentTemplate === template) return;
    if (hasProposalManualEdits(draft)) {
      setPendingSchemeSwitch(template);
      return;
    }
    applyBuiltInSchemePreset(template, false);
  };

  const handleSelectMeasurementMode = (mode: ProposalMeasurementMode) => {
    patchDraft({
      measurementMode: mode,
      deductMeasurementAdvance: mode === 'deduct',
    });
  };

  const handleUpdateStageTitle = (idx: number, nextTitle: string) => {
    if (!draft || !financials) return;
    const nextTitles = financials.stages.map((st, i) => (i === idx ? nextTitle : st.title));
    patchDraft({ stageTitles: nextTitles });
  };

  const handleUpdateStageDetail = (idx: number, nextDetail: string) => {
    if (!draft || !financials) return;
    const nextDetails = financials.stages.map((st, i) => (i === idx ? nextDetail : st.detail));
    patchDraft({ stageDetails: nextDetails });
  };

  const handleUpdateStageDurationValue = (idx: number, nextVal: number) => {
    if (!draft || !financials) return;
    const safeVal = Math.max(1, Math.round(nextVal || 1));
    const nextDays = financials.stages.map((st, i) => (i === idx ? safeVal : st.durationValue));
    patchDraft({ stageWorkingDays: nextDays });
  };

  const handleUpdateStageDurationUnit = (idx: number, nextUnit: ProposalDurationUnit) => {
    if (!draft || !financials) return;
    const nextUnits = financials.stages.map((st, i) => (i === idx ? nextUnit : st.durationUnit));
    patchDraft({ stageDurationUnits: nextUnits });
  };

  const handleUpdateStageAmount = (idx: number, nextAmount: number) => {
    if (!draft || !financials) return;
    const safeAmt = Math.max(0, Math.round(nextAmount || 0));
    const nextCustom = financials.stages.map((st, i) => (i === idx ? safeAmt : st.rawAmount));
    patchDraft({ customStageAmounts: nextCustom });
  };

  const handleUpdateDiscountedRatePerSqm = (targetRatePerSqm: number) => {
    if (!draft || !financials || financials.safeAreaSqm <= 0) return;
    const clampedTarget = Math.max(0, Math.round(targetRatePerSqm));
    if (clampedTarget >= financials.ratePerSqm) {
      patchPricingPreservingManualEdits({ discountValue: 0 });
      return;
    }
    const diffRub = Math.round((financials.ratePerSqm - clampedTarget) * financials.safeAreaSqm);
    patchPricingPreservingManualEdits({
      discountType: 'fixed',
      discountValue: Math.max(0, Math.min(financials.subtotalBeforeDiscount, diffRub)),
    });
  };

  const handleRoundStagesToThousand = () => {
    if (!draft || !financials) return;
    const count = financials.stages.length;
    if (count === 0) return;
    const total = financials.finalTotal;
    const roundedTotal = Math.round(total / 1000) * 1000;
    const nextCustom: number[] = [];
    let running = 0;
    for (let i = 0; i < count; i++) {
      if (i < count - 1) {
        const roundedStage = Math.max(0, Math.round(financials.stages[i].rawAmount / 1000) * 1000);
        nextCustom.push(roundedStage);
        running += roundedStage;
      } else {
        nextCustom.push(Math.max(0, roundedTotal - running));
      }
    }
    patchDraft({ customStageAmounts: nextCustom });
    onNotify('Суммы этапов округлены, проценты пересчитаны автоматически');
  };

  const handleResetCustomStageAmounts = () => {
    patchDraft({ customStageAmounts: undefined });
    onNotify('Суммы этапов сброшены к стандартной схеме');
  };

  const handleApplyRecommendedDiscount = (asMode: 'fixed' | 'percent') => {
    if (!draft || !discountRec) return;
    const safeRub = Math.max(0, discountRec.recommendedDiscountRub);
    const safePct = Math.max(0, discountRec.recommendedDiscountPercent);
    if (safeRub <= 0) {
      onNotify('Рекомендуемая скидка 0 ₽: ФОТ уже на границе допустимого лимита');
      return;
    }
    if (asMode === 'percent') {
      patchPricingPreservingManualEdits({
        discountType: 'percent',
        discountValue: safePct,
      });
      onNotify(`Подставлена рекомендуемая скидка ${safePct}%`);
    } else {
      patchPricingPreservingManualEdits({
        discountType: 'fixed',
        discountValue: safeRub,
      });
      onNotify(`Подставлена рекомендуемая скидка ${formatCurrency(safeRub)}`);
    }
  };

  const handleDownloadPdf = async () => {
    if (!canExportPdf) {
      onNotify('Недостаточно прав для выгрузки КП в PDF', 'error');
      return;
    }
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
    if (!canConvertToProject || !canEditProposals) {
      onNotify('Недостаточно прав для перевода КП в проект', 'error');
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
  const handoverItems = Array.isArray(draft?.handoverItems)
    ? draft.handoverItems
    : DEFAULT_HANDOVER_ITEMS;
  const outsideItems = Array.isArray(draft?.outsideProjectItems)
    ? draft.outsideProjectItems
    : DEFAULT_OUTSIDE_PROJECT_ITEMS;
  const whatsMoreItems = Array.isArray(draft?.whatsMoreItems)
    ? draft.whatsMoreItems
    : DEFAULT_WHATS_MORE_ITEMS;

  const previewObjectHeading =
    stripServiceWordsForClientDoc(draft?.objectName || '') || selectedTariff.title;
  const previewPassportMeta = draft && financials
    ? [
        draft.objectType,
        draft.city.trim() ? `г.\u00A0${stripServiceWordsForClientDoc(draft.city)}` : '',
        financials.safeAreaSqm > 0 ? `${financials.safeAreaSqm}\u00A0м²` : '',
      ]
        .filter(Boolean)
        .join(' · ')
    : '';
  const previewClientLine = draft
    ? [
        stripServiceWordsForClientDoc(draft.clientName || ''),
        stripServiceWordsForClientDoc(draft.clientContact || ''),
      ]
        .filter(Boolean)
        .join(' · ')
    : '';
  const previewWorkStart = stripServiceWordsForClientDoc(draft?.workStartLabel || '');
  const previewAverageDuration = stripServiceWordsForClientDoc(draft?.averageDurationLabel || '');
  const previewSelectionFormat = stripServiceWordsForClientDoc(draft?.selectionFormatNote || '');
  const previewBonusText = stripServiceWordsForClientDoc(draft?.bonusText || '');
  const previewExtraNotes = stripServiceWordsForClientDoc(draft?.extraNotes || '');
  const previewContactFooter = draft
    ? [
        stripServiceWordsForClientDoc(getBrandContacts(brandSettings)),
        draft.studioPhone.trim(),
        draft.studioEmail.trim(),
      ]
        .filter(Boolean)
        .join(' · ')
    : '';

  const draftResetKey = draft
    ? `${draft.id}:${draft.tariffKey}:${draft.paymentTemplate}:${templateApplyNonce}`
    : 'none';

  return (
    <div className="space-y-5">
      {/* Top Hero */}
      <div className="no-print flex flex-col justify-between gap-3 md:flex-row md:items-end">
        <div>
          <div className="text-xs font-medium text-[#547585]">
            Коммерческие предложения · {proposals.length} док. · Согласовано:{' '}
            <strong className="font-mono text-[#0D9488]">{pipelineStats.approvedCount}</strong> ·
            Портфель:{' '}
            <strong className="font-mono whitespace-nowrap text-[#0F2936]">
              {formatCurrency(pipelineStats.totalQuoted)}
            </strong>
          </div>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#0F2936] sm:text-3xl">
            Конструктор КП
          </h1>
        </div>
        {canEditProposals ? (
          <button
            type="button"
            onClick={handleSafeCreateProposal}
            className="btn-pulse flex min-h-[40px] items-center gap-1.5 self-start rounded-full px-4 py-2 text-xs font-semibold md:self-auto whitespace-nowrap shrink-0"
          >
            <FilePlus2 className="h-3.5 w-3.5" strokeWidth={1.8} />
            Создать КП
          </button>
        ) : (
          <span className="inline-flex min-h-[36px] items-center gap-1.5 self-start rounded-full border border-amber-300/75 bg-amber-50 px-3.5 text-xs font-semibold text-[#B45309] md:self-auto">
            <Eye className="h-3.5 w-3.5" />
            Просмотр КП (без редактирования)
          </span>
        )}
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
            {canEditProposals && (
              <button
                type="button"
                onClick={handleSafeCreateProposal}
                className="btn-pulse mt-3 inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold"
              >
                <Plus className="h-3.5 w-3.5" />
                Создать первое КП
              </button>
            )}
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
                    {item.objectName.trim() || item.clientName.trim() || item.number}
                  </div>
                  <div className="mt-2 flex w-full items-center justify-between border-t border-[#0EA5E9]/10 pt-2 font-mono text-[11px] tabular-nums">
                    <span className="font-bold whitespace-nowrap text-[#0F2936]">
                      {formatCurrency(itemFin.finalTotal)}
                    </span>
                    <span className="text-[#547585] whitespace-nowrap">
                      {itemFin.stageShareSummary}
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
              {canEditProposals ? (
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
              ) : (
                <span
                  className={`rounded-full border px-3 py-1 text-xs font-semibold ${getStatusPillClass(
                    draft.status
                  )}`}
                >
                  {draft.status}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {canEditProposals && (
                <>
                  <button
                    type="button"
                    onClick={() => handleSafeDuplicateProposal(draft)}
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
                </>
              )}
              {canExportPdf && (
                <button
                  type="button"
                  disabled={isExportingPdf}
                  onClick={handleDownloadPdf}
                  className="flex min-h-[38px] items-center gap-1.5 rounded-full border border-[#0284C7]/30 bg-[#F0F9FF] px-4 text-xs font-semibold text-[#0369A1] transition-colors hover:bg-[#0284C7] hover:text-white disabled:opacity-60"
                >
                  <Download className="h-3.5 w-3.5" />
                  {isExportingPdf ? 'Готовим PDF...' : 'Скачать .PDF'}
                </button>
              )}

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
                canConvertToProject &&
                canEditProposals && (
                  <button
                    type="button"
                    onClick={handleConvertClick}
                    className="btn-pulse flex min-h-[38px] items-center gap-1.5 rounded-full px-4 text-xs font-semibold whitespace-nowrap"
                  >
                    <FileCheck2 className="h-3.5 w-3.5" />
                    Согласовано → В проект
                  </button>
                )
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
              {!canEditProposals && (
                <div className="rounded-2xl border border-amber-300/75 bg-amber-50/90 px-4 py-3 text-xs text-[#92400E]">
                  <span className="font-semibold">Режим просмотра КП:</span> все расчёты и
                  предпросмотр А4 доступны для ознакомления, редактирование полей и шаблонов
                  отключено для текущей роли.
                </div>
              )}
              <fieldset disabled={!canEditProposals} className="space-y-5 min-w-0">
              {/* STUDIO CUSTOM PROPOSAL TEMPLATES (STRICTLY STUDIO-SCOPED) */}
              <section className="bento-card space-y-3 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-[#0F2936]">
                    <BookmarkCheck className="h-4 w-4 text-[#0D9488]" />
                    <span>Мои сохранённые шаблоны КП ({proposalTemplates.length})</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {onSaveProposalTemplate && (
                      <button
                        type="button"
                        onClick={() => {
                          setSaveTplName(
                            draft.objectName.trim()
                              ? `КП · ${draft.objectName.trim()}`
                              : `Мой шаблон · ${selectedTariff.shortTitle}`
                          );
                          setSaveTplDesc('');
                          setSaveTplError(null);
                          setSaveTplOpen((v) => !v);
                        }}
                        className="inline-flex h-7 items-center gap-1 rounded-full border border-[#0D9488]/30 bg-[#F0FDFA] px-2.5 text-[11px] font-semibold text-[#0F766E] hover:bg-[#0D9488] hover:text-white whitespace-nowrap"
                      >
                        <BookmarkPlus className="h-3 w-3" />
                        Сохранить как мой шаблон
                      </button>
                    )}
                    {onOpenStudioLibrary && (
                      <button
                        type="button"
                        onClick={() => onOpenStudioLibrary('proposals')}
                        className="h-7 rounded-full border border-[#0EA5E9]/22 bg-white px-2.5 text-[11px] font-medium text-[#4C6D7C] hover:border-[#0284C7] hover:text-[#0284C7]"
                      >
                        Управление
                      </button>
                    )}
                  </div>
                </div>

                {proposalTemplates.length > 0 ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={
                        proposalTemplates.some((t) => t.id === selectedStudioTplId)
                          ? selectedStudioTplId
                          : proposalTemplates[0]?.id || ''
                      }
                      onChange={(e) => setSelectedStudioTplId(e.target.value)}
                      aria-label="Выбрать сохранённый шаблон КП"
                      className="h-8 min-w-0 flex-1 rounded-xl border border-[#0EA5E9]/22 bg-white px-2.5 text-xs text-[#0F2936]"
                    >
                      {proposalTemplates.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name} ({t.ratePerSqm.toLocaleString('ru-RU')} {t.currency}/{t.areaUnit})
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => {
                        const targetTpl =
                          proposalTemplates.find((t) => t.id === selectedStudioTplId) ||
                          proposalTemplates[0];
                        if (!targetTpl || !draft) return;
                        if (hasProposalManualEdits(draft)) {
                          setPendingApplyTpl(targetTpl);
                          return;
                        }
                        const applied = applyProposalTemplateToProposal(draft, targetTpl);
                        setDraft(hydrateProposalDefaults(applied));
                        setTemplateApplyNonce((n) => n + 1);
                        onUpdateProposal(applied);
                        onNotify(`Применён шаблон «${targetTpl.name}»`);
                      }}
                      className="btn-pulse h-8 shrink-0 rounded-full px-3.5 text-[11px] font-semibold whitespace-nowrap"
                    >
                      Применить
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed border-[#B5DFE8] bg-[#F6FBFD] px-3 py-2.5">
                    <p className="text-[11px] text-[#547585]">
                      У студии нет активных шаблонов КП. Сохраните текущее КП или загрузите базовые.
                    </p>
                    {onRestoreStandardTemplates && (
                      <button
                        type="button"
                        onClick={onRestoreStandardTemplates}
                        className="inline-flex h-7 items-center gap-1 rounded-full border border-[#0D9488]/30 bg-white px-2.5 text-[11px] font-semibold text-[#0F766E] hover:bg-[#0D9488] hover:text-white whitespace-nowrap"
                      >
                        <Sparkles className="h-3 w-3" />
                        Загрузить базовые
                      </button>
                    )}
                  </div>
                )}

                {pendingApplyTpl && (
                  <div className="rounded-xl border border-amber-300 bg-amber-50/90 p-3 text-xs text-[#78350F]">
                    <div className="font-semibold">
                      Применить «{pendingApplyTpl.name}» поверх текущих правок?
                    </div>
                    <p className="mt-0.5 text-[11px]">
                      Имя клиента, объект и площадь сохранятся, а ставка, этапы и состав КП
                      обновятся из шаблона.
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          if (!draft) return;
                          const applied = applyProposalTemplateToProposal(draft, pendingApplyTpl);
                          setDraft(hydrateProposalDefaults(applied));
                          setTemplateApplyNonce((n) => n + 1);
                          onUpdateProposal(applied);
                          onNotify(`Применён шаблон «${pendingApplyTpl.name}»`);
                          setPendingApplyTpl(null);
                        }}
                        className="rounded-full bg-[#0D9488] px-3 py-1 text-[11px] font-semibold text-white"
                      >
                        Да, применить
                      </button>
                      <button
                        type="button"
                        onClick={() => setPendingApplyTpl(null)}
                        className="rounded-full border border-amber-300 bg-white px-3 py-1 text-[11px] font-medium text-[#78350F]"
                      >
                        Отмена
                      </button>
                    </div>
                  </div>
                )}

                {saveTplOpen && onSaveProposalTemplate && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (saveTplLockRef.current || !draft) return;
                      const cleanName = saveTplName.trim();
                      if (!cleanName) {
                        setSaveTplError('Введите название шаблона');
                        return;
                      }
                      saveTplLockRef.current = true;
                      const created = createProposalTemplateFromProposal(
                        draft,
                        cleanName,
                        studioId,
                        saveTplDesc
                      );
                      onSaveProposalTemplate(created, true);
                      setSelectedStudioTplId(created.id);
                      setSaveTplOpen(false);
                      setSaveTplError(null);
                      window.setTimeout(() => {
                        saveTplLockRef.current = false;
                      }, 500);
                    }}
                    className="space-y-2 rounded-xl border border-[#0D9488]/25 bg-[#F6FBFD] p-3"
                  >
                    {saveTplError && (
                      <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#E11D48]">
                        <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                        <span>{saveTplError}</span>
                      </div>
                    )}
                    <input
                      type="text"
                      value={saveTplName}
                      onChange={(e) => {
                        setSaveTplName(e.target.value);
                        if (saveTplError) setSaveTplError(null);
                      }}
                      placeholder="Название вашего шаблона КП *"
                      className="h-8 w-full rounded-lg border border-[#0EA5E9]/22 bg-white px-2.5 text-xs text-[#0F2936]"
                    />
                    <input
                      type="text"
                      value={saveTplDesc}
                      onChange={(e) => setSaveTplDesc(e.target.value)}
                      placeholder="Описание (необязательно)"
                      className="h-8 w-full rounded-lg border border-[#0EA5E9]/22 bg-white px-2.5 text-xs text-[#0F2936]"
                    />
                    <div className="flex justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => setSaveTplOpen(false)}
                        className="h-7 rounded-full border border-[#0EA5E9]/20 bg-white px-3 text-[11px] text-[#4C6D7C]"
                      >
                        Отмена
                      </button>
                      <button
                        type="submit"
                        className="btn-pulse inline-flex h-7 items-center gap-1 rounded-full px-3.5 text-[11px] font-semibold"
                      >
                        <Check className="h-3 w-3" />
                        Сохранить
                      </button>
                    </div>
                  </form>
                )}
              </section>

              {/* PAYMENT SCHEME, MEASUREMENTS & STAGES */}
              <section className="bento-card p-5">
                <div className="text-[11px] font-semibold text-[#0D9488]">Схема и сроки</div>
                <h2 className="text-base font-semibold text-[#0F2936]">
                  Этапность оплаты, замеры и сроки
                </h2>

                <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => handleSelectPaymentTemplate('3-stage-30-50-20')}
                    className={`rounded-2xl border p-3 text-left transition-all ${
                      !isTwoStage
                        ? 'border-[#0D9488] bg-[#F0FDFA] shadow-xs'
                        : 'border-[#0EA5E9]/16 bg-white hover:border-[#0EA5E9]/40'
                    }`}
                  >
                    <div className="text-xs font-bold text-[#0F2936]">
                      3 этапа · средний метраж (30/50/20)
                    </div>
                    <div className="mt-1 text-[10px] leading-snug text-[#547585]">
                      До 100 м², 2 500 ₽/м², ~10 дн./этап, выезд на замеры 10 000 ₽, «Вне проекта» и 14 разделов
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
                    <div className="text-xs font-bold text-[#0F2936]">
                      2 этапа · новое (50/50)
                    </div>
                    <div className="mt-1 text-[10px] leading-snug text-[#547585]">
                      1 месяц (15 + 15 дн.), салоны/удалённо, «Что ещё», «БОНУС» и альбом в 2 экз.
                    </div>
                  </button>
                </div>

                {pendingSchemeSwitch && (
                  <div className="mt-3 rounded-xl border border-amber-300 bg-amber-50/90 p-3 text-xs text-[#78350F]">
                    <div className="font-semibold">
                      Переключить КП на схему «
                      {pendingSchemeSwitch === '2-stage-50-50'
                        ? '2 этапа (50/50)'
                        : '3 этапа (30/50/20)'}
                      »?
                    </div>
                    <p className="mt-0.5 text-[11px]">
                      В документе есть ручные правки. Вы можете загрузить готовый шаблон целиком
                      или переключить только разбивку этапов без замены ваших текстов.
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          applyBuiltInSchemePreset(pendingSchemeSwitch, false);
                          setPendingSchemeSwitch(null);
                        }}
                        className="rounded-full bg-[#0D9488] px-3 py-1 text-[11px] font-semibold text-white"
                      >
                        Загрузить шаблон
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          applyBuiltInSchemePreset(pendingSchemeSwitch, true);
                          setPendingSchemeSwitch(null);
                        }}
                        className="rounded-full border border-[#0D9488]/40 bg-white px-3 py-1 text-[11px] font-semibold text-[#0F766E]"
                      >
                        Только сменить этапы
                      </button>
                      <button
                        type="button"
                        onClick={() => setPendingSchemeSwitch(null)}
                        className="rounded-full border border-amber-300 bg-white px-3 py-1 text-[11px] font-medium text-[#78350F]"
                      >
                        Отмена
                      </button>
                    </div>
                  </div>
                )}

                {/* Start of Work, Average Duration & Full Duration (All editable, empty fields hidden) */}
                <div className="mt-4 space-y-3">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#4C6D7C]">
                      Старт работы (пустое поле скрывается в КП)
                    </label>
                    <input
                      type="text"
                      value={draft.workStartLabel ?? ''}
                      onChange={(e) => patchDraft({ workStartLabel: e.target.value })}
                      placeholder="Например: В течение 3 дней после внесения предоплаты"
                      className="h-9 w-full rounded-xl border border-[#0EA5E9]/22 bg-white px-3 text-xs text-[#0F2936] focus:border-[#0284C7] focus:outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#4C6D7C]">
                        Средний срок (напр. 1 месяц)
                      </label>
                      <input
                        type="text"
                        value={draft.averageDurationLabel ?? ''}
                        onChange={(e) => patchDraft({ averageDurationLabel: e.target.value })}
                        placeholder="1 месяц"
                        className="h-9 w-full rounded-xl border border-[#0EA5E9]/22 bg-white px-3 text-xs font-medium text-[#0F2936] focus:border-[#0284C7] focus:outline-none"
                      />
                    </div>

                    <div>
                      <div className="mb-1 flex items-center justify-between gap-2">
                        <label className="text-xs font-medium text-[#4C6D7C]">
                          Полный срок проекта
                        </label>
                        {draft.isDurationLabelManual ? (
                          <button
                            type="button"
                            onClick={() =>
                              patchDraft({
                                isDurationLabelManual: false,
                                durationLabel: financials.autoDurationLabel,
                              })
                            }
                            className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#0284C7] hover:underline"
                          >
                            <RotateCcw className="h-2.5 w-2.5" />
                            Авто ({financials.autoDurationLabel})
                          </button>
                        ) : (
                          <span className="text-[10px] font-medium text-[#0D9488]">Авто</span>
                        )}
                      </div>
                      <input
                        type="text"
                        value={
                          draft.isDurationLabelManual
                            ? draft.durationLabel || ''
                            : financials.autoDurationLabel
                        }
                        onChange={(e) => {
                          const val = e.target.value;
                          patchDraft({
                            durationLabel: val,
                            isDurationLabelManual: val.trim().length > 0,
                          });
                        }}
                        placeholder={isTwoStage ? '30 дней' : 'от 30 до 50 дней'}
                        className="h-9 w-full rounded-xl border border-[#0EA5E9]/22 bg-white px-3 text-xs font-medium text-[#0F2936] focus:border-[#0284C7] focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Selection format (In salons / Remote format) */}
                  <div>
                    <div className="mb-1 flex flex-wrap items-center justify-between gap-1.5">
                      <label className="text-xs font-medium text-[#4C6D7C]">
                        Формат подбора материалов (необязательно)
                      </label>
                      <div className="flex flex-wrap items-center gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            patchDraft({
                              selectionFormatNote:
                                'Подбор материалов в салонах с дизайнером (возможен удалённый формат)',
                            })
                          }
                          className="rounded-full border border-[#0EA5E9]/22 bg-white px-2 py-0.5 text-[10px] font-medium text-[#0369A1] hover:border-[#0D9488]"
                        >
                          В салонах
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            patchDraft({
                              selectionFormatNote:
                                'Удалённый формат подбора материалов и комплектации (онлайн)',
                            })
                          }
                          className="rounded-full border border-[#0D9488]/28 bg-[#F0FDFA] px-2 py-0.5 text-[10px] font-semibold text-[#0F766E] hover:bg-[#0D9488] hover:text-white"
                        >
                          Удалённо
                        </button>
                        {(draft.selectionFormatNote || '').trim() && (
                          <button
                            type="button"
                            onClick={() => patchDraft({ selectionFormatNote: '' })}
                            className="rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[10px] text-[#64748B] hover:text-[#E11D48]"
                          >
                            Скрыть
                          </button>
                        )}
                      </div>
                    </div>
                    <input
                      type="text"
                      value={draft.selectionFormatNote ?? ''}
                      onChange={(e) => patchDraft({ selectionFormatNote: e.target.value })}
                      placeholder="Оставьте пустым, чтобы скрыть в КП"
                      className="h-9 w-full rounded-xl border border-[#0EA5E9]/22 bg-white px-3 text-xs text-[#0F2936] focus:border-[#0284C7] focus:outline-none"
                    />
                  </div>
                </div>

                {/* 3-MODE MEASUREMENTS CONTROL */}
                <div className="mt-4 rounded-2xl border border-[#0EA5E9]/18 bg-[#F6FBFD] p-3.5">
                  <div className="text-xs font-semibold text-[#0F2936]">Замеры объекта</div>
                  <div className="mt-2 grid grid-cols-3 gap-1 rounded-xl border border-[#0EA5E9]/16 bg-white p-1">
                    {(
                      [
                        { id: 'deduct', label: 'Вычесть аванс' },
                        { id: 'paid_green', label: 'Оплачены' },
                        { id: 'exclude', label: 'Убрать из КП' },
                      ] as Array<{ id: ProposalMeasurementMode; label: string }>
                    ).map((opt) => {
                      const active = financials.measurementMode === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => handleSelectMeasurementMode(opt.id)}
                          className={`rounded-lg px-2 py-1.5 text-[11px] font-semibold transition-all leading-tight ${
                            active
                              ? opt.id === 'paid_green'
                                ? 'bg-[#059669] text-white shadow-xs'
                                : opt.id === 'exclude'
                                ? 'bg-[#475569] text-white shadow-xs'
                                : 'bg-[#0D9488] text-white shadow-xs'
                              : 'text-[#4C6D7C] hover:bg-[#F2FAFC]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>

                  {financials.measurementMode !== 'exclude' && (
                    <div className="mt-3 space-y-2.5">
                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                        <div>
                          <label className="mb-1 block text-[11px] font-medium text-[#4C6D7C]">
                            {financials.measurementMode === 'paid_green'
                              ? 'Оплаченная сумма, ₽'
                              : 'Сумма аванса, ₽'}
                          </label>
                          <SafeNumberInput
                            value={draft.measurementAdvanceAmount}
                            resetKey={draft.id}
                            min={0}
                            onValueChange={(v) => patchDraft({ measurementAdvanceAmount: v })}
                            ariaLabel="Сумма за замеры"
                            className="h-8 w-full rounded-lg border border-[#0EA5E9]/24 bg-white px-2.5 text-right font-mono text-xs font-semibold tabular-nums text-[#0F2936]"
                          />
                        </div>

                        <div>
                          <label className="mb-1 block text-[11px] font-medium text-[#4C6D7C]">
                            Срок замеров
                          </label>
                          <div className="flex items-center gap-1.5">
                            <SafeNumberInput
                              value={draft.measurementDurationValue ?? 3}
                              resetKey={draft.id}
                              min={1}
                              onValueChange={(v) =>
                                patchDraft({ measurementDurationValue: Math.max(1, v) })
                              }
                              ariaLabel="Срок замеров"
                              className="h-8 w-16 rounded-lg border border-[#0EA5E9]/24 bg-white px-2 text-center font-mono text-xs font-semibold tabular-nums text-[#0F2936]"
                            />
                            <select
                              value={draft.measurementDurationUnit || 'working_days'}
                              onChange={(e) =>
                                patchDraft({
                                  measurementDurationUnit: e.target.value as ProposalDurationUnit,
                                })
                              }
                              aria-label="Единицы срока замеров"
                              className="h-8 min-w-0 flex-1 rounded-lg border border-[#0EA5E9]/24 bg-white px-2 text-xs font-medium text-[#0F2936]"
                            >
                              {PROPOSAL_DURATION_UNIT_OPTIONS.map((u) => (
                                <option key={u.value} value={u.value}>
                                  {u.label}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>
                      </div>

                      <p className="text-[11px] leading-snug text-[#547585]">
                        {financials.measurementMode === 'paid_green'
                          ? 'Отображается зелёным как оплаченные замеры. Срок замеров входит в 1 этап и не прибавляется к общему сроку.'
                          : 'Сумма вычитается из 1 этапа. Срок замеров входит в 1 этап и не прибавляется к общему сроку.'}
                      </p>
                    </div>
                  )}
                </div>

                {/* EDITABLE STAGES: TEXT, DURATION+UNIT, ROUND AMOUNT + AUTO % */}
                <div className="mt-4 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-semibold text-[#0F2936]">
                        Этапы оплаты ({financials.stageShareSummary})
                      </div>
                      <div className="text-[10px] text-[#547585]">
                        При правке сумм проценты пересчитываются автоматически до 100%
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={handleRoundStagesToThousand}
                        className="rounded-full border border-[#0D9488]/30 bg-[#F0FDFA] px-2.5 py-1 text-[10px] font-semibold text-[#0F766E] hover:bg-[#0D9488] hover:text-white"
                      >
                        Округлить до 1 000 ₽
                      </button>
                      {financials.hasCustomStageAmounts && (
                        <button
                          type="button"
                          onClick={handleResetCustomStageAmounts}
                          className="inline-flex items-center gap-1 rounded-full border border-[#0EA5E9]/25 bg-white px-2.5 py-1 text-[10px] font-semibold text-[#0284C7] hover:bg-[#F0F9FF]"
                        >
                          <RotateCcw className="h-2.5 w-2.5" />
                          Сбросить
                        </button>
                      )}
                    </div>
                  </div>

                  {financials.stages.map((st, idx) => (
                    <div
                      key={st.order}
                      className="rounded-2xl border border-[#0EA5E9]/16 bg-white p-3 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#0F2936]">
                          <span className="rounded-full bg-[#F0FDFA] px-2 py-0.5 font-mono text-[#0D9488]">
                            {st.sharePercent}%
                          </span>
                          <span>Этап {st.order}</span>
                        </span>
                        <div className="flex items-center gap-1.5">
                          {studioNotes.length > 0 && (
                            <button
                              type="button"
                              onClick={() =>
                                setActiveSnippetTarget((curr) =>
                                  curr?.type === 'stage' && curr.idx === idx
                                    ? null
                                    : { type: 'stage', idx }
                                )
                              }
                              className="inline-flex items-center gap-1 rounded-full border border-[#0EA5E9]/22 bg-[#F6FBFD] px-2 py-0.5 text-[10px] font-medium text-[#0369A1] hover:border-[#0284C7]"
                            >
                              <StickyNote className="h-2.5 w-2.5" />
                              Из записей
                            </button>
                          )}
                          {st.deductedAdvance > 0 && (
                            <span className="text-[10px] font-medium text-[#0D9488] whitespace-nowrap">
                              К оплате: {formatCurrency(st.payableAmount)}
                            </span>
                          )}
                        </div>
                      </div>

                      <input
                        type="text"
                        value={st.title}
                        onChange={(e) => handleUpdateStageTitle(idx, e.target.value)}
                        aria-label={`Название этапа ${st.order}`}
                        className="h-8 w-full rounded-lg border border-[#0EA5E9]/18 bg-[#F9FDFF] px-2.5 text-xs font-medium text-[#0F2936] focus:border-[#0284C7] focus:bg-white focus:outline-none"
                      />

                      <textarea
                        rows={2}
                        value={st.detail}
                        onChange={(e) => handleUpdateStageDetail(idx, e.target.value)}
                        placeholder="Подробный состав работ этапа (пустое поле скрывается в КП)"
                        aria-label={`Состав работ этапа ${st.order}`}
                        className="w-full rounded-lg border border-[#0EA5E9]/14 bg-white px-2.5 py-1.5 text-[11px] leading-snug text-[#4C6D7C] focus:border-[#0284C7] focus:outline-none"
                      />

                      {activeSnippetTarget?.type === 'stage' && activeSnippetTarget.idx === idx && (
                        <div className="rounded-xl border border-[#0EA5E9]/22 bg-[#F6FBFD] p-2 space-y-1">
                          <div className="text-[10px] font-semibold text-[#4C6D7C]">
                            Вставить сохранённую запись в описание этапа:
                          </div>
                          <div className="max-h-32 space-y-1 overflow-y-auto">
                            {studioNotes.map((note) => (
                              <button
                                key={note.id}
                                type="button"
                                onClick={() => {
                                  const text = (note.content || note.title).trim();
                                  handleUpdateStageDetail(idx, text);
                                  setActiveSnippetTarget(null);
                                  onNotify(`Текст «${note.title}» вставлен в этап ${st.order}`);
                                }}
                                className="flex w-full items-center justify-between gap-2 rounded-lg bg-white px-2 py-1.5 text-left text-[11px] hover:bg-[#F0FDFA]"
                              >
                                <span className="truncate font-medium text-[#0F2936]">
                                  {note.title}
                                </span>
                                <span className="shrink-0 text-[10px] text-[#0D9488]">
                                  Вставить
                                </span>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <div className="flex items-center gap-1.5">
                          <SafeNumberInput
                            value={st.durationValue}
                            resetKey={`${draftResetKey}:st-dur-${idx}`}
                            min={1}
                            onValueChange={(v) => handleUpdateStageDurationValue(idx, v)}
                            ariaLabel={`Срок этапа ${st.order}`}
                            className="h-8 w-16 rounded-lg border border-[#0EA5E9]/22 bg-white px-2 text-center font-mono text-xs font-semibold tabular-nums text-[#0F2936]"
                          />
                          <select
                            value={st.durationUnit}
                            onChange={(e) =>
                              handleUpdateStageDurationUnit(
                                idx,
                                e.target.value as ProposalDurationUnit
                              )
                            }
                            aria-label={`Единицы срока этапа ${st.order}`}
                            className="h-8 min-w-0 flex-1 rounded-lg border border-[#0EA5E9]/22 bg-white px-2 text-xs font-medium text-[#0F2936]"
                          >
                            {PROPOSAL_DURATION_UNIT_OPTIONS.map((u) => (
                              <option key={u.value} value={u.value}>
                                {u.label}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <SafeNumberInput
                            value={st.rawAmount}
                            resetKey={`${draftResetKey}:st-amt-${idx}:${financials.hasCustomStageAmounts ? 'custom' : financials.calculatedTotalBeforeCustomStages}`}
                            min={0}
                            onValueChange={(v) => handleUpdateStageAmount(idx, v)}
                            ariaLabel={`Сумма этапа ${st.order}`}
                            className="h-8 min-w-0 flex-1 rounded-lg border border-[#0EA5E9]/22 bg-white px-2.5 text-right font-mono text-xs font-semibold tabular-nums text-[#0F2936]"
                          />
                          <span className="text-xs font-medium text-[#547585]">₽</span>
                        </div>
                      </div>
                    </div>
                  ))}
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
                        Имя клиента
                      </label>
                      <input
                        type="text"
                        value={draft.clientName}
                        onChange={(e) => patchDraft({ clientName: e.target.value })}
                        placeholder="Необязательно"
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
                        placeholder="+7 (900) 000-00-00"
                        className="h-9 w-full rounded-xl border border-[#0EA5E9]/22 bg-white px-3 text-xs text-[#0F2936]"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#4C6D7C]">Город</label>
                      <input
                        type="text"
                        value={draft.city}
                        onChange={(e) => patchDraft({ city: e.target.value })}
                        placeholder="Москва"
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
                      <SafeNumberInput
                        value={draft.areaSqm}
                        resetKey={draft.id}
                        allowDecimal
                        allowEmptyZero
                        min={0}
                        placeholder="78"
                        onValueChange={(v) => patchPricingPreservingManualEdits({ areaSqm: v })}
                        ariaLabel="Площадь объекта в м²"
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
                          <span className="shrink-0 font-mono text-xs font-bold tabular-nums whitespace-nowrap text-[#0D9488]">
                            {preset.defaultRatePerSqm.toLocaleString('ru-RU')}&nbsp;₽/м²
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
                              patchPricingPreservingManualEdits({
                                ratePerSqm: selectedTariff.defaultRatePerSqm,
                              })
                            }
                            className="inline-flex items-center gap-0.5 text-[10px] text-[#0284C7] hover:underline"
                          >
                            <RotateCcw className="h-2.5 w-2.5" />
                            {selectedTariff.defaultRatePerSqm}
                          </button>
                        )}
                      </div>
                      <SafeNumberInput
                        value={draft.ratePerSqm}
                        resetKey={`${draft.id}:${draft.tariffKey}:${templateApplyNonce}`}
                        min={0}
                        onValueChange={(v) => patchPricingPreservingManualEdits({ ratePerSqm: v })}
                        ariaLabel="Ставка за квадратный метр"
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
                              onClick={() =>
                                patchPricingPreservingManualEdits({ discountType: dt })
                              }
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
                      <SafeNumberInput
                        value={draft.discountValue}
                        resetKey={`${draft.id}:${draft.discountType}:${templateApplyNonce}`}
                        allowDecimal={draft.discountType === 'percent'}
                        min={0}
                        max={draft.discountType === 'percent' ? 100 : undefined}
                        onValueChange={(v) =>
                          patchPricingPreservingManualEdits({
                            discountValue:
                              draft.discountType === 'percent' ? Math.min(100, v) : Math.round(v),
                          })
                        }
                        ariaLabel="Размер скидки клиенту"
                        className="h-9 w-full rounded-xl border border-[#0EA5E9]/22 bg-white px-3 font-mono text-xs font-semibold tabular-nums text-[#0F2936]"
                      />
                    </div>
                  </div>

                  {/* Direct «Метраж × цена со скидкой» calculator control */}
                  {financials.safeAreaSqm > 0 && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#0D9488]/22 bg-[#F6FBFD] px-3 py-2 text-xs">
                      <div className="min-w-0">
                        <div className="text-[11px] font-semibold text-[#0F2936]">
                          Цена со скидкой за м²
                        </div>
                        <div className="font-mono text-[10px] text-[#547585]">
                          {financials.safeAreaSqm}&nbsp;м² ×{' '}
                          {formatCurrency(financials.discountedRatePerSqm)} ={' '}
                          <strong className="text-[#0D9488]">
                            {formatCurrency(
                              Math.max(0, financials.baseDesignTotal - financials.discountAmount)
                            )}
                          </strong>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <SafeNumberInput
                          value={financials.discountedRatePerSqm}
                          resetKey={`${draft.id}:disc-rate:${financials.ratePerSqm}:${financials.discountAmount}:${financials.safeAreaSqm}`}
                          min={0}
                          onValueChange={handleUpdateDiscountedRatePerSqm}
                          ariaLabel="Цена со скидкой за квадратный метр"
                          className="h-8 w-24 rounded-lg border border-[#0D9488]/30 bg-white px-2.5 text-right font-mono text-xs font-bold tabular-nums text-[#0F766E]"
                        />
                        <span className="text-[11px] font-medium text-[#547585]">₽/м²</span>
                      </div>
                    </div>
                  )}

                  {/* RECOMMENDED DISCOUNT WIDGET (STRICTLY FOR ROLES WITH MARGIN/FOT VIEW) */}
                  {canViewMarginAndFot && (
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
                          className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-bold tabular-nums whitespace-nowrap ${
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

                      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#0EA5E9]/14 bg-white/85 px-3 py-2 text-[11px]">
                        <span className="text-[#4C6D7C]">
                          Прогноз ФОТ ({discountRec.isFotAutoEstimated ? 'авто 34%' : 'вручную'}):
                        </span>
                        <div className="flex items-center gap-1.5">
                          <SafeNumberInput
                            value={
                              draft.estimatedFotCost && draft.estimatedFotCost > 0
                                ? draft.estimatedFotCost
                                : undefined
                            }
                            resetKey={draft.id}
                            allowEmptyZero
                            min={0}
                            placeholder={String(discountRec.estimatedFotCost)}
                            onValueChange={(v) =>
                              patchDraft({ estimatedFotCost: v > 0 ? v : undefined })
                            }
                            ariaLabel="Прогноз ФОТ проекта в рублях"
                            className="h-7 w-24 rounded-lg border border-[#C5E6EC] bg-white px-2 text-right font-mono text-xs font-semibold tabular-nums text-[#0F2936]"
                          />
                          <span className="text-[#547585]">₽</span>
                        </div>
                      </div>

                      <div className="mt-2.5 grid grid-cols-2 gap-2 font-mono text-xs tabular-nums">
                        <div className="rounded-xl bg-white/85 px-3 py-2">
                          <div className="text-[10px] font-sans text-[#547585]">Рекомендуем</div>
                          <div className="mt-0.5 font-bold whitespace-nowrap text-[#0D9488]">
                            {formatCurrency(Math.max(0, discountRec.recommendedDiscountRub))} (
                            {Math.max(0, discountRec.recommendedDiscountPercent)}%)
                          </div>
                        </div>
                        <div className="rounded-xl bg-white/85 px-3 py-2">
                          <div className="text-[10px] font-sans text-[#547585]">
                            Потолок при ФОТ ≤ {discountRec.fotLimitPercent}%
                          </div>
                          <div className="mt-0.5 font-bold whitespace-nowrap text-[#0F2936]">
                            {formatCurrency(Math.max(0, discountRec.maxSafeDiscountRub))} (
                            {Math.max(0, discountRec.maxSafeDiscountPercent).toFixed(1)}%)
                          </div>
                        </div>
                      </div>

                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[10px] text-[#4C6D7C]">
                        <span>
                          Итог со скидкой:{' '}
                          <strong className="font-mono whitespace-nowrap text-[#0F2936]">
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

                      {discountRec.recommendedDiscountRub > 0 ? (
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
                      ) : (
                        <div className="mt-3 rounded-xl border border-amber-200/80 bg-white/90 px-3 py-2 text-[11px] font-medium text-[#7C5A10]">
                          Скидка сейчас не рекомендуется: бюджет находится на границе лимита ФОТ.
                        </div>
                      )}
                    </div>
                  )}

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
                              patchPricingPreservingManualEdits({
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
                          <SafeNumberInput
                            value={opt.price}
                            resetKey={`${draft.id}:opt-${opt.id}`}
                            min={0}
                            onValueChange={(v) =>
                              patchPricingPreservingManualEdits({
                                extraOptions: draft.extraOptions.map((o) =>
                                  o.id === opt.id ? { ...o, price: v } : o
                                ),
                              })
                            }
                            ariaLabel={`Стоимость опции ${opt.title}`}
                            className="h-7 w-20 rounded-lg border border-[#0EA5E9]/20 bg-white px-2 text-right font-mono text-xs font-semibold"
                          />
                          <span className="text-[11px] text-[#547585]">₽</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </section>

              {/* BLOCK C: PROJECT SCOPE, HANDOVER & CONTACTS */}
              <section className="bento-card space-y-4 p-5">
                <div className="border-b border-[#0EA5E9]/12 pb-3">
                  <div className="text-[11px] font-semibold text-[#0D9488]">Блок В</div>
                  <h2 className="text-base font-semibold text-[#0F2936]">
                    Состав проекта и выдача на руки
                  </h2>
                </div>

                {/* Main Deliverables */}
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
                          aria-label="Удалить пункт"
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

                {/* Scheme-Specific Section: 3-stage «Вне проекта» OR 2-stage «Что ещё» + «БОНУС» */}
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
                            aria-label="Удалить пункт"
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
                              aria-label="Удалить пункт"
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
                        БОНУС для клиента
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

                {/* «Состав альбома дизайн-проекта / Что вы получаете на руки» */}
                <div className="rounded-2xl border border-[#0EA5E9]/14 bg-[#F6FBFD] p-3">
                  <div className="mb-2 text-xs font-semibold text-[#0F2936]">
                    Состав альбома дизайн-проекта ({handoverItems.length})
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
                          aria-label="Удалить пункт"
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

                {/* Optional Comment with 1-click insert from Studio Notes */}
                <div>
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <label className="text-xs font-medium text-[#4C6D7C]">
                      Комментарий внизу КП (необязательно)
                    </label>
                    {studioNotes.length > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          setActiveSnippetTarget((curr) =>
                            curr?.type === 'notes' ? null : { type: 'notes' }
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-full border border-[#0EA5E9]/22 bg-[#F6FBFD] px-2 py-0.5 text-[10px] font-semibold text-[#0369A1] hover:border-[#0284C7]"
                      >
                        <StickyNote className="h-2.5 w-2.5" />
                        Вставить из записей
                      </button>
                    )}
                  </div>
                  {activeSnippetTarget?.type === 'notes' && (
                    <div className="mb-2 rounded-xl border border-[#0EA5E9]/22 bg-[#F6FBFD] p-2 space-y-1">
                      <div className="max-h-36 space-y-1 overflow-y-auto">
                        {studioNotes.map((note) => (
                          <button
                            key={note.id}
                            type="button"
                            onClick={() => {
                              const snippet = [note.content || note.title, note.url]
                                .filter(Boolean)
                                .join(' ');
                              const existing = (draft.extraNotes || '').trim();
                              patchDraft({
                                extraNotes: existing ? `${existing}\n${snippet}` : snippet,
                              });
                              setActiveSnippetTarget(null);
                              onNotify(`Вставлено: «${note.title}»`);
                            }}
                            className="flex w-full items-center justify-between gap-2 rounded-lg bg-white px-2.5 py-1.5 text-left text-[11px] hover:bg-[#F0FDFA]"
                          >
                            <span className="truncate font-medium text-[#0F2936]">{note.title}</span>
                            <span className="shrink-0 text-[10px] font-semibold text-[#0D9488]">
                              Вставить
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                  <textarea
                    rows={2}
                    value={draft.extraNotes || ''}
                    onChange={(e) => patchDraft({ extraNotes: e.target.value })}
                    placeholder="Оставьте пустым, если комментарий не нужен"
                    className="w-full rounded-xl border border-[#0EA5E9]/22 bg-white px-3 py-2 text-xs text-[#0F2936] focus:border-[#0284C7] focus:outline-none"
                  />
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
                      placeholder="email@studio.ru"
                      className="h-9 w-full rounded-xl border border-[#0EA5E9]/22 bg-white px-3 text-xs text-[#0F2936]"
                    />
                  </div>
                </div>

                {/* Optional Signature Block (OFF by default) */}
                <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-[#0EA5E9]/14 bg-[#F8FCFD] px-3 py-2 text-xs text-[#4C6D7C]">
                  <input
                    type="checkbox"
                    checked={Boolean(draft.showSignatureBlock)}
                    onChange={(e) => patchDraft({ showSignatureBlock: e.target.checked })}
                    className="h-4 w-4 accent-[#0D9488]"
                  />
                  <span>Добавить блок подписей в конец документа</span>
                </label>
              </section>
              </fieldset>
            </div>

            {/* RIGHT: LIVE A4 DOCUMENT PREVIEW */}
            <div
              className={`lg:col-span-7 ${
                mobilePane === 'preview' ? 'block' : 'hidden lg:block'
              }`}
            >
              <article
                id="proposal-print-sheet"
                className="mx-auto rounded-[24px] border border-[#0EA5E9]/18 bg-white p-5 text-[#0F2936] shadow-[0_18px_48px_-18px_rgba(15,41,54,0.16)] sm:p-9"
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

                {/* Passport Strip (empty fields & em-dashes automatically omitted) */}
                <div className="mt-5 grid grid-cols-1 gap-3 rounded-2xl border border-[#D4ECF1] bg-[#F4FAFC] p-4 sm:grid-cols-3">
                  <div className="sm:col-span-2 space-y-1">
                    <div className="text-base font-bold text-[#0F2936]">
                      {previewObjectHeading}
                    </div>
                    {previewPassportMeta && (
                      <div className="text-xs text-[#4C6D7C]">{previewPassportMeta}</div>
                    )}
                    {previewClientLine && (
                      <div className="text-xs text-[#547585]">Клиент: {previewClientLine}</div>
                    )}
                    {previewWorkStart && (
                      <div className="text-xs text-[#0F766E]">
                        <span className="font-semibold">Старт работы:</span> {previewWorkStart}
                      </div>
                    )}
                    {previewSelectionFormat && (
                      <div className="text-xs text-[#4C6D7C]">
                        <span className="font-semibold">Подбор:</span> {previewSelectionFormat}
                      </div>
                    )}
                  </div>
                  <div className="sm:text-right space-y-1">
                    {previewAverageDuration && (
                      <div>
                        <div className="text-[10px] text-[#547585]">Средний срок</div>
                        <div className="text-xs font-bold text-[#0F2936]">
                          {previewAverageDuration}
                        </div>
                      </div>
                    )}
                    <div>
                      <div className="text-[10px] text-[#547585]">Полный срок</div>
                      <div className="text-sm font-bold whitespace-nowrap text-[#0D9488]">
                        {stripServiceWordsForClientDoc(financials.effectiveDurationLabel)}
                      </div>
                    </div>
                    <div className="text-[11px] text-[#4C6D7C] whitespace-nowrap">
                      Оплата: {financials.stageShareSummary}
                    </div>
                  </div>
                </div>

                {/* Cost Table */}
                <section className="mt-6">
                  <h3 className="border-b border-[#0D9488]/40 pb-1.5 text-xs font-bold uppercase tracking-[0.08em] text-[#0F2936]">
                    Стоимость: {selectedTariff.title}
                  </h3>
                  <div className="mt-2.5 divide-y divide-[#E6F4F7] text-xs sm:text-[13px]">
                    <div className="flex items-center justify-between gap-3 py-2.5">
                      <span>
                        {selectedTariff.title} ({financials.safeAreaSqm}&nbsp;м² ×{' '}
                        <span className="whitespace-nowrap">
                          {formatCurrency(financials.ratePerSqm)}/м²
                        </span>
                        )
                      </span>
                      <span className="font-mono font-semibold tabular-nums whitespace-nowrap">
                        {formatCurrency(financials.baseDesignTotal)}
                      </span>
                    </div>

                    {enabledExtras.map((opt) => (
                      <div key={opt.id} className="flex items-center justify-between gap-3 py-2.5">
                        <span>Доп. опция: {stripServiceWordsForClientDoc(opt.title)}</span>
                        <span className="font-mono font-semibold tabular-nums whitespace-nowrap">
                          +{formatCurrency(opt.price)}
                        </span>
                      </div>
                    ))}
                  </div>

                  {/* COLORED DISCOUNT CALLOUT BLOCK: SHOWN ONLY WHEN DISCOUNT > 0 */}
                  {financials.discountAmount > 0 ? (
                    <div className="mt-3 rounded-2xl border border-[#0D9488]/40 bg-gradient-to-r from-[#ECFDF5] via-[#F0FDFA] to-[#E0F2FE]/60 p-4">
                      <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.08em] text-[#0F766E]">
                        <Tag className="h-3.5 w-3.5 text-[#0D9488]" />
                        <span>Персональное предложение со скидкой</span>
                      </div>
                      <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-3">
                        <div className="rounded-xl bg-white/80 px-3 py-2">
                          <div className="text-[11px] text-[#547585]">Сумма до скидки</div>
                          <div className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-[#64748B] line-through whitespace-nowrap">
                            {formatCurrency(financials.subtotalBeforeDiscount)}
                          </div>
                        </div>
                        <div className="rounded-xl bg-white/80 px-3 py-2">
                          <div className="text-[11px] text-[#0F766E]">
                            Скидка ({financials.discountEffectivePercent.toFixed(1)}%)
                          </div>
                          <div className="mt-0.5 font-mono text-sm font-bold tabular-nums text-[#059669] whitespace-nowrap">
                            −{formatCurrency(financials.discountAmount)}
                          </div>
                        </div>
                        <div className="rounded-xl bg-[#0D9488] px-3 py-2 text-white">
                          <div className="text-[11px] text-[#CCFBF1]">
                            {financials.safeAreaSqm > 0
                              ? `${financials.safeAreaSqm}\u00A0м² × ${formatCurrency(
                                  financials.effectiveRatePerSqm
                                )}/м²`
                              : 'Итого со скидкой'}
                          </div>
                          <div className="mt-0.5 font-mono text-base font-bold tabular-nums whitespace-nowrap">
                            {formatCurrency(financials.finalTotal)}
                          </div>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-2 flex items-center justify-between gap-3 rounded-xl bg-[#F0FDFA] px-3.5 py-3 text-sm font-bold text-[#0F2936]">
                      <span>
                        Итого по проекту (
                        <span className="whitespace-nowrap">
                          {financials.safeAreaSqm > 0
                            ? `${financials.safeAreaSqm}\u00A0м² × ${formatCurrency(
                                financials.effectiveRatePerSqm
                              )}/м²`
                            : `${formatCurrency(financials.effectiveRatePerSqm)}/м²`}
                        </span>
                        )
                      </span>
                      <span className="font-mono text-base tabular-nums whitespace-nowrap text-[#0D9488]">
                        {formatCurrency(financials.finalTotal)}
                      </span>
                    </div>
                  )}
                </section>

                {/* Payment Stages */}
                <section className="mt-6">
                  <h3 className="border-b border-[#0D9488]/40 pb-1.5 text-xs font-bold uppercase tracking-[0.08em] text-[#0F2936]">
                    Порядок оплаты: {financials.stages.length} этапа ({financials.stageShareSummary})
                  </h3>

                  {/* GREEN PAID MEASUREMENTS CALLOUT (MODE = paid_green) */}
                  {financials.measurementMode === 'paid_green' &&
                    financials.measurementPaidAmount > 0 && (
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#10B981]/40 bg-[#ECFDF5] px-3.5 py-2.5 text-xs text-[#065F46]">
                        <div className="flex items-center gap-2 font-semibold">
                          <CheckCircle2 className="h-4 w-4 shrink-0 text-[#059669]" />
                          <span>
                            Замеры оплачены · срок {financials.measurementDurationFormatted}{' '}
                            (входит в 1 этап)
                          </span>
                        </div>
                        <span className="font-mono font-bold tabular-nums whitespace-nowrap text-[#047857]">
                          {formatCurrency(financials.measurementPaidAmount)}
                        </span>
                      </div>
                    )}

                  <div className="mt-2.5 divide-y divide-[#E6F4F7] text-xs sm:text-[13px]">
                    {financials.stages.map((st) => {
                      const cleanTitle = stripServiceWordsForClientDoc(st.title);
                      const cleanDetail = stripServiceWordsForClientDoc(st.detail);
                      return (
                        <div
                          key={st.order}
                          className="flex flex-wrap items-start justify-between gap-2 py-2.5"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-start gap-2 font-semibold text-[#0F2936]">
                              <span className="mt-0.5 shrink-0 rounded-md bg-[#F0FDFA] px-1.5 py-0.5 font-mono text-[11px] font-bold text-[#0D9488]">
                                {st.sharePercent}%
                              </span>
                              <span>{cleanTitle}</span>
                            </div>
                            {cleanDetail && (
                              <div className="mt-1 pl-9 text-[11px] leading-relaxed text-[#4C6D7C]">
                                {cleanDetail}
                              </div>
                            )}
                            {st.note && (
                              <div className="mt-1 pl-9 text-[11px] font-medium text-[#0D9488]">
                                {stripServiceWordsForClientDoc(st.note)}
                              </div>
                            )}
                          </div>
                          <div className="flex shrink-0 items-baseline gap-3 font-mono tabular-nums">
                            <span className="text-[11px] text-[#547585] whitespace-nowrap">
                              {!isTwoStage ? `~${st.durationFormatted}` : st.durationFormatted}
                            </span>
                            <span className="font-bold text-[#0F2936] whitespace-nowrap">
                              {formatCurrency(st.payableAmount)}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>

                {/* Deliverables */}
                {draft.deliverables.some((s) => s.trim()) && (
                  <section className="mt-6">
                    <h3 className="border-b border-[#0D9488]/40 pb-1.5 text-xs font-bold uppercase tracking-[0.08em] text-[#0F2936]">
                      {isTwoStage ? 'В проект войдёт' : 'В проектную часть войдёт'}
                    </h3>
                    <ul className="mt-2.5 space-y-1.5 text-xs leading-relaxed text-[#1F3D4B] sm:text-[13px]">
                      {draft.deliverables
                        .map((s) => stripServiceWordsForClientDoc(s))
                        .filter(Boolean)
                        .map((item, idx) => (
                          <li key={idx} className="flex items-start gap-2">
                            <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#0D9488]" />
                            <span>{item}</span>
                          </li>
                        ))}
                    </ul>
                  </section>
                )}

                {/* Scheme Section 2: 3-stage «Вне проекта» OR 2-stage «Что ещё» + «БОНУС» */}
                {!isTwoStage ? (
                  outsideItems.some((s) => s.trim()) && (
                    <section className="mt-6">
                      <h3 className="border-b border-[#0D9488]/40 pb-1.5 text-xs font-bold uppercase tracking-[0.08em] text-[#0F2936]">
                        Вне проекта
                      </h3>
                      <ul className="mt-2.5 space-y-1.5 text-xs leading-relaxed text-[#4C6D7C] sm:text-[13px]">
                        {outsideItems
                          .map((s) => stripServiceWordsForClientDoc(s))
                          .filter(Boolean)
                          .map((item, idx) => (
                            <li key={idx} className="flex items-start gap-2">
                              <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#94B4C2]" />
                              <span>{item}</span>
                            </li>
                          ))}
                      </ul>
                    </section>
                  )
                ) : (
                  <>
                    {whatsMoreItems.some((s) => s.trim()) && (
                      <section className="mt-6">
                        <h3 className="border-b border-[#0D9488]/40 pb-1.5 text-xs font-bold uppercase tracking-[0.08em] text-[#0F2936]">
                          Что ещё
                        </h3>
                        <ul className="mt-2.5 space-y-1.5 text-xs leading-relaxed text-[#1F3D4B] sm:text-[13px]">
                          {whatsMoreItems
                            .map((s) => stripServiceWordsForClientDoc(s))
                            .filter(Boolean)
                            .map((item, idx) => (
                              <li key={idx} className="flex items-start gap-2">
                                <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#0284C7]" />
                                <span>{item}</span>
                              </li>
                            ))}
                        </ul>
                      </section>
                    )}

                    {previewBonusText && (
                      <section className="mt-5 rounded-2xl border border-[#0D9488]/35 bg-[#F0FDFA] p-4">
                        <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.08em] text-[#0D9488]">
                          <Gift className="h-4 w-4" />
                          <span>БОНУС</span>
                        </div>
                        <p className="mt-1.5 text-xs leading-relaxed text-[#0F2936] sm:text-[13px]">
                          {previewBonusText}
                        </p>
                      </section>
                    )}
                  </>
                )}

                {/* «Состав альбома дизайн-проекта / Что вы получаете на руки» */}
                {handoverItems.some((s) => s.trim()) && (
                  <section className="mt-6">
                    <h3 className="border-b border-[#0D9488]/40 pb-1.5 text-xs font-bold uppercase tracking-[0.08em] text-[#0F2936]">
                      Состав альбома дизайн-проекта (что вы получаете на руки)
                    </h3>
                    <ul className="mt-2.5 space-y-1.5 text-xs leading-relaxed text-[#1F3D4B] sm:text-[13px]">
                      {handoverItems
                        .map((s) => stripServiceWordsForClientDoc(s))
                        .filter(Boolean)
                        .map((item, idx) => (
                          <li key={idx} className="flex items-start gap-2">
                            <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#0D9488]" />
                            <span>{item}</span>
                          </li>
                        ))}
                    </ul>
                  </section>
                )}

                {/* Optional Extra Notes */}
                {previewExtraNotes && (
                  <p className="mt-5 rounded-xl bg-[#F8FCFD] px-3.5 py-2.5 text-xs leading-relaxed text-[#4C6D7C]">
                    {previewExtraNotes}
                  </p>
                )}

                {/* Optional Signature Block (hidden by default) */}
                {draft.showSignatureBlock && (
                  <div className="mt-7 grid grid-cols-2 gap-6 border-t border-[#E2EFF4] pt-5 text-xs text-[#4C6D7C]">
                    <div>
                      <div className="font-semibold text-[#0F2936]">
                        {getDisplayStudioName(brandSettings)}
                      </div>
                      <div className="mt-6 border-b border-[#94B4C2]" />
                      <div className="mt-1 text-[10px] text-[#7A9AA8]">Подпись / дата</div>
                    </div>
                    <div>
                      <div className="font-semibold text-[#0F2936]">
                        {draft.clientName.trim() || 'Клиент'}
                      </div>
                      <div className="mt-6 border-b border-[#94B4C2]" />
                      <div className="mt-1 text-[10px] text-[#7A9AA8]">Подпись / дата</div>
                    </div>
                  </div>
                )}

                {/* Document Footer */}
                <footer className="mt-7 flex flex-wrap items-center justify-between gap-2 border-t border-[#DDF0F4] pt-4 text-[11px] text-[#547585]">
                  <span>
                    {[getDisplayStudioName(brandSettings), brandSettings.studioTagline]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                  {previewContactFooter && <span>{previewContactFooter}</span>}
                </footer>
              </article>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
