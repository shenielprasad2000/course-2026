import { describe, expect, it } from 'vitest';
import { AppError, ENTITIES, type EntityName, Forbidden, ValidationFailed, recordKey } from '../../src/domain';
import { ALL_ENTITIES, sampleValues } from '../helpers/samples';
import { createTestApp } from '../helpers/fakes';

const pick = (mutability: string) => ALL_ENTITIES.filter((m) => m.mutability === mutability).map((m) => [m.name] as const);
const names = ALL_ENTITIES.map((m) => [m.name] as const);

describe('generic CRUD use cases, one pass per ERD entity', () => {
  it.each(names)('%s: list and get go through the repository port', async (name) => {
    const { useCases, repo } = createTestApp('admin');
    const meta = ENTITIES[name];
    const row = await repo.create(name, Object.fromEntries([...meta.idFields, ...meta.fields.map((f) => f.name)].map((f) => [f, 1])));
    const page = await useCases.listEntities.execute({ entity: name, query: { limit: 10 } });
    expect(page.total).toBe(1);
    expect(await useCases.getEntity.execute({ entity: name, key: recordKey(meta, row) })).toEqual(row);
  });

  it.each(pick('full'))('%s: create, update and delete', async (name) => {
    const { useCases, repo } = createTestApp('admin');
    const meta = ENTITIES[name];
    const created = await useCases.createEntity.execute({ entity: name, values: sampleValues(meta) });
    const key = recordKey(meta, created);
    expect(repo.calls.some((c) => c.op === 'create' && c.entity === name)).toBe(true);

    const editable = meta.fields.find((f) => !f.readOnly && !f.immutable && !f.references && ['string', 'decimal', 'int', 'enum'].includes(f.kind));
    if (editable) {
      const next = editable.kind === 'enum'
        ? (editable.values ?? []).find((v) => v !== created[editable.name]) ?? ''
        : editable.kind === 'string' ? (editable.format === 'email' ? 'other@axs.test' : 'changed') : String(Number(created[editable.name] ?? 0) + 1);
      const updated = await useCases.updateEntity.execute({ entity: name, key, values: { [editable.name]: next }, initial: created });
      expect(updated[editable.name]).not.toBe(created[editable.name]);
    }

    await useCases.deleteEntity.execute({ entity: name, key });
    await expect(useCases.getEntity.execute({ entity: name, key })).rejects.toBeInstanceOf(AppError);
  });

  it.each(pick('full'))('%s: an invalid create is rejected before the API is called', async (name) => {
    const { useCases, repo } = createTestApp('admin');
    if (Object.keys(sampleValues(ENTITIES[name])).length === 0) return;
    await expect(useCases.createEntity.execute({ entity: name, values: {} })).rejects.toBeInstanceOf(ValidationFailed);
    expect(repo.calls.filter((c) => c.op === 'create')).toHaveLength(0);
  });

  it.each(pick('append_only'))('%s: can be created but never edited or deleted', async (name) => {
    const { useCases } = createTestApp('admin');
    const created = await useCases.createEntity.execute({ entity: name, values: sampleValues(ENTITIES[name]) });
    const key = recordKey(ENTITIES[name], created);
    await expect(useCases.updateEntity.execute({ entity: name, key, values: {}, initial: created })).rejects.toThrow(/cannot be edited/);
    await expect(useCases.deleteEntity.execute({ entity: name, key })).rejects.toThrow(/cannot be deleted/);
  });

  it.each(pick('derived'))('%s: is read only (changed by movements, never directly)', async (name) => {
    const { useCases } = createTestApp('admin');
    await expect(useCases.createEntity.execute({ entity: name, values: {} })).rejects.toThrow(/maintained by the system/);
    await expect(useCases.updateEntity.execute({ entity: name, key: '1', values: {}, initial: {} })).rejects.toThrow(/cannot be edited/);
    await expect(useCases.deleteEntity.execute({ entity: name, key: '1' })).rejects.toThrow(/cannot be deleted/);
  });

  it('skips the network call when an update changes nothing', async () => {
    const { useCases, repo } = createTestApp('admin');
    const created = await useCases.createEntity.execute({ entity: 'warehouses', values: { code: 'WH1', name: 'Main' } });
    const before = repo.calls.length;
    await useCases.updateEntity.execute({ entity: 'warehouses', key: recordKey(ENTITIES.warehouses, created), values: { name: 'Main' }, initial: created });
    expect(repo.calls.length).toBe(before);
  });

  it('handles link-table rows with composite keys', async () => {
    const { useCases } = createTestApp('admin');
    const link = await useCases.createEntity.execute({ entity: 'user-warehouses', values: { user_id: '3', warehouse_id: '7', is_primary: true } });
    expect(recordKey(ENTITIES['user-warehouses'], link)).toBe('3/7');
    const updated = await useCases.updateEntity.execute({ entity: 'user-warehouses', key: '3/7', values: { is_primary: false }, initial: link });
    expect(updated['is_primary']).toBe(false);
  });
});

describe('access control in the use cases', () => {
  it('refuses every call when signed out', async () => {
    const { useCases } = createTestApp(null);
    await expect(useCases.listEntities.execute({ entity: 'items' })).rejects.toMatchObject({ code: 'UNAUTHENTICATED' });
  });

  it.each([
    ['driver', 'create', 'warehouses'],
    ['warehouse_staff', 'create', 'items'],
    ['supervisor', 'create', 'users'],
    ['driver', 'list', 'inbound-shipments'],
  ] as const)('%s cannot %s on %s', async (role, action, entity: EntityName) => {
    const { useCases, repo } = createTestApp(role);
    const attempt = action === 'list'
      ? useCases.listEntities.execute({ entity })
      : useCases.createEntity.execute({ entity, values: sampleValues(ENTITIES[entity]) });
    await expect(attempt).rejects.toBeInstanceOf(Forbidden);
    expect(repo.calls).toHaveLength(0);
  });
});
