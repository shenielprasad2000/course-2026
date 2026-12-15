import { defineEntity } from '../shared/entity';
import { field } from '../shared/schema';
import { CODE_TYPES } from './item-barcode';

export const SCAN_ACTIONS = ['lookup', 'receive', 'dispatch', 'transfer', 'count'] as const;
export type ScanAction = (typeof SCAN_ACTIONS)[number];

export interface ScanEventProps {
  user_id: number;
  /** null when the scanned code is not recognised. */
  item_id: number | null;
  movement_id: number | null;
  scanned_code: string;
  scan_type: (typeof CODE_TYPES)[number];
  action: ScanAction;
  device_id: string | null;
  scanned_at: string;
}

export interface ScanEvent extends ScanEventProps {
  scan_id: number;
}

/** Immutable audit trail of every scan. */
export const scanEventDescriptor = defineEntity<ScanEvent, ScanEventProps>({
  name: 'scan-events',
  label: 'Scan event',
  idFields: ['scan_id'],
  mutability: 'append_only',
  schema: {
    user_id: field.fk({ readOnly: true }),
    item_id: field.fk({ nullable: true, readOnly: true }),
    movement_id: field.fk({ nullable: true }),
    scanned_code: field.string({ max: 256 }),
    scan_type: field.enum(CODE_TYPES),
    action: field.enum(SCAN_ACTIONS),
    device_id: field.string({ nullable: true, max: 128 }),
    scanned_at: field.datetime({ default: 'now', readOnly: true }),
  },
  unique: [],
  references: {
    user_id: { entity: 'users' },
    item_id: { entity: 'items' },
    movement_id: { entity: 'stock-movements' },
  },
  searchable: ['scanned_code'],
});
