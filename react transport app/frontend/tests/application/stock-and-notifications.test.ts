import { describe, expect, it } from 'vitest';
import { Forbidden, type MovementDraft, type NotificationView, ValidationFailed } from '../../src/domain';
import { createTestApp } from '../helpers/fakes';

const receipt: MovementDraft = {
  movementType: 'RECEIPT', itemId: 1, fromLocationId: null, toLocationId: 2, quantity: 5, reasonCode: null, shipmentId: null, orderId: null, notes: null,
};

describe('stock use cases', () => {
  it('records a valid movement through the repository port', async () => {
    const { useCases, repo } = createTestApp('warehouse_staff');
    await useCases.recordStockMovement.execute(receipt);
    expect(repo.calls.at(-1)).toMatchObject({ op: 'create', entity: 'stock-movements', arg: { movement_type: 'RECEIPT', to_location_id: 2, quantity: 5 } });
  });

  it('rejects an invalid movement locally with per-field issues', async () => {
    const { useCases, repo } = createTestApp('warehouse_staff');
    const error = await useCases.recordStockMovement.execute({ ...receipt, movementType: 'TRANSFER', fromLocationId: 2 }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ValidationFailed);
    expect((error as ValidationFailed).issues[0]?.field).toBe('to_location_id');
    expect(repo.calls).toHaveLength(0);
  });

  it("lets drivers record movements but not read the users table", async () => {
    const { useCases } = createTestApp('driver');
    await expect(useCases.recordStockMovement.execute(receipt)).resolves.toBeDefined();
    await expect(useCases.listEntities.execute({ entity: 'users' })).rejects.toBeInstanceOf(Forbidden);
  });

  it('lists stock levels, passing filters and the search term to the port', async () => {
    const { useCases, repo } = createTestApp('warehouse_staff');
    await useCases.listStockLevels.execute({ q: 'brake', filters: { warehouse_id: 1 } });
    expect(repo.calls[0]).toMatchObject({ op: 'list', entity: 'stock-levels', arg: { q: 'brake', filters: { warehouse_id: 1 } } });
  });

  it('records a scan with a trimmed code and refuses an empty one', async () => {
    const { useCases, scans } = createTestApp('driver');
    await useCases.recordScan.execute({ scannedCode: '  5901234123457 ', scanType: 'BARCODE', action: 'lookup' });
    expect(scans.inputs[0]?.scannedCode).toBe('5901234123457');
    await expect(useCases.recordScan.execute({ scannedCode: '   ', scanType: 'QR', action: 'lookup' })).rejects.toBeInstanceOf(ValidationFailed);
    expect(scans.inputs).toHaveLength(1);
  });
});

describe('notifications and dashboard', () => {
  const unread = { notification_id: 1, read_at: null, sent_at: '2026-01-01T00:00:00Z', alert: { message: 'Low stock' } } as unknown as NotificationView;

  it("lists and marks the signed-in user's notifications, whatever the role", async () => {
    const { useCases, notifications } = createTestApp('warehouse_staff');
    notifications.items = [unread];
    expect((await useCases.listMyNotifications.execute({ unreadOnly: true })).total).toBe(1);
    await useCases.markNotificationRead.execute({ notificationId: 1 });
    expect(notifications.read).toEqual([1]);
  });

  it('requires a session', async () => {
    const { useCases } = createTestApp(null);
    await expect(useCases.listMyNotifications.execute()).rejects.toMatchObject({ code: 'UNAUTHENTICATED' });
    await expect(useCases.getDashboard.execute()).rejects.toMatchObject({ code: 'UNAUTHENTICATED' });
  });

  it('summarises open alerts and unread notifications', async () => {
    const { useCases, repo, notifications } = createTestApp('supervisor');
    repo.seed('stock-alerts', [{ alert_id: 1, status: 'open' }, { alert_id: 2, status: 'resolved' }]);
    notifications.items = [unread];
    const summary = await useCases.getDashboard.execute();
    expect(summary.openAlerts).toMatchObject({ total: 1 });
    expect(summary.unreadNotifications).toBe(1);
  });

  it('degrades one section at a time', async () => {
    const offline = createTestApp('admin');
    offline.notifications.fail = true;
    const summary = await offline.useCases.getDashboard.execute();
    expect(summary.unreadNotifications).toBeNull();
    expect(summary.openAlerts).not.toBeNull();
  });
});
