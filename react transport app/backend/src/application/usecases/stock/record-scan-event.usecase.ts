import { type Item, type Location, scanEventDescriptor } from '../../../domain/entities';
import { buildProps } from '../../../domain/shared/schema';
import type { RecordScanEventUseCase, ScanResult } from '../../ports/inbound/app-use-cases';
import type { RepositoryMap } from '../../ports/outbound/repositories';
import type { Clock } from '../../ports/outbound/services.ports';
import type { UnitOfWork } from '../../ports/outbound/unit-of-work.port';
import { assertCan } from '../../security/actor';
import { assertReferencesExist } from '../crud/references';
import { toStockLevelViews } from './stock-level-views';

/**
 * Logs a scan in the append-only SCAN_EVENTS trail and resolves the scanned code to an item
 * (via ITEM_BARCODES) or to a location (via LOCATIONS.barcode), returning its current stock.
 */
export class RecordScanEvent implements RecordScanEventUseCase {
  constructor(
    private readonly repositories: RepositoryMap,
    private readonly unitOfWork: UnitOfWork,
    private readonly clock: Clock,
  ) {}

  async execute({ actor, data }: Parameters<RecordScanEventUseCase['execute']>[0]): Promise<ScanResult> {
    assertCan(actor, 'scan-events', 'create');
    const repos = this.repositories;
    return this.unitOfWork.run(async () => {
      const now = this.clock.now();
      const rawCode = (data as { scanned_code?: unknown } | null)?.scanned_code;
      const code = typeof rawCode === 'string' ? rawCode.trim() : '';

      let item: Item | null = null;
      let location: Location | null = null;
      if (code) {
        const barcode = await repos['item-barcodes'].findOne({ code });
        if (barcode) item = await repos.items.findById(barcode.item_id);
        else location = await repos.locations.findOne({ barcode: code });
      }

      const props = buildProps(
        scanEventDescriptor.schema, data, { now },
        { user_id: actor.userId, item_id: item?.item_id ?? null, scanned_at: now },
      );
      await assertReferencesExist(scanEventDescriptor, props as unknown as Record<string, unknown>, null, repos);
      const event = await repos['scan-events'].insert(props);

      const levels = item
        ? await repos['stock-levels'].findMany({ where: { item_id: item.item_id } })
        : location
          ? await repos['stock-levels'].findMany({ where: { location_id: location.location_id } })
          : [];
      return { event, item, location, stockLevels: await toStockLevelViews(levels, repos) };
    });
  }
}
