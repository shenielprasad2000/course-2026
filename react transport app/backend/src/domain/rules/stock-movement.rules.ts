import type { MovementType } from '../entities/stock-movement';
import { BusinessRuleError } from '../shared/errors';

export interface MovementShape {
  readonly movement_type: MovementType;
  readonly from_location_id: number | null;
  readonly to_location_id: number | null;
  readonly quantity: number;
  readonly reason_code: string | null;
  readonly shipment_id: number | null;
  readonly order_id: number | null;
}

export interface StockDelta {
  readonly locationId: number;
  readonly delta: number;
}

/**
 * RECEIPT has no source, DISPATCH has no destination, TRANSFER has both (and they differ),
 * ADJUSTMENT touches exactly one location and must say why.
 */
export function assertMovementShape(m: MovementShape): void {
  const { from_location_id: from, to_location_id: to } = m;
  switch (m.movement_type) {
    case 'RECEIPT':
      if (from !== null || to === null) throw new BusinessRuleError('A RECEIPT needs a to_location_id and no from_location_id');
      if (m.order_id !== null) throw new BusinessRuleError('A RECEIPT cannot reference an outbound order');
      break;
    case 'DISPATCH':
      if (to !== null || from === null) throw new BusinessRuleError('A DISPATCH needs a from_location_id and no to_location_id');
      if (m.shipment_id !== null) throw new BusinessRuleError('A DISPATCH cannot reference an inbound shipment');
      break;
    case 'TRANSFER':
      if (from === null || to === null) throw new BusinessRuleError('A TRANSFER needs both from_location_id and to_location_id');
      if (from === to) throw new BusinessRuleError('A TRANSFER must move stock between two different locations');
      if (m.shipment_id !== null || m.order_id !== null) {
        throw new BusinessRuleError('A TRANSFER cannot reference a shipment or an order');
      }
      break;
    case 'ADJUSTMENT':
      if ((from === null) === (to === null)) {
        throw new BusinessRuleError('An ADJUSTMENT needs exactly one of from_location_id (decrease) or to_location_id (increase)');
      }
      if (m.reason_code === null) throw new BusinessRuleError('An ADJUSTMENT needs a reason_code');
      if (m.shipment_id !== null || m.order_id !== null) {
        throw new BusinessRuleError('An ADJUSTMENT cannot reference a shipment or an order');
      }
      break;
  }
}

/** The signed stock changes a movement causes, per location. */
export function movementDeltas(m: MovementShape): StockDelta[] {
  const deltas: StockDelta[] = [];
  if (m.from_location_id !== null) deltas.push({ locationId: m.from_location_id, delta: -m.quantity });
  if (m.to_location_id !== null) deltas.push({ locationId: m.to_location_id, delta: m.quantity });
  return deltas;
}
