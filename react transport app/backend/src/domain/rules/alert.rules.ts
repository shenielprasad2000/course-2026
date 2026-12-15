export type AlertSeverity = 'info' | 'warning' | 'critical';

/** `totalAvailable` is on hand minus reserved: stock already promised to an order does not count. */
export function isBelowMinimum(totalAvailable: number, minQty: number): boolean {
  return totalAvailable < minQty;
}

export function lowStockSeverity(totalAvailable: number, minQty: number): AlertSeverity {
  if (totalAvailable <= 0) return 'critical';
  return totalAvailable < minQty / 2 ? 'critical' : 'warning';
}

export function lowStockMessage(sku: string, totalAvailable: number, minQty: number): string {
  return `Low stock for ${sku}: ${totalAvailable} available, minimum is ${minQty}`;
}

export function discrepancySeverity(variance: number, expected: number): AlertSeverity {
  const ratio = Math.abs(variance) / Math.max(Math.abs(expected), 1);
  return ratio >= 0.1 ? 'critical' : 'warning';
}

export function discrepancyMessage(sku: string, locationCode: string, expected: number, counted: number): string {
  return `Count discrepancy for ${sku} at ${locationCode}: expected ${expected}, counted ${counted}`;
}
