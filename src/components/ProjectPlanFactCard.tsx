import React from 'react';
import { Info, ShieldCheck, AlertTriangle, TrendingUp } from 'lucide-react';
import { Project, ProjectFinanceSummary } from '../types';
import { formatCurrency } from '../utils/calculations';

interface ProjectPlanFactCardProps {
  project: Project;
  finance: ProjectFinanceSummary;
}

export const ProjectPlanFactCard: React.FC<ProjectPlanFactCardProps> = ({
  project,
  finance,
}) => {
  const fotLimit = finance.fotLimitPercent || 45;
  const fotProgressWidth = Math.min(
    100,
    Math.max(0, fotLimit > 0 ? (finance.fotPercentOfContract / fotLimit) * 100 : 0)
  );
  const costPaidPct =
    finance.totalCosts > 0 ? Math.round((finance.totalCostsPaid / finance.totalCosts) * 100) : 0;
  const payableNowPct =
    finance.totalCosts > 0 ? Math.round((finance.payableNowCosts / finance.totalCosts) * 100) : 0;

  return (
    <section aria-label="План-Факт объекта и ориентир ФОТ" className="bento-card overflow-hidden">
      <div className="flex flex-col justify-between gap-2 border-b border-[#0EA5E9]/14 px-6 py-4 sm:flex-row sm:items-center">
        <div>
          <div className="text-[11px] font-medium text-[#547585]">
            Прозрачная экономика объекта · Разделение полного плана и текущих обязательств
          </div>
          <h2 className="mt-0.5 text-base font-semibold tracking-tight text-[#0F2936]">
            План-Факт объекта и ориентир ФОТ {fotLimit}%
          </h2>
        </div>
        <span
          className={`inline-flex items-center gap-1.5 self-start rounded-full border px-3 py-1 font-mono text-[11px] font-semibold tabular-nums sm:self-auto ${
            finance.isOverFotLimit
              ? 'border-[#FDA4AF]/75 bg-[#FFF1F2] text-[#E11D48]'
              : 'border-[#0D9488]/25 bg-[#F0FDFA] text-[#0D9488]'
          }`}
        >
          {finance.isOverFotLimit ? (
            <AlertTriangle className="h-3.5 w-3.5" strokeWidth={1.8} />
          ) : (
            <ShieldCheck className="h-3.5 w-3.5" strokeWidth={1.8} />
          )}
          ФОТ {finance.fotPercentOfContract.toFixed(1)}% / {fotLimit}%
        </span>
      </div>

      {/* 3-Column Plan-Fact Matrix */}
      <div className="grid grid-cols-1 gap-4 border-b border-[#0EA5E9]/14 bg-[#F4FAFC]/80 p-6 lg:grid-cols-3">
        {/* Column 1: Client Revenue Plan vs Fact */}
        <div className="rounded-2xl border border-[#0EA5E9]/14 bg-white/95 p-4">
          <div className="flex items-center justify-between text-[11px] font-semibold text-[#547585]">
            <span>1. Выручка по КП (План → Факт)</span>
            <span className="font-mono text-[#0D9488]">{finance.paidPercent}%</span>
          </div>

          <div className="mt-3 space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-[#547585]">Полный план по договору</span>
              <span className="font-mono font-semibold tabular-nums text-[#0F2936]">
                {formatCurrency(finance.contractTotal)}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#547585]">Поступило фактически</span>
              <span className="font-mono font-semibold tabular-nums text-[#0D9488]">
                {formatCurrency(finance.paidTotal)}
              </span>
            </div>
            <div className="flex items-center justify-between border-t border-[#E1F2F6] pt-2">
              <span className="text-[#547585]">Остаток к поступлению</span>
              <span className="font-mono font-semibold tabular-nums text-[#0F2936]">
                {formatCurrency(finance.remainingTotal)}
              </span>
            </div>
          </div>

          <div className="mt-3 h-2 overflow-hidden rounded-full bg-[#E0F2FE]">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#0D9488] to-[#0EA5E9] transition-all"
              style={{ width: `${Math.min(100, finance.paidPercent)}%` }}
            />
          </div>
        </div>

        {/* Column 2: Costs Full Plan vs Payable Now vs Fact Paid */}
        <div className="rounded-2xl border border-[#0EA5E9]/14 bg-white/95 p-4">
          <div className="flex items-center justify-between text-[11px] font-semibold text-[#547585]">
            <span>2. Затраты и выплаты команде</span>
            <span className="font-mono text-[#0284C9]">выпл. {costPaidPct}%</span>
          </div>

          <div className="mt-3 space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-[#547585]">Полный план затрат (весь срок)</span>
              <span className="font-mono font-semibold tabular-nums text-[#0F2936]">
                {formatCurrency(finance.totalCosts)}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#0284C9]">К оплате сейчас ({payableNowPct}%)</span>
              <span className="font-mono font-semibold tabular-nums text-[#0284C9]">
                {formatCurrency(finance.payableNowCosts)}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#547585]">Выплачено фактически</span>
              <span className="font-mono font-semibold tabular-nums text-[#0D9488]">
                {formatCurrency(finance.totalCostsPaid)}
              </span>
            </div>
            <div className="flex items-center justify-between border-t border-[#E1F2F6] pt-2">
              <span className="text-[#547585]">Будущие этапы (не к оплате сейчас)</span>
              <span className="font-mono tabular-nums text-[#547585]">
                {formatCurrency(finance.futurePlannedCosts)}
              </span>
            </div>
          </div>

          <div className="mt-3 flex items-center justify-between rounded-xl bg-[#F4FAFC] px-2.5 py-1.5 text-[11px]">
            <span className="text-[#547585]">Долг к выплате сейчас:</span>
            <span
              className={`font-mono font-semibold tabular-nums ${
                finance.remainingPayableNow > 0 ? 'text-[#B45309]' : 'text-[#0D9488]'
              }`}
            >
              {formatCurrency(finance.remainingPayableNow)}
            </span>
          </div>
        </div>

        {/* Column 3: Cashbox vs Operative Balance vs Projected Margin */}
        <div
          className={`rounded-2xl p-4 ${
            finance.isNegativeMargin || finance.isCashNegative
              ? 'bento-card-risk'
              : 'bento-card-balance'
          }`}
        >
          <div className="flex items-center justify-between text-[11px] font-semibold text-[#0F2936]">
            <span className="inline-flex items-center gap-1.5">
              <TrendingUp className="h-3.5 w-3.5 text-[#0D9488]" />
              3. Касса и маржа объекта
            </span>
            <span
              className={`font-mono ${
                finance.isNegativeMargin ? 'text-[#E11D48]' : 'text-[#0D9488]'
              }`}
            >
              маржа {finance.projectedMarginPercent.toFixed(1)}%
            </span>
          </div>

          <div className="mt-3 space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-[#547585]">Факт в кассе объекта</span>
              <span
                className={`font-mono font-semibold tabular-nums ${
                  finance.actualCashBalance < 0 ? 'text-[#E11D48]' : 'text-[#0D9488]'
                }`}
              >
                {finance.actualCashBalance >= 0 ? '+' : ''}
                {formatCurrency(finance.actualCashBalance)}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#547585]">Оперативное сальдо (к оплате сейчас)</span>
              <span
                className={`font-mono font-semibold tabular-nums ${
                  finance.netBalanceFromPaid < 0 ? 'text-[#E11D48]' : 'text-[#0D9488]'
                }`}
              >
                {finance.netBalanceFromPaid >= 0 ? '+' : ''}
                {formatCurrency(finance.netBalanceFromPaid)}
              </span>
            </div>
            <div className="flex items-center justify-between border-t border-[#0EA5E9]/16 pt-2">
              <span className="font-medium text-[#0F2936]">Прогноз чистой прибыли (весь КП)</span>
              <span
                className={`font-mono font-bold tabular-nums ${
                  finance.projectedMarginAmount < 0 ? 'text-[#E11D48]' : 'text-[#0F2936]'
                }`}
              >
                {formatCurrency(finance.projectedMarginAmount)}
              </span>
            </div>
          </div>

          <p className="mt-2.5 text-[10px] leading-snug text-[#4C6D7C]">
            Оперативное сальдо сравнивает поступившие от клиента деньги{' '}
            <strong>только с затратами «К оплате сейчас»</strong> — будущие работы по следующим
            этапам не создают ложный кассовый разрыв.
          </p>
        </div>
      </div>

      {/* FOT 45% Benchmark Transparent Explanation Box */}
      <div className="bg-white/90 px-6 py-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-2.5">
            <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#E0F2FE] text-[#0284C9]">
              <Info className="h-4 w-4" />
            </div>
            <div className="space-y-1">
              <div className="text-xs font-semibold text-[#0F2936]">
                Ориентир ФОТ {fotLimit}% по проекту «{project.name}»
              </div>
              <p className="text-[11px] leading-relaxed text-[#4C6D7C]">
                Стандарт рентабельности дизайн-студии — удерживать производственный ФОТ команды
                (сдельщики + доля окладников: дизайнер, визуализатор, чертёжник, замеры,
                комплектация) в пределах <strong>{fotLimit}% от суммы КП</strong>. Остальные{' '}
                <strong>{Math.max(0, 100 - fotLimit)}%</strong> покрывают прямые накладные (печать,
                логистика: {formatCurrency(finance.directExpensesTotal)}), налоги, офис и чистую
                прибыль студии.
              </p>
            </div>
          </div>

          <div className="min-w-[260px] shrink-0 rounded-2xl border border-[#0EA5E9]/16 bg-[#F4FAFC] px-4 py-3">
            <div className="flex items-center justify-between text-[11px] text-[#547585]">
              <span>ФОТ план: {formatCurrency(finance.fotTotal)}</span>
              <span className="font-mono font-semibold text-[#0F2936]">
                Потолок {fotLimit}%: {formatCurrency(finance.maxFotBudgetAllowed)}
              </span>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-[#DCEFF4]">
              <div
                className={`h-full rounded-full transition-all ${
                  finance.isOverFotLimit
                    ? 'bg-[#E11D48]'
                    : fotProgressWidth >= 80
                    ? 'bg-[#D97706]'
                    : 'bg-[#0D9488]'
                }`}
                style={{ width: `${fotProgressWidth}%` }}
              />
            </div>
            <div className="mt-1.5 flex items-center justify-between font-mono text-[11px] tabular-nums">
              <span className="text-[#547585]">
                {finance.fotHeadroomAmount >= 0 ? 'Запас до лимита:' : 'Превышение лимита:'}
              </span>
              <span
                className={`font-semibold ${
                  finance.fotHeadroomAmount >= 0 ? 'text-[#0D9488]' : 'text-[#E11D48]'
                }`}
              >
                {finance.fotHeadroomAmount >= 0 ? '+' : '−'}
                {formatCurrency(Math.abs(finance.fotHeadroomAmount))}
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
