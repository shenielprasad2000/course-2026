import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useEffect, useState } from 'react';
import { FlatList, RefreshControl, View } from 'react-native';
import { type StockLevelView, can, formatQuantity } from '../../../../domain';
import { useUseCases } from '../AppContext';
import { Row, SectionFooter, SectionHeader } from '../components/List';
import { BarButton, Chips, EmptyState, ErrorView, SearchBar, Segmented, SkeletonRows } from '../components/Primitives';
import { ScreenFrame, useBottomSpace } from '../components/Screen';
import { useLoad } from '../hooks/useLoad';
import { useSession } from '../hooks/useSession';
import type { RootStackParamList } from '../navigation/types';
import { spacing, useTheme } from '../theme';

const PAGE = 30;
const ALL = 'all';

export function StockScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { listStockLevels, listEntities } = useUseCases();
  const c = useTheme();
  const role = useSession()?.role;
  const bottom = useBottomSpace(true);
  const canMove = can(role, 'stock-movements', 'create');
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [warehouse, setWarehouse] = useState<string>(ALL);
  const [extra, setExtra] = useState<StockLevelView[]>([]);

  useEffect(() => {
    const timer = setTimeout(() => setQuery(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  const warehouses = useLoad(
    () => listEntities.execute({ entity: 'warehouses', query: { limit: 20, sort: 'name', order: 'asc' } }),
    [],
    { skip: !can(role, 'warehouses', 'read') },
  );
  const options = [{ value: ALL, label: 'All' }, ...(warehouses.data?.items ?? []).map((w) => ({ value: String(w['warehouse_id']), label: String(w['name'] ?? w['code']) }))];

  const filters = warehouse === ALL ? undefined : { warehouse_id: Number(warehouse) };
  const { data, error, loading, reload } = useLoad(
    () => listStockLevels.execute({ q: query || undefined, filters, limit: PAGE, offset: 0 }),
    [query, warehouse],
    { refreshOnFocus: true },
  );
  useEffect(() => setExtra([]), [data]);

  const rows = [...(data?.items ?? []), ...extra];
  const total = data?.total ?? 0;
  async function loadMore() {
    if (!data || rows.length >= total) return;
    const page = await listStockLevels.execute({ q: query || undefined, filters, limit: PAGE, offset: rows.length });
    setExtra((previous) => [...previous, ...page.items]);
  }

  const header = (
    <View style={{ gap: spacing.md, marginBottom: 22 }}>
      <View style={{ paddingHorizontal: spacing.lg, gap: spacing.md }}>
        <SearchBar value={search} onChangeText={setSearch} placeholder="Search name, SKU or location" label="Search stock" />
        {options.length > 1 && options.length <= 3 ? <Segmented options={options} value={warehouse} onChange={setWarehouse} label="Warehouse" /> : null}
      </View>
      {options.length > 3 ? (
        <Chips options={options.map((o) => o.value)} value={warehouse} onChange={(v) => setWarehouse(v || ALL)} label="Warehouse" labelOf={(v) => options.find((o) => o.value === v)?.label ?? v} />
      ) : null}
    </View>
  );

  return (
    <ScreenFrame tab title="Stock" trailing={canMove ? <BarButton icon="plus" label="Record movement" onPress={() => navigation.navigate('MovementForm')} /> : undefined}>
      {error && !data ? <>{header}<ErrorView message={error} onRetry={reload} /></> : loading && !data ? <>{header}<SkeletonRows /></> : (
        <FlatList
          data={rows}
          keyExtractor={(row) => String(row.stock_level_id)}
          contentContainerStyle={{ paddingBottom: bottom, paddingTop: spacing.xs }}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          refreshControl={<RefreshControl refreshing={loading} onRefresh={reload} tintColor={c.secondaryLabel} />}
          onEndReached={loadMore}
          onEndReachedThreshold={0.4}
          ListHeaderComponent={<>{header}{rows.length > 0 ? <SectionHeader text="Items" /> : null}</>}
          ListEmptyComponent={<EmptyState icon="search-x" title="No stock found" message={query ? 'Try another name, SKU or location.' : 'Stock appears here once goods are received.'} />}
          ListFooterComponent={rows.length > 0 ? <SectionFooter text={`The figure on the right is available stock: on hand minus reserved. Showing ${rows.length} of ${total}.`} /> : undefined}
          renderItem={({ item, index }) => (
            <View style={{ marginHorizontal: spacing.lg }}>
              <Row
                first={index === 0}
                last={index === rows.length - 1}
                title={item.item?.name ?? `Item #${item.item_id}`}
                subtitle={`${item.item?.sku ?? ''} · ${item.location?.code ?? `#${item.location_id}`}\n${formatQuantity(item.qty_on_hand)} on hand · ${formatQuantity(item.qty_reserved)} reserved`}
                detail={formatQuantity(item.qty_available)}
                detailTone={item.qty_available <= 0 ? 'destructive' : 'strong'}
                accessibilityLabel={`${item.item?.name ?? 'Item'}, ${item.location?.code ?? ''}: ${formatQuantity(item.qty_available)} available, ${formatQuantity(item.qty_on_hand)} on hand, ${formatQuantity(item.qty_reserved)} reserved`}
                accessibilityHint={canMove ? 'Records a movement from this location' : undefined}
                onPress={canMove ? () => navigation.navigate('MovementForm', { prefill: { itemId: item.item_id, fromLocationId: item.location_id } }) : undefined}
              />
            </View>
          )}
        />
      )}
    </ScreenFrame>
  );
}
