import type {
  Category, Customer, InboundShipment, InboundShipmentLine, Item, ItemBarcode, ItemThreshold, Location,
  Notification, OutboundOrder, OutboundOrderLine, Role, ScanEvent, StockAlert, StockCount, StockCountLine,
  StockLevel, StockMovement, StockReservation, StorageZone, Supplier, User, UserWarehouse, Vehicle, Warehouse,
} from '../../../domain/entities';
import type { LinkRepository, Repository } from './repository.port';
import type { UnitOfWork } from './unit-of-work.port';

/** One outbound repository port per ERD table. */
export interface RepositoryMap {
  roles: Repository<Role, 'role_id'>;
  users: Repository<User, 'user_id'>;
  'user-warehouses': LinkRepository<UserWarehouse>;
  warehouses: Repository<Warehouse, 'warehouse_id'>;
  'storage-zones': Repository<StorageZone, 'zone_id'>;
  locations: Repository<Location, 'location_id'>;
  categories: Repository<Category, 'category_id'>;
  items: Repository<Item, 'item_id'>;
  'item-barcodes': Repository<ItemBarcode, 'barcode_id'>;
  'stock-levels': Repository<StockLevel, 'stock_level_id'>;
  'item-thresholds': Repository<ItemThreshold, 'threshold_id'>;
  suppliers: Repository<Supplier, 'supplier_id'>;
  customers: Repository<Customer, 'customer_id'>;
  vehicles: Repository<Vehicle, 'vehicle_id'>;
  'inbound-shipments': Repository<InboundShipment, 'shipment_id'>;
  'inbound-shipment-lines': Repository<InboundShipmentLine, 'line_id'>;
  'outbound-orders': Repository<OutboundOrder, 'order_id'>;
  'outbound-order-lines': Repository<OutboundOrderLine, 'line_id'>;
  'stock-reservations': Repository<StockReservation, 'reservation_id'>;
  'stock-movements': Repository<StockMovement, 'movement_id'>;
  'stock-counts': Repository<StockCount, 'count_id'>;
  'stock-count-lines': Repository<StockCountLine, 'count_line_id'>;
  'stock-alerts': Repository<StockAlert, 'alert_id'>;
  notifications: Repository<Notification, 'notification_id'>;
  'scan-events': Repository<ScanEvent, 'scan_id'>;
}

/**
 * The swap point for persistence: an adapter (in-memory, PostgreSQL, ...) provides all
 * repositories plus a unit of work that makes multi-row changes atomic.
 */
export interface Persistence {
  readonly repositories: RepositoryMap;
  readonly unitOfWork: UnitOfWork;
}
