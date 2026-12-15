import { defineEntity } from '../shared/entity';
import { field } from '../shared/schema';

export interface StockReservationProps {
  order_id: number;
  item_id: number;
  location_id: number;
  quantity: number;
}

export interface StockReservation extends StockReservationProps {
  reservation_id: number;
  created_at: string;
}

/**
 * Stock held back for an outbound order that is being picked (the pick list). The sum of the
 * reservations per (item, location) is STOCK_LEVELS.qty_reserved. Not part of the original ERD:
 * it is what gives qty_reserved its rule. Rows are created, trimmed and removed by the system
 * when an order starts picking, changes, is dispatched or is cancelled.
 */
export const stockReservationDescriptor = defineEntity<StockReservation, StockReservationProps>({
  name: 'stock-reservations',
  label: 'Stock reservation',
  idFields: ['reservation_id'],
  mutability: 'derived',
  schema: {
    order_id: field.fk(),
    item_id: field.fk(),
    location_id: field.fk(),
    quantity: field.decimal({ min: 0.001 }),
  },
  unique: [['order_id', 'item_id', 'location_id']],
  references: {
    order_id: { entity: 'outbound-orders', onDelete: 'cascade' },
    item_id: { entity: 'items' },
    location_id: { entity: 'locations' },
  },
  timestamps: { created: 'created_at' },
});
