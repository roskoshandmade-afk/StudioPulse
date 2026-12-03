import { createDemoData, createEmptyData } from '../data/demoData';
import { AppData, StudioBrandSettings } from '../types';
import { normalizeAppData } from './normalize';
import { createSampleProposal } from './proposals';
import {
  DEFAULT_BRAND_SETTINGS,
  isGenericStudioName,
  PLATFORM_BRAND_NAME,
} from './rolesAndBrand';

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

export function createCleanStudioStarterData(studioName?: string): AppData {
  const rawName = (studioName || '').trim();
  const cleanName = rawName && !isGenericStudioName(rawName) ? rawName : '';
  const base = createEmptyData();
  const brandSettings: StudioBrandSettings = {
    ...DEFAULT_BRAND_SETTINGS,
    studioName: cleanName,
    isConfigured: false,
  };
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
    }) ?? {
      ...base,
      settings: {
        ...base.settings,
        studioName: cleanName || PLATFORM_BRAND_NAME,
      },
      brandSettings,
      studioExpenses: [],
      proposals: [],
    }
  );
}

function createStarterDemo(): AppData {
  const base = createDemoData();
  return (
    normalizeAppData({
      ...base,
      studioExpenses: base.studioExpenses ?? [],
      proposals: [createSampleProposal()],
    }) ?? {
      ...base,
      studioExpenses: [],
      proposals: [createSampleProposal()],
    }
  );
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

export function saveSyncMeta(meta: LocalSyncMeta, studioId?: string | null): void {
  try {
    localStorage.setItem(getStudioSyncMetaKey(studioId), JSON.stringify(meta));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function loadAppData(studioId?: string | null, studioName?: string): AppData {
  const storageKey = getStudioStorageKey(studioId);
  const isTenantScoped = Boolean(studioId && studioId.trim());

  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) {
      if (isTenantScoped) {
        return createCleanStudioStarterData(studioName);
      }
      const demo = createStarterDemo();
      saveAppData(demo, studioId);
      return demo;
    }

    const normalized = normalizeAppData(raw);
    if (!normalized) {
      if (isTenantScoped) {
        return createCleanStudioStarterData(studioName);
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
        ? [createSampleProposal()]
        : [];

    return {
      ...normalized,
      studioExpenses: normalized.studioExpenses ?? [],
      proposals: existingProposals,
    };
  } catch {
    return isTenantScoped ? createCleanStudioStarterData(studioName) : createStarterDemo();
  }
}

export function saveAppData(data: AppData, studioId?: string | null): void {
  try {
    localStorage.setItem(getStudioStorageKey(studioId), JSON.stringify(data));
  } catch {
    // Ignore storage quota errors gracefully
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

/**
 * Immediately persists a local user mutation to tenant-isolated localStorage together with
 * exact timestamp, dirty flag (`hasPendingChanges: true`), and incremented `pendingCount`.
 */
export function saveLocalMutation(
  data: AppData,
  incrementPending = true,
  studioId?: string | null
): LocalSyncMeta {
  const prev = loadSyncMeta(studioId);
  const nextMeta: LocalSyncMeta = {
    localUpdatedAt: Date.now(),
    hasPendingChanges: true,
    pendingCount: incrementPending ? prev.pendingCount + 1 : Math.max(1, prev.pendingCount),
    lastSyncedAt: prev.lastSyncedAt,
  };
  saveAppData(data, studioId);
  saveSyncMeta(nextMeta, studioId);
  return nextMeta;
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

export function exportDataToJson(data: AppData): void {
  const json = JSON.stringify(data, null, 2);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const stamp = new Date().toISOString().slice(0, 10);
  link.href = url;
  link.download = `studio-pulse-backup-${stamp}.json`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function parseImportedJson(
  rawText: string
): { ok: true; data: AppData } | { ok: false; error: string } {
  try {
    const parsed = JSON.parse(rawText) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, error: 'Файл не является корректным JSON-объектом.' };
    }
    const normalized = normalizeAppData(parsed);
    if (!normalized) {
      return { ok: false, error: 'В файле отсутствуют обязательные разделы projects или team.' };
    }
    return {
      ok: true,
      data: normalized,
    };
  } catch {
    return { ok: false, error: 'Не удалось прочитать JSON. Проверьте формат файла.' };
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
