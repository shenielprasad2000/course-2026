import { describe, expect, it, vi } from 'vitest';
import { HttpClient } from '../../src/adapters/outbound/http/http-client';
import { RestAuthGateway } from '../../src/adapters/outbound/http/rest-auth-gateway';
import { RestEntityRepository } from '../../src/adapters/outbound/http/rest-entity-repository';
import { RestNotificationGateway } from '../../src/adapters/outbound/http/rest-notification-gateway';
import { RestScanGateway } from '../../src/adapters/outbound/http/rest-scan-gateway';
import { AppError, Forbidden, Unauthenticated, ValidationFailed } from '../../src/domain';

interface Recorded {
  url: string;
  method: string;
  headers: Record<string, string>;
  body: unknown;
}

function setup(reply: { status?: number; body?: unknown } | (() => never), token: string | null = 'jwt-1') {
  const requests: Recorded[] = [];
  const onUnauthorized = vi.fn();
  const fetchImpl = (async (url: string, init: RequestInit) => {
    requests.push({ url, method: String(init.method), headers: init.headers as Record<string, string>, body: init.body ? JSON.parse(String(init.body)) : undefined });
    if (typeof reply === 'function') reply();
    const { status = 200, body = { data: null } } = reply as { status?: number; body?: unknown };
    return new Response(status === 204 ? null : JSON.stringify(body), { status });
  }) as unknown as typeof fetch;
  const http = new HttpClient({ baseUrl: 'http://api.test/api/v1/', timeoutMs: 1000, getToken: () => token, onUnauthorized, fetchImpl });
  return { http, requests, onUnauthorized };
}

describe('HttpClient', () => {
  it('sends the bearer token and JSON, and builds the query string', async () => {
    const { http, requests } = setup({ body: { data: [], meta: { total: 0, limit: 5, offset: 0 } } });
    await new RestEntityRepository(http).list('items', { q: 'brake pad', limit: 5, filters: { category_id: 3 } });
    expect(requests[0]?.url).toBe('http://api.test/api/v1/items?category_id=3&q=brake%20pad&limit=5');
    expect(requests[0]?.headers['Authorization']).toBe('Bearer jwt-1');
  });

  it('maps API errors to AppError subclasses with field issues', async () => {
    const validation = setup({ status: 400, body: { error: { code: 'VALIDATION_ERROR', message: 'Validation failed: sku must not be empty', details: [{ field: 'sku', message: 'must not be empty' }] } } });
    const error = await new RestEntityRepository(validation.http).create('items', {}).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ValidationFailed);
    expect((error as ValidationFailed).issues).toEqual([{ field: 'sku', message: 'must not be empty' }]);

    const conflict = setup({ status: 409, body: { error: { code: 'CONFLICT', message: 'sku already exists' } } });
    await expect(new RestEntityRepository(conflict.http).create('items', {})).rejects.toMatchObject({ code: 'CONFLICT', message: 'sku already exists' });

    const forbidden = setup({ status: 403, body: { error: { code: 'FORBIDDEN', message: 'nope' } } });
    await expect(new RestEntityRepository(forbidden.http).remove('items', '1')).rejects.toBeInstanceOf(Forbidden);

    const rule = setup({ status: 422, body: { error: { code: 'INSUFFICIENT_STOCK', message: 'Not enough stock' } } });
    await expect(new RestEntityRepository(rule.http).create('stock-movements', {})).rejects.toMatchObject({ code: 'INSUFFICIENT_STOCK' });
  });

  it('signs the user out on 401 only when a token was sent', async () => {
    const withToken = setup({ status: 401, body: { error: { code: 'UNAUTHENTICATED', message: 'expired' } } });
    await expect(new RestEntityRepository(withToken.http).get('items', '1')).rejects.toBeInstanceOf(Unauthenticated);
    expect(withToken.onUnauthorized).toHaveBeenCalledOnce();

    const login = setup({ status: 401, body: { error: { code: 'UNAUTHENTICATED', message: 'Invalid email or password' } } }, null);
    await expect(new RestAuthGateway(login.http).login('a@b.co', 'x')).rejects.toThrow('Invalid email or password');
    expect(login.onUnauthorized).not.toHaveBeenCalled();
  });

  it('reports an unreachable server and non-JSON failures in plain words', async () => {
    const offline = setup(() => {
      throw new TypeError('Network request failed');
    });
    await expect(new RestEntityRepository(offline.http).list('items')).rejects.toMatchObject({ code: 'NETWORK_ERROR' });

    const html = setup({ status: 502, body: undefined });
    const error = await new RestEntityRepository(html.http).list('items').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(AppError);
  });
});

describe('REST adapters', () => {
  it('maps CRUD onto REST verbs and paths', async () => {
    const { http, requests } = setup({ body: { data: { item_id: 9 } } });
    const repo = new RestEntityRepository(http);
    await repo.create('items', { sku: 'A' });
    await repo.update('items', '9', { name: 'B' });
    await repo.get('items', '9');
    await repo.remove('items', '9');
    expect(requests.map((r) => `${r.method} ${r.url.replace('http://api.test/api/v1', '')}`)).toEqual(['POST /items', 'PATCH /items/9', 'GET /items/9', 'DELETE /items/9']);
    expect(requests[1]?.body).toEqual({ name: 'B' });
  });

  it('uses composite keys for link tables (get filters the list, patch uses a two-part path)', async () => {
    const { http, requests } = setup({ body: { data: [{ user_id: 3, warehouse_id: 7, is_primary: true }], meta: { total: 1, limit: 1, offset: 0 } } });
    const repo = new RestEntityRepository(http);
    expect(await repo.get('user-warehouses', '3/7')).toMatchObject({ user_id: 3 });
    expect(requests[0]?.url).toContain('/user-warehouses?user_id=3&warehouse_id=7&limit=1');
    await repo.update('user-warehouses', '3/7', { is_primary: false });
    expect(requests[1]?.url).toBe('http://api.test/api/v1/user-warehouses/3/7');
  });

  it('logs in, reads the current user, scans and reads notifications', async () => {
    const user = { user_id: 1, full_name: 'Ann', email: 'a@axs.test', employee_no: 'E1', role_id: 4, password_hash: 'never-kept' };
    const login = setup({ body: { data: { token: 't', expiresAt: '2030-01-01T00:00:00Z', user, role: 'admin' } } });
    const session = await new RestAuthGateway(login.http).login('a@axs.test', 'pw');
    expect(session).toEqual({ token: 't', expiresAt: '2030-01-01T00:00:00Z', role: 'admin', user: { user_id: 1, full_name: 'Ann', email: 'a@axs.test', employee_no: 'E1', role_id: 4 } });
    expect(login.requests[0]?.body).toEqual({ email: 'a@axs.test', password: 'pw' });

    const scan = setup({ body: { data: { event: {}, item: null, location: null, stockLevels: [] } } });
    await new RestScanGateway(scan.http).record({ scannedCode: '123', scanType: 'QR', action: 'lookup', deviceId: 'ios-app' });
    expect(scan.requests[0]?.body).toEqual({ scanned_code: '123', scan_type: 'QR', action: 'lookup', device_id: 'ios-app' });

    const notes = setup({ body: { data: [], meta: { total: 0, limit: 1, offset: 0 } } });
    const gateway = new RestNotificationGateway(notes.http);
    await gateway.listMine({ unreadOnly: true, limit: 1 });
    await gateway.markRead(5);
    expect(notes.requests[0]?.url).toBe('http://api.test/api/v1/notifications/mine?unread=true&limit=1');
    expect(`${notes.requests[1]?.method} ${notes.requests[1]?.url}`).toBe('POST http://api.test/api/v1/notifications/5/read');
  });
});
