import { VEHICLE_TRANSITIONS, assertTransition } from '../rules/status-transitions';
import { defineEntity } from '../shared/entity';
import { field } from '../shared/schema';

/**
 * The ERD leaves VEHICLES.status as free text. The application fixes the vocabulary.
 * `in_use` is assigned by the system while the vehicle carries a dispatched order; people set
 * the other three (see rules/vehicle-status.rules.ts).
 */
export const VEHICLE_STATUSES = ['available', 'in_use', 'maintenance', 'out_of_service'] as const;
export type VehicleStatus = (typeof VEHICLE_STATUSES)[number];
/** Statuses a client may never set or clear. */
export const SYSTEM_VEHICLE_STATUSES: readonly VehicleStatus[] = ['in_use'];

export interface VehicleProps {
  plate_no: string;
  vehicle_type: string;
  capacity_kg: number | null;
  status: VehicleStatus;
}

export interface Vehicle extends VehicleProps {
  vehicle_id: number;
}

export const vehicleDescriptor = defineEntity<Vehicle, VehicleProps>({
  name: 'vehicles',
  label: 'Vehicle',
  idFields: ['vehicle_id'],
  mutability: 'full',
  schema: {
    plate_no: field.string({ max: 32 }),
    vehicle_type: field.string({ max: 64 }),
    capacity_kg: field.decimal({ nullable: true, min: 0 }),
    status: field.enum(VEHICLE_STATUSES, { default: 'available', systemValues: SYSTEM_VEHICLE_STATUSES }),
  },
  unique: [['plate_no']],
  references: {},
  searchable: ['plate_no', 'vehicle_type'],
  derive: (next, previous) => {
    if (previous !== null && previous.status !== next.status) {
      assertTransition('Vehicle', VEHICLE_TRANSITIONS, previous.status, next.status);
    }
    return next;
  },
});
