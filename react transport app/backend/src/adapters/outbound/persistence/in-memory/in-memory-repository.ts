import type {
  LinkRepository, Query, Repository, Where,
} from '../../../../application/ports/outbound/repository.port';
import type { InMemoryTable } from './in-memory-table';
import { matchesSearch, matchesWhere, runQuery } from './query';

/** In-memory implementation of the Repository port for surrogate-key tables. */
export class InMemoryRepository<E extends object, K extends keyof E & string> implements Repository<E, K> {
  constructor(
    private readonly table: InMemoryTable<E>,
    private readonly idField: K,
  ) {}

  async findById(id: E[K]): Promise<E | null> {
    const row = this.table.rows.get(String(id));
    return row ? structuredClone(row) : null;
  }

  async findOne(where: Where<E>): Promise<E | null> {
    return runQuery(this.table.rows.values(), { where, limit: 1 })[0] ?? null;
  }

  async findMany(query?: Query<E>): Promise<E[]> {
    return runQuery(this.table.rows.values(), query);
  }

  async count(query?: Pick<Query<E>, 'where' | 'search'>): Promise<number> {
    let total = 0;
    for (const row of this.table.rows.values()) {
      if (matchesWhere(row, query?.where) && matchesSearch(row, query?.search)) total += 1;
    }
    return total;
  }

  async insert(data: Omit<E, K>): Promise<E> {
    this.table.sequence += 1;
    const row = { ...data, [this.idField]: this.table.sequence } as unknown as E;
    this.table.rows.set(String(this.table.sequence), structuredClone(row));
    return structuredClone(row);
  }

  async update(entity: E): Promise<E> {
    const key = String(entity[this.idField]);
    if (!this.table.rows.has(key)) throw new Error(`Cannot update missing row ${key}`);
    this.table.rows.set(key, structuredClone(entity));
    return structuredClone(entity);
  }

  async deleteById(id: E[K]): Promise<void> {
    this.table.rows.delete(String(id));
  }

  async deleteWhere(where: Where<E>): Promise<number> {
    let removed = 0;
    for (const [key, row] of [...this.table.rows]) {
      if (matchesWhere(row, where)) {
        this.table.rows.delete(key);
        removed += 1;
      }
    }
    return removed;
  }
}

/** In-memory implementation of the LinkRepository port (composite primary key). */
export class InMemoryLinkRepository<E extends object> implements LinkRepository<E> {
  constructor(
    private readonly table: InMemoryTable<E>,
    private readonly keyFields: ReadonlyArray<keyof E & string>,
  ) {}

  private keyOf(entity: E): string {
    return this.keyFields.map((f) => String(entity[f])).join(':');
  }

  async findOne(where: Where<E>): Promise<E | null> {
    return runQuery(this.table.rows.values(), { where, limit: 1 })[0] ?? null;
  }

  async findMany(query?: Query<E>): Promise<E[]> {
    return runQuery(this.table.rows.values(), query);
  }

  async count(query?: Pick<Query<E>, 'where' | 'search'>): Promise<number> {
    let total = 0;
    for (const row of this.table.rows.values()) {
      if (matchesWhere(row, query?.where) && matchesSearch(row, query?.search)) total += 1;
    }
    return total;
  }

  async save(entity: E): Promise<E> {
    this.table.rows.set(this.keyOf(entity), structuredClone(entity));
    return structuredClone(entity);
  }

  async deleteWhere(where: Where<E>): Promise<number> {
    let removed = 0;
    for (const [key, row] of [...this.table.rows]) {
      if (matchesWhere(row, where)) {
        this.table.rows.delete(key);
        removed += 1;
      }
    }
    return removed;
  }
}
