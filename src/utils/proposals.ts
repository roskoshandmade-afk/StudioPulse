import {
  buildPaymentStagesForScheme,
  createId,
  createWorkStagesForScheme,
} from '../data/demoData';
import {
  CommercialProposal,
  Project,
  ProposalDurationUnit,
  ProposalExtraOption,
  ProposalMeasurementMode,
  ProposalPaymentTemplate,
  ProposalTariffKey,
  TeamMember,
} from '../types';
import { formatCurrency, getTodayIso } from './calculations';

export interface ProposalTariffPreset {
  key: ProposalTariffKey;
  title: string;
  shortTitle: string;
  defaultRatePerSqm: number;
  subtitle: string;
  defaultWorkingDays3: [number, number, number];
  defaultWorkingDays2: [number, number];
  deliverables3Stage: string[];
  deliverables2Stage: string[];
}

export const PROPOSAL_DURATION_UNIT_OPTIONS: Array<{
  value: ProposalDurationUnit;
  shortLabel: string;
  label: string;
}> = [
  { value: 'days', shortLabel: 'дн.', label: 'дней' },
  { value: 'working_days', shortLabel: 'раб.\u00A0дн.', label: 'раб. дн.' },
  { value: 'weeks', shortLabel: 'нед.', label: 'недель' },
];

export const DEFAULT_WORK_START_3STAGE =
  'В течение 3 дней после согласования КП и внесения предоплаты 1 этапа';
export const DEFAULT_WORK_START_2STAGE =
  'Сразу после согласования КП и внесения предоплаты 1 этапа';
export const DEFAULT_AVERAGE_DURATION_LABEL = '1 месяц';
export const DEFAULT_FULL_DURATION_3STAGE = 'от 30 до 50 дней';
export const DEFAULT_FULL_DURATION_2STAGE = '30 дней';
export const DEFAULT_SELECTION_FORMAT_2STAGE =
  'Подбор материалов в салонах с дизайнером (возможен удалённый формат)';

/**
 * 3-stage template («средний метраж, до 100 м²»): «Вне проекта»
 */
export const DEFAULT_OUTSIDE_PROJECT_ITEMS: string[] = [
  'Выезд на замеры и первичная консультация на объекте (10\u00A0000\u00A0₽, сумма засчитывается в аванс 1 этапа)',
  'Выезды по салонам отделочных материалов, освещения, сантехники и мебели',
  'Выезд на объект после утверждения проекта к строительной бригаде для передачи и разбора чертежей',
];

/**
 * 3-stage template («средний метраж, до 100 м²»): «В проектную часть войдёт»
 * Концепция по аналогам + 14 пунктов чертежей/развёрток/ведомостей + 3D-визуализации с правками в рамках концепции.
 */
export const DEFAULT_DELIVERABLES_3STAGE_MEDIUM: string[] = [
  'Стилевая и цветовая концепция интерьера по аналогам и референсам',
  '1. Обмерный план помещений с привязкой инженерных коммуникаций',
  '2. План демонтажа перегородок и существующих конструкций',
  '3. План монтажа новых перегородок и конструктивных элементов',
  '4. Планировочное решение с расстановкой мебели и оборудования',
  '5. План помещений после перепланировки с точными размерами и экспликацией',
  '6. План напольных покрытий с направлением укладки, стыками и площадями',
  '7. План тёплых полов с привязкой зон и терморегуляторов',
  '8. План потолков с уровнями, нишами, карнизами и узлами примыканий',
  '9. План размещения осветительных приборов с точными привязками',
  '10. План выключателей и сценариев управления освещением',
  '11. План размещения розеток, силовых и слаботочных электровыводов',
  '12. План привязки сантехнического оборудования и выводов воды',
  '13. Развёртки стен всех помещений с раскладкой плитки, отделки и декора',
  '14. Ведомости отделочных материалов, дверей, освещения, сантехники и мебели',
  'Фотореалистичные 3D-визуализации всех помещений с правками в рамках утверждённой концепции',
];

/**
 * 2-stage template («новое, 50% / 50%»): «В проект войдёт»
 */
export const DEFAULT_DELIVERABLES_2STAGE_NEW: string[] = [
  'Обмерный план помещений и фотофиксация объекта',
  'Планировочные рекомендации, зонирование и финальная расстановка мебели',
  'Подбор материалов в салонах с дизайнером (или в удалённом формате)',
  'Коллажи / mood board и утверждение стилевого направления',
  'Печать черновой части проекта и 3D-визуализация санузла и кухни на 1 этапе',
  'Полная рабочая документация и все 3D-визуализации помещений на 2 этапе',
  'Схемы электрики, освещения, выключателей и размещения кондиционеров',
  'Правки в рамках утверждённой концепции и обсуждение проекта с подрядчиком',
  'Печать готового проектного альбома формата А3 в 2 экземплярах',
];

/**
 * 2-stage template («новое, 50% / 50%»): «Что ещё»
 */
export const DEFAULT_WHATS_MORE_ITEMS: string[] = [
  'Правки в рамках утверждённой концепции на каждом этапе проектирования',
  'Обсуждение проектных решений, узлов и чертежей со строительным подрядчиком',
  'Подбор отделочных материалов и оборудования в салонах или в удалённом формате',
  'Печать черновой части после 1 этапа и готового альбома в 2 экземплярах на финале',
];

/**
 * 2-stage template («новое, 50% / 50%»): «БОНУС»
 */
export const DEFAULT_BONUS_TEXT =
  'Бесплатная консультация и выезд на объект проверенных специалистов: двери, освещение и потолки, декоративщики, корпусная мебель и смежные подрядчики.';

/**
 * Описание состава альбома дизайн-проекта («Что вы получаете на руки»)
 */
export const DEFAULT_HANDOVER_ITEMS: string[] = [
  'Печатный альбом дизайн-проекта формата А3 в 2 экземплярах (для вас и строительной бригады)',
  'Обмерный план, планировочные решения, планы демонтажа и монтажа перегородок',
  'Схемы электрики, розеток, освещения, выключателей и размещения кондиционеров',
  'Планы полов, тёплых полов, потолков, сантехнических привязок и развёртки стен',
  'Фотореалистичные 3D-визуализации, коллажи / mood board, ведомости отделки и электронный PDF',
];

export const PROPOSAL_TARIFFS: Record<ProposalTariffKey, ProposalTariffPreset> = {
  planning: {
    key: 'planning',
    title: 'Планировочное решение',
    shortTitle: 'Планировка',
    defaultRatePerSqm: 1200,
    subtitle: 'Обмеры, планировочные рекомендации, зонирование, демонтаж/монтаж и расстановка мебели',
    defaultWorkingDays3: [5, 7, 5],
    defaultWorkingDays2: [10, 10],
    deliverables3Stage: [
      'Выезд на объект, лазерные обмеры помещений и фотофиксация',
      'Обмерный план с привязкой инженерных коммуникаций',
      'Планировочные рекомендации, зонирование и варианты расстановки мебели',
      'Итоговый утверждённый план расстановки мебели и оборудования',
      'План демонтажа и монтажа перегородок с точными размерами',
    ],
    deliverables2Stage: [
      'Выезд, лазерные обмеры и составление обмерного плана',
      'Планировочные рекомендации, зонирование и утверждение расстановки мебели',
      'План демонтажа и монтажа перегородок с привязкой инженерных узлов',
    ],
  },
  working: {
    key: 'working',
    title: 'Рабочий проект (Чертежи)',
    shortTitle: 'Чертежи',
    defaultRatePerSqm: 2000,
    subtitle: 'Планировка + полный альбом рабочих чертежей и ведомостей для строителей',
    defaultWorkingDays3: [8, 12, 10],
    defaultWorkingDays2: [15, 15],
    deliverables3Stage: [
      'Обмерный план, ТЗ и утверждённое планировочное решение (демонтаж, монтаж, мебель)',
      'Планы полов, тёплых полов, потолков, разрезы и узлы примыканий',
      'Схемы электрики: розетки, электровыводы, освещение, выключатели и кондиционеры',
      'План сантехнических привязок и развёртки стен всех помещений',
      'Ведомость отделочных площадей и полный альбом рабочих чертежей для стройки',
    ],
    deliverables2Stage: [
      'Обмерный план, планировочные рекомендации и расстановка мебели',
      'Планы демонтажа, монтажа, полов, потолков, электрики, освещения и кондиционеров',
      'Развёртки стен, ведомости отделки и печать альбома для строительной бригады',
    ],
  },
  full: {
    key: 'full',
    title: 'Полный дизайн-проект',
    shortTitle: 'Полный проект',
    defaultRatePerSqm: 2500,
    subtitle: 'Средний метраж до 100 м²: концепция, 14 разделов чертежей, 3D-визуализации и альбом',
    defaultWorkingDays3: [10, 10, 10],
    defaultWorkingDays2: [15, 15],
    deliverables3Stage: [...DEFAULT_DELIVERABLES_3STAGE_MEDIUM],
    deliverables2Stage: [...DEFAULT_DELIVERABLES_2STAGE_NEW],
  },
};

export const PROPOSAL_TARIFF_LIST: ProposalTariffPreset[] = [
  PROPOSAL_TARIFFS.planning,
  PROPOSAL_TARIFFS.working,
  PROPOSAL_TARIFFS.full,
];

export function createDefaultExtraOptions(): ProposalExtraOption[] {
  return [
    {
      id: 'opt_supervision',
      title: 'Авторский надзор',
      description: 'Плановые выезды на объект, контроль соответствия стройки проекту и консультации прораба',
      price: 35000,
      enabled: false,
    },
    {
      id: 'opt_procurement',
      title: 'Комплектация объекта',
      description: 'Подбор поставщиков, запрос счетов, проверка образцов и контроль графика поставок',
      price: 45000,
      enabled: false,
    },
    {
      id: 'opt_lighting',
      title: 'Светотехнический расчёт',
      description: 'Расчёт освещённости (люкс) и подбор светового оборудования под сценарии',
      price: 18000,
      enabled: false,
    },
    {
      id: 'opt_engineering',
      title: 'Координация инженерных разделов',
      description: 'Увязка чертежей с проектами вентиляции, кондиционирования и «умного дома»',
      price: 25000,
      enabled: false,
    },
  ];
}

export function getDefaultDeliverablesForTemplate(
  tariffKey: ProposalTariffKey,
  template: ProposalPaymentTemplate
): string[] {
  const preset = PROPOSAL_TARIFFS[tariffKey] || PROPOSAL_TARIFFS.full;
  return template === '2-stage-50-50'
    ? [...preset.deliverables2Stage]
    : [...preset.deliverables3Stage];
}

export function getDefaultStageTitles(template: ProposalPaymentTemplate): string[] {
  if (template === '2-stage-50-50') {
    return [
      '1 этап (50%): обмерный план, планировка, коллажи и 3D санузла и кухни',
      '2 этап (50%): рабочая документация, все 3D и печать альбома (2 экз.)',
    ];
  }
  return [
    '1 этап (30%): обмеры, планировочное решение и концепция по аналогам',
    '2 этап (50%): подбор материалов и 3D-визуализация помещений',
    '3 этап (20%, остаток): рабочие чертежи, развёртки, ведомости и выдача',
  ];
}

export function getDefaultStageDetails(template: ProposalPaymentTemplate): string[] {
  if (template === '2-stage-50-50') {
    return [
      'Обмерный план, планировочные рекомендации и зонирование, подбор в салонах (возможен удалённый формат), коллажи / mood board, печать черновой части, 3D-визуализация санузла и кухни.',
      'Рабочая документация, все 3D-визуализации, схемы электрики, освещения и кондиционеров, правки в рамках концепции, обсуждение с подрядчиком, печать проектного альбома в 2 экземплярах.',
    ];
  }
  return [
    'Выезд на замеры, обмерный план, планировочное решение и стилевая концепция по аналогам (выезд на замеры 10\u00A0000\u00A0₽ засчитывается в аванс).',
    'Подбор базовых отделок и фотореалистичные 3D-визуализации помещений с правками в рамках концепции.',
    'Полный комплект из 14 пунктов рабочих чертежей, развёрток стен и ведомостей материалов, выдача альбома и передача строительной бригаде.',
  ];
}

export function getDefaultStageUnits(template: ProposalPaymentTemplate): ProposalDurationUnit[] {
  return template === '2-stage-50-50' ? ['days', 'days'] : ['days', 'days', 'days'];
}

export function getDefaultStageShares(template: ProposalPaymentTemplate): number[] {
  return template === '2-stage-50-50' ? [50, 50] : [30, 50, 20];
}

export function getDefaultStageDays(
  tariffKey: ProposalTariffKey,
  template: ProposalPaymentTemplate
): number[] {
  const preset = PROPOSAL_TARIFFS[tariffKey] || PROPOSAL_TARIFFS.full;
  return template === '2-stage-50-50'
    ? [...preset.defaultWorkingDays2]
    : [...preset.defaultWorkingDays3];
}

export function getDefaultWorkStartLabel(template: ProposalPaymentTemplate): string {
  return template === '2-stage-50-50' ? DEFAULT_WORK_START_2STAGE : DEFAULT_WORK_START_3STAGE;
}

export function resolveMeasurementMode(proposal: CommercialProposal): ProposalMeasurementMode {
  if (
    proposal.measurementMode === 'deduct' ||
    proposal.measurementMode === 'paid_green' ||
    proposal.measurementMode === 'exclude'
  ) {
    return proposal.measurementMode;
  }
  return proposal.deductMeasurementAdvance ? 'deduct' : 'exclude';
}

function pluralRu(n: number, one: string, few: string, many: string): string {
  const abs = Math.abs(Math.round(n));
  const mod100 = abs % 100;
  const mod10 = abs % 10;
  if (mod100 >= 11 && mod100 <= 19) return many;
  if (mod10 === 1) return one;
  if (mod10 >= 2 && mod10 <= 4) return few;
  return many;
}

/**
 * Formats a duration value with its unit using non-breaking spaces (\u00A0)
 * so numbers never split from units across lines in preview or PDF.
 */
export function formatDurationWithUnit(
  value: number,
  unit: ProposalDurationUnit,
  style: 'short' | 'full' = 'short'
): string {
  const safeVal = Math.max(0, Math.round(Number(value) || 0));
  if (unit === 'weeks') {
    if (style === 'full') {
      return `${safeVal}\u00A0${pluralRu(safeVal, 'неделя', 'недели', 'недель')}`;
    }
    return `${safeVal}\u00A0нед.`;
  }
  if (unit === 'days') {
    if (style === 'full') {
      return `${safeVal}\u00A0${pluralRu(safeVal, 'день', 'дня', 'дней')}`;
    }
    return `${safeVal}\u00A0дн.`;
  }
  if (style === 'full') {
    return `${safeVal}\u00A0${pluralRu(safeVal, 'рабочий день', 'рабочих дня', 'рабочих дней')}`;
  }
  return `${safeVal}\u00A0раб.\u00A0дн.`;
}

export function toWorkingDaysEquivalent(value: number, unit: ProposalDurationUnit): number {
  const v = Math.max(0, Number(value) || 0);
  if (v === 0) return 0;
  if (unit === 'weeks') return Math.round(v * 5);
  if (unit === 'days') return Math.max(1, Math.round((v * 5) / 7));
  return Math.round(v);
}

/**
 * Automatically computes overall project duration from payment stages.
 * Measurements are ALWAYS included inside Stage 1 (never added on top of Stage 1),
 * so if Stage 1 is shorter than the measurement duration, Stage 1 uses Math.max(stage1, measurement).
 */
export function computeAutoProjectDurationLabel(
  stages: Array<{ durationValue: number; durationUnit: ProposalDurationUnit }>,
  measurement?: {
    mode: ProposalMeasurementMode;
    durationValue: number;
    durationUnit: ProposalDurationUnit;
  }
): string {
  if (!stages.length) return '0\u00A0дней';

  const units = stages.map((s) => s.durationUnit);
  const allSameUnit = units.every((u) => u === units[0]);
  const hasMeasurement = Boolean(
    measurement && measurement.mode !== 'exclude' && measurement.durationValue > 0
  );

  if (allSameUnit) {
    const commonUnit = units[0];
    let stage1Val = Math.max(0, Math.round(stages[0].durationValue));
    if (hasMeasurement && measurement) {
      if (measurement.durationUnit === commonUnit) {
        stage1Val = Math.max(stage1Val, Math.round(measurement.durationValue));
      } else {
        const measWd = toWorkingDaysEquivalent(
          measurement.durationValue,
          measurement.durationUnit
        );
        const st1Wd = toWorkingDaysEquivalent(stage1Val, commonUnit);
        if (measWd > st1Wd) {
          if (commonUnit === 'weeks') stage1Val = Math.ceil(measWd / 5);
          else if (commonUnit === 'days') stage1Val = Math.ceil((measWd * 7) / 5);
          else stage1Val = measWd;
        }
      }
    }
    const restSum = stages
      .slice(1)
      .reduce((acc, s) => acc + Math.max(0, Math.round(s.durationValue)), 0);
    return formatDurationWithUnit(stage1Val + restSum, commonUnit, 'full');
  }

  // Calendar-only mix (days + weeks) -> aggregate in calendar days (or weeks if exact multiple of 7)
  const isCalendarOnly = units.every((u) => u === 'days' || u === 'weeks');
  if (isCalendarOnly) {
    const toCalDays = (val: number, u: ProposalDurationUnit) =>
      u === 'weeks' ? Math.round(val * 7) : Math.round(val);
    let stage1Cal = toCalDays(stages[0].durationValue, stages[0].durationUnit);
    if (hasMeasurement && measurement) {
      const measCal =
        measurement.durationUnit === 'working_days'
          ? Math.ceil((measurement.durationValue * 7) / 5)
          : toCalDays(measurement.durationValue, measurement.durationUnit);
      stage1Cal = Math.max(stage1Cal, measCal);
    }
    const restCal = stages
      .slice(1)
      .reduce((acc, s) => acc + toCalDays(s.durationValue, s.durationUnit), 0);
    const totalCal = stage1Cal + restCal;
    if (totalCal > 0 && totalCal % 7 === 0) {
      return formatDurationWithUnit(totalCal / 7, 'weeks', 'full');
    }
    return formatDurationWithUnit(totalCal, 'days', 'full');
  }

  // Mixed with working_days -> aggregate in working days
  let stage1Wd = toWorkingDaysEquivalent(stages[0].durationValue, stages[0].durationUnit);
  if (hasMeasurement && measurement) {
    const measWd = toWorkingDaysEquivalent(measurement.durationValue, measurement.durationUnit);
    stage1Wd = Math.max(stage1Wd, measWd);
  }
  const restWd = stages
    .slice(1)
    .reduce((acc, s) => acc + toWorkingDaysEquivalent(s.durationValue, s.durationUnit), 0);
  return formatDurationWithUnit(stage1Wd + restWd, 'working_days', 'full');
}

export function getDefaultDurationLabel(
  template: ProposalPaymentTemplate,
  tariffKey: ProposalTariffKey = 'full'
): string {
  if (template === '3-stage-30-50-20' && tariffKey === 'full') {
    return DEFAULT_FULL_DURATION_3STAGE;
  }
  if (template === '2-stage-50-50' && tariffKey === 'full') {
    return DEFAULT_FULL_DURATION_2STAGE;
  }
  const days = getDefaultStageDays(tariffKey, template);
  const units = getDefaultStageUnits(template);
  return computeAutoProjectDurationLabel(
    days.map((d, idx) => ({ durationValue: d, durationUnit: units[idx] || 'days' }))
  );
}

/**
 * Recalculates exact integer stage percentages from stage amounts using the Largest Remainder Method.
 * Protected against division by zero: if total <= 0, returns safe default shares summing to 100%.
 * Guarantees sum(percentages) === 100 whenever total > 0.
 */
export function recalculateStagePercentages(
  amounts: number[],
  fallbackShares?: number[]
): number[] {
  const count = amounts.length;
  if (count === 0) return [];

  const safeAmounts = amounts.map((a) => (Number.isFinite(a) && a > 0 ? a : 0));
  const total = safeAmounts.reduce((acc, v) => acc + v, 0);

  if (total <= 0) {
    if (fallbackShares && fallbackShares.length === count) {
      return [...fallbackShares];
    }
    const base = Math.floor(100 / count);
    const rem = 100 - base * count;
    return safeAmounts.map((_, idx) => base + (idx < rem ? 1 : 0));
  }

  const exact = safeAmounts.map((a) => (a / total) * 100);
  const floored = exact.map((e) => Math.floor(e));
  let remainder = 100 - floored.reduce((acc, v) => acc + v, 0);

  const ranked = exact
    .map((e, idx) => ({ idx, frac: e - floored[idx], amt: safeAmounts[idx] }))
    .sort((a, b) => b.frac - a.frac || b.amt - a.amt || a.idx - b.idx);

  const result = [...floored];
  for (let i = 0; i < remainder; i++) {
    const target = ranked[i % ranked.length];
    if (target) {
      result[target.idx] += 1;
    }
  }

  return result;
}

export interface CalculatedPaymentStage {
  order: number;
  title: string;
  detail: string;
  sharePercent: number;
  workingDays: number;
  durationValue: number;
  durationUnit: ProposalDurationUnit;
  durationFormatted: string;
  rawAmount: number;
  deductedAdvance: number;
  payableAmount: number;
  note?: string;
}

export interface ProposalFinancialBreakdown {
  safeAreaSqm: number;
  isAreaValid: boolean;
  ratePerSqm: number;
  discountedRatePerSqm: number;
  baseDesignTotal: number;
  extrasTotal: number;
  subtotalBeforeDiscount: number;
  discountAmount: number;
  discountEffectivePercent: number;
  calculatedTotalBeforeCustomStages: number;
  finalTotal: number;
  hasCustomStageAmounts: boolean;
  effectiveRatePerSqm: number;
  measurementMode: ProposalMeasurementMode;
  measurementAmount: number;
  measurementAdvance: number;
  measurementPaidAmount: number;
  measurementDurationValue: number;
  measurementDurationUnit: ProposalDurationUnit;
  measurementDurationFormatted: string;
  advanceOverflowApplied: boolean;
  stages: CalculatedPaymentStage[];
  stageShareSummary: string;
  totalPayableStages: number;
  totalWorkingDays: number;
  autoDurationLabel: string;
  effectiveDurationLabel: string;
}

export interface RecommendedDiscountAnalysis {
  fotLimitPercent: number;
  estimatedFotCost: number;
  estimatedOverheadCost: number;
  isFotAutoEstimated: boolean;
  currentFotPercent: number;
  currentMarginAmount: number;
  currentMarginPercent: number;
  isCurrentOverFotLimit: boolean;
  maxSafeDiscountRub: number;
  maxSafeDiscountPercent: number;
  recommendedDiscountRub: number;
  recommendedDiscountPercent: number;
  resultingContractAtRecommended: number;
  resultingFotPercentAtRecommended: number;
  resultingMarginAmountAtRecommended: number;
  resultingMarginPercentAtRecommended: number;
}

export function calculateProposalFinancials(
  proposal: CommercialProposal
): ProposalFinancialBreakdown {
  const rawArea = Number(proposal.areaSqm);
  const isAreaValid = Number.isFinite(rawArea) && rawArea > 0;
  const safeAreaSqm = isAreaValid ? rawArea : 0;
  const ratePerSqm = Math.max(0, Math.round(Number(proposal.ratePerSqm) || 0));

  const baseDesignTotal = Math.round(safeAreaSqm * ratePerSqm);
  const extrasTotal = (proposal.extraOptions || [])
    .filter((o) => o.enabled)
    .reduce((acc, o) => acc + Math.max(0, Math.round(Number(o.price) || 0)), 0);

  const subtotalBeforeDiscount = baseDesignTotal + extrasTotal;

  const rawDiscount = Math.max(0, Number(proposal.discountValue) || 0);
  const discountAmount = Math.max(
    0,
    proposal.discountType === 'percent'
      ? Math.round(subtotalBeforeDiscount * (Math.min(100, rawDiscount) / 100))
      : Math.min(subtotalBeforeDiscount, Math.round(rawDiscount))
  );

  const calculatedTotalBeforeCustomStages = Math.max(0, subtotalBeforeDiscount - discountAmount);
  const discountEffectivePercent =
    subtotalBeforeDiscount > 0 ? Math.max(0, (discountAmount / subtotalBeforeDiscount) * 100) : 0;

  const isTwoStage = proposal.paymentTemplate === '2-stage-50-50';
  const stageCount = isTwoStage ? 2 : 3;
  const defaultShares = getDefaultStageShares(proposal.paymentTemplate);
  const defaultDays = getDefaultStageDays(proposal.tariffKey, proposal.paymentTemplate);
  const defaultTitles = getDefaultStageTitles(proposal.paymentTemplate);
  const defaultDetails = getDefaultStageDetails(proposal.paymentTemplate);
  const defaultUnits = getDefaultStageUnits(proposal.paymentTemplate);

  // Compute default auto-split amounts
  const autoAmounts: number[] = [];
  if (isTwoStage) {
    const s1 = Math.round(calculatedTotalBeforeCustomStages * 0.5);
    const s2 = Math.max(0, calculatedTotalBeforeCustomStages - s1);
    autoAmounts.push(s1, s2);
  } else {
    const s1 = Math.round(calculatedTotalBeforeCustomStages * 0.3);
    const s2 = Math.round(calculatedTotalBeforeCustomStages * 0.5);
    const s3 = Math.max(0, calculatedTotalBeforeCustomStages - s1 - s2);
    autoAmounts.push(s1, s2, s3);
  }

  // Check if user manually customized stage amounts
  const customArr = Array.isArray(proposal.customStageAmounts) ? proposal.customStageAmounts : [];
  const hasCustomStageAmounts = Array.from({ length: stageCount }).some((_, idx) => {
    const val = customArr[idx];
    return typeof val === 'number' && Number.isFinite(val) && val >= 0;
  });

  const resolvedRawAmounts = Array.from({ length: stageCount }).map((_, idx) => {
    if (hasCustomStageAmounts) {
      const val = customArr[idx];
      if (typeof val === 'number' && Number.isFinite(val) && val >= 0) {
        return Math.round(val);
      }
    }
    return autoAmounts[idx] ?? 0;
  });

  const finalTotal = hasCustomStageAmounts
    ? resolvedRawAmounts.reduce((acc, v) => acc + v, 0)
    : calculatedTotalBeforeCustomStages;

  const effectiveRatePerSqm = safeAreaSqm > 0 ? Math.round(finalTotal / safeAreaSqm) : 0;
  const discountedDesignTotal = Math.max(0, baseDesignTotal - Math.min(baseDesignTotal, discountAmount));
  const discountedRatePerSqm =
    safeAreaSqm > 0 ? Math.round(discountedDesignTotal / safeAreaSqm) : ratePerSqm;

  const resolvedShares = hasCustomStageAmounts
    ? recalculateStagePercentages(resolvedRawAmounts, defaultShares)
    : defaultShares;

  // Measurement mode handling (3 modes: 'deduct' | 'paid_green' | 'exclude')
  const measurementMode = resolveMeasurementMode(proposal);
  const measurementAmount = Math.max(0, Math.round(Number(proposal.measurementAdvanceAmount) || 0));
  const measurementDurationValue = Math.max(
    1,
    Math.round(Number(proposal.measurementDurationValue) || 3)
  );
  const measurementDurationUnit: ProposalDurationUnit =
    proposal.measurementDurationUnit || 'days';
  const measurementDurationFormatted = formatDurationWithUnit(
    measurementDurationValue,
    measurementDurationUnit,
    'short'
  );

  const measurementAdvance =
    measurementMode === 'deduct' ? Math.min(finalTotal, measurementAmount) : 0;
  const measurementPaidAmount = measurementMode === 'paid_green' ? measurementAmount : 0;

  let remainingAdvanceToDeduct = measurementAdvance;
  let advanceOverflowApplied = false;

  const hasExplicitDetails = Array.isArray(proposal.stageDetails);

  const stages: CalculatedPaymentStage[] = Array.from({ length: stageCount }).map((_, idx) => {
    const rawVal = Number(proposal.stageWorkingDays?.[idx]);
    const durationValue =
      Number.isFinite(rawVal) && rawVal > 0 ? Math.round(rawVal) : defaultDays[idx] || 10;
    const durationUnit: ProposalDurationUnit =
      proposal.stageDurationUnits?.[idx] || defaultUnits[idx] || 'days';
    const workingDays = toWorkingDaysEquivalent(durationValue, durationUnit);

    const customTitle = proposal.stageTitles?.[idx];
    const title =
      typeof customTitle === 'string' && customTitle.trim().length > 0
        ? customTitle.trim()
        : defaultTitles[idx];

    const detail = hasExplicitDetails
      ? typeof proposal.stageDetails?.[idx] === 'string'
        ? proposal.stageDetails[idx].trim()
        : ''
      : defaultDetails[idx] || '';

    const rawAmount = resolvedRawAmounts[idx] ?? 0;
    const deducted = Math.min(rawAmount, remainingAdvanceToDeduct);
    if (idx > 0 && deducted > 0) {
      advanceOverflowApplied = true;
    }
    remainingAdvanceToDeduct = Math.max(0, remainingAdvanceToDeduct - deducted);
    const payableAmount = Math.max(0, rawAmount - deducted);

    let note: string | undefined;
    if (deducted > 0) {
      note = `Зачтён выезд на замеры / КП: −${formatCurrency(deducted)}`;
    } else if (idx === 0 && measurementMode === 'paid_green' && measurementPaidAmount > 0) {
      note = `Замеры (${measurementDurationFormatted}) входят в срок 1 этапа`;
    }

    return {
      order: idx + 1,
      title,
      detail,
      sharePercent: resolvedShares[idx] ?? 0,
      workingDays,
      durationValue,
      durationUnit,
      durationFormatted: formatDurationWithUnit(durationValue, durationUnit, 'short'),
      rawAmount,
      deductedAdvance: deducted,
      payableAmount,
      note,
    };
  });

  const totalPayableStages = stages.reduce((acc, s) => acc + s.payableAmount, 0);
  const totalWorkingDays = stages.reduce((acc, s) => acc + s.workingDays, 0);
  const stageShareSummary = stages.map((s) => `${s.sharePercent}%`).join(' / ');

  const autoDurationLabel = computeAutoProjectDurationLabel(
    stages.map((s) => ({ durationValue: s.durationValue, durationUnit: s.durationUnit })),
    {
      mode: measurementMode,
      durationValue: measurementDurationValue,
      durationUnit: measurementDurationUnit,
    }
  );

  const manualDuration = (proposal.durationLabel || '').trim();
  const effectiveDurationLabel =
    proposal.isDurationLabelManual && manualDuration ? manualDuration : autoDurationLabel;

  return {
    safeAreaSqm,
    isAreaValid,
    ratePerSqm,
    discountedRatePerSqm,
    baseDesignTotal,
    extrasTotal,
    subtotalBeforeDiscount,
    discountAmount,
    discountEffectivePercent,
    calculatedTotalBeforeCustomStages,
    finalTotal,
    hasCustomStageAmounts,
    effectiveRatePerSqm,
    measurementMode,
    measurementAmount,
    measurementAdvance,
    measurementPaidAmount,
    measurementDurationValue,
    measurementDurationUnit,
    measurementDurationFormatted,
    advanceOverflowApplied,
    stages,
    stageShareSummary,
    totalPayableStages,
    totalWorkingDays,
    autoDurationLabel,
    effectiveDurationLabel,
  };
}

/**
 * Calculates «Рекомендуемая скидка» strictly inside the Proposal Builder,
 * respecting the studio 45% FOT cap and accounting for how FOT share rises
 * as contract price decreases:
 *   FOT_share(D) = F / (B - D) <= 0.45  =>  D_max_fot = Math.max(0, B - F / 0.45)
 * Also guards target studio margin (>= 45% after FOT + ~4% print/logistics overhead)
 * with strict Math.max(0, ...) protection everywhere.
 */
export function calculateRecommendedDiscount(
  proposal: CommercialProposal,
  fotLimitPercentInput = 45
): RecommendedDiscountAnalysis {
  const fin = calculateProposalFinancials(proposal);
  const B = Math.max(0, fin.subtotalBeforeDiscount);
  const fotLimitPercent = Math.max(10, Math.min(90, Number(fotLimitPercentInput) || 45));
  const fotLimitRatio = fotLimitPercent / 100;

  const customFot = Number(proposal.estimatedFotCost);
  const isFotAutoEstimated = !(Number.isFinite(customFot) && customFot > 0);
  const estimatedFotCost = isFotAutoEstimated
    ? Math.max(0, Math.round(B * 0.34))
    : Math.max(0, Math.round(customFot));

  const estimatedOverheadCost = B > 0 ? Math.max(5000, Math.round(B * 0.04)) : 0;

  const currentContract = Math.max(0, fin.finalTotal);
  const currentFotPercent = currentContract > 0 ? (estimatedFotCost / currentContract) * 100 : 0;
  const currentMarginAmount = currentContract - estimatedFotCost - estimatedOverheadCost;
  const currentMarginPercent =
    currentContract > 0 ? (currentMarginAmount / currentContract) * 100 : 0;
  const isCurrentOverFotLimit = currentContract > 0 && currentFotPercent > fotLimitPercent;

  const minContractForFot = fotLimitRatio > 0 ? estimatedFotCost / fotLimitRatio : B;
  const maxDiscountByFot = Math.max(0, Math.floor(B - minContractForFot));

  const targetMarginFloor = 0.45;
  const minContractForMargin = (estimatedFotCost + estimatedOverheadCost) / (1 - targetMarginFloor);
  const maxDiscountByMargin = Math.max(0, Math.floor(B - minContractForMargin));

  const maxSafeDiscountRub = Math.max(0, Math.min(maxDiscountByFot, maxDiscountByMargin));
  const maxSafeDiscountPercent =
    B > 0 ? Math.max(0, Math.floor((maxSafeDiscountRub / B) * 1000) / 10) : 0;

  const rawRecommended = Math.max(0, maxSafeDiscountRub * 0.75);
  const recommendedDiscountRub =
    rawRecommended >= 2000
      ? Math.max(0, Math.floor(rawRecommended / 1000) * 1000)
      : Math.max(0, Math.round(rawRecommended));

  const recommendedDiscountPercent =
    B > 0 ? Math.max(0, Math.floor((recommendedDiscountRub / B) * 100)) : 0;

  const resultingContractAtRecommended = Math.max(0, B - recommendedDiscountRub);
  const resultingFotPercentAtRecommended =
    resultingContractAtRecommended > 0
      ? (estimatedFotCost / resultingContractAtRecommended) * 100
      : 0;
  const resultingMarginAmountAtRecommended = Math.max(
    0,
    resultingContractAtRecommended - estimatedFotCost - estimatedOverheadCost
  );
  const resultingMarginPercentAtRecommended =
    resultingContractAtRecommended > 0
      ? (resultingMarginAmountAtRecommended / resultingContractAtRecommended) * 100
      : 0;

  return {
    fotLimitPercent,
    estimatedFotCost,
    estimatedOverheadCost,
    isFotAutoEstimated,
    currentFotPercent,
    currentMarginAmount,
    currentMarginPercent,
    isCurrentOverFotLimit,
    maxSafeDiscountRub,
    maxSafeDiscountPercent,
    recommendedDiscountRub,
    recommendedDiscountPercent,
    resultingContractAtRecommended,
    resultingFotPercentAtRecommended,
    resultingMarginAmountAtRecommended,
    resultingMarginPercentAtRecommended,
  };
}

export function generateNextProposalNumber(existing: CommercialProposal[]): string {
  const year = new Date().getFullYear();
  const prefix = `КП-${year}-`;
  let maxNum = 0;
  for (const p of existing) {
    const m = p.number.match(/(\d+)$/);
    if (m) {
      const n = Number(m[1]);
      if (Number.isFinite(n) && n > maxNum) {
        maxNum = n;
      }
    }
  }
  return `${prefix}${String(maxNum + 1).padStart(2, '0')}`;
}

export function createNewProposalDraft(
  existing: CommercialProposal[] = [],
  studioName?: string
): CommercialProposal {
  const today = getTodayIso();
  const preset = PROPOSAL_TARIFFS.full;
  const template: ProposalPaymentTemplate = '3-stage-30-50-20';
  return {
    id: createId('kp'),
    number: generateNextProposalNumber(existing),
    createdAt: today,
    updatedAt: new Date().toISOString(),
    status: 'Черновик',
    clientName: '',
    clientContact: '',
    city: '',
    objectName: '',
    objectType: 'Жилой интерьер',
    areaSqm: 78,
    measurementLink: '',
    tariffKey: 'full',
    ratePerSqm: preset.defaultRatePerSqm,
    deliverables: [...preset.deliverables3Stage],
    discountType: 'percent',
    discountValue: 0,
    extraOptions: createDefaultExtraOptions(),
    deductMeasurementAdvance: true,
    measurementAdvanceAmount: 10000,
    measurementMode: 'deduct',
    measurementDurationValue: 3,
    measurementDurationUnit: 'days',
    paymentTemplate: template,
    stageWorkingDays: [...preset.defaultWorkingDays3],
    stageDurationUnits: getDefaultStageUnits(template),
    stageTitles: getDefaultStageTitles(template),
    stageDetails: getDefaultStageDetails(template),
    workStartLabel: DEFAULT_WORK_START_3STAGE,
    averageDurationLabel: DEFAULT_AVERAGE_DURATION_LABEL,
    durationLabel: DEFAULT_FULL_DURATION_3STAGE,
    isDurationLabelManual: true,
    selectionFormatNote: '',
    outsideProjectItems: [...DEFAULT_OUTSIDE_PROJECT_ITEMS],
    whatsMoreItems: [...DEFAULT_WHATS_MORE_ITEMS],
    bonusText: DEFAULT_BONUS_TEXT,
    handoverItems: [...DEFAULT_HANDOVER_ITEMS],
    albumFormat: DEFAULT_HANDOVER_ITEMS[0],
    showSignatureBlock: false,
    studioPhone: '',
    studioEmail: '',
    directorName: (studioName || '').trim(),
    extraNotes: '',
  };
}

export function createSampleProposal(studioName?: string): CommercialProposal {
  const today = getTodayIso();
  const preset = PROPOSAL_TARIFFS.full;
  const template: ProposalPaymentTemplate = '3-stage-30-50-20';
  return {
    id: 'kp_sample_aura',
    number: `КП-${new Date().getFullYear()}-01`,
    createdAt: today,
    updatedAt: new Date().toISOString(),
    status: 'Отправлено клиенту',
    clientName: 'Анна Соколова',
    clientContact: '+7 (900) 512-34-89 · Telegram',
    city: 'Москва',
    objectName: 'ЖК Аура, 3-комн. квартира',
    objectType: 'Жилой интерьер',
    areaSqm: 86,
    measurementLink: '',
    tariffKey: 'full',
    ratePerSqm: preset.defaultRatePerSqm,
    deliverables: [...preset.deliverables3Stage],
    discountType: 'percent',
    discountValue: 5,
    extraOptions: createDefaultExtraOptions().map((opt) =>
      opt.id === 'opt_supervision' ? { ...opt, enabled: true } : opt
    ),
    deductMeasurementAdvance: true,
    measurementAdvanceAmount: 10000,
    measurementMode: 'deduct',
    measurementDurationValue: 3,
    measurementDurationUnit: 'days',
    paymentTemplate: template,
    stageWorkingDays: [...preset.defaultWorkingDays3],
    stageDurationUnits: getDefaultStageUnits(template),
    stageTitles: getDefaultStageTitles(template),
    stageDetails: getDefaultStageDetails(template),
    workStartLabel: DEFAULT_WORK_START_3STAGE,
    averageDurationLabel: DEFAULT_AVERAGE_DURATION_LABEL,
    durationLabel: DEFAULT_FULL_DURATION_3STAGE,
    isDurationLabelManual: true,
    selectionFormatNote: '',
    outsideProjectItems: [...DEFAULT_OUTSIDE_PROJECT_ITEMS],
    whatsMoreItems: [...DEFAULT_WHATS_MORE_ITEMS],
    bonusText: DEFAULT_BONUS_TEXT,
    handoverItems: [...DEFAULT_HANDOVER_ITEMS],
    albumFormat: DEFAULT_HANDOVER_ITEMS[0],
    showSignatureBlock: false,
    studioPhone: '',
    studioEmail: '',
    directorName: (studioName || '').trim(),
    extraNotes:
      'Выезд на замеры и КП (10\u00A0000\u00A0₽) полностью засчитывается в аванс 1 этапа.',
  };
}

/**
 * Converts an approved CommercialProposal into a live Project in Studio Pulse
 * with exact budget, custom stage amounts/percentages, measurement mode, payment schedule, and Gantt stages.
 */
export function convertProposalToProject(
  proposal: CommercialProposal,
  team: TeamMember[],
  defaultFotLimitPercent: number
): Project {
  const fin = calculateProposalFinancials(proposal);
  const today = getTodayIso();
  const safeArea = Math.max(1, fin.safeAreaSqm);

  const objectTitle = proposal.objectName.trim() || `Объект по ${proposal.number}`;
  const fullAddress = [proposal.city.trim(), proposal.objectName.trim()]
    .filter(Boolean)
    .join(', ');
  const clientContactLine = [proposal.clientName.trim(), proposal.clientContact.trim()]
    .filter(Boolean)
    .join(' · ');

  const hasDeductAdvance = fin.measurementMode === 'deduct' && fin.measurementAdvance > 0;

  const basePaymentStages = buildPaymentStagesForScheme({
    scheme: proposal.paymentTemplate,
    contractTotal: fin.finalTotal,
    startDate: today,
    separateMeasurementFee: hasDeductAdvance,
    measurementFeeAmount: fin.measurementAdvance,
  });

  // Preserve exact custom stage amounts & titles when edited in Proposal Builder
  const offset = hasDeductAdvance ? 1 : 0;
  const paymentStages = basePaymentStages.map((ps, idx) => {
    if (hasDeductAdvance && idx === 0 && ps.title === 'Замеры') {
      return {
        ...ps,
        amount: fin.measurementAdvance,
        isPaid: true,
        paidDate: today,
      };
    }
    const calcStage = fin.stages[idx - offset];
    if (calcStage) {
      return {
        ...ps,
        amount: calcStage.payableAmount,
        sharePercent: calcStage.sharePercent,
      };
    }
    return ps;
  });

  const workStages = createWorkStagesForScheme(
    proposal.paymentTemplate,
    paymentStages,
    today,
    team
  );

  return {
    id: createId('proj'),
    isDemo: false,
    name: objectTitle,
    address: fullAddress || proposal.city.trim() || 'Адрес уточняется',
    areaSqm: safeArea,
    ratePerSqm: fin.effectiveRatePerSqm || fin.ratePerSqm,
    contractAmount: fin.finalTotal,
    paymentScheme: proposal.paymentTemplate,
    separateMeasurementFee: hasDeductAdvance,
    measurementFeeAmount: hasDeductAdvance ? fin.measurementAdvance : 0,
    status: 'В работе',
    clientContact: clientContactLine || 'Уточняется',
    startDate: today,
    fotLimitPercent: defaultFotLimitPercent || 45,
    links: {
      proposalUrl: '',
      measurementUrl: proposal.measurementLink.trim(),
      folderUrl: '',
    },
    teamIds: team.map((m) => m.id),
    costLines: [],
    paymentStages,
    workStages,
  };
}
