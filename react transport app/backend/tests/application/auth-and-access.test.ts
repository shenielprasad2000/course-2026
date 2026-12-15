import { beforeEach, describe, expect, it } from 'vitest';
import { createInMemoryPersistence } from '../../src/adapters/outbound/persistence/in-memory/create-in-memory-persistence';
import { JwtTokenService } from '../../src/adapters/outbound/security/jwt-token-service';
import { ScryptPasswordHasher } from '../../src/adapters/outbound/security/scrypt-password-hasher';
import { loadConfig } from '../../src/infrastructure/config';
import { createContainer } from '../../src/infrastructure/container';
import { type TestContext, type World, createContext, seedWorld } from '../helpers/context';

let ctx: TestContext;
beforeEach(async () => {
  ctx = await createContext();
});

describe('login and token authentication', () => {
  it('signs in with e-mail and password and returns a token that resolves back to the actor', async () => {
    const result = await ctx.container.useCases.login.execute({ email: ' ADMIN@test.local ', password: 'adminpass1' });
    expect(result.role).toBe('admin');
    expect(result.user).not.toHaveProperty('password_hash');
    expect(result.user.last_login_at).toBeTruthy();
    expect(await ctx.container.useCases.authenticate.execute({ token: result.token })).toEqual(ctx.admin);
    const me = await ctx.container.useCases.getCurrentUser.execute({ actor: ctx.admin });
    expect(me).toMatchObject({ role: 'admin', warehouses: [] });
  });

  it('gives the same error for unknown users, wrong passwords and inactive accounts', async () => {
    const staff = await ctx.actorWithRole('warehouse_staff', 'staff@test.local');
    const login = (email: string, password: string) => ctx.container.useCases.login.execute({ email, password });
    for (const attempt of [login('nobody@test.local', 'password123'), login('staff@test.local', 'wrong-password')]) {
      await expect(attempt).rejects.toMatchObject({ code: 'UNAUTHENTICATED', message: 'Invalid email or password' });
    }
    await ctx.container.useCases.entities.users!.update!.execute({ actor: ctx.admin, id: staff.userId, patch: { status: 'inactive' } });
    await expect(login('staff@test.local', 'password123')).rejects.toMatchObject({ message: 'Invalid email or password' });
    await expect(login('', 'x')).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
  });

  it('rejects tampered tokens and tokens of users deactivated after sign-in', async () => {
    const staff = await ctx.actorWithRole('warehouse_staff', 'staff@test.local');
    const { token } = await ctx.container.useCases.login.execute({ email: 'staff@test.local', password: 'password123' });
    await expect(ctx.container.useCases.authenticate.execute({ token: `${token}x` })).rejects.toMatchObject({ code: 'UNAUTHENTICATED' });
    await ctx.container.useCases.entities.users!.update!.execute({ actor: ctx.admin, id: staff.userId, patch: { status: 'inactive' } });
    await expect(ctx.container.useCases.authenticate.execute({ token })).rejects.toThrow(/not active/);
  });
});

describe('real security adapters', () => {
  it('scrypt hashes are salted and verifiable', async () => {
    const hasher = new ScryptPasswordHasher();
    const [a, b] = await Promise.all([hasher.hash('correct horse'), hasher.hash('correct horse')]);
    expect(a).not.toBe(b);
    expect(await hasher.verify('correct horse', a)).toBe(true);
    expect(await hasher.verify('wrong', a)).toBe(false);
    expect(await hasher.verify('x', 'not-a-hash')).toBe(false);
  });

  it('JWTs round-trip claims, expire, and fail under another secret', async () => {
    const secret = 's'.repeat(32);
    const tokens = new JwtTokenService(secret, 60);
    const { token, expiresAt } = await tokens.issue({ userId: 7, role: 'driver' });
    expect(await tokens.verify(token)).toEqual({ userId: 7, role: 'driver' });
    expect(new Date(expiresAt).getTime()).toBeGreaterThan(Date.now());
    expect(await new JwtTokenService('o'.repeat(32), 60).verify(token)).toBeNull();
    const expired = await new JwtTokenService(secret, 1).issue({ userId: 7, role: 'driver' });
    await new Promise((resolve) => setTimeout(resolve, 1100));
    expect(await new JwtTokenService(secret, 1).verify(expired.token)).toBeNull();
  });
});

describe('role-based access', () => {
  let w: World;
  beforeEach(async () => {
    w = await seedWorld(ctx);
  });

  it('enforces the permission matrix inside the use cases, not only at the edge', async () => {
    const staff = await ctx.actorWithRole('warehouse_staff');
    const supervisor = await ctx.actorWithRole('supervisor');
    const driver = await ctx.actorWithRole('driver');
    const e = ctx.container.useCases.entities;
    const item = { category_id: w.category.category_id, sku: 'NEW', name: 'New', unit_of_measure: 'EA' };
    await expect(e.items!.create!.execute({ actor: staff, data: item })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(e.items!.create!.execute({ actor: supervisor, data: item })).resolves.toBeTruthy();
    await expect(e.users!.list.execute({ actor: driver })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(ctx.container.useCases.createUser.execute({ actor: supervisor, data: {} })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(e.warehouses!.list.execute({ actor: driver })).resolves.toBeTruthy();
    await expect(e['stock-levels']!.list.execute({ actor: staff })).resolves.toBeTruthy();
  });

  it('drivers may only change the status of their own orders and the dispatched quantity of their own lines', async () => {
    const driver = { userId: w.driver.user_id, role: 'driver' as const };
    const stranger = await ctx.actorWithRole('driver');
    const orders = ctx.container.useCases.entities['outbound-orders']!;
    const lines = ctx.container.useCases.entities['outbound-order-lines']!;
    await ctx.container.useCases.recordStockMovement.execute({
      actor: ctx.admin, data: { item_id: w.item.item_id, movement_type: 'RECEIPT', to_location_id: w.location.location_id, quantity: 20 },
    }); // picking reserves the ordered stock, so there has to be some
    const line = await ctx.create<{ line_id: number }>('outbound-order-lines', { order_id: w.order.order_id, item_id: w.item.item_id, qty_ordered: 5 });
    await expect(orders.update!.execute({ actor: driver, id: w.order.order_id, patch: { status: 'picking' } })).resolves.toMatchObject({ status: 'picking' });
    await expect(orders.update!.execute({ actor: driver, id: w.order.order_id, patch: { order_no: 'HACK' } })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(orders.update!.execute({ actor: stranger, id: w.order.order_id, patch: { status: 'dispatched' } })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(lines.update!.execute({ actor: driver, id: line.line_id, patch: { qty_dispatched: 3 } })).resolves.toMatchObject({ qty_dispatched: 3 });
    await expect(lines.update!.execute({ actor: driver, id: line.line_id, patch: { qty_ordered: 50 } })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(lines.update!.execute({ actor: stranger, id: line.line_id, patch: { qty_dispatched: 4 } })).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('an order driver must be an active user with the driver role', async () => {
    const orders = ctx.container.useCases.entities['outbound-orders']!;
    const staff = await ctx.actorWithRole('warehouse_staff');
    await expect(orders.update!.execute({ actor: ctx.admin, id: w.order.order_id, patch: { driver_id: staff.userId } })).rejects.toThrow(/driver role/);
  });

  it('users only ever see and mark their own notifications', async () => {
    const supervisor = await ctx.actorWithRole('supervisor');
    const alert = await ctx.create<{ alert_id: number }>('stock-alerts', { item_id: w.item.item_id, warehouse_id: w.warehouse.warehouse_id, alert_type: 'NEEDS_ATTENTION', message: 'm' });
    const note = await ctx.create<{ notification_id: number }>('notifications', { user_id: supervisor.userId, alert_id: alert.alert_id });
    const { listMyNotifications, markNotificationRead } = ctx.container.useCases;
    expect((await listMyNotifications.execute({ actor: supervisor })).items.map((n) => n.notification_id)).toEqual([note.notification_id]);
    await expect(markNotificationRead.execute({ actor: ctx.admin, id: note.notification_id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    const read = await markNotificationRead.execute({ actor: supervisor, id: note.notification_id });
    expect(read.read_at).toBeTruthy();
    expect((await markNotificationRead.execute({ actor: supervisor, id: note.notification_id })).read_at).toBe(read.read_at);
    expect((await listMyNotifications.execute({ actor: supervisor, unreadOnly: true })).total).toBe(0);
  });
});

describe('user warehouse assignments', () => {
  it('assigns, keeps one primary warehouse per user, updates and removes', async () => {
    const w = await seedWorld(ctx);
    const other = await ctx.create<{ warehouse_id: number }>('warehouses', { code: 'WH2', name: 'Second' });
    const { assignUserWarehouse, updateUserWarehouse, unassignUserWarehouse, listUserWarehouses } = ctx.container.useCases;
    const actor = ctx.admin;
    const userId = w.driver.user_id;
    await assignUserWarehouse.execute({ actor, data: { user_id: userId, warehouse_id: w.warehouse.warehouse_id, is_primary: true } });
    await assignUserWarehouse.execute({ actor, data: { user_id: userId, warehouse_id: other.warehouse_id, is_primary: true } });
    const rows = (await listUserWarehouses.execute({ actor, filters: { user_id: userId } })).items;
    expect(rows.filter((r) => r.is_primary).map((r) => r.warehouse_id)).toEqual([other.warehouse_id]);

    await updateUserWarehouse.execute({ actor, userId, warehouseId: w.warehouse.warehouse_id, patch: { is_primary: true } });
    expect((await listUserWarehouses.execute({ actor, filters: { user_id: userId, is_primary: 'true' } })).items.map((r) => r.warehouse_id)).toEqual([w.warehouse.warehouse_id]);

    await expect(assignUserWarehouse.execute({ actor, data: { user_id: userId, warehouse_id: other.warehouse_id } })).rejects.toMatchObject({ code: 'CONFLICT' });
    await expect(assignUserWarehouse.execute({ actor, data: { user_id: 999, warehouse_id: other.warehouse_id } })).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    await expect(updateUserWarehouse.execute({ actor, userId, warehouseId: w.warehouse.warehouse_id, patch: { user_id: 5 } })).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    await unassignUserWarehouse.execute({ actor, userId, warehouseId: other.warehouse_id });
    await expect(unassignUserWarehouse.execute({ actor, userId, warehouseId: other.warehouse_id })).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });
});

describe('base data bootstrap', () => {
  it('creates the four roles once and an admin only when asked and absent', async () => {
    const persistence = createInMemoryPersistence();
    const container = createContainer(loadConfig({ NODE_ENV: 'test' } as NodeJS.ProcessEnv), { persistence });
    const first = await container.ensureBaseData.execute();
    expect(first).toMatchObject({ adminCreated: false, hasAdmin: false });
    expect(first.rolesCreated).toHaveLength(4);
    expect(container.ephemeralJwtSecret).toBe(true);
    const second = await container.ensureBaseData.execute({ adminEmail: 'a@b.cc', adminPassword: 'longenough1' });
    expect(second).toMatchObject({ rolesCreated: [], adminCreated: true, hasAdmin: true });
    expect((await container.ensureBaseData.execute({ adminEmail: 'a@b.cc', adminPassword: 'longenough1' })).adminCreated).toBe(false);
    await expect(container.ensureBaseData.execute({ adminEmail: 'x@y.zz', adminPassword: 'short' })).rejects.toThrow(/at least 8/);
  });
});
