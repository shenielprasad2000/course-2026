import type { User, UserProps } from '../../../domain/entities';
import { ValidationError } from '../../../domain/shared/errors';
import { assertPasswordPolicy } from '../../../domain/shared/value-objects/password-policy';
import type { CreateUserUseCase, UpdateUserUseCase } from '../../ports/inbound/app-use-cases';
import type { PasswordHasher } from '../../ports/outbound/services.ports';
import { assertCan } from '../../security/actor';
import type { EntityService } from '../crud/entity-service';

function asObject(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new ValidationError('Request body must be a JSON object', [{ field: '(body)', message: 'must be an object' }]);
  }
  return value as Record<string, unknown>;
}

/** Creates a user from a plain-text password; only the hash is ever stored. */
export class CreateUser implements CreateUserUseCase {
  constructor(
    private readonly users: EntityService<User, UserProps>,
    private readonly hasher: PasswordHasher,
  ) {}

  async execute({ actor, data }: Parameters<CreateUserUseCase['execute']>[0]): Promise<User> {
    assertCan(actor, 'users', 'create');
    const { password, ...rest } = asObject(data);
    if (password === undefined) throw ValidationError.single('password', 'is required');
    assertPasswordPolicy(password);
    return this.users.create(actor, rest, { password_hash: await this.hasher.hash(password) });
  }
}

export class UpdateUser implements UpdateUserUseCase {
  constructor(
    private readonly users: EntityService<User, UserProps>,
    private readonly hasher: PasswordHasher,
  ) {}

  async execute({ actor, id, patch }: Parameters<UpdateUserUseCase['execute']>[0]): Promise<User> {
    assertCan(actor, 'users', 'update');
    const { password, ...rest } = asObject(patch);
    if (password === undefined) return this.users.update(actor, id, rest);
    assertPasswordPolicy(password);
    return this.users.update(actor, id, rest, { password_hash: await this.hasher.hash(password) });
  }
}
