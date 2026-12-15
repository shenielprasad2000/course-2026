import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useEffect, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { type EntityRecord, type NotificationView, can, messageOf } from '../../../../domain';
import { useUseCases } from '../AppContext';
import { Row } from '../components/List';
import { useOverlay } from '../components/Overlay';
import { Button, Chips, EmptyState, ErrorNote, ErrorView, Pill, Segmented, SkeletonRows } from '../components/Primitives';
import { ScreenFrame, useBottomSpace } from '../components/Screen';
import { refreshTabBadges } from '../components/TabBar';
import { labelOf, timeAgo } from '../format';
import { useLoad } from '../hooks/useLoad';
import { useSession } from '../hooks/useSession';
import type { RootStackParamList, TabParamList } from '../navigation/types';
import { type Palette, radius, severityColor, spacing, type, useStyles, useTheme } from '../theme';

type Kind = 'alerts' | 'notifications';
const STATUSES = ['open', 'acknowledged', 'resolved'] as const;
type Status = (typeof STATUSES)[number];

export function AlertsScreen() {
  const route = useRoute<RouteProp<TabParamList, 'Alerts'>>();
  const role = useSession()?.role;
  const canSeeAlerts = can(role, 'stock-alerts', 'read');
  const [kind, setKind] = useState<Kind>(canSeeAlerts ? 'alerts' : 'notifications');
  useEffect(() => {
    if (route.params?.kind) setKind(route.params.kind === 'alerts' && !canSeeAlerts ? 'notifications' : route.params.kind);
  }, [route.params?.kind, canSeeAlerts]);

  const segments = canSeeAlerts ? (
    <View style={{ paddingHorizontal: spacing.lg, marginBottom: spacing.md }}>
      <Segmented options={[{ value: 'alerts', label: 'Stock alerts' }, { value: 'notifications', label: 'My notifications' }]} value={kind} onChange={setKind} label="Show" />
    </View>
  ) : null;

  return (
    <ScreenFrame tab title="Alerts">
      {segments}
      {kind === 'alerts' ? <AlertList /> : <NotificationList />}
    </ScreenFrame>
  );
}

function AlertList() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { listEntities, updateEntity } = useUseCases();
  const overlay = useOverlay();
  const c = useTheme();
  const role = useSession()?.role;
  const bottom = useBottomSpace(true);
  const [status, setStatus] = useState<Status>('open');
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<unknown>(null);
  const { data, error, loading, reload } = useLoad(
    () => listEntities.execute({ entity: 'stock-alerts', query: { filters: { status }, limit: 50, sort: 'alert_id', order: 'desc' } }),
    [status],
    { refreshOnFocus: true },
  );
  const canUpdate = can(role, 'stock-alerts', 'update');

  async function move(alert: EntityRecord, next: 'acknowledged' | 'resolved') {
    setActionError(null);
    setBusyId(alert['alert_id']);
    try {
      await updateEntity.execute({ entity: 'stock-alerts', key: String(alert['alert_id']), values: { status: next }, initial: alert });
      overlay.hud(next === 'acknowledged' ? 'Acknowledged' : 'Resolved');
      refreshTabBadges();
      await reload();
    } catch (e) {
      setActionError(messageOf(e));
    } finally {
      setBusyId(null);
    }
  }

  const header = (
    <View style={{ gap: spacing.md, marginBottom: spacing.md }}>
      <Chips options={STATUSES} value={status} onChange={(next) => next && setStatus(next)} label="Status" />
      <ErrorNote message={actionError} />
    </View>
  );
  if (error && !data) return <>{header}<ErrorView message={error} onRetry={reload} /></>;
  if (loading && !data) return <>{header}<SkeletonRows rows={4} /></>;
  return (
    <FlatList
      data={data?.items ?? []}
      keyExtractor={(row) => String(row['alert_id'])}
      contentContainerStyle={{ paddingBottom: bottom, gap: spacing.md }}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={reload} tintColor={c.secondaryLabel} />}
      ListHeaderComponent={header}
      ListEmptyComponent={<EmptyState icon="circle-check" title="Nothing here" message={`No ${status} alerts. Alerts in this state will show up here.`} />}
      renderItem={({ item }) => (
        <AlertCard
          alert={item}
          busy={busyId === item['alert_id']}
          onOpen={() => navigation.navigate('EntityDetail', { entity: 'stock-alerts', key: String(item['alert_id']) })}
          action={!canUpdate ? undefined : status === 'open' ? { label: 'Acknowledge', run: () => void move(item, 'acknowledged') }
            : status === 'acknowledged' ? { label: 'Resolve', run: () => void move(item, 'resolved') } : undefined}
        />
      )}
    />
  );
}

/** Alert card with a severity stripe, as in the mockup. */
function AlertCard({ alert, onOpen, action, busy }: { alert: EntityRecord; onOpen: () => void; action?: { label: string; run: () => void }; busy: boolean }) {
  const c = useTheme();
  const s = useStyles(makeStyles);
  const severity = String(alert['severity'] ?? '');
  const sub = [labelOf(alert['alert_type']), timeAgo(alert['created_at'])].filter(Boolean).join(' · ');
  return (
    <View style={s.card}>
      <View style={[s.stripe, { backgroundColor: severityColor(c, severity) }]} />
      <Pressable
        onPress={onOpen}
        accessibilityRole="button"
        accessibilityLabel={`${labelOf(severity)} alert: ${String(alert['message'] ?? '')}. ${sub}`}
        style={({ pressed }) => [s.cardBody, pressed && { backgroundColor: c.cellPressed }]}
      >
        <View style={{ flexDirection: 'row' }}><Pill value={severity} /></View>
        <Text style={s.message}>{String(alert['message'] ?? '')}</Text>
        {sub ? <Text style={s.sub}>{sub}</Text> : null}
      </Pressable>
      {action ? (
        <View style={s.actions}>
          <Button title={action.label} variant="tinted" size="sm" onPress={action.run} loading={busy} />
        </View>
      ) : null}
    </View>
  );
}

function NotificationList() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { listMyNotifications, markNotificationRead } = useUseCases();
  const c = useTheme();
  const role = useSession()?.role;
  const bottom = useBottomSpace(true);
  const { data, error, loading, reload } = useLoad(() => listMyNotifications.execute({ limit: 50 }), [], { refreshOnFocus: true });

  async function open(notification: NotificationView) {
    if (notification.read_at === null) {
      try {
        await markNotificationRead.execute({ notificationId: notification.notification_id });
        await reload();
      } catch {
        /* it simply stays unread */
      }
      return;
    }
    const alertId = notification.alert?.['alert_id'];
    if (alertId !== undefined && can(role, 'stock-alerts', 'read')) navigation.navigate('EntityDetail', { entity: 'stock-alerts', key: String(alertId) });
  }

  if (error && !data) return <ErrorView message={error} onRetry={reload} />;
  if (loading && !data) return <SkeletonRows rows={4} />;
  const rows = data?.items ?? [];
  return (
    <FlatList
      data={rows}
      keyExtractor={(row) => String(row.notification_id)}
      contentContainerStyle={{ paddingBottom: bottom }}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={reload} tintColor={c.secondaryLabel} />}
      ListEmptyComponent={<EmptyState icon="bell" title="No notifications" message="New alerts for you will show up here." />}
      renderItem={({ item, index }) => {
        const unread = item.read_at === null;
        return (
          <View style={{ marginHorizontal: spacing.lg }}>
            <Row
              first={index === 0}
              last={index === rows.length - 1}
              icon={{ name: 'bell', color: unread ? c.sysRed : c.sysGray }}
              title={String(item.alert?.['message'] ?? 'Alert')}
              subtitle={`${timeAgo(item.sent_at)}${unread ? ' · Tap to mark as read' : ''}`}
              chevron={!unread}
              accessibilityLabel={`${unread ? 'Unread. ' : ''}${String(item.alert?.['message'] ?? 'Alert')}, ${timeAgo(item.sent_at)}`}
              onPress={() => void open(item)}
            />
          </View>
        );
      }}
    />
  );
}

function makeStyles(c: Palette) {
  return StyleSheet.create({
    card: { marginHorizontal: spacing.lg, borderRadius: radius.cell, backgroundColor: c.cell, overflow: 'hidden' },
    stripe: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 6, zIndex: 1 },
    cardBody: { paddingLeft: spacing.lg + 6, paddingRight: spacing.lg, paddingVertical: 14, gap: 4 },
    message: { ...type.body, color: c.label },
    sub: { ...type.subheadline, color: c.secondaryLabel },
    actions: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.separator, marginLeft: spacing.lg + 6, paddingVertical: 10, paddingRight: spacing.lg },
  });
}
