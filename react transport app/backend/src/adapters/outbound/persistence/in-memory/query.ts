import type { Query, Where } from '../../../../application/ports/outbound/repository.port';

export function matchesWhere<E extends object>(row: E, where?: Where<E>): boolean {
  if (!where) return true;
  const record = row as Record<string, unknown>;
  for (const [key, expected] of Object.entries(where)) {
    if (expected === undefined) continue;
    const actual = record[key];
    if (Array.isArray(expected) ? !expected.includes(actual) : actual !== expected) return false;
  }
  return true;
}

export function matchesSearch<E extends object>(row: E, search?: Query<E>['search']): boolean {
  if (!search) return true;
  const term = search.term.toLowerCase();
  const record = row as Record<string, unknown>;
  return search.fields.some((field) => String(record[field] ?? '').toLowerCase().includes(term));
}

export function sortRows<E extends object>(rows: E[], orderBy?: Query<E>['orderBy']): E[] {
  if (!orderBy) return rows;
  const factor = orderBy.direction === 'desc' ? -1 : 1;
  return [...rows].sort((a, b) => {
    const left = (a as Record<string, unknown>)[orderBy.field];
    const right = (b as Record<string, unknown>)[orderBy.field];
    if (left === right) return 0;
    if (left === null || left === undefined) return 1; // nulls last
    if (right === null || right === undefined) return -1;
    return (left < right ? -1 : 1) * factor;
  });
}

export function runQuery<E extends object>(all: Iterable<E>, query: Query<E> = {}): E[] {
  const filtered = [...all].filter((row) => matchesWhere(row, query.where) && matchesSearch(row, query.search));
  const sorted = sortRows(filtered, query.orderBy);
  const start = query.offset ?? 0;
  return sorted.slice(start, query.limit === undefined ? undefined : start + query.limit).map((row) => structuredClone(row));
}
