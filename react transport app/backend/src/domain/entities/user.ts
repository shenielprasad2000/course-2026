import { defineEntity } from '../shared/entity';
import { field } from '../shared/schema';

export const USER_STATUSES = ['active', 'inactive'] as const;
export type UserStatus = (typeof USER_STATUSES)[number];

export interface UserProps {
  role_id: number;
  employee_no: string;
  full_name: string;
  email: string;
  phone: string | null;
  password_hash: string;
  status: UserStatus;
  last_login_at: string | null;
}

export interface User extends UserProps {
  user_id: number;
  created_at: string;
}

/** A user as exposed outside the application: never carries the password hash. */
export type PublicUser = Omit<User, 'password_hash'>;

export const userDescriptor = defineEntity<User, UserProps>({
  name: 'users',
  label: 'User',
  idFields: ['user_id'],
  mutability: 'full',
  schema: {
    role_id: field.fk(),
    employee_no: field.string({ max: 32 }),
    full_name: field.string({ max: 120 }),
    email: field.string({ format: 'email' }),
    phone: field.string({ nullable: true, max: 32 }),
    password_hash: field.string({ hidden: true, max: 255 }),
    status: field.enum(USER_STATUSES, { default: 'active' }),
    last_login_at: field.datetime({ nullable: true, readOnly: true }),
  },
  unique: [['employee_no'], ['email']],
  references: { role_id: { entity: 'roles' } },
  timestamps: { created: 'created_at' },
  searchable: ['employee_no', 'full_name', 'email'],
});
