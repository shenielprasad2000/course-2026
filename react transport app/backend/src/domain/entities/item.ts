import { defineEntity } from '../shared/entity';
import { field } from '../shared/schema';

export const ITEM_STATUSES = ['active', 'discontinued'] as const;
export type ItemStatus = (typeof ITEM_STATUSES)[number];

export interface ItemProps {
  category_id: number;
  sku: string;
  name: string;
  description: string | null;
  unit_of_measure: string;
  weight_kg: number | null;
  image_url: string | null;
  status: ItemStatus;
}

export interface Item extends ItemProps {
  item_id: number;
  created_at: string;
  updated_at: string;
}

export const itemDescriptor = defineEntity<Item, ItemProps>({
  name: 'items',
  label: 'Item',
  idFields: ['item_id'],
  mutability: 'full',
  schema: {
    category_id: field.fk(),
    sku: field.string({ max: 64 }),
    name: field.string({ max: 200 }),
    description: field.string({ nullable: true, max: 2000 }),
    unit_of_measure: field.string({ max: 16 }),
    weight_kg: field.decimal({ nullable: true, min: 0 }),
    image_url: field.string({ nullable: true, max: 2048 }),
    status: field.enum(ITEM_STATUSES, { default: 'active' }),
  },
  unique: [['sku']],
  references: { category_id: { entity: 'categories' } },
  timestamps: { created: 'created_at', updated: 'updated_at' },
  searchable: ['sku', 'name'],
});
