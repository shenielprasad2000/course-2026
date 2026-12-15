import type { RoleName } from '../../domain/entities';
import type { EntityName } from '../../domain/shared/entity';
import { type Action, can } from '../../domain/rules/authorization.policy';
import { ForbiddenError } from '../../domain/shared/errors';

/** The authenticated user on whose behalf a use case runs. */
export interface Actor {
  readonly userId: number;
  readonly role: RoleName;
}

export function assertCan(actor: Actor, resource: EntityName, action: Action): void {
  if (!can(actor.role, resource, action)) {
    throw new ForbiddenError(`Role '${actor.role}' is not allowed to ${action} ${resource}`);
  }
}
