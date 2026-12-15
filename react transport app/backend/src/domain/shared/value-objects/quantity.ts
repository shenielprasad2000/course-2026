/** Quantities are decimals with at most three fractional digits (e.g. 2.500 kg). */
export const QUANTITY_PRECISION = 3;

export function roundQuantity(value: number): number {
  const factor = 10 ** QUANTITY_PRECISION;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

export function addQuantities(a: number, b: number): number {
  return roundQuantity(a + b);
}
