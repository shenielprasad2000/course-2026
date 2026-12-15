import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { StyleSheet, Text, View } from 'react-native';
import { ENTITIES, can, describeRecord } from '../../../../domain';
import { useUseCases } from '../AppContext';
import { Badge, Button, Card, ErrorBanner } from '../components/Primitives';
import { Screen } from '../components/Screen';
import { useLoad } from '../hooks/useLoad';
import { useSession } from '../hooks/useSession';
import type { RootStackParamList } from '../navigation/types';
import { colors, spacing, text } from '../theme';

export function HomeScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { getDashboard } = useUseCases();
  const session = useSession();
  const { data, error } = useLoad(() => getDashboard.execute(), [], { refreshOnFocus: true });
  const role = session?.role;

  return (
    <Screen>
      <Text style={text.title}>Hello, {session?.user.full_name.split(' ')[0] ?? ''}</Text>
      <Text style={[text.muted, { marginBottom: spacing.lg }]}>{role?.replace(/_/g, ' ')}</Text>
      <ErrorBanner message={error} />

      <View style={styles.tiles}>
        <Card style={styles.tile} onPress={() => navigation.navigate('Main', { screen: 'Alerts' })}>
          <Text style={[styles.number, { color: (data?.openAlerts?.total ?? 0) > 0 ? colors.danger : colors.text }]}>{data?.openAlerts?.total ?? '–'}</Text>
          <Text style={text.muted}>Open alerts</Text>
        </Card>
        <Card style={styles.tile} onPress={() => navigation.navigate('Main', { screen: 'Alerts' })}>
          <Text style={styles.number}>{data?.unreadNotifications ?? '–'}</Text>
          <Text style={text.muted}>Unread notifications</Text>
        </Card>
      </View>

      <View style={styles.actions}>
        {can(role, 'scan-events', 'create') ? <Button title="Scan item or location" onPress={() => navigation.navigate('Main', { screen: 'Scan' })} /> : null}
        {can(role, 'stock-movements', 'create') ? <Button title="Record movement" variant="secondary" onPress={() => navigation.navigate('MovementForm')} /> : null}
        {can(role, 'stock-levels', 'read') ? <Button title="Check stock levels" variant="secondary" onPress={() => navigation.navigate('Main', { screen: 'Stock' })} /> : null}
      </View>

      {data?.openAlerts && data.openAlerts.latest.length > 0 ? (
        <View style={{ marginTop: spacing.xl }}>
          <Text style={[text.heading, { marginBottom: spacing.sm }]}>Latest open alerts</Text>
          {data.openAlerts.latest.map((alert) => (
            <Card key={String(alert['alert_id'])} style={{ marginBottom: spacing.sm }} onPress={() => navigation.navigate('EntityDetail', { entity: 'stock-alerts', key: String(alert['alert_id']) })}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: spacing.md }}>
                <Text style={[text.body, { flex: 1 }]}>{describeRecord(ENTITIES['stock-alerts'], alert)}</Text>
                <Badge value={String(alert['severity'])} />
              </View>
            </Card>
          ))}
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  tiles: { flexDirection: 'row', gap: spacing.md, marginBottom: spacing.lg },
  tile: { flex: 1, alignItems: 'center', paddingVertical: spacing.xl },
  number: { fontSize: 34, fontWeight: '700', color: colors.text },
  actions: { gap: spacing.md },
});
