import { defineEntity } from '../shared/entity';
import { field } from '../shared/schema';
import { ORDER_TRANSITIONS, assertInitialState, assertTransition } from '../rules/status-transitions';

export const ORDER_STATUSES = ['pending', 'picking', 'dispatched', 'delivered', 'cancelled'] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export interface OutboundOrderProps {
  customer_id: number;
  warehouse_id: number;
  driver_id: number | null;
  vehicle_id: number | null;
  order_no: string;
  status: OrderStatus;
  dispatched_at: string | null;
  delivered_at: string | null;
}

export interface OutboundOrder extends OutboundOrderProps {
  order_id: number;
  created_at: string;
}

export const outboundOrderDescriptor = defineEntity<OutboundOrder, OutboundOrderProps>({
  name: 'outbound-orders',
  label: 'Outbound order',
  idFields: ['order_id'],
  mutability: 'full',
  schema: {
    customer_id: field.fk(),
    warehouse_id: field.fk(),
    driver_id: field.fk({ nullable: true }),
    vehicle_id: field.fk({ nullable: true }),
    order_no: field.string({ max: 64 }),
    status: field.enum(ORDER_STATUSES, { default: 'pending' }),
    dispatched_at: field.datetime({ nullable: true, readOnly: true }),
    delivered_at: field.datetime({ nullable: true, readOnly: true }),
  },
  unique: [['order_no']],
  references: {
    customer_id: { entity: 'customers' },
    warehouse_id: { entity: 'warehouses' },
    driver_id: { entity: 'users' },
    vehicle_id: { entity: 'vehicles' },
  },
  timestamps: { created: 'created_at' },
  searchable: ['order_no'],
  derive: (next, previous, now) => {
    if (previous === null) assertInitialState('Outbound order', 'pending', next.status);
    else if (previous.status !== next.status) {
      assertTransition('Outbound order', ORDER_TRANSITIONS, previous.status, next.status);
    }
    let result = next;
    if (result.status === 'dispatched' && result.dispatched_at === null) result = { ...result, dispatched_at: now };
    if (result.status === 'delivered' && result.delivered_at === null) result = { ...result, delivered_at: now };
    return result;
  },
});
