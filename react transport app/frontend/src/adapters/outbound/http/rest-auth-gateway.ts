import type { AuthGateway } from '../../../application';
import type { RoleName, Session, UserSummary } from '../../../domain';
import type { HttpClient } from './http-client';

interface ApiUser extends UserSummary {
  readonly [column: string]: unknown;
}

function toSummary(user: ApiUser): UserSummary {
  return { user_id: user.user_id, full_name: user.full_name, email: user.email, employee_no: user.employee_no, role_id: user.role_id };
}

export class RestAuthGateway implements AuthGateway {
  constructor(private readonly http: HttpClient) {}

  async login(email: string, password: string): Promise<Session> {
    const { data } = await this.http.request<{ token: string; expiresAt: string; user: ApiUser; role: RoleName }>({
      method: 'POST',
      path: '/auth/login',
      body: { email, password },
    });
    return { token: data.token, expiresAt: data.expiresAt, user: toSummary(data.user), role: data.role };
  }

  async currentUser(): Promise<{ user: UserSummary; role: RoleName }> {
    const { data } = await this.http.request<{ user: ApiUser; role: RoleName }>({ method: 'GET', path: '/auth/me' });
    return { user: toSummary(data.user), role: data.role };
  }
}
