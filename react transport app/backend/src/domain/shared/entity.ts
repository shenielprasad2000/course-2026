import { ValidationError } from './errors';
import { type FieldSpec, type Schema } from './schema';

export const ENTITY_NAMES = [
  'roles',
  'users',
  'user-warehouses',
  'warehouses',
  'storage-zones',
  'locations',
  'categories',
  'items',
  'item-barcodes',
  'stock-levels',
  'item-thresholds',
  'suppliers',
  'customers',
  'vehicles',
  'inbound-shipments',
  'inbound-shipment-lines',
  'outbound-orders',
  'outbound-order-lines',
  'stock-reservations',
  'stock-movements',
  'stock-counts',
  'stock-count-lines',
  'stock-alerts',
  'notifications',
  'scan-events',
] as const;

export type EntityName = (typeof ENTITY_NAMES)[number];

/**
 * full         - ordinary CRUD.
 * append_only  - immutable audit ledger: rows are created and read, never updated or deleted.
 * derived      - maintained by the system as a side effect of other use cases: read only.
 */
export type Mutability = 'full' | 'append_only' | 'derived';

export interface Reference {
  readonly entity: EntityName;
  /** What happens to this row when the referenced row is deleted. Default: restrict. */
  readonly onDelete?: 'restrict' | 'cascade';
}

/**
 * Everything the domain knows about one ERD table. `E` is the stored row, `P` the writable
 * properties (E minus surrogate id and system timestamps).
 */
export interface EntityDescriptor<E extends P, P extends object> {
  readonly name: EntityName;
  readonly label: string;
  /** Primary key columns (one for surrogate keys, two for link tables). */
  readonly idFields: ReadonlyArray<keyof E & string>;
  readonly mutability: Mutability;
  readonly schema: Schema<P>;
  /** Unique constraints; every inner array is one (possibly composite) unique key. */
  readonly unique: ReadonlyArray<ReadonlyArray<keyof P & string>>;
  readonly references: { readonly [K in keyof P & string]?: Reference };
  readonly timestamps?: { readonly created?: keyof E & string; readonly updated?: keyof E & string };
  /** Columns matched by the free-text `q` search. */
  readonly searchable?: ReadonlyArray<keyof P & string>;
  /** Cross-field rules. Throw BusinessRuleError / ValidationError when violated. */
  readonly invariants?: (props: P) => void;
  /** Computes derived columns and validates status transitions. `previous` is null on create. */
  readonly derive?: (next: P, previous: P | null, now: string) => P;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyDescriptor = EntityDescriptor<any, any>;

export function defineEntity<E extends P, P extends object>(
  descriptor: EntityDescriptor<E, P>,
): EntityDescriptor<E, P> {
  return descriptor;
}

export function hiddenFields(descriptor: AnyDescriptor): string[] {
  return Object.entries(descriptor.schema as Record<string, FieldSpec>)
    .filter(([, spec]) => spec.hidden)
    .map(([key]) => key);
}

/** Removes hidden columns (password hashes ...) before a row leaves the application. */
export function toPublic<E extends object>(descriptor: AnyDescriptor, row: E): Partial<E> {
  const hidden = new Set(hiddenFields(descriptor));
  return Object.fromEntries(Object.entries(row).filter(([key]) => !hidden.has(key))) as Partial<E>;
}

export function surrogateId(descriptor: AnyDescriptor, row: object): number {
  const key = descriptor.idFields[0] as string;
  return (row as Record<string, number>)[key] as number;
}

const ID_SPEC: FieldSpec = { kind: 'int' };

function coerceScalar(spec: FieldSpec, key: string, raw: unknown): unknown {
  const text = String(raw);
  switch (spec.kind) {
    case 'int': {
      const n = Number(text);
      if (!Number.isInteger(n)) throw ValidationError.single(key, 'must be an integer');
      return n;
    }
    case 'decimal': {
      const n = Number(text);
      if (!Number.isFinite(n)) throw ValidationError.single(key, 'must be a number');
      return n;
    }
    case 'boolean':
      if (text !== 'true' && text !== 'false') throw ValidationError.single(key, 'must be true or false');
      return text === 'true';
    case 'enum':
      if (!spec.values?.includes(text)) throw ValidationError.single(key, `must be one of: ${(spec.values ?? []).join(', ')}`);
      return text;
    default:
      return text;
  }
}

/**
 * Turns raw query-string filters (strings, optionally comma separated) into typed repository
 * filters. Only declared columns may be filtered on.
 */
export function coerceFilters(
  descriptor: AnyDescriptor,
  raw: Readonly<Record<string, unknown>>,
): Record<string, unknown> {
  const specs = descriptor.schema as Record<string, FieldSpec>;
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (value === undefined || value === '') continue;
    const spec = specs[key] ?? (descriptor.idFields.includes(key) ? ID_SPEC : undefined);
    if (!spec) throw ValidationError.single(key, 'is not a filterable field');
    const parts = String(value).split(',');
    const coerced = parts.map((p) => coerceScalar(spec, key, p.trim()));
    out[key] = coerced.length === 1 ? coerced[0] : coerced;
  }
  return out;
}

