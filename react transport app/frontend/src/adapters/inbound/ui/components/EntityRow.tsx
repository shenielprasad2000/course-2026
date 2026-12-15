import { type EntityMeta, type EntityRecord, describeRecord } from '../../../../domain';
import { fieldLabel, labelOf, shortDateTime } from '../format';
import { useReferenceLabel } from '../hooks/useReferenceLabel';
import { type GroupPosition, Row } from './List';

/** One list row for any entity: title, subtitle and a status pill, all from the registry. */
export function EntityRow({ meta, record, onPress, first, last }: GroupPosition & { meta: EntityMeta; record: EntityRecord; onPress: () => void }) {
  const field = meta.subtitleField ? meta.fields.find((f) => f.name === meta.subtitleField) : undefined;
  const raw = field ? record[field.name] : null;
  const reference = useReferenceLabel(field?.references, field?.references ? raw : null);
  let subtitle: string | undefined;
  if (field && raw !== null && raw !== undefined && raw !== '') {
    if (field.references) subtitle = `${fieldLabel(field.name)} ${reference}`;
    else if (field.kind === 'datetime') subtitle = shortDateTime(raw);
    else if (field.kind === 'enum') subtitle = labelOf(raw);
    else subtitle = String(raw);
  }
  const badge = meta.badgeField ? record[meta.badgeField] : null;
  return (
    <Row
      first={first}
      last={last}
      title={describeRecord(meta, record)}
      subtitle={subtitle}
      pill={typeof badge === 'string' && badge !== '' ? { value: badge } : undefined}
      onPress={onPress}
    />
  );
}
