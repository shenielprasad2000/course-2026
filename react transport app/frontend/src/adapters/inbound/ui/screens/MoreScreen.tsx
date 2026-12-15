import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { ENTITIES, type EntityName, can } from '../../../../domain';
import { useUseCases } from '../AppContext';
import { entityIcon } from '../components/entity-icons';
import { Row, Section } from '../components/List';
import { useOverlay } from '../components/Overlay';
import { Avatar, Pill } from '../components/Primitives';
import { Screen } from '../components/Screen';
import { initials } from '../format';
import { useSession } from '../hooks/useSession';
import type { RootStackParamList } from '../navigation/types';
import { useTheme } from '../theme';

/** Data areas, grouped as in the ERD. Only tables the role may read are listed. */
const GROUPS: ReadonlyArray<{ title: string; entities: readonly EntityName[] }> = [
  { title: 'Catalog', entities: ['items', 'categories', 'item-barcodes', 'item-thresholds'] },
  { title: 'Warehouses', entities: ['warehouses', 'storage-zones', 'locations', 'stock-counts', 'stock-count-lines'] },
  { title: 'Inbound', entities: ['inbound-shipments', 'inbound-shipment-lines', 'suppliers'] },
  { title: 'Outbound', entities: ['outbound-orders', 'outbound-order-lines', 'stock-reservations', 'customers', 'vehicles'] },
  { title: 'History', entities: ['stock-movements', 'scan-events'] },
  { title: 'Administration', entities: ['users', 'roles', 'user-warehouses'] },
];

export function MoreScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { signOut } = useUseCases();
  const overlay = useOverlay();
  const session = useSession();
  const c = useTheme();
  const name = session?.user.full_name ?? '';

  async function confirmSignOut() {
    const ok = await overlay.confirm({
      title: 'Sign out?',
      message: 'You will need to sign in again to record movements.',
      confirmLabel: 'Sign out',
      destructive: true,
    });
    if (ok) await signOut.execute();
  }

  return (
    <Screen tab title="More">
      <Section footer={session?.user.employee_no ? `Employee no. ${session.user.employee_no}` : undefined}>
        <Row
          leading={<Avatar text={initials(name)} label={name} />}
          title={name}
          subtitle={session?.user.email}
          trailing={session ? <Pill value={session.role} tone="blue" /> : undefined}
          accessibilityLabel={`${name}, ${session?.user.email ?? ''}`}
        />
      </Section>

      {GROUPS.map((group) => {
        const visible = group.entities.filter((entity) => can(session?.role, entity, 'read'));
        if (visible.length === 0) return null;
        return (
          <Section key={group.title} header={group.title}>
            {visible.map((entity) => (
              <Row
                key={entity}
                icon={entityIcon(entity, c)}
                title={ENTITIES[entity].plural}
                onPress={() => navigation.navigate('EntityList', { entity, title: ENTITIES[entity].plural })}
              />
            ))}
          </Section>
        );
      })}

      <Section>
        <Row title="Sign out" titleTone="destructive" chevron={false} onPress={() => void confirmSignOut()} />
      </Section>
    </Screen>
  );
}
