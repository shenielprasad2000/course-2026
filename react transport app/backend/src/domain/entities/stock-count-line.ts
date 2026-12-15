import { defineEntity } from '../shared/entity';
import { field } from '../shared/schema';
import { roundQuantity } from '../shared/value-objects/quantity';

export interface StockCountLineProps {
  count_id: number;
  item_id: number;
  location_id: number;
  qty_expected: number;
  qty_counted: number | null;
  /** qty_counted - qty_expected; computed by the domain. */
  variance: number | null;
}

export interface StockCountLine extends StockCountLineProps {
  count_line_id: number;
}

export const stockCountLineDescriptor = defineEntity<StockCountLine, StockCountLineProps>({
  name: 'stock-count-lines',
  label: 'Stock count line',
  idFields: ['count_line_id'],
  mutability: 'full',
  schema: {
    count_id: field.fk({ immutable: true }),
    item_id: field.fk({ immutable: true }),
    location_id: field.fk({ immutable: true }),
    qty_expected: field.decimal({ min: 0 }),
    qty_counted: field.decimal({ nullable: true, min: 0 }),
    variance: field.decimal({ nullable: true, readOnly: true }),
  },
  unique: [['count_id', 'item_id', 'location_id']],
  references: {
    count_id: { entity: 'stock-counts', onDelete: 'cascade' },
    item_id: { entity: 'items' },
    location_id: { entity: 'locations' },
  },
  derive: (next) => ({
    ...next,
    variance: next.qty_counted === null ? null : roundQuantity(next.qty_counted - next.qty_expected),
  }),
});
