import { type Item, itemDescriptor } from '../../../domain/entities';
import { descendantIds } from '../../../domain/rules/category-tree.rules';
import { coerceFilters } from '../../../domain/shared/entity';
import type { SearchItemsUseCase } from '../../ports/inbound/app-use-cases';
import type { Page } from '../../ports/inbound/use-case';
import type { Where } from '../../ports/outbound/repository.port';
import type { RepositoryMap } from '../../ports/outbound/repositories';
import { assertCan } from '../../security/actor';
import { optionalInt, pageParams, unique } from '../params';

/**
 * "Find any product by name, SKU, category or location." The free-text query also matches
 * item barcodes; category filters include sub-categories.
 */
export class SearchItems implements SearchItemsUseCase {
  constructor(private readonly repositories: RepositoryMap) {}

  async execute({ actor, q, filters = {}, limit, offset }: Parameters<SearchItemsUseCase['execute']>[0]): Promise<Page<Item>> {
    assertCan(actor, 'items', 'read');
    const repos = this.repositories;
    const { category_id: _c, location_id: _l, ...columnFilters } = filters;
    const where = coerceFilters(itemDescriptor, columnFilters) as Where<Item>;

    const categoryId = optionalInt(filters, 'category_id');
    if (categoryId !== undefined) {
      const all = await repos.categories.findMany();
      const parentOf = new Map(all.map((c) => [c.category_id, c.parent_category_id] as const));
      where.category_id = [categoryId, ...descendantIds(categoryId, parentOf)];
    }

    let allowedIds: number[] | undefined;
    const locationId = optionalInt(filters, 'location_id');
    if (locationId !== undefined) {
      const levels = await repos['stock-levels'].findMany({ where: { location_id: locationId } });
      allowedIds = unique(levels.map((l) => l.item_id));
    }

    const page = pageParams(limit, offset);
    const term = q?.trim();
    if (!term) {
      const finalWhere: Where<Item> = allowedIds ? { ...where, item_id: allowedIds } : where;
      const [items, total] = await Promise.all([
        repos.items.findMany({ where: finalWhere, ...page, orderBy: { field: 'name' } }),
        repos.items.count({ where: finalWhere }),
      ]);
      return { items, total, ...page };
    }

    const byText = await repos.items.findMany({
      where: allowedIds ? { ...where, item_id: allowedIds } : where,
      search: { term, fields: ['sku', 'name'] },
    });
    const barcodes = await repos['item-barcodes'].findMany({ search: { term, fields: ['code'] } });
    const barcodeItemIds = unique(barcodes.map((b) => b.item_id)).filter((id) => !allowedIds || allowedIds.includes(id));
    const byBarcode = barcodeItemIds.length === 0
      ? []
      : await repos.items.findMany({ where: { ...where, item_id: barcodeItemIds } });
    const merged = [...new Map([...byText, ...byBarcode].map((i) => [i.item_id, i])).values()]
      .sort((a, b) => a.name.localeCompare(b.name));
    return { items: merged.slice(page.offset, page.offset + page.limit), total: merged.length, ...page };
  }
}
