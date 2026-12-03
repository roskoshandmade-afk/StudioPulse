import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PostgrestError, Session } from '@supabase/supabase-js';
import { AlertCircle, ArrowDownToLine, LogOut, RefreshCw, WifiOff, X } from 'lucide-react';
import { AuthScreen } from './components/AuthScreen';
import { BrandOnboardingModal } from './components/BrandOnboardingModal';
import { BrandSettingsModal } from './components/BrandSettingsModal';
import { ConfirmDialog } from './components/ConfirmDialog';
import { ClientView } from './components/ClientView';
import { DataBackupModal } from './components/DataBackupModal';
import { Header, WorkspaceTab } from './components/Header';
import { BeforeInstallPromptEvent, InstallAppModal } from './components/InstallAppModal';
import { MasterAdminBar } from './components/MasterAdminBar';
import { ProjectDetailView } from './components/ProjectDetailView';
import { ProjectModal } from './components/ProjectModal';
import { ProposalBuilderView } from './components/ProposalBuilderView';
import { StudioCashflowPanel } from './components/StudioCashflowPanel';
import { StudioLogo } from './components/StudioLogo';
import { StudioPulseView } from './components/StudioPulseView';
import { SupabaseSettingsModal } from './components/SupabaseSettingsModal';
import { TeamView } from './components/TeamView';
import { Toast, ToastMessage } from './components/Toast';
import { WorklogSection } from './components/WorklogSection';
import { createDemoData, createEmptyData, createId } from './data/demoData';
import {
  AppData,
  CommercialProposal,
  DirectExpense,
  Project,
  ProjectStatus,
  RolePermissions,
  StaffMember,
  StudioBrandSettings,
  StudioDirectoryItem,
  StudioExpense,
  StudioRole,
  StudioSettings,
  StudioTenantContext,
  TeamMember,
  UserRole,
  WorklogEntry,
} from './types';
import {
  convertProposalToProject,
  createNewProposalDraft,
  createSampleProposal,
  generateNextProposalNumber,
} from './utils/proposals';
import {
  countEnabledPermissions,
  FULL_OWNER_PERMISSIONS,
  getActiveStudioRole,
  getDisplayStudioName,
  isBrandCustomized,
  normalizeStaffMembers,
  resolveBrandSettings,
  resolveStudioRoles,
} from './utils/rolesAndBrand';
import {
  buildClientShareUrl,
  ClientSnapshot,
  copyToClipboard,
  createCleanStudioStarterData,
  loadAppData,
  loadSyncMeta,
  LocalSyncMeta,
  markSyncCompleted,
  parseClientUrlParams,
  saveLocalMutation,
  saveRemoteSnapshot,
} from './utils/storage';
import { exportProjectFinancialPdf } from './utils/exportProjectPdf';
import { syncStudioBrowserBranding } from './utils/logoOptimizer';
import { getSupabaseClient } from './supabaseClient';
import {
  buildLocalFallbackTenantContext,
  buildMasterAdminTenantContext,
  extendStudioSubscriptionDays,
  fetchAllStudiosForMasterAdmin,
  fetchLegacyUnassignedStudioState,
  fetchPublicClientProject,
  fetchStudioState,
  getCurrentAuthSession,
  onStudioAuthStateChange,
  RealtimeStatus,
  resolveUserStudioContext,
  saveStudioStateRemote,
  signOutFromStudio,
  subscribeStudioState,
  SupabaseSyncError,
  SyncStatus,
} from './utils/supabaseSync';

const EMPTY_SYNC_META: LocalSyncMeta = {
  localUpdatedAt: 0,
  hasPendingChanges: false,
  pendingCount: 0,
  lastSyncedAt: null,
};

function getOnboardingDeferKey(studioId: string): string {
  return `studio_onboarding_deferred_${studioId}`;
}

function isOnboardingDeferredInSession(studioId: string): boolean {
  try {
    return sessionStorage.getItem(getOnboardingDeferKey(studioId)) === '1';
  } catch {
    return false;
  }
}

function setOnboardingDeferredInSession(studioId: string, deferred: boolean): void {
  try {
    if (deferred) {
      sessionStorage.setItem(getOnboardingDeferKey(studioId), '1');
    } else {
      sessionStorage.removeItem(getOnboardingDeferKey(studioId));
    }
  } catch {
    // Ignore sessionStorage restrictions
  }
}

function getAllowedTabs(permissions: RolePermissions): WorkspaceTab[] {
  const tabs: WorkspaceTab[] = [];
  if (permissions.canViewProjects || permissions.canViewStudioCashAndAnalytics) {
    tabs.push('projects');
  }
  if (permissions.canUseProposalBuilder) {
    tabs.push('proposals');
  }
  if (
    permissions.canEditProjects ||
    permissions.canViewProjectFinances ||
    permissions.canViewStudioCashAndAnalytics
  ) {
    tabs.push('worklog');
  }
  if (permissions.canManagePayroll || permissions.canManageSettingsAndRoles) {
    tabs.push('team');
  }
  return tabs;
}

export default function App() {
  const urlClientState = useMemo(() => parseClientUrlParams(), []);

  // ============================================================================
  // MODE A: GUEST CLIENT LINK STATE (loaded strictly via Supabase RPC)
  // ============================================================================
  const [guestRpcState, setGuestRpcState] = useState<{
    loading: boolean;
    project: ClientSnapshot | null;
    brandSettings?: StudioBrandSettings;
    error: string | null;
  }>(() => ({
    loading: Boolean(
      urlClientState.isLockedClient && urlClientState.studioId && urlClientState.projectId
    ),
    project:
      urlClientState.isLockedClient && !urlClientState.studioId ? urlClientState.snapshot : null,
    brandSettings:
      urlClientState.isLockedClient && !urlClientState.studioId
        ? urlClientState.snapshot?.brandSettings
        : undefined,
    error:
      urlClientState.isLockedClient &&
      !urlClientState.studioId &&
      !urlClientState.snapshot
        ? 'В гостевой ссылке не указан идентификатор студии. Запросите актуальную ссылку у вашего дизайнера.'
        : null,
  }));

  // ============================================================================
  // MODE B: MULTI-TENANT SAAS AUTH & TENANT STATE
  // ============================================================================
  const [authLoading, setAuthLoading] = useState<boolean>(() => !urlClientState.isLockedClient);
  const [authSession, setAuthSession] = useState<Session | null>(null);
  const [tenant, setTenant] = useState<StudioTenantContext | null>(null);
  const [tenantError, setTenantError] = useState<{
    summary: string;
    rawMessage?: string;
    code?: string;
  } | null>(null);
  const [offlineLocalMode, setOfflineLocalMode] = useState(false);
  const [masterStudios, setMasterStudios] = useState<StudioDirectoryItem[]>([]);
  const [masterStudiosLoading, setMasterStudiosLoading] = useState(false);
  const [extendingSubscription, setExtendingSubscription] = useState(false);
  const [legacyImportState, setLegacyImportState] = useState<{
    exists: boolean;
    data: AppData | null;
    projectsCount: number;
    proposalsCount: number;
  } | null>(null);
  const [legacyDismissed, setLegacyDismissed] = useState(false);

  // Isolated studio data (starts completely clean until authenticated tenant.studioId is resolved)
  const [data, setData] = useState<AppData>(() => createCleanStudioStarterData());
  const [syncMeta, setSyncMeta] = useState<LocalSyncMeta>(() => ({ ...EMPTY_SYNC_META }));
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(() =>
    typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'connecting'
  );
  const [realtimeStatus, setRealtimeStatus] = useState<RealtimeStatus>('idle');
  const [lastSyncError, setLastSyncError] = useState<SupabaseSyncError | null>(null);
  const [syncGeneration, setSyncGeneration] = useState(0);
  const [role, setRole] = useState<UserRole>(
    urlClientState.isLockedClient ? 'client' : 'director'
  );
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('projects');
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(
    urlClientState.projectId
  );
  const [selectedProposalId, setSelectedProposalId] = useState<string | null>(null);
  const [selectedSpecialistKey, setSelectedSpecialistKey] = useState<string | null>(null);

  // Offline-First & Multi-Tenant synchronization refs & mutex
  const mountedRef = useRef(true);
  const tenantRef = useRef<StudioTenantContext | null>(tenant);
  const offlineLocalModeRef = useRef(offlineLocalMode);
  const sessionLoadSeqRef = useRef(0);
  const inFlightSessionUserRef = useRef<string | null>(null);
  const isSyncingRef = useRef(false);
  const needsResyncAfterCurrentRef = useRef(false);
  const realtimeAcceptingRef = useRef(false);
  const restConnectedRef = useRef(false);
  const lastSyncedJsonRef = useRef<string>('');
  const saveTimerRef = useRef<number | null>(null);
  const latestDataRef = useRef<AppData>(data);
  const syncMetaRef = useRef<LocalSyncMeta>(syncMeta);

  tenantRef.current = tenant;
  offlineLocalModeRef.current = offlineLocalMode;
  latestDataRef.current = data;
  syncMetaRef.current = syncMeta;

  // Modals & notifications
  const [projectModalOpen, setProjectModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [backupModalOpen, setBackupModalOpen] = useState(false);
  const [brandModalOpen, setBrandModalOpen] = useState(false);
  const [initialCloudReadyStudioId, setInitialCloudReadyStudioId] = useState<string | null>(null);
  const [onboardingDeferredStudioId, setOnboardingDeferredStudioId] = useState<string | null>(null);
  const [supabaseModalOpen, setSupabaseModalOpen] = useState(false);
  const [installModalOpen, setInstallModalOpen] = useState(false);
  const [deferredInstallPrompt, setDeferredInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    title: string;
    description: string;
    confirmLabel: string;
    danger?: boolean;
    onConfirm: () => void;
  }>({
    open: false,
    title: '',
    description: '',
    confirmLabel: 'Подтвердить',
    danger: false,
    onConfirm: () => {},
  });

  const notify = useCallback((text: string, type: 'default' | 'error' = 'default') => {
    const id = Date.now();
    setToast({ id, text, type });
    window.setTimeout(() => {
      setToast((curr) => (curr && curr.id === id ? null : curr));
    }, 3400);
  }, []);

  // ============================================================================
  // GUEST CLIENT LINK RPC LOADER (No Auth, No Direct studio_state Query)
  // ============================================================================
  useEffect(() => {
    if (!urlClientState.isLockedClient) return;
    if (!urlClientState.studioId || !urlClientState.projectId) return;

    let active = true;
    setGuestRpcState((prev) => ({ ...prev, loading: true, error: null }));

    void fetchPublicClientProject(urlClientState.studioId, urlClientState.projectId).then((res) => {
      if (!active) return;

      if (!res.ok) {
        setGuestRpcState({
          loading: false,
          project: urlClientState.snapshot,
          brandSettings: urlClientState.snapshot?.brandSettings,
          error:
            res.error?.humanHint ||
            'Не удалось загрузить данные проекта по гостевой ссылке. Попробуйте обновить страницу.',
        });
        return;
      }

      if (!res.project) {
        setGuestRpcState({
          loading: false,
          project: urlClientState.snapshot,
          brandSettings: urlClientState.snapshot?.brandSettings,
          error: 'Проект не найден или доступ по ссылке был закрыт студией.',
        });
        return;
      }

      setGuestRpcState({
        loading: false,
        project: res.project,
        brandSettings: res.brandSettings ?? res.project.brandSettings,
        error: null,
      });
    });

    return () => {
      active = false;
    };
  }, [urlClientState]);

  // ============================================================================
  // TENANT ACTIVATION & COMPLETE WORKSPACE ISOLATION ON LOGIN / LOGOUT
  // ============================================================================
  const activateTenantContext = useCallback((nextTenant: StudioTenantContext) => {
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }

    const cachedData = loadAppData(nextTenant.studioId, nextTenant.studioName);
    const cachedMeta = loadSyncMeta(nextTenant.studioId);

    tenantRef.current = nextTenant;
    latestDataRef.current = cachedData;
    syncMetaRef.current = cachedMeta;
    lastSyncedJsonRef.current = '';
    restConnectedRef.current = false;
    realtimeAcceptingRef.current = false;
    isSyncingRef.current = false;
    needsResyncAfterCurrentRef.current = false;

    const isLocalTenant = nextTenant.studioId.startsWith('local_');
    offlineLocalModeRef.current = isLocalTenant;
    setOfflineLocalMode(isLocalTenant);
    setTenant(nextTenant);
    setTenantError(null);
    setInitialCloudReadyStudioId(isLocalTenant ? nextTenant.studioId : null);
    setOnboardingDeferredStudioId(
      isOnboardingDeferredInSession(nextTenant.studioId) ? nextTenant.studioId : null
    );
    setData(cachedData);
    setSyncMeta(cachedMeta);
    setLastSyncError(null);
    setSelectedProjectId(null);
    setSelectedProposalId(cachedData.proposals?.[0]?.id || null);
    setSelectedSpecialistKey(null);
    setActiveTab('projects');
    setRole('director');
    setLegacyImportState(null);
    setLegacyDismissed(false);
    setSyncStatus(
      isLocalTenant || (typeof navigator !== 'undefined' && !navigator.onLine)
        ? 'offline'
        : 'connecting'
    );
  }, []);

  const clearAuthenticatedWorkspace = useCallback(() => {
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }

    const blankData = createCleanStudioStarterData();
    tenantRef.current = null;
    offlineLocalModeRef.current = false;
    inFlightSessionUserRef.current = null;
    latestDataRef.current = blankData;
    syncMetaRef.current = { ...EMPTY_SYNC_META };
    lastSyncedJsonRef.current = '';
    restConnectedRef.current = false;
    realtimeAcceptingRef.current = false;
    isSyncingRef.current = false;
    needsResyncAfterCurrentRef.current = false;

    setTenant(null);
    setAuthSession(null);
    setTenantError(null);
    setOfflineLocalMode(false);
    setInitialCloudReadyStudioId(null);
    setOnboardingDeferredStudioId(null);
    setMasterStudios([]);
    setMasterStudiosLoading(false);
    setExtendingSubscription(false);
    setData(blankData);
    setSyncMeta({ ...EMPTY_SYNC_META });
    setLastSyncError(null);
    setRealtimeStatus('idle');
    setIsSyncing(false);
    setSelectedProjectId(null);
    setSelectedProposalId(null);
    setSelectedSpecialistKey(null);
    setRole('director');
    setActiveTab('projects');
    setLegacyImportState(null);
    setLegacyDismissed(false);
    setProjectModalOpen(false);
    setEditingProject(null);
    setBackupModalOpen(false);
    setBrandModalOpen(false);
    setSupabaseModalOpen(false);
  }, []);

  const loadSessionAndTenant = useCallback(
    async (
      session: Session | null,
      preResolvedContext?: StudioTenantContext,
      options?: { forceReload?: boolean }
    ) => {
      if (!session?.user) {
        sessionLoadSeqRef.current += 1;
        inFlightSessionUserRef.current = null;
        clearAuthenticatedWorkspace();
        if (mountedRef.current) {
          setAuthLoading(false);
        }
        return;
      }

      if (preResolvedContext && preResolvedContext.userId === session.user.id) {
        sessionLoadSeqRef.current += 1;
        inFlightSessionUserRef.current = null;
        setAuthSession(session);
        activateTenantContext(preResolvedContext);
        if (mountedRef.current) {
          setAuthLoading(false);
        }
        return;
      }

      // Already resolved for this user (e.g. token refresh or duplicate auth callback)
      if (
        !options?.forceReload &&
        tenantRef.current &&
        tenantRef.current.userId === session.user.id
      ) {
        setAuthSession(session);
        if (mountedRef.current) {
          setAuthLoading(false);
        }
        return;
      }

      // Deduplicate parallel auth callbacks (e.g. AuthScreen onAuthenticated + onAuthStateChange SIGNED_IN)
      if (!options?.forceReload && inFlightSessionUserRef.current === session.user.id) {
        setAuthSession(session);
        return;
      }

      const seq = ++sessionLoadSeqRef.current;
      inFlightSessionUserRef.current = session.user.id;

      setAuthSession(session);
      setAuthLoading(true);
      setTenantError(null);

      try {
        // Primary studio initialization directly via `supabase.rpc('ensure_user_studio')`
        // using the authenticated user's active session JWT (never overwritten by sb_publishable_...)
        let preloadedRpc:
          | { data: unknown; error: PostgrestError | Error | null; status?: number }
          | undefined;

        const client = getSupabaseClient();
        if (client) {
          try {
            const { data: rpcData, error: rpcError, status } = await client.rpc(
              'ensure_user_studio'
            );
            preloadedRpc = { data: rpcData, error: rpcError, status };
          } catch (rpcErr) {
            preloadedRpc = {
              data: null,
              error: rpcErr instanceof Error ? rpcErr : new Error(String(rpcErr)),
            };
          }
        }

        if (!mountedRef.current || seq !== sessionLoadSeqRef.current) return;

        const resolved = await resolveUserStudioContext(session.user, undefined, preloadedRpc);
        if (!mountedRef.current || seq !== sessionLoadSeqRef.current) return;

        if (!resolved.ok) {
          tenantRef.current = null;
          setTenant(null);
          setTenantError({
            summary: resolved.error,
            rawMessage: resolved.rawErrorMessage,
            code: resolved.errorCode,
          });
          setAuthLoading(false);
          return;
        }

        activateTenantContext(resolved.context);
        setAuthLoading(false);
      } finally {
        if (inFlightSessionUserRef.current === session.user.id) {
          inFlightSessionUserRef.current = null;
        }
      }
    },
    [activateTenantContext, clearAuthenticatedWorkspace]
  );

  // Subscribe to Supabase Auth session lifecycle (skipped in locked guest client view)
  // NOTE: Defer `loadSessionAndTenant` via setTimeout(0) inside `onAuthStateChange` to prevent
  // Supabase Auth's internal session lock from deadlocking `rpc()` / `from()` calls.
  useEffect(() => {
    if (urlClientState.isLockedClient) return;

    let active = true;
    const pendingTimers: number[] = [];

    void getCurrentAuthSession().then((session) => {
      if (!active) return;
      void loadSessionAndTenant(session);
    });

    const unsubscribeAuth = onStudioAuthStateChange((event, session) => {
      if (!active) return;
      if (event === 'SIGNED_OUT' || !session) {
        sessionLoadSeqRef.current += 1;
        inFlightSessionUserRef.current = null;
        clearAuthenticatedWorkspace();
        setAuthLoading(false);
        return;
      }
      if (event === 'TOKEN_REFRESHED') {
        setAuthSession(session);
        return;
      }
      const timerId = window.setTimeout(() => {
        if (!active) return;
        void loadSessionAndTenant(session);
      }, 0);
      pendingTimers.push(timerId);
    });

    return () => {
      active = false;
      pendingTimers.forEach((id) => window.clearTimeout(id));
      unsubscribeAuth();
    };
  }, [urlClientState.isLockedClient, loadSessionAndTenant, clearAuthenticatedWorkspace]);

  const handleAuthenticated = useCallback(
    async (preResolvedContext?: StudioTenantContext) => {
      const session = await getCurrentAuthSession();
      await loadSessionAndTenant(session, preResolvedContext);
    },
    [loadSessionAndTenant]
  );

  const handleContinueOfflineLocally = useCallback(() => {
    if (!authSession?.user) return;
    const localContext = buildLocalFallbackTenantContext(authSession.user);
    activateTenantContext(localContext);
    notify('Открыт локальный режим без облака — все данные сохраняются на этом устройстве');
  }, [authSession, activateTenantContext, notify]);

  const handleSignOut = useCallback(async () => {
    sessionLoadSeqRef.current += 1;
    inFlightSessionUserRef.current = null;
    await signOutFromStudio();
    clearAuthenticatedWorkspace();
    setAuthLoading(false);
    notify('Вы вышли из аккаунта студии');
  }, [clearAuthenticatedWorkspace, notify]);

  // ============================================================================
  // MASTER-ADMIN (SUPER-ADMIN) STUDIO DIRECTORY & SUBSCRIPTION MANAGEMENT
  // ============================================================================
  const refreshMasterStudios = useCallback(async () => {
    if (!tenantRef.current?.isMasterAdmin) return;
    setMasterStudiosLoading(true);
    const res = await fetchAllStudiosForMasterAdmin();
    if (!mountedRef.current) return;
    setMasterStudiosLoading(false);
    if (res.ok) {
      setMasterStudios(res.studios);
    }
  }, []);

  useEffect(() => {
    if (
      urlClientState.isLockedClient ||
      !tenant?.isMasterAdmin ||
      offlineLocalMode ||
      tenant.studioId.startsWith('local_')
    ) {
      setMasterStudios([]);
      return;
    }
    void refreshMasterStudios();
  }, [tenant?.isMasterAdmin, tenant?.studioId, offlineLocalMode, urlClientState.isLockedClient, refreshMasterStudios]);

  const handleMasterSwitchStudio = useCallback(
    (targetStudioId: string) => {
      const currentTenant = tenantRef.current;
      if (!currentTenant?.isMasterAdmin || !authSession?.user) return;
      if (!targetStudioId || targetStudioId === currentTenant.studioId) return;

      const targetStudio = masterStudios.find((s) => s.id === targetStudioId);
      if (!targetStudio) return;

      const nextContext = buildMasterAdminTenantContext(authSession.user, targetStudio);
      activateTenantContext(nextContext);
      notify(`Переключено на студию «${targetStudio.name}»`);
    },
    [authSession, masterStudios, activateTenantContext, notify]
  );

  const handleMasterExtendSubscription = useCallback(async () => {
    const currentTenant = tenantRef.current;
    if (!currentTenant?.isMasterAdmin || extendingSubscription) return;

    if (offlineLocalModeRef.current || currentTenant.studioId.startsWith('local_')) {
      notify('Продление подписки доступно только при подключении к облаку Supabase', 'error');
      return;
    }

    setExtendingSubscription(true);
    const res = await extendStudioSubscriptionDays(currentTenant.studioId, 30);
    if (!mountedRef.current) return;
    setExtendingSubscription(false);

    if (!res.ok) {
      notify(res.error.humanHint || 'Не удалось продлить подписку студии', 'error');
      return;
    }

    setTenant((prev) =>
      prev && prev.studioId === currentTenant.studioId
        ? {
            ...prev,
            subscriptionStatus: res.subscriptionStatus,
            paidUntil: res.paidUntil,
            subscriptionEndsAt: res.paidUntil,
          }
        : prev
    );
    setMasterStudios((prev) =>
      prev.map((s) =>
        s.id === currentTenant.studioId
          ? {
              ...s,
              subscriptionStatus: res.subscriptionStatus,
              paidUntil: res.paidUntil,
            }
          : s
      )
    );

    const formattedDate = new Date(res.paidUntil).toLocaleDateString('ru-RU', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
    notify(`Подписка студии «${currentTenant.studioName}» продлена до ${formattedDate}`);
  }, [extendingSubscription, notify]);

  // ============================================================================
  // TENANT-SCOPED OFFLINE-FIRST SYNCHRONIZATION (STRICTLY BY `studio_id`)
  // ============================================================================

  /**
   * Core mutex-guarded upload of local state to Supabase `public.studio_state` strictly by `studio_id`.
   * - Never clears `hasPendingChanges` until Supabase responds with `!error`.
   * - Never enables incoming Realtime events until upload is confirmed by server.
   * - Aborts cleanly if studio tenant changes mid-flight.
   */
  const pushLocalChangesToCloud = useCallback(
    async (options?: {
      force?: boolean;
      notifyOfflineFlush?: boolean;
    }): Promise<{ ok: boolean; error?: SupabaseSyncError }> => {
      if (urlClientState.isLockedClient) {
        return { ok: true };
      }

      const studioId = tenantRef.current?.studioId;
      if (!studioId) {
        return { ok: false };
      }

      if (offlineLocalModeRef.current || studioId.startsWith('local_')) {
        if (mountedRef.current) {
          setSyncStatus('offline');
        }
        return { ok: false };
      }

      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        restConnectedRef.current = false;
        realtimeAcceptingRef.current = false;
        if (mountedRef.current) {
          setSyncStatus('offline');
        }
        return { ok: false };
      }

      if (isSyncingRef.current) {
        needsResyncAfterCurrentRef.current = true;
        return { ok: false };
      }

      const pendingBeforePush = syncMetaRef.current.pendingCount;
      if (!options?.force && !syncMetaRef.current.hasPendingChanges) {
        return { ok: true };
      }

      isSyncingRef.current = true;
      realtimeAcceptingRef.current = false;
      needsResyncAfterCurrentRef.current = false;

      if (mountedRef.current) {
        setIsSyncing(true);
        setSyncStatus('syncing');
      }

      try {
        while (true) {
          if (tenantRef.current?.studioId !== studioId) {
            return { ok: false };
          }

          const snapshot = latestDataRef.current;
          const snapshotUpdatedAt = syncMetaRef.current.localUpdatedAt;
          const serialized = JSON.stringify(snapshot);

          const res = await saveStudioStateRemote(snapshot, studioId);
          if (!mountedRef.current || tenantRef.current?.studioId !== studioId) {
            return { ok: res.ok, error: res.error };
          }

          if (!res.ok) {
            restConnectedRef.current = false;
            realtimeAcceptingRef.current = false;
            setLastSyncError(res.error || null);
            setSyncStatus('offline');
            return { ok: false, error: res.error };
          }

          const editedDuringFlight =
            syncMetaRef.current.localUpdatedAt > snapshotUpdatedAt ||
            needsResyncAfterCurrentRef.current;

          if (editedDuringFlight) {
            needsResyncAfterCurrentRef.current = false;
            continue;
          }

          lastSyncedJsonRef.current = serialized;
          restConnectedRef.current = true;
          const clearedMeta = markSyncCompleted(Date.now(), studioId);
          syncMetaRef.current = clearedMeta;
          setSyncMeta(clearedMeta);
          setLastSyncError(null);
          realtimeAcceptingRef.current = true;
          setSyncStatus('online');

          if (options?.notifyOfflineFlush && pendingBeforePush > 0) {
            notify(`Офлайн-изменения (${pendingBeforePush}) успешно отправлены в облако`);
          }

          return { ok: true };
        }
      } finally {
        isSyncingRef.current = false;
        if (mountedRef.current) {
          setIsSyncing(false);
        }
      }
    },
    [notify, urlClientState.isLockedClient]
  );

  /**
   * Strict Offline-First reconciliation scoped to active `studio_id`.
   */
  const reconcileWithCloud = useCallback(
    async (reason: 'startup' | 'online' | 'realtime-reconnect') => {
      if (urlClientState.isLockedClient) return;

      const activeTenant = tenantRef.current;
      const studioId = activeTenant?.studioId;
      if (!studioId) return;

      if (offlineLocalModeRef.current || studioId.startsWith('local_')) {
        if (mountedRef.current) {
          setSyncStatus('offline');
          setInitialCloudReadyStudioId(studioId);
        }
        return;
      }

      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }

      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        restConnectedRef.current = false;
        realtimeAcceptingRef.current = false;
        if (mountedRef.current) {
          setSyncStatus('offline');
          if (tenantRef.current?.studioId === studioId) {
            setInitialCloudReadyStudioId(studioId);
          }
        }
        return;
      }

      if (isSyncingRef.current) {
        needsResyncAfterCurrentRef.current = true;
        return;
      }

      const currentMeta = loadSyncMeta(studioId);
      syncMetaRef.current = currentMeta;
      if (mountedRef.current) {
        setSyncMeta(currentMeta);
      }

      // STEP 1 & 2: Pending local edits ALWAYS push first!
      if (currentMeta.hasPendingChanges) {
        realtimeAcceptingRef.current = false;
        await pushLocalChangesToCloud({
          force: true,
          notifyOfflineFlush: reason === 'online' || reason === 'realtime-reconnect',
        });
        if (mountedRef.current && tenantRef.current?.studioId === studioId) {
          setInitialCloudReadyStudioId(studioId);
        }
        return;
      }

      // STEP 3: No pending local changes -> fetch latest cloud state for THIS studio_id
      isSyncingRef.current = true;
      realtimeAcceptingRef.current = false;
      needsResyncAfterCurrentRef.current = false;

      if (mountedRef.current) {
        setIsSyncing(true);
        setSyncStatus(reason === 'startup' ? 'connecting' : 'syncing');
      }

      let shouldPushAfterFetch = false;

      try {
        const res = await fetchStudioState(studioId);
        if (!mountedRef.current || tenantRef.current?.studioId !== studioId) return;

        if (syncMetaRef.current.hasPendingChanges || needsResyncAfterCurrentRef.current) {
          shouldPushAfterFetch = true;
          return;
        }

        if (!res.ok) {
          restConnectedRef.current = false;
          realtimeAcceptingRef.current = false;
          setLastSyncError(res.error || null);
          setSyncStatus('offline');
          return;
        }

        setLastSyncError(null);

        if (res.data) {
          const remoteJson = JSON.stringify(res.data);
          const syncedMeta = saveRemoteSnapshot(res.data, studioId);
          latestDataRef.current = res.data;
          syncMetaRef.current = syncedMeta;
          lastSyncedJsonRef.current = remoteJson;
          restConnectedRef.current = true;
          realtimeAcceptingRef.current = true;
          setData(res.data);
          setSyncMeta(syncedMeta);
          setSelectedProposalId((curr) =>
            curr && (res.data?.proposals || []).some((p) => p.id === curr)
              ? curr
              : res.data?.proposals?.[0]?.id || null
          );
          setSyncStatus('online');
        } else {
          // Brand-new studio with no row in `public.studio_state` yet:
          // Seed clean empty starter state carrying `brandSettings.studioName`
          const currentLocal = latestDataRef.current;
          const hasValidLocal =
            currentLocal &&
            Array.isArray(currentLocal.projects) &&
            Array.isArray(currentLocal.team);
          const seedData = hasValidLocal
            ? currentLocal
            : createCleanStudioStarterData(activeTenant.studioName);

          if (!hasValidLocal) {
            latestDataRef.current = seedData;
            setData(seedData);
          }

          setSyncStatus('syncing');
          const seedRes = await saveStudioStateRemote(seedData, studioId);
          if (!mountedRef.current || tenantRef.current?.studioId !== studioId) return;

          if (syncMetaRef.current.hasPendingChanges || needsResyncAfterCurrentRef.current) {
            shouldPushAfterFetch = true;
            return;
          }

          if (seedRes.ok) {
            const syncedMeta = saveRemoteSnapshot(seedData, studioId);
            syncMetaRef.current = syncedMeta;
            lastSyncedJsonRef.current = JSON.stringify(seedData);
            restConnectedRef.current = true;
            realtimeAcceptingRef.current = true;
            setSyncMeta(syncedMeta);
            setLastSyncError(null);
            setSyncStatus('online');
          } else {
            restConnectedRef.current = false;
            realtimeAcceptingRef.current = false;
            setLastSyncError(seedRes.error || null);
            setSyncStatus('offline');
          }
        }
      } finally {
        isSyncingRef.current = false;
        if (mountedRef.current) {
          setIsSyncing(false);
          if (tenantRef.current?.studioId === studioId) {
            setInitialCloudReadyStudioId(studioId);
          }
        }
      }

      if (
        shouldPushAfterFetch &&
        mountedRef.current &&
        tenantRef.current?.studioId === studioId
      ) {
        needsResyncAfterCurrentRef.current = false;
        void pushLocalChangesToCloud({ force: true });
      }
    },
    [pushLocalChangesToCloud, urlClientState.isLockedClient]
  );

  const schedulePushToCloud = useCallback(() => {
    const studioId = tenantRef.current?.studioId;
    if (urlClientState.isLockedClient || !studioId) return;

    if (offlineLocalModeRef.current || studioId.startsWith('local_')) {
      setSyncStatus('offline');
      return;
    }

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      restConnectedRef.current = false;
      realtimeAcceptingRef.current = false;
      setSyncStatus('offline');
      return;
    }

    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
    }

    setSyncStatus('syncing');
    saveTimerRef.current = window.setTimeout(() => {
      saveTimerRef.current = null;
      void pushLocalChangesToCloud();
    }, 200);
  }, [pushLocalChangesToCloud, urlClientState.isLockedClient]);

  /**
   * Single entry point for ALL local user mutations (strictly isolated by `studio_id`).
   */
  const applyLocalChange = useCallback(
    (updater: AppData | ((prev: AppData) => AppData)) => {
      const studioId = tenantRef.current?.studioId;
      if (!studioId || urlClientState.isLockedClient) return;

      const prev = latestDataRef.current;
      const next = typeof updater === 'function' ? updater(prev) : updater;

      const nextMeta = saveLocalMutation(next, true, studioId);
      latestDataRef.current = next;
      syncMetaRef.current = nextMeta;
      realtimeAcceptingRef.current = false;

      setData(next);
      setSyncMeta(nextMeta);

      schedulePushToCloud();
    },
    [schedulePushToCloud, urlClientState.isLockedClient]
  );

  const handleForcePushLocalToCloud = useCallback(async () => {
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    const res = await pushLocalChangesToCloud({ force: true });
    if (res.ok) {
      notify('Локальные данные принудительно отправлены в Supabase');
    } else if (res.error) {
      notify(res.error.humanHint, 'error');
    } else {
      notify('Нет подключения к сети. Данные сохранены локально.', 'error');
    }
    return res;
  }, [notify, pushLocalChangesToCloud]);

  // 1. Track component lifecycle
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
      }
    };
  }, []);

  // 2. Tenant-isolated Startup reconciliation + Realtime subscription (strictly filtered by studio_id)
  useEffect(() => {
    if (
      urlClientState.isLockedClient ||
      !tenant?.studioId ||
      offlineLocalMode ||
      tenant.studioId.startsWith('local_')
    ) {
      setRealtimeStatus('idle');
      if (tenant?.studioId && (offlineLocalMode || tenant.studioId.startsWith('local_'))) {
        setSyncStatus('offline');
        setInitialCloudReadyStudioId(tenant.studioId);
      }
      return;
    }

    const activeStudioId = tenant.studioId;
    let active = true;
    restConnectedRef.current = false;
    realtimeAcceptingRef.current = false;

    void reconcileWithCloud('startup');

    const unsubscribe = subscribeStudioState(
      activeStudioId,
      (remoteData) => {
        if (!active || tenantRef.current?.studioId !== activeStudioId) return;

        if (
          syncMetaRef.current.hasPendingChanges ||
          isSyncingRef.current ||
          !realtimeAcceptingRef.current
        ) {
          return;
        }

        const remoteJson = JSON.stringify(remoteData);
        if (remoteJson === lastSyncedJsonRef.current) {
          return;
        }

        lastSyncedJsonRef.current = remoteJson;
        restConnectedRef.current = true;
        latestDataRef.current = remoteData;
        const syncedMeta = saveRemoteSnapshot(remoteData, activeStudioId);
        syncMetaRef.current = syncedMeta;
        setSyncMeta(syncedMeta);
        setData(remoteData);
        setLastSyncError(null);
        setSyncStatus('online');
      },
      (rtStatus) => {
        if (!active || tenantRef.current?.studioId !== activeStudioId) return;
        setRealtimeStatus(rtStatus);
        if (rtStatus === 'subscribed') {
          if (syncMetaRef.current.hasPendingChanges || !restConnectedRef.current) {
            void reconcileWithCloud('realtime-reconnect');
          } else {
            realtimeAcceptingRef.current = true;
            setSyncStatus((curr) => (curr === 'syncing' ? curr : 'online'));
          }
        }
      }
    );

    return () => {
      active = false;
      unsubscribe();
    };
  }, [tenant?.studioId, reconcileWithCloud, syncGeneration, urlClientState.isLockedClient]);

  // 3. Detect legacy unassigned record (`id = 'main'`, `studio_id IS NULL`) for studio owners
  useEffect(() => {
    if (
      urlClientState.isLockedClient ||
      !tenant?.studioId ||
      !tenant.isOwner ||
      offlineLocalMode ||
      tenant.studioId.startsWith('local_')
    ) {
      setLegacyImportState(null);
      return;
    }

    let active = true;
    void fetchLegacyUnassignedStudioState().then((res) => {
      if (!active) return;
      if (res.exists && res.data) {
        setLegacyImportState(res);
      } else {
        setLegacyImportState(null);
      }
    });

    return () => {
      active = false;
    };
  }, [tenant?.studioId, tenant?.isOwner, urlClientState.isLockedClient]);

  // 4. Browser online / offline event listeners (strict Offline-First recovery)
  useEffect(() => {
    if (urlClientState.isLockedClient) return;

    const handleOnline = () => {
      if (!tenantRef.current?.studioId) return;
      void reconcileWithCloud('online');
    };

    const handleOffline = () => {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      restConnectedRef.current = false;
      realtimeAcceptingRef.current = false;
      setSyncStatus('offline');
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [reconcileWithCloud, urlClientState.isLockedClient]);

  // 5. Protect against closing/reloading tab while unsynced changes or active sync exist
  useEffect(() => {
    if (urlClientState.isLockedClient) return;

    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      if (
        tenantRef.current?.studioId &&
        (syncMetaRef.current.hasPendingChanges || isSyncingRef.current)
      ) {
        const message =
          'Не все изменения успели отправиться в облако. Вы уверены, что хотите закрыть страницу?';
        event.preventDefault();
        event.returnValue = message;
        return message;
      }
      return undefined;
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [urlClientState.isLockedClient]);

  // Resolved White-Label brand & RBAC roles/staff (backward-compatible with legacy Supabase payloads)
  const roles = useMemo(() => resolveStudioRoles(data.customRoles), [data.customRoles]);
  const brandSettings = useMemo(
    () => resolveBrandSettings(data.brandSettings),
    [data.brandSettings]
  );
  const staffMembers = useMemo(
    () => normalizeStaffMembers(data.staffMembers),
    [data.staffMembers]
  );
  const activeRole = useMemo(() => getActiveStudioRole(roles, role), [roles, role]);
  const activePermissions = activeRole.permissions;
  const allowedTabs = useMemo(() => getAllowedTabs(activePermissions), [activePermissions]);
  const effectiveTab: WorkspaceTab | null = useMemo(() => {
    if (allowedTabs.includes(activeTab)) return activeTab;
    return allowedTabs[0] || null;
  }, [allowedTabs, activeTab]);

  // First-login White-Label onboarding wizard: triggers once initial cloud sync resolves for unconfigured studios
  const showBrandOnboarding = Boolean(
    !urlClientState.isLockedClient &&
      tenant &&
      activeRole.id !== 'client' &&
      activePermissions.canManageSettingsAndRoles &&
      initialCloudReadyStudioId === tenant.studioId &&
      !isBrandCustomized(brandSettings) &&
      !brandModalOpen &&
      onboardingDeferredStudioId !== tenant.studioId
  );

  // Keep browser document title & dynamic favicon synced with active White-Label studio branding
  useEffect(() => {
    const effectiveBrand = urlClientState.isLockedClient
      ? resolveBrandSettings(guestRpcState.brandSettings || guestRpcState.project?.brandSettings)
      : brandSettings;
    syncStudioBrowserBranding(effectiveBrand);
  }, [
    urlClientState.isLockedClient,
    guestRpcState.brandSettings,
    guestRpcState.project,
    brandSettings,
  ]);

  // Capture native PWA install prompt when supported by browser
  useEffect(() => {
    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
    };
  }, []);

  // If the current role loses access to activeTab or project details, normalize smoothly
  useEffect(() => {
    if (activeRole.id === 'client') return;
    if (effectiveTab && effectiveTab !== activeTab) {
      setActiveTab(effectiveTab);
    }
    if (!activePermissions.canViewProjects && selectedProjectId) {
      setSelectedProjectId(null);
    }
  }, [activeRole.id, activeTab, effectiveTab, activePermissions.canViewProjects, selectedProjectId]);

  const selectedProject = useMemo(
    () => data.projects.find((p) => p.id === selectedProjectId) || null,
    [data.projects, selectedProjectId]
  );

  const clientPreviewProject = useMemo(() => {
    if (selectedProject) return selectedProject;
    return data.projects[0] || null;
  }, [selectedProject, data.projects]);

  const handleCopyClientLink = useCallback(
    async (projectOverride?: Project) => {
      const target = projectOverride || selectedProject || data.projects[0];
      if (!target) {
        notify('Создайте проект, чтобы сформировать ссылку для клиента', 'error');
        return;
      }
      const studioId = tenantRef.current?.studioId;
      if (!studioId) {
        notify('Не удалось определить идентификатор студии для клиентской ссылки', 'error');
        return;
      }
      const shareUrl = buildClientShareUrl(target, studioId);
      const ok = await copyToClipboard(shareUrl);
      if (ok) {
        notify(`Гостевая ссылка скопирована (${target.name})`);
      } else {
        notify('Не удалось скопировать ссылку автоматически', 'error');
      }
    },
    [selectedProject, data.projects, notify]
  );

  const handleExportPdf = useCallback(
    async (target: Project | ClientSnapshot) => {
      try {
        const pdfBrand = urlClientState.isLockedClient
          ? resolveBrandSettings(guestRpcState.brandSettings || guestRpcState.project?.brandSettings)
          : brandSettings;
        await exportProjectFinancialPdf(target, pdfBrand);
        notify(`PDF-отчёт сформирован (${target.name})`);
      } catch (err) {
        notify(
          err instanceof Error
            ? `Ошибка создания PDF: ${err.message}`
            : 'Не удалось сформировать PDF-отчёт',
          'error'
        );
      }
    },
    [
      urlClientState.isLockedClient,
      guestRpcState.brandSettings,
      guestRpcState.project,
      brandSettings,
      notify,
    ]
  );

  // Import Legacy Unassigned Data (`id = 'main'`, `studio_id IS NULL`) into current studio
  const handleImportLegacyData = () => {
    if (!legacyImportState?.data) return;
    const legacy = legacyImportState.data;
    applyLocalChange((prev) => ({
      ...legacy,
      brandSettings: prev.brandSettings?.customLogoDataUrl
        ? prev.brandSettings
        : legacy.brandSettings || prev.brandSettings,
    }));
    setSelectedProjectId(null);
    setSelectedProposalId(legacy.proposals?.[0]?.id || null);
    setLegacyDismissed(true);
    setLegacyImportState(null);
    notify('Существующие данные успешно импортированы в вашу студию');
  };

  // White-Label Brand Settings CRUD (immediate propagation across UI, favicon, PDFs & Supabase)
  const handleSaveBrandSettings = (
    nextBrand: StudioBrandSettings,
    options?: { silent?: boolean }
  ) => {
    const normalized = resolveBrandSettings(nextBrand);
    const displayName = getDisplayStudioName(normalized);
    applyLocalChange((prev) => ({
      ...prev,
      brandSettings: normalized,
      settings: {
        ...prev.settings,
        studioName: displayName,
      },
    }));
    if (tenantRef.current?.studioId && isBrandCustomized(normalized)) {
      setOnboardingDeferredInSession(tenantRef.current.studioId, false);
      setOnboardingDeferredStudioId(null);
    }
    if (!options?.silent) {
      notify(
        isBrandCustomized(normalized)
          ? `Бренд студии обновлён: ${displayName}`
          : 'Возвращён нейтральный режим «Пульс Студии»'
      );
    }
  };

  // RBAC Custom Roles & Staff Members CRUD
  const handleAddRole = (nextRole: StudioRole) => {
    applyLocalChange((prev) => {
      const currentRoles = resolveStudioRoles(prev.customRoles);
      return {
        ...prev,
        customRoles: [...currentRoles, { ...nextRole, isSystem: false }],
      };
    });
    notify(`Создана роль «${nextRole.name}»`);
  };

  const handleUpdateRole = (updatedRole: StudioRole) => {
    applyLocalChange((prev) => {
      const currentRoles = resolveStudioRoles(prev.customRoles);
      return {
        ...prev,
        customRoles: currentRoles.map((r) => {
          if (r.id !== updatedRole.id) return r;
          if (r.id === 'director') {
            return {
              ...r,
              name: updatedRole.name.trim() || r.name,
              isSystem: true,
              permissions: { ...FULL_OWNER_PERMISSIONS },
            };
          }
          return {
            ...updatedRole,
            isSystem: r.isSystem,
          };
        }),
      };
    });
    notify(`Права роли «${updatedRole.name}» обновлены`);
  };

  const requestDeleteRole = (targetRole: StudioRole) => {
    if (targetRole.isSystem || targetRole.id === 'director') {
      notify('Системную роль нельзя удалить', 'error');
      return;
    }
    setConfirmState({
      open: true,
      title: 'Удалить роль доступа?',
      description: `Роль «${targetRole.name}» будет удалена. Сотрудники с этой ролью автоматически перейдут на роль «Помощник».`,
      confirmLabel: 'Удалить роль',
      danger: true,
      onConfirm: () => {
        applyLocalChange((prev) => {
          const currentRoles = resolveStudioRoles(prev.customRoles);
          const nextRoles = currentRoles.filter((r) => r.id !== targetRole.id);
          const nextStaff = (prev.staffMembers || []).map((s) =>
            s.roleId === targetRole.id ? { ...s, roleId: 'assistant' } : s
          );
          return {
            ...prev,
            customRoles: nextRoles,
            staffMembers: nextStaff,
          };
        });
        if (role === targetRole.id) {
          setRole('director');
        }
        setConfirmState((s) => ({ ...s, open: false }));
        notify(`Роль «${targetRole.name}» удалена`);
      },
    });
  };

  const handleAddStaffMember = (staff: StaffMember) => {
    applyLocalChange((prev) => ({
      ...prev,
      staffMembers: [staff, ...(prev.staffMembers || [])],
    }));
    notify(`Сотрудник «${staff.name}» добавлен`);
  };

  const handleUpdateStaffMember = (staff: StaffMember) => {
    applyLocalChange((prev) => ({
      ...prev,
      staffMembers: (prev.staffMembers || []).map((s) => (s.id === staff.id ? staff : s)),
    }));
    notify(`Профиль «${staff.name}» обновлён`);
  };

  const requestDeleteStaffMember = (staff: StaffMember) => {
    setConfirmState({
      open: true,
      title: 'Удалить сотрудника?',
      description: `Профиль сотрудника «${staff.name}» будет удалён из списка доступов.`,
      confirmLabel: 'Удалить',
      danger: true,
      onConfirm: () => {
        applyLocalChange((prev) => ({
          ...prev,
          staffMembers: (prev.staffMembers || []).filter((s) => s.id !== staff.id),
        }));
        setConfirmState((s) => ({ ...s, open: false }));
        notify(`Сотрудник «${staff.name}» удалён`);
      },
    });
  };

  // Project CRUD
  const handleSaveProject = (project: Project, isNew: boolean) => {
    applyLocalChange((prev) => ({
      ...prev,
      projects: isNew
        ? [project, ...prev.projects]
        : prev.projects.map((p) => (p.id === project.id ? project : p)),
    }));
    if (isNew) {
      setSelectedProjectId(project.id);
      setActiveTab('projects');
      notify(`Проект «${project.name}» создан`);
    } else {
      notify('Изменения проекта сохранены');
    }
  };

  const handleUpdateProject = (updated: Project) => {
    applyLocalChange((prev) => ({
      ...prev,
      projects: prev.projects.map((p) => (p.id === updated.id ? updated : p)),
    }));
  };

  const handleQuickStatusChange = (projectId: string, status: ProjectStatus) => {
    applyLocalChange((prev) => ({
      ...prev,
      projects: prev.projects.map((p) => (p.id === projectId ? { ...p, status } : p)),
    }));
    notify(`Статус обновлён: ${status}`);
  };

  const requestDeleteProject = (project: Project) => {
    setConfirmState({
      open: true,
      title: 'Удалить объект?',
      description: `Проект «${project.name}», его этапы, задачи Ганта и связанные записи журнала будут удалены без возможности восстановления.`,
      confirmLabel: 'Удалить проект',
      danger: true,
      onConfirm: () => {
        applyLocalChange((prev) => ({
          ...prev,
          projects: prev.projects.filter((p) => p.id !== project.id),
          worklogs: prev.worklogs.filter((w) => w.projectId !== project.id),
          expenses: prev.expenses.filter((e) => e.projectId !== project.id),
        }));
        if (selectedProjectId === project.id) {
          setSelectedProjectId(null);
        }
        setConfirmState((s) => ({ ...s, open: false }));
        notify('Проект удалён');
      },
    });
  };

  const handleDeleteAllDemo = () => {
    const demoIds = new Set(
      data.projects
        .filter((p) => p.isDemo || p.name.includes('[ДЕМО]'))
        .map((p) => p.id)
    );
    applyLocalChange((prev) => ({
      ...prev,
      projects: prev.projects.filter((p) => !demoIds.has(p.id)),
      worklogs: prev.worklogs.filter((w) => !demoIds.has(w.projectId)),
      expenses: prev.expenses.filter((e) => !demoIds.has(e.projectId)),
    }));
    if (selectedProjectId && demoIds.has(selectedProjectId)) {
      setSelectedProjectId(null);
    }
    notify('Демо-шаблон удалён. Можно создавать ваши проекты');
  };

  // Team CRUD
  const handleAddMember = (member: TeamMember) => {
    applyLocalChange((prev) => ({ ...prev, team: [...prev.team, member] }));
    notify(`Добавлена должность: ${member.roleTitle}`);
  };

  const handleUpdateMember = (member: TeamMember) => {
    applyLocalChange((prev) => ({
      ...prev,
      team: prev.team.map((m) => (m.id === member.id ? member : m)),
    }));
    notify('Данные должности обновлены');
  };

  const requestDeleteMember = (member: TeamMember) => {
    setConfirmState({
      open: true,
      title: 'Удалить позицию команды?',
      description: `Должность «${member.roleTitle}» будет удалена из справочника. Существующие записи журнала останутся в истории.`,
      confirmLabel: 'Удалить',
      danger: true,
      onConfirm: () => {
        applyLocalChange((prev) => ({
          ...prev,
          team: prev.team.filter((m) => m.id !== member.id),
        }));
        setConfirmState((s) => ({ ...s, open: false }));
        notify('Должность удалена');
      },
    });
  };

  const handleUpdateSettings = (settings: StudioSettings) => {
    const prevSettings = latestDataRef.current.settings;
    applyLocalChange((prev) => ({ ...prev, settings }));
    if ((prevSettings.initialCashBalance ?? 0) !== (settings.initialCashBalance ?? 0)) {
      notify('Начальный остаток в кассе обновлён');
    } else {
      notify(`Лимит ФОТ обновлён: ${settings.defaultFotLimitPercent}%`);
    }
  };

  // Worklogs, Direct Project Expenses & Studio Overhead Expenses CRUD
  const handleAddWorklog = (entry: WorklogEntry) => {
    applyLocalChange((prev) => ({ ...prev, worklogs: [entry, ...prev.worklogs] }));
    notify('Запись выработки добавлена');
  };

  const handleUpdateWorklog = (entry: WorklogEntry) => {
    applyLocalChange((prev) => ({
      ...prev,
      worklogs: prev.worklogs.map((w) => (w.id === entry.id ? entry : w)),
    }));
    notify('Запись выработки обновлена');
  };

  const handleDeleteWorklog = (id: string) => {
    applyLocalChange((prev) => ({
      ...prev,
      worklogs: prev.worklogs.filter((w) => w.id !== id),
    }));
    notify('Запись выработки удалена');
  };

  const handleAddExpense = (expense: DirectExpense) => {
    applyLocalChange((prev) => ({ ...prev, expenses: [expense, ...prev.expenses] }));
    notify('Прямой расход добавлен');
  };

  const handleUpdateExpense = (expense: DirectExpense) => {
    applyLocalChange((prev) => ({
      ...prev,
      expenses: prev.expenses.map((e) => (e.id === expense.id ? expense : e)),
    }));
    notify('Расход обновлён');
  };

  const handleDeleteExpense = (id: string) => {
    applyLocalChange((prev) => ({
      ...prev,
      expenses: prev.expenses.filter((e) => e.id !== id),
    }));
    notify('Расход удалён');
  };

  const handleAddStudioExpense = (expense: StudioExpense) => {
    applyLocalChange((prev) => ({
      ...prev,
      studioExpenses: [expense, ...(prev.studioExpenses || [])],
    }));
    notify('Расход студии добавлен');
  };

  const handleUpdateStudioExpense = (expense: StudioExpense) => {
    applyLocalChange((prev) => ({
      ...prev,
      studioExpenses: (prev.studioExpenses || []).map((e) =>
        e.id === expense.id ? expense : e
      ),
    }));
    notify('Расход студии обновлён');
  };

  const handleDeleteStudioExpense = (id: string) => {
    applyLocalChange((prev) => ({
      ...prev,
      studioExpenses: (prev.studioExpenses || []).filter((e) => e.id !== id),
    }));
    notify('Расход студии удалён');
  };

  // Commercial Proposals (Конструктор КП) CRUD + 1-click conversion to Project
  const handleCreateProposal = () => {
    const currentProposals = latestDataRef.current.proposals || [];
    const draft = createNewProposalDraft(currentProposals, getDisplayStudioName(brandSettings));
    applyLocalChange((prev) => ({
      ...prev,
      proposals: [draft, ...(prev.proposals || [])],
    }));
    setSelectedProposalId(draft.id);
    setSelectedProjectId(null);
    setActiveTab('proposals');
    notify(`Создан черновик ${draft.number}`);
  };

  const handleDuplicateProposal = (source: CommercialProposal) => {
    const currentProposals = latestDataRef.current.proposals || [];
    const nextNumber = generateNextProposalNumber(currentProposals);
    const copy: CommercialProposal = {
      ...source,
      id: createId('kp'),
      number: nextNumber,
      status: 'Черновик',
      convertedProjectId: undefined,
      updatedAt: new Date().toISOString(),
      deliverables: [...source.deliverables],
      stageWorkingDays: [...source.stageWorkingDays],
      outsideProjectItems: source.outsideProjectItems ? [...source.outsideProjectItems] : undefined,
      whatsMoreItems: source.whatsMoreItems ? [...source.whatsMoreItems] : undefined,
      handoverItems: source.handoverItems ? [...source.handoverItems] : undefined,
      extraOptions: source.extraOptions.map((o) => ({ ...o })),
    };
    applyLocalChange((prev) => ({
      ...prev,
      proposals: [copy, ...(prev.proposals || [])],
    }));
    setSelectedProposalId(copy.id);
    notify(`Создана копия ${copy.number}`);
  };

  const handleUpdateProposal = (updated: CommercialProposal) => {
    applyLocalChange((prev) => ({
      ...prev,
      proposals: (prev.proposals || []).map((p) => (p.id === updated.id ? updated : p)),
    }));
  };

  const requestDeleteProposal = (proposal: CommercialProposal) => {
    setConfirmState({
      open: true,
      title: 'Удалить коммерческое предложение?',
      description: `Документ ${proposal.number} (${proposal.objectName || 'без названия'}) будет удалён из истории КП.`,
      confirmLabel: 'Удалить КП',
      danger: true,
      onConfirm: () => {
        applyLocalChange((prev) => {
          const nextList = (prev.proposals || []).filter((p) => p.id !== proposal.id);
          if (selectedProposalId === proposal.id) {
            setSelectedProposalId(nextList[0]?.id || null);
          }
          return {
            ...prev,
            proposals: nextList,
          };
        });
        setConfirmState((s) => ({ ...s, open: false }));
        notify(`КП ${proposal.number} удалено`);
      },
    });
  };

  const handleConvertProposalToProject = (proposal: CommercialProposal) => {
    const currentSnapshot = latestDataRef.current;
    const currentProposal =
      (currentSnapshot.proposals || []).find((p) => p.id === proposal.id) || proposal;

    if (
      currentProposal.convertedProjectId &&
      currentSnapshot.projects.some((pr) => pr.id === currentProposal.convertedProjectId)
    ) {
      notify('Объект по этому КП уже создан в Пульсе студии');
      return;
    }

    const nextProject = convertProposalToProject(
      currentProposal,
      currentSnapshot.team,
      currentSnapshot.settings.defaultFotLimitPercent
    );

    applyLocalChange((prev) => {
      const latestProp = (prev.proposals || []).find((p) => p.id === currentProposal.id);
      if (
        latestProp?.convertedProjectId &&
        prev.projects.some((pr) => pr.id === latestProp.convertedProjectId)
      ) {
        return prev;
      }

      return {
        ...prev,
        projects: [nextProject, ...prev.projects],
        proposals: (prev.proposals || []).map((p) =>
          p.id === currentProposal.id
            ? {
                ...currentProposal,
                status: 'Согласовано',
                convertedProjectId: nextProject.id,
                updatedAt: new Date().toISOString(),
              }
            : p
        ),
      };
    });

    notify(`КП согласовано · Создан объект «${nextProject.name}»`);
  };

  // ============================================================================
  // RENDER GATE 1: LOCKED GUEST CLIENT LINK (?mode=client&studio=...&project=...)
  // ============================================================================
  if (urlClientState.isLockedClient) {
    const guestEffectiveBrand = resolveBrandSettings(
      guestRpcState.brandSettings || guestRpcState.project?.brandSettings
    );
    return (
      <>
        <ClientView
          project={guestRpcState.project}
          brandSettings={guestEffectiveBrand}
          isLockedClient={true}
          isLoading={guestRpcState.loading}
          errorMessage={guestRpcState.error}
          onExportPdf={handleExportPdf}
          onOpenInstallApp={() => setInstallModalOpen(true)}
        />
        <InstallAppModal
          open={installModalOpen}
          brandSettings={guestEffectiveBrand}
          deferredPrompt={deferredInstallPrompt}
          onPromptConsumed={() => setDeferredInstallPrompt(null)}
          onClose={() => setInstallModalOpen(false)}
        />
        <Toast toast={toast} onDismiss={() => setToast(null)} />
      </>
    );
  }

  // ============================================================================
  // RENDER GATE 2: AUTH SESSION CHECKING / TENANT INITIALIZATION
  // ============================================================================
  if (authLoading) {
    return (
      <div className="safe-top safe-bottom flex min-h-screen flex-col items-center justify-center bg-[#F4F6F8] px-4 text-[#0F172A]">
        <StudioLogo />
        <div className="mt-6 flex items-center gap-2.5 rounded-full border border-[#CBD5E1] bg-white px-5 py-2.5 text-xs font-medium text-[#475569] shadow-2xs">
          <div className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-[#CBD5E1] border-t-[#0F172A]" />
          <span>Загружаем рабочее пространство студии...</span>
        </div>
      </div>
    );
  }

  // ============================================================================
  // RENDER GATE 3: UNAUTHENTICATED -> MONOCHROME SAAS AUTH SCREEN
  // ============================================================================
  if (!authSession) {
    return (
      <>
        <AuthScreen onAuthenticated={handleAuthenticated} />
        <Toast toast={toast} onDismiss={() => setToast(null)} />
      </>
    );
  }

  // ============================================================================
  // RENDER GATE 4: AUTHENTICATED BUT TENANT CONTEXT FAILED TO RESOLVE
  // ============================================================================
  if (!tenant) {
    return (
      <div className="safe-top safe-bottom flex min-h-screen flex-col items-center justify-center bg-[#F4F6F8] px-4 py-10 text-[#0F172A]">
        <StudioLogo />
        <div className="mt-7 w-full max-w-lg rounded-[24px] border border-[#CBD5E1] bg-white p-6 shadow-sm sm:p-8">
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-[#E11D48]" />
            <div className="min-w-0 flex-1">
              <h1 className="text-base font-bold text-[#0F172A]">
                Не удалось загрузить профиль студии
              </h1>
              <p className="mt-1.5 text-xs leading-relaxed text-[#64748B]">
                {tenantError?.summary ||
                  'Не удалось определить привязку аккаунта к студии в базе данных Supabase.'}
              </p>

              {tenantError?.rawMessage && (
                <div className="mt-3 rounded-xl border border-rose-200/80 bg-[#FFF5F7] px-3 py-2.5">
                  <div className="text-[10px] font-semibold uppercase tracking-[0.06em] text-[#BE123C]">
                    Ответ Supabase{tenantError.code ? ` · ${tenantError.code}` : ''}
                  </div>
                  <p className="mt-1 break-words font-mono text-[11px] leading-relaxed text-[#881337]">
                    {tenantError.rawMessage}
                  </p>
                </div>
              )}

              {authSession.user.email && (
                <p className="mt-2.5 font-mono text-[11px] text-[#475569]">
                  Аккаунт: {authSession.user.email}
                </p>
              )}
            </div>
          </div>
          <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-end">
            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-full border border-[#CBD5E1] bg-white px-4 text-xs font-semibold text-[#334155] hover:border-rose-300 hover:bg-[#FFF1F2] hover:text-[#E11D48]"
            >
              <LogOut className="h-3.5 w-3.5" />
              Выйти
            </button>
            <button
              type="button"
              onClick={handleContinueOfflineLocally}
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-full border border-[#0D9488]/40 bg-[#F0FDFA] px-4 text-xs font-semibold text-[#0F766E] transition-colors hover:bg-[#0D9488] hover:text-white"
            >
              <WifiOff className="h-3.5 w-3.5" />
              Продолжить локально без облака
            </button>
            <button
              type="button"
              onClick={() => void loadSessionAndTenant(authSession, undefined, { forceReload: true })}
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-full bg-[#0F172A] px-5 text-xs font-semibold text-white hover:bg-[#1E293B]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Повторить подключение
            </button>
          </div>
        </div>
        <Toast toast={toast} onDismiss={() => setToast(null)} />
      </div>
    );
  }

  // ============================================================================
  // RENDER GATE 5: AUTHENTICATED TENANT WORKSPACE
  // ============================================================================
  const enabledPermCount = countEnabledPermissions(activePermissions);

  return (
    <div className="min-h-screen text-[#0F2936]">
      {tenant.isMasterAdmin && (
        <MasterAdminBar
          tenant={tenant}
          studios={masterStudios}
          loadingStudios={masterStudiosLoading}
          extendingSubscription={extendingSubscription}
          onSwitchStudio={handleMasterSwitchStudio}
          onRefreshStudios={() => void refreshMasterStudios()}
          onExtendSubscription={() => void handleMasterExtendSubscription()}
          onSignOut={() => void handleSignOut()}
        />
      )}

      <Header
        activeRole={activeRole}
        roles={roles}
        brandSettings={brandSettings}
        tenant={tenant}
        activeTab={effectiveTab || 'projects'}
        selectedProjectName={selectedProject?.name}
        canCopyClientLink={data.projects.length > 0 && activePermissions.canViewProjects}
        syncStatus={syncStatus}
        hasPendingChanges={syncMeta.hasPendingChanges}
        pendingCount={syncMeta.pendingCount}
        syncErrorHint={lastSyncError?.humanHint}
        onRoleChange={(nextRoleId) => {
          setRole(nextRoleId);
          const nextResolved = getActiveStudioRole(roles, nextRoleId);
          if (nextResolved.id === 'client') {
            if (!selectedProjectId && data.projects[0]) {
              setSelectedProjectId(data.projects[0].id);
            }
          } else {
            const nextAllowed = getAllowedTabs(nextResolved.permissions);
            if (nextAllowed.length > 0 && !nextAllowed.includes(activeTab)) {
              setActiveTab(nextAllowed[0]);
            }
            if (!nextResolved.permissions.canViewProjects) {
              setSelectedProjectId(null);
            }
          }
        }}
        onTabChange={(tab) => {
          if (!allowedTabs.includes(tab)) return;
          setActiveTab(tab);
          if (tab !== 'projects') {
            setSelectedProjectId(null);
          }
        }}
        onOpenNewProject={() => {
          if (!activePermissions.canEditProjects) return;
          setEditingProject(null);
          setProjectModalOpen(true);
        }}
        onCopyClientLink={() => handleCopyClientLink()}
        onOpenBackup={() => {
          if (!activePermissions.canManageSettingsAndRoles) return;
          setBackupModalOpen(true);
        }}
        onOpenBrandSettings={() => {
          if (!activePermissions.canManageSettingsAndRoles) return;
          setBrandModalOpen(true);
        }}
        onOpenSupabaseSettings={() => {
          if (!activePermissions.canManageSettingsAndRoles) return;
          setSupabaseModalOpen(true);
        }}
        onOpenInstallApp={() => setInstallModalOpen(true)}
        onSignOut={() => void handleSignOut()}
        onGoHome={() => {
          if (activeRole.id !== 'client' && allowedTabs[0]) {
            setActiveTab(allowedTabs[0]);
            setSelectedProjectId(null);
          }
        }}
      />

      {activeRole.id === 'client' ? (
        <ClientView
          project={clientPreviewProject}
          brandSettings={brandSettings}
          allProjects={data.projects}
          isLockedClient={false}
          syncStatus={syncStatus}
          onSelectPreviewProject={(id) => setSelectedProjectId(id)}
          onExportPdf={handleExportPdf}
          onOpenInstallApp={() => setInstallModalOpen(true)}
        />
      ) : (
        <main className="safe-bottom mx-auto max-w-[1440px] px-3.5 py-5 sm:px-6 sm:py-8 lg:px-8">
          {/* Legacy Unassigned Record Migration Banner (strictly for studio owners) */}
          {tenant.isOwner && legacyImportState?.exists && !legacyDismissed && (
            <div className="no-print mb-5 flex flex-col gap-3 rounded-2xl border border-[#0D9488]/30 bg-gradient-to-r from-[#F0FDFA] to-[#F4FBFD] px-4 py-3.5 shadow-2xs sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <div className="text-xs font-bold text-[#0F2936]">
                  Обнаружены ранее сохранённые данные студии
                </div>
                <p className="mt-0.5 text-xs text-[#4C6D7C]">
                  Найдена нераспределённая база без привязки к студии (объектов:{' '}
                  <span className="font-mono font-semibold text-[#0F2936]">
                    {legacyImportState.projectsCount}
                  </span>
                  , КП:{' '}
                  <span className="font-mono font-semibold text-[#0F2936]">
                    {legacyImportState.proposalsCount}
                  </span>
                  ). Вы можете перенести их в рабочее пространство «
                  {getDisplayStudioName(brandSettings)}».
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleImportLegacyData}
                  className="btn-pulse inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-4 text-xs font-semibold"
                >
                  <ArrowDownToLine className="h-3.5 w-3.5" />
                  Импортировать существующие данные в мою студию
                </button>
                <button
                  type="button"
                  onClick={() => setLegacyDismissed(true)}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#CBD5E1] bg-white text-[#64748B] hover:border-[#0F2936] hover:text-[#0F2936]"
                  aria-label="Скрыть уведомление об импорте"
                  title="Скрыть"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          {/* Active Role Context Line */}
          <div className="no-print mb-5 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#0EA5E9]/16 bg-white/75 px-4 py-2 text-xs text-[#547585] backdrop-blur-md">
            <div className="flex flex-wrap items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-gradient-to-r from-[#0D9488] to-[#0EA5E9]" />
              <span>Режим:</span>
              <span className="font-semibold text-[#0F2936]">{activeRole.name}</span>
              <span className="text-[11px] text-[#547585]">
                {activeRole.id === 'director'
                  ? '(полный финансовый и операционный доступ)'
                  : `(активно прав: ${enabledPermCount} из 7)`}
              </span>
              {activeRole.id !== 'director' && (
                <button
                  type="button"
                  onClick={() => setRole('director')}
                  className="rounded-full border border-[#0D9488]/30 bg-[#F0FDFA] px-2.5 py-0.5 text-[11px] font-semibold text-[#0F766E] transition-colors hover:bg-[#0D9488] hover:text-white"
                >
                  Вернуться к Руководителю
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {activePermissions.canManageSettingsAndRoles && (
                <button
                  type="button"
                  onClick={() => setBrandModalOpen(true)}
                  className="rounded-full border border-[#0EA5E9]/20 bg-white/90 px-3 py-0.5 text-[11px] font-semibold text-[#0F2936] transition-colors hover:border-[#0D9488] hover:text-[#0D9488]"
                >
                  Бренд и логотип
                </button>
              )}
              {(activePermissions.canViewProjectFinances ||
                activePermissions.canViewStudioCashAndAnalytics ||
                activePermissions.canManagePayroll) && (
                <div className="rounded-full border border-[#0EA5E9]/18 bg-white/90 px-3 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-[#0F2936]">
                  Лимит ФОТ: {data.settings.defaultFotLimitPercent}%
                </div>
              )}
            </div>
          </div>

          {!effectiveTab ? (
            <div className="bento-card p-8 text-center">
              <h2 className="text-lg font-semibold text-[#0F2936]">
                Для роли «{activeRole.name}» не выбрано ни одного раздела
              </h2>
              <p className="mx-auto mt-2 max-w-md text-xs text-[#547585]">
                Откройте настройки роли в разделе «Сотрудники и объёмы» от имени Руководителя и
                отметьте нужные права доступа.
              </p>
              <button
                type="button"
                onClick={() => setRole('director')}
                className="btn-pulse mt-4 inline-flex min-h-[38px] items-center rounded-full px-5 text-xs font-semibold"
              >
                Вернуться в режим Руководителя
              </button>
            </div>
          ) : effectiveTab === 'projects' && selectedProject && activePermissions.canViewProjects ? (
            <ProjectDetailView
              data={data}
              project={selectedProject}
              permissions={activePermissions}
              onBack={() => setSelectedProjectId(null)}
              onUpdateProject={handleUpdateProject}
              onEditProjectModal={(p) => {
                if (!activePermissions.canEditProjects) return;
                setEditingProject(p);
                setProjectModalOpen(true);
              }}
              onDeleteProject={(p) => {
                if (!activePermissions.canEditProjects) return;
                requestDeleteProject(p);
              }}
              onCopyClientLink={(p) => handleCopyClientLink(p)}
              onExportPdf={handleExportPdf}
              onAddWorklog={handleAddWorklog}
              onUpdateWorklog={handleUpdateWorklog}
              onDeleteWorklog={handleDeleteWorklog}
              onAddExpense={handleAddExpense}
              onUpdateExpense={handleUpdateExpense}
              onDeleteExpense={handleDeleteExpense}
            />
          ) : effectiveTab === 'projects' ? (
            <div className="space-y-8">
              <StudioPulseView
                data={data}
                permissions={activePermissions}
                onSelectProject={(id) => {
                  if (!activePermissions.canViewProjects) return;
                  setSelectedProjectId(id);
                }}
                onOpenNewProject={() => {
                  if (!activePermissions.canEditProjects) return;
                  setEditingProject(null);
                  setProjectModalOpen(true);
                }}
                onCreateProposal={() => {
                  if (!activePermissions.canUseProposalBuilder) return;
                  handleCreateProposal();
                }}
                onEditProject={(p) => {
                  if (!activePermissions.canEditProjects) return;
                  setEditingProject(p);
                  setProjectModalOpen(true);
                }}
                onDeleteProject={(p) => {
                  if (!activePermissions.canEditProjects) return;
                  requestDeleteProject(p);
                }}
                onDeleteAllDemo={() => {
                  if (!activePermissions.canEditProjects) return;
                  handleDeleteAllDemo();
                }}
                onCopyClientLink={(p) => handleCopyClientLink(p)}
                onUpdateProjectStatus={(projectId, status) => {
                  if (!activePermissions.canEditProjects) return;
                  handleQuickStatusChange(projectId, status);
                }}
                onOpenBackup={() => {
                  if (!activePermissions.canManageSettingsAndRoles) return;
                  setBackupModalOpen(true);
                }}
                onOpenSpecialist={(specialistKey) => {
                  if (!activePermissions.canManagePayroll) return;
                  setSelectedSpecialistKey(specialistKey);
                  setSelectedProjectId(null);
                  setActiveTab('team');
                }}
              />
              {activePermissions.canViewStudioCashAndAnalytics && (
                <StudioCashflowPanel
                  data={data}
                  onUpdateSettings={handleUpdateSettings}
                  onAddStudioExpense={handleAddStudioExpense}
                  onUpdateStudioExpense={handleUpdateStudioExpense}
                  onDeleteStudioExpense={handleDeleteStudioExpense}
                  onSelectProject={(id) => {
                    if (!activePermissions.canViewProjects) return;
                    setSelectedProjectId(id);
                  }}
                />
              )}
            </div>
          ) : effectiveTab === 'proposals' && activePermissions.canUseProposalBuilder ? (
            <ProposalBuilderView
              proposals={data.proposals || []}
              selectedProposalId={selectedProposalId}
              projects={data.projects}
              brandSettings={brandSettings}
              defaultFotLimitPercent={data.settings.defaultFotLimitPercent}
              onSelectProposal={(id) => setSelectedProposalId(id)}
              onCreateProposal={handleCreateProposal}
              onDuplicateProposal={handleDuplicateProposal}
              onUpdateProposal={handleUpdateProposal}
              onDeleteProposal={requestDeleteProposal}
              onConvertToProject={handleConvertProposalToProject}
              onOpenProject={(projectId) => {
                if (!activePermissions.canViewProjects) return;
                setSelectedProjectId(projectId);
                setActiveTab('projects');
              }}
              onNotify={notify}
            />
          ) : effectiveTab === 'worklog' ? (
            <WorklogSection
              data={data}
              permissions={activePermissions}
              onAddWorklog={handleAddWorklog}
              onUpdateWorklog={handleUpdateWorklog}
              onDeleteWorklog={handleDeleteWorklog}
              onAddExpense={handleAddExpense}
              onUpdateExpense={handleUpdateExpense}
              onDeleteExpense={handleDeleteExpense}
              onAddStudioExpense={handleAddStudioExpense}
              onUpdateStudioExpense={handleUpdateStudioExpense}
              onDeleteStudioExpense={handleDeleteStudioExpense}
            />
          ) : (
            <TeamView
              team={data.team}
              projects={data.projects}
              settings={data.settings}
              roles={roles}
              staffMembers={staffMembers}
              activeRoleId={activeRole.id}
              activePermissions={activePermissions}
              selectedSpecialistKey={selectedSpecialistKey}
              onSelectSpecialist={setSelectedSpecialistKey}
              onSelectProject={(projectId) => {
                if (!activePermissions.canViewProjects) return;
                setSelectedProjectId(projectId);
                setActiveTab('projects');
              }}
              onPreviewRole={(roleId) => setRole(roleId)}
              onOpenBrandSettings={() => {
                if (!activePermissions.canManageSettingsAndRoles) return;
                setBrandModalOpen(true);
              }}
              onAddRole={handleAddRole}
              onUpdateRole={handleUpdateRole}
              onDeleteRole={requestDeleteRole}
              onAddStaffMember={handleAddStaffMember}
              onUpdateStaffMember={handleUpdateStaffMember}
              onDeleteStaffMember={requestDeleteStaffMember}
              onAddMember={handleAddMember}
              onUpdateMember={handleUpdateMember}
              onDeleteMember={requestDeleteMember}
              onUpdateSettings={handleUpdateSettings}
            />
          )}
        </main>
      )}

      {/* Modals */}
      <ProjectModal
        open={projectModalOpen && activePermissions.canEditProjects}
        editingProject={editingProject}
        team={data.team}
        defaultFotLimitPercent={data.settings.defaultFotLimitPercent}
        onSave={handleSaveProject}
        onClose={() => {
          setProjectModalOpen(false);
          setEditingProject(null);
        }}
      />

      <BrandOnboardingModal
        open={showBrandOnboarding}
        brandSettings={brandSettings}
        suggestedStudioName={tenant.studioName}
        onComplete={(nextBrand) => {
          handleSaveBrandSettings(nextBrand, { silent: true });
          notify(`Студия «${getDisplayStudioName(nextBrand)}» оформлена и сохранена`);
        }}
        onDefer={() => {
          setOnboardingDeferredInSession(tenant.studioId, true);
          setOnboardingDeferredStudioId(tenant.studioId);
        }}
        onNotify={notify}
      />

      <BrandSettingsModal
        open={brandModalOpen && activePermissions.canManageSettingsAndRoles}
        brandSettings={brandSettings}
        onSave={handleSaveBrandSettings}
        onClose={() => setBrandModalOpen(false)}
        onNotify={notify}
      />

      <DataBackupModal
        open={backupModalOpen && activePermissions.canManageSettingsAndRoles}
        data={data}
        syncStatus={syncStatus}
        onClose={() => setBackupModalOpen(false)}
        onOpenSupabaseSettings={() => setSupabaseModalOpen(true)}
        onImport={(imported) => {
          applyLocalChange(imported);
          setSelectedProjectId(null);
        }}
        onResetEmpty={() => {
          applyLocalChange((prev) => ({
            ...createEmptyData(),
            studioExpenses: [],
            proposals: [],
            brandSettings: prev.brandSettings,
            customRoles: prev.customRoles,
            staffMembers: prev.staffMembers,
          }));
          setSelectedProjectId(null);
          setSelectedProposalId(null);
        }}
        onRestoreDemo={() => {
          const sample = createSampleProposal(getDisplayStudioName(brandSettings));
          applyLocalChange((prev) => ({
            ...createDemoData(),
            studioExpenses: [],
            proposals: [sample],
            brandSettings: prev.brandSettings,
            customRoles: prev.customRoles,
            staffMembers: prev.staffMembers,
          }));
          setSelectedProjectId(null);
          setSelectedProposalId(sample.id);
        }}
        onNotify={notify}
      />

      <SupabaseSettingsModal
        open={supabaseModalOpen && activePermissions.canManageSettingsAndRoles}
        studioId={tenant.studioId}
        syncStatus={syncStatus}
        realtimeStatus={realtimeStatus}
        hasPendingChanges={syncMeta.hasPendingChanges}
        pendingCount={syncMeta.pendingCount}
        localUpdatedAt={syncMeta.localUpdatedAt}
        lastSyncedAt={syncMeta.lastSyncedAt}
        isSyncing={isSyncing}
        lastSyncError={lastSyncError}
        onClose={() => setSupabaseModalOpen(false)}
        onConfigApplied={() => setSyncGeneration((g) => g + 1)}
        onForcePushLocalToCloud={handleForcePushLocalToCloud}
        onNotify={notify}
      />

      <InstallAppModal
        open={installModalOpen}
        brandSettings={brandSettings}
        deferredPrompt={deferredInstallPrompt}
        onPromptConsumed={() => setDeferredInstallPrompt(null)}
        onClose={() => setInstallModalOpen(false)}
      />

      <ConfirmDialog
        open={confirmState.open}
        title={confirmState.title}
        description={confirmState.description}
        confirmLabel={confirmState.confirmLabel}
        danger={confirmState.danger}
        onConfirm={confirmState.onConfirm}
        onCancel={() => setConfirmState((s) => ({ ...s, open: false }))}
      />

      <div className="no-print">
        <Toast toast={toast} onDismiss={() => setToast(null)} />
      </div>
    </div>
  );
}
