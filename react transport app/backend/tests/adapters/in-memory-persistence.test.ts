import { describe, expect, it } from 'vitest';
import { createInMemoryPersistence } from '../../src/adapters/outbound/persistence/in-memory/create-in-memory-persistence';

const warehouse = (code: string, city: string | null = null) => ({ code, name: `Warehouse ${code}`, address: null, city, country: null, status: 'active' as const });

describe('in-memory repositories', () => {
  it('assigns ids, finds, updates and deletes without sharing object references', async () => {
    const { repositories } = createInMemoryPersistence();
    const created = await repositories.warehouses.insert(warehouse('A'));
    expect(created.warehouse_id).toBe(1);
    created.name = 'mutated outside';
    expect((await repositories.warehouses.findById(1))?.name).toBe('Warehouse A');
    await repositories.warehouses.update({ ...created, name: 'Renamed' });
    expect((await repositories.warehouses.findById(1))?.name).toBe('Renamed');
    await repositories.warehouses.deleteById(1);
    expect(await repositories.warehouses.findById(1)).toBeNull();
    expect((await repositories.warehouses.insert(warehouse('B'))).warehouse_id).toBe(2); // ids are never reused
  });

  it('filters with equality, IN lists and null, searches, sorts and pages', async () => {
    const { repositories: r } = createInMemoryPersistence();
    for (const [code, city] of [['C', 'Zwolle'], ['A', 'Arnhem'], ['B', null], ['D', 'Arnhem']] as const) {
      await r.warehouses.insert(warehouse(code, city));
    }
    expect((await r.warehouses.findMany({ where: { city: 'Arnhem' } })).map((w) => w.code)).toEqual(['A', 'D']);
    expect((await r.warehouses.findMany({ where: { code: ['A', 'C'] } })).map((w) => w.code)).toEqual(['C', 'A']);
    expect((await r.warehouses.findMany({ where: { code: [] } }))).toEqual([]);
    expect((await r.warehouses.findMany({ where: { city: null } })).map((w) => w.code)).toEqual(['B']);
    expect((await r.warehouses.findMany({ search: { term: 'WAREHOUSE d', fields: ['name'] } })).map((w) => w.code)).toEqual(['D']);
    expect((await r.warehouses.findMany({ orderBy: { field: 'code', direction: 'desc' }, limit: 2, offset: 1 })).map((w) => w.code)).toEqual(['C', 'B']);
    expect((await r.warehouses.findMany({ orderBy: { field: 'city' } })).map((w) => w.city)).toEqual(['Arnhem', 'Arnhem', 'Zwolle', null]);
    expect(await r.warehouses.count({ where: { city: 'Arnhem' } })).toBe(2);
    expect((await r.warehouses.findOne({ code: 'C' }))?.city).toBe('Zwolle');
    expect(await r.warehouses.deleteWhere({ city: 'Arnhem' })).toBe(2);
    expect(await r.warehouses.count()).toBe(2);
  });

  it('stores link rows by composite key', async () => {
    const { repositories: r } = createInMemoryPersistence();
    await r['user-warehouses'].save({ user_id: 1, warehouse_id: 1, is_primary: false });
    await r['user-warehouses'].save({ user_id: 1, warehouse_id: 1, is_primary: true });
    await r['user-warehouses'].save({ user_id: 1, warehouse_id: 2, is_primary: false });
    expect(await r['user-warehouses'].count()).toBe(2);
    expect((await r['user-warehouses'].findOne({ user_id: 1, warehouse_id: 1 }))?.is_primary).toBe(true);
    expect(await r['user-warehouses'].deleteWhere({ user_id: 1 })).toBe(2);
  });
});

describe('in-memory unit of work', () => {
  it('commits on success and rolls every table back on failure', async () => {
    const { repositories: r, unitOfWork } = createInMemoryPersistence();
    await unitOfWork.run(async () => {
      await r.warehouses.insert(warehouse('KEEP'));
    });
    await expect(unitOfWork.run(async () => {
      await r.warehouses.insert(warehouse('LOSE'));
      await r.suppliers.insert({ name: 'S', contact_name: null, email: null, phone: null });
      throw new Error('boom');
    })).rejects.toThrow('boom');
    expect((await r.warehouses.findMany()).map((w) => w.code)).toEqual(['KEEP']);
    expect(await r.suppliers.count()).toBe(0);
    expect((await r.warehouses.insert(warehouse('NEXT'))).warehouse_id).toBe(2); // sequence rolled back too
  });

  it('runs units of work one at a time and lets nested calls join the outer one', async () => {
    const { repositories: r, unitOfWork } = createInMemoryPersistence();
    const order: string[] = [];
    const slow = unitOfWork.run(async () => {
      order.push('a:start');
      await new Promise((resolve) => setTimeout(resolve, 20));
      order.push('a:end');
    });
    const fast = unitOfWork.run(async () => {
      order.push('b');
    });
    await Promise.all([slow, fast]);
    expect(order).toEqual(['a:start', 'a:end', 'b']);

    await expect(unitOfWork.run(async () => {
      await unitOfWork.run(async () => { await r.warehouses.insert(warehouse('INNER')); });
      throw new Error('outer fails');
    })).rejects.toThrow('outer fails');
    expect(await r.warehouses.count()).toBe(0);
  });
});
