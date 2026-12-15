import type { StockReservation } from '../../../domain/entities';
import type { StockReservationView } from '../../ports/inbound/app-use-cases';
import type { RepositoryMap } from '../../ports/outbound/repositories';
import { unique } from '../params';

/** Joins reservations with order, item and location so a picker's pick list needs one call. */
export async function toStockReservationViews(
  rows: StockReservation[],
  repos: RepositoryMap,
): Promise<StockReservationView[]> {
  if (rows.length === 0) return [];
  const orders = await repos['outbound-orders'].findMany({ where: { order_id: unique(rows.map((r) => r.order_id)) } });
  const items = await repos.items.findMany({ where: { item_id: unique(rows.map((r) => r.item_id)) } });
  const locations = await repos.locations.findMany({ where: { location_id: unique(rows.map((r) => r.location_id)) } });
  const zones = locations.length === 0
    ? []
    : await repos['storage-zones'].findMany({ where: { zone_id: unique(locations.map((l) => l.zone_id)) } });
  const orderById = new Map(orders.map((o) => [o.order_id, o]));
  const itemById = new Map(items.map((i) => [i.item_id, i]));
  const locationById = new Map(locations.map((l) => [l.location_id, l]));
  const zoneById = new Map(zones.map((z) => [z.zone_id, z]));
  return rows.map((row) => {
    const order = orderById.get(row.order_id);
    const item = itemById.get(row.item_id);
    const location = locationById.get(row.location_id);
    return {
      ...row,
      order: order
        ? { order_id: order.order_id, order_no: order.order_no, status: order.status, warehouse_id: order.warehouse_id }
        : null,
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
