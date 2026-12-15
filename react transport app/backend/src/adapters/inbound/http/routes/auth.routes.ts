import { Router, type RequestHandler } from 'express';
import { z } from 'zod';
import type { AppUseCases } from '../../../../application/ports/inbound/app-use-cases';
import { parseBody } from '../dto/schema-to-zod';
import { actorOf } from '../http-helpers';

const loginBody = z.strictObject({ email: z.string(), password: z.string() });

export function authRouter(useCases: AppUseCases, requireAuth: RequestHandler): Router {
  const router = Router();

  router.post('/login', async (req, res) => {
    const { email, password } = parseBody(loginBody, req.body);
    res.json({ data: await useCases.login.execute({ email, password }) });
  });

  router.get('/me', requireAuth, async (_req, res) => {
    res.json({ data: await useCases.getCurrentUser.execute({ actor: actorOf(res) }) });
  });

  return router;
}
