import React, { useMemo, useState } from 'react';
import { Pencil, Plus, Trash2, X } from 'lucide-react';
import { createId } from '../data/demoData';
import {
  AppData,
  DirectExpense,
  ExpenseCategory,
  RolePermissions,
  StudioExpense,
  StudioExpenseCategory,
  WorklogEntry,
} from '../types';
import {
  formatCurrency,
  formatDate,
  formatMonthLabel,
  formatNumber,
  getCurrentMonthIso,
  getTodayIso,
} from '../utils/calculations';
import { FULL_OWNER_PERMISSIONS } from '../utils/rolesAndBrand';

interface WorklogSectionProps {
  data: AppData;
  fixedProjectId?: string;
  permissions?: RolePermissions;
  onAddWorklog: (entry: WorklogEntry) => void;
  onUpdateWorklog: (entry: WorklogEntry) => void;
  onDeleteWorklog: (id: string) => void;
  onAddExpense: (expense: DirectExpense) => void;
  onUpdateExpense: (expense: DirectExpense) => void;
  onDeleteExpense: (id: string) => void;
  onAddStudioExpense?: (expense: StudioExpense) => void;
  onUpdateStudioExpense?: (expense: StudioExpense) => void;
  onDeleteStudioExpense?: (id: string) => void;
}

const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'Печать и альбомы',
  'Выкрасы и образцы',
  'Бензин и логистика',
  'Прочие расходы',
];

const STUDIO_EXPENSE_CATEGORIES: StudioExpenseCategory[] = [
  'Зарплаты и оклады',
  'Налоги и пороги',
  'Аренда и офис',
  'Сервисы и ПО',
  'Маркетинг',
  'Прочие расходы студии',
];

export const WorklogSection: React.FC<WorklogSectionProps> = ({
  data,
  fixedProjectId,
  permissions = FULL_OWNER_PERMISSIONS,
  onAddWorklog,
  onUpdateWorklog,
  onDeleteWorklog,
  onAddExpense,
  onUpdateExpense,
  onDeleteExpense,
  onAddStudioExpense,
  onUpdateStudioExpense,
  onDeleteStudioExpense,
}) => {
  const isReadOnly = permissions.readOnlyMode;
  const canEditWorklog =
    (permissions.canEditProjects || permissions.canManagePayroll) && !isReadOnly;
  const canViewProjectFinances =
    permissions.canViewProjectFinances ||
    permissions.canManagePayroll ||
    permissions.canManageCashAndPayments;
  const canEditExpenses =
    (permissions.canManageCashAndPayments || permissions.canManagePayroll) && !isReadOnly;
  const canViewStudioCash =
    permissions.canViewStudioCashAndAnalytics || permissions.canManageCashAndPayments;
  const canEditStudioExpenses = permissions.canManageCashAndPayments && !isReadOnly;

  const [subTab, setSubTab] = useState<'worklog' | 'expenses' | 'studioExpenses'>('worklog');
  const effectiveSubTab: 'worklog' | 'expenses' | 'studioExpenses' =
    subTab === 'studioExpenses' && !canViewStudioCash
      ? canViewProjectFinances
        ? 'expenses'
        : 'worklog'
      : subTab === 'expenses' && !canViewProjectFinances
      ? 'worklog'
      : subTab;
  const [filterProjectId, setFilterProjectId] = useState<string>(fixedProjectId || 'all');
  const [filterMonth, setFilterMonth] = useState<string>('all');

  // Worklog Form State
  const [showWorklogForm, setShowWorklogForm] = useState(false);
  const [editingWlId, setEditingWlId] = useState<string | null>(null);
  const [wlProjectId, setWlProjectId] = useState(fixedProjectId || data.projects[0]?.id || '');
  const [wlMemberId, setWlMemberId] = useState(data.team[0]?.id || '');
  const [wlMonth, setWlMonth] = useState(getCurrentMonthIso());
  const [wlDate, setWlDate] = useState(getTodayIso());
  const [wlArea, setWlArea] = useState('');
  const [wlHours, setWlHours] = useState('');
  const [wlPiecework, setWlPiecework] = useState('');
  const [wlComment, setWlComment] = useState('');

  // Project Direct Expense Form State
  const [showExpenseForm, setShowExpenseForm] = useState(false);
  const [editingExpId, setEditingExpId] = useState<string | null>(null);
  const [expProjectId, setExpProjectId] = useState(fixedProjectId || data.projects[0]?.id || '');
  const [expDate, setExpDate] = useState(getTodayIso());
  const [expCategory, setExpCategory] = useState<ExpenseCategory>('Печать и альбомы');
  const [expAmount, setExpAmount] = useState('');
  const [expComment, setExpComment] = useState('');

  // Studio-Level Expense Form State
  const [showStudioExpForm, setShowStudioExpForm] = useState(false);
  const [editingStudioExpId, setEditingStudioExpId] = useState<string | null>(null);
  const [seDate, setSeDate] = useState(getTodayIso());
  const [seCategory, setSeCategory] = useState<StudioExpenseCategory>('Налоги и пороги');
  const [seTitle, setSeTitle] = useState('');
  const [seAmount, setSeAmount] = useState('');
  const [seIsPaid, setSeIsPaid] = useState(true);
  const [seComment, setSeComment] = useState('');

  const projectMap = useMemo(() => new Map(data.projects.map((p) => [p.id, p])), [data.projects]);
  const memberMap = useMemo(() => new Map(data.team.map((m) => [m.id, m])), [data.team]);

  const activeProjectFilter = fixedProjectId || filterProjectId;
  const studioExpensesList = useMemo(
    () => (Array.isArray(data.studioExpenses) ? data.studioExpenses : []),
    [data.studioExpenses]
  );

  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    data.worklogs.forEach((w) => w.month && set.add(w.month));
    data.expenses.forEach((e) => e.date && set.add(e.date.slice(0, 7)));
    studioExpensesList.forEach((se) => se.date && set.add(se.date.slice(0, 7)));
    set.add(getCurrentMonthIso());
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [data.worklogs, data.expenses, studioExpensesList]);

  const filteredWorklogs = useMemo(() => {
    return data.worklogs
      .filter((w) => {
        if (activeProjectFilter !== 'all' && w.projectId !== activeProjectFilter) return false;
        if (filterMonth !== 'all' && w.month !== filterMonth) return false;
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [data.worklogs, activeProjectFilter, filterMonth]);

  const filteredExpenses = useMemo(() => {
    return data.expenses
      .filter((e) => {
        if (activeProjectFilter !== 'all' && e.projectId !== activeProjectFilter) return false;
        if (filterMonth !== 'all' && !e.date.startsWith(filterMonth)) return false;
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [data.expenses, activeProjectFilter, filterMonth]);

  const filteredStudioExpenses = useMemo(() => {
    return studioExpensesList
      .filter((se) => {
        if (filterMonth !== 'all' && !(se.date || '').startsWith(filterMonth)) return false;
        return true;
      })
      .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  }, [studioExpensesList, filterMonth]);

  const selectedMember = memberMap.get(wlMemberId);

  const openNewWorklog = () => {
    setEditingWlId(null);
    setWlProjectId(fixedProjectId || data.projects[0]?.id || '');
    setWlMemberId(data.team[0]?.id || '');
    setWlMonth(getCurrentMonthIso());
    setWlDate(getTodayIso());
    setWlArea('');
    setWlHours('');
    setWlPiecework('');
    setWlComment('');
    setShowWorklogForm(true);
  };

  const startEditWorklog = (entry: WorklogEntry) => {
    setEditingWlId(entry.id);
    setWlProjectId(entry.projectId);
    setWlMemberId(entry.memberId);
    setWlMonth(entry.month);
    setWlDate(entry.date);
    setWlArea(String(entry.areaSqm || ''));
    setWlHours(String(entry.hours || ''));
    setWlPiecework(String(entry.pieceworkAmount || ''));
    setWlComment(entry.comment);
    setShowWorklogForm(true);
  };

  const handleMemberOrAreaChange = (nextMemberId: string, nextAreaStr: string) => {
    setWlMemberId(nextMemberId);
    setWlArea(nextAreaStr);
    const m = memberMap.get(nextMemberId);
    if (m && m.paymentType === 'piecework' && !editingWlId) {
      const numArea = Number(nextAreaStr) || 0;
      if (m.pieceworkUnit === 'м²' && numArea > 0) {
        setWlPiecework(String(Math.round(numArea * m.pieceworkRate)));
      } else if (m.pieceworkUnit !== 'м²' && m.pieceworkRate > 0) {
        setWlPiecework(String(m.pieceworkRate));
      }
    }
  };

  const submitWorklog = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditWorklog || !wlProjectId || !wlMemberId) return;

    const entry: WorklogEntry = {
      id: editingWlId || createId('wl'),
      projectId: wlProjectId,
      memberId: wlMemberId,
      month: wlMonth || getCurrentMonthIso(),
      date: wlDate || getTodayIso(),
      areaSqm: Math.max(0, Number(wlArea) || 0),
      hours: Math.max(0, Number(wlHours) || 0),
      pieceworkAmount: canViewProjectFinances ? Math.max(0, Number(wlPiecework) || 0) : 0,
      comment: wlComment.trim(),
    };

    if (editingWlId) {
      onUpdateWorklog(entry);
    } else {
      onAddWorklog(entry);
    }
    setShowWorklogForm(false);
    setEditingWlId(null);
  };

  const openNewExpense = () => {
    if (!canEditExpenses) return;
    setEditingExpId(null);
    setExpProjectId(fixedProjectId || data.projects[0]?.id || '');
    setExpDate(getTodayIso());
    setExpCategory('Печать и альбомы');
    setExpAmount('');
    setExpComment('');
    setShowExpenseForm(true);
  };

  const startEditExpense = (exp: DirectExpense) => {
    if (!canEditExpenses) return;
    setEditingExpId(exp.id);
    setExpProjectId(exp.projectId);
    setExpDate(exp.date);
    setExpCategory(exp.category);
    setExpAmount(String(exp.amount || ''));
    setExpComment(exp.comment);
    setShowExpenseForm(true);
  };

  const submitExpense = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditExpenses || !expProjectId) return;
    const expense: DirectExpense = {
      id: editingExpId || createId('exp'),
      projectId: expProjectId,
      date: expDate || getTodayIso(),
      category: expCategory,
      amount: Math.max(0, Number(expAmount) || 0),
      comment: expComment.trim(),
    };
    if (editingExpId) {
      onUpdateExpense(expense);
    } else {
      onAddExpense(expense);
    }
    setShowExpenseForm(false);
    setEditingExpId(null);
  };

  const openNewStudioExpense = () => {
    if (!canEditStudioExpenses) return;
    setEditingStudioExpId(null);
    setSeDate(getTodayIso());
    setSeCategory('Налоги и пороги');
    setSeTitle('');
    setSeAmount('');
    setSeIsPaid(true);
    setSeComment('');
    setShowStudioExpForm(true);
  };

  const startEditStudioExpense = (se: StudioExpense) => {
    if (!canEditStudioExpenses) return;
    setEditingStudioExpId(se.id);
    setSeDate(se.date || getTodayIso());
    setSeCategory(se.category);
    setSeTitle(se.title);
    setSeAmount(String(se.amount || ''));
    setSeIsPaid(se.isPaid);
    setSeComment(se.comment || '');
    setShowStudioExpForm(true);
  };

  const submitStudioExpense = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditStudioExpenses) return;
    const parsedAmount = Math.max(0, Math.round(Number(seAmount) || 0));
    if (parsedAmount <= 0) return;

    const item: StudioExpense = {
      id: editingStudioExpId || createId('sexp'),
      date: seDate || getTodayIso(),
      category: seCategory,
      title: seTitle.trim() || seCategory,
      amount: parsedAmount,
      isPaid: seIsPaid,
      comment: seComment.trim() || undefined,
    };

    if (editingStudioExpId) {
      onUpdateStudioExpense?.(item);
    } else {
      onAddStudioExpense?.(item);
    }
    setShowStudioExpForm(false);
    setEditingStudioExpId(null);
  };

  const totalPieceworkShown = filteredWorklogs.reduce((acc, w) => acc + (w.pieceworkAmount || 0), 0);
  const totalExpensesShown = filteredExpenses.reduce((acc, e) => acc + (e.amount || 0), 0);
  const totalStudioPaidShown = filteredStudioExpenses
    .filter((se) => se.isPaid)
    .reduce((acc, se) => acc + (se.amount || 0), 0);
  const totalStudioPlannedShown = filteredStudioExpenses
    .filter((se) => !se.isPaid)
    .reduce((acc, se) => acc + (se.amount || 0), 0);

  return (
    <section aria-label="Журнал выработки и расходов" className="space-y-5">
      {!fixedProjectId && (
        <div className="border-b border-[#C5E6EC] pb-5">
          <div className="text-xs font-medium text-[#4C6D7C]">
            Учёт м² и часов, прямых чеков по объектам и общих расходов студии (ЗП, налоги/пороги, офис, сервисы)
          </div>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-[#0F2936] sm:text-3xl">
            Журнал выработки и расходов
          </h1>
        </div>
      )}

      {/* Controls Bar */}
      <div className="flex flex-col justify-between gap-3 md:flex-row md:items-center">
        <div className="flex flex-wrap items-center gap-1 self-start rounded-full border border-[#C5E6EC] bg-white/85 p-1 shadow-xs">
          <button
            type="button"
            onClick={() => setSubTab('worklog')}
            className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-all whitespace-nowrap ${
              effectiveSubTab === 'worklog' ? 'btn-pulse' : 'text-[#4C6D7C] hover:text-[#0F2936]'
            }`}
          >
            Выработка команды ({filteredWorklogs.length})
          </button>
          {canViewProjectFinances && (
            <button
              type="button"
              onClick={() => setSubTab('expenses')}
              className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-all whitespace-nowrap ${
                effectiveSubTab === 'expenses' ? 'btn-pulse' : 'text-[#4C6D7C] hover:text-[#0F2936]'
              }`}
            >
              Прямые чеки ({filteredExpenses.length})
            </button>
          )}
          {!fixedProjectId && onAddStudioExpense && canViewStudioCash && (
            <button
              type="button"
              onClick={() => setSubTab('studioExpenses')}
              className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-all whitespace-nowrap ${
                effectiveSubTab === 'studioExpenses'
                  ? 'btn-pulse'
                  : 'text-[#4C6D7C] hover:text-[#0F2936]'
              }`}
            >
              Прочие расходы студии ({filteredStudioExpenses.length})
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!fixedProjectId && effectiveSubTab !== 'studioExpenses' && (
            <select
              value={filterProjectId}
              onChange={(e) => setFilterProjectId(e.target.value)}
              className="h-9 rounded-full border border-[#B5DFE8] bg-white/90 px-4 text-xs font-medium text-[#0F2936] focus:border-[#0284C9] focus:outline-none"
            >
              <option value="all">Все объекты</option>
              {data.projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          )}

          <select
            value={filterMonth}
            onChange={(e) => setFilterMonth(e.target.value)}
            className="h-9 rounded-full border border-[#B5DFE8] bg-white/90 px-4 text-xs font-medium text-[#0F2936] focus:border-[#0284C9] focus:outline-none"
          >
            <option value="all">Все месяцы</option>
            {availableMonths.map((m) => (
              <option key={m} value={m}>
                {formatMonthLabel(m)}
              </option>
            ))}
          </select>

          {effectiveSubTab === 'worklog' && canEditWorklog ? (
            <button
              type="button"
              disabled={data.projects.length === 0 || data.team.length === 0}
              onClick={openNewWorklog}
              className="btn-pulse flex h-9 items-center gap-1.5 rounded-full px-4 text-xs font-semibold disabled:opacity-40 whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              Внести выработку
            </button>
          ) : effectiveSubTab === 'expenses' && canEditExpenses ? (
            <button
              type="button"
              disabled={data.projects.length === 0}
              onClick={openNewExpense}
              className="btn-pulse flex h-9 items-center gap-1.5 rounded-full px-4 text-xs font-semibold disabled:opacity-40 whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              Добавить чек
            </button>
          ) : effectiveSubTab === 'studioExpenses' && canEditStudioExpenses ? (
            <button
              type="button"
              onClick={openNewStudioExpense}
              className="btn-pulse flex h-9 items-center gap-1.5 rounded-full px-4 text-xs font-semibold whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              Добавить расход студии
            </button>
          ) : null}
        </div>
      </div>

      {/* Add / Edit Worklog Form */}
      {effectiveSubTab === 'worklog' && showWorklogForm && canEditWorklog && (
        <form onSubmit={submitWorklog} className="bento-card p-5">
          <div className="flex items-center justify-between border-b border-[#DDF0F4] pb-3">
            <div className="text-sm font-bold text-[#0F2936]">
              {editingWlId ? 'Редактировать запись выработки' : 'Новая запись выработки / сделки'}
            </div>
            <button
              type="button"
              onClick={() => setShowWorklogForm(false)}
              className="flex h-7 w-7 items-center justify-center rounded-full text-[#4C6D7C] hover:bg-[#EEF8FA] hover:text-[#0F2936]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {!fixedProjectId && (
              <div>
                <label className="mb-1 block text-xs font-medium text-[#4C6D7C]">Объект *</label>
                <select
                  required
                  value={wlProjectId}
                  onChange={(e) => setWlProjectId(e.target.value)}
                  className="h-10 w-full rounded-xl border border-[#B5DFE8] bg-white px-3 text-xs text-[#0F2936] focus:border-[#0284C9] focus:outline-none"
                >
                  {data.projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-medium text-[#4C6D7C]">
                Сотрудник / роль *
              </label>
              <select
                required
                value={wlMemberId}
                onChange={(e) => handleMemberOrAreaChange(e.target.value, wlArea)}
                className="h-10 w-full rounded-xl border border-[#B5DFE8] bg-white px-3 text-xs text-[#0F2936] focus:border-[#0284C9] focus:outline-none"
              >
                {data.team.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.code} · {m.roleTitle} ({m.paymentType === 'salary' ? 'оклад' : 'сделка'})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#4C6D7C]">Месяц расчёта</label>
              <input
                type="month"
                required
                value={wlMonth}
                onChange={(e) => setWlMonth(e.target.value)}
                className="h-10 w-full rounded-xl border border-[#B5DFE8] bg-white px-3 font-mono text-xs text-[#0F2936] focus:border-[#0284C9] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#4C6D7C]">Дата записи</label>
              <input
                type="date"
                value={wlDate}
                onChange={(e) => setWlDate(e.target.value)}
                className="h-10 w-full rounded-xl border border-[#B5DFE8] bg-white px-3 font-mono text-xs text-[#0F2936] focus:border-[#0284C9] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#4C6D7C]">
                Отработано м²{' '}
                {selectedMember?.paymentType === 'salary' &&
                  selectedMember.allocationBasis === 'area' &&
                  '(база оклада)'}
              </label>
              <input
                type="number"
                min="0"
                step="0.5"
                value={wlArea}
                onChange={(e) => handleMemberOrAreaChange(wlMemberId, e.target.value)}
                placeholder="0"
                className="h-10 w-full rounded-xl border border-[#B5DFE8] bg-white px-3 font-mono text-xs tabular-nums text-[#0F2936] focus:border-[#0284C9] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#4C6D7C]">
                Отработано часов{' '}
                {selectedMember?.paymentType === 'salary' &&
                  selectedMember.allocationBasis === 'hours' &&
                  '(база оклада)'}
              </label>
              <input
                type="number"
                min="0"
                step="0.5"
                value={wlHours}
                onChange={(e) => setWlHours(e.target.value)}
                placeholder="0"
                className="h-10 w-full rounded-xl border border-[#B5DFE8] bg-white px-3 font-mono text-xs tabular-nums text-[#0F2936] focus:border-[#0284C9] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#4C6D7C]">
                Сдельное начисление, ₽
              </label>
              <input
                type="number"
                min="0"
                step="100"
                value={wlPiecework}
                onChange={(e) => setWlPiecework(e.target.value)}
                placeholder={selectedMember?.paymentType === 'salary' ? '0 (оклад)' : 'Сумма ₽'}
                className="h-10 w-full rounded-xl border border-[#B5DFE8] bg-white px-3 font-mono text-xs tabular-nums text-[#0F2936] focus:border-[#0284C9] focus:outline-none"
              />
            </div>

            <div className={fixedProjectId ? 'sm:col-span-2 lg:col-span-2' : 'sm:col-span-2 lg:col-span-1'}>
              <label className="mb-1 block text-xs font-medium text-[#4C6D7C]">Комментарий</label>
              <input
                type="text"
                value={wlComment}
                onChange={(e) => setWlComment(e.target.value)}
                placeholder="Какие помещения / этап выполнены"
                className="h-10 w-full rounded-xl border border-[#B5DFE8] bg-white px-3 text-xs text-[#0F2936] focus:border-[#0284C9] focus:outline-none"
              />
            </div>
          </div>

          <div className="mt-4 flex justify-end gap-2 border-t border-[#DDF0F4] pt-3">
            <button
              type="button"
              onClick={() => setShowWorklogForm(false)}
              className="min-h-[38px] rounded-full border border-[#B5DFE8] bg-white px-4 text-xs font-semibold text-[#0F2936] hover:border-[#0284C9] hover:text-[#0284C9]"
            >
              Отмена
            </button>
            <button
              type="submit"
              className="btn-pulse min-h-[38px] rounded-full px-5 text-xs font-semibold"
            >
              {editingWlId ? 'Сохранить' : 'Записать'}
            </button>
          </div>
        </form>
      )}

      {/* Add / Edit Direct Expense Form */}
      {effectiveSubTab === 'expenses' && showExpenseForm && canEditExpenses && (
        <form onSubmit={submitExpense} className="bento-card p-5">
          <div className="flex items-center justify-between border-b border-[#DDF0F4] pb-3">
            <div className="text-sm font-bold text-[#0F2936]">
              {editingExpId ? 'Редактировать расход' : 'Новый прямой чек по объекту'}
            </div>
            <button
              type="button"
              onClick={() => setShowExpenseForm(false)}
              className="flex h-7 w-7 items-center justify-center rounded-full text-[#4C6D7C] hover:bg-[#EEF8FA] hover:text-[#0F2936]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {!fixedProjectId && (
              <div>
                <label className="mb-1 block text-xs font-medium text-[#4C6D7C]">Объект *</label>
                <select
                  required
                  value={expProjectId}
                  onChange={(e) => setExpProjectId(e.target.value)}
                  className="h-10 w-full rounded-xl border border-[#B5DFE8] bg-white px-3 text-xs text-[#0F2936] focus:border-[#0284C9] focus:outline-none"
                >
                  {data.projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-medium text-[#4C6D7C]">Категория</label>
              <select
                value={expCategory}
                onChange={(e) => setExpCategory(e.target.value as ExpenseCategory)}
                className="h-10 w-full rounded-xl border border-[#B5DFE8] bg-white px-3 text-xs text-[#0F2936] focus:border-[#0284C9] focus:outline-none"
              >
                {EXPENSE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#4C6D7C]">Дата чека</label>
              <input
                type="date"
                value={expDate}
                onChange={(e) => setExpDate(e.target.value)}
                className="h-10 w-full rounded-xl border border-[#B5DFE8] bg-white px-3 font-mono text-xs text-[#0F2936] focus:border-[#0284C9] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#4C6D7C]">Сумма, ₽ *</label>
              <input
                type="number"
                required
                min="0"
                step="50"
                value={expAmount}
                onChange={(e) => setExpAmount(e.target.value)}
                placeholder="0"
                className="h-10 w-full rounded-xl border border-[#B5DFE8] bg-white px-3 font-mono text-xs tabular-nums text-[#0F2936] focus:border-[#0284C9] focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-4">
              <label className="mb-1 block text-xs font-medium text-[#4C6D7C]">Описание чека</label>
              <input
                type="text"
                value={expComment}
                onChange={(e) => setExpComment(e.target.value)}
                placeholder="Печать альбома А3, выкрасы эмали, доставка образцов..."
                className="h-10 w-full rounded-xl border border-[#B5DFE8] bg-white px-3 text-xs text-[#0F2936] focus:border-[#0284C9] focus:outline-none"
              />
            </div>
          </div>

          <div className="mt-4 flex justify-end gap-2 border-t border-[#DDF0F4] pt-3">
            <button
              type="button"
              onClick={() => setShowExpenseForm(false)}
              className="min-h-[38px] rounded-full border border-[#B5DFE8] bg-white px-4 text-xs font-semibold text-[#0F2936] hover:border-[#0284C9] hover:text-[#0284C9]"
            >
              Отмена
            </button>
            <button
              type="submit"
              className="btn-pulse min-h-[38px] rounded-full px-5 text-xs font-semibold"
            >
              {editingExpId ? 'Сохранить' : 'Добавить чек'}
            </button>
          </div>
        </form>
      )}

      {/* Add / Edit Studio Expense Form */}
      {effectiveSubTab === 'studioExpenses' && showStudioExpForm && canEditStudioExpenses && (
        <form onSubmit={submitStudioExpense} className="bento-card p-5">
          <div className="flex items-center justify-between border-b border-[#DDF0F4] pb-3">
            <div className="text-sm font-bold text-[#0F2936]">
              {editingStudioExpId
                ? 'Редактировать расход студии'
                : 'Новый прочий расход студии (ЗП, налоги/пороги, офис, сервисы)'}
            </div>
            <button
              type="button"
              onClick={() => setShowStudioExpForm(false)}
              className="flex h-7 w-7 items-center justify-center rounded-full text-[#4C6D7C] hover:bg-[#EEF8FA] hover:text-[#0F2936]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#4C6D7C]">Категория</label>
              <select
                value={seCategory}
                onChange={(e) => setSeCategory(e.target.value as StudioExpenseCategory)}
                className="h-10 w-full rounded-xl border border-[#B5DFE8] bg-white px-3 text-xs text-[#0F2936] focus:border-[#0284C9] focus:outline-none"
              >
                {STUDIO_EXPENSE_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#4C6D7C]">Название *</label>
              <input
                type="text"
                required
                value={seTitle}
                onChange={(e) => setSeTitle(e.target.value)}
                placeholder="Налоги УСН, аренда офиса, CRM..."
                className="h-10 w-full rounded-xl border border-[#B5DFE8] bg-white px-3 text-xs text-[#0F2936] focus:border-[#0284C9] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#4C6D7C]">Дата</label>
              <input
                type="date"
                value={seDate}
                onChange={(e) => setSeDate(e.target.value)}
                className="h-10 w-full rounded-xl border border-[#B5DFE8] bg-white px-3 font-mono text-xs text-[#0F2936] focus:border-[#0284C9] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#4C6D7C]">Сумма, ₽ *</label>
              <input
                type="number"
                required
                min="0"
                step="100"
                value={seAmount}
                onChange={(e) => setSeAmount(e.target.value)}
                placeholder="0"
                className="h-10 w-full rounded-xl border border-[#B5DFE8] bg-white px-3 font-mono text-xs tabular-nums text-[#0F2936] focus:border-[#0284C9] focus:outline-none"
              />
            </div>
            <div className="sm:col-span-2 lg:col-span-3">
              <label className="mb-1 block text-xs font-medium text-[#4C6D7C]">Комментарий</label>
              <input
                type="text"
                value={seComment}
                onChange={(e) => setSeComment(e.target.value)}
                placeholder="Порог налога, период, получатель..."
                className="h-10 w-full rounded-xl border border-[#B5DFE8] bg-white px-3 text-xs text-[#0F2936] focus:border-[#0284C9] focus:outline-none"
              />
            </div>
            <div className="flex items-end">
              <label className="flex h-10 w-full cursor-pointer items-center gap-2 rounded-xl border border-[#B5DFE8] bg-white px-3 text-xs font-medium text-[#0F2936]">
                <input
                  type="checkbox"
                  checked={seIsPaid}
                  onChange={(e) => setSeIsPaid(e.target.checked)}
                  className="h-4 w-4 accent-[#0D9488]"
                />
                <span>{seIsPaid ? 'Оплачено (факт)' : 'Запланировано'}</span>
              </label>
            </div>
          </div>

          <div className="mt-4 flex justify-end gap-2 border-t border-[#DDF0F4] pt-3">
            <button
              type="button"
              onClick={() => setShowStudioExpForm(false)}
              className="min-h-[38px] rounded-full border border-[#B5DFE8] bg-white px-4 text-xs font-semibold text-[#0F2936] hover:border-[#0284C9] hover:text-[#0284C9]"
            >
              Отмена
            </button>
            <button
              type="submit"
              className="btn-pulse min-h-[38px] rounded-full px-5 text-xs font-semibold"
            >
              {editingStudioExpId ? 'Сохранить' : 'Добавить расход'}
            </button>
          </div>
        </form>
      )}

      {/* Tables */}
      {effectiveSubTab === 'worklog' ? (
        <div className="bento-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-[#DDF0F4] bg-[#EEF8FA] text-[11px] font-semibold text-[#4C6D7C]">
                  <th className="px-5 py-3">Месяц / Дата</th>
                  {!fixedProjectId && <th className="px-4 py-3">Объект</th>}
                  <th className="px-4 py-3">Роль</th>
                  <th className="px-4 py-3 text-right">Выработка</th>
                  {canViewProjectFinances && <th className="px-4 py-3 text-right">Сделка ₽</th>}
                  <th className="px-4 py-3">Комментарий</th>
                  <th className="px-5 py-3 text-right">Действия</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E1F2F6] text-xs">
                {filteredWorklogs.length === 0 ? (
                  <tr>
                    <td
                      colSpan={(fixedProjectId ? 5 : 6) + (canViewProjectFinances ? 1 : 0)}
                      className="px-5 py-10 text-center text-[#4C6D7C]"
                    >
                      Записей выработки пока нет.
                    </td>
                  </tr>
                ) : (
                  filteredWorklogs.map((w) => {
                    const m = memberMap.get(w.memberId);
                    const p = projectMap.get(w.projectId);
                    return (
                      <tr key={w.id} className="transition-colors hover:bg-[#F4FBFD]">
                        <td className="px-5 py-3 whitespace-nowrap">
                          <div className="font-semibold text-[#0F2936]">
                            {formatMonthLabel(w.month)}
                          </div>
                          <div className="font-mono text-[11px] tabular-nums text-[#6B8B99]">
                            {formatDate(w.date)}
                          </div>
                        </td>
                        {!fixedProjectId && (
                          <td className="px-4 py-3 font-semibold text-[#0F2936]">
                            {p?.name || 'Удалённый объект'}
                          </td>
                        )}
                        <td className="px-4 py-3 whitespace-nowrap">
                          <span className="mr-1.5 rounded-full bg-[#EEF8FA] px-2 py-0.5 font-mono text-[10px] font-bold text-[#0D9488]">
                            {m?.code || '—'}
                          </span>
                          <span className="text-[#4C6D7C]">{m?.roleTitle || 'Неизвестно'}</span>
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-[#0F2936] whitespace-nowrap">
                          {w.areaSqm > 0 ? `${formatNumber(w.areaSqm)} м²` : ''}
                          {w.areaSqm > 0 && w.hours > 0 ? ' · ' : ''}
                          {w.hours > 0 ? `${formatNumber(w.hours)} ч` : ''}
                          {w.areaSqm === 0 && w.hours === 0 ? '—' : ''}
                        </td>
                        {canViewProjectFinances && (
                          <td className="px-4 py-3 text-right font-mono font-bold tabular-nums text-[#0F2936] whitespace-nowrap">
                            {w.pieceworkAmount > 0 ? formatCurrency(w.pieceworkAmount) : 'Оклад'}
                          </td>
                        )}
                        <td className="max-w-xs truncate px-4 py-3 text-[#4C6D7C]">
                          {w.comment || '—'}
                        </td>
                        <td className="px-5 py-3 text-right">
                          {canEditWorklog && (
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => startEditWorklog(w)}
                                className="flex h-7 w-7 items-center justify-center rounded-full border border-[#C5E6EC] bg-white text-[#4C6D7C] hover:border-[#0284C9] hover:text-[#0284C9]"
                                aria-label="Редактировать"
                              >
                                <Pencil className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteWorklog(w.id)}
                                className="flex h-7 w-7 items-center justify-center rounded-full border border-[#C5E6EC] bg-white text-[#4C6D7C] hover:border-[#FDA4AF] hover:bg-[#FFF1F2] hover:text-[#E11D48]"
                                aria-label="Удалить"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
              {filteredWorklogs.length > 0 && canViewProjectFinances && (
                <tfoot>
                  <tr className="border-t border-[#C5E6EC] bg-[#EEF8FA] text-xs font-bold text-[#0F2936]">
                    <td colSpan={fixedProjectId ? 3 : 4} className="px-5 py-3">
                      Итого сдельная оплата по выборке
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-[#0D9488]">
                      {formatCurrency(totalPieceworkShown)}
                    </td>
                    <td colSpan={2} />
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </div>
      ) : effectiveSubTab === 'expenses' ? (
        <div className="bento-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-[#DDF0F4] bg-[#EEF8FA] text-[11px] font-semibold text-[#4C6D7C]">
                  <th className="px-5 py-3">Дата</th>
                  {!fixedProjectId && <th className="px-4 py-3">Объект</th>}
                  <th className="px-4 py-3">Категория</th>
                  <th className="px-4 py-3">Описание</th>
                  <th className="px-4 py-3 text-right">Сумма</th>
                  <th className="px-5 py-3 text-right">Действия</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E1F2F6] text-xs">
                {filteredExpenses.length === 0 ? (
                  <tr>
                    <td
                      colSpan={fixedProjectId ? 5 : 6}
                      className="px-5 py-10 text-center text-[#4C6D7C]"
                    >
                      Прямых расходов (печать, выкрасы, логистика) пока нет.
                    </td>
                  </tr>
                ) : (
                  filteredExpenses.map((exp) => {
                    const p = projectMap.get(exp.projectId);
                    return (
                      <tr key={exp.id} className="transition-colors hover:bg-[#F4FBFD]">
                        <td className="px-5 py-3 font-mono tabular-nums text-[#4C6D7C] whitespace-nowrap">
                          {formatDate(exp.date)}
                        </td>
                        {!fixedProjectId && (
                          <td className="px-4 py-3 font-semibold text-[#0F2936]">
                            {p?.name || 'Удалённый объект'}
                          </td>
                        )}
                        <td className="px-4 py-3 font-semibold text-[#0F2936] whitespace-nowrap">
                          {exp.category}
                        </td>
                        <td className="px-4 py-3 text-[#4C6D7C]">{exp.comment || '—'}</td>
                        <td className="px-4 py-3 text-right font-mono font-bold tabular-nums text-[#0F2936] whitespace-nowrap">
                          {formatCurrency(exp.amount)}
                        </td>
                        <td className="px-5 py-3 text-right">
                          {canEditExpenses && (
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => startEditExpense(exp)}
                                className="flex h-7 w-7 items-center justify-center rounded-full border border-[#C5E6EC] bg-white text-[#4C6D7C] hover:border-[#0284C9] hover:text-[#0284C9]"
                                aria-label="Редактировать"
                              >
                                <Pencil className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteExpense(exp.id)}
                                className="flex h-7 w-7 items-center justify-center rounded-full border border-[#C5E6EC] bg-white text-[#4C6D7C] hover:border-[#FDA4AF] hover:bg-[#FFF1F2] hover:text-[#E11D48]"
                                aria-label="Удалить"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
              {filteredExpenses.length > 0 && (
                <tfoot>
                  <tr className="border-t border-[#C5E6EC] bg-[#EEF8FA] text-xs font-bold text-[#0F2936]">
                    <td colSpan={fixedProjectId ? 3 : 4} className="px-5 py-3">
                      Итого прямые расходы
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-[#0D9488]">
                      {formatCurrency(totalExpensesShown)}
                    </td>
                    <td />
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </div>
      ) : (
        <div className="bento-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-[#DDF0F4] bg-[#EEF8FA] text-[11px] font-semibold text-[#4C6D7C]">
                  <th className="px-5 py-3">Дата</th>
                  <th className="px-4 py-3">Категория</th>
                  <th className="px-4 py-3">Статья / комментарий</th>
                  <th className="px-4 py-3">Статус</th>
                  <th className="px-4 py-3 text-right">Сумма</th>
                  <th className="px-5 py-3 text-right">Действия</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E1F2F6] text-xs">
                {filteredStudioExpenses.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-10 text-center text-[#4C6D7C]">
                      Прочих расходов студии (ЗП, налоги/пороги, офис, сервисы) пока нет.
                    </td>
                  </tr>
                ) : (
                  filteredStudioExpenses.map((se) => (
                    <tr key={se.id} className="transition-colors hover:bg-[#F4FBFD]">
                      <td className="px-5 py-3 font-mono tabular-nums text-[#4C6D7C] whitespace-nowrap">
                        {formatDate(se.date)}
                      </td>
                      <td className="px-4 py-3 font-semibold text-[#0F2936] whitespace-nowrap">
                        {se.category}
                      </td>
                      <td className="px-4 py-3 text-[#4C6D7C]">
                        <div className="font-semibold text-[#0F2936]">{se.title}</div>
                        {se.comment && <div className="text-[11px] text-[#6B8B99]">{se.comment}</div>}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {canEditStudioExpenses ? (
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateStudioExpense?.({ ...se, isPaid: !se.isPaid })
                            }
                            className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${
                              se.isPaid
                                ? 'border-[#0D9488]/25 bg-[#F0FDFA] text-[#0D9488]'
                                : 'border-amber-300 bg-amber-50 text-[#B45309]'
                            }`}
                          >
                            {se.isPaid ? 'Оплачено' : 'План'}
                          </button>
                        ) : (
                          <span
                            className={`inline-flex rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${
                              se.isPaid
                                ? 'border-[#0D9488]/25 bg-[#F0FDFA] text-[#0D9488]'
                                : 'border-amber-300 bg-amber-50 text-[#B45309]'
                            }`}
                          >
                            {se.isPaid ? 'Оплачено' : 'План'}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-bold tabular-nums text-[#0F2936] whitespace-nowrap">
                        {formatCurrency(se.amount)}
                      </td>
                      <td className="px-5 py-3 text-right">
                        {canEditStudioExpenses && (
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => startEditStudioExpense(se)}
                              className="flex h-7 w-7 items-center justify-center rounded-full border border-[#C5E6EC] bg-white text-[#4C6D7C] hover:border-[#0284C9] hover:text-[#0284C9]"
                              aria-label="Редактировать"
                            >
                              <Pencil className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteStudioExpense?.(se.id)}
                              className="flex h-7 w-7 items-center justify-center rounded-full border border-[#C5E6EC] bg-white text-[#4C6D7C] hover:border-[#FDA4AF] hover:bg-[#FFF1F2] hover:text-[#E11D48]"
                              aria-label="Удалить"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              {filteredStudioExpenses.length > 0 && (
                <tfoot>
                  <tr className="border-t border-[#C5E6EC] bg-[#EEF8FA] text-xs font-bold text-[#0F2936]">
                    <td colSpan={4} className="px-5 py-3">
                      Итого прочие расходы студии (оплачено / в плане)
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">
                      <span className="text-[#0D9488]">{formatCurrency(totalStudioPaidShown)}</span>
                      {totalStudioPlannedShown > 0 && (
                        <span className="ml-2 text-[11px] text-[#B45309]">
                          / план {formatCurrency(totalStudioPlannedShown)}
                        </span>
                      )}
                    </td>
                    <td />
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </div>
      )}
    </section>
  );
};
