import { AppError, ValidationFailed } from '../../domain';
import type { RestoreSession, SignIn, SignOut } from '../ports/inbound/use-cases';
import type { AuthGateway } from '../ports/outbound/auth-gateway.port';
import type { SessionStorage } from '../ports/outbound/session-storage.port';
import type { SessionStore } from '../session/session-store';

export class SignInUseCase implements SignIn {
  constructor(private readonly auth: AuthGateway, private readonly storage: SessionStorage, private readonly store: SessionStore) {}

  async execute({ email, password }: Parameters<SignIn['execute']>[0]) {
    const issues = [];
    if (email.trim() === '') issues.push({ field: 'email', message: 'is required' });
    if (password === '') issues.push({ field: 'password', message: 'is required' });
    if (issues.length > 0) throw new ValidationFailed(issues);

    const session = await this.auth.login(email.trim(), password);
    await this.storage.save(session);
    this.store.set(session);
    return session;
  }
}

export class SignOutUseCase implements SignOut {
  constructor(private readonly storage: SessionStorage, private readonly store: SessionStore) {}

  async execute(): Promise<void> {
    this.store.set(null);
    await this.storage.clear();
  }
}

/**
 * Called once at start-up: reloads the stored session and checks it with the server. An expired
 * or rejected token signs the user out; a network failure keeps them signed in.
 */
export class RestoreSessionUseCase implements RestoreSession {
  constructor(
    private readonly auth: AuthGateway,
    private readonly storage: SessionStorage,
    private readonly store: SessionStore,
    private readonly now: () => number = Date.now,
  ) {}

  async execute() {
    const stored = await this.storage.load();
    if (!stored || Date.parse(stored.expiresAt) <= this.now()) {
      if (stored) await this.storage.clear();
      return null;
    }
    this.store.set(stored);
    try {
      const { user, role } = await this.auth.currentUser();
      const refreshed = { ...stored, user, role };
      this.store.set(refreshed);
      return refreshed;
    } catch (error) {
      if (error instanceof AppError && error.code === 'UNAUTHENTICATED') {
        this.store.set(null);
        await this.storage.clear();
        return null;
      }
      return stored;
    }
  }
}
