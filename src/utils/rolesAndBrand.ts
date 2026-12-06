import {
  Project,
  RolePermissions,
  StaffMember,
  StudioBrandSettings,
  StudioRole,
  TeamMember,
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
  readOnlyMode: false,
  canViewStudioCashAndAnalytics: true,
  canViewProjectFinances: true,
  canManageCashAndPayments: true,
  canManagePayroll: true,
  canViewProposals: true,
  canEditProposalsAndDocs: true,
  canUseProposalBuilder: true,
  canViewProjects: true,
  canViewAssignedProjectsOnly: false,
  canViewGanttAndTasks: true,
  canEditProjects: true,
  canViewTeamAndWorkload: true,
  canManageSettingsAndRoles: true,
};

export const DEFAULT_ASSISTANT_PERMISSIONS: RolePermissions = {
  readOnlyMode: false,
  canViewStudioCashAndAnalytics: true,
  canViewProjectFinances: true,
  canManageCashAndPayments: true,
  canManagePayroll: true,
  canViewProposals: true,
  canEditProposalsAndDocs: true,
  canUseProposalBuilder: true,
  canViewProjects: true,
  canViewAssignedProjectsOnly: false,
  canViewGanttAndTasks: true,
  canEditProjects: true,
  canViewTeamAndWorkload: true,
  canManageSettingsAndRoles: false,
};

export const DEFAULT_DESIGNER_PERMISSIONS: RolePermissions = {
  readOnlyMode: false,
  canViewStudioCashAndAnalytics: false,
  canViewProjectFinances: false,
  canManageCashAndPayments: false,
  canManagePayroll: false,
  canViewProposals: true,
  canEditProposalsAndDocs: false,
  canUseProposalBuilder: true,
  canViewProjects: false,
  canViewAssignedProjectsOnly: true,
  canViewGanttAndTasks: true,
  canEditProjects: true,
  canViewTeamAndWorkload: false,
  canManageSettingsAndRoles: false,
};

export const DEFAULT_VISUALIZER_PERMISSIONS: RolePermissions = {
  readOnlyMode: false,
  canViewStudioCashAndAnalytics: false,
  canViewProjectFinances: false,
  canManageCashAndPayments: false,
  canManagePayroll: false,
  canViewProposals: false,
  canEditProposalsAndDocs: false,
  canUseProposalBuilder: false,
  canViewProjects: false,
  canViewAssignedProjectsOnly: true,
  canViewGanttAndTasks: true,
  canEditProjects: false,
  canViewTeamAndWorkload: false,
  canManageSettingsAndRoles: false,
};

export const DEFAULT_DRAFTER_PERMISSIONS: RolePermissions = {
  readOnlyMode: false,
  canViewStudioCashAndAnalytics: false,
  canViewProjectFinances: false,
  canManageCashAndPayments: false,
  canManagePayroll: false,
  canViewProposals: false,
  canEditProposalsAndDocs: false,
  canUseProposalBuilder: false,
  canViewProjects: false,
  canViewAssignedProjectsOnly: true,
  canViewGanttAndTasks: true,
  canEditProjects: true,
  canViewTeamAndWorkload: false,
  canManageSettingsAndRoles: false,
};

export const DEFAULT_COMPLECTATOR_PERMISSIONS: RolePermissions = {
  readOnlyMode: false,
  canViewStudioCashAndAnalytics: false,
  canViewProjectFinances: true,
  canManageCashAndPayments: false,
  canManagePayroll: false,
  canViewProposals: true,
  canEditProposalsAndDocs: false,
  canUseProposalBuilder: true,
  canViewProjects: true,
  canViewAssignedProjectsOnly: false,
  canViewGanttAndTasks: true,
  canEditProjects: true,
  canViewTeamAndWorkload: true,
  canManageSettingsAndRoles: false,
};

export const CLIENT_PERMISSIONS: RolePermissions = {
  readOnlyMode: true,
  canViewStudioCashAndAnalytics: false,
  canViewProjectFinances: false,
  canManageCashAndPayments: false,
  canManagePayroll: false,
  canViewProposals: false,
  canEditProposalsAndDocs: false,
  canUseProposalBuilder: false,
  canViewProjects: false,
  canViewAssignedProjectsOnly: false,
  canViewGanttAndTasks: false,
  canEditProjects: false,
  canViewTeamAndWorkload: false,
  canManageSettingsAndRoles: false,
};

export const DEFAULT_ROLES: StudioRole[] = [
  {
    id: 'director',
    name: 'Руководитель',
    description: 'Владелец студии · полный финансовый, операционный и административный доступ',
    presetId: 'director',
    isSystem: true,
    isProtectedOwner: true,
    permissions: { ...FULL_OWNER_PERMISSIONS },
  },
  {
    id: 'assistant',
    name: 'Помощник',
    description: 'Ведение объектов, КП, платежей и операционный контроль студии',
    presetId: 'assistant',
    isSystem: true,
    permissions: { ...DEFAULT_ASSISTANT_PERMISSIONS },
  },
  {
    id: 'designer',
    name: 'Дизайнер',
    description: 'Назначенные проекты, диаграмма Ганта, сроки, статусы задач и просмотр КП',
    presetId: 'designer',
    isSystem: true,
    permissions: { ...DEFAULT_DESIGNER_PERMISSIONS },
  },
  {
    id: 'visualizer',
    name: 'Визуализатор',
    description: 'Назначенные проекты, диаграмма Ганта, сроки и объёмы без финансов',
    presetId: 'visualizer',
    isSystem: true,
    permissions: { ...DEFAULT_VISUALIZER_PERMISSIONS },
  },
  {
    id: 'drafter',
    name: 'Чертёжник',
    description: 'Назначенные проекты, Гант, сроки и обновление этапов без финансов',
    presetId: 'drafter',
    isSystem: true,
    permissions: { ...DEFAULT_DRAFTER_PERMISSIONS },
  },
  {
    id: 'complectator',
    name: 'Комплектатор',
    description: 'Проекты, Гант, бюджет проекта и КП без доступа к общей кассе и правам',
    presetId: 'complectator',
    isSystem: true,
    permissions: { ...DEFAULT_COMPLECTATOR_PERMISSIONS },
  },
  {
    id: 'client',
    name: 'Клиент',
    description: 'Гостевой просмотр хода проекта без внутренних финансов и ФОТ',
    presetId: 'client',
    isSystem: true,
    isClientView: true,
    permissions: { ...CLIENT_PERMISSIONS },
  },
];

export type RolePermissionGroupId = 'mode' | 'finance' | 'proposals' | 'projects' | 'team';

export interface RolePermissionGroup {
  id: RolePermissionGroupId;
  title: string;
  subtitle: string;
}

export const ROLE_PERMISSION_GROUPS: RolePermissionGroup[] = [
  {
    id: 'mode',
    title: 'Режим доступа',
    subtitle: 'Быстрая блокировка любых правок с сохранением просмотра отчётов',
  },
  {
    id: 'finance',
    title: 'Финансы, касса и итоги',
    subtitle: 'Касса студии, маржинальность, ФОТ, приходы/расходы и начисления',
  },
  {
    id: 'proposals',
    title: 'Коммерческие предложения и документы',
    subtitle: 'Просмотр расчётов, создание и редактирование КП, экспорт PDF',
  },
  {
    id: 'projects',
    title: 'Проекты, диаграмма Ганта и задачи',
    subtitle: 'Видимость объектов, сроки/объёмы на Ганте и редактирование этапов',
  },
  {
    id: 'team',
    title: 'Команда и настройки студии',
    subtitle: 'Загрузка сотрудников, шаблоны, записи и управление правами ролей',
  },
];

export interface RolePermissionMeta {
  key: Exclude<keyof RolePermissions, 'canUseProposalBuilder'>;
  group: RolePermissionGroupId;
  kind: 'view' | 'edit' | 'mode';
  label: string;
  shortLabel: string;
  description: string;
}

export const ROLE_PERMISSION_META: RolePermissionMeta[] = [
  {
    key: 'readOnlyMode',
    group: 'mode',
    kind: 'mode',
    label: 'Режим «Только просмотр (без правок)»',
    shortLabel: 'Только просмотр',
    description:
      'Скрывает и блокирует создание, редактирование и удаление данных, оставляя просмотр отчётов и показателей',
  },
  {
    key: 'canViewStudioCashAndAnalytics',
    group: 'finance',
    kind: 'view',
    label: 'Просмотр общей кассы студии, остатков и прогнозов прибыли/итогов',
    shortLabel: 'Касса и итоги',
    description: 'Остаток в кассе, прогноз «голого» остатка, общие графики и финансовые итоги',
  },
  {
    key: 'canViewProjectFinances',
    group: 'finance',
    kind: 'view',
    label: 'Просмотр маржинальности, структуры затрат и порога ФОТ',
    shortLabel: 'Маржа и ФОТ',
    description: 'Сумма договора, этапы оплаты, смета проекта, лимит ФОТ 45% и аналитика',
  },
  {
    key: 'canManageCashAndPayments',
    group: 'finance',
    kind: 'edit',
    label: 'Создание/редактирование приходов, расходов и платежей',
    shortLabel: 'Приходы и расходы',
    description: 'Отметка оплат этапов, начальный остаток кассы, прямые и прочие расходы студии',
  },
  {
    key: 'canManagePayroll',
    group: 'finance',
    kind: 'edit',
    label: 'Зарплаты/начисления и учёт/выбивание чеков и платёжных документов',
    shortLabel: 'ЗП и чеки',
    description: 'Поля зарплат и выплат команде, смета ФОТ, прямые чеки и справочник ставок',
  },
  {
    key: 'canViewProposals',
    group: 'proposals',
    kind: 'view',
    label: 'Просмотр КП и расчётов',
    shortLabel: 'Просмотр КП',
    description: 'Открытие списка КП, просмотр сметы, рекомендуемой скидки и макета А4',
  },
  {
    key: 'canEditProposalsAndDocs',
    group: 'proposals',
    kind: 'edit',
    label: 'Создание, редактирование КП, документов/счетов/чеков и экспорт в PDF',
    shortLabel: 'Ред. КП и PDF',
    description: 'Создание и правка КП, перевод КП в проект, сохранение шаблонов КП и скачивание PDF',
  },
  {
    key: 'canViewProjects',
    group: 'projects',
    kind: 'view',
    label: 'Просмотр всех проектов студии',
    shortLabel: 'Все проекты',
    description: 'Доступ ко всем карточкам объектов студии, документам и статусам',
  },
  {
    key: 'canViewAssignedProjectsOnly',
    group: 'projects',
    kind: 'view',
    label: 'Просмотр только назначенных на сотрудника проектов',
    shortLabel: 'Только свои проекты',
    description: 'Ограничивает список только объектами, где назначен данный сотрудник/роль',
  },
  {
    key: 'canViewGanttAndTasks',
    group: 'projects',
    kind: 'view',
    label: 'Просмотр диаграммы Ганта, сроков, объёмов и длительности этапов',
    shortLabel: 'Гант и сроки',
    description: 'Доступ к графику Ганта, датам этапов, объёмам м²/часов и срокам сдачи',
  },
  {
    key: 'canEditProjects',
    group: 'projects',
    kind: 'edit',
    label: 'Редактирование проектов, этапов, сроков на Ганте и статусов задач',
    shortLabel: 'Ред. этапов и Ганта',
    description: 'Создание/правка проектов, сдвиг сроков Ганта, прогресс задач и запись выработки',
  },
  {
    key: 'canViewTeamAndWorkload',
    group: 'team',
    kind: 'view',
    label: 'Просмотр списка сотрудников и их загрузки',
    shortLabel: 'Команда и загрузка',
    description: 'Просмотр карточек специалистов, распределения объектов и списка сотрудников',
  },
  {
    key: 'canManageSettingsAndRoles',
    group: 'team',
    kind: 'edit',
    label: 'Управление сотрудниками, шаблонами, записями и настройкой прав ролей',
    shortLabel: 'Роли, шаблоны, бренд',
    description: 'Конструктор ролей и сотрудников, бренд студии, шаблоны/записи, бэкапы и облако',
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
    id: 'director',
    label: 'Руководитель',
    suggestedTitle: 'Руководитель',
    description: 'Полный доступ ко всем разделам, финансам, кассе, КП и настройкам',
    permissions: { ...FULL_OWNER_PERMISSIONS },
  },
  {
    id: 'assistant',
    label: 'Помощник',
    suggestedTitle: 'Помощник',
    description: 'Ведение проектов, КП, платежей, чеков и команды без смены прав ролей',
    permissions: { ...DEFAULT_ASSISTANT_PERMISSIONS },
  },
  {
    id: 'designer',
    label: 'Дизайнер',
    suggestedTitle: 'Дизайнер',
    description: 'Назначенные проекты, Гант, редактирование этапов и просмотр КП без финансов',
    permissions: { ...DEFAULT_DESIGNER_PERMISSIONS },
  },
  {
    id: 'visualizer',
    label: 'Визуализатор',
    suggestedTitle: 'Визуализатор',
    description: 'Только назначенные проекты, Гант, свои сроки и объёмы без цифр и правок',
    permissions: { ...DEFAULT_VISUALIZER_PERMISSIONS },
  },
  {
    id: 'drafter',
    label: 'Чертёжник',
    suggestedTitle: 'Чертёжник',
    description: 'Назначенные проекты, Гант и обновление статусов/этапов без финансов',
    permissions: { ...DEFAULT_DRAFTER_PERMISSIONS },
  },
  {
    id: 'complectator',
    label: 'Комплектатор',
    suggestedTitle: 'Комплектатор',
    description: 'Проекты, Гант, бюджет проекта и просмотр КП без общей кассы и настроек',
    permissions: { ...DEFAULT_COMPLECTATOR_PERMISSIONS },
  },
  {
    id: 'accountant',
    label: 'Бухгалтер / Финансист',
    suggestedTitle: 'Бухгалтер',
    description: 'Касса, приходы/расходы, маржа, ФОТ, зарплаты и чеки без правки Ганта',
    permissions: {
      readOnlyMode: false,
      canViewStudioCashAndAnalytics: true,
      canViewProjectFinances: true,
      canManageCashAndPayments: true,
      canManagePayroll: true,
      canViewProposals: true,
      canEditProposalsAndDocs: false,
      canUseProposalBuilder: true,
      canViewProjects: true,
      canViewAssignedProjectsOnly: false,
      canViewGanttAndTasks: false,
      canEditProjects: false,
      canViewTeamAndWorkload: true,
      canManageSettingsAndRoles: false,
    },
  },
  {
    id: 'observer',
    label: 'Наблюдатель (только просмотр)',
    suggestedTitle: 'Партнёр-наблюдатель',
    description: 'Просмотр всех проектов, кассы, маржи, КП и команды без права внесения правок',
    permissions: {
      readOnlyMode: true,
      canViewStudioCashAndAnalytics: true,
      canViewProjectFinances: true,
      canManageCashAndPayments: false,
      canManagePayroll: false,
      canViewProposals: true,
      canEditProposalsAndDocs: false,
      canUseProposalBuilder: true,
      canViewProjects: true,
      canViewAssignedProjectsOnly: false,
      canViewGanttAndTasks: true,
      canEditProjects: false,
      canViewTeamAndWorkload: true,
      canManageSettingsAndRoles: false,
    },
  },
];

export function getDefaultPermissionsForRoleId(roleId: string, presetId?: string): RolePermissions {
  const byRole = DEFAULT_ROLES.find((r) => r.id === roleId);
  if (byRole) return { ...byRole.permissions };
  if (presetId) {
    const byPreset = ROLE_PRESETS.find((p) => p.id === presetId);
    if (byPreset) return { ...byPreset.permissions };
  }
  return { ...DEFAULT_DESIGNER_PERMISSIONS };
}

export function normalizeRolePermissions(
  raw: Partial<RolePermissions> | undefined,
  fallback: RolePermissions
): RolePermissions {
  const src = raw && typeof raw === 'object' ? raw : {};

  const readOnlyMode =
    typeof src.readOnlyMode === 'boolean' ? src.readOnlyMode : fallback.readOnlyMode;

  const canViewStudioCashAndAnalytics =
    typeof src.canViewStudioCashAndAnalytics === 'boolean'
      ? src.canViewStudioCashAndAnalytics
      : fallback.canViewStudioCashAndAnalytics;

  const canViewProjectFinances =
    typeof src.canViewProjectFinances === 'boolean'
      ? src.canViewProjectFinances
      : fallback.canViewProjectFinances;

  // Backward-compatible derivation for newly added granular flags
  const canManageCashAndPayments =
    typeof src.canManageCashAndPayments === 'boolean'
      ? src.canManageCashAndPayments
      : typeof src.canViewStudioCashAndAnalytics === 'boolean' ||
        typeof src.canViewProjectFinances === 'boolean'
      ? Boolean(
          (src.canViewStudioCashAndAnalytics || src.canViewProjectFinances) &&
            (src.canEditProjects !== false || src.canManagePayroll === true)
        )
      : fallback.canManageCashAndPayments;

  const canManagePayroll =
    typeof src.canManagePayroll === 'boolean' ? src.canManagePayroll : fallback.canManagePayroll;

  const legacyProposalFlag =
    typeof src.canUseProposalBuilder === 'boolean' ? src.canUseProposalBuilder : undefined;

  const canEditProposalsAndDocs =
    typeof src.canEditProposalsAndDocs === 'boolean'
      ? src.canEditProposalsAndDocs
      : legacyProposalFlag !== undefined
      ? legacyProposalFlag
      : fallback.canEditProposalsAndDocs;

  const canViewProposals =
    typeof src.canViewProposals === 'boolean'
      ? src.canViewProposals
      : canEditProposalsAndDocs ||
        (legacyProposalFlag !== undefined ? legacyProposalFlag : fallback.canViewProposals);

  const canUseProposalBuilder = canViewProposals || canEditProposalsAndDocs;

  const canViewProjects =
    typeof src.canViewProjects === 'boolean' ? src.canViewProjects : fallback.canViewProjects;

  const canViewAssignedProjectsOnly =
    typeof src.canViewAssignedProjectsOnly === 'boolean'
      ? src.canViewAssignedProjectsOnly
      : fallback.canViewAssignedProjectsOnly;

  const canViewGanttAndTasks =
    typeof src.canViewGanttAndTasks === 'boolean'
      ? src.canViewGanttAndTasks
      : typeof src.canViewProjects === 'boolean'
      ? src.canViewProjects
      : fallback.canViewGanttAndTasks;

  const canEditProjects =
    typeof src.canEditProjects === 'boolean' ? src.canEditProjects : fallback.canEditProjects;

  const canViewTeamAndWorkload =
    typeof src.canViewTeamAndWorkload === 'boolean'
      ? src.canViewTeamAndWorkload
      : typeof src.canManagePayroll === 'boolean' ||
        typeof src.canManageSettingsAndRoles === 'boolean'
      ? Boolean(src.canManagePayroll || src.canManageSettingsAndRoles)
      : fallback.canViewTeamAndWorkload;

  const canManageSettingsAndRoles =
    typeof src.canManageSettingsAndRoles === 'boolean'
      ? src.canManageSettingsAndRoles
      : fallback.canManageSettingsAndRoles;

  return {
    readOnlyMode,
    canViewStudioCashAndAnalytics,
    canViewProjectFinances,
    canManageCashAndPayments,
    canManagePayroll,
    canViewProposals,
    canEditProposalsAndDocs,
    canUseProposalBuilder,
    canViewProjects,
    canViewAssignedProjectsOnly,
    canViewGanttAndTasks,
    canEditProjects,
    canViewTeamAndWorkload,
    canManageSettingsAndRoles,
  };
}

/**
 * Applies the global or per-role Read-Only Mode mask:
 * blocks all create/edit/delete permissions while preserving read/report access.
 */
export function getEffectivePermissions(
  raw: RolePermissions,
  overrideReadOnlyMode = false
): RolePermissions {
  const isReadOnly = Boolean(raw.readOnlyMode || overrideReadOnlyMode);
  const canViewAnyProposal = Boolean(raw.canViewProposals || raw.canEditProposalsAndDocs);

  if (!isReadOnly) {
    return {
      ...raw,
      readOnlyMode: false,
      canUseProposalBuilder: canViewAnyProposal,
    };
  }

  return {
    ...raw,
    readOnlyMode: true,
    canManageCashAndPayments: false,
    canManagePayroll: false,
    canEditProposalsAndDocs: false,
    canEditProjects: false,
    canManageSettingsAndRoles: false,
    canViewProposals: canViewAnyProposal,
    canUseProposalBuilder: canViewAnyProposal,
  };
}

export function canSeeAnyProjects(perms: RolePermissions): boolean {
  return Boolean(perms.canViewProjects || perms.canViewAssignedProjectsOnly);
}

/**
 * Guarantees built-in roles ('director', 'assistant', 'designer', 'visualizer', 'drafter', 'complectator', 'client')
 * always exist, strictly filters out foreign studioId records, locks 'director' owner permissions (while allowing
 * readOnlyMode toggle), and appends custom studio roles.
 */
export function resolveStudioRoles(
  customRoles?: StudioRole[],
  activeStudioId?: string | null
): StudioRole[] {
  const input = Array.isArray(customRoles) ? customRoles : [];
  const byId = new Map<string, StudioRole>();

  for (const r of input) {
    if (!r || typeof r !== 'object' || typeof r.id !== 'string' || !r.id.trim()) continue;
    if (activeStudioId && r.studioId && r.studioId !== activeStudioId) continue;
    byId.set(r.id, r);
  }

  const builtinIds = new Set(DEFAULT_ROLES.map((r) => r.id));

  const resolvedBuiltins: StudioRole[] = DEFAULT_ROLES.map((def) => {
    const saved = byId.get(def.id);
    if (def.id === 'director') {
      return {
        ...def,
        studioId: activeStudioId || saved?.studioId,
        name: saved?.name?.trim() || def.name,
        description: saved?.description?.trim() || def.description,
        isSystem: true,
        isProtectedOwner: true,
        permissions: {
          ...FULL_OWNER_PERMISSIONS,
          readOnlyMode: Boolean(saved?.permissions?.readOnlyMode),
        },
      };
    }

    if (def.id === 'client') {
      return {
        ...def,
        studioId: activeStudioId || saved?.studioId,
        name: saved?.name?.trim() || def.name,
        description: saved?.description?.trim() || def.description,
        isSystem: true,
        isClientView: true,
        permissions: { ...CLIENT_PERMISSIONS },
      };
    }

    return {
      ...def,
      studioId: activeStudioId || saved?.studioId,
      name: saved?.name?.trim() || def.name,
      description: saved?.description?.trim() || def.description,
      presetId: saved?.presetId || def.presetId,
      isSystem: true,
      permissions: normalizeRolePermissions(saved?.permissions, def.permissions),
    };
  });

  const extras: StudioRole[] = [];
  for (const r of input) {
    if (!r || typeof r !== 'object' || !r.id || builtinIds.has(r.id)) continue;
    if (activeStudioId && r.studioId && r.studioId !== activeStudioId) continue;
    extras.push({
      id: r.id,
      studioId: activeStudioId || r.studioId,
      name: (r.name || 'Сотрудник').trim(),
      description: r.description?.trim() || undefined,
      presetId: r.presetId,
      isSystem: false,
      isProtectedOwner: false,
      isClientView: false,
      permissions: normalizeRolePermissions(r.permissions, DEFAULT_DESIGNER_PERMISSIONS),
    });
  }

  const clientRole = resolvedBuiltins.find((r) => r.id === 'client');
  const staffBuiltins = resolvedBuiltins.filter((r) => r.id !== 'client');
  return clientRole ? [...staffBuiltins, ...extras, clientRole] : [...staffBuiltins, ...extras];
}

export function normalizeStaffMembers(
  raw: unknown,
  activeStudioId?: string | null
): StaffMember[] {
  if (!Array.isArray(raw)) return [];
  const result: StaffMember[] = [];
  for (let i = 0; i < raw.length; i++) {
    const item = raw[i] as Partial<StaffMember> | null;
    if (!item || typeof item !== 'object') continue;
    if (activeStudioId && item.studioId && item.studioId !== activeStudioId) continue;
    const name = typeof item.name === 'string' ? item.name.trim() : '';
    if (!name) continue;
    result.push({
      id: typeof item.id === 'string' && item.id.trim() ? item.id : `staff_${i}`,
      studioId:
        typeof item.studioId === 'string' && item.studioId.trim()
          ? item.studioId.trim()
          : activeStudioId || undefined,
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

const ROLE_ID_TO_KEYWORDS: Record<string, string[]> = {
  designer: ['дизайнер', 'designer'],
  visualizer: ['визуализатор', '3d', 'рендер', 'visualizer'],
  drafter: ['чертёжник', 'чертежник', 'чертеж', 'чертёж', 'архитектор', 'drafter'],
  complectator: ['комплектатор', 'комплектац', 'снабжен', 'complect'],
};

/**
 * Filters projects for roles restricted to `canViewAssignedProjectsOnly`.
 * Matches by explicit staffMember name (if chosen) OR by active role name/keywords
 * against project teamIds, Gantt workStages assignees, and costLines roles/assignees.
 */
export function filterProjectsForRole(
  projects: Project[],
  permissions: RolePermissions,
  activeRole: StudioRole,
  team: TeamMember[],
  activeStaffMember?: StaffMember | null
): Project[] {
  if (permissions.canViewProjects) {
    return projects;
  }
  if (!permissions.canViewAssignedProjectsOnly) {
    return [];
  }

  const staffNameNorm = activeStaffMember?.name.trim().toLowerCase() || '';
  const roleNameNorm = activeRole.name.trim().toLowerCase();
  const keywords = new Set<string>([
    roleNameNorm,
    ...(ROLE_ID_TO_KEYWORDS[activeRole.id] || []),
  ]);

  const matchingTeamMemberIds = new Set<string>();
  for (const tm of team) {
    const hay = `${tm.roleTitle} ${tm.costGroup} ${tm.code}`.toLowerCase();
    if (staffNameNorm && hay.includes(staffNameNorm)) {
      matchingTeamMemberIds.add(tm.id);
      continue;
    }
    for (const kw of keywords) {
      if (kw && kw.length >= 3 && hay.includes(kw)) {
        matchingTeamMemberIds.add(tm.id);
        break;
      }
    }
  }

  return projects.filter((project) => {
    const costLines = Array.isArray(project.costLines) ? project.costLines : [];
    const workStages = Array.isArray(project.workStages) ? project.workStages : [];
    const teamIds = Array.isArray(project.teamIds) ? project.teamIds : [];

    // 1. Exact staff member name match when a specific employee profile is selected
    if (staffNameNorm) {
      const inCostLines = costLines.some((cl) =>
        (cl.assigneeName || '').trim().toLowerCase().includes(staffNameNorm)
      );
      if (inCostLines) return true;
    }

    // 2. Cost lines role / assignee match by role keywords
    for (const cl of costLines) {
      const clHay = `${cl.role} ${cl.assigneeName}`.toLowerCase();
      for (const kw of keywords) {
        if (kw && kw.length >= 3 && clHay.includes(kw)) {
          return true;
        }
      }
      if (cl.memberId && matchingTeamMemberIds.has(cl.memberId)) {
        return true;
      }
    }

    // 3. Assigned via project.teamIds or Gantt workStages.assigneeId
    if (teamIds.some((id) => matchingTeamMemberIds.has(id))) {
      return true;
    }
    if (workStages.some((ws) => ws.assigneeId && matchingTeamMemberIds.has(ws.assigneeId))) {
      return true;
    }

    return false;
  });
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
  return ROLE_PERMISSION_META.reduce(
    (acc, m) => acc + (m.key !== 'readOnlyMode' && perms[m.key] ? 1 : 0),
    0
  );
}

export const TOTAL_CAPABILITY_PERMISSIONS = ROLE_PERMISSION_META.filter(
  (m) => m.key !== 'readOnlyMode'
).length;
