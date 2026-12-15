import { type StockMovement, type StockMovementProps, stockMovementDescriptor, outboundOrderLineDescriptor } from '../../../domain/entities';
import { remainingToDispatch } from '../../../domain/rules/reservation.rules';
import { movementDeltas } from '../../../domain/rules/stock-movement.rules';
import { applyDelta } from '../../../domain/rules/stock.rules';
import { assertWarehouseActive } from '../../../domain/rules/warehouse-status.rules';
import { BusinessRuleError } from '../../../domain/shared/errors';
import { buildProps } from '../../../domain/shared/schema';
import { addQuantities } from '../../../domain/shared/value-objects/quantity';
import type { RecordStockMovementUseCase } from '../../ports/inbound/app-use-cases';
import type { RepositoryMap } from '../../ports/outbound/repositories';
import type { Clock } from '../../ports/outbound/services.ports';
import type { UnitOfWork } from '../../ports/outbound/unit-of-work.port';
import { assertCan } from '../../security/actor';
import type { AlertService } from '../../services/alert.service';
import type { LocationDirectory } from '../../services/location-directory';
import type { ReservationService } from '../../services/reservation.service';
import { assertReferencesExist } from '../crud/references';

export interface RecordStockMovementDeps {
  readonly repositories: RepositoryMap;
  readonly unitOfWork: UnitOfWork;
  readonly clock: Clock;
  readonly alerts: AlertService;
  readonly directory: LocationDirectory;
  readonly reservations: ReservationService;
}

/**
 * Appends one row to the immutable STOCK_MOVEMENTS ledger and, in the same unit of work,
 * updates the STOCK_LEVELS snapshot, the shipment / order line it belongs to, the order's
 * reservations and low-stock alerts. Stock reserved for other orders cannot be moved away; a
 * dispatch for an order first uses what is reserved for that order.
 */
export class RecordStockMovement implements RecordStockMovementUseCase {
  constructor(private readonly deps: RecordStockMovementDeps) {}

  async execute({ actor, data }: Parameters<RecordStockMovementUseCase['execute']>[0]): Promise<StockMovement> {
    assertCan(actor, 'stock-movements', 'create');
    const { repositories: repos, clock, alerts } = this.deps;
    return this.deps.unitOfWork.run(async () => {
      const now = clock.now();
      const descriptor = stockMovementDescriptor;
      const props = buildProps(descriptor.schema, data, { now }, { performed_by: actor.userId });
      descriptor.invariants?.(props);
      await assertReferencesExist(descriptor, props as unknown as Record<string, unknown>, null, repos);
      await this.assertDocumentContext(props);
      await this.assertWarehouseAcceptsStock(props);

      const warehouses = await this.applyToStockLevels(props, now);
      const movement = await repos['stock-movements'].insert({ ...props, created_at: now });
      await this.syncDocumentLine(props);
      for (const warehouseId of warehouses) await alerts.evaluateLowStock(props.item_id, warehouseId);
      return movement;
    });
  }

  private async assertDocumentContext(props: StockMovementProps): Promise<void> {
    const { repositories: repos, directory } = this.deps;
    if (props.to_location_id !== null) {
      const target = await repos.locations.findById(props.to_location_id);
      if (target && !target.is_active) throw new BusinessRuleError(`Location ${target.code} is inactive and cannot receive stock`);
    }
    if (props.shipment_id !== null && props.to_location_id !== null) {
      const shipment = await repos['inbound-shipments'].findById(props.shipment_id);
      if (shipment && (shipment.status === 'received' || shipment.status === 'cancelled')) {
        throw new BusinessRuleError(`Shipment ${shipment.reference_no} is ${shipment.status} and accepts no more receipts`);
      }
      const warehouseId = await directory.warehouseIdOfLocation(props.to_location_id);
      if (shipment && warehouseId !== shipment.warehouse_id) {
        throw new BusinessRuleError('The receiving location is not in the shipment\'s warehouse');
      }
    }
    if (props.order_id !== null && props.from_location_id !== null) {
      const order = await repos['outbound-orders'].findById(props.order_id);
      if (order && order.status !== 'pending' && order.status !== 'picking') {
        throw new BusinessRuleError(`Order ${order.order_no} is ${order.status} and accepts no more dispatches`);
      }
      const warehouseId = await directory.warehouseIdOfLocation(props.from_location_id);
      if (order && warehouseId !== order.warehouse_id) {
        throw new BusinessRuleError('The dispatch location is not in the order\'s warehouse');
      }
    }
  }

  /**
   * An inactive warehouse takes no new stock (receipts, adjustments up, transfers in from another
   * warehouse). Stock may still leave it, and may move around inside it.
   */
  private async assertWarehouseAcceptsStock(props: StockMovementProps): Promise<void> {
    if (props.to_location_id === null) return;
    const { repositories: repos, directory } = this.deps;
    const toWarehouseId = await directory.warehouseIdOfLocation(props.to_location_id);
    if (toWarehouseId === null) return;
    const fromWarehouseId = props.from_location_id === null
      ? null
      : await directory.warehouseIdOfLocation(props.from_location_id);
    if (fromWarehouseId === toWarehouseId) return;
    const warehouse = await repos.warehouses.findById(toWarehouseId);
    if (warehouse) assertWarehouseActive(warehouse, 'receive stock');
  }

  /** Returns the ids of the warehouses whose stock changed. */
  private async applyToStockLevels(props: StockMovementProps, now: string): Promise<Set<number>> {
    const { repositories: repos, directory, reservations } = this.deps;
    const warehouses = new Set<number>();
    for (const { locationId, delta } of movementDeltas(props)) {
      const location = await repos.locations.findById(locationId);
      const level = await repos['stock-levels'].findOne({ item_id: props.item_id, location_id: locationId });
      const consumed = props.movement_type === 'DISPATCH' && props.order_id !== null && delta < 0
        ? await reservations.consume(props.order_id, props.item_id, locationId, -delta)
        : 0;
      const next = applyDelta(
        level ?? { qty_on_hand: 0, qty_reserved: 0 }, delta, `location ${location?.code ?? locationId}`, consumed,
      );
      if (level) await repos['stock-levels'].update({ ...level, ...next, updated_at: now });
      else await repos['stock-levels'].insert({ item_id: props.item_id, location_id: locationId, ...next, updated_at: now });
      const warehouseId = await directory.warehouseIdOfLocation(locationId);
      if (warehouseId !== null) warehouses.add(warehouseId);
    }
    return warehouses;
  }

  private async syncDocumentLine(props: StockMovementProps): Promise<void> {
    const { repositories: repos, reservations } = this.deps;
    if (props.movement_type === 'RECEIPT' && props.shipment_id !== null) {
      const line = await repos['inbound-shipment-lines'].findOne({ shipment_id: props.shipment_id, item_id: props.item_id });
      if (line) await repos['inbound-shipment-lines'].update({ ...line, qty_received: addQuantities(line.qty_received, props.quantity) });
    }
    if (props.movement_type === 'DISPATCH' && props.order_id !== null) {
      const line = await repos['outbound-order-lines'].findOne({ order_id: props.order_id, item_id: props.item_id });
      if (line) {
        const next = { ...line, qty_dispatched: addQuantities(line.qty_dispatched, props.quantity) };
        outboundOrderLineDescriptor.invariants?.(next);
        await repos['outbound-order-lines'].update(next);
        // Whatever the order had reserved beyond what is still left to ship (for example because the
        // goods were taken from another location) goes back to the shelf.
        const order = await repos['outbound-orders'].findById(props.order_id);
        if (order) await reservations.trim(order, props.item_id, remainingToDispatch(next));
      }
    }
  }
}
