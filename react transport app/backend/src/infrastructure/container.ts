import { randomBytes } from 'node:crypto';
import type { AppUseCases } from '../application/ports/inbound/app-use-cases';
import type { EntityUseCases } from '../application/ports/inbound/crud.ports';
import type { Persistence } from '../application/ports/outbound/repositories';
import type { Clock, PasswordHasher, TokenService } from '../application/ports/outbound/services.ports';
import { AlertService } from '../application/services/alert.service';
import { LocationDirectory } from '../application/services/location-directory';
import { ReservationService } from '../application/services/reservation.service';
import { VehicleUsageService } from '../application/services/vehicle-usage.service';
import { Authenticate, GetCurrentUser, Login } from '../application/usecases/auth/auth-use-cases';
import { EnsureBaseData } from '../application/usecases/bootstrap/ensure-base-data.usecase';
import { DependencyIndex } from '../application/usecases/crud/dependency-index';
import { buildEntityUseCases } from '../application/usecases/crud/crud-use-cases';
import { EntityService } from '../application/usecases/crud/entity-service';
import { buildDefinitions } from '../application/usecases/definitions';
import { ListMyNotifications, MarkNotificationRead } from '../application/usecases/notifications/notification-use-cases';
import { ListStockLevels } from '../application/usecases/stock/list-stock-levels.usecase';
import { ListStockReservations } from '../application/usecases/stock/list-stock-reservations.usecase';
import { RecordScanEvent } from '../application/usecases/stock/record-scan-event.usecase';
import { RecordStockMovement } from '../application/usecases/stock/record-stock-movement.usecase';
import { SearchItems } from '../application/usecases/stock/search-items.usecase';
import { CreateUser, UpdateUser } from '../application/usecases/users/user-use-cases';
import {
  AssignUserWarehouse, ListUserWarehouses, UnassignUserWarehouse, UpdateUserWarehouse,
} from '../application/usecases/users/user-warehouse-use-cases';
import { ALL_DESCRIPTORS, type User, type UserProps } from '../domain/entities';
import type { EntityName } from '../domain/shared/entity';
import { createInMemoryPersistence } from '../adapters/outbound/persistence/in-memory/create-in-memory-persistence';
import { JwtTokenService } from '../adapters/outbound/security/jwt-token-service';
import { ScryptPasswordHasher } from '../adapters/outbound/security/scrypt-password-hasher';
import { SystemClock } from '../adapters/outbound/system/system-clock';
import type { AppConfig } from './config';

export interface Container {
  readonly useCases: AppUseCases;
  readonly ensureBaseData: EnsureBaseData;
  /** Set when no JWT_SECRET was configured (non-production only). */
  readonly ephemeralJwtSecret: boolean;
}

export interface ContainerOverrides {
  readonly persistence?: Persistence;
  readonly clock?: Clock;
  readonly hasher?: PasswordHasher;
  readonly tokens?: TokenService;
}

/**
 * Composition root: the only place that knows which adapter implements which port.
 * To use another database, return a different Persistence here (see README, "Swapping the database").
 */
export function createContainer(config: AppConfig, overrides: ContainerOverrides = {}): Container {
  const persistence = overrides.persistence ?? createInMemoryPersistence();
  const clock = overrides.clock ?? new SystemClock();
  const hasher = overrides.hasher ?? new ScryptPasswordHasher();
  const ephemeralJwtSecret = !config.jwtSecret;
  const tokens = overrides.tokens
    ?? new JwtTokenService(config.jwtSecret ?? randomBytes(32).toString('hex'), config.jwtExpiresInSeconds);

  const { repositories, unitOfWork } = persistence;
  const directory = new LocationDirectory(repositories);
  const alerts = new AlertService(repositories, clock, directory);
  const reservations = new ReservationService(repositories, clock, directory, alerts);
  const vehicleUsage = new VehicleUsageService(repositories);
  const definitions = buildDefinitions({ repositories, alerts, directory, reservations, vehicleUsage });
  const dependencies = new DependencyIndex(ALL_DESCRIPTORS);
  const serviceDeps = { repositories, unitOfWork, clock, dependencies };

  const services = Object.fromEntries(
    Object.entries(definitions).map(([name, definition]) => [name, new EntityService(definition, serviceDeps)]),
  ) as unknown as Record<Exclude<EntityName, 'user-warehouses'>, EntityService<never, never>>;

  const createUser = new CreateUser(services.users as unknown as EntityService<User, UserProps>, hasher);
  const updateUser = new UpdateUser(services.users as unknown as EntityService<User, UserProps>, hasher);
  const searchItems = new SearchItems(repositories);
  const listStockLevels = new ListStockLevels(repositories, directory);
  const listStockReservations = new ListStockReservations(repositories, directory);
  const recordStockMovement = new RecordStockMovement({ repositories, unitOfWork, clock, alerts, directory, reservations });
  const recordScanEvent = new RecordScanEvent(repositories, unitOfWork, clock);

  const entities = Object.fromEntries(
    Object.entries(services).map(([name, service]) => {
      const mutability = definitions[name as keyof typeof definitions].descriptor.mutability;
      return [name, buildEntityUseCases(service, mutability) as EntityUseCases];
    }),
  ) as Record<Exclude<EntityName, 'user-warehouses'>, EntityUseCases>;

  // Entities whose inbound ports differ from plain CRUD.
  const customised: Record<string, EntityUseCases> = {
    users: { ...entities.users, create: createUser, update: updateUser } as EntityUseCases,
    items: { ...entities.items, list: searchItems } as EntityUseCases,
    'stock-levels': { ...entities['stock-levels'], list: listStockLevels } as EntityUseCases,
    'stock-reservations': { ...entities['stock-reservations'], list: listStockReservations } as EntityUseCases,
    'stock-movements': { ...entities['stock-movements'], create: recordStockMovement } as EntityUseCases,
    'scan-events': { ...entities['scan-events'], create: recordScanEvent } as EntityUseCases,
  };

  const linkDeps = { repositories, unitOfWork, clock };
  const useCases: AppUseCases = {
    entities: { ...entities, ...customised, 'user-warehouses': undefined } as AppUseCases['entities'],
    login: new Login(repositories, unitOfWork, hasher, tokens, clock),
    authenticate: new Authenticate(repositories, tokens),
    getCurrentUser: new GetCurrentUser(repositories),
    createUser,
    updateUser,
    listUserWarehouses: new ListUserWarehouses(linkDeps),
    assignUserWarehouse: new AssignUserWarehouse(linkDeps),
    updateUserWarehouse: new UpdateUserWarehouse(linkDeps),
    unassignUserWarehouse: new UnassignUserWarehouse(linkDeps),
    searchItems,
    listStockLevels,
    listStockReservations,
    recordStockMovement,
    recordScanEvent,
    listMyNotifications: new ListMyNotifications(repositories),
    markNotificationRead: new MarkNotificationRead(repositories, unitOfWork, clock),
  };

  return {
    useCases,
    ensureBaseData: new EnsureBaseData(repositories, unitOfWork, hasher, clock),
    ephemeralJwtSecret,
  };
}
