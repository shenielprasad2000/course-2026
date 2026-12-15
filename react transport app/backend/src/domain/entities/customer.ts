import { defineEntity } from '../shared/entity';
import { field } from '../shared/schema';

export interface CustomerProps {
  name: string;
  contact_name: string | null;
  delivery_address: string | null;
  phone: string | null;
}

export interface Customer extends CustomerProps {
  customer_id: number;
}

export const customerDescriptor = defineEntity<Customer, CustomerProps>({
  name: 'customers',
  label: 'Customer',
  idFields: ['customer_id'],
  mutability: 'full',
  schema: {
    name: field.string({ max: 200 }),
    contact_name: field.string({ nullable: true, max: 120 }),
    delivery_address: field.string({ nullable: true, max: 500 }),
    phone: field.string({ nullable: true, max: 32 }),
  },
  unique: [],
  references: {},
  searchable: ['name', 'contact_name'],
});
