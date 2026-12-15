import { defineEntity } from '../shared/entity';
import { field } from '../shared/schema';

export interface InboundShipmentLineProps {
  shipment_id: number;
  item_id: number;
  qty_expected: number;
  qty_received: number;
}

export interface InboundShipmentLine extends InboundShipmentLineProps {
  line_id: number;
}

export const inboundShipmentLineDescriptor = defineEntity<InboundShipmentLine, InboundShipmentLineProps>({
  name: 'inbound-shipment-lines',
  label: 'Inbound shipment line',
  idFields: ['line_id'],
  mutability: 'full',
  schema: {
    shipment_id: field.fk({ immutable: true }),
    item_id: field.fk(),
    qty_expected: field.decimal({ min: 0 }),
    qty_received: field.decimal({ min: 0, default: 0 }),
  },
  unique: [['shipment_id', 'item_id']],
  references: {
    shipment_id: { entity: 'inbound-shipments', onDelete: 'cascade' },
    item_id: { entity: 'items' },
  },
});
