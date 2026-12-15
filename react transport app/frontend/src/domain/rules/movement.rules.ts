import type { FieldIssue } from '../shared/errors';
import type { MovementDraft } from '../models/stock';

/**
 * Mirrors the server's STOCK_MOVEMENTS rules so a mistake is caught before the network call:
 * RECEIPT has no source, DISPATCH no destination, TRANSFER both (different), ADJUSTMENT exactly
 * one location and a reason.
 */
export function validateMovementDraft(draft: MovementDraft): FieldIssue[] {
  const issues: FieldIssue[] = [];
  const add = (field: string, message: string): void => void issues.push({ field, message });
  const { fromLocationId: from, toLocationId: to } = draft;

  if (draft.itemId === null) add('item_id', 'is required');
  if (draft.quantity === null || !(draft.quantity > 0)) add('quantity', 'must be greater than 0');

  switch (draft.movementType) {
    case 'RECEIPT':
      if (to === null) add('to_location_id', 'is required for a receipt');
      if (from !== null) add('from_location_id', 'must be empty for a receipt');
      if (draft.orderId !== null) add('order_id', 'cannot be set on a receipt');
      break;
    case 'DISPATCH':
      if (from === null) add('from_location_id', 'is required for a dispatch');
      if (to !== null) add('to_location_id', 'must be empty for a dispatch');
      if (draft.shipmentId !== null) add('shipment_id', 'cannot be set on a dispatch');
      break;
    case 'TRANSFER':
      if (from === null) add('from_location_id', 'is required for a transfer');
      if (to === null) add('to_location_id', 'is required for a transfer');
      if (from !== null && from === to) add('to_location_id', 'must differ from the source location');
      if (draft.shipmentId !== null || draft.orderId !== null) add('order_id', 'a transfer cannot reference a shipment or order');
      break;
    case 'ADJUSTMENT':
      if ((from === null) === (to === null)) add('from_location_id', 'an adjustment needs exactly one location (from = decrease, to = increase)');
      if (draft.reasonCode === null || draft.reasonCode.trim() === '') add('reason_code', 'is required for an adjustment');
      if (draft.shipmentId !== null || draft.orderId !== null) add('order_id', 'an adjustment cannot reference a shipment or order');
      break;
  }
  return issues;
}

/** The API payload for a validated draft (snake_case, nulls explicit). */
export function movementPayload(draft: MovementDraft): Record<string, unknown> {
  return {
    item_id: draft.itemId,
    movement_type: draft.movementType,
    from_location_id: draft.fromLocationId,
    to_location_id: draft.toLocationId,
    quantity: draft.quantity,
    reason_code: draft.reasonCode && draft.reasonCode.trim() !== '' ? draft.reasonCode.trim() : null,
    shipment_id: draft.shipmentId,
    order_id: draft.orderId,
    notes: draft.notes && draft.notes.trim() !== '' ? draft.notes.trim() : null,
  };
}
