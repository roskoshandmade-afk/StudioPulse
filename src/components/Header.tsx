import React, { useState } from 'react';
import {
  ChevronDown,
  Database,
  Eye,
  LogOut,
  Menu,
  Palette,
  Plus,
  Shield,
  Smartphone,
  UserCheck,
  X,
} from 'lucide-react';
import {
  RolePermissions,
  StudioBrandSettings,
  StudioRole,
  StudioSubscriptionStatus,
  StudioTenantContext,
} from '../types';
import {
  canSeeAnyProjects,
  getDisplayStudioName,
  isBrandCustomized,
} from '../utils/rolesAndBrand';
import { SyncStatus } from '../utils/supabaseSync';
import { StudioLogo } from './StudioLogo';

export type WorkspaceTab = 'projects' | 'proposals' | 'library' | 'worklog' | 'team';

interface HeaderProps {
  activeRole: StudioRole;
  effectivePermissions?: RolePermissions;
  isDirectorUser?: boolean;
  directorReadOnlyMode?: boolean;
  roles: StudioRole[];
  brandSettings: StudioBrandSettings;
  tenant?: StudioTenantContext | null;
  activeTab: WorkspaceTab;
  selectedProjectName?: string;
  canCopyClientLink?: boolean;
  syncStatus: SyncStatus;
  hasPendingChanges?: boolean;
  pendingCount?: number;
  syncErrorHint?: string;
  onRoleChange: (roleId: string) => void;
  onToggleDirectorReadOnly?: () => void;
  onTabChange: (tab: WorkspaceTab) => void;
  onOpenNewProject?: () => void;
  onCopyClientLink?: () => void;
  onOpenBackup: () => void;
  onOpenBrandSettings: () => void;
  onOpenSupabaseSettings: () => void;
  onOpenInstallApp?: () => void;
  onSignOut?: () => void;
  onGoHome: () => void;
}

function getSubscriptionBadge(status?: StudioSubscriptionStatus): {
  label: string;
  className: string;
} {
  const normalized = (status || 'trial').toLowerCase();
  if (normalized === 'active' || normalized === 'pro' || normalized === 'paid') {
    return {
      label: 'PRO активна',
      className: 'border-[#0D9488]/30 bg-[#F0FDFA] text-[#0F766E]',
    };
  }
  if (normalized === 'past_due' || normalized === 'expired') {
    return {
      label: 'Нужна оплата',
      className: 'border-rose-300/70 bg-[#FFF1F2] text-[#E11D48]',
    };
  }
  if (normalized === 'canceled' || normalized === 'inactive') {
    return {
      label: 'Отменена',
      className: 'border-slate-300 bg-slate-100 text-slate-600',
    };
  }
  if (normalized === 'free') {
    return {
      label: 'Старт',
      className: 'border-[#0EA5E9]/25 bg-[#F0F9FF] text-[#0369A1]',
    };
  }
  return {
    label: 'Пробный период',
    className: 'border-[#0EA5E9]/25 bg-[#F0F9FF] text-[#0369A1]',
  };
}

export const SyncIndicator: React.FC<{
  status: SyncStatus;
  hasPendingChanges?: boolean;
  pendingCount?: number;
  errorHint?: string;
  onClick?: () => void;
}> = ({ status, hasPendingChanges = false, pendingCount = 0, errorHint, onClick }) => {
  const isSyncingState = status === 'syncing' || status === 'connecting';
  const isOfflineOrPending = !isSyncingState && (status === 'offline' || hasPendingChanges);
  const effectivePending = Math.max(pendingCount, hasPendingChanges ? 1 : 0);

  const dotClass = isSyncingState
    ? 'bg-[#0284C7] animate-pulse'
    : isOfflineOrPending
    ? effectivePending > 0
      ? 'bg-[#D97706]'
      : 'bg-[#E11D48]'
    : 'bg-[#0D9488]';

  const buttonClass = isSyncingState
    ? 'border-[#0284C7]/25 bg-[#F0F9FF]/90 text-[#0284C7] hover:bg-[#0284C7] hover:text-white'
    : isOfflineOrPending
    ? effectivePending > 0
      ? 'border-[#D97706]/30 bg-amber-50/85 text-[#B45309] hover:bg-[#D97706] hover:text-white'
      : 'border-rose-300/60 bg-rose-50/85 text-[#E11D48] hover:bg-[#E11D48] hover:text-white'
    : 'border-[#0EA5E9]/20 bg-white/80 text-[#0F766E] hover:border-[#0D9488]/40 hover:bg-[#F0FDFA]';

  const title = isSyncingState
    ? effectivePending > 0
      ? `Отправка офлайн-изменений (${effectivePending}) в Supabase...`
      : 'Синхронизация данных с Supabase...'
    : isOfflineOrPending
    ? effectivePending > 0
      ? `Офлайн: ${effectivePending} несинхронизированных правок сохранены локально и отправятся при восстановлении сети. ${errorHint || ''}`
      : `${errorHint || 'Нет связи с Supabase, изменения сохраняются локально'} · Нажмите для настройки`
    : 'Онлайн · Все изменения синхронизированы с Supabase · Нажмите для настроек';

  const renderLabel = () => {
    if (isSyncingState) {
      return <span>Синхронизация...</span>;
    }
    if (isOfflineOrPending) {
      if (effectivePending > 0) {
        return <span>Офлайн ({effectivePending})</span>;
      }
      return <span>Офлайн</span>;
    }
    return <span>Онлайн</span>;
  };

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium backdrop-blur-xs transition-colors whitespace-nowrap shrink-0 sm:px-3 ${buttonClass}`}
        title={title}
      >
        <span className={`h-1.5 w-1.5 rounded-full ${dotClass}`} aria-hidden="true" />
        {renderLabel()}
      </button>
    );
  }

  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full border border-[#0EA5E9]/20 bg-white/80 px-2.5 py-1 text-[11px] font-medium text-[#4C6D7C] backdrop-blur-xs whitespace-nowrap shrink-0 sm:px-3"
      title={title}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${dotClass}`} aria-hidden="true" />
      {renderLabel()}
    </span>
  );
};

export const Header: React.FC<HeaderProps> = ({
  activeRole,
  effectivePermissions,
  isDirectorUser = false,
  directorReadOnlyMode = false,
  roles,
  brandSettings,
  tenant,
  activeTab,
  syncStatus,
  hasPendingChanges = false,
  pendingCount = 0,
  syncErrorHint,
  onRoleChange,
  onToggleDirectorReadOnly,
  onTabChange,
  onOpenBackup,
  onOpenBrandSettings,
  onOpenSupabaseSettings,
  onOpenInstallApp,
  onSignOut,
  onGoHome,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const perms = effectivePermissions || activeRole.permissions;
  const isClientMode = Boolean(activeRole.isClientView);

  const canSeePulseTab = canSeeAnyProjects(perms) || perms.canViewStudioCashAndAnalytics;
  const canSeeProposalsTab =
    perms.canViewProposals || perms.canEditProposalsAndDocs || perms.canUseProposalBuilder;
  const canSeeLibraryTab =
    perms.canViewProposals ||
    perms.canEditProposalsAndDocs ||
    perms.canEditProjects ||
    perms.canManageSettingsAndRoles;
  const canSeeWorklogTab =
    perms.canViewGanttAndTasks ||
    perms.canEditProjects ||
    perms.canViewProjectFinances ||
    perms.canManageCashAndPayments ||
    perms.canManagePayroll ||
    perms.canViewStudioCashAndAnalytics;
  const canSeeTeamTab =
    perms.canViewTeamAndWorkload ||
    perms.canManagePayroll ||
    perms.canManageSettingsAndRoles ||
    isDirectorUser;
  const canSeeSettings = perms.canManageSettingsAndRoles && !perms.readOnlyMode;

  const useCompactRoleDropdown = roles.length > 3;
  const subscriptionBadge = getSubscriptionBadge(tenant?.subscriptionStatus);
  const brandConfigured = isBrandCustomized(brandSettings);
  const headerBrandLabel = getDisplayStudioName(brandSettings);

  return (
    <header className="no-print safe-top sticky top-0 z-30 w-full overflow-x-clip border-b border-[#0EA5E9]/14 bg-white/85 backdrop-blur-md shadow-[0_8px_28px_-12px_rgba(15,76,92,0.08)]">
      {/* Primary Top Bar */}
      <div className="mx-auto flex h-[66px] w-full max-w-[1440px] items-center justify-between gap-2 px-3 sm:gap-3 sm:px-6 xl:gap-4 xl:px-8">
        {/* Zone 1: White-Label Brand Logo + Unconfigured Brand Slot + Live Sync Status */}
        <div className="flex min-w-0 items-center gap-2 sm:gap-2.5 xl:gap-3">
          <button
            type="button"
            onClick={onGoHome}
            className="flex items-center transition-opacity hover:opacity-85 shrink-0"
            aria-label={`${headerBrandLabel} — на главную`}
          >
            <StudioLogo brand={brandSettings} compact={false} />
          </button>

          {!brandConfigured && !isClientMode && canSeeSettings && (
            <button
              type="button"
              onClick={onOpenBrandSettings}
              className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full border border-dashed border-[#0D9488]/55 bg-[#F0FDFA]/90 px-2.5 text-[11px] font-semibold text-[#0F766E] transition-colors hover:border-[#0D9488] hover:bg-[#0D9488] hover:text-white whitespace-nowrap sm:px-3"
              title="Загрузить логотип и настроить название вашей дизайн-студии"
            >
              <Plus className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />
              <span className="hidden sm:inline">Настроить бренд студии</span>
              <span className="sm:hidden">Бренд</span>
            </button>
          )}

          <SyncIndicator
            status={syncStatus}
            hasPendingChanges={hasPendingChanges}
            pendingCount={pendingCount}
            errorHint={syncErrorHint}
            onClick={!isClientMode && canSeeSettings ? onOpenSupabaseSettings : undefined}
          />

          {!isClientMode && perms.readOnlyMode && (
            <span
              className="hidden items-center gap-1 rounded-full border border-amber-300/80 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-[#B45309] whitespace-nowrap shrink-0 xl:inline-flex"
              title="Режим «Только просмотр» — все правки временно скрыты и заблокированы"
            >
              <Eye className="h-3 w-3 shrink-0" />
              Только просмотр
            </span>
          )}
        </div>

        {/* Zone 2: Single Desktop Navigation (strictly filtered by activeRole.permissions) */}
        {!isClientMode ? (
          <nav
            aria-label="Основная навигация"
            className="hidden min-w-0 items-center gap-0.5 rounded-full border border-[#0EA5E9]/16 bg-[#F2FAFC]/90 p-1 shadow-[inset_0_1px_0_rgba(255,255,255,0.8)] lg:flex xl:gap-1"
          >
            {canSeePulseTab && (
              <button
                type="button"
                onClick={() => onTabChange('projects')}
                className={`rounded-full px-2.5 py-1.5 text-[11px] font-medium transition-all whitespace-nowrap shrink-0 xl:px-3 xl:text-xs ${
                  activeTab === 'projects'
                    ? 'btn-pulse font-semibold'
                    : 'text-[#4C6D7C] hover:bg-white/85 hover:text-[#0F2936]'
                }`}
              >
                Пульс студии
              </button>
            )}
            {canSeeProposalsTab && (
              <button
                type="button"
                onClick={() => onTabChange('proposals')}
                className={`rounded-full px-2.5 py-1.5 text-[11px] font-medium transition-all whitespace-nowrap shrink-0 xl:px-3 xl:text-xs ${
                  activeTab === 'proposals'
                    ? 'btn-pulse font-semibold'
                    : 'text-[#4C6D7C] hover:bg-white/85 hover:text-[#0F2936]'
                }`}
              >
                Конструктор КП
              </button>
            )}
            {canSeeLibraryTab && (
              <button
                type="button"
                onClick={() => onTabChange('library')}
                className={`rounded-full px-2.5 py-1.5 text-[11px] font-medium transition-all whitespace-nowrap shrink-0 xl:px-3 xl:text-xs ${
                  activeTab === 'library'
                    ? 'btn-pulse font-semibold'
                    : 'text-[#4C6D7C] hover:bg-white/85 hover:text-[#0F2936]'
                }`}
              >
                Шаблоны и записи
              </button>
            )}
            {canSeeWorklogTab && (
              <button
                type="button"
                onClick={() => onTabChange('worklog')}
                className={`rounded-full px-2.5 py-1.5 text-[11px] font-medium transition-all whitespace-nowrap shrink-0 xl:px-3 xl:text-xs ${
                  activeTab === 'worklog'
                    ? 'btn-pulse font-semibold'
                    : 'text-[#4C6D7C] hover:bg-white/85 hover:text-[#0F2936]'
                }`}
              >
                Журнал и расходы
              </button>
            )}
            {canSeeTeamTab && (
              <button
                type="button"
                onClick={() => onTabChange('team')}
                className={`rounded-full px-2.5 py-1.5 text-[11px] font-medium transition-all whitespace-nowrap shrink-0 xl:px-3 xl:text-xs ${
                  activeTab === 'team'
                    ? 'btn-pulse font-semibold'
                    : 'text-[#4C6D7C] hover:bg-white/85 hover:text-[#0F2936]'
                }`}
              >
                Сотрудники и объёмы
              </button>
            )}
            {canSeeSettings && (
              <>
                <button
                  type="button"
                  onClick={onOpenBrandSettings}
                  className="inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-[11px] font-medium text-[#4C6D7C] transition-colors hover:bg-white/85 hover:text-[#0F2936] whitespace-nowrap shrink-0 xl:px-3 xl:text-xs"
                  title="Бренд, логотип и контакты студии"
                >
                  <Palette className="h-3.5 w-3.5 text-[#0D9488]" strokeWidth={1.7} />
                  <span>Бренд</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenBackup}
                  className="rounded-full px-2.5 py-1.5 text-[11px] font-medium text-[#4C6D7C] transition-colors hover:bg-white/85 hover:text-[#0F2936] whitespace-nowrap shrink-0 xl:px-3 xl:text-xs"
                >
                  Бэкап
                </button>
              </>
            )}
          </nav>
        ) : (
          <div className="hidden rounded-full border border-[#0EA5E9]/18 bg-[#F2FAFC]/90 px-4 py-1.5 text-xs font-medium text-[#4C6D7C] whitespace-nowrap lg:block">
            Режим предпросмотра для клиента
          </div>
        )}

        {/* Zone 3: Dynamic Role Switcher + SaaS Account Profile & Sign Out */}
        <div className="hidden items-center gap-2 md:flex shrink-0">
          {useCompactRoleDropdown ? (
            <div className="relative flex items-center">
              <Shield
                className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-[#0D9488]"
                strokeWidth={1.8}
              />
              <select
                aria-label="Переключатель активной роли"
                value={activeRole.id}
                onChange={(e) => onRoleChange(e.target.value)}
                className="h-9 max-w-[180px] appearance-none rounded-full border border-[#0D9488]/30 bg-gradient-to-r from-[#F0FDFA] to-[#F2FAFC] pr-8 pl-8 text-xs font-semibold text-[#0F2936] shadow-2xs transition-colors hover:border-[#0D9488] focus:border-[#0284C7] focus:outline-none cursor-pointer"
              >
                {roles.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                    {r.isProtectedOwner ? ' ★' : ''}
                  </option>
                ))}
              </select>
              <ChevronDown
                className="pointer-events-none absolute right-2.5 h-3.5 w-3.5 text-[#4C6D7C]"
                strokeWidth={1.8}
              />
            </div>
          ) : (
            <div
              className="flex items-center rounded-full border border-[#0EA5E9]/16 bg-[#F2FAFC]/90 p-0.5"
              role="group"
              aria-label="Переключатель режима роли"
            >
              {roles.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => onRoleChange(r.id)}
                  className={`rounded-full px-2.5 py-1.5 text-[11px] transition-all whitespace-nowrap shrink-0 xl:px-3 xl:text-xs ${
                    activeRole.id === r.id
                      ? 'btn-pulse font-semibold'
                      : 'font-medium text-[#4C6D7C] hover:text-[#0F2936]'
                  }`}
                >
                  {r.name}
                </button>
              ))}
            </div>
          )}

          {tenant && !tenant.isMasterAdmin && (
            <div className="flex items-center gap-1.5 rounded-full border border-[#0EA5E9]/16 bg-white/90 py-1 pr-1.5 pl-2.5">
              <div className="hidden flex-col leading-tight 2xl:flex">
                <span
                  className="max-w-[140px] truncate text-[11px] font-semibold text-[#0F2936]"
                  title={`${tenant.userEmail} · ${activeRole.name}`}
                >
                  {tenant.userEmail}
                </span>
                <span className="text-[10px] text-[#547585]">
                  {tenant.isOwner ? 'Владелец' : activeRole.name}
                </span>
              </div>
              <span
                className={`hidden rounded-full border px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap xl:inline-flex ${subscriptionBadge.className}`}
                title={`Статус подписки студии: ${subscriptionBadge.label}`}
              >
                {subscriptionBadge.label}
              </span>
              {onSignOut && (
                <button
                  type="button"
                  onClick={onSignOut}
                  className="inline-flex h-7 items-center gap-1 rounded-full border border-[#CBD5E1]/80 bg-[#F8FAFC] px-2.5 text-[11px] font-semibold text-[#334155] transition-colors hover:border-rose-300 hover:bg-[#FFF1F2] hover:text-[#E11D48]"
                  title={`Выйти из аккаунта (${tenant.userEmail})`}
                >
                  <LogOut className="h-3.5 w-3.5 shrink-0" strokeWidth={1.7} />
                  <span>Выйти</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* Mobile Menu Trigger (< md) */}
        <div className="flex items-center md:hidden shrink-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-[#0EA5E9]/20 bg-white/90 text-[#0F2936] transition-colors hover:border-[#0D9488]/45 hover:bg-[#F0FDFA]"
            aria-label={mobileMenuOpen ? 'Закрыть меню' : 'Открыть меню'}
            aria-expanded={mobileMenuOpen}
          >
            {mobileMenuOpen ? (
              <X className="h-4 w-4" strokeWidth={1.6} />
            ) : (
              <Menu className="h-4 w-4" strokeWidth={1.6} />
            )}
          </button>
        </div>
      </div>

      {/* Tablet Secondary Nav Strip (strictly hidden on lg+ and < md) */}
      <div className="hidden border-t border-[#0EA5E9]/10 bg-white/60 px-6 py-2 md:flex lg:hidden">
        <div className="mx-auto flex w-full max-w-[1440px] items-center justify-center">
          {!isClientMode ? (
            <nav
              aria-label="Навигация по разделам"
              className="flex flex-wrap items-center justify-center gap-1 rounded-full border border-[#0EA5E9]/16 bg-[#F2FAFC]/90 p-1"
            >
              {canSeePulseTab && (
                <button
                  type="button"
                  onClick={() => onTabChange('projects')}
                  className={`rounded-full px-3.5 py-1.5 text-xs transition-all whitespace-nowrap ${
                    activeTab === 'projects'
                      ? 'btn-pulse font-semibold'
                      : 'font-medium text-[#4C6D7C] hover:bg-white hover:text-[#0F2936]'
                  }`}
                >
                  Пульс студии
                </button>
              )}
              {canSeeProposalsTab && (
                <button
                  type="button"
                  onClick={() => onTabChange('proposals')}
                  className={`rounded-full px-3.5 py-1.5 text-xs transition-all whitespace-nowrap ${
                    activeTab === 'proposals'
                      ? 'btn-pulse font-semibold'
                      : 'font-medium text-[#4C6D7C] hover:bg-white hover:text-[#0F2936]'
                  }`}
                >
                  Конструктор КП
                </button>
              )}
              {canSeeLibraryTab && (
                <button
                  type="button"
                  onClick={() => onTabChange('library')}
                  className={`rounded-full px-3.5 py-1.5 text-xs transition-all whitespace-nowrap ${
                    activeTab === 'library'
                      ? 'btn-pulse font-semibold'
                      : 'font-medium text-[#4C6D7C] hover:bg-white hover:text-[#0F2936]'
                  }`}
                >
                  Шаблоны и записи
                </button>
              )}
              {canSeeWorklogTab && (
                <button
                  type="button"
                  onClick={() => onTabChange('worklog')}
                  className={`rounded-full px-3.5 py-1.5 text-xs transition-all whitespace-nowrap ${
                    activeTab === 'worklog'
                      ? 'btn-pulse font-semibold'
                      : 'font-medium text-[#4C6D7C] hover:bg-white hover:text-[#0F2936]'
                  }`}
                >
                  Журнал и расходы
                </button>
              )}
              {canSeeTeamTab && (
                <button
                  type="button"
                  onClick={() => onTabChange('team')}
                  className={`rounded-full px-3.5 py-1.5 text-xs transition-all whitespace-nowrap ${
                    activeTab === 'team'
                      ? 'btn-pulse font-semibold'
                      : 'font-medium text-[#4C6D7C] hover:bg-white hover:text-[#0F2936]'
                  }`}
                >
                  Сотрудники и объёмы
                </button>
              )}
              {canSeeSettings && (
                <>
                  <button
                    type="button"
                    onClick={onOpenBrandSettings}
                    className="rounded-full px-3.5 py-1.5 text-xs font-medium text-[#4C6D7C] transition-colors hover:bg-white hover:text-[#0F2936] whitespace-nowrap"
                  >
                    Бренд
                  </button>
                  <button
                    type="button"
                    onClick={onOpenBackup}
                    className="rounded-full px-3.5 py-1.5 text-xs font-medium text-[#4C6D7C] transition-colors hover:bg-white hover:text-[#0F2936] whitespace-nowrap"
                  >
                    Резервная копия
                  </button>
                </>
              )}
            </nav>
          ) : (
            <div className="rounded-full border border-[#0EA5E9]/18 bg-[#F2FAFC]/90 px-4 py-1 text-xs font-medium text-[#4C6D7C] whitespace-nowrap">
              Режим предпросмотра для клиента
            </div>
          )}
        </div>
      </div>

      {/* Mobile Dropdown Drawer (strictly hidden on md+) */}
      {mobileMenuOpen && (
        <div className="border-t border-[#0EA5E9]/14 bg-white/95 px-4 py-4 backdrop-blur-md md:hidden">
          <div className="space-y-4">
            {/* Authenticated SaaS Account Summary */}
            {tenant && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#0EA5E9]/16 bg-[#F4FBFD] px-3.5 py-2.5">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#0F2936]">
                    <UserCheck className="h-3.5 w-3.5 shrink-0 text-[#0D9488]" />
                    <span className="truncate">{tenant.userEmail}</span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-[#547585]">
                    <span>
                      {tenant.isMasterAdmin
                        ? 'MASTER DEV · Владелец'
                        : tenant.isOwner
                        ? 'Владелец студии'
                        : activeRole.name}
                    </span>
                    <span>·</span>
                    <span
                      className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold ${subscriptionBadge.className}`}
                    >
                      {subscriptionBadge.label}
                    </span>
                  </div>
                </div>
                {onSignOut && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      onSignOut();
                    }}
                    className="inline-flex h-8 items-center gap-1.5 rounded-full border border-rose-200 bg-white px-3 text-xs font-semibold text-[#E11D48] hover:bg-[#FFF1F2]"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    Выйти
                  </button>
                )}
              </div>
            )}

            <div className="space-y-2">
              <div className="text-[11px] font-medium text-[#4C6D7C]">
                Активный профиль / роль ({roles.length})
              </div>
              {useCompactRoleDropdown ? (
                <select
                  aria-label="Выбрать роль просмотра"
                  value={activeRole.id}
                  onChange={(e) => {
                    onRoleChange(e.target.value);
                    setMobileMenuOpen(false);
                  }}
                  className="h-10 w-full rounded-2xl border border-[#0D9488]/30 bg-[#F2FAFC] px-3.5 text-xs font-semibold text-[#0F2936]"
                >
                  {roles.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                      {r.isProtectedOwner ? ' (Владелец)' : ''}
                    </option>
                  ))}
                </select>
              ) : (
                <div
                  className="grid grid-cols-3 gap-1 rounded-full border border-[#0EA5E9]/16 bg-[#F2FAFC] p-1"
                  role="group"
                  aria-label="Переключатель режима роли"
                >
                  {roles.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => {
                        onRoleChange(r.id);
                        setMobileMenuOpen(false);
                      }}
                      className={`rounded-full py-2 text-xs transition-all ${
                        activeRole.id === r.id
                          ? 'btn-pulse font-semibold'
                          : 'font-medium text-[#4C6D7C]'
                      }`}
                    >
                      {r.name}
                    </button>
                  ))}
                </div>
              )}
              {isDirectorUser && onToggleDirectorReadOnly && !isClientMode && (
                <button
                  type="button"
                  onClick={() => {
                    onToggleDirectorReadOnly();
                    setMobileMenuOpen(false);
                  }}
                  className={`flex min-h-[38px] w-full items-center justify-between rounded-2xl border px-3.5 text-xs font-semibold transition-colors ${
                    directorReadOnlyMode
                      ? 'border-amber-300 bg-amber-50 text-[#B45309]'
                      : 'border-[#0EA5E9]/20 bg-white text-[#4C6D7C]'
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Eye className="h-3.5 w-3.5" />
                    Режим «Только просмотр»
                  </span>
                  <span>{directorReadOnlyMode ? 'Вкл' : 'Выкл'}</span>
                </button>
              )}
            </div>

            {!isClientMode && (
              <nav
                aria-label="Мобильная навигация"
                className="grid grid-cols-1 gap-1.5 border-t border-[#0EA5E9]/12 pt-3"
              >
                {canSeePulseTab && (
                  <button
                    type="button"
                    onClick={() => {
                      onTabChange('projects');
                      setMobileMenuOpen(false);
                    }}
                    className={`flex min-h-[40px] items-center justify-between rounded-2xl px-3.5 text-left text-sm ${
                      activeTab === 'projects'
                        ? 'btn-pulse font-semibold'
                        : 'font-medium text-[#0F2936] hover:bg-[#F2FAFC]'
                    }`}
                  >
                    Пульс студии
                  </button>
                )}
                {canSeeProposalsTab && (
                  <button
                    type="button"
                    onClick={() => {
                      onTabChange('proposals');
                      setMobileMenuOpen(false);
                    }}
                    className={`flex min-h-[40px] items-center justify-between rounded-2xl px-3.5 text-left text-sm ${
                      activeTab === 'proposals'
                        ? 'btn-pulse font-semibold'
                        : 'font-medium text-[#0F2936] hover:bg-[#F2FAFC]'
                    }`}
                  >
                    Конструктор КП
                  </button>
                )}
                {canSeeLibraryTab && (
                  <button
                    type="button"
                    onClick={() => {
                      onTabChange('library');
                      setMobileMenuOpen(false);
                    }}
                    className={`flex min-h-[40px] items-center justify-between rounded-2xl px-3.5 text-left text-sm ${
                      activeTab === 'library'
                        ? 'btn-pulse font-semibold'
                        : 'font-medium text-[#0F2936] hover:bg-[#F2FAFC]'
                    }`}
                  >
                    Шаблоны и записи
                  </button>
                )}
                {canSeeWorklogTab && (
                  <button
                    type="button"
                    onClick={() => {
                      onTabChange('worklog');
                      setMobileMenuOpen(false);
                    }}
                    className={`flex min-h-[40px] items-center justify-between rounded-2xl px-3.5 text-left text-sm ${
                      activeTab === 'worklog'
                        ? 'btn-pulse font-semibold'
                        : 'font-medium text-[#0F2936] hover:bg-[#F2FAFC]'
                    }`}
                  >
                    Журнал и расходы
                  </button>
                )}
                {canSeeTeamTab && (
                  <button
                    type="button"
                    onClick={() => {
                      onTabChange('team');
                      setMobileMenuOpen(false);
                    }}
                    className={`flex min-h-[40px] items-center justify-between rounded-2xl px-3.5 text-left text-sm ${
                      activeTab === 'team'
                        ? 'btn-pulse font-semibold'
                        : 'font-medium text-[#0F2936] hover:bg-[#F2FAFC]'
                    }`}
                  >
                    Сотрудники и объёмы
                  </button>
                )}
                {canSeeSettings && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        onOpenBrandSettings();
                        setMobileMenuOpen(false);
                      }}
                      className="flex min-h-[40px] items-center gap-2 rounded-2xl px-3.5 text-left text-sm font-medium text-[#0F2936] hover:bg-[#F2FAFC]"
                    >
                      <Palette className="h-4 w-4 text-[#0D9488]" strokeWidth={1.6} />
                      Бренд и логотип студии
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onOpenBackup();
                        setMobileMenuOpen(false);
                      }}
                      className="flex min-h-[40px] items-center gap-2 rounded-2xl px-3.5 text-left text-sm font-medium text-[#0F2936] hover:bg-[#F2FAFC]"
                    >
                      <Database className="h-4 w-4 text-[#0D9488]" strokeWidth={1.6} />
                      Резервная копия
                    </button>
                  </>
                )}
                {onOpenInstallApp && (
                  <button
                    type="button"
                    onClick={() => {
                      onOpenInstallApp();
                      setMobileMenuOpen(false);
                    }}
                    className="flex min-h-[40px] items-center gap-2 rounded-2xl px-3.5 text-left text-sm font-medium text-[#0F2936] hover:bg-[#F2FAFC]"
                  >
                    <Smartphone className="h-4 w-4 text-[#0D9488]" strokeWidth={1.6} />
                    Установить приложение
                  </button>
                )}
              </nav>
            )}
          </div>
        </div>
      )}
    </header>
  );
};
