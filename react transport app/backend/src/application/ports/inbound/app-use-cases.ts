import type {
  Item, Location, Notification, OutboundOrder, PublicUser, RoleName, ScanEvent, StockAlert, StockLevel,
  StockMovement, StockReservation, User, UserWarehouse,
} from '../../../domain/entities';
import type { EntityName } from '../../../domain/shared/entity';
import type { Actor } from '../../security/actor';
import type { EntityUseCases } from './crud.ports';
import type { Page, UseCase } from './use-case';

// ---- authentication -------------------------------------------------------------------
export interface LoginInput {
  readonly email: unknown;
  readonly password: unknown;
}
export interface LoginResult {
  readonly token: string;
  readonly expiresAt: string;
  readonly user: PublicUser;
  readonly role: RoleName;
}
export type LoginUseCase = UseCase<LoginInput, LoginResult>;
export type AuthenticateUseCase = UseCase<{ token: string }, Actor>;
export interface CurrentUser {
  readonly user: PublicUser;
  readonly role: RoleName;
  readonly warehouses: UserWarehouse[];
}
export type GetCurrentUserUseCase = UseCase<{ actor: Actor }, CurrentUser>;

// ---- users & assignments --------------------------------------------------------------
export type CreateUserUseCase = UseCase<{ actor: Actor; data: unknown }, User>;
export type UpdateUserUseCase = UseCase<{ actor: Actor; id: number; patch: unknown }, User>;
export type ListUserWarehousesUseCase = UseCase<
  { actor: Actor; filters?: Readonly<Record<string, unknown>>; limit?: number; offset?: number },
  Page<UserWarehouse>
>;
export type AssignUserWarehouseUseCase = UseCase<{ actor: Actor; data: unknown }, UserWarehouse>;
export type UpdateUserWarehouseUseCase = UseCase<
  { actor: Actor; userId: number; warehouseId: number; patch: unknown },
  UserWarehouse
>;
export type UnassignUserWarehouseUseCase = UseCase<{ actor: Actor; userId: number; warehouseId: number }, void>;

// ---- stock ----------------------------------------------------------------------------
export interface StockLevelView extends StockLevel {
  readonly qty_available: number;
  readonly item: Pick<Item, 'item_id' | 'sku' | 'name' | 'unit_of_measure'> | null;
  readonly location: { location_id: number; code: string; zone_id: number; warehouse_id: number | null } | null;
}
export interface ListStockLevelsInput {
  readonly actor: Actor;
  readonly filters?: Readonly<Record<string, unknown>>;
  readonly q?: string;
  readonly limit?: number;
  readonly offset?: number;
}
export type ListStockLevelsUseCase = UseCase<ListStockLevelsInput, Page<StockLevelView>>;

/** A reservation joined with its order, item and location: one row of an order's pick list. */
export interface StockReservationView extends StockReservation {
  readonly order: Pick<OutboundOrder, 'order_id' | 'order_no' | 'status' | 'warehouse_id'> | null;
  readonly item: Pick<Item, 'item_id' | 'sku' | 'name' | 'unit_of_measure'> | null;
  readonly location: { location_id: number; code: string; zone_id: number; warehouse_id: number | null } | null;
}
export type ListStockReservationsUseCase = UseCase<ListStockLevelsInput, Page<StockReservationView>>;

export interface SearchItemsInput {
  readonly actor: Actor;
  readonly q?: string;
  readonly filters?: Readonly<Record<string, unknown>>;
  readonly limit?: number;
  readonly offset?: number;
}
export type SearchItemsUseCase = UseCase<SearchItemsInput, Page<Item>>;

export type RecordStockMovementUseCase = UseCase<{ actor: Actor; data: unknown }, StockMovement>;

export interface ScanResult {
  readonly event: ScanEvent;
  readonly item: Item | null;
  readonly location: Location | null;
  readonly stockLevels: StockLevelView[];
}
export type RecordScanEventUseCase = UseCase<{ actor: Actor; data: unknown }, ScanResult>;

// ---- notifications --------------------------------------------------------------------
export interface NotificationView extends Notification {
  readonly alert: StockAlert | null;
}
export type ListMyNotificationsUseCase = UseCase<
  { actor: Actor; unreadOnly?: boolean; limit?: number; offset?: number },
  Page<NotificationView>
>;
export type MarkNotificationReadUseCase = UseCase<{ actor: Actor; id: number }, Notification>;

/** Everything the inbound adapters (REST, ...) may call. */
export interface AppUseCases {
  readonly entities: Readonly<Record<EntityName, EntityUseCases | undefined>>;
  readonly login: LoginUseCase;
  readonly authenticate: AuthenticateUseCase;
  readonly getCurrentUser: GetCurrentUserUseCase;
  readonly createUser: CreateUserUseCase;
  readonly updateUser: UpdateUserUseCase;
  readonly listUserWarehouses: ListUserWarehousesUseCase;
  readonly assignUserWarehouse: AssignUserWarehouseUseCase;
  readonly updateUserWarehouse: UpdateUserWarehouseUseCase;
  readonly unassignUserWarehouse: UnassignUserWarehouseUseCase;
  readonly searchItems: SearchItemsUseCase;
  readonly listStockLevels: ListStockLevelsUseCase;
  readonly listStockReservations: ListStockReservationsUseCase;
  readonly recordStockMovement: RecordStockMovementUseCase;
  readonly recordScanEvent: RecordScanEventUseCase;
  readonly listMyNotifications: ListMyNotificationsUseCase;
  readonly markNotificationRead: MarkNotificationReadUseCase;
}
