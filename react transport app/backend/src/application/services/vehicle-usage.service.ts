import { nextVehicleStatus, ON_THE_ROAD_ORDER_STATUSES } from '../../domain/rules/vehicle-status.rules';
import type { RepositoryMap } from '../ports/outbound/repositories';

/**
 * Keeps VEHICLES.status honest about the road: a vehicle that carries a dispatched order is
 * `in_use`, and is `available` again once its last order is delivered. People set the other
 * statuses (maintenance, out of service); this service never overrides those.
 */
export class VehicleUsageService {
  constructor(private readonly repositories: RepositoryMap) {}

  async refresh(vehicleIds: ReadonlyArray<number | null>): Promise<void> {
    const ids = new Set(vehicleIds.filter((id): id is number => id !== null));
    for (const vehicleId of ids) {
      const vehicle = await this.repositories.vehicles.findById(vehicleId);
      if (!vehicle) continue;
      const onTheRoad = await this.repositories['outbound-orders'].count({
        where: { vehicle_id: vehicleId, status: ON_THE_ROAD_ORDER_STATUSES },
      });
      const status = nextVehicleStatus(vehicle.status, onTheRoad > 0);
      if (status !== vehicle.status) await this.repositories.vehicles.update({ ...vehicle, status });
    }
  }
}
