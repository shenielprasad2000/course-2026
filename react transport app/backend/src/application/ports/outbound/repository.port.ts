/** Exact-match filter; an array value means "any of" (SQL IN). */
export type Where<E> = { [K in keyof E]?: E[K] | ReadonlyArray<E[K]> };

export interface SearchSpec<E> {
  readonly term: string;
  readonly fields: ReadonlyArray<keyof E & string>;
}

export interface Query<E> {
  readonly where?: Where<E>;
  /** Case-insensitive "contains" match on any of the fields. */
  readonly search?: SearchSpec<E>;
  readonly orderBy?: { readonly field: keyof E & string; readonly direction?: 'asc' | 'desc' };
  readonly limit?: number;
  readonly offset?: number;
}

export interface ReadRepository<E> {
  findOne(where: Where<E>): Promise<E | null>;
  findMany(query?: Query<E>): Promise<E[]>;
  count(query?: Pick<Query<E>, 'where' | 'search'>): Promise<number>;
}

/** Outbound port for tables with a surrogate primary key `K`. */
export interface Repository<E, K extends keyof E & string> extends ReadRepository<E> {
  findById(id: E[K]): Promise<E | null>;
  /** Assigns the primary key and returns the stored row. */
  insert(data: Omit<E, K>): Promise<E>;
  /** Replaces the stored row with the same primary key. */
  update(entity: E): Promise<E>;
  deleteById(id: E[K]): Promise<void>;
  deleteWhere(where: Where<E>): Promise<number>;
}

/** Outbound port for link tables with a composite primary key. */
export interface LinkRepository<E> extends ReadRepository<E> {
  /** Insert or replace by composite key. */
  save(entity: E): Promise<E>;
  deleteWhere(where: Where<E>): Promise<number>;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyReadRepository = ReadRepository<any>;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyRepository = Repository<any, any>;
