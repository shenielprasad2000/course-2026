import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { StyleSheet, View } from 'react-native';
import { can } from '../../../../domain';
import { useUseCases } from '../AppContext';
import { Row, Section } from '../components/List';
import { BarButton, Button, ErrorNote, Pill } from '../components/Primitives';
import { Pad, Screen } from '../components/Screen';
import { firstName, labelOf, timeAgo } from '../format';
import { useLoad } from '../hooks/useLoad';
import { useSession } from '../hooks/useSession';
import type { RootStackParamList } from '../navigation/types';
import { spacing, severityColor, useTheme } from '../theme';

export function HomeScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { getDashboard } = useUseCases();
  const c = useTheme();
  const session = useSession();
  const role = session?.role;
  const { data, error, loading, reload } = useLoad(() => getDashboard.execute(), [], { refreshOnFocus: true });
  const unread = data?.unreadNotifications ?? 0;
  const open = data?.openAlerts;

  const toAlerts = (kind: 'alerts' | 'notifications') => navigation.navigate('Main', { screen: 'Alerts', params: { kind } });

  return (
    <Screen
      tab
      title={`Hello, ${firstName(session?.user.full_name) || 'there'}`}
      refreshing={loading && data !== undefined}
      onRefresh={reload}
      trailing={(
        <View>
          <BarButton icon="bell" label={unread > 0 ? `Notifications, ${unread} unread` : 'Notifications'} onPress={() => toAlerts('notifications')} />
          {unread > 0 ? <View style={[styles.dot, { backgroundColor: c.sysRed, borderColor: c.background }]} /> : null}
        </View>
      )}
    >
      {role ? <Pad style={{ flexDirection: 'row' }}><Pill value={role} tone="blue" /></Pad> : null}
      <ErrorNote message={error} />

      <Section>
        <Row icon={{ name: 'bell', color: c.sysRed }} title="Unread notifications" badge={{ count: unread, gray: unread === 0 }} onPress={() => toAlerts('notifications')} />
        {open ? <Row icon={{ name: 'flag', color: c.sysBlue }} title="Open alerts" badge={{ count: open.total, gray: true }} onPress={() => toAlerts('alerts')} /> : null}
      </Section>

      <Pad style={{ gap: 10 }}>
        {can(role, 'scan-events', 'create') ? <Button title="Scan item or location" icon="camera" size="lg" block onPress={() => navigation.navigate('Main', { screen: 'Scan' })} /> : null}
        {can(role, 'stock-movements', 'create') ? <Button title="Record movement" variant="gray" size="lg" block onPress={() => navigation.navigate('MovementForm')} /> : null}
        {can(role, 'stock-levels', 'read') ? <Button title="Check stock" variant="gray" size="lg" block onPress={() => navigation.navigate('Main', { screen: 'Stock' })} /> : null}
      </Pad>

      {open ? (
        <Section header="Latest open alerts">
          {open.latest.length === 0 ? <Row title="No open alerts" subtitle="Everything is in order." /> : null}
          {open.latest.slice(0, 3).map((alert) => (
            <Row
              key={String(alert['alert_id'])}
              icon={{ name: 'flag', color: severityColor(c, alert['severity']) }}
              title={String(alert['message'] ?? 'Alert')}
              subtitle={[labelOf(alert['severity']), timeAgo(alert['created_at'])].filter(Boolean).join(' · ')}
              onPress={() => navigation.navigate('EntityDetail', { entity: 'stock-alerts', key: String(alert['alert_id']) })}
            />
          ))}
        </Section>
      ) : null}
      <View style={{ height: spacing.xs }} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  dot: { position: 'absolute', top: 2, right: 2, width: 12, height: 12, borderRadius: 6, borderWidth: 2 },
});
