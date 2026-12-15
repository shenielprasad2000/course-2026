import { defineEntity } from '../shared/entity';
import { BusinessRuleError } from '../shared/errors';
import { field } from '../shared/schema';

export interface StockLevelProps {
  item_id: number;
  location_id: number;
  qty_on_hand: number;
  qty_reserved: number;
}

export interface StockLevel extends StockLevelProps {
  stock_level_id: number;
  updated_at: string;
}

/**
 * Current snapshot per (item, location), changed only by the system: stock movements move
 * qty_on_hand, order reservations (STOCK_RESERVATIONS) move qty_reserved.
 */
export const stockLevelDescriptor = defineEntity<StockLevel, StockLevelProps>({
  name: 'stock-levels',
  label: 'Stock level',
  idFields: ['stock_level_id'],
  mutability: 'derived',
  schema: {
    item_id: field.fk(),
    location_id: field.fk(),
    qty_on_hand: field.decimal({ min: 0, default: 0 }),
    qty_reserved: field.decimal({ min: 0, default: 0 }),
  },
  unique: [['item_id', 'location_id']],
  references: { item_id: { entity: 'items' }, location_id: { entity: 'locations' } },
  timestamps: { updated: 'updated_at' },
  invariants: (p) => {
    if (p.qty_reserved > p.qty_on_hand) {
      throw new BusinessRuleError('qty_reserved cannot exceed qty_on_hand');
    }
  },
});
