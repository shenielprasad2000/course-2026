import { describe, expect, it } from 'vitest';
import {
  ALL_DESCRIPTORS, DESCRIPTORS, inboundShipmentDescriptor, itemThresholdDescriptor, outboundOrderDescriptor,
  outboundOrderLineDescriptor, stockAlertDescriptor, stockCountDescriptor, stockCountLineDescriptor,
  stockLevelDescriptor,
} from '../../src/domain/entities';
import { ENTITY_NAMES, coerceFilters } from '../../src/domain/shared/entity';
import { BusinessRuleError, ValidationError } from '../../src/domain/shared/errors';

const NOW = '2026-02-02T10:00:00.000Z';

describe('ERD coverage', () => {
  it('describes the 24 ERD tables plus the STOCK_RESERVATIONS amendment, each exactly once', () => {
    expect(ALL_DESCRIPTORS).toHaveLength(25);
    expect(ALL_DESCRIPTORS.map((d) => d.name).sort()).toEqual([...ENTITY_NAMES].sort());
  });

  it('only references entities, primary keys and unique columns that exist', () => {
    for (const d of ALL_DESCRIPTORS) {
      const columns = Object.keys(d.schema);
      for (const group of d.unique) for (const column of group) expect(columns, `${d.name}.${column}`).toContain(column);
      for (const [column, ref] of Object.entries(d.references as Record<string, { entity: string }>)) {
        expect(columns, `${d.name}.${column}`).toContain(column);
        expect(ENTITY_NAMES as readonly string[], `${d.name}.${column} -> ${ref.entity}`).toContain(ref.entity);
      }
    }
  });

  it('marks the audit ledgers append-only and the snapshot derived', () => {
    expect(DESCRIPTORS['stock-movements'].mutability).toBe('append_only');
    expect(DESCRIPTORS['scan-events'].mutability).toBe('append_only');
    expect(DESCRIPTORS['stock-levels'].mutability).toBe('derived');
  });

  it('hides password_hash', () => {
    expect(DESCRIPTORS.users.schema.password_hash.hidden).toBe(true);
  });
});

describe('entity invariants', () => {
  it('threshold: min_qty may not exceed max_qty', () => {
    const ok = { item_id: 1, warehouse_id: 1, min_qty: 5, reorder_qty: 10, max_qty: 50 };
    expect(() => itemThresholdDescriptor.invariants?.(ok)).not.toThrow();
    expect(() => itemThresholdDescriptor.invariants?.({ ...ok, min_qty: 60 })).toThrow(BusinessRuleError);
  });

  it('stock level: reserved cannot exceed on hand', () => {
    expect(() => stockLevelDescriptor.invariants?.({ item_id: 1, location_id: 1, qty_on_hand: 1, qty_reserved: 2 })).toThrow(BusinessRuleError);
  });

  it('order line: cannot dispatch more than ordered', () => {
    expect(() => outboundOrderLineDescriptor.invariants?.({ order_id: 1, item_id: 1, qty_ordered: 5, qty_dispatched: 6 })).toThrow(BusinessRuleError);
  });
});

describe('derived columns', () => {
  it('count line variance = counted - expected, null while uncounted', () => {
    const line = { count_id: 1, item_id: 1, location_id: 1, qty_expected: 10, qty_counted: 7, variance: null };
    expect(stockCountLineDescriptor.derive?.(line, null, NOW).variance).toBe(-3);
    expect(stockCountLineDescriptor.derive?.({ ...line, qty_counted: null }, null, NOW).variance).toBeNull();
  });

  it('shipment: starts expected, follows the workflow, stamps received_at', () => {
    const shipment = { supplier_id: 1, warehouse_id: 1, received_by: null, reference_no: 'S', status: 'expected', expected_at: null, received_at: null } as const;
    expect(() => inboundShipmentDescriptor.derive?.({ ...shipment, status: 'received' }, null, NOW)).toThrow(/must start as 'expected'/);
    const receiving = { ...shipment, status: 'receiving' } as const;
    expect(() => inboundShipmentDescriptor.derive?.({ ...shipment, status: 'received' }, shipment, NOW)).toThrow(/cannot move/);
    expect(inboundShipmentDescriptor.derive?.({ ...shipment, status: 'received' }, receiving, NOW)?.received_at).toBe(NOW);
  });

  it('order: stamps dispatched_at and delivered_at', () => {
    const order = { customer_id: 1, warehouse_id: 1, driver_id: null, vehicle_id: null, order_no: 'O', status: 'picking', dispatched_at: null, delivered_at: null } as const;
    const dispatched = outboundOrderDescriptor.derive?.({ ...order, status: 'dispatched' }, order, NOW);
    expect(dispatched?.dispatched_at).toBe(NOW);
    expect(outboundOrderDescriptor.derive?.({ ...order, status: 'delivered' }, { ...order, status: 'dispatched' }, NOW)?.delivered_at).toBe(NOW);
  });

  it('count and alert: stamp closed_at / resolved_at and guard transitions', () => {
    const count = { warehouse_id: 1, started_by: 1, status: 'in_progress', started_at: NOW, closed_at: null } as const;
    expect(stockCountDescriptor.derive?.({ ...count, status: 'closed' }, count, NOW)?.closed_at).toBe(NOW);
    const alert = {
      item_id: 1, warehouse_id: 1, location_id: null, count_line_id: null, acknowledged_by: null,
      alert_type: 'LOW_STOCK', severity: 'warning', status: 'open', message: 'm', resolved_at: null,
    } as const;
    expect(stockAlertDescriptor.derive?.({ ...alert, status: 'resolved' }, alert, NOW)?.resolved_at).toBe(NOW);
    expect(() => stockAlertDescriptor.derive?.({ ...alert, status: 'open' }, { ...alert, status: 'resolved' }, NOW)).toThrow(/final state/);
  });
});

describe('coerceFilters', () => {
  const items = DESCRIPTORS.items;
  it('turns query-string values into typed filters', () => {
    expect(coerceFilters(items, { category_id: '3', status: 'active' })).toEqual({ category_id: 3, status: 'active' });
    expect(coerceFilters(items, { category_id: '3,4' })).toEqual({ category_id: [3, 4] });
    expect(coerceFilters(DESCRIPTORS.locations, { is_active: 'true' })).toEqual({ is_active: true });
  });
  it('rejects unknown columns and bad values', () => {
    expect(() => coerceFilters(items, { nope: '1' })).toThrow(ValidationError);
    expect(() => coerceFilters(items, { category_id: 'x' })).toThrow(/integer/);
    expect(() => coerceFilters(items, { status: 'weird' })).toThrow(/one of/);
  });
});
