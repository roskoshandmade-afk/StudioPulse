import React from 'react';
import {
  Building2,
  CalendarPlus,
  ChevronDown,
  LogOut,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import {
  StudioDirectoryItem,
  StudioSubscriptionStatus,
  StudioTenantContext,
} from '../types';

interface MasterAdminBarProps {
  tenant: StudioTenantContext;
  studios: StudioDirectoryItem[];
  loadingStudios: boolean;
  extendingSubscription: boolean;
  onSwitchStudio: (studioId: string) => void;
  onRefreshStudios: () => void;
  onExtendSubscription: () => void;
  onSignOut: () => void;
}

function formatPaidUntil(iso?: string | null): string {
  if (!iso) return '';
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return '';
  try {
    return new Date(ts).toLocaleDateString('ru-RU', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  } catch {
    return '';
  }
}

function getMasterSubMeta(status?: StudioSubscriptionStatus): {
  label: string;
  pillClass: string;
} {
  const clean = (status || 'trial').toLowerCase();
  if (clean === 'active' || clean === 'pro' || clean === 'paid') {
    return {
      label: 'Активна',
      pillClass: 'border-emerald-400/35 bg-emerald-500/15 text-emerald-300',
    };
  }
  if (clean === 'past_due' || clean === 'expired') {
    return {
      label: 'Истекла',
      pillClass: 'border-rose-400/40 bg-rose-500/15 text-rose-300',
    };
  }
  if (clean === 'canceled' || clean === 'inactive') {
    return {
      label: 'Отменена',
      pillClass: 'border-slate-500/40 bg-slate-700/60 text-slate-300',
    };
  }
  if (clean === 'free') {
    return {
      label: 'Старт',
      pillClass: 'border-sky-400/35 bg-sky-500/15 text-sky-300',
    };
  }
  return {
    label: 'Триал',
    pillClass: 'border-amber-400/35 bg-amber-500/15 text-amber-200',
  };
}

/**
 * Super-Admin developer control strip (`MASTER DEV`):
 * Rendered strictly when `tenant.isMasterAdmin === true`.
 * Allows switching between all registered studios in `public.studios` with isolated local caches,
 * inspecting/renewing studio subscriptions (+30 days), and signing out via Supabase Auth.
 */
export const MasterAdminBar: React.FC<MasterAdminBarProps> = ({
  tenant,
  studios,
  loadingStudios,
  extendingSubscription,
  onSwitchStudio,
  onRefreshStudios,
  onExtendSubscription,
  onSignOut,
}) => {
  if (!tenant.isMasterAdmin) return null;

  const activeInList = studios.some((s) => s.id === tenant.studioId);
  const studioOptions: StudioDirectoryItem[] = activeInList
    ? studios
    : [
        {
          id: tenant.studioId,
          name: tenant.studioName,
          subscriptionStatus: tenant.subscriptionStatus,
          subscriptionPlan: tenant.subscriptionPlan,
          paidUntil: tenant.paidUntil ?? tenant.subscriptionEndsAt ?? null,
        },
        ...studios,
      ];

  const subMeta = getMasterSubMeta(tenant.subscriptionStatus);
  const paidUntilLabel = formatPaidUntil(tenant.paidUntil ?? tenant.subscriptionEndsAt);

  return (
    <div
      role="region"
      aria-label="Панель разработчика MASTER DEV"
      className="no-print border-b border-slate-700/80 bg-[#0F172A] text-slate-100"
    >
      <div className="mx-auto flex w-full max-w-[1440px] flex-wrap items-center justify-between gap-2 px-3 py-2 sm:px-6 xl:px-8">
        {/* Left: MASTER DEV badge & authenticated developer email */}
        <div className="flex min-w-0 items-center gap-2">
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-teal-400/40 bg-teal-500/15 px-2.5 py-0.5 font-mono text-[10px] font-bold tracking-[0.08em] text-teal-300">
            <ShieldCheck className="h-3 w-3 shrink-0" />
            <span>MASTER DEV</span>
          </span>
          <span
            className="truncate font-mono text-[11px] text-slate-300"
            title={`Супер-админ: ${tenant.userEmail}`}
          >
            {tenant.userEmail}
          </span>
        </div>

        {/* Center: Multi-Tenant Studio Switcher (all public.studios) */}
        <div className="flex min-w-0 flex-1 items-center gap-1.5 sm:max-w-[360px]">
          <div className="relative flex min-w-0 flex-1 items-center">
            <Building2 className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-teal-400" />
            <select
              aria-label="Переключить студию разработчика"
              value={tenant.studioId}
              onChange={(e) => {
                if (e.target.value && e.target.value !== tenant.studioId) {
                  onSwitchStudio(e.target.value);
                }
              }}
              className="h-8 w-full appearance-none truncate rounded-full border border-slate-600/90 bg-slate-800/95 pr-7 pl-8 text-xs font-medium text-white transition-colors hover:border-teal-400/70 focus:border-teal-400 focus:outline-none cursor-pointer"
            >
              {studioOptions.map((st) => {
                const stMeta = getMasterSubMeta(st.subscriptionStatus);
                return (
                  <option key={st.id} value={st.id} className="bg-[#0F172A] text-white">
                    {st.name} · {stMeta.label}
                  </option>
                );
              })}
            </select>
            <ChevronDown className="pointer-events-none absolute right-2.5 h-3.5 w-3.5 text-slate-400" />
          </div>

          <button
            type="button"
            onClick={onRefreshStudios}
            disabled={loadingStudios}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-slate-600/80 bg-slate-800/90 text-slate-300 transition-colors hover:border-teal-400/70 hover:text-white disabled:opacity-50"
            title="Обновить список студий"
            aria-label="Обновить список студий"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loadingStudios ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {/* Right: Subscription status + Renew +30 days + Sign Out */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 text-[11px]">
            <span
              className={`inline-flex items-center rounded-full border px-2 py-0.5 font-semibold whitespace-nowrap ${subMeta.pillClass}`}
            >
              {subMeta.label}
            </span>
            {paidUntilLabel && (
              <span className="font-mono text-[11px] text-slate-300 whitespace-nowrap">
                до {paidUntilLabel}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={onExtendSubscription}
            disabled={extendingSubscription}
            className="inline-flex h-8 items-center gap-1.5 rounded-full bg-teal-500 px-3 text-[11px] font-semibold text-slate-950 transition-colors hover:bg-teal-400 disabled:opacity-60 whitespace-nowrap"
          >
            <CalendarPlus className={`h-3.5 w-3.5 shrink-0 ${extendingSubscription ? 'animate-pulse' : ''}`} />
            <span>{extendingSubscription ? 'Продление...' : 'Продлить подписку +30 дней'}</span>
          </button>

          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex h-8 items-center gap-1 rounded-full border border-slate-600/80 bg-slate-800/90 px-3 text-[11px] font-semibold text-slate-200 transition-colors hover:border-rose-400/60 hover:bg-rose-500/20 hover:text-rose-200 whitespace-nowrap"
            title="Выйти из мастер-аккаунта"
          >
            <LogOut className="h-3.5 w-3.5 shrink-0" />
            <span>Выйти</span>
          </button>
        </div>
      </div>
    </div>
  );
};
