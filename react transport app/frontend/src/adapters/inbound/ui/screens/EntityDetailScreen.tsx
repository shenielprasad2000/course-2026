import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useState } from 'react';
import {
  ENTITIES, type EntityMeta, type EntityRecord, type FieldMeta, can, describeRecord, formatQuantity, messageOf, relationsTo,
} from '../../../../domain';
import { useUseCases } from '../AppContext';
import { entityIcon } from '../components/entity-icons';
import { type GroupPosition, InfoRow, Row, Section } from '../components/List';
import { useOverlay } from '../components/Overlay';
import { BarButton, ErrorNote, ErrorView, Loading } from '../components/Primitives';
import { Screen } from '../components/Screen';
import { fieldLabel, labelOf, shortDateTime } from '../format';
import { useLoad } from '../hooks/useLoad';
import { useReferenceLabel } from '../hooks/useReferenceLabel';
import { useSession } from '../hooks/useSession';
import type { RootStackParamList } from '../navigation/types';
import { useTheme } from '../theme';

type Props = NativeStackScreenProps<RootStackParamList, 'EntityDetail'>;

export function EntityDetailScreen({ route, navigation }: Props) {
  const { entity, key } = route.params;
  const meta = ENTITIES[entity];
  const { getEntity, deleteEntity } = useUseCases();
  const overlay = useOverlay();
  const c = useTheme();
  const role = useSession()?.role;
  const [actionError, setActionError] = useState<string | null>(null);
  const { data: record, error, loading, reload } = useLoad(() => getEntity.execute({ entity, key }), [entity, key], { refreshOnFocus: true });

  const editable = meta.mutability === 'full' && can(role, entity, 'update');
  const deletable = meta.mutability === 'full' && can(role, entity, 'delete');
  const title = record ? describeRecord(meta, record) : meta.label;
  const trailing = editable && record ? <BarButton text="Edit" label={`Edit ${meta.label.toLowerCase()}`} onPress={() => navigation.navigate('EntityForm', { entity, key })} /> : undefined;

  if (error && !record) return <Screen title={meta.label}><ErrorView message={error} onRetry={reload} /></Screen>;
  if (!record) return <Screen title={meta.label}>{loading ? <Loading /> : null}</Screen>;

  const related = relationsTo(entity).filter((r) => meta.idFields.length === 1 && can(role, r.entity, 'read'));

  async function confirmDelete() {
    const ok = await overlay.confirm({
      title: `Delete this ${meta.label.toLowerCase()}?`,
      message: `${describeRecord(meta, record as EntityRecord)} will be removed. This cannot be undone.`,
      confirmLabel: 'Delete',
      destructive: true,
    });
    if (!ok) return;
    setActionError(null);
    try {
      await deleteEntity.execute({ entity, key });
      overlay.hud('Deleted');
      navigation.goBack();
    } catch (e) {
      setActionError(messageOf(e));
    }
  }

  const fields = meta.fields.filter((f) => !f.writeOnly);
  return (
    <Screen title={title.length > 28 ? meta.label : title} trailing={trailing} refreshing={loading} onRefresh={reload}>
      <ErrorNote message={actionError} />
      <Section header={title.length > 28 ? title : undefined}>
        {fields.map((field) => <FieldLine key={field.name} meta={meta} field={field} record={record} navigate={(e, k) => navigation.push('EntityDetail', { entity: e, key: k })} />)}
      </Section>

      {related.length > 0 ? (
        <Section header="Related">
          {related.map(({ entity: other, field }) => (
            <Row
              key={`${other}.${field.name}`}
              icon={entityIcon(other, c)}
              title={ENTITIES[other].plural}
              subtitle={related.filter((r) => r.entity === other).length > 1 ? `By ${fieldLabel(field.name).toLowerCase()}` : undefined}
              onPress={() => navigation.push('EntityList', { entity: other, filters: { [field.name]: Number(key) }, title: ENTITIES[other].plural })}
            />
          ))}
        </Section>
      ) : null}

      {deletable ? (
        <Section>
          <Row title={`Delete ${meta.label.toLowerCase()}`} titleTone="destructive" chevron={false} onPress={() => void confirmDelete()} />
        </Section>
      ) : null}
    </Screen>
  );
}

function FieldLine({ meta, field, record, navigate, first, last }: GroupPosition & {
  meta: EntityMeta; field: FieldMeta; record: EntityRecord; navigate: (entity: FieldMeta['references'] & string, key: string) => void;
}) {
  const role = useSession()?.role;
  const value = record[field.name];
  const reference = useReferenceLabel(field.references, field.references ? value : null);
  const empty = value === null || value === undefined || value === '';
  const label = fieldLabel(field.name);

  if (field.name === meta.badgeField && !empty) return <InfoRow first={first} last={last} label={label} pill={{ value }} />;

  let content: string;
  if (empty) content = '-';
  else if (field.references) content = reference;
  else if (field.kind === 'datetime') content = shortDateTime(value);
  else if (field.kind === 'boolean') content = value === true ? 'Yes' : 'No';
  else if (field.kind === 'enum') content = labelOf(value);
  else if (field.kind === 'decimal' || field.kind === 'int') content = typeof value === 'number' ? formatQuantity(value) : String(value);
  else content = String(value);

  const target = field.references;
  const open = target && !empty && can(role, target, 'read') ? () => navigate(target, String(value)) : undefined;
  return <InfoRow first={first} last={last} label={label} value={content} onPress={open} tabularValue={field.kind === 'decimal' || field.kind === 'int'} />;
}
