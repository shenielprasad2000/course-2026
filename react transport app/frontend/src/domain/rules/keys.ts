import type { EntityMeta } from '../metadata/types';
import type { EntityRecord, RecordKey } from '../models/common';
import { formatQuantity } from '../shared/format';

/** Identity of a row: its primary key column values joined with "/". */
export function recordKey(meta: EntityMeta, record: EntityRecord): RecordKey {
  return meta.idFields.map((field) => String(record[field])).join('/');
}

/** Splits a key back into its primary key columns. */
export function keyColumns(meta: EntityMeta, key: RecordKey): Record<string, number> {
  const parts = key.split('/');
  if (parts.length !== meta.idFields.length) throw new Error(`Invalid key '${key}' for ${meta.name}`);
  return Object.fromEntries(meta.idFields.map((field, i) => [field, Number(parts[i])]));
}

/** Extra column shown in brackets after the title, so "Brake pad (BRK-001)" is unambiguous. */
const LABEL_SUFFIX: Readonly<Record<string, string>> = { items: 'sku' };

/** Short human text for a row: its title column, or "Label #id". */
export function describeRecord(meta: EntityMeta, record: EntityRecord): string {
  const title = meta.titleField ? record[meta.titleField] : undefined;
  if (typeof title === 'string' && title !== '') {
    const suffix = LABEL_SUFFIX[meta.name];
    const extra = suffix ? record[suffix] : undefined;
    return typeof extra === 'string' && extra !== '' ? `${title} (${extra})` : title;
  }
  // Stock levels and reservations come back joined with their item and location:
  // "Brake pad @ A-01-01", and for a reservation "8 × Brake pad @ A-01-01".
  const item = record['item'] as { name?: string } | null | undefined;
  const location = record['location'] as { code?: string } | null | undefined;
  if (item?.name && location?.code) {
    const quantity = record['quantity'];
    const held = meta.name === 'stock-reservations' && typeof quantity === 'number' ? `${formatQuantity(quantity)} × ` : '';
    return `${held}${item.name} @ ${location.code}`;
  }
  return `${meta.label} #${recordKey(meta, record).replace('/', '-')}`;
}
