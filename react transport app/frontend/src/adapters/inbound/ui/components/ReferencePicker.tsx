import { useEffect, useState } from 'react';
import { FlatList, Modal, Platform, StyleSheet, View } from 'react-native';
import { ENTITIES, type EntityName, describeRecord, formatDateTime, recordKey } from '../../../../domain';
import { useUseCases } from '../AppContext';
import { labelOf } from '../format';
import { useLoad } from '../hooks/useLoad';
import { useReferenceLabel } from '../hooks/useReferenceLabel';
import { type Palette, spacing, useStyles } from '../theme';
import { type GroupPosition, Row } from './List';
import { BarButton, EmptyState, ErrorView, SearchBar, SkeletonRows } from './Primitives';
import { NavBar, useBottomSpace } from './Screen';

/** Form row for a foreign key: shows the chosen row's label and opens a searchable picker sheet. */
export function ReferenceRow({
  label, entity, value, onChange, error, required, nullable, filters, first, last,
}: GroupPosition & {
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
  const selected = useReferenceLabel(entity, value);
  return (
    <>
      <Row
        first={first}
        last={last}
        title={label}
        detail={value === null ? (required ? 'Choose' : 'None') : selected}
        error={error}
        onPress={() => setOpen(true)}
        accessibilityLabel={`${label}${required ? ', required' : ''}: ${value === null ? 'not chosen' : selected}${error ? `. ${error}` : ''}`}
        accessibilityHint={`Opens a list of ${ENTITIES[entity].plural.toLowerCase()}`}
      />
      {open ? (
        <PickerSheet
          title={label}
          entity={entity}
          filters={filters}
          current={value}
          allowClear={nullable === true}
          onClose={() => setOpen(false)}
          onPick={(id) => {
            onChange(id);
            setOpen(false);
          }}
        />
      ) : null}
    </>
  );
}

function PickerSheet({
  title, entity, filters, current, allowClear, onClose, onPick,
}: {
  title: string;
  entity: EntityName;
  filters?: Record<string, string | number>;
  current: number | null;
  allowClear: boolean;
  onClose: () => void;
  onPick: (id: number | null) => void;
}) {
  const { listEntities } = useUseCases();
  const s = useStyles(makeStyles);
  const meta = ENTITIES[entity];
  const bottom = useBottomSpace(false);
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setQuery(search.trim()), 250);
    return () => clearTimeout(timer);
  }, [search]);
  const { data, error, loading, reload } = useLoad(
    () => listEntities.execute({ entity, query: { q: query || undefined, limit: 50, filters } }),
    [entity, query, JSON.stringify(filters ?? null)],
  );
  const idField = meta.idFields[0] ?? '';
  const rows = data?.items ?? [];
  const sheet = Platform.OS === 'ios';

  return (
    <Modal animationType="slide" presentationStyle={sheet ? 'pageSheet' : 'fullScreen'} onRequestClose={onClose}>
      <View style={s.root}>
        <NavBar title={title} topInset={sheet ? 8 : undefined} leading={<BarButton icon="xmark" label="Close" onPress={onClose} />} />
        {meta.searchable.length > 0 ? (
          <View style={s.search}>
            <SearchBar value={search} onChangeText={setSearch} placeholder={`Search ${meta.plural.toLowerCase()}`} label={`Search ${meta.plural.toLowerCase()}`} />
          </View>
        ) : null}
        {error && !data ? <ErrorView message={error} onRetry={reload} /> : loading && !data ? <SkeletonRows /> : (
          <FlatList
            data={rows}
            keyExtractor={(row) => recordKey(meta, row)}
            contentContainerStyle={{ paddingBottom: bottom, paddingTop: spacing.xs }}
            keyboardShouldPersistTaps="handled"
            ListHeaderComponent={allowClear ? (
              <View style={{ marginBottom: 22 }}>
                <View style={s.group}>
                  <Row first last title="None" checked={current === null} onPress={() => onPick(null)} titleTone="tint" />
                </View>
              </View>
            ) : undefined}
            ListEmptyComponent={<EmptyState icon="search-x" title="No matches" message="Try another name or code." />}
            renderItem={({ item, index }) => {
              const sub = meta.subtitleField ? item[meta.subtitleField] : null;
              const subField = meta.fields.find((f) => f.name === meta.subtitleField);
              const id = Number(item[idField]);
              return (
                <View style={s.groupRow}>
                  <Row
                    first={index === 0}
                    last={index === rows.length - 1}
                    title={describeRecord(meta, item)}
                    subtitle={sub === null || sub === undefined || subField?.references ? undefined : subField?.kind === 'datetime' ? formatDateTime(String(sub)) : subField?.kind === 'enum' ? labelOf(sub) : String(sub)}
                    checked={current === id}
                    onPress={() => onPick(id)}
                  />
                </View>
              );
            }}
          />
        )}
      </View>
    </Modal>
  );
}

function makeStyles(c: Palette) {
  return StyleSheet.create({
    root: { flex: 1, backgroundColor: c.background },
    search: { paddingHorizontal: spacing.lg, paddingBottom: spacing.md },
    group: { marginHorizontal: spacing.lg },
    groupRow: { marginHorizontal: spacing.lg },
  });
}
