import { ROLE_NAMES, type RoleName } from '../../../domain/entities';
import { normalizeEmail } from '../../../domain/shared/value-objects/email';
import { assertPasswordPolicy } from '../../../domain/shared/value-objects/password-policy';
import type { RepositoryMap } from '../../ports/outbound/repositories';
import type { Clock, PasswordHasher } from '../../ports/outbound/services.ports';
import type { UnitOfWork } from '../../ports/outbound/unit-of-work.port';

export interface EnsureBaseDataInput {
  readonly adminEmail?: string;
  readonly adminPassword?: string;
  readonly adminEmployeeNo?: string;
  readonly adminFullName?: string;
}

export interface EnsureBaseDataResult {
  readonly rolesCreated: RoleName[];
  readonly adminCreated: boolean;
  /** False when no admin account exists afterwards (nobody could sign in). */
  readonly hasAdmin: boolean;
}

const ROLE_DESCRIPTIONS: Record<RoleName, string> = {
  warehouse_staff: 'Warehouse floor staff: receive, count, move and look up stock',
  driver: 'Delivers outbound orders and records dispatches',
  supervisor: 'Oversees warehouse operations and handles alerts',
  admin: 'System administrator with full access',
};

/** Startup task: the four fixed roles must exist, and there should be someone who can sign in. */
export class EnsureBaseData {
  constructor(
    private readonly repositories: RepositoryMap,
    private readonly unitOfWork: UnitOfWork,
    private readonly hasher: PasswordHasher,
    private readonly clock: Clock,
  ) {}

  execute(input: EnsureBaseDataInput = {}): Promise<EnsureBaseDataResult> {
    return this.unitOfWork.run(async () => {
      const { roles, users } = this.repositories;
      const rolesCreated: RoleName[] = [];
      for (const name of ROLE_NAMES) {
        if (!(await roles.findOne({ name }))) {
          await roles.insert({ name, description: ROLE_DESCRIPTIONS[name] });
          rolesCreated.push(name);
        }
      }
      const adminRole = await roles.findOne({ name: 'admin' });
      if (!adminRole) throw new Error('admin role is missing');

      let adminCreated = false;
      const email = input.adminEmail ? normalizeEmail(input.adminEmail) : undefined;
      if (email && input.adminPassword && !(await users.findOne({ email }))) {
        assertPasswordPolicy(input.adminPassword);
        await users.insert({
          role_id: adminRole.role_id,
          employee_no: input.adminEmployeeNo ?? 'ADMIN-001',
          full_name: input.adminFullName ?? 'System Administrator',
          email,
          phone: null,
          password_hash: await this.hasher.hash(input.adminPassword),
          status: 'active',
          last_login_at: null,
          created_at: this.clock.now(),
        });
        adminCreated = true;
      }
      const hasAdmin = (await users.count({ where: { role_id: adminRole.role_id, status: 'active' } })) > 0;
      return { rolesCreated, adminCreated, hasAdmin };
    });
  }
}
