import type { Session } from '../../../domain';

/** Where the signed-in session survives an app restart (secure storage on a device). */
export interface SessionStorage {
  load(): Promise<Session | null>;
  save(session: Session): Promise<void>;
  clear(): Promise<void>;
}
