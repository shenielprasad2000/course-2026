import { describe, expect, it } from 'vitest';
import { type MovementDraft, movementPayload, validateMovementDraft } from '../../src/domain';

const base: MovementDraft = {
  movementType: 'RECEIPT', itemId: 1, fromLocationId: null, toLocationId: 2, quantity: 5, reasonCode: null, shipmentId: null, orderId: null, notes: null,
};
const fields = (draft: MovementDraft): string[] => validateMovementDraft(draft).map((i) => i.field);

describe('movement rules (mirror of the server)', () => {
  it('accepts a well-formed movement of each type', () => {
    expect(validateMovementDraft(base)).toEqual([]);
    expect(validateMovementDraft({ ...base, movementType: 'DISPATCH', fromLocationId: 2, toLocationId: null })).toEqual([]);
    expect(validateMovementDraft({ ...base, movementType: 'TRANSFER', fromLocationId: 1, toLocationId: 2 })).toEqual([]);
    expect(validateMovementDraft({ ...base, movementType: 'ADJUSTMENT', toLocationId: 2, reasonCode: 'COUNT' })).toEqual([]);
  });

  it('needs an item and a positive quantity', () => {
    expect(fields({ ...base, itemId: null, quantity: 0 })).toEqual(['item_id', 'quantity']);
    expect(fields({ ...base, quantity: null })).toContain('quantity');
  });

  it('RECEIPT needs a destination and no source or order', () => {
    expect(fields({ ...base, toLocationId: null })).toContain('to_location_id');
    expect(fields({ ...base, fromLocationId: 1 })).toContain('from_location_id');
    expect(fields({ ...base, orderId: 3 })).toContain('order_id');
  });

  it('DISPATCH needs a source and no destination or shipment', () => {
    const dispatch: MovementDraft = { ...base, movementType: 'DISPATCH', fromLocationId: 1, toLocationId: null };
    expect(fields({ ...dispatch, fromLocationId: null })).toContain('from_location_id');
    expect(fields({ ...dispatch, toLocationId: 2 })).toContain('to_location_id');
    expect(fields({ ...dispatch, shipmentId: 4 })).toContain('shipment_id');
  });

  it('TRANSFER needs two different locations', () => {
    const transfer: MovementDraft = { ...base, movementType: 'TRANSFER', fromLocationId: 1, toLocationId: 1 };
    expect(fields(transfer)).toEqual(['to_location_id']);
    expect(fields({ ...transfer, fromLocationId: null })).toContain('from_location_id');
  });

  it('ADJUSTMENT needs exactly one location and a reason', () => {
    const adjustment: MovementDraft = { ...base, movementType: 'ADJUSTMENT', fromLocationId: 1, toLocationId: 2, reasonCode: null };
    expect(fields(adjustment)).toEqual(['from_location_id', 'reason_code']);
    expect(fields({ ...adjustment, fromLocationId: null, toLocationId: null, reasonCode: 'X' })).toEqual(['from_location_id']);
  });

  it('builds a clean API payload', () => {
    expect(movementPayload({ ...base, notes: '  ', reasonCode: ' ' })).toEqual({
      item_id: 1, movement_type: 'RECEIPT', from_location_id: null, to_location_id: 2, quantity: 5, reason_code: null, shipment_id: null, order_id: null, notes: null,
    });
  });
});
