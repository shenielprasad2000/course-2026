import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useUseCases } from '../AppContext';
import { type Palette, radius, sizes, spacing, useStyles, useTheme } from '../theme';
import { Icon, type IconName } from './Icon';
import { Badge, Glass } from './Primitives';

const ICONS: Record<string, IconName> = { Home: 'home', Scan: 'camera', Stock: 'box', Alerts: 'bell', More: 'ellipsis' };

// Screens call `refreshTabBadges()` after they change alerts, so the count updates at once.
const listeners = new Set<() => void>();
export function refreshTabBadges(): void {
  listeners.forEach((listener) => listener());
}

/** Floating Liquid Glass tab bar; the Alerts tab carries the open-alert count. */
export function TabBar({ state, descriptors, navigation }: BottomTabBarProps) {
  const c = useTheme();
  const s = useStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const { getDashboard } = useUseCases();
  const [openAlerts, setOpenAlerts] = useState(0);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const listener = () => setTick((t) => t + 1);
    listeners.add(listener);
    const timer = setInterval(listener, 60_000);
    return () => {
      listeners.delete(listener);
      clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    let live = true;
    getDashboard.execute().then((d) => live && setOpenAlerts(d.openAlerts?.total ?? 0), () => undefined);
    return () => {
      live = false;
    };
  }, [getDashboard, state.index, tick]);

  return (
    <View style={[s.wrap, { bottom: Math.max(insets.bottom - 6, 12) }]} pointerEvents="box-none">
      <Glass style={s.glass} contentStyle={s.bar}>
        <View style={s.row} accessibilityRole="tablist">
          {state.routes.map((route, index) => {
            const focused = state.index === index;
            const label = String(descriptors[route.key]?.options.title ?? route.name);
            const badge = route.name === 'Alerts' && openAlerts > 0 ? openAlerts : 0;
            const color = focused ? c.tint : c.label;
            return (
              <Pressable
                key={route.key}
                accessibilityRole="tab"
                accessibilityState={{ selected: focused }}
                accessibilityLabel={badge ? `${label}, ${badge} open` : label}
                onPress={() => {
                  const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                  if (!focused && !event.defaultPrevented) navigation.navigate(route.name, route.params);
                }}
                onLongPress={() => navigation.emit({ type: 'tabLongPress', target: route.key })}
                style={({ pressed }) => [s.tab, focused && s.tabOn, pressed && { opacity: 0.7 }]}
              >
                <View>
                  <Icon name={ICONS[route.name] ?? 'grid'} size={25} color={color} strokeWidth={focused ? 2.1 : 1.8} />
                  {badge ? <View style={s.badge}><Badge count={badge} small /></View> : null}
                </View>
                <Text style={[s.label, { color }, focused && { fontWeight: '700' }]} numberOfLines={1}>{label}</Text>
              </Pressable>
            );
          })}
        </View>
      </Glass>
    </View>
  );
}

function makeStyles(c: Palette) {
  return StyleSheet.create({
    wrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center', paddingHorizontal: spacing.lg + 4 },
    glass: { width: '100%', maxWidth: 480 },
    bar: { height: sizes.tabBar, paddingHorizontal: 4, justifyContent: 'center' },
    row: { flex: 1, flexDirection: 'row', alignItems: 'center' },
    tab: { flex: 1, height: sizes.tabBar - 8, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', gap: 1 },
    tabOn: { backgroundColor: c.dark ? 'rgba(255,255,255,0.1)' : 'rgba(120,120,128,0.14)' },
    label: { fontSize: 10, lineHeight: 13, fontWeight: '600' },
    badge: { position: 'absolute', top: -5, right: -12 },
  });
}
