import { beforeEach, describe, expect, it } from 'vitest';
import type { Location, OutboundOrder, StorageZone, Vehicle, Warehouse } from '../../src/domain/entities';
import { type TestContext, type World, createContext, seedWorld } from '../helpers/context';

let ctx: TestContext;
let w: World;

const entities = () => ctx.container.useCases.entities;
const move = (data: object) => ctx.container.useCases.recordStockMovement.execute({ actor: ctx.admin, data });
const warehouseStatus = (id: number, status: string) =>
  entities().warehouses!.update!.execute({ actor: ctx.admin, id, patch: { status } });
const vehicleStatus = (id: number, status: string) =>
  entities().vehicles!.update!.execute({ actor: ctx.admin, id, patch: { status } });
const orderPatch = (id: number, patch: object, actor = ctx.admin) =>
  entities()['outbound-orders']!.update!.execute({ actor, id, patch });
const storedVehicle = async (id: number) => (await ctx.persistence.repositories.vehicles.findById(id)) as Vehicle;
const newVehicle = (plate: string, status?: string) =>
  ctx.create<Vehicle>('vehicles', { plate_no: plate, vehicle_type: 'van', ...(status ? { status } : {}) });
const newOrder = (orderNo: string, extra: object = {}) =>
  ctx.create<OutboundOrder>('outbound-orders', {
    customer_id: w.customer.customer_id, warehouse_id: w.warehouse.warehouse_id, order_no: orderNo, ...extra,
  });

/** A second warehouse with two locations, optionally already switched off. */
async function secondWarehouse(status?: string): Promise<{ warehouse: Warehouse; a: Location; b: Location }> {
  const warehouse = await ctx.create<Warehouse>('warehouses', { code: 'WH2', name: 'Second', ...(status ? { status } : {}) });
  const zone = await ctx.create<StorageZone>('storage-zones', { warehouse_id: warehouse.warehouse_id, code: 'Z', name: 'Z', zone_type: 'ambient' });
  const a = await ctx.create<Location>('locations', { zone_id: zone.zone_id, code: 'W2-01', barcode: 'W2-01' });
  const b = await ctx.create<Location>('locations', { zone_id: zone.zone_id, code: 'W2-02', barcode: 'W2-02' });
  return { warehouse, a, b };
}

beforeEach(async () => {
  ctx = await createContext();
  w = await seedWorld(ctx);
});

describe('warehouse status', () => {
  it('is active unless said otherwise, and only active or inactive are accepted', async () => {
    expect(w.warehouse.status).toBe('active');
    await expect(ctx.create('warehouses', { code: 'X', name: 'X', status: 'closed' })).rejects.toMatchObject({ code: 'VALIDATION_ERROR', message: expect.stringContaining('must be one of: active, inactive') });
    await expect(warehouseStatus(w.warehouse.warehouse_id, 'closed')).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    await expect(ctx.create('warehouses', { code: 'X', name: 'X', status: 'inactive' })).resolves.toMatchObject({ status: 'inactive' });
  });

  it('cannot be switched off while shipments, orders or counts are open; the error counts them', async () => {
    await expect(warehouseStatus(w.warehouse.warehouse_id, 'inactive')).rejects.toMatchObject({
      code: 'BUSINESS_RULE_VIOLATION',
      message: 'Warehouse WH1 cannot be deactivated while it has open work: 1 inbound shipment, 1 outbound order, 1 stock count',
    });
    expect((await ctx.persistence.repositories.warehouses.findById(w.warehouse.warehouse_id))?.status).toBe('active');

    await entities()['inbound-shipments']!.update!.execute({ actor: ctx.admin, id: w.shipment.shipment_id, patch: { status: 'cancelled' } });
    await expect(warehouseStatus(w.warehouse.warehouse_id, 'inactive')).rejects.toThrow('1 outbound order, 1 stock count');
    await orderPatch(w.order.order_id, { status: 'cancelled' });
    await expect(warehouseStatus(w.warehouse.warehouse_id, 'inactive')).rejects.toThrow('open work: 1 stock count');
    for (const status of ['in_progress', 'closed']) {
      await entities()['stock-counts']!.update!.execute({ actor: ctx.admin, id: w.count.count_id, patch: { status } });
    }
    await expect(warehouseStatus(w.warehouse.warehouse_id, 'inactive')).resolves.toMatchObject({ status: 'inactive' });
  });

  it('counts an order that is being picked as open work, but not one that has left the building', async () => {
    const { warehouse } = await secondWarehouse();
    const order = await ctx.create<OutboundOrder>('outbound-orders', { customer_id: w.customer.customer_id, warehouse_id: warehouse.warehouse_id, order_no: 'ORD-W2' });
    await orderPatch(order.order_id, { status: 'picking' });
    await expect(warehouseStatus(warehouse.warehouse_id, 'inactive')).rejects.toThrow('open work: 1 outbound order');
    await orderPatch(order.order_id, { status: 'dispatched' });
    await expect(warehouseStatus(warehouse.warehouse_id, 'inactive')).resolves.toMatchObject({ status: 'inactive' });
  });

  it('an inactive warehouse takes no new shipments, orders or counts, until it is switched back on', async () => {
    const { warehouse } = await secondWarehouse('inactive');
    const shipment = { supplier_id: w.supplier.supplier_id, warehouse_id: warehouse.warehouse_id, reference_no: 'SH-W2' };
    const order = { customer_id: w.customer.customer_id, warehouse_id: warehouse.warehouse_id, order_no: 'ORD-W2' };
    await expect(ctx.create('inbound-shipments', shipment)).rejects.toThrow('Warehouse WH2 is inactive and cannot take new inbound shipments');
    await expect(ctx.create('outbound-orders', order)).rejects.toThrow('Warehouse WH2 is inactive and cannot take new outbound orders');
    await expect(ctx.create('stock-counts', { warehouse_id: warehouse.warehouse_id })).rejects.toThrow('Warehouse WH2 is inactive and cannot start a stock count');

    // moving existing documents into it is refused as well
    await expect(entities()['inbound-shipments']!.update!.execute({ actor: ctx.admin, id: w.shipment.shipment_id, patch: { warehouse_id: warehouse.warehouse_id } }))
      .rejects.toThrow(/inactive/);
    await expect(orderPatch(w.order.order_id, { warehouse_id: warehouse.warehouse_id })).rejects.toThrow(/inactive/);

    await warehouseStatus(warehouse.warehouse_id, 'active');
    await expect(ctx.create('inbound-shipments', shipment)).resolves.toBeTruthy();
    await expect(ctx.create('outbound-orders', order)).resolves.toBeTruthy();
    await expect(ctx.create('stock-counts', { warehouse_id: warehouse.warehouse_id })).resolves.toBeTruthy();
  });

  it('an inactive warehouse takes no new stock, but stock can still leave it or move around inside it', async () => {
    const { warehouse, a, b } = await secondWarehouse();
    const itemId = w.item.item_id;
    await move({ item_id: itemId, movement_type: 'RECEIPT', to_location_id: a.location_id, quantity: 20 });
    await move({ item_id: itemId, movement_type: 'RECEIPT', to_location_id: w.location.location_id, quantity: 5 });
    await warehouseStatus(warehouse.warehouse_id, 'inactive');

    const refused = /Warehouse WH2 is inactive and cannot receive stock/;
    await expect(move({ item_id: itemId, movement_type: 'RECEIPT', to_location_id: a.location_id, quantity: 1 })).rejects.toThrow(refused);
    await expect(move({ item_id: itemId, movement_type: 'ADJUSTMENT', to_location_id: a.location_id, quantity: 1, reason_code: 'FOUND' })).rejects.toThrow(refused);
    await expect(move({ item_id: itemId, movement_type: 'TRANSFER', from_location_id: w.location.location_id, to_location_id: a.location_id, quantity: 1 })).rejects.toThrow(refused);

    await expect(move({ item_id: itemId, movement_type: 'TRANSFER', from_location_id: a.location_id, to_location_id: b.location_id, quantity: 2 })).resolves.toBeTruthy();
    await expect(move({ item_id: itemId, movement_type: 'TRANSFER', from_location_id: a.location_id, to_location_id: w.location.location_id, quantity: 3 })).resolves.toBeTruthy();
    await expect(move({ item_id: itemId, movement_type: 'ADJUSTMENT', from_location_id: a.location_id, quantity: 1, reason_code: 'DAMAGED' })).resolves.toBeTruthy();
    await expect(move({ item_id: itemId, movement_type: 'DISPATCH', from_location_id: a.location_id, quantity: 4 })).resolves.toBeTruthy();

    await warehouseStatus(warehouse.warehouse_id, 'active');
    await expect(move({ item_id: itemId, movement_type: 'RECEIPT', to_location_id: a.location_id, quantity: 1 })).resolves.toBeTruthy();
  });
});

describe('vehicle status', () => {
  it('is available unless said otherwise, and only the listed statuses are accepted', async () => {
    expect(w.vehicle.status).toBe('available');
    await expect(newVehicle('NEW-1', 'broken')).rejects.toMatchObject({ code: 'VALIDATION_ERROR', message: expect.stringContaining('must be one of: available, in_use, maintenance, out_of_service') });
    await expect(newVehicle('NEW-2', 'maintenance')).resolves.toMatchObject({ status: 'maintenance' });
    await expect(newVehicle('NEW-3', 'out_of_service')).resolves.toMatchObject({ status: 'out_of_service' });
  });

  it('people can never mark a vehicle in use or take it out of use', async () => {
    await expect(newVehicle('NEW-1', 'in_use')).rejects.toMatchObject({ code: 'VALIDATION_ERROR', message: expect.stringContaining('assigned by the system') });
    await expect(vehicleStatus(w.vehicle.vehicle_id, 'in_use')).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    expect((await storedVehicle(w.vehicle.vehicle_id)).status).toBe('available');
  });

  it('follows the allowed moves between available, maintenance and out of service', async () => {
    const id = w.vehicle.vehicle_id;
    await expect(vehicleStatus(id, 'maintenance')).resolves.toMatchObject({ status: 'maintenance' });
    await expect(vehicleStatus(id, 'out_of_service')).resolves.toMatchObject({ status: 'out_of_service' });
    await expect(vehicleStatus(id, 'maintenance')).resolves.toMatchObject({ status: 'maintenance' });
    await expect(vehicleStatus(id, 'available')).resolves.toMatchObject({ status: 'available' });
    await expect(vehicleStatus(id, 'out_of_service')).resolves.toMatchObject({ status: 'out_of_service' });
    await expect(vehicleStatus(id, 'available')).resolves.toMatchObject({ status: 'available' });
  });

  it('a vehicle that is in maintenance or out of service cannot be given an order', async () => {
    const maintenance = await newVehicle('MNT-1', 'maintenance');
    const broken = await newVehicle('OOS-1', 'out_of_service');
    await expect(newOrder('ORD-V1', { vehicle_id: maintenance.vehicle_id })).rejects.toThrow("Vehicle MNT-1 has status 'maintenance' and cannot be assigned to an order");
    await expect(newOrder('ORD-V2', { vehicle_id: broken.vehicle_id })).rejects.toThrow("Vehicle OOS-1 has status 'out_of_service'");
    await expect(orderPatch(w.order.order_id, { vehicle_id: maintenance.vehicle_id })).rejects.toThrow(/cannot be assigned to an order/);
    const spare = await newVehicle('OK-1');
    await expect(orderPatch(w.order.order_id, { vehicle_id: spare.vehicle_id })).resolves.toMatchObject({ vehicle_id: spare.vehicle_id });
  });

  it('a vehicle sent to maintenance after it was assigned cannot be used to dispatch', async () => {
    await orderPatch(w.order.order_id, { status: 'picking' });
    await vehicleStatus(w.vehicle.vehicle_id, 'maintenance');
    await expect(orderPatch(w.order.order_id, { status: 'dispatched' })).rejects.toThrow("Vehicle AB-123-C has status 'maintenance' and cannot dispatch an order");
    expect((await ctx.persistence.repositories['outbound-orders'].findById(w.order.order_id))?.status).toBe('picking');
    await vehicleStatus(w.vehicle.vehicle_id, 'available');
    await expect(orderPatch(w.order.order_id, { status: 'dispatched' })).resolves.toMatchObject({ status: 'dispatched' });
  });
});

describe('vehicle use follows the road', () => {
  it('is in use from dispatch until delivery, and nobody can override that meanwhile', async () => {
    await orderPatch(w.order.order_id, { status: 'picking' });
    expect((await storedVehicle(w.vehicle.vehicle_id)).status).toBe('available');
    await orderPatch(w.order.order_id, { status: 'dispatched' });
    expect((await storedVehicle(w.vehicle.vehicle_id)).status).toBe('in_use');

    await expect(vehicleStatus(w.vehicle.vehicle_id, 'available')).rejects.toThrow(/cannot be changed while it is 'in_use'/);
    await expect(vehicleStatus(w.vehicle.vehicle_id, 'maintenance')).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    // everything else about the vehicle can still be edited
    await entities().vehicles!.update!.execute({ actor: ctx.admin, id: w.vehicle.vehicle_id, patch: { capacity_kg: 1500 } });

    await orderPatch(w.order.order_id, { status: 'delivered' });
    expect((await storedVehicle(w.vehicle.vehicle_id)).status).toBe('available');
  });

  it('stays in use until the last of its dispatched orders is delivered', async () => {
    const second = await newOrder('ORD-0002', { vehicle_id: w.vehicle.vehicle_id });
    for (const order of [w.order, second]) {
      await orderPatch(order.order_id, { status: 'picking' });
      await orderPatch(order.order_id, { status: 'dispatched' });
    }
    expect((await storedVehicle(w.vehicle.vehicle_id)).status).toBe('in_use');
    await orderPatch(w.order.order_id, { status: 'delivered' });
    expect((await storedVehicle(w.vehicle.vehicle_id)).status).toBe('in_use');
    await orderPatch(second.order_id, { status: 'delivered' });
    expect((await storedVehicle(w.vehicle.vehicle_id)).status).toBe('available');
  });

  it('moving a dispatched order to another vehicle moves the in-use mark with it', async () => {
    const spare = await newVehicle('SPARE-1');
    const broken = await newVehicle('MNT-1', 'maintenance');
    await orderPatch(w.order.order_id, { status: 'picking' });
    await orderPatch(w.order.order_id, { status: 'dispatched' });
    await expect(orderPatch(w.order.order_id, { vehicle_id: broken.vehicle_id })).rejects.toThrow(/cannot be assigned to an order/);

    await orderPatch(w.order.order_id, { vehicle_id: spare.vehicle_id });
    expect((await storedVehicle(w.vehicle.vehicle_id)).status).toBe('available');
    expect((await storedVehicle(spare.vehicle_id)).status).toBe('in_use');
    // and with the first vehicle free again, it can now go to maintenance
    await expect(vehicleStatus(w.vehicle.vehicle_id, 'maintenance')).resolves.toMatchObject({ status: 'maintenance' });
  });

  it('dispatching an order without a vehicle changes no vehicle', async () => {
    const order = await newOrder('ORD-NOVEH');
    await orderPatch(order.order_id, { status: 'picking' });
    await orderPatch(order.order_id, { status: 'dispatched' });
    expect((await storedVehicle(w.vehicle.vehicle_id)).status).toBe('available');
  });

  it('a driver delivering their own order frees the vehicle too', async () => {
    const driver = { userId: w.driver.user_id, role: 'driver' as const };
    await orderPatch(w.order.order_id, { status: 'picking' }, driver);
    await orderPatch(w.order.order_id, { status: 'dispatched' }, driver);
    expect((await storedVehicle(w.vehicle.vehicle_id)).status).toBe('in_use');
    await orderPatch(w.order.order_id, { status: 'delivered' }, driver);
    expect((await storedVehicle(w.vehicle.vehicle_id)).status).toBe('available');
  });
});
