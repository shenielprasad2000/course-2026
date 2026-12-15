import { defineEntity } from '../shared/entity';
import { field } from '../shared/schema';

export interface UserWarehouse {
  user_id: number;
  warehouse_id: number;
  is_primary: boolean;
}

/** Link table USER_WAREHOUSES: composite primary key (user_id, warehouse_id). */
export const userWarehouseDescriptor = defineEntity<UserWarehouse, UserWarehouse>({
  name: 'user-warehouses',
  label: 'User warehouse assignment',
  idFields: ['user_id', 'warehouse_id'],
  mutability: 'full',
  schema: {
    user_id: field.fk({ immutable: true }),
    warehouse_id: field.fk({ immutable: true }),
    is_primary: field.boolean({ default: false }),
  },
  unique: [],
  references: {
    user_id: { entity: 'users', onDelete: 'cascade' },
    warehouse_id: { entity: 'warehouses', onDelete: 'cascade' },
  },
});
