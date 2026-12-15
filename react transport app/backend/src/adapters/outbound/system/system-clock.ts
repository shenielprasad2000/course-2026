import type { Clock } from '../../../application/ports/outbound/services.ports';

export class SystemClock implements Clock {
  now(): string {
    return new Date().toISOString();
  }
}
