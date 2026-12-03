export type BuiltinRoleId = 'director' | 'assistant' | 'client';
export type UserRole = BuiltinRoleId | (string & {});

export interface RolePermissions {
  canViewProjects: boolean;
  canEditProjects: boolean;
  canViewProjectFinances: boolean;
  canViewStudioCashAndAnalytics: boolean;
  canManagePayroll: boolean;
  canUseProposalBuilder: boolean;
  canManageSettingsAndRoles: boolean;
}

export interface StudioRole {
  id: string;
  name: string;
  description?: string;
  isSystem?: boolean;
  isProtectedOwner?: boolean;
  isClientView?: boolean;
  permissions: RolePermissions;
}

export interface StaffMember {
  id: string;
  name: string;
  roleId: string;
  positionTitle: string;
  contact?: string;
  active: boolean;
}

export interface StudioBrandSettings {
  studioName: string;
  studioTagline: string;
  studioContacts: string;
  studioWebsiteOrContacts: string;
  customLogoDataUrl?: string;
  isConfigured: boolean;
}

export type StudioSubscriptionStatus =
  | 'active'
  | 'trial'
  | 'past_due'
  | 'canceled'
  | 'free'
  | (string & {});

export type StudioMemberRole = 'owner' | 'director' | 'admin' | 'member' | (string & {});

export interface StudioTenantContext {
  userId: string;
  userEmail: string;
  studioId: string;
  studioName: string;
  memberRole: StudioMemberRole;
  isOwner: boolean;
  isMasterAdmin?: boolean;
  subscriptionStatus: StudioSubscriptionStatus;
  subscriptionPlan?: string;
  paidUntil?: string | null;
  subscriptionEndsAt?: string | null;
}

export interface StudioDirectoryItem {
  id: string;
  name: string;
  ownerId?: string | null;
  subscriptionStatus: StudioSubscriptionStatus;
  subscriptionPlan?: string;
  paidUntil?: string | null;
  createdAt?: string | null;
}

export type ProjectStatus = 'В работе' | 'На паузе' | 'Заморожен' | 'Сдан';

export type PaymentType = 'salary' | 'piecework';

export type AllocationBasis = 'area' | 'hours';

export type DelayReason = 'none' | 'client' | 'studio';

export type PaymentSchemeTemplate = '3-stage-30-50-20' | '2-stage-50-50' | 'custom';

export type ExpenseCategory =
  | 'Печать и альбомы'
  | 'Выкрасы и образцы'
  | 'Бензин и логистика'
  | 'Прочие расходы';

export type StudioExpenseCategory =
  | 'Зарплаты и оклады'
  | 'Налоги и пороги'
  | 'Аренда и офис'
  | 'Сервисы и ПО'
  | 'Маркетинг'
  | 'Прочие расходы студии';

export interface StudioExpense {
  id: string;
  date: string; // YYYY-MM-DD (дата списания или плановая дата)
  category: StudioExpenseCategory;
  title: string;
  amount: number;
  isPaid: boolean; // true = фактически оплачено из кассы, false = план на дату
  comment?: string;
}

export type CostRoleGroup =
  | 'Дизайнер'
  | 'Визуализатор'
  | 'Чертёжник'
  | 'Замеры'
  | 'Комплектатор'
  | 'Руководитель проекта'
  | 'Печать и логистика'
  | 'Прочие роли';

export type ProjectCostRole =
  | 'Дизайнер'
  | 'Визуализатор'
  | 'Чертёжник'
  | 'Замерщик'
  | 'Комплектатор'
  | 'Бензин и печать альбомов';

export type CostLinePayMode = 'piecework' | 'salary' | 'overhead';
export type SalaryAllocationUnit = 'sqm' | 'days';

export interface ProjectCostLine {
  id: string;
  role: ProjectCostRole;
  assigneeName: string; // Supports совмещение ролей: same person can appear on multiple lines/projects
  memberId?: string; // Optional link to studio team directory
  payMode: CostLinePayMode; // 'piecework' | 'salary' | 'overhead'
  budgetAmount: number; // Полный план затрат на весь срок проекта (напр. 1,5 мес для визуализатора)
  payableNowAmount?: number; // Сумма к оплате сейчас (undefined = пропорциональный авторасчёт для старых проектов)
  paidAmount: number; // Фактически выплачено ₽
  paidDate?: string; // YYYY-MM-DD — дата последней фактической выплаты
  plannedPayDate?: string; // YYYY-MM-DD — плановая дата закрытия/выплаты остатка
  // Salaried staff allocation fields (when payMode === 'salary')
  monthlySalary?: number;
  salaryUnit?: SalaryAllocationUnit; // 'sqm' (м²) or 'days' (дни)
  workedUnits?: number; // Worked м² or days on this project
  monthlyCapacityUnits?: number; // Total monthly norm (e.g. 22 days or 150 м²)
  note?: string;
}

export interface TeamMember {
  id: string;
  roleTitle: string;
  code: string;
  costGroup: Exclude<CostRoleGroup, 'Печать и логистика'>;
  paymentType: PaymentType;
  monthlySalary: number;
  allocationBasis: AllocationBasis;
  pieceworkRate: number;
  pieceworkUnit: 'м²' | 'этап' | 'выезд';
}

export interface PaymentStage {
  id: string;
  order: number;
  title: string;
  amount: number;
  dueDate: string; // YYYY-MM-DD
  isPaid: boolean;
  paidDate: string; // YYYY-MM-DD or ''
}

export interface WorkSubStage {
  id: string;
  paymentStageId: string;
  title: string;
  assigneeId: string; // TeamMember.id or ''
  planStart: string; // YYYY-MM-DD
  planEnd: string; // YYYY-MM-DD
  actualStart: string; // YYYY-MM-DD or ''
  actualEnd: string; // YYYY-MM-DD or ''
  progress: number; // 0..100
  delayReason: DelayReason;
  internalNote: string; // Never shown in Client View
}

export interface ProjectLinks {
  proposalUrl: string; // Коммерческое предложение
  measurementUrl: string; // Обмерный план
  folderUrl: string; // Папка с материалами и рендерами
}

export interface Project {
  id: string;
  isDemo?: boolean;
  name: string;
  address: string;
  areaSqm: number;
  ratePerSqm?: number; // Тариф, ₽/м²
  contractAmount?: number; // Итоговая сумма по договору (с учётом округления/скидки)
  paymentScheme?: PaymentSchemeTemplate;
  separateMeasurementFee?: boolean;
  measurementFeeAmount?: number;
  status: ProjectStatus;
  clientContact: string;
  startDate: string; // YYYY-MM-DD
  fotLimitPercent: number; // Default 45
  plannedCategoryBudgets?: Partial<Record<CostRoleGroup, number>>;
  links: ProjectLinks;
  teamIds: string[];
  costLines?: ProjectCostLine[]; // Детальные строки команды, совмещения ролей и накладных расходов
  paymentStages: PaymentStage[];
  workStages: WorkSubStage[];
}

export interface WorklogEntry {
  id: string;
  projectId: string;
  memberId: string;
  month: string; // YYYY-MM
  date: string; // YYYY-MM-DD
  areaSqm: number;
  hours: number;
  pieceworkAmount: number;
  comment: string;
}

export interface DirectExpense {
  id: string;
  projectId: string;
  date: string; // YYYY-MM-DD
  category: ExpenseCategory;
  amount: number;
  comment: string;
}

export type ProposalStatus = 'Черновик' | 'Отправлено клиенту' | 'Согласовано';

export type ProposalObjectType = 'Жилой интерьер' | 'Коммерческое помещение / Офис';

export type ProposalTariffKey = 'planning' | 'working' | 'full';

export type ProposalDiscountType = 'percent' | 'fixed';

export type ProposalPaymentTemplate = '3-stage-30-50-20' | '2-stage-50-50';

export interface ProposalExtraOption {
  id: string;
  title: string;
  description: string;
  price: number;
  enabled: boolean;
}

export interface CommercialProposal {
  id: string;
  number: string;
  createdAt: string; // YYYY-MM-DD
  updatedAt: string; // ISO timestamp
  status: ProposalStatus;
  clientName: string;
  clientContact: string;
  city: string;
  objectName: string;
  objectType: ProposalObjectType;
  areaSqm: number;
  measurementLink: string;
  tariffKey: ProposalTariffKey;
  ratePerSqm: number;
  deliverables: string[];
  discountType: ProposalDiscountType;
  discountValue: number;
  estimatedFotCost?: number; // Прогноз ФОТ (₽) для расчёта рекомендуемой скидки при лимите 45%
  extraOptions: ProposalExtraOption[];
  deductMeasurementAdvance: boolean;
  measurementAdvanceAmount: number;
  paymentTemplate: ProposalPaymentTemplate;
  stageWorkingDays: number[];
  durationLabel?: string; // Например: «30–50 рабочих дней» или «30 рабочих дней»
  outsideProjectItems?: string[]; // Шаблон 3 этапа: раздел «Вне проекта»
  whatsMoreItems?: string[]; // Шаблон 2 этапа: раздел «Что ещё»
  bonusText?: string; // Шаблон 2 этапа: раздел «БОНУС»
  handoverItems?: string[]; // Блок «Что вы получаете на руки» (альбом в 2 экз., ведомости, 3D)
  albumFormat: string;
  revisionRounds?: number;
  validityDays?: number;
  studioPhone: string;
  studioEmail: string;
  directorName: string;
  extraNotes: string;
  convertedProjectId?: string;
}

export interface StudioSettings {
  defaultFotLimitPercent: number;
  studioName: string;
  initialCashBalance?: number; // Редактируемый начальный остаток в кассе, ₽
  initialCashDate?: string; // Опциональная дата фиксации начального остатка
}

export interface AppData {
  version: number;
  settings: StudioSettings;
  brandSettings?: StudioBrandSettings;
  customRoles?: StudioRole[];
  staffMembers?: StaffMember[];
  team: TeamMember[];
  projects: Project[];
  worklogs: WorklogEntry[];
  expenses: DirectExpense[];
  studioExpenses?: StudioExpense[];
  proposals?: CommercialProposal[];
}

export interface SalaryAllocationDetail {
  month: string;
  memberId: string;
  memberRole: string;
  memberCode: string;
  costGroup: CostRoleGroup;
  monthlySalary: number;
  basis: AllocationBasis;
  projectVolume: number;
  totalMonthVolume: number;
  sharePercent: number;
  allocatedAmount: number;
}

export interface CostBreakdownItem {
  group: CostRoleGroup;
  amount: number;
  percent: number;
}

export interface ProjectFinanceSummary {
  contractTotal: number;
  paidTotal: number;
  remainingTotal: number;
  paidPercent: number;
  allocatedSalaryTotal: number;
  pieceworkTotal: number;
  fotTotal: number; // allocatedSalaryTotal + pieceworkTotal (полный план ФОТ на проект)
  directExpensesTotal: number;
  totalCosts: number; // Полный план затрат на весь срок проекта
  payableNowCosts: number; // Сумма затрат к оплате сейчас (с учётом пропорц. авторасчёта для старых проектов)
  futurePlannedCosts: number; // Затраты на будущие этапы (totalCosts - payableNowCosts)
  totalCostsPaid: number; // Фактически выплачено команде + прямые чеки
  totalCostsRemaining: number; // Остаток по полному плану (totalCosts - totalCostsPaid)
  remainingPayableNow: number; // Остаток к оплате СЕЙЧАС (max(0, payableNowCosts - totalCostsPaid))
  actualCashBalance: number; // Фактическая касса объекта (paidTotal - totalCostsPaid)
  netBalanceFromPaid: number; // Оперативное сальдо на сегодня (paidTotal - payableNowCosts)
  projectedMarginAmount: number; // Прогноз чистой прибыли по полному плану (contractTotal - totalCosts)
  projectedMarginPercent: number; // (contractTotal - totalCosts) / contractTotal * 100
  fotPercentOfContract: number; // fotTotal / contractTotal * 100
  fotLimitPercent: number;
  maxFotBudgetAllowed: number; // contractTotal * (fotLimitPercent / 100)
  fotHeadroomAmount: number; // maxFotBudgetAllowed - fotTotal (запас до лимита 45%)
  isOverFotLimit: boolean;
  isNegativeMargin: boolean;
  isCashNegative: boolean; // true ТОЛЬКО когда paidTotal < payableNowCosts (без ложных разрывов от будущих работ)
  salaryAllocations: SalaryAllocationDetail[];
  costBreakdown: CostBreakdownItem[];
}

export interface SpecialistProjectShare {
  projectId: string;
  projectName: string;
  projectStatus: ProjectStatus;
  roles: ProjectCostRole[];
  budgetAmount: number;
  payableNowAmount: number;
  paidAmount: number;
  remainingAmount: number;
  shareOfSpecialistPercent: number;
}

export interface SpecialistStudioWorkload {
  key: string;
  displayName: string;
  projectsCount: number;
  totalBudget: number;
  totalPayableNow: number;
  totalPaid: number;
  totalRemaining: number;
  projects: SpecialistProjectShare[];
}

export interface MonthlyCashflowOperation {
  id: string;
  date: string;
  type: 'debit' | 'credit';
  source: string;
  title: string;
  amount: number;
}

export interface ClosingProjectForecastItem {
  projectId: string;
  projectName: string;
  expectedClientInflow: number;
  remainingSalariesToPay: number;
  plannedCloseMonth: string;
}

export interface StudioCashflowSummary {
  initialCashBalance: number;
  totalClientInflowPaid: number;
  totalProjectPayoutsPaid: number;
  totalStudioExpensesPaid: number;
  cashOnHandToday: number; // Начальный остаток + оплаты клиентов − выплаты по проектам − прочие расходы студии
  totalPayableNowUnpaid: number; // Обязательства команде к оплате сейчас
  freeCashAfterPayableNow: number; // cashOnHandToday − totalPayableNowUnpaid
  selectedMonth: string;
  monthlyDebitPaid: number; // Фактический приход за выбранный месяц
  monthlyDebitPlanned: number; // Ожидаемый приход (неоплаченные этапы) за выбранный месяц
  monthlyCreditPaid: number; // Фактический расход за выбранный месяц (выплаты + чеки + прочие расходы)
  monthlyCreditPlannedStudio: number; // Запланированные (неоплаченные) прочие расходы студии за выбранный месяц
  monthlyNetPaid: number; // monthlyDebitPaid − monthlyCreditPaid
  monthlyOperations: MonthlyCashflowOperation[];
  forecastExpectedInflows: number; // Неоплаченные этапы клиентов с планом в выбранном месяце
  forecastClosingSalaries: number; // Все оставшиеся зарплаты по объектам, планируемым к закрытию в выбранном месяце
  forecastPlannedStudioExpenses: number; // Неоплаченные прочие расходы студии за выбранный месяц
  forecastBareBalance: number; // Прогноз чистого («голого») остатка после закрытия месяца и всех зарплат
  closingProjects: ClosingProjectForecastItem[];
}

export interface RiskItem {
  id: string;
  severity: 'critical' | 'warning';
  category: 'salary' | 'fot' | 'deadline' | 'payment' | 'margin';
  projectId?: string;
  title: string;
  detail: string;
}
