import { defineEntity } from '../shared/entity';
import { field } from '../shared/schema';
import { ALERT_TRANSITIONS, assertInitialState, assertTransition } from '../rules/status-transitions';

export const ALERT_TYPES = ['LOW_STOCK', 'DISCREPANCY', 'NEEDS_ATTENTION'] as const;
export type AlertType = (typeof ALERT_TYPES)[number];
export const ALERT_SEVERITIES = ['info', 'warning', 'critical'] as const;
export type AlertSeverityValue = (typeof ALERT_SEVERITIES)[number];
export const ALERT_STATUSES = ['open', 'acknowledged', 'resolved'] as const;
export type AlertStatus = (typeof ALERT_STATUSES)[number];

export interface StockAlertProps {
  item_id: number;
  warehouse_id: number;
  location_id: number | null;
  count_line_id: number | null;
  acknowledged_by: number | null;
  alert_type: AlertType;
  severity: AlertSeverityValue;
  status: AlertStatus;
  message: string;
  resolved_at: string | null;
}

export interface StockAlert extends StockAlertProps {
  alert_id: number;
  created_at: string;
}

export const stockAlertDescriptor = defineEntity<StockAlert, StockAlertProps>({
  name: 'stock-alerts',
  label: 'Stock alert',
  idFields: ['alert_id'],
  mutability: 'full',
  schema: {
    item_id: field.fk({ immutable: true }),
    warehouse_id: field.fk({ immutable: true }),
    location_id: field.fk({ nullable: true }),
    count_line_id: field.fk({ nullable: true }),
    acknowledged_by: field.fk({ nullable: true, readOnly: true }),
    alert_type: field.enum(ALERT_TYPES),
    severity: field.enum(ALERT_SEVERITIES, { default: 'warning' }),
    status: field.enum(ALERT_STATUSES, { default: 'open' }),
    message: field.string({ max: 500 }),
    resolved_at: field.datetime({ nullable: true, readOnly: true }),
  },
  unique: [],
  references: {
    item_id: { entity: 'items' },
    warehouse_id: { entity: 'warehouses' },
    location_id: { entity: 'locations' },
    count_line_id: { entity: 'stock-count-lines' },
    acknowledged_by: { entity: 'users' },
  },
  timestamps: { created: 'created_at' },
  searchable: ['message'],
  derive: (next, previous, now) => {
    if (previous === null) assertInitialState('Stock alert', 'open', next.status);
    else if (previous.status !== next.status) assertTransition('Stock alert', ALERT_TRANSITIONS, previous.status, next.status);
    return next.status === 'resolved' && next.resolved_at === null ? { ...next, resolved_at: now } : next;
  },
});
