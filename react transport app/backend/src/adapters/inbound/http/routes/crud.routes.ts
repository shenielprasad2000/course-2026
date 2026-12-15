import { Router } from 'express';
import type { EntityUseCases } from '../../../../application/ports/inbound/crud.ports';
import type { AnyDescriptor } from '../../../../domain/shared/entity';
import { type BodyOptions, bodySchema, parseBody } from '../dto/schema-to-zod';
import { actorOf, idParam, parseListQuery } from '../http-helpers';

export interface CrudRouteOptions {
  readonly create?: BodyOptions;
  readonly update?: BodyOptions;
}

/**
 * REST adapter for one entity: GET /, GET /:id, POST /, PATCH /:id, DELETE /:id.
 * Which verbs exist follows the inbound ports the entity exposes (append-only and derived
 * tables simply have no create/update/delete use case).
 */
export function crudRouter(descriptor: AnyDescriptor, useCases: EntityUseCases, options: CrudRouteOptions = {}): Router {
  const router = Router();
  const createSchema = useCases.create ? bodySchema(descriptor, 'create', options.create) : undefined;
  const updateSchema = useCases.update ? bodySchema(descriptor, 'update', options.update) : undefined;

  router.get('/', async (req, res) => {
    const { filters, ...query } = parseListQuery(req.query);
    const page = await useCases.list.execute({ actor: actorOf(res), filters, ...query });
    res.json({ data: page.items, meta: { total: page.total, limit: page.limit, offset: page.offset } });
  });

  router.get('/:id', async (req, res) => {
    res.json({ data: await useCases.get.execute({ actor: actorOf(res), id: idParam(req) }) });
  });

  if (useCases.create && createSchema) {
    const create = useCases.create;
    router.post('/', async (req, res) => {
      const data = parseBody(createSchema, req.body);
      res.status(201).json({ data: await create.execute({ actor: actorOf(res), data }) });
    });
  }

  if (useCases.update && updateSchema) {
    const update = useCases.update;
    router.patch('/:id', async (req, res) => {
      const patch = parseBody(updateSchema, req.body);
      res.json({ data: await update.execute({ actor: actorOf(res), id: idParam(req), patch }) });
    });
  }

  if (useCases.delete) {
    const remove = useCases.delete;
    router.delete('/:id', async (req, res) => {
      await remove.execute({ actor: actorOf(res), id: idParam(req) });
      res.status(204).end();
    });
  }

  return router;
}
