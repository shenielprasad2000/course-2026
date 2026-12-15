import { randomBytes } from 'node:crypto';
import { createHttpApp } from '../adapters/inbound/http/create-http-app';
import { loadConfig } from './config';
import { createContainer } from './container';

/** Process entry point: load config, wire the application, seed base data, start listening. */
async function main(): Promise<void> {
  try {
    process.loadEnvFile(); // optional .env (Node >= 20.12)
  } catch {
    /* no .env file: rely on the real environment */
  }
  const config = loadConfig();
  const container = createContainer(config);

  if (container.ephemeralJwtSecret) {
    console.warn('[warn] JWT_SECRET is not set: using a random secret, so logins are lost on restart.');
  }

  let adminPassword = config.bootstrapAdmin.password;
  let adminEmail = config.bootstrapAdmin.email;
  let generated = false;
  if (!adminPassword && config.nodeEnv !== 'production') {
    adminPassword = randomBytes(9).toString('base64url');
    adminEmail ??= 'admin@axs.local';
    generated = true;
  }
  const base = await container.ensureBaseData.execute({
    adminEmail,
    adminPassword,
    adminEmployeeNo: config.bootstrapAdmin.employeeNo,
    adminFullName: config.bootstrapAdmin.fullName,
  });
  if (base.adminCreated && generated) {
    console.info(`[setup] Development admin created. Sign in with ${adminEmail} / ${adminPassword} (shown once).`);
  } else if (base.adminCreated) {
    console.info(`[setup] Admin account ${adminEmail} created.`);
  }
  if (!base.hasAdmin) {
    console.warn('[warn] No admin account exists. Set BOOTSTRAP_ADMIN_EMAIL and BOOTSTRAP_ADMIN_PASSWORD.');
  }

  const app = createHttpApp({
    useCases: container.useCases,
    corsOrigins: config.corsOrigins,
    logger: { error: (message, error) => console.error(message, error) },
  });
  const server = app.listen(config.port, () => {
    console.info(`[ready] AXS Inventory API listening on http://localhost:${config.port} (${config.persistenceDriver} persistence)`);
  });

  const shutdown = (): void => {
    server.close(() => process.exit(0));
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((error) => {
  console.error('Failed to start:', error);
  process.exit(1);
});
