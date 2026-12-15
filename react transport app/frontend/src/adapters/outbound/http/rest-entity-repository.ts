import type { EntityRepository } from '../../../application';
import {
  AppError, ENTITIES, type EntityName, type EntityRecord, type ListQuery, type Page, type RecordKey, keyColumns,
} from '../../../domain';
import type { HttpClient } from './http-client';

/** EntityRepository over the REST API: one generic implementation for every ERD table. */
export class RestEntityRepository implements EntityRepository {
  constructor(private readonly http: HttpClient) {}

  async list(entity: EntityName, query: ListQuery = {}): Promise<Page<EntityRecord>> {
    const { data, meta } = await this.http.request<EntityRecord[]>({
      method: 'GET',
      path: `/${entity}`,
      query: { ...query.filters, q: query.q, limit: query.limit, offset: query.offset, sort: query.sort, order: query.order },
    });
    const items = data ?? [];
    return { items, total: meta?.total ?? items.length, limit: meta?.limit ?? items.length, offset: meta?.offset ?? 0 };
  }

  async get(entity: EntityName, key: RecordKey): Promise<EntityRecord> {
    const meta = ENTITIES[entity];
    if (meta.idFields.length > 1) {
      // Link tables (USER_WAREHOUSES) have no GET-by-id route: filter on the composite key instead.
      const page = await this.list(entity, { filters: keyColumns(meta, key), limit: 1 });
      const row = page.items[0];
      if (!row) throw new AppError('NOT_FOUND', `${meta.label} not found`);
      return row;
    }
    return (await this.http.request<EntityRecord>({ method: 'GET', path: `/${entity}/${key}` })).data;
  }

  async create(entity: EntityName, payload: Readonly<Record<string, unknown>>): Promise<EntityRecord> {
    return (await this.http.request<EntityRecord>({ method: 'POST', path: `/${entity}`, body: payload })).data;
  }

  async update(entity: EntityName, key: RecordKey, patch: Readonly<Record<string, unknown>>): Promise<EntityRecord> {
    return (await this.http.request<EntityRecord>({ method: 'PATCH', path: `/${entity}/${key}`, body: patch })).data;
  }

  async remove(entity: EntityName, key: RecordKey): Promise<void> {
    await this.http.request({ method: 'DELETE', path: `/${entity}/${key}` });
  }
}
