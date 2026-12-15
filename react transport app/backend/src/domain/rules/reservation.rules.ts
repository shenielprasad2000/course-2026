import type { OrderStatus } from '../entities/outbound-order';
import { InsufficientStockError } from '../shared/errors';
import { roundQuantity } from '../shared/value-objects/quantity';

/**
 * Order states in which the stock of an order is held back for it. Picking is the moment a
 * picker starts taking goods off the shelf, so that is when the units must be guaranteed.
 */
export const RESERVING_ORDER_STATUSES: readonly OrderStatus[] = ['picking'];

export function holdsReservation(status: OrderStatus): boolean {
  return RESERVING_ORDER_STATUSES.includes(status);
}

/** What still has to leave the warehouse for one order line. */
export function remainingToDispatch(line: { readonly qty_ordered: number; readonly qty_dispatched: number }): number {
  return Math.max(roundQuantity(line.qty_ordered - line.qty_dispatched), 0);
}

export interface AllocationCandidate {
  readonly locationId: number;
  readonly locationCode: string;
  /** qty_on_hand - qty_reserved at that location. */
  readonly available: number;
}

export interface Allocation {
  readonly locationId: number;
  readonly quantity: number;
}

export interface AllocationResult {
  readonly allocations: Allocation[];
  /** What the candidates could not cover; 0 when the requirement is met in full. */
  readonly shortfall: number;
}

function compareCodes(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * Picks the locations an order line is reserved from: the location with the most available
 * stock first (fewest picking stops), ties broken by location code so the result is stable.
 */
export function allocateStock(required: number, candidates: readonly AllocationCandidate[]): AllocationResult {
  const ranked = candidates
    .filter((c) => c.available > 0)
    .sort((a, b) => b.available - a.available || compareCodes(a.locationCode, b.locationCode));
  const allocations: Allocation[] = [];
  let remaining = roundQuantity(required);
  for (const candidate of ranked) {
    if (remaining <= 0) break;
    const quantity = Math.min(remaining, candidate.available);
    allocations.push({ locationId: candidate.locationId, quantity });
    remaining = roundQuantity(remaining - quantity);
  }
  return { allocations, shortfall: Math.max(remaining, 0) };
}

export interface StockShortage {
  readonly sku: string;
  readonly required: number;
  readonly available: number;
}

/** All-or-nothing: one error that names every item that cannot be covered. */
export function assertNoShortage(orderNo: string, shortages: readonly StockShortage[]): void {
  if (shortages.length === 0) return;
  const detail = shortages
    .map((s) => `${s.sku} needs ${s.required} but only ${s.available} is available`)
    .join('; ');
  throw new InsufficientStockError(`Cannot reserve stock for order ${orderNo}: ${detail}`);
}

/**
 * A dispatch first takes the units the order has reserved at that location; whatever is left
 * has to come from free (unreserved) stock.
 */
export function splitDispatch(
  quantity: number,
  reservedForOrder: number,
): { fromReservation: number; fromFreeStock: number } {
  const fromReservation = Math.min(roundQuantity(quantity), Math.max(reservedForOrder, 0));
  return { fromReservation, fromFreeStock: roundQuantity(quantity - fromReservation) };
}

/** Units reserved beyond what the order still has to dispatch. */
export function excessReservation(reserved: number, remaining: number): number {
  return Math.max(roundQuantity(reserved - Math.max(remaining, 0)), 0);
}

export interface ReservationSlice {
  readonly reservationId: number;
  readonly quantity: number;
}

export interface Release {
  readonly reservationId: number;
  /** How much to take off this reservation; the whole row goes when it equals the slice quantity. */
  readonly quantity: number;
}

/** Releases `amount` starting with the smallest reservations, so the biggest pick stays intact. */
export function planRelease(slices: readonly ReservationSlice[], amount: number): Release[] {
  const ordered = [...slices].sort((a, b) => a.quantity - b.quantity || a.reservationId - b.reservationId);
  const releases: Release[] = [];
  let remaining = roundQuantity(amount);
  for (const slice of ordered) {
    if (remaining <= 0) break;
    const quantity = Math.min(remaining, slice.quantity);
    releases.push({ reservationId: slice.reservationId, quantity });
    remaining = roundQuantity(remaining - quantity);
  }
  return releases;
}
