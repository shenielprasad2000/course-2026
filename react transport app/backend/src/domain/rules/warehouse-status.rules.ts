import type { ShipmentStatus } from '../entities/inbound-shipment';
import type { OrderStatus } from '../entities/outbound-order';
import type { CountStatus } from '../entities/stock-count';
import type { Warehouse } from '../entities/warehouse';
import { BusinessRuleError } from '../shared/errors';

/** Work that is still in flight; a warehouse with any of it cannot be deactivated. */
export const OPEN_SHIPMENT_STATUSES: readonly ShipmentStatus[] = ['expected', 'receiving'];
export const OPEN_ORDER_STATUSES: readonly OrderStatus[] = ['pending', 'picking'];
export const OPEN_COUNT_STATUSES: readonly CountStatus[] = ['open', 'in_progress'];

export interface OpenWork {
  readonly inboundShipments: number;
  readonly outboundOrders: number;
  readonly stockCounts: number;
}

function plural(count: number, singular: string): string {
  return `${count} ${singular}${count === 1 ? '' : 's'}`;
}

/** "2 inbound shipments, 1 outbound order, 1 stock count"; empty text when there is none. */
export function describeOpenWork(work: OpenWork): string {
  const parts: string[] = [];
  if (work.inboundShipments > 0) parts.push(plural(work.inboundShipments, 'inbound shipment'));
  if (work.outboundOrders > 0) parts.push(plural(work.outboundOrders, 'outbound order'));
  if (work.stockCounts > 0) parts.push(plural(work.stockCounts, 'stock count'));
  return parts.join(', ');
}

/** An inactive warehouse takes no new work: shipments, orders, counts or incoming stock. */
export function assertWarehouseActive(warehouse: Pick<Warehouse, 'code' | 'status'>, action: string): void {
  if (warehouse.status !== 'active') {
    throw new BusinessRuleError(`Warehouse ${warehouse.code} is ${warehouse.status} and cannot ${action}`);
  }
}

/** A warehouse can only be switched off once everything in flight has been finished or cancelled. */
export function assertCanDeactivate(warehouse: Pick<Warehouse, 'code'>, work: OpenWork): void {
  const description = describeOpenWork(work);
  if (description) {
    throw new BusinessRuleError(
      `Warehouse ${warehouse.code} cannot be deactivated while it has open work: ${description}`,
    );
  }
}
