import type { ScanGateway } from '../../../application';
import type { ScanInput, ScanResult } from '../../../domain';
import type { HttpClient } from './http-client';

export class RestScanGateway implements ScanGateway {
  constructor(private readonly http: HttpClient) {}

  async record(input: ScanInput): Promise<ScanResult> {
    const { data } = await this.http.request<ScanResult>({
      method: 'POST',
      path: '/scan-events',
      body: {
        scanned_code: input.scannedCode,
        scan_type: input.scanType,
        action: input.action,
        device_id: input.deviceId ?? null,
      },
    });
    return data;
  }
}
