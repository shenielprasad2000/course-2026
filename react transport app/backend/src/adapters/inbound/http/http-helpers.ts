import type { Request, Response } from 'express';
import type { Actor } from '../../../application/security/actor';
import { AuthenticationError, ValidationError } from '../../../domain/shared/errors';

export function actorOf(res: Response): Actor {
  const actor = res.locals['actor'] as Actor | undefined;
  if (!actor) throw new AuthenticationError();
  return actor;
}

export function idParam(req: Request, name = 'id'): number {
  const value = Number(req.params[name]);
  if (!Number.isInteger(value) || value < 1) throw ValidationError.single(name, 'must be a positive integer');
  return value;
}

function optionalNumber(value: unknown, name: string): number | undefined {
  if (value === undefined || value === '') return undefined;
  const n = Number(value);
  if (!Number.isInteger(n) || n < 0) throw ValidationError.single(name, 'must be a non-negative integer');
  return n;
}

const RESERVED_QUERY_KEYS = new Set(['q', 'limit', 'offset', 'sort', 'order']);

/** Splits a query string into paging / search / sort options and plain column filters. */
export function parseListQuery(query: Request['query']) {
  const filters: Record<string, string> = {};
  for (const [key, value] of Object.entries(query)) {
    if (RESERVED_QUERY_KEYS.has(key) || value === undefined) continue;
    filters[key] = Array.isArray(value) ? value.join(',') : String(value);
  }
  const order = query['order'];
  if (order !== undefined && order !== 'asc' && order !== 'desc') {
    throw ValidationError.single('order', "must be 'asc' or 'desc'");
  }
  return {
    q: typeof query['q'] === 'string' ? query['q'] : undefined,
    limit: optionalNumber(query['limit'], 'limit'),
    offset: optionalNumber(query['offset'], 'offset'),
    sort: typeof query['sort'] === 'string' ? query['sort'] : undefined,
    order: order as 'asc' | 'desc' | undefined,
    filters,
  };
}
