import type {
  EntityName, EntityRecord, FormValues, ListQuery, MovementDraft, NotificationView, Page, RecordKey, ScanInput,
  ScanResult, Session, StockLevelView,
} from '../../../domain';

export interface UseCase<I, O> {
  execute(input: I): Promise<O>;
}

// ---- generic CRUD over every ERD table ------------------------------------------------
export type ListEntities = UseCase<{ entity: EntityName; query?: ListQuery }, Page<EntityRecord>>;
export type GetEntity = UseCase<{ entity: EntityName; key: RecordKey }, EntityRecord>;
export type CreateEntity = UseCase<{ entity: EntityName; values: FormValues }, EntityRecord>;
/** `initial` is the row being edited; only changed fields are sent. */
export type UpdateEntity = UseCase<{ entity: EntityName; key: RecordKey; values: FormValues; initial: EntityRecord }, EntityRecord>;
export type DeleteEntity = UseCase<{ entity: EntityName; key: RecordKey }, void>;

// ---- authentication -------------------------------------------------------------------
export type SignIn = UseCase<{ email: string; password: string }, Session>;
export type SignOut = UseCase<void, void>;
export type RestoreSession = UseCase<void, Session | null>;

/** Read access to the current session for the UI (kept as a port so views never touch storage). */
export interface SessionPort {
  current(): Session | null;
  subscribe(listener: () => void): () => void;
}

// ---- stock ----------------------------------------------------------------------------
export type ListStockLevels = UseCase<
  { q?: string; filters?: ListQuery['filters']; limit?: number; offset?: number },
  Page<StockLevelView>
>;
export type RecordStockMovement = UseCase<MovementDraft, EntityRecord>;
export type RecordScan = UseCase<ScanInput, ScanResult>;

// ---- notifications & dashboard ---------------------------------------------------------
export type ListMyNotifications = UseCase<{ unreadOnly?: boolean; limit?: number; offset?: number } | void, Page<NotificationView>>;
export type MarkNotificationRead = UseCase<{ notificationId: number }, void>;

export interface DashboardSummary {
  /** null when the role may not read alerts. */
  readonly openAlerts: { total: number; latest: readonly EntityRecord[] } | null;
  readonly unreadNotifications: number | null;
}
export type GetDashboard = UseCase<void, DashboardSummary>;

/** Everything the UI may ask the application to do. */
export interface AppUseCases {
  readonly session: SessionPort;
  readonly listEntities: ListEntities;
  readonly getEntity: GetEntity;
  readonly createEntity: CreateEntity;
  readonly updateEntity: UpdateEntity;
  readonly deleteEntity: DeleteEntity;
  readonly signIn: SignIn;
  readonly signOut: SignOut;
  readonly restoreSession: RestoreSession;
  readonly listStockLevels: ListStockLevels;
  readonly recordStockMovement: RecordStockMovement;
  readonly recordScan: RecordScan;
  readonly listMyNotifications: ListMyNotifications;
  readonly markNotificationRead: MarkNotificationRead;
  readonly getDashboard: GetDashboard;
}
