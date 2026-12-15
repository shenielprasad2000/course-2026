import type { OrderStatus } from '../entities/outbound-order';
import type { Vehicle, VehicleStatus } from '../entities/vehicle';
import { BusinessRuleError } from '../shared/errors';

/** Only vehicles in these states can be given an order or used to dispatch one. */
export const ASSIGNABLE_VEHICLE_STATUSES: readonly VehicleStatus[] = ['available', 'in_use'];

/** A vehicle carrying an order in one of these states is on the road. */
export const ON_THE_ROAD_ORDER_STATUSES: readonly OrderStatus[] = ['dispatched'];

export function isAssignable(status: VehicleStatus): boolean {
  return ASSIGNABLE_VEHICLE_STATUSES.includes(status);
}

export function assertVehicleAssignable(vehicle: Pick<Vehicle, 'plate_no' | 'status'>, purpose: string): void {
  if (!isAssignable(vehicle.status)) {
    throw new BusinessRuleError(`Vehicle ${vehicle.plate_no} has status '${vehicle.status}' and cannot ${purpose}`);
  }
}

/**
 * The status the system gives a vehicle after its orders changed. Only `available` and `in_use`
 * are system-driven; a vehicle in maintenance or out of service stays as people set it.
 */
export function nextVehicleStatus(current: VehicleStatus, hasDispatchedOrder: boolean): VehicleStatus {
  if (current === 'available' && hasDispatchedOrder) return 'in_use';
  if (current === 'in_use' && !hasDispatchedOrder) return 'available';
  return current;
}
