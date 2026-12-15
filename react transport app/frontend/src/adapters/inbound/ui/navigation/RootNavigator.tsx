import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { DarkTheme, DefaultTheme, NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { OverlayProvider } from '../components/Overlay';
import { TabBar } from '../components/TabBar';
import { useSession } from '../hooks/useSession';
import { AlertsScreen } from '../screens/AlertsScreen';
import { EntityDetailScreen } from '../screens/EntityDetailScreen';
import { EntityFormScreen } from '../screens/EntityFormScreen';
import { EntityListScreen } from '../screens/EntityListScreen';
import { HomeScreen } from '../screens/HomeScreen';
import { LoginScreen } from '../screens/LoginScreen';
import { MoreScreen } from '../screens/MoreScreen';
import { MovementFormScreen } from '../screens/MovementFormScreen';
import { ScanScreen } from '../screens/ScanScreen';
import { StockScreen } from '../screens/StockScreen';
import { useTheme } from '../theme';
import type { RootStackParamList, TabParamList } from './types';

const Stack = createNativeStackNavigator<RootStackParamList>();
const Tabs = createBottomTabNavigator<TabParamList>();

/** Each screen draws its own iOS 26 navigation bar; the tab bar is the floating glass one. */
function MainTabs() {
  return (
    <Tabs.Navigator tabBar={(props) => <TabBar {...props} />} screenOptions={{ headerShown: false }}>
      <Tabs.Screen name="Home" component={HomeScreen} />
      <Tabs.Screen name="Scan" component={ScanScreen} />
      <Tabs.Screen name="Stock" component={StockScreen} />
      <Tabs.Screen name="Alerts" component={AlertsScreen} />
      <Tabs.Screen name="More" component={MoreScreen} />
    </Tabs.Navigator>
  );
}

/** Signed out: only the login screen exists. Signed in: tabs, pushed list / detail screens and form sheets. */
export function RootNavigator() {
  const session = useSession();
  const c = useTheme();
  const base = c.dark ? DarkTheme : DefaultTheme;
  const theme = { ...base, colors: { ...base.colors, background: c.background, card: c.background, primary: c.tint, text: c.label, border: c.separator } };
  return (
    <OverlayProvider>
      <NavigationContainer theme={theme}>
        <Stack.Navigator screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.background } }}>
          {!session ? (
            <Stack.Screen name="Login" component={LoginScreen} />
          ) : (
            <>
              <Stack.Screen name="Main" component={MainTabs} />
              <Stack.Screen name="EntityList" component={EntityListScreen} />
              <Stack.Screen name="EntityDetail" component={EntityDetailScreen} />
              <Stack.Group screenOptions={{ presentation: 'modal' }}>
                <Stack.Screen name="EntityForm" component={EntityFormScreen} />
                <Stack.Screen name="MovementForm" component={MovementFormScreen} />
              </Stack.Group>
            </>
          )}
        </Stack.Navigator>
      </NavigationContainer>
    </OverlayProvider>
  );
}
