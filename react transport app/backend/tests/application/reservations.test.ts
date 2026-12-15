import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { OutboundOrder, OutboundOrderLine, StockAlert } from '../../src/domain/entities';
import { type TestContext, type World, createContext, seedWorld } from '../helpers/context';

let ctx: TestContext;
let w: World;

const repos = () => ctx.persistence.repositories;
const move = (data: object, actor = ctx.admin) => ctx.container.useCases.recordStockMovement.execute({ actor, data });
const receive = (itemId: number, locationId: number, quantity: number) =>
  move({ item_id: itemId, movement_type: 'RECEIPT', to_location_id: locationId, quantity });
const dispatch = (orderId: number | null, itemId: number, locationId: number, quantity: number) =>
  move({ item_id: itemId, movement_type: 'DISPATCH', from_location_id: locationId, quantity, ...(orderId === null ? {} : { order_id: orderId }) });
const orders = () => ctx.container.useCases.entities['outbound-orders']!;
const lines = () => ctx.container.useCases.entities['outbound-order-lines']!;
const setStatus = (id: number, status: string, actor = ctx.admin) =>
  orders().update!.execute({ actor, id, patch: { status } });
const addLine = (orderId: number, itemId: number, quantity: number) =>
  ctx.create<OutboundOrderLine>('outbound-order-lines', { order_id: orderId, item_id: itemId, qty_ordered: quantity });
const level = (itemId: number, locationId: number) =>
  repos()['stock-levels'].findOne({ item_id: itemId, location_id: locationId });
const held = (orderId: number) =>
  repos()['stock-reservations'].findMany({ where: { order_id: orderId }, orderBy: { field: 'reservation_id' } });
const heldBy = async (orderId: number) => (await held(orderId)).map((r) => [r.item_id, r.location_id, r.quantity]);
const newOrder = (orderNo: string) =>
  ctx.create<OutboundOrder>('outbound-orders', { customer_id: w.customer.customer_id, warehouse_id: w.warehouse.warehouse_id, order_no: orderNo });

beforeEach(async () => {
  ctx = await createContext();
  w = await seedWorld(ctx);
});

/** After every test: qty_reserved is exactly the sum of the reservations and never exceeds what is on hand. */
afterEach(async () => {
  const reservations = await repos()['stock-reservations'].findMany();
  const levels = await repos()['stock-levels'].findMany();
  for (const lvl of levels) {
    const sum = reservations
      .filter((r) => r.item_id === lvl.item_id && r.location_id === lvl.location_id)
      .reduce((total, r) => total + r.quantity, 0);
    expect(Math.round(sum * 1000) / 1000, `reserved at stock level ${lvl.stock_level_id}`).toBe(lvl.qty_reserved);
    expect(lvl.qty_reserved).toBeLessThanOrEqual(lvl.qty_on_hand);
  }
  for (const r of reservations) {
    expect(levels.some((l) => l.item_id === r.item_id && l.location_id === r.location_id), `reservation ${r.reservation_id} has a stock level`).toBe(true);
    expect(r.quantity).toBeGreaterThan(0);
  }
});

describe('reserving stock when picking starts', () => {
  it('holds nothing while the order is pending, then reserves the ordered stock, largest location first', async () => {
    await receive(w.item.item_id, w.location.location_id, 30);
    await receive(w.item.item_id, w.location2.location_id, 12);
    await addLine(w.order.order_id, w.item.item_id, 35);
    expect(await held(w.order.order_id)).toHaveLength(0);
    expect((await level(w.item.item_id, w.location.location_id))?.qty_reserved).toBe(0);

    await setStatus(w.order.order_id, 'picking');
    expect(await heldBy(w.order.order_id)).toEqual([
      [w.item.item_id, w.location.location_id, 30],
      [w.item.item_id, w.location2.location_id, 5],
    ]);
    expect(await level(w.item.item_id, w.location.location_id)).toMatchObject({ qty_on_hand: 30, qty_reserved: 30 });
    expect(await level(w.item.item_id, w.location2.location_id)).toMatchObject({ qty_on_hand: 12, qty_reserved: 5 });

    const view = await ctx.container.useCases.listStockLevels.execute({ actor: ctx.admin, filters: { item_id: w.item.item_id } });
    expect(view.items.map((l) => l.qty_available)).toEqual([0, 7]);
  });

  it('blocks the order when stock is short, names every short item, and changes nothing', async () => {
    await receive(w.item.item_id, w.location.location_id, 10);
    await addLine(w.order.order_id, w.item.item_id, 20);
    await addLine(w.order.order_id, w.item2.item_id, 5);

    const attempt = setStatus(w.order.order_id, 'picking');
    await expect(attempt).rejects.toMatchObject({ code: 'INSUFFICIENT_STOCK' });
    await expect(setStatus(w.order.order_id, 'picking')).rejects.toThrow(
      'Cannot reserve stock for order ORD-0001: BRK-001 needs 20 but only 10 is available; OIL-001 needs 5 but only 0 is available',
    );
    expect((await repos()['outbound-orders'].findById(w.order.order_id))?.status).toBe('pending');
    expect(await held(w.order.order_id)).toHaveLength(0);
    expect((await level(w.item.item_id, w.location.location_id))?.qty_reserved).toBe(0);

    await receive(w.item.item_id, w.location.location_id, 10);
    await receive(w.item2.item_id, w.location2.location_id, 5);
    await setStatus(w.order.order_id, 'picking');
    expect(await heldBy(w.order.order_id)).toEqual([
      [w.item.item_id, w.location.location_id, 20],
      [w.item2.item_id, w.location2.location_id, 5],
    ]);
  });

  it('is all-or-nothing across lines: a covered line is not reserved when another line is short', async () => {
    await receive(w.item.item_id, w.location.location_id, 50);
    await addLine(w.order.order_id, w.item.item_id, 20);
    await addLine(w.order.order_id, w.item2.item_id, 1);
    await expect(setStatus(w.order.order_id, 'picking')).rejects.toMatchObject({ code: 'INSUFFICIENT_STOCK' });
    expect(await held(w.order.order_id)).toHaveLength(0);
    expect((await level(w.item.item_id, w.location.location_id))?.qty_reserved).toBe(0);
  });

  it('an order with nothing left to dispatch needs no stock to start picking', async () => {
    await receive(w.item.item_id, w.location.location_id, 5);
    await addLine(w.order.order_id, w.item.item_id, 5);
    await dispatch(w.order.order_id, w.item.item_id, w.location.location_id, 5);
    await expect(setStatus(w.order.order_id, 'picking')).resolves.toMatchObject({ status: 'picking' });
    expect(await held(w.order.order_id)).toHaveLength(0);
  });

  it('never uses inactive locations', async () => {
    await receive(w.item.item_id, w.location.location_id, 10);
    await receive(w.item.item_id, w.location2.location_id, 10);
    await ctx.container.useCases.entities.locations!.update!.execute({ actor: ctx.admin, id: w.location.location_id, patch: { is_active: false } });
    await addLine(w.order.order_id, w.item.item_id, 5);
    await setStatus(w.order.order_id, 'picking');
    expect(await heldBy(w.order.order_id)).toEqual([[w.item.item_id, w.location2.location_id, 5]]);
  });

  it('is started by a driver moving their own order to picking just the same', async () => {
    await receive(w.item.item_id, w.location.location_id, 10);
    await addLine(w.order.order_id, w.item.item_id, 4);
    const driver = { userId: w.driver.user_id, role: 'driver' as const };
    await setStatus(w.order.order_id, 'picking', driver);
    expect(await heldBy(w.order.order_id)).toEqual([[w.item.item_id, w.location.location_id, 4]]);
  });
});

describe('what reserved stock protects', () => {
  it('other movements cannot take reserved units, and the error says why', async () => {
    await receive(w.item.item_id, w.location.location_id, 20);
    await addLine(w.order.order_id, w.item.item_id, 15);
    await setStatus(w.order.order_id, 'picking');

    const transfer = (quantity: number) => move({
      item_id: w.item.item_id, movement_type: 'TRANSFER', quantity,
      from_location_id: w.location.location_id, to_location_id: w.location2.location_id,
    });
    await expect(transfer(6)).rejects.toMatchObject({
      code: 'INSUFFICIENT_STOCK',
      message: 'Not enough stock at location A-01-01: 5 available, 6 requested (20 on hand, 15 reserved for orders being picked)',
    });
    await expect(dispatch(null, w.item.item_id, w.location.location_id, 6)).rejects.toMatchObject({ code: 'INSUFFICIENT_STOCK' });
    await expect(move({ item_id: w.item.item_id, movement_type: 'ADJUSTMENT', from_location_id: w.location.location_id, quantity: 6, reason_code: 'DAMAGED' }))
      .rejects.toMatchObject({ code: 'INSUFFICIENT_STOCK' });

    await transfer(5); // the free units can still move
    expect(await level(w.item.item_id, w.location.location_id)).toMatchObject({ qty_on_hand: 15, qty_reserved: 15 });
    expect(await level(w.item.item_id, w.location2.location_id)).toMatchObject({ qty_on_hand: 5, qty_reserved: 0 });
  });

  it('a second order cannot reserve, or dispatch, what the first one holds', async () => {
    await receive(w.item.item_id, w.location.location_id, 10);
    await addLine(w.order.order_id, w.item.item_id, 8);
    await setStatus(w.order.order_id, 'picking');

    const second = await newOrder('ORD-0002');
    await addLine(second.order_id, w.item.item_id, 5);
    await expect(dispatch(second.order_id, w.item.item_id, w.location.location_id, 5)).rejects.toMatchObject({ code: 'INSUFFICIENT_STOCK' });
    await expect(setStatus(second.order_id, 'picking')).rejects.toThrow('BRK-001 needs 5 but only 2 is available');
    expect((await repos()['outbound-orders'].findById(second.order_id))?.status).toBe('pending');

    await setStatus(w.order.order_id, 'cancelled'); // frees the 8 units
    await expect(setStatus(second.order_id, 'picking')).resolves.toMatchObject({ status: 'picking' });
    expect(await heldBy(second.order_id)).toEqual([[w.item.item_id, w.location.location_id, 5]]);
  });
});

describe('releasing reservations', () => {
  it('cancelling an order that is being picked frees everything it held', async () => {
    await receive(w.item.item_id, w.location.location_id, 20);
    await addLine(w.order.order_id, w.item.item_id, 12);
    await setStatus(w.order.order_id, 'picking');
    expect((await level(w.item.item_id, w.location.location_id))?.qty_reserved).toBe(12);

    await setStatus(w.order.order_id, 'cancelled');
    expect(await held(w.order.order_id)).toHaveLength(0);
    expect(await level(w.item.item_id, w.location.location_id)).toMatchObject({ qty_on_hand: 20, qty_reserved: 0 });
  });

  it('cancelling a pending order has nothing to free', async () => {
    await receive(w.item.item_id, w.location.location_id, 20);
    await addLine(w.order.order_id, w.item.item_id, 12);
    await setStatus(w.order.order_id, 'cancelled');
    expect(await level(w.item.item_id, w.location.location_id)).toMatchObject({ qty_on_hand: 20, qty_reserved: 0 });
  });

  it('dispatching an order frees what it did not ship', async () => {
    await receive(w.item.item_id, w.location.location_id, 20);
    await addLine(w.order.order_id, w.item.item_id, 12);
    await setStatus(w.order.order_id, 'picking');
    await dispatch(w.order.order_id, w.item.item_id, w.location.location_id, 5);
    expect(await level(w.item.item_id, w.location.location_id)).toMatchObject({ qty_on_hand: 15, qty_reserved: 7 });

    await setStatus(w.order.order_id, 'dispatched');
    expect(await held(w.order.order_id)).toHaveLength(0);
    expect(await level(w.item.item_id, w.location.location_id)).toMatchObject({ qty_on_hand: 15, qty_reserved: 0 });
  });
});

describe('dispatch movements and reservations', () => {
  it('a dispatch for the order consumes its own reservation together with the stock', async () => {
    await receive(w.item.item_id, w.location.location_id, 20);
    await addLine(w.order.order_id, w.item.item_id, 12);
    await setStatus(w.order.order_id, 'picking');

    await dispatch(w.order.order_id, w.item.item_id, w.location.location_id, 5);
    expect(await level(w.item.item_id, w.location.location_id)).toMatchObject({ qty_on_hand: 15, qty_reserved: 7 });
    expect(await heldBy(w.order.order_id)).toEqual([[w.item.item_id, w.location.location_id, 7]]);
    const [line] = await repos()['outbound-order-lines'].findMany({ where: { order_id: w.order.order_id } });
    expect(line?.qty_dispatched).toBe(5);

    await dispatch(w.order.order_id, w.item.item_id, w.location.location_id, 7);
    expect(await level(w.item.item_id, w.location.location_id)).toMatchObject({ qty_on_hand: 8, qty_reserved: 0 });
    expect(await held(w.order.order_id)).toHaveLength(0);
    await expect(setStatus(w.order.order_id, 'dispatched')).resolves.toMatchObject({ status: 'dispatched' });
  });

  it('a dispatch from another location hands the unused reservation back', async () => {
    await receive(w.item.item_id, w.location.location_id, 10);
    await receive(w.item.item_id, w.location2.location_id, 10);
    await addLine(w.order.order_id, w.item.item_id, 6);
    await setStatus(w.order.order_id, 'picking');
    expect(await heldBy(w.order.order_id)).toEqual([[w.item.item_id, w.location.location_id, 6]]); // tie: lowest code first

    await dispatch(w.order.order_id, w.item.item_id, w.location2.location_id, 6);
    expect(await held(w.order.order_id)).toHaveLength(0);
    expect(await level(w.item.item_id, w.location.location_id)).toMatchObject({ qty_on_hand: 10, qty_reserved: 0 });
    expect(await level(w.item.item_id, w.location2.location_id)).toMatchObject({ qty_on_hand: 4, qty_reserved: 0 });
  });

  it('a dispatch bigger than the reservation at a location tops up from free stock there', async () => {
    await receive(w.item.item_id, w.location.location_id, 15);
    await addLine(w.order.order_id, w.item.item_id, 10);
    await setStatus(w.order.order_id, 'picking');
    await dispatch(w.order.order_id, w.item.item_id, w.location.location_id, 10);
    expect(await level(w.item.item_id, w.location.location_id)).toMatchObject({ qty_on_hand: 5, qty_reserved: 0 });
  });

  it('an over-dispatch fails as a whole and leaves stock and reservations as they were', async () => {
    await receive(w.item.item_id, w.location.location_id, 20);
    await addLine(w.order.order_id, w.item.item_id, 10);
    await setStatus(w.order.order_id, 'picking');
    await expect(dispatch(w.order.order_id, w.item.item_id, w.location.location_id, 11)).rejects.toThrow(/cannot exceed qty_ordered/);
    expect(await level(w.item.item_id, w.location.location_id)).toMatchObject({ qty_on_hand: 20, qty_reserved: 10 });
    expect(await heldBy(w.order.order_id)).toEqual([[w.item.item_id, w.location.location_id, 10]]);
  });
});

describe('changing an order that is being picked', () => {
  it('keeps the reservations in step with its lines', async () => {
    await receive(w.item.item_id, w.location.location_id, 20);
    await receive(w.item2.item_id, w.location2.location_id, 10);
    const first = await addLine(w.order.order_id, w.item.item_id, 5);
    await setStatus(w.order.order_id, 'picking');
    expect(await heldBy(w.order.order_id)).toEqual([[w.item.item_id, w.location.location_id, 5]]);

    const second = await addLine(w.order.order_id, w.item2.item_id, 3); // a new line while picking
    expect((await level(w.item2.item_id, w.location2.location_id))?.qty_reserved).toBe(3);

    await lines().update!.execute({ actor: ctx.admin, id: first.line_id, patch: { qty_ordered: 9 } });
    expect((await level(w.item.item_id, w.location.location_id))?.qty_reserved).toBe(9);

    await expect(lines().update!.execute({ actor: ctx.admin, id: first.line_id, patch: { qty_ordered: 100 } }))
      .rejects.toThrow('BRK-001 needs 91 but only 11 is available');
    expect((await repos()['outbound-order-lines'].findById(first.line_id))?.qty_ordered).toBe(9);
    expect((await level(w.item.item_id, w.location.location_id))?.qty_reserved).toBe(9);

    await lines().update!.execute({ actor: ctx.admin, id: first.line_id, patch: { qty_ordered: 4 } });
    expect((await level(w.item.item_id, w.location.location_id))?.qty_reserved).toBe(4);

    await lines().delete!.execute({ actor: ctx.admin, id: first.line_id });
    expect((await level(w.item.item_id, w.location.location_id))?.qty_reserved).toBe(0);

    await lines().update!.execute({ actor: ctx.admin, id: second.line_id, patch: { item_id: w.item.item_id } });
    expect((await level(w.item2.item_id, w.location2.location_id))?.qty_reserved).toBe(0);
    expect((await level(w.item.item_id, w.location.location_id))?.qty_reserved).toBe(3);
  });

  it('a driver recording a dispatched quantity on the line frees what is no longer needed', async () => {
    await receive(w.item.item_id, w.location.location_id, 20);
    const line = await addLine(w.order.order_id, w.item.item_id, 8);
    await setStatus(w.order.order_id, 'picking');
    const driver = { userId: w.driver.user_id, role: 'driver' as const };
    await lines().update!.execute({ actor: driver, id: line.line_id, patch: { qty_dispatched: 3 } });
    expect((await level(w.item.item_id, w.location.location_id))?.qty_reserved).toBe(5);
  });

  it('the warehouse of an order can only change before picking starts', async () => {
    const other = await ctx.create<{ warehouse_id: number }>('warehouses', { code: 'WH2', name: 'Second' });
    await expect(orders().update!.execute({ actor: ctx.admin, id: w.order.order_id, patch: { warehouse_id: other.warehouse_id } }))
      .resolves.toMatchObject({ warehouse_id: other.warehouse_id });
    await orders().update!.execute({ actor: ctx.admin, id: w.order.order_id, patch: { warehouse_id: w.warehouse.warehouse_id } });
    await setStatus(w.order.order_id, 'picking');
    await expect(orders().update!.execute({ actor: ctx.admin, id: w.order.order_id, patch: { warehouse_id: other.warehouse_id } }))
      .rejects.toThrow(/cannot be changed once picking has started/);
  });

  it('orders that are being picked or on the road cannot be deleted, pending ones can', async () => {
    await setStatus(w.order.order_id, 'picking');
    await expect(orders().delete!.execute({ actor: ctx.admin, id: w.order.order_id })).rejects.toThrow(/being picked and cannot be deleted; cancel it first/);
    await setStatus(w.order.order_id, 'dispatched');
    await expect(orders().delete!.execute({ actor: ctx.admin, id: w.order.order_id })).rejects.toThrow(/on its way and cannot be deleted/);
    await setStatus(w.order.order_id, 'delivered');
    await expect(orders().delete!.execute({ actor: ctx.admin, id: w.order.order_id })).resolves.toBeUndefined();

    const pending = await newOrder('ORD-0009');
    await expect(orders().delete!.execute({ actor: ctx.admin, id: pending.order_id })).resolves.toBeUndefined();
  });
});

describe('low-stock alerts and reservations', () => {
  const alerts = async (): Promise<StockAlert[]> => repos()['stock-alerts'].findMany({ where: { alert_type: 'LOW_STOCK' } });

  it('count available stock: raised when a reservation pushes it below the minimum, cleared when it is released', async () => {
    await ctx.create('item-thresholds', { item_id: w.item.item_id, warehouse_id: w.warehouse.warehouse_id, min_qty: 10, reorder_qty: 50, max_qty: 100 });
    await receive(w.item.item_id, w.location.location_id, 30);
    expect((await alerts()).every((a) => a.status === 'resolved')).toBe(true);

    await addLine(w.order.order_id, w.item.item_id, 25);
    await setStatus(w.order.order_id, 'picking'); // 30 on hand, 25 promised: only 5 available
    const open = (await alerts()).filter((a) => a.status === 'open');
    expect(open).toHaveLength(1);
    expect(open[0]?.message).toBe('Low stock for BRK-001: 5 available, minimum is 10');

    await setStatus(w.order.order_id, 'cancelled');
    expect((await alerts()).every((a) => a.status === 'resolved')).toBe(true);
  });
});

describe('the pick list', () => {
  it('lists what is reserved with order, item and location details, filtered and searchable', async () => {
    await receive(w.item.item_id, w.location.location_id, 20);
    await receive(w.item2.item_id, w.location2.location_id, 20);
    await addLine(w.order.order_id, w.item.item_id, 4);
    await addLine(w.order.order_id, w.item2.item_id, 6);
    await setStatus(w.order.order_id, 'picking');
    const staff = await ctx.actorWithRole('warehouse_staff');
    const list = ctx.container.useCases.listStockReservations;

    const all = await list.execute({ actor: staff, filters: { order_id: w.order.order_id } });
    expect(all.total).toBe(2);
    expect(all.items[0]).toMatchObject({
      quantity: 4,
      order: { order_no: 'ORD-0001', status: 'picking', warehouse_id: w.warehouse.warehouse_id },
      item: { sku: 'BRK-001', name: 'Brake pad' },
      location: { code: 'A-01-01', warehouse_id: w.warehouse.warehouse_id },
    });

    expect((await list.execute({ actor: staff, filters: { location_id: w.location2.location_id } })).items.map((r) => r.item?.sku)).toEqual(['OIL-001']);
    expect((await list.execute({ actor: staff, filters: { item_id: w.item.item_id } })).total).toBe(1);
    expect((await list.execute({ actor: staff, q: 'engine' })).items.map((r) => r.item?.sku)).toEqual(['OIL-001']);
    expect((await list.execute({ actor: staff, filters: { warehouse_id: w.warehouse.warehouse_id } })).total).toBe(2);
    expect((await list.execute({ actor: staff, filters: { warehouse_id: 9999 } })).total).toBe(0);
    await expect(list.execute({ actor: staff, filters: { order_id: 'abc' } })).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
  });

  it('is readable by drivers and warehouse staff, and is read only', async () => {
    const driver = await ctx.actorWithRole('driver');
    await expect(ctx.container.useCases.listStockReservations.execute({ actor: driver })).resolves.toMatchObject({ total: 0 });
    const reservations = ctx.container.useCases.entities['stock-reservations']!;
    expect(reservations.get).toBeDefined();
    expect(reservations.create).toBeUndefined();
    expect(reservations.update).toBeUndefined();
    expect(reservations.delete).toBeUndefined();
  });

  it('keeps items and locations that are reserved from being deleted', async () => {
    await receive(w.item.item_id, w.location.location_id, 5);
    await addLine(w.order.order_id, w.item.item_id, 3);
    await setStatus(w.order.order_id, 'picking');
    await expect(ctx.container.useCases.entities.items!.delete!.execute({ actor: ctx.admin, id: w.item.item_id })).rejects.toMatchObject({ code: 'CONFLICT' });
    await expect(ctx.container.useCases.entities.locations!.delete!.execute({ actor: ctx.admin, id: w.location.location_id })).rejects.toMatchObject({ code: 'CONFLICT' });
  });
});
