import {
  type EntityDescriptor, type EntityName, coerceFilters, toPublic,
} from '../../../domain/shared/entity';
import { BusinessRuleError, ConflictError, NotFoundError, ValidationError } from '../../../domain/shared/errors';
import { applyPatch, buildProps } from '../../../domain/shared/schema';
import type { ListInput } from '../../ports/inbound/crud.ports';
import type { Page } from '../../ports/inbound/use-case';
import type { Clock } from '../../ports/outbound/services.ports';
import type { Query, Repository } from '../../ports/outbound/repository.port';
import type { RepositoryMap } from '../../ports/outbound/repositories';
import type { UnitOfWork } from '../../ports/outbound/unit-of-work.port';
import { type Actor, assertCan } from '../../security/actor';
import type { DependencyIndex } from './dependency-index';
import { planDeletion } from './deletion-planner';
import type { EntityDefinition, HookContext } from './entity-definition';
import { assertReferencesExist } from './references';

export interface EntityServiceDeps {
  readonly repositories: RepositoryMap;
  readonly unitOfWork: UnitOfWork;
  readonly clock: Clock;
  readonly dependencies: DependencyIndex;
}

export const DEFAULT_PAGE_SIZE = 50;
export const MAX_PAGE_SIZE = 200;

/**
 * Applies the rules every ERD table shares: authorisation, schema validation, invariants,
 * foreign-key existence, unique keys, timestamps and delete restrictions. The per-entity
 * knowledge lives in the EntityDefinition, so this class never mentions a concrete entity.
 */
export class EntityService<E extends P, P extends object> {
  private readonly descriptor: EntityDescriptor<E, P>;

  constructor(
    private readonly definition: EntityDefinition<E, P>,
    private readonly deps: EntityServiceDeps,
  ) {
    this.descriptor = definition.descriptor;
  }

  get name(): EntityName {
    return this.descriptor.name;
  }

  private get repo(): Repository<E, keyof E & string> {
    return this.deps.repositories[this.descriptor.name] as unknown as Repository<E, keyof E & string>;
  }

  private get idField(): keyof E & string {
    return this.descriptor.idFields[0] as keyof E & string;
  }

  async get(actor: Actor, id: number): Promise<E> {
    assertCan(actor, this.name, 'read');
    const row = await this.repo.findById(id as E[keyof E & string]);
    if (!row) throw new NotFoundError(this.descriptor.label, id);
    return this.present(row);
  }

  async list(input: ListInput): Promise<Page<E>> {
    assertCan(input.actor, this.name, 'read');
    const where = coerceFilters(this.descriptor, input.filters ?? {}) as Query<E>['where'];
    const search = input.q?.trim() && this.descriptor.searchable?.length
      ? { term: input.q.trim(), fields: this.descriptor.searchable as ReadonlyArray<keyof E & string> }
      : undefined;
    const limit = Math.min(Math.max(input.limit ?? DEFAULT_PAGE_SIZE, 1), MAX_PAGE_SIZE);
    const offset = Math.max(input.offset ?? 0, 0);
    const sortField = input.sort ?? (this.idField as string);
    if (!(sortField in this.descriptor.schema) && sortField !== this.idField) {
      throw ValidationError.single('sort', `'${sortField}' is not a sortable field`);
    }
    const base = { where, search };
    const [items, total] = await Promise.all([
      this.repo.findMany({
        ...base, limit, offset,
        orderBy: { field: sortField as keyof E & string, direction: input.order ?? 'asc' },
      }),
      this.repo.count(base),
    ]);
    return { items: items.map((row) => this.present(row)), total, limit, offset };
  }

  async create(actor: Actor, input: unknown, trusted: Partial<P> = {}): Promise<E> {
    assertCan(actor, this.name, 'create');
    return this.deps.unitOfWork.run(async () => {
      const ctx = this.context(actor);
      const hooks = this.definition.hooks;
      const prepared = hooks?.prepareCreateInput ? await hooks.prepareCreateInput(input, ctx) : input;
      const systemValues = { ...(hooks?.trustedOnCreate?.(ctx) ?? {}), ...trusted };
      let props = buildProps(this.descriptor.schema, prepared, { now: ctx.now }, systemValues);
      if (this.descriptor.derive) props = this.descriptor.derive(props, null, ctx.now);
      this.descriptor.invariants?.(props);
      if (hooks?.beforeCreate) props = await hooks.beforeCreate(props, ctx);
      await assertReferencesExist(this.descriptor, props as Record<string, unknown>, null, this.deps.repositories);
      await this.assertUnique(props, null);
      const row = { ...props, ...this.timestampsFor(ctx.now, true) };
      const saved = await this.repo.insert(row as unknown as Omit<E, keyof E & string>);
      await hooks?.afterCreate?.(saved, ctx);
      return this.present(saved);
    });
  }

  async update(actor: Actor, id: number, patch: unknown, trusted: Partial<P> = {}): Promise<E> {
    assertCan(actor, this.name, 'update');
    this.assertMutable('updated');
    return this.deps.unitOfWork.run(async () => {
      const ctx = this.context(actor);
      const hooks = this.definition.hooks;
      const previous = await this.repo.findById(id as E[keyof E & string]);
      if (!previous) throw new NotFoundError(this.descriptor.label, id);
      let next = applyPatch(this.descriptor.schema, previous as P, patch, trusted);
      if (this.descriptor.derive) next = this.descriptor.derive(next, previous, ctx.now);
      this.descriptor.invariants?.(next);
      if (hooks?.beforeUpdate) next = await hooks.beforeUpdate(next, previous, ctx);
      await assertReferencesExist(
        this.descriptor, next as Record<string, unknown>, previous as Record<string, unknown>, this.deps.repositories,
      );
      await this.assertUnique(next, previous);
      const row = { ...next, ...this.timestampsFor(ctx.now, false) } as unknown as E;
      const saved = await this.repo.update(row);
      await hooks?.afterUpdate?.(saved, previous, ctx);
      return this.present(saved);
    });
  }

  async delete(actor: Actor, id: number): Promise<void> {
    assertCan(actor, this.name, 'delete');
    this.assertMutable('deleted');
    return this.deps.unitOfWork.run(async () => {
      const ctx = this.context(actor);
      const entity = await this.repo.findById(id as E[keyof E & string]);
      if (!entity) throw new NotFoundError(this.descriptor.label, id);
      await this.definition.hooks?.beforeDelete?.(entity, ctx);
      const plan = await planDeletion(
        this.name, this.descriptor.label, id, this.deps.repositories, this.deps.dependencies,
      );
      for (const step of plan) {
        const repo = this.deps.repositories[step.entity] as unknown as {
          deleteWhere(where: Record<string, unknown>): Promise<number>;
        };
        await repo.deleteWhere(step.where);
      }
      await this.repo.deleteById(id as E[keyof E & string]);
    });
  }

  /** Rows leave the service without hidden columns (e.g. password_hash). */
  private present(row: E): E {
    return toPublic(this.descriptor, row) as E;
  }

  private assertMutable(verb: string): void {
    if (this.descriptor.mutability !== 'full') {
      const why = this.descriptor.mutability === 'append_only'
        ? 'is an immutable audit ledger'
        : 'is maintained by the system, not edited directly';
      throw new BusinessRuleError(`${this.descriptor.label} records cannot be ${verb}: this table ${why}`);
    }
  }

  private context(actor: Actor): HookContext {
    return { actor, now: this.deps.clock.now() };
  }

  private timestampsFor(now: string, creating: boolean): Record<string, string> {
    const out: Record<string, string> = {};
    const { created, updated } = this.descriptor.timestamps ?? {};
    if (creating && created) out[created] = now;
    if (updated) out[updated] = now;
    return out;
  }

  private async assertUnique(props: P, previous: E | null): Promise<void> {
    for (const group of this.descriptor.unique) {
      const where: Record<string, unknown> = {};
      for (const column of group) where[column] = (props as Record<string, unknown>)[column];
      if (Object.values(where).some((v) => v === null || v === undefined)) continue;
      const existing = await this.repo.findOne(where as Query<E>['where'] & object);
      const sameRow = existing && previous && existing[this.idField] === previous[this.idField];
      if (existing && !sameRow) {
        const columns = group.join(' + ');
        throw new ConflictError(
          `${this.descriptor.label} with ${columns} ${group.map((c) => `'${String(where[c])}'`).join(' + ')} already exists`,
        );
      }
    }
  }
}
