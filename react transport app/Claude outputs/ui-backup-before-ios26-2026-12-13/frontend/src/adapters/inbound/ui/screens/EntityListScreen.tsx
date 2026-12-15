import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useEffect, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { ENTITIES, type EntityRecord, recordKey } from '../../../../domain';
import { useUseCases } from '../AppContext';
import { EntityRow } from '../components/EntityRow';
import { Button, EmptyView, ErrorView, Loading, TextField } from '../components/Primitives';
import { useCan } from '../hooks/useSession';
import { useLoad } from '../hooks/useLoad';
import type { RootStackParamList } from '../navigation/types';
import { colors, spacing } from '../theme';

type Props = NativeStackScreenProps<RootStackParamList, 'EntityList'>;
const PAGE = 25;

export function EntityListScreen({ route, navigation }: Props) {
  const { entity, filters } = route.params;
  const meta = ENTITIES[entity];
  const { listEntities } = useUseCases();
  const canCreate = useCan(entity, 'create') && meta.mutability !== 'derived';
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [extra, setExtra] = useState<EntityRecord[]>([]);
  const [loadingMore, setLoadingMore] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setQuery(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  const { data, error, loading, reload } = useLoad(
    () => listEntities.execute({ entity, query: { q: query || undefined, filters, limit: PAGE, offset: 0 } }),
    [entity, query, filters],
    { refreshOnFocus: true },
  );

  useEffect(() => setExtra([]), [data]);

  const rows = [...(data?.items ?? []), ...extra];
  const total = data?.total ?? 0;

  async function loadMore() {
    if (loadingMore || rows.length >= total) return;
    setLoadingMore(true);
    try {
      const page = await listEntities.execute({ entity, query: { q: query || undefined, filters, limit: PAGE, offset: rows.length } });
      setExtra((previous) => [...previous, ...page.items]);
    } finally {
      setLoadingMore(false);
    }
  }

  return (
    <View style={styles.root}>
      {meta.searchable.length > 0 ? (
        <TextField placeholder={`Search ${meta.plural.toLowerCase()}…`} value={search} onChangeText={setSearch} style={{ marginBottom: 0 }} />
      ) : null}
      {error && !data ? (
        <ErrorView message={error} onRetry={reload} />
      ) : loading && !data ? (
        <Loading />
      ) : (
        <FlatList
          style={{ marginTop: spacing.md }}
          data={rows}
          keyExtractor={(row) => recordKey(meta, row)}
          refreshing={loading}
          onRefresh={reload}
          onEndReached={loadMore}
          onEndReachedThreshold={0.4}
          ListEmptyComponent={<EmptyView message={`No ${meta.plural.toLowerCase()} found.`} />}
          ListFooterComponent={rows.length > 0 ? <Text style={styles.footer}>{rows.length} of {total}</Text> : undefined}
          renderItem={({ item }) => (
            <EntityRow meta={meta} record={item} onPress={() => navigation.navigate('EntityDetail', { entity, key: recordKey(meta, item) })} />
          )}
        />
      )}
      {canCreate ? (
        <Pressable accessibilityLabel={`Add ${meta.label}`} style={styles.fab} onPress={() => navigation.navigate('EntityForm', { entity })}>
          <Text style={styles.fabText}>＋</Text>
        </Pressable>
      ) : null}
      {entity === 'stock-movements' ? <Button title="Record movement" onPress={() => navigation.navigate('MovementForm')} style={{ marginTop: spacing.sm }} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background, padding: spacing.lg },
  footer: { textAlign: 'center', color: colors.muted, paddingVertical: spacing.md, fontSize: 13 },
  fab: {
    position: 'absolute', right: spacing.lg, bottom: spacing.xl, width: 56, height: 56, borderRadius: 28, backgroundColor: colors.primary,
    alignItems: 'center', justifyContent: 'center', elevation: 4, shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 4, shadowOffset: { width: 0, height: 2 },
  },
  fabText: { color: '#fff', fontSize: 28, marginTop: -2 },
});
