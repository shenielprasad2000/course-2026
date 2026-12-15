import { describe, expect, it } from 'vitest';
import {
  DESCRIPTORS, SYSTEM_VEHICLE_STATUSES, VEHICLE_STATUSES, WAREHOUSE_STATUSES, stockReservationDescriptor,
  vehicleDescriptor, warehouseDescriptor,
} from '../../src/domain/entities';
import { can } from '../../src/domain/rules/authorization.policy';
import {
  type AllocationCandidate, RESERVING_ORDER_STATUSES, allocateStock, assertNoShortage, excessReservation,
  holdsReservation, planRelease, remainingToDispatch, splitDispatch,
} from '../../src/domain/rules/reservation.rules';
import { applyDelta, availableQuantity } from '../../src/domain/rules/stock.rules';
import { VEHICLE_TRANSITIONS, canTransition } from '../../src/domain/rules/status-transitions';
import {
  assertVehicleAssignable, isAssignable, nextVehicleStatus,
} from '../../src/domain/rules/vehicle-status.rules';
import {
  assertCanDeactivate, assertWarehouseActive, describeOpenWork,
} from '../../src/domain/rules/warehouse-status.rules';
import { lowStockMessage } from '../../src/domain/rules/alert.rules';
import { ORDER_STATUSES } from '../../src/domain/entities';
import { BusinessRuleError, InsufficientStockError, ValidationError } from '../../src/domain/shared/errors';
import { applyPatch, buildProps } from '../../src/domain/shared/schema';

const candidate = (locationId: number, locationCode: string, available: number): AllocationCandidate =>
  ({ locationId, locationCode, available });

describe('which orders hold stock', () => {
  it('reserves while an order is being picked, and at no other time', () => {
    expect(RESERVING_ORDER_STATUSES).toEqual(['picking']);
    const holding = ORDER_STATUSES.filter(holdsReservation);
    expect(holding).toEqual(['picking']);
  });

  it('what is left to dispatch is ordered minus dispatched, never negative', () => {
    expect(remainingToDispatch({ qty_ordered: 10, qty_dispatched: 4 })).toBe(6);
    expect(remainingToDispatch({ qty_ordered: 0.3, qty_dispatched: 0.1 })).toBe(0.2);
    expect(remainingToDispatch({ qty_ordered: 5, qty_dispatched: 5 })).toBe(0);
    expect(remainingToDispatch({ qty_ordered: 5, qty_dispatched: 9 })).toBe(0);
  });
});

describe('allocating stock to an order line', () => {
  it('takes from the location with the most available stock first', () => {
    const result = allocateStock(14, [candidate(1, 'A-01', 5), candidate(2, 'A-02', 20), candidate(3, 'A-03', 9)]);
    expect(result.allocations).toEqual([{ locationId: 2, quantity: 14 }]);
    expect(result.shortfall).toBe(0);
  });

  it('spreads over several locations when one is not enough, and stops when the need is met', () => {
    const result = allocateStock(25, [candidate(1, 'A-01', 5), candidate(2, 'A-02', 20), candidate(3, 'A-03', 9)]);
    expect(result.allocations).toEqual([{ locationId: 2, quantity: 20 }, { locationId: 3, quantity: 5 }]);
    expect(result.shortfall).toBe(0);
  });

  it('breaks ties by location code so the pick list is stable', () => {
    const result = allocateStock(4, [candidate(7, 'B-02', 10), candidate(3, 'B-01', 10), candidate(9, 'B-03', 10)]);
    expect(result.allocations).toEqual([{ locationId: 3, quantity: 4 }]);
  });

  it('reports the shortfall and ignores locations without free stock', () => {
    const result = allocateStock(30, [candidate(1, 'A-01', 5), candidate(2, 'A-02', 0), candidate(3, 'A-03', 9)]);
    expect(result.allocations).toEqual([{ locationId: 3, quantity: 9 }, { locationId: 1, quantity: 5 }]);
    expect(result.shortfall).toBe(16);
    expect(allocateStock(1, []).shortfall).toBe(1);
  });

  it('works with fractional quantities without drifting', () => {
    const result = allocateStock(0.3, [candidate(1, 'A', 0.1), candidate(2, 'B', 0.2)]);
    expect(result.allocations).toEqual([{ locationId: 2, quantity: 0.2 }, { locationId: 1, quantity: 0.1 }]);
    expect(result.shortfall).toBe(0);
  });

  it('does not change the candidates it was given', () => {
    const candidates = [candidate(1, 'A', 1), candidate(2, 'B', 9)];
    allocateStock(5, candidates);
    expect(candidates.map((c) => c.locationId)).toEqual([1, 2]);
  });
});

describe('all-or-nothing shortage error', () => {
  it('stays silent without a shortage', () => {
    expect(() => assertNoShortage('ORD-1', [])).not.toThrow();
  });

  it('names the order and every short item in one INSUFFICIENT_STOCK error', () => {
    const attempt = () => assertNoShortage('ORD-1', [
      { sku: 'BRK-001', required: 20, available: 15 },
      { sku: 'OIL-001', required: 5, available: 0 },
    ]);
    expect(attempt).toThrow(InsufficientStockError);
    expect(attempt).toThrow(
      'Cannot reserve stock for order ORD-1: BRK-001 needs 20 but only 15 is available; OIL-001 needs 5 but only 0 is available',
    );
  });
});

describe('dispatching against a reservation', () => {
  it('uses the order\'s own reserved units first and free stock for the rest', () => {
    expect(splitDispatch(5, 8)).toEqual({ fromReservation: 5, fromFreeStock: 0 });
    expect(splitDispatch(12, 8)).toEqual({ fromReservation: 8, fromFreeStock: 4 });
    expect(splitDispatch(3, 0)).toEqual({ fromReservation: 0, fromFreeStock: 3 });
  });

  it('measures how much is reserved beyond what is still to be shipped', () => {
    expect(excessReservation(10, 4)).toBe(6);
    expect(excessReservation(4, 4)).toBe(0);
    expect(excessReservation(3, 4)).toBe(0);
    expect(excessReservation(3, 0)).toBe(3);
  });

  it('plans a release from the smallest reservations first', () => {
    const slices = [
      { reservationId: 1, quantity: 10 },
      { reservationId: 2, quantity: 3 },
      { reservationId: 3, quantity: 4 },
    ];
    expect(planRelease(slices, 5)).toEqual([{ reservationId: 2, quantity: 3 }, { reservationId: 3, quantity: 2 }]);
    expect(planRelease(slices, 0)).toEqual([]);
    expect(planRelease(slices, 17)).toEqual([
      { reservationId: 2, quantity: 3 }, { reservationId: 3, quantity: 4 }, { reservationId: 1, quantity: 10 },
    ]);
  });
});

describe('stock levels with reservations', () => {
  it('available is on hand minus reserved', () => {
    expect(availableQuantity({ qty_on_hand: 10, qty_reserved: 3.5 })).toBe(6.5);
  });

  it('refuses to take reserved units away from an order and says so', () => {
    const level = { qty_on_hand: 10, qty_reserved: 8 };
    expect(() => applyDelta(level, -3, 'location A')).toThrow(InsufficientStockError);
    expect(() => applyDelta(level, -3, 'location A')).toThrow(
      'Not enough stock at location A: 2 available, 3 requested (10 on hand, 8 reserved for orders being picked)',
    );
    expect(applyDelta(level, -2, 'A')).toEqual({ qty_on_hand: 8, qty_reserved: 8 });
  });

  it('a dispatch for the order itself consumes its reservation together with the stock', () => {
    const level = { qty_on_hand: 10, qty_reserved: 8 };
    expect(applyDelta(level, -5, 'A', 5)).toEqual({ qty_on_hand: 5, qty_reserved: 3 });
    expect(applyDelta(level, -8, 'A', 8)).toEqual({ qty_on_hand: 2, qty_reserved: 0 });
    // 9 units: 8 from the reservation and 1 from free stock (2 are free)
    expect(applyDelta(level, -9, 'A', 8)).toEqual({ qty_on_hand: 1, qty_reserved: 0 });
    // 11 units would need 3 free units but only 2 exist
    expect(() => applyDelta(level, -11, 'A', 8)).toThrow(InsufficientStockError);
  });

  it('refuses nonsense consumption', () => {
    expect(() => applyDelta({ qty_on_hand: 10, qty_reserved: 2 }, -5, 'A', 3)).toThrow(BusinessRuleError);
    expect(() => applyDelta({ qty_on_hand: 10, qty_reserved: 2 }, 5, 'A', 1)).toThrow(BusinessRuleError);
    expect(() => applyDelta({ qty_on_hand: 10, qty_reserved: 2 }, -1, 'A', -1)).toThrow(BusinessRuleError);
  });

  it('low-stock messages talk about available stock', () => {
    expect(lowStockMessage('BRK-001', 5, 10)).toBe('Low stock for BRK-001: 5 available, minimum is 10');
  });
});

describe('the STOCK_RESERVATIONS table', () => {
  it('is derived (read only), owned by its order and unique per order, item and location', () => {
    expect(DESCRIPTORS['stock-reservations']).toBe(stockReservationDescriptor);
    expect(stockReservationDescriptor.mutability).toBe('derived');
    expect(stockReservationDescriptor.unique).toEqual([['order_id', 'item_id', 'location_id']]);
    expect(stockReservationDescriptor.references.order_id).toEqual({ entity: 'outbound-orders', onDelete: 'cascade' });
    expect(stockReservationDescriptor.references.item_id).toEqual({ entity: 'items' });
    expect(stockReservationDescriptor.references.location_id).toEqual({ entity: 'locations' });
  });

  it('is readable by every role that works with stock, writable by none', () => {
    for (const role of ['admin', 'supervisor', 'warehouse_staff', 'driver'] as const) {
      expect(can(role, 'stock-reservations', 'read'), role).toBe(true);
    }
    for (const role of ['supervisor', 'warehouse_staff', 'driver'] as const) {
      expect(can(role, 'stock-reservations', 'create'), role).toBe(false);
      expect(can(role, 'stock-reservations', 'update'), role).toBe(false);
      expect(can(role, 'stock-reservations', 'delete'), role).toBe(false);
    }
  });
});

describe('warehouse status', () => {
  it('has a fixed vocabulary that defaults to active', () => {
    expect(WAREHOUSE_STATUSES).toEqual(['active', 'inactive']);
    const props = buildProps(warehouseDescriptor.schema, { code: 'W', name: 'W' }, { now: '2026-01-01T00:00:00.000Z' });
    expect(props.status).toBe('active');
    expect(() => buildProps(warehouseDescriptor.schema, { code: 'W', name: 'W', status: 'closed' }, { now: 'x' }))
      .toThrow(/must be one of: active, inactive/);
  });

  it('an inactive warehouse takes no new work', () => {
    expect(() => assertWarehouseActive({ code: 'WH1', status: 'active' }, 'take new orders')).not.toThrow();
    expect(() => assertWarehouseActive({ code: 'WH1', status: 'inactive' }, 'take new outbound orders'))
      .toThrow("Warehouse WH1 is inactive and cannot take new outbound orders");
  });

  it('cannot be deactivated while work is open, and the message counts it', () => {
    expect(() => assertCanDeactivate({ code: 'WH1' }, { inboundShipments: 0, outboundOrders: 0, stockCounts: 0 })).not.toThrow();
    expect(() => assertCanDeactivate({ code: 'WH1' }, { inboundShipments: 2, outboundOrders: 1, stockCounts: 1 }))
      .toThrow('Warehouse WH1 cannot be deactivated while it has open work: 2 inbound shipments, 1 outbound order, 1 stock count');
    expect(describeOpenWork({ inboundShipments: 0, outboundOrders: 3, stockCounts: 0 })).toBe('3 outbound orders');
    expect(describeOpenWork({ inboundShipments: 0, outboundOrders: 0, stockCounts: 0 })).toBe('');
  });
});

describe('vehicle status', () => {
  const now = '2026-01-01T00:00:00.000Z';

  it('has a fixed vocabulary that defaults to available', () => {
    expect(VEHICLE_STATUSES).toEqual(['available', 'in_use', 'maintenance', 'out_of_service']);
    expect(SYSTEM_VEHICLE_STATUSES).toEqual(['in_use']);
    const props = buildProps(vehicleDescriptor.schema, { plate_no: 'AB-1', vehicle_type: 'van' }, { now });
    expect(props.status).toBe('available');
    expect(() => buildProps(vehicleDescriptor.schema, { plate_no: 'AB-1', vehicle_type: 'van', status: 'broken' }, { now }))
      .toThrow(/must be one of/);
  });

  it('only the system may put a vehicle in use or take it out of use', () => {
    const create = () => buildProps(vehicleDescriptor.schema, { plate_no: 'AB-1', vehicle_type: 'van', status: 'in_use' }, { now });
    expect(create).toThrow(ValidationError);
    expect(create).toThrow("'in_use' is assigned by the system and cannot be set directly");

    const available = { plate_no: 'AB-1', vehicle_type: 'van', capacity_kg: null, status: 'available' as const };
    expect(() => applyPatch(vehicleDescriptor.schema, available, { status: 'in_use' })).toThrow(/assigned by the system/);
    const inUse = { ...available, status: 'in_use' as const };
    expect(() => applyPatch(vehicleDescriptor.schema, inUse, { status: 'available' })).toThrow(/cannot be changed while it is 'in_use'/);
    expect(applyPatch(vehicleDescriptor.schema, inUse, { status: 'in_use', capacity_kg: 900 }).capacity_kg).toBe(900);
    // the system itself passes its decision as trusted input
    expect(applyPatch(vehicleDescriptor.schema, available, {}, { status: 'in_use' }).status).toBe('in_use');
    expect(buildProps(vehicleDescriptor.schema, { plate_no: 'AB-1', vehicle_type: 'van' }, { now }, { status: 'in_use' }).status).toBe('in_use');
  });

  it('follows the transition map', () => {
    expect(canTransition(VEHICLE_TRANSITIONS, 'available', 'maintenance')).toBe(true);
    expect(canTransition(VEHICLE_TRANSITIONS, 'maintenance', 'available')).toBe(true);
    expect(canTransition(VEHICLE_TRANSITIONS, 'maintenance', 'out_of_service')).toBe(true);
    expect(canTransition(VEHICLE_TRANSITIONS, 'out_of_service', 'maintenance')).toBe(true);
    expect(canTransition(VEHICLE_TRANSITIONS, 'maintenance', 'in_use')).toBe(false);
    expect(canTransition(VEHICLE_TRANSITIONS, 'in_use', 'maintenance')).toBe(false);
    expect(canTransition(VEHICLE_TRANSITIONS, 'out_of_service', 'in_use')).toBe(false);
    const moved = vehicleDescriptor.derive?.(
      { plate_no: 'A', vehicle_type: 'van', capacity_kg: null, status: 'maintenance' },
      { plate_no: 'A', vehicle_type: 'van', capacity_kg: null, status: 'available' }, now,
    );
    expect(moved?.status).toBe('maintenance');
    expect(() => vehicleDescriptor.derive?.(
      { plate_no: 'A', vehicle_type: 'van', capacity_kg: null, status: 'in_use' },
      { plate_no: 'A', vehicle_type: 'van', capacity_kg: null, status: 'maintenance' }, now,
    )).toThrow(/cannot move from 'maintenance' to 'in_use'/);
  });

  it('only available or in-use vehicles can be assigned to orders', () => {
    expect(isAssignable('available')).toBe(true);
    expect(isAssignable('in_use')).toBe(true);
    expect(isAssignable('maintenance')).toBe(false);
    expect(isAssignable('out_of_service')).toBe(false);
    expect(() => assertVehicleAssignable({ plate_no: 'AB-1', status: 'maintenance' }, 'be assigned to an order'))
      .toThrow("Vehicle AB-1 has status 'maintenance' and cannot be assigned to an order");
  });

  it('the system derives available / in use from dispatched orders and leaves the rest alone', () => {
    expect(nextVehicleStatus('available', true)).toBe('in_use');
    expect(nextVehicleStatus('in_use', false)).toBe('available');
    expect(nextVehicleStatus('in_use', true)).toBe('in_use');
    expect(nextVehicleStatus('available', false)).toBe('available');
    expect(nextVehicleStatus('maintenance', true)).toBe('maintenance');
    expect(nextVehicleStatus('out_of_service', false)).toBe('out_of_service');
    // everything the system does is a legal move on the map
    for (const from of VEHICLE_STATUSES) {
      for (const flag of [true, false]) {
        expect(canTransition(VEHICLE_TRANSITIONS, from, nextVehicleStatus(from, flag))).toBe(true);
      }
    }
  });
});
