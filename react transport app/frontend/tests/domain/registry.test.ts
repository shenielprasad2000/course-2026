import { describe, expect, it } from 'vitest';
import { ENTITIES, ENTITY_NAMES, ROLE_NAMES, can, relationsTo } from '../../src/domain';
import { ALL_ENTITIES } from '../helpers/samples';

describe('entity registry (ERD mirror)', () => {
  it('has one entry per ERD table (24) plus STOCK_RESERVATIONS, keyed by its own name', () => {
    expect(ENTITY_NAMES).toHaveLength(25);
    for (const name of ENTITY_NAMES) expect(ENTITIES[name].name).toBe(name);
  });

  it('only references tables that exist', () => {
    for (const meta of ALL_ENTITIES) {
      for (const field of meta.fields) {
        if (field.references) expect(ENTITY_NAMES, `${meta.name}.${field.name}`).toContain(field.references);
      }
    }
  });

  it('lists every enum with at least one value and never exposes the password hash', () => {
    for (const meta of ALL_ENTITIES) {
      for (const field of meta.fields) {
        if (field.kind === 'enum') expect(field.values?.length).toBeGreaterThan(0);
        expect(field.name).not.toBe('password_hash');
      }
    }
  });

  it('marks audit and derived tables the way the ERD asks', () => {
    expect(ENTITIES['stock-movements'].mutability).toBe('append_only');
    expect(ENTITIES['scan-events'].mutability).toBe('append_only');
    expect(ENTITIES['stock-levels'].mutability).toBe('derived');
    expect(ENTITIES['stock-reservations'].mutability).toBe('derived');
    expect(ALL_ENTITIES.filter((m) => m.mutability === 'derived')).toHaveLength(2);
    expect(ALL_ENTITIES.filter((m) => m.mutability === 'full')).toHaveLength(21);
  });

  it('lists the warehouse and vehicle statuses and keeps in_use for the system', () => {
    const status = (entity: 'warehouses' | 'vehicles') => ENTITIES[entity].fields.find((f) => f.name === 'status');
    expect(status('warehouses')?.values).toEqual(['active', 'inactive']);
    expect(status('vehicles')?.values).toEqual(['available', 'in_use', 'maintenance', 'out_of_service']);
    expect(status('vehicles')?.systemValues).toEqual(['in_use']);
    for (const meta of ALL_ENTITIES) {
      for (const field of meta.fields) {
        for (const value of field.systemValues ?? []) expect(field.values, `${meta.name}.${field.name}`).toContain(value);
      }
    }
  });

  it('links a stock reservation to its order, item and location', () => {
    expect(relationsTo('outbound-orders').map((r) => r.entity)).toContain('stock-reservations');
    expect(relationsTo('items').map((r) => r.entity)).toContain('stock-reservations');
    expect(relationsTo('locations').map((r) => r.entity)).toContain('stock-reservations');
  });

  it('knows the one-to-many relations of an entity', () => {
    const toWarehouses = relationsTo('warehouses').map((r) => r.entity);
    expect(toWarehouses).toEqual(expect.arrayContaining(['storage-zones', 'inbound-shipments', 'outbound-orders', 'stock-counts', 'item-thresholds']));
    expect(relationsTo('items').map((r) => r.entity)).toContain('item-barcodes');
  });
});

describe('permission mirror', () => {
  it('gives admin everything and signed-out users nothing', () => {
    for (const name of ENTITY_NAMES) {
      expect(can('admin', name, 'read')).toBe(true);
      expect(can('admin', name, 'create')).toBe(true);
    }
    expect(can(null, 'items', 'read')).toBe(false);
  });

  it('restricts roles as the server does', () => {
    expect(can('warehouse_staff', 'stock-movements', 'create')).toBe(true);
    expect(can('warehouse_staff', 'warehouses', 'create')).toBe(false);
    expect(can('driver', 'outbound-orders', 'update')).toBe(true);
    expect(can('driver', 'inbound-shipments', 'read')).toBe(false);
    expect(can('supervisor', 'users', 'create')).toBe(false);
    for (const role of ROLE_NAMES.filter((r) => r !== 'admin')) expect(can(role, 'stock-levels', 'update')).toBe(false);
  });

  it('lets every role read the pick list, and nobody but admin touch it directly', () => {
    for (const role of ROLE_NAMES) expect(can(role, 'stock-reservations', 'read')).toBe(true);
    for (const role of ROLE_NAMES.filter((r) => r !== 'admin')) {
      for (const action of ['create', 'update', 'delete'] as const) expect(can(role, 'stock-reservations', action)).toBe(false);
    }
  });
});
