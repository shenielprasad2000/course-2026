import type { AnyDescriptor, EntityName } from '../shared/entity';
import { categoryDescriptor } from './category';
import { customerDescriptor } from './customer';
import { inboundShipmentDescriptor } from './inbound-shipment';
import { inboundShipmentLineDescriptor } from './inbound-shipment-line';
import { itemDescriptor } from './item';
import { itemBarcodeDescriptor } from './item-barcode';
import { itemThresholdDescriptor } from './item-threshold';
import { locationDescriptor } from './location';
import { notificationDescriptor } from './notification';
import { outboundOrderDescriptor } from './outbound-order';
import { outboundOrderLineDescriptor } from './outbound-order-line';
import { roleDescriptor } from './role';
import { scanEventDescriptor } from './scan-event';
import { stockAlertDescriptor } from './stock-alert';
import { stockCountDescriptor } from './stock-count';
import { stockCountLineDescriptor } from './stock-count-line';
import { stockLevelDescriptor } from './stock-level';
import { stockMovementDescriptor } from './stock-movement';
import { stockReservationDescriptor } from './stock-reservation';
import { storageZoneDescriptor } from './storage-zone';
import { supplierDescriptor } from './supplier';
import { userDescriptor } from './user';
import { userWarehouseDescriptor } from './user-warehouse';
import { vehicleDescriptor } from './vehicle';
import { warehouseDescriptor } from './warehouse';

export * from './category';
export * from './customer';
export * from './inbound-shipment';
export * from './inbound-shipment-line';
export * from './item';
export * from './item-barcode';
export * from './item-threshold';
export * from './location';
export * from './notification';
export * from './outbound-order';
export * from './outbound-order-line';
export * from './role';
export * from './scan-event';
export * from './stock-alert';
export * from './stock-count';
export * from './stock-count-line';
export * from './stock-level';
export * from './stock-movement';
export * from './stock-reservation';
export * from './storage-zone';
export * from './supplier';
export * from './user';
export * from './user-warehouse';
export * from './vehicle';
export * from './warehouse';

export const DESCRIPTORS = {
  roles: roleDescriptor,
  users: userDescriptor,
  'user-warehouses': userWarehouseDescriptor,
  warehouses: warehouseDescriptor,
  'storage-zones': storageZoneDescriptor,
  locations: locationDescriptor,
  categories: categoryDescriptor,
  items: itemDescriptor,
  'item-barcodes': itemBarcodeDescriptor,
  'stock-levels': stockLevelDescriptor,
  'item-thresholds': itemThresholdDescriptor,
  suppliers: supplierDescriptor,
  customers: customerDescriptor,
  vehicles: vehicleDescriptor,
  'inbound-shipments': inboundShipmentDescriptor,
  'inbound-shipment-lines': inboundShipmentLineDescriptor,
  'outbound-orders': outboundOrderDescriptor,
  'outbound-order-lines': outboundOrderLineDescriptor,
  'stock-reservations': stockReservationDescriptor,
  'stock-movements': stockMovementDescriptor,
  'stock-counts': stockCountDescriptor,
  'stock-count-lines': stockCountLineDescriptor,
  'stock-alerts': stockAlertDescriptor,
  notifications: notificationDescriptor,
  'scan-events': scanEventDescriptor,
} as const satisfies Record<EntityName, AnyDescriptor>;

export const ALL_DESCRIPTORS: ReadonlyArray<AnyDescriptor> = Object.values(DESCRIPTORS);
