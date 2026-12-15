export interface AppConfig {
  readonly apiUrl: string;
  readonly apiTimeoutMs: number;
}

/**
 * Expo inlines `process.env.EXPO_PUBLIC_*` only when the variable is written out literally,
 * so every variable is listed here by name instead of passing `process.env` around.
 */
function readEnv(): Readonly<Record<string, string | undefined>> {
  return {
    EXPO_PUBLIC_API_URL: process.env.EXPO_PUBLIC_API_URL,
    EXPO_PUBLIC_API_TIMEOUT_MS: process.env.EXPO_PUBLIC_API_TIMEOUT_MS,
  };
}

/** Reads and validates the app configuration (see .env.example). */
export function loadConfig(env: Readonly<Record<string, string | undefined>> = readEnv()): AppConfig {
  const apiUrl = (env['EXPO_PUBLIC_API_URL'] ?? '').trim();
  if (apiUrl === '') {
    throw new Error('EXPO_PUBLIC_API_URL is not set. Copy .env.example to .env and set the API base URL.');
  }
  const timeout = Number(env['EXPO_PUBLIC_API_TIMEOUT_MS'] ?? 15000);
  return { apiUrl, apiTimeoutMs: Number.isFinite(timeout) && timeout > 0 ? timeout : 15000 };
}
