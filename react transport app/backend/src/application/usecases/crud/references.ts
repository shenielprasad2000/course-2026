import type { AnyDescriptor, Reference } from '../../../domain/shared/entity';
import { ValidationError } from '../../../domain/shared/errors';
import type { AnyRepository } from '../../ports/outbound/repository.port';
import type { RepositoryMap } from '../../ports/outbound/repositories';

/** Verifies that every foreign key in `props` points at an existing row. */
export async function assertReferencesExist(
  descriptor: AnyDescriptor,
  props: Record<string, unknown>,
  previous: Record<string, unknown> | null,
  repositories: RepositoryMap,
): Promise<void> {
  const references = descriptor.references as Record<string, Reference | undefined>;
  const issues: { field: string; message: string }[] = [];
  for (const [field, ref] of Object.entries(references)) {
    if (!ref) continue;
    const value = props[field];
    if (value === null || value === undefined) continue;
    if (previous && previous[field] === value) continue;
    const repo = repositories[ref.entity] as unknown as AnyRepository;
    if (!(await repo.findById(value))) {
      issues.push({ field, message: `references ${ref.entity} ${String(value)}, which does not exist` });
    }
  }
  if (issues.length > 0) {
    throw new ValidationError(`Validation failed: ${issues.map((i) => `${i.field} ${i.message}`).join('; ')}`, issues);
  }
}
