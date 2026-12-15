import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useState } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import { ENTITIES, type EntityRecord, type NotificationView, can, formatDateTime, messageOf } from '../../../../domain';
import { useUseCases } from '../AppContext';
import { Badge, Button, Card, ChipPicker, EmptyView, ErrorBanner, ErrorView, Loading } from '../components/Primitives';
import { useLoad } from '../hooks/useLoad';
import { useSession } from '../hooks/useSession';
import type { RootStackParamList } from '../navigation/types';
import { colors, spacing, text } from '../theme';

type Tab = 'alerts' | 'notifications';
const STATUSES = ['open', 'acknowledged', 'resolved'] as const;

export function AlertsScreen() {
  const [tab, setTab] = useState<Tab>('alerts');
  return (
    <View style={styles.root}>
      <ChipPicker options={['alerts', 'notifications'] as const} value={tab} onChange={(next) => next && setTab(next)} labelOf={(o) => (o === 'alerts' ? 'Stock alerts' : 'My notifications')} />
      <View style={{ flex: 1, marginTop: spacing.md }}>{tab === 'alerts' ? <AlertList /> : <NotificationList />}</View>
    </View>
  );
}

function AlertList() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { listEntities, updateEntity } = useUseCases();
  const role = useSession()?.role;
  const [status, setStatus] = useState<(typeof STATUSES)[number]>('open');
  const [actionError, setActionError] = useState<string | null>(null);
  const meta = ENTITIES['stock-alerts'];
  const { data, error, loading, reload } = useLoad(
    () => listEntities.execute({ entity: 'stock-alerts', query: { filters: { status }, limit: 50, sort: 'alert_id', order: 'desc' } }),
    [status],
    { refreshOnFocus: true },
  );

  async function setAlertStatus(alert: EntityRecord, next: 'acknowledged' | 'resolved') {
    setActionError(null);
    try {
      await updateEntity.execute({ entity: 'stock-alerts', key: String(alert['alert_id']), values: { status: next }, initial: alert });
      await reload();
    } catch (e) {
      setActionError(messageOf(e));
    }
  }

  const canUpdate = can(role, 'stock-alerts', 'update');
  return (
    <View style={{ flex: 1 }}>
      <ChipPicker options={STATUSES} value={status} onChange={(next) => next && setStatus(next)} />
      <ErrorBanner message={actionError} />
      {error && !data ? (
        <ErrorView message={error} onRetry={reload} />
      ) : loading && !data ? (
        <Loading />
      ) : (
        <FlatList
          style={{ marginTop: spacing.md }}
          data={data?.items ?? []}
          keyExtractor={(row) => String(row['alert_id'])}
          refreshing={loading}
          onRefresh={reload}
          ListEmptyComponent={<EmptyView message={`No ${status} alerts.`} />}
          renderItem={({ item }) => (
            <Card style={{ marginBottom: spacing.sm }} onPress={() => navigation.navigate('EntityDetail', { entity: 'stock-alerts', key: String(item['alert_id']) })}>
              <View style={styles.rowBetween}>
                <Badge value={String(item['alert_type'])} />
                <Badge value={String(item['severity'])} />
              </View>
              <Text style={[text.body, { marginTop: spacing.sm }]}>{String(item['message'])}</Text>
              <Text style={text.muted}>{formatDateTime(String(item['created_at'] ?? ''))}</Text>
              {canUpdate && meta.mutability === 'full' && status !== 'resolved' ? (
                <View style={[styles.rowBetween, { marginTop: spacing.md, gap: spacing.sm }]}>
                  {status === 'open' ? <Button title="Acknowledge" variant="secondary" style={{ flex: 1 }} onPress={() => setAlertStatus(item, 'acknowledged')} /> : null}
                  <Button title="Resolve" style={{ flex: 1 }} onPress={() => setAlertStatus(item, 'resolved')} />
                </View>
              ) : null}
            </Card>
          )}
        />
      )}
    </View>
  );
}

function NotificationList() {
  const { listMyNotifications, markNotificationRead } = useUseCases();
  const { data, error, loading, reload } = useLoad(() => listMyNotifications.execute({ limit: 50 }), [], { refreshOnFocus: true });

  async function open(notification: NotificationView) {
    if (notification.read_at === null) {
      try {
        await markNotificationRead.execute({ notificationId: notification.notification_id });
        await reload();
      } catch {
        /* the badge simply stays unread */
      }
    }
  }

  if (error && !data) return <ErrorView message={error} onRetry={reload} />;
  if (loading && !data) return <Loading />;
  return (
    <FlatList
      data={data?.items ?? []}
      keyExtractor={(row) => String(row.notification_id)}
      refreshing={loading}
      onRefresh={reload}
      ListEmptyComponent={<EmptyView message="No notifications." />}
      renderItem={({ item }) => (
        <Card style={{ marginBottom: spacing.sm, borderLeftWidth: 4, borderLeftColor: item.read_at === null ? colors.primary : colors.border }} onPress={() => open(item)}>
          <Text style={[text.body, item.read_at === null && { fontWeight: '700' }]}>{String(item.alert?.['message'] ?? 'Alert')}</Text>
          <Text style={text.muted}>{formatDateTime(item.sent_at)}{item.read_at === null ? ' · tap to mark as read' : ''}</Text>
        </Card>
      )}
    />
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background, padding: spacing.lg },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
});
