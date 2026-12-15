import { beforeEach, describe, expect, it } from 'vitest';
import type { InboundShipmentLine, OutboundOrderLine, StockAlert, StockLevel } from '../../src/domain/entities';
import { type TestContext, type World, createContext, seedWorld } from '../helpers/context';

let ctx: TestContext;
let w: World;
const move = (data: object, actor = ctx.admin) => ctx.container.useCases.recordStockMovement.execute({ actor, data });
const level = async (itemId: number, locationId: number): Promise<StockLevel | null> =>
  ctx.persistence.repositories['stock-levels'].findOne({ item_id: itemId, location_id: locationId });

beforeEach(async () => {
  ctx = await createContext();
  w = await seedWorld(ctx);
});

describe('recording stock movements', () => {
  it('RECEIPT creates the stock level and an immutable ledger row', async () => {
    const movement = await move({ item_id: w.item.item_id, movement_type: 'RECEIPT', to_location_id: w.location.location_id, quantity: 40 });
    expect(movement).toMatchObject({ performed_by: ctx.admin.userId, quantity: 40, from_location_id: null });
    expect((await level(w.item.item_id, w.location.location_id))?.qty_on_hand).toBe(40);
  });

  it('TRANSFER moves stock between locations; DISPATCH removes it; ADJUSTMENT corrects it', async () => {
    const itemId = w.item.item_id;
    await move({ item_id: itemId, movement_type: 'RECEIPT', to_location_id: w.location.location_id, quantity: 40 });
    await move({ item_id: itemId, movement_type: 'TRANSFER', from_location_id: w.location.location_id, to_location_id: w.location2.location_id, quantity: 15.5 });
    await move({ item_id: itemId, movement_type: 'DISPATCH', from_location_id: w.location.location_id, quantity: 4.5 });
    await move({ item_id: itemId, movement_type: 'ADJUSTMENT', to_location_id: w.location2.location_id, quantity: 1, reason_code: 'FOUND' });
    expect((await level(itemId, w.location.location_id))?.qty_on_hand).toBe(20);
    expect((await level(itemId, w.location2.location_id))?.qty_on_hand).toBe(16.5);
    expect(await ctx.persistence.repositories['stock-movements'].count()).toBe(4);
  });

  it('rejects overdrafts and rolls back the whole movement, including half-applied transfers', async () => {
    const itemId = w.item.item_id;
    await move({ item_id: itemId, movement_type: 'RECEIPT', to_location_id: w.location.location_id, quantity: 10 });
    await expect(move({ item_id: itemId, movement_type: 'TRANSFER', from_location_id: w.location.location_id, to_location_id: w.location2.location_id, quantity: 11 }))
      .rejects.toMatchObject({ code: 'INSUFFICIENT_STOCK' });
    expect((await level(itemId, w.location.location_id))?.qty_on_hand).toBe(10);
    expect(await level(itemId, w.location2.location_id)).toBeNull();
    expect(await ctx.persistence.repositories['stock-movements'].count()).toBe(1);
  });

  it('validates the movement shape, references and read-only fields', async () => {
    const base = { item_id: w.item.item_id, movement_type: 'RECEIPT', to_location_id: w.location.location_id, quantity: 1 };
    await expect(move({ ...base, from_location_id: w.location2.location_id })).rejects.toMatchObject({ code: 'BUSINESS_RULE_VIOLATION' });
    await expect(move({ ...base, quantity: 0 })).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    await expect(move({ ...base, item_id: 999 })).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    await expect(move({ ...base, performed_by: 1 })).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    await expect(move({ ...base, movement_type: 'ADJUSTMENT', from_location_id: null })).rejects.toMatchObject({ code: 'BUSINESS_RULE_VIOLATION' });
  });

  it('refuses to put stock into an inactive location', async () => {
    await ctx.container.useCases.entities.locations!.update!.execute({ actor: ctx.admin, id: w.location.location_id, patch: { is_active: false } });
    await expect(move({ item_id: w.item.item_id, movement_type: 'RECEIPT', to_location_id: w.location.location_id, quantity: 1 }))
      .rejects.toThrow(/inactive/);
  });

  it('is open to roles that may create movements and records who did it', async () => {
    const staff = await ctx.actorWithRole('warehouse_staff');
    const driver = await ctx.actorWithRole('driver');
    const data = { item_id: w.item.item_id, movement_type: 'RECEIPT', to_location_id: w.location.location_id, quantity: 1 };
    await expect(move(data, staff)).resolves.toMatchObject({ performed_by: staff.userId });
    await expect(move(data, driver)).resolves.toMatchObject({ performed_by: driver.userId });
  });
});

describe('inbound shipments and outbound orders', () => {
  it('RECEIPT against a shipment bumps the shipment line and checks the warehouse', async () => {
    const line = await ctx.create<InboundShipmentLine>('inbound-shipment-lines', { shipment_id: w.shipment.shipment_id, item_id: w.item.item_id, qty_expected: 30 });
    const receipt = { item_id: w.item.item_id, movement_type: 'RECEIPT', to_location_id: w.location.location_id, quantity: 12, shipment_id: w.shipment.shipment_id };
    await move(receipt);
    await move({ ...receipt, quantity: 3 });
    expect((await ctx.persistence.repositories['inbound-shipment-lines'].findById(line.line_id))?.qty_received).toBe(15);

    const other = await ctx.create<{ warehouse_id: number }>('warehouses', { code: 'WH2', name: 'Other' });
    const zone = await ctx.create<{ zone_id: number }>('storage-zones', { warehouse_id: other.warehouse_id, code: 'Z', name: 'Z', zone_type: 'ambient' });
    const foreign = await ctx.create<{ location_id: number }>('locations', { zone_id: zone.zone_id, code: 'F-1', barcode: 'F-1' });
    await expect(move({ ...receipt, to_location_id: foreign.location_id })).rejects.toThrow(/not in the shipment's warehouse/);
  });

  it('no more receipts once the shipment is received', async () => {
    const shipments = ctx.container.useCases.entities['inbound-shipments']!;
    for (const status of ['receiving', 'received']) {
      await shipments.update!.execute({ actor: ctx.admin, id: w.shipment.shipment_id, patch: { status } });
    }
    const stored = await ctx.persistence.repositories['inbound-shipments'].findById(w.shipment.shipment_id);
    expect(stored?.received_at).toBeTruthy();
    expect(stored?.received_by).toBe(ctx.admin.userId);
    await expect(move({ item_id: w.item.item_id, movement_type: 'RECEIPT', to_location_id: w.location.location_id, quantity: 1, shipment_id: w.shipment.shipment_id }))
      .rejects.toThrow(/accepts no more receipts/);
  });

  it('DISPATCH against an order bumps the order line but never beyond what was ordered', async () => {
    await move({ item_id: w.item.item_id, movement_type: 'RECEIPT', to_location_id: w.location.location_id, quantity: 50 });
    const line = await ctx.create<OutboundOrderLine>('outbound-order-lines', { order_id: w.order.order_id, item_id: w.item.item_id, qty_ordered: 10 });
    const dispatch = { item_id: w.item.item_id, movement_type: 'DISPATCH', from_location_id: w.location.location_id, quantity: 6, order_id: w.order.order_id };
    await move(dispatch);
    expect((await ctx.persistence.repositories['outbound-order-lines'].findById(line.line_id))?.qty_dispatched).toBe(6);
    await expect(move(dispatch)).rejects.toThrow(/cannot exceed qty_ordered/);
    expect((await level(w.item.item_id, w.location.location_id))?.qty_on_hand).toBe(44); // rolled back
  });
});

describe('low-stock alerts', () => {
  const alerts = async (): Promise<StockAlert[]> => ctx.persistence.repositories['stock-alerts'].findMany({ where: { alert_type: 'LOW_STOCK' } });

  it('raises one alert when the warehouse total drops below min_qty, notifies admins, and resolves on restock', async () => {
    await ctx.create('item-thresholds', { item_id: w.item.item_id, warehouse_id: w.warehouse.warehouse_id, min_qty: 10, reorder_qty: 50, max_qty: 100 });
    expect(await alerts()).toHaveLength(1); // no stock at all is already below the minimum
    await move({ item_id: w.item.item_id, movement_type: 'RECEIPT', to_location_id: w.location.location_id, quantity: 30 });
    expect((await alerts())[0]?.status).toBe('resolved');

    await move({ item_id: w.item.item_id, movement_type: 'DISPATCH', from_location_id: w.location.location_id, quantity: 25 });
    await move({ item_id: w.item.item_id, movement_type: 'DISPATCH', from_location_id: w.location.location_id, quantity: 1 });
    const open = (await alerts()).filter((a) => a.status === 'open');
    expect(open).toHaveLength(1);
    expect(open[0]).toMatchObject({ severity: 'warning', warehouse_id: w.warehouse.warehouse_id });
    expect(open[0]?.message).toContain('BRK-001');

    const mine = await ctx.container.useCases.listMyNotifications.execute({ actor: ctx.admin, unreadOnly: true });
    expect(mine.items.some((n) => n.alert?.alert_id === open[0]?.alert_id)).toBe(true);

    await move({ item_id: w.item.item_id, movement_type: 'RECEIPT', to_location_id: w.location2.location_id, quantity: 20 });
    expect((await alerts()).every((a) => a.status === 'resolved')).toBe(true);
  });

  it('notifies supervisors only for warehouses they are assigned to', async () => {
    const assigned = await ctx.actorWithRole('supervisor', 'sup1@test.local');
    const unassigned = await ctx.actorWithRole('supervisor', 'sup2@test.local');
    await ctx.container.useCases.assignUserWarehouse.execute({ actor: ctx.admin, data: { user_id: assigned.userId, warehouse_id: w.warehouse.warehouse_id } });
    await ctx.create('item-thresholds', { item_id: w.item.item_id, warehouse_id: w.warehouse.warehouse_id, min_qty: 5, reorder_qty: 5, max_qty: 50 });
    const unread = (actor: typeof assigned) => ctx.container.useCases.listMyNotifications.execute({ actor });
    expect((await unread(assigned)).total).toBe(1);
    expect((await unread(unassigned)).total).toBe(0);
  });
});
