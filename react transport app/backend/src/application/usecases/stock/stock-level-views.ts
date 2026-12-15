import type { StockLevel } from '../../../domain/entities';
import { availableQuantity } from '../../../domain/rules/stock.rules';
import type { StockLevelView } from '../../ports/inbound/app-use-cases';
import type { RepositoryMap } from '../../ports/outbound/repositories';
import { unique } from '../params';

/** Joins stock levels with item and location details so a client needs one call, not three. */
export async function toStockLevelViews(levels: StockLevel[], repos: RepositoryMap): Promise<StockLevelView[]> {
  if (levels.length === 0) return [];
  const items = await repos.items.findMany({ where: { item_id: unique(levels.map((l) => l.item_id)) } });
  const locations = await repos.locations.findMany({ where: { location_id: unique(levels.map((l) => l.location_id)) } });
  const zones = locations.length === 0
    ? []
    : await repos['storage-zones'].findMany({ where: { zone_id: unique(locations.map((l) => l.zone_id)) } });
  const itemById = new Map(items.map((i) => [i.item_id, i]));
  const locationById = new Map(locations.map((l) => [l.location_id, l]));
  const zoneById = new Map(zones.map((z) => [z.zone_id, z]));
  return levels.map((level) => {
    const item = itemById.get(level.item_id);
    const location = locationById.get(level.location_id);
    return {
      ...level,
      qty_available: availableQuantity(level),
      item: item ? { item_id: item.item_id, sku: item.sku, name: item.name, unit_of_measure: item.unit_of_measure } : null,
      location: location
        ? {
            location_id: location.location_id,
            code: location.code,
            zone_id: location.zone_id,
            warehouse_id: zoneById.get(location.zone_id)?.warehouse_id ?? null,
          }
        : null,
    };
  });
}
