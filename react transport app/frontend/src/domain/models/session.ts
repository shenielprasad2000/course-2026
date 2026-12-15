import type { RoleName } from '../rules/permissions';

export interface UserSummary {
  readonly user_id: number;
  readonly full_name: string;
  readonly email: string;
  readonly employee_no: string;
  readonly role_id: number;
}

export interface Session {
  readonly token: string;
  readonly expiresAt: string;
  readonly user: UserSummary;
  readonly role: RoleName;
}
