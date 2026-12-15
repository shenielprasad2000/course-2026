import { beforeEach, describe, expect, it } from 'vitest';
import { type TestContext, type World, createContext, seedWorld } from '../helpers/context';

let ctx: TestContext;
let w: World;
const remove = (name: Parameters<TestContext['create']>[0], id: number) =>
  ctx.container.useCases.entities[name]!.delete!.execute({ actor: ctx.admin, id });

beforeEach(async () => {
  ctx = await createContext();
  w = await seedWorld(ctx);
});

describe('deleting rows that others reference', () => {
  it('restricts deletion while dependants exist and names what blocks it', async () => {
    await expect(remove('warehouses', w.warehouse.warehouse_id)).rejects.toThrow(/storage zone record\(s\) still reference it/);
    await expect(remove('categories', w.category.category_id)).rejects.toMatchObject({ code: 'CONFLICT' });
    await expect(remove('suppliers', w.supplier.supplier_id)).rejects.toMatchObject({ code: 'CONFLICT' });
  });

  it('can never delete rows the audit ledger points at', async () => {
    await ctx.container.useCases.recordStockMovement.execute({
      actor: ctx.admin, data: { item_id: w.item.item_id, movement_type: 'RECEIPT', to_location_id: w.location.location_id, quantity: 3 },
    });
    await expect(remove('items', w.item.item_id)).rejects.toMatchObject({ code: 'CONFLICT' });
    await expect(remove('locations', w.location.location_id)).rejects.toMatchObject({ code: 'CONFLICT' });
    await expect(remove('users', ctx.admin.userId)).rejects.toMatchObject({ code: 'CONFLICT' });
  });

  it('cascades to owned rows: shipment lines, order lines, barcodes, count lines, notifications', async () => {
    const repos = ctx.persistence.repositories;
    await ctx.create('inbound-shipment-lines', { shipment_id: w.shipment.shipment_id, item_id: w.item.item_id, qty_expected: 5 });
    await ctx.create('outbound-order-lines', { order_id: w.order.order_id, item_id: w.item.item_id, qty_ordered: 5 });
    await ctx.create('item-barcodes', { item_id: w.item2.item_id, code: 'CASCADE-1' });
    await ctx.create('stock-count-lines', { count_id: w.count.count_id, item_id: w.item.item_id, location_id: w.location.location_id });

    await remove('inbound-shipments', w.shipment.shipment_id);
    await remove('outbound-orders', w.order.order_id);
    await remove('items', w.item2.item_id);
    await remove('stock-counts', w.count.count_id);
    for (const table of ['inbound-shipment-lines', 'outbound-order-lines', 'item-barcodes', 'stock-count-lines'] as const) {
      expect(await repos[table].count(), table).toBe(table === 'item-barcodes' ? 0 : 0);
    }
  });

  it('deleting an alert removes its notifications; deleting a user removes their warehouse assignments', async () => {
    const repos = ctx.persistence.repositories;
    const alert = await ctx.create<{ alert_id: number }>('stock-alerts', { item_id: w.item.item_id, warehouse_id: w.warehouse.warehouse_id, alert_type: 'NEEDS_ATTENTION', message: 'm' });
    expect(await repos.notifications.count()).toBeGreaterThan(0);
    await remove('stock-alerts', alert.alert_id);
    expect(await repos.notifications.count()).toBe(0);

    const staff = await ctx.actorWithRole('warehouse_staff');
    await ctx.container.useCases.assignUserWarehouse.execute({ actor: ctx.admin, data: { user_id: staff.userId, warehouse_id: w.warehouse.warehouse_id } });
    await remove('users', staff.userId);
    expect(await repos['user-warehouses'].count({ where: { user_id: staff.userId } })).toBe(0);
  });

  it('is all-or-nothing: a blocked cascade leaves everything in place', async () => {
    const line = await ctx.create<{ count_line_id: number }>('stock-count-lines', { count_id: w.count.count_id, item_id: w.item.item_id, location_id: w.location.location_id, qty_counted: 1, qty_expected: 5 });
    expect(line.count_line_id).toBeGreaterThan(0);
    // the count line raised a DISCREPANCY alert (restrict) -> the count cannot be deleted, and its lines stay
    await expect(remove('stock-counts', w.count.count_id)).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(await ctx.persistence.repositories['stock-count-lines'].count()).toBe(1);
  });
});
