import { describe, expect, it } from 'vitest';
import {
  ENTITIES, type FieldMeta, buildPayload, defaultFormValues, describeRecord, editableFields, formValuesFrom, isLockedValue, isRequired,
  parseField, recordKey, selectableValues,
} from '../../src/domain';
import { ALL_ENTITIES, sampleValues } from '../helpers/samples';

describe('buildPayload (create)', () => {
  it.each(ALL_ENTITIES.filter((m) => m.mutability !== 'derived').map((m) => [m.name]))('%s: sample values pass, empty form reports every required field', (name) => {
    const meta = ENTITIES[name];
    expect(buildPayload(meta, sampleValues(meta), 'create').issues).toEqual([]);
    const required = editableFields(meta, 'create').filter((f) => isRequired(meta, f, 'create')).map((f) => f.name);
    expect(buildPayload(meta, {}, 'create').issues.map((i) => i.field).sort()).toEqual(required.sort());
  });

  it('turns text into typed values and blanks into null / omitted', () => {
    const { payload, issues } = buildPayload(ENTITIES.items, {
      category_id: '4', sku: ' BRK-1 ', name: 'Brake pad', unit_of_measure: 'EA', weight_kg: '1,25', description: '', image_url: '',
    }, 'create');
    expect(issues).toEqual([]);
    expect(payload).toMatchObject({ category_id: 4, sku: 'BRK-1', weight_kg: 1.25, description: null, image_url: null });
    expect(payload).not.toHaveProperty('status'); // the server default applies
  });

  it('never sends fields the server owns', () => {
    const meta = ENTITIES['stock-movements'];
    const { payload } = buildPayload(meta, { ...sampleValues(meta), performed_by: '9' }, 'create');
    expect(payload).not.toHaveProperty('performed_by');
  });

  it('reports bad numbers, enums, emails and lengths per field', () => {
    const { issues } = buildPayload(ENTITIES.users, {
      role_id: '0', employee_no: 'E1', full_name: 'A', email: 'nope', password: 'short', status: 'weird',
    }, 'create');
    const byField = Object.fromEntries(issues.map((i) => [i.field, i.message]));
    expect(byField['role_id']).toMatch(/at least 1/);
    expect(byField['email']).toMatch(/valid email/);
    expect(byField['password']).toMatch(/at least 8/);
    expect(byField['status']).toMatch(/one of/);
  });

  it('keeps qty_expected optional on stock count lines (the server fills it)', () => {
    const { issues, payload } = buildPayload(ENTITIES['stock-count-lines'], { count_id: '1', item_id: '2', location_id: '3' }, 'create');
    expect(issues).toEqual([]);
    expect(payload).not.toHaveProperty('qty_expected');
  });

  it('parses date-times to ISO and rejects nonsense', () => {
    const field = ENTITIES['inbound-shipments'].fields.find((f) => f.name === 'expected_at');
    if (!field) throw new Error('missing field');
    expect(parseField(field, '2026-02-01T10:00:00Z')).toEqual({ ok: true, value: '2026-02-01T10:00:00.000Z' });
    expect(parseField(field, 'tomorrow').ok).toBe(false);
  });
});

describe('buildPayload (update)', () => {
  const warehouse = { warehouse_id: 1, code: 'WH1', name: 'Main', address: 'Road 1', city: null, country: null, status: 'active' };
  const values = formValuesFrom(ENTITIES.warehouses, warehouse);

  it('sends only what changed, and nothing when nothing changed', () => {
    expect(buildPayload(ENTITIES.warehouses, { ...values, name: 'Renamed' }, 'update', warehouse)).toEqual({ payload: { name: 'Renamed' }, issues: [] });
    expect(buildPayload(ENTITIES.warehouses, values, 'update', warehouse).payload).toEqual({});
  });

  it('clears an optional field with null, but refuses to empty a required one', () => {
    expect(buildPayload(ENTITIES.warehouses, { ...values, address: '' }, 'update', warehouse).payload).toEqual({ address: null });
    expect(buildPayload(ENTITIES.warehouses, { ...values, name: '' }, 'update', warehouse).issues[0]?.field).toBe('name');
  });

  it('does not offer immutable columns and keeps the password optional', () => {
    expect(editableFields(ENTITIES['user-warehouses'], 'update').map((f) => f.name)).toEqual(['is_primary']);
    const user = { user_id: 1, role_id: 1, employee_no: 'E1', full_name: 'Ann', email: 'ann@axs.test', phone: null, status: 'active' };
    expect(buildPayload(ENTITIES.users, { ...formValuesFrom(ENTITIES.users, user), password: '' }, 'update', user)).toEqual({ payload: {}, issues: [] });
  });
});

describe('form helpers and keys', () => {
  it('pre-fills server defaults and switches', () => {
    expect(defaultFormValues(ENTITIES.warehouses)).toMatchObject({ status: 'active' });
    expect(defaultFormValues(ENTITIES.locations)).toMatchObject({ is_active: true });
  });

  it('builds composite keys and readable labels', () => {
    expect(recordKey(ENTITIES['user-warehouses'], { user_id: 3, warehouse_id: 7 })).toBe('3/7');
    expect(recordKey(ENTITIES.items, { item_id: 5 })).toBe('5');
    expect(describeRecord(ENTITIES.items, { item_id: 5, name: 'Brake pad', sku: 'BRK-1' })).toBe('Brake pad (BRK-1)');
    expect(describeRecord(ENTITIES['item-thresholds'], { threshold_id: 2 })).toBe('Item threshold #2');
    expect(describeRecord(ENTITIES['stock-levels'], { stock_level_id: 1, item: { name: 'Oil' }, location: { code: 'A-01' } })).toBe('Oil @ A-01');
  });

  it('labels a stock reservation by what is held where', () => {
    const reservation = ENTITIES['stock-reservations'];
    expect(describeRecord(reservation, { reservation_id: 3, quantity: 8, item: { name: 'Brake pad' }, location: { code: 'A-01' } })).toBe('8 × Brake pad @ A-01');
    expect(describeRecord(reservation, { reservation_id: 3, quantity: 2.5, item: { name: 'Oil' }, location: { code: 'B-02' } })).toBe('2.5 × Oil @ B-02');
    expect(describeRecord(reservation, { reservation_id: 3 })).toBe('Stock reservation #3');
  });
});

describe('values only the system assigns (a vehicle that is in_use)', () => {
  const meta = ENTITIES.vehicles;
  const statusOf = (entity: 'warehouses' | 'vehicles'): FieldMeta => {
    const field = ENTITIES[entity].fields.find((f) => f.name === 'status');
    if (!field) throw new Error(`${entity} has no status`);
    return field;
  };
  const vehicle = { vehicle_id: 1, plate_no: 'AX-123-B', vehicle_type: 'Van', capacity_kg: 900, status: 'available' };
  const onTheRoad = { ...vehicle, status: 'in_use' };

  it('offers every status except the one the system assigns', () => {
    expect(selectableValues(statusOf('vehicles'))).toEqual(['available', 'maintenance', 'out_of_service']);
    expect(selectableValues(statusOf('warehouses'))).toEqual(['active', 'inactive']);
    expect(isLockedValue(statusOf('vehicles'), 'in_use')).toBe(true);
    expect(isLockedValue(statusOf('vehicles'), 'available')).toBe(false);
    expect(isLockedValue(statusOf('vehicles'), undefined)).toBe(false);
    expect(isLockedValue(statusOf('warehouses'), 'inactive')).toBe(false);
  });

  it('refuses to create a vehicle that is already in use', () => {
    const { issues } = buildPayload(meta, { ...sampleValues(meta), status: 'in_use' }, 'create');
    expect(issues).toEqual([{ field: 'status', message: "'in_use' is assigned by the system and cannot be set directly" }]);
  });

  it('refuses to set in_use by hand, and to pull a vehicle out of it', () => {
    const toInUse = buildPayload(meta, { ...formValuesFrom(meta, vehicle), status: 'in_use' }, 'update', vehicle);
    expect(toInUse.issues.map((i) => i.field)).toEqual(['status']);
    expect(toInUse.payload).toEqual({});

    const away = buildPayload(meta, { ...formValuesFrom(meta, onTheRoad), status: 'maintenance' }, 'update', onTheRoad);
    expect(away.issues).toHaveLength(1);
    expect(away.issues[0]?.message).toMatch(/cannot be changed while it is 'in_use'/);
  });

  it('lets other columns of an in-use vehicle be edited and leaves its status alone', () => {
    const result = buildPayload(meta, { ...formValuesFrom(meta, onTheRoad), vehicle_type: 'Truck' }, 'update', onTheRoad);
    expect(result).toEqual({ payload: { vehicle_type: 'Truck' }, issues: [] });
  });

  it('still lets a vehicle move between the statuses a person controls', () => {
    const result = buildPayload(meta, { ...formValuesFrom(meta, vehicle), status: 'maintenance' }, 'update', vehicle);
    expect(result).toEqual({ payload: { status: 'maintenance' }, issues: [] });
    expect(buildPayload(meta, { ...sampleValues(meta), status: 'out_of_service' }, 'create').issues).toEqual([]);
  });

  it('accepts only the two warehouse statuses', () => {
    const warehouse = ENTITIES.warehouses;
    expect(buildPayload(warehouse, { ...sampleValues(warehouse), status: 'inactive' }, 'create').issues).toEqual([]);
    expect(buildPayload(warehouse, { ...sampleValues(warehouse), status: 'closed for lunch' }, 'create').issues.map((i) => i.field)).toEqual(['status']);
  });
});
