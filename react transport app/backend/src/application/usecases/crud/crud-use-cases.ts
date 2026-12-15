import type {
  CreateEntityUseCase, DeleteEntityUseCase, EntityUseCases, GetEntityUseCase, ListEntitiesUseCase,
  UpdateEntityUseCase,
} from '../../ports/inbound/crud.ports';
import type { EntityService } from './entity-service';

export class GetEntity<E extends P, P extends object> implements GetEntityUseCase<E> {
  constructor(private readonly service: EntityService<E, P>) {}
  execute({ actor, id }: Parameters<GetEntityUseCase<E>['execute']>[0]): Promise<E> {
    return this.service.get(actor, id);
  }
}

export class ListEntities<E extends P, P extends object> implements ListEntitiesUseCase<E> {
  constructor(private readonly service: EntityService<E, P>) {}
  execute(input: Parameters<ListEntitiesUseCase<E>['execute']>[0]): ReturnType<ListEntitiesUseCase<E>['execute']> {
    return this.service.list(input);
  }
}

export class CreateEntity<E extends P, P extends object> implements CreateEntityUseCase<E> {
  constructor(private readonly service: EntityService<E, P>) {}
  execute({ actor, data }: Parameters<CreateEntityUseCase<E>['execute']>[0]): Promise<E> {
    return this.service.create(actor, data);
  }
}

export class UpdateEntity<E extends P, P extends object> implements UpdateEntityUseCase<E> {
  constructor(private readonly service: EntityService<E, P>) {}
  execute({ actor, id, patch }: Parameters<UpdateEntityUseCase<E>['execute']>[0]): Promise<E> {
    return this.service.update(actor, id, patch);
  }
}

export class DeleteEntity<E extends P, P extends object> implements DeleteEntityUseCase {
  constructor(private readonly service: EntityService<E, P>) {}
  execute({ actor, id }: Parameters<DeleteEntityUseCase['execute']>[0]): Promise<void> {
    return this.service.delete(actor, id);
  }
}

/** Builds the inbound ports an entity exposes, according to its mutability. */
export function buildEntityUseCases<E extends P, P extends object>(
  service: EntityService<E, P>,
  mutability: 'full' | 'append_only' | 'derived',
  overrides: Partial<EntityUseCases<E>> = {},
): EntityUseCases<E> {
  const base: EntityUseCases<E> = {
    get: new GetEntity(service),
    list: new ListEntities(service),
    ...(mutability === 'full'
      ? { create: new CreateEntity(service), update: new UpdateEntity(service), delete: new DeleteEntity(service) }
      : {}),
  };
  return { ...base, ...overrides };
}
