import { type UserWarehouse, userWarehouseDescriptor } from '../../../domain/entities';
import { coerceFilters } from '../../../domain/shared/entity';
import { ConflictError, NotFoundError } from '../../../domain/shared/errors';
import { applyPatch, buildProps } from '../../../domain/shared/schema';
import type {
  AssignUserWarehouseUseCase, ListUserWarehousesUseCase, UnassignUserWarehouseUseCase, UpdateUserWarehouseUseCase,
} from '../../ports/inbound/app-use-cases';
import type { Page } from '../../ports/inbound/use-case';
import type { RepositoryMap } from '../../ports/outbound/repositories';
import type { Clock } from '../../ports/outbound/services.ports';
import type { UnitOfWork } from '../../ports/outbound/unit-of-work.port';
import { assertCan } from '../../security/actor';
import { assertReferencesExist } from '../crud/references';
import { pageParams } from '../params';

interface Deps {
  readonly repositories: RepositoryMap;
  readonly unitOfWork: UnitOfWork;
  readonly clock: Clock;
}

/** A user has at most one primary warehouse: promoting one demotes the others. */
async function demoteOtherPrimaries(repos: RepositoryMap, keep: UserWarehouse): Promise<void> {
  if (!keep.is_primary) return;
  const rows = await repos['user-warehouses'].findMany({ where: { user_id: keep.user_id } });
  for (const row of rows) {
    if (row.warehouse_id !== keep.warehouse_id && row.is_primary) {
      await repos['user-warehouses'].save({ ...row, is_primary: false });
    }
  }
}

export class ListUserWarehouses implements ListUserWarehousesUseCase {
  constructor(private readonly deps: Deps) {}

  async execute({ actor, filters = {}, limit, offset }: Parameters<ListUserWarehousesUseCase['execute']>[0]): Promise<Page<UserWarehouse>> {
    assertCan(actor, 'user-warehouses', 'read');
    const where = coerceFilters(userWarehouseDescriptor, filters) as Partial<UserWarehouse>;
    const page = pageParams(limit, offset);
    const repo = this.deps.repositories['user-warehouses'];
    const [items, total] = await Promise.all([
      repo.findMany({ where, ...page, orderBy: { field: 'user_id' } }),
      repo.count({ where }),
    ]);
    return { items, total, ...page };
  }
}

export class AssignUserWarehouse implements AssignUserWarehouseUseCase {
  constructor(private readonly deps: Deps) {}

  async execute({ actor, data }: Parameters<AssignUserWarehouseUseCase['execute']>[0]): Promise<UserWarehouse> {
    assertCan(actor, 'user-warehouses', 'create');
    const { repositories: repos, clock } = this.deps;
    return this.deps.unitOfWork.run(async () => {
      const props = buildProps(userWarehouseDescriptor.schema, data, { now: clock.now() });
      await assertReferencesExist(userWarehouseDescriptor, { ...props }, null, repos);
      const existing = await repos['user-warehouses'].findOne({ user_id: props.user_id, warehouse_id: props.warehouse_id });
      if (existing) throw new ConflictError('This user is already assigned to that warehouse');
      const saved = await repos['user-warehouses'].save(props);
      await demoteOtherPrimaries(repos, saved);
      return saved;
    });
  }
}

export class UpdateUserWarehouse implements UpdateUserWarehouseUseCase {
  constructor(private readonly deps: Deps) {}

  async execute({ actor, userId, warehouseId, patch }: Parameters<UpdateUserWarehouseUseCase['execute']>[0]): Promise<UserWarehouse> {
    assertCan(actor, 'user-warehouses', 'update');
    const repos = this.deps.repositories;
    return this.deps.unitOfWork.run(async () => {
      const current = await repos['user-warehouses'].findOne({ user_id: userId, warehouse_id: warehouseId });
      if (!current) throw new NotFoundError('User warehouse assignment', `${userId}/${warehouseId}`);
      const next = applyPatch(userWarehouseDescriptor.schema, current, patch);
      const saved = await repos['user-warehouses'].save(next);
      await demoteOtherPrimaries(repos, saved);
      return saved;
    });
  }
}

export class UnassignUserWarehouse implements UnassignUserWarehouseUseCase {
  constructor(private readonly deps: Deps) {}

  async execute({ actor, userId, warehouseId }: Parameters<UnassignUserWarehouseUseCase['execute']>[0]): Promise<void> {
    assertCan(actor, 'user-warehouses', 'delete');
    const repos = this.deps.repositories;
    return this.deps.unitOfWork.run(async () => {
      const removed = await repos['user-warehouses'].deleteWhere({ user_id: userId, warehouse_id: warehouseId });
      if (removed === 0) throw new NotFoundError('User warehouse assignment', `${userId}/${warehouseId}`);
    });
  }
}
