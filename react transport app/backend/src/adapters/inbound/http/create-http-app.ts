import cors from 'cors';
import express, { type Express } from 'express';
import type { AppUseCases } from '../../../application/ports/inbound/app-use-cases';
import { ALL_DESCRIPTORS } from '../../../domain/entities';
import { authenticate } from './middleware/authenticate';
import { type ErrorLogger, errorHandler, notFoundHandler } from './middleware/error-handler';
import { authRouter } from './routes/auth.routes';
import { type CrudRouteOptions, crudRouter } from './routes/crud.routes';
import { notificationRouter, userWarehouseRouter } from './routes/special.routes';
import { bodyExtras } from './dto/body-extras';

export interface HttpAppOptions {
  readonly useCases: AppUseCases;
  /** Allowed browser origins; ['*'] allows any. Native apps do not need CORS. */
  readonly corsOrigins: readonly string[];
  readonly logger: ErrorLogger;
}

/** Builds the Express app. It only knows the inbound ports, never concrete repositories. */
export function createHttpApp({ useCases, corsOrigins, logger }: HttpAppOptions): Express {
  const app = express();
  app.disable('x-powered-by');
  app.use(cors({ origin: corsOrigins.includes('*') ? true : [...corsOrigins] }));
  app.use(express.json({ limit: '100kb' }));

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  const requireAuth = authenticate(useCases.authenticate);
  const api = express.Router();
  api.use('/auth', authRouter(useCases, requireAuth));
  api.use(requireAuth);
  api.use('/notifications', notificationRouter(useCases));
  api.use('/user-warehouses', userWarehouseRouter(useCases));

  for (const descriptor of ALL_DESCRIPTORS) {
    const entityUseCases = useCases.entities[descriptor.name];
    if (!entityUseCases || descriptor.name === 'user-warehouses') continue;
    const options: CrudRouteOptions = bodyExtras[descriptor.name] ?? {};
    api.use(`/${descriptor.name}`, crudRouter(descriptor, entityUseCases, options));
  }

  app.use('/api/v1', api);
  app.use(notFoundHandler);
  app.use(errorHandler(logger));
  return app;
}
