import { type Action, type EntityName, Forbidden, type Session, Unauthenticated, can } from '../../domain';
import type { SessionStore } from '../session/session-store';

/** The signed-in session, or an `Unauthenticated` error. */
export function requireSession(store: SessionStore): Session {
  const session = store.current();
  if (!session) throw new Unauthenticated();
  return session;
}

/** Throws unless the signed-in role may perform `action` on `entity`. */
export function requireAccess(store: SessionStore, entity: EntityName, action: Action): Session {
  const session = requireSession(store);
  if (!can(session.role, entity, action)) throw new Forbidden(`Your role (${session.role}) cannot ${action} ${entity}`);
  return session;
}
