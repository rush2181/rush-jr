/**
 * Connection settings (backend URL + app token).
 *
 * Build-time defaults come from EXPO_PUBLIC_* (compiled into the bundle, so never
 * secret). The user can override both in System settings; on web that override is
 * kept in this browser's localStorage, so the token is NOT part of the public site.
 * The Anthropic key never reaches the app at all.
 */
export interface Connection {
  apiUrl: string;
  appToken: string;
}

const STORAGE_KEY = 'rushjr.connection.v1';

const defaults: Connection = {
  apiUrl: process.env.EXPO_PUBLIC_RUSH_API_URL || 'http://localhost:8000',
  appToken: process.env.EXPO_PUBLIC_RUSH_APP_TOKEN || '',
};

function storage(): Storage | null {
  try {
    return typeof globalThis.localStorage === 'undefined' ? null : globalThis.localStorage;
  } catch {
    return null;
  }
}

export function normalizeUrl(url: string): string {
  return url.trim().replace(/\/+$/, '');
}

let current: Connection | null = null;

export function getConnection(): Connection {
  if (current) return current;
  let stored: Partial<Connection> = {};
  try {
    const raw = storage()?.getItem(STORAGE_KEY);
    if (raw) stored = JSON.parse(raw) as Partial<Connection>;
  } catch {
    stored = {};
  }
  current = {
    apiUrl: normalizeUrl(stored.apiUrl || defaults.apiUrl),
    appToken: stored.appToken ?? defaults.appToken,
  };
  return current;
}

/** Saves on web (localStorage). On iOS/Android it lasts until the app restarts; use .env there. */
export function saveConnection(next: Connection): Connection {
  current = { apiUrl: normalizeUrl(next.apiUrl), appToken: next.appToken.trim() };
  storage()?.setItem(STORAGE_KEY, JSON.stringify(current));
  return current;
}

export const canPersistConnection = (): boolean => storage() !== null;

export const requestTimeoutMs = 130_000;
