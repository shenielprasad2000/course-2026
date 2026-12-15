import type { EntityName } from '../../../../domain';
import type { Palette } from '../theme';
import type { IconName } from './Icon';

/** Icon tile for each table in More and in "Related" lists. */
export function entityIcon(entity: EntityName, c: Palette): { name: IconName; color: string } {
  const map: Record<EntityName, [IconName, string]> = {
    categories: ['tag', c.sysPurple],
    items: ['grid', c.sysBlue],
    'item-barcodes': ['barcode', c.sysGray],
    'item-thresholds': ['gauge', c.sysOrange],
    warehouses: ['warehouse', c.sysIndigo],
    'storage-zones': ['layers', c.sysTeal],
    locations: ['pin', c.sysGreen],
    'stock-levels': ['box', c.sysBlue],
    'stock-counts': ['clipboard', c.sysOrange],
    'stock-count-lines': ['clipboard', c.sysBrown],
    suppliers: ['building', c.sysBrown],
    'inbound-shipments': ['inbox', c.sysGreen],
    'inbound-shipment-lines': ['inbox', c.sysTeal],
    customers: ['building', c.sysIndigo],
    'outbound-orders': ['arrow-up', c.sysRed],
    'outbound-order-lines': ['arrow-up', c.sysOrange],
    'stock-reservations': ['lock', c.sysPurple],
    vehicles: ['truck', c.sysBlue],
    'stock-movements': ['clock', c.sysGray],
    'scan-events': ['qrcode', c.sysGray],
    'stock-alerts': ['flag', c.sysRed],
    notifications: ['bell', c.sysRed],
    users: ['user', c.sysIndigo],
    roles: ['shield', c.sysGray],
    'user-warehouses': ['link', c.sysTeal],
  };
  const [name, color] = map[entity] ?? ['grid', c.sysGray];
  return { name, color };
}
