import { beforeEach, describe, expect, it } from 'vitest';
import { type TestContext, type World, createContext, seedWorld } from '../helpers/context';

let ctx: TestContext;
let w: World;

beforeEach(async () => {
  ctx = await createContext();
  w = await seedWorld(ctx);
  await ctx.container.useCases.recordStockMovement.execute({
    actor: ctx.admin, data: { item_id: w.item.item_id, movement_type: 'RECEIPT', to_location_id: w.location.location_id, quantity: 10 },
  });
});

describe('scanning', () => {
  const scan = (data: object, actor = ctx.admin) => ctx.container.useCases.recordScanEvent.execute({ actor, data });

  it('resolves item barcodes, location barcodes and unknown codes, and logs every scan', async () => {
    await ctx.create('item-barcodes', { item_id: w.item.item_id, code: '5901234123457', is_primary: true });
    const item = await scan({ scanned_code: '5901234123457', scan_type: 'BARCODE', action: 'lookup', device_id: 'dev-1' });
    expect(item.item?.sku).toBe('BRK-001');
    expect(item.event).toMatchObject({ item_id: w.item.item_id, user_id: ctx.admin.userId });
    expect(item.stockLevels[0]).toMatchObject({ qty_on_hand: 10, qty_available: 10 });
    expect(item.stockLevels[0]?.location?.code).toBe('A-01-01');

    const location = await scan({ scanned_code: 'LOC-A0101', scan_type: 'QR', action: 'count' });
    expect(location.location?.code).toBe('A-01-01');
    expect(location.event.item_id).toBeNull();
    expect(location.stockLevels).toHaveLength(1);

    const unknown = await scan({ scanned_code: 'mystery', scan_type: 'BARCODE', action: 'lookup' });
    expect(unknown.item).toBeNull();
    expect(unknown.location).toBeNull();
    expect(await ctx.persistence.repositories['scan-events'].count()).toBe(3);
  });

  it('validates input and links a scan to the movement it caused', async () => {
    await expect(scan({ scanned_code: 'x', scan_type: 'NFC', action: 'lookup' })).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    await expect(scan({ scanned_code: 'x', scan_type: 'QR', action: 'lookup', item_id: 1 })).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    await expect(scan({ scanned_code: 'x', scan_type: 'QR', action: 'receive', movement_id: 404 })).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    const movement = await ctx.persistence.repositories['stock-movements'].findOne({ item_id: w.item.item_id });
    const linked = await scan({ scanned_code: 'x', scan_type: 'QR', action: 'receive', movement_id: movement?.movement_id });
    expect(linked.event.movement_id).toBe(movement?.movement_id);
  });
});

describe('stock level and item queries', () => {
  it('filters stock by warehouse, zone, location, item and text, with item and location details', async () => {
    await ctx.container.useCases.recordStockMovement.execute({
      actor: ctx.admin, data: { item_id: w.item2.item_id, movement_type: 'RECEIPT', to_location_id: w.location2.location_id, quantity: 4 },
    });
    const list = (filters: Record<string, unknown>, q?: string) => ctx.container.useCases.listStockLevels.execute({ actor: ctx.admin, filters, q });
    expect((await list({})).total).toBe(2);
    expect((await list({ warehouse_id: w.warehouse.warehouse_id })).total).toBe(2);
    expect((await list({ warehouse_id: 999 })).total).toBe(0);
    expect((await list({ zone_id: w.zone.zone_id, location_id: w.location2.location_id })).items.map((l) => l.item?.sku)).toEqual(['OIL-001']);
    expect((await list({ item_id: w.item.item_id })).items[0]?.location?.warehouse_id).toBe(w.warehouse.warehouse_id);
    expect((await list({}, 'brake')).items.map((l) => l.item?.sku)).toEqual(['BRK-001']);
    await expect(list({ warehouse_id: 'abc' })).rejects.toThrow(/positive integer/);
  });

  it('searches items by name, SKU or barcode, by category (with sub-categories) and by location', async () => {
    const sub = await ctx.create<{ category_id: number }>('categories', { name: 'Brakes', parent_category_id: w.category.category_id });
    const brake = await ctx.create<{ item_id: number }>('items', { category_id: sub.category_id, sku: 'BRK-002', name: 'Brake disc', unit_of_measure: 'EA' });
    await ctx.create('item-barcodes', { item_id: brake.item_id, code: '7770001', code_type: 'QR' });
    const search = (q?: string, filters: Record<string, unknown> = {}) => ctx.container.useCases.searchItems.execute({ actor: ctx.admin, q, filters });
    expect((await search('brake')).items.map((i) => i.sku)).toEqual(['BRK-002', 'BRK-001']); // sorted by name
    expect((await search('7770')).items.map((i) => i.sku)).toEqual(['BRK-002']);
    expect((await search(undefined, { category_id: sub.category_id })).total).toBe(1);
    expect((await search(undefined, { category_id: w.category.category_id })).total).toBe(3);
    expect((await search(undefined, { location_id: w.location.location_id })).items.map((i) => i.sku)).toEqual(['BRK-001']);
    expect((await search('brake', { status: 'discontinued' })).total).toBe(0);
  });
});
