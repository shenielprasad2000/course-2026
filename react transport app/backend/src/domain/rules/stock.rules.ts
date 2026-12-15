import { BusinessRuleError, InsufficientStockError } from '../shared/errors';
import { roundQuantity } from '../shared/value-objects/quantity';

export interface LevelQuantities {
  readonly qty_on_hand: number;
  readonly qty_reserved: number;
}

export function availableQuantity(level: LevelQuantities): number {
  return roundQuantity(level.qty_on_hand - level.qty_reserved);
}

/**
 * Applies a signed change to a stock level. Units reserved for orders cannot be taken away, with
 * one exception: a dispatch for an order may use the units reserved for that very order
 * (`consumedReservation`), which are then removed from the reservation as well as from the shelf.
 */
export function applyDelta(
  level: LevelQuantities,
  delta: number,
  locationLabel: string,
  consumedReservation = 0,
): LevelQuantities {
  if (consumedReservation < 0 || consumedReservation > level.qty_reserved || (delta >= 0 && consumedReservation > 0)) {
    throw new BusinessRuleError('Reserved stock can only be consumed by a dispatch, and never more than is reserved');
  }
  const needed = roundQuantity(-delta - consumedReservation);
  if (delta < 0 && needed > availableQuantity(level)) {
    const heldForOthers = roundQuantity(level.qty_reserved - consumedReservation);
    const detail = heldForOthers > 0
      ? ` (${level.qty_on_hand} on hand, ${heldForOthers} reserved for orders being picked)`
      : '';
    throw new InsufficientStockError(
      `Not enough stock at ${locationLabel}: ${availableQuantity(level)} available, ${needed} requested${detail}`,
    );
  }
  return {
    qty_on_hand: roundQuantity(level.qty_on_hand + delta),
    qty_reserved: roundQuantity(level.qty_reserved - consumedReservation),
  };
}
