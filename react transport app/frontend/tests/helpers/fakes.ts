import {
  type EntityName, type EntityRecord, type ListQuery, type NotificationView, type Page, type RecordKey, type RoleName, type ScanInput,
  type ScanResult, type Session, type UserSummary, ENTITIES, AppError, keyColumns,
} from '../../src/domain';
import {
  type AppUseCases, type AuthGateway, type EntityRepository, type NotificationGateway, type ScanGateway, SessionStore,
  createUseCases,
} from '../../src/application';
import { MemorySessionStorage } from '../../src/adapters/outbound/storage/memory-session-storage';

/** In-memory EntityRepository that records calls; stands in for the REST adapter. */
export class FakeEntityRepository implements EntityRepository {
  readonly calls: Array<{ op: string; entity: EntityName; arg?: unknown }> = [];
  private readonly tables = new Map<EntityName, EntityRecord[]>();
  private nextId = 1;

  seed(entity: EntityName, rows: EntityRecord[]): void {
    this.tables.set(entity, [...(this.tables.get(entity) ?? []), ...rows]);
  }

  private table(entity: EntityName): EntityRecord[] {
    if (!this.tables.has(entity)) this.tables.set(entity, []);
    return this.tables.get(entity) as EntityRecord[];
  }

  private matches(entity: EntityName, key: RecordKey) {
    const columns = keyColumns(ENTITIES[entity], key);
    return (row: EntityRecord): boolean => Object.entries(columns).every(([field, value]) => row[field] === value);
  }

  async list(entity: EntityName, query: ListQuery = {}): Promise<Page<EntityRecord>> {
    this.calls.push({ op: 'list', entity, arg: query });
    let rows = this.table(entity);
    for (const [field, value] of Object.entries(query.filters ?? {})) rows = rows.filter((r) => String(r[field]) === String(value));
    if (query.q) {
      const term = query.q.toLowerCase();
      rows = rows.filter((r) => ENTITIES[entity].searchable.some((f) => String(r[f] ?? '').toLowerCase().includes(term)));
    }
    const offset = query.offset ?? 0;
    const limit = query.limit ?? 25;
    return { items: rows.slice(offset, offset + limit), total: rows.length, limit, offset };
  }

  async get(entity: EntityName, key: RecordKey): Promise<EntityRecord> {
    this.calls.push({ op: 'get', entity, arg: key });
    const row = this.table(entity).find(this.matches(entity, key));
    if (!row) throw new AppError('NOT_FOUND', `${ENTITIES[entity].label} not found`);
    return row;
  }

  async create(entity: EntityName, payload: Readonly<Record<string, unknown>>): Promise<EntityRecord> {
    this.calls.push({ op: 'create', entity, arg: payload });
    const meta = ENTITIES[entity];
    const ids = meta.idFields.length === 1 ? { [meta.idFields[0] as string]: this.nextId++ } : {};
    const row = { ...ids, ...payload };
    this.table(entity).push(row);
    return row;
  }

  async update(entity: EntityName, key: RecordKey, patch: Readonly<Record<string, unknown>>): Promise<EntityRecord> {
    this.calls.push({ op: 'update', entity, arg: { key, patch } });
    const rows = this.table(entity);
    const index = rows.findIndex(this.matches(entity, key));
    if (index < 0) throw new AppError('NOT_FOUND', 'not found');
    const updated = { ...(rows[index] as EntityRecord), ...patch };
    rows[index] = updated;
    return updated;
  }

  async remove(entity: EntityName, key: RecordKey): Promise<void> {
    this.calls.push({ op: 'remove', entity, arg: key });
    const rows = this.table(entity);
    const index = rows.findIndex(this.matches(entity, key));
    if (index < 0) throw new AppError('NOT_FOUND', 'not found');
    rows.splice(index, 1);
  }
}

export function makeSession(role: RoleName, overrides: Partial<Session> = {}): Session {
  const user: UserSummary = { user_id: 1, full_name: 'Test User', email: 'test@axs.local', employee_no: 'E-1', role_id: 1 };
  return { token: 'token-1', expiresAt: '2999-01-01T00:00:00.000Z', user, role, ...overrides };
}

export class FakeAuthGateway implements AuthGateway {
  loginCalls: Array<{ email: string; password: string }> = [];
  failLoginWith: Error | null = null;
  currentUserError: Error | null = null;
  role: RoleName = 'admin';

  async login(email: string, password: string): Promise<Session> {
    this.loginCalls.push({ email, password });
    if (this.failLoginWith) throw this.failLoginWith;
    return makeSession(this.role);
  }

  async currentUser() {
    if (this.currentUserError) throw this.currentUserError;
    const session = makeSession(this.role);
    return { user: session.user, role: this.role };
  }
}

export class FakeScanGateway implements ScanGateway {
  readonly inputs: ScanInput[] = [];
  async record(input: ScanInput): Promise<ScanResult> {
    this.inputs.push(input);
    return { event: { scan_id: 1, scanned_code: input.scannedCode }, item: null, location: null, stockLevels: [] };
  }
}

export class FakeNotificationGateway implements NotificationGateway {
  readonly read: number[] = [];
  items: NotificationView[] = [];
  fail = false;
  async listMine(options: { unreadOnly?: boolean; limit?: number; offset?: number } = {}): Promise<Page<NotificationView>> {
    if (this.fail) throw new AppError('NETWORK_ERROR', 'offline');
    const items = this.items.filter((n) => !options.unreadOnly || n.read_at === null);
    return { items, total: items.length, limit: options.limit ?? 25, offset: options.offset ?? 0 };
  }
  async markRead(id: number): Promise<void> {
    this.read.push(id);
  }
}

export interface TestApp {
  readonly useCases: AppUseCases;
  readonly repo: FakeEntityRepository;
  readonly auth: FakeAuthGateway;
  readonly scans: FakeScanGateway;
  readonly notifications: FakeNotificationGateway;
  readonly storage: MemorySessionStorage;
  readonly store: SessionStore;
}

/** The real use cases wired to fakes, optionally already signed in with `role`. */
export function createTestApp(role: RoleName | null = 'admin'): TestApp {
  const repo = new FakeEntityRepository();
  const auth = new FakeAuthGateway();
  const scans = new FakeScanGateway();
  const notifications = new FakeNotificationGateway();
  const storage = new MemorySessionStorage();
  const store = new SessionStore();
  if (role) {
    auth.role = role;
    store.set(makeSession(role));
  }
  const useCases = createUseCases({ entities: repo, auth, scans, notifications, sessionStorage: storage, sessionStore: store });
  return { useCases, repo, auth, scans, notifications, storage, store };
}
