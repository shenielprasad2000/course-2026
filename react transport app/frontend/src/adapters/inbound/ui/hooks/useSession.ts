import { useSyncExternalStore } from 'react';
import { type Action, type EntityName, type Session, can } from '../../../../domain';
import { useUseCases } from '../AppContext';

export function useSession(): Session | null {
  const { session } = useUseCases();
  return useSyncExternalStore(session.subscribe.bind(session), () => session.current());
}

/** Whether the signed-in role may do `action` on `entity` (UI hint only; the API enforces it). */
export function useCan(entity: EntityName, action: Action): boolean {
  return can(useSession()?.role, entity, action);
}
