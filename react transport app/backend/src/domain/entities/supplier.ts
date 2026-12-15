import { defineEntity } from '../shared/entity';
import { field } from '../shared/schema';

export interface SupplierProps {
  name: string;
  contact_name: string | null;
  email: string | null;
  phone: string | null;
}

export interface Supplier extends SupplierProps {
  supplier_id: number;
}

export const supplierDescriptor = defineEntity<Supplier, SupplierProps>({
  name: 'suppliers',
  label: 'Supplier',
  idFields: ['supplier_id'],
  mutability: 'full',
  schema: {
    name: field.string({ max: 200 }),
    contact_name: field.string({ nullable: true, max: 120 }),
    email: field.string({ nullable: true, format: 'email' }),
    phone: field.string({ nullable: true, max: 32 }),
  },
  unique: [],
  references: {},
  searchable: ['name', 'contact_name'],
});
