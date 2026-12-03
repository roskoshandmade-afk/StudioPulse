import {
  RolePermissions,
  StaffMember,
  StudioBrandSettings,
  StudioRole,
} from '../types';

export const PLATFORM_BRAND_NAME = 'Пульс Студии';
export const PLATFORM_BRAND_SUBTITLE = 'StudioPulse';
export const PLATFORM_DEFAULT_TITLE = 'Пульс Студии — управление дизайн-студией';

const GENERIC_UNCONFIGURED_NAMES = new Set([
  '',
  'пульс студии',
  'студия пульс',
  'studiopulse',
  'studio pulse',
  'новая студия дизайна',
  'моя студия',
  'моя дизайн-студия',
  'песочница разработчика',
]);

export const DEFAULT_BRAND_SETTINGS: StudioBrandSettings = {
  studioName: '',
  studioTagline: '',
  studioContacts: '',
  studioWebsiteOrContacts: '',
  customLogoDataUrl: undefined,
  isConfigured: false,
};

export const FULL_OWNER_PERMISSIONS: RolePermissions = {
  canViewProjects: true,
  canEditProjects: true,
  canViewProjectFinances: true,
  canViewStudioCashAndAnalytics: true,
  canManagePayroll: true,
  canUseProposalBuilder: true,
  canManageSettingsAndRoles: true,
};

export const DEFAULT_ASSISTANT_PERMISSIONS: RolePermissions = {
  canViewProjects: true,
  canEditProjects: true,
  canViewProjectFinances: true,
  canViewStudioCashAndAnalytics: true,
  canManagePayroll: true,
  canUseProposalBuilder: true,
  canManageSettingsAndRoles: false,
};

export const CLIENT_PERMISSIONS: RolePermissions = {
  canViewProjects: false,
  canEditProjects: false,
  canViewProjectFinances: false,
  canViewStudioCashAndAnalytics: false,
  canManagePayroll: false,
  canUseProposalBuilder: false,
  canManageSettingsAndRoles: false,
};

export const DEFAULT_ROLES: StudioRole[] = [
  {
    id: 'director',
    name: 'Руководитель',
    description: 'Владелец студии · полный финансовый, операционный и административный доступ',
    isSystem: true,
    isProtectedOwner: true,
    permissions: { ...FULL_OWNER_PERMISSIONS },
  },
  {
    id: 'assistant',
    name: 'Помощник',
    description: 'Ведение объектов, КП и операционный контроль студии',
    isSystem: true,
    permissions: { ...DEFAULT_ASSISTANT_PERMISSIONS },
  },
  {
    id: 'client',
    name: 'Клиент',
    description: 'Гостевой просмотр хода проекта без внутренних финансов и ФОТ',
    isSystem: true,
    isClientView: true,
    permissions: { ...CLIENT_PERMISSIONS },
  },
];

export interface RolePermissionMeta {
  key: keyof RolePermissions;
  label: string;
  shortLabel: string;
  description: string;
}

export const ROLE_PERMISSION_META: RolePermissionMeta[] = [
  {
    key: 'canViewProjects',
    label: 'Просмотр карточек проектов и диаграммы Ганта',
    shortLabel: 'Проекты и Гант',
    description: 'Доступ к списку объектов, срокам, задачам и документам проекта',
  },
  {
    key: 'canEditProjects',
    label: 'Создание и редактирование проектов, задач и этапов',
    shortLabel: 'Редактирование',
    description: 'Создание новых объектов, изменение статусов, прогресса Ганта и выработки',
  },
  {
    key: 'canViewProjectFinances',
    label: 'Просмотр бюджета, маржи и ФОТ внутри проекта',
    shortLabel: 'Финансы проекта',
    description: 'Сумма договора, этапы оплаты клиента, смета команды, ФОТ и прямые чеки',
  },
  {
    key: 'canViewStudioCashAndAnalytics',
    label: 'Касса студии, прогноз за месяц, прочие расходы и графики',
    shortLabel: 'Касса и аналитика',
    description: 'Остаток в кассе, прогноз «голого» остатка, налоги/аренда и общие графики',
  },
  {
    key: 'canManagePayroll',
    label: 'Оклады, выплаты и раздел «Сотрудники и объёмы»',
    shortLabel: 'Оклады и объёмы',
    description: 'Загрузка специалистов по объектам, выплаты, ставки и лимит ФОТ',
  },
  {
    key: 'canUseProposalBuilder',
    label: 'Доступ к «Конструктору КП»',
    shortLabel: 'Конструктор КП',
    description: 'Расчёт коммерческих предложений, рекомендуемая скидка и выгрузка PDF',
  },
  {
    key: 'canManageSettingsAndRoles',
    label: 'Управление ролями, брендингом и резервными копиями',
    shortLabel: 'Роли и бренд',
    description: 'Настройка прав доступа, логотип/название студии, Supabase и JSON-бэкапы',
  },
];

export interface RolePreset {
  id: string;
  label: string;
  suggestedTitle: string;
  description: string;
  permissions: RolePermissions;
}

export const ROLE_PRESETS: RolePreset[] = [
  {
    id: 'senior_designer',
    label: 'Старший дизайнер',
    suggestedTitle: 'Старший дизайнер',
    description: 'Ведёт проекты, задачи и Гант, формирует КП без доступа к кассе и окладам',
    permissions: {
      canViewProjects: true,
      canEditProjects: true,
      canViewProjectFinances: false,
      canViewStudioCashAndAnalytics: false,
      canManagePayroll: false,
      canUseProposalBuilder: true,
      canManageSettingsAndRoles: false,
    },
  },
  {
    id: 'visualizer',
    label: 'Визуализатор / Чертёжник',
    suggestedTitle: 'Визуализатор',
    description: 'Только карточки проектов, материалы и график Ганта (без цифр и финансов)',
    permissions: {
      canViewProjects: true,
      canEditProjects: false,
      canViewProjectFinances: false,
      canViewStudioCashAndAnalytics: false,
      canManagePayroll: false,
      canUseProposalBuilder: false,
      canManageSettingsAndRoles: false,
    },
  },
  {
    id: 'complectator',
    label: 'Комплектатор',
    suggestedTitle: 'Комплектатор',
    description: 'Проекты, редактирование задач и просмотр бюджета проекта без общей кассы',
    permissions: {
      canViewProjects: true,
      canEditProjects: true,
      canViewProjectFinances: true,
      canViewStudioCashAndAnalytics: false,
      canManagePayroll: false,
      canUseProposalBuilder: false,
      canManageSettingsAndRoles: false,
    },
  },
  {
    id: 'accountant',
    label: 'Бухгалтер / Финансист',
    suggestedTitle: 'Бухгалтер',
    description: 'Финансы проектов, касса, расходы студии и ФОТ без редактирования дизайна',
    permissions: {
      canViewProjects: true,
      canEditProjects: false,
      canViewProjectFinances: true,
      canViewStudioCashAndAnalytics: true,
      canManagePayroll: true,
      canUseProposalBuilder: false,
      canManageSettingsAndRoles: false,
    },
  },
  {
    id: 'manager',
    label: 'Менеджер / Партнёр',
    suggestedTitle: 'Руководитель проектов',
    description: 'Полное ведение объектов, КП, финансов и команды без смены прав владельца',
    permissions: {
      canViewProjects: true,
      canEditProjects: true,
      canViewProjectFinances: true,
      canViewStudioCashAndAnalytics: true,
      canManagePayroll: true,
      canUseProposalBuilder: true,
      canManageSettingsAndRoles: false,
    },
  },
];

export function normalizeRolePermissions(
  raw: Partial<RolePermissions> | undefined,
  fallback: RolePermissions
): RolePermissions {
  const src = raw && typeof raw === 'object' ? raw : {};
  return {
    canViewProjects:
      typeof src.canViewProjects === 'boolean' ? src.canViewProjects : fallback.canViewProjects,
    canEditProjects:
      typeof src.canEditProjects === 'boolean' ? src.canEditProjects : fallback.canEditProjects,
    canViewProjectFinances:
      typeof src.canViewProjectFinances === 'boolean'
        ? src.canViewProjectFinances
        : fallback.canViewProjectFinances,
    canViewStudioCashAndAnalytics:
      typeof src.canViewStudioCashAndAnalytics === 'boolean'
        ? src.canViewStudioCashAndAnalytics
        : fallback.canViewStudioCashAndAnalytics,
    canManagePayroll:
      typeof src.canManagePayroll === 'boolean'
        ? src.canManagePayroll
        : fallback.canManagePayroll,
    canUseProposalBuilder:
      typeof src.canUseProposalBuilder === 'boolean'
        ? src.canUseProposalBuilder
        : fallback.canUseProposalBuilder,
    canManageSettingsAndRoles:
      typeof src.canManageSettingsAndRoles === 'boolean'
        ? src.canManageSettingsAndRoles
        : fallback.canManageSettingsAndRoles,
  };
}

/**
 * Guarantees built-in roles ('director', 'assistant', 'client') always exist,
 * locks 'director' with immutable full owner permissions, and appends all custom roles.
 */
export function resolveStudioRoles(customRoles?: StudioRole[]): StudioRole[] {
  const input = Array.isArray(customRoles) ? customRoles : [];
  const byId = new Map<string, StudioRole>();

  for (const r of input) {
    if (!r || typeof r !== 'object' || typeof r.id !== 'string' || !r.id.trim()) continue;
    byId.set(r.id, r);
  }

  const directorSaved = byId.get('director');
  const assistantSaved = byId.get('assistant');
  const clientSaved = byId.get('client');

  const director: StudioRole = {
    id: 'director',
    name: directorSaved?.name?.trim() || 'Руководитель',
    description:
      directorSaved?.description?.trim() ||
      'Владелец студии · полный финансовый, операционный и административный доступ',
    isSystem: true,
    isProtectedOwner: true,
    permissions: { ...FULL_OWNER_PERMISSIONS },
  };

  const assistant: StudioRole = {
    id: 'assistant',
    name: assistantSaved?.name?.trim() || 'Помощник',
    description:
      assistantSaved?.description?.trim() || 'Ведение объектов, КП и операционный контроль студии',
    isSystem: true,
    permissions: normalizeRolePermissions(
      assistantSaved?.permissions,
      DEFAULT_ASSISTANT_PERMISSIONS
    ),
  };

  const client: StudioRole = {
    id: 'client',
    name: clientSaved?.name?.trim() || 'Клиент',
    description:
      clientSaved?.description?.trim() ||
      'Гостевой просмотр хода проекта без внутренних финансов и ФОТ',
    isSystem: true,
    isClientView: true,
    permissions: { ...CLIENT_PERMISSIONS },
  };

  const extras: StudioRole[] = [];
  for (const r of input) {
    if (!r || typeof r !== 'object' || !r.id) continue;
    if (r.id === 'director' || r.id === 'assistant' || r.id === 'client') continue;
    extras.push({
      id: r.id,
      name: (r.name || 'Сотрудник').trim(),
      description: r.description?.trim() || undefined,
      isSystem: false,
      isProtectedOwner: false,
      isClientView: false,
      permissions: normalizeRolePermissions(r.permissions, ROLE_PRESETS[0].permissions),
    });
  }

  return [director, assistant, ...extras, client];
}

export function normalizeStaffMembers(raw: unknown): StaffMember[] {
  if (!Array.isArray(raw)) return [];
  const result: StaffMember[] = [];
  for (let i = 0; i < raw.length; i++) {
    const item = raw[i] as Partial<StaffMember> | null;
    if (!item || typeof item !== 'object') continue;
    const name = typeof item.name === 'string' ? item.name.trim() : '';
    if (!name) continue;
    result.push({
      id: typeof item.id === 'string' && item.id.trim() ? item.id : `staff_${i}`,
      name,
      roleId: typeof item.roleId === 'string' && item.roleId.trim() ? item.roleId : 'assistant',
      positionTitle:
        typeof item.positionTitle === 'string' && item.positionTitle.trim()
          ? item.positionTitle.trim()
          : 'Специалист',
      contact:
        typeof item.contact === 'string' && item.contact.trim() ? item.contact.trim() : undefined,
      active: item.active !== false,
    });
  }
  return result;
}

export function isGenericStudioName(name?: string | null): boolean {
  const clean = (name || '').trim().toLowerCase();
  return GENERIC_UNCONFIGURED_NAMES.has(clean);
}

export function getBrandContacts(brand?: Partial<StudioBrandSettings> | null): string {
  if (!brand || typeof brand !== 'object') return '';
  const primary = typeof brand.studioContacts === 'string' ? brand.studioContacts.trim() : '';
  if (primary) return primary;
  return typeof brand.studioWebsiteOrContacts === 'string'
    ? brand.studioWebsiteOrContacts.trim()
    : '';
}

export function getDisplayStudioName(brand?: Partial<StudioBrandSettings> | null): string {
  const name = typeof brand?.studioName === 'string' ? brand.studioName.trim() : '';
  return name || PLATFORM_BRAND_NAME;
}

export function isBrandCustomized(brand?: Partial<StudioBrandSettings> | null): boolean {
  if (!brand || typeof brand !== 'object') return false;
  if (typeof brand.isConfigured === 'boolean') {
    return brand.isConfigured;
  }
  const hasLogo =
    typeof brand.customLogoDataUrl === 'string' &&
    brand.customLogoDataUrl.startsWith('data:image/');
  const hasCustomName =
    typeof brand.studioName === 'string' && !isGenericStudioName(brand.studioName);
  return hasLogo || hasCustomName;
}

export function resolveBrandSettings(
  raw?: Partial<StudioBrandSettings> | null
): StudioBrandSettings {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_BRAND_SETTINGS };
  }

  const studioName = typeof raw.studioName === 'string' ? raw.studioName.trim() : '';
  const studioTagline = typeof raw.studioTagline === 'string' ? raw.studioTagline.trim() : '';
  const studioContacts = getBrandContacts(raw);
  const customLogoDataUrl =
    typeof raw.customLogoDataUrl === 'string' && raw.customLogoDataUrl.startsWith('data:image/')
      ? raw.customLogoDataUrl
      : undefined;

  const inferredConfigured = Boolean(customLogoDataUrl) || !isGenericStudioName(studioName);
  const isConfigured =
    typeof raw.isConfigured === 'boolean' ? raw.isConfigured : inferredConfigured;

  return {
    studioName,
    studioTagline,
    studioContacts,
    studioWebsiteOrContacts: studioContacts,
    customLogoDataUrl,
    isConfigured,
  };
}

export function getActiveStudioRole(roles: StudioRole[], activeRoleId: string): StudioRole {
  return roles.find((r) => r.id === activeRoleId) || roles[0] || DEFAULT_ROLES[0];
}

export function countEnabledPermissions(perms: RolePermissions): number {
  return ROLE_PERMISSION_META.reduce((acc, m) => acc + (perms[m.key] ? 1 : 0), 0);
}
