import type { EntityMeta, FieldMeta } from '../metadata/types';
import type { EntityRecord } from '../models/common';
import type { FieldIssue } from '../shared/errors';

export type FormMode = 'create' | 'update';

/** What a person typed (or picked): text for most fields, booleans for switches. */
export type FormValues = Readonly<Record<string, string | boolean | null | undefined>>;

export interface BuildResult {
  readonly payload: Record<string, unknown>;
  readonly issues: FieldIssue[];
}

/** Values a person may choose for a field: everything except what only the server assigns. */
export function selectableValues(field: FieldMeta): readonly string[] {
  const system = field.systemValues ?? [];
  return (field.values ?? []).filter((value) => !system.includes(value));
}

/** True while the field holds a value only the server can change (a vehicle that is `in_use`). */
export function isLockedValue(field: FieldMeta, current: unknown): boolean {
  return typeof current === 'string' && (field.systemValues ?? []).includes(current);
}

/** Mirrors the server: why a person may not move a field from `previous` to `next`, or null. */
function systemValueIssue(field: FieldMeta, previous: unknown, next: unknown): string | null {
  const system = field.systemValues;
  if (!system || next === previous) return null;
  if (typeof next === 'string' && system.includes(next)) {
    return `'${next}' is assigned by the system and cannot be set directly`;
  }
  if (typeof previous === 'string' && system.includes(previous)) {
    return `cannot be changed while it is '${previous}'; the system decides when that ends`;
  }
  return null;
}

/** Fields a person can fill in on the given form. */
export function editableFields(meta: EntityMeta, mode: FormMode): FieldMeta[] {
  return meta.fields.filter((f) => !f.readOnly && !(mode === 'update' && f.immutable));
}

export function isRequired(meta: EntityMeta, field: FieldMeta, mode: FormMode): boolean {
  if (field.kind === 'boolean') return false;
  if (field.nullable) return false;
  if (mode === 'update') return false;
  if (field.default !== undefined) return false;
  return !meta.optionalOnCreate?.includes(field.name);
}

/** Turns raw form text into a typed value; reports a message when it cannot. */
export function parseField(field: FieldMeta, raw: string | boolean): { ok: true; value: unknown } | { ok: false; message: string } {
  if (field.kind === 'boolean') return { ok: true, value: raw === true || raw === 'true' };
  const text = typeof raw === 'string' ? raw.trim() : String(raw);
  switch (field.kind) {
    case 'int':
    case 'decimal': {
      const n = Number(text.replace(',', '.'));
      if (text === '' || !Number.isFinite(n)) return { ok: false, message: 'must be a number' };
      if (field.kind === 'int' && !Number.isInteger(n)) return { ok: false, message: 'must be a whole number' };
      if (field.min !== undefined && n < field.min) return { ok: false, message: `must be at least ${field.min}` };
      if (field.max !== undefined && n > field.max) return { ok: false, message: `must be at most ${field.max}` };
      return { ok: true, value: n };
    }
    case 'enum':
      return field.values?.includes(text)
        ? { ok: true, value: text }
        : { ok: false, message: `must be one of: ${(field.values ?? []).join(', ')}` };
    case 'datetime': {
      const time = Date.parse(text);
      return Number.isNaN(time) ? { ok: false, message: 'must be a date-time like 2026-01-31T14:30' } : { ok: true, value: new Date(time).toISOString() };
    }
    case 'string': {
      if (field.format === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text)) return { ok: false, message: 'must be a valid email address' };
      if (field.writeOnly && field.min !== undefined && text.length < field.min) return { ok: false, message: `must be at least ${field.min} characters long` };
      if (field.max !== undefined && text.length > field.max) return { ok: false, message: `must be at most ${field.max} characters long` };
      return { ok: true, value: text };
    }
  }
}

/**
 * Validates a form and builds the request body.
 * - create: required fields must be present; empty optional fields are sent as null (or omitted
 *   when the server has a default).
 * - update: only fields that differ from `initial` are sent (a PATCH), immutable fields never.
 *   A field missing from `values` is untouched; an empty string clears an optional field.
 */
export function buildPayload(meta: EntityMeta, values: FormValues, mode: FormMode, initial?: EntityRecord): BuildResult {
  const payload: Record<string, unknown> = {};
  const issues: FieldIssue[] = [];

  for (const field of editableFields(meta, mode)) {
    const raw = values[field.name];
    // On update, a field that is absent from `values` is simply not being changed.
    if (mode === 'update' && raw === undefined) continue;
    const blank = raw === undefined || raw === null || (typeof raw === 'string' && raw.trim() === '');

    if (blank) {
      if (field.kind === 'boolean') continue;
      if (isRequired(meta, field, mode)) issues.push({ field: field.name, message: 'is required' });
      else if (mode === 'update') {
        if (field.writeOnly) continue;
        if (field.nullable && initial?.[field.name] != null) payload[field.name] = null;
        else if (!field.nullable && initial?.[field.name] == null) continue;
        else if (!field.nullable) issues.push({ field: field.name, message: 'must not be empty' });
      } else if (field.nullable) payload[field.name] = null;
      continue;
    }

    const parsed = parseField(field, raw);
    if (!parsed.ok) {
      issues.push({ field: field.name, message: parsed.message });
      continue;
    }
    const systemIssue = systemValueIssue(field, mode === 'update' ? initial?.[field.name] : undefined, parsed.value);
    if (systemIssue) {
      issues.push({ field: field.name, message: systemIssue });
      continue;
    }
    if (mode === 'update' && initial && sameValue(initial[field.name], parsed.value, field)) continue;
    payload[field.name] = parsed.value;
  }
  return { payload, issues };
}

function sameValue(previous: unknown, next: unknown, field: FieldMeta): boolean {
  if (field.kind === 'datetime' && typeof previous === 'string') return Date.parse(previous) === Date.parse(String(next));
  return previous === next;
}

/** Initial form values for editing an existing row. */
export function formValuesFrom(meta: EntityMeta, record: EntityRecord): Record<string, string | boolean> {
  const values: Record<string, string | boolean> = {};
  for (const field of meta.fields) {
    const value = record[field.name];
    if (field.kind === 'boolean') values[field.name] = value === true;
    else values[field.name] = value === null || value === undefined ? '' : String(value);
  }
  return values;
}

/** Default values to pre-fill a create form (enums with a default, switches). */
export function defaultFormValues(meta: EntityMeta): Record<string, string | boolean> {
  const values: Record<string, string | boolean> = {};
  for (const field of meta.fields) {
    if (field.kind === 'boolean') values[field.name] = field.default === true;
    else if (field.default !== undefined && field.default !== 'now') values[field.name] = String(field.default);
  }
  return values;
}
