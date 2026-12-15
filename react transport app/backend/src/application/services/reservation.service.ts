import type { OutboundOrder, OutboundOrderLine, StockReservation } from '../../domain/entities';
import {
  type AllocationCandidate, type Allocation, type StockShortage,
  allocateStock, assertNoShortage, excessReservation, planRelease, remainingToDispatch, splitDispatch,
} from '../../domain/rules/reservation.rules';
import { availableQuantity } from '../../domain/rules/stock.rules';
import { roundQuantity } from '../../domain/shared/value-objects/quantity';
import type { RepositoryMap } from '../ports/outbound/repositories';
import type { Clock } from '../ports/outbound/services.ports';
import type { AlertService } from './alert.service';
import type { LocationDirectory } from './location-directory';

/** The part of an order the reservation rules need. */
export type ReservingOrder = Pick<OutboundOrder, 'order_id' | 'order_no' | 'warehouse_id'>;

interface ItemPlan {
  readonly itemId: number;
  readonly allocations: Allocation[];
}

/**
 * Holds stock back for orders that are being picked. A reservation is one row per
 * (order, item, location) in STOCK_RESERVATIONS, and STOCK_LEVELS.qty_reserved is their sum, so
 * every method that writes one also writes the other. Always called from inside a unit of work:
 * a shortage throws and the order's status change is rolled back with everything else.
 */
export class ReservationService {
  constructor(
    private readonly repositories: RepositoryMap,
    private readonly clock: Clock,
    private readonly directory: LocationDirectory,
    private readonly alerts: AlertService,
  ) {}

  /** Reserves what every line of the order still has to dispatch, or nothing at all. */
  async reserveOrder(order: ReservingOrder): Promise<void> {
    const lines = await this.repositories['outbound-order-lines'].findMany({
      where: { order_id: order.order_id },
      orderBy: { field: 'line_id' },
    });
    const needs = lines.map((line) => ({ itemId: line.item_id, required: remainingToDispatch(line) }));
    await this.apply(order, await this.plan(order, needs));
  }

  /** Makes the reservations of one line match what it still has to dispatch. */
  async syncLine(order: ReservingOrder, line: OutboundOrderLine): Promise<void> {
    const reserved = await this.reservedQuantity(order.order_id, line.item_id);
    const remaining = remainingToDispatch(line);
    if (remaining > reserved) {
      const extra = roundQuantity(remaining - reserved);
      await this.apply(order, await this.plan(order, [{ itemId: line.item_id, required: extra }]));
    } else if (remaining < reserved) {
      await this.trim(order, line.item_id, remaining);
    }
  }

  /** Frees everything the order holds (cancelled, dispatched or removed from picking). */
  async releaseOrder(order: ReservingOrder): Promise<void> {
    const rows = await this.repositories['stock-reservations'].findMany({ where: { order_id: order.order_id } });
    if (rows.length === 0) return;
    const now = this.clock.now();
    for (const row of rows) await this.release(row, row.quantity, now);
    const itemIds = new Set(rows.map((row) => row.item_id));
    for (const itemId of itemIds) await this.alerts.evaluateLowStock(itemId, order.warehouse_id);
  }

  /** Frees the reservations of one item (a line was removed or now points at another item). */
  async releaseLine(order: ReservingOrder, itemId: number): Promise<void> {
    await this.trim(order, itemId, 0);
  }

  /**
   * Frees whatever an item holds beyond `remaining` units, smallest reservations first. Used when
   * a dispatch or an edit reduced what the order still has to ship.
   */
  async trim(order: ReservingOrder, itemId: number, remaining: number): Promise<void> {
    const rows = await this.repositories['stock-reservations'].findMany({
      where: { order_id: order.order_id, item_id: itemId },
    });
    const total = roundQuantity(rows.reduce((sum, row) => sum + row.quantity, 0));
    const excess = excessReservation(total, remaining);
    if (excess <= 0) return;
    const now = this.clock.now();
    const releases = planRelease(
      rows.map((row) => ({ reservationId: row.reservation_id, quantity: row.quantity })),
      excess,
    );
    for (const { reservationId, quantity } of releases) {
      const row = rows.find((r) => r.reservation_id === reservationId);
      if (row) await this.release(row, quantity, now);
    }
    await this.alerts.evaluateLowStock(itemId, order.warehouse_id);
  }

  /**
   * A dispatch for the order uses the units reserved for it at that location first. Shrinks (or
   * removes) the reservation row and returns how many units it covered. It deliberately leaves
   * STOCK_LEVELS alone: the stock movement writes the level once, passing this number to
   * applyDelta so that on hand and reserved drop together.
   */
  async consume(orderId: number, itemId: number, locationId: number, quantity: number): Promise<number> {
    const row = await this.repositories['stock-reservations'].findOne({
      order_id: orderId, item_id: itemId, location_id: locationId,
    });
    if (!row) return 0;
    const { fromReservation } = splitDispatch(quantity, row.quantity);
    if (fromReservation <= 0) return 0;
    const left = roundQuantity(row.quantity - fromReservation);
    if (left > 0) await this.repositories['stock-reservations'].update({ ...row, quantity: left });
    else await this.repositories['stock-reservations'].deleteById(row.reservation_id);
    return fromReservation;
  }

  private async reservedQuantity(orderId: number, itemId: number): Promise<number> {
    const rows = await this.repositories['stock-reservations'].findMany({ where: { order_id: orderId, item_id: itemId } });
    return roundQuantity(rows.reduce((sum, row) => sum + row.quantity, 0));
  }

  /** Where each needed item can be taken from. Throws one error naming every item that falls short. */
  private async plan(
    order: ReservingOrder,
    needs: ReadonlyArray<{ itemId: number; required: number }>,
  ): Promise<ItemPlan[]> {
    const plans: ItemPlan[] = [];
    const shortages: StockShortage[] = [];
    for (const { itemId, required } of needs) {
      if (required <= 0) continue;
      const candidates = await this.candidates(order.warehouse_id, itemId);
      const { allocations, shortfall } = allocateStock(required, candidates);
      if (shortfall > 0) {
        const item = await this.repositories.items.findById(itemId);
        shortages.push({
          sku: item?.sku ?? `item ${itemId}`,
          required,
          available: roundQuantity(required - shortfall),
        });
      } else {
        plans.push({ itemId, allocations });
      }
    }
    assertNoShortage(order.order_no, shortages);
    return plans;
  }

  /** Stock that can still be promised: active locations of the order's warehouse with free units. */
  private async candidates(warehouseId: number, itemId: number): Promise<AllocationCandidate[]> {
    const locationIds = await this.directory.locationIdsOfWarehouse(warehouseId);
    if (locationIds.length === 0) return [];
    const locations = await this.repositories.locations.findMany({ where: { location_id: locationIds } });
    const levels = await this.repositories['stock-levels'].findMany({
      where: { item_id: itemId, location_id: locationIds },
    });
    const codes = new Map(locations.filter((l) => l.is_active).map((l) => [l.location_id, l.code] as const));
    return levels
      .filter((level) => codes.has(level.location_id))
      .map((level) => ({
        locationId: level.location_id,
        locationCode: codes.get(level.location_id) ?? String(level.location_id),
        available: availableQuantity(level),
      }));
  }

  private async apply(order: ReservingOrder, plans: ItemPlan[]): Promise<void> {
    if (plans.length === 0) return;
    const now = this.clock.now();
    for (const { itemId, allocations } of plans) {
      for (const allocation of allocations) await this.reserve(order.order_id, itemId, allocation, now);
    }
    for (const { itemId } of plans) await this.alerts.evaluateLowStock(itemId, order.warehouse_id);
  }

  private async reserve(orderId: number, itemId: number, allocation: Allocation, now: string): Promise<void> {
    const { 'stock-levels': levels, 'stock-reservations': reservations } = this.repositories;
    const level = await levels.findOne({ item_id: itemId, location_id: allocation.locationId });
    if (!level) return; // cannot happen: the plan only uses locations that hold stock
    await levels.update({
      ...level, qty_reserved: roundQuantity(level.qty_reserved + allocation.quantity), updated_at: now,
    });
    const existing = await reservations.findOne({ order_id: orderId, item_id: itemId, location_id: allocation.locationId });
    if (existing) {
      await reservations.update({ ...existing, quantity: roundQuantity(existing.quantity + allocation.quantity) });
    } else {
      await reservations.insert({
        order_id: orderId, item_id: itemId, location_id: allocation.locationId,
        quantity: allocation.quantity, created_at: now,
      });
    }
  }

  /** Takes `quantity` off one reservation row and off the level's qty_reserved. */
  private async release(row: StockReservation, quantity: number, now: string): Promise<void> {
    const { 'stock-levels': levels, 'stock-reservations': reservations } = this.repositories;
    const level = await levels.findOne({ item_id: row.item_id, location_id: row.location_id });
    if (level) {
      await levels.update({
        ...level, qty_reserved: Math.max(roundQuantity(level.qty_reserved - quantity), 0), updated_at: now,
      });
    }
    const left = roundQuantity(row.quantity - quantity);
    if (left > 0) await reservations.update({ ...row, quantity: left });
    else await reservations.deleteById(row.reservation_id);
  }
}
