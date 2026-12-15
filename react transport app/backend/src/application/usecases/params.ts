import { ValidationError } from '../../domain/shared/errors';
import { DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE } from './crud/entity-service';

export function optionalInt(source: Readonly<Record<string, unknown>>, key: string): number | undefined {
  const raw = source[key];
  if (raw === undefined || raw === null || raw === '') return undefined;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 1) throw ValidationError.single(key, 'must be a positive integer');
  return value;
}

export function pageParams(limit?: number, offset?: number): { limit: number; offset: number } {
  return {
    limit: Math.min(Math.max(limit ?? DEFAULT_PAGE_SIZE, 1), MAX_PAGE_SIZE),
    offset: Math.max(offset ?? 0, 0),
  };
}

export function unique<T>(values: Iterable<T>): T[] {
  return [...new Set(values)];
}
