import { ENTITIES } from '../metadata/entity-registry';
import type { EntityName } from '../metadata/entity-names';
import type { FieldMeta } from '../metadata/types';

export interface Relation {
  /** The entity holding the foreign key. */
  readonly entity: EntityName;
  /** The foreign-key column on that entity. */
  readonly field: FieldMeta;
}

/** ERD one-to-many links seen from the "one" side: which tables point at `target`. */
export function relationsTo(target: EntityName): Relation[] {
  const relations: Relation[] = [];
  for (const meta of Object.values(ENTITIES)) {
    for (const field of meta.fields) {
      if (field.references === target) relations.push({ entity: meta.name, field });
    }
  }
  return relations;
}
