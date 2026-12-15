import {
  BusinessRuleViolation, ENTITIES, type EntityName, type EntityRecord, ValidationFailed, buildPayload,
} from '../../domain';
import type { CreateEntity, DeleteEntity, GetEntity, ListEntities, UpdateEntity } from '../ports/inbound/use-cases';
import type { EntityRepository } from '../ports/outbound/entity-repository.port';
import type { SessionStore } from '../session/session-store';
import { requireAccess } from './access';

export class ListEntitiesUseCase implements ListEntities {
  constructor(private readonly repo: EntityRepository, private readonly session: SessionStore) {}
  async execute({ entity, query }: Parameters<ListEntities['execute']>[0]) {
    requireAccess(this.session, entity, 'read');
    return this.repo.list(entity, query);
  }
}

export class GetEntityUseCase implements GetEntity {
  constructor(private readonly repo: EntityRepository, private readonly session: SessionStore) {}
  async execute({ entity, key }: Parameters<GetEntity['execute']>[0]) {
    requireAccess(this.session, entity, 'read');
    return this.repo.get(entity, key);
  }
}

export class CreateEntityUseCase implements CreateEntity {
  constructor(private readonly repo: EntityRepository, private readonly session: SessionStore) {}
  async execute({ entity, values }: Parameters<CreateEntity['execute']>[0]): Promise<EntityRecord> {
    requireAccess(this.session, entity, 'create');
    const meta = ENTITIES[entity];
    if (meta.mutability === 'derived') throw new BusinessRuleViolation(`${meta.plural} are maintained by the system and cannot be created`);
    const { payload, issues } = buildPayload(meta, values, 'create');
    if (issues.length > 0) throw new ValidationFailed(issues);
    return this.repo.create(entity, payload);
  }
}

export class UpdateEntityUseCase implements UpdateEntity {
  constructor(private readonly repo: EntityRepository, private readonly session: SessionStore) {}
  async execute({ entity, key, values, initial }: Parameters<UpdateEntity['execute']>[0]): Promise<EntityRecord> {
    requireAccess(this.session, entity, 'update');
    const meta = ENTITIES[entity];
    if (meta.mutability !== 'full') throw new BusinessRuleViolation(`${meta.plural} cannot be edited`);
    const { payload, issues } = buildPayload(meta, values, 'update', initial);
    if (issues.length > 0) throw new ValidationFailed(issues);
    if (Object.keys(payload).length === 0) return initial; // nothing changed: skip the round trip
    return this.repo.update(entity, key, payload);
  }
}

export class DeleteEntityUseCase implements DeleteEntity {
  constructor(private readonly repo: EntityRepository, private readonly session: SessionStore) {}
  async execute({ entity, key }: Parameters<DeleteEntity['execute']>[0]): Promise<void> {
    requireAccess(this.session, entity, 'delete');
    const meta = ENTITIES[entity as EntityName];
    if (meta.mutability !== 'full') throw new BusinessRuleViolation(`${meta.plural} cannot be deleted`);
    await this.repo.remove(entity, key);
  }
}
