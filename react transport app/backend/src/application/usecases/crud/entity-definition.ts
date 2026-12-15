import type { EntityDescriptor } from '../../../domain/shared/entity';
import type { Actor } from '../../security/actor';

export interface HookContext {
  readonly actor: Actor;
  readonly now: string;
}

/**
 * Application-level extension points for an entity. They run inside the unit of work, so
 * anything they write is rolled back together with the main change when something fails.
 */
export interface EntityHooks<E extends P, P extends object> {
  /** Adjust raw client input before validation (e.g. fill in a default that needs a lookup). */
  prepareCreateInput?(input: unknown, ctx: HookContext): Promise<unknown>;
  /** System-decided values merged over the client input (e.g. started_by = acting user). */
  trustedOnCreate?(ctx: HookContext): Partial<P>;
  beforeCreate?(props: P, ctx: HookContext): Promise<P>;
  afterCreate?(entity: E, ctx: HookContext): Promise<void>;
  beforeUpdate?(next: P, previous: E, ctx: HookContext): Promise<P>;
  afterUpdate?(entity: E, previous: E, ctx: HookContext): Promise<void>;
  beforeDelete?(entity: E, ctx: HookContext): Promise<void>;
}

export interface EntityDefinition<E extends P, P extends object> {
  readonly descriptor: EntityDescriptor<E, P>;
  readonly hooks?: EntityHooks<E, P>;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyDefinition = EntityDefinition<any, any>;
