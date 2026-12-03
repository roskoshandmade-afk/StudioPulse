import {
  buildPaymentStagesForScheme,
  createId,
  createWorkStagesForScheme,
} from '../data/demoData';
import {
  CommercialProposal,
  Project,
  ProposalExtraOption,
  ProposalPaymentTemplate,
  ProposalTariffKey,
  TeamMember,
} from '../types';
import { getTodayIso } from './calculations';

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

export const DEFAULT_OUTSIDE_PROJECT_ITEMS: string[] = [
  'Инженерные проекты (отопление, вентиляция, кондиционирование, слаботочные сети, электропроект)',
  'Согласование перепланировки в контролирующих органах и БТИ',
  'Авторский надзор и комплектация объекта (оформляются отдельным соглашением по желанию Заказчика)',
  'Выезд на замеры за пределами города оплачивается отдельно по согласованию',
];

export const DEFAULT_WHATS_MORE_ITEMS: string[] = [
  'Чёткая фиксация этапов и промежуточных согласований в рабочем чате с дизайнером',
  'Техническая поддержка прораба и ответы на вопросы по чертежам на старте ремонта',
  'Возможность подключить авторский надзор и комплектацию по завершении проектной части',
];

export const DEFAULT_BONUS_TEXT =
  'Партнёрские скидки от проверенных салонов отделочных материалов, освещения и мебели + выездная консультация дизайнера при подборе базовых отделок.';

export const DEFAULT_HANDOVER_ITEMS: string[] = [
  'Печатный проектный альбом формата А3 в 2-х экземплярах (для Заказчика и строительной бригады)',
  'Полный комплект рабочих чертежей: планировка, демонтаж/монтаж, электрика, свет, сантехника, развёртки стен',
  'Ведомости отделочных материалов, освещения, сантехники и мебели с артикулами и объёмами',
  'Фотореалистичные 3D-визуализации всех проектируемых помещений + электронная версия PDF',
];

export const PROPOSAL_TARIFFS: Record<ProposalTariffKey, ProposalTariffPreset> = {
  planning: {
    key: 'planning',
    title: 'Планировочное решение',
    shortTitle: 'Планировка',
    defaultRatePerSqm: 1200,
    subtitle: 'Обмеры, 3 варианта планировки, план демонтажа/монтажа, расстановка мебели',
    defaultWorkingDays3: [10, 14, 6],
    defaultWorkingDays2: [15, 15],
    deliverables3Stage: [
      'Выезд на объект, лазерные обмеры помещений и фотофиксация',
      'Обмерный план с привязкой инженерных коммуникаций',
      'Разработка 3 вариантов планировочного решения с эргономическим зонированием',
      'Итоговый утверждённый план расстановки мебели и оборудования',
      'План демонтажа и монтажа перегородок с точными размерами',
    ],
    deliverables2Stage: [
      'Выезд, лазерные обмеры и составление обмерного плана',
      'Разработка планировочных вариантов и утверждение финальной расстановки мебели',
      'План демонтажа и монтажа перегородок с привязкой инженерных узлов',
    ],
  },
  working: {
    key: 'working',
    title: 'Рабочий проект (Чертежи)',
    shortTitle: 'Чертежи',
    defaultRatePerSqm: 2200,
    subtitle: 'Планировка + полный альбом рабочих чертежей для строителей',
    defaultWorkingDays3: [10, 18, 12],
    defaultWorkingDays2: [15, 15],
    deliverables3Stage: [
      'Обмерный план, ТЗ и утверждённое планировочное решение (демонтаж / монтаж / мебель)',
      'Планы полов, тёплых полов, потолков, разрезы и узлы примыканий',
      'Планы электрики: розетки, электровыводы, освещение и сценарии выключателей',
      'План сантехнических привязок и развёртки стен всех помещений',
      'Ведомость отделочных площадей и полный альбом рабочих чертежей для стройки',
    ],
    deliverables2Stage: [
      'Обмерный план, планировочное решение и расстановка мебели',
      'Планы демонтажа, монтажа, полов, потолков, электрики и сантехнических привязок',
      'Развёртки стен и ведомость отделочных площадей для строительной бригады',
    ],
  },
  full: {
    key: 'full',
    title: 'Полный дизайн-проект',
    shortTitle: 'Полный проект',
    defaultRatePerSqm: 3500,
    subtitle: 'Планировка + 3D-визуализация всех помещений + чертежи + ведомости',
    defaultWorkingDays3: [10, 22, 13],
    defaultWorkingDays2: [15, 15],
    deliverables3Stage: [
      'Лазерные обмеры, подробное ТЗ и разработка планировочного решения',
      'Стилевая концепция, цветовая палитра и подбор отделочных материалов',
      'Фотореалистичная 3D-визуализация всех проектируемых помещений',
      'Полный альбом рабочих чертежей (электрика, свет, сантехника, развёртки, узлы)',
      'Ведомость отделочных материалов, освещения, сантехники и мебели',
    ],
    deliverables2Stage: [
      'Обмерный план, ТЗ и утверждённое планировочное решение с расстановкой мебели',
      'Концепция интерьера и 3D-визуализация основных помещений',
      'Рабочий альбом чертежей для строительной бригады (планы, электрика, свет, развёртки)',
      'Ведомость отделочных материалов, мебели и освещения',
    ],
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

export function getDefaultDurationLabel(template: ProposalPaymentTemplate): string {
  return template === '2-stage-50-50' ? '30 рабочих дней' : '30–50 рабочих дней';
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

export interface CalculatedPaymentStage {
  order: number;
  title: string;
  sharePercent: number;
  workingDays: number;
  rawAmount: number;
  deductedAdvance: number;
  payableAmount: number;
  note?: string;
}

export interface ProposalFinancialBreakdown {
  safeAreaSqm: number;
  isAreaValid: boolean;
  ratePerSqm: number;
  baseDesignTotal: number;
  extrasTotal: number;
  subtotalBeforeDiscount: number;
  discountAmount: number;
  discountEffectivePercent: number;
  finalTotal: number;
  effectiveRatePerSqm: number;
  measurementAdvance: number;
  advanceOverflowApplied: boolean;
  stages: CalculatedPaymentStage[];
  totalPayableStages: number;
  totalWorkingDays: number;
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

  const finalTotal = Math.max(0, subtotalBeforeDiscount - discountAmount);
  const discountEffectivePercent =
    subtotalBeforeDiscount > 0 ? Math.max(0, (discountAmount / subtotalBeforeDiscount) * 100) : 0;
  const effectiveRatePerSqm = safeAreaSqm > 0 ? Math.round(finalTotal / safeAreaSqm) : 0;

  // Measurement advance 10 000 ₽ option applies strictly to 3-stage template (or when enabled)
  const advanceAllowed = proposal.paymentTemplate === '3-stage-30-50-20';
  const requestedAdvance =
    advanceAllowed && proposal.deductMeasurementAdvance
      ? Math.max(0, Math.round(Number(proposal.measurementAdvanceAmount) || 0))
      : 0;
  const measurementAdvance = Math.min(finalTotal, requestedAdvance);

  const defaultDays = getDefaultStageDays(proposal.tariffKey, proposal.paymentTemplate);
  const getDays = (idx: number) => {
    const val = Number(proposal.stageWorkingDays?.[idx]);
    return Number.isFinite(val) && val > 0 ? Math.round(val) : defaultDays[idx] || 15;
  };

  let rawStages: Array<{
    order: number;
    title: string;
    sharePercent: number;
    workingDays: number;
    rawAmount: number;
  }>;

  if (proposal.paymentTemplate === '2-stage-50-50') {
    const s1 = Math.round(finalTotal * 0.5);
    const s2 = Math.max(0, finalTotal - s1);
    rawStages = [
      {
        order: 1,
        title: '1 этап (50%) — старт проекта, планировочное решение и концепция',
        sharePercent: 50,
        workingDays: getDays(0),
        rawAmount: s1,
      },
      {
        order: 2,
        title: '2 этап (50%) — визуализация, рабочие чертежи и выдача альбома',
        sharePercent: 50,
        workingDays: getDays(1),
        rawAmount: s2,
      },
    ];
  } else {
    const s1 = Math.round(finalTotal * 0.3);
    const s2 = Math.round(finalTotal * 0.5);
    const s3 = Math.max(0, finalTotal - s1 - s2);
    rawStages = [
      {
        order: 1,
        title: '1 этап (30%) — обмеры, планировочное решение и концепция',
        sharePercent: 30,
        workingDays: getDays(0),
        rawAmount: s1,
      },
      {
        order: 2,
        title: '2 этап (50%) — 3D-визуализация и согласование материалов',
        sharePercent: 50,
        workingDays: getDays(1),
        rawAmount: s2,
      },
      {
        order: 3,
        title: '3 этап (20%) — альбом рабочих чертежей, ведомости и выдача',
        sharePercent: 20,
        workingDays: getDays(2),
        rawAmount: s3,
      },
    ];
  }

  let remainingAdvanceToDeduct = measurementAdvance;
  let advanceOverflowApplied = false;

  const stages: CalculatedPaymentStage[] = rawStages.map((st, idx) => {
    const deducted = Math.min(st.rawAmount, remainingAdvanceToDeduct);
    if (idx > 0 && deducted > 0) {
      advanceOverflowApplied = true;
    }
    remainingAdvanceToDeduct = Math.max(0, remainingAdvanceToDeduct - deducted);
    const payableAmount = Math.max(0, st.rawAmount - deducted);

    return {
      order: st.order,
      title: st.title,
      sharePercent: st.sharePercent,
      workingDays: st.workingDays,
      rawAmount: st.rawAmount,
      deductedAdvance: deducted,
      payableAmount,
      note:
        deducted > 0
          ? `С вычетом аванса за выезд/замеры (−${deducted.toLocaleString('ru-RU')} ₽)`
          : undefined,
    };
  });

  const totalPayableStages = stages.reduce((acc, s) => acc + s.payableAmount, 0);
  const totalWorkingDays = stages.reduce((acc, s) => acc + s.workingDays, 0);

  return {
    safeAreaSqm,
    isAreaValid,
    ratePerSqm,
    baseDesignTotal,
    extrasTotal,
    subtotalBeforeDiscount,
    discountAmount,
    discountEffectivePercent,
    finalTotal,
    effectiveRatePerSqm,
    measurementAdvance,
    advanceOverflowApplied,
    stages,
    totalPayableStages,
    totalWorkingDays,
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

  // Production FOT estimate: custom override if specified, else realistic 34% studio production norm
  const customFot = Number(proposal.estimatedFotCost);
  const isFotAutoEstimated = !(Number.isFinite(customFot) && customFot > 0);
  const estimatedFotCost = isFotAutoEstimated
    ? Math.max(0, Math.round(B * 0.34))
    : Math.max(0, Math.round(customFot));

  // Printing 2 albums A3 + logistics overhead (~4% of base subtotal, min 5 000 ₽ when B > 0)
  const estimatedOverheadCost = B > 0 ? Math.max(5000, Math.round(B * 0.04)) : 0;

  const currentContract = Math.max(0, fin.finalTotal);
  const currentFotPercent = currentContract > 0 ? (estimatedFotCost / currentContract) * 100 : 0;
  const currentMarginAmount = currentContract - estimatedFotCost - estimatedOverheadCost;
  const currentMarginPercent =
    currentContract > 0 ? (currentMarginAmount / currentContract) * 100 : 0;
  const isCurrentOverFotLimit = currentContract > 0 && currentFotPercent > fotLimitPercent;

  // Floor contract required to keep FOT <= fotLimitPercent (default 45%)
  const minContractForFot = fotLimitRatio > 0 ? estimatedFotCost / fotLimitRatio : B;
  const maxDiscountByFot = Math.max(0, Math.floor(B - minContractForFot));

  // Floor contract required to preserve healthy >= 45% margin after FOT & print/logistics
  const targetMarginFloor = 0.45;
  const minContractForMargin = (estimatedFotCost + estimatedOverheadCost) / (1 - targetMarginFloor);
  const maxDiscountByMargin = Math.max(0, Math.floor(B - minContractForMargin));

  const maxSafeDiscountRub = Math.max(0, Math.min(maxDiscountByFot, maxDiscountByMargin));
  const maxSafeDiscountPercent =
    B > 0 ? Math.max(0, Math.floor((maxSafeDiscountRub / B) * 1000) / 10) : 0;

  // Comfortable recommended discount (~75% of max safe ceiling, cleanly rounded)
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
    paymentTemplate: '3-stage-30-50-20',
    stageWorkingDays: [...preset.defaultWorkingDays3],
    durationLabel: getDefaultDurationLabel('3-stage-30-50-20'),
    outsideProjectItems: [...DEFAULT_OUTSIDE_PROJECT_ITEMS],
    whatsMoreItems: [...DEFAULT_WHATS_MORE_ITEMS],
    bonusText: DEFAULT_BONUS_TEXT,
    handoverItems: [...DEFAULT_HANDOVER_ITEMS],
    albumFormat: DEFAULT_HANDOVER_ITEMS[0],
    studioPhone: '',
    studioEmail: '',
    directorName: (studioName || '').trim(),
    extraNotes:
      'Сроки указаны в рабочих днях без учёта времени согласования этапов со стороны Заказчика.',
  };
}

export function createSampleProposal(studioName?: string): CommercialProposal {
  const today = getTodayIso();
  const preset = PROPOSAL_TARIFFS.full;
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
    paymentTemplate: '3-stage-30-50-20',
    stageWorkingDays: [...preset.defaultWorkingDays3],
    durationLabel: getDefaultDurationLabel('3-stage-30-50-20'),
    outsideProjectItems: [...DEFAULT_OUTSIDE_PROJECT_ITEMS],
    whatsMoreItems: [...DEFAULT_WHATS_MORE_ITEMS],
    bonusText: DEFAULT_BONUS_TEXT,
    handoverItems: [...DEFAULT_HANDOVER_ITEMS],
    albumFormat: DEFAULT_HANDOVER_ITEMS[0],
    studioPhone: '+7 (900) 000-00-00',
    studioEmail: 'hello@yourstudio.ru',
    directorName: (studioName || '').trim() || 'Пульс Студии',
    extraNotes:
      'Аванс за выезд и лазерные обмеры (10 000 ₽) полностью засчитывается в счёт первого этапа при подписании договора.',
  };
}

/**
 * Converts an approved CommercialProposal into a live Project in Studio Pulse
 * with exact budget, measurement advance deduction, payment schedule, and Gantt stages.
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

  const hasAdvance =
    proposal.paymentTemplate === '3-stage-30-50-20' &&
    proposal.deductMeasurementAdvance &&
    fin.measurementAdvance > 0;

  const paymentStages = buildPaymentStagesForScheme({
    scheme: proposal.paymentTemplate,
    contractTotal: fin.finalTotal,
    startDate: today,
    separateMeasurementFee: hasAdvance,
    measurementFeeAmount: fin.measurementAdvance,
  });

  if (hasAdvance && paymentStages.length > 0 && paymentStages[0].title === 'Замеры') {
    paymentStages[0] = {
      ...paymentStages[0],
      isPaid: true,
      paidDate: today,
    };
  }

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
    separateMeasurementFee: hasAdvance,
    measurementFeeAmount: fin.measurementAdvance,
    status: 'В работе',
    clientContact: clientContactLine || 'Контакт клиента не указан',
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
