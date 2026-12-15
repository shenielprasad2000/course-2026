import type { ScanInput, ScanResult } from '../../../domain';

/** Logs a scan (SCAN_EVENTS) and resolves the code to an item or location with its stock. */
export interface ScanGateway {
  record(input: ScanInput): Promise<ScanResult>;
}
