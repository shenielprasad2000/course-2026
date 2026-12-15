import { useState } from 'react';
import { FlatList, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ENTITIES, type EntityName, describeRecord, recordKey } from '../../../../domain';
import { useUseCases } from '../AppContext';
import { useLoad } from '../hooks/useLoad';
import { useReferenceLabel } from '../hooks/useReferenceLabel';
import { colors, spacing, text } from '../theme';
import { Button, EmptyView, ErrorView, Loading, TextField } from './Primitives';

/** Picks a row of another table (a foreign key). Shows its label, searches as you type. */
export function ReferencePicker({
  label, entity, value, onChange, error, required, nullable, filters,
}: {
  label: string;
  entity: EntityName;
  value: number | null;
  onChange: (id: number | null) => void;
  error?: string;
  required?: boolean;
  nullable?: boolean;
  filters?: Record<string, string | number>;
}) {
  const [open, setOpen] = useState(false);
  const selectedLabel = useReferenceLabel(entity, value);
  return (
    <View style={styles.field}>
      <Text style={text.label}>
        {label}
        {required ? ' *' : ''}
      </Text>
      <Pressable onPress={() => setOpen(true)} style={[styles.box, error ? { borderColor: colors.danger } : null]}>
        <Text style={value === null ? text.muted : text.body}>{value === null ? `Select ${ENTITIES[entity].label.toLowerCase()}…` : selectedLabel}</Text>
      </Pressable>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {open ? (
        <PickerModal
          entity={entity}
          filters={filters}
          allowClear={nullable === true && value !== null}
          onClose={() => setOpen(false)}
          onPick={(id) => {
            onChange(id);
            setOpen(false);
          }}
        />
      ) : null}
    </View>
  );
}

function PickerModal({
  entity, filters, allowClear, onClose, onPick,
}: {
  entity: EntityName;
  filters?: Record<string, string | number>;
  allowClear: boolean;
  onClose: () => void;
  onPick: (id: number | null) => void;
}) {
  const { listEntities } = useUseCases();
  const meta = ENTITIES[entity];
  const [query, setQuery] = useState('');
  const { data, error, loading, reload } = useLoad(
    () => listEntities.execute({ entity, query: { q: query.trim() || undefined, limit: 50, filters } }),
    [entity, query, JSON.stringify(filters ?? null)],
  );

  return (
    <Modal animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.modal}>
        <View style={styles.modalHeader}>
          <Text style={text.heading}>Select {meta.label.toLowerCase()}</Text>
          <Button title="Close" variant="secondary" onPress={onClose} />
        </View>
        {meta.searchable.length > 0 ? <TextField placeholder="Search…" value={query} onChangeText={setQuery} /> : null}
        {allowClear ? <Button title="Clear selection" variant="secondary" onPress={() => onPick(null)} style={{ marginBottom: spacing.md }} /> : null}
        {loading && !data ? <Loading /> : error ? <ErrorView message={error} onRetry={reload} /> : (
          <FlatList
            data={data?.items ?? []}
            keyExtractor={(row) => recordKey(meta, row)}
            ListEmptyComponent={<EmptyView message="Nothing found." />}
            renderItem={({ item }) => (
              <Pressable style={styles.row} onPress={() => onPick(Number(item[meta.idFields[0] ?? '']))}>
                <Text style={text.body}>{describeRecord(meta, item)}</Text>
                {meta.subtitleField && item[meta.subtitleField] != null ? <Text style={text.muted}>{String(item[meta.subtitleField])}</Text> : null}
              </Pressable>
            )}
          />
        )}
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  field: { marginBottom: spacing.lg },
  box: { marginTop: spacing.xs, minHeight: 46, borderWidth: 1, borderColor: colors.border, borderRadius: 10, paddingHorizontal: spacing.md, backgroundColor: colors.surface, justifyContent: 'center' },
  error: { color: colors.danger, fontSize: 13, marginTop: spacing.xs },
  modal: { flex: 1, backgroundColor: colors.background, padding: spacing.lg },
  modalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.lg },
  row: { backgroundColor: colors.surface, padding: spacing.md, borderRadius: 10, marginBottom: spacing.sm },
});
