import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Calendar,
  Check,
  ChevronDown,
  ChevronUp,
  Pencil,
  Plus,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import { createId } from '../data/demoData';
import {
  AppData,
  StudioExpense,
  StudioExpenseCategory,
  StudioSettings,
} from '../types';
import {
  calculateStudioCashflow,
  formatCurrency,
  formatDate,
  formatMonthLabel,
  getCurrentMonthIso,
  getTodayIso,
} from '../utils/calculations';

interface StudioCashflowPanelProps {
  data: AppData;
  canManageCash?: boolean;
  onUpdateSettings: (settings: StudioSettings) => void;
  onAddStudioExpense: (expense: StudioExpense) => void;
  onUpdateStudioExpense: (expense: StudioExpense) => void;
  onDeleteStudioExpense: (id: string) => void;
  onSelectProject: (projectId: string) => void;
}

const STUDIO_EXPENSE_CATEGORIES: StudioExpenseCategory[] = [
  'Зарплаты и оклады',
  'Налоги и пороги',
  'Аренда и офис',
  'Сервисы и ПО',
  'Маркетинг',
  'Прочие расходы студии',
];

export const StudioCashflowPanel: React.FC<StudioCashflowPanelProps> = ({
  data,
  canManageCash = true,
  onUpdateSettings,
  onAddStudioExpense,
  onUpdateStudioExpense,
  onDeleteStudioExpense,
  onSelectProject,
}) => {
  const [selectedMonth, setSelectedMonth] = useState<string>(() => getCurrentMonthIso());
  const [editingInitialCash, setEditingInitialCash] = useState(false);
  const [initialCashInput, setInitialCashInput] = useState(
    String(data.settings?.initialCashBalance ?? 0)
  );
  const [initialCashDateInput, setInitialCashDateInput] = useState(
    data.settings?.initialCashDate || getTodayIso()
  );

  // Collapsible sections (compact by default on mobile to keep page focused)
  const [showOperations, setShowOperations] = useState(false);
  const [showStudioExpensesList, setShowStudioExpensesList] = useState(false);
  const [showClosingProjects, setShowClosingProjects] = useState(true);

  // Protected local form state — never overwritten by background Supabase updates while open
  const [showStudioExpenseForm, setShowStudioExpenseForm] = useState(false);
  const [editingExpenseId, setEditingExpenseId] = useState<string | null>(null);
  const [expDate, setExpDate] = useState(getTodayIso());
  const [expCategory, setExpCategory] = useState<StudioExpenseCategory>('Налоги и пороги');
  const [expTitle, setExpTitle] = useState('');
  const [expAmount, setExpAmount] = useState('');
  const [expIsPaid, setExpIsPaid] = useState(true);
  const [expComment, setExpComment] = useState('');

  const initialCashEditingRef = useRef(false);
  initialCashEditingRef.current = editingInitialCash;

  const cashflow = useMemo(
    () => calculateStudioCashflow(data, selectedMonth),
    [data, selectedMonth]
  );

  const studioExpenses = useMemo(() => {
    const list = Array.isArray(data.studioExpenses) ? data.studioExpenses : [];
    return [...list].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  }, [data.studioExpenses]);

  const monthStudioExpenses = useMemo(
    () => studioExpenses.filter((se) => !selectedMonth || (se.date || '').startsWith(selectedMonth)),
    [studioExpenses, selectedMonth]
  );

  const monthStudioExpensesTotal = useMemo(
    () => monthStudioExpenses.reduce((acc, se) => acc + (Number(se.amount) || 0), 0),
    [monthStudioExpenses]
  );

  const startEditInitialCash = () => {
    if (!canManageCash) return;
    setInitialCashInput(String(data.settings?.initialCashBalance ?? 0));
    setInitialCashDateInput(data.settings?.initialCashDate || getTodayIso());
    setEditingInitialCash(true);
  };

  const handleSaveInitialCash = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageCash) return;
    const cleaned = initialCashInput.replace(/\s+/g, '').replace(',', '.');
    const parsed = Number(cleaned);
    const nextBalance = Number.isFinite(parsed) ? Math.round(parsed) : 0;
    onUpdateSettings({
      ...data.settings,
      initialCashBalance: nextBalance,
      initialCashDate: initialCashDateInput || undefined,
    });
    setEditingInitialCash(false);
  };

  const openNewStudioExpense = () => {
    if (!canManageCash) return;
    setEditingExpenseId(null);
    setExpDate(
      selectedMonth === getCurrentMonthIso() ? getTodayIso() : `${selectedMonth}-01`
    );
    setExpCategory('Налоги и пороги');
    setExpTitle('');
    setExpAmount('');
    setExpIsPaid(true);
    setExpComment('');
    setShowStudioExpenseForm(true);
    setShowStudioExpensesList(true);
  };

  const startEditStudioExpense = (se: StudioExpense) => {
    if (!canManageCash) return;
    setEditingExpenseId(se.id);
    setExpDate(se.date || getTodayIso());
    setExpCategory(se.category);
    setExpTitle(se.title);
    setExpAmount(String(se.amount || ''));
    setExpIsPaid(se.isPaid);
    setExpComment(se.comment || '');
    setShowStudioExpenseForm(true);
    setShowStudioExpensesList(true);
  };

  const handleSubmitStudioExpense = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageCash) return;
    const parsedAmount = Math.max(0, Math.round(Number(expAmount.replace(/[^\d.]/g, '')) || 0));
    if (parsedAmount <= 0) return;

    const item: StudioExpense = {
      id: editingExpenseId || createId('sexp'),
      date: expDate || getTodayIso(),
      category: expCategory,
      title: expTitle.trim() || expCategory,
      amount: parsedAmount,
      isPaid: expIsPaid,
      comment: expComment.trim() || undefined,
    };

    if (editingExpenseId) {
      onUpdateStudioExpense(item);
    } else {
      onAddStudioExpense(item);
    }
    setShowStudioExpenseForm(false);
    setEditingExpenseId(null);
  };

  const currentYear = new Date().getFullYear();
  const decemberIso = `${currentYear}-12`;

  return (
    <section aria-label="Касса, дебет-кредит и прочие расходы студии" className="space-y-4">
      <div className="bento-card overflow-hidden">
        {/* Top Bar: Title + Month Selector */}
        <div className="flex flex-col justify-between gap-3 border-b border-[#0EA5E9]/14 bg-[#F4FAFC]/85 px-4 py-4 sm:px-6 lg:flex-row lg:items-center">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-[11px] font-medium text-[#547585]">
              <Wallet className="h-3.5 w-3.5 shrink-0 text-[#0D9488]" strokeWidth={1.7} />
              <span className="truncate">Бухгалтерия и касса студии · Дебет / Кредит</span>
            </div>
            <h2 className="mt-0.5 text-base font-semibold tracking-tight text-[#0F2936]">
              Детализация кассы и расходов на {formatMonthLabel(selectedMonth)}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5 rounded-full border border-[#0EA5E9]/20 bg-white px-3 py-1.5">
              <Calendar className="h-3.5 w-3.5 shrink-0 text-[#0D9488]" strokeWidth={1.7} />
              <label htmlFor="cashflow-month-picker" className="text-[11px] font-medium text-[#547585]">
                Месяц:
              </label>
              <input
                id="cashflow-month-picker"
                type="month"
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value || getCurrentMonthIso())}
                className="bg-transparent font-mono text-xs font-semibold text-[#0F2936] focus:outline-none"
              />
            </div>

            {selectedMonth !== decemberIso && (
              <button
                type="button"
                onClick={() => setSelectedMonth(decemberIso)}
                className="h-8 rounded-full border border-[#0EA5E9]/20 bg-white px-3 text-[11px] font-semibold text-[#0284C7] transition-colors hover:bg-[#F0F9FF]"
              >
                Декабрь {currentYear}
              </button>
            )}

            {canManageCash && (
              <button
                type="button"
                onClick={openNewStudioExpense}
                className="btn-pulse flex h-8 items-center gap-1 rounded-full px-3.5 text-[11px] font-semibold whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" strokeWidth={1.8} />
                Расход студии
              </button>
            )}
          </div>
        </div>

        {/* 4 Core Cashflow Tiles */}
        <div className="grid grid-cols-1 gap-3.5 p-4 sm:grid-cols-2 sm:gap-4 sm:p-6 xl:grid-cols-4">
          {/* Tile 1: Editable Initial Cash Balance */}
          <div className="min-w-0 rounded-2xl border border-[#0EA5E9]/16 bg-white/95 p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-medium text-[#547585]">
                Начальный остаток в кассе
              </span>
              {canManageCash && !editingInitialCash && (
                <button
                  type="button"
                  onClick={startEditInitialCash}
                  className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#0EA5E9]/20 bg-[#F4FAFC] px-2 py-0.5 text-[10px] font-semibold text-[#0284C7] hover:bg-[#E0F2FE]"
                >
                  <Pencil className="h-2.5 w-2.5" />
                  Изменить
                </button>
              )}
            </div>

            {canManageCash && editingInitialCash ? (
              <form onSubmit={handleSaveInitialCash} className="mt-2 space-y-2">
                <input
                  type="text"
                  inputMode="numeric"
                  value={initialCashInput}
                  onChange={(e) => setInitialCashInput(e.target.value)}
                  placeholder="0"
                  className="h-9 w-full rounded-xl border border-[#0D9488] bg-white px-3 font-mono text-sm font-semibold tabular-nums text-[#0F2936] focus:outline-none"
                />
                <div className="flex items-center gap-1.5">
                  <input
                    type="date"
                    value={initialCashDateInput}
                    onChange={(e) => setInitialCashDateInput(e.target.value)}
                    className="h-8 min-w-0 flex-1 rounded-lg border border-[#C5E6EC] bg-white px-2 font-mono text-[11px] text-[#0F2936]"
                  />
                  <button
                    type="submit"
                    className="btn-pulse flex h-8 shrink-0 items-center gap-1 rounded-full px-3 text-[11px] font-semibold"
                  >
                    <Check className="h-3 w-3" />
                    Ок
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingInitialCash(false)}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#C5E6EC] bg-white text-[#547585]"
                    aria-label="Отменить"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              </form>
            ) : (
              <>
                <div className="mt-2 font-mono text-xl font-semibold tabular-nums text-[#0F2936] sm:text-2xl">
                  {formatCurrency(cashflow.initialCashBalance)}
                </div>
                <div className="mt-2 text-[11px] text-[#547585]">
                  {data.settings?.initialCashDate
                    ? `Стартовый остаток на ${formatDate(data.settings.initialCashDate)}`
                    : 'Точка отсчёта реальной кассы студии'}
                </div>
              </>
            )}
          </div>

          {/* Tile 2: Cash On Hand Today */}
          <div
            className={`min-w-0 rounded-2xl p-4 ${
              cashflow.cashOnHandToday < 0 ? 'bento-card-risk' : 'bento-card-balance'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span
                className={`text-[11px] font-medium ${
                  cashflow.cashOnHandToday < 0 ? 'text-[#9F1239]' : 'text-[#0F6E6E]'
                }`}
              >
                Остаток в кассе на сегодня
              </span>
              <span className="font-mono text-[10px] font-semibold text-[#547585]">факт</span>
            </div>
            <div
              className={`mt-2 font-mono text-xl font-semibold tabular-nums sm:text-2xl ${
                cashflow.cashOnHandToday < 0 ? 'text-[#E11D48]' : 'text-[#0D9488]'
              }`}
            >
              {cashflow.cashOnHandToday >= 0 ? '+' : ''}
              {formatCurrency(cashflow.cashOnHandToday)}
            </div>
            <div className="mt-2 space-y-0.5 text-[11px] text-[#547585]">
              <div className="flex justify-between gap-2 font-mono tabular-nums">
                <span className="truncate">К оплате команде:</span>
                <span className="shrink-0 font-semibold text-[#0F2936]">
                  −{formatCurrency(cashflow.totalPayableNowUnpaid)}
                </span>
              </div>
              <div className="flex justify-between gap-2 font-mono tabular-nums">
                <span className="truncate">Свободно сейчас:</span>
                <span
                  className={`shrink-0 font-semibold ${
                    cashflow.freeCashAfterPayableNow < 0 ? 'text-[#E11D48]' : 'text-[#0D9488]'
                  }`}
                >
                  {formatCurrency(cashflow.freeCashAfterPayableNow)}
                </span>
              </div>
            </div>
          </div>

          {/* Tile 3: Monthly Debit / Credit */}
          <div className="min-w-0 rounded-2xl border border-[#0EA5E9]/16 bg-white/95 p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-[11px] font-medium text-[#547585]">
                Дебет / Кредит · {formatMonthLabel(selectedMonth)}
              </span>
              <span
                className={`shrink-0 font-mono text-[11px] font-semibold tabular-nums ${
                  cashflow.monthlyNetPaid < 0 ? 'text-[#E11D48]' : 'text-[#0D9488]'
                }`}
              >
                {cashflow.monthlyNetPaid >= 0 ? '+' : ''}
                {formatCurrency(cashflow.monthlyNetPaid)}
              </span>
            </div>

            <div className="mt-2.5 grid grid-cols-2 gap-2">
              <div className="min-w-0 rounded-xl bg-[#F0FDFA] px-2.5 py-2">
                <div className="flex items-center gap-1 text-[10px] font-medium text-[#0F766E]">
                  <ArrowDownLeft className="h-3 w-3 shrink-0" />
                  <span className="truncate">Дебет</span>
                </div>
                <div className="mt-0.5 truncate font-mono text-xs font-bold tabular-nums text-[#0D9488] sm:text-sm">
                  {formatCurrency(cashflow.monthlyDebitPaid)}
                </div>
              </div>
              <div className="min-w-0 rounded-xl bg-[#FFF1F2]/75 px-2.5 py-2">
                <div className="flex items-center gap-1 text-[10px] font-medium text-[#9F1239]">
                  <ArrowUpRight className="h-3 w-3 shrink-0" />
                  <span className="truncate">Кредит</span>
                </div>
                <div className="mt-0.5 truncate font-mono text-xs font-bold tabular-nums text-[#E11D48] sm:text-sm">
                  {formatCurrency(cashflow.monthlyCreditPaid)}
                </div>
              </div>
            </div>

            <div className="mt-2 flex items-center justify-between text-[11px] text-[#547585]">
              <span>Операций: {cashflow.monthlyOperations.length}</span>
              <button
                type="button"
                onClick={() => setShowOperations((v) => !v)}
                className="inline-flex items-center gap-0.5 font-semibold text-[#0284C7] hover:underline"
              >
                {showOperations ? 'Свернуть' : 'Открыть'}
                {showOperations ? (
                  <ChevronUp className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
              </button>
            </div>
          </div>

          {/* Tile 4: Bare Balance Month Forecast */}
          <div
            className={`min-w-0 rounded-2xl border p-4 ${
              cashflow.forecastBareBalance < 0
                ? 'border-[#FDA4AF]/75 bg-gradient-to-br from-[#FFF1F2] to-[#FFF7ED]'
                : 'border-[#0D9488]/25 bg-gradient-to-br from-[#F0FDFA] to-[#F0F9FF]'
            }`}
          >
            <div className="truncate text-[11px] font-medium text-[#0F6E6E]">
              Прогноз «голого» остатка · {formatMonthLabel(selectedMonth)}
            </div>
            <div
              className={`mt-2 font-mono text-xl font-semibold tabular-nums sm:text-2xl ${
                cashflow.forecastBareBalance < 0 ? 'text-[#E11D48]' : 'text-[#0F2936]'
              }`}
            >
              {cashflow.forecastBareBalance >= 0 ? '+' : ''}
              {formatCurrency(cashflow.forecastBareBalance)}
            </div>
            <div className="mt-2 space-y-0.5 font-mono text-[10px] tabular-nums text-[#547585]">
              <div className="flex justify-between gap-2">
                <span className="truncate">+ От клиентов:</span>
                <span className="shrink-0 text-[#0D9488]">
                  +{formatCurrency(cashflow.forecastExpectedInflows)}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="truncate">− ЗП к закрытию:</span>
                <span className="shrink-0 text-[#E11D48]">
                  −{formatCurrency(cashflow.forecastClosingSalaries)}
                </span>
              </div>
              {cashflow.forecastPlannedStudioExpenses > 0 && (
                <div className="flex justify-between gap-2">
                  <span className="truncate">− План расходов:</span>
                  <span className="shrink-0 text-[#E11D48]">
                    −{formatCurrency(cashflow.forecastPlannedStudioExpenses)}
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Collapsible Closing Projects Forecast Strip */}
        {cashflow.closingProjects.length > 0 && (
          <div className="border-t border-[#0EA5E9]/12 bg-[#F8FCFD] px-4 py-3 sm:px-6">
            <button
              type="button"
              onClick={() => setShowClosingProjects((v) => !v)}
              className="flex w-full items-center justify-between gap-2 text-left"
            >
              <span className="text-xs font-semibold text-[#0F2936]">
                Объекты в прогнозе на {formatMonthLabel(selectedMonth)}{' '}
                <span className="font-mono text-[11px] font-medium text-[#547585]">
                  ({cashflow.closingProjects.length})
                </span>
              </span>
              {showClosingProjects ? (
                <ChevronUp className="h-4 w-4 shrink-0 text-[#547585]" />
              ) : (
                <ChevronDown className="h-4 w-4 shrink-0 text-[#547585]" />
              )}
            </button>
            {showClosingProjects && (
              <div className="mt-2.5 flex flex-wrap gap-2">
                {cashflow.closingProjects.map((cp) => (
                  <button
                    key={cp.projectId}
                    type="button"
                    onClick={() => onSelectProject(cp.projectId)}
                    className="inline-flex flex-wrap items-center gap-2 rounded-xl border border-[#C5E6EC] bg-white px-3 py-1.5 text-left text-[11px] transition-colors hover:border-[#0284C7]"
                  >
                    <span className="font-semibold text-[#0F2936]">{cp.projectName}</span>
                    <span className="font-mono text-[#0D9488] tabular-nums">
                      +{formatCurrency(cp.expectedClientInflow)}
                    </span>
                    <span className="font-mono text-[#E11D48] tabular-nums">
                      −{formatCurrency(cp.remainingSalariesToPay)} ЗП
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Collapsible Monthly Debit / Credit Operations Ledger */}
        <div className="border-t border-[#0EA5E9]/14 bg-white px-4 py-3.5 sm:px-6">
          <button
            type="button"
            onClick={() => setShowOperations((v) => !v)}
            className="flex w-full items-center justify-between gap-2 text-left"
          >
            <div className="min-w-0">
              <span className="text-xs font-semibold text-[#0F2936]">
                Фактические движения по кассе · {formatMonthLabel(selectedMonth)}
              </span>
              <span className="ml-2 font-mono text-[11px] text-[#547585]">
                ({cashflow.monthlyOperations.length})
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {!showOperations && (
                <span className="hidden font-mono text-[11px] font-semibold tabular-nums text-[#547585] sm:inline">
                  {cashflow.monthlyNetPaid >= 0 ? '+' : ''}
                  {formatCurrency(cashflow.monthlyNetPaid)}
                </span>
              )}
              {showOperations ? (
                <ChevronUp className="h-4 w-4 text-[#547585]" />
              ) : (
                <ChevronDown className="h-4 w-4 text-[#547585]" />
              )}
            </div>
          </button>

          {showOperations && (
            <div className="mt-3">
              {cashflow.monthlyOperations.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[#C5E6EC] bg-[#F8FCFD] px-4 py-3 text-xs text-[#547585]">
                  За выбранный месяц фактических поступлений и списаний не зафиксировано.
                </div>
              ) : (
                <div className="max-h-72 overflow-x-auto overflow-y-auto rounded-xl border border-[#DDF0F4]">
                  <table className="w-full min-w-[520px] border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#DDF0F4] bg-[#EEF8FA] text-[11px] font-semibold text-[#4C6D7C]">
                        <th className="px-3.5 py-2">Дата</th>
                        <th className="px-3 py-2">Источник / Объект</th>
                        <th className="px-3 py-2">Назначение</th>
                        <th className="px-3.5 py-2 text-right">Сумма</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E4F3F7]">
                      {cashflow.monthlyOperations.map((op) => (
                        <tr key={op.id} className="hover:bg-[#F4FBFD]">
                          <td className="px-3.5 py-2 font-mono text-[11px] tabular-nums text-[#547585] whitespace-nowrap">
                            {formatDate(op.date)}
                          </td>
                          <td className="px-3 py-2 font-medium text-[#0F2936]">{op.source}</td>
                          <td className="px-3 py-2 text-[#4C6D7C]">{op.title}</td>
                          <td
                            className={`px-3.5 py-2 text-right font-mono font-semibold tabular-nums whitespace-nowrap ${
                              op.type === 'debit' ? 'text-[#0D9488]' : 'text-[#E11D48]'
                            }`}
                          >
                            {op.type === 'debit' ? '+' : '−'}
                            {formatCurrency(op.amount)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Inline Add/Edit Studio Overhead Expense Form */}
        {showStudioExpenseForm && (
          <form
            onSubmit={handleSubmitStudioExpense}
            className="border-t border-[#C5E6EC] bg-[#EEF8FA] px-4 py-4 sm:px-6"
          >
            <div className="flex items-center justify-between border-b border-[#C5E6EC] pb-2.5">
              <span className="text-xs font-bold text-[#0F2936]">
                {editingExpenseId
                  ? 'Редактировать расход студии'
                  : 'Новый расход студии (ЗП, налоги/пороги, офис, сервисы)'}
              </span>
              <button
                type="button"
                onClick={() => {
                  setShowStudioExpenseForm(false);
                  setEditingExpenseId(null);
                }}
                className="flex h-7 w-7 items-center justify-center rounded-full text-[#4C6D7C] hover:bg-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <div>
                <label className="mb-1 block text-[11px] font-medium text-[#4C6D7C]">
                  Категория
                </label>
                <select
                  value={expCategory}
                  onChange={(e) => setExpCategory(e.target.value as StudioExpenseCategory)}
                  className="h-9 w-full rounded-xl border border-[#B5DFE8] bg-white px-2.5 text-xs text-[#0F2936]"
                >
                  {STUDIO_EXPENSE_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-[#4C6D7C]">
                  Название / статья *
                </label>
                <input
                  type="text"
                  required
                  value={expTitle}
                  onChange={(e) => setExpTitle(e.target.value)}
                  placeholder="Напр.: УСН / Аренда / Figma"
                  className="h-9 w-full rounded-xl border border-[#B5DFE8] bg-white px-3 text-xs text-[#0F2936]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-[#4C6D7C]">
                  Сумма, ₽ *
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  required
                  value={expAmount}
                  onChange={(e) => setExpAmount(e.target.value.replace(/[^\d]/g, ''))}
                  placeholder="25000"
                  className="h-9 w-full rounded-xl border border-[#B5DFE8] bg-white px-3 font-mono text-xs font-semibold tabular-nums text-[#0F2936]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-[#4C6D7C]">
                  Дата оплаты / плана
                </label>
                <input
                  type="date"
                  value={expDate}
                  onChange={(e) => setExpDate(e.target.value)}
                  className="h-9 w-full rounded-xl border border-[#B5DFE8] bg-white px-2.5 font-mono text-xs text-[#0F2936]"
                />
              </div>
              <div className="flex items-end">
                <label className="flex h-9 w-full cursor-pointer items-center gap-2 rounded-xl border border-[#B5DFE8] bg-white px-3 text-xs font-medium text-[#0F2936]">
                  <input
                    type="checkbox"
                    checked={expIsPaid}
                    onChange={(e) => setExpIsPaid(e.target.checked)}
                    className="h-4 w-4 accent-[#0D9488]"
                  />
                  <span>{expIsPaid ? 'Оплачено (факт)' : 'Запланировано'}</span>
                </label>
              </div>
            </div>

            <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <input
                type="text"
                value={expComment}
                onChange={(e) => setExpComment(e.target.value)}
                placeholder="Комментарий (опционально): порог по налогу, расчётный период..."
                className="h-9 flex-1 rounded-xl border border-[#B5DFE8] bg-white px-3 text-xs text-[#0F2936]"
              />
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowStudioExpenseForm(false);
                    setEditingExpenseId(null);
                  }}
                  className="h-9 rounded-full border border-[#B5DFE8] bg-white px-4 text-xs font-medium text-[#0F2936]"
                >
                  Отмена
                </button>
                <button
                  type="submit"
                  className="btn-pulse h-9 rounded-full px-5 text-xs font-semibold"
                >
                  {editingExpenseId ? 'Сохранить' : 'Добавить'}
                </button>
              </div>
            </div>
          </form>
        )}

        {/* Collapsible Studio Overhead Expenses List for Selected Month */}
        <div className="border-t border-[#0EA5E9]/14 bg-white px-4 py-3.5 sm:px-6">
          <button
            type="button"
            onClick={() => setShowStudioExpensesList((v) => !v)}
            className="flex w-full items-center justify-between gap-2 text-left"
          >
            <div className="min-w-0">
              <span className="text-xs font-semibold text-[#0F2936]">
                Прочие расходы студии · {formatMonthLabel(selectedMonth)}
              </span>
              <span className="ml-2 font-mono text-[11px] text-[#547585]">
                ({monthStudioExpenses.length})
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <span className="font-mono text-[11px] font-semibold tabular-nums text-[#0F2936]">
                {formatCurrency(monthStudioExpensesTotal)}
              </span>
              {showStudioExpensesList ? (
                <ChevronUp className="h-4 w-4 text-[#547585]" />
              ) : (
                <ChevronDown className="h-4 w-4 text-[#547585]" />
              )}
            </div>
          </button>

          {showStudioExpensesList && (
            <div className="mt-3">
              <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#547585]">
                <span>ЗП и оклады, налоги и пороги, аренда, сервисы и ПО</span>
                <span className="font-mono font-semibold tabular-nums">
                  Всего оплачено за всё время:{' '}
                  <strong className="text-[#0F2936]">
                    {formatCurrency(cashflow.totalStudioExpensesPaid)}
                  </strong>
                </span>
              </div>

              {monthStudioExpenses.length === 0 ? (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed border-[#C5E6EC] bg-[#F8FCFD] px-4 py-3 text-xs text-[#547585]">
                  <span>
                    За {formatMonthLabel(selectedMonth)} прочих расходов студии пока нет.
                  </span>
                  {canManageCash && (
                    <button
                      type="button"
                      onClick={openNewStudioExpense}
                      className="font-semibold text-[#0D9488] hover:underline"
                    >
                      + Добавить расход студии
                    </button>
                  )}
                </div>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-[#DDF0F4]">
                  <table className="w-full min-w-[600px] border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#DDF0F4] bg-[#EEF8FA] text-[11px] font-semibold text-[#4C6D7C]">
                        <th className="px-3 py-2">Дата</th>
                        <th className="px-3 py-2">Категория</th>
                        <th className="px-3 py-2">Статья</th>
                        <th className="px-3 py-2">Статус</th>
                        <th className="px-3 py-2 text-right">Сумма</th>
                        {canManageCash && <th className="px-3 py-2 text-right">Действия</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E4F3F7]">
                      {monthStudioExpenses.map((se) => (
                        <tr key={se.id} className="hover:bg-[#F4FBFD]">
                          <td className="px-3 py-2 font-mono text-[11px] tabular-nums text-[#547585] whitespace-nowrap">
                            {formatDate(se.date)}
                          </td>
                          <td className="px-3 py-2 font-medium text-[#0F2936] whitespace-nowrap">
                            {se.category}
                          </td>
                          <td className="px-3 py-2 text-[#4C6D7C]">
                            <span className="font-medium text-[#0F2936]">{se.title}</span>
                            {se.comment && (
                              <span className="ml-1.5 text-[11px] text-[#6B8B99]">
                                ({se.comment})
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-2 whitespace-nowrap">
                            {canManageCash ? (
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateStudioExpense({ ...se, isPaid: !se.isPaid })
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
                          <td className="px-3 py-2 text-right font-mono font-semibold tabular-nums text-[#0F2936] whitespace-nowrap">
                            {formatCurrency(se.amount)}
                          </td>
                          {canManageCash && (
                            <td className="px-3 py-2 text-right whitespace-nowrap">
                              <div className="flex items-center justify-end gap-1">
                                <button
                                  type="button"
                                  onClick={() => startEditStudioExpense(se)}
                                  className="flex h-7 w-7 items-center justify-center rounded-full border border-[#C5E6EC] bg-white text-[#547585] hover:border-[#0284C7] hover:text-[#0284C7]"
                                  aria-label="Редактировать"
                                >
                                  <Pencil className="h-3 w-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onDeleteStudioExpense(se.id)}
                                  className="flex h-7 w-7 items-center justify-center rounded-full border border-[#C5E6EC] bg-white text-[#547585] hover:border-[#FDA4AF] hover:bg-[#FFF1F2] hover:text-[#E11D48]"
                                  aria-label="Удалить"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              </div>
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
