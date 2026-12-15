import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useEffect, useState } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import { type StockLevelView, can, formatQuantity } from '../../../../domain';
import { useUseCases } from '../AppContext';
import { Button, Card, EmptyView, ErrorView, Loading, TextField } from '../components/Primitives';
import { ReferencePicker } from '../components/ReferencePicker';
import { useLoad } from '../hooks/useLoad';
import { useSession } from '../hooks/useSession';
import type { RootStackParamList } from '../navigation/types';
import { colors, spacing, text } from '../theme';

const PAGE = 30;

export function StockScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { listStockLevels } = useUseCases();
  const role = useSession()?.role;
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [warehouseId, setWarehouseId] = useState<number | null>(null);
  const [extra, setExtra] = useState<StockLevelView[]>([]);

  useEffect(() => {
    const timer = setTimeout(() => setQuery(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  const filters = warehouseId === null ? undefined : { warehouse_id: warehouseId };
  const { data, error, loading, reload } = useLoad(
    () => listStockLevels.execute({ q: query || undefined, filters, limit: PAGE, offset: 0 }),
    [query, warehouseId],
    { refreshOnFocus: true },
  );
  useEffect(() => setExtra([]), [data]);

  const rows = [...(data?.items ?? []), ...extra];
  async function loadMore() {
    if (!data || rows.length >= data.total) return;
    const page = await listStockLevels.execute({ q: query || undefined, filters, limit: PAGE, offset: rows.length });
    setExtra((previous) => [...previous, ...page.items]);
  }

  return (
    <View style={styles.root}>
      <TextField placeholder="Search by name, SKU or location…" value={search} onChangeText={setSearch} style={{ marginBottom: 0 }} />
      <View style={{ marginTop: spacing.md }}>
        <ReferencePicker label="Warehouse" entity="warehouses" value={warehouseId} onChange={setWarehouseId} nullable />
      </View>
      {error && !data ? (
        <ErrorView message={error} onRetry={reload} />
      ) : loading && !data ? (
        <Loading />
      ) : (
        <FlatList
          data={rows}
          keyExtractor={(row) => String(row.stock_level_id)}
          refreshing={loading}
          onRefresh={reload}
          onEndReached={loadMore}
          ListEmptyComponent={<EmptyView message="No stock found." />}
          renderItem={({ item }) => (
            <Card
              style={{ marginBottom: spacing.sm, padding: spacing.md }}
              onPress={() => navigation.navigate('MovementForm', { prefill: { itemId: item.item_id, fromLocationId: item.location_id } })}
            >
              <Text style={text.body}>{item.item?.name ?? `Item #${item.item_id}`}</Text>
              <Text style={text.muted}>{item.item?.sku} · {item.location?.code ?? `Location #${item.location_id}`}</Text>
              <View style={styles.numbers}>
                <Quantity label="On hand" value={item.qty_on_hand} unit={item.item?.unit_of_measure} />
                <Quantity label="Reserved" value={item.qty_reserved} />
                <Quantity label="Available" value={item.qty_available} strong />
              </View>
            </Card>
          )}
        />
      )}
      {can(role, 'stock-movements', 'create') ? <Button title="Record movement" onPress={() => navigation.navigate('MovementForm')} /> : null}
    </View>
  );
}

function Quantity({ label, value, unit, strong }: { label: string; value: number; unit?: string; strong?: boolean }) {
  return (
    <View style={{ flex: 1 }}>
      <Text style={text.muted}>{label}</Text>
      <Text style={[text.body, strong && { fontWeight: '700' }]}>
        {formatQuantity(value)} {unit ?? ''}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background, padding: spacing.lg },
  numbers: { flexDirection: 'row', marginTop: spacing.sm },
});
