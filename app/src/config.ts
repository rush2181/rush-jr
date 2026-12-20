/**
 * Public client config. EXPO_PUBLIC_* values are compiled into the app bundle,
 * so nothing secret may live here. The Anthropic key exists only on the backend.
 */
export const config = {
  apiUrl: (process.env.EXPO_PUBLIC_RUSH_API_URL ?? 'http://localhost:8000').replace(/\/+$/, ''),
  appToken: process.env.EXPO_PUBLIC_RUSH_APP_TOKEN ?? '',
  requestTimeoutMs: 130_000,
} as const;
