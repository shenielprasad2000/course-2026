import { Router } from 'express';
import { z } from 'zod';
import type { AppUseCases } from '../../../../application/ports/inbound/app-use-cases';
import { userWarehouseDescriptor } from '../../../../domain/entities';
import { bodySchema, parseBody } from '../dto/schema-to-zod';
import { actorOf, idParam, parseListQuery } from '../http-helpers';

/** Routes whose shape is not plain CRUD over one table. Mounted before the generic CRUD routes. */
export function notificationRouter(useCases: AppUseCases): Router {
  const router = Router();

  router.get('/mine', async (req, res) => {
    const { limit, offset } = parseListQuery(req.query);
    const unreadOnly = req.query['unread'] === 'true';
    const page = await useCases.listMyNotifications.execute({ actor: actorOf(res), unreadOnly, limit, offset });
    res.json({ data: page.items, meta: { total: page.total, limit: page.limit, offset: page.offset } });
  });

  router.post('/:id/read', async (req, res) => {
    res.json({ data: await useCases.markNotificationRead.execute({ actor: actorOf(res), id: idParam(req) }) });
  });

  return router;
}

export function userWarehouseRouter(useCases: AppUseCases): Router {
  const router = Router();
  const createSchema = bodySchema(userWarehouseDescriptor, 'create');
  const updateSchema = z.strictObject({ is_primary: z.boolean() });

  router.get('/', async (req, res) => {
    const { filters, limit, offset } = parseListQuery(req.query);
    const page = await useCases.listUserWarehouses.execute({ actor: actorOf(res), filters, limit, offset });
    res.json({ data: page.items, meta: { total: page.total, limit: page.limit, offset: page.offset } });
  });

  router.post('/', async (req, res) => {
    const data = parseBody(createSchema, req.body);
    res.status(201).json({ data: await useCases.assignUserWarehouse.execute({ actor: actorOf(res), data }) });
  });

  router.patch('/:userId/:warehouseId', async (req, res) => {
    const patch = parseBody(updateSchema, req.body);
    const data = await useCases.updateUserWarehouse.execute({
      actor: actorOf(res), userId: idParam(req, 'userId'), warehouseId: idParam(req, 'warehouseId'), patch,
    });
    res.json({ data });
  });

  router.delete('/:userId/:warehouseId', async (req, res) => {
    await useCases.unassignUserWarehouse.execute({
      actor: actorOf(res), userId: idParam(req, 'userId'), warehouseId: idParam(req, 'warehouseId'),
    });
    res.status(204).end();
  });

  return router;
}
