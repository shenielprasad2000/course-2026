import { defineEntity } from '../shared/entity';
import { field } from '../shared/schema';

export interface CategoryProps {
  parent_category_id: number | null;
  name: string;
}

export interface Category extends CategoryProps {
  category_id: number;
}

export const categoryDescriptor = defineEntity<Category, CategoryProps>({
  name: 'categories',
  label: 'Category',
  idFields: ['category_id'],
  mutability: 'full',
  schema: {
    parent_category_id: field.fk({ nullable: true }),
    name: field.string({ max: 120 }),
  },
  unique: [],
  references: { parent_category_id: { entity: 'categories' } },
  searchable: ['name'],
});
