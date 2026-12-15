import { beforeEach, describe, expect, it } from 'vitest';
import type { StockCountLine } from '../../src/domain/entities';
import { type TestContext, type World, createContext, seedWorld } from '../helpers/context';

let ctx: TestContext;
let w: World;
const entities = () => ctx.container.useCases.entities;
const discrepancies = () => ctx.persistence.repositories['stock-alerts'].findMany({ where: { alert_type: 'DISCREPANCY' } });

beforeEach(async () => {
  ctx = await createContext();
  w = await seedWorld(ctx);
  await ctx.container.useCases.recordStockMovement.execute({
    actor: ctx.admin, data: { item_id: w.item.item_id, movement_type: 'RECEIPT', to_location_id: w.location.location_id, quantity: 10 },
  });
});

describe('stock counts', () => {
  it('starts a count as the acting user and runs it through open → in_progress → closed', async () => {
    const supervisor = await ctx.actorWithRole('supervisor');
    const counts = entities()['stock-counts']!;
    const count = await counts.create!.execute({ actor: supervisor, data: { warehouse_id: w.warehouse.warehouse_id } }) as { count_id: number };
    expect(count).toMatchObject({ started_by: supervisor.userId, status: 'open' });
    await expect(counts.update!.execute({ actor: supervisor, id: count.count_id, patch: { status: 'closed' } })).rejects.toThrow(/cannot move/);
    await counts.update!.execute({ actor: supervisor, id: count.count_id, patch: { status: 'in_progress' } });
    const closed = await counts.update!.execute({ actor: supervisor, id: count.count_id, patch: { status: 'closed' } }) as { closed_at: string };
    expect(closed.closed_at).toBeTruthy();
  });

  it('rejects started_by sent by the client: the acting user is always recorded', async () => {
    await expect(entities()['stock-counts']!.create!.execute({ actor: ctx.admin, data: { warehouse_id: w.warehouse.warehouse_id, started_by: 99 } }))
      .rejects.toThrow(/started_by is managed by the system/);
  });
});

describe('stock count lines and discrepancy alerts', () => {
  const addLine = (data: object) => entities()['stock-count-lines']!.create!.execute({ actor: ctx.admin, data }) as Promise<StockCountLine>;

  it('defaults qty_expected from the stock level and computes the variance', async () => {
    const line = await addLine({ count_id: w.count.count_id, item_id: w.item.item_id, location_id: w.location.location_id, qty_counted: 8 });
    expect(line).toMatchObject({ qty_expected: 10, qty_counted: 8, variance: -2 });
    const [alert] = await discrepancies();
    expect(alert).toMatchObject({ count_line_id: line.count_line_id, status: 'open', location_id: w.location.location_id, warehouse_id: w.warehouse.warehouse_id });
    expect(alert?.message).toContain('expected 10, counted 8');
  });

  it('raises no alert for a matching count, and resolves the alert when the recount matches', async () => {
    const line = await addLine({ count_id: w.count.count_id, item_id: w.item.item_id, location_id: w.location.location_id });
    expect(line.variance).toBeNull();
    expect(await discrepancies()).toHaveLength(0);

    const lines = entities()['stock-count-lines']!;
    await lines.update!.execute({ actor: ctx.admin, id: line.count_line_id, patch: { qty_counted: 7 } });
    expect(await discrepancies()).toHaveLength(1);
    await lines.update!.execute({ actor: ctx.admin, id: line.count_line_id, patch: { qty_counted: 5 } });
    expect(await discrepancies()).toHaveLength(1); // same alert, updated in place
    await lines.update!.execute({ actor: ctx.admin, id: line.count_line_id, patch: { qty_counted: 10 } });
    expect((await discrepancies())[0]?.status).toBe('resolved');
  });

  it('rejects the variance field, duplicate lines, other warehouses and closed counts', async () => {
    const base = { count_id: w.count.count_id, item_id: w.item.item_id, location_id: w.location.location_id };
    await expect(addLine({ ...base, variance: 3 })).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    await addLine({ ...base, qty_counted: 10 });
    await expect(addLine({ ...base, qty_counted: 10 })).rejects.toMatchObject({ code: 'CONFLICT' });

    const other = await ctx.create<{ warehouse_id: number }>('warehouses', { code: 'WH2', name: 'Other' });
    const zone = await ctx.create<{ zone_id: number }>('storage-zones', { warehouse_id: other.warehouse_id, code: 'Z', name: 'Z', zone_type: 'dock' });
    const foreign = await ctx.create<{ location_id: number }>('locations', { zone_id: zone.zone_id, code: 'F-1', barcode: 'F-1' });
    await expect(addLine({ ...base, location_id: foreign.location_id })).rejects.toThrow(/different warehouse/);

    for (const status of ['in_progress', 'closed']) {
      await entities()['stock-counts']!.update!.execute({ actor: ctx.admin, id: w.count.count_id, patch: { status } });
    }
    await expect(addLine({ ...base, item_id: w.item2.item_id })).rejects.toThrow(/once the count is closed/);
  });
});

describe('alert lifecycle', () => {
  it('acknowledging records who did it; resolving stamps resolved_at; resolved is final', async () => {
    const supervisor = await ctx.actorWithRole('supervisor');
    const alert = await ctx.create<{ alert_id: number }>('stock-alerts', { item_id: w.item.item_id, warehouse_id: w.warehouse.warehouse_id, alert_type: 'NEEDS_ATTENTION', message: 'Check bay 4' });
    const alerts = entities()['stock-alerts']!;
    expect(await alerts.update!.execute({ actor: supervisor, id: alert.alert_id, patch: { status: 'acknowledged' } })).toMatchObject({ acknowledged_by: supervisor.userId });
    const resolved = await alerts.update!.execute({ actor: supervisor, id: alert.alert_id, patch: { status: 'resolved' } }) as { resolved_at: string };
    expect(resolved.resolved_at).toBeTruthy();
    await expect(alerts.update!.execute({ actor: supervisor, id: alert.alert_id, patch: { status: 'open' } })).rejects.toThrow(/final state/);
    await expect(alerts.update!.execute({ actor: supervisor, id: alert.alert_id, patch: { acknowledged_by: 1 } })).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
  });

  it('manually raised alerts notify admins', async () => {
    await ctx.create('stock-alerts', { item_id: w.item.item_id, warehouse_id: w.warehouse.warehouse_id, alert_type: 'NEEDS_ATTENTION', message: 'Damaged pallet' });
    const mine = await ctx.container.useCases.listMyNotifications.execute({ actor: ctx.admin });
    expect(mine.items[0]?.alert?.message).toBe('Damaged pallet');
  });
});
