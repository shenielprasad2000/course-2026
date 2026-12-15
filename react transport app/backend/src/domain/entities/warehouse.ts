import { defineEntity } from '../shared/entity';
import { field } from '../shared/schema';

/**
 * The ERD leaves WAREHOUSES.status as free text. The application fixes the vocabulary:
 * an inactive warehouse takes no new work (see rules/warehouse-status.rules.ts).
 */
export const WAREHOUSE_STATUSES = ['active', 'inactive'] as const;
export type WarehouseStatus = (typeof WAREHOUSE_STATUSES)[number];

export interface WarehouseProps {
  code: string;
  name: string;
  address: string | null;
  city: string | null;
  country: string | null;
  status: WarehouseStatus;
}

export interface Warehouse extends WarehouseProps {
  warehouse_id: number;
}

export const warehouseDescriptor = defineEntity<Warehouse, WarehouseProps>({
  name: 'warehouses',
  label: 'Warehouse',
  idFields: ['warehouse_id'],
  mutability: 'full',
  schema: {
    code: field.string({ max: 32 }),
    name: field.string({ max: 120 }),
    address: field.string({ nullable: true }),
    city: field.string({ nullable: true, max: 120 }),
    country: field.string({ nullable: true, max: 120 }),
    status: field.enum(WAREHOUSE_STATUSES, { default: 'active' }),
  },
  unique: [['code']],
  references: {},
  searchable: ['code', 'name', 'city'],
});
