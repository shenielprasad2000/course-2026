import { defineEntity } from '../shared/entity';
import { BusinessRuleError } from '../shared/errors';
import { field } from '../shared/schema';

export interface OutboundOrderLineProps {
  order_id: number;
  item_id: number;
  qty_ordered: number;
  qty_dispatched: number;
}

export interface OutboundOrderLine extends OutboundOrderLineProps {
  line_id: number;
}

export const outboundOrderLineDescriptor = defineEntity<OutboundOrderLine, OutboundOrderLineProps>({
  name: 'outbound-order-lines',
  label: 'Outbound order line',
  idFields: ['line_id'],
  mutability: 'full',
  schema: {
    order_id: field.fk({ immutable: true }),
    item_id: field.fk(),
    qty_ordered: field.decimal({ min: 0 }),
    qty_dispatched: field.decimal({ min: 0, default: 0 }),
  },
  unique: [['order_id', 'item_id']],
  references: {
    order_id: { entity: 'outbound-orders', onDelete: 'cascade' },
    item_id: { entity: 'items' },
  },
  invariants: (p) => {
    if (p.qty_dispatched > p.qty_ordered) {
      throw new BusinessRuleError('qty_dispatched cannot exceed qty_ordered');
    }
  },
});
