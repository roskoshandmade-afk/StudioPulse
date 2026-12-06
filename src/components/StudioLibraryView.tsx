import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  BookOpen,
  BookmarkCheck,
  Check,
  Copy,
  ExternalLink,
  FileText,
  FolderKanban,
  Layers,
  Link2,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  StickyNote,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { createId } from '../data/demoData';
import {
  CommercialProposal,
  Project,
  ProposalDurationUnit,
  ProposalMeasurementMode,
  ProposalPaymentTemplate,
  ProposalTariffKey,
  RolePermissions,
  StudioNoteCategory,
  StudioNoteEntry,
  StudioProposalTemplate,
  StudioRole,
  StudioWorkStageTemplate,
  StudioWorkStageTemplateItem,
  TeamMember,
  WorkStageDurationUnit,
} from '../types';
import { formatCurrency, formatDate, getTodayIso } from '../utils/calculations';
import {
  DEFAULT_AVERAGE_DURATION_LABEL,
  DEFAULT_FULL_DURATION_2STAGE,
  DEFAULT_FULL_DURATION_3STAGE,
  DEFAULT_SELECTION_FORMAT_2STAGE,
  getDefaultDeliverablesForTemplate,
  getDefaultStageDays,
  getDefaultStageDetails,
  getDefaultStageShares,
  getDefaultStageTitles,
  getDefaultStageUnits,
  getDefaultWorkStartLabel,
  PROPOSAL_DURATION_UNIT_OPTIONS,
  PROPOSAL_TARIFF_LIST,
  recalculateStagePercentages,
} from '../utils/proposals';
import {
  countEnabledPermissions,
  DEFAULT_DESIGNER_PERMISSIONS,
  ROLE_PERMISSION_GROUPS,
  ROLE_PERMISSION_META,
  TOTAL_CAPABILITY_PERMISSIONS,
} from '../utils/rolesAndBrand';
import {
  AREA_UNIT_OPTIONS,
  computeProposalTemplateDurationLabel,
  createBlankNoteEntry,
  createBlankProposalTemplate,
  createStandardWorkStageTemplates,
  CURRENCY_OPTIONS,
  STANDARD_KP_TEMPLATE_2STAGE_ID,
  STANDARD_KP_TEMPLATE_3STAGE_ID,
  STANDARD_WS_TEMPLATE_BASE_ID,
  STUDIO_NOTE_CATEGORIES,
} from '../utils/studioTemplates';
import { copyToClipboard } from '../utils/storage';

export type StudioLibrarySubTab = 'proposals' | 'stages' | 'roles' | 'notes';

interface StudioLibraryViewProps {
  studioId: string;
  initialSubTab?: StudioLibrarySubTab;
  proposalTemplates: StudioProposalTemplate[];
  workStageTemplates: StudioWorkStageTemplate[];
  studioNotes: StudioNoteEntry[];
  projects: Project[];
  proposals: CommercialProposal[];
  team: TeamMember[];
  roles: StudioRole[];
  canEdit?: boolean;
  canManageRoles?: boolean;
  onSaveProposalTemplate: (tpl: StudioProposalTemplate, isNew: boolean) => void;
  onDuplicateProposalTemplate: (tpl: StudioProposalTemplate) => void;
  onDeleteProposalTemplate: (tpl: StudioProposalTemplate) => void;
  onApplyProposalTemplateToProposal: (tpl: StudioProposalTemplate, proposalId: string) => void;
  onSaveWorkStageTemplate: (tpl: StudioWorkStageTemplate, isNew: boolean) => void;
  onDuplicateWorkStageTemplate: (tpl: StudioWorkStageTemplate) => void;
  onDeleteWorkStageTemplate: (tpl: StudioWorkStageTemplate) => void;
  onApplyWorkStageTemplateToProject: (tpl: StudioWorkStageTemplate, projectId: string) => void;
  onRestoreStandardTemplates?: () => void;
  onAddRole?: (role: StudioRole) => void;
  onUpdateRole?: (role: StudioRole) => void;
  onResetRoleToPreset?: (role: StudioRole) => void;
  onDeleteRole?: (role: StudioRole) => void;
  onSaveStudioNote: (note: StudioNoteEntry, isNew: boolean) => void;
  onDeleteStudioNote: (note: StudioNoteEntry) => void;
  onNotify: (text: string, type?: 'default' | 'error') => void;
}

function normalizeSafeUrl(url: string): string {
  const trimmed = url.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

/**
 * Mobile-safe integer input that buffers text while focused so virtual keyboards
 * and background state syncs never reset or snap an emptied field to 0 mid-edit.
 */
interface MobileSafeNumberInputProps {
  value: number;
  onValueChange: (next: number) => void;
  min?: number;
  max?: number;
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
}

const MobileSafeNumberInput: React.FC<MobileSafeNumberInputProps> = ({
  value,
  onValueChange,
  min = 0,
  max,
  placeholder,
  ariaLabel,
  className,
}) => {
  const [text, setText] = useState<string>(() => (Number.isFinite(value) ? String(value) : ''));
  const focusedRef = useRef(false);

  useEffect(() => {
    if (!focusedRef.current) {
      setText(Number.isFinite(value) ? String(value) : '');
    }
  }, [value]);

  const clamp = (n: number) => {
    let out = Math.round(n);
    if (typeof min === 'number') out = Math.max(min, out);
    if (typeof max === 'number') out = Math.min(max, out);
    return out;
  };

  return (
    <input
      type="text"
      inputMode="numeric"
      value={text}
      placeholder={placeholder}
      aria-label={ariaLabel}
      onFocus={() => {
        focusedRef.current = true;
      }}
      onChange={(e) => {
        const cleaned = e.target.value.replace(/[^0-9]/g, '');
        setText(cleaned);
        if (cleaned === '') {
          onValueChange(min > 0 ? min : 0);
          return;
        }
        const parsed = Number(cleaned);
        if (Number.isFinite(parsed)) {
          onValueChange(clamp(parsed));
        }
      }}
      onBlur={() => {
        focusedRef.current = false;
        const parsed = Number(text);
        const finalVal = !text.trim() || !Number.isFinite(parsed) ? min : clamp(parsed);
        onValueChange(finalVal);
        setText(String(finalVal));
      }}
      className={className}
    />
  );
};

export const StudioLibraryView: React.FC<StudioLibraryViewProps> = ({
  studioId,
  initialSubTab = 'proposals',
  proposalTemplates,
  workStageTemplates,
  studioNotes,
  projects,
  proposals,
  team,
  roles,
  canEdit = true,
  canManageRoles = false,
  onSaveProposalTemplate,
  onDuplicateProposalTemplate,
  onDeleteProposalTemplate,
  onApplyProposalTemplateToProposal,
  onSaveWorkStageTemplate,
  onDuplicateWorkStageTemplate,
  onDeleteWorkStageTemplate,
  onApplyWorkStageTemplateToProject,
  onRestoreStandardTemplates,
  onAddRole,
  onUpdateRole,
  onResetRoleToPreset,
  onDeleteRole,
  onSaveStudioNote,
  onDeleteStudioNote,
  onNotify,
}) => {
  const [subTab, setSubTab] = useState<StudioLibrarySubTab>(initialSubTab);

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  // =========================================================================
  // 1. PROPOSAL TEMPLATE EDITOR STATE
  // =========================================================================
  const [kpEditorOpen, setKpEditorOpen] = useState(false);
  const [kpIsNew, setKpIsNew] = useState(true);
  const [kpDraft, setKpDraft] = useState<StudioProposalTemplate>(() =>
    createBlankProposalTemplate(studioId)
  );
  const [kpError, setKpError] = useState<string | null>(null);
  const [kpApplyTargetId, setKpApplyTargetId] = useState<string>(proposals[0]?.id || '');
  const kpSaveLockRef = useRef(false);

  // =========================================================================
  // 2. WORK STAGE TEMPLATE EDITOR STATE
  // =========================================================================
  const [wsEditorOpen, setWsEditorOpen] = useState(false);
  const [wsIsNew, setWsIsNew] = useState(true);
  const [wsDraft, setWsDraft] = useState<StudioWorkStageTemplate>(() => {
    const base = createStandardWorkStageTemplates(studioId)[0];
    return {
      ...base,
      id: createId('wstpl'),
      name: '',
      description: '',
      stages: base.stages.map((st) => ({ ...st, id: createId('wst_item') })),
    };
  });
  const [wsError, setWsError] = useState<string | null>(null);
  const [wsApplyTargetProjectId, setWsApplyTargetProjectId] = useState<string>(
    projects[0]?.id || ''
  );
  const wsSaveLockRef = useRef(false);

  // =========================================================================
  // 3. ROLE TEMPLATES EDITOR STATE
  // =========================================================================
  const [roleEditorOpen, setRoleEditorOpen] = useState(false);
  const [roleIsNew, setRoleIsNew] = useState(true);
  const [roleDraft, setRoleDraft] = useState<StudioRole>(() => ({
    id: createId('role'),
    studioId,
    name: '',
    description: '',
    isSystem: false,
    permissions: { ...DEFAULT_DESIGNER_PERMISSIONS },
  }));
  const [roleError, setRoleError] = useState<string | null>(null);
  const roleSaveLockRef = useRef(false);

  // =========================================================================
  // 4. STUDIO NOTES & SNIPPETS STATE
  // =========================================================================
  const [noteEditorOpen, setNoteEditorOpen] = useState(false);
  const [noteIsNew, setNoteIsNew] = useState(true);
  const [noteDraft, setNoteDraft] = useState<StudioNoteEntry>(() =>
    createBlankNoteEntry(studioId)
  );
  const [noteError, setNoteError] = useState<string | null>(null);
  const [noteSearch, setNoteSearch] = useState('');
  const [noteCategoryFilter, setNoteCategoryFilter] = useState<'Все' | StudioNoteCategory>('Все');
  const [noteScopeFilter, setNoteScopeFilter] = useState<'all' | 'studio' | 'projects'>('all');
  const noteSaveLockRef = useRef(false);
  const duplicateLockRef = useRef(false);

  const runDuplicateLocked = (fn: () => void) => {
    if (duplicateLockRef.current) return;
    duplicateLockRef.current = true;
    try {
      fn();
    } finally {
      window.setTimeout(() => {
        duplicateLockRef.current = false;
      }, 450);
    }
  };

  // Detect if any standard starter templates are missing so user can restore them in 1 click
  const hasMissingStandardTemplates = useMemo(() => {
    const kpIds = new Set(proposalTemplates.map((t) => t.id));
    const wsIds = new Set(workStageTemplates.map((t) => t.id));
    return (
      !kpIds.has(STANDARD_KP_TEMPLATE_3STAGE_ID) ||
      !kpIds.has(STANDARD_KP_TEMPLATE_2STAGE_ID) ||
      !wsIds.has(STANDARD_WS_TEMPLATE_BASE_ID)
    );
  }, [proposalTemplates, workStageTemplates]);

  // Available role titles for work stage defaults
  const availableRoleOptions = useMemo(() => {
    const set = new Set<string>([
      'Замерщик',
      'Дизайнер',
      'Визуализатор',
      'Чертёжник',
      'Комплектатор',
      'Руководитель проекта',
    ]);
    for (const m of team) {
      if (m.roleTitle.trim()) set.add(m.roleTitle.trim());
    }
    for (const r of roles) {
      if (!r.isClientView && r.name.trim()) set.add(r.name.trim());
    }
    return Array.from(set);
  }, [team, roles]);

  const projectMap = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);

  const kpNormalizedShares = useMemo(() => {
    const stageCount = kpDraft.paymentTemplate === '2-stage-50-50' ? 2 : 3;
    const defaultShares = getDefaultStageShares(kpDraft.paymentTemplate);
    return recalculateStagePercentages(
      Array.from({ length: stageCount }).map((_, i) => kpDraft.stageShares[i] ?? defaultShares[i]),
      defaultShares
    );
  }, [kpDraft.paymentTemplate, kpDraft.stageShares]);

  const kpPreviewDuration = useMemo(
    () => computeProposalTemplateDurationLabel(kpDraft),
    [kpDraft]
  );

  const wsDraftTotalDays = useMemo(
    () =>
      wsDraft.stages.reduce(
        (acc, st) => acc + (st.durationUnit === 'weeks' ? st.durationValue * 7 : st.durationValue),
        0
      ),
    [wsDraft.stages]
  );

  const editableRoles = useMemo(() => roles.filter((r) => !r.isClientView), [roles]);

  // -------------------------------------------------------------------------
  // PROPOSAL TEMPLATE HANDLERS
  // -------------------------------------------------------------------------
  const openCreateKpTemplate = () => {
    setKpDraft(createBlankProposalTemplate(studioId));
    setKpIsNew(true);
    setKpError(null);
    setKpEditorOpen(true);
  };

  const openEditKpTemplate = (tpl: StudioProposalTemplate) => {
    setKpDraft({
      ...tpl,
      stageShares: [...tpl.stageShares],
      stageTitles: [...tpl.stageTitles],
      stageDetails: tpl.stageDetails
        ? [...tpl.stageDetails]
        : getDefaultStageDetails(tpl.paymentTemplate),
      stageDurations: [...tpl.stageDurations],
      stageDurationUnits: [...tpl.stageDurationUnits],
      deliverables: [...tpl.deliverables],
      outsideProjectItems: [...tpl.outsideProjectItems],
      whatsMoreItems: [...tpl.whatsMoreItems],
      handoverItems: [...tpl.handoverItems],
    });
    setKpIsNew(false);
    setKpError(null);
    setKpEditorOpen(true);
  };

  const handleKpSchemeChange = (scheme: ProposalPaymentTemplate) => {
    setKpDraft((prev) => ({
      ...prev,
      paymentTemplate: scheme,
      stageShares: getDefaultStageShares(scheme),
      stageTitles: getDefaultStageTitles(scheme),
      stageDetails: getDefaultStageDetails(scheme),
      stageDurations: getDefaultStageDays(prev.tariffKey, scheme),
      stageDurationUnits: getDefaultStageUnits(scheme),
      workStartLabel: getDefaultWorkStartLabel(scheme),
      averageDurationLabel: prev.averageDurationLabel ?? DEFAULT_AVERAGE_DURATION_LABEL,
      fullDurationLabel:
        scheme === '2-stage-50-50' ? DEFAULT_FULL_DURATION_2STAGE : DEFAULT_FULL_DURATION_3STAGE,
      selectionFormatNote:
        scheme === '2-stage-50-50' ? DEFAULT_SELECTION_FORMAT_2STAGE : '',
      deliverables:
        prev.deliverables.length > 0
          ? prev.deliverables
          : getDefaultDeliverablesForTemplate(prev.tariffKey, scheme),
    }));
  };

  const handleSubmitKpTemplate = (e: React.FormEvent) => {
    e.preventDefault();
    if (kpSaveLockRef.current) return;
    const cleanName = kpDraft.name.trim();
    if (!cleanName) {
      setKpError('Укажите название шаблона КП');
      return;
    }

    kpSaveLockRef.current = true;
    const stageCount = kpDraft.paymentTemplate === '2-stage-50-50' ? 2 : 3;
    const defaultShares = getDefaultStageShares(kpDraft.paymentTemplate);
    const normalizedShares = recalculateStagePercentages(
      Array.from({ length: stageCount }).map((_, i) => kpDraft.stageShares[i] ?? defaultShares[i]),
      defaultShares
    );

    const nowIso = new Date().toISOString();
    const toSave: StudioProposalTemplate = {
      ...kpDraft,
      studioId,
      name: cleanName,
      description: (kpDraft.description || '').trim() || undefined,
      ratePerSqm: Math.max(0, Math.round(Number(kpDraft.ratePerSqm) || 0)),
      stageShares: normalizedShares,
      stageTitles: Array.from({ length: stageCount }).map(
        (_, i) =>
          (kpDraft.stageTitles[i] || '').trim() ||
          getDefaultStageTitles(kpDraft.paymentTemplate)[i]
      ),
      stageDetails: Array.from({ length: stageCount }).map((_, i) =>
        (kpDraft.stageDetails?.[i] || '').trim()
      ),
      stageDurations: Array.from({ length: stageCount }).map((_, i) =>
        Math.max(1, Math.round(Number(kpDraft.stageDurations[i]) || 10))
      ),
      stageDurationUnits: Array.from({ length: stageCount }).map(
        (_, i) => kpDraft.stageDurationUnits[i] || 'days'
      ),
      workStartLabel: (kpDraft.workStartLabel || '').trim() || undefined,
      averageDurationLabel: (kpDraft.averageDurationLabel || '').trim() || undefined,
      fullDurationLabel: (kpDraft.fullDurationLabel || '').trim() || undefined,
      selectionFormatNote: (kpDraft.selectionFormatNote || '').trim() || undefined,
      deliverables: kpDraft.deliverables.map((s) => s.trim()).filter(Boolean),
      outsideProjectItems: kpDraft.outsideProjectItems.map((s) => s.trim()).filter(Boolean),
      whatsMoreItems: kpDraft.whatsMoreItems.map((s) => s.trim()).filter(Boolean),
      bonusText: (kpDraft.bonusText || '').trim(),
      handoverItems: kpDraft.handoverItems.map((s) => s.trim()).filter(Boolean),
      extraNotes: (kpDraft.extraNotes || '').trim(),
      updatedAt: nowIso,
      createdAt: kpIsNew ? nowIso : kpDraft.createdAt || nowIso,
    };

    onSaveProposalTemplate(toSave, kpIsNew);
    setKpEditorOpen(false);
    setKpError(null);
    window.setTimeout(() => {
      kpSaveLockRef.current = false;
    }, 500);
  };

  // -------------------------------------------------------------------------
  // WORK STAGE TEMPLATE HANDLERS
  // -------------------------------------------------------------------------
  const openCreateWsTemplate = () => {
    const nowIso = new Date().toISOString();
    const standardBase = createStandardWorkStageTemplates(studioId)[0];
    setWsDraft({
      id: createId('wstpl'),
      studioId,
      name: '',
      description: '',
      stages: standardBase.stages.map((st) => ({
        ...st,
        id: createId('wst_item'),
      })),
      createdAt: nowIso,
      updatedAt: nowIso,
    });
    setWsIsNew(true);
    setWsError(null);
    setWsEditorOpen(true);
  };

  const openEditWsTemplate = (tpl: StudioWorkStageTemplate) => {
    setWsDraft({
      ...tpl,
      stages: tpl.stages.map((st) => ({ ...st })),
    });
    setWsIsNew(false);
    setWsError(null);
    setWsEditorOpen(true);
  };

  const addWsDraftStage = () => {
    setWsDraft((prev) => ({
      ...prev,
      stages: [
        ...prev.stages,
        {
          id: createId('wst_item'),
          title: '',
          durationValue: 5,
          durationUnit: 'days',
          defaultRole: availableRoleOptions[1] || 'Дизайнер',
          paymentStageIndex: Math.min(2, Math.floor(prev.stages.length / 2)),
          note: '',
        },
      ],
    }));
  };

  const updateWsDraftStage = (
    idx: number,
    patch: Partial<StudioWorkStageTemplateItem>
  ) => {
    setWsDraft((prev) => ({
      ...prev,
      stages: prev.stages.map((st, i) => (i === idx ? { ...st, ...patch } : st)),
    }));
  };

  const moveWsDraftStage = (idx: number, direction: -1 | 1) => {
    setWsDraft((prev) => {
      const target = idx + direction;
      if (target < 0 || target >= prev.stages.length) return prev;
      const next = [...prev.stages];
      const [moved] = next.splice(idx, 1);
      next.splice(target, 0, moved);
      return { ...prev, stages: next };
    });
  };

  const removeWsDraftStage = (idx: number) => {
    setWsDraft((prev) => ({
      ...prev,
      stages: prev.stages.filter((_, i) => i !== idx),
    }));
  };

  const handleSubmitWsTemplate = (e: React.FormEvent) => {
    e.preventDefault();
    if (wsSaveLockRef.current) return;
    const cleanName = wsDraft.name.trim();
    if (!cleanName) {
      setWsError('Укажите название шаблона этапов работ');
      return;
    }
    const validStages = wsDraft.stages
      .map((st) => ({
        ...st,
        title: st.title.trim(),
        durationValue: Math.max(1, Math.round(Number(st.durationValue) || 1)),
        defaultRole: st.defaultRole.trim() || 'Дизайнер',
        note: (st.note || '').trim() || undefined,
      }))
      .filter((st) => st.title.length > 0);

    if (validStages.length === 0) {
      setWsError('Добавьте хотя бы один этап с названием');
      return;
    }

    wsSaveLockRef.current = true;
    const nowIso = new Date().toISOString();
    onSaveWorkStageTemplate(
      {
        ...wsDraft,
        studioId,
        name: cleanName,
        description: (wsDraft.description || '').trim() || undefined,
        stages: validStages,
        updatedAt: nowIso,
        createdAt: wsIsNew ? nowIso : wsDraft.createdAt || nowIso,
      },
      wsIsNew
    );
    setWsEditorOpen(false);
    setWsError(null);
    window.setTimeout(() => {
      wsSaveLockRef.current = false;
    }, 500);
  };

  // -------------------------------------------------------------------------
  // STUDIO ROLE TEMPLATES HANDLERS
  // -------------------------------------------------------------------------
  const openCreateRole = () => {
    setRoleDraft({
      id: createId('role'),
      studioId,
      name: '',
      description: '',
      isSystem: false,
      permissions: { ...DEFAULT_DESIGNER_PERMISSIONS },
    });
    setRoleIsNew(true);
    setRoleError(null);
    setRoleEditorOpen(true);
  };

  const openEditRole = (targetRole: StudioRole) => {
    setRoleDraft({
      ...targetRole,
      permissions: { ...targetRole.permissions },
    });
    setRoleIsNew(false);
    setRoleError(null);
    setRoleEditorOpen(true);
  };

  const handleDuplicateRole = (sourceRole: StudioRole) => {
    if (!canManageRoles || !onAddRole) return;
    runDuplicateLocked(() => {
      const copy: StudioRole = {
        ...sourceRole,
        id: createId('role'),
        studioId,
        name: `${sourceRole.name} (копия)`,
        isSystem: false,
        isProtectedOwner: false,
        isClientView: false,
        permissions: { ...sourceRole.permissions },
      };
      onAddRole(copy);
    });
  };

  const toggleRolePermission = (key: Exclude<keyof RolePermissions, 'canUseProposalBuilder'>) => {
    if (roleDraft.id === 'director') return;
    setRoleDraft((prev) => {
      const nextVal = !prev.permissions[key];
      const nextPerms: RolePermissions = {
        ...prev.permissions,
        [key]: nextVal,
      };
      // Keep mutually consistent project view flags
      if (key === 'canViewProjects' && nextVal) {
        nextPerms.canViewAssignedProjectsOnly = false;
      } else if (key === 'canViewAssignedProjectsOnly' && nextVal) {
        nextPerms.canViewProjects = false;
      }
      if (key === 'canEditProposalsAndDocs' && nextVal) {
        nextPerms.canViewProposals = true;
      }
      nextPerms.canUseProposalBuilder = Boolean(
        nextPerms.canViewProposals || nextPerms.canEditProposalsAndDocs
      );
      return { ...prev, permissions: nextPerms };
    });
  };

  const handleSubmitRole = (e: React.FormEvent) => {
    e.preventDefault();
    if (roleSaveLockRef.current || !canManageRoles) return;
    const cleanName = roleDraft.name.trim();
    if (!cleanName) {
      setRoleError('Укажите название роли');
      return;
    }
    roleSaveLockRef.current = true;
    const payload: StudioRole = {
      ...roleDraft,
      studioId,
      name: cleanName,
      description: (roleDraft.description || '').trim(),
      permissions: {
        ...roleDraft.permissions,
        canUseProposalBuilder: Boolean(
          roleDraft.permissions.canViewProposals || roleDraft.permissions.canEditProposalsAndDocs
        ),
      },
    };
    if (roleIsNew) {
      onAddRole?.(payload);
    } else {
      onUpdateRole?.(payload);
    }
    setRoleEditorOpen(false);
    setRoleError(null);
    window.setTimeout(() => {
      roleSaveLockRef.current = false;
    }, 500);
  };

  // -------------------------------------------------------------------------
  // STUDIO NOTES HANDLERS
  // -------------------------------------------------------------------------
  const openCreateNote = () => {
    setNoteDraft(createBlankNoteEntry(studioId));
    setNoteIsNew(true);
    setNoteError(null);
    setNoteEditorOpen(true);
  };

  const openEditNote = (note: StudioNoteEntry) => {
    setNoteDraft({ ...note });
    setNoteIsNew(false);
    setNoteError(null);
    setNoteEditorOpen(true);
  };

  const handleSubmitNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (noteSaveLockRef.current) return;
    const cleanTitle = noteDraft.title.trim();
    if (!cleanTitle) {
      setNoteError('Укажите заголовок записи');
      return;
    }
    if (!noteDraft.content.trim() && !(noteDraft.url || '').trim()) {
      setNoteError('Добавьте текст записи или ссылку');
      return;
    }

    noteSaveLockRef.current = true;
    const nowIso = new Date().toISOString();
    onSaveStudioNote(
      {
        ...noteDraft,
        studioId,
        title: cleanTitle,
        content: noteDraft.content.trim(),
        tag: noteDraft.tag.trim(),
        url: (noteDraft.url || '').trim() || undefined,
        projectId: noteDraft.projectId || undefined,
        date: noteDraft.date || getTodayIso(),
        updatedAt: nowIso,
        createdAt: noteIsNew ? nowIso : noteDraft.createdAt || nowIso,
      },
      noteIsNew
    );
    setNoteEditorOpen(false);
    setNoteError(null);
    window.setTimeout(() => {
      noteSaveLockRef.current = false;
    }, 500);
  };

  const filteredNotes = useMemo(() => {
    const q = noteSearch.trim().toLowerCase();
    return studioNotes.filter((n) => {
      if (noteScopeFilter === 'studio' && n.projectId) return false;
      if (noteScopeFilter === 'projects' && !n.projectId) return false;
      if (noteCategoryFilter !== 'Все' && n.category !== noteCategoryFilter) return false;
      if (!q) return true;
      const projName = n.projectId ? projectMap.get(n.projectId)?.name || '' : '';
      return (
        n.title.toLowerCase().includes(q) ||
        n.content.toLowerCase().includes(q) ||
        n.tag.toLowerCase().includes(q) ||
        n.category.toLowerCase().includes(q) ||
        projName.toLowerCase().includes(q)
      );
    });
  }, [studioNotes, noteScopeFilter, noteCategoryFilter, noteSearch, projectMap]);

  const handleCopyNoteText = async (note: StudioNoteEntry) => {
    const payload = [note.content, note.url].filter(Boolean).join('\n');
    const ok = await copyToClipboard(payload || note.title);
    onNotify(ok ? 'Текст записи скопирован' : 'Не удалось скопировать текст', ok ? 'default' : 'error');
  };

  return (
    <div className="space-y-6 overflow-x-hidden">
      {/* Page Hero */}
      <div className="flex flex-col justify-between gap-3 md:flex-row md:items-end">
        <div className="min-w-0">
          <div className="text-xs font-medium text-[#547585]">
            Изолированная база вашей студии · Шаблонов КП: {proposalTemplates.length} · Этапов:{' '}
            {workStageTemplates.length} · Ролей: {editableRoles.length} · Записей:{' '}
            {studioNotes.length}
          </div>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#0F2936] sm:text-3xl">
            Шаблоны и записи студии
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canEdit &&
            onRestoreStandardTemplates &&
            hasMissingStandardTemplates &&
            (subTab === 'proposals' || subTab === 'stages') && (
              <button
                type="button"
                onClick={() => runDuplicateLocked(onRestoreStandardTemplates)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-[#0D9488]/30 bg-[#F0FDFA] px-3.5 text-xs font-semibold text-[#0F766E] transition-colors hover:bg-[#0D9488] hover:text-white whitespace-nowrap"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Базовые шаблоны
              </button>
            )}
          {canEdit && subTab === 'proposals' && (
            <button
              type="button"
              onClick={openCreateKpTemplate}
              className="btn-pulse inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-4 text-xs font-semibold whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              Новый шаблон КП
            </button>
          )}
          {canEdit && subTab === 'stages' && (
            <button
              type="button"
              onClick={openCreateWsTemplate}
              className="btn-pulse inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-4 text-xs font-semibold whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              Новый шаблон этапов
            </button>
          )}
          {canManageRoles && subTab === 'roles' && (
            <button
              type="button"
              onClick={openCreateRole}
              className="btn-pulse inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-4 text-xs font-semibold whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              Новая роль
            </button>
          )}
          {canEdit && subTab === 'notes' && (
            <button
              type="button"
              onClick={openCreateNote}
              className="btn-pulse inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-4 text-xs font-semibold whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              Новая запись / заготовка
            </button>
          )}
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap gap-1.5 rounded-2xl border border-[#0EA5E9]/16 bg-white/90 p-1.5">
        <button
          type="button"
          onClick={() => setSubTab('proposals')}
          className={`flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl px-3 text-xs transition-all sm:flex-initial ${
            subTab === 'proposals'
              ? 'btn-pulse font-semibold'
              : 'font-medium text-[#4C6D7C] hover:bg-[#F2FAFC] hover:text-[#0F2936]'
          }`}
        >
          <FileText className="h-3.5 w-3.5 shrink-0" />
          <span>Шаблоны КП ({proposalTemplates.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setSubTab('stages')}
          className={`flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl px-3 text-xs transition-all sm:flex-initial ${
            subTab === 'stages'
              ? 'btn-pulse font-semibold'
              : 'font-medium text-[#4C6D7C] hover:bg-[#F2FAFC] hover:text-[#0F2936]'
          }`}
        >
          <Layers className="h-3.5 w-3.5 shrink-0" />
          <span>Шаблоны этапов ({workStageTemplates.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setSubTab('roles')}
          className={`flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl px-3 text-xs transition-all sm:flex-initial ${
            subTab === 'roles'
              ? 'btn-pulse font-semibold'
              : 'font-medium text-[#4C6D7C] hover:bg-[#F2FAFC] hover:text-[#0F2936]'
          }`}
        >
          <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
          <span>Роли ({editableRoles.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setSubTab('notes')}
          className={`flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl px-3 text-xs transition-all sm:flex-initial ${
            subTab === 'notes'
              ? 'btn-pulse font-semibold'
              : 'font-medium text-[#4C6D7C] hover:bg-[#F2FAFC] hover:text-[#0F2936]'
          }`}
        >
          <StickyNote className="h-3.5 w-3.5 shrink-0" />
          <span>Записи и заготовки ({studioNotes.length})</span>
        </button>
      </div>

      {/* ===================================================================== */}
      {/* TAB 1: STUDIO PROPOSAL TEMPLATES                                      */}
      {/* ===================================================================== */}
      {subTab === 'proposals' && (
        <div className="space-y-4">
          {kpEditorOpen && (
            <form onSubmit={handleSubmitKpTemplate} className="bento-card space-y-4 p-4 sm:p-5">
              <div className="flex items-center justify-between gap-2 border-b border-[#0EA5E9]/14 pb-3">
                <div className="flex items-center gap-2">
                  <BookmarkCheck className="h-4 w-4 text-[#0D9488]" />
                  <h2 className="text-sm font-bold text-[#0F2936]">
                    {kpIsNew ? 'Создать шаблон КП студии' : 'Редактировать шаблон КП'}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setKpEditorOpen(false)}
                  className="flex h-8 w-8 items-center justify-center rounded-full border border-[#0EA5E9]/20 bg-white text-[#547585] hover:text-[#0F2936]"
                  aria-label="Закрыть форму"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {kpError && (
                <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-[#FFF1F2] px-3 py-2 text-xs font-medium text-[#E11D48]">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{kpError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#4C6D7C]">
                    Название шаблона *
                  </label>
                  <input
                    type="text"
                    value={kpDraft.name}
                    onChange={(e) => {
                      setKpDraft((p) => ({ ...p, name: e.target.value }));
                      if (kpError) setKpError(null);
                    }}
                    placeholder="Например: Полный проект (жилые квартиры)"
                    className="h-9 w-full rounded-xl border border-[#0EA5E9]/22 bg-white px-3 text-xs text-[#0F2936] focus:border-[#0284C7] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#4C6D7C]">
                    Краткое описание (необязательно)
                  </label>
                  <input
                    type="text"
                    value={kpDraft.description || ''}
                    onChange={(e) => setKpDraft((p) => ({ ...p, description: e.target.value }))}
                    placeholder="Для каких объектов используется"
                    className="h-9 w-full rounded-xl border border-[#0EA5E9]/22 bg-white px-3 text-xs text-[#0F2936]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                <div className="col-span-2 sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-[#4C6D7C]">
                    Базовый тариф
                  </label>
                  <select
                    value={kpDraft.tariffKey}
                    onChange={(e) => {
                      const nextKey = e.target.value as ProposalTariffKey;
                      const preset = PROPOSAL_TARIFF_LIST.find((t) => t.key === nextKey);
                      setKpDraft((p) => ({
                        ...p,
                        tariffKey: nextKey,
                        ratePerSqm: preset ? preset.defaultRatePerSqm : p.ratePerSqm,
                      }));
                    }}
                    className="h-9 w-full rounded-xl border border-[#0EA5E9]/22 bg-white px-2.5 text-xs text-[#0F2936]"
                  >
                    {PROPOSAL_TARIFF_LIST.map((t) => (
                      <option key={t.key} value={t.key}>
                        {t.title}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-[#4C6D7C]">Ставка</label>
                  <MobileSafeNumberInput
                    value={kpDraft.ratePerSqm}
                    min={0}
                    onValueChange={(v) => setKpDraft((p) => ({ ...p, ratePerSqm: v }))}
                    ariaLabel="Ставка за единицу"
                    className="h-9 w-full rounded-xl border border-[#0EA5E9]/22 bg-white px-2.5 font-mono text-xs font-semibold text-[#0F2936]"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-[#4C6D7C]">Валюта</label>
                  <select
                    value={kpDraft.currency}
                    onChange={(e) => setKpDraft((p) => ({ ...p, currency: e.target.value }))}
                    className="h-9 w-full rounded-xl border border-[#0EA5E9]/22 bg-white px-2 text-xs text-[#0F2936]"
                  >
                    {CURRENCY_OPTIONS.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-[#4C6D7C]">Единица</label>
                  <select
                    value={kpDraft.areaUnit}
                    onChange={(e) => setKpDraft((p) => ({ ...p, areaUnit: e.target.value }))}
                    className="h-9 w-full rounded-xl border border-[#0EA5E9]/22 bg-white px-2 text-xs text-[#0F2936]"
                  >
                    {AREA_UNIT_OPTIONS.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Payment Scheme + Measurement Mode */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#4C6D7C]">
                    Схема разбивки этапов
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        { id: '3-stage-30-50-20', label: '3 этапа (30/50/20)' },
                        { id: '2-stage-50-50', label: '2 этапа (50/50)' },
                      ] as Array<{ id: ProposalPaymentTemplate; label: string }>
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => handleKpSchemeChange(opt.id)}
                        className={`h-9 rounded-xl border px-2 text-xs font-semibold ${
                          kpDraft.paymentTemplate === opt.id
                            ? 'border-[#0D9488] bg-[#F0FDFA] text-[#0F766E]'
                            : 'border-[#0EA5E9]/20 bg-white text-[#4C6D7C]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-[#4C6D7C]">
                    Замеры / аванс по умолчанию
                  </label>
                  <div className="grid grid-cols-3 gap-1">
                    {(
                      [
                        { id: 'deduct', label: 'Вычесть' },
                        { id: 'paid_green', label: 'Оплачены' },
                        { id: 'exclude', label: 'Без замеров' },
                      ] as Array<{ id: ProposalMeasurementMode; label: string }>
                    ).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setKpDraft((p) => ({ ...p, measurementMode: m.id }))}
                        className={`h-9 rounded-xl border px-2 text-[11px] font-semibold ${
                          kpDraft.measurementMode === m.id
                            ? 'border-[#0D9488] bg-[#0D9488] text-white'
                            : 'border-[#0EA5E9]/20 bg-white text-[#4C6D7C]'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {kpDraft.measurementMode !== 'exclude' && (
                <div className="grid grid-cols-1 gap-3 rounded-xl border border-[#0EA5E9]/14 bg-[#F6FBFD] p-3 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-[#4C6D7C]">
                      Сумма замеров ({kpDraft.currency})
                    </label>
                    <MobileSafeNumberInput
                      value={kpDraft.measurementAdvanceAmount}
                      min={0}
                      onValueChange={(v) =>
                        setKpDraft((p) => ({ ...p, measurementAdvanceAmount: v }))
                      }
                      ariaLabel="Сумма замеров"
                      className="h-8 w-full rounded-lg border border-[#0EA5E9]/22 bg-white px-2.5 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-[#4C6D7C]">
                      Срок замеров
                    </label>
                    <MobileSafeNumberInput
                      value={kpDraft.measurementDurationValue}
                      min={1}
                      onValueChange={(v) =>
                        setKpDraft((p) => ({ ...p, measurementDurationValue: v }))
                      }
                      ariaLabel="Срок замеров"
                      className="h-8 w-full rounded-lg border border-[#0EA5E9]/22 bg-white px-2.5 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-[#4C6D7C]">
                      Единицы срока
                    </label>
                    <select
                      value={kpDraft.measurementDurationUnit}
                      onChange={(e) =>
                        setKpDraft((p) => ({
                          ...p,
                          measurementDurationUnit: e.target.value as ProposalDurationUnit,
                        }))
                      }
                      className="h-8 w-full rounded-lg border border-[#0EA5E9]/22 bg-white px-2 text-xs"
                    >
                      {PROPOSAL_DURATION_UNIT_OPTIONS.map((u) => (
                        <option key={u.value} value={u.value}>
                          {u.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              {/* Timeline, Work Start & Material Selection Format */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#4C6D7C]">
                    Старт работы (необязательно)
                  </label>
                  <input
                    type="text"
                    value={kpDraft.workStartLabel || ''}
                    onChange={(e) =>
                      setKpDraft((p) => ({ ...p, workStartLabel: e.target.value }))
                    }
                    placeholder="Например: по согласованию после замеров и аванса"
                    className="h-9 w-full rounded-xl border border-[#0EA5E9]/22 bg-white px-3 text-xs text-[#0F2936]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#4C6D7C]">
                    Формат подбора материалов (необязательно)
                  </label>
                  <input
                    type="text"
                    value={kpDraft.selectionFormatNote || ''}
                    onChange={(e) =>
                      setKpDraft((p) => ({ ...p, selectionFormatNote: e.target.value }))
                    }
                    placeholder="Например: подбор в салонах или удалённо"
                    className="h-9 w-full rounded-xl border border-[#0EA5E9]/22 bg-white px-3 text-xs text-[#0F2936]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#4C6D7C]">
                    Средний срок (необязательно)
                  </label>
                  <input
                    type="text"
                    value={kpDraft.averageDurationLabel || ''}
                    onChange={(e) =>
                      setKpDraft((p) => ({ ...p, averageDurationLabel: e.target.value }))
                    }
                    placeholder="Например: 1 месяц"
                    className="h-9 w-full rounded-xl border border-[#0EA5E9]/22 bg-white px-3 text-xs text-[#0F2936]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#4C6D7C]">
                    Полный срок проекта (пусто = авторасчёт по этапам)
                  </label>
                  <input
                    type="text"
                    value={kpDraft.fullDurationLabel || ''}
                    onChange={(e) =>
                      setKpDraft((p) => ({ ...p, fullDurationLabel: e.target.value }))
                    }
                    placeholder="Например: от 30 до 50 дней"
                    className="h-9 w-full rounded-xl border border-[#0EA5E9]/22 bg-white px-3 text-xs text-[#0F2936]"
                  />
                </div>
              </div>

              {/* Editable Stage Breakdown with Live 100% & Total Duration Preview */}
              <div className="space-y-2 rounded-2xl border border-[#0EA5E9]/14 bg-[#F6FBFD] p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#0F2936]">
                    Этапы, состав работ, проценты и сроки
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className="rounded-full bg-[#F0FDFA] px-2.5 py-0.5 font-mono font-semibold text-[#0F766E]">
                      Итого: {kpNormalizedShares.map((s) => `${s}%`).join(' / ')} = 100%
                    </span>
                    <span className="rounded-full border border-[#0EA5E9]/20 bg-white px-2.5 py-0.5 font-mono font-semibold text-[#0369A1]">
                      Срок: {kpPreviewDuration}
                    </span>
                  </div>
                </div>
                {kpDraft.stageTitles.map((stTitle, idx) => (
                  <div
                    key={idx}
                    className="space-y-2 rounded-xl border border-[#0EA5E9]/14 bg-white p-2.5"
                  >
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                      <div className="sm:col-span-6">
                        <input
                          type="text"
                          value={stTitle}
                          onChange={(e) =>
                            setKpDraft((p) => ({
                              ...p,
                              stageTitles: p.stageTitles.map((t, i) =>
                                i === idx ? e.target.value : t
                              ),
                            }))
                          }
                          placeholder={`Название этапа ${idx + 1}`}
                          className="h-8 w-full rounded-lg border border-[#0EA5E9]/18 px-2.5 text-xs font-medium text-[#0F2936]"
                        />
                      </div>
                      <div className="flex items-center gap-1 sm:col-span-2">
                        <MobileSafeNumberInput
                          value={kpDraft.stageShares[idx] ?? 0}
                          min={0}
                          max={100}
                          onValueChange={(v) =>
                            setKpDraft((p) => ({
                              ...p,
                              stageShares: p.stageShares.map((curr, i) => (i === idx ? v : curr)),
                            }))
                          }
                          ariaLabel={`Процент этапа ${idx + 1}`}
                          className="h-8 w-full rounded-lg border border-[#0EA5E9]/18 px-2 text-right font-mono text-xs font-semibold"
                        />
                        <span className="text-xs text-[#547585]">%</span>
                      </div>
                      <div className="flex items-center gap-1.5 sm:col-span-4">
                        <MobileSafeNumberInput
                          value={kpDraft.stageDurations[idx] ?? 10}
                          min={1}
                          onValueChange={(v) =>
                            setKpDraft((p) => ({
                              ...p,
                              stageDurations: p.stageDurations.map((curr, i) =>
                                i === idx ? v : curr
                              ),
                            }))
                          }
                          ariaLabel={`Срок этапа ${idx + 1}`}
                          className="h-8 w-16 rounded-lg border border-[#0EA5E9]/18 px-2 text-center font-mono text-xs font-semibold"
                        />
                        <select
                          value={kpDraft.stageDurationUnits[idx] || 'days'}
                          onChange={(e) =>
                            setKpDraft((p) => ({
                              ...p,
                              stageDurationUnits: p.stageDurationUnits.map((u, i) =>
                                i === idx ? (e.target.value as ProposalDurationUnit) : u
                              ),
                            }))
                          }
                          className="h-8 min-w-0 flex-1 rounded-lg border border-[#0EA5E9]/18 bg-white px-2 text-xs"
                        >
                          {PROPOSAL_DURATION_UNIT_OPTIONS.map((u) => (
                            <option key={u.value} value={u.value}>
                              {u.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <textarea
                      rows={2}
                      value={kpDraft.stageDetails?.[idx] || ''}
                      onChange={(e) =>
                        setKpDraft((p) => {
                          const base = Array.from({ length: p.stageTitles.length }).map(
                            (_, i) => p.stageDetails?.[i] || ''
                          );
                          base[idx] = e.target.value;
                          return { ...p, stageDetails: base };
                        })
                      }
                      placeholder={`Состав работ этапа ${idx + 1} (необязательно)`}
                      className="w-full rounded-lg border border-[#0EA5E9]/15 bg-[#FAFDFF] px-2.5 py-1.5 text-[11px] text-[#335463] focus:border-[#0284C7] focus:outline-none"
                    />
                  </div>
                ))}
              </div>

              {/* Deliverables, Scheme Sections & Handover */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#4C6D7C]">
                    Состав проекта (каждый пункт с новой строки)
                  </label>
                  <textarea
                    rows={4}
                    value={kpDraft.deliverables.join('\n')}
                    onChange={(e) =>
                      setKpDraft((p) => ({ ...p, deliverables: e.target.value.split('\n') }))
                    }
                    className="w-full rounded-xl border border-[#0EA5E9]/22 bg-white px-3 py-2 text-xs text-[#0F2936]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#4C6D7C]">
                    Что клиент получает на руки (каждый пункт с новой строки)
                  </label>
                  <textarea
                    rows={4}
                    value={kpDraft.handoverItems.join('\n')}
                    onChange={(e) =>
                      setKpDraft((p) => ({ ...p, handoverItems: e.target.value.split('\n') }))
                    }
                    className="w-full rounded-xl border border-[#0EA5E9]/22 bg-white px-3 py-2 text-xs text-[#0F2936]"
                  />
                </div>
              </div>

              {kpDraft.paymentTemplate === '3-stage-30-50-20' ? (
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#4C6D7C]">
                    Вне проекта (оставьте пустым, чтобы скрыть раздел в КП)
                  </label>
                  <textarea
                    rows={3}
                    value={kpDraft.outsideProjectItems.join('\n')}
                    onChange={(e) =>
                      setKpDraft((p) => ({
                        ...p,
                        outsideProjectItems: e.target.value.split('\n'),
                      }))
                    }
                    className="w-full rounded-xl border border-[#0EA5E9]/22 bg-white px-3 py-2 text-xs text-[#0F2936]"
                  />
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#4C6D7C]">
                      Что ещё (оставьте пустым, чтобы скрыть раздел)
                    </label>
                    <textarea
                      rows={3}
                      value={kpDraft.whatsMoreItems.join('\n')}
                      onChange={(e) =>
                        setKpDraft((p) => ({
                          ...p,
                          whatsMoreItems: e.target.value.split('\n'),
                        }))
                      }
                      className="w-full rounded-xl border border-[#0EA5E9]/22 bg-white px-3 py-2 text-xs text-[#0F2936]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#4C6D7C]">
                      БОНУС для клиента (необязательно)
                    </label>
                    <textarea
                      rows={3}
                      value={kpDraft.bonusText}
                      onChange={(e) => setKpDraft((p) => ({ ...p, bonusText: e.target.value }))}
                      className="w-full rounded-xl border border-[#0EA5E9]/22 bg-white px-3 py-2 text-xs text-[#0F2936]"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-medium text-[#4C6D7C]">
                  Итоговые условия / комментарий (необязательно)
                </label>
                <textarea
                  rows={2}
                  value={kpDraft.extraNotes}
                  onChange={(e) => setKpDraft((p) => ({ ...p, extraNotes: e.target.value }))}
                  placeholder="Например: условия выезда, порядок согласований"
                  className="w-full rounded-xl border border-[#0EA5E9]/22 bg-white px-3 py-2 text-xs text-[#0F2936]"
                />
              </div>

              <div className="flex flex-wrap justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setKpEditorOpen(false)}
                  className="h-9 rounded-full border border-[#0EA5E9]/22 bg-white px-4 text-xs font-medium text-[#4C6D7C]"
                >
                  Отмена
                </button>
                <button
                  type="submit"
                  className="btn-pulse inline-flex h-9 items-center gap-1.5 rounded-full px-5 text-xs font-semibold"
                >
                  <Check className="h-3.5 w-3.5" />
                  {kpIsNew ? 'Сохранить шаблон КП' : 'Обновить шаблон'}
                </button>
              </div>
            </form>
          )}

          {proposalTemplates.length === 0 ? (
            <div className="bento-card flex flex-col items-center justify-center p-8 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F0FDFA] text-[#0D9488]">
                <FileText className="h-6 w-6" />
              </div>
              <h3 className="mt-3 text-base font-semibold text-[#0F2936]">
                Своих шаблонов КП пока нет
              </h3>
              <p className="mt-1 max-w-md text-xs text-[#547585]">
                Загрузите готовые среднестатистические шаблоны студии (30/50/20 и 50/50) или
                создайте свой собственный шаблон КП с нуля.
              </p>
              {canEdit && (
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  {onRestoreStandardTemplates && (
                    <button
                      type="button"
                      onClick={() => runDuplicateLocked(onRestoreStandardTemplates)}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[#0D9488]/30 bg-[#F0FDFA] px-4 text-xs font-semibold text-[#0F766E] hover:bg-[#0D9488] hover:text-white"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      Загрузить базовые шаблоны
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={openCreateKpTemplate}
                    className="btn-pulse inline-flex min-h-[38px] items-center gap-1.5 rounded-full px-4 text-xs font-semibold"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Создать с нуля
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {proposalTemplates.map((tpl) => {
                const tplDuration = computeProposalTemplateDurationLabel(tpl);
                return (
                  <article
                    key={tpl.id}
                    className="bento-card flex min-w-0 flex-col justify-between gap-3 p-4"
                  >
                    <div className="min-w-0 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="truncate text-sm font-bold text-[#0F2936]">{tpl.name}</h3>
                          {tpl.description && (
                            <p className="mt-0.5 text-xs text-[#547585]">{tpl.description}</p>
                          )}
                        </div>
                        <span className="shrink-0 rounded-full bg-[#F0FDFA] px-2.5 py-1 font-mono text-xs font-bold text-[#0D9488] whitespace-nowrap">
                          {tpl.ratePerSqm.toLocaleString('ru-RU')}&nbsp;{tpl.currency}/{tpl.areaUnit}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[#4C6D7C]">
                        <span className="rounded-full border border-[#0EA5E9]/18 bg-[#F4FAFC] px-2.5 py-0.5 font-mono font-semibold">
                          {tpl.stageShares.map((s) => `${s}%`).join(' / ')}
                        </span>
                        <span className="rounded-full border border-[#0EA5E9]/18 bg-white px-2.5 py-0.5 font-mono">
                          {tplDuration}
                        </span>
                        <span className="rounded-full border border-[#0EA5E9]/18 bg-white px-2.5 py-0.5">
                          {tpl.measurementMode === 'deduct'
                            ? `Замеры: −${formatCurrency(tpl.measurementAdvanceAmount)}`
                            : tpl.measurementMode === 'paid_green'
                            ? 'Замеры: оплачены'
                            : 'Без замеров'}
                        </span>
                      </div>
                    </div>

                    <div className="space-y-2 border-t border-[#0EA5E9]/12 pt-3">
                      {proposals.length > 0 && canEdit && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <select
                            value={kpApplyTargetId || proposals[0]?.id || ''}
                            onChange={(e) => setKpApplyTargetId(e.target.value)}
                            aria-label="Выбрать КП для применения шаблона"
                            className="h-8 min-w-0 flex-1 rounded-lg border border-[#0EA5E9]/22 bg-white px-2 text-xs text-[#0F2936]"
                          >
                            {proposals.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.number} ·{' '}
                                {p.objectName.trim() || p.clientName.trim() || 'Черновик'}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={() =>
                              onApplyProposalTemplateToProposal(
                                tpl,
                                kpApplyTargetId || proposals[0]?.id || ''
                              )
                            }
                            className="btn-pulse h-8 shrink-0 rounded-full px-3 text-[11px] font-semibold whitespace-nowrap"
                          >
                            Применить к КП
                          </button>
                        </div>
                      )}

                      {canEdit && (
                        <div className="flex flex-wrap items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditKpTemplate(tpl)}
                            className="inline-flex h-8 items-center gap-1 rounded-full border border-[#0EA5E9]/20 bg-white px-3 text-[11px] font-medium text-[#0F2936] hover:border-[#0D9488]"
                          >
                            <Pencil className="h-3 w-3" />
                            Изменить
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              runDuplicateLocked(() => onDuplicateProposalTemplate(tpl))
                            }
                            className="inline-flex h-8 items-center gap-1 rounded-full border border-[#0EA5E9]/20 bg-white px-3 text-[11px] font-medium text-[#0F2936] hover:border-[#0D9488]"
                          >
                            <Copy className="h-3 w-3" />
                            Копия
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteProposalTemplate(tpl)}
                            className="inline-flex h-8 items-center gap-1 rounded-full border border-rose-200 bg-white px-3 text-[11px] font-medium text-[#E11D48] hover:bg-[#FFF1F2]"
                          >
                            <Trash2 className="h-3 w-3" />
                            Удалить
                          </button>
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 2: STUDIO WORK STAGE TEMPLATES (GANTT)                            */}
      {/* ===================================================================== */}
      {subTab === 'stages' && (
        <div className="space-y-4">
          {wsEditorOpen && (
            <form onSubmit={handleSubmitWsTemplate} className="bento-card space-y-4 p-4 sm:p-5">
              <div className="flex items-center justify-between gap-2 border-b border-[#0EA5E9]/14 pb-3">
                <div className="flex items-center gap-2">
                  <Layers className="h-4 w-4 text-[#0D9488]" />
                  <h2 className="text-sm font-bold text-[#0F2936]">
                    {wsIsNew ? 'Создать шаблон этапов работ' : 'Редактировать шаблон этапов'}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setWsEditorOpen(false)}
                  className="flex h-8 w-8 items-center justify-center rounded-full border border-[#0EA5E9]/20 bg-white text-[#547585]"
                  aria-label="Закрыть форму"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {wsError && (
                <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-[#FFF1F2] px-3 py-2 text-xs font-medium text-[#E11D48]">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{wsError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#4C6D7C]">
                    Название шаблона этапов *
                  </label>
                  <input
                    type="text"
                    value={wsDraft.name}
                    onChange={(e) => {
                      setWsDraft((p) => ({ ...p, name: e.target.value }));
                      if (wsError) setWsError(null);
                    }}
                    placeholder="Например: Стандартный график 45 дней"
                    className="h-9 w-full rounded-xl border border-[#0EA5E9]/22 bg-white px-3 text-xs text-[#0F2936]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#4C6D7C]">
                    Описание (необязательно)
                  </label>
                  <input
                    type="text"
                    value={wsDraft.description || ''}
                    onChange={(e) => setWsDraft((p) => ({ ...p, description: e.target.value }))}
                    placeholder="Для каких типов проектов подходит"
                    className="h-9 w-full rounded-xl border border-[#0EA5E9]/22 bg-white px-3 text-xs text-[#0F2936]"
                  />
                </div>
              </div>

              <div className="space-y-2 rounded-2xl border border-[#0EA5E9]/14 bg-[#F6FBFD] p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-[#0F2936]">
                      Список этапов Ганта ({wsDraft.stages.length})
                    </span>
                    <span className="rounded-full bg-white px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[#0F766E]">
                      Общий срок: ~{wsDraftTotalDays}&nbsp;дн.
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={addWsDraftStage}
                    className="inline-flex h-7 items-center gap-1 rounded-full bg-[#0D9488] px-3 text-[11px] font-semibold text-white"
                  >
                    <Plus className="h-3 w-3" />
                    Добавить этап
                  </button>
                </div>

                {wsDraft.stages.map((st, idx) => (
                  <div
                    key={st.id}
                    className="space-y-2 rounded-xl border border-[#0EA5E9]/14 bg-white p-2.5"
                  >
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                      <div className="sm:col-span-5">
                        <input
                          type="text"
                          value={st.title}
                          onChange={(e) => updateWsDraftStage(idx, { title: e.target.value })}
                          placeholder={`Название этапа ${idx + 1}`}
                          className="h-8 w-full rounded-lg border border-[#0EA5E9]/18 px-2.5 text-xs text-[#0F2936]"
                        />
                      </div>
                      <div className="flex items-center gap-1.5 sm:col-span-3">
                        <MobileSafeNumberInput
                          value={st.durationValue}
                          min={1}
                          onValueChange={(v) => updateWsDraftStage(idx, { durationValue: v })}
                          ariaLabel={`Длительность этапа ${idx + 1}`}
                          className="h-8 w-16 rounded-lg border border-[#0EA5E9]/18 px-2 text-center font-mono text-xs font-semibold"
                        />
                        <select
                          value={st.durationUnit}
                          onChange={(e) =>
                            updateWsDraftStage(idx, {
                              durationUnit: e.target.value as WorkStageDurationUnit,
                            })
                          }
                          className="h-8 min-w-0 flex-1 rounded-lg border border-[#0EA5E9]/18 bg-white px-2 text-xs"
                        >
                          <option value="days">дн.</option>
                          <option value="weeks">нед.</option>
                        </select>
                      </div>
                      <div className="flex items-center gap-1 sm:col-span-4">
                        <select
                          value={st.defaultRole}
                          onChange={(e) =>
                            updateWsDraftStage(idx, { defaultRole: e.target.value })
                          }
                          className="h-8 min-w-0 flex-1 rounded-lg border border-[#0EA5E9]/18 bg-white px-2 text-xs text-[#0F2936]"
                        >
                          {availableRoleOptions.map((roleOpt) => (
                            <option key={roleOpt} value={roleOpt}>
                              {roleOpt}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => moveWsDraftStage(idx, -1)}
                          className="flex h-8 w-7 shrink-0 items-center justify-center rounded-lg text-[#7A9AA8] hover:text-[#0F2936] disabled:opacity-30"
                          aria-label="Переместить выше"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === wsDraft.stages.length - 1}
                          onClick={() => moveWsDraftStage(idx, 1)}
                          className="flex h-8 w-7 shrink-0 items-center justify-center rounded-lg text-[#7A9AA8] hover:text-[#0F2936] disabled:opacity-30"
                          aria-label="Переместить ниже"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeWsDraftStage(idx)}
                          className="flex h-8 w-7 shrink-0 items-center justify-center rounded-lg text-[#7A9AA8] hover:text-[#E11D48]"
                          aria-label="Удалить этап"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    <input
                      type="text"
                      value={st.note || ''}
                      onChange={(e) => updateWsDraftStage(idx, { note: e.target.value })}
                      placeholder="Краткая заметка или результат этапа (необязательно)"
                      className="h-7 w-full rounded-lg border border-[#0EA5E9]/12 bg-[#F8FCFD] px-2.5 text-[11px] text-[#4C6D7C]"
                    />
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setWsEditorOpen(false)}
                  className="h-9 rounded-full border border-[#0EA5E9]/22 bg-white px-4 text-xs font-medium text-[#4C6D7C]"
                >
                  Отмена
                </button>
                <button
                  type="submit"
                  className="btn-pulse inline-flex h-9 items-center gap-1.5 rounded-full px-5 text-xs font-semibold"
                >
                  <Check className="h-3.5 w-3.5" />
                  {wsIsNew ? 'Сохранить шаблон этапов' : 'Обновить шаблон'}
                </button>
              </div>
            </form>
          )}

          {workStageTemplates.length === 0 ? (
            <div className="bento-card flex flex-col items-center justify-center p-8 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F0FDFA] text-[#0D9488]">
                <Layers className="h-6 w-6" />
              </div>
              <h3 className="mt-3 text-base font-semibold text-[#0F2936]">
                Своих шаблонов этапов работ пока нет
              </h3>
              <p className="mt-1 max-w-md text-xs text-[#547585]">
                Загрузите базовый 5-этапный график для диаграммы Ганта или создайте свой набор
                этапов с ролями и сроками.
              </p>
              {canEdit && (
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  {onRestoreStandardTemplates && (
                    <button
                      type="button"
                      onClick={() => runDuplicateLocked(onRestoreStandardTemplates)}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[#0D9488]/30 bg-[#F0FDFA] px-4 text-xs font-semibold text-[#0F766E] hover:bg-[#0D9488] hover:text-white"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      Загрузить базовый график
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={openCreateWsTemplate}
                    className="btn-pulse inline-flex min-h-[38px] items-center gap-1.5 rounded-full px-4 text-xs font-semibold"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Создать с нуля
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {workStageTemplates.map((tpl) => {
                const totalDays = tpl.stages.reduce(
                  (acc, s) =>
                    acc + (s.durationUnit === 'weeks' ? s.durationValue * 7 : s.durationValue),
                  0
                );
                return (
                  <article
                    key={tpl.id}
                    className="bento-card flex min-w-0 flex-col justify-between gap-3 p-4"
                  >
                    <div className="min-w-0 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="truncate text-sm font-bold text-[#0F2936]">{tpl.name}</h3>
                          {tpl.description && (
                            <p className="mt-0.5 text-xs text-[#547585]">{tpl.description}</p>
                          )}
                        </div>
                        <span className="shrink-0 rounded-full bg-[#F0FDFA] px-2.5 py-1 font-mono text-[11px] font-bold text-[#0D9488] whitespace-nowrap">
                          {tpl.stages.length} эт. · ~{totalDays}&nbsp;дн.
                        </span>
                      </div>

                      <ul className="space-y-1 text-xs text-[#4C6D7C]">
                        {tpl.stages.slice(0, 6).map((st, i) => (
                          <li key={st.id} className="flex items-center justify-between gap-2">
                            <span className="truncate">
                              {i + 1}. {st.title}
                            </span>
                            <span className="shrink-0 font-mono text-[11px] text-[#547585] whitespace-nowrap">
                              {st.durationValue}&nbsp;{st.durationUnit === 'weeks' ? 'нед.' : 'дн.'}{' '}
                              · {st.defaultRole}
                            </span>
                          </li>
                        ))}
                        {tpl.stages.length > 6 && (
                          <li className="text-[11px] text-[#7A9AA8]">
                            и ещё {tpl.stages.length - 6} этапов...
                          </li>
                        )}
                      </ul>
                    </div>

                    <div className="space-y-2 border-t border-[#0EA5E9]/12 pt-3">
                      {projects.length > 0 && canEdit && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <select
                            value={wsApplyTargetProjectId || projects[0]?.id || ''}
                            onChange={(e) => setWsApplyTargetProjectId(e.target.value)}
                            aria-label="Выбрать проект для применения этапов"
                            className="h-8 min-w-0 flex-1 rounded-lg border border-[#0EA5E9]/22 bg-white px-2 text-xs text-[#0F2936]"
                          >
                            {projects.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.name}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={() =>
                              onApplyWorkStageTemplateToProject(
                                tpl,
                                wsApplyTargetProjectId || projects[0]?.id || ''
                              )
                            }
                            className="btn-pulse h-8 shrink-0 rounded-full px-3 text-[11px] font-semibold whitespace-nowrap"
                          >
                            Применить к проекту
                          </button>
                        </div>
                      )}

                      {canEdit && (
                        <div className="flex flex-wrap items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditWsTemplate(tpl)}
                            className="inline-flex h-8 items-center gap-1 rounded-full border border-[#0EA5E9]/20 bg-white px-3 text-[11px] font-medium text-[#0F2936] hover:border-[#0D9488]"
                          >
                            <Pencil className="h-3 w-3" />
                            Изменить
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              runDuplicateLocked(() => onDuplicateWorkStageTemplate(tpl))
                            }
                            className="inline-flex h-8 items-center gap-1 rounded-full border border-[#0EA5E9]/20 bg-white px-3 text-[11px] font-medium text-[#0F2936] hover:border-[#0D9488]"
                          >
                            <Copy className="h-3 w-3" />
                            Копия
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteWorkStageTemplate(tpl)}
                            className="inline-flex h-8 items-center gap-1 rounded-full border border-rose-200 bg-white px-3 text-[11px] font-medium text-[#E11D48] hover:bg-[#FFF1F2]"
                          >
                            <Trash2 className="h-3 w-3" />
                            Удалить
                          </button>
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 3: STUDIO ROLE TEMPLATES                                          */}
      {/* ===================================================================== */}
      {subTab === 'roles' && (
        <div className="space-y-4">
          {!canManageRoles && (
            <div className="rounded-2xl border border-amber-200 bg-amber-50/90 px-4 py-3 text-xs text-[#92400E]">
              Режим просмотра ролей: создавать, редактировать и удалять шаблоны ролей может роль с
              правами управления настройками студии.
            </div>
          )}

          {roleEditorOpen && canManageRoles && (
            <form onSubmit={handleSubmitRole} className="bento-card space-y-4 p-4 sm:p-5">
              <div className="flex items-center justify-between gap-2 border-b border-[#0EA5E9]/14 pb-3">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-[#0D9488]" />
                  <h2 className="text-sm font-bold text-[#0F2936]">
                    {roleIsNew ? 'Создать свою роль студии' : `Настроить роль «${roleDraft.name}»`}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setRoleEditorOpen(false)}
                  className="flex h-8 w-8 items-center justify-center rounded-full border border-[#0EA5E9]/20 bg-white text-[#547585]"
                  aria-label="Закрыть форму"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {roleError && (
                <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-[#FFF1F2] px-3 py-2 text-xs font-medium text-[#E11D48]">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{roleError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#4C6D7C]">
                    Название роли *
                  </label>
                  <input
                    type="text"
                    value={roleDraft.name}
                    onChange={(e) => {
                      setRoleDraft((p) => ({ ...p, name: e.target.value }));
                      if (roleError) setRoleError(null);
                    }}
                    placeholder="Например: Старший дизайнер или Менеджер проектов"
                    className="h-9 w-full rounded-xl border border-[#0EA5E9]/22 bg-white px-3 text-xs text-[#0F2936]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#4C6D7C]">
                    Описание роли (необязательно)
                  </label>
                  <input
                    type="text"
                    value={roleDraft.description || ''}
                    onChange={(e) => setRoleDraft((p) => ({ ...p, description: e.target.value }))}
                    placeholder="Зона ответственности в студии"
                    className="h-9 w-full rounded-xl border border-[#0EA5E9]/22 bg-white px-3 text-xs text-[#0F2936]"
                  />
                </div>
              </div>

              {roleDraft.id === 'director' ? (
                <div className="rounded-xl border border-[#0D9488]/25 bg-[#F0FDFA] px-3.5 py-2.5 text-xs text-[#0F766E]">
                  Роль владельца студии всегда сохраняет полный набор прав; можно изменить её
                  отображаемое название и описание.
                </div>
              ) : (
                <div className="space-y-3">
                  {ROLE_PERMISSION_GROUPS.map((group) => {
                    const items = ROLE_PERMISSION_META.filter((m) => m.group === group.id);
                    if (!items.length) return null;
                    return (
                      <div
                        key={group.id}
                        className="rounded-2xl border border-[#0EA5E9]/14 bg-[#F6FBFD] p-3"
                      >
                        <div className="text-xs font-semibold text-[#0F2936]">{group.title}</div>
                        <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                          {items.map((meta) => {
                            const checked = Boolean(roleDraft.permissions[meta.key]);
                            return (
                              <label
                                key={meta.key}
                                className={`flex cursor-pointer items-start gap-2 rounded-xl border px-2.5 py-2 text-xs transition-colors ${
                                  checked
                                    ? 'border-[#0D9488]/35 bg-white text-[#0F2936]'
                                    : 'border-[#0EA5E9]/12 bg-white/70 text-[#547585]'
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => toggleRolePermission(meta.key)}
                                  className="mt-0.5 h-4 w-4 shrink-0 accent-[#0D9488]"
                                />
                                <div className="min-w-0">
                                  <div className="font-semibold leading-snug">{meta.label}</div>
                                  <div className="mt-0.5 text-[11px] leading-snug text-[#64748B]">
                                    {meta.description}
                                  </div>
                                </div>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="flex flex-wrap justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setRoleEditorOpen(false)}
                  className="h-9 rounded-full border border-[#0EA5E9]/22 bg-white px-4 text-xs font-medium text-[#4C6D7C]"
                >
                  Отмена
                </button>
                <button
                  type="submit"
                  className="btn-pulse inline-flex h-9 items-center gap-1.5 rounded-full px-5 text-xs font-semibold"
                >
                  <Check className="h-3.5 w-3.5" />
                  {roleIsNew ? 'Создать роль' : 'Сохранить права'}
                </button>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {editableRoles.map((r) => {
              const enabledCount = countEnabledPermissions(r.permissions);
              return (
                <article
                  key={r.id}
                  className="bento-card flex min-w-0 flex-col justify-between gap-3 p-4"
                >
                  <div className="min-w-0 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <h3 className="truncate text-sm font-bold text-[#0F2936]">{r.name}</h3>
                          <span className="rounded-full bg-[#F4FAFC] px-2 py-0.5 text-[10px] font-semibold text-[#547585]">
                            {r.isSystem ? 'Базовая' : 'Своя роль'}
                          </span>
                          {r.permissions.readOnlyMode && (
                            <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-[#B45309]">
                              Только просмотр
                            </span>
                          )}
                        </div>
                        {r.description && (
                          <p className="mt-1 text-xs text-[#547585]">{r.description}</p>
                        )}
                      </div>
                      <span className="shrink-0 rounded-full bg-[#F0FDFA] px-2.5 py-1 font-mono text-[11px] font-bold text-[#0D9488] whitespace-nowrap">
                        {enabledCount} / {TOTAL_CAPABILITY_PERMISSIONS}
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-1 text-[10px] text-[#4C6D7C]">
                      {ROLE_PERMISSION_META.filter(
                        (m) => m.key !== 'readOnlyMode' && r.permissions[m.key]
                      )
                        .slice(0, 6)
                        .map((m) => (
                          <span
                            key={m.key}
                            className="rounded-full border border-[#0EA5E9]/16 bg-white px-2 py-0.5"
                          >
                            {m.shortLabel}
                          </span>
                        ))}
                    </div>
                  </div>

                  {canManageRoles && (
                    <div className="flex flex-wrap items-center justify-end gap-1.5 border-t border-[#0EA5E9]/12 pt-3">
                      <button
                        type="button"
                        onClick={() => openEditRole(r)}
                        className="inline-flex h-8 items-center gap-1 rounded-full border border-[#0EA5E9]/20 bg-white px-3 text-[11px] font-medium text-[#0F2936] hover:border-[#0D9488]"
                      >
                        <Pencil className="h-3 w-3" />
                        Изменить
                      </button>
                      {onAddRole && (
                        <button
                          type="button"
                          onClick={() => handleDuplicateRole(r)}
                          className="inline-flex h-8 items-center gap-1 rounded-full border border-[#0EA5E9]/20 bg-white px-3 text-[11px] font-medium text-[#0F2936] hover:border-[#0D9488]"
                        >
                          <Copy className="h-3 w-3" />
                          Копия
                        </button>
                      )}
                      {r.isSystem && r.id !== 'director' && onResetRoleToPreset && (
                        <button
                          type="button"
                          onClick={() => onResetRoleToPreset(r)}
                          className="inline-flex h-8 items-center gap-1 rounded-full border border-[#0EA5E9]/20 bg-white px-3 text-[11px] font-medium text-[#4C6D7C] hover:border-[#0284C7]"
                        >
                          <RotateCcw className="h-3 w-3" />
                          Сброс
                        </button>
                      )}
                      {!r.isSystem && r.id !== 'director' && onDeleteRole && (
                        <button
                          type="button"
                          onClick={() => onDeleteRole(r)}
                          className="inline-flex h-8 items-center gap-1 rounded-full border border-rose-200 bg-white px-3 text-[11px] font-medium text-[#E11D48] hover:bg-[#FFF1F2]"
                        >
                          <Trash2 className="h-3 w-3" />
                          Удалить
                        </button>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 4: STUDIO NOTES, SNIPPETS & LINKS                                 */}
      {/* ===================================================================== */}
      {subTab === 'notes' && (
        <div className="space-y-4">
          {noteEditorOpen && (
            <form onSubmit={handleSubmitNote} className="bento-card space-y-4 p-4 sm:p-5">
              <div className="flex items-center justify-between gap-2 border-b border-[#0EA5E9]/14 pb-3">
                <div className="flex items-center gap-2">
                  <BookOpen className="h-4 w-4 text-[#0D9488]" />
                  <h2 className="text-sm font-bold text-[#0F2936]">
                    {noteIsNew ? 'Новая запись или текстовая заготовка' : 'Редактировать запись'}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setNoteEditorOpen(false)}
                  className="flex h-8 w-8 items-center justify-center rounded-full border border-[#0EA5E9]/20 bg-white text-[#547585]"
                  aria-label="Закрыть форму"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {noteError && (
                <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-[#FFF1F2] px-3 py-2 text-xs font-medium text-[#E11D48]">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{noteError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#4C6D7C]">
                    Заголовок записи *
                  </label>
                  <input
                    type="text"
                    value={noteDraft.title}
                    onChange={(e) => {
                      setNoteDraft((p) => ({ ...p, title: e.target.value }));
                      if (noteError) setNoteError(null);
                    }}
                    placeholder="Например: Условие по авторскому надзору"
                    className="h-9 w-full rounded-xl border border-[#0EA5E9]/22 bg-white px-3 text-xs text-[#0F2936]"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#4C6D7C]">
                      Категория
                    </label>
                    <select
                      value={noteDraft.category}
                      onChange={(e) =>
                        setNoteDraft((p) => ({
                          ...p,
                          category: e.target.value as StudioNoteCategory,
                        }))
                      }
                      className="h-9 w-full rounded-xl border border-[#0EA5E9]/22 bg-white px-2.5 text-xs text-[#0F2936]"
                    >
                      {STUDIO_NOTE_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#4C6D7C]">Дата</label>
                    <input
                      type="date"
                      value={noteDraft.date}
                      onChange={(e) => setNoteDraft((p) => ({ ...p, date: e.target.value }))}
                      className="h-9 w-full rounded-xl border border-[#0EA5E9]/22 bg-white px-2 font-mono text-xs text-[#0F2936]"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#4C6D7C]">
                    Привязка к проекту
                  </label>
                  <select
                    value={noteDraft.projectId || ''}
                    onChange={(e) =>
                      setNoteDraft((p) => ({ ...p, projectId: e.target.value || undefined }))
                    }
                    className="h-9 w-full rounded-xl border border-[#0EA5E9]/22 bg-white px-2.5 text-xs text-[#0F2936]"
                  >
                    <option value="">Общая заготовка студии</option>
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        Проект: {p.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#4C6D7C]">
                    Тег (необязательно)
                  </label>
                  <input
                    type="text"
                    value={noteDraft.tag}
                    onChange={(e) => setNoteDraft((p) => ({ ...p, tag: e.target.value }))}
                    placeholder="Например: КП, электрика, поставщики"
                    className="h-9 w-full rounded-xl border border-[#0EA5E9]/22 bg-white px-3 text-xs text-[#0F2936]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#4C6D7C]">
                    Ссылка (необязательно)
                  </label>
                  <input
                    type="text"
                    value={noteDraft.url || ''}
                    onChange={(e) => setNoteDraft((p) => ({ ...p, url: e.target.value }))}
                    placeholder="https://..."
                    className="h-9 w-full rounded-xl border border-[#0EA5E9]/22 bg-white px-3 text-xs text-[#0F2936]"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#4C6D7C]">
                  Текст записи / заготовки
                </label>
                <textarea
                  rows={4}
                  value={noteDraft.content}
                  onChange={(e) => {
                    setNoteDraft((p) => ({ ...p, content: e.target.value }));
                    if (noteError) setNoteError(null);
                  }}
                  placeholder="Текст, который можно в один клик вставлять в этапы КП или заметки проекта"
                  className="w-full rounded-xl border border-[#0EA5E9]/22 bg-white px-3 py-2 text-xs text-[#0F2936]"
                />
              </div>

              <div className="flex flex-wrap justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setNoteEditorOpen(false)}
                  className="h-9 rounded-full border border-[#0EA5E9]/22 bg-white px-4 text-xs font-medium text-[#4C6D7C]"
                >
                  Отмена
                </button>
                <button
                  type="submit"
                  className="btn-pulse inline-flex h-9 items-center gap-1.5 rounded-full px-5 text-xs font-semibold"
                >
                  <Check className="h-3.5 w-3.5" />
                  {noteIsNew ? 'Сохранить запись' : 'Обновить запись'}
                </button>
              </div>
            </form>
          )}

          {/* Search & Filters */}
          <div className="bento-card flex flex-col gap-3 p-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#7A9AA8]" />
              <input
                type="text"
                value={noteSearch}
                onChange={(e) => setNoteSearch(e.target.value)}
                placeholder="Поиск по заголовку, тексту, тегу или проекту..."
                className="h-9 w-full rounded-xl border border-[#0EA5E9]/20 bg-white pl-8 pr-3 text-xs text-[#0F2936] focus:border-[#0284C7] focus:outline-none"
              />
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <select
                value={noteScopeFilter}
                onChange={(e) =>
                  setNoteScopeFilter(e.target.value as 'all' | 'studio' | 'projects')
                }
                aria-label="Фильтр области записей"
                className="h-9 rounded-xl border border-[#0EA5E9]/20 bg-white px-2.5 text-xs font-medium text-[#0F2936]"
              >
                <option value="all">Все записи</option>
                <option value="studio">Общие студии</option>
                <option value="projects">По проектам</option>
              </select>
              <select
                value={noteCategoryFilter}
                onChange={(e) =>
                  setNoteCategoryFilter(e.target.value as 'Все' | StudioNoteCategory)
                }
                aria-label="Фильтр категории записей"
                className="h-9 rounded-xl border border-[#0EA5E9]/20 bg-white px-2.5 text-xs font-medium text-[#0F2936]"
              >
                <option value="Все">Все категории</option>
                {STUDIO_NOTE_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {filteredNotes.length === 0 ? (
            <div className="bento-card flex flex-col items-center justify-center p-8 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F0FDFA] text-[#0D9488]">
                <StickyNote className="h-6 w-6" />
              </div>
              <h3 className="mt-3 text-base font-semibold text-[#0F2936]">
                {studioNotes.length === 0
                  ? 'Записей и текстовых заготовок пока нет'
                  : 'По текущему фильтру ничего не найдено'}
              </h3>
              <p className="mt-1 max-w-md text-xs text-[#547585]">
                Храните здесь типовые формулировки для КП, заметки по объектам, чек-листы и рабочие
                ссылки вашей студии.
              </p>
              {canEdit && studioNotes.length === 0 && (
                <button
                  type="button"
                  onClick={openCreateNote}
                  className="btn-pulse mt-4 inline-flex min-h-[38px] items-center gap-1.5 rounded-full px-4 text-xs font-semibold"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Создать первую запись
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
              {filteredNotes.map((note) => {
                const proj = note.projectId ? projectMap.get(note.projectId) : null;
                return (
                  <article
                    key={note.id}
                    className="bento-card flex min-w-0 flex-col justify-between gap-3 p-4"
                  >
                    <div className="min-w-0 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded-full bg-[#F0FDFA] px-2.5 py-0.5 text-[10px] font-semibold text-[#0F766E]">
                            {note.category}
                          </span>
                          {proj ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#F0F9FF] px-2.5 py-0.5 text-[10px] font-semibold text-[#0369A1]">
                              <FolderKanban className="h-2.5 w-2.5" />
                              <span className="max-w-[140px] truncate">{proj.name}</span>
                            </span>
                          ) : (
                            <span className="rounded-full bg-[#F8FAFC] px-2 py-0.5 text-[10px] font-medium text-[#547585]">
                              Студия
                            </span>
                          )}
                          {note.tag && (
                            <span className="inline-flex items-center gap-0.5 rounded-full border border-[#0EA5E9]/20 px-2 py-0.5 text-[10px] text-[#4C6D7C]">
                              <Tag className="h-2.5 w-2.5" />
                              {note.tag}
                            </span>
                          )}
                        </div>
                        <span className="font-mono text-[10px] text-[#7A9AA8]">
                          {formatDate(note.date)}
                        </span>
                      </div>

                      <h3 className="text-sm font-bold text-[#0F2936] break-words">{note.title}</h3>
                      {note.content && (
                        <p className="whitespace-pre-line text-xs leading-relaxed text-[#335262] break-words">
                          {note.content}
                        </p>
                      )}
                      {note.url && (
                        <a
                          href={normalizeSafeUrl(note.url)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex max-w-full items-center gap-1 text-xs font-medium text-[#0284C7] hover:underline"
                        >
                          <Link2 className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate">{note.url}</span>
                          <ExternalLink className="h-3 w-3 shrink-0" />
                        </a>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-1.5 border-t border-[#0EA5E9]/12 pt-2.5">
                      <button
                        type="button"
                        onClick={() => void handleCopyNoteText(note)}
                        className="inline-flex h-8 items-center gap-1 rounded-full border border-[#0EA5E9]/20 bg-white px-3 text-[11px] font-medium text-[#0F2936] hover:border-[#0D9488]"
                      >
                        <Copy className="h-3 w-3" />
                        Скопировать
                      </button>
                      {canEdit && (
                        <>
                          <button
                            type="button"
                            onClick={() => openEditNote(note)}
                            className="inline-flex h-8 items-center gap-1 rounded-full border border-[#0EA5E9]/20 bg-white px-3 text-[11px] font-medium text-[#0F2936] hover:border-[#0D9488]"
                          >
                            <Pencil className="h-3 w-3" />
                            Изменить
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteStudioNote(note)}
                            className="inline-flex h-8 items-center gap-1 rounded-full border border-rose-200 bg-white px-3 text-[11px] font-medium text-[#E11D48] hover:bg-[#FFF1F2]"
                          >
                            <Trash2 className="h-3 w-3" />
                            Удалить
                          </button>
                        </>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
