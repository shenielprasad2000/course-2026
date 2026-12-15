import type { RoleName, Session, UserSummary } from '../../../domain';

export interface AuthGateway {
  login(email: string, password: string): Promise<Session>;
  /** Asks the server who the stored token belongs to (also proves the token is still valid). */
  currentUser(): Promise<{ user: UserSummary; role: RoleName }>;
}
