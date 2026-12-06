import { createId } from '../data/demoData';
import {
  CommercialProposal,
  Project,
  ProposalDurationUnit,
  ProposalMeasurementMode,
  ProposalPaymentTemplate,
  ProposalTariffKey,
  StudioNoteCategory,
  StudioNoteEntry,
  StudioProposalTemplate,
  StudioWorkStageTemplate,
  StudioWorkStageTemplateItem,
  TeamMember,
  WorkStageDurationUnit,
  WorkSubStage,
} from '../types';
import { getTodayIso } from './calculations';
import {
  calculateProposalFinancials,
  computeAutoProjectDurationLabel,
  DEFAULT_AVERAGE_DURATION_LABEL,
  DEFAULT_BONUS_TEXT,
  DEFAULT_DELIVERABLES_2STAGE_NEW,
  DEFAULT_DELIVERABLES_3STAGE_MEDIUM,
  DEFAULT_FULL_DURATION_2STAGE,
  DEFAULT_FULL_DURATION_3STAGE,
  DEFAULT_HANDOVER_ITEMS,
  DEFAULT_OUTSIDE_PROJECT_ITEMS,
  DEFAULT_SELECTION_FORMAT_2STAGE,
  DEFAULT_WHATS_MORE_ITEMS,
  DEFAULT_WORK_START_2STAGE,
  DEFAULT_WORK_START_3STAGE,
  getDefaultDeliverablesForTemplate,
  getDefaultStageDays,
  getDefaultStageDetails,
  getDefaultStageShares,
  getDefaultStageTitles,
  getDefaultStageUnits,
  getDefaultWorkStartLabel,
  PROPOSAL_TARIFFS,
  recalculateStagePercentages,
  resolveMeasurementMode,
} from './proposals';

export const STUDIO_NOTE_CATEGORIES: StudioNoteCategory[] = [
  'Заметка',
  'Типовой текст КП',
  'Этап / Условие',
  'Ссылка',
  'Чек-лист',
];

export const CURRENCY_OPTIONS = ['₽', '₸', '$', '€', 'BYN'] as const;
export const AREA_UNIT_OPTIONS = ['м²', 'кв. м', 'объект'] as const;

export const STANDARD_KP_TEMPLATE_3STAGE_ID = 'kptpl_std_3stage_30_50_20';
export const STANDARD_KP_TEMPLATE_2STAGE_ID = 'kptpl_std_2stage_50_50';
export const STANDARD_WS_TEMPLATE_BASE_ID = 'wstpl_std_gantt_base';

/**
 * Strips internal service prefixes/tags (e.g. [ДЕМО], [ТЕСТ], [ШАБЛОН]) and removes em-dashes
 * from client-facing A4 previews and exported PDF documents while leaving editor inputs intact.
 */
export function stripServiceWordsForClientDoc(raw: string): string {
  return (raw || '')
    .replace(/\[(?:демо|demo|тест|test|шаблон|черновик)\]/gi, '')
    .replace(/\s*\u2014\s*/g, ': ')
    .replace(/:\s*:/g, ':')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/**
 * Enforces strict tenant isolation for studio-owned templates and notes.
 * Only records belonging to the active studioId (or legacy untagged records inside
 * this studio's already-isolated state payload) are returned.
 */
export function filterByStudioId<T extends { studioId?: string }>(
  items: T[] | undefined,
  studioId?: string | null
): T[] {
  if (!Array.isArray(items)) return [];
  const activeId = (studioId || '').trim();
  if (!activeId) return items;
  return items.filter((item) => {
    const owner = (item.studioId || '').trim();
    return owner === '' || owner === activeId;
  });
}

function addDaysIso(isoDate: string, days: number): string {
  const safeBase = /^\d{4}-\d{2}-\d{2}$/.test(isoDate) ? isoDate : getTodayIso();
  const [y, m, d] = safeBase.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  dt.setUTCDate(dt.getUTCDate() + Math.round(days));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(
    dt.getUTCDate()
  ).padStart(2, '0')}`;
}

function diffDaysIso(startIso: string, endIso: string): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startIso) || !/^\d{4}-\d{2}-\d{2}$/.test(endIso)) {
    return 7;
  }
  const [sy, sm, sd] = startIso.split('-').map(Number);
  const [ey, em, ed] = endIso.split('-').map(Number);
  const startMs = Date.UTC(sy, sm - 1, sd);
  const endMs = Date.UTC(ey, em - 1, ed);
  const diff = Math.round((endMs - startMs) / (1000 * 60 * 60 * 24));
  return Math.max(1, diff + 1);
}

/**
 * Ready-to-use Commercial Proposal templates matching the two studio PDF standards:
 * 1) «КП 3 этапа (средний метраж, до 100 м², 2 500 ₽/м²)»: 30/50/20, ~10 дн./этап, 1 месяц / от 30 до 50 дней,
 *    выезд на замеры/КП 10 000 ₽ с зачётом в аванс, «Вне проекта» и 14 пунктов проектной части + 3D.
 * 2) «КП 2 этапа (новое, 50% / 50%)»: 1 месяц (30 дней), 2 этапа по 15 дней, подбор в салонах/удалённо,
 *    «Что ещё», «В проект войдёт», «БОНУС» и состав альбома дизайн-проекта.
 */
export function createStandardProposalTemplates(studioId: string): StudioProposalTemplate[] {
  const now = new Date().toISOString();
  const safeStudioId = (studioId || '').trim();

  return [
    {
      id: STANDARD_KP_TEMPLATE_3STAGE_ID,
      studioId: safeStudioId,
      name: '3 этапа · средний метраж (до 100 м², 2 500 ₽/м²)',
      description:
        '30/50/20 (~10 дней на этап), средний срок 1 месяц (полный от 30 до 50 дней), выезд на замеры/КП 10 000 ₽ в зачёт аванса',
      tariffKey: 'full',
      ratePerSqm: 2500,
      currency: '₽',
      areaUnit: 'м²',
      paymentTemplate: '3-stage-30-50-20',
      stageShares: [30, 50, 20],
      stageTitles: getDefaultStageTitles('3-stage-30-50-20'),
      stageDetails: getDefaultStageDetails('3-stage-30-50-20'),
      stageDurations: [10, 10, 10],
      stageDurationUnits: ['days', 'days', 'days'],
      workStartLabel: DEFAULT_WORK_START_3STAGE,
      averageDurationLabel: DEFAULT_AVERAGE_DURATION_LABEL,
      fullDurationLabel: DEFAULT_FULL_DURATION_3STAGE,
      selectionFormatNote: '',
      measurementMode: 'deduct',
      measurementAdvanceAmount: 10000,
      measurementDurationValue: 3,
      measurementDurationUnit: 'days',
      deliverables: [...DEFAULT_DELIVERABLES_3STAGE_MEDIUM],
      outsideProjectItems: [...DEFAULT_OUTSIDE_PROJECT_ITEMS],
      whatsMoreItems: [...DEFAULT_WHATS_MORE_ITEMS],
      bonusText: DEFAULT_BONUS_TEXT,
      handoverItems: [...DEFAULT_HANDOVER_ITEMS],
      extraNotes:
        'Выезд на замеры и КП (10\u00A0000\u00A0₽) полностью засчитывается в аванс 1 этапа.',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: STANDARD_KP_TEMPLATE_2STAGE_ID,
      studioId: safeStudioId,
      name: '2 этапа · новое (50% / 50%, 1 месяц)',
      description:
        'Два этапа по 15 дней (30 дней / 1 месяц): планировка, коллажи, 3D санузла и кухни + чертежи, все 3D, схемы электрики, бонус и альбом (2 экз.)',
      tariffKey: 'full',
      ratePerSqm: 2500,
      currency: '₽',
      areaUnit: 'м²',
      paymentTemplate: '2-stage-50-50',
      stageShares: [50, 50],
      stageTitles: getDefaultStageTitles('2-stage-50-50'),
      stageDetails: getDefaultStageDetails('2-stage-50-50'),
      stageDurations: [15, 15],
      stageDurationUnits: ['days', 'days'],
      workStartLabel: DEFAULT_WORK_START_2STAGE,
      averageDurationLabel: DEFAULT_AVERAGE_DURATION_LABEL,
      fullDurationLabel: DEFAULT_FULL_DURATION_2STAGE,
      selectionFormatNote: DEFAULT_SELECTION_FORMAT_2STAGE,
      measurementMode: 'deduct',
      measurementAdvanceAmount: 10000,
      measurementDurationValue: 3,
      measurementDurationUnit: 'days',
      deliverables: [...DEFAULT_DELIVERABLES_2STAGE_NEW],
      outsideProjectItems: [...DEFAULT_OUTSIDE_PROJECT_ITEMS],
      whatsMoreItems: [...DEFAULT_WHATS_MORE_ITEMS],
      bonusText: DEFAULT_BONUS_TEXT,
      handoverItems: [...DEFAULT_HANDOVER_ITEMS],
      extraNotes: '',
      createdAt: now,
      updatedAt: now,
    },
  ];
}

/**
 * Industry-average Gantt work stage template for an interior design studio:
 * Measurements -> Layout -> Concept/3D -> Working Drawings & Schedules -> Handover & Stage Closeout.
 */
export function createStandardWorkStageTemplates(studioId: string): StudioWorkStageTemplate[] {
  const now = new Date().toISOString();
  const safeStudioId = (studioId || '').trim();

  return [
    {
      id: STANDARD_WS_TEMPLATE_BASE_ID,
      studioId: safeStudioId,
      name: 'Базовый график дизайн-проекта (Гант)',
      description:
        'Среднестатистическая цепочка из 5 этапов: замеры, планировка, концепция/3D, чертежи и ведомости, выдача',
      stages: [
        {
          id: 'wst_std_measurements',
          title: 'Замеры и техническое задание',
          durationValue: 4,
          durationUnit: 'days',
          defaultRole: 'Замерщик',
          paymentStageIndex: 0,
          note: 'Выезд на объект, лазерные обмеры, фотофиксация и обмерный план',
        },
        {
          id: 'wst_std_layout',
          title: 'Планировочное решение',
          durationValue: 1,
          durationUnit: 'weeks',
          defaultRole: 'Дизайнер',
          paymentStageIndex: 0,
          note: 'Разработка вариантов зонирования и утверждение расстановки мебели',
        },
        {
          id: 'wst_std_concept_3d',
          title: 'Концепция и 3D-визуализация',
          durationValue: 2,
          durationUnit: 'weeks',
          defaultRole: 'Визуализатор',
          paymentStageIndex: 1,
          note: 'Стилевая концепция, подбор отделок и фотореалистичные 3D-визуализации',
        },
        {
          id: 'wst_std_drawings',
          title: 'Чертежи и ведомости',
          durationValue: 2,
          durationUnit: 'weeks',
          defaultRole: 'Чертёжник',
          paymentStageIndex: 2,
          note: 'Полный комплект рабочих чертежей для строителей и ведомости материалов',
        },
        {
          id: 'wst_std_handover',
          title: 'Выдача и закрытие этапа',
          durationValue: 3,
          durationUnit: 'days',
          defaultRole: 'Руководитель проекта',
          paymentStageIndex: 2,
          note: 'Финальная проверка альбома, передача заказчику и подписание акта',
        },
      ],
      createdAt: now,
      updatedAt: now,
    },
  ];
}

/**
 * Adds any missing standard templates to a studio without touching or duplicating
 * user-customized or already present templates.
 */
export function mergeMissingStandardTemplates(
  existingProposalTemplates: StudioProposalTemplate[] | undefined,
  existingWorkStageTemplates: StudioWorkStageTemplate[] | undefined,
  studioId: string
): {
  proposalTemplates: StudioProposalTemplate[];
  workStageTemplates: StudioWorkStageTemplate[];
  addedProposalsCount: number;
  addedStagesCount: number;
} {
  const currentKp = Array.isArray(existingProposalTemplates) ? existingProposalTemplates : [];
  const currentWs = Array.isArray(existingWorkStageTemplates) ? existingWorkStageTemplates : [];

  const existingKpIds = new Set(currentKp.map((t) => t.id));
  const existingWsIds = new Set(currentWs.map((t) => t.id));

  const missingKp = createStandardProposalTemplates(studioId).filter(
    (tpl) => !existingKpIds.has(tpl.id)
  );
  const missingWs = createStandardWorkStageTemplates(studioId).filter(
    (tpl) => !existingWsIds.has(tpl.id)
  );

  return {
    proposalTemplates: [...currentKp, ...missingKp],
    workStageTemplates: [...currentWs, ...missingWs],
    addedProposalsCount: missingKp.length,
    addedStagesCount: missingWs.length,
  };
}

/**
 * Computes auto total duration label directly for a StudioProposalTemplate.
 */
export function computeProposalTemplateDurationLabel(template: StudioProposalTemplate): string {
  if ((template.fullDurationLabel || '').trim()) {
    return template.fullDurationLabel!.trim();
  }
  const stageCount = template.paymentTemplate === '2-stage-50-50' ? 2 : 3;
  const defaultDays = getDefaultStageDays(template.tariffKey, template.paymentTemplate);
  const defaultUnits = getDefaultStageUnits(template.paymentTemplate);

  const stages = Array.from({ length: stageCount }).map((_, idx) => ({
    durationValue: Math.max(1, Math.round(template.stageDurations?.[idx] || defaultDays[idx] || 10)),
    durationUnit:
      (template.stageDurationUnits?.[idx] as ProposalDurationUnit | undefined) ||
      defaultUnits[idx] ||
      'days',
  }));

  return computeAutoProjectDurationLabel(stages, {
    mode: template.measurementMode,
    durationValue: Math.max(1, Math.round(template.measurementDurationValue || 3)),
    durationUnit: template.measurementDurationUnit || 'days',
  });
}

/**
 * Snapshots any active CommercialProposal into a reusable studio-owned proposal template.
 */
export function createProposalTemplateFromProposal(
  proposal: CommercialProposal,
  name: string,
  studioId: string,
  description = ''
): StudioProposalTemplate {
  const fin = calculateProposalFinancials(proposal);
  const now = new Date().toISOString();
  const shares = fin.stages.map((st) => st.sharePercent);

  return {
    id: createId('kptpl'),
    studioId,
    name: name.trim(),
    description: description.trim() || undefined,
    tariffKey: proposal.tariffKey,
    ratePerSqm: fin.ratePerSqm,
    currency: '₽',
    areaUnit: 'м²',
    paymentTemplate: proposal.paymentTemplate,
    stageShares: shares.length > 0 ? shares : getDefaultStageShares(proposal.paymentTemplate),
    stageTitles: fin.stages.map((st) => st.title),
    stageDetails: fin.stages.map((st) => st.detail),
    stageDurations: fin.stages.map((st) => st.durationValue),
    stageDurationUnits: fin.stages.map((st) => st.durationUnit),
    workStartLabel: (proposal.workStartLabel || '').trim(),
    averageDurationLabel: (proposal.averageDurationLabel || '').trim(),
    fullDurationLabel: proposal.isDurationLabelManual ? (proposal.durationLabel || '').trim() : '',
    selectionFormatNote: (proposal.selectionFormatNote || '').trim(),
    measurementMode: resolveMeasurementMode(proposal),
    measurementAdvanceAmount: Math.max(0, Math.round(Number(proposal.measurementAdvanceAmount) || 0)),
    measurementDurationValue: fin.measurementDurationValue,
    measurementDurationUnit: fin.measurementDurationUnit,
    deliverables: [...(proposal.deliverables || [])],
    outsideProjectItems: Array.isArray(proposal.outsideProjectItems)
      ? [...proposal.outsideProjectItems]
      : [...DEFAULT_OUTSIDE_PROJECT_ITEMS],
    whatsMoreItems: Array.isArray(proposal.whatsMoreItems)
      ? [...proposal.whatsMoreItems]
      : [...DEFAULT_WHATS_MORE_ITEMS],
    bonusText: typeof proposal.bonusText === 'string' ? proposal.bonusText : DEFAULT_BONUS_TEXT,
    handoverItems: Array.isArray(proposal.handoverItems)
      ? [...proposal.handoverItems]
      : [...DEFAULT_HANDOVER_ITEMS],
    extraNotes: (proposal.extraNotes || '').trim(),
    createdAt: now,
    updatedAt: now,
  };
}

/**
 * Creates a clean blank proposal template ready for manual configuration.
 */
export function createBlankProposalTemplate(studioId: string): StudioProposalTemplate {
  const now = new Date().toISOString();
  const template: ProposalPaymentTemplate = '3-stage-30-50-20';
  const tariffKey: ProposalTariffKey = 'full';
  const preset = PROPOSAL_TARIFFS[tariffKey];
  return {
    id: createId('kptpl'),
    studioId,
    name: '',
    description: '',
    tariffKey,
    ratePerSqm: preset.defaultRatePerSqm,
    currency: '₽',
    areaUnit: 'м²',
    paymentTemplate: template,
    stageShares: getDefaultStageShares(template),
    stageTitles: getDefaultStageTitles(template),
    stageDetails: getDefaultStageDetails(template),
    stageDurations: getDefaultStageDays(tariffKey, template),
    stageDurationUnits: getDefaultStageUnits(template),
    workStartLabel: DEFAULT_WORK_START_3STAGE,
    averageDurationLabel: DEFAULT_AVERAGE_DURATION_LABEL,
    fullDurationLabel: DEFAULT_FULL_DURATION_3STAGE,
    selectionFormatNote: '',
    measurementMode: 'deduct',
    measurementAdvanceAmount: 10000,
    measurementDurationValue: 3,
    measurementDurationUnit: 'days',
    deliverables: getDefaultDeliverablesForTemplate(tariffKey, template),
    outsideProjectItems: [...DEFAULT_OUTSIDE_PROJECT_ITEMS],
    whatsMoreItems: [...DEFAULT_WHATS_MORE_ITEMS],
    bonusText: DEFAULT_BONUS_TEXT,
    handoverItems: [...DEFAULT_HANDOVER_ITEMS],
    extraNotes: '',
    createdAt: now,
    updatedAt: now,
  };
}

function stringListDiffers(actual: string[] | undefined, defaults: string[]): boolean {
  if (!Array.isArray(actual)) return false;
  if (actual.length !== defaults.length) return true;
  return actual.some((item, i) => item.trim() !== (defaults[i] || '').trim());
}

/**
 * Checks whether a proposal already contains manual edits so we ALWAYS ask explicit
 * user confirmation before applying a template over existing values.
 */
export function hasProposalManualEdits(proposal: CommercialProposal): boolean {
  const defaultPreset = PROPOSAL_TARIFFS[proposal.tariffKey] || PROPOSAL_TARIFFS.full;
  const defaultTitles = getDefaultStageTitles(proposal.paymentTemplate);
  const defaultDetails = getDefaultStageDetails(proposal.paymentTemplate);
  const defaultDays = getDefaultStageDays(proposal.tariffKey, proposal.paymentTemplate);
  const defaultUnits = getDefaultStageUnits(proposal.paymentTemplate);
  const defaultDeliverables = getDefaultDeliverablesForTemplate(
    proposal.tariffKey,
    proposal.paymentTemplate
  );
  const defaultWorkStart = getDefaultWorkStartLabel(proposal.paymentTemplate);

  if (proposal.ratePerSqm !== defaultPreset.defaultRatePerSqm) return true;
  if (proposal.discountValue > 0) return true;
  if (
    Array.isArray(proposal.customStageAmounts) &&
    proposal.customStageAmounts.some((v) => v !== null)
  ) {
    return true;
  }
  if ((proposal.extraNotes || '').trim().length > 0) return true;
  if (resolveMeasurementMode(proposal) !== 'deduct') return true;
  if (Math.round(Number(proposal.measurementAdvanceAmount) || 0) !== 10000) return true;
  if ((proposal.extraOptions || []).some((opt) => opt.enabled)) return true;
  if (
    typeof proposal.workStartLabel === 'string' &&
    proposal.workStartLabel.trim() !== defaultWorkStart.trim()
  ) {
    return true;
  }
  if (
    typeof proposal.averageDurationLabel === 'string' &&
    proposal.averageDurationLabel.trim() !== DEFAULT_AVERAGE_DURATION_LABEL
  ) {
    return true;
  }
  if (
    Array.isArray(proposal.stageTitles) &&
    proposal.stageTitles.some((t, i) => t.trim() !== (defaultTitles[i] || '').trim())
  ) {
    return true;
  }
  if (
    Array.isArray(proposal.stageDetails) &&
    proposal.stageDetails.some((d, i) => d.trim() !== (defaultDetails[i] || '').trim())
  ) {
    return true;
  }
  if (
    Array.isArray(proposal.stageWorkingDays) &&
    proposal.stageWorkingDays.some((d, i) => Math.round(Number(d) || 0) !== (defaultDays[i] || 10))
  ) {
    return true;
  }
  if (
    Array.isArray(proposal.stageDurationUnits) &&
    proposal.stageDurationUnits.some((u, i) => u !== (defaultUnits[i] || 'days'))
  ) {
    return true;
  }
  if (stringListDiffers(proposal.deliverables, defaultDeliverables)) return true;
  if (stringListDiffers(proposal.outsideProjectItems, DEFAULT_OUTSIDE_PROJECT_ITEMS)) return true;
  if (stringListDiffers(proposal.whatsMoreItems, DEFAULT_WHATS_MORE_ITEMS)) return true;
  if (stringListDiffers(proposal.handoverItems, DEFAULT_HANDOVER_ITEMS)) return true;
  if (
    typeof proposal.bonusText === 'string' &&
    proposal.bonusText.trim() !== DEFAULT_BONUS_TEXT.trim()
  ) {
    return true;
  }
  return false;
}

/**
 * Applies a saved StudioProposalTemplate onto an existing CommercialProposal
 * while preserving client identity, object name, area, number, and status.
 * Automatically normalizes percentages to 100% and recalculates total duration.
 */
export function applyProposalTemplateToProposal(
  current: CommercialProposal,
  template: StudioProposalTemplate
): CommercialProposal {
  const stageCount = template.paymentTemplate === '2-stage-50-50' ? 2 : 3;
  const defaultShares = getDefaultStageShares(template.paymentTemplate);
  const normalizedShares = recalculateStagePercentages(
    Array.from({ length: stageCount }).map((_, i) => template.stageShares?.[i] ?? defaultShares[i]),
    defaultShares
  );

  const isCustomShareSplit = normalizedShares.some((s, i) => s !== defaultShares[i]);

  const stageWorkingDays = Array.from({ length: stageCount }).map((_, i) =>
    Math.max(
      1,
      Math.round(
        template.stageDurations?.[i] ||
          getDefaultStageDays(template.tariffKey, template.paymentTemplate)[i] ||
          10
      )
    )
  );
  const stageDurationUnits: ProposalDurationUnit[] = Array.from({ length: stageCount }).map(
    (_, i) => (template.stageDurationUnits?.[i] as ProposalDurationUnit | undefined) || 'days'
  );
  const measurementMode = template.measurementMode as ProposalMeasurementMode;
  const measurementDurationValue = Math.max(1, Math.round(template.measurementDurationValue || 3));
  const measurementDurationUnit: ProposalDurationUnit =
    template.measurementDurationUnit || 'days';

  const autoDurationLabel = computeAutoProjectDurationLabel(
    stageWorkingDays.map((durationValue, idx) => ({
      durationValue,
      durationUnit: stageDurationUnits[idx] || 'days',
    })),
    {
      mode: measurementMode,
      durationValue: measurementDurationValue,
      durationUnit: measurementDurationUnit,
    }
  );

  const explicitFullDuration = (template.fullDurationLabel || '').trim();
  const hasExplicitFullDuration =
    explicitFullDuration.length > 0 && explicitFullDuration !== autoDurationLabel;

  const defaultDetails = getDefaultStageDetails(template.paymentTemplate);
  const resolvedStageDetails = Array.isArray(template.stageDetails)
    ? Array.from({ length: stageCount }).map((_, i) => template.stageDetails?.[i] ?? '')
    : defaultDetails;

  const baseProposal: CommercialProposal = {
    ...current,
    tariffKey: template.tariffKey,
    ratePerSqm: Math.max(0, Math.round(template.ratePerSqm)),
    discountValue: Math.max(0, Number(current.discountValue) || 0),
    paymentTemplate: template.paymentTemplate,
    stageTitles: Array.from({ length: stageCount }).map(
      (_, i) => template.stageTitles?.[i] || getDefaultStageTitles(template.paymentTemplate)[i]
    ),
    stageDetails: resolvedStageDetails,
    stageWorkingDays,
    stageDurationUnits,
    workStartLabel:
      typeof template.workStartLabel === 'string'
        ? template.workStartLabel
        : getDefaultWorkStartLabel(template.paymentTemplate),
    averageDurationLabel:
      typeof template.averageDurationLabel === 'string'
        ? template.averageDurationLabel
        : DEFAULT_AVERAGE_DURATION_LABEL,
    durationLabel: explicitFullDuration || autoDurationLabel,
    isDurationLabelManual: hasExplicitFullDuration,
    selectionFormatNote:
      typeof template.selectionFormatNote === 'string'
        ? template.selectionFormatNote
        : template.paymentTemplate === '2-stage-50-50'
        ? DEFAULT_SELECTION_FORMAT_2STAGE
        : '',
    measurementMode,
    deductMeasurementAdvance: measurementMode === 'deduct',
    measurementAdvanceAmount: Math.max(0, Math.round(template.measurementAdvanceAmount || 0)),
    measurementDurationValue,
    measurementDurationUnit,
    deliverables: [...(template.deliverables || [])],
    outsideProjectItems: [...(template.outsideProjectItems || [])],
    whatsMoreItems: [...(template.whatsMoreItems || [])],
    bonusText: typeof template.bonusText === 'string' ? template.bonusText : '',
    handoverItems: [...(template.handoverItems || [])],
    extraNotes: template.extraNotes || '',
    customStageAmounts: undefined,
    updatedAt: new Date().toISOString(),
  };

  if (isCustomShareSplit) {
    const previewFin = calculateProposalFinancials(baseProposal);
    const total = previewFin.finalTotal;
    if (total > 0) {
      let running = 0;
      const customAmounts = normalizedShares.map((share, idx) => {
        if (idx < normalizedShares.length - 1) {
          const amt = Math.round((total * share) / 100);
          running += amt;
          return amt;
        }
        return Math.max(0, total - running);
      });
      baseProposal.customStageAmounts = customAmounts;
    }
  }

  return baseProposal;
}

/**
 * Snapshots a project's current Gantt work stages into a reusable StudioWorkStageTemplate.
 */
export function createWorkStageTemplateFromProject(
  project: Project,
  team: TeamMember[],
  name: string,
  studioId: string,
  description = ''
): StudioWorkStageTemplate {
  const now = new Date().toISOString();
  const memberById = new Map(team.map((m) => [m.id, m]));
  const payIndexById = new Map((project.paymentStages || []).map((ps, idx) => [ps.id, idx]));

  const stages: StudioWorkStageTemplateItem[] = (project.workStages || []).map((ws, idx) => {
    const totalDays = diffDaysIso(ws.planStart, ws.planEnd);
    const isExactWeeks = totalDays >= 7 && totalDays % 7 === 0;
    const durationUnit: WorkStageDurationUnit = isExactWeeks ? 'weeks' : 'days';
    const durationValue = isExactWeeks ? Math.round(totalDays / 7) : totalDays;
    const member = memberById.get(ws.assigneeId);

    return {
      id: createId('wst_item'),
      title: ws.title.trim() || `Этап ${idx + 1}`,
      durationValue: Math.max(1, durationValue),
      durationUnit,
      defaultRole: member?.roleTitle || member?.costGroup || 'Дизайнер',
      paymentStageIndex: payIndexById.has(ws.paymentStageId)
        ? payIndexById.get(ws.paymentStageId)
        : 0,
      note: ws.internalNote.trim() || undefined,
    };
  });

  return {
    id: createId('wstpl'),
    studioId,
    name: name.trim(),
    description: description.trim() || undefined,
    stages:
      stages.length > 0
        ? stages
        : createStandardWorkStageTemplates(studioId)[0].stages.map((s) => ({
            ...s,
            id: createId('wst_item'),
          })),
    createdAt: now,
    updatedAt: now,
  };
}

/**
 * Converts a StudioWorkStageTemplate into concrete scheduled WorkSubStage[] for a Project,
 * sequentially laying out planStart / planEnd dates from project.startDate and matching default roles to team members.
 */
export function buildWorkStagesFromTemplate(
  template: StudioWorkStageTemplate,
  project: Project,
  team: TeamMember[]
): WorkSubStage[] {
  const paymentStages = project.paymentStages || [];
  let cursorDate = project.startDate || getTodayIso();

  const findAssigneeId = (defaultRole: string): string => {
    const query = defaultRole.trim().toLowerCase();
    if (!query) return team[0]?.id || '';
    const exact = team.find(
      (m) =>
        m.roleTitle.toLowerCase() === query ||
        m.costGroup.toLowerCase() === query
    );
    if (exact) return exact.id;
    const partial = team.find(
      (m) =>
        m.roleTitle.toLowerCase().includes(query) ||
        query.includes(m.costGroup.toLowerCase()) ||
        (query.includes('замер') && m.costGroup.toLowerCase().includes('замер'))
    );
    return partial?.id || team[0]?.id || '';
  };

  return (template.stages || []).map((item, idx) => {
    const durationDays =
      item.durationUnit === 'weeks'
        ? Math.max(1, Math.round(item.durationValue) * 7)
        : Math.max(1, Math.round(item.durationValue));

    const planStart = cursorDate;
    const planEnd = addDaysIso(planStart, Math.max(0, durationDays - 1));
    cursorDate = addDaysIso(planEnd, 1);

    const payIdx =
      typeof item.paymentStageIndex === 'number' &&
      item.paymentStageIndex >= 0 &&
      item.paymentStageIndex < paymentStages.length
        ? item.paymentStageIndex
        : Math.min(
            paymentStages.length - 1,
            Math.floor((idx * Math.max(1, paymentStages.length)) / Math.max(1, template.stages.length))
          );

    return {
      id: createId('ws'),
      paymentStageId: paymentStages[payIdx]?.id || '',
      title: item.title.trim() || `Этап ${idx + 1}`,
      assigneeId: findAssigneeId(item.defaultRole),
      planStart,
      planEnd,
      actualStart: '',
      actualEnd: '',
      progress: 0,
      delayReason: 'none',
      internalNote: (item.note || '').trim(),
    };
  });
}

export function createBlankNoteEntry(
  studioId: string,
  projectId?: string
): StudioNoteEntry {
  const now = new Date().toISOString();
  return {
    id: createId('note'),
    studioId,
    projectId: projectId || undefined,
    title: '',
    content: '',
    category: projectId ? 'Заметка' : 'Типовой текст КП',
    tag: '',
    url: '',
    date: getTodayIso(),
    createdAt: now,
    updatedAt: now,
  };
}
