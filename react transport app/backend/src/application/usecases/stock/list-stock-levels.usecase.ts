import type { StockLevel } from '../../../domain/entities';
import type { ListStockLevelsUseCase, StockLevelView } from '../../ports/inbound/app-use-cases';
import type { Page } from '../../ports/inbound/use-case';
import type { Where } from '../../ports/outbound/repository.port';
import type { RepositoryMap } from '../../ports/outbound/repositories';
import { assertCan } from '../../security/actor';
import type { LocationDirectory } from '../../services/location-directory';
import { optionalInt, pageParams } from '../params';
import { toStockLevelViews } from './stock-level-views';

/** Real-time stock by warehouse, zone, location or item, with free-text search on item SKU / name. */
export class ListStockLevels implements ListStockLevelsUseCase {
  constructor(
    private readonly repositories: RepositoryMap,
    private readonly directory: LocationDirectory,
  ) {}

  async execute({ actor, filters = {}, q, limit, offset }: Parameters<ListStockLevelsUseCase['execute']>[0]): Promise<Page<StockLevelView>> {
    assertCan(actor, 'stock-levels', 'read');
    const warehouseId = optionalInt(filters, 'warehouse_id');
    const zoneId = optionalInt(filters, 'zone_id');
    const locationId = optionalInt(filters, 'location_id');
    const itemId = optionalInt(filters, 'item_id');

    let locationIds: number[] | undefined;
    const narrow = (ids: number[]): void => {
      locationIds = locationIds ? locationIds.filter((id) => ids.includes(id)) : ids;
    };
    if (warehouseId !== undefined) narrow(await this.directory.locationIdsOfWarehouse(warehouseId));
    if (zoneId !== undefined) narrow(await this.directory.locationIdsOfZone(zoneId));
    if (locationId !== undefined) narrow([locationId]);

    let itemIds: number[] | undefined = itemId === undefined ? undefined : [itemId];
    if (q?.trim()) {
      const matches = await this.repositories.items.findMany({ search: { term: q.trim(), fields: ['sku', 'name'] } });
      const ids = matches.map((i) => i.item_id);
      itemIds = itemIds ? itemIds.filter((id) => ids.includes(id)) : ids;
    }

    const where: Where<StockLevel> = {
      ...(locationIds ? { location_id: locationIds } : {}),
      ...(itemIds ? { item_id: itemIds } : {}),
    };
    const page = pageParams(limit, offset);
    const repo = this.repositories['stock-levels'];
    const [rows, total] = await Promise.all([
      repo.findMany({ where, ...page, orderBy: { field: 'stock_level_id' } }),
      repo.count({ where }),
    ]);
    return { items: await toStockLevelViews(rows, this.repositories), total, ...page };
  }
}
