import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  Eye,
  Lock,
  Palette,
  Pencil,
  Plus,
  Shield,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { createId } from '../data/demoData';
import {
  AllocationBasis,
  CostRoleGroup,
  PaymentType,
  Project,
  RolePermissions,
  StaffMember,
  StudioRole,
  StudioSettings,
  TeamMember,
} from '../types';
import { calculateSpecialistWorkload, formatCurrency } from '../utils/calculations';
import {
  countEnabledPermissions,
  FULL_OWNER_PERMISSIONS,
  ROLE_PERMISSION_META,
  ROLE_PRESETS,
} from '../utils/rolesAndBrand';

interface TeamViewProps {
  team: TeamMember[];
  projects: Project[];
  settings: StudioSettings;
  roles: StudioRole[];
  staffMembers: StaffMember[];
  activeRoleId: string;
  activePermissions: RolePermissions;
  selectedSpecialistKey: string | null;
  onSelectSpecialist: (key: string | null) => void;
  onSelectProject: (projectId: string) => void;
  onPreviewRole: (roleId: string) => void;
  onOpenBrandSettings: () => void;
  onAddRole: (role: StudioRole) => void;
  onUpdateRole: (role: StudioRole) => void;
  onDeleteRole: (role: StudioRole) => void;
  onAddStaffMember: (staff: StaffMember) => void;
  onUpdateStaffMember: (staff: StaffMember) => void;
  onDeleteStaffMember: (staff: StaffMember) => void;
  onAddMember: (member: TeamMember) => void;
  onUpdateMember: (member: TeamMember) => void;
  onDeleteMember: (member: TeamMember) => void;
  onUpdateSettings: (settings: StudioSettings) => void;
}

const COST_GROUPS: Array<Exclude<CostRoleGroup, 'Печать и логистика'>> = [
  'Дизайнер',
  'Визуализатор',
  'Чертёжник',
  'Замеры',
  'Комплектатор',
  'Руководитель проекта',
  'Прочие роли',
];

const CREATE_CUSTOM_ROLE_OPTION = '__create_custom_role__';

export const TeamView: React.FC<TeamViewProps> = ({
  team,
  projects,
  settings,
  roles,
  staffMembers,
  activeRoleId,
  activePermissions,
  selectedSpecialistKey,
  onSelectSpecialist,
  onSelectProject,
  onPreviewRole,
  onOpenBrandSettings,
  onAddRole,
  onUpdateRole,
  onDeleteRole,
  onAddStaffMember,
  onUpdateStaffMember,
  onDeleteStaffMember,
  onAddMember,
  onUpdateMember,
  onDeleteMember,
  onUpdateSettings,
}) => {
  // Payroll / Directory state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [showSpecialistsList, setShowSpecialistsList] = useState(true);
  const [showDirectory, setShowDirectory] = useState(false);

  const [roleTitle, setRoleTitle] = useState('');
  const [code, setCode] = useState('');
  const [costGroup, setCostGroup] =
    useState<Exclude<CostRoleGroup, 'Печать и логистика'>>('Дизайнер');
  const [paymentType, setPaymentType] = useState<PaymentType>('salary');
  const [monthlySalary, setMonthlySalary] = useState('100000');
  const [allocationBasis, setAllocationBasis] = useState<AllocationBasis>('area');
  const [pieceworkRate, setPieceworkRate] = useState('800');
  const [pieceworkUnit, setPieceworkUnit] = useState<'м²' | 'этап' | 'выезд'>('м²');
  const [fotLimitInput, setFotLimitInput] = useState(String(settings.defaultFotLimitPercent));

  // RBAC: Roles & Staff management state
  const [showAccessSection, setShowAccessSection] = useState(true);
  const [showStaffForm, setShowStaffForm] = useState(false);
  const [editingStaffId, setEditingStaffId] = useState<string | null>(null);
  const [staffName, setStaffName] = useState('');
  const [staffContact, setStaffContact] = useState('');
  const [selectedRoleChoice, setSelectedRoleChoice] = useState<string>(CREATE_CUSTOM_ROLE_OPTION);
  const [customRoleName, setCustomRoleName] = useState('');
  const [customRoleDescription, setCustomRoleDescription] = useState('');
  const [formPermissions, setFormPermissions] = useState<RolePermissions>({
    ...ROLE_PRESETS[0].permissions,
  });

  // Inline Role Editor modal/panel
  const [editingRoleId, setEditingRoleId] = useState<string | null>(null);
  const [editRoleName, setEditRoleName] = useState('');
  const [editRoleDescription, setEditRoleDescription] = useState('');
  const [editRolePerms, setEditRolePerms] = useState<RolePermissions>({
    ...ROLE_PRESETS[0].permissions,
  });

  const canManageRoles = activePermissions.canManageSettingsAndRoles;
  const canManagePayroll = activePermissions.canManagePayroll;

  const workloadMap = useMemo(() => calculateSpecialistWorkload(projects), [projects]);

  const specialists = useMemo(
    () => Object.values(workloadMap).sort((a, b) => b.totalBudget - a.totalBudget),
    [workloadMap]
  );

  const selectedSpecialist = selectedSpecialistKey
    ? workloadMap[selectedSpecialistKey] || null
    : null;

  const totalMonthlySalary = team
    .filter((m) => m.paymentType === 'salary')
    .reduce((acc, m) => acc + (Number(m.monthlySalary) || 0), 0);

  const staffAssignableRoles = useMemo(
    () => roles.filter((r) => !r.isClientView),
    [roles]
  );

  const roleMap = useMemo(() => new Map(roles.map((r) => [r.id, r])), [roles]);

  // --- Payroll Directory form handlers ---
  const resetForm = () => {
    setRoleTitle('');
    setCode('');
    setCostGroup('Дизайнер');
    setPaymentType('salary');
    setMonthlySalary('100000');
    setAllocationBasis('area');
    setPieceworkRate('800');
    setPieceworkUnit('м²');
    setEditingId(null);
    setShowAddForm(false);
  };

  const startEdit = (m: TeamMember) => {
    setEditingId(m.id);
    setShowAddForm(true);
    setShowDirectory(true);
    setRoleTitle(m.roleTitle);
    setCode(m.code);
    setCostGroup(m.costGroup);
    setPaymentType(m.paymentType);
    setMonthlySalary(String(m.monthlySalary || 0));
    setAllocationBasis(m.allocationBasis || 'area');
    setPieceworkRate(String(m.pieceworkRate || 0));
    setPieceworkUnit(m.pieceworkUnit || 'м²');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!roleTitle.trim()) return;

    const payload: TeamMember = {
      id: editingId || createId('tm'),
      roleTitle: roleTitle.trim(),
      code: (code.trim() || roleTitle.trim().slice(0, 3)).toUpperCase(),
      costGroup,
      paymentType,
      monthlySalary: paymentType === 'salary' ? Math.max(0, Number(monthlySalary) || 0) : 0,
      allocationBasis,
      pieceworkRate: paymentType === 'piecework' ? Math.max(0, Number(pieceworkRate) || 0) : 0,
      pieceworkUnit,
    };

    if (editingId) {
      onUpdateMember(payload);
    } else {
      onAddMember(payload);
    }
    resetForm();
  };

  const saveFotLimit = () => {
    const val = Math.min(100, Math.max(5, Number(fotLimitInput) || 45));
    setFotLimitInput(String(val));
    onUpdateSettings({ ...settings, defaultFotLimitPercent: val });
  };

  // --- Staff & Role Constructor handlers ---
  const resetStaffForm = () => {
    setEditingStaffId(null);
    setStaffName('');
    setStaffContact('');
    setSelectedRoleChoice(CREATE_CUSTOM_ROLE_OPTION);
    setCustomRoleName('');
    setCustomRoleDescription('');
    setFormPermissions({ ...ROLE_PRESETS[0].permissions });
    setShowStaffForm(false);
  };

  const openNewStaffOrRoleForm = () => {
    setEditingStaffId(null);
    setStaffName('');
    setStaffContact('');
    setSelectedRoleChoice(CREATE_CUSTOM_ROLE_OPTION);
    setCustomRoleName('');
    setCustomRoleDescription('');
    setFormPermissions({ ...ROLE_PRESETS[0].permissions });
    setShowAccessSection(true);
    setShowStaffForm(true);
  };

  const startEditStaff = (member: StaffMember) => {
    const existingRole = roleMap.get(member.roleId);
    setEditingStaffId(member.id);
    setStaffName(member.name);
    setStaffContact(member.contact || '');
    setSelectedRoleChoice(existingRole ? existingRole.id : CREATE_CUSTOM_ROLE_OPTION);
    setCustomRoleName(existingRole ? '' : member.positionTitle);
    setCustomRoleDescription(existingRole?.description || '');
    setFormPermissions(
      existingRole ? { ...existingRole.permissions } : { ...ROLE_PRESETS[0].permissions }
    );
    setShowAccessSection(true);
    setShowStaffForm(true);
  };

  const handleRoleChoiceChange = (nextChoice: string) => {
    setSelectedRoleChoice(nextChoice);
    if (nextChoice === CREATE_CUSTOM_ROLE_OPTION) {
      setFormPermissions({ ...ROLE_PRESETS[0].permissions });
      return;
    }
    const found = roleMap.get(nextChoice);
    if (found) {
      setFormPermissions({ ...found.permissions });
    }
  };

  const toggleFormPermission = (key: keyof RolePermissions) => {
    const chosenRole =
      selectedRoleChoice !== CREATE_CUSTOM_ROLE_OPTION ? roleMap.get(selectedRoleChoice) : null;
    if (chosenRole?.isProtectedOwner) return;
    setFormPermissions((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const applyPresetToForm = (presetId: string) => {
    const preset = ROLE_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    const chosenRole =
      selectedRoleChoice !== CREATE_CUSTOM_ROLE_OPTION ? roleMap.get(selectedRoleChoice) : null;
    if (chosenRole?.isProtectedOwner) return;
    setFormPermissions({ ...preset.permissions });
    if (selectedRoleChoice === CREATE_CUSTOM_ROLE_OPTION && !customRoleName.trim()) {
      setCustomRoleName(preset.suggestedTitle);
    }
  };

  const handleStaffAndRoleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedStaffName = staffName.trim();
    const isCreatingNewRole = selectedRoleChoice === CREATE_CUSTOM_ROLE_OPTION;
    const trimmedCustomRole = customRoleName.trim();

    if (isCreatingNewRole && !trimmedCustomRole) return;
    if (!isCreatingNewRole && !trimmedStaffName) return;

    let finalRoleId = selectedRoleChoice;
    let finalPositionTitle = '';

    if (isCreatingNewRole) {
      const newRole: StudioRole = {
        id: createId('role'),
        name: trimmedCustomRole,
        description: customRoleDescription.trim() || undefined,
        isSystem: false,
        isProtectedOwner: false,
        isClientView: false,
        permissions: { ...formPermissions },
      };
      onAddRole(newRole);
      finalRoleId = newRole.id;
      finalPositionTitle = newRole.name;
    } else {
      const targetRole = roleMap.get(selectedRoleChoice);
      if (targetRole) {
        finalPositionTitle = targetRole.name;
        if (!targetRole.isProtectedOwner) {
          onUpdateRole({
            ...targetRole,
            permissions: { ...formPermissions },
          });
        }
      }
    }

    if (trimmedStaffName) {
      const staffPayload: StaffMember = {
        id: editingStaffId || createId('staff'),
        name: trimmedStaffName,
        roleId: finalRoleId,
        positionTitle: finalPositionTitle || trimmedCustomRole || 'Специалист',
        contact: staffContact.trim() || undefined,
        active: true,
      };
      if (editingStaffId) {
        onUpdateStaffMember(staffPayload);
      } else {
        onAddStaffMember(staffPayload);
      }
    }

    resetStaffForm();
  };

  const openEditRole = (role: StudioRole) => {
    setEditingRoleId(role.id);
    setEditRoleName(role.name);
    setEditRoleDescription(role.description || '');
    setEditRolePerms(
      role.isProtectedOwner ? { ...FULL_OWNER_PERMISSIONS } : { ...role.permissions }
    );
  };

  const saveEditedRole = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRoleId) return;
    const original = roleMap.get(editingRoleId);
    if (!original) return;

    const updated: StudioRole = {
      ...original,
      name: original.isProtectedOwner
        ? original.name
        : editRoleName.trim() || original.name,
      description: editRoleDescription.trim() || undefined,
      permissions: original.isProtectedOwner
        ? { ...FULL_OWNER_PERMISSIONS }
        : { ...editRolePerms },
    };
    onUpdateRole(updated);
    setEditingRoleId(null);
  };

  const selectedRoleForForm =
    selectedRoleChoice !== CREATE_CUSTOM_ROLE_OPTION ? roleMap.get(selectedRoleChoice) : null;
  const isFormPermsLocked = Boolean(selectedRoleForForm?.isProtectedOwner);

  // Dedicated Specialist Detail Card (opened via «Перейти»)
  if (selectedSpecialist && canManagePayroll) {
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#0EA5E9]/14 pb-4">
          <div className="min-w-0">
            <button
              type="button"
              onClick={() => onSelectSpecialist(null)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0284C7] hover:underline"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Все сотрудники и объёмы
            </button>
            <h1 className="mt-1.5 text-2xl font-semibold tracking-tight text-[#0F2936]">
              {selectedSpecialist.displayName}
            </h1>
            <p className="mt-0.5 text-xs text-[#547585]">
              Участвует в {selectedSpecialist.projectsCount}{' '}
              {selectedSpecialist.projectsCount === 1 ? 'объекте' : 'объектах'}
            </p>
          </div>
        </div>

        {/* Key Figures */}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="bento-card p-4">
            <div className="text-[11px] text-[#547585]">Полный объём (план)</div>
            <div className="mt-1 font-mono text-lg font-bold tabular-nums text-[#0F2936]">
              {formatCurrency(selectedSpecialist.totalBudget)}
            </div>
          </div>
          <div className="bento-card p-4">
            <div className="text-[11px] text-[#547585]">К оплате сейчас</div>
            <div className="mt-1 font-mono text-lg font-bold tabular-nums text-[#0284C7]">
              {formatCurrency(selectedSpecialist.totalPayableNow)}
            </div>
          </div>
          <div className="bento-card-balance p-4">
            <div className="text-[11px] text-[#0F6E6E]">Выплачено</div>
            <div className="mt-1 font-mono text-lg font-bold tabular-nums text-[#0D9488]">
              {formatCurrency(selectedSpecialist.totalPaid)}
            </div>
          </div>
          <div className="bento-card p-4">
            <div className="text-[11px] text-[#547585]">Остаток к выплате</div>
            <div className="mt-1 font-mono text-lg font-bold tabular-nums text-[#B45309]">
              {formatCurrency(selectedSpecialist.totalRemaining)}
            </div>
          </div>
        </div>

        {/* Per-project Breakdown */}
        <section className="bento-card overflow-hidden">
          <div className="border-b border-[#0EA5E9]/12 bg-[#F4FAFC]/80 px-4 py-3.5 sm:px-6">
            <h2 className="text-sm font-semibold text-[#0F2936]">
              Распределение по объектам ({selectedSpecialist.projects.length})
            </h2>
          </div>
          <div className="divide-y divide-[#E4F3F7]">
            {selectedSpecialist.projects.map((share) => (
              <div
                key={share.projectId}
                className="flex flex-col justify-between gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:px-6"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-[#0F2936]">
                      {share.projectName}
                    </span>
                    <span className="rounded-full border border-[#C5E6EC] bg-[#F2FAFC] px-2 py-0.5 text-[10px] font-semibold text-[#4C6D7C]">
                      {share.projectStatus}
                    </span>
                  </div>
                  <div className="mt-1 text-xs text-[#547585]">
                    Роли: {share.roles.join(', ')} · Доля в загрузке:{' '}
                    <strong className="font-mono text-[#0F2936]">
                      {share.shareOfSpecialistPercent}%
                    </strong>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 sm:justify-end">
                  <div className="grid grid-cols-3 gap-3 text-right font-mono text-xs tabular-nums">
                    <div>
                      <div className="text-[10px] text-[#547585]">План</div>
                      <div className="font-semibold text-[#0F2936]">
                        {formatCurrency(share.budgetAmount)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-[#547585]">Выпл.</div>
                      <div className="font-semibold text-[#0D9488]">
                        {formatCurrency(share.paidAmount)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-[#547585]">Остаток</div>
                      <div className="font-semibold text-[#B45309]">
                        {formatCurrency(share.remainingAmount)}
                      </div>
                    </div>
                  </div>

                  {activePermissions.canViewProjects && (
                    <button
                      type="button"
                      onClick={() => onSelectProject(share.projectId)}
                      className="btn-pulse inline-flex h-8 items-center gap-1 rounded-full px-3 text-[11px] font-semibold whitespace-nowrap"
                    >
                      Объект
                      <ArrowRight className="h-3 w-3" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-3 border-b border-[#0EA5E9]/14 pb-4 md:flex-row md:items-end">
        <div>
          <div className="text-xs font-medium text-[#547585]">
            {canManageRoles && canManagePayroll
              ? 'Роли и права доступа, загрузка специалистов по объектам и справочник ставок ФОТ'
              : canManageRoles
              ? 'Конструктор ролей, сотрудников и ограничений прав доступа'
              : 'Загрузка специалистов по объектам, выплаты и справочник ставок ФОТ'}
          </div>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#0F2936] sm:text-3xl">
            Сотрудники и объёмы
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canManageRoles && (
            <>
              <button
                type="button"
                onClick={onOpenBrandSettings}
                className="flex min-h-[40px] items-center gap-1.5 rounded-full border border-[#0D9488]/30 bg-white/95 px-4 py-2 text-xs font-semibold text-[#0F766E] transition-colors hover:bg-[#F0FDFA] whitespace-nowrap shrink-0"
              >
                <Palette className="h-3.5 w-3.5" strokeWidth={1.8} />
                Бренд и логотип
              </button>
              <button
                type="button"
                onClick={openNewStaffOrRoleForm}
                className="btn-pulse flex min-h-[40px] items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0"
              >
                <UserPlus className="h-3.5 w-3.5" strokeWidth={1.8} />
                Добавить сотрудника / роль
              </button>
            </>
          )}
          {canManagePayroll && (
            <button
              type="button"
              onClick={() => {
                resetForm();
                setShowAddForm(true);
                setShowDirectory(true);
              }}
              className="flex min-h-[40px] items-center gap-1.5 rounded-full border border-[#0EA5E9]/25 bg-white px-4 py-2 text-xs font-semibold text-[#0F2936] hover:border-[#0284C7] whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" strokeWidth={1.8} />
              Ставка ФОТ
            </button>
          )}
        </div>
      </div>

      {/* =====================================================================
          1. RBAC: ROLES, STAFF & ACCESS PERMISSIONS CONSTRUCTOR
         ===================================================================== */}
      {canManageRoles && (
        <section className="bento-card overflow-hidden" aria-label="Роли и права доступа">
          <button
            type="button"
            onClick={() => setShowAccessSection((v) => !v)}
            className="flex w-full items-center justify-between gap-2 border-b border-[#0EA5E9]/12 bg-[#F4FAFC]/85 px-4 py-3.5 text-left sm:px-6"
          >
            <div className="flex min-w-0 items-center gap-2">
              <Shield className="h-4 w-4 shrink-0 text-[#0D9488]" />
              <span className="truncate text-sm font-semibold text-[#0F2936] sm:text-base">
                Роли, сотрудники и права доступа
              </span>
              <span className="rounded-full bg-white px-2 py-0.5 font-mono text-[11px] font-semibold text-[#0F2936]">
                {roles.length} рол. · {staffMembers.length} сотр.
              </span>
            </div>
            {showAccessSection ? (
              <ChevronUp className="h-4 w-4 shrink-0 text-[#547585]" />
            ) : (
              <ChevronDown className="h-4 w-4 shrink-0 text-[#547585]" />
            )}
          </button>

          {showAccessSection && (
            <div className="space-y-5 p-4 sm:p-6">
              {/* Add / Edit Staff + Custom Role Form */}
              {showStaffForm && (
                <form
                  onSubmit={handleStaffAndRoleSubmit}
                  className="rounded-2xl border border-[#0D9488]/28 bg-gradient-to-br from-[#F4FBFD] to-white p-4 sm:p-5"
                >
                  <div className="flex items-center justify-between border-b border-[#DDF0F4] pb-3">
                    <div>
                      <h2 className="text-sm font-bold text-[#0F2936]">
                        {editingStaffId
                          ? 'Редактировать сотрудника и его роль'
                          : 'Новый сотрудник и настройка роли доступа'}
                      </h2>
                      <p className="mt-0.5 text-[11px] text-[#547585]">
                        Выберите существующую должность или введите свою (например: «Старший
                        дизайнер», «Визуализатор», «Комплектатор», «Бухгалтер»)
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={resetStaffForm}
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[#4C6D7C] hover:bg-[#EEF8FA]"
                      aria-label="Закрыть форму сотрудника"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="mt-4 grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#4C6D7C]">
                        Имя сотрудника{' '}
                        {selectedRoleChoice !== CREATE_CUSTOM_ROLE_OPTION ? '*' : '(опционально)'}
                      </label>
                      <input
                        type="text"
                        required={selectedRoleChoice !== CREATE_CUSTOM_ROLE_OPTION}
                        value={staffName}
                        onChange={(e) => setStaffName(e.target.value)}
                        placeholder="Например: Анна Смирнова"
                        className="h-10 w-full rounded-xl border border-[#B5DFE8] bg-white px-3 text-sm text-[#0F2936] focus:border-[#0284C7] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#4C6D7C]">
                        Должность / роль доступа *
                      </label>
                      <select
                        value={selectedRoleChoice}
                        onChange={(e) => handleRoleChoiceChange(e.target.value)}
                        className="h-10 w-full rounded-xl border border-[#B5DFE8] bg-white px-3 text-sm font-medium text-[#0F2936] focus:border-[#0284C7] focus:outline-none"
                      >
                        <option value={CREATE_CUSTOM_ROLE_OPTION}>
                          + Создать свою должность / роль
                        </option>
                        {staffAssignableRoles.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.name}
                            {r.isProtectedOwner ? ' (владелец)' : ''}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#4C6D7C]">
                        Контакт / Telegram (опционально)
                      </label>
                      <input
                        type="text"
                        value={staffContact}
                        onChange={(e) => setStaffContact(e.target.value)}
                        placeholder="@username или телефон"
                        className="h-10 w-full rounded-xl border border-[#B5DFE8] bg-white px-3 text-sm text-[#0F2936] focus:border-[#0284C7] focus:outline-none"
                      />
                    </div>

                    {selectedRoleChoice === CREATE_CUSTOM_ROLE_OPTION && (
                      <>
                        <div className="sm:col-span-2 lg:col-span-2">
                          <label className="mb-1 block text-xs font-medium text-[#4C6D7C]">
                            Название новой должности *
                          </label>
                          <input
                            type="text"
                            required
                            value={customRoleName}
                            onChange={(e) => setCustomRoleName(e.target.value)}
                            placeholder="Старший дизайнер, Визуализатор, Комплектатор, Чертёжник, Бухгалтер..."
                            className="h-10 w-full rounded-xl border border-[#0D9488]/45 bg-white px-3 text-sm font-semibold text-[#0F2936] focus:border-[#0D9488] focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-medium text-[#4C6D7C]">
                            Описание роли
                          </label>
                          <input
                            type="text"
                            value={customRoleDescription}
                            onChange={(e) => setCustomRoleDescription(e.target.value)}
                            placeholder="Кратко о зоне ответственности"
                            className="h-10 w-full rounded-xl border border-[#B5DFE8] bg-white px-3 text-sm text-[#0F2936] focus:border-[#0284C7] focus:outline-none"
                          />
                        </div>
                      </>
                    )}
                  </div>

                  {/* Quick Permission Presets */}
                  {!isFormPermsLocked && (
                    <div className="mt-4">
                      <div className="mb-1.5 text-[11px] font-semibold text-[#4C6D7C]">
                        Быстрый пресет прав:
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {ROLE_PRESETS.map((preset) => (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => applyPresetToForm(preset.id)}
                            className="rounded-full border border-[#0EA5E9]/22 bg-white px-3 py-1 text-[11px] font-medium text-[#0F2936] transition-colors hover:border-[#0D9488] hover:bg-[#F0FDFA] hover:text-[#0F766E]"
                            title={preset.description}
                          >
                            {preset.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Granular RolePermissions Checkboxes */}
                  <div className="mt-4 rounded-xl border border-[#DDF0F4] bg-white p-3.5">
                    <div className="mb-2.5 flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#0F2936]">
                        Права доступа для{' '}
                        {selectedRoleChoice === CREATE_CUSTOM_ROLE_OPTION
                          ? customRoleName.trim() || 'новой роли'
                          : selectedRoleForForm?.name || 'роли'}
                      </span>
                      {isFormPermsLocked && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#F0FDFA] px-2.5 py-0.5 text-[10px] font-semibold text-[#0F766E]">
                          <Lock className="h-3 w-3" />
                          Защищённая роль владельца
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {ROLE_PERMISSION_META.map((meta) => {
                        const checked = isFormPermsLocked
                          ? true
                          : Boolean(formPermissions[meta.key]);
                        return (
                          <label
                            key={meta.key}
                            className={`flex items-start gap-2.5 rounded-xl border p-2.5 text-xs transition-colors ${
                              isFormPermsLocked
                                ? 'cursor-not-allowed border-[#E6F4F7] bg-[#F8FCFD] opacity-80'
                                : checked
                                ? 'cursor-pointer border-[#0D9488]/35 bg-[#F0FDFA]/65'
                                : 'cursor-pointer border-[#E6F4F7] bg-white hover:border-[#B5DFE8]'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              disabled={isFormPermsLocked}
                              onChange={() => toggleFormPermission(meta.key)}
                              className="mt-0.5 h-4 w-4 shrink-0 accent-[#0D9488]"
                            />
                            <span className="min-w-0">
                              <span className="block font-semibold text-[#0F2936]">
                                {meta.label}
                              </span>
                              <span className="mt-0.5 block text-[10px] leading-snug text-[#547585]">
                                {meta.description}
                              </span>
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-[#DDF0F4] pt-3.5">
                    <button
                      type="button"
                      onClick={resetStaffForm}
                      className="h-9 rounded-full border border-[#B5DFE8] bg-white px-4 text-xs font-semibold text-[#0F2936]"
                    >
                      Отмена
                    </button>
                    <button
                      type="submit"
                      className="btn-pulse h-9 rounded-full px-5 text-xs font-semibold"
                    >
                      {editingStaffId
                        ? 'Сохранить изменения'
                        : staffName.trim()
                        ? 'Сохранить сотрудника и роль'
                        : 'Создать роль доступа'}
                    </button>
                  </div>
                </form>
              )}

              {/* Inline Role Permission Editor */}
              {editingRoleId && (
                <form
                  onSubmit={saveEditedRole}
                  className="rounded-2xl border border-[#0284C7]/35 bg-[#F0F9FF]/60 p-4 sm:p-5"
                >
                  <div className="flex items-center justify-between border-b border-[#CBE7F6] pb-3">
                    <h3 className="text-sm font-bold text-[#0F2936]">
                      Настройка прав роли: {editRoleName}
                    </h3>
                    <button
                      type="button"
                      onClick={() => setEditingRoleId(null)}
                      className="flex h-7 w-7 items-center justify-center rounded-full text-[#4C6D7C] hover:bg-white"
                      aria-label="Закрыть редактор роли"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#4C6D7C]">
                        Название должности
                      </label>
                      <input
                        type="text"
                        required
                        value={editRoleName}
                        onChange={(e) => setEditRoleName(e.target.value)}
                        className="h-9 w-full rounded-xl border border-[#B5DFE8] bg-white px-3 text-xs font-semibold text-[#0F2936]"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#4C6D7C]">
                        Описание
                      </label>
                      <input
                        type="text"
                        value={editRoleDescription}
                        onChange={(e) => setEditRoleDescription(e.target.value)}
                        className="h-9 w-full rounded-xl border border-[#B5DFE8] bg-white px-3 text-xs text-[#0F2936]"
                      />
                    </div>
                  </div>

                  <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {ROLE_PERMISSION_META.map((meta) => (
                      <label
                        key={meta.key}
                        className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-2.5 text-xs ${
                          editRolePerms[meta.key]
                            ? 'border-[#0D9488]/35 bg-white'
                            : 'border-[#DCECF2] bg-white/70'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={editRolePerms[meta.key]}
                          onChange={() =>
                            setEditRolePerms((prev) => ({
                              ...prev,
                              [meta.key]: !prev[meta.key],
                            }))
                          }
                          className="mt-0.5 h-4 w-4 shrink-0 accent-[#0D9488]"
                        />
                        <span className="min-w-0">
                          <span className="block font-semibold text-[#0F2936]">{meta.label}</span>
                          <span className="mt-0.5 block text-[10px] text-[#547585]">
                            {meta.description}
                          </span>
                        </span>
                      </label>
                    ))}
                  </div>

                  <div className="mt-4 flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingRoleId(null)}
                      className="h-9 rounded-full border border-[#B5DFE8] bg-white px-4 text-xs font-semibold text-[#0F2936]"
                    >
                      Отмена
                    </button>
                    <button
                      type="submit"
                      className="btn-pulse h-9 rounded-full px-5 text-xs font-semibold"
                    >
                      Сохранить права
                    </button>
                  </div>
                </form>
              )}

              {/* Roles Matrix Cards */}
              <div>
                <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-xs font-bold uppercase tracking-wider text-[#4C6D7C]">
                    Настроенные роли студии ({roles.length})
                  </h2>
                  {!showStaffForm && (
                    <button
                      type="button"
                      onClick={openNewStaffOrRoleForm}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#0D9488] hover:underline"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Добавить роль или сотрудника
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
                  {roles.map((r) => {
                    const isCurrent = activeRoleId === r.id;
                    const enabledCount = countEnabledPermissions(r.permissions);
                    const assignedStaffCount = staffMembers.filter((s) => s.roleId === r.id).length;

                    return (
                      <div
                        key={r.id}
                        className={`flex min-w-0 flex-col justify-between rounded-2xl border p-4 transition-all ${
                          isCurrent
                            ? 'border-[#0D9488]/50 bg-gradient-to-br from-[#F0FDFA] to-white shadow-xs'
                            : 'border-[#0EA5E9]/16 bg-white/95'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="truncate text-sm font-bold text-[#0F2936]">
                                  {r.name}
                                </span>
                                {r.isProtectedOwner ? (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-[#F0FDFA] px-2 py-0.5 text-[10px] font-semibold text-[#0F766E]">
                                    <Lock className="h-2.5 w-2.5" />
                                    Владелец
                                  </span>
                                ) : r.isClientView ? (
                                  <span className="rounded-full bg-[#EEF8FA] px-2 py-0.5 text-[10px] font-semibold text-[#4C6D7C]">
                                    Гость
                                  </span>
                                ) : r.isSystem ? (
                                  <span className="rounded-full bg-[#F0F9FF] px-2 py-0.5 text-[10px] font-semibold text-[#0369A1]">
                                    Базовая
                                  </span>
                                ) : (
                                  <span className="rounded-full bg-[#F5F3FF] px-2 py-0.5 text-[10px] font-semibold text-[#6D28D9]">
                                    Своя роль
                                  </span>
                                )}
                              </div>
                              {r.description && (
                                <p className="mt-1 line-clamp-2 text-[11px] leading-snug text-[#547585]">
                                  {r.description}
                                </p>
                              )}
                            </div>

                            {!r.isClientView && (
                              <span className="shrink-0 rounded-full bg-[#F4FAFC] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#0F2936]">
                                {enabledCount}/7
                              </span>
                            )}
                          </div>

                          {/* Enabled Permission Chips */}
                          <div className="mt-3 flex flex-wrap gap-1">
                            {r.isClientView ? (
                              <span className="rounded-lg border border-[#DDF0F4] bg-[#F8FCFD] px-2 py-0.5 text-[10px] text-[#547585]">
                                Только клиентский экран хода проекта
                              </span>
                            ) : (
                              ROLE_PERMISSION_META.map((meta) => {
                                const on = r.permissions[meta.key];
                                return (
                                  <span
                                    key={meta.key}
                                    className={`rounded-lg px-2 py-0.5 text-[10px] font-medium ${
                                      on
                                        ? 'border border-[#0D9488]/25 bg-[#F0FDFA] text-[#0F766E]'
                                        : 'border border-transparent bg-[#F4F7F9] text-[#94A8B3] line-through'
                                    }`}
                                  >
                                    {meta.shortLabel}
                                  </span>
                                );
                              })
                            )}
                          </div>
                        </div>

                        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-[#E6F4F7] pt-3">
                          <span className="text-[11px] text-[#547585]">
                            {assignedStaffCount > 0 ? `Сотрудников: ${assignedStaffCount}` : 'Готова к проверке'}
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => onPreviewRole(r.id)}
                              disabled={isCurrent}
                              className={`inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-[11px] font-semibold transition-colors ${
                                isCurrent
                                  ? 'bg-[#0D9488] text-white'
                                  : 'border border-[#0D9488]/30 bg-[#F0FDFA] text-[#0F766E] hover:bg-[#0D9488] hover:text-white'
                              }`}
                              title="Посмотреть приложение глазами этой роли"
                            >
                              <Eye className="h-3 w-3" />
                              {isCurrent ? 'Активна' : 'Проверить'}
                            </button>

                            {!r.isProtectedOwner && !r.isClientView && (
                              <button
                                type="button"
                                onClick={() => openEditRole(r)}
                                className="flex h-7 w-7 items-center justify-center rounded-full border border-[#0EA5E9]/20 bg-white text-[#547585] hover:border-[#0284C7] hover:text-[#0284C7]"
                                aria-label={`Настроить права роли ${r.name}`}
                                title="Настроить права роли"
                              >
                                <Pencil className="h-3 w-3" />
                              </button>
                            )}

                            {!r.isSystem && !r.isProtectedOwner && (
                              <button
                                type="button"
                                onClick={() => onDeleteRole(r)}
                                className="flex h-7 w-7 items-center justify-center rounded-full border border-[#0EA5E9]/20 bg-white text-[#547585] hover:border-[#FDA4AF] hover:bg-[#FFF1F2] hover:text-[#E11D48]"
                                aria-label={`Удалить роль ${r.name}`}
                                title="Удалить роль"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Staff Members List */}
              {staffMembers.length > 0 && (
                <div className="border-t border-[#E1F2F6] pt-4">
                  <h2 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-[#4C6D7C]">
                    Сотрудники с назначенными ролями ({staffMembers.length})
                  </h2>
                  <div className="divide-y divide-[#E6F4F7] rounded-2xl border border-[#0EA5E9]/14 bg-white">
                    {staffMembers.map((st) => {
                      const assignedRole = roleMap.get(st.roleId);
                      return (
                        <div
                          key={st.id}
                          className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-semibold text-[#0F2936]">{st.name}</span>
                              <span className="rounded-full border border-[#0D9488]/25 bg-[#F0FDFA] px-2.5 py-0.5 text-[11px] font-semibold text-[#0F766E]">
                                {assignedRole?.name || st.positionTitle}
                              </span>
                              {st.contact && (
                                <span className="text-xs text-[#6B8B99]">{st.contact}</span>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5">
                            {assignedRole && (
                              <button
                                type="button"
                                onClick={() => onPreviewRole(assignedRole.id)}
                                className="inline-flex h-7 items-center gap-1 rounded-full border border-[#0EA5E9]/20 bg-[#F4FAFC] px-2.5 text-[11px] font-medium text-[#0F2936] hover:border-[#0D9488] hover:text-[#0D9488]"
                              >
                                <Eye className="h-3 w-3" />
                                Открыть как {assignedRole.name}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => startEditStaff(st)}
                              className="flex h-7 w-7 items-center justify-center rounded-full border border-[#0EA5E9]/18 bg-white text-[#547585] hover:border-[#0284C7] hover:text-[#0284C7]"
                              aria-label="Редактировать сотрудника"
                            >
                              <Pencil className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteStaffMember(st)}
                              className="flex h-7 w-7 items-center justify-center rounded-full border border-[#0EA5E9]/18 bg-white text-[#547585] hover:border-[#FDA4AF] hover:bg-[#FFF1F2] hover:text-[#E11D48]"
                              aria-label="Удалить сотрудника"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* =====================================================================
          2. PAYROLL & SPECIALIST VOLUMES (ONLY IF canManagePayroll)
         ===================================================================== */}
      {canManagePayroll && (
        <>
          {/* Collapsible Active Specialists & Volumes */}
          <section className="bento-card overflow-hidden">
            <button
              type="button"
              onClick={() => setShowSpecialistsList((v) => !v)}
              className="flex w-full items-center justify-between gap-2 border-b border-[#0EA5E9]/12 bg-[#F4FAFC]/80 px-4 py-3.5 text-left sm:px-6"
            >
              <div className="flex min-w-0 items-center gap-2">
                <Users className="h-4 w-4 shrink-0 text-[#0D9488]" />
                <span className="truncate text-sm font-semibold text-[#0F2936] sm:text-base">
                  Сотрудники и объёмы по проектам
                </span>
                <span className="rounded-full bg-white px-2 py-0.5 font-mono text-[11px] font-semibold text-[#0F2936]">
                  {specialists.length}
                </span>
              </div>
              {showSpecialistsList ? (
                <ChevronUp className="h-4 w-4 shrink-0 text-[#547585]" />
              ) : (
                <ChevronDown className="h-4 w-4 shrink-0 text-[#547585]" />
              )}
            </button>

            {showSpecialistsList && (
              <div className="p-4 sm:p-6">
                {specialists.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-[#C5E6EC] bg-[#F8FCFD] px-5 py-8 text-center text-xs text-[#547585]">
                    Исполнители появятся здесь автоматически после добавления строк команды в сметах
                    объектов.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {specialists.map((sp) => (
                      <div
                        key={sp.key}
                        className="flex min-w-0 flex-col justify-between rounded-2xl border border-[#0EA5E9]/16 bg-white/95 p-4"
                      >
                        <div className="min-w-0">
                          <div className="flex items-start justify-between gap-2">
                            <h2 className="truncate text-sm font-semibold text-[#0F2936]">
                              {sp.displayName}
                            </h2>
                            <span className="shrink-0 rounded-full bg-[#EEF8FA] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#0F766E]">
                              {sp.projectsCount} объ.
                            </span>
                          </div>

                          <div className="mt-3 grid grid-cols-3 gap-2 border-t border-[#0EA5E9]/10 pt-2.5 font-mono text-xs tabular-nums">
                            <div className="min-w-0">
                              <div className="text-[10px] text-[#547585]">Объём</div>
                              <div className="truncate font-semibold text-[#0F2936]">
                                {formatCurrency(sp.totalBudget)}
                              </div>
                            </div>
                            <div className="min-w-0">
                              <div className="text-[10px] text-[#547585]">Выпл.</div>
                              <div className="truncate font-semibold text-[#0D9488]">
                                {formatCurrency(sp.totalPaid)}
                              </div>
                            </div>
                            <div className="min-w-0 text-right">
                              <div className="text-[10px] text-[#547585]">Остаток</div>
                              <div className="truncate font-semibold text-[#B45309]">
                                {formatCurrency(sp.totalRemaining)}
                              </div>
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => onSelectSpecialist(sp.key)}
                          className="btn-pulse mt-3.5 flex h-9 w-full items-center justify-center gap-1.5 rounded-full text-xs font-semibold"
                        >
                          Перейти
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Summary & Global FOT Limit Settings */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="bento-card-balance p-5">
              <div className="text-xs font-medium text-[#0F6E6E]">Фиксированные оклады в месяц</div>
              <div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-[#0D9488]">
                {formatCurrency(totalMonthlySalary)}
              </div>
              <div className="mt-1 text-xs text-[#547585]">
                Штатных позиций:{' '}
                <span className="font-mono font-semibold text-[#0F2936]">
                  {team.filter((m) => m.paymentType === 'salary').length}
                </span>
              </div>
            </div>

            <div className="bento-card p-5">
              <div className="text-xs font-medium text-[#547585]">Сдельные позиции</div>
              <div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-[#0F2936]">
                {team.filter((m) => m.paymentType === 'piecework').length}
              </div>
              <div className="mt-1 text-xs text-[#547585]">
                Оплата по факту м² / этапов / выездов
              </div>
            </div>

            <div className="bento-card p-5">
              <div className="text-xs font-medium text-[#547585]">
                Лимит ФОТ по умолчанию (% от КП)
              </div>
              <div className="mt-2 flex items-center gap-2">
                <input
                  type="number"
                  min="5"
                  max="100"
                  value={fotLimitInput}
                  onChange={(e) => setFotLimitInput(e.target.value)}
                  className="h-9 w-20 rounded-xl border border-[#0EA5E9]/20 bg-white px-3 font-mono text-sm font-semibold tabular-nums text-[#0F2936] focus:border-[#0284C7] focus:outline-none"
                />
                <span className="font-mono text-sm text-[#547585]">%</span>
                <button
                  type="button"
                  onClick={saveFotLimit}
                  className="btn-pulse flex h-9 items-center gap-1 rounded-full px-4 text-xs font-semibold"
                >
                  <Check className="h-3.5 w-3.5" strokeWidth={1.8} />
                  Применить
                </button>
              </div>
              <div className="mt-1.5 text-[11px] text-[#547585]">
                Порог контроля ФОТ в объектах и «Рекомендуемой скидке» КП
              </div>
            </div>
          </div>

          {/* Add / Edit Position Form */}
          {showAddForm && (
            <form onSubmit={handleSubmit} className="bento-card p-5 sm:p-6">
              <div className="flex items-center justify-between border-b border-[#DDF0F4] pb-3">
                <h2 className="text-sm font-bold text-[#0F2936]">
                  {editingId ? 'Редактировать позицию команды' : 'Новая позиция / ставка ФОТ'}
                </h2>
                <button
                  type="button"
                  onClick={resetForm}
                  className="flex h-7 w-7 items-center justify-center rounded-full text-[#4C6D7C] hover:bg-[#EEF8FA]"
                  aria-label="Закрыть форму"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-[#4C6D7C]">
                    Должность / роль *
                  </label>
                  <input
                    type="text"
                    required
                    value={roleTitle}
                    onChange={(e) => setRoleTitle(e.target.value)}
                    placeholder="Например: Визуализатор 3D"
                    className="h-10 w-full rounded-xl border border-[#B5DFE8] bg-white px-3 text-sm text-[#0F2936]"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-[#4C6D7C]">
                    Код для Ганта
                  </label>
                  <input
                    type="text"
                    maxLength={5}
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder="ВИЗ"
                    className="h-10 w-full rounded-xl border border-[#B5DFE8] bg-white px-3 font-mono text-sm uppercase text-[#0F2936]"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-[#4C6D7C]">
                    Статья аналитики
                  </label>
                  <select
                    value={costGroup}
                    onChange={(e) =>
                      setCostGroup(e.target.value as Exclude<CostRoleGroup, 'Печать и логистика'>)
                    }
                    className="h-10 w-full rounded-xl border border-[#B5DFE8] bg-white px-3 text-sm text-[#0F2936]"
                  >
                    {COST_GROUPS.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-[#4C6D7C]">Тип оплаты</label>
                  <select
                    value={paymentType}
                    onChange={(e) => setPaymentType(e.target.value as PaymentType)}
                    className="h-10 w-full rounded-xl border border-[#B5DFE8] bg-white px-3 text-sm text-[#0F2936]"
                  >
                    <option value="salary">Ежемесячный оклад</option>
                    <option value="piecework">Сдельная (м² / этап)</option>
                  </select>
                </div>

                {paymentType === 'salary' ? (
                  <>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#4C6D7C]">
                        Оклад в месяц, ₽
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="1000"
                        value={monthlySalary}
                        onChange={(e) => setMonthlySalary(e.target.value)}
                        className="h-10 w-full rounded-xl border border-[#B5DFE8] bg-white px-3 font-mono text-sm tabular-nums text-[#0F2936]"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="mb-1 block text-xs font-medium text-[#4C6D7C]">
                        База распределения оклада
                      </label>
                      <select
                        value={allocationBasis}
                        onChange={(e) => setAllocationBasis(e.target.value as AllocationBasis)}
                        className="h-10 w-full rounded-xl border border-[#B5DFE8] bg-white px-3 text-sm text-[#0F2936]"
                      >
                        <option value="area">Пропорционально отработанным м² за месяц</option>
                        <option value="hours">Пропорционально отработанным часам за месяц</option>
                      </select>
                    </div>
                  </>
                ) : (
                  <>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#4C6D7C]">
                        Базовая ставка, ₽
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="50"
                        value={pieceworkRate}
                        onChange={(e) => setPieceworkRate(e.target.value)}
                        className="h-10 w-full rounded-xl border border-[#B5DFE8] bg-white px-3 font-mono text-sm tabular-nums text-[#0F2936]"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#4C6D7C]">
                        Единица расчёта
                      </label>
                      <select
                        value={pieceworkUnit}
                        onChange={(e) =>
                          setPieceworkUnit(e.target.value as 'м²' | 'этап' | 'выезд')
                        }
                        className="h-10 w-full rounded-xl border border-[#B5DFE8] bg-white px-3 text-sm text-[#0F2936]"
                      >
                        <option value="м²">за м²</option>
                        <option value="этап">за этап</option>
                        <option value="выезд">за выезд</option>
                      </select>
                    </div>
                  </>
                )}
              </div>

              <div className="mt-5 flex items-center justify-end gap-2.5 border-t border-[#DDF0F4] pt-4">
                <button
                  type="button"
                  onClick={resetForm}
                  className="min-h-[40px] rounded-full border border-[#B5DFE8] bg-white px-5 text-xs font-semibold text-[#0F2936]"
                >
                  Отмена
                </button>
                <button
                  type="submit"
                  className="btn-pulse min-h-[40px] rounded-full px-6 text-xs font-semibold"
                >
                  {editingId ? 'Сохранить' : 'Добавить'}
                </button>
              </div>
            </form>
          )}

          {/* Collapsible Team Directory Table */}
          <section className="bento-card overflow-hidden">
            <button
              type="button"
              onClick={() => setShowDirectory((v) => !v)}
              className="flex w-full items-center justify-between gap-2 px-4 py-3.5 text-left sm:px-6"
            >
              <span className="text-sm font-semibold text-[#0F2936]">
                Справочник должностей и ставок{' '}
                <span className="font-mono text-xs font-medium text-[#547585]">({team.length})</span>
              </span>
              {showDirectory ? (
                <ChevronUp className="h-4 w-4 text-[#547585]" />
              ) : (
                <ChevronDown className="h-4 w-4 text-[#547585]" />
              )}
            </button>

            {showDirectory && (
              <div className="overflow-x-auto border-t border-[#DDF0F4]">
                <table className="w-full min-w-[640px] border-collapse text-left">
                  <thead>
                    <tr className="border-b border-[#DDF0F4] bg-[#EEF8FA] text-[11px] font-semibold text-[#4C6D7C]">
                      <th className="px-4 py-3">Код</th>
                      <th className="px-4 py-3">Должность / Роль</th>
                      <th className="px-4 py-3">Статья затрат</th>
                      <th className="px-4 py-3">Формат оплаты</th>
                      <th className="px-4 py-3 text-right">Оклад / Ставка</th>
                      <th className="px-4 py-3 text-right">Действия</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E1F2F6]">
                    {team.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-5 py-8 text-center text-xs text-[#4C6D7C]">
                          Список должностей пуст.
                        </td>
                      </tr>
                    ) : (
                      team.map((m) => (
                        <tr key={m.id} className="hover:bg-[#F4FBFD]">
                          <td className="px-4 py-3">
                            <span className="inline-flex rounded-full border border-[#C5E6EC] bg-[#EEF8FA] px-2.5 py-0.5 font-mono text-xs font-bold text-[#0D9488]">
                              {m.code}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-sm font-semibold text-[#0F2936]">
                            {m.roleTitle}
                          </td>
                          <td className="px-4 py-3 text-xs text-[#4C6D7C]">{m.costGroup}</td>
                          <td className="px-4 py-3 text-xs text-[#0F2936]">
                            {m.paymentType === 'salary'
                              ? `Оклад · по ${m.allocationBasis === 'area' ? 'м²' : 'часам'}`
                              : `Сдельная · за ${m.pieceworkUnit}`}
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-xs font-bold tabular-nums text-[#0F2936] whitespace-nowrap">
                            {m.paymentType === 'salary'
                              ? `${formatCurrency(m.monthlySalary)} / мес`
                              : `${formatCurrency(m.pieceworkRate)} / ${m.pieceworkUnit}`}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => startEdit(m)}
                                className="flex h-8 w-8 items-center justify-center rounded-full border border-[#0EA5E9]/18 bg-white text-[#547585] hover:border-[#0284C7] hover:text-[#0284C7]"
                                aria-label="Редактировать"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteMember(m)}
                                className="flex h-8 w-8 items-center justify-center rounded-full border border-[#0EA5E9]/18 bg-white text-[#547585] hover:border-[#FDA4AF] hover:bg-[#FFF1F2] hover:text-[#E11D48]"
                                aria-label="Удалить"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
};
