import { describe, expect, it } from 'vitest';
import { discrepancySeverity, isBelowMinimum, lowStockSeverity } from '../../src/domain/rules/alert.rules';
import { can } from '../../src/domain/rules/authorization.policy';
import { descendantIds, wouldCreateCycle } from '../../src/domain/rules/category-tree.rules';
import { type MovementShape, assertMovementShape, movementDeltas } from '../../src/domain/rules/stock-movement.rules';
import { applyDelta } from '../../src/domain/rules/stock.rules';
import {
  ORDER_TRANSITIONS, SHIPMENT_TRANSITIONS, assertTransition, canTransition,
} from '../../src/domain/rules/status-transitions';
import { BusinessRuleError, InsufficientStockError } from '../../src/domain/shared/errors';
import { assertPasswordPolicy } from '../../src/domain/shared/value-objects/password-policy';

const base: MovementShape = {
  movement_type: 'TRANSFER', from_location_id: 1, to_location_id: 2, quantity: 5,
  reason_code: null, shipment_id: null, order_id: null,
};

describe('stock movement shape', () => {
  it('accepts the valid shape of each movement type', () => {
    expect(() => assertMovementShape({ ...base, movement_type: 'RECEIPT', from_location_id: null })).not.toThrow();
    expect(() => assertMovementShape({ ...base, movement_type: 'DISPATCH', to_location_id: null })).not.toThrow();
    expect(() => assertMovementShape(base)).not.toThrow();
    expect(() => assertMovementShape({ ...base, movement_type: 'ADJUSTMENT', to_location_id: null, reason_code: 'DAMAGED' })).not.toThrow();
  });

  it.each([
    ['RECEIPT with a source', { movement_type: 'RECEIPT' }],
    ['DISPATCH with a destination', { movement_type: 'DISPATCH' }],
    ['TRANSFER to the same location', { to_location_id: 1 }],
    ['TRANSFER without destination', { to_location_id: null }],
    ['ADJUSTMENT with both locations', { movement_type: 'ADJUSTMENT', reason_code: 'X' }],
    ['ADJUSTMENT without reason', { movement_type: 'ADJUSTMENT', to_location_id: null }],
    ['RECEIPT tied to an order', { movement_type: 'RECEIPT', from_location_id: null, order_id: 3 }],
    ['DISPATCH tied to a shipment', { movement_type: 'DISPATCH', to_location_id: null, shipment_id: 3 }],
  ] as const)('rejects %s', (_label, patch) => {
    expect(() => assertMovementShape({ ...base, ...patch } as MovementShape)).toThrow(BusinessRuleError);
  });

  it('turns movements into signed stock deltas', () => {
    expect(movementDeltas(base)).toEqual([{ locationId: 1, delta: -5 }, { locationId: 2, delta: 5 }]);
    expect(movementDeltas({ ...base, from_location_id: null })).toEqual([{ locationId: 2, delta: 5 }]);
  });
});

describe('stock levels', () => {
  it('adds and removes stock, never below what is available', () => {
    expect(applyDelta({ qty_on_hand: 10, qty_reserved: 2 }, -8, 'A')).toEqual({ qty_on_hand: 2, qty_reserved: 2 });
    expect(applyDelta({ qty_on_hand: 1.1, qty_reserved: 0 }, 2.2, 'A').qty_on_hand).toBe(3.3);
    expect(() => applyDelta({ qty_on_hand: 10, qty_reserved: 2 }, -9, 'A')).toThrow(InsufficientStockError);
  });
});

describe('status transitions', () => {
  it('allows the ERD workflows and nothing else', () => {
    expect(canTransition(SHIPMENT_TRANSITIONS, 'expected', 'receiving')).toBe(true);
    expect(canTransition(SHIPMENT_TRANSITIONS, 'expected', 'received')).toBe(false);
    expect(canTransition(ORDER_TRANSITIONS, 'picking', 'dispatched')).toBe(true);
    expect(canTransition(ORDER_TRANSITIONS, 'delivered', 'pending')).toBe(false);
    expect(canTransition(ORDER_TRANSITIONS, 'delivered', 'delivered')).toBe(true);
    expect(() => assertTransition('Order', ORDER_TRANSITIONS, 'cancelled', 'pending')).toThrow(/final state/);
  });
});

describe('category tree', () => {
  const parentOf = new Map<number, number | null>([[1, null], [2, 1], [3, 2], [4, null]]);
  it('detects cycles', () => {
    expect(wouldCreateCycle(1, 3, parentOf)).toBe(true);
    expect(wouldCreateCycle(1, 1, parentOf)).toBe(true);
    expect(wouldCreateCycle(3, 4, parentOf)).toBe(false);
    expect(wouldCreateCycle(2, null, parentOf)).toBe(false);
  });
  it('lists descendants', () => {
    expect(descendantIds(1, parentOf).sort()).toEqual([2, 3]);
    expect(descendantIds(4, parentOf)).toEqual([]);
  });
});

describe('alert rules', () => {
  it('flags stock strictly below the minimum', () => {
    expect(isBelowMinimum(9, 10)).toBe(true);
    expect(isBelowMinimum(10, 10)).toBe(false);
  });
  it('grades severity', () => {
    expect(lowStockSeverity(0, 10)).toBe('critical');
    expect(lowStockSeverity(4, 10)).toBe('critical');
    expect(lowStockSeverity(8, 10)).toBe('warning');
    expect(discrepancySeverity(-1, 100)).toBe('warning');
    expect(discrepancySeverity(-20, 100)).toBe('critical');
  });
});

describe('authorization policy', () => {
  it('gives each role its slice of the ERD', () => {
    expect(can('admin', 'users', 'delete')).toBe(true);
    expect(can('supervisor', 'users', 'create')).toBe(false);
    expect(can('supervisor', 'items', 'delete')).toBe(true);
    expect(can('warehouse_staff', 'stock-movements', 'create')).toBe(true);
    expect(can('warehouse_staff', 'items', 'update')).toBe(false);
    expect(can('driver', 'outbound-orders', 'update')).toBe(true);
    expect(can('driver', 'users', 'read')).toBe(false);
  });
});

describe('password policy', () => {
  it('requires 8 to 128 characters', () => {
    expect(() => assertPasswordPolicy('short')).toThrow(/at least 8/);
    expect(() => assertPasswordPolicy('x'.repeat(129))).toThrow(/at most 128/);
    expect(() => assertPasswordPolicy(42)).toThrow(/must be a string/);
    expect(() => assertPasswordPolicy('long-enough')).not.toThrow();
  });
});
