import { defineEntity } from '../shared/entity';
import { field } from '../shared/schema';
import { COUNT_TRANSITIONS, assertInitialState, assertTransition } from '../rules/status-transitions';

export const COUNT_STATUSES = ['open', 'in_progress', 'closed'] as const;
export type CountStatus = (typeof COUNT_STATUSES)[number];

export interface StockCountProps {
  warehouse_id: number;
  started_by: number;
  status: CountStatus;
  started_at: string;
  closed_at: string | null;
}

export interface StockCount extends StockCountProps {
  count_id: number;
}

export const stockCountDescriptor = defineEntity<StockCount, StockCountProps>({
  name: 'stock-counts',
  label: 'Stock count',
  idFields: ['count_id'],
  mutability: 'full',
  schema: {
    warehouse_id: field.fk({ immutable: true }),
    started_by: field.fk({ readOnly: true }),
    status: field.enum(COUNT_STATUSES, { default: 'open' }),
    started_at: field.datetime({ default: 'now', readOnly: true }),
    closed_at: field.datetime({ nullable: true, readOnly: true }),
  },
  unique: [],
  references: { warehouse_id: { entity: 'warehouses' }, started_by: { entity: 'users' } },
  derive: (next, previous, now) => {
    if (previous === null) assertInitialState('Stock count', 'open', next.status);
    else if (previous.status !== next.status) assertTransition('Stock count', COUNT_TRANSITIONS, previous.status, next.status);
    return next.status === 'closed' && next.closed_at === null ? { ...next, closed_at: now } : next;
  },
});
