import { createClient, SupabaseClient } from '@supabase/supabase-js';

declare const __PULSE_SUPABASE_URL__: string | undefined;
declare const __PULSE_SUPABASE_ANON_KEY__: string | undefined;

export const DEFAULT_SUPABASE_URL = 'https://vrnyoyezgtbijnwlsflc.supabase.co';
export const DEFAULT_SUPABASE_ANON_KEY = 'sb_publishable_F8e6-6rx3OGHTqGQM4uryA_hj8pb1sS';

// Legacy alias kept for backward compatibility
export const DEFAULT_SANDBOX_SUPABASE_URL = DEFAULT_SUPABASE_URL;

export const SUPABASE_CONFIG_STORAGE_KEY = 'studio_pulse_supabase_config_sandbox_v1';

const LEGACY_CONFIG_KEYS = [
  'studio_pulse_supabase_config_v1',
];

const DEPRECATED_HOST_PATTERN = /iufvrdvwrcwyfokdvpeb\.supabase\.co/i;

export type SupabaseConfigSource = 'custom' | 'env' | 'unconfigured';

export interface SupabaseConfig {
  url: string;
  anonKey: string;
  source: SupabaseConfigSource;
}

function readNonEmpty(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value.trim().replace(/^['"]+|['"]+$/g, '').trim();
}

/**
 * Returns true if the key uses the new Supabase Publishable Key format (`sb_publishable_...`).
 */
export function isPublishableKey(key: string): boolean {
  const clean = readNonEmpty(key);
  return /^sb_publishable_/i.test(clean);
}

/**
 * Returns true strictly for a 3-segment JWT (`header.payload.signature`).
 * Used to ensure non-JWT publishable keys are NEVER sent in `Authorization: Bearer`.
 */
export function isJwtToken(token: string): boolean {
  const clean = readNonEmpty(token);
  if (!clean || isPublishableKey(clean)) return false;
  return /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(clean);
}

/**
 * Accepts both new Supabase Publishable Keys (`sb_publishable_...`)
 * and classic anon JWT keys (`eyJ...`).
 */
export function isUsableAnonKey(key: string): boolean {
  const clean = readNonEmpty(key);
  if (!clean) return false;
  if (isPublishableKey(clean)) return clean.length >= 20;
  return clean.length >= 20;
}

export function normalizeSupabaseUrl(rawUrl: string): string {
  const cleaned = readNonEmpty(rawUrl)
    .replace(/\/rest\/v1\/?$/i, '')
    .replace(/\/+$/, '');
  if (!cleaned) return '';

  try {
    const parsed = new URL(cleaned);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return cleaned;
    }

    // Standard Supabase hosted project URLs always use the origin (https://<ref>.supabase.co)
    if (/\.supabase\.(co|in|net)$/i.test(parsed.hostname)) {
      return parsed.origin;
    }

    // For self-hosted or proxied Supabase instances, strip accidental Supabase API subpaths
    const cleanPath = parsed.pathname
      .replace(/\/(rest|realtime|auth|storage|functions|graphql)\/v1(\/.*)?$/i, '')
      .replace(/\/+$/, '');

    return `${parsed.origin}${cleanPath}`;
  } catch {
    return cleaned
      .replace(/\/(rest|realtime|auth|storage|functions|graphql)\/v1(\/.*)?$/i, '')
      .replace(/\/+$/, '');
  }
}

/**
 * Builds safe headers for direct REST calls to Supabase:
 * - Always passes the key in `apikey`.
 * - Passes `Authorization: Bearer <token>` ONLY for real JWT tokens (session JWT or classic anon JWT),
 *   never for non-JWT `sb_publishable_...` keys.
 */
export function buildSupabaseRestHeaders(
  apiKey: string,
  sessionAccessToken?: string
): Record<string, string> {
  const cleanKey = readNonEmpty(apiKey);
  const headers: Record<string, string> = {};

  if (cleanKey) {
    headers.apikey = cleanKey;
  }

  const cleanSessionToken = readNonEmpty(sessionAccessToken);
  if (cleanSessionToken && isJwtToken(cleanSessionToken)) {
    headers.Authorization = `Bearer ${cleanSessionToken}`;
  } else if (cleanKey && isJwtToken(cleanKey)) {
    headers.Authorization = `Bearer ${cleanKey}`;
  }

  return headers;
}

/**
 * Custom fetch wrapper for `@supabase/supabase-js` that guarantees:
 * 1. `apikey` header is always attached.
 * 2. Any non-JWT `Authorization: Bearer sb_publishable_...` header is stripped before sending,
 *    while ALWAYS preserving real authenticated user session JWTs intact.
 */
function createPublishableSafeFetch(apiKey: string): typeof fetch {
  const cleanKey = readNonEmpty(apiKey);
  const keyIsPublishable = isPublishableKey(cleanKey);

  return (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const baseHeaders = new Headers();

    if (input instanceof Request) {
      input.headers.forEach((value, key) => {
        baseHeaders.set(key, value);
      });
    }

    if (init?.headers) {
      const initHeaders = new Headers(init.headers);
      initHeaders.forEach((value, key) => {
        baseHeaders.set(key, value);
      });
    }

    if (cleanKey && !baseHeaders.has('apikey')) {
      baseHeaders.set('apikey', cleanKey);
    }

    const authHeader = baseHeaders.get('Authorization') || baseHeaders.get('authorization');
    if (authHeader) {
      const bearerMatch = authHeader.match(/^Bearer\s+(.+)$/i);
      if (bearerMatch) {
        const bearerValue = bearerMatch[1].trim();
        // Strip Authorization strictly when it mistakenly carries a publishable key (sb_publishable_...)
        // Never strip a real user session JWT access_token
        if (
          isPublishableKey(bearerValue) ||
          (keyIsPublishable && bearerValue === cleanKey)
        ) {
          baseHeaders.delete('Authorization');
          baseHeaders.delete('authorization');
        }
      }
    }

    if (input instanceof Request) {
      const sanitizedRequest = new Request(input, {
        ...init,
        headers: baseHeaders,
      });
      return globalThis.fetch(sanitizedRequest);
    }

    return globalThis.fetch(input, {
      ...init,
      headers: baseHeaders,
    });
  };
}

function isDeprecatedSupabaseUrl(rawUrl: string): boolean {
  return DEPRECATED_HOST_PATTERN.test(readNonEmpty(rawUrl));
}

function purgeDeprecatedOverridesFromStorage(): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;

    const keysToInspect = [SUPABASE_CONFIG_STORAGE_KEY, ...LEGACY_CONFIG_KEYS];
    for (const storageKey of keysToInspect) {
      const raw = window.localStorage.getItem(storageKey);
      if (!raw) continue;
      if (DEPRECATED_HOST_PATTERN.test(raw)) {
        console.warn(
          `[Студия Пульс][Supabase] Removing outdated Supabase override from localStorage (${storageKey}); switching to StudioPulse (${DEFAULT_SUPABASE_URL}).`
        );
        window.localStorage.removeItem(storageKey);
      }
    }
  } catch {
    // Ignore storage access errors in restricted WebViews
  }
}

function readCustomConfigFromStorage(): { url: string; anonKey: string } | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    purgeDeprecatedOverridesFromStorage();

    const raw = window.localStorage.getItem(SUPABASE_CONFIG_STORAGE_KEY);
    if (!raw) return null;

    const parsed = JSON.parse(raw) as { url?: unknown; anonKey?: unknown };
    const url = normalizeSupabaseUrl(readNonEmpty(parsed?.url));
    const anonKey = readNonEmpty(parsed?.anonKey);

    if (!url || !isUsableAnonKey(anonKey) || isDeprecatedSupabaseUrl(url)) {
      window.localStorage.removeItem(SUPABASE_CONFIG_STORAGE_KEY);
      return null;
    }

    return { url, anonKey };
  } catch {
    try {
      window.localStorage.removeItem(SUPABASE_CONFIG_STORAGE_KEY);
    } catch {
      // ignore
    }
    return null;
  }
}

export function getBuildSupabaseConfig(): {
  url: string;
  anonKey: string;
  source: 'env' | 'unconfigured';
} {
  const rawEnvUrl =
    readNonEmpty(import.meta.env.VITE_SUPABASE_URL) ||
    readNonEmpty(typeof __PULSE_SUPABASE_URL__ !== 'undefined' ? __PULSE_SUPABASE_URL__ : '');

  const envUrlCandidate = normalizeSupabaseUrl(rawEnvUrl);
  const useDefaultForDeprecated = !envUrlCandidate || isDeprecatedSupabaseUrl(envUrlCandidate);
  const envUrl = useDefaultForDeprecated ? DEFAULT_SUPABASE_URL : envUrlCandidate;

  const rawEnvKey =
    readNonEmpty(import.meta.env.VITE_SUPABASE_ANON_KEY) ||
    readNonEmpty(
      typeof __PULSE_SUPABASE_ANON_KEY__ !== 'undefined' ? __PULSE_SUPABASE_ANON_KEY__ : ''
    );

  const effectiveKey =
    !useDefaultForDeprecated && isUsableAnonKey(rawEnvKey)
      ? rawEnvKey
      : DEFAULT_SUPABASE_ANON_KEY;

  return {
    url: envUrl,
    anonKey: effectiveKey,
    source: 'env',
  };
}

export function getActiveSupabaseConfig(): SupabaseConfig {
  const custom = readCustomConfigFromStorage();
  if (custom) {
    return {
      url: custom.url,
      anonKey: custom.anonKey,
      source: 'custom',
    };
  }
  return getBuildSupabaseConfig();
}

export function createSupabaseClientForConfig(
  url: string,
  anonKey: string
): SupabaseClient | null {
  try {
    const cleanUrl = normalizeSupabaseUrl(url);
    const cleanKey = readNonEmpty(anonKey);

    if (!cleanUrl || !isUsableAnonKey(cleanKey)) {
      console.warn(
        '[Студия Пульс][Supabase] Invalid URL or empty API key — client not created.',
        {
          url: cleanUrl || null,
        }
      );
      return null;
    }

    const parsed = new URL(cleanUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      throw new Error(`Unsupported URL protocol: ${parsed.protocol}`);
    }

    return createClient(cleanUrl, cleanKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
      global: {
        headers: buildSupabaseRestHeaders(cleanKey),
        fetch: createPublishableSafeFetch(cleanKey),
      },
      realtime: {
        params: {
          eventsPerSecond: 10,
        },
      },
    });
  } catch (err) {
    console.error(
      '[Студия Пульс][Supabase] Failed to initialize client, falling back to localStorage:',
      err
    );
    return null;
  }
}

export let supabase: SupabaseClient | null = null;

export function reinitializeSupabaseClient(): SupabaseClient | null {
  const config = getActiveSupabaseConfig();
  supabase = createSupabaseClientForConfig(config.url, config.anonKey);
  return supabase;
}

export function getSupabaseClient(): SupabaseClient | null {
  if (!supabase) {
    reinitializeSupabaseClient();
  }
  return supabase;
}

export function saveCustomSupabaseConfig(url: string, anonKey: string): SupabaseClient | null {
  const cleanUrl = normalizeSupabaseUrl(url);
  const cleanKey = readNonEmpty(anonKey);

  if (!cleanUrl || !isUsableAnonKey(cleanKey) || isDeprecatedSupabaseUrl(cleanUrl)) {
    clearCustomSupabaseConfig();
    return reinitializeSupabaseClient();
  }

  try {
    window.localStorage.setItem(
      SUPABASE_CONFIG_STORAGE_KEY,
      JSON.stringify({ url: cleanUrl, anonKey: cleanKey })
    );
  } catch (err) {
    console.error('[Студия Пульс][Supabase] Failed to persist custom config in localStorage:', err);
  }
  return reinitializeSupabaseClient();
}

export function clearCustomSupabaseConfig(): SupabaseClient | null {
  try {
    window.localStorage.removeItem(SUPABASE_CONFIG_STORAGE_KEY);
    purgeDeprecatedOverridesFromStorage();
  } catch {
    // Ignore storage removal errors
  }
  return reinitializeSupabaseClient();
}

/**
 * Called automatically when a 401 / Invalid API key error occurs.
 * Clears any stale custom config in localStorage and reinitializes with StudioPulse defaults.
 * Returns true if the active config was switched and a retry is worthwhile.
 */
export function recoverFromInvalidApiKey(): boolean {
  const active = getActiveSupabaseConfig();
  const hadCustom = active.source === 'custom';
  const differsFromDefault =
    active.url !== DEFAULT_SUPABASE_URL || active.anonKey !== DEFAULT_SUPABASE_ANON_KEY;

  if (hadCustom && differsFromDefault) {
    console.warn(
      '[Студия Пульс][Supabase] Detected 401 / Invalid API key — clearing cached localStorage override and switching to StudioPulse defaults.'
    );
    clearCustomSupabaseConfig();
    supabase = createSupabaseClientForConfig(DEFAULT_SUPABASE_URL, DEFAULT_SUPABASE_ANON_KEY);
    return true;
  }

  if (differsFromDefault) {
    supabase = createSupabaseClientForConfig(DEFAULT_SUPABASE_URL, DEFAULT_SUPABASE_ANON_KEY);
    return true;
  }

  return false;
}

// Initial safe creation at module load (automatically purges outdated overrides first)
purgeDeprecatedOverridesFromStorage();
reinitializeSupabaseClient();

export const SUPABASE_URL = getActiveSupabaseConfig().url;
export const SUPABASE_ANON_KEY = getActiveSupabaseConfig().anonKey;
