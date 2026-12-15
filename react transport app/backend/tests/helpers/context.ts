import { createInMemoryPersistence } from '../../src/adapters/outbound/persistence/in-memory/create-in-memory-persistence';
import type { Persistence } from '../../src/application/ports/outbound/repositories';
import type { Clock, PasswordHasher } from '../../src/application/ports/outbound/services.ports';
import type { Actor } from '../../src/application/security/actor';
import type {
  Category, Customer, InboundShipment, Item, Location, OutboundOrder, RoleName, StockCount, StorageZone, Supplier,
  User, Vehicle, Warehouse,
} from '../../src/domain/entities';
import type { EntityName } from '../../src/domain/shared/entity';
import { loadConfig } from '../../src/infrastructure/config';
import { type Container, createContainer } from '../../src/infrastructure/container';

/** Deterministic clock: every call moves one second forward. */
export class FakeClock implements Clock {
  private time = Date.parse('2026-01-01T08:00:00.000Z');
  now(): string {
    this.time += 1000;
    return new Date(this.time).toISOString();
  }
}

/** Fast stand-in for scrypt so tests stay quick. */
export class FakeHasher implements PasswordHasher {
  async hash(plain: string): Promise<string> {
    return `fake$${plain}`;
  }
  async verify(plain: string, hash: string): Promise<boolean> {
    return hash === `fake$${plain}`;
  }
}

export interface TestContext {
  readonly container: Container;
  readonly persistence: Persistence;
  readonly admin: Actor;
  /** Creates a user with the given role (via the real CreateUser use case) and returns it as an Actor. */
  actorWithRole(role: RoleName, email?: string): Promise<Actor>;
  /** Creates one row through the entity's create use case, as admin. */
  create<T = Record<string, unknown>>(name: EntityName, data: object): Promise<T>;
}

export async function createContext(): Promise<TestContext> {
  const persistence = createInMemoryPersistence();
  const config = loadConfig({ NODE_ENV: 'test', JWT_SECRET: 'test-secret-test-secret-test-secret-12' } as NodeJS.ProcessEnv);
  const container = createContainer(config, { persistence, clock: new FakeClock(), hasher: new FakeHasher() });
  await container.ensureBaseData.execute({ adminEmail: 'admin@test.local', adminPassword: 'adminpass1' });
  const adminUser = (await persistence.repositories.users.findOne({ email: 'admin@test.local' })) as User;
  const admin: Actor = { userId: adminUser.user_id, role: 'admin' };
  let counter = 0;

  return {
    container,
    persistence,
    admin,
    async actorWithRole(role, email) {
      counter += 1;
      const roleRow = await persistence.repositories.roles.findOne({ name: role });
      const user = await container.useCases.createUser.execute({
        actor: admin,
        data: {
          role_id: roleRow?.role_id, employee_no: `EMP-${role}-${counter}`, full_name: `Test ${role}`,
          email: email ?? `${role}-${counter}@test.local`, password: 'password123',
        },
      });
      return { userId: user.user_id, role };
    },
    async create<T>(name: EntityName, data: object): Promise<T> {
      const useCase = container.useCases.entities[name]?.create;
      if (!useCase) throw new Error(`${name} has no create use case`);
      return (await useCase.execute({ actor: admin, data })) as T;
    },
  };
}

export interface World {
  warehouse: Warehouse;
  zone: StorageZone;
  location: Location;
  location2: Location;
  category: Category;
  item: Item;
  item2: Item;
  supplier: Supplier;
  customer: Customer;
  vehicle: Vehicle;
  driver: User;
  shipment: InboundShipment;
  order: OutboundOrder;
  count: StockCount;
}

/** One of everything needed to build the other entities. */
export async function seedWorld(ctx: TestContext): Promise<World> {
  const warehouse = await ctx.create<Warehouse>('warehouses', { code: 'WH1', name: 'Main warehouse', city: 'Rotterdam' });
  const zone = await ctx.create<StorageZone>('storage-zones', {
    warehouse_id: warehouse.warehouse_id, code: 'A', name: 'Ambient', zone_type: 'ambient',
  });
  const location = await ctx.create<Location>('locations', { zone_id: zone.zone_id, code: 'A-01-01', barcode: 'LOC-A0101' });
  const location2 = await ctx.create<Location>('locations', { zone_id: zone.zone_id, code: 'A-01-02', barcode: 'LOC-A0102' });
  const category = await ctx.create<Category>('categories', { name: 'Spare parts' });
  const item = await ctx.create<Item>('items', {
    category_id: category.category_id, sku: 'BRK-001', name: 'Brake pad', unit_of_measure: 'EA', weight_kg: 1.25,
  });
  const item2 = await ctx.create<Item>('items', {
    category_id: category.category_id, sku: 'OIL-001', name: 'Engine oil 5L', unit_of_measure: 'EA',
  });
  const supplier = await ctx.create<Supplier>('suppliers', { name: 'Acme Parts', email: 'sales@acme.test' });
  const customer = await ctx.create<Customer>('customers', { name: 'Fleet Co', delivery_address: '1 Harbour Rd' });
  const vehicle = await ctx.create<Vehicle>('vehicles', { plate_no: 'AB-123-C', vehicle_type: 'van', capacity_kg: 1200 });
  const driverActor = await ctx.actorWithRole('driver', 'driver@test.local');
  const driver = (await ctx.persistence.repositories.users.findById(driverActor.userId)) as User;
  const shipment = await ctx.create<InboundShipment>('inbound-shipments', {
    supplier_id: supplier.supplier_id, warehouse_id: warehouse.warehouse_id, reference_no: 'SH-0001',
  });
  const order = await ctx.create<OutboundOrder>('outbound-orders', {
    customer_id: customer.customer_id, warehouse_id: warehouse.warehouse_id, order_no: 'ORD-0001',
    driver_id: driver.user_id, vehicle_id: vehicle.vehicle_id,
  });
  const count = await ctx.create<StockCount>('stock-counts', { warehouse_id: warehouse.warehouse_id });
  return { warehouse, zone, location, location2, category, item, item2, supplier, customer, vehicle, driver, shipment, order, count };
}
