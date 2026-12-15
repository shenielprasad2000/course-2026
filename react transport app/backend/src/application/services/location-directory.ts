import type { RepositoryMap } from '../ports/outbound/repositories';

/** Answers "which warehouse / zone does this location belong to?" (location -> zone -> warehouse). */
export class LocationDirectory {
  constructor(private readonly repositories: RepositoryMap) {}

  async warehouseIdOfLocation(locationId: number): Promise<number | null> {
    const location = await this.repositories.locations.findById(locationId);
    if (!location) return null;
    const zone = await this.repositories['storage-zones'].findById(location.zone_id);
    return zone?.warehouse_id ?? null;
  }

  async locationIdsOfZone(zoneId: number): Promise<number[]> {
    const locations = await this.repositories.locations.findMany({ where: { zone_id: zoneId } });
    return locations.map((l) => l.location_id);
  }

  async locationIdsOfWarehouse(warehouseId: number): Promise<number[]> {
    const zones = await this.repositories['storage-zones'].findMany({ where: { warehouse_id: warehouseId } });
    if (zones.length === 0) return [];
    const locations = await this.repositories.locations.findMany({
      where: { zone_id: zones.map((z) => z.zone_id) },
    });
    return locations.map((l) => l.location_id);
  }
}
