import { defineEntity } from '../shared/entity';
import { field } from '../shared/schema';
import { assertMovementShape } from '../rules/stock-movement.rules';

export const MOVEMENT_TYPES = ['RECEIPT', 'DISPATCH', 'TRANSFER', 'ADJUSTMENT'] as const;
export type MovementType = (typeof MOVEMENT_TYPES)[number];

export interface StockMovementProps {
  item_id: number;
  from_location_id: number | null;
  to_location_id: number | null;
  performed_by: number;
  shipment_id: number | null;
  order_id: number | null;
  movement_type: MovementType;
  quantity: number;
  reason_code: string | null;
  notes: string | null;
}

export interface StockMovement extends StockMovementProps {
  movement_id: number;
  created_at: string;
}

/** Immutable audit ledger: rows are only ever appended. */
export const stockMovementDescriptor = defineEntity<StockMovement, StockMovementProps>({
  name: 'stock-movements',
  label: 'Stock movement',
  idFields: ['movement_id'],
  mutability: 'append_only',
  schema: {
    item_id: field.fk(),
    from_location_id: field.fk({ nullable: true }),
    to_location_id: field.fk({ nullable: true }),
    performed_by: field.fk({ readOnly: true }),
    shipment_id: field.fk({ nullable: true }),
    order_id: field.fk({ nullable: true }),
    movement_type: field.enum(MOVEMENT_TYPES),
    quantity: field.decimal({ min: 0.001 }),
    reason_code: field.string({ nullable: true, max: 64 }),
    notes: field.string({ nullable: true, max: 1000 }),
  },
  unique: [],
  references: {
    item_id: { entity: 'items' },
    from_location_id: { entity: 'locations' },
    to_location_id: { entity: 'locations' },
    performed_by: { entity: 'users' },
    shipment_id: { entity: 'inbound-shipments' },
    order_id: { entity: 'outbound-orders' },
  },
  timestamps: { created: 'created_at' },
  searchable: ['reason_code', 'notes'],
  invariants: (p) => assertMovementShape(p),
});
