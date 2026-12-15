import { type ZodType, z } from 'zod';
import type { AnyDescriptor } from '../../../../domain/shared/entity';
import { ValidationError } from '../../../../domain/shared/errors';
import type { FieldSpec } from '../../../../domain/shared/schema';

export interface BodyOptions {
  /** Columns left out of the request DTO. */
  readonly omit?: readonly string[];
  /** Columns that are required in the domain but may be absent in the request (a use case fills them in). */
  readonly optional?: readonly string[];
  /** Extra, non-column properties (e.g. `password`). */
  readonly extra?: Record<string, ZodType>;
}

function scalar(spec: FieldSpec): ZodType {
  switch (spec.kind) {
    case 'int': {
      let t = z.number().int();
      if (spec.min !== undefined) t = t.min(spec.min);
      if (spec.max !== undefined) t = t.max(spec.max);
      return t;
    }
    case 'decimal': {
      let t = z.number();
      if (spec.min !== undefined) t = t.min(spec.min);
      if (spec.max !== undefined) t = t.max(spec.max);
      return t;
    }
    case 'boolean':
      return z.boolean();
    case 'datetime':
      return z.string().refine((v) => !Number.isNaN(Date.parse(v)), { message: 'must be an ISO-8601 date-time' });
    case 'enum':
      return z.enum([...(spec.values ?? [])] as [string, ...string[]]);
    case 'string':
      return spec.max === undefined ? z.string() : z.string().max(spec.max);
  }
}

/**
 * Derives the request DTO (shape validation) from the domain schema, so the REST contract can
 * never drift from the ERD. Business invariants are still enforced by the domain itself.
 */
export function bodySchema(descriptor: AnyDescriptor, mode: 'create' | 'update', options: BodyOptions = {}) {
  const shape: Record<string, ZodType> = {};
  for (const [key, spec] of Object.entries(descriptor.schema as Record<string, FieldSpec>)) {
    if (spec.readOnly || spec.hidden || options.omit?.includes(key)) continue;
    let type = scalar(spec);
    if (spec.nullable) type = type.nullable();
    const optional = mode === 'update' || spec.nullable || spec.default !== undefined || options.optional?.includes(key);
    shape[key] = optional ? type.optional() : type;
  }
  return z.strictObject({ ...shape, ...(options.extra ?? {}) });
}

/** Parses `body` or throws a ValidationError that lists every offending field. */
export function parseBody<T>(schema: ZodType<T>, body: unknown): T {
  const result = schema.safeParse(body ?? {});
  if (result.success) return result.data;
  const issues = result.error.issues.map((issue) => ({
    field:
      issue.code === 'unrecognized_keys'
        ? issue.keys.join(', ')
        : issue.path.join('.') || '(body)',
    message: issue.code === 'unrecognized_keys' ? 'is not a known field' : issue.message,
  }));
  throw new ValidationError(`Validation failed: ${issues.map((i) => `${i.field} ${i.message}`).join('; ')}`, issues);
}
