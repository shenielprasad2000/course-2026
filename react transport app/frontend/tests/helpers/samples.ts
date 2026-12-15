import { ENTITIES, type EntityMeta, type FormValues, editableFields, isRequired } from '../../src/domain';

/** Valid form values for every required editable column of an entity. */
export function sampleValues(meta: EntityMeta): FormValues {
  const values: Record<string, string | boolean> = {};
  for (const field of editableFields(meta, 'create')) {
    if (!isRequired(meta, field, 'create')) continue;
    if (field.references) values[field.name] = '1';
    else if (field.kind === 'enum') values[field.name] = field.values?.[0] ?? '';
    else if (field.kind === 'int' || field.kind === 'decimal') values[field.name] = String(Math.max(field.min ?? 1, 1));
    else if (field.kind === 'datetime') values[field.name] = '2026-01-31T14:30:00.000Z';
    else if (field.format === 'email') values[field.name] = 'someone@axs.test';
    else if (field.writeOnly) values[field.name] = 'password123';
    else values[field.name] = `s-${field.name}`.slice(0, field.max ?? 20);
  }
  return values;
}

export const ALL_ENTITIES = Object.values(ENTITIES);
