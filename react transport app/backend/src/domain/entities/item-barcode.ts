import { defineEntity } from '../shared/entity';
import { field } from '../shared/schema';

export const CODE_TYPES = ['BARCODE', 'QR'] as const;
export type CodeType = (typeof CODE_TYPES)[number];

export interface ItemBarcodeProps {
  item_id: number;
  code: string;
  code_type: CodeType;
  is_primary: boolean;
}

export interface ItemBarcode extends ItemBarcodeProps {
  barcode_id: number;
}

export const itemBarcodeDescriptor = defineEntity<ItemBarcode, ItemBarcodeProps>({
  name: 'item-barcodes',
  label: 'Item barcode',
  idFields: ['barcode_id'],
  mutability: 'full',
  schema: {
    item_id: field.fk(),
    code: field.string({ max: 128 }),
    code_type: field.enum(CODE_TYPES, { default: 'BARCODE' }),
    is_primary: field.boolean({ default: false }),
  },
  unique: [['code']],
  references: { item_id: { entity: 'items', onDelete: 'cascade' } },
  searchable: ['code'],
});
