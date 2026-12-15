import { BusinessRuleError } from '../shared/errors';

export type TransitionMap = Readonly<Record<string, readonly string[]>>;

export const SHIPMENT_TRANSITIONS: TransitionMap = {
  expected: ['receiving', 'cancelled'],
  receiving: ['received', 'cancelled'],
  received: [],
  cancelled: [],
};

export const ORDER_TRANSITIONS: TransitionMap = {
  pending: ['picking', 'cancelled'],
  picking: ['dispatched', 'cancelled'],
  dispatched: ['delivered'],
  delivered: [],
  cancelled: [],
};

export const COUNT_TRANSITIONS: TransitionMap = {
  open: ['in_progress'],
  in_progress: ['closed'],
  closed: [],
};

export const ALERT_TRANSITIONS: TransitionMap = {
  open: ['acknowledged', 'resolved'],
  acknowledged: ['resolved'],
  resolved: [],
};

/**
 * Vehicle status. `available -> in_use` and `in_use -> available` are made by the system as
 * orders are dispatched and delivered; clients can only use the other moves.
 */
export const VEHICLE_TRANSITIONS: TransitionMap = {
  available: ['in_use', 'maintenance', 'out_of_service'],
  in_use: ['available'],
  maintenance: ['available', 'out_of_service'],
  out_of_service: ['available', 'maintenance'],
};

export function canTransition(map: TransitionMap, from: string, to: string): boolean {
  return from === to || (map[from] ?? []).includes(to);
}

export function assertTransition(label: string, map: TransitionMap, from: string, to: string): void {
  if (!canTransition(map, from, to)) {
    const allowed = map[from] ?? [];
    const hint = allowed.length > 0 ? `allowed next states: ${allowed.join(', ')}` : 'this is a final state';
    throw new BusinessRuleError(`${label} cannot move from '${from}' to '${to}' (${hint})`);
  }
}

export function assertInitialState(label: string, initial: string, actual: string): void {
  if (actual !== initial) {
    throw new BusinessRuleError(`A new ${label.toLowerCase()} must start as '${initial}', not '${actual}'`);
  }
}
