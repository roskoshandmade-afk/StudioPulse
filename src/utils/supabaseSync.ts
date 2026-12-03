import { PostgrestError, RealtimeChannel, Session, User } from '@supabase/supabase-js';
import {
  createSupabaseClientForConfig,
  getActiveSupabaseConfig,
  getSupabaseClient,
  recoverFromInvalidApiKey,
  supabase,
} from '../supabaseClient';
import {
  AppData,
  StudioBrandSettings,
  StudioDirectoryItem,
  StudioMemberRole,
  StudioSubscriptionStatus,
  StudioTenantContext,
} from '../types';
import { normalizeAppData } from './normalize';
import { resolveBrandSettings } from './rolesAndBrand';
import { ClientSnapshot, createCleanStudioStarterData } from './storage';

export type SyncStatus = 'connecting' | 'online' | 'syncing' | 'offline';
export type RealtimeStatus = 'idle' | 'connecting' | 'subscribed' | 'error';

export interface SupabaseSyncError {
  code?: string;
  status?: number;
  message: string;
  details?: string;
  hint?: string;
  humanHint: string;
}

export { supabase };

export const MASTER_ADMIN_EMAIL = 'roskos.handmade@gmail.com';

const TABLE_STUDIO_STATE = 'studio_state';
const TABLE_STUDIOS = 'studios';
const TABLE_STUDIO_MEMBERS = 'studio_members';
const TABLE_PLATFORM_ADMINS = 'platform_admins';
const LEGACY_MAIN_ROW_ID = 'main';
const REQUEST_TIMEOUT_MS = 12000;

interface StudioStateRow {
  id?: string;
  studio_id?: string | null;
  payload?: unknown;
  data?: unknown;
  updated_at?: string;
}

interface StudioRow {
  id: string;
  name?: string | null;
  owner_id?: string | null;
  subscription_status?: string | null;
  subscription_plan?: string | null;
  paid_until?: string | null;
  subscription_ends_at?: string | null;
  created_at?: string | null;
}

interface StudioMemberRow {
  id?: string;
  studio_id: string;
  user_id: string;
  role?: string | null;
  email?: string | null;
}

function isInvalidApiKeyError(err: unknown, httpStatus?: number): boolean {
  const pgErr = err as Partial<PostgrestError> & { status?: number; statusCode?: number };
  const status = httpStatus ?? pgErr?.status ?? pgErr?.statusCode;
  const text = `${pgErr?.code || ''} ${pgErr?.message || ''} ${pgErr?.details || ''}`.toLowerCase();
  return (
    status === 401 &&
    (text.includes('invalid api key') || text.includes('no api key found'))
  );
}

function isMissingColumnError(err: unknown): boolean {
  const pgErr = err as Partial<PostgrestError>;
  const code = pgErr?.code || '';
  const msg = `${pgErr?.message || ''} ${pgErr?.details || ''}`.toLowerCase();
  return (
    code === 'PGRST204' ||
    code === '42703' ||
    msg.includes('could not find the') ||
    (msg.includes('column') && msg.includes('does not exist'))
  );
}

function isOnConflictConstraintError(err: unknown): boolean {
  const pgErr = err as Partial<PostgrestError>;
  const code = pgErr?.code || '';
  const msg = `${pgErr?.message || ''} ${pgErr?.details || ''}`.toLowerCase();
  return code === '42P10' || msg.includes('no unique or exclusion constraint matching');
}

function isMissingRpcError(err: unknown): boolean {
  const pgErr = err as Partial<PostgrestError>;
  const code = pgErr?.code || '';
  const msg = `${pgErr?.message || ''} ${pgErr?.details || ''}`.toLowerCase();
  return (
    code === 'PGRST202' ||
    code === '42883' ||
    msg.includes('could not find the function') ||
    (msg.includes('function') && msg.includes('does not exist'))
  );
}

function isDuplicateKeyError(err: unknown): boolean {
  const pgErr = err as Partial<PostgrestError>;
  const code = pgErr?.code || '';
  const msg = `${pgErr?.message || ''} ${pgErr?.details || ''}`.toLowerCase();
  return code === '23505' || msg.includes('duplicate key');
}

export function formatAuthErrorMessage(err: unknown): string {
  const raw =
    err instanceof Error
      ? err.message
      : typeof err === 'object' && err !== null && 'message' in err
      ? String((err as { message?: unknown }).message || '')
      : '';
  const lower = raw.toLowerCase();

  if (lower.includes('invalid login credentials')) {
    return 'Неверный email или пароль. Проверьте введённые данные и попробуйте снова.';
  }
  if (lower.includes('email not confirmed')) {
    return 'Email ещё не подтверждён. Откройте письмо от Supabase и перейдите по ссылке подтверждения.';
  }
  if (lower.includes('user already registered') || lower.includes('already been registered')) {
    return 'Пользователь с таким email уже зарегистрирован. Переключитесь на вкладку «Вход в студию».';
  }
  if (lower.includes('password should be at least')) {
    return 'Пароль должен содержать минимум 6 символов.';
  }
  if (lower.includes('unable to validate email address') || lower.includes('invalid email')) {
    return 'Укажите корректный адрес электронной почты.';
  }
  if (lower.includes('rate limit') || lower.includes('too many requests')) {
    return 'Слишком много попыток. Подождите немного и попробуйте снова.';
  }
  if (lower.includes('failed to fetch') || lower.includes('network')) {
    return 'Нет связи с сервером авторизации. Проверьте интернет-соединение.';
  }
  return raw || 'Не удалось выполнить операцию авторизации.';
}

export function formatSupabaseError(
  err: PostgrestError | Error | unknown,
  httpStatus?: number
): SupabaseSyncError {
  const pgErr = err as Partial<PostgrestError> & { status?: number; statusCode?: number };
  const code = typeof pgErr?.code === 'string' ? pgErr.code : undefined;
  const status =
    typeof httpStatus === 'number'
      ? httpStatus
      : typeof pgErr?.status === 'number'
      ? pgErr.status
      : typeof pgErr?.statusCode === 'number'
      ? pgErr.statusCode
      : undefined;
  const message =
    typeof pgErr?.message === 'string' && pgErr.message
      ? pgErr.message
      : err instanceof Error
      ? err.message
      : 'Неизвестная ошибка сети или Supabase';
  const details = typeof pgErr?.details === 'string' ? pgErr.details : undefined;
  const hint = typeof pgErr?.hint === 'string' ? pgErr.hint : undefined;

  const lower = `${code || ''} ${message} ${details || ''}`.toLowerCase();

  let humanHint = 'Проверьте Project URL, Publishable / Anon Key и политики доступа в Supabase.';

  if (
    lower.includes('supabase client is not initialized') ||
    lower.includes('missing project url')
  ) {
    humanHint =
      'Не заданы параметры подключения Supabase. Проверьте настройки или сбросьте к сборке.';
  } else if (
    code === 'PGRST125' ||
    lower.includes('invalid path specified in request url')
  ) {
    humanHint =
      'Неверный формат Project URL: укажите базовый адрес проекта https://<project-ref>.supabase.co (без /rest/v1/).';
  } else if (
    code === '42P01' ||
    code === 'PGRST205' ||
    lower.includes('could not find the table') ||
    (lower.includes('relation') && lower.includes('does not exist'))
  ) {
    humanHint =
      'Не найдены таблицы Multi-Tenant схемы (studios, studio_members, studio_state). Выполните SQL-миграцию в Supabase.';
  } else if (
    lower.includes('invalid api key') ||
    lower.includes('no api key found') ||
    lower.includes('apikey')
  ) {
    humanHint =
      'Неверный API-ключ Supabase (проверьте Publishable Key sb_publishable_... или Anon JWT и Project URL). Выполните сброс к сборке.';
  } else if (
    code === '42501' ||
    status === 401 ||
    status === 403 ||
    lower.includes('row-level security') ||
    lower.includes('permission denied')
  ) {
    humanHint =
      'Доступ ограничен политиками RLS (401/403). Убедитесь, что вы вошли в аккаунт студии и политики RLS настроены по studio_id.';
  } else if (
    lower.includes('failed to fetch') ||
    lower.includes('network') ||
    lower.includes('offline') ||
    lower.includes('timeout') ||
    lower.includes('load failed') ||
    lower.includes('cors')
  ) {
    humanHint =
      'Нет ответа от сервера Supabase (офлайн или таймаут). Все правки надёжно сохранены локально и отправятся при восстановлении связи.';
  }

  return {
    code,
    status,
    message,
    details,
    hint,
    humanHint,
  };
}

function logSupabaseError(
  operation: string,
  formatted: SupabaseSyncError,
  rawError: unknown,
  level: 'error' | 'warn' = 'error'
) {
  const cfg = getActiveSupabaseConfig();
  const logger = level === 'warn' ? console.warn : console.error;
  logger(`[Студия Пульс][Supabase][${operation}] Request failed`, {
    url: cfg.url,
    configSource: cfg.source,
    code: formatted.code || 'NONE',
    status: formatted.status ?? 'N/A',
    message: formatted.message,
    details: formatted.details || null,
    hint: formatted.hint || null,
    diagnosis: formatted.humanHint,
    rawError,
  });
}

function withTimeout<T>(promise: PromiseLike<T>, timeoutMs = REQUEST_TIMEOUT_MS): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => {
      reject(new Error('Превышено время ожидания ответа от Supabase (timeout)'));
    }, timeoutMs);

    Promise.resolve(promise)
      .then((value) => {
        window.clearTimeout(timer);
        resolve(value);
      })
      .catch((err) => {
        window.clearTimeout(timer);
        reject(err);
      });
  });
}

function extractNormalizedRow(row: StudioStateRow | null | undefined): AppData | null {
  if (!row) return null;
  const candidate = row.payload ?? row.data;
  if (!candidate) return null;
  return normalizeAppData(candidate);
}

// ============================================================================
// 1. SUPABASE AUTH & MULTI-TENANT STUDIO PROVISIONING
// ============================================================================

export async function getCurrentAuthSession(): Promise<Session | null> {
  const client = getSupabaseClient();
  if (!client) return null;
  try {
    const { data, error } = await client.auth.getSession();
    if (error) {
      console.warn('[Студия Пульс][Auth] getSession error:', error.message);
      return null;
    }
    return data.session ?? null;
  } catch {
    return null;
  }
}

export function onStudioAuthStateChange(
  callback: (event: string, session: Session | null) => void
): () => void {
  const client = getSupabaseClient();
  if (!client) return () => {};
  const { data } = client.auth.onAuthStateChange((event, session) => {
    callback(event, session);
  });
  return () => {
    data.subscription.unsubscribe();
  };
}

export async function signInWithStudioEmail(
  email: string,
  password: string
): Promise<{ ok: true; session: Session; user: User } | { ok: false; error: string }> {
  const client = getSupabaseClient();
  if (!client) {
    return { ok: false, error: 'Клиент Supabase не инициализирован.' };
  }

  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail || !password) {
    return { ok: false, error: 'Укажите email и пароль.' };
  }

  try {
    const { data, error } = await client.auth.signInWithPassword({
      email: cleanEmail,
      password,
    });

    if (error || !data.session || !data.user) {
      return { ok: false, error: formatAuthErrorMessage(error) };
    }

    return { ok: true, session: data.session, user: data.user };
  } catch (err) {
    return { ok: false, error: formatAuthErrorMessage(err) };
  }
}

export async function signOutFromStudio(): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;
  try {
    await client.auth.signOut();
  } catch (err) {
    console.warn('[Студия Пульс][Auth] signOut warning:', err);
  }
}

function normalizeSubscriptionStatus(raw?: string | null): StudioSubscriptionStatus {
  const clean = (raw || '').trim().toLowerCase();
  if (!clean) return 'trial';
  return clean;
}

function isOwnerMemberRole(role?: string | null): boolean {
  const clean = (role || '').trim().toLowerCase();
  return clean === 'owner' || clean === 'director' || clean === 'admin' || clean === 'владелец';
}

function mapStudioRowToDirectoryItem(row: StudioRow): StudioDirectoryItem {
  const paidUntil = row.paid_until ?? row.subscription_ends_at ?? null;
  return {
    id: row.id,
    name: (row.name && row.name.trim()) || 'Студия без названия',
    ownerId: row.owner_id ?? null,
    subscriptionStatus: normalizeSubscriptionStatus(row.subscription_status),
    subscriptionPlan: row.subscription_plan || undefined,
    paidUntil,
    createdAt: row.created_at ?? null,
  };
}

function buildTenantContextFromRows(
  user: User,
  member: StudioMemberRow,
  studio: StudioRow | null,
  isMasterAdmin = false
): StudioTenantContext {
  const memberRole: StudioMemberRole = isMasterAdmin
    ? 'owner'
    : (member.role || 'owner').trim() || 'owner';
  const studioName =
    (studio?.name && studio.name.trim()) ||
    (typeof user.user_metadata?.studio_name === 'string' &&
      user.user_metadata.studio_name.trim()) ||
    'Моя студия';
  const paidUntil = studio?.paid_until ?? studio?.subscription_ends_at ?? null;

  return {
    userId: user.id,
    userEmail: user.email || member.email || '',
    studioId: member.studio_id,
    studioName,
    memberRole,
    isOwner: isMasterAdmin || isOwnerMemberRole(memberRole) || studio?.owner_id === user.id,
    isMasterAdmin,
    subscriptionStatus: normalizeSubscriptionStatus(studio?.subscription_status),
    subscriptionPlan: studio?.subscription_plan || undefined,
    paidUntil,
    subscriptionEndsAt: paidUntil,
  };
}

export function buildMasterAdminTenantContext(
  user: User,
  studio: StudioDirectoryItem
): StudioTenantContext {
  return {
    userId: user.id,
    userEmail: user.email || MASTER_ADMIN_EMAIL,
    studioId: studio.id,
    studioName: studio.name,
    memberRole: 'owner',
    isOwner: true,
    isMasterAdmin: true,
    subscriptionStatus: studio.subscriptionStatus,
    subscriptionPlan: studio.subscriptionPlan,
    paidUntil: studio.paidUntil ?? null,
    subscriptionEndsAt: studio.paidUntil ?? null,
  };
}

/**
 * Builds an isolated offline-only local studio context so the user is never locked out
 * if cloud tables or RPCs are temporarily unreachable or restricted by RLS.
 */
export function buildLocalFallbackTenantContext(
  user: User,
  studioNameHint?: string
): StudioTenantContext {
  const cleanEmail = (user.email || '').trim().toLowerCase();
  const isMasterAdmin = cleanEmail === MASTER_ADMIN_EMAIL;
  const metaStudioName =
    typeof user.user_metadata?.studio_name === 'string'
      ? user.user_metadata.studio_name.trim()
      : '';
  const studioName =
    (studioNameHint && studioNameHint.trim()) ||
    metaStudioName ||
    'Локальное пространство';

  return {
    userId: user.id,
    userEmail: user.email || '',
    studioId: `local_${user.id}`,
    studioName,
    memberRole: 'owner',
    isOwner: true,
    isMasterAdmin,
    subscriptionStatus: 'trial',
    paidUntil: null,
    subscriptionEndsAt: null,
  };
}

/**
 * Verifies Super-Admin (Master Developer) status against `public.platform_admins`
 * and authenticated Supabase Auth email (`roskos.handmade@gmail.com`).
 */
export async function checkIsMasterAdmin(user: User): Promise<boolean> {
  const emailMatches = (user.email || '').trim().toLowerCase() === MASTER_ADMIN_EMAIL;
  const client = getSupabaseClient();
  if (!client) {
    return emailMatches;
  }

  try {
    const { data, error } = await withTimeout(
      client
        .from(TABLE_PLATFORM_ADMINS)
        .select('user_id')
        .eq('user_id', user.id)
        .maybeSingle()
    );

    if (!error && data && (data as { user_id?: string }).user_id === user.id) {
      return true;
    }
  } catch {
    // Graceful fallback if platform_admins table is unavailable or RLS restricts non-admins
  }

  return emailMatches;
}

/**
 * Fetches all registered studios from `public.studios` for the Master-Admin studio switcher.
 */
export async function fetchAllStudiosForMasterAdmin(): Promise<{
  ok: boolean;
  studios: StudioDirectoryItem[];
  error?: SupabaseSyncError;
}> {
  const client = getSupabaseClient();
  if (!client) {
    return {
      ok: false,
      studios: [],
      error: formatSupabaseError(new Error('Supabase client is not initialized')),
    };
  }

  try {
    let res = await withTimeout(
      client
        .from(TABLE_STUDIOS)
        .select('*')
        .order('created_at', { ascending: true })
    );

    if (res.error && isMissingColumnError(res.error)) {
      res = await withTimeout(client.from(TABLE_STUDIOS).select('*'));
    }

    if (res.error) {
      const formatted = formatSupabaseError(res.error, res.status);
      logSupabaseError('fetchAllStudiosForMasterAdmin', formatted, res.error, 'warn');
      return { ok: false, studios: [], error: formatted };
    }

    const rows = Array.isArray(res.data) ? (res.data as StudioRow[]) : [];
    const studios = rows
      .filter((r) => Boolean(r && typeof r.id === 'string' && r.id.trim()))
      .map(mapStudioRowToDirectoryItem);

    return { ok: true, studios };
  } catch (err) {
    const formatted = formatSupabaseError(err);
    logSupabaseError('fetchAllStudiosForMasterAdmin', formatted, err, 'warn');
    return { ok: false, studios: [], error: formatted };
  }
}

/**
 * Extends a studio's subscription in `public.studios` by +N days (default 30):
 * sets `subscription_status = 'active'` and updates `paid_until` (with `subscription_ends_at` fallback).
 */
export async function extendStudioSubscriptionDays(
  studioId: string,
  days = 30
): Promise<
  | { ok: true; subscriptionStatus: StudioSubscriptionStatus; paidUntil: string }
  | { ok: false; error: SupabaseSyncError }
> {
  const cleanStudioId = studioId.trim();
  if (!cleanStudioId) {
    return {
      ok: false,
      error: formatSupabaseError(new Error('Отсутствует studio_id для продления подписки')),
    };
  }

  const client = getSupabaseClient();
  if (!client) {
    return {
      ok: false,
      error: formatSupabaseError(new Error('Supabase client is not initialized')),
    };
  }

  try {
    const currentRes = await withTimeout(
      client
        .from(TABLE_STUDIOS)
        .select('*')
        .eq('id', cleanStudioId)
        .maybeSingle()
    );

    const currentRow = (currentRes.data as StudioRow | null) ?? null;
    const existingDateRaw = currentRow?.paid_until ?? currentRow?.subscription_ends_at ?? null;
    const nowMs = Date.now();
    const existingMs = existingDateRaw ? Date.parse(existingDateRaw) : Number.NaN;
    const baseMs = Number.isFinite(existingMs) && existingMs > nowMs ? existingMs : nowMs;
    const nextPaidUntilIso = new Date(baseMs + days * 24 * 60 * 60 * 1000).toISOString();

    // Primary update: subscription_status = 'active' & paid_until
    let updateRes = await withTimeout(
      client
        .from(TABLE_STUDIOS)
        .update({
          subscription_status: 'active',
          paid_until: nextPaidUntilIso,
        })
        .eq('id', cleanStudioId)
        .select('*')
        .maybeSingle()
    );

    // Fallback 1: schema using subscription_ends_at instead of paid_until
    if (updateRes.error && isMissingColumnError(updateRes.error)) {
      updateRes = await withTimeout(
        client
          .from(TABLE_STUDIOS)
          .update({
            subscription_status: 'active',
            subscription_ends_at: nextPaidUntilIso,
          })
          .eq('id', cleanStudioId)
          .select('*')
          .maybeSingle()
      );
    }

    // Fallback 2: schema with only subscription_status
    if (updateRes.error && isMissingColumnError(updateRes.error)) {
      updateRes = await withTimeout(
        client
          .from(TABLE_STUDIOS)
          .update({
            subscription_status: 'active',
          })
          .eq('id', cleanStudioId)
          .select('*')
          .maybeSingle()
      );
    }

    if (updateRes.error) {
      const formatted = formatSupabaseError(updateRes.error, updateRes.status);
      logSupabaseError('extendStudioSubscriptionDays', formatted, updateRes.error);
      return { ok: false, error: formatted };
    }

    return {
      ok: true,
      subscriptionStatus: 'active',
      paidUntil: nextPaidUntilIso,
    };
  } catch (err) {
    const formatted = formatSupabaseError(err);
    logSupabaseError('extendStudioSubscriptionDays', formatted, err);
    return { ok: false, error: formatted };
  }
}

async function insertStudioRow(
  userId: string,
  studioName: string
): Promise<{ studio: StudioRow | null; error?: SupabaseSyncError }> {
  const client = getSupabaseClient();
  if (!client) {
    return {
      studio: null,
      error: formatSupabaseError(new Error('Supabase client is not initialized')),
    };
  }

  // Attempt 1: Full SaaS columns (name, owner_id, subscription_status)
  let res = await withTimeout(
    client
      .from(TABLE_STUDIOS)
      .insert({
        name: studioName,
        owner_id: userId,
        subscription_status: 'trial',
      })
      .select('*')
      .single()
  );

  // Fallback 2: Without subscription_status
  if (res.error && isMissingColumnError(res.error)) {
    res = await withTimeout(
      client
        .from(TABLE_STUDIOS)
        .insert({
          name: studioName,
          owner_id: userId,
        })
        .select('*')
        .single()
    );
  }

  // Fallback 3: Minimal (name only)
  if (res.error && isMissingColumnError(res.error)) {
    res = await withTimeout(
      client
        .from(TABLE_STUDIOS)
        .insert({
          name: studioName,
        })
        .select('*')
        .single()
    );
  }

  if (res.error || !res.data) {
    const formatted = formatSupabaseError(res.error, res.status);
    logSupabaseError('insertStudioRow', formatted, res.error, 'warn');
    return { studio: null, error: formatted };
  }

  return { studio: res.data as StudioRow };
}

async function insertStudioMemberRow(
  studioId: string,
  user: User,
  role: StudioMemberRole = 'owner'
): Promise<{ member: StudioMemberRow | null; error?: SupabaseSyncError }> {
  const client = getSupabaseClient();
  if (!client) {
    return {
      member: null,
      error: formatSupabaseError(new Error('Supabase client is not initialized')),
    };
  }

  let res = await withTimeout(
    client
      .from(TABLE_STUDIO_MEMBERS)
      .insert({
        studio_id: studioId,
        user_id: user.id,
        role,
        email: user.email || '',
      })
      .select('*')
      .single()
  );

  if (res.error && isMissingColumnError(res.error)) {
    res = await withTimeout(
      client
        .from(TABLE_STUDIO_MEMBERS)
        .insert({
          studio_id: studioId,
          user_id: user.id,
          role,
        })
        .select('*')
        .single()
    );
  }

  if (res.error && isDuplicateKeyError(res.error)) {
    return {
      member: {
        studio_id: studioId,
        user_id: user.id,
        role,
        email: user.email || '',
      },
    };
  }

  if (res.error || !res.data) {
    const formatted = formatSupabaseError(res.error, res.status);
    logSupabaseError('insertStudioMemberRow', formatted, res.error, 'warn');
    return { member: null, error: formatted };
  }

  return { member: res.data as StudioMemberRow };
}

export type ResolveStudioResult =
  | { ok: true; context: StudioTenantContext }
  | { ok: false; error: string; rawErrorMessage?: string; errorCode?: string };

/**
 * Creates a brand-new studio in `public.studios`, links the owner in `public.studio_members`,
 * and creates a clean starter record in `public.studio_state` with `brandSettings.studioName`.
 */
export async function provisionNewStudioForUser(
  user: User,
  rawStudioName: string,
  isMasterAdmin = false
): Promise<ResolveStudioResult> {
  const studioName = rawStudioName.trim() || 'Новая студия дизайна';

  const studioRes = await insertStudioRow(user.id, studioName);
  if (!studioRes.studio) {
    return {
      ok: false,
      error: studioRes.error?.humanHint || 'Не удалось создать запись студии в public.studios.',
      rawErrorMessage: studioRes.error?.message,
      errorCode: studioRes.error?.code,
    };
  }

  const studio = studioRes.studio;
  const memberRes = await insertStudioMemberRow(studio.id, user, 'owner');
  const effectiveMember: StudioMemberRow = memberRes.member || {
    studio_id: studio.id,
    user_id: user.id,
    role: 'owner',
    email: user.email || '',
  };

  const starterData = createCleanStudioStarterData(studioName);
  const stateRes = await saveStudioStateRemote(starterData, studio.id);
  if (!stateRes.ok) {
    console.warn(
      '[Студия Пульс][SaaS] Initial studio_state write deferred (will sync on mount):',
      stateRes.error
    );
  }

  return {
    ok: true,
    context: buildTenantContextFromRows(user, effectiveMember, studio, isMasterAdmin),
  };
}

/**
 * Registers a new user via Supabase Auth and immediately provisions their isolated SaaS studio
 * (`public.studios` + `public.studio_members` + clean `public.studio_state`).
 */
export async function signUpNewStudio(params: {
  studioName: string;
  email: string;
  password: string;
}): Promise<
  | {
      ok: true;
      requiresEmailConfirmation: boolean;
      session?: Session;
      context?: StudioTenantContext;
    }
  | { ok: false; error: string }
> {
  const client = getSupabaseClient();
  if (!client) {
    return { ok: false, error: 'Клиент Supabase не инициализирован.' };
  }

  const studioName = params.studioName.trim();
  const cleanEmail = params.email.trim().toLowerCase();
  const password = params.password;

  if (!studioName) {
    return { ok: false, error: 'Укажите название вашей дизайн-студии.' };
  }
  if (!cleanEmail) {
    return { ok: false, error: 'Укажите рабочий email.' };
  }
  if (password.length < 6) {
    return { ok: false, error: 'Пароль должен содержать минимум 6 символов.' };
  }

  try {
    const { data, error } = await client.auth.signUp({
      email: cleanEmail,
      password,
      options: {
        data: {
          studio_name: studioName,
        },
      },
    });

    if (error) {
      return { ok: false, error: formatAuthErrorMessage(error) };
    }

    if (!data.user) {
      return { ok: false, error: 'Не удалось завершить регистрацию аккаунта.' };
    }

    // If email confirmation is required on the Supabase project, session is null until verified
    if (!data.session) {
      return {
        ok: true,
        requiresEmailConfirmation: true,
      };
    }

    // Check whether a DB trigger already provisioned the studio; otherwise provision directly
    const resolved = await resolveUserStudioContext(data.user, studioName);
    if (!resolved.ok) {
      return { ok: false, error: resolved.error };
    }

    return {
      ok: true,
      requiresEmailConfirmation: false,
      session: data.session,
      context: resolved.context,
    };
  } catch (err) {
    return { ok: false, error: formatAuthErrorMessage(err) };
  }
}

interface EnsureRpcParsed {
  studioId: string;
  studioName?: string;
  memberRole?: string;
  subscriptionStatus?: string;
  subscriptionPlan?: string;
  paidUntil?: string | null;
  isOwner?: boolean;
  isMasterAdmin?: boolean;
}

function parseEnsureUserStudioRpcPayload(rpcData: unknown): EnsureRpcParsed | null {
  if (!rpcData) return null;

  if (typeof rpcData === 'string' && rpcData.trim()) {
    return { studioId: rpcData.trim() };
  }

  const raw = Array.isArray(rpcData) ? rpcData[0] : rpcData;
  if (!raw) return null;

  if (typeof raw === 'string' && raw.trim()) {
    return { studioId: raw.trim() };
  }

  if (typeof raw !== 'object') return null;

  const rec = raw as Record<string, unknown>;
  const nestedStudio =
    rec.studio && typeof rec.studio === 'object'
      ? (rec.studio as Record<string, unknown>)
      : null;

  const studioIdCandidate =
    rec.studio_id ?? rec.studioId ?? nestedStudio?.id ?? rec.id ?? null;
  const studioId = typeof studioIdCandidate === 'string' ? studioIdCandidate.trim() : '';
  if (!studioId) return null;

  const nameCandidate =
    rec.studio_name ?? rec.studioName ?? nestedStudio?.name ?? rec.name ?? null;
  const roleCandidate = rec.member_role ?? rec.memberRole ?? rec.role ?? null;
  const subStatusCandidate =
    rec.subscription_status ??
    rec.subscriptionStatus ??
    nestedStudio?.subscription_status ??
    null;
  const subPlanCandidate =
    rec.subscription_plan ?? rec.subscriptionPlan ?? nestedStudio?.subscription_plan ?? null;
  const paidUntilCandidate =
    rec.paid_until ??
    rec.paidUntil ??
    rec.subscription_ends_at ??
    rec.subscriptionEndsAt ??
    nestedStudio?.paid_until ??
    nestedStudio?.subscription_ends_at ??
    null;

  return {
    studioId,
    studioName: typeof nameCandidate === 'string' && nameCandidate.trim() ? nameCandidate.trim() : undefined,
    memberRole: typeof roleCandidate === 'string' && roleCandidate.trim() ? roleCandidate.trim() : undefined,
    subscriptionStatus:
      typeof subStatusCandidate === 'string' && subStatusCandidate.trim()
        ? subStatusCandidate.trim()
        : undefined,
    subscriptionPlan:
      typeof subPlanCandidate === 'string' && subPlanCandidate.trim()
        ? subPlanCandidate.trim()
        : undefined,
    paidUntil:
      typeof paidUntilCandidate === 'string' && paidUntilCandidate.trim()
        ? paidUntilCandidate.trim()
        : null,
    isOwner: typeof rec.is_owner === 'boolean' ? rec.is_owner : typeof rec.isOwner === 'boolean' ? rec.isOwner : undefined,
    isMasterAdmin:
      typeof rec.is_master_admin === 'boolean'
        ? rec.is_master_admin
        : typeof rec.isMasterAdmin === 'boolean'
        ? rec.isMasterAdmin
        : undefined,
  };
}

/**
 * Resolves the authenticated user's active tenant studio:
 * 1. Primary path: `supabase.rpc('ensure_user_studio')` (accepts preloaded result from App.tsx).
 * 2. Fallback path: queries `public.studio_members` and `public.studios`, or auto-provisions
 *    a new studio when none exists yet.
 * Always propagates the real `error.message` on failure so UI diagnostics stay transparent.
 */
export async function resolveUserStudioContext(
  user: User,
  studioNameHint?: string,
  preloadedEnsureRpc?: { data: unknown; error: PostgrestError | Error | null; status?: number }
): Promise<ResolveStudioResult> {
  const client = getSupabaseClient();
  if (!client) {
    return {
      ok: false,
      error: 'Клиент Supabase не инициализирован.',
      rawErrorMessage: 'Supabase client is not initialized',
    };
  }

  let lastError: SupabaseSyncError | null = null;

  try {
    const isMasterAdmin = await checkIsMasterAdmin(user);

    // STEP 1: Primary SECURITY DEFINER RPC `ensure_user_studio`
    let rpcResult = preloadedEnsureRpc;
    if (!rpcResult) {
      const rpcRes = await withTimeout(client.rpc('ensure_user_studio'));
      rpcResult = {
        data: rpcRes.data,
        error: rpcRes.error,
        status: rpcRes.status,
      };
    }

    if (rpcResult.error && isMissingRpcError(rpcResult.error) && studioNameHint?.trim()) {
      const namedRpcRes = await withTimeout(
        client.rpc('ensure_user_studio', { p_studio_name: studioNameHint.trim() })
      );
      if (!namedRpcRes.error) {
        rpcResult = {
          data: namedRpcRes.data,
          error: null,
          status: namedRpcRes.status,
        };
      }
    }

    if (rpcResult.error) {
      const formattedRpc = formatSupabaseError(rpcResult.error, rpcResult.status);
      // Only keep non-404 RPC error as diagnostic candidate (404 means RPC not deployed yet -> silent fallback)
      if (!isMissingRpcError(rpcResult.error)) {
        lastError = formattedRpc;
        logSupabaseError('ensure_user_studio', formattedRpc, rpcResult.error, 'warn');
      } else {
        console.warn(
          '[Студия Пульс][Supabase][ensure_user_studio] RPC unavailable, falling back to public.studios:',
          formattedRpc.message
        );
      }
    } else if (rpcResult.data != null) {
      const parsed = parseEnsureUserStudioRpcPayload(rpcResult.data);
      if (parsed?.studioId) {
        let studioRow: StudioRow | null = null;
        if (!parsed.studioName || !parsed.subscriptionStatus) {
          try {
            const studioQuery = await withTimeout(
              client
                .from(TABLE_STUDIOS)
                .select('*')
                .eq('id', parsed.studioId)
                .maybeSingle()
            );
            if (!studioQuery.error && studioQuery.data) {
              studioRow = studioQuery.data as StudioRow;
            }
          } catch {
            // Optional metadata hydration — proceed with RPC payload
          }
        }

        const effectiveMaster = Boolean(isMasterAdmin || parsed.isMasterAdmin);
        const memberStub: StudioMemberRow = {
          studio_id: parsed.studioId,
          user_id: user.id,
          role: parsed.memberRole || 'owner',
          email: user.email || '',
        };
        const mergedStudio: StudioRow = {
          id: parsed.studioId,
          name: parsed.studioName ?? studioRow?.name ?? studioNameHint ?? null,
          owner_id: studioRow?.owner_id ?? (parsed.isOwner ? user.id : null),
          subscription_status:
            parsed.subscriptionStatus ?? studioRow?.subscription_status ?? 'trial',
          subscription_plan: parsed.subscriptionPlan ?? studioRow?.subscription_plan ?? null,
          paid_until: parsed.paidUntil ?? studioRow?.paid_until ?? null,
          subscription_ends_at: studioRow?.subscription_ends_at ?? null,
        };

        return {
          ok: true,
          context: buildTenantContextFromRows(user, memberStub, mergedStudio, effectiveMaster),
        };
      }
    }

    // STEP 2: Fallback query to `public.studio_members`
    const memberQuery = await withTimeout(
      client
        .from(TABLE_STUDIO_MEMBERS)
        .select('*')
        .eq('user_id', user.id)
        .limit(1)
        .maybeSingle()
    );

    if (memberQuery.error && memberQuery.error.code !== 'PGRST116') {
      const formatted = formatSupabaseError(memberQuery.error, memberQuery.status);
      lastError = formatted;
      logSupabaseError('resolveUserStudioContext:members', formatted, memberQuery.error, 'warn');
    }

    const memberRow = (memberQuery.data as StudioMemberRow | null) ?? null;

    if (memberRow?.studio_id) {
      let studioRow: StudioRow | null = null;
      try {
        const studioQuery = await withTimeout(
          client
            .from(TABLE_STUDIOS)
            .select('*')
            .eq('id', memberRow.studio_id)
            .maybeSingle()
        );
        if (!studioQuery.error && studioQuery.data) {
          studioRow = studioQuery.data as StudioRow;
        }
      } catch {
        // Proceed with memberRow if studio metadata query fails
      }

      return {
        ok: true,
        context: buildTenantContextFromRows(user, memberRow, studioRow, isMasterAdmin),
      };
    }

    // STEP 3: Fallback query to `public.studios` (by owner_id)
    const ownedStudioQuery = await withTimeout(
      client
        .from(TABLE_STUDIOS)
        .select('*')
        .eq('owner_id', user.id)
        .limit(1)
        .maybeSingle()
    );

    if (ownedStudioQuery.error && ownedStudioQuery.error.code !== 'PGRST116') {
      const formatted = formatSupabaseError(ownedStudioQuery.error, ownedStudioQuery.status);
      lastError = formatted;
      logSupabaseError('resolveUserStudioContext:studios', formatted, ownedStudioQuery.error, 'warn');
    }

    if (!ownedStudioQuery.error && ownedStudioQuery.data) {
      const ownedStudio = ownedStudioQuery.data as StudioRow;
      const memberInsert = await insertStudioMemberRow(ownedStudio.id, user, 'owner');
      const effectiveMember: StudioMemberRow = memberInsert.member || {
        studio_id: ownedStudio.id,
        user_id: user.id,
        role: 'owner',
        email: user.email || '',
      };
      return {
        ok: true,
        context: buildTenantContextFromRows(user, effectiveMember, ownedStudio, isMasterAdmin),
      };
    }

    // STEP 4: Super-Admin directory fallback — connect to first available studio in `public.studios`
    if (isMasterAdmin) {
      const directory = await fetchAllStudiosForMasterAdmin();
      if (directory.ok && directory.studios.length > 0) {
        return {
          ok: true,
          context: buildMasterAdminTenantContext(user, directory.studios[0]),
        };
      }
      if (directory.error) {
        lastError = directory.error;
      }
    }

    // STEP 5: Auto-create a studio in `public.studios` when none exist for this user
    const metaStudioName =
      typeof user.user_metadata?.studio_name === 'string'
        ? user.user_metadata.studio_name.trim()
        : '';
    const fallbackName =
      (studioNameHint && studioNameHint.trim()) ||
      metaStudioName ||
      (isMasterAdmin
        ? 'Песочница разработчика'
        : user.email
        ? `Студия ${user.email.split('@')[0]}`
        : 'Моя дизайн-студия');

    const provisioned = await provisionNewStudioForUser(user, fallbackName, isMasterAdmin);
    if (provisioned.ok) {
      return provisioned;
    }

    const bestRawMessage = provisioned.rawErrorMessage || lastError?.message;
    const bestCode = provisioned.errorCode || lastError?.code;
    return {
      ok: false,
      error: provisioned.error || lastError?.humanHint || 'Не удалось загрузить профиль студии.',
      rawErrorMessage: bestRawMessage,
      errorCode: bestCode,
    };
  } catch (err) {
    const formatted = formatSupabaseError(err);
    logSupabaseError('resolveUserStudioContext', formatted, err, 'warn');
    return {
      ok: false,
      error: formatted.humanHint,
      rawErrorMessage: formatted.message,
      errorCode: formatted.code,
    };
  }
}

// ============================================================================
// 2. STRICTLY TENANT-ISOLATED `public.studio_state` SYNC (BY `studio_id`)
// ============================================================================

export async function fetchStudioState(
  studioId: string,
  allowAuthRetry = true
): Promise<{
  ok: boolean;
  data: AppData | null;
  rowExists?: boolean;
  error?: SupabaseSyncError;
}> {
  const cleanStudioId = studioId.trim();
  if (!cleanStudioId) {
    return {
      ok: false,
      data: null,
      error: formatSupabaseError(new Error('Отсутствует studio_id для загрузки состояния студии')),
    };
  }

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    const formatted = formatSupabaseError(new Error('Network offline (navigator.onLine === false)'));
    return { ok: false, data: null, error: formatted };
  }

  const client = getSupabaseClient();
  if (!client) {
    const formatted = formatSupabaseError(
      new Error('Supabase client is not initialized (invalid or missing URL / API Key)')
    );
    logSupabaseError('fetchStudioState', formatted, null);
    return { ok: false, data: null, error: formatted };
  }

  try {
    const { data, error, status } = await withTimeout(
      client
        .from(TABLE_STUDIO_STATE)
        .select('*')
        .eq('studio_id', cleanStudioId)
        .maybeSingle()
    );

    if (error) {
      if (error.code === 'PGRST116') {
        return { ok: true, data: null, rowExists: false };
      }

      if (allowAuthRetry && isInvalidApiKeyError(error, status) && recoverFromInvalidApiKey()) {
        return fetchStudioState(cleanStudioId, false);
      }

      const formatted = formatSupabaseError(error, status);
      logSupabaseError('fetchStudioState', formatted, error);
      return { ok: false, data: null, error: formatted };
    }

    const row = data as StudioStateRow | null;
    if (!row) {
      return { ok: true, data: null, rowExists: false };
    }

    return { ok: true, data: extractNormalizedRow(row), rowExists: true };
  } catch (err) {
    const formatted = formatSupabaseError(err);
    logSupabaseError('fetchStudioState', formatted, err);
    return {
      ok: false,
      data: null,
      error: formatted,
    };
  }
}

export async function saveStudioStateRemote(
  data: AppData,
  studioId: string,
  allowAuthRetry = true
): Promise<{
  ok: boolean;
  error?: SupabaseSyncError;
}> {
  const cleanStudioId = studioId.trim();
  if (!cleanStudioId) {
    return {
      ok: false,
      error: formatSupabaseError(new Error('Отсутствует studio_id для сохранения состояния студии')),
    };
  }

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    const formatted = formatSupabaseError(new Error('Network offline (navigator.onLine === false)'));
    return { ok: false, error: formatted };
  }

  const client = getSupabaseClient();
  if (!client) {
    const formatted = formatSupabaseError(
      new Error('Supabase client is not initialized (invalid or missing URL / API Key)')
    );
    logSupabaseError('saveStudioStateRemote', formatted, null);
    return { ok: false, error: formatted };
  }

  const normalized = normalizeAppData(data) ?? data;
  const updatedAt = new Date().toISOString();

  const tryUpsert = async (
    rowBody: Record<string, unknown>,
    onConflict: 'studio_id' | 'id'
  ) =>
    withTimeout(
      client
        .from(TABLE_STUDIO_STATE)
        .upsert(rowBody, { onConflict })
    );

  try {
    // Primary write: strictly bound to studio_id, supporting (id, studio_id, payload, data, updated_at)
    let conflictTarget: 'studio_id' | 'id' = 'studio_id';
    let res = await tryUpsert(
      {
        id: cleanStudioId,
        studio_id: cleanStudioId,
        payload: normalized,
        data: normalized,
        updated_at: updatedAt,
      },
      conflictTarget
    );

    if (res.error && isOnConflictConstraintError(res.error)) {
      conflictTarget = 'id';
      res = await tryUpsert(
        {
          id: cleanStudioId,
          studio_id: cleanStudioId,
          payload: normalized,
          data: normalized,
          updated_at: updatedAt,
        },
        conflictTarget
      );
    }

    // Graceful fallback if target table only has `payload` + `updated_at` or `payload`
    if (res.error && isMissingColumnError(res.error)) {
      res = await tryUpsert(
        {
          id: cleanStudioId,
          studio_id: cleanStudioId,
          payload: normalized,
          updated_at: updatedAt,
        },
        conflictTarget
      );

      if (res.error && isMissingColumnError(res.error)) {
        res = await tryUpsert(
          {
            id: cleanStudioId,
            studio_id: cleanStudioId,
            payload: normalized,
          },
          conflictTarget
        );
      }
    }

    if (res.error) {
      if (
        allowAuthRetry &&
        isInvalidApiKeyError(res.error, res.status) &&
        recoverFromInvalidApiKey()
      ) {
        return saveStudioStateRemote(normalized, cleanStudioId, false);
      }

      const formatted = formatSupabaseError(res.error, res.status);
      logSupabaseError('saveStudioStateRemote', formatted, res.error);
      return { ok: false, error: formatted };
    }
    return { ok: true };
  } catch (err) {
    const formatted = formatSupabaseError(err);
    logSupabaseError('saveStudioStateRemote', formatted, err);
    return {
      ok: false,
      error: formatted,
    };
  }
}

export function subscribeStudioState(
  studioId: string,
  onRemoteData: (data: AppData) => void,
  onRealtimeStatus?: (status: RealtimeStatus, err?: unknown) => void
): () => void {
  const cleanStudioId = studioId.trim();
  const client = getSupabaseClient();
  if (!client || !cleanStudioId) {
    onRealtimeStatus?.('error');
    return () => {};
  }

  let channel: RealtimeChannel | null = null;
  onRealtimeStatus?.('connecting');

  try {
    channel = client
      .channel(`supabase_realtime:studio_state:${cleanStudioId}:${Date.now()}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: TABLE_STUDIO_STATE,
          filter: `studio_id=eq.${cleanStudioId}`,
        },
        (payload) => {
          try {
            const nextRow = payload.new as StudioStateRow | undefined;
            // Strict client-side tenant boundary assertion
            if (!nextRow || nextRow.studio_id !== cleanStudioId) {
              return;
            }
            const normalized = extractNormalizedRow(nextRow);
            if (normalized) {
              onRemoteData(normalized);
            }
          } catch (err) {
            console.error('[Студия Пульс][Supabase][Realtime] Malformed payload:', err);
          }
        }
      )
      .subscribe((status, err) => {
        if (status === 'SUBSCRIBED') {
          onRealtimeStatus?.('subscribed');
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          console.warn('[Студия Пульс][Supabase][Realtime] Subscription fallback to REST:', {
            status,
            error:
              err ||
              'Check Realtime publication (supabase_realtime) and RLS SELECT policy on studio_state',
          });
          onRealtimeStatus?.('error', err);
        } else if (status === 'CLOSED') {
          onRealtimeStatus?.('idle');
        }
      });
  } catch (err) {
    console.error('[Студия Пульс][Supabase][Realtime] Failed to subscribe:', err);
    onRealtimeStatus?.('error', err);
    return () => {};
  }

  return () => {
    try {
      if (channel) {
        void client.removeChannel(channel);
      }
    } catch {
      // Safe cleanup ignore
    }
  };
}

// ============================================================================
// 3. LEGACY UNASSIGNED RECORD (`id = 'main'` WITHOUT `studio_id`) DETECTION
// ============================================================================

export async function fetchLegacyUnassignedStudioState(): Promise<{
  exists: boolean;
  data: AppData | null;
  projectsCount: number;
  proposalsCount: number;
}> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { exists: false, data: null, projectsCount: 0, proposalsCount: 0 };
  }

  const client = getSupabaseClient();
  if (!client) {
    return { exists: false, data: null, projectsCount: 0, proposalsCount: 0 };
  }

  try {
    const { data, error } = await withTimeout(
      client
        .from(TABLE_STUDIO_STATE)
        .select('*')
        .eq('id', LEGACY_MAIN_ROW_ID)
        .is('studio_id', null)
        .maybeSingle()
    );

    if (error || !data) {
      return { exists: false, data: null, projectsCount: 0, proposalsCount: 0 };
    }

    const parsed = extractNormalizedRow(data as StudioStateRow);
    if (!parsed) {
      return { exists: false, data: null, projectsCount: 0, proposalsCount: 0 };
    }

    const projectsCount = parsed.projects.length;
    const proposalsCount = (parsed.proposals || []).length;
    const hasMeaningfulContent =
      projectsCount > 0 || proposalsCount > 0 || (parsed.studioExpenses || []).length > 0;

    if (!hasMeaningfulContent) {
      return { exists: false, data: null, projectsCount: 0, proposalsCount: 0 };
    }

    return {
      exists: true,
      data: parsed,
      projectsCount,
      proposalsCount,
    };
  } catch {
    return { exists: false, data: null, projectsCount: 0, proposalsCount: 0 };
  }
}

// ============================================================================
// 4. PUBLIC CLIENT GUEST LINK VIA SECURE SUPABASE RPC (NO AUTH REQUIRED)
// ============================================================================

function sanitizeRpcProjectToSnapshot(
  rawProject: Record<string, unknown>,
  rawBrand?: Partial<StudioBrandSettings> | null,
  fallbackStudioName?: string
): ClientSnapshot | null {
  const id = typeof rawProject.id === 'string' ? rawProject.id.trim() : '';
  const name = typeof rawProject.name === 'string' ? rawProject.name.trim() : '';
  if (!id || !name) return null;

  const rawLinks =
    rawProject.links && typeof rawProject.links === 'object'
      ? (rawProject.links as Record<string, unknown>)
      : {};

  const rawPaymentStages = Array.isArray(rawProject.paymentStages)
    ? rawProject.paymentStages
    : Array.isArray(rawProject.payment_stages)
    ? rawProject.payment_stages
    : [];

  const rawWorkStages = Array.isArray(rawProject.workStages)
    ? rawProject.workStages
    : Array.isArray(rawProject.work_stages)
    ? rawProject.work_stages
    : [];

  const brandResolved = resolveBrandSettings(
    rawBrand
      ? rawBrand
      : fallbackStudioName
      ? { studioName: fallbackStudioName }
      : undefined
  );

  return {
    id,
    name,
    address: typeof rawProject.address === 'string' ? rawProject.address : '',
    areaSqm: Number(rawProject.areaSqm ?? rawProject.area_sqm) || 0,
    status: (typeof rawProject.status === 'string' ? rawProject.status : 'В работе') as ClientSnapshot['status'],
    links: {
      proposalUrl:
        typeof rawLinks.proposalUrl === 'string'
          ? rawLinks.proposalUrl
          : typeof rawLinks.proposal_url === 'string'
          ? rawLinks.proposal_url
          : '',
      measurementUrl:
        typeof rawLinks.measurementUrl === 'string'
          ? rawLinks.measurementUrl
          : typeof rawLinks.measurement_url === 'string'
          ? rawLinks.measurement_url
          : '',
      folderUrl:
        typeof rawLinks.folderUrl === 'string'
          ? rawLinks.folderUrl
          : typeof rawLinks.folder_url === 'string'
          ? rawLinks.folder_url
          : '',
    },
    paymentStages: rawPaymentStages
      .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object'))
      .map((s, idx) => ({
        id: typeof s.id === 'string' ? s.id : `ps_${idx}`,
        order: Number(s.order) || idx + 1,
        title: typeof s.title === 'string' ? s.title : `Этап ${idx + 1}`,
        amount: Number(s.amount) || 0,
        dueDate: typeof s.dueDate === 'string' ? s.dueDate : '',
        isPaid: Boolean(s.isPaid),
        paidDate: typeof s.paidDate === 'string' ? s.paidDate : '',
      })),
    workStages: rawWorkStages
      .filter((w): w is Record<string, unknown> => Boolean(w && typeof w === 'object'))
      .map((w, idx) => ({
        id: typeof w.id === 'string' ? w.id : `ws_${idx}`,
        paymentStageId:
          typeof w.paymentStageId === 'string'
            ? w.paymentStageId
            : typeof w.payment_stage_id === 'string'
            ? w.payment_stage_id
            : '',
        title: typeof w.title === 'string' ? w.title : `Подэтап ${idx + 1}`,
        planStart: typeof w.planStart === 'string' ? w.planStart : '',
        planEnd: typeof w.planEnd === 'string' ? w.planEnd : '',
        actualStart: typeof w.actualStart === 'string' ? w.actualStart : '',
        actualEnd: typeof w.actualEnd === 'string' ? w.actualEnd : '',
        progress: Math.max(0, Math.min(100, Number(w.progress) || 0)),
        delayReason: (w.delayReason === 'client' || w.delayReason === 'studio'
          ? w.delayReason
          : 'none') as ClientSnapshot['workStages'][number]['delayReason'],
      })),
    brandSettings: brandResolved,
  };
}

/**
 * Loads a single client-safe project + studio branding strictly via Supabase RPC
 * `get_public_client_project(p_studio_id, p_project_id)` without requiring user login
 * and without exposing studio cashflow, payroll, or any other studio's records.
 */
export async function fetchPublicClientProject(
  studioId: string,
  projectId: string
): Promise<{
  ok: boolean;
  project: ClientSnapshot | null;
  brandSettings?: StudioBrandSettings;
  error?: SupabaseSyncError;
}> {
  const cleanStudioId = studioId.trim();
  const cleanProjectId = projectId.trim();

  if (!cleanStudioId || !cleanProjectId) {
    return {
      ok: false,
      project: null,
      error: formatSupabaseError(new Error('В ссылке отсутствуют параметры studio или project')),
    };
  }

  const client = getSupabaseClient();
  if (!client) {
    return {
      ok: false,
      project: null,
      error: formatSupabaseError(new Error('Supabase client is not initialized')),
    };
  }

  try {
    const { data, error, status } = await withTimeout(
      client.rpc('get_public_client_project', {
        p_studio_id: cleanStudioId,
        p_project_id: cleanProjectId,
      })
    );

    if (error) {
      const formatted = formatSupabaseError(error, status);
      logSupabaseError('fetchPublicClientProject', formatted, error);
      return { ok: false, project: null, error: formatted };
    }

    if (!data) {
      return { ok: true, project: null };
    }

    const payload = Array.isArray(data) ? data[0] : data;
    if (!payload || typeof payload !== 'object') {
      return { ok: true, project: null };
    }

    const record = payload as Record<string, unknown>;
    const rawProject =
      record.project && typeof record.project === 'object'
        ? (record.project as Record<string, unknown>)
        : record;

    const rawBrand =
      (record.brandSettings && typeof record.brandSettings === 'object'
        ? (record.brandSettings as Partial<StudioBrandSettings>)
        : record.brand_settings && typeof record.brand_settings === 'object'
        ? (record.brand_settings as Partial<StudioBrandSettings>)
        : rawProject.brandSettings && typeof rawProject.brandSettings === 'object'
        ? (rawProject.brandSettings as Partial<StudioBrandSettings>)
        : null) || undefined;

    const fallbackStudioName =
      typeof record.studioName === 'string'
        ? record.studioName
        : typeof record.studio_name === 'string'
        ? record.studio_name
        : undefined;

    const snapshot = sanitizeRpcProjectToSnapshot(rawProject, rawBrand, fallbackStudioName);
    if (!snapshot) {
      return { ok: true, project: null };
    }

    return {
      ok: true,
      project: snapshot,
      brandSettings: snapshot.brandSettings,
    };
  } catch (err) {
    const formatted = formatSupabaseError(err);
    logSupabaseError('fetchPublicClientProject', formatted, err);
    return { ok: false, project: null, error: formatted };
  }
}

// ============================================================================
// 5. CONNECTION DIAGNOSTIC TEST
// ============================================================================

export async function testSupabaseConnection(
  url: string,
  anonKey: string,
  studioId?: string | null
): Promise<{
  ok: boolean;
  latencyMs: number;
  rowExists?: boolean;
  error?: SupabaseSyncError;
}> {
  const startedAt = performance.now();

  const testClient = createSupabaseClientForConfig(url, anonKey);
  if (!testClient) {
    const formatted = formatSupabaseError(
      new Error('Некорректный формат Project URL (ожидается https://....supabase.co) или пустой API Key')
    );
    return {
      ok: false,
      latencyMs: Math.round(performance.now() - startedAt),
      error: formatted,
    };
  }

  try {
    const query = studioId
      ? testClient
          .from(TABLE_STUDIO_STATE)
          .select('studio_id')
          .eq('studio_id', studioId)
          .maybeSingle()
      : testClient.from(TABLE_STUDIOS).select('id').limit(1);

    const { data, error, status } = await query;
    const latencyMs = Math.round(performance.now() - startedAt);

    if (error) {
      if (error.code === 'PGRST116') {
        return {
          ok: true,
          latencyMs,
          rowExists: false,
        };
      }
      const formatted = formatSupabaseError(error, status);
      console.error('[Студия Пульс][Supabase][testConnection] Failed:', {
        url,
        code: formatted.code || 'NONE',
        status: formatted.status ?? 'N/A',
        message: formatted.message,
        details: formatted.details || null,
        hint: formatted.hint || null,
        rawError: error,
      });
      return { ok: false, latencyMs, error: formatted };
    }

    return {
      ok: true,
      latencyMs,
      rowExists: Array.isArray(data) ? data.length > 0 : Boolean(data),
    };
  } catch (err) {
    const latencyMs = Math.round(performance.now() - startedAt);
    const formatted = formatSupabaseError(err);
    console.error('[Студия Пульс][Supabase][testConnection] Network exception:', {
      url,
      message: formatted.message,
      rawError: err,
    });
    return { ok: false, latencyMs, error: formatted };
  }
}
