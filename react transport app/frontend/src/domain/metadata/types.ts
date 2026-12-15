import type { EntityName } from './entity-names';

export type FieldKind = 'int' | 'string' | 'decimal' | 'boolean' | 'datetime' | 'enum';

export interface FieldMeta {
  readonly name: string;
  readonly kind: FieldKind;
  readonly nullable?: boolean;
  readonly default?: unknown;
  readonly values?: readonly string[];
  readonly min?: number;
  /** Upper bound for numbers, maximum length for strings. */
  readonly max?: number;
  readonly format?: 'email';
  /** Cannot change after the row exists. */
  readonly immutable?: boolean;
  /** Owned by the server; displayed but never sent. */
  readonly readOnly?: boolean;
  /** Sent to the server but not part of the stored row (a user's password). */
  readonly writeOnly?: boolean;
  /** Foreign key target (ERD relationship). */
  readonly references?: EntityName;
  /**
   * Enum values only the server may assign (a vehicle becomes `in_use` by being dispatched).
   * Forms never offer them, and a row that holds one cannot be moved out of it by hand.
   */
  readonly systemValues?: readonly string[];
}

/** `full` = CRUD, `append_only` = create + read (audit trail), `derived` = read only. */
export type Mutability = 'full' | 'append_only' | 'derived';

export interface EntityMeta {
  readonly name: EntityName;
  readonly label: string;
  readonly plural: string;
  readonly idFields: readonly string[];
  readonly mutability: Mutability;
  readonly titleField?: string;
  readonly subtitleField?: string;
  readonly badgeField?: string;
  readonly searchable: readonly string[];
  /** Fields that are required by the schema but optional when creating (the server fills them). */
  readonly optionalOnCreate?: readonly string[];
  readonly fields: readonly FieldMeta[];
}
