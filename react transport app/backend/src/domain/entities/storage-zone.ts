import { defineEntity } from '../shared/entity';
import { field } from '../shared/schema';

export const ZONE_TYPES = ['ambient', 'cold', 'hazmat', 'staging', 'dock'] as const;
export type ZoneType = (typeof ZONE_TYPES)[number];

export interface StorageZoneProps {
  warehouse_id: number;
  code: string;
  name: string;
  zone_type: ZoneType;
}

export interface StorageZone extends StorageZoneProps {
  zone_id: number;
}

export const storageZoneDescriptor = defineEntity<StorageZone, StorageZoneProps>({
  name: 'storage-zones',
  label: 'Storage zone',
  idFields: ['zone_id'],
  mutability: 'full',
  schema: {
    warehouse_id: field.fk(),
    code: field.string({ max: 32 }),
    name: field.string({ max: 120 }),
    zone_type: field.enum(ZONE_TYPES),
  },
  unique: [['warehouse_id', 'code']],
  references: { warehouse_id: { entity: 'warehouses' } },
  searchable: ['code', 'name'],
});
