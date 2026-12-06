import {
  AppData,
  CommercialProposal,
  CostLinePayMode,
  DirectExpense,
  ExpenseCategory,
  PaymentSchemeTemplate,
  PaymentStage,
  Project,
  ProjectCostLine,
  ProjectCostRole,
  ProjectStatus,
  StudioExpense,
  StudioExpenseCategory,
  StudioNoteCategory,
  StudioNoteEntry,
  StudioProposalTemplate,
  StudioWorkStageTemplate,
  StudioWorkStageTemplateItem,
  TeamMember,
  WorkSubStage,
  WorklogEntry,
} from '../types';
import {
  normalizeStaffMembers,
  PLATFORM_BRAND_NAME,
  resolveBrandSettings,
  resolveStudioRoles,
} from './rolesAndBrand';

const VALID_PROJECT_STATUSES: ProjectStatus[] = ['В работе', 'На паузе', 'Заморожен', 'Сдан'];
const VALID_COST_ROLES: ProjectCostRole[] = [
  'Дизайнер',
  'Визуализатор',
  'Чертёжник',
  'Замерщик',
  'Комплектатор',
  'Бензин и печать альбомов',
];
const VALID_PAY_MODES: CostLinePayMode[] = ['piecework', 'salary', 'overhead'];
const VALID_EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'Печать и альбомы',
  'Выкрасы и образцы',
  'Бензин и логистика',
  'Прочие расходы',
];
const VALID_STUDIO_EXPENSE_CATEGORIES: StudioExpenseCategory[] = [
  'Зарплаты и оклады',
  'Налоги и пороги',
  'Аренда и офис',
  'Сервисы и ПО',
  'Маркетинг',
  'Прочие расходы студии',
];

function safeNumber(value: unknown, fallback = 0): number {
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
}

function safeNonNegativeNumber(value: unknown, fallback = 0): number {
  const num = safeNumber(value, fallback);
  return num >= 0 ? num : fallback;
}

function safeString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function normalizePaymentStage(raw: unknown, idx: number): PaymentStage {
  const item = (raw && typeof raw === 'object' ? raw : {}) as Partial<PaymentStage>;
  return {
    id: safeString(item.id, `ps_norm_${idx}`),
    order: Math.max(1, Math.round(safeNumber(item.order, idx + 1))),
    title: safeString(item.title, `Этап ${idx + 1}`),
    amount: Math.round(safeNonNegativeNumber(item.amount, 0)),
    dueDate: safeString(item.dueDate, ''),
    isPaid: Boolean(item.isPaid),
    paidDate: safeString(item.paidDate, ''),
  };
}

function normalizeWorkStage(raw: unknown, idx: number): WorkSubStage {
  const item = (raw && typeof raw === 'object' ? raw : {}) as Partial<WorkSubStage>;
  const delayReason =
    item.delayReason === 'client' || item.delayReason === 'studio' ? item.delayReason : 'none';
  return {
    id: safeString(item.id, `ws_norm_${idx}`),
    paymentStageId: safeString(item.paymentStageId, ''),
    title: safeString(item.title, `Подэтап ${idx + 1}`),
    assigneeId: safeString(item.assigneeId, ''),
    planStart: safeString(item.planStart, ''),
    planEnd: safeString(item.planEnd, ''),
    actualStart: safeString(item.actualStart, ''),
    actualEnd: safeString(item.actualEnd, ''),
    progress: Math.min(100, Math.max(0, Math.round(safeNumber(item.progress, 0)))),
    delayReason,
    internalNote: safeString(item.internalNote, ''),
  };
}

function normalizeCostLine(raw: unknown, idx: number): ProjectCostLine {
  const item = (raw && typeof raw === 'object' ? raw : {}) as Partial<ProjectCostLine>;
  const role: ProjectCostRole = VALID_COST_ROLES.includes(item.role as ProjectCostRole)
    ? (item.role as ProjectCostRole)
    : 'Дизайнер';
  const payMode: CostLinePayMode = VALID_PAY_MODES.includes(item.payMode as CostLinePayMode)
    ? (item.payMode as CostLinePayMode)
    : role === 'Бензин и печать альбомов'
    ? 'overhead'
    : 'piecework';

  const hasExplicitPayableNow =
    typeof item.payableNowAmount === 'number' && Number.isFinite(item.payableNowAmount);

  return {
    id: safeString(item.id, `cl_norm_${idx}`),
    role,
    assigneeName: safeString(item.assigneeName, role),
    memberId: safeString(item.memberId) || undefined,
    payMode,
    budgetAmount: Math.round(safeNonNegativeNumber(item.budgetAmount, 0)),
    ...(hasExplicitPayableNow
      ? { payableNowAmount: Math.round(safeNonNegativeNumber(item.payableNowAmount, 0)) }
      : {}),
    paidAmount: Math.round(safeNonNegativeNumber(item.paidAmount, 0)),
    paidDate: safeString(item.paidDate) || undefined,
    plannedPayDate: safeString(item.plannedPayDate) || undefined,
    ...(payMode === 'salary'
      ? {
          monthlySalary: Math.round(safeNonNegativeNumber(item.monthlySalary, 0)),
          salaryUnit: item.salaryUnit === 'sqm' ? 'sqm' : 'days',
          workedUnits: safeNonNegativeNumber(item.workedUnits, 0),
          monthlyCapacityUnits: Math.max(1, safeNonNegativeNumber(item.monthlyCapacityUnits, 22)),
        }
      : {}),
    note: safeString(item.note) || undefined,
  };
}

function normalizeProject(raw: unknown, idx: number): Project {
  const item = (raw && typeof raw === 'object' ? raw : {}) as Partial<Project>;
  const status: ProjectStatus = VALID_PROJECT_STATUSES.includes(item.status as ProjectStatus)
    ? (item.status as ProjectStatus)
    : 'В работе';
  const paymentScheme: PaymentSchemeTemplate | undefined =
    item.paymentScheme === '3-stage-30-50-20' ||
    item.paymentScheme === '2-stage-50-50' ||
    item.paymentScheme === 'custom'
      ? item.paymentScheme
      : undefined;

  const linksRaw = (item.links && typeof item.links === 'object' ? item.links : {}) as Partial<
    Project['links']
  >;

  return {
    id: safeString(item.id, `proj_norm_${idx}`),
    isDemo: Boolean(item.isDemo),
    name: safeString(item.name, 'Без названия'),
    address: safeString(item.address, ''),
    areaSqm: safeNonNegativeNumber(item.areaSqm, 0),
    ratePerSqm:
      typeof item.ratePerSqm === 'number' && Number.isFinite(item.ratePerSqm)
        ? Math.max(0, item.ratePerSqm)
        : undefined,
    contractAmount:
      typeof item.contractAmount === 'number' && Number.isFinite(item.contractAmount)
        ? Math.max(0, Math.round(item.contractAmount))
        : undefined,
    paymentScheme,
    separateMeasurementFee:
      typeof item.separateMeasurementFee === 'boolean' ? item.separateMeasurementFee : undefined,
    measurementFeeAmount:
      typeof item.measurementFeeAmount === 'number' && Number.isFinite(item.measurementFeeAmount)
        ? Math.max(0, Math.round(item.measurementFeeAmount))
        : undefined,
    status,
    clientContact: safeString(item.clientContact, ''),
    startDate: safeString(item.startDate, ''),
    fotLimitPercent: Math.min(100, Math.max(5, safeNumber(item.fotLimitPercent, 45))),
    plannedCategoryBudgets:
      item.plannedCategoryBudgets && typeof item.plannedCategoryBudgets === 'object'
        ? { ...item.plannedCategoryBudgets }
        : undefined,
    links: {
      proposalUrl: safeString(linksRaw.proposalUrl, ''),
      measurementUrl: safeString(linksRaw.measurementUrl, ''),
      folderUrl: safeString(linksRaw.folderUrl, ''),
    },
    teamIds: Array.isArray(item.teamIds)
      ? item.teamIds.filter((id): id is string => typeof id === 'string')
      : [],
    costLines: Array.isArray(item.costLines)
      ? item.costLines.map((cl, cIdx) => normalizeCostLine(cl, cIdx))
      : [],
    paymentStages: Array.isArray(item.paymentStages)
      ? item.paymentStages.map((ps, pIdx) => normalizePaymentStage(ps, pIdx))
      : [],
    workStages: Array.isArray(item.workStages)
      ? item.workStages.map((ws, wIdx) => normalizeWorkStage(ws, wIdx))
      : [],
  };
}

function normalizeTeamMember(raw: unknown, idx: number): TeamMember {
  const item = (raw && typeof raw === 'object' ? raw : {}) as Partial<TeamMember>;
  return {
    id: safeString(item.id, `tm_norm_${idx}`),
    roleTitle: safeString(item.roleTitle, 'Специалист'),
    code: safeString(item.code, 'СПЦ'),
    costGroup: item.costGroup || 'Прочие роли',
    paymentType: item.paymentType === 'salary' ? 'salary' : 'piecework',
    monthlySalary: Math.round(safeNonNegativeNumber(item.monthlySalary, 0)),
    allocationBasis: item.allocationBasis === 'hours' ? 'hours' : 'area',
    pieceworkRate: Math.round(safeNonNegativeNumber(item.pieceworkRate, 0)),
    pieceworkUnit:
      item.pieceworkUnit === 'этап' || item.pieceworkUnit === 'выезд' ? item.pieceworkUnit : 'м²',
  };
}

function normalizeWorklog(raw: unknown, idx: number): WorklogEntry {
  const item = (raw && typeof raw === 'object' ? raw : {}) as Partial<WorklogEntry>;
  const date = safeString(item.date, '');
  const month = safeString(item.month, date.slice(0, 7));
  return {
    id: safeString(item.id, `wl_norm_${idx}`),
    projectId: safeString(item.projectId, ''),
    memberId: safeString(item.memberId, ''),
    month,
    date,
    areaSqm: safeNonNegativeNumber(item.areaSqm, 0),
    hours: safeNonNegativeNumber(item.hours, 0),
    pieceworkAmount: Math.round(safeNonNegativeNumber(item.pieceworkAmount, 0)),
    comment: safeString(item.comment, ''),
  };
}

function normalizeDirectExpense(raw: unknown, idx: number): DirectExpense {
  const item = (raw && typeof raw === 'object' ? raw : {}) as Partial<DirectExpense>;
  const category: ExpenseCategory = VALID_EXPENSE_CATEGORIES.includes(
    item.category as ExpenseCategory
  )
    ? (item.category as ExpenseCategory)
    : 'Прочие расходы';
  return {
    id: safeString(item.id, `exp_norm_${idx}`),
    projectId: safeString(item.projectId, ''),
    date: safeString(item.date, ''),
    category,
    amount: Math.round(safeNonNegativeNumber(item.amount, 0)),
    comment: safeString(item.comment, ''),
  };
}

function normalizeStudioExpense(raw: unknown, idx: number): StudioExpense {
  const item = (raw && typeof raw === 'object' ? raw : {}) as Partial<StudioExpense>;
  const category: StudioExpenseCategory = VALID_STUDIO_EXPENSE_CATEGORIES.includes(
    item.category as StudioExpenseCategory
  )
    ? (item.category as StudioExpenseCategory)
    : 'Прочие расходы студии';
  return {
    id: safeString(item.id, `sexp_norm_${idx}`),
    date: safeString(item.date, ''),
    category,
    title: safeString(item.title, category),
    amount: Math.round(safeNonNegativeNumber(item.amount, 0)),
    isPaid: item.isPaid !== false,
    comment: safeString(item.comment) || undefined,
  };
}

const VALID_NOTE_CATEGORIES: StudioNoteCategory[] = [
  'Заметка',
  'Типовой текст КП',
  'Этап / Условие',
  'Ссылка',
  'Чек-лист',
];

function normalizeStringArray(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((s): s is string => typeof s === 'string');
}

function normalizeProposalTemplate(raw: unknown, idx: number): StudioProposalTemplate {
  const item = (raw && typeof raw === 'object' ? raw : {}) as Partial<StudioProposalTemplate>;
  const paymentTemplate =
    item.paymentTemplate === '2-stage-50-50' ? '2-stage-50-50' : '3-stage-30-50-20';
  const tariffKey =
    item.tariffKey === 'planning' || item.tariffKey === 'working' || item.tariffKey === 'full'
      ? item.tariffKey
      : 'full';
  const measurementMode =
    item.measurementMode === 'deduct' ||
    item.measurementMode === 'paid_green' ||
    item.measurementMode === 'exclude'
      ? item.measurementMode
      : 'deduct';
  const nowIso = new Date().toISOString();

  return {
    id: safeString(item.id, `kptpl_norm_${idx}`),
    studioId: safeString(item.studioId, ''),
    name: safeString(item.name, `Шаблон КП ${idx + 1}`),
    description: safeString(item.description) || undefined,
    tariffKey,
    ratePerSqm: Math.round(safeNonNegativeNumber(item.ratePerSqm, 3500)),
    currency: safeString(item.currency, '₽') || '₽',
    areaUnit: safeString(item.areaUnit, 'м²') || 'м²',
    paymentTemplate,
    stageShares: Array.isArray(item.stageShares)
      ? item.stageShares.map((n) => Math.max(0, Math.round(safeNumber(n, 0))))
      : paymentTemplate === '2-stage-50-50'
      ? [50, 50]
      : [30, 50, 20],
    stageTitles: normalizeStringArray(item.stageTitles),
    stageDurations: Array.isArray(item.stageDurations)
      ? item.stageDurations.map((n) => Math.max(1, Math.round(safeNumber(n, 10))))
      : paymentTemplate === '2-stage-50-50'
      ? [15, 15]
      : [10, 20, 10],
    stageDurationUnits: Array.isArray(item.stageDurationUnits)
      ? item.stageDurationUnits.map((u) =>
          u === 'days' || u === 'weeks' || u === 'working_days' ? u : 'working_days'
        )
      : [],
    measurementMode,
    measurementAdvanceAmount: Math.round(safeNonNegativeNumber(item.measurementAdvanceAmount, 10000)),
    measurementDurationValue: Math.max(1, Math.round(safeNumber(item.measurementDurationValue, 3))),
    measurementDurationUnit:
      item.measurementDurationUnit === 'days' ||
      item.measurementDurationUnit === 'weeks' ||
      item.measurementDurationUnit === 'working_days'
        ? item.measurementDurationUnit
        : 'working_days',
    deliverables: normalizeStringArray(item.deliverables),
    outsideProjectItems: normalizeStringArray(item.outsideProjectItems),
    whatsMoreItems: normalizeStringArray(item.whatsMoreItems),
    bonusText: safeString(item.bonusText, ''),
    handoverItems: normalizeStringArray(item.handoverItems),
    extraNotes: safeString(item.extraNotes, ''),
    createdAt: safeString(item.createdAt, nowIso),
    updatedAt: safeString(item.updatedAt, nowIso),
  };
}

function normalizeWorkStageTemplateItem(
  raw: unknown,
  idx: number
): StudioWorkStageTemplateItem {
  const item = (raw && typeof raw === 'object' ? raw : {}) as Partial<StudioWorkStageTemplateItem>;
  return {
    id: safeString(item.id, `wst_item_norm_${idx}`),
    title: safeString(item.title, `Этап ${idx + 1}`),
    durationValue: Math.max(1, Math.round(safeNumber(item.durationValue, 5))),
    durationUnit: item.durationUnit === 'weeks' ? 'weeks' : 'days',
    defaultRole: safeString(item.defaultRole, 'Дизайнер'),
    paymentStageIndex:
      typeof item.paymentStageIndex === 'number' && Number.isFinite(item.paymentStageIndex)
        ? Math.max(0, Math.round(item.paymentStageIndex))
        : 0,
    note: safeString(item.note) || undefined,
  };
}

function normalizeWorkStageTemplate(raw: unknown, idx: number): StudioWorkStageTemplate {
  const item = (raw && typeof raw === 'object' ? raw : {}) as Partial<StudioWorkStageTemplate>;
  const nowIso = new Date().toISOString();
  return {
    id: safeString(item.id, `wstpl_norm_${idx}`),
    studioId: safeString(item.studioId, ''),
    name: safeString(item.name, `Шаблон этапов ${idx + 1}`),
    description: safeString(item.description) || undefined,
    stages: Array.isArray(item.stages)
      ? item.stages.map((st, sIdx) => normalizeWorkStageTemplateItem(st, sIdx))
      : [],
    createdAt: safeString(item.createdAt, nowIso),
    updatedAt: safeString(item.updatedAt, nowIso),
  };
}

function normalizeStudioNote(raw: unknown, idx: number): StudioNoteEntry {
  const item = (raw && typeof raw === 'object' ? raw : {}) as Partial<StudioNoteEntry>;
  const nowIso = new Date().toISOString();
  const category: StudioNoteCategory = VALID_NOTE_CATEGORIES.includes(
    item.category as StudioNoteCategory
  )
    ? (item.category as StudioNoteCategory)
    : 'Заметка';
  return {
    id: safeString(item.id, `note_norm_${idx}`),
    studioId: safeString(item.studioId, ''),
    projectId: safeString(item.projectId) || undefined,
    title: safeString(item.title, 'Запись'),
    content: safeString(item.content, ''),
    category,
    tag: safeString(item.tag, ''),
    url: safeString(item.url) || undefined,
    date: safeString(item.date, nowIso.slice(0, 10)),
    createdAt: safeString(item.createdAt, nowIso),
    updatedAt: safeString(item.updatedAt, nowIso),
  };
}

/**
 * Pure, zero-circular-import snapshot normalizer for localStorage and Supabase payloads.
 * Guarantees every array, number, and nested object has a safe fallback (`?? []`, `?? 0`, `?? {}`)
 * so malformed or legacy snapshots can never trigger a white screen.
 */
export function normalizeAppData(raw: unknown): AppData | null {
  let parsed: unknown = raw;
  if (typeof raw === 'string') {
    try {
      parsed = JSON.parse(raw);
    } catch {
      return null;
    }
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return null;
  }

  const candidate = parsed as Partial<AppData>;

  // Treat empty object {} or missing core arrays as uninitialized payload
  if (!Array.isArray(candidate.projects) || !Array.isArray(candidate.team)) {
    return null;
  }

  const rawSettings = (
    candidate.settings && typeof candidate.settings === 'object' ? candidate.settings : {}
  ) as Partial<AppData['settings']>;

  const brandSettings = resolveBrandSettings(candidate.brandSettings);
  const customRoles = resolveStudioRoles(candidate.customRoles);
  const staffMembers = normalizeStaffMembers(candidate.staffMembers);

  return {
    version: Math.max(1, Math.round(safeNumber(candidate.version, 2))),
    settings: {
      defaultFotLimitPercent: Math.min(
        100,
        Math.max(5, safeNumber(rawSettings.defaultFotLimitPercent, 45))
      ),
      studioName: safeString(rawSettings.studioName).trim() || brandSettings.studioName || PLATFORM_BRAND_NAME,
      initialCashBalance: Math.round(safeNumber(rawSettings.initialCashBalance, 0)),
      initialCashDate: safeString(rawSettings.initialCashDate) || undefined,
    },
    brandSettings,
    customRoles,
    staffMembers,
    team: (candidate.team ?? []).map((m, idx) => normalizeTeamMember(m, idx)),
    projects: (candidate.projects ?? []).map((p, idx) => normalizeProject(p, idx)),
    worklogs: Array.isArray(candidate.worklogs)
      ? candidate.worklogs.map((w, idx) => normalizeWorklog(w, idx))
      : [],
    expenses: Array.isArray(candidate.expenses)
      ? candidate.expenses.map((e, idx) => normalizeDirectExpense(e, idx))
      : [],
    studioExpenses: Array.isArray(candidate.studioExpenses)
      ? candidate.studioExpenses.map((se, idx) => normalizeStudioExpense(se, idx))
      : [],
    proposals: Array.isArray(candidate.proposals)
      ? (candidate.proposals as CommercialProposal[])
      : [],
    proposalTemplates: Array.isArray(candidate.proposalTemplates)
      ? candidate.proposalTemplates.map((t, idx) => normalizeProposalTemplate(t, idx))
      : [],
    workStageTemplates: Array.isArray(candidate.workStageTemplates)
      ? candidate.workStageTemplates.map((t, idx) => normalizeWorkStageTemplate(t, idx))
      : [],
    studioNotes: Array.isArray(candidate.studioNotes)
      ? candidate.studioNotes.map((n, idx) => normalizeStudioNote(n, idx))
      : [],
  };
}
