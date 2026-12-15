import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import {
  ENTITIES, type EntityMeta, type EntityRecord, type FieldMeta, can, describeRecord, formatDateTime, humanize, messageOf, relationsTo,
} from '../../../../domain';
import { useUseCases } from '../AppContext';
import { Badge, Button, Card, ErrorBanner, ErrorView, Loading } from '../components/Primitives';
import { Screen } from '../components/Screen';
import { useLoad } from '../hooks/useLoad';
import { useReferenceLabel } from '../hooks/useReferenceLabel';
import { useSession } from '../hooks/useSession';
import type { RootStackParamList } from '../navigation/types';
import { colors, spacing, text } from '../theme';

type Props = NativeStackScreenProps<RootStackParamList, 'EntityDetail'>;

export function EntityDetailScreen({ route, navigation }: Props) {
  const { entity, key } = route.params;
  const meta = ENTITIES[entity];
  const { getEntity, deleteEntity } = useUseCases();
  const role = useSession()?.role;
  const [actionError, setActionError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const { data: record, error, loading, reload } = useLoad(() => getEntity.execute({ entity, key }), [entity, key], { refreshOnFocus: true });

  if (error && !record) return <ErrorView message={error} onRetry={reload} />;
  if (!record) return loading ? <Loading /> : null;

  const editable = meta.mutability === 'full' && can(role, entity, 'update');
  const deletable = meta.mutability === 'full' && can(role, entity, 'delete');
  const related = relationsTo(entity).filter((r) => meta.idFields.length === 1 && can(role, r.entity, 'read'));

  function confirmDelete() {
    Alert.alert(`Delete ${meta.label.toLowerCase()}?`, describeRecord(meta, record as EntityRecord), [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          setDeleting(true);
          setActionError(null);
          try {
            await deleteEntity.execute({ entity, key });
            navigation.goBack();
          } catch (e) {
            setActionError(messageOf(e));
          } finally {
            setDeleting(false);
          }
        },
      },
    ]);
  }

  return (
    <Screen>
      <ErrorBanner message={actionError} />
      <Text style={[text.title, { marginBottom: spacing.md }]}>{describeRecord(meta, record)}</Text>
      <Card>
        {meta.fields.filter((f) => !f.writeOnly).map((field, index) => (
          <FieldLine key={field.name} meta={meta} field={field} record={record} first={index === 0} />
        ))}
      </Card>

      {editable || deletable ? (
        <View style={styles.actions}>
          {editable ? <Button title="Edit" onPress={() => navigation.navigate('EntityForm', { entity, key })} style={{ flex: 1 }} /> : null}
          {deletable ? <Button title="Delete" variant="danger" loading={deleting} onPress={confirmDelete} style={{ flex: 1 }} /> : null}
        </View>
      ) : null}

      {related.length > 0 ? (
        <View style={{ marginTop: spacing.xl }}>
          <Text style={[text.heading, { marginBottom: spacing.sm }]}>Related</Text>
          {related.map(({ entity: other, field }) => (
            <Button
              key={`${other}.${field.name}`}
              title={`${ENTITIES[other].plural} (${humanize(field.name.replace(/_id$/, ''))})`}
              variant="secondary"
              style={{ marginBottom: spacing.sm }}
              onPress={() => navigation.navigate('EntityList', { entity: other, filters: { [field.name]: Number(key) }, title: ENTITIES[other].plural })}
            />
          ))}
        </View>
      ) : null}
    </Screen>
  );
}

function FieldLine({ meta, field, record, first }: { meta: EntityMeta; field: FieldMeta; record: EntityRecord; first: boolean }) {
  const value = record[field.name];
  const reference = useReferenceLabel(field.references, field.references ? value : null);
  let content: string;
  if (value === null || value === undefined || value === '') content = '-';
  else if (field.references) content = reference;
  else if (field.kind === 'datetime') content = formatDateTime(String(value));
  else if (field.kind === 'boolean') content = value === true ? 'Yes' : 'No';
  else content = String(value);

  return (
    <View style={[styles.line, !first && styles.lineBorder]}>
      <Text style={[text.label, { flex: 2 }]}>{humanize(field.name)}</Text>
      <View style={{ flex: 3, alignItems: 'flex-end' }}>
        {field.name === meta.badgeField && content !== '-' ? <Badge value={content} /> : <Text style={[text.body, { textAlign: 'right' }]}>{content}</Text>}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center', paddingVertical: spacing.sm, gap: spacing.md },
  lineBorder: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  actions: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.lg },
});
