export interface AppConfig {
  readonly nodeEnv: 'development' | 'test' | 'production';
  readonly port: number;
  readonly jwtSecret: string | undefined;
  readonly jwtExpiresInSeconds: number;
  readonly corsOrigins: readonly string[];
  readonly persistenceDriver: 'memory';
  readonly bootstrapAdmin: {
    readonly email: string | undefined;
    readonly password: string | undefined;
    readonly employeeNo: string | undefined;
    readonly fullName: string | undefined;
  };
}

function int(value: string | undefined, fallback: number, name: string): number {
  if (value === undefined || value === '') return fallback;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0) throw new Error(`${name} must be a positive integer`);
  return parsed;
}

function text(value: string | undefined): string | undefined {
  return value === undefined || value.trim() === '' ? undefined : value.trim();
}

/** Reads and validates configuration from environment variables (see .env.example). */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const nodeEnv = (env['NODE_ENV'] ?? 'development') as AppConfig['nodeEnv'];
  if (!['development', 'test', 'production'].includes(nodeEnv)) {
    throw new Error('NODE_ENV must be development, test or production');
  }
  const persistenceDriver = (env['PERSISTENCE_DRIVER'] ?? 'memory') as AppConfig['persistenceDriver'];
  if (persistenceDriver !== 'memory') {
    throw new Error(`PERSISTENCE_DRIVER '${String(persistenceDriver)}' is not available; supported: memory`);
  }
  const jwtSecret = text(env['JWT_SECRET']);
  if (nodeEnv === 'production' && (!jwtSecret || jwtSecret.length < 32)) {
    throw new Error('JWT_SECRET (at least 32 characters) is required in production');
  }
  return {
    nodeEnv,
    port: int(env['PORT'], 3000, 'PORT'),
    jwtSecret,
    jwtExpiresInSeconds: int(env['JWT_EXPIRES_IN_SECONDS'], 8 * 60 * 60, 'JWT_EXPIRES_IN_SECONDS'),
    corsOrigins: (env['CORS_ORIGINS'] ?? '*').split(',').map((o) => o.trim()).filter(Boolean),
    persistenceDriver,
    bootstrapAdmin: {
      email: text(env['BOOTSTRAP_ADMIN_EMAIL']),
      password: env['BOOTSTRAP_ADMIN_PASSWORD'] || undefined,
      employeeNo: text(env['BOOTSTRAP_ADMIN_EMPLOYEE_NO']),
      fullName: text(env['BOOTSTRAP_ADMIN_FULL_NAME']),
    },
  };
}
