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
  DEFAULT_BONUS_TEXT,
  DEFAULT_HANDOVER_ITEMS,
  DEFAULT_OUTSIDE_PROJECT_ITEMS,
  DEFAULT_WHATS_MORE_ITEMS,
  getDefaultDeliverablesForTemplate,
  getDefaultStageDays,
  getDefaultStageShares,
  getDefaultStageTitles,
  getDefaultStageUnits,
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
    stageDurations: fin.stages.map((st) => st.durationValue),
    stageDurationUnits: fin.stages.map((st) => st.durationUnit),
    measurementMode: resolveMeasurementMode(proposal),
    measurementAdvanceAmount: Math.max(0, Math.round(Number(proposal.measurementAdvanceAmount) || 0)),
    measurementDurationValue: fin.measurementDurationValue,
    measurementDurationUnit: fin.measurementDurationUnit,
    deliverables: [...(proposal.deliverables || [])],
    outsideProjectItems:
      proposal.outsideProjectItems && proposal.outsideProjectItems.length > 0
        ? [...proposal.outsideProjectItems]
        : [...DEFAULT_OUTSIDE_PROJECT_ITEMS],
    whatsMoreItems:
      proposal.whatsMoreItems && proposal.whatsMoreItems.length > 0
        ? [...proposal.whatsMoreItems]
        : [...DEFAULT_WHATS_MORE_ITEMS],
    bonusText: typeof proposal.bonusText === 'string' ? proposal.bonusText : DEFAULT_BONUS_TEXT,
    handoverItems:
      proposal.handoverItems && proposal.handoverItems.length > 0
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
    stageDurations: getDefaultStageDays(tariffKey, template),
    stageDurationUnits: getDefaultStageUnits(template),
    measurementMode: 'deduct',
    measurementAdvanceAmount: 10000,
    measurementDurationValue: 3,
    measurementDurationUnit: 'working_days',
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

/**
 * Checks whether a proposal already contains manual edits so we ask explicit
 * user confirmation before applying a template over existing values.
 */
export function hasProposalManualEdits(proposal: CommercialProposal): boolean {
  const defaultPreset = PROPOSAL_TARIFFS[proposal.tariffKey] || PROPOSAL_TARIFFS.full;
  const defaultTitles = getDefaultStageTitles(proposal.paymentTemplate);
  const defaultDeliverables = getDefaultDeliverablesForTemplate(
    proposal.tariffKey,
    proposal.paymentTemplate
  );

  if (proposal.ratePerSqm !== defaultPreset.defaultRatePerSqm) return true;
  if (proposal.discountValue > 0) return true;
  if (Array.isArray(proposal.customStageAmounts) && proposal.customStageAmounts.some((v) => v !== null)) {
    return true;
  }
  if ((proposal.extraNotes || '').trim().length > 0) return true;
  if (proposal.isDurationLabelManual) return true;
  if (
    Array.isArray(proposal.stageTitles) &&
    proposal.stageTitles.some((t, i) => t.trim() !== (defaultTitles[i] || '').trim())
  ) {
    return true;
  }
  if (
    proposal.deliverables.length !== defaultDeliverables.length ||
    proposal.deliverables.some((d, i) => d.trim() !== (defaultDeliverables[i] || '').trim())
  ) {
    return true;
  }
  return false;
}

/**
 * Applies a saved StudioProposalTemplate onto an existing CommercialProposal
 * while preserving client identity, object name, area, number, and status.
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

  const baseProposal: CommercialProposal = {
    ...current,
    tariffKey: template.tariffKey,
    ratePerSqm: Math.max(0, Math.round(template.ratePerSqm)),
    paymentTemplate: template.paymentTemplate,
    stageTitles: Array.from({ length: stageCount }).map(
      (_, i) => template.stageTitles?.[i] || getDefaultStageTitles(template.paymentTemplate)[i]
    ),
    stageWorkingDays: Array.from({ length: stageCount }).map(
      (_, i) =>
        Math.max(
          1,
          Math.round(
            template.stageDurations?.[i] ||
              getDefaultStageDays(template.tariffKey, template.paymentTemplate)[i] ||
              15
          )
        )
    ),
    stageDurationUnits: Array.from({ length: stageCount }).map(
      (_, i) =>
        (template.stageDurationUnits?.[i] as ProposalDurationUnit | undefined) || 'working_days'
    ),
    measurementMode: template.measurementMode as ProposalMeasurementMode,
    deductMeasurementAdvance: template.measurementMode === 'deduct',
    measurementAdvanceAmount: Math.max(0, Math.round(template.measurementAdvanceAmount || 0)),
    measurementDurationValue: Math.max(1, Math.round(template.measurementDurationValue || 3)),
    measurementDurationUnit: template.measurementDurationUnit || 'working_days',
    deliverables: [...(template.deliverables || [])],
    outsideProjectItems: [...(template.outsideProjectItems || [])],
    whatsMoreItems: [...(template.whatsMoreItems || [])],
    bonusText: template.bonusText || '',
    handoverItems: [...(template.handoverItems || [])],
    extraNotes: template.extraNotes || '',
    customStageAmounts: undefined,
    isDurationLabelManual: false,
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
        : [
            {
              id: createId('wst_item'),
              title: 'Обмеры и техническое задание',
              durationValue: 5,
              durationUnit: 'days',
              defaultRole: 'Дизайнер',
              paymentStageIndex: 0,
            },
          ],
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
        query.includes(m.costGroup.toLowerCase())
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
