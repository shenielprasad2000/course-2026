import { type EntityName, surrogateId } from '../../../domain/shared/entity';
import { ConflictError } from '../../../domain/shared/errors';
import type { AnyReadRepository } from '../../ports/outbound/repository.port';
import type { RepositoryMap } from '../../ports/outbound/repositories';
import type { DependencyIndex } from './dependency-index';

export interface PlannedDeletion {
  readonly entity: EntityName;
  readonly where: Record<string, unknown>;
}

/**
 * Works out which rows must go together with a deleted row (ON DELETE CASCADE) and refuses
 * the deletion when other rows still depend on it (ON DELETE RESTRICT). Children come first.
 */
export async function planDeletion(
  entity: EntityName,
  label: string,
  id: number,
  repositories: RepositoryMap,
  index: DependencyIndex,
  plan: PlannedDeletion[] = [],
): Promise<PlannedDeletion[]> {
  for (const dependent of index.dependentsOf(entity)) {
    const repo = repositories[dependent.descriptor.name] as unknown as AnyReadRepository;
    const where = { [dependent.field]: id };
    const count = await repo.count({ where });
    if (count === 0) continue;
    if (dependent.onDelete === 'restrict') {
      throw new ConflictError(
        `Cannot delete ${label.toLowerCase()} ${id}: ${count} ${dependent.descriptor.label.toLowerCase()} record(s) still reference it`,
      );
    }
    if (dependent.descriptor.idFields.length === 1) {
      const rows = await repo.findMany({ where });
      for (const row of rows) {
        await planDeletion(dependent.descriptor.name, dependent.descriptor.label, surrogateId(dependent.descriptor, row), repositories, index, plan);
      }
    }
    plan.push({ entity: dependent.descriptor.name, where });
  }
  return plan;
}
