import type { StockAlert, StockCountLine } from '../../domain/entities';
import {
  discrepancyMessage, discrepancySeverity, isBelowMinimum, lowStockMessage, lowStockSeverity,
} from '../../domain/rules/alert.rules';
import { availableQuantity } from '../../domain/rules/stock.rules';
import { roundQuantity } from '../../domain/shared/value-objects/quantity';
import type { RepositoryMap } from '../ports/outbound/repositories';
import type { Clock } from '../ports/outbound/services.ports';
import type { LocationDirectory } from './location-directory';

export interface NewAlert {
  readonly item_id: number;
  readonly warehouse_id: number;
  readonly location_id: number | null;
  readonly count_line_id: number | null;
  readonly alert_type: StockAlert['alert_type'];
  readonly severity: StockAlert['severity'];
  readonly message: string;
}

const OPEN_STATES = ['open', 'acknowledged'] as const;

/**
 * Raises, notifies and resolves stock alerts. Always called from inside a unit of work so the
 * alert is committed (or rolled back) together with the change that caused it.
 */
export class AlertService {
  constructor(
    private readonly repositories: RepositoryMap,
    private readonly clock: Clock,
    private readonly directory: LocationDirectory,
  ) {}

  async raise(input: NewAlert): Promise<StockAlert> {
    const now = this.clock.now();
    const alert = await this.repositories['stock-alerts'].insert({
      ...input,
      acknowledged_by: null,
      status: 'open',
      resolved_at: null,
      created_at: now,
    });
    await this.notifyRecipients(alert);
    return alert;
  }

  /** In-app notifications for every admin and for supervisors assigned to the alert's warehouse. */
  async notifyRecipients(alert: StockAlert): Promise<void> {
    const { roles, users } = this.repositories;
    const [adminRole, supervisorRole] = await Promise.all([
      roles.findOne({ name: 'admin' }),
      roles.findOne({ name: 'supervisor' }),
    ]);
    const recipients = new Set<number>();
    if (adminRole) {
      for (const u of await users.findMany({ where: { role_id: adminRole.role_id, status: 'active' } })) {
        recipients.add(u.user_id);
      }
    }
    if (supervisorRole) {
      const assigned = new Set(
        (await this.repositories['user-warehouses'].findMany({ where: { warehouse_id: alert.warehouse_id } }))
          .map((a) => a.user_id),
      );
      for (const u of await users.findMany({ where: { role_id: supervisorRole.role_id, status: 'active' } })) {
        if (assigned.has(u.user_id)) recipients.add(u.user_id);
      }
    }
    const sentAt = this.clock.now();
    for (const userId of recipients) {
      await this.repositories.notifications.insert({
        user_id: userId, alert_id: alert.alert_id, channel: 'in_app', sent_at: sentAt, read_at: null,
      });
    }
  }

  async resolve(alert: StockAlert): Promise<void> {
    await this.repositories['stock-alerts'].update({ ...alert, status: 'resolved', resolved_at: this.clock.now() });
  }

  /**
   * Raises a LOW_STOCK alert when the warehouse's available stock (on hand minus what is reserved
   * for orders being picked) drops below min_qty; resolves it once restocked or released.
   */
  async evaluateLowStock(itemId: number, warehouseId: number): Promise<void> {
    const threshold = await this.repositories['item-thresholds'].findOne({ item_id: itemId, warehouse_id: warehouseId });
    if (!threshold) return;
    const locationIds = await this.directory.locationIdsOfWarehouse(warehouseId);
    const levels = locationIds.length === 0
      ? []
      : await this.repositories['stock-levels'].findMany({ where: { item_id: itemId, location_id: locationIds } });
    const total = roundQuantity(levels.reduce((sum, l) => sum + availableQuantity(l), 0));
    const open = await this.repositories['stock-alerts'].findMany({
      where: { item_id: itemId, warehouse_id: warehouseId, alert_type: 'LOW_STOCK', status: OPEN_STATES },
    });
    if (isBelowMinimum(total, threshold.min_qty)) {
      if (open.length > 0) return;
      const item = await this.repositories.items.findById(itemId);
      await this.raise({
        item_id: itemId,
        warehouse_id: warehouseId,
        location_id: null,
        count_line_id: null,
        alert_type: 'LOW_STOCK',
        severity: lowStockSeverity(total, threshold.min_qty),
        message: lowStockMessage(item?.sku ?? `item ${itemId}`, total, threshold.min_qty),
      });
    } else {
      for (const alert of open) await this.resolve(alert);
    }
  }

  /** Keeps the DISCREPANCY alert of a count line in line with its variance. */
  async syncDiscrepancy(line: StockCountLine): Promise<void> {
    const open = await this.repositories['stock-alerts'].findMany({
      where: { count_line_id: line.count_line_id, alert_type: 'DISCREPANCY', status: OPEN_STATES },
    });
    if (line.variance === null || line.variance === 0 || line.qty_counted === null) {
      for (const alert of open) await this.resolve(alert);
      return;
    }
    const count = await this.repositories['stock-counts'].findById(line.count_id);
    if (!count) return;
    const [item, location] = await Promise.all([
      this.repositories.items.findById(line.item_id),
      this.repositories.locations.findById(line.location_id),
    ]);
    const severity = discrepancySeverity(line.variance, line.qty_expected);
    const message = discrepancyMessage(
      item?.sku ?? `item ${line.item_id}`, location?.code ?? `location ${line.location_id}`,
      line.qty_expected, line.qty_counted,
    );
    const existing = open[0];
    if (existing) {
      await this.repositories['stock-alerts'].update({ ...existing, severity, message });
      return;
    }
    await this.raise({
      item_id: line.item_id,
      warehouse_id: count.warehouse_id,
      location_id: line.location_id,
      count_line_id: line.count_line_id,
      alert_type: 'DISCREPANCY',
      severity,
      message,
    });
  }
}
