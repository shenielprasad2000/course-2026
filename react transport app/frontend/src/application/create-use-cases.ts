import type { AppUseCases } from './ports/inbound/use-cases';
import type { AuthGateway } from './ports/outbound/auth-gateway.port';
import type { EntityRepository } from './ports/outbound/entity-repository.port';
import type { NotificationGateway } from './ports/outbound/notification-gateway.port';
import type { ScanGateway } from './ports/outbound/scan-gateway.port';
import type { SessionStorage } from './ports/outbound/session-storage.port';
import type { SessionStore } from './session/session-store';
import { RestoreSessionUseCase, SignInUseCase, SignOutUseCase } from './usecases/auth.usecases';
import {
  CreateEntityUseCase, DeleteEntityUseCase, GetEntityUseCase, ListEntitiesUseCase, UpdateEntityUseCase,
} from './usecases/crud.usecases';
import { GetDashboardUseCase } from './usecases/dashboard.usecase';
import { ListMyNotificationsUseCase, MarkNotificationReadUseCase } from './usecases/notification.usecases';
import { ListStockLevelsUseCase, RecordScanUseCase, RecordStockMovementUseCase } from './usecases/stock.usecases';

export interface Ports {
  readonly entities: EntityRepository;
  readonly auth: AuthGateway;
  readonly scans: ScanGateway;
  readonly notifications: NotificationGateway;
  readonly sessionStorage: SessionStorage;
  readonly sessionStore: SessionStore;
}

/** Wires the use cases to whichever outbound adapters are plugged into the ports. */
export function createUseCases(ports: Ports): AppUseCases {
  const { entities, auth, scans, notifications, sessionStorage, sessionStore } = ports;
  return {
    session: sessionStore,
    listEntities: new ListEntitiesUseCase(entities, sessionStore),
    getEntity: new GetEntityUseCase(entities, sessionStore),
    createEntity: new CreateEntityUseCase(entities, sessionStore),
    updateEntity: new UpdateEntityUseCase(entities, sessionStore),
    deleteEntity: new DeleteEntityUseCase(entities, sessionStore),
    signIn: new SignInUseCase(auth, sessionStorage, sessionStore),
    signOut: new SignOutUseCase(sessionStorage, sessionStore),
    restoreSession: new RestoreSessionUseCase(auth, sessionStorage, sessionStore),
    listStockLevels: new ListStockLevelsUseCase(entities, sessionStore),
    recordStockMovement: new RecordStockMovementUseCase(entities, sessionStore),
    recordScan: new RecordScanUseCase(scans, sessionStore),
    listMyNotifications: new ListMyNotificationsUseCase(notifications, sessionStore),
    markNotificationRead: new MarkNotificationReadUseCase(notifications, sessionStore),
    getDashboard: new GetDashboardUseCase(entities, notifications, sessionStore),
  };
}
