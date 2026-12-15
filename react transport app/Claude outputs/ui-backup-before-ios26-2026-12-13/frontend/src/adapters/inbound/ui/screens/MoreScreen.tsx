import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { ENTITIES, type EntityName, can } from '../../../../domain';
import { useUseCases } from '../AppContext';
import { Button, Card } from '../components/Primitives';
import { Screen } from '../components/Screen';
import { useSession } from '../hooks/useSession';
import type { RootStackParamList } from '../navigation/types';
import { colors, spacing, text } from '../theme';

/** Menu of data areas, grouped as in the ERD. Only tables the role may read are listed. */
const GROUPS: ReadonlyArray<{ title: string; entities: readonly EntityName[] }> = [
  { title: 'Catalog', entities: ['categories', 'items', 'item-barcodes', 'item-thresholds'] },
  { title: 'Warehouses', entities: ['warehouses', 'storage-zones', 'locations', 'stock-counts', 'stock-count-lines'] },
  { title: 'Inbound', entities: ['suppliers', 'inbound-shipments', 'inbound-shipment-lines'] },
  { title: 'Outbound', entities: ['customers', 'outbound-orders', 'outbound-order-lines', 'stock-reservations', 'vehicles'] },
  { title: 'History', entities: ['stock-movements', 'scan-events'] },
  { title: 'Administration', entities: ['users', 'roles', 'user-warehouses'] },
];

export function MoreScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { signOut } = useUseCases();
  const session = useSession();
  const [busy, setBusy] = useState(false);

  return (
    <Screen>
      <Card style={{ marginBottom: spacing.lg }}>
        <Text style={text.heading}>{session?.user.full_name}</Text>
        <Text style={text.muted}>{session?.user.email}</Text>
        <Text style={text.muted}>{session?.role.replace(/_/g, ' ')} · {session?.user.employee_no}</Text>
        <Button
          title="Sign out"
          variant="secondary"
          loading={busy}
          style={{ marginTop: spacing.md }}
          onPress={async () => {
            setBusy(true);
            await signOut.execute();
          }}
        />
      </Card>

      {GROUPS.map((group) => {
        const visible = group.entities.filter((name) => can(session?.role, name, 'read'));
        if (visible.length === 0) return null;
        return (
          <View key={group.title} style={{ marginBottom: spacing.lg }}>
            <Text style={[text.label, { marginBottom: spacing.sm }]}>{group.title.toUpperCase()}</Text>
            <Card style={{ padding: 0 }}>
              {visible.map((name, index) => (
                <Pressable
                  key={name}
                  onPress={() => navigation.navigate('EntityList', { entity: name, title: ENTITIES[name].plural })}
                  style={{ padding: spacing.lg, borderTopWidth: index === 0 ? 0 : 1, borderTopColor: colors.border }}
                >
                  <Text style={text.body}>{ENTITIES[name].plural}</Text>
                </Pressable>
              ))}
            </Card>
          </View>
        );
      })}
    </Screen>
  );
}
