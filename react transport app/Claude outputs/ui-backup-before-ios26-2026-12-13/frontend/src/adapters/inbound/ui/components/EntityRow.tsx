import { StyleSheet, Text, View } from 'react-native';
import { type EntityMeta, type EntityRecord, describeRecord, formatDateTime } from '../../../../domain';
import { spacing, text } from '../theme';
import { Badge, Card } from './Primitives';

function show(meta: EntityMeta, record: EntityRecord, field: string | undefined): string | null {
  if (!field) return null;
  const value = record[field];
  if (value === null || value === undefined || value === '') return null;
  const spec = meta.fields.find((f) => f.name === field);
  if (spec?.kind === 'datetime') return formatDateTime(String(value));
  return spec?.references ? `${field.replace(/_id$/, '')} #${String(value)}` : String(value);
}

/** One list row for any entity: title, subtitle and a status badge, all from the registry. */
export function EntityRow({ meta, record, onPress }: { meta: EntityMeta; record: EntityRecord; onPress: () => void }) {
  const subtitle = show(meta, record, meta.subtitleField);
  const badge = meta.badgeField ? record[meta.badgeField] : null;
  return (
    <Card onPress={onPress} style={styles.card}>
      <View style={styles.row}>
        <View style={{ flex: 1 }}>
          <Text style={text.body}>{describeRecord(meta, record)}</Text>
          {subtitle ? <Text style={text.muted}>{subtitle}</Text> : null}
        </View>
        {typeof badge === 'string' && badge !== '' ? <Badge value={badge} /> : null}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { marginBottom: spacing.sm, padding: spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
});
