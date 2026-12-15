import {
  type Category, type CategoryProps, type InboundShipment, type InboundShipmentLine, type InboundShipmentLineProps,
  type InboundShipmentProps, type ItemBarcode, type ItemBarcodeProps, type ItemThreshold, type ItemThresholdProps,
  type OutboundOrder, type OutboundOrderLine, type OutboundOrderLineProps, type OutboundOrderProps,
  type StockAlert, type StockAlertProps, type StockCount, type StockCountLine, type StockCountLineProps,
  type StockCountProps, type Warehouse, type WarehouseProps,
  categoryDescriptor, customerDescriptor, inboundShipmentDescriptor, inboundShipmentLineDescriptor,
  itemBarcodeDescriptor, itemDescriptor, itemThresholdDescriptor, locationDescriptor, notificationDescriptor,
  outboundOrderDescriptor, outboundOrderLineDescriptor, roleDescriptor, scanEventDescriptor,
  stockAlertDescriptor, stockCountDescriptor, stockCountLineDescriptor, stockLevelDescriptor,
  stockMovementDescriptor, stockReservationDescriptor, storageZoneDescriptor, supplierDescriptor, userDescriptor,
  vehicleDescriptor, warehouseDescriptor,
} from '../../domain/entities';
import { wouldCreateCycle } from '../../domain/rules/category-tree.rules';
import { holdsReservation } from '../../domain/rules/reservation.rules';
import { assertVehicleAssignable } from '../../domain/rules/vehicle-status.rules';
import {
  OPEN_COUNT_STATUSES, OPEN_ORDER_STATUSES, OPEN_SHIPMENT_STATUSES, type OpenWork,
  assertCanDeactivate, assertWarehouseActive,
} from '../../domain/rules/warehouse-status.rules';
import type { EntityName } from '../../domain/shared/entity';
import { BusinessRuleError, ForbiddenError } from '../../domain/shared/errors';
import type { RepositoryMap } from '../ports/outbound/repositories';
import type { AlertService } from '../services/alert.service';
import type { LocationDirectory } from '../services/location-directory';
import type { ReservationService } from '../services/reservation.service';
import type { VehicleUsageService } from '../services/vehicle-usage.service';
import type { AnyDefinition, EntityDefinition } from './crud/entity-definition';

export interface DefinitionDeps {
  readonly repositories: RepositoryMap;
  readonly alerts: AlertService;
  readonly directory: LocationDirectory;
  readonly reservations: ReservationService;
  readonly vehicleUsage: VehicleUsageService;
}

export type DefinitionMap = { [N in Exclude<EntityName, 'user-warehouses'>]: AnyDefinition };

function changedFields(next: object, previous: object, ignore: readonly string[]): string[] {
  const a = next as Record<string, unknown>;
  const b = previous as Record<string, unknown>;
  return Object.keys(a).filter((key) => !ignore.includes(key) && a[key] !== b[key]);
}

/**
 * Per-entity behaviour that goes beyond schema validation. Entities without special rules only
 * need their domain descriptor. Everything here talks to the outside world through ports.
 */
export function buildDefinitions(deps: DefinitionDeps): DefinitionMap {
  const { repositories: repos, alerts, directory, reservations, vehicleUsage } = deps;

  const assertWarehouseOpenFor = async (warehouseId: number, action: string): Promise<void> => {
    const warehouse = await repos.warehouses.findById(warehouseId);
    if (warehouse) assertWarehouseActive(warehouse, action); // a missing warehouse is reported as a missing reference
  };
  const openWorkOf = async (warehouseId: number): Promise<OpenWork> => ({
    inboundShipments: await repos['inbound-shipments'].count({
      where: { warehouse_id: warehouseId, status: OPEN_SHIPMENT_STATUSES },
    }),
    outboundOrders: await repos['outbound-orders'].count({
      where: { warehouse_id: warehouseId, status: OPEN_ORDER_STATUSES },
    }),
    stockCounts: await repos['stock-counts'].count({
      where: { warehouse_id: warehouseId, status: OPEN_COUNT_STATUSES },
    }),
  });

  const warehouses: EntityDefinition<Warehouse, WarehouseProps> = {
    descriptor: warehouseDescriptor,
    hooks: {
      async beforeUpdate(next, previous) {
        if (previous.status === 'active' && next.status === 'inactive') {
          assertCanDeactivate(next, await openWorkOf(previous.warehouse_id));
        }
        return next;
      },
    },
  };

  const categories: EntityDefinition<Category, CategoryProps> = {
    descriptor: categoryDescriptor,
    hooks: {
      async beforeUpdate(next, previous) {
        const all = await repos.categories.findMany();
        const parentOf = new Map(all.map((c) => [c.category_id, c.parent_category_id] as const));
        if (wouldCreateCycle(previous.category_id, next.parent_category_id, parentOf)) {
          throw new BusinessRuleError('A category cannot be moved below itself or one of its own sub-categories');
        }
        return next;
      },
    },
  };

  const keepSinglePrimaryBarcode = async (saved: ItemBarcode): Promise<void> => {
    if (!saved.is_primary) return;
    const siblings = await repos['item-barcodes'].findMany({ where: { item_id: saved.item_id } });
    for (const sibling of siblings) {
      if (sibling.barcode_id !== saved.barcode_id && sibling.is_primary) {
        await repos['item-barcodes'].update({ ...sibling, is_primary: false });
      }
    }
  };
  const itemBarcodes: EntityDefinition<ItemBarcode, ItemBarcodeProps> = {
    descriptor: itemBarcodeDescriptor,
    hooks: { afterCreate: keepSinglePrimaryBarcode, afterUpdate: (saved) => keepSinglePrimaryBarcode(saved) },
  };

  const evaluateThreshold = (saved: ItemThreshold): Promise<void> => alerts.evaluateLowStock(saved.item_id, saved.warehouse_id);
  const itemThresholds: EntityDefinition<ItemThreshold, ItemThresholdProps> = {
    descriptor: itemThresholdDescriptor,
    hooks: { afterCreate: evaluateThreshold, afterUpdate: (saved) => evaluateThreshold(saved) },
  };

  const inboundShipments: EntityDefinition<InboundShipment, InboundShipmentProps> = {
    descriptor: inboundShipmentDescriptor,
    hooks: {
      async beforeCreate(props) {
        await assertWarehouseOpenFor(props.warehouse_id, 'take new inbound shipments');
        return props;
      },
      async beforeUpdate(next, previous, ctx) {
        if (next.warehouse_id !== previous.warehouse_id) {
          await assertWarehouseOpenFor(next.warehouse_id, 'take new inbound shipments');
        }
        const nowReceived = next.status === 'received' && previous.status !== 'received';
        return nowReceived && next.received_by === null ? { ...next, received_by: ctx.actor.userId } : next;
      },
    },
  };

  const inboundShipmentLines: EntityDefinition<InboundShipmentLine, InboundShipmentLineProps> = {
    descriptor: inboundShipmentLineDescriptor,
    hooks: {
      async beforeCreate(props) {
        const shipment = await repos['inbound-shipments'].findById(props.shipment_id);
        if (shipment && (shipment.status === 'received' || shipment.status === 'cancelled')) {
          throw new BusinessRuleError(`Lines cannot be added to a ${shipment.status} shipment`);
        }
        return props;
      },
    },
  };

  const assertDriver = async (driverId: number | null): Promise<void> => {
    if (driverId === null) return;
    const user = await repos.users.findById(driverId);
    if (!user) return; // reported as a missing reference
    const role = await repos.roles.findById(user.role_id);
    if (role?.name !== 'driver' || user.status !== 'active') {
      throw new BusinessRuleError('driver_id must reference an active user with the driver role');
    }
  };
  const assertVehicleFor = async (vehicleId: number | null, purpose: string): Promise<void> => {
    if (vehicleId === null) return;
    const vehicle = await repos.vehicles.findById(vehicleId);
    if (vehicle) assertVehicleAssignable(vehicle, purpose); // a missing vehicle is reported as a missing reference
  };
  const outboundOrders: EntityDefinition<OutboundOrder, OutboundOrderProps> = {
    descriptor: outboundOrderDescriptor,
    hooks: {
      async beforeCreate(props) {
        await assertDriver(props.driver_id);
        await assertWarehouseOpenFor(props.warehouse_id, 'take new outbound orders');
        await assertVehicleFor(props.vehicle_id, 'be assigned to an order');
        return props;
      },
      async beforeUpdate(next, previous, ctx) {
        if (next.driver_id !== previous.driver_id) await assertDriver(next.driver_id);
        if (ctx.actor.role === 'driver') {
          if (previous.driver_id !== ctx.actor.userId) throw new ForbiddenError('Drivers can only update their own orders');
          if (changedFields(next, previous, ['status', 'dispatched_at', 'delivered_at']).length > 0) {
            throw new ForbiddenError('Drivers may only change the status of their orders');
          }
        }
        if (next.warehouse_id !== previous.warehouse_id) {
          if (previous.status !== 'pending') {
            throw new BusinessRuleError('The warehouse of an order cannot be changed once picking has started');
          }
          await assertWarehouseOpenFor(next.warehouse_id, 'take new outbound orders');
        }
        if (next.vehicle_id !== previous.vehicle_id) await assertVehicleFor(next.vehicle_id, 'be assigned to an order');
        if (next.status === 'dispatched' && previous.status !== 'dispatched') {
          await assertVehicleFor(next.vehicle_id, 'dispatch an order');
        }
        return next;
      },
      async afterUpdate(saved, previous) {
        // Stock is held while the order is being picked and freed when it leaves that state.
        const wasHolding = holdsReservation(previous.status);
        const isHolding = holdsReservation(saved.status);
        if (!wasHolding && isHolding) await reservations.reserveOrder(saved);
        else if (wasHolding && !isHolding) await reservations.releaseOrder(saved);
        if (saved.status !== previous.status || saved.vehicle_id !== previous.vehicle_id) {
          await vehicleUsage.refresh([previous.vehicle_id, saved.vehicle_id]);
        }
      },
      async beforeDelete(order) {
        if (order.status === 'picking') {
          throw new BusinessRuleError(`Order ${order.order_no} is being picked and cannot be deleted; cancel it first`);
        }
        if (order.status === 'dispatched') {
          throw new BusinessRuleError(`Order ${order.order_no} is on its way and cannot be deleted until it is delivered`);
        }
      },
    },
  };

  const outboundOrderLines: EntityDefinition<OutboundOrderLine, OutboundOrderLineProps> = {
    descriptor: outboundOrderLineDescriptor,
    hooks: {
      async beforeCreate(props) {
        const order = await repos['outbound-orders'].findById(props.order_id);
        if (order && order.status !== 'pending' && order.status !== 'picking') {
          throw new BusinessRuleError(`Lines cannot be added to a ${order.status} order`);
        }
        return props;
      },
      async afterCreate(line) {
        const order = await repos['outbound-orders'].findById(line.order_id);
        if (order && holdsReservation(order.status)) await reservations.syncLine(order, line);
      },
      async beforeUpdate(next, previous, ctx) {
        if (ctx.actor.role === 'driver') {
          const order = await repos['outbound-orders'].findById(previous.order_id);
          if (order?.driver_id !== ctx.actor.userId) throw new ForbiddenError('Drivers can only update lines of their own orders');
          if (changedFields(next, previous, ['qty_dispatched']).length > 0) {
            throw new ForbiddenError('Drivers may only change qty_dispatched');
          }
        }
        return next;
      },
      async afterUpdate(line, previous) {
        const order = await repos['outbound-orders'].findById(line.order_id);
        if (!order || !holdsReservation(order.status)) return;
        if (line.item_id !== previous.item_id) await reservations.releaseLine(order, previous.item_id);
        await reservations.syncLine(order, line);
      },
      async beforeDelete(line) {
        const order = await repos['outbound-orders'].findById(line.order_id);
        if (order && holdsReservation(order.status)) await reservations.releaseLine(order, line.item_id);
      },
    },
  };

  const stockCounts: EntityDefinition<StockCount, StockCountProps> = {
    descriptor: stockCountDescriptor,
    hooks: {
      trustedOnCreate: ({ actor }) => ({ started_by: actor.userId }),
      async beforeCreate(props) {
        await assertWarehouseOpenFor(props.warehouse_id, 'start a stock count');
        return props;
      },
    },
  };

  const assertCountLineEditable = async (countId: number, locationId: number): Promise<void> => {
    const count = await repos['stock-counts'].findById(countId);
    if (!count) return; // reported as a missing reference
    if (count.status === 'closed') throw new BusinessRuleError('Count lines cannot be changed once the count is closed');
    const warehouseId = await directory.warehouseIdOfLocation(locationId);
    if (warehouseId !== null && warehouseId !== count.warehouse_id) {
      throw new BusinessRuleError('The counted location belongs to a different warehouse than the count');
    }
  };
  const stockCountLines: EntityDefinition<StockCountLine, StockCountLineProps> = {
    descriptor: stockCountLineDescriptor,
    hooks: {
      async prepareCreateInput(input) {
        const body = input as Record<string, unknown> | null;
        if (body && typeof body === 'object' && body['qty_expected'] === undefined
          && Number.isInteger(body['item_id']) && Number.isInteger(body['location_id'])) {
          const level = await repos['stock-levels'].findOne({
            item_id: body['item_id'] as number, location_id: body['location_id'] as number,
          });
          return { ...body, qty_expected: level?.qty_on_hand ?? 0 };
        }
        return input;
      },
      async beforeCreate(props) {
        await assertCountLineEditable(props.count_id, props.location_id);
        return props;
      },
      async beforeUpdate(next, previous) {
        await assertCountLineEditable(previous.count_id, previous.location_id);
        return next;
      },
      afterCreate: (line) => alerts.syncDiscrepancy(line),
      afterUpdate: (line) => alerts.syncDiscrepancy(line),
    },
  };

  const stockAlerts: EntityDefinition<StockAlert, StockAlertProps> = {
    descriptor: stockAlertDescriptor,
    hooks: {
      afterCreate: (alert) => alerts.notifyRecipients(alert),
      async beforeUpdate(next, previous, ctx) {
        return next.status === 'acknowledged' && previous.status !== 'acknowledged'
          ? { ...next, acknowledged_by: ctx.actor.userId }
          : next;
      },
    },
  };

  return {
    roles: { descriptor: roleDescriptor },
    users: { descriptor: userDescriptor },
    warehouses,
    'storage-zones': { descriptor: storageZoneDescriptor },
    locations: { descriptor: locationDescriptor },
    categories,
    items: { descriptor: itemDescriptor },
    'item-barcodes': itemBarcodes,
    'stock-levels': { descriptor: stockLevelDescriptor },
    'item-thresholds': itemThresholds,
    suppliers: { descriptor: supplierDescriptor },
    customers: { descriptor: customerDescriptor },
    vehicles: { descriptor: vehicleDescriptor },
    'inbound-shipments': inboundShipments,
    'inbound-shipment-lines': inboundShipmentLines,
    'outbound-orders': outboundOrders,
    'outbound-order-lines': outboundOrderLines,
    'stock-reservations': { descriptor: stockReservationDescriptor },
    'stock-movements': { descriptor: stockMovementDescriptor },
    'stock-counts': stockCounts,
    'stock-count-lines': stockCountLines,
    'stock-alerts': stockAlerts,
    notifications: { descriptor: notificationDescriptor },
    'scan-events': { descriptor: scanEventDescriptor },
  };
}
