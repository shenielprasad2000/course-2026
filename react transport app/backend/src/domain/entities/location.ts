import { defineEntity } from '../shared/entity';
import { field } from '../shared/schema';

export interface LocationProps {
  zone_id: number;
  /** aisle-rack-bin, e.g. A-03-12 */
  code: string;
  barcode: string;
  is_active: boolean;
}

export interface Location extends LocationProps {
  location_id: number;
}

export const locationDescriptor = defineEntity<Location, LocationProps>({
  name: 'locations',
  label: 'Location',
  idFields: ['location_id'],
  mutability: 'full',
  schema: {
    zone_id: field.fk(),
    code: field.string({ max: 64 }),
    barcode: field.string({ max: 128 }),
    is_active: field.boolean({ default: true }),
  },
  unique: [['code'], ['barcode']],
  references: { zone_id: { entity: 'storage-zones' } },
  searchable: ['code', 'barcode'],
});
