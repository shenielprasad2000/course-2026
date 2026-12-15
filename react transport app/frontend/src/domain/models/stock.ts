import type { EntityRecord } from './common';

export interface StockLevelView {
  readonly stock_level_id: number;
  readonly item_id: number;
  readonly location_id: number;
  readonly qty_on_hand: number;
  readonly qty_reserved: number;
  readonly qty_available: number;
  readonly item: { item_id: number; sku: string; name: string; unit_of_measure: string } | null;
  readonly location: { location_id: number; code: string; zone_id: number; warehouse_id: number | null } | null;
}

export const SCAN_ACTIONS = ['lookup', 'receive', 'dispatch', 'transfer', 'count'] as const;
export type ScanAction = (typeof SCAN_ACTIONS)[number];
export type CodeType = 'BARCODE' | 'QR';

export interface ScanInput {
  readonly scannedCode: string;
  readonly scanType: CodeType;
  readonly action: ScanAction;
  readonly deviceId?: string | null;
}

export interface ScanResult {
  readonly event: EntityRecord;
  readonly item: EntityRecord | null;
  readonly location: EntityRecord | null;
  readonly stockLevels: readonly StockLevelView[];
}

export const MOVEMENT_TYPES = ['RECEIPT', 'DISPATCH', 'TRANSFER', 'ADJUSTMENT'] as const;
export type MovementType = (typeof MOVEMENT_TYPES)[number];

export interface MovementDraft {
  readonly movementType: MovementType;
  readonly itemId: number | null;
  readonly fromLocationId: number | null;
  readonly toLocationId: number | null;
  readonly quantity: number | null;
  readonly reasonCode: string | null;
  readonly shipmentId: number | null;
  readonly orderId: number | null;
  readonly notes: string | null;
}
