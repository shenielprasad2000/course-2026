import type { EntityName, EntityRecord, ListQuery, Page, RecordKey } from '../../../domain';

/**
 * Outbound port: how the app reads and writes ERD tables. The REST adapter is one
 * implementation; tests use an in-memory fake; a future offline cache would be another.
 */
export interface EntityRepository {
  list(entity: EntityName, query?: ListQuery): Promise<Page<EntityRecord>>;
  get(entity: EntityName, key: RecordKey): Promise<EntityRecord>;
  create(entity: EntityName, payload: Readonly<Record<string, unknown>>): Promise<EntityRecord>;
  update(entity: EntityName, key: RecordKey, patch: Readonly<Record<string, unknown>>): Promise<EntityRecord>;
  remove(entity: EntityName, key: RecordKey): Promise<void>;
}
