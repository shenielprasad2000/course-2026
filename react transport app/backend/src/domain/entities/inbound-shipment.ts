import { defineEntity } from '../shared/entity';
import { field } from '../shared/schema';
import { SHIPMENT_TRANSITIONS, assertInitialState, assertTransition } from '../rules/status-transitions';

export const SHIPMENT_STATUSES = ['expected', 'receiving', 'received', 'cancelled'] as const;
export type ShipmentStatus = (typeof SHIPMENT_STATUSES)[number];

export interface InboundShipmentProps {
  supplier_id: number;
  warehouse_id: number;
  received_by: number | null;
  reference_no: string;
  status: ShipmentStatus;
  expected_at: string | null;
  received_at: string | null;
}

export interface InboundShipment extends InboundShipmentProps {
  shipment_id: number;
}

export const inboundShipmentDescriptor = defineEntity<InboundShipment, InboundShipmentProps>({
  name: 'inbound-shipments',
  label: 'Inbound shipment',
  idFields: ['shipment_id'],
  mutability: 'full',
  schema: {
    supplier_id: field.fk(),
    warehouse_id: field.fk(),
    received_by: field.fk({ nullable: true, readOnly: true }),
    reference_no: field.string({ max: 64 }),
    status: field.enum(SHIPMENT_STATUSES, { default: 'expected' }),
    expected_at: field.datetime({ nullable: true }),
    received_at: field.datetime({ nullable: true, readOnly: true }),
  },
  unique: [['reference_no']],
  references: {
    supplier_id: { entity: 'suppliers' },
    warehouse_id: { entity: 'warehouses' },
    received_by: { entity: 'users' },
  },
  searchable: ['reference_no'],
  derive: (next, previous, now) => {
    if (previous === null) assertInitialState('Inbound shipment', 'expected', next.status);
    else if (previous.status !== next.status) {
      assertTransition('Inbound shipment', SHIPMENT_TRANSITIONS, previous.status, next.status);
    }
    return next.status === 'received' && next.received_at === null ? { ...next, received_at: now } : next;
  },
});
