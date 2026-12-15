import type { StockReservation } from '../../../domain/entities';
import type { ListStockReservationsUseCase, StockReservationView } from '../../ports/inbound/app-use-cases';
import type { Page } from '../../ports/inbound/use-case';
import type { Where } from '../../ports/outbound/repository.port';
import type { RepositoryMap } from '../../ports/outbound/repositories';
import { assertCan } from '../../security/actor';
import type { LocationDirectory } from '../../services/location-directory';
import { optionalInt, pageParams } from '../params';
import { toStockReservationViews } from './stock-reservation-views';

/**
 * The pick list: what is reserved, for which order, at which location. Filter by order_id,
 * item_id, location_id or warehouse_id, or search on item SKU / name.
 */
export class ListStockReservations implements ListStockReservationsUseCase {
  constructor(
    private readonly repositories: RepositoryMap,
    private readonly directory: LocationDirectory,
  ) {}

  async execute({ actor, filters = {}, q, limit, offset }: Parameters<ListStockReservationsUseCase['execute']>[0]): Promise<Page<StockReservationView>> {
    assertCan(actor, 'stock-reservations', 'read');
    const orderId = optionalInt(filters, 'order_id');
    const itemId = optionalInt(filters, 'item_id');
    const locationId = optionalInt(filters, 'location_id');
    const warehouseId = optionalInt(filters, 'warehouse_id');

    let locationIds: number[] | undefined;
    if (warehouseId !== undefined) locationIds = await this.directory.locationIdsOfWarehouse(warehouseId);
    if (locationId !== undefined) locationIds = locationIds ? locationIds.filter((id) => id === locationId) : [locationId];

    let itemIds: number[] | undefined = itemId === undefined ? undefined : [itemId];
    if (q?.trim()) {
      const matches = await this.repositories.items.findMany({ search: { term: q.trim(), fields: ['sku', 'name'] } });
      const ids = matches.map((i) => i.item_id);
      itemIds = itemIds ? itemIds.filter((id) => ids.includes(id)) : ids;
    }

    const where: Where<StockReservation> = {
      ...(orderId !== undefined ? { order_id: orderId } : {}),
      ...(locationIds ? { location_id: locationIds } : {}),
      ...(itemIds ? { item_id: itemIds } : {}),
    };
    const page = pageParams(limit, offset);
    const repo = this.repositories['stock-reservations'];
    const [rows, total] = await Promise.all([
      repo.findMany({ where, ...page, orderBy: { field: 'reservation_id' } }),
      repo.count({ where }),
    ]);
    return { items: await toStockReservationViews(rows, this.repositories), total, ...page };
  }
}
