import type { Actor } from '../../security/actor';
import type { Page, UseCase } from './use-case';

export interface ListInput {
  readonly actor: Actor;
  /** Free-text search over the entity's searchable columns. */
  readonly q?: string;
  /** Raw column filters (strings from a query string are fine; the domain coerces them). */
  readonly filters?: Readonly<Record<string, unknown>>;
  readonly limit?: number;
  readonly offset?: number;
  readonly sort?: string;
  readonly order?: 'asc' | 'desc';
}

export type CreateEntityUseCase<E> = UseCase<{ actor: Actor; data: unknown }, E>;
export type GetEntityUseCase<E> = UseCase<{ actor: Actor; id: number }, E>;
export type ListEntitiesUseCase<E> = UseCase<ListInput, Page<E>>;
export type UpdateEntityUseCase<E> = UseCase<{ actor: Actor; id: number; patch: unknown }, E>;
export type DeleteEntityUseCase = UseCase<{ actor: Actor; id: number }, void>;

/** The inbound ports exposed for one entity. Which ones exist depends on its mutability. */
export interface EntityUseCases<E = object> {
  readonly get: GetEntityUseCase<E>;
  readonly list: ListEntitiesUseCase<E>;
  readonly create?: CreateEntityUseCase<E>;
  readonly update?: UpdateEntityUseCase<E>;
  readonly delete?: DeleteEntityUseCase;
}
