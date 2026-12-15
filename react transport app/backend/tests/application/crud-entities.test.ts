import { describe, expect, it } from 'vitest';
import { NotFoundError } from '../../src/domain/shared/errors';
import { DESCRIPTORS } from '../../src/domain/entities';
import type { EntityName } from '../../src/domain/shared/entity';
import { type World, createContext, seedWorld } from '../helpers/context';

interface Case {
  name: EntityName;
  payload: (w: World) => object;
  patch: (w: World) => object;
}

/** One lifecycle per full-CRUD entity, run through its inbound use cases (create, get, list, update, delete). */
const cases: Case[] = [
  { name: 'warehouses', payload: () => ({ code: 'WH2', name: 'Second' }), patch: () => ({ name: 'Renamed', city: 'Utrecht' }) },
  { name: 'storage-zones', payload: (w) => ({ warehouse_id: w.warehouse.warehouse_id, code: 'COLD', name: 'Cold', zone_type: 'cold' }), patch: () => ({ zone_type: 'hazmat' }) },
  { name: 'locations', payload: (w) => ({ zone_id: w.zone.zone_id, code: 'B-01-01', barcode: 'LOC-B0101' }), patch: () => ({ is_active: false }) },
  { name: 'categories', payload: (w) => ({ name: 'Tyres', parent_category_id: w.category.category_id }), patch: () => ({ name: 'Winter tyres' }) },
  { name: 'items', payload: (w) => ({ category_id: w.category.category_id, sku: 'TYR-001', name: 'Tyre', unit_of_measure: 'EA' }), patch: () => ({ status: 'discontinued', weight_kg: 9.5 }) },
  { name: 'item-barcodes', payload: (w) => ({ item_id: w.item.item_id, code: '8710000000011', code_type: 'BARCODE' }), patch: () => ({ code_type: 'QR' }) },
  { name: 'item-thresholds', payload: (w) => ({ item_id: w.item.item_id, warehouse_id: w.warehouse.warehouse_id, min_qty: 5, reorder_qty: 20, max_qty: 80 }), patch: () => ({ min_qty: 8 }) },
  { name: 'suppliers', payload: () => ({ name: 'Globex', phone: '+31 10 555 0100' }), patch: () => ({ contact_name: 'Hank' }) },
  { name: 'customers', payload: () => ({ name: 'Retail BV' }), patch: () => ({ delivery_address: '2 Dock St' }) },
  { name: 'vehicles', payload: () => ({ plate_no: 'ZZ-999-Z', vehicle_type: 'truck' }), patch: () => ({ status: 'maintenance', capacity_kg: 8000 }) },
  { name: 'inbound-shipments', payload: (w) => ({ supplier_id: w.supplier.supplier_id, warehouse_id: w.warehouse.warehouse_id, reference_no: 'SH-0002' }), patch: () => ({ status: 'receiving' }) },
  { name: 'inbound-shipment-lines', payload: (w) => ({ shipment_id: w.shipment.shipment_id, item_id: w.item.item_id, qty_expected: 40 }), patch: () => ({ qty_received: 12 }) },
  { name: 'outbound-orders', payload: (w) => ({ customer_id: w.customer.customer_id, warehouse_id: w.warehouse.warehouse_id, order_no: 'ORD-0002' }), patch: (w) => ({ status: 'cancelled', driver_id: w.driver.user_id }) },
  { name: 'outbound-order-lines', payload: (w) => ({ order_id: w.order.order_id, item_id: w.item.item_id, qty_ordered: 6 }), patch: () => ({ qty_dispatched: 2 }) },
  { name: 'stock-counts', payload: (w) => ({ warehouse_id: w.warehouse.warehouse_id }), patch: () => ({ status: 'in_progress' }) },
  { name: 'stock-count-lines', payload: (w) => ({ count_id: w.count.count_id, item_id: w.item.item_id, location_id: w.location.location_id, qty_expected: 3 }), patch: () => ({ qty_counted: 3 }) },
  { name: 'stock-alerts', payload: (w) => ({ item_id: w.item.item_id, warehouse_id: w.warehouse.warehouse_id, alert_type: 'NEEDS_ATTENTION', message: 'Pallet looks damaged' }), patch: () => ({ severity: 'critical', status: 'acknowledged' }) },
  { name: 'notifications', payload: (w) => ({ user_id: w.driver.user_id, alert_id: 1, channel: 'push' }), patch: () => ({ read_at: '2026-03-01T09:00:00.000Z' }) },
];

describe('generic CRUD use cases, per entity', () => {
  it.each(cases)('$name: create → get → list → update → delete', async ({ name, payload, patch }) => {
    const ctx = await createContext();
    const world = await seedWorld(ctx);
    if (name === 'notifications') {
      await ctx.create('stock-alerts', { item_id: world.item.item_id, warehouse_id: world.warehouse.warehouse_id, alert_type: 'NEEDS_ATTENTION', message: 'seed' });
    }
    const useCases = ctx.container.useCases.entities[name];
    expect(useCases?.create && useCases.update && useCases.delete, `${name} exposes full CRUD`).toBeTruthy();
    const idField = DESCRIPTORS[name].idFields[0] as string;
    const actor = ctx.admin;

    const created = (await useCases!.create!.execute({ actor, data: payload(world) })) as Record<string, unknown>;
    const id = created[idField] as number;
    expect(id).toBeGreaterThan(0);

    expect(await useCases!.get.execute({ actor, id })).toEqual(created);
    const page = await useCases!.list.execute({ actor });
    expect(page.items.map((row) => (row as Record<string, unknown>)[idField])).toContain(id);

    const updated = await useCases!.update!.execute({ actor, id, patch: patch(world) });
    expect(updated).toMatchObject(patch(world));

    await useCases!.delete!.execute({ actor, id });
    await expect(useCases!.get.execute({ actor, id })).rejects.toBeInstanceOf(NotFoundError);
  });

  it('roles: update a description, delete an unused role and recreate it', async () => {
    const ctx = await createContext();
    const roles = ctx.container.useCases.entities.roles!;
    const page = await roles.list.execute({ actor: ctx.admin });
    expect(page.total).toBe(4);
    const driver = page.items.find((r) => (r as { name: string }).name === 'driver') as { role_id: number };
    expect(await roles.update!.execute({ actor: ctx.admin, id: driver.role_id, patch: { description: 'Drivers' } })).toMatchObject({ description: 'Drivers' });
    await roles.delete!.execute({ actor: ctx.admin, id: driver.role_id });
    expect(await roles.create!.execute({ actor: ctx.admin, data: { name: 'driver' } })).toMatchObject({ name: 'driver' });
  });

  it('users: created from a password, never exposing the hash; the password can be changed', async () => {
    const ctx = await createContext();
    const staff = await ctx.actorWithRole('warehouse_staff', 'staff@test.local');
    const { users } = ctx.persistence.repositories;
    expect((await users.findById(staff.userId))?.password_hash).toBe('fake$password123');

    const publicRow = await ctx.container.useCases.entities.users!.get.execute({ actor: ctx.admin, id: staff.userId });
    expect(publicRow).not.toHaveProperty('password_hash');
    await ctx.container.useCases.updateUser.execute({ actor: ctx.admin, id: staff.userId, patch: { password: 'new-password-1', full_name: 'Renamed' } });
    expect((await users.findById(staff.userId))?.password_hash).toBe('fake$new-password-1');
    await expect(ctx.container.useCases.updateUser.execute({ actor: ctx.admin, id: staff.userId, patch: { password: 'short' } })).rejects.toThrow(/at least 8/);
    await expect(ctx.container.useCases.createUser.execute({ actor: ctx.admin, data: { email: 'x@y.zz' } })).rejects.toThrow(/password is required/);
  });

  it('enforces unique keys, foreign keys and read-only fields', async () => {
    const ctx = await createContext();
    const w = await seedWorld(ctx);
    const items = ctx.container.useCases.entities.items!;
    const payload = { category_id: w.category.category_id, sku: w.item.sku, name: 'Dup', unit_of_measure: 'EA' };
    await expect(items.create!.execute({ actor: ctx.admin, data: payload })).rejects.toMatchObject({ code: 'CONFLICT' });
    await expect(items.create!.execute({ actor: ctx.admin, data: { ...payload, sku: 'NEW', category_id: 9999 } })).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    await expect(items.create!.execute({ actor: ctx.admin, data: { ...payload, sku: 'NEW', item_id: 7 } })).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    await expect(items.update!.execute({ actor: ctx.admin, id: w.item2.item_id, patch: { sku: w.item.sku } })).rejects.toMatchObject({ code: 'CONFLICT' });
    await expect(items.update!.execute({ actor: ctx.admin, id: w.item.item_id, patch: { sku: w.item.sku } })).resolves.toBeTruthy();
  });

  it('a barcode flagged primary demotes the other primary barcode of that item', async () => {
    const ctx = await createContext();
    const w = await seedWorld(ctx);
    const first = await ctx.create<{ barcode_id: number }>('item-barcodes', { item_id: w.item.item_id, code: 'AAA', is_primary: true });
    await ctx.create('item-barcodes', { item_id: w.item.item_id, code: 'BBB', is_primary: true });
    expect((await ctx.persistence.repositories['item-barcodes'].findById(first.barcode_id))?.is_primary).toBe(false);
  });

  it('lists with search, filters, sorting and paging', async () => {
    const ctx = await createContext();
    await seedWorld(ctx);
    const list = ctx.container.useCases.entities.warehouses!.list;
    await ctx.create('warehouses', { code: 'WH2', name: 'Harbour depot', city: 'Antwerp' });
    expect((await list.execute({ actor: ctx.admin, q: 'harbour' })).items).toHaveLength(1);
    expect((await list.execute({ actor: ctx.admin, filters: { city: 'Rotterdam' } })).total).toBe(1);
    const sorted = await list.execute({ actor: ctx.admin, sort: 'code', order: 'desc', limit: 1 });
    expect(sorted).toMatchObject({ total: 2, limit: 1, offset: 0 });
    expect((sorted.items[0] as { code: string }).code).toBe('WH2');
    await expect(list.execute({ actor: ctx.admin, sort: 'password' })).rejects.toThrow(/not a sortable field/);
  });

  it('lets a category move but never below itself', async () => {
    const ctx = await createContext();
    const w = await seedWorld(ctx);
    const child = await ctx.create<{ category_id: number }>('categories', { name: 'Child', parent_category_id: w.category.category_id });
    await expect(ctx.container.useCases.entities.categories!.update!.execute({
      actor: ctx.admin, id: w.category.category_id, patch: { parent_category_id: child.category_id },
    })).rejects.toThrow(/cannot be moved below itself/);
  });
});

describe('ledger and snapshot entities', () => {
  it('stock-movements and scan-events are append-only; stock-levels are read-only', async () => {
    const ctx = await createContext();
    const entities = ctx.container.useCases.entities;
    for (const name of ['stock-movements', 'scan-events'] as const) {
      expect(entities[name]?.create, `${name} can be created`).toBeDefined();
      expect(entities[name]?.update, `${name} cannot be updated`).toBeUndefined();
      expect(entities[name]?.delete, `${name} cannot be deleted`).toBeUndefined();
    }
    expect(entities['stock-levels']?.create).toBeUndefined();
    expect(entities['stock-levels']?.update).toBeUndefined();
    expect(entities['stock-levels']?.delete).toBeUndefined();
  });

  it('user-warehouses has dedicated use cases instead of generic ones', async () => {
    const ctx = await createContext();
    expect(ctx.container.useCases.entities['user-warehouses']).toBeUndefined();
  });
});
