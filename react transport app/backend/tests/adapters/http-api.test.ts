import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createHttpApp } from '../../src/adapters/inbound/http/create-http-app';
import { type TestContext, createContext } from '../helpers/context';

interface Reply {
  readonly status: number;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  readonly body: any;
}

describe('REST adapter (real HTTP, in-memory persistence)', () => {
  let ctx: TestContext;
  let server: Server;
  let base = '';
  let adminToken = '';

  async function call(method: string, path: string, body?: unknown, token?: string, rawBody?: string): Promise<Reply> {
    const res = await fetch(`${base}${path}`, {
      method,
      headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: rawBody ?? (body === undefined ? undefined : JSON.stringify(body)),
    });
    const text = await res.text();
    return { status: res.status, body: text ? JSON.parse(text) : null };
  }

  beforeAll(async () => {
    ctx = await createContext();
    const app = createHttpApp({
      useCases: ctx.container.useCases,
      corsOrigins: ['*'],
      logger: { error: () => undefined },
    });
    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => resolve());
    });
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const login = await call('POST', '/api/v1/auth/login', { email: 'admin@test.local', password: 'adminpass1' });
    adminToken = login.body.data.token;
  });

  afterAll(async () => {
    await new Promise<void>((resolve, reject) => server.close((e) => (e ? reject(e) : resolve())));
  });

  it('serves a health check without authentication', async () => {
    const r = await call('GET', '/health');
    expect(r.status).toBe(200);
    expect(r.body).toEqual({ status: 'ok' });
  });

  it('logs in, never leaks the password hash, and resolves the current user', async () => {
    const login = await call('POST', '/api/v1/auth/login', { email: 'ADMIN@test.local', password: 'adminpass1' });
    expect(login.status).toBe(200);
    expect(login.body.data.token).toEqual(expect.any(String));
    expect(login.body.data.user).not.toHaveProperty('password_hash');
    const me = await call('GET', '/api/v1/auth/me', undefined, login.body.data.token);
    expect(me.status).toBe(200);
    expect(me.body.data.role).toBe('admin');
  });

  it('answers 401 for bad credentials and for missing or invalid tokens', async () => {
    const bad = await call('POST', '/api/v1/auth/login', { email: 'admin@test.local', password: 'nope' });
    expect(bad.status).toBe(401);
    expect(bad.body.error.code).toBe('UNAUTHENTICATED');
    expect((await call('GET', '/api/v1/items')).status).toBe(401);
    expect((await call('GET', '/api/v1/items', undefined, 'not-a-token')).status).toBe(401);
  });

  it('runs create / read / update / delete with the consistent envelope', async () => {
    const created = await call('POST', '/api/v1/warehouses', { code: 'HTTP1', name: 'HTTP warehouse' }, adminToken);
    expect(created.status).toBe(201);
    const id = created.body.data.warehouse_id as number;

    const list = await call('GET', '/api/v1/warehouses?q=http', undefined, adminToken);
    expect(list.status).toBe(200);
    expect(list.body.meta.total).toBe(1);

    const updated = await call('PATCH', `/api/v1/warehouses/${id}`, { name: 'Renamed' }, adminToken);
    expect(updated.body.data.name).toBe('Renamed');

    expect((await call('DELETE', `/api/v1/warehouses/${id}`, undefined, adminToken)).status).toBe(204);
    const gone = await call('GET', `/api/v1/warehouses/${id}`, undefined, adminToken);
    expect(gone.status).toBe(404);
    expect(gone.body.error.code).toBe('NOT_FOUND');
  });

  it('maps validation, conflict, foreign-key and malformed-body failures to error shapes', async () => {
    await call('POST', '/api/v1/warehouses', { code: 'DUP', name: 'One' }, adminToken);
    const dup = await call('POST', '/api/v1/warehouses', { code: 'DUP', name: 'Two' }, adminToken);
    expect(dup.status).toBe(409);

    const unknownField = await call('POST', '/api/v1/warehouses', { code: 'U1', name: 'X', bogus: 1 }, adminToken);
    expect(unknownField.status).toBe(400);
    expect(unknownField.body.error.code).toBe('VALIDATION_ERROR');

    const missing = await call('POST', '/api/v1/warehouses', {}, adminToken);
    expect(missing.status).toBe(400);
    expect(missing.body.error.details.length).toBeGreaterThan(0);

    const badFk = await call('POST', '/api/v1/storage-zones', { warehouse_id: 9999, code: 'Z', name: 'Z', zone_type: 'ambient' }, adminToken);
    expect(badFk.status).toBe(400);

    const malformed = await call('POST', '/api/v1/warehouses', undefined, adminToken, '{not json');
    expect(malformed.status).toBe(400);
    expect(malformed.body.error.code).toBe('MALFORMED_JSON');

    const badId = await call('GET', '/api/v1/warehouses/abc', undefined, adminToken);
    expect(badId.status).toBe(400);
  });

  it('does not expose update or delete for append-only entities and 404s unknown routes', async () => {
    expect((await call('PATCH', '/api/v1/stock-movements/1', {}, adminToken)).status).toBe(404);
    expect((await call('DELETE', '/api/v1/stock-movements/1', undefined, adminToken)).status).toBe(404);
    expect((await call('POST', '/api/v1/stock-levels', {}, adminToken)).status).toBe(404);
    const unknown = await call('GET', '/api/v1/nothing-here', undefined, adminToken);
    expect(unknown.status).toBe(404);
  });

  it('records a stock movement through HTTP and exposes the resulting stock level', async () => {
    const wh = (await call('POST', '/api/v1/warehouses', { code: 'FLOW', name: 'Flow' }, adminToken)).body.data;
    const zone = (await call('POST', '/api/v1/storage-zones', { warehouse_id: wh.warehouse_id, code: 'A', name: 'A', zone_type: 'ambient' }, adminToken)).body.data;
    const loc = (await call('POST', '/api/v1/locations', { zone_id: zone.zone_id, code: 'F-01', barcode: 'F-01' }, adminToken)).body.data;
    const cat = (await call('POST', '/api/v1/categories', { name: 'Flow cat' }, adminToken)).body.data;
    const item = (await call('POST', '/api/v1/items', { category_id: cat.category_id, sku: 'FLOW-1', name: 'Flow item', unit_of_measure: 'EA' }, adminToken)).body.data;

    const receipt = await call('POST', '/api/v1/stock-movements', {
      item_id: item.item_id, movement_type: 'RECEIPT', to_location_id: loc.location_id, quantity: 10,
    }, adminToken);
    expect(receipt.status).toBe(201);

    const levels = await call('GET', `/api/v1/stock-levels?location_id=${loc.location_id}`, undefined, adminToken);
    expect(levels.body.data[0].qty_on_hand).toBe(10);

    const tooMuch = await call('POST', '/api/v1/stock-movements', {
      item_id: item.item_id, movement_type: 'DISPATCH', from_location_id: loc.location_id, quantity: 11,
    }, adminToken);
    expect(tooMuch.status).toBe(422);
    expect(tooMuch.body.error.code).toBe('INSUFFICIENT_STOCK');
  });

  it('enforces roles: a driver cannot create warehouses', async () => {
    await ctx.actorWithRole('driver', 'http-driver@test.local');
    const login = await call('POST', '/api/v1/auth/login', { email: 'http-driver@test.local', password: 'password123' });
    expect(login.status).toBe(200);
    const denied = await call('POST', '/api/v1/warehouses', { code: 'NOPE', name: 'Nope' }, login.body.data.token);
    expect(denied.status).toBe(403);
    expect(denied.body.error.code).toBe('FORBIDDEN');
  });

  it('reserves stock when picking starts: 422 when short, a pick list when covered, reservations are read only', async () => {
    const post = async (path: string, body: object) => (await call('POST', `/api/v1/${path}`, body, adminToken)).body.data;
    const wh = await post('warehouses', { code: 'PICK', name: 'Pick' });
    const zone = await post('storage-zones', { warehouse_id: wh.warehouse_id, code: 'A', name: 'A', zone_type: 'ambient' });
    const loc = await post('locations', { zone_id: zone.zone_id, code: 'P-01', barcode: 'P-01' });
    const cat = await post('categories', { name: 'Pick cat' });
    const item = await post('items', { category_id: cat.category_id, sku: 'PICK-1', name: 'Pick item', unit_of_measure: 'EA' });
    const customer = await post('customers', { name: 'Pick customer' });
    const vehicle = await post('vehicles', { plate_no: 'PK-001', vehicle_type: 'van' });
    const order = await post('outbound-orders', {
      customer_id: customer.customer_id, warehouse_id: wh.warehouse_id, order_no: 'PK-ORD-1', vehicle_id: vehicle.vehicle_id,
    });
    await post('outbound-order-lines', { order_id: order.order_id, item_id: item.item_id, qty_ordered: 8 });
    const orderUrl = `/api/v1/outbound-orders/${order.order_id}`;
    const vehicleUrl = `/api/v1/vehicles/${vehicle.vehicle_id}`;

    const short = await call('PATCH', orderUrl, { status: 'picking' }, adminToken);
    expect(short.status).toBe(422);
    expect(short.body.error.code).toBe('INSUFFICIENT_STOCK');
    expect(short.body.error.message).toContain('PICK-1 needs 8 but only 0 is available');
    expect((await call('GET', orderUrl, undefined, adminToken)).body.data.status).toBe('pending');

    await post('stock-movements', { item_id: item.item_id, movement_type: 'RECEIPT', to_location_id: loc.location_id, quantity: 10 });
    expect((await call('PATCH', orderUrl, { status: 'picking' }, adminToken)).status).toBe(200);

    const pickList = await call('GET', `/api/v1/stock-reservations?order_id=${order.order_id}`, undefined, adminToken);
    expect(pickList.status).toBe(200);
    expect(pickList.body.meta.total).toBe(1);
    expect(pickList.body.data[0]).toMatchObject({
      quantity: 8, item: { sku: 'PICK-1' }, location: { code: 'P-01' }, order: { order_no: 'PK-ORD-1', status: 'picking' },
    });
    const levels = await call('GET', `/api/v1/stock-levels?location_id=${loc.location_id}`, undefined, adminToken);
    expect(levels.body.data[0]).toMatchObject({ qty_on_hand: 10, qty_reserved: 8, qty_available: 2 });

    const taken = await call('POST', '/api/v1/stock-movements', {
      item_id: item.item_id, movement_type: 'DISPATCH', from_location_id: loc.location_id, quantity: 3,
    }, adminToken);
    expect(taken.status).toBe(422);
    expect(taken.body.error.code).toBe('INSUFFICIENT_STOCK');

    for (const [method, path] of [
      ['POST', '/api/v1/stock-reservations'], ['PATCH', '/api/v1/stock-reservations/1'], ['DELETE', '/api/v1/stock-reservations/1'],
    ] as const) {
      expect((await call(method, path, {}, adminToken)).status, `${method} ${path}`).toBe(404);
    }

    const shipped = await call('POST', '/api/v1/stock-movements', {
      item_id: item.item_id, movement_type: 'DISPATCH', from_location_id: loc.location_id, quantity: 8, order_id: order.order_id,
    }, adminToken);
    expect(shipped.status).toBe(201);
    expect((await call('GET', `/api/v1/stock-reservations?order_id=${order.order_id}`, undefined, adminToken)).body.meta.total).toBe(0);
    const after = await call('GET', `/api/v1/stock-levels?location_id=${loc.location_id}`, undefined, adminToken);
    expect(after.body.data[0]).toMatchObject({ qty_on_hand: 2, qty_reserved: 0, qty_available: 2 });

    expect((await call('PATCH', orderUrl, { status: 'dispatched' }, adminToken)).status).toBe(200);
    expect((await call('GET', vehicleUrl, undefined, adminToken)).body.data.status).toBe('in_use');
    const override = await call('PATCH', vehicleUrl, { status: 'available' }, adminToken);
    expect(override.status).toBe(400);
    expect(override.body.error.code).toBe('VALIDATION_ERROR');
    expect((await call('PATCH', orderUrl, { status: 'delivered' }, adminToken)).status).toBe(200);
    expect((await call('GET', vehicleUrl, undefined, adminToken)).body.data.status).toBe('available');
  });

  it('serves fixed warehouse and vehicle status lists and enforces what they mean', async () => {
    const wh = (await call('POST', '/api/v1/warehouses', { code: 'STAT', name: 'Status' }, adminToken)).body.data;
    expect(wh.status).toBe('active');
    const whUrl = `/api/v1/warehouses/${wh.warehouse_id}`;
    const closed = await call('PATCH', whUrl, { status: 'closed' }, adminToken);
    expect(closed.status).toBe(400);
    expect(closed.body.error.code).toBe('VALIDATION_ERROR');

    const inUse = await call('POST', '/api/v1/vehicles', { plate_no: 'ST-001', vehicle_type: 'van', status: 'in_use' }, adminToken);
    expect(inUse.status).toBe(400);
    expect(inUse.body.error.message).toContain('assigned by the system');
    const parked = await call('POST', '/api/v1/vehicles', { plate_no: 'ST-002', vehicle_type: 'van', status: 'maintenance' }, adminToken);
    expect(parked.status).toBe(201);

    const customer = (await call('POST', '/api/v1/customers', { name: 'Status customer' }, adminToken)).body.data;
    const orderBody = { customer_id: customer.customer_id, warehouse_id: wh.warehouse_id, order_no: 'ST-ORD-1' };
    const order = (await call('POST', '/api/v1/outbound-orders', orderBody, adminToken)).body.data;
    const noVehicle = await call('POST', '/api/v1/outbound-orders', { ...orderBody, order_no: 'ST-ORD-2', vehicle_id: parked.body.data.vehicle_id }, adminToken);
    expect(noVehicle.status).toBe(422);
    expect(noVehicle.body.error.message).toContain("has status 'maintenance'");

    const blocked = await call('PATCH', whUrl, { status: 'inactive' }, adminToken);
    expect(blocked.status).toBe(422);
    expect(blocked.body.error.code).toBe('BUSINESS_RULE_VIOLATION');
    expect(blocked.body.error.message).toContain('1 outbound order');

    await call('PATCH', `/api/v1/outbound-orders/${order.order_id}`, { status: 'cancelled' }, adminToken);
    expect((await call('PATCH', whUrl, { status: 'inactive' }, adminToken)).status).toBe(200);
    const refused = await call('POST', '/api/v1/outbound-orders', { ...orderBody, order_no: 'ST-ORD-3' }, adminToken);
    expect(refused.status).toBe(422);
    expect(refused.body.error.message).toContain('inactive');
  });
});
