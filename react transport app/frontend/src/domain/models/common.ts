/** A row as the API returns it. Columns are described by the entity registry, not by classes. */
export type EntityRecord = Readonly<Record<string, unknown>>;

/** Row identity as used in URLs: the primary key columns joined with "/" ("5" or "3/7"). */
export type RecordKey = string;

export interface Page<T> {
  readonly items: readonly T[];
  readonly total: number;
  readonly limit: number;
  readonly offset: number;
}

export interface ListQuery {
  readonly q?: string;
  readonly limit?: number;
  readonly offset?: number;
  readonly sort?: string;
  readonly order?: 'asc' | 'desc';
  /** Equality filters on columns, e.g. `{ warehouse_id: 3 }`. */
  readonly filters?: Readonly<Record<string, string | number | boolean>>;
}
