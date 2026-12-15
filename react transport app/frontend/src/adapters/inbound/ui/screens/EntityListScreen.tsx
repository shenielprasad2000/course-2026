import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useEffect, useState } from 'react';
import { FlatList, RefreshControl, View } from 'react-native';
import { ENTITIES, type EntityRecord, recordKey } from '../../../../domain';
import { useUseCases } from '../AppContext';
import { EntityRow } from '../components/EntityRow';
import { SectionFooter } from '../components/List';
import { BarButton, Button, EmptyState, ErrorView, SearchBar, SkeletonRows } from '../components/Primitives';
import { ScreenFrame, useBottomSpace } from '../components/Screen';
import { useLoad } from '../hooks/useLoad';
import { useCan } from '../hooks/useSession';
import type { RootStackParamList } from '../navigation/types';
import { spacing, useTheme } from '../theme';

type Props = NativeStackScreenProps<RootStackParamList, 'EntityList'>;
const PAGE = 25;

export function EntityListScreen({ route, navigation }: Props) {
  const { entity, filters, title } = route.params;
  const meta = ENTITIES[entity];
  const { listEntities } = useUseCases();
  const c = useTheme();
  const bottom = useBottomSpace(false);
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

  // Movements are recorded through their own form, which applies the stock rules.
  const add = () => (entity === 'stock-movements' ? navigation.navigate('MovementForm') : navigation.navigate('EntityForm', { entity }));
  const addLabel = entity === 'stock-movements' ? 'Record movement' : `Add ${meta.label.toLowerCase()}`;

  const header = meta.searchable.length > 0 ? (
    <View style={{ paddingHorizontal: spacing.lg, marginBottom: 22 }}>
      <SearchBar value={search} onChangeText={setSearch} placeholder={`Search ${meta.plural.toLowerCase()}`} label={`Search ${meta.plural.toLowerCase()}`} />
    </View>
  ) : <View style={{ height: spacing.xs }} />;

  return (
    <ScreenFrame title={title ?? meta.plural} trailing={canCreate ? <BarButton icon="plus" label={addLabel} onPress={add} /> : undefined}>
      {error && !data ? <>{header}<ErrorView message={error} onRetry={reload} /></> : loading && !data ? <>{header}<SkeletonRows /></> : (
        <FlatList
          data={rows}
          keyExtractor={(row) => recordKey(meta, row)}
          contentContainerStyle={{ paddingBottom: bottom }}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          refreshControl={<RefreshControl refreshing={loading} onRefresh={reload} tintColor={c.secondaryLabel} />}
          onEndReached={loadMore}
          onEndReachedThreshold={0.4}
          ListHeaderComponent={header}
          ListEmptyComponent={(
            <EmptyState
              icon={query ? 'search-x' : 'grid'}
              title={query ? 'No matches' : `No ${meta.plural.toLowerCase()} yet`}
              message={query ? 'Try another search.' : canCreate ? undefined : 'Nothing has been recorded here.'}
              action={!query && canCreate ? <Button title={addLabel} icon="plus" onPress={add} /> : undefined}
            />
          )}
          ListFooterComponent={rows.length > 0 ? <SectionFooter text={`${rows.length} of ${total}${meta.mutability === 'derived' ? ' · Read only' : ''}`} /> : undefined}
          renderItem={({ item, index }) => (
            <View style={{ marginHorizontal: spacing.lg }}>
              <EntityRow
                meta={meta}
                record={item}
                first={index === 0}
                last={index === rows.length - 1}
                onPress={() => navigation.navigate('EntityDetail', { entity, key: recordKey(meta, item) })}
              />
            </View>
          )}
        />
      )}
    </ScreenFrame>
  );
}
