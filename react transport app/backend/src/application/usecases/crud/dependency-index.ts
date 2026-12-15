import type { AnyDescriptor, EntityName, Reference } from '../../../domain/shared/entity';

export interface Dependent {
  readonly descriptor: AnyDescriptor;
  readonly field: string;
  readonly onDelete: 'restrict' | 'cascade';
}

/** Reverse lookup of the ERD's foreign keys: "who points at entity X?" */
export class DependencyIndex {
  private readonly byTarget = new Map<EntityName, Dependent[]>();

  constructor(descriptors: ReadonlyArray<AnyDescriptor>) {
    for (const descriptor of descriptors) {
      const references = descriptor.references as Record<string, Reference | undefined>;
      for (const [field, ref] of Object.entries(references)) {
        if (!ref) continue;
        const list = this.byTarget.get(ref.entity) ?? [];
        list.push({ descriptor, field, onDelete: ref.onDelete ?? 'restrict' });
        this.byTarget.set(ref.entity, list);
      }
    }
  }

  dependentsOf(entity: EntityName): ReadonlyArray<Dependent> {
    return this.byTarget.get(entity) ?? [];
  }
}
