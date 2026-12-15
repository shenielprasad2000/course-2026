import type { Persistence, RepositoryMap } from '../../../../application/ports/outbound/repositories';
import type {
  Category, Customer, InboundShipment, InboundShipmentLine, Item, ItemBarcode, ItemThreshold, Location,
  Notification, OutboundOrder, OutboundOrderLine, Role, ScanEvent, StockAlert, StockCount, StockCountLine,
  StockLevel, StockMovement, StockReservation, StorageZone, Supplier, User, UserWarehouse, Vehicle, Warehouse,
} from '../../../../domain/entities';
import { InMemoryLinkRepository, InMemoryRepository } from './in-memory-repository';
import { InMemoryTable } from './in-memory-table';
import { InMemoryUnitOfWork } from './in-memory-unit-of-work';

/** Default persistence adapter: everything lives in process memory and disappears on restart. */
export function createInMemoryPersistence(): Persistence {
  const tables: InMemoryTable<object>[] = [];
  const table = <E extends object>(): InMemoryTable<E> => {
    const created = new InMemoryTable<E>();
    tables.push(created as unknown as InMemoryTable<object>);
    return created;
  };

  const repositories: RepositoryMap = {
    roles: new InMemoryRepository<Role, 'role_id'>(table(), 'role_id'),
    users: new InMemoryRepository<User, 'user_id'>(table(), 'user_id'),
    'user-warehouses': new InMemoryLinkRepository<UserWarehouse>(table(), ['user_id', 'warehouse_id']),
    warehouses: new InMemoryRepository<Warehouse, 'warehouse_id'>(table(), 'warehouse_id'),
    'storage-zones': new InMemoryRepository<StorageZone, 'zone_id'>(table(), 'zone_id'),
    locations: new InMemoryRepository<Location, 'location_id'>(table(), 'location_id'),
    categories: new InMemoryRepository<Category, 'category_id'>(table(), 'category_id'),
    items: new InMemoryRepository<Item, 'item_id'>(table(), 'item_id'),
    'item-barcodes': new InMemoryRepository<ItemBarcode, 'barcode_id'>(table(), 'barcode_id'),
    'stock-levels': new InMemoryRepository<StockLevel, 'stock_level_id'>(table(), 'stock_level_id'),
    'item-thresholds': new InMemoryRepository<ItemThreshold, 'threshold_id'>(table(), 'threshold_id'),
    suppliers: new InMemoryRepository<Supplier, 'supplier_id'>(table(), 'supplier_id'),
    customers: new InMemoryRepository<Customer, 'customer_id'>(table(), 'customer_id'),
    vehicles: new InMemoryRepository<Vehicle, 'vehicle_id'>(table(), 'vehicle_id'),
    'inbound-shipments': new InMemoryRepository<InboundShipment, 'shipment_id'>(table(), 'shipment_id'),
    'inbound-shipment-lines': new InMemoryRepository<InboundShipmentLine, 'line_id'>(table(), 'line_id'),
    'outbound-orders': new InMemoryRepository<OutboundOrder, 'order_id'>(table(), 'order_id'),
    'outbound-order-lines': new InMemoryRepository<OutboundOrderLine, 'line_id'>(table(), 'line_id'),
    'stock-reservations': new InMemoryRepository<StockReservation, 'reservation_id'>(table(), 'reservation_id'),
    'stock-movements': new InMemoryRepository<StockMovement, 'movement_id'>(table(), 'movement_id'),
    'stock-counts': new InMemoryRepository<StockCount, 'count_id'>(table(), 'count_id'),
    'stock-count-lines': new InMemoryRepository<StockCountLine, 'count_line_id'>(table(), 'count_line_id'),
    'stock-alerts': new InMemoryRepository<StockAlert, 'alert_id'>(table(), 'alert_id'),
    notifications: new InMemoryRepository<Notification, 'notification_id'>(table(), 'notification_id'),
    'scan-events': new InMemoryRepository<ScanEvent, 'scan_id'>(table(), 'scan_id'),
  };

  return { repositories, unitOfWork: new InMemoryUnitOfWork(tables) };
}
