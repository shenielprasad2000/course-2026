import {
  type EntityRecord, type Page, type StockLevelView, ValidationFailed, movementPayload, validateMovementDraft,
} from '../../domain';
import type { ListStockLevels, RecordScan, RecordStockMovement } from '../ports/inbound/use-cases';
import type { EntityRepository } from '../ports/outbound/entity-repository.port';
import type { ScanGateway } from '../ports/outbound/scan-gateway.port';
import type { SessionStore } from '../session/session-store';
import { requireAccess } from './access';

export class ListStockLevelsUseCase implements ListStockLevels {
  constructor(private readonly repo: EntityRepository, private readonly session: SessionStore) {}

  async execute({ q, filters, limit, offset }: Parameters<ListStockLevels['execute']>[0]): Promise<Page<StockLevelView>> {
    requireAccess(this.session, 'stock-levels', 'read');
    const page = await this.repo.list('stock-levels', { q, filters, limit, offset });
    return { ...page, items: page.items as unknown as StockLevelView[] };
  }
}

/** Validates the movement locally (same rules as the server), then records it. */
export class RecordStockMovementUseCase implements RecordStockMovement {
  constructor(private readonly repo: EntityRepository, private readonly session: SessionStore) {}

  async execute(draft: Parameters<RecordStockMovement['execute']>[0]): Promise<EntityRecord> {
    requireAccess(this.session, 'stock-movements', 'create');
    const issues = validateMovementDraft(draft);
    if (issues.length > 0) throw new ValidationFailed(issues);
    return this.repo.create('stock-movements', movementPayload(draft));
  }
}

export class RecordScanUseCase implements RecordScan {
  constructor(private readonly scans: ScanGateway, private readonly session: SessionStore) {}

  async execute(input: Parameters<RecordScan['execute']>[0]) {
    requireAccess(this.session, 'scan-events', 'create');
    if (input.scannedCode.trim() === '') throw new ValidationFailed([{ field: 'scanned_code', message: 'is required' }]);
    return this.scans.record({ ...input, scannedCode: input.scannedCode.trim() });
  }
}
