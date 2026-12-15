import { defineEntity } from '../shared/entity';
import { BusinessRuleError } from '../shared/errors';
import { field } from '../shared/schema';

export interface ItemThresholdProps {
  item_id: number;
  warehouse_id: number;
  /** Low-stock trigger. */
  min_qty: number;
  reorder_qty: number;
  max_qty: number;
}

export interface ItemThreshold extends ItemThresholdProps {
  threshold_id: number;
}

export const itemThresholdDescriptor = defineEntity<ItemThreshold, ItemThresholdProps>({
  name: 'item-thresholds',
  label: 'Item threshold',
  idFields: ['threshold_id'],
  mutability: 'full',
  schema: {
    item_id: field.fk(),
    warehouse_id: field.fk(),
    min_qty: field.decimal({ min: 0 }),
    reorder_qty: field.decimal({ min: 0 }),
    max_qty: field.decimal({ min: 0 }),
  },
  unique: [['item_id', 'warehouse_id']],
  references: { item_id: { entity: 'items' }, warehouse_id: { entity: 'warehouses' } },
  invariants: (p) => {
    if (p.min_qty > p.max_qty) throw new BusinessRuleError('min_qty cannot be greater than max_qty');
  },
});
