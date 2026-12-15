import type { SessionStorage } from '../../../application';
import type { Session } from '../../../domain';

/** Non-persistent storage: used on platforms without secure storage and in tests. */
export class MemorySessionStorage implements SessionStorage {
  private session: Session | null = null;
  async load(): Promise<Session | null> {
    return this.session;
  }
  async save(session: Session): Promise<void> {
    this.session = session;
  }
  async clear(): Promise<void> {
    this.session = null;
  }
}
