import type { Session } from '../../domain';
import type { SessionPort } from '../ports/inbound/use-cases';

/** In-memory holder of the signed-in session. Plain TypeScript so it works with any UI. */
export class SessionStore implements SessionPort {
  private session: Session | null = null;
  private readonly listeners = new Set<() => void>();

  current(): Session | null {
    return this.session;
  }

  set(session: Session | null): void {
    this.session = session;
    for (const listener of [...this.listeners]) listener();
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  }
}
