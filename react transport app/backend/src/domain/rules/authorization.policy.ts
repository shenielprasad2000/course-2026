import type { RoleName } from '../entities/role';
import type { EntityName } from '../shared/entity';

export type Action = 'read' | 'create' | 'update' | 'delete';

type Grants = Partial<Record<EntityName, readonly Action[]>>;

const READ: readonly Action[] = ['read'];
const READ_CREATE: readonly Action[] = ['read', 'create'];
const READ_UPDATE: readonly Action[] = ['read', 'update'];
const READ_CREATE_UPDATE: readonly Action[] = ['read', 'create', 'update'];
const FULL: readonly Action[] = ['read', 'create', 'update', 'delete'];

const OPERATIONAL: readonly EntityName[] = [
  'warehouses', 'storage-zones', 'locations', 'categories', 'items', 'item-barcodes', 'item-thresholds',
  'suppliers', 'customers', 'vehicles', 'inbound-shipments', 'inbound-shipment-lines', 'outbound-orders',
  'outbound-order-lines', 'stock-counts', 'stock-count-lines', 'stock-alerts', 'notifications',
];

function grantAll(names: readonly EntityName[], actions: readonly Action[]): Grants {
  return Object.fromEntries(names.map((n) => [n, actions])) as Grants;
}

const ALL_ENTITIES: readonly EntityName[] = [
  ...OPERATIONAL, 'roles', 'users', 'user-warehouses', 'stock-levels', 'stock-reservations', 'stock-movements',
  'scan-events',
];

const POLICY: Record<RoleName, Grants> = {
  admin: grantAll(ALL_ENTITIES, FULL),
  supervisor: {
    ...grantAll(OPERATIONAL, FULL),
    roles: READ,
    users: READ,
    'user-warehouses': READ,
    'stock-levels': READ,
    'stock-reservations': READ,
    'stock-movements': READ_CREATE,
    'scan-events': READ_CREATE,
  },
  warehouse_staff: {
    ...grantAll(OPERATIONAL, READ),
    roles: READ,
    users: READ,
    'user-warehouses': READ,
    'stock-levels': READ,
    'stock-reservations': READ,
    'stock-movements': READ_CREATE,
    'scan-events': READ_CREATE,
    'inbound-shipments': READ_UPDATE,
    'inbound-shipment-lines': READ_UPDATE,
    'stock-count-lines': READ_CREATE_UPDATE,
    'stock-alerts': READ_UPDATE,
    notifications: [],
  },
  driver: {
    warehouses: READ,
    'storage-zones': READ,
    locations: READ,
    categories: READ,
    items: READ,
    'item-barcodes': READ,
    customers: READ,
    vehicles: READ,
    'outbound-orders': READ_UPDATE,
    'outbound-order-lines': READ_UPDATE,
    'stock-levels': READ,
    'stock-reservations': READ,
    'stock-movements': READ_CREATE,
    'scan-events': READ_CREATE,
    'stock-alerts': READ,
  },
};

export function can(role: RoleName, resource: EntityName, action: Action): boolean {
  return (POLICY[role][resource] ?? []).includes(action);
}
