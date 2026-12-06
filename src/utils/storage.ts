import { createDemoData, createEmptyData } from '../data/demoData';
import { AppData, StudioBrandSettings } from '../types';
import { normalizeAppData } from './normalize';
import { createSampleProposal } from './proposals';
import {
  DEFAULT_BRAND_SETTINGS,
  isGenericStudioName,
  PLATFORM_BRAND_NAME,
} from './rolesAndBrand';
import {
  createStandardProposalTemplates,
  createStandardWorkStageTemplates,
} from './studioTemplates';

export const STORAGE_KEY = 'studio_pulse_sandbox_data_v1';
export const SYNC_META_KEY = 'studio_pulse_sandbox_sync_meta_v1';

export interface LocalSyncMeta {
  localUpdatedAt: number;
  hasPendingChanges: boolean;
  pendingCount: number;
  lastSyncedAt: number | null;
}

const DEFAULT_SYNC_META: LocalSyncMeta = {
  localUpdatedAt: 0,
  hasPendingChanges: false,
  pendingCount: 0,
  lastSyncedAt: null,
};

function sanitizeStudioIdForKey(studioId: string): string {
  return studioId.trim().replace(/[^a-zA-Z0-9_-]/g, '_');
}

export function getStudioStorageKey(studioId?: string | null): string {
  if (studioId && studioId.trim()) {
    return `studio_state_${sanitizeStudioIdForKey(studioId)}`;
  }
  return STORAGE_KEY;
}

export function getStudioSyncMetaKey(studioId?: string | null): string {
  if (studioId && studioId.trim()) {
    return `studio_sync_meta_${sanitizeStudioIdForKey(studioId)}`;
  }
  return SYNC_META_KEY;
}

export function createCleanStudioStarterData(studioName?: string, studioId?: string): AppData {
  const rawName = (studioName || '').trim();
  const cleanName = rawName && !isGenericStudioName(rawName) ? rawName : '';
  const safeStudioId = (studioId || '').trim();
  const base = createEmptyData();
  const brandSettings: StudioBrandSettings = {
    ...DEFAULT_BRAND_SETTINGS,
    studioName: cleanName,
    isConfigured: false,
  };
  const starterProposalTemplates = createStandardProposalTemplates(safeStudioId);
  const starterWorkStageTemplates = createStandardWorkStageTemplates(safeStudioId);

  return (
    normalizeAppData({
      ...base,
      settings: {
        ...base.settings,
        studioName: cleanName || PLATFORM_BRAND_NAME,
      },
      brandSettings,
      studioExpenses: [],
      proposals: [],
      proposalTemplates: starterProposalTemplates,
      workStageTemplates: starterWorkStageTemplates,
    }) ?? {
      ...base,
      settings: {
        ...base.settings,
        studioName: cleanName || PLATFORM_BRAND_NAME,
      },
      brandSettings,
      studioExpenses: [],
      proposals: [],
      proposalTemplates: starterProposalTemplates,
      workStageTemplates: starterWorkStageTemplates,
    }
  );
}

export const MAX_BACKUP_BYTES = 15 * 1024 * 1024; // 15 MB safety guard

export interface BackupImportStats {
  projects: number;
  team: number;
  worklogs: number;
  expenses: number;
  proposals: number;
  templates: number;
  notes: number;
}

export function isDemoProposal(
  proposal: { id?: string; objectName?: string } | null | undefined
): boolean {
  if (!proposal) return false;
  const id = String(proposal.id || '');
  const name = String(proposal.objectName || '');
  return id.startsWith('kp_demo_') || name.includes('[ДЕМО]');
}

export function createDemoSampleProposal() {
  const sample = createSampleProposal();
  const objectName = sample.objectName.includes('[ДЕМО]')
    ? sample.objectName
    : `[ДЕМО] ${sample.objectName}`;
  return {
    ...sample,
    id: sample.id.startsWith('kp_demo_') ? sample.id : 'kp_demo_sample',
    objectName,
  };
}

function createStarterDemo(): AppData {
  const base = createDemoData();
  return (
    normalizeAppData({
      ...base,
      studioExpenses: base.studioExpenses ?? [],
      proposals: [createDemoSampleProposal()],
    }) ?? {
      ...base,
      studioExpenses: [],
      proposals: [createDemoSampleProposal()],
    }
  );
}

/**
 * Rebinds all studio-scoped collections in an imported backup to the currently
 * active studioId so templates, roles, staff, and notes remain visible and strictly
 * isolated inside the target studio.
 */
export function rebindDataToStudio(data: AppData, studioId?: string | null): AppData {
  const safeStudioId = (studioId || '').trim();
  if (!safeStudioId) return data;
  return {
    ...data,
    customRoles: (data.customRoles || []).map((role) => ({
      ...role,
      studioId: safeStudioId,
    })),
    staffMembers: (data.staffMembers || []).map((member) => ({
      ...member,
      studioId: safeStudioId,
    })),
    proposalTemplates: (data.proposalTemplates || []).map((tpl) => ({
      ...tpl,
      studioId: safeStudioId,
    })),
    workStageTemplates: (data.workStageTemplates || []).map((tpl) => ({
      ...tpl,
      studioId: safeStudioId,
    })),
    studioNotes: (data.studioNotes || []).map((note) => ({
      ...note,
      studioId: safeStudioId,
    })),
  };
}

export function loadSyncMeta(studioId?: string | null): LocalSyncMeta {
  try {
    const raw = localStorage.getItem(getStudioSyncMetaKey(studioId));
    if (!raw) return { ...DEFAULT_SYNC_META };
    const parsed = JSON.parse(raw) as Partial<LocalSyncMeta>;
    const hasPendingChanges = Boolean(parsed?.hasPendingChanges);
    const rawPendingCount =
      typeof parsed?.pendingCount === 'number' && Number.isFinite(parsed.pendingCount)
        ? Math.max(0, Math.floor(parsed.pendingCount))
        : 0;

    return {
      localUpdatedAt:
        typeof parsed?.localUpdatedAt === 'number' && Number.isFinite(parsed.localUpdatedAt)
          ? parsed.localUpdatedAt
          : 0,
      hasPendingChanges,
      pendingCount: hasPendingChanges ? Math.max(1, rawPendingCount) : 0,
      lastSyncedAt:
        typeof parsed?.lastSyncedAt === 'number' && Number.isFinite(parsed.lastSyncedAt)
          ? parsed.lastSyncedAt
          : null,
    };
  } catch {
    return { ...DEFAULT_SYNC_META };
  }
}

export function saveSyncMeta(meta: LocalSyncMeta, studioId?: string | null): boolean {
  try {
    localStorage.setItem(getStudioSyncMetaKey(studioId), JSON.stringify(meta));
    return true;
  } catch {
    return false;
  }
}

export function loadAppData(studioId?: string | null, studioName?: string): AppData {
  const storageKey = getStudioStorageKey(studioId);
  const isTenantScoped = Boolean(studioId && studioId.trim());

  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) {
      if (isTenantScoped) {
        return createCleanStudioStarterData(studioName, studioId || undefined);
      }
      const demo = createStarterDemo();
      saveAppData(demo, studioId);
      return demo;
    }

    const normalized = normalizeAppData(raw);
    if (!normalized) {
      if (isTenantScoped) {
        return createCleanStudioStarterData(studioName, studioId || undefined);
      }
      const demo = createStarterDemo();
      saveAppData(demo, studioId);
      return demo;
    }

    // Seamlessly upgrade untouched v1 single demo project only in legacy unscoped mode
    if (!isTenantScoped) {
      const syncMeta = loadSyncMeta(studioId);
      const isUntouchedLegacyDemo =
        !syncMeta.hasPendingChanges &&
        (normalized.version || 1) < 2 &&
        normalized.projects.length === 1 &&
        normalized.projects[0]?.id === 'proj_demo_presnya';
      if (isUntouchedLegacyDemo) {
        const demo = createStarterDemo();
        saveAppData(demo, studioId);
        return demo;
      }
    }

    const existingProposals =
      Array.isArray(normalized.proposals) && normalized.proposals.length > 0
        ? normalized.proposals
        : normalized.projects.some((p) => p.isDemo)
        ? [createDemoSampleProposal()]
        : [];

    return {
      ...normalized,
      studioExpenses: normalized.studioExpenses ?? [],
      proposals: existingProposals,
    };
  } catch {
    return isTenantScoped
      ? createCleanStudioStarterData(studioName, studioId || undefined)
      : createStarterDemo();
  }
}

export function saveAppData(data: AppData, studioId?: string | null): boolean {
  try {
    localStorage.setItem(getStudioStorageKey(studioId), JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

export function clearStudioLocalCache(studioId: string): void {
  try {
    localStorage.removeItem(getStudioStorageKey(studioId));
    localStorage.removeItem(getStudioSyncMetaKey(studioId));
  } catch {
    // Ignore storage errors gracefully
  }
}

export function clearLegacyUnscopedCache(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(SYNC_META_KEY);
  } catch {
    // Ignore storage errors gracefully
  }
}

export function clearStudioSessionArtifacts(
  studioId?: string | null,
  clearCachedState = false
): void {
  clearLegacyUnscopedCache();
  try {
    sessionStorage.removeItem('studio_pulse_onboarding_seen');
    sessionStorage.removeItem('studio_pulse_active_view');
  } catch {
    // Ignore restricted WebView storage errors
  }
  if (clearCachedState && studioId && studioId.trim()) {
    clearStudioLocalCache(studioId);
  }
}

export function exportEmergencyCachedBackup(): boolean {
  try {
    const keys: string[] = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (key && (key.startsWith('studio_state_') || key === STORAGE_KEY)) {
        keys.push(key);
      }
    }
    for (const key of keys) {
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      const normalized = normalizeAppData(raw);
      if (normalized) {
        exportDataToJson(normalized, 'emergency');
        return true;
      }
    }
    return false;
  } catch {
    return false;
  }
}

/**
 * Immediately persists a local user mutation to tenant-isolated localStorage together with
 * exact timestamp, dirty flag (`hasPendingChanges: true`), and incremented `pendingCount`.
 */
export function saveLocalMutation(
  data: AppData,
  incrementPending = true,
  studioId?: string | null
): LocalSyncMeta & { storageSaved: boolean } {
  const prev = loadSyncMeta(studioId);
  const nextMeta: LocalSyncMeta = {
    localUpdatedAt: Date.now(),
    hasPendingChanges: true,
    pendingCount: incrementPending ? prev.pendingCount + 1 : Math.max(1, prev.pendingCount),
    lastSyncedAt: prev.lastSyncedAt,
  };
  const savedData = saveAppData(data, studioId);
  const savedMeta = saveSyncMeta(nextMeta, studioId);
  return {
    ...nextMeta,
    storageSaved: savedData && savedMeta,
  };
}

/**
 * Marks local changes as successfully synced to Supabase (`hasPendingChanges = false`, `pendingCount = 0`).
 */
export function markSyncCompleted(
  syncedAt = Date.now(),
  studioId?: string | null
): LocalSyncMeta {
  const prev = loadSyncMeta(studioId);
  const nextMeta: LocalSyncMeta = {
    localUpdatedAt: prev.localUpdatedAt || syncedAt,
    hasPendingChanges: false,
    pendingCount: 0,
    lastSyncedAt: syncedAt,
  };
  saveSyncMeta(nextMeta, studioId);
  return nextMeta;
}

/**
 * Persists a clean snapshot fetched from Supabase (only called when `hasPendingChanges === false`).
 */
export function saveRemoteSnapshot(data: AppData, studioId?: string | null): LocalSyncMeta {
  const now = Date.now();
  const nextMeta: LocalSyncMeta = {
    localUpdatedAt: now,
    hasPendingChanges: false,
    pendingCount: 0,
    lastSyncedAt: now,
  };
  const safe = normalizeAppData(data) ?? data;
  saveAppData(safe, studioId);
  saveSyncMeta(nextMeta, studioId);
  return nextMeta;
}

function sanitizeFilenameSlug(value?: string): string {
  if (!value) return '';
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9а-яё_-]+/gi, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
}

export function exportDataToJson(data: AppData, studioName?: string): void {
  const payload = {
    ...data,
    backupFormat: 'studio-pulse-v1',
    exportedAt: new Date().toISOString(),
  };
  const json = JSON.stringify(payload, null, 2);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const stamp = new Date().toISOString().slice(0, 10);
  const slug = sanitizeFilenameSlug(studioName);
  link.href = url;
  link.download = slug
    ? `studio-pulse-${slug}-${stamp}.json`
    : `studio-pulse-backup-${stamp}.json`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const OPTIONAL_BACKUP_ARRAYS: Array<{ key: string; label: string }> = [
  { key: 'worklogs', label: 'worklogs (журнал выработки)' },
  { key: 'expenses', label: 'expenses (расходы проектов)' },
  { key: 'studioExpenses', label: 'studioExpenses (расходы студии)' },
  { key: 'proposals', label: 'proposals (коммерческие предложения)' },
  { key: 'customRoles', label: 'customRoles (роли)' },
  { key: 'staffMembers', label: 'staffMembers (сотрудники)' },
  { key: 'proposalTemplates', label: 'proposalTemplates (шаблоны КП)' },
  { key: 'workStageTemplates', label: 'workStageTemplates (шаблоны этапов)' },
  { key: 'studioNotes', label: 'studioNotes (заметки и шаблоны текстов)' },
];

export function parseImportedJson(
  rawText: string
): { ok: true; data: AppData; stats: BackupImportStats } | { ok: false; error: string } {
  try {
    if (!rawText || !rawText.trim()) {
      return { ok: false, error: 'Файл пустой. Выберите корректную резервную копию JSON.' };
    }
    if (rawText.length > MAX_BACKUP_BYTES) {
      return {
        ok: false,
        error: 'Файл превышает допустимый размер (15 МБ) и не может быть загружен.',
      };
    }

    const parsed = JSON.parse(rawText) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, error: 'Файл не является корректным JSON-объектом StudioPulse.' };
    }

    const record = parsed as Record<string, unknown>;
    if (!Array.isArray(record.projects) || !Array.isArray(record.team)) {
      return {
        ok: false,
        error:
          'Неподходящая структура файла: отсутствуют обязательные списки projects или team. Текущие данные не изменены.',
      };
    }

    const hasInvalidProjectItem = record.projects.some(
      (item) => !item || typeof item !== 'object' || Array.isArray(item)
    );
    if (hasInvalidProjectItem) {
      return {
        ok: false,
        error: 'Раздел projects содержит повреждённые записи. Текущие данные не изменены.',
      };
    }

    const hasInvalidTeamItem = record.team.some(
      (item) => !item || typeof item !== 'object' || Array.isArray(item)
    );
    if (hasInvalidTeamItem) {
      return {
        ok: false,
        error: 'Раздел team содержит повреждённые записи. Текущие данные не изменены.',
      };
    }

    for (const { key, label } of OPTIONAL_BACKUP_ARRAYS) {
      if (record[key] !== undefined && !Array.isArray(record[key])) {
        return {
          ok: false,
          error: `Некорректный формат раздела ${label}. Текущие данные не изменены.`,
        };
      }
    }

    if (
      record.settings !== undefined &&
      (typeof record.settings !== 'object' ||
        record.settings === null ||
        Array.isArray(record.settings))
    ) {
      return {
        ok: false,
        error: 'Некорректный формат раздела settings. Текущие данные не изменены.',
      };
    }

    if (
      record.brandSettings !== undefined &&
      (typeof record.brandSettings !== 'object' ||
        record.brandSettings === null ||
        Array.isArray(record.brandSettings))
    ) {
      return {
        ok: false,
        error: 'Некорректный формат раздела brandSettings. Текущие данные не изменены.',
      };
    }

    const normalized = normalizeAppData(record);
    if (!normalized) {
      return {
        ok: false,
        error: 'Не удалось проверить структуру резервной копии. Текущие данные не изменены.',
      };
    }

    return {
      ok: true,
      data: normalized,
      stats: {
        projects: normalized.projects.length,
        team: normalized.team.length,
        worklogs: normalized.worklogs.length,
        expenses: normalized.expenses.length + (normalized.studioExpenses?.length || 0),
        proposals: normalized.proposals?.length || 0,
        templates:
          (normalized.proposalTemplates?.length || 0) +
          (normalized.workStageTemplates?.length || 0),
        notes: normalized.studioNotes?.length || 0,
      },
    };
  } catch {
    return {
      ok: false,
      error: 'Не удалось прочитать JSON: файл повреждён или имеет неверный синтаксис. Текущие данные не изменены.',
    };
  }
}

export interface ClientSnapshot {
  id: string;
  name: string;
  address: string;
  areaSqm: number;
  status: AppData['projects'][number]['status'];
  links: AppData['projects'][number]['links'];
  paymentStages: AppData['projects'][number]['paymentStages'];
  brandSettings?: StudioBrandSettings;
  workStages: Array<{
    id: string;
    paymentStageId: string;
    title: string;
    planStart: string;
    planEnd: string;
    actualStart: string;
    actualEnd: string;
    progress: number;
    delayReason: AppData['projects'][number]['workStages'][number]['delayReason'];
  }>;
}

function decodeBase64Utf8(encoded: string): string {
  const pad = encoded.length % 4 === 0 ? '' : '='.repeat(4 - (encoded.length % 4));
  const base64 = encoded.replace(/-/g, '+').replace(/_/g, '/') + pad;
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

/**
 * Builds a clean Multi-Tenant SaaS client guest URL loaded strictly via
 * Supabase RPC `get_public_client_project(p_studio_id, p_project_id)`.
 */
export function buildClientShareUrl(
  project: AppData['projects'][number],
  studioId: string
): string {
  const url = new URL(window.location.origin + window.location.pathname);
  url.searchParams.set('mode', 'client');
  url.searchParams.set('studio', studioId);
  url.searchParams.set('project', project.id);
  return url.toString();
}

export function parseClientUrlParams(): {
  isLockedClient: boolean;
  studioId: string | null;
  projectId: string | null;
  clientToken: string | null;
  snapshot: ClientSnapshot | null;
} {
  try {
    const searchParams = new URLSearchParams(window.location.search);

    // Also support query parameters placed inside hash routes (e.g. /StudioPulse/#/?mode=client)
    const rawHash = window.location.hash || '';
    const hashQueryIndex = rawHash.indexOf('?');
    const hashParams =
      hashQueryIndex !== -1 && !rawHash.startsWith('#snapshot=')
        ? new URLSearchParams(rawHash.slice(hashQueryIndex + 1))
        : null;

    const readParam = (key: string): string | null => {
      const val = searchParams.get(key) ?? hashParams?.get(key) ?? null;
      return val && val.trim() ? val.trim() : null;
    };

    const view = (readParam('view') || '').toLowerCase();
    const mode = (readParam('mode') || '').toLowerCase();
    const studioId = readParam('studio');
    const projectId = readParam('project');
    const clientToken = readParam('client_token');
    let snapshot: ClientSnapshot | null = null;

    const snapshotMarker = 'snapshot=';
    const snapshotIdx = rawHash.indexOf(snapshotMarker);
    if (snapshotIdx !== -1) {
      const encoded = rawHash.slice(snapshotIdx + snapshotMarker.length).split('&')[0];
      if (encoded) {
        const parsed = JSON.parse(decodeBase64Utf8(encoded)) as ClientSnapshot;
        if (parsed && parsed.id && parsed.name) {
          snapshot = parsed;
        }
      }
    }

    return {
      isLockedClient: view === 'client' || mode === 'client' || Boolean(clientToken),
      studioId,
      projectId,
      clientToken,
      snapshot,
    };
  } catch {
    return {
      isLockedClient: false,
      studioId: null,
      projectId: null,
      clientToken: null,
      snapshot: null,
    };
  }
}

export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}
