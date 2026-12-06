import {
  AppData,
  ClosingProjectForecastItem,
  CostBreakdownItem,
  CostRoleGroup,
  MonthlyCashflowOperation,
  Project,
  ProjectCostLine,
  ProjectCostRole,
  ProjectFinanceSummary,
  RiskItem,
  SalaryAllocationDetail,
  SpecialistProjectShare,
  SpecialistStudioWorkload,
  StudioCashflowSummary,
} from '../types';

export function formatCurrency(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  const rounded = Math.round(safe);
  return (
    new Intl.NumberFormat('ru-RU', {
      maximumFractionDigits: 0,
    }).format(rounded) + '\u00A0₽'
  );
}

export function formatNumber(value: number, maxDecimals = 1): string {
  const safe = Number.isFinite(value) ? value : 0;
  return new Intl.NumberFormat('ru-RU', {
    maximumFractionDigits: maxDecimals,
  }).format(safe);
}

export function formatDate(dateStr: string): string {
  if (!dateStr) return '—';
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  return `${parts[2]}.${parts[1]}.${parts[0]}`;
}

export function formatShortDate(dateStr: string): string {
  if (!dateStr) return '—';
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  return `${parts[2]}.${parts[1]}`;
}

const MONTH_NAMES = [
  'Январь',
  'Февраль',
  'Март',
  'Апрель',
  'Май',
  'Июнь',
  'Июль',
  'Август',
  'Сентябрь',
  'Октябрь',
  'Ноябрь',
  'Декабрь',
];

export function formatMonthLabel(monthStr: string): string {
  if (!monthStr) return '—';
  const [y, m] = monthStr.split('-');
  const idx = Number(m) - 1;
  if (idx < 0 || idx > 11) return monthStr;
  return `${MONTH_NAMES[idx]} ${y}`;
}

export function getTodayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function getCurrentMonthIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function getProjectProgress(project: Project): number {
  const stages = Array.isArray(project.workStages) ? project.workStages : [];
  if (!stages.length) return 0;
  const sum = stages.reduce((acc, s) => acc + (Number(s.progress) || 0), 0);
  return Math.round(sum / stages.length);
}

export function mapCostRoleToGroup(role: ProjectCostRole): CostRoleGroup {
  switch (role) {
    case 'Дизайнер':
      return 'Дизайнер';
    case 'Визуализатор':
      return 'Визуализатор';
    case 'Чертёжник':
      return 'Чертёжник';
    case 'Замерщик':
      return 'Замеры';
    case 'Комплектатор':
      return 'Комплектатор';
    case 'Бензин и печать альбомов':
      return 'Печать и логистика';
  }
}

/**
 * Computes full planned budget amount for a single ProjectCostLine (over the full project duration).
 * For salaried staff (payMode === 'salary'), automatically computes:
 *   monthlySalary * (workedUnits / monthlyCapacityUnits)
 */
export function getCostLineEffectiveBudget(line: ProjectCostLine): number {
  if (line.payMode === 'salary') {
    const salary = Math.max(0, Number(line.monthlySalary) || 0);
    const worked = Math.max(0, Number(line.workedUnits) || 0);
    const capacity = Math.max(1, Number(line.monthlyCapacityUnits) || 22);
    return Math.round(salary * (worked / capacity));
  }
  return Math.max(0, Math.round(Number(line.budgetAmount) || 0));
}

/**
 * Computes the amount payable NOW for a single ProjectCostLine.
 * - If `line.payableNowAmount` is explicitly set, uses it (bounded cleanly).
 * - For legacy projects where `payableNowAmount` is undefined, derives it proportionally
 *   to the client's paid ratio (`paidTotal / contractTotal`), never less than already `paidAmount`,
 *   so future 1.5-month visualizers/drafters never cause false cash-flow gaps when Stage 1 is paid.
 */
export function getCostLinePayableNow(
  line: ProjectCostLine,
  projectPaidRatio: number,
  projectStatus?: Project['status']
): { amount: number; isAutoDerived: boolean } {
  const effBudget = getCostLineEffectiveBudget(line);
  const paid = Math.min(effBudget, Math.max(0, Math.round(Number(line.paidAmount) || 0)));

  if (typeof line.payableNowAmount === 'number' && Number.isFinite(line.payableNowAmount)) {
    const explicit = Math.max(0, Math.min(effBudget, Math.round(line.payableNowAmount)));
    return { amount: Math.max(paid, explicit), isAutoDerived: false };
  }

  if (projectStatus === 'Сдан') {
    return { amount: effBudget, isAutoDerived: true };
  }

  const ratio = Math.max(0, Math.min(1, Number.isFinite(projectPaidRatio) ? projectPaidRatio : 0));
  const proportional = Math.round(effBudget * ratio);
  return {
    amount: Math.min(effBudget, Math.max(paid, proportional)),
    isAutoDerived: true,
  };
}

/**
 * Determines the planned closing month (YYYY-MM) for a project based on its latest payment stage
 * or Gantt work stage end date.
 */
export function getProjectPlannedCloseMonth(project: Project): string {
  const dates: string[] = [];
  for (const ps of project.paymentStages ?? []) {
    if (ps.dueDate) dates.push(ps.dueDate);
  }
  for (const ws of project.workStages ?? []) {
    if (ws.planEnd) dates.push(ws.planEnd);
  }
  if (dates.length === 0) {
    return (project.startDate || getTodayIso()).slice(0, 7);
  }
  dates.sort();
  return dates[dates.length - 1].slice(0, 7);
}

/**
 * Calculates monthly salary allocations for a specific project across all months
 * from the studio worklog journal.
 */
export function calculateProjectSalaryAllocations(
  data: AppData,
  projectId: string
): SalaryAllocationDetail[] {
  const team = data.team ?? [];
  const worklogs = data.worklogs ?? [];
  const salariedMembers = team.filter((m) => m.paymentType === 'salary' && m.monthlySalary > 0);
  const memberMap = new Map(salariedMembers.map((m) => [m.id, m]));

  const totalByMonthMember = new Map<string, number>();
  const projectByMonthMember = new Map<string, number>();

  for (const entry of worklogs) {
    const member = memberMap.get(entry.memberId);
    if (!member) continue;
    const key = `${entry.month}::${entry.memberId}`;
    const vol = member.allocationBasis === 'area' ? entry.areaSqm : entry.hours;
    if (vol <= 0) continue;

    totalByMonthMember.set(key, (totalByMonthMember.get(key) || 0) + vol);
    if (entry.projectId === projectId) {
      projectByMonthMember.set(key, (projectByMonthMember.get(key) || 0) + vol);
    }
  }

  const results: SalaryAllocationDetail[] = [];

  for (const [key, projectVol] of projectByMonthMember.entries()) {
    const [month, memberId] = key.split('::');
    const member = memberMap.get(memberId);
    if (!member) continue;

    const totalVol = totalByMonthMember.get(key) || 0;
    if (totalVol <= 0) continue;

    const ratio = projectVol / totalVol;
    const allocatedAmount = member.monthlySalary * ratio;

    results.push({
      month,
      memberId,
      memberRole: member.roleTitle,
      memberCode: member.code,
      costGroup: member.costGroup,
      monthlySalary: member.monthlySalary,
      basis: member.allocationBasis,
      projectVolume: projectVol,
      totalMonthVolume: totalVol,
      sharePercent: ratio * 100,
      allocatedAmount,
    });
  }

  return results.sort((a, b) => b.month.localeCompare(a.month) || b.allocatedAmount - a.allocatedAmount);
}

export function calculateProjectFinance(data: AppData, project: Project): ProjectFinanceSummary {
  const paymentStages = Array.isArray(project.paymentStages) ? project.paymentStages : [];
  const contractTotal = paymentStages.reduce((acc, s) => acc + (Number(s.amount) || 0), 0);
  const paidTotal = paymentStages
    .filter((s) => s.isPaid)
    .reduce((acc, s) => acc + (Number(s.amount) || 0), 0);
  const remainingTotal = Math.max(0, contractTotal - paidTotal);
  const paidRatio = contractTotal > 0 ? Math.min(1, paidTotal / contractTotal) : 0;
  const paidPercent = contractTotal > 0 ? Math.round((paidTotal / contractTotal) * 100) : 0;

  // 1. Journal-based salary allocations
  const salaryAllocations = calculateProjectSalaryAllocations(data, project.id);
  let allocatedSalaryTotal = salaryAllocations.reduce((acc, item) => acc + item.allocatedAmount, 0);

  const memberMap = new Map((data.team ?? []).map((m) => [m.id, m]));

  // 2. Journal-based piecework costs
  const projectWorklogs = (data.worklogs ?? []).filter((w) => w.projectId === project.id);
  const groupTotals = new Map<CostRoleGroup, number>();
  let pieceworkTotal = 0;

  for (const alloc of salaryAllocations) {
    groupTotals.set(alloc.costGroup, (groupTotals.get(alloc.costGroup) || 0) + alloc.allocatedAmount);
  }

  for (const wl of projectWorklogs) {
    const member = memberMap.get(wl.memberId);
    const amt = Number(wl.pieceworkAmount) || 0;
    if (amt > 0) {
      pieceworkTotal += amt;
      const group: CostRoleGroup = member?.costGroup || 'Прочие роли';
      groupTotals.set(group, (groupTotals.get(group) || 0) + amt);
    }
  }

  // 3. Journal-based direct expenses
  const projectExpenses = (data.expenses ?? []).filter((e) => e.projectId === project.id);
  let directExpensesTotal = projectExpenses.reduce((acc, e) => acc + (Number(e.amount) || 0), 0);

  if (directExpensesTotal > 0) {
    groupTotals.set(
      'Печать и логистика',
      (groupTotals.get('Печать и логистика') || 0) + directExpensesTotal
    );
  }

  // 4. Project-level Cost Lines (Full project plan `budgetAmount` vs `payableNowAmount` vs `paidAmount`)
  let costLinesPaidTotal = 0;
  let costLinesPayableNowTotal = 0;
  const costLines = Array.isArray(project.costLines) ? project.costLines : [];
  for (const line of costLines) {
    const effBudget = getCostLineEffectiveBudget(line);
    const paid = Math.min(effBudget, Math.max(0, Number(line.paidAmount) || 0));
    const { amount: payableNow } = getCostLinePayableNow(line, paidRatio, project.status);

    costLinesPaidTotal += paid;
    costLinesPayableNowTotal += payableNow;

    const group = mapCostRoleToGroup(line.role);
    if (effBudget > 0) {
      groupTotals.set(group, (groupTotals.get(group) || 0) + effBudget);
    }

    if (line.payMode === 'overhead' || line.role === 'Бензин и печать альбомов') {
      directExpensesTotal += effBudget;
    } else if (line.payMode === 'salary') {
      allocatedSalaryTotal += effBudget;
    } else {
      pieceworkTotal += effBudget;
    }
  }

  // Journal worklogs & expenses are considered payable & paid upon entry
  const journalCostsTotal =
    salaryAllocations.reduce((a, i) => a + i.allocatedAmount, 0) +
    projectWorklogs.reduce((a, w) => a + (Number(w.pieceworkAmount) || 0), 0) +
    projectExpenses.reduce((a, e) => a + (Number(e.amount) || 0), 0);

  const fotTotal = allocatedSalaryTotal + pieceworkTotal;
  const totalCosts = fotTotal + directExpensesTotal;
  const payableNowCosts = Math.min(totalCosts, costLinesPayableNowTotal + journalCostsTotal);
  const futurePlannedCosts = Math.max(0, totalCosts - payableNowCosts);

  const totalCostsPaid = costLinesPaidTotal + journalCostsTotal;
  const totalCostsRemaining = Math.max(0, totalCosts - totalCostsPaid);
  const remainingPayableNow = Math.max(0, payableNowCosts - totalCostsPaid);

  const actualCashBalance = paidTotal - totalCostsPaid;
  // Operative cash balance compares received client money ONLY against payable-now obligations (not future months' work)
  const netBalanceFromPaid = paidTotal - payableNowCosts;

  const projectedMarginAmount = contractTotal - totalCosts;
  const projectedMarginPercent =
    contractTotal > 0 ? (projectedMarginAmount / contractTotal) * 100 : 0;
  const fotPercentOfContract = contractTotal > 0 ? (fotTotal / contractTotal) * 100 : 0;
  const fotLimitPercent = project.fotLimitPercent || data.settings?.defaultFotLimitPercent || 45;
  const maxFotBudgetAllowed = Math.round(contractTotal * (fotLimitPercent / 100));
  const fotHeadroomAmount = maxFotBudgetAllowed - fotTotal;

  const orderedGroups: CostRoleGroup[] = [
    'Дизайнер',
    'Визуализатор',
    'Чертёжник',
    'Замеры',
    'Комплектатор',
    'Руководитель проекта',
    'Печать и логистика',
    'Прочие роли',
  ];

  const costBreakdown: CostBreakdownItem[] = orderedGroups
    .map((group) => {
      const amount = groupTotals.get(group) || 0;
      return {
        group,
        amount,
        percent: totalCosts > 0 ? (amount / totalCosts) * 100 : 0,
      };
    })
    .filter((item) => item.amount > 0)
    .sort((a, b) => b.amount - a.amount);

  return {
    contractTotal,
    paidTotal,
    remainingTotal,
    paidPercent,
    allocatedSalaryTotal,
    pieceworkTotal,
    fotTotal,
    directExpensesTotal,
    totalCosts,
    payableNowCosts,
    futurePlannedCosts,
    totalCostsPaid,
    totalCostsRemaining,
    remainingPayableNow,
    actualCashBalance,
    netBalanceFromPaid,
    projectedMarginAmount,
    projectedMarginPercent,
    fotPercentOfContract,
    fotLimitPercent,
    maxFotBudgetAllowed,
    fotHeadroomAmount,
    isOverFotLimit: contractTotal > 0 && fotPercentOfContract > fotLimitPercent,
    isNegativeMargin: projectedMarginAmount < 0,
    // Strictly based on payable-now obligations so paid Stage 1 + future Stage 2/3 work never triggers a false cash gap
    isCashNegative: netBalanceFromPaid < 0,
    salaryAllocations,
    costBreakdown,
  };
}

/**
 * Aggregates workload for each specialist working across 1 or more studio projects,
 * giving each project's exact share and the specialist's total studio load.
 */
export function calculateSpecialistWorkload(
  projects: Project[]
): Record<string, SpecialistStudioWorkload> {
  const byKey = new Map<
    string,
    {
      displayName: string;
      projects: Map<
        string,
        {
          projectId: string;
          projectName: string;
          projectStatus: Project['status'];
          roles: Set<ProjectCostRole>;
          budgetAmount: number;
          payableNowAmount: number;
          paidAmount: number;
        }
      >;
    }
  >();

  for (const project of projects ?? []) {
    const stages = Array.isArray(project.paymentStages) ? project.paymentStages : [];
    const contractTotal = stages.reduce((acc, s) => acc + (Number(s.amount) || 0), 0);
    const paidTotal = stages
      .filter((s) => s.isPaid)
      .reduce((acc, s) => acc + (Number(s.amount) || 0), 0);
    const paidRatio = contractTotal > 0 ? Math.min(1, paidTotal / contractTotal) : 0;

    for (const line of project.costLines ?? []) {
      if (line.payMode === 'overhead' || line.role === 'Бензин и печать альбомов') continue;
      const rawName = (line.assigneeName || '').trim();
      if (!rawName) continue;
      const key = rawName.toLowerCase();

      const effBudget = getCostLineEffectiveBudget(line);
      const { amount: payableNow } = getCostLinePayableNow(line, paidRatio, project.status);
      const paid = Math.min(effBudget, Math.max(0, Math.round(Number(line.paidAmount) || 0)));

      let entry = byKey.get(key);
      if (!entry) {
        entry = { displayName: rawName, projects: new Map() };
        byKey.set(key, entry);
      }

      let projEntry = entry.projects.get(project.id);
      if (!projEntry) {
        projEntry = {
          projectId: project.id,
          projectName: project.name,
          projectStatus: project.status,
          roles: new Set<ProjectCostRole>(),
          budgetAmount: 0,
          payableNowAmount: 0,
          paidAmount: 0,
        };
        entry.projects.set(project.id, projEntry);
      }

      projEntry.roles.add(line.role);
      projEntry.budgetAmount += effBudget;
      projEntry.payableNowAmount += payableNow;
      projEntry.paidAmount += paid;
    }
  }

  const result: Record<string, SpecialistStudioWorkload> = {};
  for (const [key, entry] of byKey.entries()) {
    let totalBudget = 0;
    let totalPayableNow = 0;
    let totalPaid = 0;

    for (const p of entry.projects.values()) {
      totalBudget += p.budgetAmount;
      totalPayableNow += p.payableNowAmount;
      totalPaid += p.paidAmount;
    }

    const projectShares: SpecialistProjectShare[] = Array.from(entry.projects.values())
      .map((p) => ({
        projectId: p.projectId,
        projectName: p.projectName,
        projectStatus: p.projectStatus,
        roles: Array.from(p.roles),
        budgetAmount: p.budgetAmount,
        payableNowAmount: p.payableNowAmount,
        paidAmount: p.paidAmount,
        remainingAmount: Math.max(0, p.budgetAmount - p.paidAmount),
        shareOfSpecialistPercent:
          totalBudget > 0 ? Math.round((p.budgetAmount / totalBudget) * 100) : 0,
      }))
      .sort((a, b) => b.budgetAmount - a.budgetAmount);

    result[key] = {
      key,
      displayName: entry.displayName,
      projectsCount: projectShares.length,
      totalBudget,
      totalPayableNow,
      totalPaid,
      totalRemaining: Math.max(0, totalBudget - totalPaid),
      projects: projectShares,
    };
  }

  return result;
}

/**
 * Calculates studio cash-on-hand today, monthly debit/credit breakdown,
 * and projected clean ("bare") balance for a selected month after paying all remaining salaries
 * on objects scheduled to close in that month.
 */
export function calculateStudioCashflow(
  data: AppData,
  selectedMonth: string
): StudioCashflowSummary {
  const initialCashBalance = Math.round(Number(data.settings?.initialCashBalance) || 0);
  const monthKey = selectedMonth || getCurrentMonthIso();
  const projects = data.projects ?? [];
  const expenses = data.expenses ?? [];
  const worklogs = data.worklogs ?? [];
  const studioExpenses = data.studioExpenses ?? [];

  let totalClientInflowPaid = 0;
  let totalProjectPayoutsPaid = 0;
  let totalStudioExpensesPaid = 0;
  let totalPayableNowUnpaid = 0;

  let monthlyDebitPaid = 0;
  let monthlyDebitPlanned = 0;
  let monthlyCreditPaid = 0;
  let monthlyCreditPlannedStudio = 0;
  const monthlyOperations: MonthlyCashflowOperation[] = [];

  let forecastExpectedInflows = 0;
  let forecastClosingSalaries = 0;
  const closingProjects: ClosingProjectForecastItem[] = [];

  for (const project of projects) {
    const fin = calculateProjectFinance(data, project);
    totalClientInflowPaid += fin.paidTotal;
    totalPayableNowUnpaid += fin.remainingPayableNow;

    const plannedCloseMonth = getProjectPlannedCloseMonth(project);
    let projectExpectedMonthInflow = 0;

    // 1. Client payment stages (Debit)
    for (const ps of project.paymentStages ?? []) {
      const amt = Math.max(0, Math.round(Number(ps.amount) || 0));
      if (amt <= 0) continue;

      if (ps.isPaid) {
        const effectiveDate = ps.paidDate || ps.dueDate || project.startDate || '';
        if (effectiveDate.startsWith(monthKey)) {
          monthlyDebitPaid += amt;
          monthlyOperations.push({
            id: `op_ps_${ps.id}`,
            date: effectiveDate,
            type: 'debit',
            source: project.name,
            title: ps.title,
            amount: amt,
          });
        }
      } else if (project.status !== 'Заморожен' && ps.dueDate && ps.dueDate.startsWith(monthKey)) {
        monthlyDebitPlanned += amt;
        projectExpectedMonthInflow += amt;
      }
    }

    // 2. Project cost lines actual payouts (Credit) & remaining closing salaries
    let projectClosingSalaries = 0;
    const isClosingInSelectedMonth =
      project.status !== 'Заморожен' &&
      project.status !== 'Сдан' &&
      (plannedCloseMonth === monthKey ||
        (projectExpectedMonthInflow > 0 &&
          (project.paymentStages ?? []).some(
            (ps, idx, arr) =>
              idx === arr.length - 1 && !ps.isPaid && ps.dueDate?.startsWith(monthKey)
          )));

    for (const line of project.costLines ?? []) {
      const effBudget = getCostLineEffectiveBudget(line);
      const paid = Math.min(effBudget, Math.max(0, Math.round(Number(line.paidAmount) || 0)));
      const remaining = Math.max(0, effBudget - paid);

      if (paid > 0) {
        totalProjectPayoutsPaid += paid;
        const payDate = line.paidDate || project.startDate || '';
        if (payDate.startsWith(monthKey)) {
          monthlyCreditPaid += paid;
          monthlyOperations.push({
            id: `op_cl_${line.id}`,
            date: payDate,
            type: 'credit',
            source: project.name,
            title: `${line.role} (${line.assigneeName})`,
            amount: paid,
          });
        }
      }

      if (remaining > 0 && project.status !== 'Заморожен') {
        const scheduledThisMonth = Boolean(line.plannedPayDate?.startsWith(monthKey));
        if (isClosingInSelectedMonth || scheduledThisMonth) {
          projectClosingSalaries += remaining;
        }
      }
    }

    if (projectExpectedMonthInflow > 0 || projectClosingSalaries > 0) {
      forecastExpectedInflows += projectExpectedMonthInflow;
      forecastClosingSalaries += projectClosingSalaries;
      closingProjects.push({
        projectId: project.id,
        projectName: project.name,
        expectedClientInflow: projectExpectedMonthInflow,
        remainingSalariesToPay: projectClosingSalaries,
        plannedCloseMonth,
      });
    }
  }

  // 3. Direct project expenses (checks)
  const projectMap = new Map(projects.map((p) => [p.id, p]));
  for (const exp of expenses) {
    const amt = Math.max(0, Math.round(Number(exp.amount) || 0));
    if (amt <= 0) continue;
    totalProjectPayoutsPaid += amt;
    if (exp.date && exp.date.startsWith(monthKey)) {
      monthlyCreditPaid += amt;
      monthlyOperations.push({
        id: `op_exp_${exp.id}`,
        date: exp.date,
        type: 'credit',
        source: projectMap.get(exp.projectId)?.name || 'Объект',
        title: `${exp.category}${exp.comment ? ` · ${exp.comment}` : ''}`,
        amount: amt,
      });
    }
  }

  // 4. Worklog piecework payouts
  for (const wl of worklogs) {
    const amt = Math.max(0, Math.round(Number(wl.pieceworkAmount) || 0));
    if (amt <= 0) continue;
    totalProjectPayoutsPaid += amt;
    const wlDate = wl.date || (wl.month ? `${wl.month}-01` : '');
    if (wlDate.startsWith(monthKey)) {
      monthlyCreditPaid += amt;
      monthlyOperations.push({
        id: `op_wl_${wl.id}`,
        date: wlDate,
        type: 'credit',
        source: projectMap.get(wl.projectId)?.name || 'Выработка',
        title: wl.comment || 'Сдельная выработка',
        amount: amt,
      });
    }
  }

  // 5. Studio-level overhead expenses (Прочие расходы студии: ЗП, налоги/пороги, офис, сервисы)
  for (const se of studioExpenses) {
    const amt = Math.max(0, Math.round(Number(se.amount) || 0));
    if (amt <= 0) continue;
    if (se.isPaid) {
      totalStudioExpensesPaid += amt;
      if (se.date && se.date.startsWith(monthKey)) {
        monthlyCreditPaid += amt;
        monthlyOperations.push({
          id: `op_se_${se.id}`,
          date: se.date,
          type: 'credit',
          source: se.category,
          title: se.title || se.category,
          amount: amt,
        });
      }
    } else if (se.date && se.date.startsWith(monthKey)) {
      monthlyCreditPlannedStudio += amt;
    }
  }

  monthlyOperations.sort((a, b) => b.date.localeCompare(a.date));

  const cashOnHandToday =
    initialCashBalance +
    totalClientInflowPaid -
    totalProjectPayoutsPaid -
    totalStudioExpensesPaid;

  const freeCashAfterPayableNow = cashOnHandToday - totalPayableNowUnpaid;
  const monthlyNetPaid = monthlyDebitPaid - monthlyCreditPaid;
  const forecastPlannedStudioExpenses = monthlyCreditPlannedStudio;
  const forecastBareBalance =
    cashOnHandToday +
    forecastExpectedInflows -
    forecastClosingSalaries -
    forecastPlannedStudioExpenses;

  return {
    initialCashBalance,
    totalClientInflowPaid,
    totalProjectPayoutsPaid,
    totalStudioExpensesPaid,
    cashOnHandToday,
    totalPayableNowUnpaid,
    freeCashAfterPayableNow,
    selectedMonth: monthKey,
    monthlyDebitPaid,
    monthlyDebitPlanned,
    monthlyCreditPaid,
    monthlyCreditPlannedStudio,
    monthlyNetPaid,
    monthlyOperations,
    forecastExpectedInflows,
    forecastClosingSalaries,
    forecastPlannedStudioExpenses,
    forecastBareBalance,
    closingProjects,
  };
}

export const CORE_COST_CATEGORIES: CostRoleGroup[] = [
  'Дизайнер',
  'Визуализатор',
  'Чертёжник',
  'Замеры',
  'Печать и логистика',
];

const DEFAULT_CATEGORY_WEIGHTS: Record<CostRoleGroup, number> = {
  Дизайнер: 0.34,
  Визуализатор: 0.28,
  Чертёжник: 0.24,
  Замеры: 0.06,
  Комплектатор: 0.0,
  'Печать и логистика': 0.08,
  'Руководитель проекта': 0,
  'Прочие роли': 0,
};

export function getPlannedCategoryBudgets(
  project: Project,
  contractTotal: number,
  defaultFotLimitPercent: number
): Record<CostRoleGroup, number> {
  const fotPct = (project.fotLimitPercent || defaultFotLimitPercent || 45) / 100;
  const totalPlannedCostBudget = Math.round(contractTotal * Math.min(0.85, fotPct + 0.04));

  const result: Record<CostRoleGroup, number> = {
    Дизайнер: 0,
    Визуализатор: 0,
    Чертёжник: 0,
    Замеры: 0,
    Комплектатор: 0,
    'Руководитель проекта': 0,
    'Печать и логистика': 0,
    'Прочие роли': 0,
  };

  for (const cat of Object.keys(result) as CostRoleGroup[]) {
    const custom = project.plannedCategoryBudgets?.[cat];
    if (typeof custom === 'number' && !Number.isNaN(custom)) {
      result[cat] = Math.max(0, custom);
    } else {
      result[cat] = Math.round(totalPlannedCostBudget * (DEFAULT_CATEGORY_WEIGHTS[cat] || 0));
    }
  }

  return result;
}

export interface StudioPulseSummary {
  totalContract: number;
  totalPaid: number;
  totalReceivables: number;
  totalCosts: number;
  totalPayableNowCosts: number;
  totalCostsPaid: number;
  totalAllocatedSalary: number;
  totalPiecework: number;
  totalDirectExpenses: number;
  totalStudioExpensesPaid: number;
  totalFot: number;
  cashBalance: number;
  totalMargin: number;
  averageMarginPercent: number;
  activeProjectsCount: number;
  pausedProjectsCount: number;
  riskProjectsCount: number;
  totalAreaSqm: number;
  monthlySalaryBurn: number;
  unallocatedCurrentMonthSalary: number;
  studioCostBreakdown: CostBreakdownItem[];
  risks: RiskItem[];
  projectFinances: Record<string, ProjectFinanceSummary>;
  projectRiskLevel: Record<string, 'ok' | 'warning' | 'critical'>;
  projectAtRisk: Record<string, boolean>;
  projectRiskReasons: Record<string, string[]>;
}

export function calculateStudioPulse(data: AppData): StudioPulseSummary {
  const today = getTodayIso();
  const currMonth = getCurrentMonthIso();
  const projects = data.projects ?? [];
  const team = data.team ?? [];
  const worklogs = data.worklogs ?? [];
  const studioExpenses = data.studioExpenses ?? [];

  let totalContract = 0;
  let totalPaid = 0;
  let totalReceivables = 0;
  let totalCosts = 0;
  let totalPayableNowCosts = 0;
  let totalCostsPaid = 0;
  let totalAllocatedSalary = 0;
  let totalPiecework = 0;
  let totalDirectExpenses = 0;
  let totalFot = 0;
  let activeProjectsCount = 0;
  let pausedProjectsCount = 0;
  let totalAreaSqm = 0;

  const projectFinances: Record<string, ProjectFinanceSummary> = {};
  const projectRiskLevel: Record<string, 'ok' | 'warning' | 'critical'> = {};
  const projectAtRisk: Record<string, boolean> = {};
  const projectRiskReasons: Record<string, string[]> = {};
  const studioGroupTotals = new Map<CostRoleGroup, number>();
  const risks: RiskItem[] = [];

  const elevateRisk = (projectId: string, level: 'warning' | 'critical') => {
    const curr = projectRiskLevel[projectId] || 'ok';
    if (curr === 'critical') return;
    if (level === 'critical' || curr === 'ok') {
      projectRiskLevel[projectId] = level;
    }
  };

  const flagProjectRisk = (projectId: string, reason: string) => {
    projectAtRisk[projectId] = true;
    if (!projectRiskReasons[projectId]) {
      projectRiskReasons[projectId] = [];
    }
    if (!projectRiskReasons[projectId].includes(reason)) {
      projectRiskReasons[projectId].push(reason);
    }
  };

  for (const project of projects) {
    const fin = calculateProjectFinance(data, project);
    projectFinances[project.id] = fin;
    projectRiskLevel[project.id] = 'ok';
    projectAtRisk[project.id] = false;
    projectRiskReasons[project.id] = [];

    totalContract += fin.contractTotal;
    totalPaid += fin.paidTotal;
    totalReceivables += fin.remainingTotal;
    totalCosts += fin.totalCosts;
    totalPayableNowCosts += fin.payableNowCosts;
    totalCostsPaid += fin.totalCostsPaid;
    totalAllocatedSalary += fin.allocatedSalaryTotal;
    totalPiecework += fin.pieceworkTotal;
    totalDirectExpenses += fin.directExpensesTotal;
    totalFot += fin.fotTotal;
    totalAreaSqm += Number(project.areaSqm) || 0;

    for (const item of fin.costBreakdown) {
      studioGroupTotals.set(item.group, (studioGroupTotals.get(item.group) || 0) + item.amount);
    }

    if (project.status === 'В работе') {
      activeProjectsCount += 1;
    } else if (project.status === 'На паузе' || project.status === 'Заморожен') {
      pausedProjectsCount += 1;
    }

    // Risk 1: Over FOT limit (по умолчанию 45%)
    if (fin.isOverFotLimit) {
      elevateRisk(project.id, 'critical');
      flagProjectRisk(project.id, `Перерасход ФОТ (${fin.fotPercentOfContract.toFixed(0)}%)`);
      risks.push({
        id: `risk_fot_${project.id}`,
        severity: 'critical',
        category: 'fot',
        projectId: project.id,
        title: `Превышен лимит ФОТ: ${project.name}`,
        detail: `ФОТ составляет ${fin.fotPercentOfContract.toFixed(1)}% от КП при ориентире ${fin.fotLimitPercent}% (${formatCurrency(fin.fotTotal)}).`,
      });
    }

    // Risk 2: Negative margin or REAL payable-now cash deficit (excludes future planned work)
    if (fin.isNegativeMargin) {
      elevateRisk(project.id, 'critical');
      flagProjectRisk(project.id, 'Уход в минус по бюджету');
      risks.push({
        id: `risk_margin_${project.id}`,
        severity: 'critical',
        category: 'margin',
        projectId: project.id,
        title: `Убыточный проект: ${project.name}`,
        detail: `Полный план затрат превышает сумму КП на ${formatCurrency(Math.abs(fin.projectedMarginAmount))}.`,
      });
    } else if (fin.isCashNegative && project.status !== 'Сдан') {
      elevateRisk(project.id, 'warning');
      flagProjectRisk(project.id, 'Кассовый разрыв');
      risks.push({
        id: `risk_cash_${project.id}`,
        severity: 'warning',
        category: 'salary',
        projectId: project.id,
        title: `Кассовый разрыв по проекту: ${project.name}`,
        detail: `Обязательства к оплате сейчас (${formatCurrency(fin.payableNowCosts)}) выше оплаченных клиентом этапов (${formatCurrency(fin.paidTotal)}).`,
      });
    }

    // Risk 3: Overdue unpaid payment stages
    const overduePayments = (project.paymentStages ?? []).filter(
      (s) => !s.isPaid && s.dueDate && s.dueDate < today && project.status !== 'Заморожен'
    );
    if (overduePayments.length > 0) {
      flagProjectRisk(
        project.id,
        overduePayments.length === 1
          ? 'Просрочка оплаты КП'
          : `Просрочка оплаты (${overduePayments.length} эт.)`
      );
    }
    for (const ps of overduePayments) {
      elevateRisk(project.id, 'warning');
      risks.push({
        id: `risk_pay_${ps.id}`,
        severity: 'warning',
        category: 'payment',
        projectId: project.id,
        title: `Просрочка оплаты: ${project.name}`,
        detail: `${ps.title} (${formatCurrency(ps.amount)}) — плановый срок ${formatDate(ps.dueDate)}.`,
      });
    }

    // Risk 4: Overdue or studio-delayed work stages
    const overdueTasks = (project.workStages ?? []).filter(
      (ws) =>
        ws.progress < 100 &&
        project.status === 'В работе' &&
        ((ws.planEnd && ws.planEnd < today) || ws.delayReason === 'studio' || ws.delayReason === 'client')
    );
    if (overdueTasks.length > 0) {
      const studioDelays = overdueTasks.filter(
        (t) => t.delayReason === 'studio' || (t.delayReason === 'none' && t.planEnd && t.planEnd < today)
      ).length;
      if (studioDelays > 0) {
        flagProjectRisk(
          project.id,
          studioDelays === 1 ? 'Просрочка студии' : `Просрочка студии (${studioDelays})`
        );
      }
      elevateRisk(project.id, studioDelays > 0 ? 'critical' : 'warning');
      risks.push({
        id: `risk_task_${project.id}`,
        severity: studioDelays > 0 ? 'critical' : 'warning',
        category: 'deadline',
        projectId: project.id,
        title: `Сдвиг сроков (${overdueTasks.length}): ${project.name}`,
        detail: overdueTasks
          .slice(0, 2)
          .map(
            (t) =>
              `${t.title} (${
                t.delayReason === 'studio'
                  ? 'задержка студии'
                  : t.delayReason === 'client'
                  ? 'ждём ОС клиента'
                  : `план до ${formatShortDate(t.planEnd)}`
              })`
          )
          .join('; '),
      });
    }
  }

  // Risk 5: Salaried staff with zero allocation in current month
  const salariedMembers = team.filter((m) => m.paymentType === 'salary' && m.monthlySalary > 0);
  const monthlySalaryBurn = salariedMembers.reduce((acc, m) => acc + m.monthlySalary, 0);
  let unallocatedCurrentMonthSalary = 0;

  const hasSalariedCostLines = projects.some((p) =>
    (p.costLines || []).some((cl) => cl.payMode === 'salary')
  );

  if (projects.length > 0 && (worklogs.length > 0 || hasSalariedCostLines)) {
    for (const member of salariedMembers) {
      const loggedThisMonth = worklogs
        .filter((w) => w.memberId === member.id && w.month === currMonth)
        .reduce((acc, w) => acc + (member.allocationBasis === 'area' ? w.areaSqm : w.hours), 0);
      const assignedInCostLines = projects.some((p) =>
        (p.costLines || []).some((cl) => cl.memberId === member.id && cl.payMode === 'salary')
      );
      if (loggedThisMonth <= 0 && !assignedInCostLines) {
        unallocatedCurrentMonthSalary += member.monthlySalary;
        risks.push({
          id: `risk_idle_${member.id}_${currMonth}`,
          severity: 'warning',
          category: 'salary',
          title: `Нераспределённый оклад: ${member.roleTitle}`,
          detail: `За ${formatMonthLabel(currMonth)} не внесена выработка — оклад ${formatCurrency(member.monthlySalary)} идёт в прямой убыток студии.`,
        });
      }
    }
  }

  const totalStudioExpensesPaid = studioExpenses
    .filter((se) => se.isPaid)
    .reduce((acc, se) => acc + Math.max(0, Math.round(Number(se.amount) || 0)), 0);

  const orderedGroups: CostRoleGroup[] = [
    'Дизайнер',
    'Визуализатор',
    'Чертёжник',
    'Замеры',
    'Комплектатор',
    'Руководитель проекта',
    'Печать и логистика',
    'Прочие роли',
  ];

  const studioCostBreakdown: CostBreakdownItem[] = orderedGroups
    .map((group) => {
      const amount = studioGroupTotals.get(group) || 0;
      return {
        group,
        amount,
        percent: totalCosts > 0 ? (amount / totalCosts) * 100 : 0,
      };
    })
    .filter((item) => item.amount > 0)
    .sort((a, b) => b.amount - a.amount);

  const riskProjectsCount = Object.values(projectAtRisk).filter(Boolean).length;
  const initialCash = Math.round(Number(data.settings?.initialCashBalance) || 0);
  // Real studio cash balance: initial cash + received client payments − actual payouts − studio overhead
  const cashBalance = initialCash + totalPaid - totalCostsPaid - totalStudioExpensesPaid;
  const totalOutflow = totalCosts + unallocatedCurrentMonthSalary;
  const totalMargin = totalContract - totalOutflow;
  const averageMarginPercent = totalContract > 0 ? (totalMargin / totalContract) * 100 : 0;

  return {
    totalContract,
    totalPaid,
    totalReceivables,
    totalCosts,
    totalPayableNowCosts,
    totalCostsPaid,
    totalAllocatedSalary,
    totalPiecework,
    totalDirectExpenses,
    totalStudioExpensesPaid,
    totalFot,
    cashBalance,
    totalMargin,
    averageMarginPercent,
    activeProjectsCount,
    pausedProjectsCount,
    riskProjectsCount,
    totalAreaSqm,
    monthlySalaryBurn,
    unallocatedCurrentMonthSalary,
    studioCostBreakdown,
    risks,
    projectFinances,
    projectRiskLevel,
    projectAtRisk,
    projectRiskReasons,
  };
}
