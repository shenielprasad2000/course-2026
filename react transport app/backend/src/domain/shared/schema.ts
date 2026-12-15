import { type FieldIssue, ValidationError } from './errors';
import { isValidEmail, normalizeEmail } from './value-objects/email';
import { roundQuantity } from './value-objects/quantity';

export type FieldKind = 'int' | 'string' | 'decimal' | 'boolean' | 'datetime' | 'enum';

/**
 * Declarative description of one column. The domain validates every create/update
 * against these specs, so no framework (zod, ORM, ...) is needed inside the domain.
 */
export interface FieldSpec {
  readonly kind: FieldKind;
  readonly nullable?: boolean;
  /** Literal default, or the token 'now' for datetime fields. */
  readonly default?: unknown;
  readonly values?: readonly string[];
  /** Numeric lower bound (int / decimal). */
  readonly min?: number;
  /** Numeric upper bound, or maximum length for strings. */
  readonly max?: number;
  readonly format?: 'email';
  /** Cannot be changed after the row has been created. */
  readonly immutable?: boolean;
  /** Recorded or derived by the system; rejected when sent by a client. */
  readonly readOnly?: boolean;
  /** Never exposed to clients (e.g. password_hash). Implies readOnly. */
  readonly hidden?: boolean;
  /** Foreign key to another entity. */
  readonly isReference?: boolean;
  /**
   * Enum values that only the system may assign (a vehicle becomes `in_use` by being dispatched,
   * never by a client request). Clients can neither set such a value nor move a row out of it;
   * `trusted` input and direct writes by system services are not affected.
   */
  readonly systemValues?: readonly string[];
}

type FieldOptions = Partial<Omit<FieldSpec, 'kind' | 'values'>>;

export const field = {
  fk: (o: FieldOptions = {}): FieldSpec => ({ kind: 'int', min: 1, isReference: true, ...o }),
  int: (o: FieldOptions = {}): FieldSpec => ({ kind: 'int', ...o }),
  string: (o: FieldOptions = {}): FieldSpec => ({ kind: 'string', max: 255, ...o }),
  decimal: (o: FieldOptions = {}): FieldSpec => ({ kind: 'decimal', ...o }),
  boolean: (o: FieldOptions = {}): FieldSpec => ({ kind: 'boolean', ...o }),
  datetime: (o: FieldOptions = {}): FieldSpec => ({ kind: 'datetime', ...o }),
  enum: <T extends string>(values: readonly T[], o: FieldOptions = {}): FieldSpec => ({
    kind: 'enum',
    values,
    ...o,
  }),
};

export type Schema<P> = { readonly [K in keyof P]-?: FieldSpec };

export interface BuildContext {
  /** ISO timestamp used to resolve `default: 'now'`. */
  readonly now: string;
}

type Normalised = { ok: true; value: unknown } | { ok: false; message: string };

function normaliseValue(spec: FieldSpec, value: unknown): Normalised {
  if (value === null) {
    return spec.nullable ? { ok: true, value: null } : { ok: false, message: 'must not be null' };
  }
  switch (spec.kind) {
    case 'int': {
      if (typeof value !== 'number' || !Number.isInteger(value)) return { ok: false, message: 'must be an integer' };
      return checkRange(spec, value);
    }
    case 'decimal': {
      if (typeof value !== 'number' || !Number.isFinite(value)) return { ok: false, message: 'must be a number' };
      return checkRange(spec, roundQuantity(value));
    }
    case 'boolean':
      return typeof value === 'boolean' ? { ok: true, value } : { ok: false, message: 'must be true or false' };
    case 'datetime': {
      if (typeof value !== 'string' || Number.isNaN(Date.parse(value))) {
        return { ok: false, message: 'must be an ISO-8601 date-time' };
      }
      return { ok: true, value: new Date(value).toISOString() };
    }
    case 'enum': {
      if (typeof value !== 'string' || !spec.values?.includes(value)) {
        return { ok: false, message: `must be one of: ${(spec.values ?? []).join(', ')}` };
      }
      return { ok: true, value };
    }
    case 'string': {
      if (typeof value !== 'string') return { ok: false, message: 'must be a string' };
      let text = value.trim();
      if (text.length === 0) {
        return spec.nullable ? { ok: true, value: null } : { ok: false, message: 'must not be empty' };
      }
      if (spec.format === 'email') {
        text = normalizeEmail(text);
        if (!isValidEmail(text)) return { ok: false, message: 'must be a valid email address' };
      }
      if (spec.max !== undefined && text.length > spec.max) {
        return { ok: false, message: `must be at most ${spec.max} characters long` };
      }
      return { ok: true, value: text };
    }
  }
}

function checkRange(spec: FieldSpec, value: number): Normalised {
  if (spec.min !== undefined && value < spec.min) return { ok: false, message: `must be at least ${spec.min}` };
  if (spec.max !== undefined && value > spec.max) return { ok: false, message: `must be at most ${spec.max}` };
  return { ok: true, value };
}

function asRecord(input: unknown): Record<string, unknown> {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    throw new ValidationError('Request body must be a JSON object', [{ field: '(body)', message: 'must be an object' }]);
  }
  return input as Record<string, unknown>;
}

function specsOf<P>(schema: Schema<P>): Record<string, FieldSpec> {
  return schema as unknown as Record<string, FieldSpec>;
}

function assertNoIssues(issues: FieldIssue[]): void {
  if (issues.length > 0) {
    const summary = issues.map((i) => `${i.field} ${i.message}`).join('; ');
    throw new ValidationError(`Validation failed: ${summary}`, issues);
  }
}

function isSystemManaged(spec: FieldSpec): boolean {
  return spec.readOnly === true || spec.hidden === true;
}

/** Why a client may not move a field from `current` to `next`, or null when it may. */
function systemValueIssue(spec: FieldSpec, current: unknown, next: unknown): string | null {
  const system = spec.systemValues;
  if (!system || next === current) return null;
  if (typeof next === 'string' && system.includes(next)) {
    return `'${next}' is assigned by the system and cannot be set directly`;
  }
  if (typeof current === 'string' && system.includes(current)) {
    return `cannot be changed while it is '${current}'; the system decides when that ends`;
  }
  return null;
}

/**
 * Validates client input for a new row and fills defaults. Clients may never send read-only or
 * hidden columns; `trusted` carries the values the system itself decided (acting user, resolved
 * ids, password hash...) and is merged in afterwards.
 */
export function buildProps<P extends object>(
  schema: Schema<P>,
  input: unknown,
  ctx: BuildContext,
  trusted: Partial<P> = {},
): P {
  const body = asRecord(input);
  const specs = specsOf(schema);
  const trustedValues = trusted as Record<string, unknown>;
  const issues: FieldIssue[] = [];
  const out: Record<string, unknown> = {};

  for (const key of Object.keys(body)) {
    const spec = specs[key];
    if (!spec) issues.push({ field: key, message: 'is not a known field' });
    else if (isSystemManaged(spec)) {
      issues.push({ field: key, message: 'is managed by the system and cannot be set' });
    }
  }

  for (const [key, spec] of Object.entries(specs)) {
    if (trustedValues[key] !== undefined) {
      out[key] = trustedValues[key];
      continue;
    }
    if (isSystemManaged(spec) && key in body) continue; // already reported above
    const raw = body[key];
    if (raw === undefined) {
      if (spec.default !== undefined) out[key] = spec.kind === 'datetime' && spec.default === 'now' ? ctx.now : spec.default;
      else if (spec.nullable) out[key] = null;
      else issues.push({ field: key, message: 'is required' });
      continue;
    }
    const result = normaliseValue(spec, raw);
    if (!result.ok) {
      issues.push({ field: key, message: result.message });
      continue;
    }
    const systemIssue = systemValueIssue(spec, undefined, result.value);
    if (systemIssue) issues.push({ field: key, message: systemIssue });
    else out[key] = result.value;
  }

  assertNoIssues(issues);
  return out as P;
}

/** Validates a partial update and returns the merged row (without re-running invariants). */
export function applyPatch<P extends object>(
  schema: Schema<P>,
  current: P,
  patch: unknown,
  trusted: Partial<P> = {},
): P {
  const body = asRecord(patch);
  const specs = specsOf(schema);
  const trustedValues = trusted as Record<string, unknown>;
  const currentValues = current as Record<string, unknown>;
  const issues: FieldIssue[] = [];
  const merged: Record<string, unknown> = { ...currentValues };

  for (const [key, raw] of Object.entries(body)) {
    const spec = specs[key];
    if (!spec) {
      issues.push({ field: key, message: 'is not a known field' });
      continue;
    }
    if (isSystemManaged(spec)) {
      issues.push({ field: key, message: 'is managed by the system and cannot be set' });
      continue;
    }
    if (raw === undefined) continue;
    const result = normaliseValue(spec, raw);
    if (!result.ok) {
      issues.push({ field: key, message: result.message });
      continue;
    }
    if (spec.immutable && result.value !== currentValues[key]) {
      issues.push({ field: key, message: 'cannot be changed after creation' });
      continue;
    }
    const systemIssue = systemValueIssue(spec, currentValues[key], result.value);
    if (systemIssue) {
      issues.push({ field: key, message: systemIssue });
      continue;
    }
    merged[key] = result.value;
  }

  assertNoIssues(issues);
  for (const [key, value] of Object.entries(trustedValues)) {
    if (value !== undefined) merged[key] = value;
  }
  return merged as P;
}
