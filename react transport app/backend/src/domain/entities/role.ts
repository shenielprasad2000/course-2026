import { defineEntity } from '../shared/entity';
import { field } from '../shared/schema';

export const ROLE_NAMES = ['warehouse_staff', 'driver', 'supervisor', 'admin'] as const;
export type RoleName = (typeof ROLE_NAMES)[number];

export interface RoleProps {
  name: RoleName;
  description: string | null;
}

export interface Role extends RoleProps {
  role_id: number;
}

export const roleDescriptor = defineEntity<Role, RoleProps>({
  name: 'roles',
  label: 'Role',
  idFields: ['role_id'],
  mutability: 'full',
  schema: {
    name: field.enum(ROLE_NAMES),
    description: field.string({ nullable: true, max: 500 }),
  },
  unique: [['name']],
  references: {},
  searchable: ['name', 'description'],
});
